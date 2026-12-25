# Anleitung für den Verein

- [Teil A: Alltag](#teil-a-alltag) für das Orga-Team
- [Teil B: Einmalige Einrichtung](#teil-b-einmalige-einrichtung) für die Person, die die Seite online stellt
- [Teil C: Grenzen](#teil-c-grenzen)

Den Admin-Bereich öffnest du mit der Adresse der Seite und `/admin` dahinter. Er hat fünf Bereiche: **Tag**, **Lücken**, **Aufgaben**, **Zeitraum** und **Verein**.

---

## Teil A: Alltag

### Neues Ramadan anlegen

1. Lade unter **Verein** eine Sicherung herunter.
2. Lösche dort die alten Namen vom letzten Jahr.
3. Trag unter **Verein** einen neuen Vereinscode ein.
4. Prüfe unter **Aufgaben**, ob Plätze und Uhrzeiten noch stimmen.
5. Trag unter **Zeitraum** den ersten und letzten Tag ein. Vergleiche die Gebetszeiten mit dem Kalender der Moschee und korrigiere sie in Minuten.
6. Erzeuge dort alle Tage.
7. Öffne **Tag** und schau dir den ersten Ramadantag an.
8. Schick Link und Code in die Helfergruppe.

Der Beginn verschiebt sich um einen Tag? Ändere den Zeitraum und erzeuge die Tage noch einmal. Einträge bleiben dabei erhalten. Tage, die du von Hand geändert hast, bleiben auch so.

### Uhrzeiten eintragen

1. Öffne **Aufgaben** und wähle die Aufgabe.
2. Trag Beginn und Ende ein. Du kannst eine feste Uhrzeit nehmen oder eine Gebetszeit, zum Beispiel 60 Minuten vor Maghrib. Steht keine genaue Uhrzeit fest, wähle **In Worten** und schreib zum Beispiel "Ganzer Tag".
3. Speichere. Die App übernimmt die Zeiten für heute und alle kommenden Tage.

Ohne Uhrzeit sehen Helfer "Uhrzeit folgt". Sie können sich trotzdem eintragen. Vor Überschneidungen warnt die App nur, wenn Beginn und Ende feststehen.

Helfer tragen sich von Fajr bis Asr ein. Du kannst das bei jeder Aufgabe ändern.

### Einen einzelnen Tag ändern

Öffne **Tag** und wähle das Datum. Dort trägst du Personen ein oder aus, legst Chef und Stellvertreter fest, änderst Uhrzeit oder Plätze und sagst eine Aufgabe ab. Das geht auch nach Asr.

### Lücken füllen

**Lücken** zeigt dir die Aufgaben, bei denen Helfer fehlen. Den Tagesplan kopierst du unter **Tag** als Text und fügst ihn in WhatsApp ein. In diesem Text stehen Namen. Schick ihn nur in die Helfergruppe.

### Vereinscode ändern

1. Öffne **Verein** und tippe auf **Code ändern**. Übernimm den Vorschlag, den die Seite würfelt. Selbst ausgedachte Codes wie der Name der Moschee sind leicht zu erraten.
2. Speichere und schick den Code in die Helfergruppe.

Danach muss jedes Gerät den neuen Code eingeben. Die Einträge bleiben erhalten. Ändere den Code, wenn er an Fremde geraten ist, und vor jedem Ramadan.

### Admin hinzufügen

1. Du trägst die E-Mail-Adresse der Person unter **Verein > Team** ein.
2. Die Person öffnet `/admin` und legt mit genau dieser Adresse ein Konto an.
3. Sie klickt auf den Link in der E-Mail von Firebase. Kommt nichts an, hilft ein Blick in den Spam-Ordner.
4. Sie meldet sich an.

Nehmt keine geteilten Passwörter. Verlässt jemand das Team, entfernst du die Adresse unter **Verein > Team**.

### Sicherung

Lade unter **Verein** eine Sicherung herunter:

- bevor du alte Namen löschst
- einmal pro Woche im Ramadan
- bevor jemand eine neue Version der Seite online stellt

Die Datei enthält Namen. Speichere sie auf einem Gerät des Vereins, schick sie nicht per WhatsApp und lösche sie, wenn ihr sie nicht mehr braucht. Eine CSV-Datei für Excel bekommst du ebenfalls dort.

### Namen nach dem Ramadan löschen

1. Lade eine CSV-Datei oder Sicherung herunter, falls ihr sie noch braucht.
2. Lösche unter **Verein** die alten Namen.

Mach das in den ersten Wochen nach dem Fest. Trag dir dafür jetzt einen Termin ein. Danach gibt jeder Helfer beim nächsten Besuch Code und Namen neu ein.

Will jemand seinen Namen früher löschen lassen, trägst du die Person unter **Tag** an jedem betroffenen Datum aus.

### Übergabe an andere

1. Füge die neue Person unter **Verein > Team** hinzu.
2. Warte, bis sie sich angemeldet hat und die Bereiche sieht.
3. Gib ihr in der [Firebase-Konsole](https://console.firebase.google.com) Zugriff: Zahnrad > **Nutzer und Berechtigungen** > **Mitglied hinzufügen** > Rolle **Inhaber**.
4. Gib ihr Zugriff auf das GitHub-Repo mit dem Code.
5. Sie entfernt deine Adresse unter **Verein > Team**. Dich selbst kannst du dort nicht löschen.
6. Sie nimmt dich in der Firebase-Konsole heraus.

Das Google-Konto, mit dem ihr das Projekt angelegt habt, gehört dem Verein. Bewahrt das Passwort dort auf, wo auch die anderen Zugänge des Vereins liegen.

---

## Teil B: Einmalige Einrichtung

Du brauchst einen Computer mit [Node.js](https://nodejs.org) (Version 22 oder neuer), diesen Code und ein Google-Konto des Vereins. Google benennt Menüs ab und zu um. Findest du etwas nicht, nutze die Suche in der Konsole.

### 1. Projekt anlegen

1. Öffne [console.firebase.google.com](https://console.firebase.google.com) und melde dich mit dem Konto des Vereins an.
2. Klick auf **Projekt erstellen** und gib einen Namen ein, zum Beispiel `helferplan-vdz`. Notier dir die **Projekt-ID** unter dem Namen. Sie steht später in der Adresse: `PROJEKT-ID.web.app`.
3. Schalte Google Analytics aus. Die Seite soll keine Tracker haben.
4. Das Projekt startet im Tarif **Spark**. Er kostet nichts und verlangt keine Kreditkarte. Wechsle nicht zu Blaze.

### 2. Web-App registrieren

1. Klick in der Projektübersicht auf das Web-Symbol `</>`.
2. Gib den Namen `Helferplan` ein und setz den Haken bei **Firebase Hosting**.
3. Klick auf **App registrieren** und dann weiter bis zum Ende. Den angezeigten Code brauchst du nicht, die Seite holt sich die Daten selbst.

### 3. Datenbank anlegen

1. Öffne **Firestore Database** und klick auf **Datenbank erstellen**.
2. Wähle die **Standard**-Edition.
3. Wähle als Standort `europe-west3 (Frankfurt)`. **Den Standort kannst du danach nicht mehr ändern.**
4. Wähle den **Produktionsmodus**.

### 4. Anmeldung einschalten

1. Öffne **Authentication** und klick auf **Jetzt starten**.
2. Aktiviere unter **Anmeldemethode** den Anbieter **Anonym**. Damit erkennt die Seite die Geräte der Helfer wieder.
3. Aktiviere **E-Mail-Adresse/Passwort**. Lass "E-Mail-Link" aus.
4. Stell unter **Vorlagen** die Sprache auf Deutsch.

### 5. Ersten Admin eintragen

1. Öffne **Firestore Database > Daten** und klick auf **Sammlung starten**.
2. Sammlungs-ID: `admins`
3. Dokument-ID: deine E-Mail-Adresse, **klein geschrieben**
4. Feld: `added`, Typ: `boolean`, Wert: `true`
5. Speichere.

Weitere Admins trägst du später in der Seite ein, siehe Teil A.

### 6. Seite online stellen

Öffne im Ordner mit dem Code ein Terminal. Ersetze `PROJEKT-ID` durch deine.

```bash
npm install
npm run build
npx firebase login
npx firebase deploy --project PROJEKT-ID
```

Mit `firebase login` meldest du dich im Browser an. Der letzte Befehl lädt die Seite und die Sicherheitsregeln hoch. Am Ende siehst du die Adresse.

### 7. Erster Start

1. Öffne die Adresse mit `/admin`, leg dein Konto an und bestätige die E-Mail.
2. Melde dich an. Die Seite führt dich durch die Einrichtung mit Zeitraum und Vereinscode.
3. Trag unter **Aufgaben** die Uhrzeiten ein.
4. Öffne die Seite auf deinem Handy, gib den Code ein und trag dich zur Probe ein. Trag dich danach wieder aus.
5. Fülle Impressum und Datenschutz aus (Datei `src/legal/Legal.tsx`, Stellen mit `<Open>`). Lass beide Texte prüfen und schließ den Vertrag zur Auftragsverarbeitung mit Google ab.
6. Schick den Link erst danach in die Gruppe.

Nach jeder Änderung am Code wiederholst du `npm run build` und den Befehl `deploy`.

---

## Teil C: Grenzen

**Kostenloses Kontingent.** Firebase erlaubt im Tarif Spark pro Tag 50.000 Lesevorgänge und 20.000 Schreibvorgänge in Firestore ([Preise](https://firebase.google.com/pricing), geprüft im Dezember 2026). Der Zähler beginnt um Mitternacht kalifornischer Zeit neu, das ist bei uns morgens um 9 Uhr ([Quelle](https://docs.cloud.google.com/firestore/quotas)). Ist das Kontingent leer, lädt die Seite bis dahin keine Einträge. Es entstehen keine Kosten. Den Verbrauch siehst du in der Konsole unter **Firestore Database > Nutzung**.

**Neues Handy oder gelöschte Browserdaten.** Die Seite erkennt Helfer am Gerät. Wer das Handy wechselt, gibt Code und Namen neu ein und kann alte Einträge nicht mehr selbst austragen. Das machst du dann unter **Tag**.

**Safari auf dem iPhone.** Safari kann gespeicherte Daten löschen, wenn jemand die Seite 7 Tage nicht öffnet. Wer sie über **Teilen > Zum Home-Bildschirm** ablegt, umgeht das. Am besten legt man sie dort ab, bevor man den Code eingibt, denn die Seite fragt auf dem Home-Bildschirm noch einmal danach.

**Namen löschen sich nicht von allein.** Dafür bräuchte die Seite einen kostenpflichtigen Dienst. Ein Admin löscht sie nach dem Ramadan von Hand. In Firebase bleiben danach zufällige Gerätekennungen ohne Namen übrig. Du findest sie unter **Authentication > Nutzer**.

**Uhrzeiten der Aufgaben.** Parken und Ordner beginnen zu Isha, Staubsaugen kommt nach Isha, Video und Aufpasser laufen den ganzen Tag. Bei Essen steht noch "Uhrzeit folgt". Ändern kannst du alles unter **Aufgaben**.

**Gebetszeiten.** Die Seite berechnet sie selbst. Für Ramadan 2027 weichen sie höchstens 2 Minuten vom Mawaqit-Kalender der Moschee ab. Prüfe sie in jedem Jahr neu.

**Keine Erinnerungen.** Die Seite verschickt keine Nachrichten. Erinnert die Helfer in eurer WhatsApp-Gruppe.
