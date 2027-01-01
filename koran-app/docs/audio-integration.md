# Audio einbauen – Anleitung für die Bildschirme

> **Seit 01.01.2027 überholt:** Statt `VerseRow` zeichnet `MushafPage` ganze Seiten, „Lesen“ und „Üben“ sind eine Ansicht. Die Abschnitte 1 und 2 beschreiben den alten Aufbau.
>
> **Stand: eingebaut** (Sure-Bildschirm, `VerseText`/`VerseRow`, `ResultSummary`, Einstellungen,
> „Über die App“, `_layout.tsx`, `LICENSES.md`). Abweichungen vom Plan unten:
> - Üben ohne Ergebnis: Wort antippen spielt das Wort **und** setzt den Startvers dort hin.
> - Auswendig: Wörter gar nicht antippbar (Antippen deckt dort Verse auf bzw. wählt den Start).
> - Mitscrollen: pausiert 5 s nach eigenem Scrollen; scrollt erst, wenn der aktive Vers unten
>   ankommt oder gar nicht im Bild ist (`verseNeedsScroll`/`verseOutOfView` in `verseHighlight.ts`).
> - Während der Rezitation ist der gerade rezitierte Vers hinterlegt (`selected`).

Die Logik liegt in `src/audio/**`, die Bausteine in `src/components/audio/**`. Ursprünglicher Plan:

## 0. Überblick der Bausteine

| Baustein | Datei | Wofür |
|---|---|---|
| `useWordAudio()` | `src/audio/useWordAudio.ts` | Wort antippen → Aussprache (quran.com) |
| `useRecitationPlayer({ surah, reciterId })` | `src/audio/useRecitationPlayer.ts` | ganze Sure, Mitlesen, Vers wiederholen, Tempo |
| `setRecordingActive(bool)` | `src/audio/audioFocus.ts` (auch `@/audio`) | während der Aufnahme nichts abspielen |
| `<RecitationPlayerBar>` | `src/components/audio/RecitationPlayerBar.tsx` | ruhige Abspiel-Leiste |
| `sourceFor(reciter)` | `src/audio/sources.ts` | Quelle für Ton und Wortzeiten, austauschbar |
| `<ReciterList>` | `src/components/audio/ReciterList.tsx` | Rezitator-Auswahl (Seite `src/app/reciters.tsx`) |
| `<AudioNotice>` | `src/components/audio/AudioNotice.tsx` | kurzer Hinweis (z. B. kein Internet) |
| `AUDIO_ATTRIBUTION`, `reciterCredits()`, `AUDIO_PRIVACY_NOTE` | `src/audio/credits.ts` | Pflicht-Hinweise |
| `isWordInRange(range, i)` | `@/audio` | Hervorhebung in VerseText |

Hooks **direkt** importieren (nicht über `@/audio`), damit Tests der reinen Logik expo-audio nicht laden.

## 1. `VerseText` – Wort-Hervorhebung und Antippen

Neue, optionale Props (alles additiv, bestehende Aufrufer ändern sich nicht):

```tsx
import { isWordInRange } from '@/audio';

export interface VerseTextProps {
  // … bestehende Props …
  /** Gerade rezitierte Wörter [erstes, letztes] (Mitlesen); null = keins */
  activeWords?: readonly [number, number] | null;
  /** Gerade per Antippen klingendes Wort */
  soundingWord?: number | null;
  /** Wort antippen → Aussprache. Fehlt = Wörter nicht antippbar. */
  onWordPress?: (wordIndex: number) => void;
}
```

In der Schleife über die Wörter:

```tsx
const active = isWordInRange(activeWords, i) || soundingWord === i;
const style = [marks ? markStyle(marks[i] ?? 'plain', c) : undefined,
               active ? { backgroundColor: c.accentSoft, borderRadius: 6 } : undefined];
const hidden = marks?.[i] === 'hidden' || marks?.[i] === 'hiddenWrong';
children.push(
  style[0] || style[1] || onWordPress ? (
    <Text key={i} style={style}
      onPress={onWordPress && !hidden ? () => onWordPress(i) : undefined}
      suppressHighlighting>
      {words[i]}
    </Text>
  ) : words[i],
);
```

- Verschachteltes `<Text onPress>` hat Vorrang vor dem `Pressable` der Vers-Zeile: Tippen auf ein
  Wort spielt das Wort, Tippen daneben wählt weiter den Vers.
- Farbe der Hervorhebung aus dem Theme wählen (`accentSoft` als
  Hintergrund; nicht `correct`, damit „gerade gesprochen“ nicht wie „richtig“ aussieht).
- **Memo-Vergleich ergänzen:** `sameRange(a.activeWords, b.activeWords) && a.soundingWord === b.soundingWord && a.onWordPress === b.onWordPress`.
- `VerseRow` reicht die drei Props einfach durch (ebenfalls im `memo`-Vergleich ergänzen).

## 2. `src/app/surah/[id].tsx`

```tsx
import { setRecordingActive } from '@/audio';
import { useRecitationPlayer } from '@/audio/useRecitationPlayer';
import { useWordAudio } from '@/audio/useWordAudio';
import { AudioNotice } from '@/components/audio/AudioNotice';
import { RecitationPlayerBar } from '@/components/audio/RecitationPlayerBar';

const { settings } = useSettings();
const wordAudio = useWordAudio();
const recitation = useRecitationPlayer({ surah, reciterId: settings.reciterId });

// Während Aufnahme/Auswertung nichts abspielen (stoppt auch laufende Wiedergabe sofort).
useEffect(() => { setRecordingActive(busy); }, [busy]);
useEffect(() => () => setRecordingActive(false), []);
```

**Moduswechsel:** in `changeMode` zusätzlich `recitation.stop(); wordAudio.stop();`.

**renderItem** (nur dem betroffenen Vers neue Werte geben, damit `memo` die anderen Zeilen spart):

```tsx
const h = recitation.highlight;
const sounding = wordAudio.playingKey;          // "vers:wortIndex"
const onWordPress = useCallback(
  (verse: number, wordIndex: number) => wordAudio.playWord({ surah, verse, wordIndex }),
  [surah, wordAudio.playWord],
);
// in renderItem:
activeWords={mode === 'read' && h?.verse === v ? h.words : null}
soundingWord={sounding?.startsWith(`${v}:`) ? Number(sounding.split(':')[1]) : null}
onWordPress={busy || mode === 'memorize' ? undefined : (i) => onWordPress(v, i)}
```

- Im **Lesen**-Modus: Mitlesen + Antippen.
- Im **Üben**-Modus: Antippen erst, wenn keine Aufnahme läuft (`busy` false) – dann besonders auf
  rot/bernstein markierten Wörtern. Hinweis im Ergebnis-Bereich: „Tippe auf ein markiertes Wort,
  um die richtige Aussprache zu hören.“
- Im **Auswendig**-Modus: verdeckte Wörter nicht antippbar (würde die Lösung verraten).
- `onWordPress` pro Vers stabil halten (z. B. in `VerseRow` als `(i) => onWordPress(verse, i)`
  bauen), sonst rendert jede Zeile neu.
- Die Leiste ruft `toggle(startVerse)`: Vers-Auswahl in „Lesen“ = Startpunkt der Rezitation.
  Läuft schon eine Rezitation, kann Antippen eines Verses `recitation.seekToVerse(v)` aufrufen.
- `highlight.words === null` heißt: nur Vers hervorheben (Pause oder unsichere Zuordnung) –
  z. B. `selected`-Hintergrund auf `h.verse` legen.

**Mitscrollen** (nur wenn der Nutzer nicht selbst gescrollt hat – vorhandene `userScrolled`-Logik nutzen):

```tsx
useEffect(() => {
  const v = recitation.highlight?.verse;
  if (recitation.phase === 'playing' && v && !userScrolled.current) scrollToVerse(v, true, 0.25);
}, [recitation.highlight?.verse, recitation.phase]);
```

**Abspiel-Leiste** im unteren Dock, wenn `mode === 'read'` (dort ist `panel` bisher `null`):

```tsx
panel = (
  <RecitationPlayerBar
    player={recitation}
    verseCount={verseCount}
    startVerse={hasSelection ? startVerse : 1}
    disabled={busy}
  />
);
```

**Wort-Hinweise** (kein Internet, keine Einzel-Aufnahme) über dem Dock:

```tsx
<AudioNotice message={wordAudio.error} onDismiss={wordAudio.clearError} />
```

## 3. Einstellungen (`src/app/settings.tsx`)

Neuer Abschnitt „Rezitation“ (Section/Card wie die anderen):

```tsx
import { AUDIO_PRIVACY_NOTE } from '@/audio';
import { ReciterPicker } from '@/components/audio/ReciterPicker';

<ReciterPicker value={settings.reciterId} onChange={(reciterId) => update({ reciterId })} />
<Text style={[t.type.footnote, { color: t.colors.inkMuted }]}>{AUDIO_PRIVACY_NOTE}</Text>
```

`Settings.reciterId` ist neu (Standard `'alafasy'`). Alte gespeicherte Einstellungen ohne das Feld
laden weiter (getestet in `settingsLogic.test.ts`); unbekannte IDs fallen auf Alafasy zurück.

## 4. „Über die App“ (`src/app/about.tsx`) und `LICENSES.md`

Pflicht laut Quran Foundation: **Quran Foundation und die Rezitatoren nennen.**

```tsx
import { AUDIO_ATTRIBUTION, AUDIO_PRIVACY_NOTE, reciterCredits } from '@/audio';
// Abschnitt „Rezitationen“:
<Text>{AUDIO_ATTRIBUTION}</Text>
<Text>{reciterCredits()}</Text>
// Abschnitt „Datenschutz“ ergänzen:
<Text>{AUDIO_PRIVACY_NOTE}</Text>
```

`LICENSES.md` – neuer Abschnitt (Vorschlag):

> ## Rezitationen und Wort-Aussprache
> - Audio und Wortzeiten: MP3Quran.net und Quran Foundation (QuranicAudio, quran.com), gestreamt, nicht kopiert
> - Rezitatoren: Liste aus `reciterCredits()`
> - Wortzeiten: auf dem Gerät höchstens 30 Tage (Quran Foundation 7 Tage) gespeichert
> - Bedingungen: <https://api-docs.quran.foundation/legal/developer-terms/> – Details: `docs/audio-sources.md`

## 5. App-Start (`src/app/_layout.tsx`)

Einmal abgelaufene Wortzeiten löschen (Regeln je Quelle in `sources.ts`):

```tsx
import { defaultTimingDeps, pruneTimingCache } from '@/audio';
useEffect(() => { pruneTimingCache(defaultTimingDeps()).catch(() => undefined); }, []);
```

## 6. Hintergrund / Sperrbildschirm

- `app.json`: im expo-audio-Plugin ist jetzt `"enableBackgroundPlayback": true` (iOS: Hintergrund-
  Modus „audio“). **Braucht einen neuen Development-/EAS-Build.** Ohne neuen Build hört die
  Rezitation beim Sperren einfach auf – sonst passiert nichts Schlimmes.
- Die Rezitation setzt `shouldPlayInBackground: true`, `interruptionMode: 'doNotMix'` und meldet
  sich mit Titel/Scheich auf dem Sperrbildschirm an. Beim Beenden wird zurückgestellt auf
  `mixWithOthers`, ohne Hintergrund (wie `recorder.ts`/`cues.ts` es erwarten).
- Stummschalter: Koran-Audio spielt auch bei Stummschalter (`playsInSilentMode: true`, wie schon
  bisher im Recorder).
- Android: Sperrbildschirm-Steuerung bräuchte ggf. `requestNotificationPermissionsAsync()` –
  nicht eingebaut.

## 7. Werbung

Falls später Werbung kommt: nie, solange `recitation.phase !== 'idle'` oder `wordAudio.playingKey`
gesetzt ist.
