/**
 * Kurze Töne, während das Mikrofon läuft. Das iPhone hält einen normalen Audio-Abspieler in dieser Zeit stumm oder sehr leise. Deshalb
 * gehen die Töne durch denselben AudioContext wie das Mikrofon: Der ist beim Antippen freigeschaltet und klingt auch bei Stummschalter.
 */
import { Asset } from 'expo-asset';

/** Die Töne sind leise abgemischt; neben einer laufenden Aufnahme müssen sie deutlicher sein. */
const GAIN = 2.6;

let context: AudioContext | null = null;
const buffers = new Map<number, Promise<AudioBuffer>>();

/** `null`, sobald das Mikrofon zu ist. */
export function setMicContext(next: AudioContext | null): void {
  if (next !== context) buffers.clear();
  context = next;
}

function load(asset: number, to: AudioContext): Promise<AudioBuffer> {
  let buffer = buffers.get(asset);
  if (!buffer) {
    buffer = fetch(Asset.fromModule(asset).uri)
      .then((r) => r.arrayBuffer())
      .then((bytes) => to.decodeAudioData(bytes));
    buffers.set(asset, buffer);
    buffer.catch(() => buffers.delete(asset));
  }
  return buffer;
}

/** `false`: Das Mikrofon läuft nicht, der normale Abspieler ist dran. */
export function playThroughMic(asset: number): boolean {
  const to = context;
  if (!to || to.state === 'closed') return false;
  void (async () => {
    if (to.state !== 'running') await to.resume();
    const source = to.createBufferSource();
    source.buffer = await load(asset, to);
    const gain = to.createGain();
    gain.gain.value = GAIN;
    source.connect(gain).connect(to.destination);
    source.start();
  })().catch(() => undefined);
  return true;
}
