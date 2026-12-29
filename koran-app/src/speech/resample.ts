/**
 * Ton aus dem Browser (48 kHz) auf 16 kHz bringen. Der Browser selbst nimmt dafür einfach jeden dritten Wert, und alles über
 * 8 kHz landet als Störung mitten in der Sprache: Dadurch galt wa-l-fatḥ (110:1) am iPhone als ausgelassen.
 */
const FACTOR = 3;
/** Werte links und rechts, die mitzählen: Bis 6 kHz bleibt alles, ab 8,3 kHz ist es weg. */
const REACH = 60;
const CUTOFF = 7200 / 48000;

const FILTER = ((): Float32Array => {
  const taps = Float32Array.from({ length: 2 * REACH + 1 }, (_, k) => {
    const x = k - REACH;
    const sinc = x === 0 ? 2 * CUTOFF : Math.sin(2 * Math.PI * CUTOFF * x) / (Math.PI * x);
    const angle = (Math.PI * k) / REACH;
    return sinc * (0.42 - 0.5 * Math.cos(angle) + 0.08 * Math.cos(2 * angle)); // Blackman-Fenster
  });
  const sum = taps.reduce((a, b) => a + b, 0);
  return taps.map((t) => t / sum);
})();

/** Alle Kanäle gemischt, 48 kHz → 16 kHz als Int16. */
export function from48k(channels: readonly Float32Array[]): Int16Array {
  const length = channels[0]?.length ?? 0;
  const mono = channels.length === 1 ? channels[0] : new Float32Array(length);
  if (channels.length > 1) for (const c of channels) for (let i = 0; i < length; i++) mono[i] += c[i] / channels.length;
  const out = new Int16Array(Math.max(1, Math.ceil(length / FACTOR)));
  for (let i = 0; i < out.length; i++) {
    const at = i * FACTOR;
    let sum = 0;
    for (let k = Math.max(0, REACH - at); k < FILTER.length && at + k - REACH < length; k++) sum += FILTER[k] * mono[at + k - REACH];
    const v = Math.max(-1, Math.min(1, sum));
    out[i] = Math.round(v < 0 ? v * 32768 : v * 32767);
  }
  return out;
}
