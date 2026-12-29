import type { EarName } from '../../modules/quran-ear';

/**
 * Die vier Modelle der Spracherkennung. Für den Nutzer ist es ein einziger Download.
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
 * Eigene Kopien der Modelle, damit der Download nicht von einem fremden Konto abhängt.
 * Feste Versionen, passend zu Größe und Prüfsumme.
 */
const DOWNLOAD = 'https://huggingface.co/KoranApp/koran-app-models/resolve/';
const EARS_DOWNLOAD = `${DOWNLOAD}05348da576adfb45e6697bbb6b5941bdedc4fdb2/`;
const MUAALEM_DOWNLOAD = `${DOWNLOAD}9e80f3e7637520b95cd2889ef96e020c153ce857/`;

/**
 * Buchstaben-Modell: hört alle 40 ms, wie wahrscheinlich jeder arabische Buchstabe ist
 * (Messwerte: tools/model/acoustic-test/README.md).
 */
export const MODEL: ModelSpec = {
  fileName: 'quran-letters-int8-v1.onnx',
  url: `${DOWNLOAD}537f5e54d2245744ee5560738a46eb136e6b77c8/quran-letters-int8-v1.onnx`,
  sizeBytes: 173847393,
  sha256: 'acfecea696b8ab2e99cf40cd7463bc3a4e323a4771dd7e54db372d076d51a97c',
  displayName: 'Koran-Buchstaben-Modell',
  license: 'CC BY 4.0',
  sourceUrl: 'https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar',
  credit:
    'quran-fastconformer-ctc-ar von mrmuminov (CC BY 4.0), auf Basis von NVIDIA stt_ar_fastconformer_hybrid_large_pcd_v1.0 (CC BY 4.0)',
};

/** Aussprache-Modelle: hören nach der Aufnahme, welcher Laut wirklich kam (Messwerte: tools/model/ears/README.md). */
export const EAR_MODELS: Record<EarName, ModelSpec> = {
  muaalem: {
    fileName: 'ears-muaalem-int8-v1.onnx',
    url: `${MUAALEM_DOWNLOAD}ears-muaalem-int8-v1.onnx`,
    sizeBytes: 126090013,
    sha256: '822b90ef8a29ebf340be1b02056c1d5b695a1cd357f50427d44c4b963af4e1b3',
    displayName: 'Muaalem FastConformer base v1',
    license: 'Quran Muaalem License 1.1',
    sourceUrl: 'https://huggingface.co/obadx/muaalem-fastconformer-base-v1',
    credit:
      'Muaalem FastConformer base v1 von obadx (Quran Muaalem License 1.1), für diese App umgewandelt (ONNX, nur die Laute) und verkleinert (int8)',
  },
  tajweed: {
    fileName: 'ears-tajweed-int8-v1.onnx',
    url: `${EARS_DOWNLOAD}ears-tajweed-int8-v1.onnx`,
    sizeBytes: 26173031,
    sha256: 'e5ad85977c2ac231052555f1d381d41f9e345bb9f68e65920eb8bf836122711d',
    displayName: 'HisnLabs Tajweed v2',
    license: 'Apache License 2.0',
    sourceUrl: 'https://huggingface.co/Hisnlabs/tajweed-v2',
    credit:
      'HisnLabs Tajweed v2 (Apache License 2.0), für diese App neu verkleinert (int8). Es hat von Muaalem v3.2 von obadx gelernt (Quran Muaalem License 1.1)',
  },
  tilawa: {
    fileName: 'ears-tilawa-int8-v1.onnx',
    url: `${EARS_DOWNLOAD}ears-tilawa-int8-v1.onnx`,
    sizeBytes: 25519657,
    sha256: '97c77d5fceff2d07e581050d8d67ba0485834b7aeb3af9da986e858f0e89698e',
    displayName: 'Tilawa v6',
    license: 'MIT',
    sourceUrl: 'https://github.com/yazinsai/tilawa',
    credit: 'Tilawa v6 von yazinsai (MIT), für diese App umgebaut, damit es die ganze Aufnahme auf einmal hört',
  },
};

/** Alles, was geladen wird, das größte zuerst. */
export const MODELS: readonly ModelSpec[] = [MODEL, EAR_MODELS.muaalem, EAR_MODELS.tajweed, EAR_MODELS.tilawa];
