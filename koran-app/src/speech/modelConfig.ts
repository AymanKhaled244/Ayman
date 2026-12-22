/**
 * Welches Spracherkennungs-Modell die App lädt.
 *
 * Zwei Stufen (Auswahl und Messwerte: tools/model/REPORT.md):
 * - `accurate` (Standard, neuere iPhones mit ≥ 6 GB Arbeitsspeicher, z. B. ab iPhone 13 Pro/14):
 *   whisper-turbo-quran (large-v3-turbo), 574 MB, ~1 % Wortfehler im Test.
 * - `fast` (iPhone 11/12/13/13 mini/SE mit 4 GB): whisper-small-ar-quran, 264 MB, ~2,3 %.
 *   Die große Stufe wäre dort sehr langsam (kein Metal unter A14, wenig Speicher).
 *
 * Solange `url` mit "TODO" beginnt, gilt das Modell als "noch nicht veröffentlicht":
 * `getModelState()` liefert dann einen `error`-Zustand mit deutscher Meldung.
 *
 * WICHTIG beim Aktualisieren eines Modells: `fileName` mitändern (Versionsnummer).
 * Alte Dateien im Ordner `models/` werden dann automatisch gelöscht.
 */
export interface ModelSpec {
  /** Dateiname im Ordner `<Dokumente>/models/` */
  fileName: string;
  /** Direkter HTTPS-Download-Link */
  url: string;
  /** Exakte Dateigröße in Bytes – Pflicht für die Prüfung nach dem Download */
  sizeBytes: number;
  /** SHA-256 der Datei, 64 Hex-Zeichen (klein) */
  sha256: string;
  /** Anzeigename, z. B. für Einstellungen / "Über die App" */
  displayName: string;
  /** Lizenz des Modells (nur Apache-2.0 oder MIT erlaubt) */
  license: string;
  /** Herkunft des Modells (für "Über die App") */
  sourceUrl: string;
  /** Mitwirkende/Grundlage, für "Über die App" */
  credit: string;
}

export type ModelTier = 'accurate' | 'fast';

/**
 * Ordner, aus dem die Modelle geladen werden (Hugging Face, kostenlos auch bei
 * vielen Nutzern). Repo: huggingface.co/KoranApp/koran-app-models (GitHub-Releases sind aus der Arbeitsumgebung gesperrt).
 * "TODO…" = noch nicht hochgeladen.
 */
export const MODEL_BASE_URL = 'https://huggingface.co/KoranApp/koran-app-models/resolve/main';

function urlFor(fileName: string): string {
  return MODEL_BASE_URL.startsWith('TODO') ? MODEL_BASE_URL : `${MODEL_BASE_URL}/${fileName}`;
}

export const MODELS: Record<ModelTier, ModelSpec> = {
  accurate: {
    fileName: 'quran-turbo-q5_0-v1.bin',
    url: urlFor('quran-turbo-q5_0-v1.bin'),
    sizeBytes: 574041195,
    sha256: 'fa0f8952dd2c9439ac2fad2edb4d9112cb15f200c6d2773944e24740275e56d1',
    displayName: 'Whisper Turbo Koran (genau)',
    license: 'Apache-2.0',
    sourceUrl: 'https://huggingface.co/baristiran/whisper-turbo-quran',
    credit:
      'whisper-turbo-quran von Tarık İsmet Alkan (Apache-2.0), auf Basis von OpenAI Whisper large-v3-turbo (MIT)',
  },
  fast: {
    fileName: 'quran-small-q8_0-v1.bin',
    url: urlFor('quran-small-q8_0-v1.bin'),
    sizeBytes: 264464624,
    sha256: 'c78565da1a3c7747f80ecb744acde6a59c17ca63f47c066cdb434a1b18cdf89c',
    displayName: 'Whisper Small Koran (schnell)',
    license: 'Apache-2.0',
    sourceUrl: 'https://huggingface.co/deepdml/whisper-small-ar-quran-mix-norm',
    credit:
      'whisper-small-ar-quran-mix-norm von deepdml (Apache-2.0), auf Basis von OpenAI Whisper small (MIT)',
  },
};

/** Ab so viel Arbeitsspeicher wird das große, genaue Modell genutzt (iPhones haben 4, 6 oder 8 GB). */
export const ACCURATE_MIN_MEMORY_BYTES = 5.5 * 1024 ** 3;

/**
 * Wählt die Stufe nach Arbeitsspeicher. Unbekannt (null) → genaues Modell, denn
 * neue Geräte haben Vorrang; ältere melden ihren Speicher zuverlässig.
 */
export function chooseModelTier(totalMemoryBytes: number | null | undefined): ModelTier {
  if (typeof totalMemoryBytes !== 'number' || !(totalMemoryBytes > 0)) return 'accurate';
  return totalMemoryBytes >= ACCURATE_MIN_MEMORY_BYTES ? 'accurate' : 'fast';
}

function deviceMemory(): number | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Device = require('expo-device') as typeof import('expo-device');
    return Device.totalMemory ?? null;
  } catch {
    return null;
  }
}

/** Stufe dieses Geräts (einmal beim Start bestimmt). */
export const MODEL_TIER: ModelTier = chooseModelTier(deviceMemory());

/** Das Modell, das auf diesem Gerät geladen wird. */
export const MODEL: ModelSpec = MODELS[MODEL_TIER];
