/**
 * Pflicht-Hinweise der Audio-Quellen (für „Über die App“) und der Datenschutz-Hinweis
 * (für Einstellungen/„Über die App“). Siehe docs/audio-sources.md.
 */
import { RECITERS } from './reciters';
import { sourceFor, type SourceId } from './sources';

/** Quran Foundation verlangt: Quran Foundation UND den Rezitator nennen. mp3quran verlangt den Hinweis auf die automatischen Wortzeiten. */
export const AUDIO_ATTRIBUTION =
  'Rezitationen und Wortzeiten: MP3Quran.net. Wort-für-Wort-Aussprache und einzelne Rezitationen: Quran Foundation (quran.com, QuranicAudio). ' +
  'Alles wird direkt von deren Servern abgespielt und nicht kopiert.';

/** Muss bei den Wortzeiten stehen. */
export const TIMING_NOTE = 'Die Wortmarkierung entsteht automatisch und kann danebenliegen.';

const SOURCE_NAMES: Record<SourceId, string> = { mp3quran: 'MP3Quran.net', quranCom: 'Quran Foundation' };

export function reciterCredits(): string {
  return (Object.keys(SOURCE_NAMES) as SourceId[])
    .map((id) => ({ id, names: [...new Set(RECITERS.filter((r) => sourceFor(r).id === id).map((r) => r.name))] }))
    .filter(({ names }) => names.length > 0)
    .map(({ id, names }) => `${SOURCE_NAMES[id]}: ${names.join(', ')}.`)
    .join('\n');
}

export const AUDIO_PRIVACY_NOTE =
  'Wenn du eine Rezitation anhörst, lädt die App Ton und Wortzeiten direkt von mp3quran.net oder der Quran Foundation ' +
  '(quranicaudio.com, qurancdn.com), einzelne Wörter immer von der Quran Foundation. Diese Server sehen dabei deine IP-Adresse, ' +
  'übliche Geräte-Angaben und was du abspielst, aber keine Aufnahme deiner Stimme und kein Konto. Wortzeiten bleiben höchstens 30 Tage ' +
  'auf deinem Handy gespeichert.';
