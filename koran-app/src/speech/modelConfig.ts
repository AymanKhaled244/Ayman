/**
 * Welches Spracherkennungs-Modell die App lädt.
 *
 * Werte kommen aus Task 3 (Modellwahl). Solange `url` mit "TODO" beginnt, gilt das
 * Modell als "noch nicht veröffentlicht": `getModelState()` liefert dann einen
 * `error`-Zustand mit deutscher Meldung, und es wird nichts heruntergeladen.
 *
 * WICHTIG beim Aktualisieren des Modells: `fileName` mitändern (z. B. Versionsnummer
 * anhängen). Alte Dateien im Ordner `models/` werden dann automatisch gelöscht, und
 * eine halb passende alte Datei kann nie als "fertig" gelten.
 */
export interface ModelSpec {
  /** Dateiname im Ordner `<Dokumente>/models/` */
  fileName: string;
  /** Direkter HTTPS-Download-Link (z. B. GitHub-Release-Asset) */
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
}

export const MODEL: ModelSpec = {
  fileName: 'quran-whisper.bin',
  url: 'TODO_FROM_TASK3',
  sizeBytes: 0,
  sha256: 'TODO_FROM_TASK3',
  displayName: 'Whisper Base (Koran, Arabisch)',
  license: 'Apache-2.0',
  sourceUrl: 'https://huggingface.co/tarteel-ai/whisper-base-ar-quran',
};
