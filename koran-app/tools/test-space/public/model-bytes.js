/* Modell-Datei laden, auf Echtheit prüfen und im Browser-Cache behalten. */
import { sha256 } from './sha256.js';

const CACHE_NAME = 'koran-models-v1';

const CHANGED = 'Die geladene Datei ist nicht die erwartete und wurde verworfen. Versuch es später nochmal.';
const INCOMPLETE = 'Das Modell wurde nicht vollständig geladen. Prüfe deine Internetverbindung und tippe auf „Nochmal“.';

/**
 * Das Modell als Bytes, aus dem Cache oder frisch geladen (mit Fortschritt).
 *
 * Der Cache ist nur ein Extra: Geladen wird direkt in den Arbeitsspeicher. Safari legt große Blobs und
 * Cache-Einträge auf der Platte ab und konnte sie auf einem iPhone nicht mehr lesen („The I/O read operation failed“).
 */
export async function modelBytes(model, keep, post) {
  const cache = await openCache(keep);
  return (cache && (await readCached(cache, model))) ?? (await download(cache, model, post));
}

/** `keep`: Adressen aller Modelle, die gebraucht werden. */
async function openCache(keep) {
  try {
    const cache = await caches.open(CACHE_NAME);
    // Frühere Modelle dieser Seite (bis 840 MB) wieder freigeben.
    for (const old of await cache.keys()) if (!keep.includes(old.url)) await cache.delete(old);
    return cache;
  } catch {
    return null;
  }
}

/** Der gespeicherte Stand; ist er unvollständig oder nicht lesbar, wird er gelöscht. */
async function readCached(cache, model) {
  try {
    const hit = await cache.match(model.url);
    if (!hit) return null;
    const bytes = new Uint8Array(await hit.arrayBuffer());
    if (bytes.length === model.size) return bytes;
  } catch {
    /* nicht lesbar → neu laden */
  }
  await cache.delete(model.url).catch(() => {});
  return null;
}

async function download(cache, model, post) {
  const res = await fetch(model.url, { mode: 'cors' }).catch(() => null);
  if (!res) throw new Error('Keine Verbindung zum Modell. Prüfe dein Internet und tippe auf „Nochmal“.');
  if (!res.ok || !res.body) throw new Error(`Das Modell ist gerade nicht erreichbar (${res.status}). Versuch es später nochmal.`);
  const bytes = new Uint8Array(model.size);
  const store = cache && storeInCache(cache, model);
  // Prüfsumme nebenbei statt am Ende: `crypto.subtle` bräuchte dafür die ganze Datei ein zweites Mal im Speicher.
  const hash = model.sha256 ? sha256() : null;
  let loaded = 0;
  let lastPost = 0;
  try {
    for (const reader = res.body.getReader(); ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes.set(value, loaded); // wirft, wenn mehr kommt als erwartet
      loaded += value.length;
      hash?.update(value);
      await store?.write(value);
      const now = Date.now();
      if (now - lastPost > 250) {
        lastPost = now;
        post({ type: 'progress', phase: 'download', loaded });
      }
    }
    if (loaded !== model.size) throw new Error('zu kurz');
  } catch {
    store?.abort();
    throw new Error(INCOMPLETE);
  }
  if (hash && hash.hex() !== model.sha256) {
    store?.abort();
    throw new Error(CHANGED);
  }
  store?.close();
  return bytes;
}

/** Schreibt nebenbei in den Cache. Klappt das nicht (z. B. Speicher voll), läuft der Download trotzdem weiter. */
function storeInCache(cache, model) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const ignore = () => {};
  writer.closed.catch(ignore);
  let failed = false;
  const put = cache
    .put(model.url, new Response(readable, { headers: { 'Content-Type': 'application/octet-stream' } }))
    .catch(() => {
      failed = true;
    });
  return {
    write: (chunk) => (failed ? undefined : Promise.race([writer.write(chunk).catch(ignore), put])),
    close: () => void writer.close().catch(ignore),
    abort: () => void writer.abort().catch(ignore),
  };
}
