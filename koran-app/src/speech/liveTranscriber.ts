/**
 * Live-Erkennung während der Aufnahme: verarbeitet das Audio in Abschnitten und
 * liefert nach jedem Schritt den bisher gehörten Gesamttext.
 *
 * Ablauf je Schritt (der Aufrufer ruft `step()` etwa alle 2–3 s auf):
 *  1. Neue Samples holen und an den offenen „Schwanz“ (noch nicht festgeschriebenes
 *     Audio) hängen.
 *  2. Den Schwanz erkennen (Whisper, schnelle Einstellungen). Neues Audio, das nur
 *     Stille ist, spart die Erkennung.
 *  3. Festschreiben, damit die Erkennung kurz bleibt:
 *     A) Endet der Schwanz in einer Pause (≥ 0,5 s) und ist er ≥ 3 s lang, wird sein
 *        Text übernommen und der Schwanz geleert – ohne zusätzliche Erkennung.
 *        Rezitierende machen zwischen Versen/Atemzügen fast immer solche Pausen.
 *     B) Ist der Schwanz länger als 14 s (keine Pause), wird an der spätesten Stille
 *        (sonst am leisesten Rahmen) geschnitten: den vorderen Teil erkennen und
 *        festschreiben, den Rest neu erkennen.
 *  4. Zu langsam? Braucht die Erkennung länger als ein Schritt dauern darf
 *     (`maxStepMs`, zweimal hintereinander), meldet `tooSlow` – der Aufrufer
 *     schaltet dann auf die normale Auswertung nach dem Stopp zurück
 *     (iPhone 11–13, große Modelle).
 *
 * Keine nativen Abhängigkeiten (alles injiziert) → mit Jest testbar.
 */
import {
  concatSamples,
  findSplitPoint,
  frameRms,
  isAllSilence,
  msToSamples,
  samplesToMs,
  silenceThreshold,
  trailingSilenceMs,
} from './pcm';

export interface LiveTranscriberDeps {
  /** Neue Samples seit dem letzten Aufruf (leer, wenn nichts Neues da ist). */
  readNew(): Promise<Int16Array>;
  /** Erkennt einen Abschnitt; liefert bereinigten Text ('' = nichts erkannt). */
  transcribe(samples: Int16Array): Promise<string>;
  /** Uhr in ms (für Tests austauschbar). */
  now(): number;
}

export interface LiveTranscriberConfig {
  /** Kürzester Schwanz, der erkannt wird. */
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
   * Höchste Erkennungszeit je Schritt. Dauert ein Schritt länger, kommt die
   * Rückmeldung zu spät (der nächste Schritt hat dann schon mehr Audio als geplant).
   * Nicht relativ zum neuen Audio gemessen: in einer ausgelasteten Schleife wächst
   * das neue Audio mit der Rechenzeit mit, ein langsames Gerät fiele so nie auf.
   */
  maxStepMs: number;
  /** So viele zu langsame Schritte hintereinander → `tooSlow`. */
  maxSlowSteps: number;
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
});

export interface LiveStepResult {
  /** Bisher gehörter Gesamttext (festgeschrieben + Schwanz). */
  transcript: string;
  /** Hat sich der Gesamttext in diesem Schritt geändert? */
  changed: boolean;
  /** Reine Erkennungszeit dieses Schritts in ms (0 = keine Erkennung). */
  processingMs: number;
  /** Dauer des in diesem Schritt neu hinzugekommenen Audios in ms. */
  newAudioMs: number;
  /** Erkennung dauerte länger als `maxStepMs`. */
  slow: boolean;
}

export class LiveTranscriber {
  private readonly deps: LiveTranscriberDeps;
  private readonly config: LiveTranscriberConfig;
  private committed: string[] = [];
  private tail: Int16Array = new Int16Array(0);
  private tailText = '';
  private transcriptions = 0;
  private slowStreak = 0;

  constructor(deps: LiveTranscriberDeps, config: Partial<LiveTranscriberConfig> = {}) {
    this.deps = deps;
    this.config = { ...DEFAULT_LIVE_CONFIG, ...config };
  }

  /** Bisher gehörter Gesamttext. */
  get transcript(): string {
    return [...this.committed, this.tailText].filter((s) => s.length > 0).join(' ');
  }

  /** Erkennung kommt nicht hinterher → Live-Modus für diese Runde abschalten. */
  get tooSlow(): boolean {
    return this.slowStreak >= this.config.maxSlowSteps;
  }

  /** Länge des noch offenen Audios in ms (für Tests/Diagnose). */
  get tailMs(): number {
    return samplesToMs(this.tail.length);
  }

  async step(): Promise<LiveStepResult> {
    const c = this.config;
    const before = this.transcript;
    const fresh = await this.deps.readNew();
    if (fresh.length > 0) this.tail = concatSamples(this.tail, fresh);
    const newAudioMs = samplesToMs(fresh.length);
    let processingMs = 0;
    let transcribed = false;

    const run = async (samples: Int16Array): Promise<string> => {
      const t0 = this.deps.now();
      try {
        return (await this.deps.transcribe(samples)).trim();
      } finally {
        processingMs += this.deps.now() - t0;
        this.transcriptions++;
        transcribed = true;
      }
    };

    if (this.tail.length >= msToSamples(c.minTailMs)) {
      const threshold = silenceThreshold(frameRms(this.tail));
      const firstOfSession = this.transcriptions === 0;
      const pauseAtEnd = () => trailingSilenceMs(this.tail, threshold) >= c.commitTrailingSilenceMs;

      if (samplesToMs(this.tail.length) >= c.maxTailMs && !pauseAtEnd()) {
        // Regel B: zu lang ohne Pause → vorne an der besten Stelle abschneiden,
        // den vorderen Teil erkennen und festschreiben; der Rest bleibt offen.
        const split = findSplitPoint(
          this.tail,
          msToSamples(c.splitMinMs),
          this.tail.length - msToSamples(c.splitReserveMs),
          threshold,
        );
        const head = this.tail.slice(0, split);
        const headText = isAllSilence(head, threshold) ? '' : await run(head);
        if (headText) this.committed.push(headText);
        this.tail = this.tail.slice(split);
        this.tailText = '';
      }

      // Offenen Teil erkennen – außer es kam nur Stille dazu (Text bleibt gültig).
      const nothingNew = fresh.length === 0 || isAllSilence(fresh, threshold);
      const tailUsable = this.tail.length >= msToSamples(c.minTailMs) && !isAllSilence(this.tail, threshold);
      if (!tailUsable) this.tailText = '';
      else if (!(nothingNew && this.tailText !== '')) this.tailText = await run(this.tail);

      if (samplesToMs(this.tail.length) >= c.commitMinMs && pauseAtEnd()) {
        // Regel A: Pause am Ende → festschreiben (oder Stille/Geräusch verwerfen).
        if (this.tailText) this.committed.push(this.tailText);
        this.tail = new Int16Array(0);
        this.tailText = '';
      }

      // Der erste Lauf lädt evtl. noch das Modell → nicht als „zu langsam“ werten.
      if (transcribed && !firstOfSession) {
        this.slowStreak = processingMs > c.maxStepMs ? this.slowStreak + 1 : 0;
      }
    }

    const transcript = this.transcript;
    return {
      transcript,
      changed: transcript !== before,
      processingMs,
      newAudioMs,
      slow: transcribed && processingMs > c.maxStepMs,
    };
  }
}
