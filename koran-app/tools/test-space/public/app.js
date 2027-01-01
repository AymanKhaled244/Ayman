/* Testseite der Koran-App – Oberfläche (ohne Framework). Texte und Regeln wie in der App:
 * Ergebnis-Überschrift: src/components/ResultSummary.tsx (headline, MistakeLine, Legend, WordBar)
 * „Nichts erkannt“:      src/components/RecitePanel.tsx (Phase "empty")
 * Wort-Markierung:       src/components/VerseText.tsx (markStyle) */
'use strict';

const $ = (sel) => document.querySelector(sel);
const MAX_LISTED = 8; // wie ResultSummary.tsx
const MAX_UNSURE = 3;
const MAX_RECORD_MS = 5 * 60 * 1000;

const state = {
  surahs: [],
  surah: 1,
  verse: 1,
  verses: [], // Wörter je Vers (Index 0 = Vers 1)
  page: 1,
  /** Blättert beim Anhören mit, bis man selbst blättert */
  following: true,
  marks: null, // Map verse → statuses[]
  phase: 'idle',
  status: null,
};

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

function formatTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function sec(v) {
  return typeof v === 'number' ? `${v.toFixed(1).replace('.', ',')} s` : '–';
}

// ---------------------------------------------------------------------------
// Daten (alles aus dem gebündelten App-Code, logic.js → window.KoranLogic)
// ---------------------------------------------------------------------------

const L = window.KoranLogic;

/**
 * Buchstaben-Modell und drei Aussprache-Modelle in fester Version. `?modellquelle=lokal` nur für Tests am Rechner
 * (serve.mjs). Die Adresse des großen Modells bleibt, damit es niemand noch einmal laden muss.
 */
const MODELS = [
  { name: 'letters', version: '537f5e54d2245744ee5560738a46eb136e6b77c8', file: 'quran-letters-int8-v1.onnx', size: 173847393 },
  { name: 'muaalem', version: '9e80f3e7637520b95cd2889ef96e020c153ce857', file: 'ears-muaalem-int8-v1.onnx', size: 126090013 },
  { name: 'tilawa', version: '05348da576adfb45e6697bbb6b5941bdedc4fdb2', file: 'ears-tilawa-int8-v1.onnx', size: 25519657 },
  { name: 'tajweed', version: '05348da576adfb45e6697bbb6b5941bdedc4fdb2', file: 'ears-tajweed-int8-v1.onnx', size: 26173031 },
].map(({ name, version, file, size }) => ({
  name,
  size,
  url:
    new URLSearchParams(location.search).get('modellquelle') === 'lokal'
      ? new URL(`models/${file}`, location.href).href
      : `https://huggingface.co/KoranApp/koran-app-models/resolve/${version}/${file}`,
}));

/**
 * Rechenkerne: zwei, wenn der Browser sie freigibt (Kopfzeilen des Space, siehe space-card.md; im
 * eingebetteten Fenster auf huggingface.co nie), sonst einer. Zwei wie in der Android-App: mehr warten
 * aufeinander, sobald auch nur ein Kern langsam oder beschäftigt ist. `?kerne=` nur zum Vergleichen.
 */
function threadCount() {
  if (!window.crossOriginIsolated) return 1;
  const cores = navigator.hardwareConcurrency || 2;
  const wanted = Number(new URLSearchParams(location.search).get('kerne'));
  if (wanted >= 1) return Math.min(cores, Math.floor(wanted));
  return crash.recent() ? 1 : Math.min(cores, 2);
}

/**
 * Beendet iOS die Seite beim Rechnen (zu wenig Speicher), lädt sie sich ohne Fehlermeldung neu und würde es wieder
 * genauso versuchen. Darum steht beim Laden und Rechnen ein Zeichen im Speicher. Ist es beim nächsten Start noch da,
 * war das ein Absturz: eine Woche lang nur ein Kern und nur das Buchstaben-Modell. Verlässt man die Seite selbst, wird es vorher gelöscht.
 */
const crash = (() => {
  const BUSY = 'koran.computing';
  const CRASHED = 'koran.crashedAt';
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  let busy = false;
  const write = (key, value) => {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Ohne Speicher (privater Tab) bleibt es bei zwei Kernen.
    }
  };
  const read = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  if (read(BUSY)) write(CRASHED, String(Date.now()));
  write(BUSY, null);
  const mark = () => write(BUSY, busy && !document.hidden ? '1' : null);
  document.addEventListener('visibilitychange', mark);
  window.addEventListener('pagehide', () => write(BUSY, null));
  return {
    /** Es wird geladen oder gerechnet (`true`) oder nicht mehr. */
    computing(on) {
      busy = on;
      mark();
    },
    recent: () => Date.now() - Number(read(CRASHED) ?? 0) < WEEK_MS,
  };
})();

/** Nach einem Absturz ohne Aussprache-Modelle: lieber ungenauer als gar nicht. */
const light = crash.recent();
const USED = light ? MODELS.slice(0, 1) : MODELS;
const USED_SIZE = USED.reduce((n, m) => n + m.size, 0);

const engine = {
  worker: null,
  threads: 1,
  status: 'none', // none | loading | ready | error
  error: null,
  /** Nach einem Fehler beim Auswerten: lieber langsam mit einem Kern als noch ein Absturz. */
  careful: false,
  /** wartet jemand auf „bereit“ oder „Fehler“ (ensureEngine)? */
  onSettled: null,
  progress: null,
  pending: new Map(),
  nextId: 1,
};

function mb(bytes) {
  return `${Math.round(bytes / 1e6)} MB`;
}

async function isCached() {
  try {
    const cache = await caches.open('koran-models-v1');
    for (const { url } of USED) if (!(await cache.match(url))) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Worker und WebAssembly stecken in index.html (build.mjs). Safari schickt im iframe auf
 * huggingface.co keinen Zugangsnachweis mit, jede nachgeladene Datei eines privaten Space
 * endet dort mit 401.
 */
async function createWorker() {
  const gz = Uint8Array.from(atob($('#wasm-ort-gz').textContent.trim()), (c) => c.charCodeAt(0));
  const wasmBinary = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const js = URL.createObjectURL(new Blob([$('#worker-letter').textContent], { type: 'text/javascript' }));
  return { worker: new Worker(js, { type: 'module' }), wasmBinary };
}

function setEngine(status, error = null) {
  engine.status = status;
  if (status === 'ready' || status === 'error') crash.computing(false);
  engine.error = error;
  renderModelStatus();
  if (state.phase === 'idle') renderIdle();
  if (status === 'ready' || status === 'error') engine.onSettled?.();
}

async function loadModel() {
  if (engine.status === 'loading' || engine.status === 'ready') return;
  await startEngine(engine.careful ? 1 : threadCount());
}

/** `bytes`: die schon geladenen Modelle, falls der Start mit mehreren Kernen gescheitert ist. */
async function startEngine(threads, bytes) {
  engine.worker?.terminate();
  engine.worker = null;
  engine.progress = null;
  setEngine('loading');
  let created;
  try {
    created = await createWorker();
  } catch (e) {
    setEngine('error', `Der Rechen-Teil der Seite startet nicht (${e instanceof Error ? e.message : e}). Bitte iOS aktualisieren (mindestens 16.4).`);
    return;
  }
  const { worker, wasmBinary } = created;
  engine.worker = worker;
  crash.computing(true);
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'progress') {
      engine.progress = m;
      renderModelStatus();
    } else if (m.type === 'ready') {
      engine.threads = m.threads;
      if (m.lettersOnly) engine.careful = true;
      setEngine('ready');
    } else if (m.type === 'threads-failed') {
      startEngine(1, m.bytes);
    } else if (m.id) {
      const p = engine.pending.get(m.id);
      engine.pending.delete(m.id);
      if (engine.pending.size === 0) crash.computing(false);
      if (m.type === 'result') p.resolve(m);
      else p.reject(new Error(m.message));
    } else {
      setEngine('error', m.message);
    }
  };
  worker.onerror = (e) => {
    const message = e.message || 'Der Rechen-Teil der Seite ist abgestürzt (zu wenig Speicher?).';
    for (const p of engine.pending.values()) p.reject(new Error(message));
    engine.pending.clear();
    setEngine('error', message);
  };
  worker.postMessage({ type: 'load', models: USED, keep: MODELS.map((m) => m.url), wasmBinary, threads, bytes }, [wasmBinary, ...Object.values(bytes ?? {}).map((b) => b.buffer)]);
}

/** Buchstaben-Wahrscheinlichkeiten für Ton ohne Stille (Int16, 16 kHz). */
const letters = (pcm) => compute({ type: 'letters', pcm });

/** Aussprache-Modelle für die Auswertung (`ears` in recognizeRecitation). */
const ears = Object.fromEntries(['muaalem', 'tajweed', 'tilawa'].map((name) => [
    name,
    (pcm) =>
      compute({ type: 'ear', name, pcm }).catch((e) => {
        e.fromModel = true;
        throw e;
      }),
  ]));

function compute(job) {
  return new Promise((resolve, reject) => {
    const id = engine.nextId++;
    engine.pending.set(id, { resolve, reject });
    crash.computing(true);
    engine.worker.postMessage({ ...job, id });
  });
}

/** Startet das Modell neu, falls es nicht (mehr) bereit ist, und wartet darauf. */
async function ensureEngine() {
  if (engine.status === 'ready') return;
  if (engine.status === 'error') engine.status = 'none';
  const settled = new Promise((resolve) => (engine.onSettled = resolve));
  loadModel();
  await settled;
  if (engine.status !== 'ready') throw new Error(engine.error);
}

/** Nach einem Fehler im Modell (meist zu wenig Speicher) ist der Rechen-Teil nicht mehr zu gebrauchen: frisch starten. */
function restartEngine() {
  engine.careful = true;
  engine.worker?.terminate();
  setEngine('none');
  loadModel();
}

function samePcm(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Das Gehör für eine Aufnahme: Denselben Ton rechnet es nur einmal. So zählt, was schon während der
 * Aufnahme gehört wurde (workAhead), und „Nochmal auswerten“ fängt nicht von vorn an. Verglichen wird
 * jedes Sample, das Ergebnis ist also immer dasselbe wie ohne Vorarbeit.
 */
function createEar() {
  const heard = [];
  /** `ahead`: Vorarbeit, `reused`: davon in der Auswertung gebraucht */
  const ear = { ahead: false, reused: 0, letters: null };
  ear.letters = async (pcm) => {
    let entry = heard.find((h) => samePcm(h.pcm, pcm));
    if (!entry) {
      const copy = pcm.slice();
      entry = { pcm: copy, ahead: ear.ahead, result: letters(copy) };
      heard.push(entry);
    } else if (entry.ahead && !ear.ahead) {
      entry.ahead = false;
      ear.reused++;
    }
    try {
      const { frames, logProbs } = await entry.result;
      return { frames, logProbs: logProbs.slice() }; // der Abgleich schreibt hinein
    } catch (e) {
      if (heard.includes(entry)) heard.splice(heard.indexOf(entry), 1);
      if (e instanceof Error) e.fromModel = true;
      throw e;
    }
  };
  return ear;
}

function renderModelStatus() {
  const box = $('#model-status');
  const btn = $('#model-load');
  const bar = $('#model-progress');
  box.textContent = '';
  bar.hidden = true;
  btn.hidden = engine.status === 'loading' || engine.status === 'ready';
  $('#model').classList.toggle('ready', engine.status === 'ready');
  $('#model').classList.toggle('sparing', light);
  if (engine.status === 'ready') {
    box.append(`Bereit · ${mb(USED_SIZE)}${light ? ' · Sparmodus: Dein Gerät hatte zu wenig Speicher, die Aussprache wird ungenauer geprüft.' : ''}`);
  } else if (engine.status === 'loading') {
    const p = engine.progress;
    if (p?.phase === 'download') {
      box.append(`Lade Modelle … ${mb(p.loaded)} von ${mb(USED_SIZE)}`);
      bar.hidden = false;
      bar.firstElementChild.style.width = `${Math.min(100, Math.round((p.loaded / USED_SIZE) * 100))}%`;
    } else if (p?.phase === 'init') {
      box.append('Modell wird gestartet … (einige Sekunden)');
    } else {
      box.append('Modell wird vorbereitet …');
    }
  } else if (engine.status === 'error') {
    box.append(engine.error || 'Modell konnte nicht geladen werden.');
    btn.textContent = 'Nochmal';
  } else {
    box.append(`Zum Aufnehmen einmalig ${mb(USED_SIZE)} laden, am besten im WLAN.`);
    btn.textContent = 'Laden';
  }
  if (state.page && state.phase === 'idle') fitPage();
}

/** Wörter aller Verse einer Sure, [Vers - 1][Wort]. */
const wordsOf = (() => {
  const cache = new Map();
  return (surah) => {
    if (!cache.has(surah)) {
      const verses = [];
      for (const w of L.getRefWords(surah, 1, Infinity)) (verses[w.verse - 1] ??= [])[w.wordIndex] = w.display;
      cache.set(surah, verses);
    }
    return cache.get(surah);
  };
})();

/** Startstelle wählen: Ab hier wird angehört und aufgenommen. Die passende Seite erscheint. */
function select(surah, verse) {
  state.surah = surah;
  state.verses = wordsOf(surah);
  state.verse = Math.min(Math.max(1, Math.round(verse) || 1), state.verses.length);
  state.marks = null;
  state.page = L.pageOf(state.surah, state.verse);
  renderVerses();
}

// ---------------------------------------------------------------------------
// Mushaf-Seite
// ---------------------------------------------------------------------------

const surahName = (n) => state.surahs[n - 1].nameTransliterated;

function renderVerses() {
  const box = $('#verses');
  const parts = L.pageParts(state.page);
  box.textContent = '';
  for (const { surah, from, to } of parts) {
    if (from === 1) {
      box.append(el('h2', { class: 'opening', text: state.surahs[surah - 1].nameArabic }));
      if (surah !== 1 && surah !== 9) box.append(el('p', { class: 'basmala', text: L.BISMILLAH }));
    }
    const text = el('p', { class: 'vtext' });
    for (let v = from; v <= to; v++) {
      const own = surah === state.surah;
      const statuses = own ? state.marks?.get(v) : null;
      const verse = el('span', { class: own && v === state.verse ? 'v start' : 'v', 'data-surah': surah, 'data-verse': v });
      const words = wordsOf(surah)[v - 1].map((w, i) => {
        const st = statuses?.[i];
        return el('span', { class: st && st !== 'pending' ? `w ${st}` : 'w', text: w });
      });
      for (const w of words.slice(0, -1)) verse.append(w, ' ');
      // Die Versnummer steht nie allein in einer Zeile.
      verse.append(el('span', { class: 'nb' }, words.at(-1), ' ', el('span', { class: 'marker', text: L.verseMarker(v) })));
      text.append(verse, ' ');
    }
    box.append(text);
  }
  const shown = parts.some((x) => x.surah === state.surah) ? state.surah : parts[0].surah;
  $('#surah-name').textContent = surahName(shown);
  $('#surah').value = String(shown);
  $('#page-name').textContent = `Seite ${state.page}`;
  $('#page').value = String(state.page);
  $('#page-next').disabled = state.page >= L.PAGE_COUNT || $('#page').disabled;
  $('#page-back').disabled = state.page <= 1 || $('#page').disabled;
  fitPage();
}

/** Schriftgröße in px: so groß, dass die ganze Seite ohne Scrollen passt, aber nie kleiner als lesbar. */
const FONT_MIN = 16;
const FONT_MAX = 32;
let fitted = '';

function fitPage() {
  const box = $('#verses');
  const probe = el('div', { style: 'position:fixed;top:0;height:100svh;width:0;visibility:hidden' });
  document.body.append(probe);
  const screen = probe.offsetHeight || window.innerHeight;
  probe.remove();
  if (state.phase === 'idle') dockHeight = dock.offsetHeight;
  const room = Math.max(260, screen - $('#band').offsetHeight - $('#model').offsetHeight - dockHeight);
  // Beim Markieren während der Aufnahme wird oft neu gezeichnet: Dieselbe Seite behält ihre Größe.
  const key = `${state.page}:${room}:${box.clientWidth}:${document.fonts.status}`;
  if (key === fitted) return;
  fitted = key;
  box.style.minHeight = '';
  let low = FONT_MIN;
  let high = FONT_MAX;
  while (high - low > 0.25) {
    const size = (low + high) / 2;
    box.style.setProperty('--q', `${size}px`);
    if (box.offsetHeight <= room) low = size;
    else high = size;
  }
  box.style.setProperty('--q', `${low}px`);
  box.style.minHeight = `${room}px`;
}

const wordAt = (verse, wordIndex) => $('#verses').querySelector(`[data-surah="${state.surah}"][data-verse="${verse}"]`)?.querySelectorAll('.w')[wordIndex];

function showPage(page) {
  if (page < 1 || page > L.PAGE_COUNT || page === state.page) return;
  state.page = page;
  renderVerses();
  window.scrollTo({ top: 0 });
}

/** Selbst geblättert. Läuft nichts, ist der erste Vers der neuen Seite gewählt. */
function turnPage(page) {
  if (state.phase === 'recording' || page < 1 || page > L.PAGE_COUNT) return;
  const playing = window.KoranPlaces.isReciting();
  state.following = false;
  if (playing || state.phase !== 'idle') {
    showPage(page);
    return;
  }
  const first = L.pageParts(page)[0];
  select(first.surah, first.from);
  window.scrollTo({ top: 0 });
  renderIdle();
}

const dock = $('#dock');
let dockHeight = 0;

function showTemplate(id) {
  dock.className = 'dock';
  dock.textContent = '';
  dock.append(document.getElementById(id).content.cloneNode(true));
}

function renderIdle() {
  state.phase = 'idle';
  window.KoranPlaces.stop();
  showTemplate('tpl-idle');
  const ready = engine.status === 'ready';
  const hint = dock.querySelector('[data-hint]');
  const idleText = `Ab Vers ${state.verse}. Für eine andere Stelle tippe den Vers an.`;
  hint.textContent = idleText;
  const btn = dock.querySelector('[data-action="start"]');
  btn.disabled = !ready;
  btn.addEventListener('click', startRecording);
  dock.querySelector('[data-listen]').append(
    ...window.KoranPlaces.recitation(() => [state.surah, state.verse], {
      onWord: markNow,
      say: (text) => (hint.textContent = text || idleText),
      onEnd: (verse) => {
        // Angehalten: Hier geht es weiter. Ganz durchgelaufen: wieder der Anfang von vorhin.
        select(state.surah, verse ?? state.verse);
        if (state.phase === 'idle') renderIdle();
      },
    }),
  );
  window.KoranPlaces.paint();
  setControlsDisabled(false);
  fitPage();
}

/** Beim Anhören das laufende Wort markieren (`range` = [erstes, letztes] oder null) und mitblättern. */
function markNow(verse, range) {
  const page = L.pageOf(state.surah, verse);
  if (page === state.page) state.following = true;
  else if (state.following) showPage(page);
  for (const w of document.querySelectorAll('.w.now')) w.classList.remove('now');
  if (!range || page !== state.page) return;
  for (let i = range[0]; i <= range[1]; i++) wordAt(verse, i)?.classList.add('now');
  followWord({ verse, wordIndex: range[0] });
}

function setControlsDisabled(disabled) {
  for (const n of document.querySelectorAll('#surah, #page')) n.disabled = disabled;
  $('#page-next').disabled = disabled || state.page >= L.PAGE_COUNT;
  $('#page-back').disabled = disabled || state.page <= 1;
}

const ICONS = {
  mic: '<rect x="9" y="3" width="6" height="11.5" rx="3" fill="currentColor"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  retry: '<path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.5V8h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  forward: '<path d="M5 12h13M13 6.5 18.5 12 13 17.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  share: '<path d="M12 15V4M8 7.5 12 3.5l4 4M5.5 12v6.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
};

function icon(name) {
  const span = document.createElement('span');
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return span.firstChild;
}

function button(label, iconName, onClick, plain) {
  return el('button', { type: 'button', class: plain ? 'btn plain' : 'btn', onclick: onClick }, icon(iconName), label);
}

function gate(title, text, why, retry) {
  // Ohne Ergebnis gilt auch nicht, was schon während der Aufnahme markiert war.
  state.marks = null;
  renderVerses();
  dock.className = 'dock result';
  dock.textContent = '';
  dock.append(
    el('div', { class: 'gate' },
      el('h2', { text: title }),
      el('p', { text }),
      why ? el('p', { class: 'why', text: why }) : null),
    el('div', { class: 'buttons' },
      retry
        ? [button('Nochmal auswerten', 'retry', retry), button('Neu aufnehmen', 'mic', backToIdle, true)]
        : button('Nochmal', 'retry', backToIdle)),
  );
  // „Nochmal auswerten“ gehört zu genau dieser Sure und diesem Vers.
  setControlsDisabled(!!retry);
  // Auf kleinen Handys liegt das Ergebnis-Blatt sonst unterhalb des Bildschirms.
  dock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function backToIdle() {
  renderIdle();
}

/** Färbt die Wörter ein. */
function showMarks(words) {
  state.marks = new Map();
  for (const w of words) {
    if (!state.marks.has(w.verse)) state.marks.set(w.verse, []);
    state.marks.get(w.verse)[w.wordIndex] = w.status;
  }
  renderVerses();
}

function renderResult(job) {
  const summary = job.summary;
  const { title, note } = L.headline(summary);
  state.page = L.pageOf(job.surah, job.verse);
  showMarks(job.result.words);

  dock.className = 'dock result';
  dock.textContent = '';
  dock.append(
    el('div', null,
      el('h2', { class: 'r-title', text: title }),
      el('p', { class: 'r-note', text: note }),
      summary.unheard ? el('p', { class: 'r-note', text: L.unheardText(summary.unheard) }) : null,
      job.debug.lostSeconds >= LOST_WARNING_SECONDS
        ? el('p', { class: 'r-note', text: `Etwa ${Math.round(job.debug.lostSeconds)} Sekunden Ton fehlen in der Aufnahme. Einzelne Wörter können deshalb zu Unrecht markiert sein.` })
        : null),
  );

  const statuses = job.result.words.map((w) => w.status).filter((s) => s !== 'pending');
  if (summary.correct > 0) dock.append(el('div', { class: 'marks', 'aria-hidden': 'true' }, statuses.map((s) => el('i', { class: `mark ${s}` }))));

  const soundNote = el('p', { class: 'r-note', 'aria-live': 'polite' });
  const listening = {
    scope: 'jetzt',
    surah: job.surah,
    load: () => job.samples,
    say: (text) => (soundNote.textContent = text),
  };
  const showList = summary.mistakes.length > 0 && summary.correct > 0;
  if (showList) dock.append(window.KoranPlaces.list(summary.mistakes, MAX_LISTED, listening));
  if (summary.unsure.length > 0) {
    dock.append(
      el('p', { class: 'r-note', text: 'Nicht sicher erkannt, zählt nicht als Fehler:' }),
      window.KoranPlaces.list(summary.unsure.map((w) => ({ ...w, kind: 'unsure' })), MAX_UNSURE, listening),
    );
  }
  dock.append(soundNote);
  if (showList) {
    dock.append(
      el('div', { class: 'legend', 'aria-label': 'Legende: grüner Punkt heißt richtig, rote Raute falsch, offene blaue Raute Aussprache prüfen, leerer Ring ausgelassen.' },
        [['correct', 'richtig'], ['wrong', 'falsch'], ['vowel', 'Aussprache prüfen'], ['missing', 'ausgelassen']]
          .filter(([kind]) => kind === 'correct' || statuses.includes(kind))
          .map(([kind, label]) => el('span', null, el('i', { class: `mark ${kind}` }), label))),
    );
  }
  if (showList || summary.unsure.length > 0) {
    dock.append(el('p', { class: 'r-note small', text: '„Du“ spielt deine Aufnahme an dieser Stelle, „Richtig“ die richtige Aussprache.' }));
    window.KoranPlaces.paint();
  }

  const buttons = el('div', { class: 'buttons' });
  const next = job.nextVerse;
  const again = () => { state.marks = null; renderVerses(); renderIdle(); };
  const goto = (v) => { setVerse(v); renderIdle(); };
  if (next === null) {
    buttons.append(button('Sure von vorn', 'retry', () => goto(1)), button('Nochmal', 'retry', again, true));
  } else if (next === job.verse) {
    buttons.append(button(`Nochmal ab Vers ${job.verse}`, 'retry', again));
    const skip = L.nextStartVerse(job.result, state.verses.length, job.verse);
    if (skip !== null) buttons.append(button(`Trotzdem weiter ab Vers ${skip}`, 'forward', () => goto(skip), true));
  } else {
    buttons.append(button(`Weiter ab Vers ${next}`, 'forward', () => goto(next)), button(`Nochmal ab Vers ${job.verse}`, 'retry', again, true));
  }
  const sendNote = el('p', { class: 'r-note', 'aria-live': 'polite' });
  if (job.blob) buttons.append(button('Aufnahme verschicken', 'share', () => window.KoranRecordings.share(job, (text) => (sendNote.textContent = text)), true), sendNote);
  dock.append(el('p', { class: 'r-note', text: L.RESULT_CAVEAT }), buttons);
  setControlsDisabled(false);
  dock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderTech(job) {
  const list = $('#tech-list');
  list.textContent = '';
  const add = (k, v, cls) => list.append(el('dt', { text: k }), el('dd', { class: cls, text: v }));
  const d = job.debug;
  add('Modell', 'quran-fastconformer-ctc-ar, Muaalem, Tajweed v2, Tilawa v6 (int8)');
  const { threads } = engine;
  add('Kerne', `${threads} von ${navigator.hardwareConcurrency || '?'}${window.crossOriginIsolated ? '' : ' (mehr gibt der Browser hier nicht frei)'}`);
  add('Rechenzeit', `${sec(job.recognitionSeconds)} für ${sec(d.audioSeconds)} Ton`);
  add('Gesamt', sec(job.totalSeconds));
  add('Aufnahme', `${sec(d.audioSeconds)} · ${job.mime} · ${Math.round(job.uploadBytes / 1024)} KB`);
  add('Verlorener Ton', sec(Math.max(0, d.lostSeconds)));
  add('Stücke', d.ahead ? `${d.parts} (${d.ahead}-mal schon während der Aufnahme gehört)` : String(d.parts));
  add('Live markiert', d.live.steps ? `${d.live.steps} Schritte, längster ${sec(d.live.slowestMs / 1000)}${d.live.state === 'paused' ? ', dann aus' : ''}` : 'nein');
  add('Lücken nachgehört', String(d.gaps));
  add('Zweiter Blick', `${d.looks} Ausschnitte`);
  add('Lautstärke', `max. RMS ${d.peakRms} (unter ${L.TOO_QUIET_RMS} = zu leise)`);
  if (job.reason) add('Nichts erkannt', job.reason);
  add('Roh-Text', d.rawTranscript || '(leer)', 'ar');
  $('#tech').hidden = false;
}

// ---------------------------------------------------------------------------
// Aufnahme (MediaRecorder; iPhone Safari liefert audio/mp4)
// ---------------------------------------------------------------------------

/**
 * So lange läuft die Aufnahme nach „Stopp“ weiter. Was man kurz vor dem Tippen spricht, steckt noch im
 * Mikrofon-Puffer des Handys, und ein angefangenes Ton-Paket (bis 60 ms) wirft der Browser beim Stoppen weg.
 * Ohne Nachlauf fehlte so das Ende des letzten Worts.
 */
const TAIL_MS = 500;
/** Kommt so lange kein Ton an, fordert die Seite trotzdem zum Rezitieren auf (sehr leises Mikrofon). */
const FIRST_SOUND_MS = 1000;

let rec = null;

function pickMime() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  for (const t of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return '';
}

async function startRecording() {
  if (state.phase !== 'idle') return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    gate('Aufnahme geht hier nicht', 'Dieser Browser kann nicht aufnehmen. Bitte öffne die Seite in Safari (ab iOS 14.3) oder Chrome.', null);
    return;
  }
  state.phase = 'starting';
  setControlsDisabled(true);
  window.KoranPlaces.silence();
  window.KoranPlaces.dropContext();
  if (navigator.audioSession) navigator.audioSession.type = 'auto'; // 'playback' (places.js) sperrt das Mikrofon
  window.__lastJob = null; // hält den Ton der letzten Aufnahme
  // AudioContext im Tipp erzeugen (iOS verlangt eine Nutzeraktion).
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = AC ? new AC() : null;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    ctx?.close();
    state.phase = 'idle';
    const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    gate(
      'Mikrofon ist nicht erlaubt',
      denied
        ? 'Erlaube das Mikrofon für diese Seite (Safari: „aA“ in der Adressleiste → Website-Einstellungen → Mikrofon) und tippe dann auf „Nochmal“.'
        : 'Es wurde kein Mikrofon gefunden.',
      e && e.name ? `(${e.name})` : null,
    );
    return;
  }
  const mime = pickMime();
  let recorder;
  try {
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 128000 } : { audioBitsPerSecond: 128000 });
  } catch {
    recorder = new MediaRecorder(stream);
  }
  const chunks = [];
  recorder.addEventListener('dataavailable', (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    if (rec) workAhead(rec);
  });
  // Gleich beim Start: Endet die Aufnahme von selbst (Anruf, Headset weg), ist das Ereignis später schon vorbei.
  const stopped = new Promise((resolve) => recorder.addEventListener('stop', resolve, { once: true }));
  stopped.then(stopRecording);
  rec = { stopped, recorder, stream, chunks, ctx, mime, startedAt: Date.now(), timer: null, raf: 0, ear: createEar(), aheadFrom: 0, aheadBusy: false, live: { state: 'off', steps: 0, slowestMs: 0, job: null } };
  const mine = rec;
  recorder.start(1000);
  state.phase = 'recording';
  showTemplate('tpl-recording');
  dock.querySelector('[data-action="stop"]').addEventListener('click', stopRecording);
  const timeEl = dock.querySelector('[data-time]');
  const hint = dock.querySelector('[data-hint]');
  const listening = () => {
    if (hint.dataset.hint === 'an') return;
    hint.dataset.hint = 'an';
    hint.textContent = LIVE_HINTS[mine.live.state];
  };
  if (!ctx) listening();
  rec.timer = setInterval(() => {
    const ms = Date.now() - rec.startedAt;
    timeEl.textContent = formatTime(ms);
    if (ms >= FIRST_SOUND_MS) listening();
    if (ms >= MAX_RECORD_MS) stopRecording();
  }, 250);
  // Pegelanzeige
  if (ctx) {
    try {
      if (ctx.state === 'suspended') await ctx.resume();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      markLive(mine, src, an);
      const buf = new Float32Array(an.fftSize);
      const level = dock.querySelector('[data-level]');
      const tick = () => {
        if (!rec || state.phase !== 'recording') return;
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        if (rms > 0) listening();
        level.style.transform = `scale(${1 + Math.min(0.2, rms * 1.6)})`;
        rec.raf = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* ohne Pegel */
    }
  }
}

async function stopRecording() {
  if (!rec || state.phase !== 'recording') return;
  const r = rec;
  state.phase = 'uploading';
  clearInterval(r.timer);
  cancelAnimationFrame(r.raf);
  showTemplate('tpl-busy');
  dock.querySelector('[data-progress]').textContent = 'Aufnahme wird beendet …';
  // Hat die Aufnahme von selbst geendet, gibt es keinen Nachlauf mehr.
  if (r.recorder.state !== 'inactive') await Promise.race([r.stopped, new Promise((ok) => setTimeout(ok, TAIL_MS))]);
  const wallSeconds = (Date.now() - r.startedAt) / 1000;
  try {
    r.recorder.stop();
  } catch {
    /* schon gestoppt */
  }
  await r.stopped;
  r.stream.getTracks().forEach((t) => t.stop());
  r.ctx?.close().catch(() => {});
  rec = null;
  const { blob, mime } = recordedSoFar(r);
  recognize({ blob, mime, wallSeconds, ear: r.ear, live: r.live });
}

function recordedSoFar(r) {
  const mime = r.recorder.mimeType || r.mime || (r.chunks[0] && r.chunks[0].type) || 'application/octet-stream';
  return { blob: new Blob(r.chunks, { type: mime }), mime };
}

/** Das Ende der bisherigen Aufnahme ist noch in Arbeit (angefangenes Paket, Filter): nicht verwenden. */
const UNSETTLED_SAMPLES = L.msToSamples(1000);
/** Liegt so viel Ton hinter einem Stückanfang, ändert sich das Stück nicht mehr (planChunks). */
const SETTLED_SAMPLES = L.msToSamples(L.CHUNK_MAX_MS + L.CHUNK_TAIL_MIN_MS);

/**
 * Aus, bis es auf echten Handys geprüft ist (`?vorarbeit=1`): Auf einem ausgelasteten Rechner gingen der
 * Aufnahme dabei bis zu 0,5 s Ton verloren, sonst etwa 0,1 s. Verlorener Ton macht richtige Wörter rot.
 */
const WORK_AHEAD = new URLSearchParams(location.search).get('vorarbeit') === '1';

/**
 * Hört fertige Stücke einer langen Aufnahme schon an, während sie noch läuft. Die Auswertung danach
 * übernimmt nur, was Sample für Sample gleich ist (createEar). Klappt hier etwas nicht, dauert es nur so
 * lange wie sonst.
 */
async function workAhead(r) {
  const recording = () => state.phase === 'recording';
  if (!WORK_AHEAD || r.aheadBusy || !recording()) return;
  if (L.msToSamples(Date.now() - r.startedAt) < r.aheadFrom + SETTLED_SAMPLES + UNSETTLED_SAMPLES) return;
  r.aheadBusy = true;
  try {
    const all = await decodeTo16k(recordedSoFar(r).blob);
    const samples = all.subarray(0, Math.max(0, all.length - UNSETTLED_SAMPLES));
    for (const [from, to] of L.planChunks(samples)) {
      if (from < r.aheadFrom) continue;
      if (!recording() || samples.length - from < SETTLED_SAMPLES) break;
      r.aheadFrom = to;
      r.ear.ahead = true;
      let looking = false;
      await L.recognizeRecitation({
        samples: samples.subarray(from, to),
        surah: state.surah,
        startVerse: state.verse,
        letters: r.ear.letters,
        cancelled: () => looking || !recording(),
        onProgress: (p) => {
          // Auffällige Wörter erst am Schluss: Dafür braucht der Abgleich die ganze Aufnahme.
          looking = p.step === 'recheck';
          if (looking) throw new Error('genug vorgearbeitet');
        },
      }).catch((e) => {
        if (!looking) throw e;
      });
    }
    r.aheadBusy = false;
  } catch {
    // aheadBusy bleibt gesetzt: Dieser Browser kann die halbe Aufnahme nicht lesen, kein zweiter Versuch.
  }
}

// ---------------------------------------------------------------------------
// Wörter schon während der Aufnahme markieren – wie in der App (src/components/useRecitationSession.ts)
// ---------------------------------------------------------------------------

/** Etwa in diesem Takt wird neuer Ton angehört. Rechnet ein Schritt zweimal hintereinander länger als `LIVE_MAX_STEP_MS`, geht es aus. */
const LIVE_STEP_MS = 2500;
const LIVE_MAX_STEP_MS = 6000;
/** Auf langsamen Handys: höchstens so viel Ton auf einmal. */
const LIVE_SHORT_TAIL_MS = 8000;
let liveSlow = 0;
/** Kommt so lange kein Ton an, wird erst nach dem Stopp markiert. */
const LIVE_NO_AUDIO_MS = 8000;
const LIVE_HINTS = {
  off: 'Lies einfach los. Tippe auf Stopp, wenn du fertig bist.',
  on: 'Lies einfach los. Hinweise zur Aussprache kommen nach dem Stopp.',
  paused: 'Lies einfach weiter. Die Fehler siehst du nach dem Stopp.',
};

/**
 * War das Gerät in zwei Aufnahmen zu langsam oder ist das Modell gescheitert, bleibt es bis zum Neuladen aus, nach einem Absturz der
 * Seite auch (`light`). `?live=0` zum Vergleichen, z. B. von „Verlorener Ton“.
 */
let liveBlocked = light || new URLSearchParams(location.search).get('live') === '0';

/**
 * Gibt den Ton des Mikrofons in Päckchen weiter. Aus der Aufnahme selbst ginge das nicht sparsam: Safari kann eine
 * angefangene mp4-Datei nur von vorn lesen, also bei jedem Schritt alles.
 */
const TAP_CODE = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.clear(); }
  clear() { this.pack = new Float32Array(4096); this.used = 0; }
  process([[samples]]) {
    if (!samples) return true;
    this.pack.set(samples, this.used);
    this.used += samples.length;
    if (this.used === this.pack.length) {
      this.port.postMessage(this.pack, [this.pack.buffer]);
      this.clear();
    }
    return true;
  }
});`;

/** Hängt sich an die Pegelanzeige (`an`). `read` liefert den neuen Ton seit dem letzten Aufruf (16 kHz). */
async function tapMicrophone(ctx, src, an) {
  const url = URL.createObjectURL(new Blob([TAP_CODE], { type: 'text/javascript' }));
  await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
  const tap = new AudioWorkletNode(ctx, 'tap', { channelCount: 1, channelCountMode: 'explicit' });
  let packs = [];
  tap.port.onmessage = ({ data }) => packs.push(data);
  src.connect(tap);
  tap.connect(an); // gibt nur Stille weiter; ohne Abnehmer liefe es nicht

  const rate = ctx.sampleRate;
  const unit = rate / 25; // 40 ms: bei jeder üblichen Rate eine ganze Zahl Samples
  const unit16k = L.PCM_SAMPLE_RATE / 25;
  return {
    async read() {
      const total = packs.reduce((n, p) => n + p.length, 0);
      const units = Math.floor(total / unit);
      if (units < 3) return new Int16Array(0);
      const all = new Float32Array(total);
      let at = 0;
      for (const p of packs) {
        all.set(p, at);
        at += p.length;
      }
      // Am Rand rechnet der Browser beim Umwandeln ungenau: Das erste und letzte Stück zählen erst beim nächsten Mal.
      packs = [all.slice((units - 2) * unit)];
      const buffer = new AudioBuffer({ length: units * unit, sampleRate: rate });
      buffer.copyToChannel(all.subarray(0, units * unit), 0);
      return (await to16k(buffer)).slice(unit16k, (units - 1) * unit16k);
    },
    close() {
      tap.port.onmessage = null;
      packs = [];
      src.disconnect(tap);
      tap.disconnect();
    },
  };
}

/**
 * Färbt die Wörter, während die Aufnahme läuft. Das ist nur eine Anzeige: Die Auswertung nach dem Stopp fängt von
 * vorn an und ersetzt sie. Klappt hier etwas nicht oder ist das Gerät zu langsam, geht die Aufnahme normal weiter.
 */
async function markLive(r, src, an) {
  if (liveBlocked) return;
  const alive = () => rec === r && state.phase === 'recording';
  const say = (status) => {
    r.live.state = status;
    const hint = alive() && dock.querySelector('[data-hint="an"]');
    if (hint) hint.textContent = LIVE_HINTS[status];
  };
  let mic = null;
  try {
    mic = await tapMicrophone(r.ctx, src, an);
    if (!alive()) return;
    say('on');
    const hear = async (samples) => {
      // Nach dem Stopp nichts mehr anfangen, das Modell gehört dann der Auswertung.
      if (!alive()) throw new Error('Aufnahme ist zu Ende');
      const { audio, pcm } = await L.hear((sound) => (r.live.job = letters(sound)), samples);
      r.live.job = null;
      return { ...audio, pcm };
    };
    const transcriber = new L.LiveTranscriber(
      { readNew: mic.read, hear, aligner: new L.LiveAligner(state.surah, state.verse, hear), now: () => performance.now() },
      { maxStepMs: LIVE_MAX_STEP_MS, ...(liveSlow > 0 ? { maxTailMs: LIVE_SHORT_TAIL_MS } : {}) },
    );
    let feedback = L.INITIAL_LIVE_FEEDBACK;
    let lastAudioAt = performance.now();
    let wait = LIVE_STEP_MS;
    for (;;) {
      await new Promise((ok) => setTimeout(ok, wait));
      if (!alive()) return;
      const startedAt = performance.now();
      const step = await transcriber.step();
      if (!alive()) return;
      r.live.steps++;
      r.live.slowestMs = Math.max(r.live.slowestMs, step.processingMs);
      if (step.newAudioMs > 0) lastAudioAt = startedAt;
      else if (startedAt - lastAudioAt > LIVE_NO_AUDIO_MS) throw new Error('kein Ton');
      if (transcriber.tooSlow) {
        // Beim nächsten Mal mit kürzeren Stücken; erst wenn auch das nicht reicht, bleibt es aus.
        liveSlow++;
        if (liveSlow > 1) liveBlocked = true;
        throw new Error(`zu langsam: ${Math.round(step.processingMs)} ms je Schritt`);
      }
      // Auch ohne neuen Ton weiterzählen: Ein Fehler muss in zwei Zwischenständen hintereinander auftauchen.
      if (step.evaluation?.correctCount > 0) {
        const update = L.updateLiveFeedback(feedback, step.evaluation);
        feedback = update.state;
        showMarks(update.display.words);
        const last = update.display.words.findLast((w) => w.status !== 'pending');
        if (last) followWord(last);
      }
      wait = Math.max(0, LIVE_STEP_MS - (performance.now() - startedAt));
    }
  } catch (e) {
    if (!alive()) return; // Ist das Modell gerade gescheitert, merkt es `recognize` an `live.job`.
    if (r.live.job) {
      // Gleich neu starten, damit der Stopp nicht am kaputten Modell scheitert.
      r.live.job = null;
      liveBlocked = true;
      restartEngine();
    }
    console.warn('Markieren während der Aufnahme ist aus:', e);
    say('paused');
  } finally {
    mic?.close();
  }
}

/** Läuft mit: Kommt das zuletzt gelesene Wort dem Aufnahme-Knopf zu nahe, rückt es weiter nach oben. Auch mitten im Vers. */
function followWord({ verse, wordIndex }) {
  showPage(L.pageOf(state.surah, verse));
  const word = wordAt(verse, wordIndex);
  if (!word) return;
  const { top, bottom } = word.getBoundingClientRect();
  const end = dock.getBoundingClientRect().top;
  const start = $('#band').getBoundingClientRect().bottom;
  if (top >= start && bottom <= end) return;
  window.scrollBy({ top: top - start - 20, behavior: 'smooth' });
}

// ---------------------------------------------------------------------------
// Erkennung im Browser – derselbe Ablauf wie in der App (src/recitation/acoustic/recognize.ts)
// ---------------------------------------------------------------------------

/** Aufnahme (mp4/webm) → Int16-Samples, 16 kHz mono – wie die App aufnimmt. */
async function decodeTo16k(blob) {
  // Dekodieren mit einem OfflineAudioContext: braucht keine laufende Audio-Ausgabe (iOS).
  const data = await blob.arrayBuffer();
  const decoder = new OfflineAudioContext(1, 1, 48000);
  const decoded = await new Promise((resolve, reject) => {
    const p = decoder.decodeAudioData(data, resolve, reject);
    if (p && p.then) p.then(resolve, reject);
  });
  return to16k(decoded);
}

/** Nicht dem Browser überlassen, der macht dabei Störgeräusche (src/speech/resample.ts). */
function to16k(audioBuffer) {
  return L.to16k(Array.from({ length: audioBuffer.numberOfChannels }, (_, c) => audioBuffer.getChannelData(c)), audioBuffer.sampleRate);
}

/** Was das Buchstaben-Modell frei mitgeschrieben hätte – nur Anzeige unter „Technische Details“. */
function greedyText(logProbs, frames) {
  let out = '';
  let previous = -1;
  for (let t = 0; t < frames; t++) {
    let best = 0;
    for (let v = 1; v < L.CTC_VOCAB_SIZE; v++) if (logProbs[t * L.CTC_VOCAB_SIZE + v] > logProbs[t * L.CTC_VOCAB_SIZE + best]) best = v;
    if (best !== previous && best !== L.CTC_BLANK) out += L.CTC_CHARS[best];
    previous = best;
  }
  return out.trim();
}

const NOTHING = {
  short: 'Aufnahme kürzer als 0,6 s',
  quiet: 'zu leise (unter der Schwelle der App)',
  noMatch: 'Aufnahme passt zu keinem Wort ab diesem Vers',
};

/** Ab so viel verlorenem Ton (Handy überlastet) weist die Seite darauf hin. */
const LOST_WARNING_SECONDS = 1;

/** `take`: { blob, mime, wallSeconds, ear, live } */
async function recognize(take) {
  const { blob, mime, wallSeconds, ear, live } = take;
  state.phase = 'transcribing';
  ear.ahead = false;
  const t0 = performance.now();
  const seconds = () => (performance.now() - t0) / 1000;
  const job = { surah: state.surah, verse: state.verse, uploadBytes: blob.size, mime, debug: { live, parts: 0, gaps: 0, looks: 0 } };
  let title = 'Wird ausgewertet …';
  let step = '';
  const showStep = () => {
    dock.querySelector('[data-progress]').textContent = `${step}${Math.round(seconds())} s`;
    dock.querySelector('[data-title]').textContent = title;
  };
  let tick = null;
  try {
    const samples = await decodeTo16k(blob);
    // Der letzte Live-Schritt rechnet vielleicht noch, davor kommt hier ohnehin nichts dran.
    await live.job?.catch(() => {
      liveBlocked = true;
      restartEngine();
    });
    live.job = null;
    if (engine.status !== 'ready') {
      dock.querySelector('[data-progress]').textContent = 'Sprachmodell wird neu gestartet …';
      await ensureEngine();
    }
    job.blob = blob; // für „Aufnahme verschicken“
    job.samples = samples; // für „Du“; mit dem Ergebnis verschwindet auch der Ton
    job.debug.audioSeconds = L.samplesToMs(samples.length) / 1000;
    job.debug.lostSeconds = Math.round((wallSeconds - job.debug.audioSeconds) * 100) / 100;
    job.debug.peakRms = Math.round(L.frameRms(samples).reduce((a, b) => Math.max(a, b), 0));
    const decoded = seconds();
    tick = setInterval(showStep, 250);
    const raw = []; // je Teil ein Text, nachgehörte Lücken in Klammern
    let part = 0; // so viele Einträge muss `raw` nach dem aktuellen Teil mindestens haben
    const outcome = await L.recognizeRecitation({
      samples,
      surah: job.surah,
      startVerse: job.verse,
      ears: light || engine.careful ? undefined : ears, // nach einem Speicherfehler nur das Buchstaben-Modell
      letters: async (pcm) => {
        const heard = await ear.letters(pcm);
        const text = greedyText(heard.logProbs, heard.frames);
        if (raw.length < part) raw.push(text);
        else if (job.debug.looks === 0) {
          job.debug.gaps++;
          raw.push(`[${text}]`);
        }
        return heard;
      },
      onProgress: (p) => {
        if (p.step === 'listen') {
          job.debug.parts = p.parts;
          part = raw.length + 1;
          step = p.parts > 1 ? `Teil ${p.part} von ${p.parts} · ` : '';
        } else {
          job.debug.looks = p.look;
          title = 'Höre genau hin …';
          // Solange der App-Code die Zahl der Wörter nicht nennt, bleibt es bei der Zahl der Ausschnitte.
          step = p.words ? `Wort ${p.word} von ${p.words} · ` : `Auffällige Wörter, ${p.look}. Ausschnitt · `;
        }
        showStep();
      },
    });
    clearInterval(tick);
    job.debug.rawTranscript = raw.join(' | ');
    job.debug.ahead = ear.reused;
    if (outcome.kind === 'result') {
      job.result = outcome.result;
      job.toVerse = outcome.toVerse;
    } else job.reason = NOTHING[outcome.reason];
    job.recognitionSeconds = seconds() - decoded;
    job.totalSeconds = seconds();
    window.__lastJob = job; // für automatische Tests
    renderTech(job);
    if (job.result) {
      job.summary = L.summarizeResult(job.result);
      job.nextVerse = L.nextStartVerse(job.result, state.verses.length);
      renderResult(job);
      const first = job.result.words.find((w) => w.status !== 'pending');
      if (first) {
        window.KoranRecordings.save(blob, {
          surah: job.surah,
          title: `${state.surahs[job.surah - 1].nameTransliterated} ab Vers ${first.verse}`,
          detail: `${job.summary.correct} von ${job.summary.recited} richtig`,
          mistakes: L.savedMistakes(job.summary),
        });
      }
    } else {
      const empty = L.emptyMessage(outcome.reason, job.verse);
      gate(empty.title, empty.text, `Nichts erkannt: ${job.reason}`);
    }
  } catch (e) {
    clearInterval(tick);
    const message = e instanceof Error ? e.message : String(e);
    if (e?.fromModel) restartEngine();
    window.__lastJob = { error: message };
    gate(
      'Das hat nicht geklappt',
      'Deine Aufnahme ist noch da. Du kannst sie nochmal auswerten, ohne neu zu rezitieren.',
      message ? `(${message})` : null,
      () => {
        showTemplate('tpl-busy');
        recognize(take);
      },
    );
  }
}

// ---------------------------------------------------------------------------
// Bedienelemente
// ---------------------------------------------------------------------------

function setVerse(v) {
  select(state.surah, v);
  if (state.phase === 'idle') renderIdle();
}

/** Pflicht-Hinweis beim ersten Besuch, danach steht er unten auf der Seite. */
function showNotice() {
  const KEY = 'koran.noticeSeen';
  try {
    if (localStorage.getItem(KEY) === '1') return;
  } catch {
    /* privater Tab: jedes Mal zeigen */
  }
  const first = $('#first');
  $('#first-text').append(...$('#ai-notice').cloneNode(true).childNodes);
  first.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#first-ok').addEventListener('click', () => {
    first.hidden = true;
    document.body.style.overflow = '';
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* dann kommt er beim nächsten Mal wieder */
    }
  });
  $('#first-title').focus({ preventScroll: true });
}

function setupControls() {
  const select = $('#surah'); // Auswahlfeld, nicht die Funktion select()
  for (const s of state.surahs) {
    select.append(el('option', { value: String(s.number), text: `${s.number}. ${s.nameTransliterated} · ${s.nameArabic}` }));
  }
  select.addEventListener('change', () => jump(Number(select.value), 1));
  const pages = $('#page');
  for (let p = 1; p <= L.PAGE_COUNT; p++) pages.append(el('option', { value: String(p), text: `Seite ${p} · ${surahName(L.pageParts(p)[0].surah)}` }));
  pages.addEventListener('change', () => turnPage(Number(pages.value)));
  $('#page-next').addEventListener('click', () => turnPage(state.page + 1));
  $('#page-back').addEventListener('click', () => turnPage(state.page - 1));

  const box = $('#verses');
  box.addEventListener('click', (e) => {
    const verse = e.target.closest('.v');
    if (verse && state.phase === 'idle') jump(Number(verse.dataset.surah), Number(verse.dataset.verse));
  });
  // Wischen wie im Buch: nach rechts zur nächsten Seite.
  let touch = null;
  box.addEventListener('touchstart', (e) => (touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null), { passive: true });
  box.addEventListener('touchend', (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) turnPage(state.page + (dx > 0 ? 1 : -1));
  }, { passive: true });
  const refit = () => fitPage();
  window.addEventListener('resize', refit);
  document.fonts.ready.then(refit);
}

/** An eine andere Stelle. Läuft gerade die Rezitation, geht sie dort weiter. */
function jump(surah, verse) {
  const playing = window.KoranPlaces.isReciting();
  if (playing) window.KoranPlaces.stop();
  select(surah, verse);
  renderIdle();
  if (playing) dock.querySelector('.listen.ear').click();
}

function init() {
  state.surahs = L.getSurahs();
  const params = new URLSearchParams(location.search);
  const s = Number(params.get('sure'));
  if (s >= 1 && s <= 114) state.surah = s;
  const v = Number(params.get('vers'));
  const p = Number(params.get('seite'));
  setupControls();
  showNotice();
  if (p >= 1 && p <= L.PAGE_COUNT) state.surah = L.pageParts(p)[0].surah;
  select(state.surah, p >= 1 && p <= L.PAGE_COUNT ? L.pageParts(p)[0].from : v >= 1 ? v : 1);
  renderIdle();
  $('#model-load').addEventListener('click', loadModel);
  isCached().then((cached) => (cached ? loadModel() : renderModelStatus()));
  const b = window.KORAN_BUILD;
  $('#build').textContent = `App-Stand ${b.appCommit} · gebaut ${b.builtAt.slice(0, 10)} · ONNX Runtime ${b.onnxruntime} (WebAssembly)`;
}

init();
