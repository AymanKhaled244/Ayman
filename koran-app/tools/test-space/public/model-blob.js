/* Modell-Datei laden und im Browser-Cache behalten. */
const CACHE_NAME = 'koran-models-v1';

/** Modell als Blob – aus dem Cache oder frisch geladen (mit Fortschritt). */
export async function modelBlob(model, post) {
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
  } catch {
    cache = null;
  }
  if (cache) {
    // Frühere Modelle dieser Seite (bis 840 MB) wieder freigeben.
    for (const old of await cache.keys()) if (old.url !== model.url) await cache.delete(old);
    const hit = await cache.match(model.url);
    if (hit) {
      const blob = await hit.blob();
      if (blob.size === model.size) return blob;
      await cache.delete(model.url);
    }
  }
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
            post({ type: 'progress', phase: 'download', loaded });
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
        if (blob.size === model.size) return blob;
        await cache.delete(model.url);
      }
    } catch {
      /* z. B. Speicher voll → ohne Cache weiter */
    }
  }
  const blob = await new Response(await download()).blob();
  if (blob.size !== model.size) throw new Error('Das Modell wurde nicht vollständig geladen. Bitte nochmal versuchen.');
  return blob;
}
