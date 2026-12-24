/** Fehler rund ums Abspielen – mit ruhigen, deutschen Texten für die Anzeige. */

export type AudioErrorKind =
  | 'offline' // keine Verbindung
  | 'timing' // Zeitmarken nicht ladbar/unbrauchbar → Rezitation ohne Mitlesen
  | 'playback' // Audio lässt sich nicht abspielen
  | 'noWordAudio' // für dieses Wort gibt es keine Einzel-Aufnahme
  | 'ownAudio' // die eigene Aufnahme lässt sich nicht abspielen
  | 'busy'; // gerade läuft eine Aufnahme

export const AUDIO_MESSAGES: Readonly<Record<AudioErrorKind, string>> = Object.freeze({
  offline: 'Keine Internetverbindung. Die Rezitationen werden aus dem Internet abgespielt – bitte später noch einmal versuchen.',
  timing: 'Mitlesen ist für diese Sure gerade nicht verfügbar. Die Rezitation läuft trotzdem.',
  playback: 'Das ließ sich nicht abspielen. Bist du mit dem Internet verbunden? Dann versuch es gleich nochmal.',
  noWordAudio: 'Für dieses Wort gibt es keine Einzel-Aufnahme.',
  ownAudio: 'Deine Aufnahme ließ sich nicht abspielen.',
  busy: 'Während du rezitierst, wird nichts abgespielt.',
});

export class AudioError extends Error {
  readonly kind: AudioErrorKind;
  constructor(kind: AudioErrorKind, detail?: string) {
    super(AUDIO_MESSAGES[kind]);
    this.name = 'AudioError';
    this.kind = kind;
    if (detail) (this as { detail?: string }).detail = detail;
  }
}

/**
 * Netzwerkfehler von `fetch` erkennen (RN: "Network request failed", Browser: "Failed to fetch",
 * Node/undici: "fetch failed") – dann ist es fast immer fehlendes Internet.
 */
export function isNetworkError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return /network request failed|failed to fetch|fetch failed|network ?error|internet connection appears to be offline|timed? ?out/i.test(msg);
}

/** Fehlertext des Players (expo-audio `status.error`) → Fehlerart. */
export function classifyPlaybackError(message: string | null | undefined): AudioErrorKind {
  if (message && /offline|network|internet|NSURLErrorDomain|-1009|host/i.test(message)) return 'offline';
  return 'playback';
}
