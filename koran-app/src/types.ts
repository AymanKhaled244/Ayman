/**
 * Gemeinsame Typen ("Vertrag") zwischen allen Teilen der App.
 * Änderungen hier betreffen alle Module – nur bewusst ändern.
 */

/** Infos zu einer Sure (aus Tanzil-Metadaten). */
export interface SurahInfo {
  /** 1..114 */
  number: number;
  /** Arabischer Name, z. B. "الفاتحة" */
  nameArabic: string;
  /** Umschrift, z. B. "Al-Fatiha" */
  nameTransliterated: string;
  /** Deutsche Bedeutung, z. B. "Die Eröffnende" */
  nameGerman: string;
  /** Anzahl Verse */
  verseCount: number;
  /** "meccan" | "medinan" */
  revelation: 'meccan' | 'medinan';
}

/** Ein Wort aus dem Soll-Text, mit Position. */
export interface RefWord {
  surah: number;
  verse: number;
  /** 0-basierter Index des Wortes innerhalb des Verses */
  wordIndex: number;
  /** Original-Uthmani-Text (für die Anzeige, nie verändern) */
  display: string;
}

/** Ergebnis pro Soll-Wort nach dem Vergleich. */
export type WordStatus =
  | 'correct' // richtig rezitiert
  | 'wrong' // ein anderes Wort wurde gesagt
  | 'vowel' // richtiges Wort, aber ein Kurzvokal klingt anders oder ein Buchstabe ist unsicher ("Aussprache prüfen")
  | 'missing' // übersprungen (innerhalb des rezitierten Bereichs)
  | 'unsure' // nicht sicher erkannt, zählt weder als richtig noch als falsch
  | 'pending'; // noch nicht erreicht (nach dem Ende der Rezitation)

export interface WordResult extends RefWord {
  status: WordStatus;
  /** Was die Erkennung an dieser Stelle gehört hat (bei 'wrong' und 'vowel') */
  heard?: string;
}

/** Bereich in der Aufnahme, in ms ab ihrem Anfang. */
export interface TimeSpan {
  startMs: number;
  endMs: number;
}

export interface AlignmentResult {
  words: WordResult[];
  /** Wörter, die gesagt wurden, aber im Soll-Text nicht vorkommen */
  extraWords: string[];
  /** Anzahl Soll-Wörter im rezitierten Bereich (correct+wrong+vowel+missing, ohne 'unsure') */
  recitedCount: number;
  /** Anzahl 'correct' */
  correctCount: number;
  /** Wann jedes Wort aus `words` in der Aufnahme zu hören ist; `null` = kein Ort (z. B. ausgelassen) */
  times?: (TimeSpan | null)[];
}

/** Zustand des Spracherkennungs-Modells auf dem Gerät. */
export type ModelState =
  | { kind: 'unsupported'; reason: string } // z. B. Expo Go oder Web
  | { kind: 'missing' }
  | { kind: 'downloading'; progress: number } // 0..1
  | { kind: 'ready'; path: string }
  | { kind: 'error'; message: string };

export type ThemePreference = 'system' | 'light' | 'dark';

/** Welcher der drei sanften Fehler-Töne (assets/sounds/mistake-N.m4a). */
export type MistakeSound = 1 | 2 | 3;

/** Genauigkeit: 'strict' meldet auch unsichere Stellen. */
export type Strictness = 'normal' | 'strict';

export interface Settings {
  /** Faktor für die Koran-Schrift, 0.8 .. 2.0, Standard 1.0 */
  fontScale: number;
  theme: ThemePreference;
  /** Fehler schon während des Rezitierens zeigen (Standard: an). */
  liveFeedback: boolean;
  /** Wie streng nach dem Stopp geprüft wird (Standard: 'normal'). */
  strictness: Strictness;
  /** Sanfter Ton bei einem Fehler + leiser Klang bei fehlerfreiem Vers (Standard: an). */
  sounds: boolean;
  /** Leichte Vibration bei einem Fehler (Standard: an). */
  haptics: boolean;
  /** Gewählter Fehler-Ton (Standard: 1). */
  mistakeSound: MistakeSound;
  /** Ausgewertete Aufnahmen auf dem Gerät behalten (Standard: an). */
  saveRecordings: boolean;
  /** Gewählter Rezitator für ganze Suren (ID aus src/audio/reciters.ts, Standard: 'alafasy'). */
  reciterId: string;
}
