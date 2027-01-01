import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, StyleSheet, Text, View, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  activeWordsFor,
  setRecordingActive,
  shouldFollowVerse,
  soundingWordFor,
  verseNeedsScroll,
  longVerseScroll,
  verseOutOfView,
  reciterShortLabel,
  TIMING_NOTE,
} from '@/audio';
import { useOwnAudio } from '@/audio/useOwnAudio';
import { useRecitationPlayer } from '@/audio/useRecitationPlayer';
import { useWordAudio } from '@/audio/useWordAudio';
import { AudioNotice } from '@/components/audio/AudioNotice';
import { ListenButton } from '@/components/audio/ListenButton';
import { RecitationPlayerBar } from '@/components/audio/RecitationPlayerBar';
import { Button } from '@/components/Button';
import { GateMessage, ModelGate } from '@/components/ModelGate';
import { RecitePanel } from '@/components/RecitePanel';
import { MemorizeSummary, ResultSummary } from '@/components/ResultSummary';
import { SegmentedControl, type SegmentOption } from '@/components/SegmentedControl';
import { SelfCheckPanel } from '@/components/SelfCheckPanel';
import { SmallAction } from '@/components/SmallAction';
import { SurahHeader } from '@/components/SurahHeader';
import { VerseRow } from '@/components/VerseRow';
import { BISMILLAH, getSurah, getVerseWords } from '@/quran';
import type { LiveFeedbackUpdate } from '@/recitation';
import { isSpeechSupported } from '@/speech';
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

type Mode = 'read' | 'practice' | 'memorize';

const MODES: readonly SegmentOption<Mode>[] = [
  { value: 'read', label: 'Lesen', accessibilityHint: 'Nur lesen' },
  { value: 'practice', label: 'Üben', accessibilityHint: 'Rezitieren und Fehler sehen' },
  { value: 'memorize', label: 'Auswendig', accessibilityHint: 'Verse verdeckt aufsagen' },
];

const EMPTY_SET: ReadonlySet<string> = new Set();
const FLASH_MS = 1800;
/** Leseposition: Vers gilt als sichtbar ab 40 %. */
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 40 };
/** Mitlesen: jeder Vers, von dem etwas zu sehen ist (auch sehr lange Verse wie 2:282). */
const FOLLOW_VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 1 };

/** So lange nach der letzten Messung rückt die Liste noch nach. */
const SETTLE_MS = 1200;

export default function SurahScreen() {
  const params = useLocalSearchParams<{ id?: string; verse?: string }>();
  const surah = Number(params.id);
  const verse = params.verse ? Number(params.verse) : NaN;

  if (!Number.isInteger(surah) || surah < 1 || surah > 114) {
    return <SurahNotFound />;
  }
  return <SurahView key={surah} surah={surah} verseParam={Number.isInteger(verse) && verse > 0 ? verse : null} />;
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

function SurahView({ surah, verseParam }: { surah: number; verseParam: number | null }) {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const progress = useProgress();
  const { markLearned, unmarkLearned, setLastPosition, isLearned, learnedCount } = progress;
  const { settings } = useSettings();

  const info = useMemo(() => getSurah(surah), [surah]);
  const words = useMemo(() => getVerseWords(surah), [surah]);
  const wordCounts = useMemo(() => words.map((w) => w.length), [words]);
  const verseNumbers = useMemo(() => words.map((_, i) => i + 1), [words]);
  const verseCount = words.length;
  const clampVerse = useCallback((v: number) => Math.min(Math.max(1, Math.trunc(v)), verseCount), [verseCount]);

  const speechSupported = isSpeechSupported();

  // ----- Zustand -------------------------------------------------------------
  const [mode, setMode] = useState<Mode>('read');
  const [startVerse, setStartVerse] = useState(() =>
    clampVerse(
      verseParam ?? (progress.lastPosition && progress.lastPosition.surah === surah ? progress.lastPosition.verse : 1),
    ),
  );
  const [hasSelection, setHasSelection] = useState(verseParam !== null);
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
  const modeRef = useRef(mode);
  useLayoutEffect(() => {
    revealedRef.current = revealed;
    modeRef.current = mode;
  }, [revealed, mode]);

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

  // ----- Scrollen ------------------------------------------------------------
  const listRef = useRef<FlatList<number>>(null);
  const scrollRetries = useRef(0);

  /** Vers, den die Liste gerade im Bild hält (`settleOn`); `null` = nichts zu halten. */
  const settling = useRef<{ verse: number; until: number; ticking: boolean } | null>(null);
  const scrollToVerse = useCallback(
    (v: number, animated = true, viewPosition = 0.1) => {
      settling.current = null;
      const index = v - 1;
      if (index < 0 || index >= verseCount) return;
      scrollRetries.current = 0;
      listRef.current?.scrollToIndex({ index, animated, viewPosition });
    },
    [verseCount],
  );

  const onScrollToIndexFailed = useCallback((e: { index: number; averageItemLength: number }) => {
    listRef.current?.scrollToOffset({ offset: Math.max(0, e.averageItemLength * e.index), animated: false });
    if (scrollRetries.current++ < 5) {
      setTimeout(() => listRef.current?.scrollToIndex({ index: e.index, animated: true, viewPosition: 0.1 }), 120);
    }
  }, []);

  /**
   * Beim Öffnen und nach einem Moduswechsel sind die Zeilenhöhen noch unbekannt oder veraltet, ein einzelner Sprung landet
   * daneben. Deshalb rückt die Liste nach jeder Messung nach, auch wenn ein langsames Handy dafür Sekunden braucht.
   * Eigenes Scrollen, Antippen, Abspielen, eine Aufnahme oder ein anderer Sprung beendet das.
   */
  const keepInView = useCallback(() => {
    const run = settling.current;
    if (!run) return;
    run.until = Date.now() + SETTLE_MS;
    if (run.ticking) return;
    run.ticking = true;
    const tick = () => {
      if (settling.current !== run) return;
      scrollRetries.current = 0;
      // Beim ersten Vers gehört der Kopf mit dem Namen dazu, sonst wäre er angeschnitten.
      if (run.verse === 1) listRef.current?.scrollToOffset({ offset: 0, animated: false });
      else listRef.current?.scrollToIndex({ index: run.verse - 1, animated: false, viewPosition: 0.1 });
      if (Date.now() < run.until) setTimeout(tick, 120);
      else run.ticking = false;
    };
    requestAnimationFrame(tick);
  }, []);
  const stopSettling = useCallback(() => {
    settling.current = null;
  }, []);
  const settleOn = useCallback(
    (verse: number) => {
      settling.current = { verse, until: 0, ticking: false };
      keepInView();
    },
    [keepInView],
  );
  useEffect(() => stopSettling, [stopSettling]);

  useEffect(() => {
    if (busy || recitationActive) settling.current = null;
  }, [busy, recitationActive]);

  // Von „Weiterlesen“ kommend: einmalig zum Vers springen.
  const initialVerse = useRef(verseParam);
  useEffect(() => {
    const v = initialVerse.current;
    if (!v || v <= 1) return undefined;
    settleOn(clampVerse(v));
    return undefined;
  }, [clampVerse, settleOn]);

  // ----- Leseposition merken ---------------------------------------------------
  const topVerse = useRef<number | null>(null);
  const userScrolled = useRef(false);
  const tappedAfterScroll = useRef(false);
  /** Zeitpunkt des letzten eigenen Scrollens (Mitlesen pausiert danach kurz). */
  const lastManualScroll = useRef(0);
  /** Sichtbare Verse [erster, letzter] – fürs ruhige Mitscrollen. */
  const visibleVerses = useRef<readonly [number, number] | null>(null);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const range = verseRange(viewableItems);
    if (range) topVerse.current = range[0];
  }, []);
  const onFollowItemsChanged = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    visibleVerses.current = verseRange(viewableItems);
  }, []);
  const viewabilityPairs = useMemo(
    () => [
      { viewabilityConfig: VIEWABILITY_CONFIG, onViewableItemsChanged },
      { viewabilityConfig: FOLLOW_VIEWABILITY_CONFIG, onViewableItemsChanged: onFollowItemsChanged },
    ],
    [onFollowItemsChanged, onViewableItemsChanged],
  );
  const setLastPositionRef = useRef(setLastPosition);
  useLayoutEffect(() => {
    setLastPositionRef.current = setLastPosition;
  }, [setLastPosition]);

  useFocusEffect(
    useCallback(
      () => () => {
        // Beim Verlassen: im Lese-Modus die oberste sichtbare Stelle merken.
        if (modeRef.current === 'read' && userScrolled.current && !tappedAfterScroll.current && topVerse.current) {
          setLastPositionRef.current(surah, topVerse.current);
        }
      },
      [surah],
    ),
  );

  // ----- Modus ---------------------------------------------------------------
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
      settling.current = null;
      setMode(next);
      setPracticeResult(null);
      setLiveResult(null);
      resetMemorize();
      if (next !== 'read') {
        setHasSelection(true);
        settleOn(startVerse);
      }
    },
    [busy, resetMemorize, settleOn, startVerse, stopOwn, stopRecitation, stopWord],
  );

  // ----- Vers antippen ---------------------------------------------------------
  const pressHandler = useRef<(v: number) => void>(() => {});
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
    setHasSelection(true);
    setLastPosition(surah, v);
    tappedAfterScroll.current = true;
    if (mode === 'practice') {
      setPracticeResult(null);
      setLiveResult(null);
    }
    if (mode === 'memorize') resetMemorize();
    // Lesen: Läuft schon eine Rezitation, springt sie zum angetippten Vers.
    if (mode === 'read' && recitationActive) seekToVerse(v);
    if (mode === 'practice' && recitationActive) stopRecitation();
  }
  useLayoutEffect(() => {
    pressHandler.current = handleVersePress;
  });
  const onVersePress = useCallback((v: number) => pressHandler.current(v), []);

  // ----- Wort antippen -----------------------------------------------------------
  const wordPressHandler = useRef<(v: number, i: number) => void>(() => {});
  function handleWordPress(v: number, i: number) {
    if (busy) return;
    playWord({ surah, verse: v, wordIndex: i });
    // Üben ohne Ergebnis: das Wort zeigt auch, wo man beginnen will (nichts geht verloren).
    if (mode === 'practice' && !liveResult && !practiceResult && v !== startVerse) pressHandler.current(v);
  }
  useLayoutEffect(() => {
    wordPressHandler.current = handleWordPress;
  });
  /** Für alle Zeilen dieselbe Funktion – sonst würde jede Zeile bei jeder Änderung neu gezeichnet. */
  const onWordPress = useCallback((v: number, i: number) => wordPressHandler.current(v, i), []);
  const playMistake = useCallback((v: number, i: number) => playWord({ surah, verse: v, wordIndex: i }), [playWord, surah]);

  const onScrollBeginDrag = useCallback(() => {
    userScrolled.current = true;
    tappedAfterScroll.current = false;
    lastManualScroll.current = Date.now();
  }, []);

  // ----- Mitlesen: zum rezitierten Vers scrollen (nicht, wenn gerade selbst gescrollt) ----
  // Bei neuem Vers: scrollen, sobald er unten ankommt. Bei jedem Wort: nur, wenn der Vers gar nicht
  // im Bild ist (z. B. nach eigenem Scrollen oder einem ungenauen Sprung in langen Suren).
  const followVerse = recitation.highlight?.verse ?? null;
  const followWord = recitation.highlight?.words?.[0] ?? -1;
  const recitationPlaying = recitation.phase === 'playing';
  const lastFollowedVerse = useRef<number | null>(null);
  useEffect(() => {
    if (mode !== 'read' || followVerse === null) {
      lastFollowedVerse.current = null;
      return;
    }
    if (!shouldFollowVerse(recitationPlaying, lastManualScroll.current, Date.now())) return;
    const newVerse = lastFollowedVerse.current !== followVerse;
    lastFollowedVerse.current = followVerse;
    const visible = visibleVerses.current;
    if (newVerse ? verseNeedsScroll(followVerse, visible) : verseOutOfView(followVerse, visible)) {
      scrollToVerse(followVerse, true, 0.2);
    }
  }, [followVerse, followWord, mode, recitationPlaying, scrollToVerse]);

  // ----- Live-Rückmeldung (beide Rezitier-Modi) -----------------------------------
  /** Vers, zu dem zuletzt automatisch gescrollt wurde (nur bei Wechsel erneut scrollen). */
  const liveScrolledVerse = useRef<number | null>(null);
  /** Höhe jeder gezeichneten Zeile und der Liste, um auch mitten in langen Versen mitzulaufen. */
  const rowHeights = useRef(new Map<number, number>());
  const listHeight = useRef(0);
  const liveStep = useRef(0);
  const followLiveVerse = useCallback(
    (update: LiveFeedbackUpdate | null, from: number) => {
      if (!update) {
        liveScrolledVerse.current = null;
        return;
      }
      const v = update.currentVerse;
      if (v === null) return;
      if (v !== liveScrolledVerse.current) {
        liveScrolledVerse.current = v;
        liveStep.current = 0;
        // Erst ab dem zweiten Vers mitscrollen – der Startvers ist schon im Bild.
        if (v > from) scrollToVerse(v, true, 0.25);
      }
      const words = update.display.words.filter((w) => w.verse === v);
      const read = words.findLastIndex((w) => w.status === 'correct') + 1;
      const { step, offset } = longVerseScroll(read / Math.max(1, words.length), rowHeights.current.get(v) ?? 0, listHeight.current);
      if (step <= liveStep.current) return;
      liveStep.current = step;
      settling.current = null;
      listRef.current?.scrollToIndex({ index: v - 1, animated: true, viewPosition: 0, viewOffset: -offset });
    },
    [scrollToVerse],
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
    (update: LiveFeedbackUpdate | null, from: number) => {
      setLiveResult(update ? update.display : null);
      followLiveVerse(update, from);
    },
    [followLiveVerse],
  );

  const continueFrom = useCallback(
    (v: number) => {
      const target = clampVerse(v);
      setStartVerse(target);
      setLastPosition(surah, target);
      scrollToVerse(target);
    },
    [clampVerse, scrollToVerse, setLastPosition, surah],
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
    (update: LiveFeedbackUpdate | null, from: number) => {
      followLiveVerse(update, from);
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
    if (next.verse !== startVerse && next.verse !== lastHintVerse.current) scrollToVerse(next.verse);
    lastHintVerse.current = next.verse;
  }, [scrollToVerse, startVerse, wordCounts]);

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
          scrollToVerse(next);
        }
      }
    },
    [markLearned, scrollToVerse, setLastPosition, startVerse, surah, wordCounts],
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

  // ----- Verse zeichnen --------------------------------------------------------
  const verseHint =
    mode === 'read'
      ? 'Merkt sich diese Stelle'
      : mode === 'practice'
        ? 'Hier mit dem Rezitieren beginnen'
        : selfCheckActive
          ? 'Verdeckten Vers aufdecken oder hier beginnen'
          : 'Hier mit dem Aufsagen beginnen';

  const highlight = recitation.highlight;
  const playingKey = wordAudio.playingKey;
  // Lesen: Mitlesen + Antippen. Üben: Antippen, wenn nicht aufgenommen wird.
  // Auswendig: kein Antippen (verdeckte Wörter würden die Lösung verraten, Antippen deckt dort Verse auf).
  const wordsTappable = !busy && mode !== 'memorize';
  /** Üben: gewählten Vers vorhören, das Wort läuft mit */
  const previewing = mode === 'practice' && (recitation.phase === 'playing' || recitation.phase === 'loading');
  const showActiveWords = mode === 'read' || previewing;

  const renderItem = useCallback(
    ({ item: v }: { item: number }) => {
      const count = wordCounts[v - 1] ?? 0;
      let marks: WordMark[] | null = null;
      if (mode === 'practice' && statusMap) marks = practiceMarks(statusMap.get(v), count);
      else if (mode === 'memorize') marks = memorizeMarks(v, count, startVerse, revealed, flash);
      // Lesen während der Rezitation: der gerade rezitierte Vers ist hinterlegt.
      const selected =
        mode === 'read'
          ? recitationActive && highlight
            ? v === highlight.verse
            : hasSelection && v === startVerse
          : v === startVerse;
      return (
        <View onLayout={(e) => rowHeights.current.set(v, e.nativeEvent.layout.height)}>
          <VerseRow
            verse={v}
            words={words[v - 1]}
            marks={marks}
            selected={selected}
            learned={isLearned(surah, v)}
            fontSize={t.quran.fontSize}
            lineHeight={t.quran.lineHeight}
            dots={mode !== 'read'}
            onPress={onVersePress}
            accessibilityHint={verseHint}
            activeWords={showActiveWords ? activeWordsFor(highlight, v) : null}
            soundingWord={soundingWordFor(playingKey, v)}
            onWordPress={wordsTappable ? onWordPress : undefined}
          />
        </View>
      );
    },
    [
      flash,
      hasSelection,
      highlight,
      onWordPress,
      playingKey,
      recitationActive,
      showActiveWords,
      wordsTappable,
      isLearned,
      mode,
      onVersePress,
      revealed,
      startVerse,
      statusMap,
      surah,
      t.quran.fontSize,
      t.quran.lineHeight,
      verseHint,
      wordCounts,
      words,
    ],
  );

  const learned = learnedCount(surah);
  const header = useMemo(
    () => <SurahHeader info={info} learned={learned} basmala={surah !== 1 && surah !== 9 ? BISMILLAH : null} />,
    [info, learned, surah],
  );

  const footer = useMemo(() => {
    // Das weiße Blatt läuft bis zum unteren Rand (auch bei kurzen Suren).
    if (mode !== 'read')
      return <View style={[styles.flex, { minHeight: t.space.xl, backgroundColor: t.colors.surface }]} />;
    const next = surah < 114 ? getSurah(surah + 1) : null;
    return (
      <View
        style={[
          styles.flex,
          { padding: t.space.lg, paddingBottom: t.space.xl, backgroundColor: t.colors.surface },
        ]}>
        {next ? (
          <Button
            label={`Weiter: Sure ${next.number} · ${next.nameTransliterated}`}
            variant="secondary"
            icon="forward"
            onPress={() => router.replace(`/surah/${next.number}`)}
          />
        ) : null}
      </View>
    );
  }, [mode, router, surah, t.colors.surface, t.space.lg, t.space.xl]);

  const previewMessage = mode === 'practice' ? (recitation.error ?? recitation.notice) : null;

  // ----- Unterer Bereich ---------------------------------------------------------
  let panel: ReactNode = null;
  if (mode === 'read') {
    panel = (
      <RecitationPlayerBar
        player={recitation}
        verseCount={verseCount}
        startVerse={hasSelection ? startVerse : 1}
        disabled={busy}
        onChangeReciter={() => router.push('/reciters')}
        idleHint="Tippe auf ein Wort, um es einzeln zu hören."
      />
    );
  } else if (mode === 'practice') {
    panel = (
      // Eigener `key` je Modus: sonst bliebe das Ergebnis des anderen Modus stehen.
      <ModelGate key="practice">
        {(modelPath) => (
          <RecitePanel
            surah={surah}
            startVerse={startVerse}
            modelPath={modelPath}
            onResult={onPracticeResult}
            onLive={onPracticeLive}
            onBusyChange={setBusy}
            idleHint={previewing ? TIMING_NOTE : `Hör dir Vers ${startVerse} an oder rezitiere ab hier. Für einen anderen Vers tippe ihn an.`}
            recordingHint="Lies einfach los. Unter jedem Wort erscheint ein Punkt."
            listen={
              <ListenButton
                status={!previewing ? 'idle' : recitation.phase === 'loading' ? 'loading' : 'playing'}
                verse={startVerse}
                reciter={reciterShortLabel(recitation.reciter)}
                onPress={() => (previewing ? stopRecitation() : void recitation.play(startVerse, startVerse))}
                onChangeReciter={() => router.push('/reciters')}
              />
            }
            renderResult={(result, from, again, recordingUri) => (
              <ResultSummary
                summary={summarizeResult(result)}
                statuses={result.words.map((w) => w.status)}
                startVerse={from}
                nextVerse={nextStartVerse(result, verseCount)}
                skipToVerse={nextStartVerse(result, verseCount, from)}
                onAgain={() => {
                  again();
                  scrollToVerse(from);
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
        )}
      </ModelGate>
    );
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
      <Stack.Screen options={{ title: info.nameTransliterated }} />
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

      <FlatList
        ref={listRef}
        data={verseNumbers}
        keyExtractor={String}
        renderItem={renderItem}
        onLayout={(e) => (listHeight.current = e.nativeEvent.layout.height)}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        onScrollToIndexFailed={onScrollToIndexFailed}
        onContentSizeChange={keepInView}
        onTouchStart={stopSettling}
        viewabilityConfigCallbackPairs={viewabilityPairs}
        onScrollBeginDrag={onScrollBeginDrag}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={9}
        style={styles.flex}
        contentContainerStyle={styles.grow}
        ListFooterComponentStyle={styles.flex}
      />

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
function verseRange(tokens: readonly ListViewToken[]): readonly [number, number] | null {
  let min: number | null = null;
  let max: number | null = null;
  for (const token of tokens) {
    if (!token.isViewable || typeof token.item !== 'number') continue;
    if (min === null || token.item < min) min = token.item;
    if (max === null || token.item > max) max = token.item;
  }
  return min !== null && max !== null ? [min, max] : null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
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
