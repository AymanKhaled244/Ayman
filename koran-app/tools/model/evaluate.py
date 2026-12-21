#!/usr/bin/env python3
"""Bewertet whisper.cpp-ggml-Modelle auf den Test-Clips (work/audio/clips.tsv).

Nur Standardbibliothek (kein torch nötig). Ruft work/whisper.cpp/build/bin/whisper-cli auf.

Beispiele:
  python3 evaluate.py run --model tarteel-base=work/ggml/tarteel-base/ggml-q8_0.bin --mode app
  python3 evaluate.py summary            # Tabelle aus allen work/results/*.jsonl

Modi (Dekodier-Einstellungen), siehe MODES:
  app       greedy, Zeitstempel-Dekodierung an (= whisper.rn-Standard), Audio > 28 s wird an der
            leisesten Stelle in Stücke <= 28 s geteilt und Stück für Stück transkribiert
  beam5     wie app, aber Beam-Search 5
  nt        ganze Datei, greedy, --no-timestamps (whisper.rn bietet no_timestamps NICHT an)
  cli       ganze Datei, whisper-cli-Standard: Beam 5 + --no-timestamps
  appwhole  ganze Datei wie whisper.rn ohne Stückeln
  Zusatz "+p": Initial-Prompt (Basmala) wird mitgegeben, z. B. "app+p".
"""
from __future__ import annotations

import argparse
import json
import os
import re
import resource
import subprocess
import sys
import tempfile
import time
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = HERE / "work"
CLI = WORK / "whisper.cpp" / "build" / "bin" / "whisper-cli"
CLIPS = WORK / "audio" / "clips.tsv"
WAVDIR = WORK / "audio" / "wav"
QURAN = WORK / "quran-uthmani.txt"
RESULTS = WORK / "results"

BASMALA_PROMPT = "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"
# name: (whisper-cli-Argumente, Audio in <=28-s-Stücke an Pausen teilen?)
MODES = {
    "app": (["-bs", "1"], True),           # = whisper.rn-Standard (greedy, Zeitstempel an) + App-seitiges Stückeln
    "beam5": (["-bs", "5"], True),         # = whisper.rn beamSize: 5 + Stückeln
    "nt": (["-bs", "1", "-nt"], False),    # ganze Datei, greedy, --no-timestamps (in whisper.rn nicht einstellbar)
    "cli": (["-nt"], False),               # ganze Datei, whisper-cli-Standard (Beam 5) + --no-timestamps
    "appwhole": (["-bs", "1"], False),     # ganze Datei wie whisper.rn ohne Stückeln (>30 s: viele Fallbacks!)
    "appnf": (["-bs", "1", "-nf"], True),  # wie app, ohne Temperatur-Fallback (whisper.rn temperatureInc: 0)
    "beam5nf": (["-bs", "5", "-nf"], True),
}
MAX_CHUNK_S = 28.0
MIN_CHUNK_S = 10.0

# ---------------------------------------------------------------- normalisation
_DIACRITICS = re.compile("[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08D3-\u08FF]")
_DIACRITICS_KEEP_DAGGER = re.compile("[\u064B-\u065F\u06D6-\u06ED\u0640\u08D3-\u08FF]")
_MAP = str.maketrans({
    "\u0671": "ا", "أ": "ا", "إ": "ا", "آ": "ا",
    "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي",
    "\u0670": "ا",  # nur relevant für dagger=True (sonst vorher entfernt)
})
_NON_ARABIC = re.compile("[^\u0621-\u064A ]")  # alles außer arabischen Grundbuchstaben + Leerzeichen


def normalize(text: str, dagger_to_alif: bool = False) -> str:
    """Normalisierung laut Aufgabe (Task 3).  dagger_to_alif=True entspricht Task 2 (ٰ → ا)."""
    t = unicodedata.normalize("NFC", text)
    if dagger_to_alif:
        t = re.sub("\u0649[\u064B-\u065F]*\u0670", "\u0649", t)  # ىٰ -> ى (kein zusätzliches Alif)
    t = (_DIACRITICS_KEEP_DAGGER if dagger_to_alif else _DIACRITICS).sub("", t)
    t = t.translate(_MAP)
    t = re.sub(r"[\u200c\u200d\u200e\u200f\ufeff]", "", t)
    t = _NON_ARABIC.sub(" ", t)
    return " ".join(t.split())


def skeleton(word: str) -> str:
    return re.sub("[اوي]", "", word)


def lev(a, b) -> int:
    if a == b:
        return 0
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def sim(a: str, b: str) -> float:
    if not a and not b:
        return 1.0
    return 1.0 - lev(a, b) / max(len(a), len(b))


def similar(a: str, b: str, thr: float = 0.75) -> bool:
    if a == b:
        return True
    if sim(a, b) >= thr:
        return True
    sa, sb = skeleton(a), skeleton(b)
    return bool(sa) and bool(sb) and sim(sa, sb) >= thr


def word_errors(ref: list[str], hyp: list[str], lenient: bool = False) -> int:
    """Levenshtein auf Wortebene (S+D+I)."""
    n, m = len(ref), len(hyp)
    prev = list(range(m + 1))
    for i in range(1, n + 1):
        cur = [i] + [0] * m
        for j in range(1, m + 1):
            eq = (ref[i - 1] == hyp[j - 1]) or (lenient and similar(ref[i - 1], hyp[j - 1]))
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (0 if eq else 1))
        prev = cur
    return prev[m]


def word_errors_semiglobal(ref: list[str], hyp: list[str], lenient: bool = True) -> int:
    """Tolerante Fehler, aber zusätzliche gesprochene Wörter VOR und NACH dem Soll-Text sind frei
    (z. B. Isti'adha/Basmala vor dem Vers) – entspricht dem semi-globalen Abgleich der App."""
    n, m = len(ref), len(hyp)
    prev = [0] * (m + 1)  # Präfix der Hypothese frei
    for i in range(1, n + 1):
        cur = [i] + [0] * m
        for j in range(1, m + 1):
            eq = ref[i - 1] == hyp[j - 1] or (lenient and similar(ref[i - 1], hyp[j - 1]))
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (0 if eq else 1))
        prev = cur
    return min(prev) if n else 0  # Suffix der Hypothese frei


# ---------------------------------------------------------------- data
def load_quran() -> dict[tuple[int, int], str]:
    q = {}
    basmala = None
    for line in QURAN.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        s, v, txt = line.split("|", 2)
        q[(int(s), int(v))] = txt.strip()
    basmala = q[(1, 1)]
    for s in range(2, 115):
        if s == 9:
            continue
        t = q[(s, 1)]
        if t.startswith(basmala + " "):
            q[(s, 1)] = t[len(basmala) + 1:]
    return q


def reference(q, surah: int, a: int, b: int) -> str:
    if surah == 0:
        return ""
    return " ".join(q[(surah, v)] for v in range(a, b + 1))


def load_clips() -> list[dict]:
    clips = []
    for line in CLIPS.read_text(encoding="utf-8").splitlines():
        cid, s, a, b, rec, kind = line.split("\t")
        clips.append(dict(id=cid, surah=int(s), fromVerse=int(a), toVerse=int(b), reciter=rec, kind=kind))
    return clips


def wav_duration(path: Path) -> float:
    import wave
    with wave.open(str(path)) as w:
        return w.getnframes() / w.getframerate()


# ---------------------------------------------------------------- run
_TIMING = re.compile(r"whisper_print_timings:\s+(\w+) time =\s+([\d.]+) ms")


def read_wav(path: Path):
    import array
    import wave
    with wave.open(str(path)) as w:
        assert w.getframerate() == 16000 and w.getnchannels() == 1 and w.getsampwidth() == 2
        a = array.array("h", w.readframes(w.getnframes()))
    return a


def split_points(samples, sr: int = 16000) -> list[tuple[int, int]]:
    """Teilt Audio > MAX_CHUNK_S an der leisesten Stelle (300-ms-geglättete RMS) zwischen
    MIN_CHUNK_S und MAX_CHUNK_S nach dem Stückanfang.  Gibt [(start, ende)] in Samples zurück."""
    n = len(samples)
    if n <= MAX_CHUNK_S * sr:
        return [(0, n)]
    hop = int(0.02 * sr)
    energy = []
    for i in range(0, n, hop):
        fr = samples[i:i + hop]
        energy.append(sum(x * x for x in fr) / max(1, len(fr)))
    k = 15  # 15 * 20 ms = 300 ms Glättung
    smooth = [sum(energy[max(0, i - k // 2):i + k // 2 + 1]) for i in range(len(energy))]
    out, start = [], 0
    while n - start > MAX_CHUNK_S * sr:
        lo = (start + int(MIN_CHUNK_S * sr)) // hop
        hi = min(start + int(MAX_CHUNK_S * sr), n - int(3 * sr)) // hop  # kein Mini-Rest am Ende
        cut = min(range(lo, hi), key=lambda i: smooth[i]) * hop
        out.append((start, cut))
        start = cut
    out.append((start, n))
    return out


def _run_cli(model: Path, wav: Path, flags: list[str], threads: int, prompt: str | None) -> dict:
    args = [str(CLI), "-m", str(model), "-f", str(wav), "-l", "ar", "-t", str(threads), *flags]
    if prompt:
        args += ["--prompt", prompt]
    with tempfile.TemporaryDirectory() as td:
        of = Path(td) / "out"
        args += ["-otxt", "-of", str(of)]
        r0 = resource.getrusage(resource.RUSAGE_CHILDREN)
        t0 = time.perf_counter()
        p = subprocess.run(args, capture_output=True, text=True, errors="replace")
        wall = time.perf_counter() - t0
        r1 = resource.getrusage(resource.RUSAGE_CHILDREN)
        if p.returncode != 0:
            raise RuntimeError(f"whisper-cli failed ({p.returncode}): {p.stderr[-800:]}")
        txt = of.with_suffix(".txt").read_text(encoding="utf-8", errors="replace")
    timings = {k: float(v) / 1000 for k, v in _TIMING.findall(p.stderr)}
    fb = re.search(r"fallbacks =\s+(\d+) p /\s+(\d+) h", p.stderr)
    return dict(
        segments=[l.strip() for l in txt.splitlines() if l.strip()],
        wall=wall,
        cpu=(r1.ru_utime - r0.ru_utime) + (r1.ru_stime - r0.ru_stime),
        load=timings.get("load", 0.0),
        total=timings.get("total", wall),
        fallbacks=int(fb.group(1)) if fb else 0,
    )


def make_prompt(q, clip, extra: str) -> str | None:
    """+p: Basmala; +v: erwarteter Soll-Text (Uthmani, wie in der App angezeigt);
    +vn: erwarteter Text normalisiert (ohne Tashkeel); +vwrong: Text des NÄCHSTEN Verses (Fehlertest)."""
    if not extra:
        return None
    if extra == "p":
        return BASMALA_PROMPT
    if clip["surah"] == 0:
        return None
    if extra == "v":
        return reference(q, clip["surah"], clip["fromVerse"], clip["toVerse"])
    if extra == "vn":
        return normalize(reference(q, clip["surah"], clip["fromVerse"], clip["toVerse"]))
    if extra == "vwrong":
        nxt = clip["toVerse"] + 1 if (clip["surah"], clip["toVerse"] + 1) in q else clip["fromVerse"] - 1
        return reference(q, clip["surah"], nxt, nxt)
    raise ValueError(extra)


def transcribe(model: Path, wav: Path, mode: str, threads: int, prompt: str | None = None) -> dict:
    import wave
    base_mode, _, extra = mode.partition("+")
    flags, chunked = MODES[base_mode]
    if not chunked:
        r = _run_cli(model, wav, flags, threads, prompt)
        r["chunks"] = 1
    else:
        samples = read_wav(wav)
        pts = split_points(samples)
        if len(pts) == 1:
            r = _run_cli(model, wav, flags, threads, prompt)
        else:
            r = dict(segments=[], wall=0.0, cpu=0.0, load=0.0, total=0.0, fallbacks=0)
            with tempfile.TemporaryDirectory() as td:
                for i, (a, b) in enumerate(pts):
                    cw = Path(td) / f"chunk{i}.wav"
                    with wave.open(str(cw), "wb") as w:
                        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
                        w.writeframes(samples[a:b].tobytes())
                    ri = _run_cli(model, cw, flags, threads, prompt)
                    for k in ("wall", "cpu", "load", "total", "fallbacks"):
                        r[k] += ri[k]
                    r["segments"] += ri["segments"]
        r["chunks"] = len(pts)
        r["chunk_bounds_s"] = [(round(a / 16000, 2), round(b / 16000, 2)) for a, b in pts]
    r["text"] = " ".join(r["segments"])
    return r


def style(text: str) -> dict:
    return dict(
        tashkeel=len(re.findall("[\u064B-\u0652]", text)),
        uthmani_marks=len(re.findall("[\u0671\u0670\u06D6-\u06ED]", text)),
        letters=len(re.findall("[\u0621-\u064A\u0671]", text)),
    )


def score(q, clip, hyp_text: str) -> dict:
    ref_raw = reference(q, clip["surah"], clip["fromVerse"], clip["toVerse"])
    out = {}
    for tag, dag in (("", False), ("_dagger", True)):
        ref = normalize(ref_raw, dag).split()
        hyp = normalize(hyp_text, dag).split()
        out["n_ref" + tag] = len(ref)
        out["n_hyp" + tag] = len(hyp)
        out["err_strict" + tag] = word_errors(ref, hyp)
        out["err_lenient" + tag] = word_errors(ref, hyp, lenient=True)
    out["err_sg"] = word_errors_semiglobal(normalize(ref_raw).split(), normalize(hyp_text).split())
    out["err_sg_strict"] = word_errors_semiglobal(normalize(ref_raw, True).split(), normalize(hyp_text, True).split(), lenient=False)
    return out


def cmd_rescore(a):
    q = load_quran()
    for f in sorted(RESULTS.glob("*.jsonl")):
        rows = [json.loads(l) for l in f.read_text(encoding="utf-8").splitlines() if l.strip()]
        for r in rows:
            r.update(score(q, r, r["text"]))
        f.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    print("ok")


def cmd_run(a):
    RESULTS.mkdir(parents=True, exist_ok=True)
    q = load_quran()
    clips = load_clips()
    if a.only:
        pat = re.compile(a.only)
        clips = [c for c in clips if pat.search(c["id"])]
    for spec in a.model:
        name, _, path = spec.partition("=")
        model = Path(path).resolve()
        outf = RESULTS / f"{name}__{a.mode}.jsonl"
        done = set()
        if outf.exists():
            done = {json.loads(l)["id"] for l in outf.read_text(encoding="utf-8").splitlines() if l.strip()}
        print(f"== {name} [{a.mode}] {model.name} ({model.stat().st_size/1e6:.1f} MB) -> {outf.name}", flush=True)
        with outf.open("a", encoding="utf-8") as f:
            for c in clips:
                if c["id"] in done:
                    continue
                wav = WAVDIR / f"{c['id']}.wav"
                r = transcribe(model, wav, a.mode, a.threads, make_prompt(q, c, a.mode.partition("+")[2]))
                rec = dict(c, model=name, model_file=str(model), model_bytes=model.stat().st_size,
                           mode=a.mode, threads=a.threads, dur=wav_duration(wav), **r, **style(r["text"]), **score(q, c, r["text"]))
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
                f.flush()
                if a.verbose:
                    print(f"  {c['id']:28s} {rec['err_strict']:3d}/{rec['n_ref']:<3d} len {rec['err_lenient']:3d}  {r['wall']:.1f}s  {r['text'][:90]}", flush=True)


def load_results(pattern: str = "*.jsonl") -> list[dict]:
    rows = []
    for f in sorted(RESULTS.glob(pattern)):
        rows += [json.loads(l) for l in f.read_text(encoding="utf-8").splitlines() if l.strip()]
    return rows


def aggregate(rows: list[dict], kinds=("verse", "augmented", "continuous")) -> dict:
    sel = [r for r in rows if r["kind"] in kinds]
    if not sel:
        return {}
    n = sum(r["n_ref"] for r in sel)
    nd = sum(r["n_ref_dagger"] for r in sel)
    audio = sum(r["dur"] for r in sel)
    return dict(
        clips=len(sel),
        words=n,
        wer=sum(r["err_strict"] for r in sel) / n,
        wer_dagger=sum(r["err_strict_dagger"] for r in sel) / nd,
        wer_len=sum(r["err_lenient"] for r in sel) / n,
        wer_sg=sum(r["err_sg"] for r in sel) / n,
        wer_sg_strict=sum(r["err_sg_strict"] for r in sel) / nd,
        compute_per_s=sum(r["total"] - r["load"] for r in sel) / audio,
        cpu_per_s=sum(r["cpu"] for r in sel) / audio,
        audio=audio,
    )


def cmd_summary(a):
    rows = load_results()
    if a.only:
        pat = re.compile(a.only)
        rows = [r for r in rows if pat.search(r["id"])]
    if a.models:
        pat = re.compile(a.models)
        rows = [r for r in rows if pat.search(r["model"])]
    groups: dict[tuple[str, str, str], list[dict]] = {}
    for r in rows:
        quant = Path(r["model_file"]).stem.replace("ggml-", "")
        groups.setdefault((r["model"], quant, r["mode"]), []).append(r)
    print("| Modell | Quant | MB | Modus | Clips | WER strikt | WER strikt, freie Ränder (ٰ→ا) | WER tolerant | **WER tolerant, freie Ränder** | – nur Verse | – Handy-Sim. | – zusammenhängend | Rechenzeit s/Audio-s | CPU-s/Audio-s |")
    print("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for (m, qn, mode), rs in sorted(groups.items(), key=lambda kv: aggregate(kv[1]).get("wer_sg", 9)):
        g = aggregate(rs)
        if not g:
            continue
        v = aggregate(rs, ("verse",))
        au = aggregate(rs, ("augmented",))
        co = aggregate(rs, ("continuous",))
        f = lambda d, k="wer_sg": f"{100*d[k]:.1f}" if d else "–"
        print(f"| {m} | {qn} | {rs[0]['model_bytes']/1e6:.0f} | {mode} | {g['clips']} | {100*g['wer']:.1f} | {100*g['wer_sg_strict']:.1f} | {100*g['wer_len']:.1f} | **{100*g['wer_sg']:.1f}** | "
              f"{f(v)} | {f(au)} | {f(co)} | {g['compute_per_s']:.3f} | {g['cpu_per_s']:.3f} |")
    if a.hall:
        print("\nStille/Rauschen:")
        for r in rows:
            if r["kind"] in ("silence", "noise"):
                print(f"  {r['model']:18s} {Path(r['model_file']).stem:14s} {r['mode']:8s} {r['id']:11s} -> {r['text']!r}")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--model", action="append", required=True, help="name=pfad/zu/ggml.bin")
    r.add_argument("--mode", default="app")
    r.add_argument("--threads", type=int, default=4)
    r.add_argument("--only", help="Regex auf Clip-IDs")
    r.add_argument("-v", "--verbose", action="store_true")
    r.set_defaults(fn=cmd_run)
    s = sub.add_parser("summary")
    s.add_argument("--hall", action="store_true")
    s.add_argument("--only", help="Regex auf Clip-IDs (gleiche Teilmenge für alle Modelle)")
    s.add_argument("--models", help="Regex auf Modellnamen")
    s.set_defaults(fn=cmd_summary)
    rs = sub.add_parser("rescore", help="Metriken aller Ergebnisse neu berechnen (Text bleibt)")
    rs.set_defaults(fn=cmd_rescore)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
