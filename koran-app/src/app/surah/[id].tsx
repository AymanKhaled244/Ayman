import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { reciterShortLabel, setRecordingActive } from '@/audio';
import { useOwnAudio } from '@/audio/useOwnAudio';
import { useRecitationPlayer } from '@/audio/useRecitationPlayer';
import { useWordAudio } from '@/audio/useWordAudio';
import { AudioNotice } from '@/components/audio/AudioNotice';
import { RecitationPlayerBar } from '@/components/audio/RecitationPlayerBar';
import { BAR_HEIGHT, BarAction } from '@/components/BarAction';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { GateMessage } from '@/components/ModelGate';
import { MushafPage } from '@/components/MushafPage';
import { PagePager } from '@/components/PagePager';
import { RecitePanel } from '@/components/RecitePanel';
import { RecordButton } from '@/components/RecordButton';
import { ReviewSheet } from '@/components/ReviewSheet';
import { getSurah, getVerseWords } from '@/quran';
import { juzOf, pageOf, pageParts } from '@/quran/pages';
import type { LiveFeedbackUpdate } from '@/recitation';
import { isSpeechSupported, unsupportedReason, useModelState } from '@/speech';
import { useProgress } from '@/state/progress';
import { useSettings } from '@/state/settings';
import {
  applyMemorizeAttempt,
  firstHiddenVerse,
  hideVerse,
  isVerseRevealed,
  nextHiddenWord,
  revealVerse,
  statusesByVerse,
  wordKey,
  type MemorizeAttempt,
  type Mistake,
} from '@/state/recitationSession';
import { memorizeMarks, practiceMarks, type WordMark } from '@/state/wordMarks';
import { useTheme } from '@/theme';
import type { AlignmentResult, WordStatus } from '@/types';

/** `memorize`: ab dem gewählten Vers ist alles verdeckt */
type Mode = 'read' | 'memorize';

const TOP_BAR = 44;
/** Ohne Kopf: kleine Zeile mit Sure und Juz über der Seite */
const HEAD = 24;
/** Ohne Leiste: Seitenzahl unter der Seite, holt die Leiste zurück */
const FOOT = 32;
/** Kleiner wird die Seite nicht; ein hohes Ergebnis-Blatt verdeckt dann ihr unteres Ende. */
const MIN_SCALE = 0.74;

const EMPTY_SET: ReadonlySet<string> = new Set();
const NO_NOTES: ReadonlyMap<string, WordStatus> = new Map();
export default function SurahScreen() {
  const params = useLocalSearchParams<{ id?: string; verse?: string }>();
  const surah = Number(params.id);
  const verse = params.verse ? Number(params.verse) : NaN;
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('read');
  /** Kopf und Leiste weggetippt, zum Lesen */
  const [tucked, setTucked] = useState(false);

  if (!Number.isInteger(surah) || surah < 1 || surah > 114) {
    return <SurahNotFound />;
  }
  return (
    <SurahView
      key={surah}
      surah={surah}
      verseParam={Number.isInteger(verse) && verse > 0 ? verse : null}
      mode={mode}
      setMode={setMode}
      tucked={tucked}
      setTucked={setTucked}
      // Der Mushaf läuft über die Suren hinweg: dieselbe Seite, nur die nächste Sure.
      onOtherSurah={(id, v) => router.setParams({ id: String(id), verse: String(v) })}
    />
  );
}

function SurahNotFound() {
  const t = useTheme();
  const router = useRouter();
  return (
    <View style={[styles.flex, { backgroundColor: t.colors.bg, padding: t.space.lg, gap: t.space.md }]}>
      <Stack.Screen options={{ title: 'Sure' }} />
      <Text style={[t.type.title3, { color: t.colors.ink }]}>Diese Sure gibt es nicht</Text>
      <Text style={[t.type.body, { color: t.colors.inkMuted }]}>Es gibt die Suren 1 bis 114.</Text>
      <Button label="Zur Übersicht" onPress={() => router.replace('/')} />
    </View>
  );
}

interface SurahViewProps {
  surah: number;
  verseParam: number | null;
  mode: Mode;
  setMode: (mode: Mode) => void;
  tucked: boolean;
  setTucked: (tucked: boolean) => void;
  onOtherSurah: (surah: number, verse: number) => void;
}

function SurahView({ surah, verseParam, mode, setMode, tucked, setTucked, onOtherSurah }: SurahViewProps) {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const progress = useProgress();
  const { markLearned, unmarkLearned, setLastPosition, isLearned } = progress;
  const { settings } = useSettings();

  const info = useMemo(() => getSurah(surah), [surah]);
  const words = useMemo(() => getVerseWords(surah), [surah]);
  const wordCounts = useMemo(() => words.map((w) => w.length), [words]);
  const verseCount = words.length;
  const clampVerse = useCallback((v: number) => Math.min(Math.max(1, Math.trunc(v)), verseCount), [verseCount]);

  const speechSupported = isSpeechSupported();
  const { state: model } = useModelState();

  // ----- Zustand -------------------------------------------------------------
  const [startVerse, setStartVerse] = useState(() =>
    clampVerse(
      verseParam ?? (progress.lastPosition && progress.lastPosition.surah === surah ? progress.lastPosition.verse : 1),
    ),
  );
  const [busy, setBusy] = useState(false);
  /** Die Fehlerliste steht gerade da */
  const [reviewing, setReviewing] = useState(false);
  /** Kurze Meldung über der Leiste */
  const [toast, setToast] = useState<string | null>(null);
  // Üben
  const [practiceResult, setPracticeResult] = useState<AlignmentResult | null>(null);
  /** Live-Zwischenstand während der Aufnahme (hat Vorrang vor dem letzten Ergebnis). */
  const [liveResult, setLiveResult] = useState<AlignmentResult | null>(null);
  // Auswendig
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(EMPTY_SET);
  /** Was beim Aufsagen nicht stimmte, je Wort */
  const [notes, setNotes] = useState<ReadonlyMap<string, WordStatus>>(NO_NOTES);
  const [lastAttempt, setLastAttempt] = useState<{ result: AlignmentResult; attempt: MemorizeAttempt; helped: number[] } | null>(null);
  const [checkVerse, setCheckVerse] = useState<number | null>(null);
  /** Verse, bei denen „Tipp“ oder „Vers zeigen“ geholfen hat: zählen erst ohne Hilfe als gelernt. */
  const helpedVerses = useRef(new Set<number>());
  /** Hier wurde schon einmal aufgesagt: Die nächste Aufnahme verdeckt neu. */
  const attempted = useRef(false);

  const revealedRef = useRef(revealed);
  useLayoutEffect(() => {
    revealedRef.current = revealed;
  }, [revealed]);

  // ----- Hören: Wort antippen, ganze Sure vom Scheich, Mitlesen ----------------
  const wordAudio = useWordAudio();
  /** Eigene Aufnahme zum letzten Ergebnis, eine Stelle nach der anderen. */
  const ownAudio = useOwnAudio();
  const recitation = useRecitationPlayer({ surah, reciterId: settings.reciterId });
  const { stop: stopRecitation, seekToVerse } = recitation;
  const { playWord, stop: stopWord } = wordAudio;
  const { play: playOwn, stop: stopOwn } = ownAudio;
  const recitationActive = recitation.phase !== 'idle';

  // Während Aufnahme/Auswertung nichts abspielen (stoppt laufende Wiedergabe sofort).
  useEffect(() => {
    setRecordingActive(busy);
  }, [busy]);
  useEffect(() => () => setRecordingActive(false), []);

  // ----- Seiten ----------------------------------------------------------------
  const [page, setPage] = useState(() => pageOf(surah, startVerse));
  const goToVerse = useCallback((v: number) => setPage(pageOf(surah, v)), [surah]);
  /** Blättert beim Anhören mit, bis man selbst blättert, und wieder, sobald die Stelle im Bild ist. */
  const following = useRef(true);
  const turned = useRef<(page: number) => void>(() => {});
  const onTurn = useCallback((next: number) => turned.current(next), []);

  // ----- Modus ---------------------------------------------------------------
  const resetMemorize = useCallback(() => {
    setRevealed(EMPTY_SET);
    setNotes(NO_NOTES);
    helpedVerses.current = new Set();
    attempted.current = false;
    setLastAttempt(null);
    setCheckVerse(null);
  }, []);

  const changeMode = useCallback(
    (next: Mode) => {
      if (busy) return;
      // Moduswechsel beendet jedes Abspielen.
      stopRecitation();
      stopWord();
      stopOwn();
      setMode(next);
      setPracticeResult(null);
      setLiveResult(null);
      resetMemorize();
    },
    [busy, resetMemorize, setMode, stopOwn, stopRecitation, stopWord],
  );

  // ----- Vers antippen ---------------------------------------------------------
  const pressHandler = useRef<(v: number) => void>(() => {});
  const otherSurah = useRef<(surah: number, verse: number) => void>(() => {});
  function handleVersePress(v: number) {
    if (busy) return;
    const count = wordCounts[v - 1] ?? 0;
    if (mode === 'memorize' && v >= startVerse && !isVerseRevealed(revealed, v, count)) {
      // Verdeckter Vers: zum Nachsehen aufdecken, dann sagt man selbst, ob man ihn konnte.
      if (checkVerse === null) {
        setRevealed((prev) => revealVerse(prev, v, count));
        setCheckVerse(v);
      }
      return;
    }
    setStartVerse(v);
    setLastPosition(surah, v);
    if (mode === 'read') {
      setPracticeResult(null);
      setLiveResult(null);
    }
    if (mode === 'memorize') resetMemorize();
    // Läuft schon eine Rezitation, springt sie zum angetippten Vers.
    if (recitationActive) seekToVerse(v);
  }
  useLayoutEffect(() => {
    pressHandler.current = handleVersePress;
    otherSurah.current = (s, v) => {
      if (busy) return;
      setLastPosition(s, v);
      onOtherSurah(s, v);
    };
    turned.current = (next) => {
      setPage(next);
      following.current = false;
      // Solange etwas läuft oder ein Ergebnis dasteht, ist es nur Nachschlagen.
      if (busy || recitationActive || reviewing) return;
      const parts = pageParts(next);
      const own = parts.find((x) => x.surah === surah);
      if (mode === 'memorize' && (own || revealed.size > 0)) return;
      if (!own) otherSurah.current(parts[0].surah, parts[0].from);
      else if (pageOf(surah, startVerse) !== next) {
        setStartVerse(own.from);
        setLastPosition(surah, own.from);
      }
    };
  });
  const onVersePress = useCallback(
    (s: number, v: number) => {
      if (s === surah) pressHandler.current(v);
      else otherSurah.current(s, v);
    },
    [surah],
  );

  // ----- Wort antippen -----------------------------------------------------------
  const wordPressHandler = useRef<(v: number, i: number) => void>(() => {});
  function handleWordPress(v: number, i: number) {
    if (busy) return;
    // Auswendig: Das Wort zu hören verriete die Lösung. Beim Anhören springt der Scheich zum Vers.
    if (mode === 'memorize' || recitationActive) {
      pressHandler.current(v);
      return;
    }
    playWord({ surah, verse: v, wordIndex: i });
    // Ohne Ergebnis zeigt das Wort auch, wo man beginnen will (sonst ginge das Ergebnis verloren).
    if (!reviewing && v !== startVerse) pressHandler.current(v);
  }
  useLayoutEffect(() => {
    wordPressHandler.current = handleWordPress;
  });
  /** Für alle Zeilen dieselbe Funktion – sonst würde jede Zeile bei jeder Änderung neu gezeichnet. */
  const onWordPress = useCallback(
    (s: number, v: number, i: number) => {
      if (s === surah) wordPressHandler.current(v, i);
      else otherSurah.current(s, v);
    },
    [surah],
  );
  const playMistake = useCallback((v: number, i: number) => playWord({ surah, verse: v, wordIndex: i }), [playWord, surah]);

  // ----- Anhören: Die Seite blättert mit -----------------------------------------
  const followVerse = recitation.highlight?.verse ?? null;
  useEffect(() => {
    if (followVerse === null) {
      following.current = true;
      return;
    }
    if (pageOf(surah, followVerse) === page) following.current = true;
    else if (following.current) goToVerse(followVerse);
  }, [followVerse, goToVerse, page, surah]);

  /** Angehalten: Hier geht es weiter. */
  const stopListening = useCallback(() => {
    if (followVerse !== null) {
      setStartVerse(followVerse);
      setLastPosition(surah, followVerse);
      goToVerse(followVerse);
    }
    stopRecitation();
  }, [followVerse, goToVerse, setLastPosition, stopRecitation, surah]);

  // ----- Live-Rückmeldung (beide Rezitier-Modi) -----------------------------------
  const followLiveVerse = useCallback(
    (update: LiveFeedbackUpdate | null) => {
      if (update && update.currentVerse !== null) goToVerse(update.currentVerse);
    },
    [goToVerse],
  );

  // ----- Üben ------------------------------------------------------------------
  const shownResult = liveResult ?? practiceResult;
  const statusMap = useMemo(() => (shownResult ? statusesByVerse(shownResult) : null), [shownResult]);

  /** Die Markierungen bleiben stehen, bis man neu aufnimmt oder woanders beginnt. */
  const onPracticeResult = useCallback(
    (result: AlignmentResult | null) => {
      if (result) setPracticeResult(result);
      // Liste zu: Die Aufnahme dazu ist dann vielleicht schon gelöscht.
      else stopOwn();
    },
    [stopOwn],
  );
  const onPracticeLive = useCallback(
    (update: LiveFeedbackUpdate | null) => {
      setLiveResult(update ? update.display : null);
      followLiveVerse(update);
    },
    [followLiveVerse],
  );

  const continueFrom = useCallback(
    (v: number) => {
      const target = clampVerse(v);
      setStartVerse(target);
      setLastPosition(surah, target);
      goToVerse(target);
    },
    [clampVerse, goToVerse, setLastPosition, surah],
  );

  // ----- Auswendig ---------------------------------------------------------------
  /**
   * Aufgedeckt VOR der laufenden Runde. Live werden richtig gesagte Wörter schon
   * während der Aufnahme aufgedeckt; das Endergebnis setzt dann auf diesem Stand
   * auf (zählt neue Wörter richtig, und es entscheidet am Ende allein).
   */
  const roundBase = useRef<ReadonlySet<string> | null>(null);

  /** Welches Wort beim Aufsagen als Nächstes dran ist */
  const here = useRef<LiveFeedbackUpdate['here']>(null);
  /** Während der Aufnahme gezeigt bekommen: zählt als Fehler. */
  const helpedWords = useRef(new Map<string, 'missing'>());
  const getHelped = useCallback(() => helpedWords.current, []);

  /** Nicht gewusst: das nächste Wort oder den Rest des Verses zeigen und weitermachen. */
  const helpOut = useCallback(
    (how: 'word' | 'verse') => {
      const at = here.current;
      const next = nextHiddenWord(wordCounts, at?.verse ?? startVerse, at ? new Set([...revealedRef.current, ...Array.from({ length: at.wordIndex }, (_, i) => wordKey(at.verse, i))]) : revealedRef.current);
      if (!next) return;
      const keys = Array.from({ length: how === 'word' ? 1 : (wordCounts[next.verse - 1] ?? 0) - next.wordIndex }, (_, i) => wordKey(next.verse, next.wordIndex + i)).filter(
        (key) => !revealedRef.current.has(key),
      );
      for (const key of keys) helpedWords.current.set(key, 'missing');
      setRevealed((prev) => new Set([...prev, ...keys]));
      setNotes((prev) => new Map([...prev, ...keys.map((key) => [key, 'missing'] as const)]));
      goToVerse(next.verse);
    },
    [goToVerse, startVerse, wordCounts],
  );

  const onMemorizeLive = useCallback(
    (update: LiveFeedbackUpdate | null) => {
      followLiveVerse(update);
      if (!update) {
        roundBase.current = null;
        return;
      }
      if (roundBase.current === null) roundBase.current = revealedRef.current;
      const { words } = update.display;
      // Ein ganz übersprungener Vers bleibt verdeckt, seine Striche werden farbig.
      const said = new Set(words.filter((w) => w.status !== 'missing' && w.status !== 'pending').map((w) => w.verse));
      const seen = [...update.passed];
      here.current = update.here;
      const marks = new Map<string, WordStatus>(helpedWords.current);
      for (const w of words) {
        const key = wordKey(w.verse, w.wordIndex);
        if (w.status === 'pending') continue;
        if (w.status !== 'correct') marks.set(key, w.status);
        if (said.has(w.verse)) seen.push(key);
      }
      setNotes(marks);
      const base = revealedRef.current;
      if (seen.some((k) => !base.has(k))) setRevealed((prev) => new Set([...prev, ...seen]));
    },
    [followLiveVerse],
  );

  const onMemorizeResult = useCallback(
    (result: AlignmentResult | null) => {
      onPracticeResult(result);
      if (!result) return;
      const base = roundBase.current ?? revealedRef.current;
      roundBase.current = null;
      const attempt = applyMemorizeAttempt(base, result);
      setRevealed(attempt.revealed);
      const helped = attempt.completedVerses.filter((v) => helpedVerses.current.has(v));
      setLastAttempt({ result, attempt, helped });
      for (const v of attempt.completedVerses) if (!helped.includes(v)) markLearned(surah, v);
      setNotes(attempt.notes);
    },
    [markLearned, onPracticeResult, surah],
  );

  const lastHintVerse = useRef<number | null>(null);
  const giveHint = useCallback(() => {
    const next = nextHiddenWord(wordCounts, startVerse, revealedRef.current);
    if (!next) return;
    helpedVerses.current.add(next.verse);
    setRevealed((prev) => new Set(prev).add(wordKey(next.verse, next.wordIndex)));
    if (next.verse !== startVerse && next.verse !== lastHintVerse.current) goToVerse(next.verse);
    lastHintVerse.current = next.verse;
  }, [goToVerse, startVerse, wordCounts]);

  const showNextVerse = useCallback(() => {
    const v = firstHiddenVerse(wordCounts, startVerse, revealedRef.current);
    if (v === null) return;
    helpedVerses.current.add(v);
    setRevealed((prev) => revealVerse(prev, v, wordCounts[v - 1] ?? 0));
  }, [startVerse, wordCounts]);

  const hintAvailable = useMemo(
    () => nextHiddenWord(wordCounts, startVerse, revealed) !== null,
    [revealed, startVerse, wordCounts],
  );

  const onKnew = useCallback(
    (v: number) => {
      markLearned(surah, v);
      setCheckVerse(null);
      if (v === startVerse) {
        const next = firstHiddenVerse(wordCounts, v + 1, revealedRef.current);
        if (next !== null) {
          setStartVerse(next);
          setLastPosition(surah, next);
          goToVerse(next);
        }
      }
    },
    [markLearned, goToVerse, setLastPosition, startVerse, surah, wordCounts],
  );

  /** Eine neue Aufnahme beginnt mit einer sauberen Seite. Beim Verdecken ist ab dem Startvers wieder alles verdeckt. */
  const onBusyChange = useCallback(
    (on: boolean) => {
      setBusy(on);
      if (!on) return;
      setToast(null);
      setPracticeResult(null);
      setLiveResult(null);
      here.current = null;
      helpedWords.current = new Map();
      if (attempted.current && mode === 'memorize') {
        helpedVerses.current.clear();
        setRevealed((prev) => new Set([...prev].filter((key) => Number(key.split(':')[0]) < startVerse)));
        setNotes(NO_NOTES);
      }
      attempted.current = true;
    },
    [mode, startVerse],
  );

  const onAgainVerse = useCallback(
    (v: number) => {
      setRevealed((prev) => hideVerse(prev, v, wordCounts[v - 1] ?? 0));
      setCheckVerse(null);
      // Selbst gesagt, dass es noch nicht sitzt.
      unmarkLearned(surah, v);
    },
    [surah, unmarkLearned, wordCounts],
  );

  // ----- Seite zeichnen --------------------------------------------------------
  const verseHint = mode === 'memorize' ? 'Verdeckten Vers aufdecken oder hier beginnen' : 'Hier beginnen';
  const highlight = recitation.highlight;
  const playingKey = wordAudio.playingKey;
  const marksFor = useCallback(
    (v: number): WordMark[] | null => {
      const count = wordCounts[v - 1] ?? 0;
      if (mode === 'memorize') return memorizeMarks(v, count, startVerse, revealed, notes);
      return statusMap ? practiceMarks(statusMap.get(v), count) : null;
    },
    [notes, mode, revealed, startVerse, statusMap, wordCounts],
  );
  const active = useMemo(() => (highlight?.words ? { verse: highlight.verse, words: highlight.words } : null), [highlight]);
  const sounding = useMemo(() => {
    const [v, w] = playingKey?.split(':').map(Number) ?? [];
    return v ? { verse: v, word: w } : null;
  }, [playingKey]);

  // ----- Platz ------------------------------------------------------------------
  const { width, height } = useWindowDimensions();
  const allRevealed = mode === 'memorize' && !hintAvailable && checkVerse === null;
  /** Beim Rezitieren und Anhören bleiben nur die Seite und eine schmale Leiste. */
  const immersive = (busy && !reviewing) || recitationActive;
  /** Zum Lesen weggetippt. Eine Frage oder ein Ergebnis zeigt sich trotzdem. */
  const reading = tucked && !immersive && checkVerse === null && !allRevealed;
  const bare = immersive || reading;
  // Der Strich am unteren Rand des iPhones braucht weniger Platz, als das System freihält.
  const bottomInset = Math.max(4, insets.bottom - 12);
  const top = insets.top + (bare ? HEAD : TOP_BAR);
  const room = Math.round(height - top - (reading ? FOOT : BAR_HEIGHT) - bottomInset);
  const [dockHeight, setDockHeight] = useState(0);
  // Ein hohes Ergebnis-Blatt verdeckt sonst die Punkte: Dann wird die Seite kleiner gezeigt, aber nicht neu umbrochen.
  const scale = bare ? 1 : Math.min(1, Math.max(MIN_SCALE, (height - top - dockHeight) / room));
  const [look] = useState(() => ({ scale: new Animated.Value(1), bars: new Animated.Value(bare ? 0 : 1) }));
  useEffect(() => {
    const to = (value: Animated.Value, toValue: number) => Animated.timing(value, { toValue, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    Animated.parallel([to(look.scale, scale), to(look.bars, bare ? 0 : 1)]).start();
  }, [bare, look, scale]);

  const renderPage = useCallback(
    (item: number) => (
      <MushafPage
        page={item}
        width={width}
        room={room}
        scale={settings.fontScale}
        surah={surah}
        start={recitationActive ? (highlight?.verse ?? startVerse) : startVerse}
        marksFor={marksFor}
        active={active}
        sounding={sounding}
        isLearned={isLearned}
        onWordPress={onWordPress}
        onVersePress={onVersePress}
        verseHint={verseHint}
      />
    ),
    [active, highlight?.verse, isLearned, marksFor, onVersePress, onWordPress, recitationActive, settings.fontScale, sounding, startVerse, surah, verseHint, width, room],
  );

  const onPage = useMemo(() => {
    const [first] = pageParts(page);
    return { name: getSurah(first.surah).nameTransliterated, juz: juzOf(first.surah, first.from) };
  }, [page]);
  const clearToast = useCallback(() => setToast(null), []);
  const previewMessage = recitationActive ? null : recitation.error;

  // ----- Unterer Bereich ---------------------------------------------------------
  const readyModel = speechSupported && model.kind === 'ready' ? model.path : null;
  const noSpeech = !speechSupported || model.kind === 'unsupported';
  const before = (
    <>
      {mode === 'memorize' ? (
        <BarAction icon="hint" label="Tipp" onPress={giveHint} disabled={!hintAvailable} accessibilityHint="Deckt das nächste Wort auf" />
      ) : (
        <BarAction
          icon="ear"
          label="Anhören"
          accessibilityLabel={`Ab Vers ${startVerse} anhören`}
          accessibilityHint={`Rezitation von ${recitation.reciter.name}`}
          onPress={() => void recitation.play(startVerse)}
        />
      )}
      <BarAction
        icon={mode === 'memorize' ? 'eyeOff' : 'eye'}
        label={mode === 'memorize' ? 'Aufdecken' : 'Verdecken'}
        on={mode === 'memorize'}
        onPress={() => changeMode(mode === 'memorize' ? 'read' : 'memorize')}
        accessibilityHint={mode === 'memorize' ? 'Zeigt den Text wieder' : 'Verdeckt ab dem gewählten Vers alles, zum Abfragen'}
      />
    </>
  );
  const after = (
    <>
      {mode === 'memorize' ? (
        <BarAction icon="book" label="Vers zeigen" onPress={showNextVerse} disabled={!hintAvailable} accessibilityHint="Deckt den nächsten verdeckten Vers auf" />
      ) : (
        <BarAction
          icon="person"
          label={reciterShortLabel(recitation.reciter)}
          accessibilityLabel={`Rezitator ändern, jetzt ${recitation.reciter.name}`}
          onPress={() => router.push('/reciters')}
        />
      )}
      <BarAction icon="chevronDown" label="Ausblenden" onPress={() => setTucked(true)} accessibilityHint="Zeigt nur noch die Seite. Die Seitenzahl unten holt die Leiste zurück" />
    </>
  );

  /** In beiden Modi gleich: nach der Aufnahme */
  const review = {
    onNotice: setToast,
    onKeep: onPracticeResult,
    onReview: setReviewing,
    renderReview: (mistakes: Mistake[], close: () => void, recordingUri: string | null, checking: boolean) => (
      <ReviewSheet
        mistakes={mistakes}
        checking={checking}
        onClose={close}
        onPlayWord={playMistake}
        soundingKey={playingKey}
        onPlayOwn={recordingUri ? (clip, key) => playOwn(recordingUri, key, clip) : undefined}
        onStopOwn={stopOwn}
        ownKey={ownAudio.playingKey}
      />
    ),
  };

  let panel: ReactNode;
  if (recitationActive) {
    panel = <RecitationPlayerBar player={{ ...recitation, stop: stopListening }} onChangeReciter={() => router.push('/reciters')} />;
  } else if (checkVerse !== null) {
    panel = (
      <View style={{ gap: t.space.sm, paddingHorizontal: t.space.lg, paddingVertical: t.space.sm }}>
        <Text style={[t.type.headline, styles.centered, { color: t.colors.ink }]} maxFontSizeMultiplier={1.3}>
          Vers {checkVerse}: Konntest du ihn?
        </Text>
        <View style={styles.pair}>
          <Button label="Noch nicht" variant="secondary" icon="retry" onPress={() => onAgainVerse(checkVerse)} style={styles.flex} />
          <Button label="Konnte" icon="check" onPress={() => onKnew(checkVerse)} style={styles.flex} />
        </View>
      </View>
    );
  } else if (allRevealed && !busy && lastAttempt === null) {
    panel = (
      <View style={{ paddingHorizontal: t.space.lg, paddingTop: t.space.sm }}>
        <GateMessage icon="checkCircle" title="Alles aufgedeckt" text="">
          <Button label="Wieder verdecken" icon="eyeOff" onPress={resetMemorize} />
          <Button label="Fertig" variant="plain" onPress={() => changeMode('read')} />
        </GateMessage>
      </View>
    );
  } else if (readyModel === null) {
    // Anhören und Verdecken gehen immer. Das Mikrofon führt erst zum Laden der Spracherkennung.
    panel = (
      <View style={{ gap: t.space.xs }}>
        {noSpeech ? (
          <Text style={[t.type.footnote, styles.centered, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.3}>
            {unsupportedReason()}
          </Text>
        ) : null}
        <RecordButton status="idle" level={0} durationMs={0} disabled={noSpeech} onPress={() => router.push('/setup')} before={before} after={after} />
      </View>
    );
  } else if (mode === 'memorize') {
    panel = (
      <RecitePanel
        // Eigener `key` je Modus: sonst bliebe das Ergebnis des anderen Modus stehen.
        key="memorize"
        surah={surah}
        startVerse={startVerse}
        modelPath={readyModel}
        onResult={onMemorizeResult}
        onLive={onMemorizeLive}
        onBusyChange={onBusyChange}
        before={before}
        after={after}
        hidden
        help={{
          left: <BarAction icon="hint" label="Tipp" onPress={() => helpOut('word')} accessibilityHint="Zeigt das nächste Wort, es zählt als Fehler" />,
          right: <BarAction icon="book" label="Vers zeigen" onPress={() => helpOut('verse')} accessibilityHint="Zeigt den Rest des Verses, danach geht es mit dem nächsten weiter" />,
        }}
        helped={getHelped}
        {...review}
      />
    );
  } else {
    panel = (
      <RecitePanel
        key="read"
        surah={surah}
        startVerse={startVerse}
        modelPath={readyModel}
        onResult={onPracticeResult}
        onLive={onPracticeLive}
        onBusyChange={onBusyChange}
        before={before}
        after={after}
        {...review}
      />
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.bg }]}>
      <Stack.Screen options={{ title: `${info.nameTransliterated}, Seite ${page}`, headerShown: false }} />
      <Animated.View
        style={[styles.pager, { top, height: room, transform: [{ scale: look.scale }] }]}>
        <PagePager page={page} onTurn={onTurn} renderPage={renderPage} width={width} enabled={!busy || reviewing} />
      </Animated.View>

      {bare ? (
        <View style={[styles.head, { top: insets.top }]}>
          <Text style={[styles.small, { color: t.colors.inkMuted, fontFamily: t.fonts.regular }]} allowFontScaling={false}>
            {onPage.name}
          </Text>
          {immersive ? (
            <Text style={[styles.small, { color: t.colors.inkMuted, fontFamily: t.fonts.regular }]} allowFontScaling={false}>
              Seite {page}
            </Text>
          ) : null}
          <Text style={[styles.small, { color: t.colors.inkMuted, fontFamily: t.fonts.regular }]} allowFontScaling={false}>
            Juz {onPage.juz}
          </Text>
        </View>
      ) : null}

      <Animated.View
        pointerEvents={bare ? 'none' : 'auto'}
        accessibilityElementsHidden={bare}
        importantForAccessibility={bare ? 'no-hide-descendants' : 'auto'}
        style={[
          styles.top,
          {
            paddingTop: insets.top,
            height: insets.top + TOP_BAR,
            backgroundColor: t.colors.band,
            opacity: look.bars,
            transform: [{ translateY: look.bars.interpolate({ inputRange: [0, 1], outputRange: [-TOP_BAR, 0] }) }],
          },
        ]}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          accessibilityLabel="Zur Suren-Liste"
          style={({ pressed }) => [styles.topButton, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name="chevronLeft" size={26} color={t.colors.onBand} />
        </Pressable>
        <Text style={[t.type.headline, styles.topTitle, { color: t.colors.onBand }]} accessibilityRole="header" maxFontSizeMultiplier={1.2} numberOfLines={1}>
          {onPage.name} · Seite {page}
        </Text>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Einstellungen"
          style={({ pressed }) => [styles.topButton, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name="settings" size={23} color={t.colors.onBand} />
        </Pressable>
      </Animated.View>

      <View
        onLayout={(e) => {
          if (!bare) setDockHeight(Math.round(e.nativeEvent.layout.height));
        }}
        pointerEvents="box-none"
        style={[
          styles.dock,
          { paddingBottom: bottomInset },
          bare ? { paddingHorizontal: t.space.sm } : { backgroundColor: t.colors.band },
        ]}>
        <View style={styles.notice}>
          <AudioNotice
            message={ownAudio.error ?? wordAudio.error ?? previewMessage ?? toast}
            onDismiss={ownAudio.error ? ownAudio.clearError : wordAudio.error ? wordAudio.clearError : previewMessage ? recitation.clearMessages : clearToast}
          />
        </View>
        {reading ? (
          <Pressable
            onPress={() => setTucked(false)}
            accessibilityRole="button"
            accessibilityLabel={`Seite ${page}, Leiste zeigen`}
            hitSlop={{ top: 10, bottom: 16, left: 60, right: 60 }}
            style={({ pressed }) => [styles.foot, { opacity: pressed ? 0.6 : 1 }]}>
            <View style={[styles.pill, { backgroundColor: t.colors.band }]}>
              <Text style={[styles.small, styles.digits, { color: t.colors.onBand, fontFamily: t.fonts.bold }]} allowFontScaling={false}>
                {page}
              </Text>
              <Icon name="chevronUp" size={18} color={t.colors.onBand} />
            </View>
          </Pressable>
        ) : (
          panel
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centered: { textAlign: 'center' },
  pair: { flexDirection: 'row', gap: 12 },
  pager: {
    position: 'absolute',
    left: 0,
    right: 0,
    transformOrigin: 'top',
  },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  topButton: {
    width: 52,
    height: TOP_BAR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
  },
  head: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: HEAD,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  small: {
    fontSize: 13,
    lineHeight: 18,
  },
  digits: {
    fontVariant: ['tabular-nums'],
  },
  foot: {
    height: FOOT,
    alignSelf: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 26,
    borderRadius: 13,
    paddingLeft: 14,
    paddingRight: 9,
  },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  /** Schwebt über dem Dock, ohne dessen Höhe zu ändern. */
  notice: {
    position: 'absolute',
    bottom: '100%',
    marginBottom: 8,
    left: 16,
    right: 16,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
});
