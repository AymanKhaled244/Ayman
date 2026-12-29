"""Tajweed-v2 mit absichtlich falsch Gelesenem und echten Lernenden nachtrainieren (Kaggle, GPU).

Problem: Das Modell kennt fast nur fehlerfreien Koran-Text und schreibt deshalb oft das Bekannte statt des Gehörten.
Lösung: Rezitationen werden beim Training zerschnitten und falsch zusammengesetzt (anderer Vokal, anderer Buchstabe, etwas
fehlt, Vokal zu lang/zu kurz, Wörter vertauscht). Der Soll-Text wird passend mitgeändert: Es soll schreiben, was zu hören ist.

Dazu echte Lernende (RetaSy, CC BY 4.0): richtig bewertete mit dem Koran-Text, die übrigen mit der Mitschrift des Lehrers
(kleines Muaalem, QML 1.1). Zurückgehalten werden sechs Rezitatoren, die Hälfte der RetaSy-Sprecher und qdat_bench.

    python train.py                 Kaggle
    KLEIN=1 python train.py         Probelauf auf dem Rechner (wenige Clips, wenige Schritte)
"""
import inspect, io, json, math, os, random, re, subprocess, sys, time, zlib
from concurrent.futures import ThreadPoolExecutor

KLEIN = os.environ.get('KLEIN') == '1'
OUT = os.environ.get('AUSGABE', '/kaggle/working')
os.environ.setdefault('PYTORCH_CUDA_ALLOC_CONF', 'expandable_segments:True')
if not KLEIN:
    subprocess.run([sys.executable, '-m', 'pip', '-q', 'install', 'quran-transcript==0.13.0', 'safetensors', 'onnx', 'onnxscript', 'onnxruntime'], check=True)

import numpy as np
import torch
import torch.nn.functional as F
import urllib.request

SEED = int(os.environ.get('SAAT', 7))
LEARNERS = float(os.environ.get('LERNENDE', .35))  # Anteil echter Lernender
RATE_SHARE = float(os.environ.get('LERNRATE', 1))  # kleiner = bleibt näher am Ausgangsmodell
random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)
DEV = 'cuda' if torch.cuda.is_available() else 'cpu'
RATE, HOP = 16000, 160
FRAME = 320  # Samples je Ausgabe-Rahmen (20 ms)
START = time.time()
MAX_SECONDS = float(os.environ.get('STUNDEN', 5)) * 3600
log = lambda *a: print(f'[{(time.time() - START) / 60:6.1f} min]', *a, flush=True)


def fetch(url, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'python'}), timeout=60) as r:
                return r.read()
        except Exception as e:
            if k == tries - 1: raise
            time.sleep(2 ** k)


def decode(data):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-f', 's16le', '-ar', str(RATE), '-ac', '1', 'pipe:1'], input=data, capture_output=True)
    return np.frombuffer(p.stdout, np.int16).astype(np.float32) / 32768


# ---------------------------------------------------------------- Modell
HF = 'https://huggingface.co/'
WORK = os.path.join(OUT, 'quelle'); os.makedirs(WORK, exist_ok=True)
for f in ('model.safetensors', 'modeling.py'):
    if not os.path.exists(f'{WORK}/{f}'): open(f'{WORK}/{f}', 'wb').write(fetch(f'{HF}Hisnlabs/tajweed-v2/resolve/main/{f}'))
from safetensors.torch import load_file, save_file
from transformers import WhisperConfig
from transformers.models.whisper.modeling_whisper import WhisperEncoder, WhisperEncoderLayer
# Neuere transformers-Versionen kennen `layer_head_mask` nicht mehr, ältere verlangen es.
if 'layer_head_mask' not in inspect.signature(WhisperEncoderLayer.forward).parameters:
    code = open(f'{WORK}/modeling.py').read().replace(', layer_head_mask=None', '')
    open(f'{WORK}/modeling.py', 'w').write(code)
sys.path.insert(0, WORK)
from modeling import HifzStudent, PHONEMES

ID = {c: i + 1 for i, c in enumerate(PHONEMES)}
cfg = WhisperConfig(d_model=512, encoder_layers=6, encoder_attention_heads=8, encoder_ffn_dim=2048, num_mel_bins=80, max_source_positions=1500)
cfg._attn_implementation = 'sdpa'  # rechnet dasselbe wie 'eager', braucht aber viel weniger Grafikspeicher
model = HifzStudent(WhisperEncoder(cfg))
state = load_file(f'{WORK}/model.safetensors')
missing, unexpected = model.load_state_dict(state, strict=False)
log('Modell geladen, fehlend', missing[:3], 'unbekannt', unexpected[:3])
assert not [m for m in missing if 'embed_positions' not in m], missing
model.to(DEV)

# Whisper-Log-Mel ohne Auffüllen, wie src/recitation/acoustic/earFeatures.ts
from transformers.audio_utils import mel_filter_bank
MEL = torch.tensor(mel_filter_bank(201, 80, 0.0, 8000.0, RATE, norm='slaney', mel_scale='slaney').T, dtype=torch.float32, device=DEV)
WIN = torch.hann_window(400, device=DEV)
PAD = 6400  # 0,4 s Stille vorn und hinten


def features(waves):
    """Liste von Wellen → [B, 80, T], Rahmenzahl; Spitze je Aufnahme"""
    n = [len(w) + 2 * PAD for w in waves]
    T = max(n) // HOP // 2 * 2
    x = torch.zeros(len(waves), T * HOP + 400, device=DEV)
    for i, w in enumerate(waves): x[i, PAD:PAD + len(w)] = torch.as_tensor(w, device=DEV)
    spec = torch.stft(x, 400, HOP, window=WIN, center=True, pad_mode='reflect', return_complex=True)[..., :T].abs() ** 2
    m = torch.clamp(MEL @ spec, min=1e-10).log10()
    frames = torch.tensor([min(T, k // HOP // 2 * 2) for k in n], device=DEV)
    keep = torch.arange(T, device=DEV)[None, None] < frames[:, None, None]
    peak = torch.where(keep, m, torch.full_like(m, -20)).amax((1, 2), keepdim=True)
    return (torch.maximum(m, peak - 8) + 4) / 4, frames


HAFS = lambda n: torch.zeros(len(n), dtype=torch.long, device=DEV)  # so ruft es auch die App auf
BUDGET = 240  # Sekunden Ton (mit Auffüllung) je Durchgang; ein Stapel wird aufgeteilt, das Ergebnis bleibt gleich


def backward(batch, scaler):
    """Verlust eines Stapels [(Welle, Laute)], Ableitungen sind danach aufsummiert"""
    batch = sorted(batch, key=lambda x: len(x[0])); parts = [[]]; total = 0.
    for x in batch:
        if parts[-1] and (len(parts[-1]) + 1) * (len(x[0]) + 2 * PAD) > BUDGET * RATE: parts.append([])
        parts[-1].append(x)
    for part in parts:
        x, n = features([w for w, _ in part]); lab = torch.tensor([i for _, l in part for i in l], device=DEV); ln = torch.tensor([len(l) for _, l in part])
        with torch.autocast('cuda', torch.float16, enabled=DEV == 'cuda'): out = model(x, n, HAFS(n))['phonemes']
        loss = F.ctc_loss(out.float().log_softmax(-1).transpose(0, 1), lab, (n // 2).cpu(), ln, blank=0, zero_infinity=True) * len(part) / len(batch)
        scaler.scale(loss).backward(); total += loss.item()
    return total


# Der größte Fall gleich am Anfang: Reicht der Speicher nicht, fällt es jetzt auf und nicht erst nach der Vorbereitung.
model.train(); t0 = time.time()
size = (2, 3) if KLEIN else (32, 25)
probe = backward([(np.random.randn(RATE * size[1]).astype(np.float32) * .1, [1 + i % 30 for i in range(12 * size[1])]) for _ in range(size[0])], torch.amp.GradScaler('cuda', enabled=DEV == 'cuda'))
assert math.isfinite(probe), probe
model.zero_grad(set_to_none=True); model.eval()
log('größter Stapel passt', f'{time.time() - t0:.1f} s', f'{torch.cuda.max_memory_allocated() / 2 ** 30:.1f} GB' if DEV == 'cuda' else '')
if DEV == 'cuda': torch.cuda.empty_cache()

# ---------------------------------------------------------------- Lautschrift
import quran_transcript as qt
MO = qt.MoshafAttributes(rewaya='hafs', madd_monfasel_len=4, madd_mottasel_len=4, madd_mottasel_waqf=4, madd_aared_len=4)
_ref = {}


def reference(s, v):
    """[(Laut, Wort)] eines Verses, am Ende angehalten"""
    if (s, v) not in _ref:
        t = qt.Aya(s, v).get().uthmani
        o = qt.quran_phonetizer(t, MO, remove_spaces=True)
        _ref[s, v] = [(c, t[:min(k, len(t) - 1)].count(' ')) for c, k in zip(o.phonemes, o.mappings.ph_to_uth)]
    return _ref[s, v]


VOWEL, LONG = 'َُِ', 'اۥۦ'
LONG_OF = dict(zip(VOWEL, LONG))
CONS = set('ءبتثجحخدذرزسشصضطظعغفقكلمنهوي')

# ---------------------------------------------------------------- Rezitationen
TRAIN_RECITERS = ['Alafasy_128kbps', 'Husary_128kbps', 'Minshawy_Murattal_128kbps', 'Abdul_Basit_Murattal_192kbps', 'Abdurrahmaan_As-Sudais_192kbps',
                  'Ghamadi_40kbps', 'MaherAlMuaiqly128kbps', 'Yasser_Ad-Dussary_128kbps', 'Husary_Muallim_128kbps', 'Abu_Bakr_Ash-Shaatree_128kbps',
                  'Nasser_Alqatami_128kbps', 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net', 'Salaah_AbdulRahman_Bukhatir_128kbps', 'Khaalid_Abdullaah_al-Qahtaanee_192kbps']
# Prüfstimmen, nie im Training: Hudhaify, Shuraym, Ayyoub, Basfar, Jibreel, Rifai
COUNT = {1: 7, **{s: n for s, n in zip(range(78, 115), [40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6])}}
verses = [(s, v) for s, n in COUNT.items() for v in range(1, n + 1)]
verses += [(2, v) for v in (1, 2, 3, 4, 5, 6, 7, 255, 285, 286)] + [(36, v) for v in range(1, 41)] + [(67, v) for v in range(1, 31)] + [(55, v) for v in range(1, 41)]  # ohne 5:109, das ist der Text der Prüfaufnahmen qdat_bench
if KLEIN: TRAIN_RECITERS, verses = TRAIN_RECITERS[:2], [(112, v) for v in range(1, 5)] + [(114, v) for v in range(1, 7)]


def recitation(job):
    r, s, v = job
    try:
        w = decode(fetch(f'https://everyayah.com/data/{r}/{s:03d}{v:03d}.mp3'))
        return (r, s, v, w) if RATE * .8 < len(w) < RATE * 24 else None
    except Exception:
        return None


jobs = [(r, s, v) for r in TRAIN_RECITERS for s, v in verses]
with ThreadPoolExecutor(24) as ex: clips = [c for c in ex.map(recitation, jobs) if c]
log('Rezitationen', len(clips), 'von', len(jobs), f'{sum(len(c[3]) for c in clips) / RATE / 3600:.1f} h')


@torch.no_grad()
def logprobs(waves):
    model.eval()
    x, n = features(waves)
    lp = model(x, n, HAFS(n))['phonemes'].float().log_softmax(-1).cpu().numpy()
    k = PAD // FRAME
    return [lp[i, k:int(n[i]) // 2 - k] for i in range(len(waves))]


def viterbi(lp, seq):
    """Rahmen [von, bis) je Laut"""
    T, n = len(lp), len(seq); S = 2 * n + 1
    if T < n + sum(a == b for a, b in zip(seq, seq[1:])): return None
    st = np.zeros(S, int); st[1::2] = seq
    e = np.maximum(lp[:, st], -14); a = np.full(S, -1e30); a[:2] = e[0, :2]; back = np.zeros((T, S), np.int8)
    skip = np.zeros(S, bool); skip[3::2] = [x != y for x, y in zip(seq[1:], seq)]
    for t in range(1, T):
        o = np.stack([a, np.r_[-1e30, a[:-1]], np.where(skip, np.r_[-1e30, -1e30, a[:-2]], -1e30)])
        k = o.argmax(0); back[t] = k; a = o[k, np.arange(S)] + e[t]
    s = S - 1 if a[-1] > a[-2] else S - 2
    if a[s] / T < -1.2: return None  # Text passt nicht zum Ton
    fr, to = [None] * n, [None] * n
    for t in range(T - 1, -1, -1):
        if s % 2:
            fr[s // 2] = t; to[s // 2] = to[s // 2] or t + 1
        s -= int(back[t, s])
    return fr if all(f is not None for f in fr) else None


def units(s, v):
    """Gleiche Laute in Folge zusammengefasst: [Laut, Anzahl, Wort]"""
    u = []
    for c, w in reference(s, v):
        if u and u[-1][0] == c: u[-1][1] += 1
        else: u.append([c, 1, w])
    return u


bank = {}   # (Rezitator, Laut, folgender Vokal) → [(Clip, von, bis)] in Samples
items = []  # (Rezitator, Welle, Einheiten, Anfang jeder Einheit in Samples)
order = sorted(range(len(clips)), key=lambda i: len(clips[i][3])); bs = 4 if KLEIN else 48
for b in range(0, len(order), bs):
    part = [clips[i] for i in order[b:b + bs]]
    for (r, s, v, w), lp in zip(part, logprobs([c[3] for c in part])):
        u = units(s, v); seq = [ID[c] for c, n, _ in u for _ in range(n)]
        fr = viterbi(lp, seq)
        if fr is None: continue
        at, k = [], 0
        for c, n, _ in u: at.append(max(0, (fr[k] - 1) * FRAME)); k += n
        idx = len(items); items.append((r, w, u, at + [len(w)]))
        for i, (c, n, _) in enumerate(u):
            nxt = u[i + 1][0] if i + 1 < len(u) else ''
            if 800 < items[idx][3][i + 1] - at[i] < 8000: bank.setdefault((r, c, nxt if nxt in VOWEL else ''), []).append((idx, i))
log('zugeordnet', len(items), 'Bausteine', sum(map(len, bank.values())))
del clips

CONFUSED = [('س', 'ص'), ('س', 'ث'), ('س', 'ز'), ('س', 'ش'), ('ص', 'ز'), ('ت', 'ط'), ('د', 'ض'), ('د', 'ت'), ('ض', 'ظ'), ('ذ', 'ز'), ('ذ', 'د'), ('ذ', 'ظ'), ('ق', 'ك'), ('ق', 'غ'), ('ه', 'ح'),
            ('ح', 'خ'), ('خ', 'غ'), ('ع', 'ء'), ('ع', 'ح'), ('ث', 'ف'), ('ب', 'ف'), ('ل', 'ر'), ('ن', 'م'), ('ع', 'ه'), ('ك', 'ت')]
CONF = {}
for a, b in CONFUSED: CONF.setdefault(a, []).append(b); CONF.setdefault(b, []).append(a)


def join(parts, fade=80):
    out = parts[0].copy()
    for p in parts[1:]:
        k = min(fade, len(out), len(p))
        if k:
            ramp = np.linspace(0, 1, k, dtype=np.float32); mixed = out[-k:] * (1 - ramp) + p[:k] * ramp
            out = np.concatenate([out[:-k], mixed, p[k:]])
        else: out = np.concatenate([out, p])
    return out


SWAP, STRETCH, CHANGE = 1, 3, 2  # so viele Rahmen am Ende eines Vokals gehören schon zum nächsten Buchstaben (am Lehrer ausprobiert)


def corrupt(item, rate):
    """Baut 0…n Fehler ein. Liefert Welle und Lautfolge, die wirklich zu hören ist."""
    r, w, u, at = item
    seg = [w[at[i]:at[i + 1]] for i in range(len(u))]
    lab = [[c] * n for c, n, _ in u]
    head = w[:at[0]]
    n = len(u); done = set()

    # Das Modell meldet einen Konsonanten erst gegen Ende: Sein Anfang (bis zu 6 Rahmen) steckt im Abschnitt davor.
    # Ohne diese Korrektur blieb der alte Buchstabe hörbar (am Lehrer geprüft: nur 5–8 % klangen wie beschriftet).
    def body(x, k=6): return x[:max(FRAME, len(x) - k * FRAME)]
    def onset(x, k=6): return x[len(body(x, k)):]
    def free(i):
        nonlocal head
        if i: seg[i - 1] = body(seg[i - 1])
        else: head = head[:max(0, len(head) - 6 * FRAME)]
        if i + 1 < n: seg[i + 1] = seg[i + 1][min(2 * FRAME, len(seg[i + 1]) // 2):]
    def consonant(w2, u2, a2, q):
        end = a2[q + 1] + (min(2 * FRAME, (a2[q + 2] - a2[q + 1]) // 2) if q + 1 < len(u2) else 0)
        return w2[max(0, a2[q] - 6 * FRAME, a2[q - 1] + FRAME if q else 0):end]

    for _ in range(np.random.poisson(max(.6, n * rate))):
        i = random.randrange(n)
        if any(j in done for j in range(i - 2, i + 3)): continue
        c, k, _ = u[i]; nxt = u[i + 1][0] if i + 1 < n else ''; what = random.random()
        if c in VOWEL and nxt not in LONG:
            if what < .55:  # anderer Vokal: Konsonant davor samt neuem Vokal vom selben Rezitator
                if i == 0 or u[i - 1][0] not in CONS: continue
                o = random.choice([x for x in VOWEL if x != c]); pool = bank.get((r, u[i - 1][0], o))
                if not pool: continue
                j, q = random.choice(pool); _, w2, u2, a2 = items[j]
                if q + 2 < len(u2) and u2[q + 2][0] in LONG: continue
                seg[i - 1] = w2[a2[q]:a2[q + 1]]; seg[i] = np.concatenate([body(w2[a2[q + 1]:a2[q + 2]], SWAP), onset(seg[i], SWAP)]); lab[i - 1] = [u2[q][0]] * u2[q][1]; lab[i] = [o]  # Schadda zählt mit
            elif what < .75: seg[i] = seg[i][:0]; lab[i] = []  # verschluckt
            else:  # zu lang
                pool = bank.get((r, LONG_OF[c], ''))
                if not pool: continue
                j, q = random.choice(pool); _, w2, u2, a2 = items[j]
                seg[i] = np.concatenate([body(seg[i], STRETCH), body(w2[a2[q]:a2[q + 1]], STRETCH), onset(seg[i], STRETCH)]); lab[i] = [c] + [LONG_OF[c]] * u2[q][1]
        elif c in LONG:
            if k > 3 or what < .4: seg[i] = seg[i][:0]; lab[i] = []  # Dehnung fehlt
            else:  # anderer langer Vokal (jīʾa statt jāʾa): Silbe samt Dehnung vom selben Rezitator
                if i < 2 or u[i - 2][0] not in CONS or u[i - 1][0] not in VOWEL or (i - 3 in done): continue
                o = random.choice([x for x in VOWEL if LONG_OF[x] != c])
                pool = bank.get((r, u[i - 2][0], o)) or []
                fit = [(j, q) for j, q in random.sample(pool, min(len(pool), 40)) if q + 2 < len(items[j][2]) and items[j][2][q + 2][0] == LONG_OF[o] and items[j][2][q + 2][1] <= 3]
                if not fit: continue
                j, q = random.choice(fit); _, w2, u2, a2 = items[j]
                after = onset(seg[i], CHANGE)
                for d in range(3): seg[i - 2 + d] = w2[a2[q + d]:a2[q + d + 1]]; lab[i - 2 + d] = [u2[q + d][0]] * u2[q + d][1]
                seg[i] = np.concatenate([body(seg[i], CHANGE), after])
        elif c in CONS and k <= 2:
            if what < .25: free(i); seg[i] = seg[i][:0]; lab[i] = []  # Buchstabe fehlt
            else:
                o = random.choice(CONF[c]) if c in CONF and what < .85 else random.choice(sorted(CONS - {c}))
                pool = bank.get((r, o, nxt if nxt in VOWEL else ''))
                if not pool: continue
                j, q = random.choice(pool); _, w2, u2, a2 = items[j]
                free(i); seg[i] = consonant(w2, u2, a2, q); lab[i] = [o] * u2[q][1]
        else: continue
        done.add(i)
    if not done and random.random() < .3 and n > 6:  # ein Wort fehlt oder zwei sind vertauscht
        words = sorted({x[2] for x in u}); a = random.choice(words); ia = [i for i in range(n) if u[i][2] == a]; ib = [i for i in range(n) if u[i][2] == a + 1]
        lo = ia[0]; before = seg[lo - 1] if lo else head
        if len(words) > 1 and ia == list(range(lo, lo + len(ia))):
            swap = ib and random.random() < .5 and ib == list(range(ia[-1] + 1, ia[-1] + 1 + len(ib)))
            own, following = onset(before), onset(seg[ia[-1]])  # Anfang dieses und des nächsten Wortes
            if lo: seg[lo - 1] = body(before)
            else: head = body(before) if len(before) > 6 * FRAME else before[:0]; own = before[len(head):]
            if swap:
                last = onset(seg[ib[-1]]); A = [seg[i] for i in ia[:-1]] + [body(seg[ia[-1]])]; B = [seg[i] for i in ib[:-1]] + [body(seg[ib[-1]])]
                lab[lo:ib[-1] + 1] = [lab[i] for i in ib + ia]
                seg[lo:ib[-1] + 1] = [np.concatenate([following, B[0]]), *B[1:], np.concatenate([own, A[0]]), *A[1:]]
                seg[ib[-1]] = np.concatenate([seg[ib[-1]], last])
            else:
                for i in ia: seg[i] = seg[i][:0]; lab[i] = []
                seg[ia[-1]] = following
    parts = [head] + [x for x in seg if len(x)]
    label = [ID[c] for l in lab for c in l]
    return join(parts), label


def phone(w):
    """Klang wie am Handy: Lautstärke, Tempo, Band, Rauschen, Hall"""
    if len(w) < RATE * .1: return w  # sortiert `ready` danach aus
    if random.random() < .35:
        f = random.uniform(.85, 1.3); w = np.interp(np.arange(0, len(w) - 1, f), np.arange(len(w)), w).astype(np.float32)
    if random.random() < .4:
        S = np.fft.rfft(w); f = np.fft.rfftfreq(len(w), 1 / RATE); lo, hi = random.uniform(50, 300), random.uniform(3300, 7500)
        S[(f < lo) | (f > hi)] *= .05; w = np.fft.irfft(S, len(w)).astype(np.float32)
    if random.random() < .3:
        n = int(RATE * random.uniform(.1, .35)); h = np.random.randn(n) * np.exp(-np.arange(n) / (n / 5)); h[0] = 6; h /= np.abs(h).sum() / 2
        m = len(w) + n; w = np.fft.irfft(np.fft.rfft(w, m) * np.fft.rfft(h, m), m)[:len(w)].astype(np.float32)
    if random.random() < .5:
        e = np.sqrt((w ** 2).mean() + 1e-9); z = np.random.randn(len(w)).astype(np.float32)
        if random.random() < .6: z = np.cumsum(z); z = z - np.convolve(z, np.ones(400) / 400, 'same'); z = z / (z.std() + 1e-9)
        w = w + (z * e * 10 ** (-random.uniform(8, 32) / 20)).astype(np.float32)
    return np.clip(w * random.uniform(.3, 1.2) / (np.abs(w).max() + 1e-6), -1, 1).astype(np.float32)


# ---------------------------------------------------------------- Lernende
import pyarrow.parquet as pq
norm = lambda s: re.sub('[اويء]', '', re.sub('[^\u0621-\u064a]', '', re.sub('[ٱأإآ]', 'ا', re.sub('\u0670', 'ا', re.sub('[\u0610-\u061a\u064b-\u065f\u06d6-\u06ed\u0640]', '', s)))
                                               .replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')))
where = {}
for s in range(1, 115):
    for v in range(1, qt.Aya(s, 1).get().num_ayat_in_sura + 1): where.setdefault(norm(qt.Aya(s, v).get().uthmani), (s, v))
learners, held = [], []
for k in range(1 if KLEIN else 3):
    p = f'{WORK}/p{k}.parquet'
    if KLEIN: break
    open(p, 'wb').write(fetch(f'{HF}datasets/RetaSy/quranic_audio_dataset/resolve/main/data/train-0000{k}-of-00003.parquet'))
    for b in pq.ParquetFile(p).iter_batches(200):
        rows = b.to_pylist()
        with ThreadPoolExecutor(8) as ex: waves = list(ex.map(lambda x: decode(x['audio']['bytes']), rows))
        for x, w in zip(rows, waves):
            at = where.get(norm(x['Aya'] or ''))
            # Ohne erkannten Vers hilft nur der Lehrer, der schreibt ohne Vorlage mit.
            if (at is None and x['final_label'] == 'correct') or x['final_label'] == 'not_related_quran' or not RATE * .8 < len(w) < RATE * 20 or np.abs(w).max() < .01: continue
            # wie in fit-weights.py: ungerade Hälfte der Sprecher bleibt Prüfstimmen
            (learners if zlib.crc32(str(x['reciter_id'] or '').encode()) % 2 == 0 else held).append((at, x['final_label'], w))
    os.remove(p)
log('Lernende', len(learners), 'zurückgehalten', len(held))


def transcribe(w):
    ids = logprobs([w])[0].argmax(-1); out, prev = [], 0
    for i in ids:
        if i and i != prev: out.append(int(i))
        prev = i
    return out


def edit(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(p + (x != y), d[j] + 1, d[j - 1] + 1)
    return d[-1]


# Lehrer: Das kleine Muaalem (hört an echten Lernenden am genauesten, README) schreibt mit, was sie wirklich sagen.
# Merkmale wie muaalemMel in src/recitation/acoustic/earFeatures.ts, Datei wie in der App.
TEACHER = f'{HF}KoranApp/koran-app-models/resolve/9e80f3e7637520b95cd2889ef96e020c153ce857/ears-muaalem-int8-v1.onnx'
SYMBOLS = '\u0621\u0628\u062a\u062b\u062c\u062d\u062e\u062f\u0630\u0631\u0632\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063a\u0641\u0642\u0643\u0644\u0645\u0646\u0647\u0648\u064a\u0627\u06e6\u06e5\u064e\u064f\u0650\u06ea\u0640\u0672\u0687\u06ba\u06fe\u06dc\u0619'
MEL512 = mel_filter_bank(257, 80, 0.0, 8000.0, RATE, norm='slaney', mel_scale='slaney').T
teacher = None


def teach(w, tail=9600):
    """Was der Lehrer hört, als Lautfolge in unserem Alphabet"""
    y = np.concatenate([np.zeros(120), w[:1], w[1:] - .97 * w[:-1], -.97 * w[-1:], np.zeros(tail - 1)])
    y = np.pad(y, 200, mode='reflect'); n = (len(w) + tail - 80) // HOP + 1
    fr = np.lib.stride_tricks.sliding_window_view(y, 400)[::HOP][:n] * (.5 - .5 * np.cos(2 * np.pi * np.arange(400) / 399))
    x = np.log((np.abs(np.fft.rfft(fr, 512)) ** 2) @ MEL512.T + 2 ** -24).T.astype(np.float32)
    lp = teacher.run(['log_probs'], {'features': x[None], 'lengths': np.array([x.shape[1]], np.int64)})[0][0]
    out, prev = [], 0
    for i in lp.argmax(-1):
        if i > 1 and i != prev and SYMBOLS[i - 2] in ID: out.append(ID[SYMBOLS[i - 2]])
        prev = i
    return out


def load_teacher():
    global teacher
    import onnxruntime as ort
    f = f'{WORK}/lehrer.onnx'; open(f, 'wb').write(fetch(TEACHER))
    so = ort.SessionOptions(); so.intra_op_num_threads = 1; so.enable_cpu_mem_arena = False
    teacher = ort.InferenceSession(f, so, providers=['CPUExecutionProvider'])


real = [(w, [ID[c] for c, _ in reference(*at)]) for at, label, w in learners if label == 'correct']
log('richtig bewertete Lernende', len(real))
if not KLEIN:
    load_teacher()
    rest = [w for _, label, w in learners if label != 'correct']; kept = 0
    with ThreadPoolExecutor(os.cpu_count()) as ex: heard = list(ex.map(teach, rest))
    for w, seq in zip(rest, heard):
        # Nur wo er sich mit dem Schüler halbwegs einig ist, sonst ist es meist Lärm oder etwas anderes.
        if len(seq) > 4 and edit(seq, transcribe(w)) < .5 * len(seq): real.append((w, seq)); kept += 1
    log('vom Lehrer mitgeschrieben', kept, 'von', len(rest))


# ---------------------------------------------------------------- Prüfung
qdat = []
if not KLEIN:
    f = f'{WORK}/qdat.parquet'; open(f, 'wb').write(fetch(f'{HF}datasets/obadx/qdat_bench/resolve/main/data/train-00000-of-00001.parquet'))
    qdat = [(decode(x['audio']['bytes']), [ID[c] for c in x['phonetic_transcript'] if c in ID]) for x in pq.read_table(f).to_pylist()]
chosen = set(random.Random(1).sample(range(len(items)), min(len(items) // 2, 8 if KLEIN else 400)))
practice = [it for i, it in enumerate(items) if i not in chosen]  # die Prüfaufnahmen werden nicht geübt
fixed = [corrupt(items[i], .05) for i in sorted(chosen)]


def per(pairs):
    e = n = 0
    for b in range(0, len(pairs), 16):
        for (w, ref), lp in zip(pairs[b:b + 16], logprobs([p[0] for p in pairs[b:b + 16]])):
            seq, prev = [], 0
            for i in lp.argmax(-1):
                if i and i != prev: seq.append(int(i))
                prev = i
            e += edit(ref, seq); n += len(ref)
    return e / max(1, n)


def check(name):
    r = dict(fehler_im_ton=round(per(fixed), 4), qdat=round(per(qdat), 4) if qdat else None); log(name, r); return r


# ---------------------------------------------------------------- Training
history = [check('vorher')]
steps = 6 if KLEIN else int(os.environ.get('SCHRITTE', 9000)); B = 4 if KLEIN else 32
for p in model.parameters(): p.requires_grad_(True)
model.enc.embed_positions.weight.requires_grad_(False)
heads = [p for n, p in model.named_parameters() if n.startswith('heads.phonemes')]
body = [p for n, p in model.named_parameters() if p.requires_grad and n.startswith('enc.')]
begin = time.time()


def progress(t):
    """0…1, nach Schritten oder Zeit, je nachdem was zuerst zu Ende geht: So läuft die Lernrate immer ganz aus"""
    return min(1, max(t / steps, (time.time() - begin) / max(1, MAX_SECONDS - (begin - START))))


opt = torch.optim.AdamW([{'params': body, 'lr': 5e-5 * RATE_SHARE}, {'params': heads, 'lr': 3e-4 * RATE_SHARE}], weight_decay=.01)
sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda t: min(1, (t + 1) / 300) * (.5 + .5 * math.cos(math.pi * progress(t))) + .01)
scaler = torch.amp.GradScaler('cuda', enabled=DEV == 'cuda')
import multiprocessing as mp
ctx = mp.get_context('fork')  # die Kinder rechnen nur mit numpy, nie auf der Grafikkarte


def sample():
    if real and random.random() < LEARNERS:
        w, l = random.choice(real); return phone(w) if random.random() < .5 else w, l
    it = random.choice(practice)
    w, l = corrupt(it, random.choice([0, .03, .06, .12])) if random.random() < .75 else (it[1], [ID[c] for c, n, _ in it[2] for _ in range(n)])
    return phone(w), l


def ready(x): return x[1] and RATE * .5 < len(x[0]) < RATE * 25 and len(x[0]) / FRAME > 1.3 * len(x[1])


queue = ctx.Queue(48)


def feeder(seed):
    random.seed(seed); np.random.seed(seed); torch.set_num_threads(1)
    while True:
        pool = [x for x in (sample() for _ in range(B * 4)) if ready(x)]
        if len(pool) >= B: pool = pool[:len(pool) // B * B]  # sonst fiele immer der Stapel mit den längsten weg
        pool.sort(key=lambda x: len(x[0]))
        for b in range(0, len(pool) - B + 1, B): queue.put(pool[b:b + B])
        if len(pool) < B: queue.put(pool)


feeders = [ctx.Process(target=feeder, args=(SEED + 100 + k,), daemon=True) for k in range(1 if KLEIN else 4)]
for f in feeders: f.start()


def next_batch():
    while True:
        try: return queue.get(timeout=60)
        except Exception:
            alive = sum(f.is_alive() for f in feeders); log('warte auf Übungen, Zulieferer:', alive)
            if not alive: raise RuntimeError('kein Zulieferer lebt mehr')


best, total = None, 0.
for step in range(1, steps + 1):
    batch = next_batch(); model.train()
    opt.zero_grad(set_to_none=True); total += backward(batch, scaler); scaler.unscale_(opt); torch.nn.utils.clip_grad_norm_(body + heads, 1.)
    scaler.step(opt); scaler.update(); sched.step()
    if step % (3 if KLEIN else 250) == 0: log(f'Schritt {step}/{steps} Verlust {total / (3 if KLEIN else 250):.4f}'); total = 0.
    late = time.time() - START > MAX_SECONDS
    if step % (3 if KLEIN else 1500) == 0 or step == steps or late:
        r = dict(check(f'nach {step}'), schritt=step); history.append(r); score = r['fehler_im_ton']  # qdat nur zum Zusehen: bleibt Prüfsatz
        if best is None or score < best:
            best = score; save_file({k: v.detach().cpu().contiguous().clone() for k, v in model.state_dict().items()}, f'{OUT}/koran-ohr-v1.safetensors')
        json.dump(history, open(f'{OUT}/verlauf.json', 'w'), indent=1, ensure_ascii=False)
    if late: log('Zeitgrenze erreicht'); break
import shutil; shutil.rmtree(WORK, ignore_errors=True)
log('fertig', history[0], '→', history[-1])
