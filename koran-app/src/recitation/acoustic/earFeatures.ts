/**
 * Merkmale für die Aussprache-Modelle (`ears.ts`): Kaldi-Fbank für Tilawa v6 (nach dessen fbank.js, MIT),
 * Whisper-Log-Mel für Tajweed-v2 und Log-Mel für Muaalem. Geprüft gegen die Originale.
 */
import { fft, hann as symmetricHann, melFilterbank } from './features';
import { breathe } from './pace';

/** So viele Rahmen am Stück, dann darf die Oberfläche wieder reagieren. */
const FRAMES_PER_BREATH = 10;
const RATE = 16000;
const WIN = 400;
const HOP = 160;
const MELS = 80;

/** Mel-Filter als dichte Teilstücke: je Band erstes FFT-Fach und Gewichte. */
interface Band {
  start: number;
  w: Float64Array;
}

function bank(bins: number, weight: (m: number, k: number) => number): Band[] {
  return Array.from({ length: MELS }, (_, m) => {
    let start = -1;
    const w: number[] = [];
    for (let k = 0; k < bins; k++) {
      const v = weight(m, k);
      if (v > 0) {
        if (start < 0) start = k;
        w.push(v);
      }
    }
    return { start: Math.max(0, start), w: Float64Array.from(w) };
  });
}

// ---------- Tilawa: Kaldi-Fbank (Povey-Fenster, FFT 512, 20–7600 Hz, ln) ----------
const NFFT = 512;
const povey = Float64Array.from({ length: WIN }, (_, i) => (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1))) ** 0.85);
const kaldiMel = (hz: number): number => 1127 * Math.log(1 + hz / 700);
const cos512 = Float64Array.from({ length: NFFT / 2 }, (_, k) => Math.cos((2 * Math.PI * k) / NFFT));
const sin512 = Float64Array.from({ length: NFFT / 2 }, (_, k) => -Math.sin((2 * Math.PI * k) / NFFT));
const rev512 = Uint16Array.from({ length: NFFT }, (_, i) => {
  let r = 0;
  for (let b = 1, x = i; b < NFFT; b <<= 1, x >>= 1) r = (r << 1) | (x & 1);
  return r;
});
let kaldiBank: Band[] | null = null;

function fft512(re: Float64Array, im: Float64Array): void {
  for (let i = 0; i < NFFT; i++) {
    const j = rev512[i];
    if (i < j) {
      const r = re[i];
      re[i] = re[j];
      re[j] = r;
    }
  }
  for (let size = 2; size <= NFFT; size <<= 1) {
    const half = size >> 1;
    const step = NFFT / size;
    for (let k = 0; k < half; k++) {
      const c = cos512[k * step];
      const s = sin512[k * step];
      for (let a = k; a < NFFT; a += size) {
        const b = a + half;
        const tr = re[b] * c - im[b] * s;
        const ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

export interface Features {
  data: Float32Array;
  frames: number;
}

/** [frames][80]; `lead`/`tail` = Samples Stille davor und danach */
export async function kaldiFbank(pcm: Int16Array, lead: number, tail: number): Promise<Features> {
  if (!kaldiBank) {
    const lo = kaldiMel(20);
    const step = (kaldiMel(RATE / 2 - 400) - lo) / (MELS + 1);
    kaldiBank = bank(NFFT / 2, (m, k) => {
      const f = (kaldiMel((k * RATE) / NFFT) - lo) / step - m;
      return Math.min(f, 2 - f);
    });
  }
  const total = lead + pcm.length + tail;
  const frames = total < WIN ? 0 : 1 + Math.floor((total - WIN) / HOP);
  const data = new Float32Array(frames * MELS);
  const re = new Float64Array(NFFT);
  const im = new Float64Array(NFFT);
  const x = new Float64Array(WIN);
  for (let t = 0; t < frames; t++) {
    if (t % FRAMES_PER_BREATH === 0) await breathe();
    let mean = 0;
    for (let i = 0, at = t * HOP - lead; i < WIN; i++, at++) {
      x[i] = at >= 0 && at < pcm.length ? pcm[at] / 32768 : 0;
      mean += x[i];
    }
    mean /= WIN;
    re.fill(0, WIN);
    im.fill(0);
    let prev = x[0] - mean;
    for (let i = 0; i < WIN; i++) {
      const v = x[i] - mean;
      re[i] = (v - 0.97 * prev) * povey[i];
      prev = v;
    }
    fft512(re, im);
    for (let m = 0; m < MELS; m++) {
      const { start, w } = kaldiBank[m];
      let e = 0;
      for (let i = 0, k = start; i < w.length; i++, k++) e += w[i] * (re[k] * re[k] + im[k] * im[k]);
      data[t * MELS + m] = Math.log(Math.max(e, 1.1920928955078125e-7));
    }
  }
  return { data, frames };
}

// ---------- Tajweed: Whisper-Log-Mel (Hann 400, DFT 400, Slaney, log10, Spitze - 8) ----------
const hann = Float64Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));
const cos400 = Float64Array.from({ length: WIN }, (_, k) => Math.cos((2 * Math.PI * k) / WIN));
const sin400 = Float64Array.from({ length: WIN }, (_, k) => -Math.sin((2 * Math.PI * k) / WIN));
const slaneyHz = (mel: number): number => (mel < 15 ? (mel * 200) / 3 : 1000 * Math.exp((mel - 15) * (Math.log(6.4) / 27)));
let whisperBank: Band[] | null = null;
// Zwischenwerte der DFT 400 = 16 × 25
const zr = new Float64Array(WIN);
const zi = new Float64Array(WIN);
const pr = new Float64Array(16);
const pi = new Float64Array(16);

/** Leistung der Fächer 0…200 von 400 reellen Werten. */
function power400(x: Float64Array, out: Float64Array): void {
  // 25 DFTs der Länge 16 über x[25 n + r], danach je Fach eine Summe über r.
  for (let r = 0; r < 25; r++) {
    for (let k = 0; k < 16; k++) {
      let a = 0;
      let b = 0;
      if (k <= 8) {
        for (let n = 0; n < 16; n++) {
          const j = ((n * k) & 15) * 25;
          const v = x[25 * n + r];
          a += v * cos400[j];
          b += v * sin400[j];
        }
        pr[k] = a;
        pi[k] = b;
      } else {
        // reeller Eingang: gespiegelt
        a = pr[16 - k];
        b = -pi[16 - k];
      }
      zr[k * 25 + r] = a;
      zi[k * 25 + r] = b;
    }
  }
  for (let k = 0; k <= 200; k++) {
    const row = (k & 15) * 25;
    let a = 0;
    let b = 0;
    for (let r = 0, j = 0; r < 25; r++) {
      const c = cos400[j];
      const s = sin400[j];
      a += zr[row + r] * c - zi[row + r] * s;
      b += zr[row + r] * s + zi[row + r] * c;
      j += k;
      if (j >= WIN) j -= WIN;
    }
    out[k] = a * a + b * b;
  }
}

/** Wie Whisper (center=True, gespiegelter Rand, letzter Rahmen entfällt). [80][frames] */
export async function whisperMel(pcm: Int16Array, from: number, to: number, pad: number): Promise<Features> {
  if (!whisperBank) {
    const top = 15 + Math.log(8) / (Math.log(6.4) / 27);
    const edge = Float64Array.from({ length: MELS + 2 }, (_, i) => slaneyHz((top * i) / (MELS + 1)));
    whisperBank = bank(201, (m, k) => {
      const f = k * 40;
      const v = Math.min((f - edge[m]) / (edge[m + 1] - edge[m]), (edge[m + 2] - f) / (edge[m + 2] - edge[m + 1]));
      return (v * 2) / (edge[m + 2] - edge[m]);
    });
  }
  const total = to - from + 2 * pad;
  const frames = Math.min(3000, Math.floor(Math.floor(total / HOP) / 2) * 2);
  const all = Math.floor(total / HOP);
  const data = new Float32Array(MELS * frames);
  const x = new Float64Array(WIN);
  const pow = new Float64Array(201);
  let peak = -Infinity;
  for (let t = 0; t < all; t++) {
    if (t % FRAMES_PER_BREATH === 0) await breathe();
    for (let i = 0; i < WIN; i++) {
      let at = t * HOP - 200 + i;
      if (at < 0) at = -at;
      else if (at >= total) at = 2 * (total - 1) - at;
      at -= pad;
      x[i] = at >= 0 && at < to - from ? (pcm[from + at] / 32768) * hann[i] : 0;
    }
    power400(x, pow);
    for (let m = 0; m < MELS; m++) {
      const { start, w } = whisperBank[m];
      let e = 0;
      for (let i = 0; i < w.length; i++) e += w[i] * pow[start + i];
      const v = Math.log10(Math.max(e, 1e-10));
      if (v > peak) peak = v;
      if (t < frames) data[m * frames + t] = v;
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = (Math.max(data[i], peak - 8) + 4) / 4;
  return { data, frames };
}

// ---------- Muaalem: Log-Mel wie features.ts, aber ohne Normierung je Band; das Modell setzt 120 Nullen vor den Ton ----------
const FRONT_PAD = 120;
const LOG_GUARD = 2 ** -24;
let muaalemBank: Band[] | null = null;

/** [80][frames]; `tail` = Samples Stille danach, damit der letzte Laut noch Zusammenhang hat */
export async function muaalemMel(pcm: Int16Array, from: number, to: number, tail: number): Promise<Features> {
  if (!muaalemBank) {
    const dense = melFilterbank();
    const bins = dense.length / MELS;
    muaalemBank = bank(bins, (m, k) => dense[m * bins + k]);
  }
  const total = to - from;
  const frames = Math.max(0, Math.floor((total + tail - (WIN / 2 - FRONT_PAD)) / HOP) + 1);
  const data = new Float32Array(MELS * frames);
  const re = new Float64Array(NFFT);
  const im = new Float64Array(NFFT);
  const pad = (NFFT - WIN) / 2;
  for (let t = 0; t < frames; t++) {
    if (t % FRAMES_PER_BREATH === 0) await breathe();
    re.fill(0);
    im.fill(0);
    const first = t * HOP - FRONT_PAD - WIN / 2;
    for (let n = 0; n < WIN; n++) {
      // Rahmen 0 ragt vor den Anfang: gespiegelt.
      const i = first + n < -FRONT_PAD ? -2 * FRONT_PAD - first - n : first + n;
      // i === total: Die Vorbetonung sieht noch das letzte Sample.
      if (i < 0 || i > total) continue;
      const x = (i < total ? pcm[from + i] : 0) - (i > 0 ? 0.97 * pcm[from + i - 1] : 0);
      re[pad + n] = (x / 32768) * symmetricHann[n];
    }
    fft(re, im);
    for (let m = 0; m < MELS; m++) {
      const { start, w } = muaalemBank[m];
      let e = 0;
      for (let i = 0, k = start; i < w.length; i++, k++) e += w[i] * (re[k] * re[k] + im[k] * im[k]);
      data[m * frames + t] = Math.log(e + LOG_GUARD);
    }
  }
  return { data, frames };
}
