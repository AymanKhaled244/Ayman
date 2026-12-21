const ARABIC_INDIC = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** 12 → "١٢" */
export function toArabicIndic(n: number): string {
  return String(Math.trunc(Math.abs(n)))
    .split('')
    .map((d) => ARABIC_INDIC[Number(d)] ?? d)
    .join('');
}

/** Vers-Endzeichen im Koran-Stil: 12 → "﴿١٢﴾" (Zeichen in logischer RTL-Reihenfolge). */
export function verseMarker(n: number): string {
  return `\uFD3F${toArabicIndic(n)}\uFD3E`;
}

/** Millisekunden → "0:07", "1:23", "12:05" */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Bytes → ganze Megabyte (1 MB = 1 000 000 Bytes), mindestens 1. 0/ungültig → null. */
export function bytesToMegabytes(bytes: number): number | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  return Math.max(1, Math.round(bytes / 1_000_000));
}

/** 0.42 → "42 %" (deutsche Schreibweise mit schmalem Leerzeichen). */
export function formatPercent(fraction: number): string {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  return `${Math.round(clamped * 100)}\u202F%`;
}

/** Deutsche Mehrzahl: plural(1, 'Vers', 'Verse') → "1 Vers" */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
