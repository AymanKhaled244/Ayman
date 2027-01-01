/**
 * Rezitatoren mit Wortzeiten für alle 114 Suren (Hafs), je einer mit seiner besten Aufnahme. Woher Ton und Zeiten kommen: `sources.ts`.
 *
 * Ausgewählt am 01.01.2027 aus 157 vollständigen Rezitationen bei mp3quran (Prüfung und Zahlen: docs/audio-sources.md): alle 114
 * Dateien da und passend zu den Zeiten, fast keine fehlenden Wörter, ordentlicher Ton. Abdul Basit kommt von quran.com, weil seine
 * Aufnahme dort deutlich besser klingt (192 statt 32 kbit/s).
 */
import type { SourceRefs } from './sources';

export type ReciterGroup = 'egypt' | 'haramain' | 'more';

export interface Reciter {
  /** Stabile ID der App (steht in den Einstellungen, nie umbenennen) */
  id: string;
  /** Anzeigename (Umschrift) */
  name: string;
  nameArabic: string;
  group: ReciterGroup;
  /** Nur, wenn es nicht die gewöhnliche Rezitation ist */
  style?: string;
  hint?: string;
  refs: SourceRefs;
}

export const RECITER_GROUPS: readonly { id: ReciterGroup; title: string }[] = [
  { id: 'egypt', title: 'Die großen Ägypter' },
  { id: 'haramain', title: 'Imame aus Mekka und Medina' },
  { id: 'more', title: 'Weitere bekannte Stimmen' },
];

export const RECITERS: readonly Reciter[] = Object.freeze<Reciter[]>([
  {
    id: 'husary',
    name: 'Mahmoud Khalil Al-Husary',
    nameArabic: 'محمود خليل الحصري',
    group: 'egypt',
    refs: { mp3quran: { code: 'mahmoud-husary/r1' }, quranCom: { id: 6, path: 'qdc/khalil_al_husary/murattal/{n}.mp3' } },
  },
  {
    id: 'minshawi',
    name: 'Mohamed Siddiq Al-Minshawi',
    nameArabic: 'محمد صديق المنشاوي',
    group: 'egypt',
    refs: { mp3quran: { code: 'muhammad-minshawi/r1' }, quranCom: { id: 9, path: 'qdc/siddiq_minshawi/murattal/{n}.mp3' } },
  },
  {
    id: 'abdulbasit',
    name: 'Abdul Basit Abdus-Samad',
    nameArabic: 'عبد الباسط عبد الصمد',
    group: 'egypt',
    refs: { quranCom: { id: 2, path: 'qdc/abdul_baset/murattal/{n}.mp3' } },
  },
  {
    id: 'mustafa-ismail',
    name: 'Mustafa Ismail',
    nameArabic: 'مصطفى إسماعيل',
    group: 'egypt',
    refs: { mp3quran: { code: 'mustafa-ismail/r1' } },
  },
  {
    id: 'banna',
    name: 'Mahmoud Ali Al-Banna',
    nameArabic: 'محمود علي البنا',
    group: 'egypt',
    refs: { mp3quran: { code: 'mahmoud-banna/r1' } },
  },
  {
    id: 'tablawi',
    name: 'Muhammad Al-Tablawi',
    nameArabic: 'محمد الطبلاوي',
    group: 'egypt',
    refs: { mp3quran: { code: 'muhammad-tablawi/r1' } },
  },
  {
    id: 'abdulhakam',
    name: 'Mahmoud Abdul-Hakam',
    nameArabic: 'محمود عبد الحكم',
    group: 'egypt',
    refs: { mp3quran: { code: 'mahmoud-abdulhakam/r1' } },
  },
  {
    id: 'naina',
    name: 'Ahmad Naina',
    nameArabic: 'أحمد نعينع',
    group: 'egypt',
    refs: { mp3quran: { code: 'ahmad-naina/r1' } },
  },
  {
    id: 'amer',
    name: 'Ahmad Amer',
    nameArabic: 'أحمد عامر',
    group: 'egypt',
    refs: { mp3quran: { code: 'ahmad-amer/r1' } },
  },
  {
    id: 'husary-muallim',
    name: 'Mahmoud Khalil Al-Husary',
    nameArabic: 'محمود خليل الحصري',
    group: 'egypt',
    style: 'Lehr-Rezitation',
    hint: 'Sehr langsam und deutlich, gut zum Nachsprechen.',
    refs: { mp3quran: { code: 'mahmoud-husary/r6' }, quranCom: { id: 12, path: 'qdc/khalil_al_husary/muallim/{n}.mp3' } },
  },
  {
    id: 'sudais',
    name: 'Abdur-Rahman As-Sudais',
    nameArabic: 'عبد الرحمن السديس',
    group: 'haramain',
    refs: { mp3quran: { code: 'abdulrahman-sudais/r1' }, quranCom: { id: 3, path: 'qdc/abdurrahmaan_as_sudais/murattal/{n}.mp3' } },
  },
  {
    id: 'shuraim',
    name: 'Saud Ash-Shuraim',
    nameArabic: 'سعود الشريم',
    group: 'haramain',
    refs: { mp3quran: { code: 'saud-shuraim/r1' } },
  },
  {
    id: 'muaiqly',
    name: 'Maher Al-Muaiqly',
    nameArabic: 'ماهر المعيقلي',
    group: 'haramain',
    refs: { mp3quran: { code: 'maher-muaiqly/r1' } },
  },
  {
    id: 'dosari',
    name: 'Yasser Ad-Dosari',
    nameArabic: 'ياسر الدوسري',
    group: 'haramain',
    refs: { mp3quran: { code: 'yasser-dosari/r1' }, quranCom: { id: 97, path: 'quran/yasser_ad-dussary/{nnn}.mp3' } },
  },
  {
    id: 'juhany',
    name: 'Abdullah Al-Juhany',
    nameArabic: 'عبد الله الجهني',
    group: 'haramain',
    refs: { mp3quran: { code: 'abdullah-juhani/r1' } },
  },
  {
    id: 'baleela',
    name: 'Bandar Baleela',
    nameArabic: 'بندر بليلة',
    group: 'haramain',
    refs: { mp3quran: { code: 'bandar-baleela/r1' } },
  },
  {
    id: 'budair',
    name: 'Salah Al-Budair',
    nameArabic: 'صلاح البدير',
    group: 'haramain',
    refs: { mp3quran: { code: 'salah-budair/r1' } },
  },
  {
    id: 'hudhaify',
    name: 'Ali Al-Hudhaify',
    nameArabic: 'علي الحذيفي',
    group: 'haramain',
    refs: { mp3quran: { code: 'ali-hudhaifi/r1' } },
  },
  {
    id: 'ayyub',
    name: 'Muhammad Ayyub',
    nameArabic: 'محمد أيوب',
    group: 'haramain',
    refs: { mp3quran: { code: 'muhammad-ayyub/r1' } },
  },
  {
    id: 'jaber',
    name: 'Ali Jaber',
    nameArabic: 'علي جابر',
    group: 'haramain',
    refs: { mp3quran: { code: 'ali-jaber/r1' } },
  },
  {
    id: 'khayyat',
    name: 'Abdullah Khayyat',
    nameArabic: 'عبد الله خياط',
    group: 'haramain',
    refs: { mp3quran: { code: 'abdullah-khayyat/r1' } },
  },
  {
    id: 'alafasy',
    name: 'Mishary Rashid Alafasy',
    nameArabic: 'مشاري راشد العفاسي',
    group: 'more',
    refs: { mp3quran: { code: 'mishary-alafasy/r1' }, quranCom: { id: 7, path: 'qdc/mishari_al_afasy/murattal/{n}.mp3' } },
  },
  {
    id: 'ghamdi',
    name: 'Saad Al-Ghamdi',
    nameArabic: 'سعد الغامدي',
    group: 'more',
    refs: { mp3quran: { code: 'saad-ghamdi/r1' } },
  },
  {
    id: 'ajmi',
    name: 'Ahmad Al-Ajmi',
    nameArabic: 'أحمد العجمي',
    group: 'more',
    refs: { mp3quran: { code: 'ahmad-ajmi/r1', versesOnly: [24] } },
  },
  {
    id: 'shatri',
    name: 'Abu Bakr Ash-Shatri',
    nameArabic: 'أبو بكر الشاطري',
    group: 'more',
    refs: { mp3quran: { code: 'abubakr-shatri/r1' }, quranCom: { id: 4, path: 'qdc/abu_bakr_shatri/murattal/{n}.mp3' } },
  },
  {
    id: 'rifai',
    name: 'Hani Ar-Rifai',
    nameArabic: 'هاني الرفاعي',
    group: 'more',
    refs: { mp3quran: { code: 'hani-rifai/r1' }, quranCom: { id: 5, path: 'qdc/hani_ar_rifai/murattal/{n}.mp3' } },
  },
  {
    id: 'qatami',
    name: 'Nasser Al-Qatami',
    nameArabic: 'ناصر القطامي',
    group: 'more',
    refs: { mp3quran: { code: 'nasser-qatami/r1' } },
  },
  {
    id: 'abbad',
    name: 'Fares Abbad',
    nameArabic: 'فارس عباد',
    group: 'more',
    refs: { mp3quran: { code: 'fares-abbad/r1' } },
  },
  {
    id: 'basfar',
    name: 'Abdullah Basfar',
    nameArabic: 'عبد الله بصفر',
    group: 'more',
    refs: { mp3quran: { code: 'abdullah-basfar/r1' } },
  },
  {
    id: 'matroud',
    name: 'Abdullah Al-Matroud',
    nameArabic: 'عبد الله المطرود',
    group: 'more',
    refs: { mp3quran: { code: 'abdullah-matrood/r1' } },
  },
  {
    id: 'salimi',
    name: 'Mansour As-Salimi',
    nameArabic: 'منصور السالمي',
    group: 'more',
    refs: { mp3quran: { code: 'mansour-salimi/r1' } },
  },
  {
    id: 'jalil',
    name: 'Khalid Al-Jalil',
    nameArabic: 'خالد الجليل',
    group: 'more',
    refs: { mp3quran: { code: 'khalid-jalil/r1' } },
  },
  {
    id: 'oosi',
    name: 'Abdur-Rahman Al-Oosi',
    nameArabic: 'عبد الرحمن العوسي',
    group: 'more',
    refs: { mp3quran: { code: 'abdulrahman-oosi/r1' } },
  },
]);

export const DEFAULT_RECITER_ID = 'alafasy';

/** IDs, die es früher gab. */
const RENAMED: Readonly<Record<string, string>> = { 'abdulbasit-mujawwad': 'abdulbasit' };

/** Gültige ID zu einem gespeicherten Wert, `null` = unbekannt. */
export function knownReciterId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = RENAMED[value] ?? value;
  return RECITERS.some((r) => r.id === id) ? id : null;
}

export function isReciterId(value: unknown): value is string {
  return typeof value === 'string' && RECITERS.some((r) => r.id === value);
}

/** Rezitator zur ID; Unbekanntes → Standard (Alafasy). */
export function getReciter(id: string | null | undefined): Reciter {
  const known = knownReciterId(id);
  return RECITERS.find((r) => r.id === (known ?? DEFAULT_RECITER_ID)) as Reciter;
}

/** "Mishary Rashid Alafasy" bzw. "Mahmoud Khalil Al-Husary, Lehr-Rezitation" */
export function reciterLabel(reciter: Reciter): string {
  return reciter.style ? `${reciter.name}, ${reciter.style}` : reciter.name;
}

/** Kurzform für enge Stellen (Abspiel-Leiste): Familienname, z. B. "Alafasy", "Al-Husary". */
export function reciterShortLabel(reciter: Reciter): string {
  const parts = reciter.name.split(' ');
  return parts[parts.length - 1] || reciter.name;
}
