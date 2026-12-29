/* Eigene Aufnahmen auf diesem Gerät behalten (IndexedDB). Standard: aus. Nichts wird verschickt. */
(() => {
  const DB = 'koran-recordings';
  const STORE = 'recordings';
  const SWITCH = 'koran.keepRecordings';
  const $ = (s) => document.querySelector(s);

  const enabled = () => {
    try {
      return localStorage.getItem(SWITCH) === '1';
    } catch {
      return false;
    }
  };

  const done = (request) =>
    new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

  let opening = null;
  function open() {
    if (!opening) {
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
      opening = done(request).catch((e) => {
        opening = null;
        throw e;
      });
    }
    return opening;
  }
  const store = async (mode) => (await open()).transaction(STORE, mode).objectStore(STORE);
  const all = async () => (await done((await store('readonly')).getAll())).sort((a, b) => b.id - a.id);

  function message(text) {
    $('#keep-message').textContent = text;
  }

  /** Als ArrayBuffer speichern: große Blobs konnte Safari nicht zuverlässig wieder lesen. */
  async function save(blob, info) {
    if (!enabled()) return;
    try {
      const data = await blob.arrayBuffer();
      const entry = { ...info, id: Date.now(), type: blob.type, data };
      await done((await store('readwrite')).put(entry));
      message('Gespeichert.');
      await render();
    } catch {
      message('Diese Aufnahme konnte nicht gespeichert werden. Vielleicht ist der Speicher voll.');
    }
  }

  const fileOf = (entry) => {
    const ext = entry.type.includes('mp4') ? 'm4a' : entry.type.includes('ogg') ? 'ogg' : 'webm';
    const day = new Date(entry.id).toISOString().slice(0, 16).replace(/[:T]/g, '-');
    return new File([entry.data], `rezitation-sure${entry.surah}-${day}.${ext}`, { type: entry.type });
  };

  /** Am iPhone das Teilen-Menü („In Dateien sichern“), sonst ein normaler Download. */
  async function exportFile(entry) {
    const file = fileOf(entry);
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => {});
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  const node = (tag, props, ...children) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...children);
    return n;
  };

  /** Zuletzt gebrauchter Ton zum Springen: Eine Aufnahme zu lesen dauert auf Handys einen Moment. */
  let decoded = { id: null, samples: null };
  const samplesOf = (entry) => {
    if (decoded.id !== entry.id) decoded = { id: entry.id, samples: window.decodeTo16k(new Blob([entry.data], { type: entry.type })) };
    return decoded.samples;
  };

  const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

  /** Markierte Stellen einer Aufnahme. Ältere Einträge haben keine. */
  function placesOf(entry) {
    if (!entry.mistakes?.length) return [];
    const note = node('p', { className: 'keep-note' });
    note.setAttribute('aria-live', 'polite');
    const wordOf = (m) => window.KoranLogic.getRefWords(entry.surah, m.verse, m.verse)[m.wordIndex]?.display ?? '';
    const places = entry.mistakes.map(({ startMs, endMs, ...m }) => ({ ...m, expected: wordOf(m), clip: { startMs, endMs } }));
    return [
      node('p', { className: 'keep-note', textContent: 'Tippe auf eine Zeit, um die Stelle zu hören:' }),
      window.KoranPlaces.list(places, 8, {
        scope: entry.id,
        surah: entry.surah,
        load: () => samplesOf(entry),
        ownLabel: (place) => clock(place.clip.startMs),
        say: (text) => (note.textContent = text),
      }),
      note,
    ];
  }

  let urls = [];
  async function render() {
    const list = $('#keep-list');
    let entries = [];
    try {
      entries = await all();
    } catch {
      message('Dieser Browser kann hier nichts speichern (z. B. privater Tab).');
    }
    // Ein laufender Player klingt sonst weiter, auch wenn er nicht mehr auf der Seite ist.
    window.KoranPlaces.silence();
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
    list.textContent = '';
    for (const entry of entries) {
      const url = URL.createObjectURL(new Blob([entry.data], { type: entry.type }));
      urls.push(url);
      const when = new Date(entry.id).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
      const remove = async () => {
        if (!confirm('Diese Aufnahme endgültig löschen?')) return;
        await done((await store('readwrite')).delete(entry.id));
        await render();
      };
      list.append(
        node(
          'li',
          {},
          node('b', { textContent: `${entry.title} · ${when}` }),
          node('span', { textContent: entry.detail }),
          node('audio', { controls: true, preload: 'metadata', src: url, onplay: (e) => window.KoranPlaces.silence(e.target) }),
          ...placesOf(entry),
          node(
            'div',
            { className: 'keep-buttons' },
            node('button', { type: 'button', className: 'small-btn', textContent: 'Sichern', onclick: () => exportFile(entry) }),
            node('button', { type: 'button', className: 'small-btn', textContent: 'Löschen', onclick: remove }),
          ),
        ),
      );
    }
    window.KoranPlaces.paint();
  }

  function init() {
    const box = $('#keep');
    box.checked = enabled();
    box.addEventListener('change', () => {
      try {
        localStorage.setItem(SWITCH, box.checked ? '1' : '0');
      } catch {
        box.checked = false;
        message('Dieser Browser kann hier nichts speichern (z. B. privater Tab).');
        return;
      }
      // Bittet den Browser, die Daten nicht von selbst aufzuräumen. Ohne Zusage geht es trotzdem.
      if (box.checked) navigator.storage?.persist?.().catch(() => {});
      message('');
    });
    render();
  }

  window.KoranRecordings = { save, share: (blob, surah) => exportFile({ id: Date.now(), surah, type: blob.type, data: blob }) };
  init();
})();
