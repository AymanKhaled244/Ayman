/* Web Worker: whisper.cpp (WebAssembly) mit einem Koran-Modell der App.
 * build.mjs hängt diese Datei an whisper/koran-whisper-{mt,st}.js an (Emscripten-Ausgabe):
 * so laden auch die pthread-Worker dieselbe Datei – dort (Name "em-pthread") läuft nur Emscripten.
 * Lädt das Modell einmal von Hugging Face, legt es im Cache-Speicher des Browsers ab
 * und erkennt danach Stücke (16 kHz mono float). Die Aufnahme verlässt das Gerät nicht. */
if (self.name !== 'em-pthread') {
const CACHE_NAME = 'koran-models-v1';
const READ_CHUNK = 4 * 1024 * 1024;

let mod = null; // Emscripten-Modul
let loadedModel = null;
let threads = 1;

function post(msg, transfer) {
  self.postMessage(msg, transfer || []);
}

async function loadRuntime(wasmUrl) {
  // ?__sign=… (privater Space) auch an die .wasm-Datei hängen
  mod = await createKoranWhisper({
    // Ein-Thread-Variante: .wasm steckt in der Seite und kommt als Blob-Adresse (wasmUrl).
    locateFile: (file, dir) => wasmUrl || dir + file + self.location.search,
    print: () => {},
    printErr: () => {},
  });
}

/** Modell als Blob – aus dem Cache oder frisch geladen (mit Fortschritt). */
async function modelBlob(model) {
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
  } catch {
    cache = null;
  }
  if (cache) {
    const hit = await cache.match(model.url);
    if (hit) {
      const blob = await hit.blob();
      if (blob.size === model.size) return { blob, cached: true };
      await cache.delete(model.url);
    }
  }
  const progress = (loaded) => post({ type: 'progress', phase: 'download', loaded, total: model.size });
  const download = async () => {
    const res = await fetch(model.url, { mode: 'cors' });
    if (!res.ok || !res.body) throw new Error(`Download fehlgeschlagen (${res.status})`);
    let loaded = 0;
    let lastPost = 0;
    return res.body.pipeThrough(
      new TransformStream({
        transform(chunk, ctl) {
          loaded += chunk.byteLength;
          const now = Date.now();
          if (now - lastPost > 250) {
            lastPost = now;
            progress(loaded);
          }
          ctl.enqueue(chunk);
        },
      }),
    );
  };
  if (cache) {
    try {
      await cache.put(
        model.url,
        new Response(await download(), { headers: { 'Content-Type': 'application/octet-stream' } }),
      );
      const hit = await cache.match(model.url);
      if (hit) {
        const blob = await hit.blob();
        if (blob.size === model.size) return { blob, cached: false };
        await cache.delete(model.url);
      }
    } catch {
      /* z. B. Speicher voll → ohne Cache weiter */
    }
  }
  const blob = await new Response(await download()).blob();
  if (blob.size !== model.size) throw new Error('Das Modell wurde nicht vollständig geladen. Bitte nochmal versuchen.');
  return { blob, cached: false };
}

async function load(msg) {
  const t0 = Date.now();
  if (!mod) {
    threads = msg.threads;
    await loadRuntime(msg.wasmUrl);
  }
  if (loadedModel === msg.model.id) {
    post({ type: 'ready', model: msg.model.id, seconds: 0, cached: true, info: mod.UTF8ToString(mod._kw_system_info()) });
    return;
  }
  const { blob, cached } = await modelBlob(msg.model);
  post({ type: 'progress', phase: 'init' });
  // Lader in binding.cpp liest stückweise aus dem Blob (kein zweites 574-MB-Abbild im Speicher).
  const reader = new FileReaderSync();
  let pos = 0;
  let buf = null;
  let bufStart = 0;
  mod.kwEof = () => pos >= blob.size;
  mod.kwRead = (size) => {
    if (pos >= blob.size) return null;
    if (!buf || pos < bufStart || pos >= bufStart + buf.length) {
      const end = Math.min(blob.size, pos + Math.max(READ_CHUNK, size));
      buf = new Uint8Array(reader.readAsArrayBuffer(blob.slice(pos, end)));
      bufStart = pos;
    }
    const off = pos - bufStart;
    const n = Math.min(size, buf.length - off);
    pos += n;
    return buf.subarray(off, off + n);
  };
  loadedModel = null;
  const rc = mod._kw_init();
  buf = null;
  mod.kwRead = null;
  if (rc !== 0) throw new Error('Das Sprachmodell konnte nicht geladen werden (zu wenig Speicher?).');
  loadedModel = msg.model.id;
  post({
    type: 'ready',
    model: msg.model.id,
    seconds: (Date.now() - t0) / 1000,
    cached,
    info: mod.UTF8ToString(mod._kw_system_info()),
  });
}

function transcribe(msg) {
  const t0 = Date.now();
  mod.kwPcm = msg.pcm;
  const lang = mod.stringToNewUTF8(msg.language);
  let ptr = 0;
  try {
    ptr = mod._kw_transcribe(msg.pcm.length, threads, lang, msg.temperature, msg.temperatureInc);
  } finally {
    mod._free(lang);
    mod.kwPcm = null;
  }
  if (!ptr) throw new Error('Die Auswertung der Aufnahme ist fehlgeschlagen. Bitte versuche es noch einmal.');
  post({ type: 'result', id: msg.id, text: mod.UTF8ToString(ptr), seconds: (Date.now() - t0) / 1000 });
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  try {
    if (msg.type === 'load') await load(msg);
    else if (msg.type === 'transcribe') transcribe(msg);
  } catch (e) {
    post({ type: 'error', id: msg.id, message: e && e.message ? e.message : String(e) });
  }
};
}
