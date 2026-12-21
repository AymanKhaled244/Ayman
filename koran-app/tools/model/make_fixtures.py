#!/usr/bin/env python3
"""Erzeugt tools/model/fixtures.json aus echten Transkripten des Siegermodells.

  python3 make_fixtures.py work/results/<modell>__app.jsonl

Jeder Eintrag: id, surah, fromVerse, toVerse (= Soll-Text, gegen den verglichen wird), reciter,
hypothesis (rohe Modell-Ausgabe, Segmente mit Leerzeichen verbunden), kind und – bei absichtlich
falscher Referenz oder Stille/Rauschen – expectMostlyWrong / expectNothingRecognized.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent

# Auswahl: verschiedene Rezitatoren, kurz/lang, Basmala, Handy-Simulation, Parhizgar (andere Aussprache)
PICK = [
    "alafasy_001_001", "husary_001_002", "minshawy_001_005", "parhizgar_001_007",
    "husary_002_255", "alafasy_002_282", "minshawy_018_001", "parhizgar_018_002",
    "alafasy_036_001", "husary_036_008", "minshawy_067_001", "alafasy_067_003",
    "husary_112_001", "minshawy_112_004", "parhizgar_113_002", "alafasy_114_005",
    "husary_055_013", "alafasyaug_001_007", "alafasyaug_036_005", "alafasyaug_002_255",
]
# Falsche Referenz: Transkript von Vers X gegen benachbarten Vers verglichen (112:1 gegen 112:3, da 112:2 „الله“ teilt)
WRONG = [
    ("husary_112_001", 112, 3, 3),
    ("alafasy_067_001", 67, 2, 2),
    ("minshawy_018_005", 18, 6, 6),
]
# Stille/Rauschen: gegen welchen Soll-Text die App sie vergleichen würde
SILENT = {"silence_5s": (112, 1, 4), "noise_5s": (1, 1, 7)}


def main():
    src = Path(sys.argv[1])
    rows = {r["id"]: r for r in (json.loads(l) for l in src.read_text(encoding="utf-8").splitlines() if l.strip())}
    out = []

    def entry(r, **kw):
        e = dict(id=r["id"], surah=r["surah"], fromVerse=r["fromVerse"], toVerse=r["toVerse"],
                 reciter=r["reciter"], hypothesis=r["text"], kind=r["kind"])
        e.update(kw)
        return e

    for cid in PICK:
        out.append(entry(rows[cid]))
    for cid, r in rows.items():
        if r["kind"] == "continuous":
            out.append(entry(r))
    for cid, s, a, b in WRONG:
        r = rows[cid]
        out.append(entry(r, id=f"wrongref_{cid}", surah=s, fromVerse=a, toVerse=b, kind="wrong_reference",
                         expectMostlyWrong=True,
                         note=f"Audio ist {r['surah']}:{r['fromVerse']}, verglichen mit {s}:{a}"))
    for cid, (s, a, b) in SILENT.items():
        r = rows[cid]
        out.append(entry(r, surah=s, fromVerse=a, toVerse=b, reciter="-", expectNothingRecognized=True,
                         expectMostlyWrong=True))
    # Top-Level ist ein Array (Metadaten stehen in README.md/REPORT.md).
    dst = HERE / "fixtures.json"
    dst.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(out)} Einträge -> {dst}")


if __name__ == "__main__":
    main()
