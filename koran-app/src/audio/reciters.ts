/**
 * Rezitatoren (Scheichs), deren ganze Suren mit Wort-Zeitmarken verfügbar sind.
 *
 * Audio: download.quranicaudio.com (QuranicAudio / Quran Foundation), gestreamt, nicht kopiert.
 * Zeitmarken: quran.com, Rezitations-ID `qdcId` (siehe docs/audio-sources.md).
 * Geprüft 2026-12-22: für alle hier gelisteten liegen alle 114 Suren auf dem CDN, und für jede
 * Sure gibt es Wort-Segmente. (Sa'ud Ash-Shuraim fehlt bewusst: 99 von 114 Dateien sind 404.)
 */

export interface Reciter {
  /** Stabile ID der App (wird in den Einstellungen gespeichert – nie umbenennen). */
  id: string;
  /** Anzeigename (deutsche Umschrift) */
  name: string;
  /** Arabischer Name */
  nameArabic: string;
  /** Stil auf Deutsch */
  style: string;
  /** Kurzer Hinweis für die Auswahl */
  hint?: string;
  /** Rezitations-ID bei quran.com (für die Zeitmarken) */
  qdcId: number;
  /** Ordner auf download.quranicaudio.com, z. B. "qdc/mishari_al_afasy/murattal" */
  audioPath: string;
}

export const RECITERS: readonly Reciter[] = Object.freeze([
  {
    id: 'alafasy',
    name: 'Mishary Rashid Alafasy',
    nameArabic: 'مشاري راشد العفاسي',
    style: 'Murattal',
    qdcId: 7,
    audioPath: 'qdc/mishari_al_afasy/murattal',
  },
  {
    id: 'husary',
    name: 'Mahmoud Khalil Al-Husary',
    nameArabic: 'محمود خليل الحصري',
    style: 'Murattal',
    qdcId: 6,
    audioPath: 'qdc/khalil_al_husary/murattal',
  },
  {
    id: 'husary-muallim',
    name: 'Mahmoud Khalil Al-Husary',
    nameArabic: 'محمود خليل الحصري',
    style: 'Muallim (Lehr-Rezitation)',
    hint: 'Sehr langsam und deutlich – gut zum Nachsprechen.',
    qdcId: 12,
    audioPath: 'qdc/khalil_al_husary/muallim',
  },
  {
    id: 'minshawi',
    name: 'Mohamed Siddiq Al-Minshawi',
    nameArabic: 'محمد صديق المنشاوي',
    style: 'Murattal',
    qdcId: 9,
    audioPath: 'qdc/siddiq_minshawi/murattal',
  },
  {
    id: 'abdulbasit',
    name: 'Abdul Basit Abdus-Samad',
    nameArabic: 'عبد الباسط عبد الصمد',
    style: 'Murattal',
    qdcId: 2,
    audioPath: 'qdc/abdul_baset/murattal',
  },
  {
    id: 'abdulbasit-mujawwad',
    name: 'Abdul Basit Abdus-Samad',
    nameArabic: 'عبد الباسط عبد الصمد',
    style: 'Mujawwad (melodisch)',
    qdcId: 1,
    audioPath: 'qdc/abdul_baset/mujawwad',
  },
  {
    id: 'sudais',
    name: 'Abdur-Rahman As-Sudais',
    nameArabic: 'عبد الرحمن السديس',
    style: 'Murattal',
    qdcId: 3,
    audioPath: 'qdc/abdurrahmaan_as_sudais/murattal',
  },
]);

export const DEFAULT_RECITER_ID = 'alafasy';

export function isReciterId(value: unknown): value is string {
  return typeof value === 'string' && RECITERS.some((r) => r.id === value);
}

/** Rezitator zur ID; Unbekanntes → Standard (Alafasy). */
export function getReciter(id: string | null | undefined): Reciter {
  return RECITERS.find((r) => r.id === id) ?? RECITERS.find((r) => r.id === DEFAULT_RECITER_ID)!;
}

/** "Mishary Rashid Alafasy" bzw. "Mahmoud Khalil Al-Husary · Muallim (Lehr-Rezitation)" bei Namensgleichheit. */
export function reciterLabel(reciter: Reciter): string {
  const sameName = RECITERS.filter((r) => r.name === reciter.name).length > 1;
  return sameName ? `${reciter.name} · ${reciter.style}` : reciter.name;
}

/** Kurzform für enge Stellen (Abspiel-Leiste): Familienname, z. B. "Alafasy", "Al-Husary". */
export function reciterShortLabel(reciter: Reciter): string {
  const parts = reciter.name.split(' ');
  return parts[parts.length - 1] || reciter.name;
}
