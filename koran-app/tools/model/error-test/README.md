# Fehler-Test: Werden echte Fehler bemerkt, ohne richtige Wörter rot zu machen?

Aus echten Rezitationen (Alafasy, Husary, Minshawi) werden 155 Clips geschnitten: 42 richtige und
113 mit genau einem Fehler – Wort ausgelassen (`omit`), durch ein ganz anderes ersetzt (`diff`)
oder durch ein ähnliches (`near`, z. B. يعلم statt نعلم).

```
D=/tmp/errtest
(cd tools/test-space && npm install && npm run build)      # erzeugt dist/app/logic.cjs aus dem App-Code
tools/model/error-test/prepare.sh $D                       # lädt Audio + Zeitmarken (nicht ins Repo legen!)
tools/model/error-test/run.sh $D <whisper-cli> <modell.bin> small
(cd $D && node <repo>/koran-app/tools/model/error-test/eval.cjs small <…>/logic.cjs)
curl "https://tanzil.net/pub/download/index.php?quranType=simple-clean&outType=txt-2&agree=true" -o $D/simple.txt
node tools/model/error-test/spelling-check.cjs <…>/logic.cjs $D/simple.txt
```

## Ergebnis (22.12.2026, kleines Modell)

| Fehlerart | vorher erkannt | nachher erkannt |
|---|---|---|
| Wort ausgelassen | 41 / 42 | 41 / 42 |
| ganz anderes Wort | 41 / 42 | 41 / 42 |
| ähnliches Wort | 16 / 29 | 27 / 29 |
| richtige Clips mit falschem Rot | 0 / 42 | 0 / 42 |

„Nachher“ = Regel in `src/recitation/differentWord.ts`. Drei der vier übersehenen Clips stammen von
67:30 (Husary): Dort ist die Zeitmarke ungenau, das Original-Wort ist im Clip noch zu hören.

**Großes Modell (Turbo), Stichprobe von 56 Clips** (mit neuer Regel): ausgelassen 11 / 12, ganz anders 3 / 3,
ähnlich 26 / 29, falsches Rot in 0 / 12 richtigen Clips. Turbo bemerkt absichtliche Fehler also **nicht besser**
als das kleine Modell und hat mindestens einmal den richtigen Vers „gehört“, obwohl ein falsches Wort gesprochen
wurde (36:51, رَبِّهِۦ statt رَبِّهِمْ; Small hat es bemerkt). Für den Vergleich fehlt noch der volle Lauf.

- Modelltest-Clips (1488 Wörter): fälschlich rot unverändert 3 (Turbo) bzw. 8 (Small).
- Ganzer Koran in Standard-Schreibweise (77 433 Wörter): fälschlich rot von 44 auf 1 (يَبْنَؤُمَّ, 20:94).

Grenzen: Profi-Stimmen mit eingesetzten Wörtern, keine echten Lernenden. Vokal- und
Tadschwid-Fehler prüft die App nicht.
