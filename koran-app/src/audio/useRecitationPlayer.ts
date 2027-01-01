/**
 * Ganze Sure von einem Scheich hören und Wort für Wort mitlesen.
 *
 *   const rec = useRecitationPlayer({ surah, reciterId: settings.reciterId });
 *   rec.play(3)          // ab Vers 3
 *   rec.highlight        // { verse, words: [erstes, letztes] | null } – für die Hervorhebung
 *
 *   rec.play(3, 3)       // nur Vers 3 (Vorhören)
 *
 * Audio: Stream der ganzen Sure (expo-audio `useAudioPlayer`). Woher, steht in `sources.ts`. Wortzeiten
 * kommen aus dem Zwischenspeicher oder dem Netz. Fehlen sie, läuft die Rezitation ohne Mitlesen.
 * Neu gezeichnet wird nur, wenn sich das hervorgehobene Wort/der Status ändert – nicht bei
 * jedem Status-Tick (wichtig für lange Suren-Listen).
 */
import { useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getSurah } from '@/quran';

import { claimAudio, isRecordingActive, releaseAudio, subscribeRecording } from './audioFocus';
import { enterPlaybackMode, leavePlaybackMode } from './audioMode';
import { AUDIO_MESSAGES, AudioError, classifyPlaybackError } from './errors';
import { nextRate, pickAudioUrl, repeatSeekTarget, verseWordCounts, type PlaybackRate } from './playback';
import { getReciter, type Reciter } from './reciters';
import { buildTimeline, highlightAt, sameHighlight, verseStartMs, verseWindow, currentVerseAt, type Highlight, type Timeline } from './segments';
import { sourceFor } from './sources';
import { defaultTimingDeps, loadChapterTiming, type TimingDeps } from './timingCache';

export type RecitationPhase = 'idle' | 'loading' | 'playing' | 'paused';

export interface RecitationPlayer {
  phase: RecitationPhase;
  reciter: Reciter;
  /** Was gerade hervorgehoben werden soll (null = nichts) */
  highlight: Highlight | null;
  /** Mitlesen möglich (Zeitmarken geladen)? */
  followAlong: boolean;
  /** Nicht-fataler Hinweis, z. B. „Mitlesen nicht verfügbar“ */
  notice: string | null;
  /** Fataler Fehler (Wiedergabe gestoppt) */
  error: string | null;
  /** Vers, der gerade wiederholt wird (null = aus) */
  repeatVerse: number | null;
  rate: PlaybackRate;
  /** Abspielen (optional ab Vers, optional nur bis zum Ende von `untilVerse`). Während einer Aufnahme: nichts, `error` = busy. */
  play(fromVerse?: number, untilVerse?: number): Promise<void>;
  pause(): void;
  /** Play/Pause umschalten; aus `idle` ab `fromVerse` starten */
  toggle(fromVerse?: number): void;
  /** Ganz beenden (Leiste schließen) */
  stop(): void;
  seekToVerse(verse: number): void;
  /** Aktuellen Vers wiederholen an/aus */
  toggleRepeatVerse(): void;
  cycleRate(): void;
  clearMessages(): void;
}

export interface RecitationPlayerOptions {
  surah: number;
  reciterId: string;
  /** Für Tests/Proxy austauschbar */
  timingDeps?: TimingDeps;
}

const REPEAT_COOLDOWN_MS = 600;

export function useRecitationPlayer({ surah, reciterId, timingDeps }: RecitationPlayerOptions): RecitationPlayer {
  const reciter = getReciter(reciterId);
  const source = useMemo(() => sourceFor(reciter), [reciter]);
  const player = useAudioPlayer(null, { updateInterval: 100 });
  const deps = useMemo(() => timingDeps ?? defaultTimingDeps(), [timingDeps]);
  const counts = useMemo(() => verseWordCounts(surah), [surah]);
  const wordCount = useCallback((verse: number) => counts[verse - 1] ?? 0, [counts]);

  // `seekTo(…, 0, 0)`: Ohne die Nullen springt das iPhone nur ungefähr an die Stelle.
  const [phase, setPhase] = useState<RecitationPhase>('idle');
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [followAlong, setFollowAlong] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [repeatVerse, setRepeatVerse] = useState<number | null>(null);
  const [rate, setRate] = useState<PlaybackRate>(1);

  const sourceKey = `${reciter.id}:${surah}`;
  const loadedKeyRef = useRef<string | null>(null);
  const timelineRef = useRef<Timeline | null>(null);
  const timingRef = useRef<Awaited<ReturnType<typeof loadChapterTiming>> | null>(null);
  const highlightRef = useRef<Highlight | null>(null);
  const phaseRef = useRef<RecitationPhase>('idle');
  const pendingRef = useRef<{ seekMs: number } | null>(null);
  const repeatRef = useRef<{ fromMs: number; toMs: number } | null>(null);
  /** Hier aufhören (Vorhören eines Verses) */
  const endRef = useRef<number | null>(null);
  const lastRepeatSeekRef = useRef(0);
  const positionRef = useRef(0);
  const mountedRef = useRef(true);
  const runRef = useRef(0);

  const updatePhase = useCallback((next: RecitationPhase) => {
    if (phaseRef.current === next) return;
    phaseRef.current = next;
    if (mountedRef.current) setPhase(next);
  }, []);

  const updateHighlight = useCallback((next: Highlight | null) => {
    if (sameHighlight(highlightRef.current, next)) return;
    highlightRef.current = next;
    if (mountedRef.current) setHighlight(next);
  }, []);

  /** Von außen angehalten (Wort-Audio übernimmt, Aufnahme beginnt). */
  const interrupt = useCallback(() => {
    pendingRef.current = null;
    try {
      player.pause();
    } catch {
      // ignorieren
    }
    if (phaseRef.current !== 'idle') updatePhase('paused');
  }, [player, updatePhase]);

  const stop = useCallback(() => {
    runRef.current++;
    pendingRef.current = null;
    // Beim nächsten Start Quelle und Zeitmarken frisch setzen (Zeitmarken kommen dann aus dem Cache).
    loadedKeyRef.current = null;
    repeatRef.current = null;
    endRef.current = null;
    try {
      player.pause();
      player.clearLockScreenControls();
    } catch {
      // ignorieren
    }
    releaseAudio(interrupt);
    updatePhase('idle');
    updateHighlight(null);
    if (mountedRef.current) setRepeatVerse(null);
    // Läuft schon eine Aufnahme, gehört ihr der Audio-Modus.
    if (!isRecordingActive()) void leavePlaybackMode();
  }, [player, interrupt, updatePhase, updateHighlight]);

  // Status-Ticks: Hervorhebung, „Vers wiederholen“, Ende, Fehler.
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      if (phaseRef.current === 'idle') return;
      if (status.error) {
        if (mountedRef.current) setError(AUDIO_MESSAGES[classifyPlaybackError(status.error)]);
        stop();
        return;
      }
      if (pendingRef.current && status.isLoaded) {
        const { seekMs } = pendingRef.current;
        pendingRef.current = null;
        const start = () => {
          try {
            player.play();
          } catch {
            // ignorieren
          }
        };
        if (seekMs > 0) player.seekTo(seekMs / 1000, 0, 0).then(start, start);
        else start();
        return;
      }
      if (status.didJustFinish) {
        stop();
        return;
      }
      const pos = status.currentTime * 1000;
      positionRef.current = pos;
      if (endRef.current !== null && status.playing && pos >= endRef.current) {
        stop();
        return;
      }
      const target = repeatSeekTarget(repeatRef.current, pos);
      const now = Date.now();
      if (target !== null && status.playing && now - lastRepeatSeekRef.current > REPEAT_COOLDOWN_MS) {
        lastRepeatSeekRef.current = now;
        player.seekTo(target / 1000, 0, 0).catch(() => undefined);
        return;
      }
      const timeline = timelineRef.current;
      updateHighlight(timeline ? highlightAt(timeline, pos, wordCount) : null);
      if (pendingRef.current) updatePhase('loading');
      else if (status.playing) updatePhase('playing');
      else if (status.isBuffering && !status.isLoaded) updatePhase('loading');
      else if (phaseRef.current === 'playing') updatePhase('paused');
    });
    return () => sub.remove();
  }, [player, stop, wordCount, updateHighlight, updatePhase]);

  // Aufnahme beginnt → anhalten.
  useEffect(() => subscribeRecording((rec) => rec && interrupt()), [interrupt]);

  // Anderer Scheich / andere Sure → alles zurücksetzen.
  useEffect(() => {
    if (loadedKeyRef.current && loadedKeyRef.current !== sourceKey) {
      stop();
      loadedKeyRef.current = null;
      timelineRef.current = null;
      timingRef.current = null;
      setFollowAlong(false);
    }
  }, [sourceKey, stop]);

  useEffect(() => {
    mountedRef.current = true;
    const runs = runRef; // Zähler, kein DOM-Knoten
    return () => {
      mountedRef.current = false;
      runs.current++;
      releaseAudio(interrupt);
      void leavePlaybackMode();
    };
  }, [interrupt]);

  const play = useCallback(
    async (fromVerse?: number, untilVerse?: number) => {
      if (isRecordingActive()) {
        setError(AUDIO_MESSAGES.busy);
        return;
      }
      if (!claimAudio('recitation', interrupt)) {
        setError(AUDIO_MESSAGES.busy);
        return;
      }
      const run = ++runRef.current;
      setError(null);
      setNotice(null);
      updatePhase('loading');

      // Zeitmarken (für Mitlesen und Springen) – Fehler sind nicht fatal.
      // Nur beim (Neu-)Laden der Quelle – nicht bei jedem Fortsetzen nach einer Pause.
      if (loadedKeyRef.current !== sourceKey) {
        try {
          const timing = await loadChapterTiming(source, surah, deps);
          if (run !== runRef.current) return;
          timingRef.current = timing;
          timelineRef.current = buildTimeline(timing, wordCount, { words: source.words, versesOnly: source.versesOnly(surah) });
          setFollowAlong(true);
        } catch (e) {
          if (run !== runRef.current) return;
          timingRef.current = null;
          timelineRef.current = null;
          setFollowAlong(false);
          if (e instanceof AudioError && e.kind === 'offline') {
            setError(AUDIO_MESSAGES.offline);
            releaseAudio(interrupt);
            updatePhase('idle');
            return;
          }
          setNotice(AUDIO_MESSAGES.timing);
        }
      }

      const timing = timingRef.current;
      let seekMs = 0;
      if (fromVerse && fromVerse > 1) {
        const ms = timing ? verseStartMs(timing, fromVerse) : null;
        if (ms !== null) seekMs = ms;
      }
      // Ein neuer Start legt das Ende neu fest, Fortsetzen nach einer Pause lässt es.
      if (fromVerse !== undefined || untilVerse !== undefined) {
        endRef.current = (untilVerse && timing && verseWindow(timing, untilVerse)?.toMs) || null;
      }

      await enterPlaybackMode('recitation');
      if (run !== runRef.current) return;
      try {
        if (loadedKeyRef.current !== sourceKey) {
          player.replace({ uri: pickAudioUrl(source, surah, timing), name: `Sure ${surah}` });
          loadedKeyRef.current = sourceKey;
          pendingRef.current = { seekMs };
        } else if (fromVerse !== undefined) {
          await player.seekTo(seekMs / 1000, 0, 0).catch(() => undefined);
          player.play();
        } else {
          player.play();
        }
        player.setPlaybackRate(rate);
        let title = `Sure ${surah}`;
        try {
          title = `Sure ${getSurah(surah).nameTransliterated}`;
        } catch {
          // ignorieren
        }
        player.setActiveForLockScreen(
          true,
          { title, artist: reciter.name, albumTitle: 'Koran-App' },
          { showSeekBackward: false, showSeekForward: false },
        );
      } catch {
        setError(AUDIO_MESSAGES.playback);
        stop();
      }
    },
    [deps, interrupt, player, rate, reciter, source, sourceKey, stop, surah, updatePhase, wordCount],
  );

  const pause = useCallback(() => {
    pendingRef.current = null;
    try {
      player.pause();
    } catch {
      // ignorieren
    }
    if (phaseRef.current !== 'idle') updatePhase('paused');
  }, [player, updatePhase]);

  const toggle = useCallback(
    (fromVerse?: number) => {
      if (phaseRef.current === 'playing' || phaseRef.current === 'loading') pause();
      else if (phaseRef.current === 'paused') void play();
      else void play(fromVerse);
    },
    [pause, play],
  );

  const seekToVerse = useCallback(
    (verse: number) => {
      const timing = timingRef.current;
      if (phaseRef.current === 'idle' || !timing) {
        void play(verse);
        return;
      }
      const ms = verseStartMs(timing, verse);
      if (ms === null) return;
      if (repeatRef.current) {
        repeatRef.current = verseWindow(timing, verse);
        setRepeatVerse(verse);
      }
      player.seekTo(ms / 1000, 0, 0).catch(() => undefined);
    },
    [play, player],
  );

  const toggleRepeatVerse = useCallback(() => {
    if (repeatRef.current) {
      repeatRef.current = null;
      setRepeatVerse(null);
      return;
    }
    const timing = timingRef.current;
    if (!timing) {
      setNotice(AUDIO_MESSAGES.timing);
      return;
    }
    const verse = highlightRef.current?.verse ?? currentVerseAt(timing.verses, positionRef.current);
    if (verse === null || verse === undefined) return;
    repeatRef.current = verseWindow(timing, verse);
    setRepeatVerse(verse);
  }, []);

  const cycleRate = useCallback(() => {
    setRate((r) => {
      const next = nextRate(r);
      try {
        player.setPlaybackRate(next);
      } catch {
        // ignorieren
      }
      return next;
    });
  }, [player]);

  const clearMessages = useCallback(() => {
    setNotice(null);
    setError(null);
  }, []);

  return {
    phase,
    reciter,
    highlight,
    followAlong,
    notice,
    error,
    repeatVerse,
    rate,
    play,
    pause,
    toggle,
    stop,
    seekToVerse,
    toggleRepeatVerse,
    cycleRate,
    clearMessages,
  };
}
