import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import {
  EMPTY_PROGRESS,
  PROGRESS_KEY,
  addLearned,
  countLearned,
  isLearnedIn,
  parseProgress,
  removeLearned,
  serializeProgress,
  type Position,
  type ProgressData,
} from './progressLogic';

interface ProgressContextValue {
  isLearned(surah: number, verse: number): boolean;
  markLearned(surah: number, verse: number): void;
  unmarkLearned(surah: number, verse: number): void;
  learnedCount(surah: number): number;
  lastPosition: Position | null;
  setLastPosition(surah: number, verse: number): void;
  loaded: boolean;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

function persist(data: ProgressData) {
  AsyncStorage.setItem(PROGRESS_KEY, serializeProgress(data)).catch(() => {
    // Nicht speicherbar – Fortschritt gilt bis zum nächsten Start.
  });
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ProgressData>(EMPTY_PROGRESS);
  const [loaded, setLoaded] = useState(false);
  const loadedRef = useRef(false);
  // Änderungen, die vor dem Laden passieren, werden nach dem Laden nachgezogen.
  const pending = useRef<Array<(d: ProgressData) => ProgressData>>([]);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(PROGRESS_KEY)
      .then((raw) => parseProgress(raw))
      .catch(() => EMPTY_PROGRESS)
      .then((stored) => {
        if (cancelled) return;
        let next = stored;
        for (const fn of pending.current) next = fn(next);
        const hadPending = pending.current.length > 0;
        pending.current = [];
        loadedRef.current = true;
        setData(next);
        setLoaded(true);
        if (hadPending) persist(next);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const apply = useCallback((fn: (d: ProgressData) => ProgressData) => {
    if (!loadedRef.current) pending.current.push(fn);
    setData((current) => {
      const next = fn(current);
      if (next === current) return current;
      if (loadedRef.current) persist(next);
      return next;
    });
  }, []);

  const markLearned = useCallback(
    (surah: number, verse: number) =>
      apply((d) => {
        const learned = addLearned(d.learned, surah, verse);
        return learned === d.learned ? d : { ...d, learned };
      }),
    [apply],
  );

  const unmarkLearned = useCallback(
    (surah: number, verse: number) =>
      apply((d) => {
        const learned = removeLearned(d.learned, surah, verse);
        return learned === d.learned ? d : { ...d, learned };
      }),
    [apply],
  );

  const setLastPosition = useCallback(
    (surah: number, verse: number) =>
      apply((d) =>
        d.lastPosition && d.lastPosition.surah === surah && d.lastPosition.verse === verse
          ? d
          : { ...d, lastPosition: { surah, verse } },
      ),
    [apply],
  );

  const value = useMemo<ProgressContextValue>(
    () => ({
      isLearned: (surah, verse) => isLearnedIn(data.learned, surah, verse),
      learnedCount: (surah) => countLearned(data.learned, surah),
      markLearned,
      unmarkLearned,
      lastPosition: data.lastPosition,
      setLastPosition,
      loaded,
    }),
    [data, markLearned, unmarkLearned, setLastPosition, loaded],
  );

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress muss innerhalb von <ProgressProvider> verwendet werden.');
  return ctx;
}
