/**
 * Obergrenze für Abrufe bei fremden, kostenlosen Diensten (MP3Quran, Quran Foundation). Sie schützt die Dienste und uns vor einem
 * eigenen Fehler: Eine Schleife, die immer wieder nachfragt, würde sonst die App für alle sperren lassen.
 * Gegen jemanden, der die App umbaut, hilft sie nicht. Das müssen und können nur die Dienste selbst.
 */
export interface RequestLimit {
  /** Darf jetzt abgerufen werden? Zählt den Abruf gleich mit. */
  take(): boolean;
  /** Der Dienst hat um eine Pause gebeten (Antwort 429 oder 503). */
  pause(seconds: number): void;
}

const DEFAULT_PAUSE_S = 30;
const LONGEST_PAUSE_S = 10 * 60;

export function createRequestLimit(max: number, windowMs: number, now: () => number = Date.now): RequestLimit {
  let times: number[] = [];
  let blockedUntil = 0;
  return {
    take() {
      const t = now();
      // Stellt jemand die Uhr zurück, zählen die alten Einträge nicht mehr.
      times = times.filter((x) => x <= t && t - x < windowMs);
      if (blockedUntil - t > LONGEST_PAUSE_S * 1000) blockedUntil = 0;
      if (t < blockedUntil || times.length >= max) return false;
      times.push(t);
      return true;
    },
    pause(seconds) {
      const s = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, LONGEST_PAUSE_S) : DEFAULT_PAUSE_S;
      blockedUntil = Math.max(blockedUntil, now() + s * 1000);
    },
  };
}

const MINUTE = 60_000;
/** Wortzeiten: eine je Sure. MP3Quran erlaubt 600 je Minute, so viel braucht niemand. */
export const timingLimit = createRequestLimit(30, MINUTE);
/** Einzelne Wörter antippen: zwei je Sekunde */
export const wordLimit = createRequestLimit(120, MINUTE);
