/**
 * Live-Erkennung während der Aufnahme: hört den neuen Ton in Abschnitten an und
 * liefert nach jedem Schritt den Abgleich für alles bisher Gesagte.
 *
 * Ablauf je Schritt (der Aufrufer ruft `step()` so oft auf, wie `liveWaitMs` es erlaubt):
 *  1. Neue Samples holen und an den offenen „Schwanz“ (noch nicht festgeschriebenes
 *     Audio) hängen.
 *  2. Den Schwanz anhören (Buchstaben-Modell). Neues Audio, das nur Stille ist, spart das.
 *  3. Festschreiben, damit der Schwanz kurz bleibt:
 *     A) Endet der Schwanz in einer Pause (≥ 0,5 s) und ist er ≥ 3 s lang, wird das
 *        Gehörte übernommen und der Schwanz geleert – ohne nochmal anzuhören.
 *        Rezitierende machen zwischen Versen/Atemzügen fast immer solche Pausen.
 *     B) Ist der Schwanz länger als 14 s (keine Pause), wird an der spätesten Stille
 *        (sonst am leisesten Rahmen) geschnitten: den vorderen Teil anhören und
 *        festschreiben, den Rest neu anhören.
 *  4. Mit dem Soll-Text abgleichen (`LiveAligner`).
 *  5. Zu langsam? Braucht das Rechnen länger als ein Schritt dauern darf
 *     (`maxStepMs`, zweimal hintereinander), bleibt der Schwanz ab dann kürzer.
 *     Reicht auch das nicht, meldet `tooSlow` – der Aufrufer schaltet dann für
 *     diese Aufnahme auf die normale Auswertung nach dem Stopp zurück.
 *
 * Keine nativen Abhängigkeiten (alles injiziert) → mit Jest testbar.
 */
import type { LiveFrames } from '@/recitation/liveAligner';
import type { AlignmentResult } from '@/types';

import {
  concatSamples,
  findSplitPoint,
  FRAME_SAMPLES,
  frameRms,
  isQuiet,
  msToSamples,
  samplesToMs,
  SILENCE_RMS_MIN,
  silenceThreshold,
  trailingSilenceMs,
} from './pcm';

export interface LiveTranscriberDeps {
  /** Neue Samples seit dem letzten Aufruf (leer, wenn nichts Neues da ist). */
  readNew(): Promise<Int16Array>;
  /** Hört einen Abschnitt an (0 Rahmen = nichts gehört). */
  hear(samples: Int16Array): Promise<LiveFrames>;
  /** Vergleicht mit dem Soll-Text, im echten Betrieb ein `LiveAligner`. */
  aligner: {
    /** `cut` = mitten im Redefluss geschnitten (Regel B) */
    commit(audio: LiveFrames, cut: boolean): void;
    align(tail: LiveFrames | null): Promise<AlignmentResult>;
  };
  /** Uhr in ms (für Tests austauschbar). */
  now(): number;
}

export interface LiveTranscriberConfig {
  /** Kürzester Schwanz, der angehört wird. */
  minTailMs: number;
  /** Mindestlänge für Festschreiben an einer Pause (Regel A). */
  commitMinMs: number;
  /** Nötige Pause am Ende für Regel A. */
  commitTrailingSilenceMs: number;
  /** Längster Schwanz, danach wird geschnitten (Regel B). */
  maxTailMs: number;
  /** Frühester Schnittpunkt bei Regel B. */
  splitMinMs: number;
  /** So viel Audio bleibt bei Regel B mindestens im Schwanz. */
  splitReserveMs: number;
  /**
   * Höchste Rechenzeit je Schritt. Dauert ein Schritt länger, kommt die
   * Rückmeldung zu spät (der nächste Schritt hat dann schon mehr Audio als geplant).
   * Nicht relativ zum neuen Audio gemessen: in einer ausgelasteten Schleife wächst
   * das neue Audio mit der Rechenzeit mit, ein langsames Gerät fiele so nie auf.
   */
  maxStepMs: number;
  /** So viele zu langsame Schritte hintereinander → kürzerer Schwanz, danach `tooSlow`. */
  maxSlowSteps: number;
  /** Längster Schwanz auf langsamen Geräten */
  shortTailMs: number;
}

export const DEFAULT_LIVE_CONFIG: Readonly<LiveTranscriberConfig> = Object.freeze({
  minTailMs: 1000,
  commitMinMs: 3000,
  commitTrailingSilenceMs: 500,
  maxTailMs: 14000,
  splitMinMs: 3000,
  splitReserveMs: 1500,
  maxStepMs: 3000,
  maxSlowSteps: 2,
  shortTailMs: 7000,
});

export interface LiveStepResult {
  /** Abgleich für alles bisher Gesagte; `null`, solange noch nichts gehört wurde. */
  evaluation: AlignmentResult | null;
  /** Rechenzeit dieses Schritts in ms (0 = nichts Neues gehört). */
  processingMs: number;
  /** Dauer des in diesem Schritt neu hinzugekommenen Audios in ms. */
  newAudioMs: number;
  /** So lange ist es am Ende schon still, in ms */
  quietMs: number;
}

export class LiveTranscriber {
  private readonly deps: LiveTranscriberDeps;
  private readonly config: LiveTranscriberConfig;
  private tail: Int16Array = new Int16Array(0);
  /** Was im Schwanz gehört wurde (`null` = nichts). */
  private tailHeard: LiveFrames | null = null;
  private evaluation: AlignmentResult | null = null;
  private firstRun = true;
  private slowStreak = 0;
  private short = false;
  private quietMs = 0;
  /** Stille-Schwelle aus dem letzten längeren Stück */
  private threshold = SILENCE_RMS_MIN;

  constructor(deps: LiveTranscriberDeps, config: Partial<LiveTranscriberConfig> = {}) {
    this.deps = deps;
    this.config = { ...DEFAULT_LIVE_CONFIG, ...config };
  }

  /** Erkennung kommt nicht hinterher → Live-Modus für diese Runde abschalten. */
  get tooSlow(): boolean {
    return this.short && this.slowStreak >= this.config.maxSlowSteps;
  }

  /** Länge des noch offenen Audios in ms (für Tests/Diagnose). */
  get tailMs(): number {
    return samplesToMs(this.tail.length);
  }

  async step(): Promise<LiveStepResult> {
    const c = this.config;
    const { aligner, now } = this.deps;
    const fresh = await this.deps.readNew();
    if (fresh.length > 0) this.tail = concatSamples(this.tail, fresh);
    const newAudioMs = samplesToMs(fresh.length);
    if (this.tail.length < msToSamples(c.minTailMs)) {
      if (fresh.length > 0) this.quietMs = isQuiet(frameRms(fresh), this.threshold) ? this.quietMs + newAudioMs : 0;
      return { evaluation: this.evaluation, processingMs: 0, newAudioMs, quietMs: this.quietMs };
    }

    const startedAt = now();
    let heardAnything = false;
    const hear = async (samples: Int16Array): Promise<LiveFrames | null> => {
      heardAnything = true;
      const audio = await this.deps.hear(samples);
      return audio.frames > 0 ? audio : null;
    };

    let rms = frameRms(this.tail);
    const threshold = silenceThreshold(rms);
    this.threshold = threshold;
    const silentEnd = trailingSilenceMs(rms, threshold);
    const pauseAtEnd = silentEnd >= c.commitTrailingSilenceMs;
    this.quietMs = isQuiet(rms, threshold) ? this.quietMs + newAudioMs : silentEnd;

    if (this.tailMs >= (this.short ? c.shortTailMs : c.maxTailMs) && !pauseAtEnd) {
      // Regel B: zu lang ohne Pause → vorne an der besten Stelle abschneiden,
      // den vorderen Teil anhören und festschreiben; der Rest bleibt offen.
      const split = findSplitPoint(
        rms,
        msToSamples(c.splitMinMs),
        this.tail.length - msToSamples(c.splitReserveMs),
        threshold,
      );
      const splitFrame = Math.floor(split / FRAME_SAMPLES);
      const head = isQuiet(rms.subarray(0, splitFrame), threshold) ? null : await hear(this.tail.slice(0, split));
      if (head) aligner.commit(head, true);
      this.tail = this.tail.slice(split);
      rms = rms.subarray(splitFrame);
      this.tailHeard = null;
    }

    // Offenen Teil anhören – außer es kam nur Stille dazu (das Gehörte bleibt gültig).
    const nothingNew = isQuiet(frameRms(fresh), threshold);
    if (this.tail.length < msToSamples(c.minTailMs) || isQuiet(rms, threshold)) this.tailHeard = null;
    else if (!nothingNew || this.tailHeard === null) this.tailHeard = await hear(this.tail);

    if (heardAnything) this.evaluation = await aligner.align(this.tailHeard);

    if (this.tailMs >= c.commitMinMs && pauseAtEnd) {
      // Regel A: Pause am Ende → festschreiben (oder Stille/Geräusch verwerfen).
      if (this.tailHeard) aligner.commit(this.tailHeard, false);
      this.tail = new Int16Array(0);
      this.tailHeard = null;
    }

    const processingMs = heardAnything ? now() - startedAt : 0;
    // Der erste Lauf lädt evtl. noch das Modell → nicht als „zu langsam“ werten.
    if (heardAnything && !this.firstRun) this.slowStreak = processingMs > c.maxStepMs ? this.slowStreak + 1 : 0;
    if (heardAnything) this.firstRun = false;
    if (!this.short && this.slowStreak >= c.maxSlowSteps) {
      this.short = true;
      this.slowStreak = 0;
    }
    return { evaluation: this.evaluation, processingMs, newAudioMs, quietMs: this.quietMs };
  }
}

/** Auf schnellen Geräten zwei- bis dreimal pro Sekunde, damit die Punkte Wort für Wort kommen. */
const LIVE_WAIT_MIN_MS = 250;
const LIVE_WAIT_MAX_MS = 2500;

/** Pause bis zum nächsten Schritt: etwa so lang wie gerechnet wurde. So bleibt das Handy höchstens halb ausgelastet und kühl. */
export function liveWaitMs(processingMs: number): number {
  return Math.min(LIVE_WAIT_MAX_MS, Math.max(LIVE_WAIT_MIN_MS, processingMs));
}
