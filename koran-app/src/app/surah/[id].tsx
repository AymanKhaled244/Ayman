import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { reciterShortLabel, setRecordingActive } from '@/audio';
import { useOwnAudio } from '@/audio/useOwnAudio';
import { useRecitationPlayer } from '@/audio/useRecitationPlayer';
import { useWordAudio } from '@/audio/useWordAudio';
import { AudioNotice } from '@/components/audio/AudioNotice';
import { RecitationPlayerBar } from '@/components/audio/RecitationPlayerBar';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { GateMessage } from '@/components/ModelGate';
import { MushafPage } from '@/components/MushafPage';
import { RecitePanel } from '@/components/RecitePanel';
import { RecordButton } from '@/components/RecordButton';
import { MemorizeSummary, ResultSummary } from '@/components/ResultSummary';
import { RoundAction } from '@/components/RoundAction';
import { getSurah, getVerseWords } from '@/quran';
import { PAGE_COUNT, pageOf, pageParts } from '@/quran/pages';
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
  nextStartVerse,
  revealVerse,
  statusesByVerse,
  summarizeResult,
  wordKey,
  type MemorizeAttempt,
} from '@/state/recitationSession';
import { memorizeMarks, practiceMarks, type WordMark } from '@/state/wordMarks';
import { useTheme } from '@/theme';
import type { AlignmentResult } from '@/types';

/** `memorize`: ab dem gewählten Vers ist alles verdeckt */
type Mode = 'read' | 'memorize';

const TOP_BAR = 48;
/** Platz unter der Seite im Vollbild, für den Stopp-Knopf oder die Abspiel-Leiste */
const LIVE_BAR = 76;
/** Kleiner wird die Seite nicht; ein hohes Ergebnis-Blatt verdeckt dann ihr unteres Ende. */
const MIN_SCALE = 0.74;

const PAGES: readonly number[] = Array.from({ length: PAGE_COUNT }, (_, i) => i + 1);
/** Eine Seite gilt als aufgeschlagen, wenn mehr als die Hälfte zu sehen ist. */
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 60 };

const EMPTY_SET: ReadonlySet<string> = new Set();
const FLASH_MS = 1800;
export default function SurahScreen() {
  const params = useLocalSearchParams<{ id?: string; verse?: string }>();
  const surah = Number(params.id);
  const verse = params.verse ? Number(params.verse) : NaN;
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('read');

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
  onOtherSurah: (surah: number, verse: number) => void;
}

function SurahView({ surah, verseParam, mode, setMode, onOtherSurah }: SurahViewProps) {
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
  // Üben
  const [practiceResult, setPracticeResult] = useState<AlignmentResult | null>(null);
  /** Live-Zwischenstand während der Aufnahme (hat Vorrang vor dem letzten Ergebnis). */
  const [liveResult, setLiveResult] = useState<AlignmentResult | null>(null);
  // Auswendig
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(EMPTY_SET);
  const [flash, setFlash] = useState<ReadonlySet<string>>(EMPTY_SET);
  const [lastAttempt, setLastAttempt] = useState<{ result: AlignmentResult; attempt: MemorizeAttempt; helped: number[] } | null>(null);
  const [checkVerse, setCheckVerse] = useState<number | null>(null);
  /** Verse, bei denen „Tipp“ oder „Vers zeigen“ geholfen hat: zählen erst ohne Hilfe als gelernt. */
  const helpedVerses = useRef(new Set<number>());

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
  const listRef = useRef<FlatList<number>>(null);
  const [page, setPage] = useState(() => pageOf(surah, startVerse));
  const pageRef = useRef(page);

  const goToPage = useCallback((next: number) => {
    const from = pageRef.current;
    if (next === from) return;
    pageRef.current = next;
    setPage(next);
    // Nur zur Nachbarseite wird geblättert. Ein weiter Sprung liefe sichtbar durch alle Seiten dazwischen.
    listRef.current?.scrollToIndex({ index: next - 1, animated: Math.abs(next - from) === 1 });
  }, []);
  const goToVerse = useCallback((v: number) => goToPage(pageOf(surah, v)), [goToPage, surah]);

  /** Blättert beim Anhören mit, bis man selbst blättert, und wieder, sobald die Stelle im Bild ist. */
  const following = useRef(true);
  const turned = useRef<(page: number) => void>(() => {});
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const shown = viewableItems.length === 1 ? (viewableItems[0].item as number) : null;
    if (shown !== null && shown !== pageRef.current) turned.current(shown);
  }, []);
  /** Erst ab dem eigenen Wischen zählt eine andere Seite als geblättert. */
  const swiping = useRef(false);

  // ----- Modus ---  // ----- Modus ---------------------------------------------------------------
  const resetMemorize = useCallback(() => {
    setRevealed(EMPTY_SET);
    setFlash(EMPTY_SET);
    helpedVerses.current = new Set();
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
      if (!swiping.current) return;
      pageRef.current = next;
      setPage(next);
      following.current = false;
      // Solange etwas läuft oder ein Ergebnis dasteht, ist es nur Nachschlagen.
      if (busy || recitationActive || practiceResult || liveResult) return;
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
    if (!liveResult && !practiceResult && v !== startVerse) pressHandler.current(v);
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
    if (pageOf(surah, followVerse) === pageRef.current) following.current = true;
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

  const onPracticeResult = useCallback(
    (result: AlignmentResult | null) => {
      setPracticeResult(result);
      // Ergebnis verlassen: Die Aufnahme dazu ist dann vielleicht schon gelöscht.
      if (!result) stopOwn();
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
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const flashKeys = useCallback((keys: readonly string[]) => {
    if (keys.length === 0) return;
    setFlash(new Set(keys));
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(EMPTY_SET), FLASH_MS);
  }, []);

  /**
   * Aufgedeckt VOR der laufenden Runde. Live werden richtig gesagte Wörter schon
   * während der Aufnahme aufgedeckt; das Endergebnis setzt dann auf diesem Stand
   * auf (zählt neue Wörter richtig, und es entscheidet am Ende allein).
   */
  const roundBase = useRef<ReadonlySet<string> | null>(null);

  const onMemorizeLive = useCallback(
    (update: LiveFeedbackUpdate | null) => {
      followLiveVerse(update);
      if (!update) {
        roundBase.current = null;
        return;
      }
      if (roundBase.current === null) roundBase.current = revealedRef.current;
      const correct: string[] = [];
      for (const w of update.display.words) if (w.status === 'correct') correct.push(wordKey(w.verse, w.wordIndex));
      const base = revealedRef.current;
      if (correct.some((k) => !base.has(k))) {
        setRevealed((prev) => {
          const next = new Set(prev);
          for (const k of correct) next.add(k);
          return next;
        });
      }
      flashKeys(
        update.newMistakes
          .filter((m) => m.kind === 'wrong' && !base.has(m.key))
          .map((m) => wordKey(m.verse, m.wordIndex)),
      );
    },
    [flashKeys, followLiveVerse],
  );

  const onMemorizeResult = useCallback(
    (result: AlignmentResult | null) => {
      if (!result) return;
      const base = roundBase.current ?? revealedRef.current;
      roundBase.current = null;
      const attempt = applyMemorizeAttempt(base, result);
      setRevealed(attempt.revealed);
      const helped = attempt.completedVerses.filter((v) => helpedVerses.current.has(v));
      setLastAttempt({ result, attempt, helped });
      for (const v of attempt.completedVerses) if (!helped.includes(v)) markLearned(surah, v);
      flashKeys(attempt.wrongKeys);
    },
    [flashKeys, markLearned, surah],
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

  /** Mit Hilfe geschaffte Verse wieder verdecken, damit man sie ohne Hilfe aufsagt. */
  const hideHelped = useCallback(
    (verses: readonly number[]) => {
      for (const v of verses) helpedVerses.current.delete(v);
      setRevealed((prev) => verses.reduce<ReadonlySet<string>>((set, v) => hideVerse(set, v, wordCounts[v - 1] ?? 0), prev));
      continueFrom(verses[0]);
    },
    [continueFrom, wordCounts],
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
      if (mode === 'memorize') return memorizeMarks(v, count, startVerse, revealed, flash);
      return statusMap ? practiceMarks(statusMap.get(v), count) : null;
    },
    [flash, mode, revealed, startVerse, statusMap, wordCounts],
  );
  const active = useMemo(() => (highlight?.words ? { verse: highlight.verse, words: highlight.words } : null), [highlight]);
  const sounding = useMemo(() => {
    const [v, w] = playingKey?.split(':').map(Number) ?? [];
    return v ? { verse: v, word: w } : null;
  }, [playingKey]);

  // ----- Platz: Die Seite ist für das Vollbild eingepasst ---------------------------
  const { width, height } = useWindowDimensions();
  const room = Math.round(height - insets.top - insets.bottom - LIVE_BAR);
  /** Beim Rezitieren und Anhören verschwindet alles bis auf die Seite und einen Knopf. */
  const immersive = busy || recitationActive;
  const [dockHeight, setDockHeight] = useState(150);
  const scale = immersive ? 1 : Math.min(1, Math.max(MIN_SCALE, (height - insets.top - TOP_BAR - dockHeight) / room));
  const [look] = useState(() => ({ scale: new Animated.Value(scale), shift: new Animated.Value(TOP_BAR), bars: new Animated.Value(1) }));
  useEffect(() => {
    const to = (value: Animated.Value, toValue: number) => Animated.timing(value, { toValue, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    Animated.parallel([to(look.scale, scale), to(look.shift, immersive ? 0 : TOP_BAR), to(look.bars, immersive ? 0 : 1)]).start();
  }, [immersive, look, scale]);

  const renderPage = useCallback(
    ({ item }: { item: number }) => (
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

  const previewMessage = recitationActive ? null : recitation.error;

  // ----- Unterer Bereich ---------------------------------------------------------
  const readyModel = speechSupported && model.kind === 'ready' ? model.path : null;
  const noSpeech = !speechSupported || model.kind === 'unsupported';
  const hide = (
    <RoundAction
      icon={mode === 'memorize' ? 'eyeOff' : 'eye'}
      label={mode === 'memorize' ? 'Aufdecken' : 'Verdecken'}
      on={mode === 'memorize'}
      onPress={() => changeMode(mode === 'memorize' ? 'read' : 'memorize')}
      accessibilityHint={mode === 'memorize' ? 'Zeigt den Text wieder' : 'Verdeckt ab dem gewählten Vers alles, zum Abfragen'}
    />
  );
  const before =
    mode === 'memorize' ? (
      <RoundAction
        icon="hint"
        label="Tipp"
        onPress={giveHint}
        onLongPress={showNextVerse}
        disabled={!hintAvailable}
        accessibilityHint="Deckt das nächste Wort auf. Lange drücken: den ganzen Vers"
      />
    ) : (
      <RoundAction
        icon="ear"
        tone="accent"
        label={reciterShortLabel(recitation.reciter)}
        accessibilityLabel={`Ab Vers ${startVerse} anhören`}
        accessibilityHint={`Rezitation von ${recitation.reciter.name}`}
        onPress={() => void recitation.play(startVerse)}
        onLabel={() => router.push('/reciters')}
        labelHint={`Rezitator ändern, jetzt ${recitation.reciter.name}`}
      />
    );
  const allRevealed = mode === 'memorize' && !hintAvailable && checkVerse === null;

  let panel: ReactNode;
  if (recitationActive) {
    panel = <RecitationPlayerBar player={{ ...recitation, stop: stopListening }} onChangeReciter={() => router.push('/reciters')} />;
  } else if (checkVerse !== null) {
    panel = (
      <View style={{ gap: t.space.sm }}>
        <Text style={[t.type.headline, styles.centered, { color: t.colors.ink }]} maxFontSizeMultiplier={1.3}>
          Vers {checkVerse}: Konntest du ihn?
        </Text>
        <View style={styles.pair}>
          <Button label="Nochmal" variant="secondary" icon="retry" onPress={() => onAgainVerse(checkVerse)} style={styles.flex} />
          <Button label="Konnte ich" icon="check" onPress={() => onKnew(checkVerse)} style={styles.flex} />
        </View>
      </View>
    );
  } else if (allRevealed && !busy && lastAttempt === null) {
    panel = (
      <GateMessage icon="checkCircle" title="Alles aufgedeckt" text="">
        <Button label="Wieder verdecken" icon="eyeOff" onPress={resetMemorize} />
        <Button label="Fertig" variant="plain" onPress={() => changeMode('read')} />
      </GateMessage>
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
        <RecordButton status="idle" level={0} durationMs={0} disabled={noSpeech} onPress={() => router.push('/setup')} before={before} after={hide} />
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
        onBusyChange={setBusy}
        before={before}
        after={hide}
        renderResult={(result, from, again) => {
          // Im ersten Bild nach dem Ergebnis ist `revealed` evtl. noch der alte Stand.
          const fresh = lastAttempt && lastAttempt.result === result;
          const attempt = fresh ? lastAttempt.attempt : applyMemorizeAttempt(revealed, result);
          const after = fresh ? revealed : attempt.revealed;
          const helped = fresh ? lastAttempt.helped : [];
          return (
            <MemorizeSummary
              completedVerses={attempt.completedVerses}
              helpedVerses={helped}
              newlyRevealed={attempt.newlyRevealed}
              startVerse={from}
              nextVerse={firstHiddenVerse(wordCounts, from, after)}
              onAgain={() => {
                again();
                if (helped.length > 0) hideHelped(helped);
                else if (!hintAvailable) resetMemorize();
              }}
              onHint={giveHint}
              hintDisabled={!hintAvailable}
              onContinue={(v) => {
                again();
                continueFrom(v);
              }}
            />
          );
        }}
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
        onBusyChange={setBusy}
        before={before}
        after={hide}
        renderResult={(result, from, again, recordingUri) => (
          <ResultSummary
            summary={summarizeResult(result)}
            statuses={result.words.map((w) => w.status)}
            startVerse={from}
            nextVerse={nextStartVerse(result, verseCount)}
            skipToVerse={nextStartVerse(result, verseCount, from)}
            onAgain={() => {
              again();
              goToVerse(from);
            }}
            onContinue={continueFrom}
            onRestart={() => continueFrom(1)}
            onPlayWord={playMistake}
            soundingKey={playingKey}
            onPlayOwn={recordingUri ? (clip, key) => playOwn(recordingUri, key, clip) : undefined}
            onStopOwn={stopOwn}
            ownKey={ownAudio.playingKey}
          />
        )}
      />
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.bg }]}>
      <Stack.Screen options={{ title: `${info.nameTransliterated}, Seite ${page}`, headerShown: false }} />
      <Animated.View
        style={[styles.pager, { top: insets.top, height: room, transform: [{ translateY: look.shift }, { scale: look.scale }] }]}>
        <FlatList
          ref={listRef}
          data={PAGES}
          keyExtractor={String}
          renderItem={renderPage}
          horizontal
          pagingEnabled
          // Wie im Buch: Die nächste Seite liegt links.
          inverted
          scrollEnabled={!busy}
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={page - 1}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onScrollBeginDrag={() => (swiping.current = true)}
          onMomentumScrollEnd={() => (swiping.current = false)}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY_CONFIG}
          initialNumToRender={1}
          maxToRenderPerBatch={1}
          windowSize={3}
        />
      </Animated.View>

      <Animated.View
        pointerEvents={immersive ? 'none' : 'auto'}
        accessibilityElementsHidden={immersive}
        importantForAccessibility={immersive ? 'no-hide-descendants' : 'auto'}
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
          {info.nameTransliterated} · Seite {page}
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
          if (!immersive) setDockHeight(Math.round(e.nativeEvent.layout.height));
        }}
        pointerEvents="box-none"
        style={[
          styles.dock,
          immersive
            ? { paddingBottom: insets.bottom + 6, paddingHorizontal: t.space.sm }
            : {
                backgroundColor: t.colors.band,
                paddingHorizontal: t.space.lg,
                paddingTop: t.space.sm,
                paddingBottom: Math.max(insets.bottom, t.space.xs),
              },
        ]}>
        <View style={styles.notice}>
          <AudioNotice
            message={ownAudio.error ?? wordAudio.error ?? previewMessage}
            onDismiss={ownAudio.error ? ownAudio.clearError : wordAudio.error ? wordAudio.clearError : recitation.clearMessages}
          />
        </View>
        {panel}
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
