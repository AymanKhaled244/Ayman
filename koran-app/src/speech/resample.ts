/**
 * Ton aus dem Browser (meist 48 oder 44,1 kHz) auf 16 kHz bringen. Der Browser selbst nimmt dafür einfach einzelne Werte
 * heraus, und alles über 8 kHz landet als Störung mitten in der Sprache: Dadurch galt wa-l-fatḥ (110:1) am iPhone als
 * ausgelassen.
 */
import { PCM_SAMPLE_RATE } from './pcm';

/** So viel Ton links und rechts zählt mit. Bis 6 kHz bleibt alles, ab 8,3 kHz ist es weg. */
const REACH_SECONDS = 0.00125;
const CUTOFF_HZ = 7200;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const filters = new Map<number, { taps: Float32Array[]; reach: number }>();

/** Je möglicher Lage eines neuen Wertes zwischen zwei alten ein eigener Filter (48 kHz: 1, 44,1 kHz: 160). */
function filterFor(rate: number): { taps: Float32Array[]; reach: number } {
  const known = filters.get(rate);
  if (known) return known;
  const phases = PCM_SAMPLE_RATE / gcd(rate, PCM_SAMPLE_RATE);
  const reach = Math.ceil(rate * REACH_SECONDS);
  const cutoff = CUTOFF_HZ / rate;
  const taps = Array.from({ length: phases }, (_, p) => {
    const row = Float32Array.from({ length: 2 * reach + 2 }, (_unused, k) => {
      const x = k - reach - p / phases;
      if (Math.abs(x) >= reach) return 0;
      const sinc = x === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * x) / (Math.PI * x);
      const angle = Math.PI * (1 + x / reach);
      return sinc * (0.42 - 0.5 * Math.cos(angle) + 0.08 * Math.cos(2 * angle)); // Blackman-Fenster
    });
    const sum = row.reduce((a, b) => a + b, 0);
    return row.map((t) => t / sum);
  });
  const made = { taps, reach };
  filters.set(rate, made);
  return made;
}

/** Alle Kanäle gemischt, auf 16 kHz, als Int16. */
export function to16k(channels: readonly Float32Array[], rate: number): Int16Array {
  const length = channels[0]?.length ?? 0;
  const mono = channels.length === 1 ? channels[0] : new Float32Array(length);
  if (channels.length > 1) for (const c of channels) for (let i = 0; i < length; i++) mono[i] += c[i] / channels.length;
  const out = new Int16Array(Math.max(1, Math.ceil((length * PCM_SAMPLE_RATE) / rate)));
  const step = gcd(rate, PCM_SAMPLE_RATE);
  const [up, down] = [PCM_SAMPLE_RATE / step, rate / step];
  const { taps, reach } = rate > PCM_SAMPLE_RATE ? filterFor(rate) : { taps: [], reach: 0 };
  for (let i = 0; i < out.length; i++) {
    const at = Math.floor((i * down) / up);
    let sum = 0;
    if (rate > PCM_SAMPLE_RATE) {
      const row = taps[(i * down) % up];
      const first = at - reach;
      for (let k = Math.max(0, -first); k < row.length && first + k < length; k++) sum += row[k] * mono[first + k];
    } else if (at < length) {
      const share = (i * down) / up - at;
      sum = mono[at] * (1 - share) + (mono[at + 1] ?? mono[at]) * share;
    }
    const v = Math.max(-1, Math.min(1, sum));
    out[i] = Math.round(v < 0 ? v * 32768 : v * 32767);
  }
  return out;
}
