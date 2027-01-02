#!/usr/bin/env python3
"""
Erzeugt die Rückmelde-Töne der App rein synthetisch (kein fremdes Audiomaterial).

    python3 tools/sounds/generate_sounds.py

Schreibt:
  assets/sounds/mistake-1.m4a … mistake-3.m4a, verse-done.m4a, record-start.m4a, record-stop.m4a   (AAC, klein)
  docs/sound-options/*.wav                                       (zum Anhören)

Gestaltung: tief, kurz, weich. iPhone-Lautsprecher geben unter ~300 Hz kaum etwas
wieder – deshalb tragen leise 2./3. Obertöne den Grundton (das Ohr ergänzt ihn).
Weicher Einschwung (~8–12 ms), glatter exponentieller Ausklang, Spitze bei −12 dBFS
(Vers-fertig-Klang −18 dBFS), keine harten Höhen.
"""
import os
import subprocess
import wave

import numpy as np

SR = 44100
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ASSETS = os.path.join(ROOT, 'assets', 'sounds')
PREVIEW = os.path.join(ROOT, 'docs', 'sound-options')


def t_axis(seconds):
    return np.arange(int(SR * seconds)) / SR


def envelope(t, attack, tau):
    """Weicher Einschwung (Halbsinus), dann exponentieller Ausklang."""
    env = np.exp(-np.maximum(t - attack, 0) / tau)
    rise = t < attack
    env[rise] = np.sin(0.5 * np.pi * t[rise] / attack) ** 2
    return env


def partial(t, freq, amp, attack, tau, glide=0.0):
    """Sinus-Teilton; `glide` = relative Tonhöhenabsenkung über die Dauer (warmer „Plopp“)."""
    f = freq * (1 - glide * (t / t[-1]))
    phase = 2 * np.pi * np.cumsum(f) / SR
    return amp * np.sin(phase) * envelope(t, attack, tau)


def lowpass(x, cutoff):
    """Einfacher 2-poliger Tiefpass (zweimal 1-polig) gegen jede Schärfe."""
    a = np.exp(-2 * np.pi * cutoff / SR)
    for _ in range(2):
        y = np.zeros_like(x)
        acc = 0.0
        for i, v in enumerate(x):
            acc = (1 - a) * v + a * acc
            y[i] = acc
        x = y
    return x


def finish(x, peak_dbfs, fade_ms=25):
    n = int(SR * fade_ms / 1000)
    x = x.copy()
    x[-n:] *= np.cos(0.5 * np.pi * np.arange(n) / n) ** 2
    x = x / np.max(np.abs(x)) * 10 ** (peak_dbfs / 20)
    # 15 ms Stille vorne/hinten, damit AAC nichts abschneidet
    pad = np.zeros(int(SR * 0.015))
    return np.concatenate([pad, x, pad])


def tok():
    """1 – weiches Holz-„Tok“: 140 Hz mit kurzem, holzigem Teilton, 190 ms."""
    t = t_axis(0.19)
    x = (
        partial(t, 140, 1.0, 0.008, 0.055, glide=0.04)
        + partial(t, 280, 0.85, 0.006, 0.040, glide=0.04)
        + partial(t, 420, 0.50, 0.005, 0.028, glide=0.04)
        + partial(t, 392, 0.30, 0.004, 0.020)  # ~2,8× wie bei Holz
        + partial(t, 610, 0.14, 0.003, 0.012)
    )
    return finish(lowpass(x, 1800), -12)


def bloop():
    """2 – tiefes, gedämpftes „Blopp“: 175→120 Hz gleitend, 260 ms."""
    t = t_axis(0.26)
    x = (
        partial(t, 175, 1.0, 0.012, 0.075, glide=0.31)
        + partial(t, 350, 0.70, 0.012, 0.055, glide=0.31)
        + partial(t, 525, 0.30, 0.010, 0.035, glide=0.31)
    )
    return finish(lowpass(x, 1400), -12)


def double_thud():
    """3 – sanftes Doppel-„Dumpf“: 130 Hz, dann 110 Hz leiser, 290 ms."""
    t = t_axis(0.29)

    def thud(freq, start, gain):
        tt = np.maximum(t - start, 0)
        tt[0] = 1e-9
        y = (
            partial(tt, freq, 1.0, 0.008, 0.040)
            + partial(tt, freq * 2, 0.85, 0.006, 0.032)
            + partial(tt, freq * 3, 0.45, 0.005, 0.022)
            + partial(tt, freq * 4, 0.15, 0.004, 0.012)
        )
        y[t < start] = 0
        return gain * y

    x = thud(130, 0.0, 1.0) + thud(110, 0.105, 0.62)
    return finish(lowpass(x, 1500), -12)


def verse_done():
    """Vers fehlerfrei: sehr leiser, warmer Zweiklang (Quinte), 650 ms."""
    t = t_axis(0.65)

    def bell(freq, start, gain):
        tt = np.maximum(t - start, 0)
        tt[0] = 1e-9
        y = partial(tt, freq, 1.0, 0.006, 0.22) + partial(tt, freq * 2.0, 0.12, 0.004, 0.09)
        y[t < start] = 0
        return gain * y

    x = bell(587.33, 0.0, 1.0) + bell(880.0, 0.07, 0.7)  # D5 + A5
    return finish(lowpass(x, 3500), -18, fade_ms=60)


def two_notes(first, second):
    """Aufnahme beginnt (steigend) oder endet (fallend): zwei kurze, weiche Töne, 190 ms. Kurz, weil das Mikrofon schon mithört."""
    t = t_axis(0.19)

    def note(freq, start, tau):
        tt = np.maximum(t - start, 0)
        tt[0] = 1e-9
        y = partial(tt, freq, 1.0, 0.006, tau) + partial(tt, freq * 2, 0.25, 0.004, tau * 0.5)
        y[t < start] = 0
        return y

    return finish(lowpass(note(first, 0.0, 0.035) + note(second, 0.08, 0.045), 3000), -14)


def write_wav(path, x):
    data = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


def to_m4a(wav, m4a):
    subprocess.run(
        ['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'aac', '-b:a', '64k', '-ac', '1', m4a],
        check=True,
    )


def main():
    os.makedirs(ASSETS, exist_ok=True)
    os.makedirs(PREVIEW, exist_ok=True)
    sounds = {
        'mistake-1': (tok(), 'fehler-ton-1-holz-tok'),
        'mistake-2': (bloop(), 'fehler-ton-2-tiefes-blopp'),
        'mistake-3': (double_thud(), 'fehler-ton-3-doppel-dumpf'),
        'verse-done': (verse_done(), 'vers-fertig-klang'),
        'record-start': (two_notes(523.25, 783.99), 'aufnahme-beginnt'),  # C5 → G5
        'record-stop': (two_notes(783.99, 523.25), 'aufnahme-endet'),
    }
    for name, (x, preview_name) in sounds.items():
        wav = os.path.join(PREVIEW, preview_name + '.wav')
        write_wav(wav, x)
        to_m4a(wav, os.path.join(ASSETS, name + '.m4a'))
        print(f'{name}: {len(x) / SR * 1000:.0f} ms, Spitze {20 * np.log10(np.max(np.abs(x))):.1f} dBFS')


if __name__ == '__main__':
    main()
