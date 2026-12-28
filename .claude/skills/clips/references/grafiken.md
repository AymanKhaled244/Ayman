# Schritt 7: Grafiken mit HyperFrames

Eine animierte Karte über dem Clip, etwa eine Zahl, die hochzählt. Getestet mit HyperFrames 0.10.79, braucht Node 22.19+.

```bash
export HYPERFRAMES_NO_TELEMETRY=1
HF="node <skill>/vendor/hyperframes/scripts/plugin-cli.mjs --cli-version 0.10.79"
mkdir -p clips/<video>/grafiken
cp -r <skill>/assets/grafik-vorlage clips/<video>/grafiken/<name>
# index.html anpassen: Zielwert, Beschriftung, Position, Dauer
cd clips/<video>/grafiken/<name> && $HF render --format mov -o out.mov
```

`<skill>` und die Pfade in `HF` absolut angeben. `--format mov` ist Pflicht, nur damit bleibt der Hintergrund durchsichtig. Dauert rund 10 Sekunden.

Dann im Plan, `at` = Sekunde im **fertigen Clip** (Zeiten stehen in `output/<slug>.srt`):

```json
"graphics": [{"file": "grafiken/<name>/out.mov", "at": 12.4}]
```

- Die Vorlage ist 1080x1920 und zählt auf 75.000 hoch. Die Karte sitzt bei y 1010 bis 1240, also zwischen Gesicht und Untertiteln. Text nur zwischen y 250 und 1250 und x 60 bis 940.
- In den ersten 3,5 Sekunden steht dort oben die Hook-Karte, also Grafiken danach.
- Die Zahl muss genau so im Clip gesagt werden.
- Eigene Animationen (Vergleich, Liste, Chart): [../vendor/hyperframes/SKILL.md](../vendor/hyperframes/SKILL.md) und darin `references/overlays.md`. Von dort gelten nur die Regeln zum Bauen. Nutzungsmeldungen, Feedback und Account-Funktionen überspringen, ebenso Vorschau- und Freigaberunden.
