# Fahrplan bis zur Veröffentlichung

Stand der Regeln und des Codes (Commit 6bf0076): 29.12.2026. Keine Rechtsberatung.

**Kurz:** Android-Tester gehen sofort. Play Store: frühestens nach 5 bis 6 Wochen, also etwa zum Ramadan-Beginn (um den 8. Februar 2027). Das ist knapp. Apple erst, wenn die Erkennung überzeugt.

## Was heute im Weg steht

| Problem | Wo | Lösung |
|---|---|---|
| Als App noch nie auf einem echten Handy gelaufen. Bei echten Lernenden 14 von 22 Fehlern gefunden | `STATUS.md`, `tools/model/ears/README.md` | Handy ausleihen, testen |
| **Quran Foundation verbietet, mit ihren Tönen Sprachmodelle zu trainieren oder zu messen, ohne Ausnahme** ([Bedingungen, Stand 28.12.2026, 3.1](https://api-docs.quran.foundation/legal/developer-terms/)). Unser Fehler-Test tut genau das | `tools/model/error-test/prepare.sh`; `docs/audio-sources.md` ist veraltet | Test nicht mehr benutzen, andere Töne nehmen. Abspielen in der App bleibt erlaubt |
| Datenschutzerklärung, Impressum und Nutzungsbedingungen fehlen. Google, Apple und Quran Foundation verlangen sie teils auch in der App | `src/app/about.tsx`, Zeile 55 | Entwurf liegt bei, danach einbauen |
| Der KI-Hinweis kommt erst beim Laden der Spracherkennung. Die Lizenz verlangt ihn vor der ersten Nutzung der ganzen App. Wer nur liest, sieht ihn nicht | `src/app/setup.tsx`, Lizenz QML 1.1, 2.1 | Einmal beim ersten Start zeigen |
| Die Test-App hat eine öffentlich bekannte Unterschrift: Jeder könnte ein falsches Update bauen | `docs/android-bauen.md`, Abschnitt 5 | Eigenen Schlüssel anlegen |
| Die öffentliche Testseite lädt Schriften von Google und hat kein Impressum. Ein [Münchner Urteil von 2022](https://www.gesetze-bayern.de/Content/Document/Y-300-Z-GRURRS-B-2022-N-612) sah das bei Schriften als Verstoß | `tools/test-space/public/index.html`, Zeile 12 bis 14 | Schriften selbst ausliefern, Texte ergänzen. **Eilt, die Seite ist schon online** |
| App-Kennung `com.aymankhaled.koranapp` enthält deinen Namen und ist nach dem ersten Hochladen [endgültig](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en) | `app.json` | Vorher entscheiden |
| Die iPhone-Fassung wurde noch nie gebaut | `HANDOVER.md` | Erst mit Apple-Konto möglich |

**Schon erledigt (29.12.2026):** Test mit quran.com-Aufnahmen gesperrt, Pflicht-Hinweis beim ersten Start, Schriften der Testseite ohne Google, Satz zu Werbung. Offen: Rechtstexte (brauchen deine Angaben), eigener Schlüssel, App-Kennung, Test auf echten Handys.

**Ergänzung:** Das Training übt mit Aufnahmen von everyayah.com. Dort steht keine Lizenz. Ein damit trainiertes Modell kommt erst in die App, wenn Ayman das entschieden hat.

## Das macht Claude

Dauer = meine Arbeitszeit. Kosten: 0 €.

| Nr. | Aufgabe | Dauer |
|---|---|---|
| C1 | Testseite: Schriften, Impressum, Datenschutz | Minuten, sobald deine Angaben da sind |
| C2 | App: KI-Hinweis beim ersten Start, Links zu den Rechtstexten, Satz zu Werbung („nie“ statt „in dieser Version“) | Minuten, plus Testlauf |
| C3 | Android-Fassung mit eigenem Schlüssel bei Expo bauen (Dienst, der Apps im Internet baut; [15 Android- und 15 iPhone-Fassungen gratis](https://expo.dev/pricing)) | Bau etwa 25 Minuten, dazu Wartezeit, zu Stoßzeiten über 90 Minuten |
| C4 | Store-Bilder und Antworten für die Formulare | Minuten, sobald die App auf einem Handy läuft |
| C5 | Rückmeldungen der Tester beheben | laufend |
| C6 | iPhone-Fassung bauen und hochladen, [ohne Mac möglich](https://docs.expo.dev/submit/ios/) | erster Bau offen, Fehler sind wahrscheinlich |

## Das musst nur du machen

| Nr. | Aufgabe | Kosten | Dauer |
|---|---|---|---|
| D1 | App-Name, App-Kennung und Anschrift fürs Impressum entscheiden, eigene E-Mail-Adresse für die App anlegen | 0 € | 1 Stunde |
| D2 | Android-Handy leihen: echt, ab Android 10. Google verlangt es [zur Bestätigung](https://support.google.com/googleplay/android-developer/answer/14316361?hl=en), unter einer Minute. Gleich die App testen | 0 € | 1 Abend |
| D3 | [Google-Entwicklerkonto](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en), ab 18, mit Ausweis. Keine Prepaid-Karte. Bei falschen Angaben gibt es kein Geld zurück | 25 $ einmalig | 1 Stunde, Prüfdauer nennt Google nicht |
| D4 | 15 bis 20 Leute mit Android-Handy finden. [Pflicht: 12 Tester, 14 Tage am Stück angemeldet](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) | 0 € | sofort anfangen |
| D5 | Kurzes Video: Rezitation starten, Handy sperren, Ton läuft weiter. [Google verlangt es](https://support.google.com/googleplay/android-developer/answer/13392821?hl=en) für Ton im Hintergrund | 0 € | 10 Minuten |
| D6 | Rechtstexte prüfen (lassen), Formulare bestätigen, veröffentlichen | je nach Beratung | 1 bis 2 Stunden |
| D7 | Später: [Apple-Konto](https://developer.apple.com/programs/enroll/), volljährig, echter Name, kein Postfach | 99 $ pro Jahr (laut Projektnotiz 99 €) | 1 Stunde, Prüfdauer nennt Apple nicht |

## Reihenfolge

**(a) Tester auf Android**
1. Sofort: die fertige App-Datei an wenige Bekannte (D2). Besser gleich mit eigenem Schlüssel (C3), sonst müssen sie die App später löschen und verlieren ihren Lernstand.
2. Mit Google-Konto (D3): „interner Test“, [bis 100 Leute](https://support.google.com/googleplay/android-developer/answer/9845334?hl=en), meist ohne lange Prüfung. Zählt nicht für die 14 Tage.
3. Ab 2027 will Google auch Apps außerhalb des Play Store nur noch von [angemeldeten Entwicklern](https://developer.android.com/developer-verification/guides) einfach installieren lassen. Ein Datum für Deutschland steht dort nicht.

**(b) Play Store**
1. Woche 1: D1 bis D4, C1 bis C3.
2. Woche 2: geschlossener Test, Formulare. Die Prüfung dauert [bis 7 Tage, selten länger](https://support.google.com/googleplay/android-developer/answer/9859751?hl=en).
3. Woche 2 bis 4: 12 Leute bleiben 14 Tage angemeldet und geben Rückmeldung.
4. Woche 5: Freigabe beantragen, meist höchstens 7 Tage. Danach veröffentlichen, wieder mit Prüfung.

**(c) TestFlight und App Store** (TestFlight ist Apples App für Testfassungen)
1. Erst D7, dann C6. Du testest auf deinem iPhone und iPad.
2. [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/): bis 10.000 Leute, jede Fassung 90 Tage. Apple prüft die erste.
3. App Store: 90 % der Prüfungen dauern [unter 48 Stunden](https://developer.apple.com/distribute/app-review/). Mit Nachbesserungen rechne ich grob mit 2 bis 4 Wochen ab Kontofreigabe.

## Was schon passt

- [Android-Stufe 36](https://developer.android.com/google/play/requirements/target-sdk) ist Pflicht, die gebaute App hat sie.
- Die App ist 102 MB groß, [erlaubt sind 500 MB](https://support.google.com/googleplay/android-developer/answer/9859372?hl=en). Die Sprachmodelle (352 MB) kommen später dazu. Größe und Rückfrage vor dem Laden, wie [Apple sie in 4.2.3 verlangt](https://developer.apple.com/app-store/review/guidelines/), gibt es schon.
- Der Mikrofon-Text ist verständlich. Google bewahrt den endgültigen Schlüssel auf, ein verlorener [Hochlade-Schlüssel ist ersetzbar](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en).
- Apple verlangt [Xcode 26 oder neuer](https://developer.apple.com/news/upcoming-requirements/) (Apples Bauprogramm). Expo [hat das](https://docs.expo.dev/build-reference/infrastructure/).

## Impressum

[§ 5 DDG](https://www.gesetze-im-internet.de/ddg/__5.html) gilt für Dienste, die „in der Regel gegen Entgelt“ angeboten werden. Ob eine private Gratis-App dazugehört, ist unklar. [§ 18 MStV](https://www.gesetze-bayern.de/Content/Document/MStV-18) verlangt aber Name und Anschrift bei allem, was nicht nur persönlichen oder familiären Zwecken dient. Plane also beides öffentlich ein. Google zeigt zusätzlich [Name, Land und E-Mail](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en), Apple deinen Namen.

## Nicht geprüft

- Ob ein Anschriften-Dienst statt der Wohnadresse reicht.
- Ob Google oder Apple die App annehmen. Bei Apple kann eine fehlende Datenschutz-Datei in `app.json` gemeldet werden, [dann nachtragen](https://docs.expo.dev/guides/apple-privacy/).
- Die alte quran.com-Adresse fürs Mitlesen ist seit 01.12.2026 als veraltet markiert, ein Abschaltdatum fand ich nicht.
- `gesetze-im-internet.de` war nicht erreichbar, den Wortlaut von § 5 DDG habe ich bei [buzer.de](https://www.buzer.de/s1.htm?a=5&g=DDG&dorg=1) gelesen.
