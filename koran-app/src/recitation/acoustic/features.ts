/**
 * Log-Mel-Merkmale für das FastConformer-Modell (wie NeMo AudioToMelSpectrogramPreprocessor):
 * Vorbetonung 0,97 · Hann-Fenster 400 · FFT 512 · Schritt 160 · 80 Mel-Bänder (Slaney) ·
 * log(x + 2^-24) · je Band auf Mittelwert 0 / Streuung 1 normiert. Lautstärke spielt dadurch keine Rolle.
 */
const RATE = 16_000;
const N_FFT = 512;
const WIN = 400;
const HOP = 160;
export const MEL_BANDS = 80;
const BINS = N_FFT / 2 + 1;
const LOG_GUARD = 2 ** -24;

export interface MelFeatures {
  /** [80][frames], zeilenweise */
  data: Float32Array;
  frames: number;
  /** Anzahl gültiger Rahmen (der letzte ist wie in NeMo leer) */
  length: number;
}

export const hann = Float64Array.from({ length: WIN }, (_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (WIN - 1)));
const cos = Float64Array.from({ length: N_FFT / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N_FFT));
const sin = Float64Array.from({ length: N_FFT / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / N_FFT));
const reversed = Uint16Array.from({ length: N_FFT }, (_, i) => {
  let r = 0;
  for (let bit = 1, v = i; bit < N_FFT; bit <<= 1, v >>= 1) r = (r << 1) | (v & 1);
  return r;
});

export function fft(re: Float64Array, im: Float64Array): void {
  for (let i = 0; i < N_FFT; i++) {
    const j = reversed[i];
    if (j > i) {
      const a = re[i];
      re[i] = re[j];
      re[j] = a;
      const b = im[i];
      im[i] = im[j];
      im[j] = b;
    }
  }
  for (let size = 2; size <= N_FFT; size <<= 1) {
    const half = size >> 1;
    const step = N_FFT / size;
    for (let start = 0; start < N_FFT; start += size) {
      for (let k = 0; k < half; k++) {
        const c = cos[k * step];
        const s = sin[k * step];
        const a = start + k;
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

const LINEAR_STEP = 200 / 3;
const LOG_STEP = Math.log(6.4) / 27;
const hzToMel = (hz: number): number => (hz < 1000 ? hz / LINEAR_STEP : 15 + Math.log(hz / 1000) / LOG_STEP);
const melToHz = (mel: number): number => (mel < 15 ? mel * LINEAR_STEP : 1000 * Math.exp((mel - 15) * LOG_STEP));

/** Mel-Filterbank nach Slaney (wie librosa.filters.mel, norm='slaney'): [80][257]. */
export function melFilterbank(): Float64Array {
  const top = hzToMel(RATE / 2);
  const edges = Array.from({ length: MEL_BANDS + 2 }, (_, i) => melToHz((top * i) / (MEL_BANDS + 1)));
  const fb = new Float64Array(MEL_BANDS * BINS);
  for (let m = 0; m < MEL_BANDS; m++) {
    const [lo, mid, hi] = [edges[m], edges[m + 1], edges[m + 2]];
    for (let k = 0; k < BINS; k++) {
      const hz = (k * RATE) / N_FFT;
      const v = Math.min((hz - lo) / (mid - lo), (hi - hz) / (hi - mid));
      if (v > 0) fb[m * BINS + k] = (v * 2) / (hi - lo);
    }
  }
  return fb;
}

let bank: Float64Array | null = null;

/** @param samples 16 kHz mono, Int16 */
export function melFeatures(samples: Int16Array): MelFeatures {
  bank ??= melFilterbank();
  const total = samples.length;
  const length = Math.floor(total / HOP);
  const frames = length + 1;
  const data = new Float32Array(MEL_BANDS * frames);
  const re = new Float64Array(N_FFT);
  const im = new Float64Array(N_FFT);
  const pad = (N_FFT - WIN) / 2;
  for (let t = 0; t < length; t++) {
    re.fill(0);
    im.fill(0);
    const first = t * HOP + pad - N_FFT / 2;
    for (let n = 0; n < WIN; n++) {
      const i = first + n;
      if (i < 0 || i >= total) continue;
      const x = samples[i] - (i > 0 ? 0.97 * samples[i - 1] : 0);
      re[pad + n] = (x / 32768) * hann[n];
    }
    fft(re, im);
    for (let m = 0; m < MEL_BANDS; m++) {
      let sum = 0;
      for (let k = 0, row = m * BINS; k < BINS; k++) {
        const f = bank[row + k];
        if (f !== 0) sum += f * (re[k] * re[k] + im[k] * im[k]);
      }
      data[m * frames + t] = Math.log(sum + LOG_GUARD);
    }
  }
  for (let m = 0; m < MEL_BANDS; m++) {
    const row = m * frames;
    let mean = 0;
    for (let t = 0; t < length; t++) mean += data[row + t];
    mean /= Math.max(1, length);
    let variance = 0;
    for (let t = 0; t < length; t++) variance += (data[row + t] - mean) ** 2;
    const std = Math.sqrt(variance / Math.max(1, length - 1)) + 1e-5;
    for (let t = 0; t < length; t++) data[row + t] = (data[row + t] - mean) / std;
  }
  return { data, frames, length };
}
