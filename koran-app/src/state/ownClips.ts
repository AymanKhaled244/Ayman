/** Welcher Ausschnitt der eigenen Aufnahme gehört zu einem Wort? (App und Testseite) */
import type { TimeSpan } from '@/types';

/** Luft an den Rändern: Das Modell hört Laute etwas später, als sie beginnen, und Wörter klingen aus. */
const LEAD_MS = 150;
const TAIL_MS = 250;
/** Luft, wenn es daneben kein Wort gibt. */
const ALONE_MS = 600;
/** Ein Nachbar hinter einer längeren Pause gehört nicht mehr dazu. */
const NEAR_MS = 1500;
/** Von einem lang gezogenen Nachbarn kommt höchstens so viel mit. */
const NEIGHBOUR_MS = 2000;
/** Ausgelassen am Rand: so viel neben dem einzigen Nachbarn. */
const BESIDE_MS = 3000;
/** Zwischen zwei Nachbarn kann viel Ton liegen (Versprecher, Stille). */
const MAX_GAP_CLIP_MS = 12_000;

/**
 * Ausschnitt für Wort `index`: mit rund einem Wort davor und danach. Ausgelassene Wörter haben keinen Ort,
 * dort ist es die Stelle zwischen den Nachbarn. `null`, wenn es nichts zu hören gibt.
 */
export function clipFor(times: readonly (TimeSpan | null)[] | undefined, index: number): TimeSpan | null {
  if (!times) return null;
  const own = times[index] ?? null;
  const before = times.slice(0, index).findLast((x) => x !== null) ?? null;
  const after = times.slice(index + 1).find((x) => x !== null) ?? null;
  const fromBefore = (x: TimeSpan): number => Math.max(x.startMs, x.endMs - NEIGHBOUR_MS) - LEAD_MS;
  const toAfter = (x: TimeSpan): number => Math.min(x.endMs, x.startMs + NEIGHBOUR_MS) + TAIL_MS;
  const clip = (startMs: number, endMs: number): TimeSpan => ({ startMs: Math.max(0, startMs), endMs });

  if (own) {
    // Bei Wiederholungen zählt der letzte Versuch, dann liegt ein Nachbar manchmal ganz woanders.
    const near = (gap: number): boolean => gap >= 0 && gap <= NEAR_MS;
    return clip(
      before && near(own.startMs - before.endMs) ? fromBefore(before) : own.startMs - ALONE_MS,
      after && near(after.startMs - own.endMs) ? toAfter(after) : own.endMs + ALONE_MS,
    );
  }
  if (before && after && after.startMs >= before.endMs) {
    const { startMs, endMs } = clip(fromBefore(before), toAfter(after));
    return { startMs, endMs: Math.min(endMs, startMs + MAX_GAP_CLIP_MS) };
  }
  if (before) return clip(fromBefore(before), before.endMs + BESIDE_MS);
  return after && clip(after.startMs - BESIDE_MS, toAfter(after));
}
