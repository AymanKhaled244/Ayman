/**
 * Das Spracherkennungs-Modell, das die App lädt: hört alle 40 ms, wie wahrscheinlich jeder
 * arabische Buchstabe ist (Messwerte: tools/model/acoustic-test/README.md).
 *
 * WICHTIG beim Aktualisieren: `fileName` mitändern (Versionsnummer).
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
  /** Lizenz des Modells */
  license: string;
  /** Herkunft des Modells (für "Über die App") */
  sourceUrl: string;
  /** Pflicht-Nennung laut Lizenz, für "Über die App" */
  credit: string;
}

/**
 * Eigene, unveränderte Kopie des Modells, damit der Download nicht von einem fremden Konto abhängt.
 * Feste Version, passend zu Größe und Prüfsumme.
 */
const DOWNLOAD =
  'https://huggingface.co/KoranApp/koran-app-models/resolve/537f5e54d2245744ee5560738a46eb136e6b77c8/quran-letters-int8-v1.onnx';

export const MODEL: ModelSpec = {
  fileName: 'quran-letters-int8-v1.onnx',
  url: DOWNLOAD,
  sizeBytes: 173847393,
  sha256: 'acfecea696b8ab2e99cf40cd7463bc3a4e323a4771dd7e54db372d076d51a97c',
  displayName: 'Koran-Buchstaben-Modell',
  license: 'CC BY 4.0',
  sourceUrl: 'https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar',
  credit:
    'quran-fastconformer-ctc-ar von mrmuminov (CC BY 4.0), auf Basis von NVIDIA stt_ar_fastconformer_hybrid_large_pcd_v1.0 (CC BY 4.0)',
};
