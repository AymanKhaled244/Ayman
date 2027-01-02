/* Gibt den Ton des Mikrofons stückweise an src/speech/web/microphone.ts weiter. Liegt als eigene Datei unter /engine/, weil die Schutzregeln
 * der Seite (CSP in build.mjs) kein zur Laufzeit erzeugtes Skript erlauben. */
registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.clear(); }
  clear() { this.pack = new Float32Array(2048); this.used = 0; }
  process([[samples]]) {
    if (!samples) return true;
    this.pack.set(samples, this.used);
    this.used += samples.length;
    if (this.used === this.pack.length) { this.port.postMessage(this.pack, [this.pack.buffer]); this.clear(); }
    return true;
  }
});
