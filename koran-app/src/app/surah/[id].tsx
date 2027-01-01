import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, StyleSheet, Text, View, type LayoutChangeEvent, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { reciterShortLabel, setRecordingActive } from '@/audio';
import { useOwnAudio } from '@/audio/useOwnAudio';
import { useRecitationPlayer } from '@/audio/useRecitationPlayer';
import { useWordAudio } from '@/audio/useWordAudio';
import { AudioNotice } from '@/components/audio/AudioNotice';
import { ListenButton } from '@/components/audio/ListenButton';
import { RecitationPlayerBar } from '@/components/audio/RecitationPlayerBar';
import { Button } from '@/components/Button';
import { GateMessage, ModelGate } from '@/components/ModelGate';
import { MushafPage } from '@/components/MushafPage';
import { RecitePanel } from '@/components/RecitePanel';
import { RecordButton } from '@/components/RecordButton';
import { MemorizeSummary, ResultSummary } from '@/components/ResultSummary';
import { SegmentedControl, type SegmentOption } from '@/components/SegmentedControl';
import { SelfCheckPanel } from '@/components/SelfCheckPanel';
import { SmallAction } from '@/components/SmallAction';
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

type Mode = 'read' | 'memorize';

const MODES: readonly SegmentOption<Mode>[] = [
  { value: 'read', label: 'Lesen', accessibilityHint: 'Lesen, anhören und rezitieren' },
  { value: 'memorize', label: 'Auswendig', accessibilityHint: 'Verse verdeckt aufsagen' },
];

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
  const [preferSelfCheck, setPreferSelfCheck] = useState(false);
  const [selfCheckActive, setSelfCheckActive] = useState(false);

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
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);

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
    if (mode === 'memorize' && selfCheckActive && v >= startVerse) {
      // Selbst prüfen: verdeckten Vers zum Nachsehen aufdecken.
      if (!isVerseRevealed(revealed, v, count) && checkVerse === null) {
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
  const verseHint = mode === 'memorize' && selfCheckActive ? 'Verdeckten Vers aufdecken oder hier beginnen' : 'Hier beginnen';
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

  const idle = !busy && !recitationActive && !practiceResult && !lastAttempt;
  /** Platz der Seite, solange nichts läuft. Sonst änderte sich die Schrift mit jeder Leiste. */
  const onArea = useCallback(
    (e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      setArea((prev) => (prev && prev.width === width && (!idle || prev.height === height) ? prev : { width, height }));
    },
    [idle],
  );

  const renderPage = useCallback(
    ({ item }: { item: number }) => (
      <MushafPage
        page={item}
        width={area?.width ?? 0}
        room={area?.height ?? 0}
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
    [active, area, highlight?.verse, isLearned, marksFor, onVersePress, onWordPress, recitationActive, settings.fontScale, sounding, startVerse, surah, verseHint],
  );

  const previewMessage = recitationActive ? null : recitation.error;

  // ----- Unterer Bereich ---------------------------------------------------------
  let panel: ReactNode = null;
  if (mode === 'read') {
    const idleHint = `Ab Vers ${startVerse}. Für eine andere Stelle tippe den Vers an.`;
    const listen = (
      <ListenButton
        verse={startVerse}
        reciter={reciterShortLabel(recitation.reciter)}
        onPress={() => void recitation.play(startVerse)}
        onChangeReciter={() => router.push('/reciters')}
      />
    );
    if (recitationActive) {
      panel = (
        <RecitationPlayerBar
          player={{ ...recitation, stop: stopListening }}
          verseCount={verseCount}
          startVerse={startVerse}
          onChangeReciter={() => router.push('/reciters')}
        />
      );
    } else if (speechSupported && model.kind === 'ready') {
      panel = (
        // Eigener `key` je Modus: sonst bliebe das Ergebnis des anderen Modus stehen.
        <RecitePanel
          key="read"
surah={surah}
        startVerse={startVerse}
        modelPath={model.path}
        onResult={onPracticeResult}
        onLive={onPracticeLive}
        onBusyChange={setBusy}
        idleHint={idleHint}
        recordingHint="Lies einfach los. Unter jedem Wort erscheint ein Punkt."
        listen={listen}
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
    } else {
      // Anhören geht immer. Das Mikrofon führt erst zum Laden der Spracherkennung.
      const reason = !speechSupported || model.kind === 'unsupported';
      panel = (
        <RecordButton
          status="idle"
          level={0}
          durationMs={0}
          disabled={reason}
          onPress={() => router.push('/setup')}
          beside={listen}
          hint={
            <Text style={[t.type.footnote, styles.hint, { color: t.colors.inkMuted }]} maxFontSizeMultiplier={1.4}>
              {reason ? unsupportedReason() : `${idleHint} Zum Aufnehmen lädst du einmal die Spracherkennung.`}
            </Text>
          }
        />
      );
    }
  } else if (mode === 'memorize') {
    const allRevealed = !hintAvailable && checkVerse === null;
    // Mit der letzten Aufnahme selbst zu Ende gebracht, nicht über „Tipp“ oder „Vers zeigen“.
    const recitedAll = lastAttempt !== null && lastAttempt.attempt.revealed === revealed && lastAttempt.helped.length === 0;
    const selfCheck = (
      <SelfCheckPanel
        startVerse={startVerse}
        checkVerse={checkVerse}
        onKnew={onKnew}
        onAgain={onAgainVerse}
        onHint={giveHint}
        hintDisabled={!hintAvailable}
        note={speechSupported ? undefined : 'Hier ohne Spracherkennung – du prüfst dich selbst.'}
        onActiveChange={setSelfCheckActive}
        onUseSpeech={speechSupported ? () => setPreferSelfCheck(false) : undefined}
      />
    );
    if (allRevealed) {
      panel = (
        <GateMessage
          icon="checkCircle"
          title={recitedAll ? 'Geschafft, alles aufgesagt' : 'Alles aufgedeckt'}
          text={startVerse >= verseCount ? 'Du bist am Ende der Sure.' : `Ab Vers ${startVerse} ist alles sichtbar.`}>
          <Button label="Wieder verdecken" icon="eye" onPress={resetMemorize} />
          {startVerse > 1 ? (
            <Button
              label="Von vorn beginnen"
              variant="plain"
              onPress={() => {
                resetMemorize();
                continueFrom(1);
              }}
            />
          ) : null}
        </GateMessage>
      );
    } else if (preferSelfCheck) {
      panel = selfCheck;
    } else {
      panel = (
        <ModelGate key="memorize" unsupportedFallback={selfCheck} onUseWithoutSpeech={() => setPreferSelfCheck(true)}>
          {(modelPath) => (
            <RecitePanel
              surah={surah}
              startVerse={startVerse}
              modelPath={modelPath}
              onResult={onMemorizeResult}
              onLive={onMemorizeLive}
              onBusyChange={setBusy}
              idleHint={`Sag ab Vers ${startVerse} auswendig auf.`}
              recordingHint="Sag einfach auf. Richtige Wörter werden aufgedeckt."
              left={
                <SmallAction
                  icon="hint"
                  label="Tipp"
                  onPress={giveHint}
                  disabled={!hintAvailable}
                  accessibilityHint="Deckt das nächste Wort auf"
                />
              }
              right={
                <SmallAction
                  icon="eye"
                  label="Vers zeigen"
                  onPress={showNextVerse}
                  disabled={!hintAvailable}
                  accessibilityHint="Deckt den nächsten verdeckten Vers ganz auf"
                />
              }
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
          )}
        </ModelGate>
      );
    }
  }

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.bg }]}>
      <Stack.Screen options={{ title: `${info.nameTransliterated}, Seite ${page}` }} />
      <View
        style={{
          paddingHorizontal: t.space.lg,
          paddingBottom: t.space.xs,
          paddingTop: t.space.xxs,
          backgroundColor: t.colors.band,
        }}>
        <SegmentedControl
          options={MODES}
          value={mode}
          onChange={changeMode}
          disabled={busy}
          accessibilityLabel="Modus wählen"
          onBand
        />
      </View>

      <View style={styles.flex} onLayout={onArea}>
        {area ? (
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
            getItemLayout={(_, index) => ({ length: area.width, offset: area.width * index, index })}
            onScrollBeginDrag={() => (swiping.current = true)}
            onMomentumScrollEnd={() => (swiping.current = false)}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={VIEWABILITY_CONFIG}
            initialNumToRender={1}
            maxToRenderPerBatch={1}
            windowSize={3}
          />
        ) : null}
      </View>

      {panel ? (
        <Dock bottomInset={insets.bottom}>
          <View style={styles.notice}>
            <AudioNotice
              message={ownAudio.error ?? wordAudio.error ?? previewMessage}
              onDismiss={ownAudio.error ? ownAudio.clearError : wordAudio.error ? wordAudio.clearError : recitation.clearMessages}
            />
          </View>
          {panel}
        </Dock>
      ) : null}
    </View>
  );
}

/** Die Leiste unten, im selben Beige wie der Kopf. */
function Dock({ children, bottomInset }: { children: ReactNode; bottomInset: number }) {
  const t = useTheme();
  return (
    <View
      style={{
        backgroundColor: t.colors.band,
        paddingHorizontal: t.space.lg,
        paddingTop: t.space.md,
        paddingBottom: Math.max(bottomInset, t.space.sm) + t.space.xs,
      }}>
      {children}
    </View>
  );
}

/** Kleinster und größter sichtbarer Vers, `null` = keiner. */
const styles = StyleSheet.create({
  flex: { flex: 1 },
  hint: { textAlign: 'center' },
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
