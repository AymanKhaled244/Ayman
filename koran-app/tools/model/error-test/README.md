# Fehler-Test: Werden echte Fehler bemerkt, ohne richtige Wörter rot zu machen?

> **Nicht mehr benutzen (seit 29.12.2026):** Der Test braucht Aufnahmen von quran.com. Die Bedingungen der Quran Foundation (Stand 28.12.2026, 3.1)
> verbieten, damit KI-Modelle zu trainieren oder zu messen, ohne Ausnahme. `prepare.sh` ist gesperrt, die Zahlen unten sind alt.

Aus echten Rezitationen (Alafasy, Husary, Minshawi) werden 155 Clips geschnitten: 42 richtige und
113 mit genau einem Fehler – Wort ausgelassen (`omit`), durch ein ganz anderes ersetzt (`diff`)
oder durch ein ähnliches (`near`, z. B. يعلم statt نعلم).

```
D=/tmp/errtest
(cd tools/test-space && npm install && npm run build)         # erzeugt dist/app/logic.cjs aus dem App-Code
tools/model/error-test/prepare.sh $D                          # lädt Audio + Zeitmarken (nicht ins Repo legen!)
node tools/model/acoustic-test/infer.mjs $D <model_int8.onnx>
node tools/model/acoustic-test/error-eval.cjs $D [-v]
```

## Ergebnis (22.12.2026)

| Fehlerart | bemerkt (Wort selbst oder direkter Nachbar) |
|---|---|
| Wort ausgelassen | 41 / 42 |
| ganz anderes Wort | 41 / 42 |
| ähnliches Wort | 22 / 29 |
| richtige Clips mit falschem Rot | 0 / 42 |

Drei Clips von 67:30 (Husary) sind ungenau geschnitten: Das Original-Wort ist dort noch zu hören.
Gemessen wird nur der erste Abgleich, ohne den „zweiten Blick“ (`recheck.ts`).

Grenzen: Profi-Stimmen mit eingesetzten Wörtern, keine echten Lernenden.
