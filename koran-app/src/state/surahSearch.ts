import type { SurahInfo } from '@/types';

const ARABIC_INDIC_ZERO = 0x0660;
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0;

/** Wandelt arabisch-indische Ziffern (٠–٩, ۰–۹) in westliche Ziffern um. */
export function toWesternDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const base = code >= EXTENDED_ARABIC_INDIC_ZERO ? EXTENDED_ARABIC_INDIC_ZERO : ARABIC_INDIC_ZERO;
    return String(code - base);
  });
}

/** Lateinische Suche: klein, ohne Akzente/Bindestriche/Apostrophe/Leerzeichen. */
export function normalizeLatin(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '');
}

/** Arabische Suche: ohne Tashkeel/Koran-Zeichen, Alif-Formen vereinheitlicht. */
export function normalizeArabicName(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\s+/g, '');
}

/** Für den Vergleich: doppelte Buchstaben zusammenfassen ("Al-Faatiha" ≙ "fatiha"). */
export function foldLatin(text: string): string {
  return normalizeLatin(text).replace(/(.)\1+/g, '$1');
}

/**
 * Grobe Lautform, damit übliche deutsche Schreibweisen treffen: „ichlas“ = „Ikhlaas“,
 * „kauthar“ = „Kawthar“, „jusuf“ = „Yusuf“, „muminun“ = „Muminoon“.
 */
export function soundLatin(text: string): string {
  return normalizeLatin(text)
    .replace(/oo|ou/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/au/g, 'aw')
    .replace(/dsch|dj/g, 'j')
    .replace(/sch/g, 'sh')
    .replace(/ch/g, 'kh')
    .replace(/dh/g, 'd')
    .replace(/y/g, 'j')
    .replace(/i(?=[aou])/g, 'j')
    .replace(/ua/g, 'a')
    .replace(/(.)\1+/g, '$1');
}

/** Entfernt einen arabischen Artikel am Anfang: "An-Naas" → "Naas", "Al Baqara" → "Baqara". */
export function stripArticle(text: string): string {
  return text.trim().replace(/^a[a-z]{1,2}[-\s']+/i, '');
}

function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, ''));
}

/**
 * Filtert die Suren nach Nummer, Umschrift, deutscher Bedeutung oder arabischem Namen.
 * Eine reine Zahl findet genau diese Sure. Leere Suche liefert alle.
 */
export function filterSurahs(surahs: readonly SurahInfo[], query: string): SurahInfo[] {
  const trimmed = toWesternDigits(query.trim());
  if (trimmed === '') return surahs.slice();

  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return surahs.filter((s) => s.number === n);
  }

  if (hasArabic(trimmed)) {
    const q = normalizeArabicName(trimmed);
    if (q === '') return surahs.slice();
    return surahs.filter((s) => normalizeArabicName(s.nameArabic).includes(q));
  }

  const q = foldLatin(trimmed);
  if (q === '') return surahs.slice();
  // Artikel ignorieren: "al-nas" / "alnas" finden auch "An-Naas"
  const qBare = foldLatin(stripArticle(trimmed));
  const qBareAlt = q.length > 3 && q.startsWith('al') ? q.slice(2) : '';
  const exact = surahs.filter((s) => {
    const translit = foldLatin(s.nameTransliterated);
    if (translit.includes(q)) return true;
    const bare = foldLatin(stripArticle(s.nameTransliterated));
    if (qBare.length >= 2 && bare.includes(qBare)) return true;
    if (qBareAlt.length >= 2 && bare.includes(qBareAlt)) return true;
    return foldLatin(s.nameGerman).includes(q);
  });
  if (exact.length > 0) return exact;
  const sound = soundLatin(stripArticle(trimmed));
  return sound.length >= 3 ? surahs.filter((s) => soundLatin(stripArticle(s.nameTransliterated)).includes(sound)) : [];
}

/** „Seite 42“, „S. 42“ oder nur „42“ → Seite im Mushaf, sonst `null`. */
export function pageFromQuery(query: string, pageCount: number): number | null {
  const m = /^(?:seite|s\.?|صفحة)?\s*(\d{1,3})$/i.exec(toWesternDigits(query.trim()));
  const page = m ? Number(m[1]) : 0;
  return page >= 1 && page <= pageCount ? page : null;
}
