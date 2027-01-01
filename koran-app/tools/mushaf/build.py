#!/usr/bin/env python3
"""Baut src/quran/data/mushaf.json und pages.json: der gedruckte Madina-Mushaf, Wort für Wort und Zeile für Zeile.

    pip install uharfbuzz fonttools
    python3 tools/mushaf/build.py <smart-ordner> <unicode.json> <hafs.json>

Quellen und was geprüft wird: README.md. Bricht ab, sobald zwei Quellen sich widersprechen.
"""
import bisect, hashlib, json, re, sys
from collections import Counter, defaultdict
from pathlib import Path

import uharfbuzz as hb

smart_dir, unicode_file, lines_file = map(Path, sys.argv[1:4])
app = Path(__file__).resolve().parents[2]
font_file = app / "assets/fonts/HafsSmart_08.ttf"
source_font = smart_dir / "kfgqpc_hafs_smart_font/HafsSmart_08.ttf"
assert hashlib.sha256(font_file.read_bytes()).digest() == hashlib.sha256(source_font.read_bytes()).digest(), "Schrift verändert"
smart = json.loads((smart_dir / "kfgqpc_hafs_smart_data/hafs_smart_v8.json").read_text("utf-8-sig"))
plain = json.loads(unicode_file.read_text("utf-8-sig"))
layout = json.loads(lines_file.read_text("utf-8"))
RLM = "\u200f"
PAUSE = re.compile("[\u06d6-\u06db]")
# Hier setzt der Komplex zwei Wörter ohne Leerzeichen. Die App braucht sie einzeln (Punkt, Verdecken); gezeichnet wird dasselbe.
SPLIT = {
    (12, 11): (2, 2),  # mā | laka
    (41, 47): (24, 2),  # mā | minnā
    (41, 51): (5, 3),  # wa-naʾā | bi-jānibihī
}

# 1. Beide Ausgaben des Komplexes: dieselben Verse, Seiten und Zeilen
key = lambda a: (a["sura_no"], a["aya_no"], a["page"], a["line_start"], a["line_end"])
assert [key(a) for a in smart] == [key(a) for a in plain] and len(smart) == 6236

# 2. Wörter: gleich viele, und dasselbe gedruckte Wort steht immer für dasselbe Wort
seen: dict[str, Counter] = defaultdict(Counter)
places: dict[tuple[str, str], list] = defaultdict(list)
verses = []
for s, p in zip(smart, plain):
    tokens = s["aya_text"].strip().split(" ")
    if at := SPLIT.get(key(s)[:2]):
        glyphs = tokens[at[0]].replace(RLM, "")
        tokens[at[0] : at[0] + 1] = ["".join(RLM + c for c in part) for part in (glyphs[: at[1]], glyphs[at[1] :])]
    *words, number = re.sub(r"(^|\s)۞ ", r"\1۞", p["aya_text_unicode"]).strip().split(" ")
    assert len(tokens) == len(words) + 1, key(s)
    for token, word in zip(tokens, words):
        seen[token][word] += 1
        places[token, word].append(key(s)[:2])
    assert all(c == RLM or 0xE000 <= ord(c) <= 0xF8FF for t in tokens for c in t)
    # Vor jedem Zeichen steht U+200F (rechts nach links). Das setzt die App wieder ein, hier spart es 0,9 MB.
    # An 7 Stellen fehlt es im Original (6-mal vor U+E01C, einem leeren Abstand, und in 7:46); gezeichnet wird dort mit und ohne dasselbe.
    short = [t.replace(RLM, "") for t in tokens]
    verses.append(short)
pauses = []
for token, words in seen.items():
    # Die Ausgaben von 2022 (Schrift) und 2026 (Text) unterscheiden sich nur in einzelnen Pausenzeichen.
    assert len({PAUSE.sub("", w) for w in words}) == 1, (token, words)
    usual = words.most_common(1)[0][0]
    pauses += [p for w in words if w != usual for p in places[token, w]]
print(f"{len(seen)} verschiedene gedruckte Wörter, jedes eindeutig; anderes Pausenzeichen in {sorted(pauses)}")

# 3. Zeilen: Wortanfänge aus hafs.json müssen zu line_start/line_end des Komplexes passen
starts = [0]
for v in verses:
    starts.append(starts[-1] + len(v) - 1)
assert starts[:-1] == layout["ayah_starts"], "Wortzählung"
page_first = [starts[next(i for i, a in enumerate(smart) if a["page"] == p)] for p in range(1, 605)] + [starts[-1]]
assert page_first[:-1] == layout["page_starts"]
line_starts = layout["line_starts"]
face = hb.Face(hb.Blob(font_file.read_bytes()))
font = hb.Font(face)
widths: dict[str, float] = {}


def width(token: str) -> float:
    if token not in widths:
        buf = hb.Buffer()
        buf.add_str("".join(RLM + c for c in token))
        buf.direction, buf.script = "rtl", "Arab"
        hb.shape(font, buf)
        assert all(i.codepoint for i in buf.glyph_infos), f"Zeichen fehlt in der Schrift: {token!r}"
        widths[token] = sum(p.x_advance for p in buf.glyph_positions) / face.upem
    return widths[token]


flat = [(w, v[-1] if k == len(v) - 2 else None) for v in verses for k, w in enumerate(v[:-1])]
pages = []
for p in range(604):
    here = line_starts[bisect.bisect_left(line_starts, page_first[p]) : bisect.bisect_left(line_starts, page_first[p + 1])]
    number: dict[int, int] = {}
    for n, a in enumerate(smart):
        if a["page"] != p + 1:
            continue
        for at, line in ((starts[n], a["line_start"]), (starts[n + 1] - 1, a["line_end"])):
            k = bisect.bisect_right(here, at) - 1
            assert number.setdefault(k, line) == line, (p + 1, key(a))
    out, current = [], 0
    for k, start in enumerate(here):
        current = number.get(k, current + 1)
        end = here[k + 1] if k + 1 < len(here) else page_first[p + 1]
        out.append([current, end - start, round(sum(width(w) + (width(s) if s else 0) for w, s in flat[start:end]), 2)])
    assert [x[0] for x in out] == sorted({x[0] for x in out}) and out[-1][0] == (8 if p < 2 else 15), p + 1
    pages.append(out)

text: list[list[str]] = []
for a, v in zip(smart, verses):
    if a["aya_no"] == 1:
        text.append([])
    text[-1].append(" ".join(v))
data = app / "src/quran/data"
(data / "mushaf.json").write_text(json.dumps({"text": text, "lines": pages}, ensure_ascii=False, separators=(",", ":")), "utf-8")
first = {}
for a in smart:
    first.setdefault(a["page"], [a["sura_no"], a["aya_no"]])
(data / "pages.json").write_text(json.dumps([first[p] for p in range(1, 605)], separators=(",", ":")) + "\n")
em = sorted(x[2] for p in pages for x in p)
print(f"fertig: {sum(map(len, pages))} Zeilen, Breite {em[0]} bis {em[-1]} em, Mitte {em[len(em) // 2]}")
