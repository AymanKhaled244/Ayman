/** Web-Fassung von `model.ts`: Die Modelle liegen im Zwischenspeicher des Browsers (Cache Storage). */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import type { ModelState } from '@/types';

import { isSpeechSupported, unsupportedReason } from './support';
import { areModelsCached, deleteCachedModels, startEngine, stopEngine, WEB_MODEL_PATH } from './web/engine';

type Listener = (state: ModelState) => void;

let current: ModelState = isSpeechSupported() ? { kind: 'missing' } : { kind: 'unsupported', reason: unsupportedReason() };
const listeners = new Set<Listener>();
let inFlight: Promise<ModelState> | null = null;
let cancelled = false;
let checked = false;

function emit(state: ModelState): ModelState {
  current = state;
  listeners.forEach((listener) => listener(state));
  return state;
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function getModelState(): Promise<ModelState> {
  if (!isSpeechSupported() || inFlight) return current;
  const cached = await areModelsCached();
  return inFlight ? current : emit(cached ? { kind: 'ready', path: WEB_MODEL_PATH } : { kind: 'missing' });
}

export function downloadModel(onProgress: (p: number) => void): Promise<ModelState> {
  if (!isSpeechSupported()) return Promise.resolve(current);
  const unsubscribe = subscribe((state) => {
    if (state.kind === 'downloading') onProgress(state.progress);
  });
  if (!inFlight) {
    cancelled = false;
    emit({ kind: 'downloading', progress: 0 });
    inFlight = startEngine((progress) => {
      if (!cancelled) emit({ kind: 'downloading', progress });
    })
      .then((): ModelState => emit({ kind: 'ready', path: WEB_MODEL_PATH }))
      .catch((e: unknown): ModelState => emit(cancelled ? { kind: 'missing' } : { kind: 'error', message: e instanceof Error ? e.message : String(e) }))
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight.finally(unsubscribe);
}

export function cancelDownload(): void {
  if (!inFlight) return;
  cancelled = true;
  stopEngine();
  emit({ kind: 'missing' });
}

export async function deleteModel(): Promise<void> {
  cancelDownload();
  await deleteCachedModels();
  emit({ kind: 'missing' });
}

const getSnapshot = (): ModelState => current;
const noop = () => undefined;

export function useModelState(): { state: ModelState; startDownload(): void; refresh(): void } {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    if (checked) return;
    checked = true;
    void getModelState();
  }, []);
  const startDownload = useCallback(() => void downloadModel(noop), []);
  const refresh = useCallback(() => void getModelState(), []);
  return useMemo(() => ({ state, startDownload, refresh }), [state, startDownload, refresh]);
}
