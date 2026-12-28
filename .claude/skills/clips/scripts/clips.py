#!/usr/bin/env python3
"""Langes Video -> fertige 9:16-Clips.

  clips.py ingest <datei|url> [--lang de] [--model turbo|small]
  clips.py check  <projekt>
  clips.py render <projekt> [--only slug,slug] [--draft]
  clips.py qc     <projekt> [--only slug,slug]
  clips.py vorlage <clip.mp4>          Machart eines fremden Clips vermessen

Installiert seine Python-Pakete beim ersten Start selbst in ~/.cache/clips-skill.
"""
import argparse, json, os, re, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
VENV = Path.home() / ".cache" / "clips-skill" / "venv"
DEPS = ["faster-whisper", "opencv-python-headless", "numpy", "pillow", "yt-dlp"]
MODELS = {"turbo": "large-v3-turbo"}
FONT_FILE = SKILL / "assets" / "fonts" / "Poppins-ExtraBold.ttf"
FACE_MODEL = SKILL / "assets" / "models" / "face_detection_yunet_2023mar.onnx"

W, H, FPS = 1080, 1920, 30
MIN_LEN, MAX_LEN = 15, 90
SAFE_W = 860          # rechts und links bleibt Platz fuer die App-Buttons
HOOK_Y = 260          # Oberkante der Hook-Karte
SCORE_KEYS = ["startet_kalt", "hook", "eine_idee", "aufloesung", "ohne_kontext"]
MIN_SCORE = 7

WEAK_OPENERS = set("""und oder aber also denn weil dass ja nein genau ähm äh halt deswegen deshalb
dadurch dazu dabei davon damit trotzdem außerdem dann danach er sie es
and or but so because that's yeah um uh then therefore he she it they""".split())
OUTSIDE_REFS = re.compile(
    r"\b(wie (ich )?(vorhin|eben|schon|bereits|gerade)( \w+)? (gesagt|erwähnt|gezeigt)|wie gesagt|"
    r"in diesem (video|vortrag|podcast)|auf (dieser|der nächsten) folie|"
    r"as i said|like i said|in this (video|talk|episode)|(on )?(this|the next) slide)\b", re.I)


def die(msg):
    sys.exit(f"FEHLER: {msg}")


def run(cmd, **kw):
    p = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if p.returncode:
        die(f"{cmd[0]} ist fehlgeschlagen:\n{p.stderr[-2500:]}")
    return p


# ---------------------------------------------------------------- Einrichtung

def bootstrap():
    """Startet sich im eigenen venv neu, damit nichts ins System installiert wird."""
    py = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if Path(sys.prefix).resolve() == VENV.resolve():
        return
    stamp = VENV / "deps.txt"
    if not stamp.exists() or stamp.read_text() != " ".join(DEPS):
        print("Erster Start: installiere Whisper, OpenCV und yt-dlp (ca. 1 Minute) ...", flush=True)
        subprocess.run([sys.executable, "-m", "venv", str(VENV)], check=True)
        subprocess.run([str(py), "-m", "pip", "install", "-q", "--disable-pip-version-check",
                        "-U", *DEPS], check=True)
        stamp.write_text(" ".join(DEPS))
    sys.exit(subprocess.call([str(py), *sys.argv]))


def check_ffmpeg():
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        die("ffmpeg fehlt. Mac: brew install ffmpeg-full · Windows: winget install Gyan.FFmpeg · "
            "Linux: apt install ffmpeg")
    if not re.search(r"\bass\b", run(["ffmpeg", "-hide_banner", "-filters"]).stdout):
        die("Dieses ffmpeg hat kein libass, damit gehen keine Untertitel. "
            "Mac: brew install ffmpeg-full und dessen bin-Ordner in den PATH.")


# ---------------------------------------------------------------- 1+2 Material, Transkript

def slugify(s):
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        s = s.lower().replace(a, b)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:50] or "video"


def ffprobe(path):
    d = json.loads(run(["ffprobe", "-v", "error", "-show_format", "-show_streams",
                        "-of", "json", path]).stdout)
    v = next((s for s in d["streams"] if s["codec_type"] == "video"
              and not s.get("disposition", {}).get("attached_pic")), None)
    if not v:
        die("Die Datei hat keine Bildspur.")
    if not any(s["codec_type"] == "audio" for s in d["streams"]):
        die("Die Datei hat keine Tonspur, ohne Sprache gibt es keine Clips.")
    w, h = v["width"], v["height"]
    rot = next((abs(int(x["rotation"])) for x in v.get("side_data_list", []) if "rotation" in x), 0)
    if rot in (90, 270):
        w, h = h, w
    return {"width": w, "height": h, "duration": float(d["format"]["duration"])}


def ends_sentence(w):
    return bool(re.search(r"[.?!؟][\"“«)]*$", w)) and not re.fullmatch(r"\d+\.", w)     # "29." ist kein Satzende


def ts(s):
    return f"{int(s // 3600):02}:{int(s % 3600 // 60):02}:{int(s % 60):02}"


def cmd_ingest(a):
    if re.match(r"https?://", a.source):
        dl = Path("clips/_downloads")
        dl.mkdir(parents=True, exist_ok=True)
        p = subprocess.run([sys.executable, "-m", "yt_dlp", "--no-playlist", "-q", "--no-warnings",
                            "-S", "res:1080,vcodec:h264,acodec:m4a", "--merge-output-format", "mp4",
                            "-o", str(dl / "%(title).60s-%(id)s.%(ext)s"),
                            "--no-simulate", "--print", "after_move:filepath", a.source],
                           capture_output=True, text=True)
        if p.returncode or not p.stdout.strip():
            die("Download nicht moeglich:\n" + p.stderr.strip()[-600:] +
                "\n-> Bei Google Drive oder Dropbox: Freigabe auf \"Jeder mit dem Link\" stellen. "
                "YouTube sperrt Cloud-Server oft: Video in Google Drive legen und diesen Link nehmen.")
        src = Path(p.stdout.strip().splitlines()[-1])
    else:
        src = Path(a.source).expanduser()
        if not src.is_file():
            die(f"Datei nicht gefunden: {src}")
    src = src.resolve()
    info = ffprobe(src)
    proj = Path("clips") / slugify(src.stem)
    (proj / "work").mkdir(parents=True, exist_ok=True)
    wav = proj / "work" / "audio.wav"
    print(f"Quelle: {src.name} · {ts(info['duration'])} · {info['width']}x{info['height']}", flush=True)
    old = json.loads((proj / "source.json").read_text()) if (proj / "source.json").exists() else {}
    same = old.get("path") == str(src) and old.get("size") == src.stat().st_size
    if not (same and wav.exists()):
        run(["ffmpeg", "-y", "-v", "error", "-i", src, "-vn", "-ac", "1", "-ar", "16000", wav])
    info.update(path=str(src), size=src.stat().st_size, model=a.model)
    words_f = proj / "words.json"
    if not (same and words_f.exists() and old.get("model") == a.model):
        lang, segs = transcribe(wav, a.lang, a.model, info["duration"])
        info["language"] = lang
        words_f.write_text(json.dumps(segs, ensure_ascii=False))
    else:
        info["language"] = old["language"]
        print("Transkript ist schon da, wird wiederverwendet.")
        segs = json.loads(words_f.read_text())
    (proj / "source.json").write_text(json.dumps(info, ensure_ascii=False, indent=1))
    write_transcript(segs, proj / "transcript.txt")
    overview(src, info["duration"], proj / "overview.jpg")
    print(f"Projekt:     {proj}\nTranskript:  {proj}/transcript.txt ({len(segs)} Woerter, {info['language']})"
          f"\nBilduebersicht: {proj}/overview.jpg")


def transcribe(wav, lang, model, dur):
    import time, wave
    import numpy as np
    from faster_whisper import BatchedInferencePipeline, WhisperModel
    print(f"Transkribiere mit Whisper ({model}) ...", flush=True)
    m = BatchedInferencePipeline(WhisperModel(MODELS.get(model, model), device="auto", compute_type="int8",
                                              cpu_threads=os.cpu_count() or 4))
    with wave.open(str(wav)) as f:      # als Array, damit PyAV-Versionen egal sind
        audio = np.frombuffer(f.readframes(f.getnframes()), np.int16).astype(np.float32) / 32768
    t0, last = time.time(), 0
    segs, info = m.transcribe(audio, language=lang, word_timestamps=True, batch_size=8)
    words = []
    for s in segs:
        for w in s.words or []:
            if words and w.word.strip() and not w.word.startswith(" "):
                words[-1]["w"] += w.word.strip()      # "2" + ".000", "Dating" + "-Plattform"
                words[-1]["e"] = round(w.end, 3)
            elif w.word.strip():
                words.append({"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)})
        if s.end - last > 300:
            last = s.end
            print(f"  {ts(s.end)} / {ts(dur)} nach {time.time() - t0:.0f} s", flush=True)
    if not words:
        die("Keine Sprache erkannt.")
    return info.language, words


def write_transcript(words, path):
    lines, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        nxt = words[i + 1] if i + 1 < len(words) else None
        if not nxt or ends_sentence(w["w"]) or nxt["s"] - w["e"] > 1.2 or len(cur) >= 40:
            lines.append(f"[{cur[0]['s']:.2f}-{cur[-1]['e']:.2f}] {ts(cur[0]['s'])} "
                         + " ".join(x["w"] for x in cur))
            cur = []
    path.write_text("\n".join(lines) + "\n")


def overview(src, dur, out):
    """16 Standbilder mit Zeitstempel, damit man Layouts beurteilen kann, ohne das Video zu sehen."""
    from PIL import Image, ImageDraw, ImageFont
    font, tiles = ImageFont.truetype(str(FONT_FILE), 22), []

    def grab(i):
        t = dur * (i + .5) / 16
        f = out.parent / "work" / f"ov{i}.jpg"
        run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t:.2f}", "-i", src, "-frames:v", "1",
             "-vf", "scale=400:-2", f])
        im = Image.open(f).convert("RGB")
        ImageDraw.Draw(im).text((8, 4), ts(t), font=font, fill="yellow", stroke_width=3, stroke_fill="black")
        return im
    with ThreadPoolExecutor(4) as ex:
        tiles = list(ex.map(grab, range(16)))
    w, h = tiles[0].size
    sheet = Image.new("RGB", (w * 4, h * 4))
    for i, im in enumerate(tiles):
        sheet.paste(im, (i % 4 * w, i // 4 * h))
    sheet.save(out, quality=85)


# ---------------------------------------------------------------- 3+4 Plan pruefen

def ass_scale(style):
    """libass skaliert ueber usWinAscent+usWinDescent, PIL ueber das Geviert. Faktor dazwischen."""
    import struct
    d = (SKILL / "assets" / "fonts" / style["font"]).read_bytes()
    tab = {d[12 + 16 * k:16 + 16 * k]: struct.unpack(">I", d[20 + 16 * k:24 + 16 * k])[0]
           for k in range(struct.unpack(">H", d[4:6])[0])}
    upem = struct.unpack(">H", d[tab[b"head"] + 18:tab[b"head"] + 20])[0]
    return sum(struct.unpack(">HH", d[tab[b"OS/2"] + 74:tab[b"OS/2"] + 78])) / upem


def load(proj):
    proj = Path(proj)
    if not (proj / "source.json").exists():
        die(f"{proj} ist kein Clip-Projekt (source.json fehlt). Erst ingest ausfuehren.")
    if not (proj / "plan.json").exists():
        die(f"{proj}/plan.json fehlt.")
    try:
        plan = json.loads((proj / "plan.json").read_text())
    except json.JSONDecodeError as e:
        die(f"plan.json ist kein gueltiges JSON: {e}")
    src = json.loads((proj / "source.json").read_text())
    src["style"] = load_style(plan.get("style", "standard"))
    return proj, src, json.loads((proj / "words.json").read_text()), plan


def load_style(name):
    f = SKILL / "styles" / f"{name}.json"
    if not f.is_file():
        die(f"Stil {name!r} gibt es nicht. Vorhanden: {', '.join(sorted(x.stem for x in f.parent.glob('*.json')))}")
    return json.loads(f.read_text(encoding="utf-8"))


def style_font(style, size):
    from PIL import ImageFont
    return ImageFont.truetype(str(SKILL / "assets" / "fonts" / style["font"]), size)


def clip_words(words, c):
    cuts = c.get("cuts", [])
    return [w for w in words if c["start"] - .05 <= (w["s"] + w["e"]) / 2 <= c["end"] + .05
            and not any(a <= (w["s"] + w["e"]) / 2 <= b for a, b in cuts)]


def check_subtitles(src, c, cw):
    err, warn, subs = [], [], c.get("subtitles")
    if not subs:
        if src["language"] not in ("de", "en"):
            err.append(f"Sprache ist {src['language']}: uebersetzte subtitles fehlen")
        return err, warn
    last = 0
    for x in subs:
        t = f"\"{x['text'][:40]}\""
        if x["start"] < last - .01 or x["end"] <= x["start"]:
            err.append(f"{t}: Zeiten ueberlappen oder sind vertauscht")
        last = x["end"]
        if x["start"] < c["start"] - .5 or x["end"] > c["end"] + .5:
            err.append(f"{t}: liegt ausserhalb des Clips")
        cps = len(x["text"]) / max(x["end"] - x["start"], .1)
        if cps > 24:
            err.append(f"{t}: {cps:.0f} Zeichen/s, nicht lesbar. Kuerzer uebersetzen oder laenger stehen lassen")
        elif cps > 18:
            warn.append(f"{t}: {cps:.0f} Zeichen/s ist knapp")
        if src["style"]["captions"] == "block" and len(wrap(src["style"], x["text"])) > 5:
            err.append(f"{t}: mehr als 5 Zeilen, aufteilen")
    silent = [w for w in cw if not any(x["start"] - .3 <= (w["s"] + w["e"]) / 2 <= x["end"] + .3 for x in subs)]
    if len(silent) > .1 * len(cw):
        err.append(f"{len(silent)} von {len(cw)} gesprochenen Woertern ohne Untertitel, ab {silent[0]['s']:.1f} s")
    return err, warn


def validate(proj, src, words, clips):
    problems = 0
    card = src["style"]["hook_card"]
    known = src["language"] in ("de", "en")
    for i, c in enumerate(clips):
        err, warn = [], []
        name = c.get("slug", f"Clip {i + 1}")
        missing = [k for k in ("slug", "start", "end", "why", "scores", "post") + (("hook",) if card else ())
                   if k not in c]
        if missing:
            print(f"\n✗ {name}: Felder fehlen: {', '.join(missing)}")
            problems += 1
            continue
        if not re.fullmatch(r"[a-z0-9-]+", c["slug"]):
            err.append("slug nur aus a-z, 0-9 und Bindestrich")
        cw = clip_words(words, c)
        if not cw:
            print(f"\n✗ {name}: zwischen {c['start']} und {c['end']} wird nicht gesprochen")
            problems += 1
            continue
        length = c["end"] - c["start"] - sum(b - a for a, b in c.get("cuts", []))
        if not MIN_LEN <= length <= MAX_LEN:
            err.append(f"Laenge {length:.0f} s, erlaubt sind {MIN_LEN}-{MAX_LEN} s")
        first = re.sub(r"\W", "", cw[0]["w"].lower())
        if first in WEAK_OPENERS:
            err.append(f"beginnt mit \"{cw[0]['w']}\": spaeter starten oder das Wort ueber cuts entfernen")
        pause = min((w["s"] for w in words if w["s"] > cw[-1]["s"]), default=1e9) - cw[-1]["e"]
        if not ends_sentence(cw[-1]["w"]) and pause < .8:
            (err if known else warn).append(f"endet mitten im Satz (\"... {' '.join(w['w'] for w in cw[-4:])}\")")
        text = " ".join(w["w"] for w in cw)
        if m := OUTSIDE_REFS.search(text):
            warn.append(f"Verweis nach aussen: \"{m.group(0)}\" (ueber cuts entfernen?)")
        for have, new in zip((err, warn), check_subtitles(src, c, cw)):
            have += new
        if card and len(c["hook"].split()) > 7:
            err.append(f"Hook-Karte hat {len(c['hook'].split())} Woerter, hoechstens 7")
        sc = c["scores"]
        if set(sc) != set(SCORE_KEYS) or any(v not in (0, 1, 2) for v in sc.values()):
            err.append(f"scores braucht genau {SCORE_KEYS} mit 0, 1 oder 2")
        elif sum(sc.values()) < MIN_SCORE:
            err.append(f"Score {sum(sc.values())}/10, unter {MIN_SCORE} fliegt der Clip raus")
        if miss := [k for k in ("title", "caption", "hashtags") if k not in c["post"]]:
            err.append(f"post: {', '.join(miss)} fehlt")
        for g in c.get("graphics", []):
            if not (proj / g["file"]).is_file():
                err.append(f"Grafik fehlt: {g['file']}")
        for o in clips[:i]:
            if "start" in o and "end" in o:
                ov = min(c["end"], o["end"]) - max(c["start"], o["start"])
                if ov > .3 * (c["end"] - c["start"]):
                    err.append(f"ueberschneidet sich {ov:.0f} s mit {o['slug']}")
        s = [w["w"] for w in cw]
        print(f"\n{'✗' if err else '✓'} {name} · {ts(c['start'])} · {length:.0f} s"
              f"\n    erste Worte:  {' '.join(s[:14])}\n    letzte Worte: {' '.join(s[-12:])}")
        for e in err:
            print("    FEHLER:", e)
        for w in warn:
            print("    Hinweis:", w)
        problems += bool(err)
    if len({c.get("slug") for c in clips}) != len(clips):
        print("\n✗ slugs sind nicht eindeutig")
        problems += 1
    return problems


def cmd_check(a):
    proj, src, words, plan = load(a.project)
    n = validate(proj, src, words, plan["clips"])
    print(f"\n{len(plan['clips'])} Clips, {n} mit Fehlern.")
    sys.exit(1 if n else 0)


# ---------------------------------------------------------------- 5 Schnitt

def speech_pieces(wav, c, words, style):
    """Behaltene Abschnitte [a, b] in Quellzeit. Gekuerzt wird nur, wo der Ton wirklich leise ist."""
    import numpy as np, wave
    cw = clip_words(words, c)
    prev = max((w["e"] for w in words if w["e"] <= cw[0]["s"] + .01), default=0)
    nxt = min((w["s"] for w in words if w["s"] >= cw[-1]["e"] - .01 and w is not cw[-1]), default=1e9)
    start = max(cw[0]["s"] - .12, min(prev, cw[0]["s"]))
    end = min(cw[-1]["e"] + style.get("nachlauf", .30), max(nxt - .02, cw[-1]["e"]))
    with wave.open(str(wav)) as f:
        end = min(end, f.getnframes() / 16000)
        f.setpos(int(start * 16000))
        x = np.frombuffer(f.readframes(int((end - start) * 16000)), np.int16).astype(np.float32)
    hop = 320
    x = x[:len(x) // hop * hop].reshape(-1, hop)
    db = 20 * np.log10(np.sqrt((x ** 2).mean(1)) + 1)
    lo, hi = np.percentile(db, 10), np.percentile(db, 95)
    quiet = db < lo + .25 * (hi - lo)
    cuts, i = [list(x) for x in c.get("cuts", [])], 0
    while i < len(quiet):
        if not quiet[i]:
            i += 1
            continue
        j = i
        while j < len(quiet) and quiet[j]:
            j += 1
        if (j - i) * .02 >= style["pause_ab"] and i > 0:
            keep = style["pause_rest"] / 2
            cuts.append([start + i * .02 + keep, start + j * .02 - keep])
        i = j
    pieces, t = [], start
    for a, b in sorted(cuts):
        if a - t >= .2:
            pieces.append([t, a])
        t = max(t, b)
    if end - t >= .2:
        pieces.append([t, end])
    return pieces


def analyse(src, a, b):
    """Harte Schnitte und Gesichter zwischen a und b."""
    os.environ.setdefault("OPENCV_LOG_LEVEL", "ERROR")
    import cv2, numpy as np
    sw, sh = src["width"], src["height"]
    w = 640 if sw >= sh else 360
    h = round(w * sh / sw / 2) * 2
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{a:.3f}", "-t", f"{b - a:.3f}", "-i", src["path"],
                          "-vf", f"fps={FPS},scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                         stdout=subprocess.PIPE)
    det = cv2.FaceDetectorYN.create(str(FACE_MODEL), "", (w, h), .7)
    cuts, faces, prev, n = [], [], None, 0
    while len(buf := p.stdout.read(w * h * 3)) == w * h * 3:
        fr = np.frombuffer(buf, np.uint8).reshape(h, w, 3)
        g = fr[::8, ::8].astype(np.int16)
        if prev is not None and np.abs(g - prev).mean() > 22:
            cuts.append(a + n / FPS)
        prev = g
        if n % 6 == 0:
            _, f = det.detect(fr)
            faces.append((a + n / FPS, [((q[0] + q[2] / 2) / w, (q[1] + q[3] / 2) / h, q[3] / h)
                                        for q in (f if f is not None else [])]))
        n += 1
    p.wait()
    return cuts, faces


def shot_layout(src, faces, forced):
    """Layout einer Einstellung und die Gesichter, denen es folgt."""
    import numpy as np
    crop_w = min(1, src["height"] * 9 / 16 / src["width"])
    tracks = []
    for t, fs in faces:
        for f in sorted(fs, key=lambda f: -f[2]):
            if f[2] < .05:
                continue
            tr = min((k for k in tracks if k[-1][0] < t), default=None,
                     key=lambda k: abs(k[-1][1][0] - f[0]) + abs(k[-1][1][1] - f[1]))
            if tr and abs(tr[-1][1][0] - f[0]) < .12 and abs(tr[-1][1][1] - f[1]) < .2:
                tr.append((t, f))
            else:
                tracks.append([(t, f)])
    tracks = [k for k in tracks if len(k) >= max(1, .4 * len(faces))]
    tracks.sort(key=lambda k: -np.median([f[2] for _, f in k]))
    if tracks:
        big = np.median([f[2] for _, f in tracks[0]])
        tracks = [k for k in tracks if np.median([f[2] for _, f in k]) > .55 * big]
    if forced and forced != "auto":
        if forced != "fit" and not tracks:
            return "fit", []
        if forced == "split" and len(tracks) < 2:
            return "face", tracks[:1]
        return forced, tracks
    if not tracks:
        return ("face" if crop_w > .95 else "fit"), []
    if len(tracks) >= 2:
        x = [np.median([f[0] for _, f in k]) for k in tracks[:2]]
        if abs(x[0] - x[1]) > crop_w * .75:
            return "split", sorted(tracks[:2], key=lambda k: np.median([f[0] for _, f in k]))
    return "face", tracks[:1]


def panels(src, p):
    """Gesichtsfelder eines Stuecks: (Spur, y in der Ausgabe, Hoehe, Zoom, Zielhoehe des Gesichts)."""
    tr, z = p["tracks"], p["zoom"]
    if not tr:
        return []
    if p["layout"] == "face":
        return [(tr[0], 0, H, z, src["style"]["face_y"])]
    if p["layout"] == "split":
        return [(k, i * H // 2, H // 2, 1.0, .40) for i, k in enumerate(tr[:2])]
    if p["layout"] == "stack":
        return [(tr[0], fit_height(src), H - fit_height(src), 1.0, .40)]
    return []


def fit_height(src):
    return min(H, round(W * src["height"] / src["width"] / 2) * 2)


def crop_box(src, track, out_w, out_h, zoom, face_y):
    """Breite, Hoehe und y des Ausschnitts. Kleine Gesichter werden herangeholt."""
    import numpy as np
    sw, sh = src["width"], src["height"]
    base = min(sh, sw * out_h / out_w)
    if track:
        face = np.median([f[2] for _, f in track]) * sh / base
        want, most = (src["style"]["face_size"], src["style"]["max_zoom"]) if out_h == H else (.15 * H / out_h, 2.2)
        zoom *= float(np.clip(want / face, 1, most))
    ch = base / zoom
    cw, ch = int(ch * out_w / out_h // 2 * 2), int(ch // 2 * 2)
    y = (sh - ch) // 2
    if track:
        y = int(np.clip(np.median([f[1] for _, f in track]) * sh - ch * face_y, 0, sh - ch))
    return cw, ch, y


def hook_y(src, pieces, until, card_h):
    """Hoechste Position, an der die Hook-Karte Gesichter und Untertitel am wenigsten verdeckt."""
    import numpy as np
    busy, t = [], 0
    for p in pieces:
        if t >= until:
            break
        t += p["d"]
        cap = caption_y(src, p)
        busy.append((cap - 70, cap + 70))
        for tr, top, ph, z, fy in panels(src, p):
            _, ch, y = crop_box(src, tr, W, ph, z, fy)
            c = top + (np.median([f[1] for _, f in tr]) * src["height"] - y) / ch * ph
            half = np.median([f[2] for _, f in tr]) * src["height"] / ch * ph / 2
            busy.append((c - half * 1.3, c + half * 1.1))
    # min nimmt bei Gleichstand die hoechste Position
    return min(range(HOOK_Y, 1500 - card_h, 10),
               key=lambda y: sum(max(0, min(b, y + card_h) - max(a, y)) for a, b in busy))


def caption_y(src, p):
    return {"split": H // 2, "stack": fit_height(src)}.get(p["layout"], src["style"]["y"])


def crop_expr(src, track, a, b, out_w, out_h, zoom, face_y):
    """crop-Filter, der dem Gesicht ruhig folgt."""
    import numpy as np
    sw = src["width"]
    cw, ch, y = crop_box(src, track, out_w, out_h, zoom, face_y)
    if not track:
        return f"crop={cw}:{ch}"
    tt = np.array([t for t, _ in track])
    xs = np.array([f[0] for _, f in track]) * sw - cw / 2
    k = 9
    if len(xs) >= k:
        pad = np.pad(xs, k // 2, mode="edge")
        xs = np.array([np.median(pad[i:i + k]) for i in range(len(xs))])
        pad = np.pad(xs, k // 2, mode="edge")
        xs = np.array([pad[i:i + k].mean() for i in range(len(xs))])
    if np.ptp(xs) < cw * (.25 if src["style"].get("ruhige_kamera") else .10):      # Kopfwackeln: Kamera steht
        return f"crop={cw}:{ch}:{int(np.clip(np.median(xs), 0, sw - cw))}:{y}"
    kt = np.linspace(a, b, max(2, min(40, int((b - a) / .4) + 1)))
    kx = np.clip(np.interp(kt, tt, xs), 0, sw - cw)
    kt -= a
    e = f"{kx[-1]:.0f}"
    for i in range(len(kt) - 2, -1, -1):
        s = (kx[i + 1] - kx[i]) / max(kt[i + 1] - kt[i], 1e-3)
        e = f"if(lt(t,{kt[i + 1]:.2f}),{kx[i]:.1f}+{s:.2f}*(t-{kt[i]:.2f}),{e})"
    return f"crop={cw}:{ch}:x='{e}':y={y}"


def plan_shots(src, c, pieces):
    """Zerlegt die Abschnitte an harten Bildschnitten und gibt jedem Stueck ein Layout."""
    a, b = pieces[0][0], pieces[-1][1]
    cuts, faces = analyse(src, a, b)
    ranges = c.get("layouts", [])
    marks = sorted({a, b, *cuts, *[t for r in ranges for t in r[:2] if a < t < b]})
    marks = [m for i, m in enumerate(marks) if i == 0 or m - marks[i - 1] > .1 or m == b]
    shots = []
    for s, e in zip(marks, marks[1:]):
        forced = next((r[2] for r in ranges if r[0] <= (s + e) / 2 <= r[1]), c.get("layout", src["style"]["layout"]))
        lay, tr = shot_layout(src, [f for f in faces if s <= f[0] < e], forced)
        shots.append((s, e, lay, tr))
    out, punch = [], False
    for n, (pa, pb) in enumerate(pieces):
        for s, e, lay, tr in shots:
            x, y = max(pa, s), min(pb, e)
            # Reste einer anderen Einstellung im stillen Rand eines Abschnitts wuerden nur aufblitzen
            if y - x < 1.5 / FPS or (y - x < .15 and pb - pa > .5 and (x == pa or y == pb)):
                continue
            # Nach einem Sprungschnitt in derselben Einstellung leicht heranzoomen, das kaschiert ihn.
            same = out and out[-1]["shot"] == s
            if not same:
                punch = False
            elif out[-1]["d"] >= 1 and src["style"]["zoom_cuts"]:
                punch = not punch
            d = max(1, round((y - x) * FPS)) / FPS
            out.append({"a": x, "d": d, "layout": lay, "tracks": tr, "zoom": 1.1 if punch else 1.0, "shot": s})
    return out


def piece_filter(src, p, i):
    a, b = p["a"], p["a"] + p["d"]
    head = f"[{i}:v]fps={FPS},"
    tail = f"setsar=1,format=yuv420p,trim=duration={p['d']:.4f},setpts=PTS-STARTPTS[v{i}]"
    crops = [f"{crop_expr(src, tr, a, b, W, ph, z, fy)},scale={W}:{ph}:flags=lanczos"
             for tr, _, ph, z, fy in panels(src, p)]
    if p["layout"] == "face":
        return f"{head}{crops[0] if crops else crop_expr(src, None, a, b, W, H, p['zoom'], 0) + f',scale={W}:{H}'},{tail}"
    fh = fit_height(src)
    if p["layout"] == "split":
        upper, lower = crops
    elif p["layout"] == "stack":    # oben das ganze Bild (Folie, Screen), darunter das Gesicht
        upper, lower = f"scale={W}:{fh}:flags=lanczos", crops[0]
    else:
        return (f"{head}split[l{i}][r{i}];[l{i}]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
                f"boxblur=40:2,eq=brightness=-0.12[lo{i}];[r{i}]scale={W}:{fh}:flags=lanczos[ro{i}];"
                f"[lo{i}][ro{i}]overlay=0:(H-h)*{src['style']['fit_y']},{tail}")
    return f"{head}split[l{i}][r{i}];[l{i}]{upper}[lo{i}];[r{i}]{lower}[ro{i}];[lo{i}][ro{i}]vstack,{tail}"


# ---------------------------------------------------------------- 6 Untertitel, Hook

def timed_words(words, c, pieces):
    """Woerter in Ausgabezeit, mit den Korrekturen aus replace."""
    rep, out = c.get("replace", {}), []
    for w in clip_words(words, c):
        t, res = 0, None
        for p in pieces:
            pa, pb = p["a"], p["a"] + p["d"]
            s, e = max(w["s"], pa), min(w["e"], pb)
            if e > s and (res is None or e - s > res[1] - res[0]):
                res = (t + s - pa, t + e - pa)
            t += p["d"]
        if res is None:
            continue
        core = w["w"].strip(".,!?:;\"„“»«")
        txt = w["w"].replace(core, rep[core]) if core in rep else w["w"]
        if txt.strip():
            out.append({"w": txt, "s": res[0], "e": res[1]})
    return out


def chunks(tw):
    out, cur = [], []
    for i, w in enumerate(tw):
        cur.append(w)
        nxt = tw[i + 1] if i + 1 < len(tw) else None
        if (not nxt or len(cur) == 3 or re.search(r"[.?!,:;]$", w["w"]) or nxt["s"] - w["e"] > .5
                or sum(len(x["w"]) + 1 for x in cur) + len(nxt["w"]) > 18):
            out.append(cur)
            cur = []
    return out


def ass_time(t):
    cs = max(0, round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02}:{cs // 100 % 60:02}.{cs % 100:02}"


def ass_color(hexrgb):
    r, g, b = hexrgb.lstrip("#")[0:2], hexrgb.lstrip("#")[2:4], hexrgb.lstrip("#")[4:6]
    return f"&H{b}{g}{r}&"


def out_time(t, pieces):
    """Quellzeit -> Zeit im Clip. In herausgeschnittenen Stellen zaehlt die naechste behaltene."""
    pos = 0
    for p in pieces:
        if t < p["a"]:
            return pos
        if t <= p["a"] + p["d"]:
            return pos + t - p["a"]
        pos += p["d"]
    return pos


def subtitle_blocks(c, tw, pieces):
    """Ganze Saetze: aus subtitles (Uebersetzung) oder aus dem Transkript zusammengefasst."""
    if c.get("subtitles"):
        return [(out_time(x["start"], pieces), out_time(x["end"], pieces), x["text"]) for x in c["subtitles"]]
    out, cur = [], []
    for i, w in enumerate(tw):
        cur.append(w)
        n = sum(len(x["w"]) + 1 for x in cur)
        nxt = tw[i + 1] if i + 1 < len(tw) else None
        if (not nxt or ends_sentence(w["w"]) and n > 15 or nxt["s"] - w["e"] > 1
                or n > 45 and re.search(r"[,;:]$", w["w"]) or n > 95):
            text = " ".join(x["w"] for x in cur)
            if out and len(text) < 25 and cur[0]["s"] - out[-1][1] < .6 and len(out[-1][2] + text) < 115:
                out[-1] = (out[-1][0], cur[-1]["e"], f"{out[-1][2]} {text}")     # keine Einzelbrocken
            else:
                out.append((cur[0]["s"], cur[-1]["e"], text))
            cur = []
    return out


def spread_words(blocks):
    """Uebersetzungen haben keine Wortzeiten: nach Wortlaenge ueber die Einblendung verteilen."""
    out = []
    for a, b, text in blocks:
        ws = text.split()
        t, unit = a, (b - a) * .9 / sum(len(w) + 1 for w in ws)
        for w in ws:
            out.append({"w": w, "s": t, "e": t + unit * len(w)})
            t += unit * (len(w) + 1)
    return out


def wrap(style, text, width=SAFE_W):
    """Umbruch in moeglichst gleich lange Zeilen."""
    f = style_font(style, style["size"])

    def fill(limit):
        lines = [[]]
        for w in text.split():
            if lines[-1] and f.getlength(" ".join(lines[-1] + [w])) > limit:
                lines.append([])
            lines[-1].append(w)
        return [" ".join(l) for l in lines]
    best = fill(width)
    for limit in range(width, 200, -10):
        t = fill(limit)
        if len(t) > len(best) or max(f.getlength(l) for l in t) > width:
            break
        best = t
    return best


def ass_text(s):
    return s.replace("\\", "").replace("{", "(").replace("}", ")")


def caps_wort(src, tw, pieces, accent, total):
    st = src["style"]
    font, pos, t = style_font(st, 100), [], 0
    for p in pieces:
        t += p["d"]
        pos.append((t, caption_y(src, p)))
    groups, lines, subs = chunks(tw), [], []
    for i, g in enumerate(groups):
        end = min(g[-1]["e"] + .35, groups[i + 1][0]["s"] if i + 1 < len(groups) else total)
        raw = [re.sub(r"[.,:;{}\\\"„“»«]+", "", x["w"]).upper() for x in g]
        size = round(min(st["size"], 100 * SAFE_W / max(font.getlength(" ".join(raw)), 1)) * ass_scale(st))
        y = next((cy for e, cy in pos if g[0]["s"] < e), st["y"])
        for k, x in enumerate(g):
            s = x["s"]
            e = g[k + 1]["s"] if k + 1 < len(g) else end
            if e - s < .01:
                continue
            txt = " ".join(f"{{\\c{ass_color(accent)}}}{r}{{\\c&HFFFFFF&}}" if j == k else r
                           for j, r in enumerate(raw))
            pop = "\\fscx92\\fscy92\\t(0,80,\\fscx100\\fscy100)" if k == 0 else ""
            lines.append((s, e, f"{{\\an5\\pos({W // 2},{y})\\fs{size}{pop}}}{txt}"))
        subs.append((g[0]["s"], end, " ".join(x["w"] for x in g)))
    return lines, subs


def caps_block(src, blocks, total):
    """Ganze Saetze, unten verankert, mit weichem Leuchtrand."""
    st = src["style"]
    fs = round(st["size"] * ass_scale(st))
    lines, subs = [], []
    for i, (a, b, text) in enumerate(blocks):
        nxt = blocks[i + 1][0] if i + 1 < len(blocks) else total
        b = nxt if nxt - b < 1.5 else b + .4
        rows = wrap(st, text)
        for k, row in enumerate(rows):
            y = st["y"] - (len(rows) - 1 - k) * st["zeilenabstand"]
            tag = f"\\an5\\pos({W // 2},{y})\\fs{fs}\\fad({0 if a < .1 else 150},{0 if b > total - .1 else 120})"
            if st.get("leuchten"):
                lines.append((a, b, f"{{{tag}\\bord3\\blur11\\3c&HFFFFFF&\\3a&H70&\\1a&HFF&\\shad0}}{ass_text(row)}"))
            lines.append((a, b, f"{{{tag}\\bord0.5\\blur0.4\\3c&HFFFFFF&\\shad0}}{ass_text(row)}"))
        subs.append((a, b, text))
    return lines, subs


def caps_aufbau(src, tw, total):
    """Eine Zeile, deren Woerter einzeln einblenden."""
    st = src["style"]
    f = style_font(st, st["size"])
    fs = round(st["size"] * ass_scale(st))
    groups, cur = [], []
    for i, w in enumerate(tw):
        cur.append(w)
        nxt = tw[i + 1] if i + 1 < len(tw) else None
        if (not nxt or re.search(r"[.?!,:;]$", w["w"]) or nxt["s"] - w["e"] > .7
                or f.getlength(" ".join(x["w"] for x in cur + [nxt])) > SAFE_W * .85):
            groups.append(cur)
            cur = []
    lines, subs = [], []
    for i, g in enumerate(groups):
        a = g[0]["s"]
        b = min(g[-1]["e"] + .6, groups[i + 1][0]["s"] if i + 1 < len(groups) else total)
        txt = ""
        for x in g:
            t = int((x["s"] - a) * 1000)
            txt += (f"{{\\alpha&HFF&\\t({t},{t + 220},\\alpha&H00&)}}"
                    f"{ass_text(re.sub(r'[.,:;]+$', '', x['w']))} ")
        lines.append((a, b, f"{{\\an5\\pos({W // 2},{st['y']})\\fs{fs}\\bord2\\blur4\\shad0\\fad(0,100)}}{txt.strip()}"))
        subs.append((a, b, " ".join(x["w"] for x in g)))
    return lines, subs


def write_captions(src, words, c, pieces, accent, ass, srt):
    st, total = src["style"], sum(p["d"] for p in pieces)
    tw = timed_words(words, c, pieces)
    blocks = subtitle_blocks(c, tw, pieces)
    if st["captions"] == "block":
        lines, subs = caps_block(src, blocks, total)
    else:
        if c.get("subtitles"):
            tw = spread_words(blocks)
        lines, subs = caps_aufbau(src, tw, total) if st["captions"] == "aufbau" else \
            caps_wort(src, tw, pieces, accent, total)
    ass.write_text(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: C,{st['font_name']},{st['size']},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,{-int(st.get('fett', 0))},{-int(st.get('kursiv', 0))},0,0,100,100,0,0,1,7,3,5,40,40,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
""" + "\n".join(f"Dialogue: {n},{ass_time(a)},{ass_time(b)},C,,0,0,0,,{x}" for n, (a, b, x) in enumerate(lines))
                   + "\n", encoding="utf-8")
    clock = lambda t: f"{ts(t)},{int(t % 1 * 1000):03}"
    srt.write_text("\n".join(f"{i}\n{clock(a)} --> {clock(b)}\n{x}\n" for i, (a, b, x) in enumerate(subs, 1)),
                   encoding="utf-8")


def write_review(words, c, path):
    """Original und Uebersetzung nebeneinander, zum Gegenlesen vor dem Posten."""
    cw, out = clip_words(words, c), []
    for x in c["subtitles"]:
        orig = " ".join(w["w"] for w in cw if x["start"] <= (w["s"] + w["e"]) / 2 < x["end"])
        out.append(f"[{ts(x['start'])}]\n  Original (Whisper): {orig}\n  Untertitel:         {x['text']}\n")
    path.write_text("\n".join(out), encoding="utf-8")


def frame_overlay(style, speaker, out):
    """Verlauf ins Schwarze und Name des Sprechers mit Mikro."""
    from PIL import Image, ImageDraw, ImageFilter
    import numpy as np
    a, b = style.get("verlauf", (1, 2))
    t = np.clip((np.arange(H) / H - a) / (b - a), 0, 1)
    alpha = np.repeat((255 * t * t * (3 - 2 * t)).astype(np.uint8)[:, None], W, 1)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    im.putalpha(Image.fromarray(alpha))
    if speaker and "name_y" in style:
        s, y = style["name_size"], style["name_y"]
        while s > 24 and style_font(style, s).getlength(speaker) > SAFE_W - 60:
            s -= 1
        f = style_font(style, s)
        txt = Image.new("RGBA", (W, H), (255, 255, 255, 0))
        d = ImageDraw.Draw(txt)
        x = (W - f.getlength(speaker) - s * .85) / 2
        k, cx, white = s / 45, x + s * .3, (255, 255, 255, 255)
        d.rounded_rectangle((cx - 8 * k, y - 21 * k, cx + 8 * k, y + 6 * k), 8 * k, fill=white)
        d.arc((cx - 14 * k, y - 14 * k, cx + 14 * k, y + 13 * k), 0, 180, fill=white, width=round(4 * k))
        d.line((cx, y + 12 * k, cx, y + 20 * k), fill=white, width=round(4 * k))
        d.line((cx - 8 * k, y + 20 * k, cx + 8 * k, y + 20 * k), fill=white, width=round(4 * k))
        d.text((x + s * .85, y), speaker, font=f, fill=white, anchor="lm")
        glow = txt.filter(ImageFilter.GaussianBlur(10))
        glow.putalpha(glow.getchannel("A").point(lambda v: int(v * .75)))
        white_glow = Image.new("RGBA", (W, H), (255, 255, 255, 0))
        white_glow.putalpha(glow.getchannel("A"))
        im = Image.alpha_composite(Image.alpha_composite(im, white_glow), txt)
    im.save(out)


def hook_card(text, accent, out):
    """Hook als Karte. *Wort* wird farbig hinterlegt."""
    from PIL import Image, ImageDraw, ImageFont
    toks = [(w.replace("*", ""), "*" in w) for w in text.split()]
    for size in range(84, 40, -4):
        f = ImageFont.truetype(str(FONT_FILE), size)
        sp, lines, cur, cw = f.getlength(" "), [], [], 0
        for w, em in toks:
            ww = f.getlength(w)
            if cur and cw + sp + ww > SAFE_W - 90:
                lines.append(cur)
                cur, cw = [], 0
            cw += ww + (sp if cur else 0)
            cur.append((w, em, ww))
        lines.append(cur)
        width = max(sum(x[2] for x in l) + sp * (len(l) - 1) for l in lines)
        if len(lines) <= 3 and width <= SAFE_W - 90:
            break
    lh = int(size * 1.3)
    im = Image.new("RGBA", (int(width) + 90, lh * len(lines) + 60), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, im.width - 1, im.height - 1), 34, fill=(255, 255, 255, 255))
    for n, l in enumerate(lines):
        x = (im.width - sum(q[2] for q in l) - sp * (len(l) - 1)) / 2
        yc = 30 + lh * n + lh / 2
        for w, em, ww in l:
            if em:
                d.rounded_rectangle((x - 10, yc - lh * .46, x + ww + 10, yc + lh * .46), 14, fill=accent)
            d.text((x, yc), w, font=f, fill=(12, 12, 12, 255), anchor="lm")
            x += ww + sp
    im.save(out)
    return im.height


# ---------------------------------------------------------------- 5-8 Rendern

def render_clip(proj, src, words, plan, c, draft):
    work = (proj / "work" / c["slug"]).resolve()
    out = (proj / "output").resolve()
    work.mkdir(parents=True, exist_ok=True)
    out.mkdir(exist_ok=True)
    accent = plan.get("accent", "#FFE600")
    st = src["style"]
    pieces = plan_shots(src, c, speech_pieces(proj / "work" / "audio.wav", c, words, st))
    total = sum(p["d"] for p in pieces)
    write_captions(src, words, c, pieces, accent, work / "captions.ass", out / f"{c['slug']}.srt")
    if c.get("subtitles"):
        write_review(words, c, out / f"{c['slug']}-gegenlesen.txt")
    shutil.copy(SKILL / "assets" / "fonts" / st["font"], work)

    ins, flt = [], []
    for i, p in enumerate(pieces):
        ins += ["-ss", f"{p['a']:.3f}", "-t", f"{p['d'] + .1:.3f}", "-i", src["path"]]
        flt.append(piece_filter(src, p, i))
        flt.append(f"[{i}:a:0]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration={p['d']:.4f},"
                   f"asetpts=PTS-STARTPTS,afade=t=in:d=0.01,afade=t=out:st={max(0, p['d'] - .01):.4f}:d=0.01[a{i}]")
    n = len(pieces)
    flt.append("".join(f"[v{i}][a{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=1[vc][ac]")
    # 8 Ton, erster Durchgang: nur messen
    ln = "highpass=f=70,loudnorm=I=-14:TP=-1.5:LRA=11"
    af = [f for f in flt if ":a:0]" in f] + ["".join(f"[a{i}]" for i in range(n)) + f"concat=n={n}:v=0:a=1,{ln}:print_format=json[o]"]
    m = run(["ffmpeg", "-hide_banner", "-nostats", *ins, "-filter_complex", ";".join(af), "-map", "[o]", "-f", "null", "-"])
    ms = json.loads(m.stderr[m.stderr.rindex("{"):m.stderr.rindex("}") + 1])

    # 6+7 Verlauf, Grafiken, Untertitel, Hook-Karte
    cur, idx = "vc", n
    if "verlauf" in st or "name_y" in st:
        frame_overlay(st, c.get("speaker", plan.get("speaker", "")), work / "overlay.png")
        ins += ["-i", "overlay.png"]
        flt.append(f"[{cur}][{idx}:v]overlay=0:0[vg]")
        cur, idx = "vg", idx + 1
    for k, g in enumerate(c.get("graphics", [])):
        at = float(g["at"])
        ins += ["-i", (proj / g["file"]).resolve()]
        flt.append(f"[{idx}:v]fps={FPS},format=yuva444p,setpts=PTS-STARTPTS+{at}/TB[g{k}]")
        flt.append(f"[{cur}][g{k}]overlay={g.get('x', 0)}:{g.get('y', 0)}:eof_action=pass[o{k}]")
        cur, idx = f"o{k}", idx + 1
    flt.append(f"[{cur}]ass=captions.ass:fontsdir=.[cp]")
    cur = "cp"
    if st["hook_card"]:
        hook_len = min(float(c.get("hook_seconds", 3.5)), total)
        card_h = hook_card(c["hook"], accent, work / "hook.png")
        ins += ["-loop", "1", "-t", f"{hook_len:.2f}", "-i", "hook.png"]
        flt.append(f"[{idx}:v]fps={FPS},format=rgba,fade=t=out:st={hook_len - .25:.2f}:d=0.25:alpha=1[hk]")
        flt.append(f"[{cur}][hk]overlay=(W-w)/2:{hook_y(src, pieces, hook_len, card_h)}:eof_action=pass[ch]")
        cur = "ch"
    fades = ""
    if st.get("aufblende"):
        fades += f"fade=t=in:d={st['aufblende']},"
    if st.get("abblende"):
        spoken = out_time(clip_words(words, c)[-1]["e"], pieces)
        d = min(st["abblende"], max(.3, total - spoken))
        fades += f"fade=t=out:st={total - d:.3f}:d={d:.3f},"
    flt.append(f"[{cur}]{fades}format=yuv420p[vo]")
    flt.append(f"[ac]{ln}:linear=true:measured_I={ms['input_i']}:measured_TP={ms['input_tp']}:"
               f"measured_LRA={ms['input_lra']}:measured_thresh={ms['input_thresh']}:offset={ms['target_offset']},"
               f"aresample=48000[ao]")
    (work / "filter.txt").write_text(";\n".join(flt))
    mp4 = out / f"{c['slug']}.mp4"
    run(["ffmpeg", "-y", "-v", "error", *ins, "-filter_complex", ";".join(flt), "-map", "[vo]", "-map", "[ao]",
         "-c:v", "libx264", "-preset", "ultrafast" if draft else "medium", "-crf", "28" if draft else "19",
         "-r", FPS, "-c:a", "aac", "-b:a", "192k", "-t", f"{total:.3f}", "-movflags", "+faststart", mp4], cwd=work)
    (work / "pieces.json").write_text(json.dumps(
        {"total": total, "pieces": [{k: p[k] for k in ("a", "d", "layout", "zoom")} for p in pieces]}))
    post = c["post"]
    (out / f"{c['slug']}.txt").write_text(
        f"{post['title']}\n\n{post['caption']}\n\n{' '.join('#' + h.lstrip('#') for h in post['hashtags'])}\n",
        encoding="utf-8")
    lays = {}
    for p in pieces:
        lays[p["layout"]] = lays.get(p["layout"], 0) + p["d"]
    print(f"✓ {mp4.name} · {total:.0f} s · {n} Stuecke · "
          + ", ".join(f"{k} {v:.0f}s" for k, v in lays.items()), flush=True)


def pick(plan, only):
    if not only:
        return plan["clips"]
    want = only.split(",")
    if bad := set(want) - {c["slug"] for c in plan["clips"]}:
        die(f"Unbekannte Clips: {', '.join(bad)}")
    return [c for c in plan["clips"] if c["slug"] in want]


def cmd_render(a):
    proj, src, words, plan = load(a.project)
    if not Path(src["path"]).is_file():
        die(f"Quellvideo ist nicht mehr da: {src['path']}")
    if validate(proj, src, words, plan["clips"]):
        die("Plan hat Fehler, siehe oben. Erst beheben, dann rendern.")
    clips = pick(plan, a.only)
    print(f"\nRendere {len(clips)} Clips ...", flush=True)
    with ThreadPoolExecutor(2 if (os.cpu_count() or 1) >= 4 else 1) as ex:
        list(ex.map(lambda c: render_clip(proj, src, words, plan, c, a.draft), clips))
    qc(proj, clips)


# ---------------------------------------------------------------- Endkontrolle

def qc(proj, clips):
    from PIL import Image
    bad = 0

    def one(c):
        f = proj / "output" / f"{c['slug']}.mp4"
        if not f.is_file():
            return c["slug"], ["Datei fehlt"], ""
        want = json.loads((proj / "work" / c["slug"] / "pieces.json").read_text())["total"]
        i, err = ffprobe(f), []
        if (i["width"], i["height"]) != (W, H):
            err.append(f"Format {i['width']}x{i['height']}")
        if abs(i["duration"] - want) > .15:
            err.append(f"Dauer {i['duration']:.2f} statt {want:.2f} s")
        log = run(["ffmpeg", "-hide_banner", "-nostats", "-i", f, "-vf", "blackdetect=d=0.3:pix_th=0.05",
                   "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr
        lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1])
        peak = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", log)[-1])
        if abs(lufs + 14) > 1.5:
            err.append(f"Lautheit {lufs} LUFS statt -14")
        if peak > -.9:
            err.append(f"Spitze {peak} dB")
        # Auf- und Abblende sind gewollt, Schwarz mitten im Clip nicht
        if any(float(x) > .05 and float(y) < want - .2
               for x, y in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", log)):
            err.append("schwarze Bilder")
        d, ims = i["duration"], []
        for k, t in enumerate([0, 1.5, d * .3, d * .5, d * .75, d - .15]):
            j = proj / "work" / c["slug"] / f"qc{k}.jpg"
            run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t:.2f}", "-i", f, "-frames:v", "1", "-vf", "scale=270:-2", j])
            ims.append(Image.open(j).convert("RGB"))
        sh = Image.new("RGB", (270 * 6, 480))
        for k, im in enumerate(ims):
            sh.paste(im, (270 * k, 0))
        sh.save(proj / "work" / c["slug"] / "sheet.jpg", quality=88)
        return c["slug"], err, f"{d:.1f} s · {lufs} LUFS · {peak} dB"
    print("\nEndkontrolle")
    with ThreadPoolExecutor(2) as ex:
        for slug, err, info in ex.map(one, clips):
            bad += bool(err)
            print(f"{'✗' if err else '✓'} {slug} · {info} {'· '.join(err)}\n    {proj}/work/{slug}/sheet.jpg")
    if bad:
        die(f"{bad} Clips haben Maengel.")


def cmd_qc(a):
    proj, _, _, plan = load(a.project)
    qc(proj, pick(plan, a.only))


# ---------------------------------------------------------------- Vorlage vermessen

def cmd_vorlage(a):
    """Zahlen und Bilder, aus denen ein neuer Stil in styles/ entsteht."""
    import numpy as np
    f = Path(a.source).expanduser()
    if not f.is_file():
        die(f"Datei nicht gefunden: {f}")
    i = ffprobe(f)
    out = Path("clips/_vorlagen") / slugify(f.stem)
    out.mkdir(parents=True, exist_ok=True)
    f, d = f.resolve(), i["duration"]
    cuts, faces = analyse(dict(i, path=str(f)), 0, d)
    big = [max(x, key=lambda q: q[2]) for _, x in faces if x]
    log = run(["ffmpeg", "-hide_banner", "-nostats", "-i", f, "-af", "ebur128=peak=true", "-vn", "-f", "null", "-"]).stderr
    print(f"{f.name}: {d:.1f} s · {i['width']}x{i['height']}\nHarte Schnitte: {len(cuts)} bei "
          f"{', '.join(f'{x:.1f}' for x in cuts) or '-'} s (am Ende evtl. nur der TikTok-Abspann)")
    if big:
        h, y = (float(np.median([q[k] for q in big])) for k in (2, 1))
        print(f"face_size: {h:.2f} · face_y: {y:.2f} · Gesicht in {len(big) / len(faces):.0%} der Bilder")
    print(f"Lautheit: {re.findall(r'I:\s+(-?[0-9.]+) LUFS', log)[-1]} LUFS")
    for k in range(3):
        run(["ffmpeg", "-y", "-v", "error", "-ss", f"{d * (.2 + .25 * k):.2f}", "-i", f, "-frames:v", "1", out / f"bild{k}.png"])
    run(["ffmpeg", "-y", "-v", "error", "-i", f, "-vf", "fps=2,scale=216:-2,tile=9x3", out / "uebersicht%02d.jpg"])
    run(["ffmpeg", "-y", "-v", "error", "-ss", "2", "-t", "4", "-i", f, "-vf", "fps=8,scale=216:-2,tile=8x4", out / "bewegung.jpg"])
    print(f"Bilder: {out}/bild0-2.png (Schrift, Farben), uebersicht*.jpg (Aufbau), bewegung.jpg (Einblendungen)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("ingest")
    p.add_argument("source")
    p.add_argument("--lang", help="z. B. de oder en, sonst automatisch")
    p.add_argument("--model", default="turbo", help="turbo (Standard, genau) oder small (doppelt so schnell, verhoert sich oefter)")
    p.set_defaults(f=cmd_ingest)
    for name, fn in (("check", cmd_check), ("render", cmd_render), ("qc", cmd_qc)):
        p = sub.add_parser(name)
        p.add_argument("project")
        p.add_argument("--only")
        p.add_argument("--draft", action="store_true")
        p.set_defaults(f=fn)
    p = sub.add_parser("vorlage")
    p.add_argument("source")
    p.set_defaults(f=cmd_vorlage)
    a = ap.parse_args()
    bootstrap()
    check_ffmpeg()
    a.f(a)


if __name__ == "__main__":
    main()
