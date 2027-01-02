/**
 * Mikrofon im Browser: Der Ton kommt direkt aus dem AudioWorklet und wird laufend auf 16 kHz gebracht. So gibt es ihn sofort für die
 * Punkte beim Rezitieren, und dieselben Samples gehen in die Auswertung.
 */
import { setMicContext } from '@/feedback/micTone';

import { PCM_SAMPLE_RATE } from '../pcm';
import { to16k } from '../resample';

/** tools/web-app/tap.js */
const TAP = '/engine/tap.js';

/** 40 ms sind bei jeder üblichen Rate eine ganze Zahl Samples. */
const UNITS_PER_SECOND = 25;
const UNIT_16K = PCM_SAMPLE_RATE / UNITS_PER_SECOND;

/** Wandelt fortlaufend um. Am Rand eines Stücks ist die Umwandlung ungenau, deshalb zählen die äußeren 40 ms erst beim nächsten Mal. */
export function createResampler(rate: number): { push(samples: Float32Array): Int16Array; flush(): Int16Array } {
  const unit = rate / UNITS_PER_SECOND;
  let rest = new Float32Array(unit); // Stille davor, damit der Anfang nicht verloren geht
  const convert = (last: boolean): Int16Array => {
    const units = Math.floor(rest.length / unit);
    if (units < 3) return new Int16Array(0);
    const out = to16k([rest.subarray(0, units * unit)], rate).slice(UNIT_16K, (units - 1) * UNIT_16K);
    rest = last ? new Float32Array(0) : rest.slice((units - 2) * unit);
    return out;
  };
  return {
    push(samples) {
      const all = new Float32Array(rest.length + samples.length);
      all.set(rest);
      all.set(samples, rest.length);
      rest = all;
      return convert(false);
    },
    flush() {
      const all = new Float32Array(rest.length + 2 * unit);
      all.set(rest);
      rest = all;
      return convert(true);
    },
  };
}

const GOODBYE_MS = 700;

export interface Microphone {
  /** Alle Samples seit dem Start, in Stücken */
  readonly parts: Int16Array[];
  /** Lautstärke des letzten Stücks, 0..1 */
  level(): number;
  close(): void;
}

/** `onEnd`: Das Mikrofon wurde von außen beendet (Anruf, anderes Programm, App im Hintergrund). */
export async function openMicrophone(context: AudioContext, onEnd: () => void): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const parts: Int16Array[] = [];
  let level = 0;
  let open = true;
  try {
    await context.audioWorklet.addModule(TAP);
    if (context.state !== 'running') await context.resume();
    setMicContext(context);
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    throw error;
  }
  const source = context.createMediaStreamSource(stream);
  const tap = new AudioWorkletNode(context, 'tap', { channelCount: 1, channelCountMode: 'explicit' });
  const resampler = createResampler(context.sampleRate);
  tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    if (!open) return;
    let sum = 0;
    for (const x of data) sum += x * x;
    level = Math.min(1, Math.max(0, (20 * Math.log10(Math.sqrt(sum / data.length) + 1e-6) + 60) / 60));
    const samples = resampler.push(data);
    if (samples.length > 0) parts.push(samples);
  };
  source.connect(tap);
  tap.connect(context.destination); // gibt nur Stille weiter; ohne Abnehmer liefe es nicht
  const ended = () => {
    if (open) onEnd();
  };
  stream.getAudioTracks()[0]?.addEventListener('ended', ended);
  const hidden = () => {
    if (document.hidden) ended();
  };
  document.addEventListener('visibilitychange', hidden);
  return {
    parts,
    level: () => level,
    close() {
      if (!open) return;
      open = false;
      const end = resampler.flush();
      if (end.length > 0) parts.push(end);
      document.removeEventListener('visibilitychange', hidden);
      tap.port.onmessage = null;
      source.disconnect();
      tap.disconnect();
      // Gehört wird ab hier nichts mehr. Die Verbindung bleibt noch kurz offen, damit der Ton am Ende zu hören ist.
      setTimeout(() => {
        setMicContext(null);
        stream.getTracks().forEach((track) => track.stop());
        context.close().catch(() => undefined);
      }, GOODBYE_MS);
    },
  };
}

/** WAV-Datei (16 kHz, mono, 16 bit). */
export function toWav(parts: readonly Int16Array[]): Blob {
  const bytes = parts.reduce((n, p) => n + p.byteLength, 0);
  const head = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  head.setUint32(4, 36 + bytes, true);
  text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, PCM_SAMPLE_RATE, true);
  head.setUint32(28, PCM_SAMPLE_RATE * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  text(36, 'data');
  head.setUint32(40, bytes, true);
  return new Blob([head.buffer, ...parts.map((p) => p.slice().buffer)], { type: 'audio/wav' });
}
