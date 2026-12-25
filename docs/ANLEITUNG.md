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

### Vorher ausprobieren

Tippe unter **Zeitraum** auf **Testbetrieb starten**. Heute und die nächsten 7 Tage bekommen dann alle Aufgaben, und Eintragen geht den ganzen Tag statt nur bis Asr. Bist du fertig, tippe auf **Testbetrieb beenden**. Das löscht alle Test-Einträge, der Plan für den Ramadan bleibt.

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

1. Tippe unter **Verein > Team** auf **Admin einladen** und kopiere den Link.
2. Schick ihn nur an diese eine Person, nie in eine Gruppe. Der Link gilt einmal und 7 Tage.
3. Die Person öffnet ihn, trägt E-Mail und ein eigenes Passwort ein und ist sofort drin. Eine Bestätigungsmail gibt es nicht.

Hast du den Link falsch verschickt, tippe auf **Zurückziehen**.

Nehmt keine geteilten Passwörter. Verlässt jemand das Team, entfernst du die Person unter **Verein > Team**.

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

1. Lade die neue Person unter **Verein > Team** ein.
2. Warte, bis sie sich angemeldet hat und die Bereiche sieht.
3. Gib ihr in der [Firebase-Konsole](https://console.firebase.google.com) Zugriff: Zahnrad > **Nutzer und Berechtigungen** > **Mitglied hinzufügen** > Rolle **Inhaber**.
4. Gib ihr Zugriff auf das GitHub-Repo mit dem Code.
5. Sie entfernt deine Adresse unter **Verein > Team**. Dich selbst kannst du dort nicht löschen.
6. Sie nimmt dich in der Firebase-Konsole heraus.

Das Google-Konto, mit dem ihr das Projekt angelegt habt, gehört dem Verein. Bewahrt das Passwort dort auf, wo auch die anderen Zugänge des Vereins liegen.

---

## Teil B: Einmalige Einrichtung

Du brauchst einen Browser und ein Google-Konto des Vereins, am besten an einem Computer. Installieren musst du nichts. Es kostet nichts und Google verlangt keine Kreditkarte.

### 1. Projekt anlegen

1. Öffne [console.firebase.google.com](https://console.firebase.google.com) und melde dich mit dem Konto des Vereins an.
2. Klick auf **Projekt erstellen**, gib einen Namen ein, zum Beispiel `helferplan-vdz`, und schalte Google Analytics aus.
3. Notier dir die **Projekt-ID** unter dem Namen. Sie steht später in der Adresse: `PROJEKT-ID.web.app`.

Bleib im Tarif **Spark** und wechsle nicht zu Blaze.

### 2. Befehl einfügen

1. Öffne [shell.cloud.google.com](https://shell.cloud.google.com) mit demselben Google-Konto. Das ist ein Computer von Google im Browser.
2. Füge diese Zeile ein und drück Enter:

```bash
cd ~; git clone -b claude/peaceful-gates-qdyagw https://github.com/AymanKhaled244/Ayman helferplan; cd ~/helferplan && git pull && node online-stellen.mjs
```

3. Fragt Google nach einer Erlaubnis, klick auf **Autorisieren**.
4. Gib die Projekt-ID ein.

Das Skript legt die Datenbank in Frankfurt an, schaltet die Anmeldung ein und lädt Seite und Sicherheitsregeln hoch. Am Ende stehen dort die Adressen und dein Einladungslink als erster Admin. Bricht es ab, steht der Grund da. Du kannst dieselbe Zeile gefahrlos noch einmal starten.

### 3. Erster Start

1. Öffne den Einladungslink aus dem schwarzen Fenster und leg dein Konto mit E-Mail und Passwort an.
2. Die Seite führt dich durch die Einrichtung mit Zeitraum und Vereinscode.
3. Trag dich auf deinem Handy zur Probe ein und danach wieder aus.
4. Bevor du den Link in die Gruppe schickst: Impressum und Datenschutz müssen ausgefüllt und geprüft sein (Datei `src/legal/Legal.tsx`, Stellen mit `<Open>`). Der Verein schließt außerdem den Vertrag zur Auftragsverarbeitung mit Google ab.

### Neue Version einspielen

Hat jemand den Code geändert, startest du dieselbe Zeile aus Schritt 2 noch einmal. Einträge und Einstellungen bleiben erhalten. Für den Alltag und für ein neues Ramadan brauchst du das nicht, das läuft alles im Admin-Bereich.

---

## Teil C: Grenzen

**Kostenloses Kontingent.** Firebase erlaubt im Tarif Spark pro Tag 50.000 Lesevorgänge und 20.000 Schreibvorgänge in Firestore ([Preise](https://firebase.google.com/pricing), geprüft im Dezember 2026). Der Zähler beginnt um Mitternacht kalifornischer Zeit neu, das ist bei uns morgens um 9 Uhr ([Quelle](https://docs.cloud.google.com/firestore/quotas)). Ist das Kontingent leer, lädt die Seite bis dahin keine Einträge. Es entstehen keine Kosten. Den Verbrauch siehst du in der Konsole unter **Firestore Database > Nutzung**.

**Neues Handy oder gelöschte Browserdaten.** Die Seite erkennt Helfer am Gerät. Wer das Handy wechselt, gibt Code und Namen neu ein und kann alte Einträge nicht mehr selbst austragen. Das machst du dann unter **Tag**.

**Safari auf dem iPhone.** Safari kann gespeicherte Daten löschen, wenn jemand die Seite 7 Tage nicht öffnet. Wer sie über **Teilen > Zum Home-Bildschirm** ablegt, umgeht das. Am besten legt man sie dort ab, bevor man den Code eingibt, denn die Seite fragt auf dem Home-Bildschirm noch einmal danach.

**Namen löschen sich nicht von allein.** Dafür bräuchte die Seite einen kostenpflichtigen Dienst. Ein Admin löscht sie nach dem Ramadan von Hand. In Firebase bleiben danach zufällige Gerätekennungen ohne Namen übrig. Du findest sie unter **Authentication > Nutzer**.

**Uhrzeiten der Aufgaben.** Parken und Ordner beginnen zu Isha, Staubsaugen kommt nach Isha, Video und Aufpasser laufen den ganzen Tag. Bei Essen steht noch "Uhrzeit folgt". Ändern kannst du alles unter **Aufgaben**.

**Gebetszeiten.** Die Seite berechnet sie selbst. Für Ramadan 2027 weichen sie höchstens 2 Minuten vom Mawaqit-Kalender der Moschee ab. Prüfe sie in jedem Jahr neu.

**Keine Erinnerungen.** Die Seite verschickt keine Nachrichten. Erinnert die Helfer in eurer WhatsApp-Gruppe.
