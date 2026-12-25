export type Prayer = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'

/** Eine Zeitangabe, die erst zusammen mit einem Datum eine Uhrzeit ergibt. */
export type TimeRef =
  | { kind: 'none' }
  /** Zeitangabe in Worten, z. B. "Ganzer Tag". Nur als Beginn. */
  | { kind: 'text'; text: string }
  | { kind: 'clock'; time: string; daysBefore?: number }
  | { kind: 'prayer'; prayer: Prayer; offset: number; daysBefore?: number }
  | { kind: 'beforeStart'; minutes: number }

/** Vorlage im Admin. Helfer lesen sie nie, sie sehen nur die Tagesplätze (Shift). */
export interface Task {
  id: string
  title: string
  note: string
  seats: number
  order: number
  hasLeads: boolean
  chief: string | null
  deputy: string | null
  start: TimeRef
  end: TimeRef
  opens: TimeRef
  closes: TimeRef
}

export interface Person {
  name: string
  at: Date | null
  via?: string
}

/** Eine Aufgabe an einem Datum. Dokument-ID: `${date}_${taskId}` */
export interface Shift {
  id: string
  date: string
  /** 12 Uhr mittags in Berlin, damit die Rules Tage vergleichen können. */
  dayAt: Date
  taskId: string
  title: string
  note: string
  seats: number
  order: number
  hasLeads: boolean
  chief: string | null
  deputy: string | null
  /** Steht statt einer Uhrzeit da, z. B. "Ganzer Tag". */
  timeText: string | null
  startAt: Date | null
  endAt: Date | null
  opensAt: Date
  closesAt: Date
  cancelled: boolean
  /** true: Der Admin hat diesen Tag von Hand geändert, erneutes Erzeugen lässt ihn in Ruhe. */
  custom: boolean
  /** true: Chef/Stellvertreter gelten nur für diesen Tag. */
  leadsCustom: boolean
  /** Schlüssel: Geräte-UID, oder `a_…` für vom Admin eingetragene Personen. */
  people: Record<string, Person>
}

export interface PrayerConfig {
  latitude: number
  longitude: number
  adjust: Record<Prayer, number>
}

export interface AppConfig {
  seasonStart: string
  seasonEnd: string
  /** Testbetrieb vor dem Ramadan: An diesen Tagen ist Eintragen rund um die Uhr offen. */
  test?: { from: string; to: string }
  prayer: PrayerConfig
}

export type ShiftState = 'cancelled' | 'past' | 'closed' | 'full' | 'upcoming' | 'open'
