/**
 * Bereinigt die Rohausgabe von Whisper, bevor sie mit dem Soll-Text verglichen wird.
 *
 * Whisper "halluziniert" bei Stille oder Rauschen gern typische Sätze
 * ("شكرا", "اشتركوا في القناة", "ترجمة نانسي قنقر") oder wiederholt dieselben
 * Wörter in einer Schleife. Solche Ausgaben dürfen nie als richtig rezitierte
 * Wörter zählen – deshalb wird hier konservativ gefiltert:
 *
 * - Anmerkungen in [..] oder (..) entfernen (z. B. "[موسيقى]", "(Music)")
 * - Ausgabe ohne arabische Buchstaben → leer ("Thank you.", "...")
 * - Ausgabe, die nur aus einer bekannten Halluzination besteht → leer
 * - Schleifen: dieselbe Wortfolge (1–8 Wörter) 3× oder öfter direkt hintereinander → 1×
 *   (Im Koran stehen höchstens zwei gleiche Wörter direkt hintereinander, z. B. "دكا دكا".)
 *
 * Leerer String bedeutet für die Oberfläche: "Nichts erkannt".
 */

const ARABIC_LETTER_RE = /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3\u06FA-\u06FC]/;
// Tashkeel, Koran-Zeichen, Tatweel
const DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const PUNCTUATION_RE = /[.,!?؟،؛:;"'«»…\-–—_*~^`´]/g;

/** Bekannte Whisper-Halluzinationen auf Arabisch (ohne Vokalzeichen, normalisiert). */
const HALLUCINATIONS = [
  'شكرا',
  'شكرا لك',
  'شكرا لكم',
  'شكرا جزيلا',
  'شكرا للمشاهدة',
  'شكرا على المشاهدة',
  'شكرا لكم على المشاهدة',
  'شكرا لمشاهدتكم',
  'اشتركوا في القناة',
  'اشترك في القناة',
  'لا تنسوا الاشتراك في القناة',
  'ترجمة نانسي قنقر',
  'نانسي قنقر',
  'موسيقى',
  'موسيقي',
].map((s) => normalizeForCompare(s));

function normalizeForCompare(text: string): string {
  return text
    .replace(DIACRITICS_RE, '')
    .replace(PUNCTUATION_RE, ' ')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Entfernt direkte Wiederholungsschleifen (Folge aus n Wörtern ≥ minRepeats× hintereinander). */
export function collapseRepetitions(tokens: string[], minRepeats = 3, maxN = 8): string[] {
  let current = tokens;
  let changed = true;
  while (changed) {
    changed = false;
    for (let n = 1; n <= maxN && !changed; n++) {
      for (let i = 0; i + n * minRepeats <= current.length; i++) {
        let repeats = 1;
        while (
          i + (repeats + 1) * n <= current.length &&
          sameSlice(current, i, i + repeats * n, n)
        ) {
          repeats++;
        }
        if (repeats >= minRepeats) {
          current = [...current.slice(0, i + n), ...current.slice(i + repeats * n)];
          changed = true;
          break;
        }
      }
    }
  }
  return current;
}

function sameSlice(tokens: string[], a: number, b: number, n: number): boolean {
  for (let k = 0; k < n; k++) {
    if (normalizeForCompare(tokens[a + k]) !== normalizeForCompare(tokens[b + k])) return false;
  }
  return true;
}

/** Bereinigt die Whisper-Ausgabe. Gibt '' zurück, wenn nichts Verwertbares erkannt wurde. */
export function cleanTranscript(raw: string | null | undefined): string {
  if (!raw) return '';
  const withoutTags = raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/♪+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!ARABIC_LETTER_RE.test(withoutTags)) return '';

  const normalized = normalizeForCompare(withoutTags);
  if (normalized === '' || HALLUCINATIONS.includes(normalized)) return '';

  const tokens = withoutTags.split(' ').filter((t) => t.length > 0);
  const collapsed = collapseRepetitions(tokens);
  const result = collapsed.join(' ').trim();

  // Nach dem Zusammenfassen erneut prüfen (z. B. "شكرا شكرا شكرا" → "شكرا").
  const normalizedResult = normalizeForCompare(result);
  if (normalizedResult === '' || HALLUCINATIONS.includes(normalizedResult)) return '';
  return result;
}
