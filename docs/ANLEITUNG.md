# Anleitung für den Verein

- [Teil A: Alltag](#teil-a-alltag) für die Leitung
- [Teil B: Online stellen](#teil-b-online-stellen) für die Person, die sich um die Technik kümmert
- [Teil C: Grenzen](#teil-c-grenzen)

Ganz unten auf der Seite steht **Leitung**. Tipp darauf und gib das Passwort ein. Jede Webseite hat ihre eigene Leitung mit eigenem Passwort und sieht nur ihre eigenen Aufgaben, Namen, Mitteilungen und Zettel. Es gibt fünf Bereiche: **Tag**, **Wichtig**, **Feedback**, **Aufgaben** und **Mehr**.

---

## Teil A: Alltag

### Eine wichtige Mitteilung schreiben

Öffne **Wichtig** und tippe auf **Neue Mitteilung**. Sie erscheint sofort ganz oben auf der Seite. Ist sie erledigt, lösche sie. Ohne Mitteilung verschwindet der gelbe Bereich.

### Feedback lesen

Unter **Feedback** hängen die Zettel der Helfer, die neuesten zuerst. Niemand sieht, wer sie geschrieben hat, auch du nicht. Mit dem Papierkorb löschst du einen Zettel.

### Einen Tag planen

Öffne **Tag** und wähle das Datum. Dort trägst du Personen ein oder aus, änderst Uhrzeit oder Plätze und sagst eine Aufgabe ab. Das geht auch nach Asr. Unter **Wo fehlt noch jemand?** siehst du die Lücken der nächsten Tage.

**Teilen** macht aus dem Tag einen fertigen Text. Darin stehen Namen, also schick ihn nur in die Helfergruppe.

### Aufgaben ändern

Öffne **Aufgaben** und wähle eine aus. Beim Beginn nimmst du eine feste Uhrzeit, eine Gebetszeit oder eigene Worte wie "Ganzer Tag". Änderungen gelten ab heute für alle kommenden Tage. Wer eingetragen ist, bleibt eingetragen.

### Neues Ramadan anlegen

1. Lade unter **Mehr** eine Sicherung herunter und lösche die alten Namen.
2. Prüfe unter **Aufgaben**, ob Plätze und Uhrzeiten noch stimmen.
3. Trag unter **Mehr** den ersten und letzten Fastentag ein und speichere. Die Seite legt alle Tage an.
4. Die Leitung jeder Webseite macht das für sich.

Der Beginn verschiebt sich um einen Tag? Ändere das Datum und speichere noch einmal. Einträge bleiben erhalten.

### Vorher ausprobieren

Tippe unter **Mehr** auf **Testbetrieb starten**. Heute und die nächsten 7 Tage bekommen alle Aufgaben, und Eintragen geht den ganzen Tag. **Testbetrieb beenden** löscht die Test-Einträge wieder.

### Passwort ändern

Unter **Mehr** steht **Passwort ändern**. Mach das, sobald jemand die Leitung verlässt. Alle anderen Geräte müssen sich danach neu anmelden. Hat niemand mehr das alte Passwort, setzt du mit Teil B ein neues.

### Sicherung

Lade unter **Mehr** eine Sicherung herunter, bevor du Namen löschst, und im Ramadan einmal pro Woche. Die Datei enthält Namen. Speichere sie auf einem Gerät des Vereins, schick sie nicht per WhatsApp und lösche sie, wenn ihr sie nicht mehr braucht.

### Namen nach dem Ramadan löschen

Lösche unter **Mehr** die alten Namen, am besten in den ersten Wochen nach dem Fest. Die Seite erinnert dich daran.

---

## Teil B: Online stellen

Du brauchst einen Browser und das Google-Konto, dem das Firebase-Projekt gehört. Es kostet nichts. Bleib im Tarif **Spark**.

### Neue Fassung einspielen

1. Öffne [shell.cloud.google.com](https://shell.cloud.google.com).
2. Füge diese Zeile ein und drück Enter:

```bash
cd ~; git clone https://github.com/AymanKhaled244/Ayman helferplan; cd ~/helferplan && git fetch -q && git checkout -q claude/zwei-seiten-und-leitung && git pull -q && node online-stellen.mjs
```

Das Skript speichert zuerst die ganze Datenbank im Ordner `helferplan-sicherungen` deiner Cloud Shell. Klappt das nicht, bricht es ab und ändert nichts. Beim ersten Mal fragt es nach der Projekt-ID und einem Passwort für jede Leitung. Du kannst dieselbe Zeile gefahrlos noch einmal starten.

### Weitere Befehle

Alle starten im Ordner `~/helferplan`:

| Befehl | Wirkung |
|---|---|
| `node online-stellen.mjs --passwort` | fragt für jede Leitung nach einem neuen Passwort. Nur Enter lässt das alte |
| `node online-stellen.mjs --einspielen=DATEI` | spielt eine Sicherung zurück |
| `node online-stellen.mjs --adresse=ADRESSE --name="NAME" --kurz=KURZNAME --menschen=Helferinnen --farbe=beere` | legt einmalig eine weitere, getrennte Webseite an, auf Wunsch in Beerenrosa. Mit derselben Adresse noch einmal gestartet, ändert er Name oder Farbe |

Eine neue Webseite startet mit Zeitraum und Aufgaben der ersten, danach sind beide unabhängig. Melde dich nach dem Online-Stellen einmal bei jeder Leitung an, dabei entstehen die Tage.

### Ein neues Projekt anlegen

Geh auf [console.firebase.google.com](https://console.firebase.google.com), erstelle ein Projekt ohne Google Analytics und starte danach die Zeile oben. Alles andere macht das Skript.

### Vor dem Start mit allen Helfern

Impressum und Datenschutz müssen ausgefüllt und geprüft sein (Datei `src/legal/Legal.tsx`, Stellen mit `<Open>`). Der Verein schließt außerdem den Vertrag zur Auftragsverarbeitung mit Google ab.

### Übergabe an andere

Gib der neuen Person in der Firebase-Konsole Zugriff: Zahnrad > **Nutzer und Berechtigungen** > **Mitglied hinzufügen** > Rolle **Inhaber**. Dazu Zugriff auf das GitHub-Repo. Ändere danach das Passwort der Leitung.

---

## Teil C: Grenzen

**Die Seite ist öffentlich.** Jeder mit der Adresse kann die Namen lesen und sich eintragen, auch mit einem falschen Namen. In Suchmaschinen erscheint sie nicht.

**Getrennte Webseiten.** Keine Webseite und keine Leitung kommt an die Daten der anderen. Wer die Adresse der anderen kennt, kann sie aber öffnen wie jeder andere auch.

**Fehlversuche beim Passwort.** Google bremst sie. Ab wie vielen, legt Google fest und veröffentlicht es nicht. Nehmt deshalb ein langes Passwort.

**Spam im Feedback.** Ein Gerät kann alle 10 Minuten einen Zettel schreiben. Wer seine Browserdaten löscht, umgeht das.

**Kostenloses Kontingent.** Firebase erlaubt im Tarif Spark pro Tag 50.000 Lesevorgänge und 20.000 Schreibvorgänge in Firestore ([Preise](https://firebase.google.com/pricing), geprüft im Dezember 2026). Der Zähler beginnt um Mitternacht kalifornischer Zeit neu, das ist bei uns morgens um 9 Uhr ([Quelle](https://docs.cloud.google.com/firestore/quotas)). Ist das Kontingent leer, lädt die Seite bis dahin keine Einträge. Es entstehen keine Kosten. Den Verbrauch siehst du in der Konsole unter **Firestore Database > Nutzung**.

**Neues Handy oder gelöschte Browserdaten.** Die Seite erkennt Helfer am Gerät. Wer das Handy wechselt, gibt seinen Namen neu ein und kann alte Einträge nicht mehr selbst austragen. Das macht dann die Leitung unter **Tag**.

**Safari auf dem iPhone.** Safari kann gespeicherte Daten löschen, wenn jemand die Seite 7 Tage nicht öffnet. Wer sie über **Teilen > Zum Home-Bildschirm** ablegt, umgeht das. Am besten legt man sie dort ab, bevor man sich einträgt, denn auf dem Home-Bildschirm fragt die Seite noch einmal nach dem Namen.

**Namen löschen sich nicht von allein.** Dafür bräuchte die Seite einen kostenpflichtigen Dienst. Die Leitung löscht sie nach dem Ramadan von Hand. In Firebase bleiben danach zufällige Gerätekennungen ohne Namen übrig. Du findest sie unter **Authentication > Nutzer**.

**Uhrzeiten der Aufgaben.** Essen beginnt zum Iftar (Maghrib), Parken und Ordner zu Isha, Staubsaugen kommt nach Isha, Video und Aufpasser laufen den ganzen Tag. Ändern kannst du alles unter **Aufgaben**.

**Gebetszeiten.** Sie stehen als Tabelle im Code (`src/lib/mawaqit.ts`), übernommen aus dem Mawaqit-Kalender der Moschee vom Dezember 2026. Ändert die Moschee dort etwas, merkt die Seite das nicht von selbst. Kleine Abweichungen korrigierst du unter **Mehr** in Minuten.

**Keine Erinnerungen.** Die Seite verschickt keine Nachrichten. Erinnert die Helfer in eurer WhatsApp-Gruppe.
