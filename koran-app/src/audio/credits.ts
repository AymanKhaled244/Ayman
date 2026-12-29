/**
 * Pflicht-Hinweise der Audio-Quellen (für „Über die App“) und der Datenschutz-Hinweis
 * (für Einstellungen/„Über die App“). Siehe docs/audio-sources.md.
 */
import { RECITERS } from './reciters';

/** Quran Foundation verlangt: Quran Foundation UND den Rezitator nennen. */
export const AUDIO_ATTRIBUTION =
  'Rezitationen und Wort-für-Wort-Aussprache: Quran Foundation (quran.com, QuranicAudio). ' +
  'Die Aufnahmen werden direkt von deren Servern abgespielt und nicht kopiert: https://quran.foundation';

export function reciterCredits(): string {
  const names = Array.from(new Set(RECITERS.map((r) => r.name)));
  return `Rezitatoren: ${names.join(', ')}.`;
}

export const AUDIO_PRIVACY_NOTE =
  'Wenn du eine Rezitation oder ein Wort anhörst, lädt die App die Aufnahme direkt von ' +
  'download.quranicaudio.com bzw. audio.qurancdn.com und die Zeitmarken für das Mitlesen von ' +
  'api.qurancdn.com (Quran Foundation). Diese Server sehen dabei deine IP-Adresse, übliche Geräte-Angaben und ' +
  'was du abspielst – keine Aufnahme deiner Stimme, kein Konto. Zeitmarken bleiben höchstens 7 Tage ' +
  'auf deinem Handy gespeichert.';
