/* Testseite der Koran-App – Oberfläche (ohne Framework). Texte und Regeln wie in der App:
 * Ergebnis-Überschrift: src/components/ResultSummary.tsx (headline, MistakeLine, Legend, WordBar)
 * „Nichts erkannt“:      src/components/RecitePanel.tsx (Phase "empty")
 * Wort-Markierung:       src/components/VerseText.tsx (markStyle) */
'use strict';

const $ = (sel) => document.querySelector(sel);
const MAX_LISTED = 8; // wie ResultSummary.tsx
const MAX_RECORD_MS = 5 * 60 * 1000;
const POLL_MS = 1000;

const state = {
  surahs: [],
  surah: 1,
  verse: 1,
  model: 'neu',
  verses: [], // Wörter je Vers (Index 0 = Vers 1)
  shownUntil: 0,
  marks: null, // Map verse → statuses[]
  phase: 'idle',
  status: null,
};

const ARABIC_INDIC = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
/** wie verseMarker() in src/state/format.ts */
function verseMarker(n) {
  return '\uFD3F' + String(n).split('').map((d) => ARABIC_INDIC[Number(d)] ?? d).join('') + '\uFD3E';
}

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

/** Gleiche Modelldateien wie die App. `?modellquelle=lokal` nur für Tests am Rechner (serve.mjs). */
const MODEL_BASE =
  new URLSearchParams(location.search).get('modellquelle') === 'lokal'
    ? new URL('models/', location.href).href
    : 'https://huggingface.co/KoranApp/koran-app-models/resolve/main/';
const LOCAL_MODELS = MODEL_BASE.startsWith(location.origin);
const MODELS = {
  // Buchstaben-Modell: prüft den erwarteten Text direkt am Ton (src/recitation/acoustic). Feste Version.
  neu: {
    id: 'neu',
    label: 'Neu',
    letters: true,
    url: LOCAL_MODELS
      ? MODEL_BASE + 'model_int8.onnx'
      : 'https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar/resolve/8610befc93003013c54570f3c0b5319111dc0d35/onnx/model_int8.onnx',
    size: 173847393,
  },
  turbo: { id: 'turbo', label: 'Genau (Turbo)', url: MODEL_BASE + 'quran-turbo-q5_0-v1.bin', size: 574041195 },
  small: { id: 'small', label: 'Schnell (Small)', url: MODEL_BASE + 'quran-small-q8_0-v1.bin', size: 264464624 },
};

/** Mehrere Threads gehen nur mit SharedArrayBuffer (Seite direkt geöffnet, COOP/COEP). */
const MULTI_THREAD = self.crossOriginIsolated === true && typeof SharedArrayBuffer !== 'undefined';
/** wie whisper.rn: 4 Kerne → 2 Threads, sonst höchstens 4 */
const HC = navigator.hardwareConcurrency || 4;
const THREADS = MULTI_THREAD ? (HC === 4 ? 2 : Math.max(1, Math.min(4, HC))) : 1;

const engine = {
  worker: null,
  model: null, // geladenes Modell
  status: 'none', // none | loading | ready | error
  error: null,
  pending: new Map(),
  nextId: 1,
  info: '',
  loadSeconds: null,
  cached: false,
};

function mb(bytes) {
  return `${Math.round(bytes / 1e6)} MB`;
}

async function isCached(model) {
  try {
    const cache = await caches.open('koran-models-v1');
    return !!(await cache.match(model.url));
  } catch {
    return false;
  }
}

let embedded = null;
/**
 * Ein-Thread-Variante (eingebettete Seite): Worker und WebAssembly stecken in index.html
 * (build.mjs). Safari schickt im iframe auf huggingface.co keinen Zugangsnachweis mit, jede
 * nachgeladene Datei eines privaten Space endet dort mit 401.
 * Mehr-Thread-Variante (direkte Adresse): eigene Datei, ?__sign=… wird weitergereicht.
 */
async function createLetterWorker() {
  const gz = Uint8Array.from(atob($('#wasm-ort-gz').textContent.trim()), (c) => c.charCodeAt(0));
  const wasmBinary = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const js = URL.createObjectURL(new Blob([$('#worker-letter').textContent], { type: 'text/javascript' }));
  return { worker: new Worker(js, { type: 'module' }), wasmBinary };
}

async function createWorker(model) {
  if (model.letters) return createLetterWorker();
  if (MULTI_THREAD) {
    const sign = new URLSearchParams(location.search).get('__sign');
    const query = sign ? `?__sign=${encodeURIComponent(sign)}` : '';
    return { worker: new Worker(`whisper/koran-whisper-mt.js${query}`) };
  }
  if (!embedded) {
    const bytes = Uint8Array.from(atob($('#wasm-st').textContent.trim()), (c) => c.charCodeAt(0));
    embedded = {
      js: URL.createObjectURL(new Blob([$('#worker-st').textContent], { type: 'text/javascript' })),
      wasm: URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' })),
    };
  }
  return { worker: new Worker(embedded.js), wasmUrl: embedded.wasm };
}

async function loadModel(id) {
  const model = MODELS[id];
  if (engine.model === id && (engine.status === 'ready' || engine.status === 'loading')) return;
  // Modellwechsel: neuer Worker → frischer Speicher (WASM-Speicher schrumpft nie).
  if (engine.worker) engine.worker.terminate();
  engine.worker = null;
  for (const p of engine.pending.values()) p.reject(new Error('Modell gewechselt'));
  engine.pending.clear();
  engine.model = id;
  engine.status = 'loading';
  engine.error = null;
  engine.progress = null;
  let created;
  try {
    created = await createWorker(model);
  } catch (e) {
    if (engine.model !== id) return;
    engine.status = 'error';
    engine.error = `Der Rechen-Teil der Seite startet nicht (${e instanceof Error ? e.message : e}). Bitte iOS aktualisieren (mindestens 16.4).`;
    renderModelStatus();
    return;
  }
  const { worker, wasmUrl, wasmBinary } = created;
  // Währenddessen wurde ein anderes Modell gewählt oder dasselbe nochmal gestartet.
  if (engine.model !== id || engine.worker) return worker.terminate();
  engine.worker = worker;
  worker.onmessage = (ev) => {
    if (engine.worker !== worker) return;
    const m = ev.data;
    if (m.type === 'progress') {
      engine.progress = m;
      renderModelStatus();
    } else if (m.type === 'ready') {
      engine.status = 'ready';
      engine.info = m.info;
      engine.loadSeconds = m.seconds;
      engine.cached = m.cached;
      renderModelStatus();
      if (state.phase === 'idle') renderIdle();
    } else if (m.type === 'result' || (m.type === 'error' && m.id)) {
      const p = engine.pending.get(m.id);
      engine.pending.delete(m.id);
      if (!p) return;
      if (m.type === 'result') p.resolve(m);
      else p.reject(new Error(m.message));
    } else if (m.type === 'error') {
      engine.status = 'error';
      engine.error = m.message;
      renderModelStatus();
      if (state.phase === 'idle') renderIdle();
    }
  };
  worker.onerror = (e) => {
    if (engine.worker !== worker) return;
    engine.status = 'error';
    engine.error = e.message || 'Der Rechen-Teil der Seite ist abgestürzt (zu wenig Speicher?).';
    renderModelStatus();
  };
  worker.postMessage({ type: 'load', model, threads: THREADS, multiThread: MULTI_THREAD, wasmUrl, wasmBinary }, wasmBinary ? [wasmBinary] : []);
  renderModelStatus();
  if (state.phase === 'idle') renderIdle();
}

function whisperChunk(pcm) {
  return new Promise((resolve, reject) => {
    const id = engine.nextId++;
    engine.pending.set(id, { resolve, reject });
    const o = L.TRANSCRIBE_OPTIONS;
    engine.worker.postMessage(
      { type: 'transcribe', id, pcm, language: o.language, temperature: o.temperature ?? 0, temperatureInc: o.temperatureInc ?? 0.2 },
      [pcm.buffer],
    );
  });
}

/** Buchstaben-Wahrscheinlichkeiten eines Stücks (Int16, 16 kHz). */
function letterChunk(pcm) {
  return new Promise((resolve, reject) => {
    const id = engine.nextId++;
    engine.pending.set(id, { resolve, reject });
    engine.worker.postMessage({ type: 'letters', id, pcm }, [pcm.buffer]);
  });
}

async function renderModelStatus() {
  const box = $('#model-status');
  const btn = $('#model-load');
  const bar = $('#model-progress');
  const model = MODELS[state.model];
  box.textContent = '';
  bar.hidden = true;
  btn.hidden = true;
  const isThis = engine.model === state.model;
  if (isThis && engine.status === 'ready') {
    box.append(el('span', { class: 'dot' }), `Bereit · ${model.label}, ${mb(model.size)}${MULTI_THREAD && !model.letters ? ` · ${THREADS} Threads` : ' · 1 Thread'}`);
  } else if (isThis && engine.status === 'loading') {
    const p = engine.progress;
    box.append(el('span', { class: 'dot wait' }));
    if (p?.phase === 'download') {
      const pct = Math.min(100, Math.round((p.loaded / p.total) * 100));
      box.append(`Lade Modell … ${mb(p.loaded)} von ${mb(p.total)}`);
      bar.hidden = false;
      bar.firstElementChild.style.width = `${pct}%`;
    } else if (p?.phase === 'init') {
      box.append('Modell wird gestartet … (einige Sekunden)');
    } else {
      box.append('Modell wird vorbereitet …');
    }
  } else if (isThis && engine.status === 'error') {
    box.append(el('span', { class: 'dot err' }), engine.error || 'Modell konnte nicht geladen werden.');
    btn.hidden = false;
    btn.textContent = 'Nochmal';
  } else {
    const cached = await isCached(model);
    if (state.model !== model.id || (engine.model === model.id && engine.status !== 'none')) return;
    if (cached) {
      loadModel(model.id);
      return;
    }
    box.append(el('span', { class: 'dot wait' }), `Einmalig laden: ${mb(model.size)} (am besten im WLAN, danach gespeichert)`);
    btn.hidden = false;
    btn.textContent = 'Laden';
  }
}

function loadSurah(n) {
  state.surah = n;
  state.verses = [];
  for (const w of L.getRefWords(n, 1, Infinity)) {
    (state.verses[w.verse - 1] ??= [])[w.wordIndex] = w.display;
  }
  state.marks = null;
  clampVerse();
  state.shownUntil = defaultShownUntil();
  renderSurahHead();
  renderVerses();
}

function defaultShownUntil() {
  // Ab dem Startvers einige Verse zeigen (mind. ~40 Wörter, höchstens 7 Verse).
  let words = 0;
  let v = state.verse;
  for (; v <= state.verses.length; v++) {
    words += state.verses[v - 1].length;
    if (words >= 40 || v - state.verse >= 6) break;
  }
  return Math.min(v, state.verses.length);
}

function clampVerse() {
  const max = state.verses.length || 1;
  state.verse = Math.min(Math.max(1, Math.round(state.verse) || 1), max);
  const input = $('#verse');
  input.max = String(max);
  input.value = String(state.verse);
}

// ---------------------------------------------------------------------------
// Darstellung
// ---------------------------------------------------------------------------

function renderSurahHead() {
  const s = state.surahs[state.surah - 1];
  if (!s) return;
  $('#surah-ar').textContent = s.nameArabic;
  const de = $('#surah-de');
  de.textContent = `${s.nameTransliterated} · ${s.nameGerman}`;
  de.append(el('span', { text: `Sure ${s.number} · ${s.verseCount} Verse · ${s.revelation === 'meccan' ? 'mekkanisch' : 'medinensisch'}` }));
}

function renderVerses() {
  const box = $('#verses');
  box.textContent = '';
  for (let v = state.verse; v <= state.shownUntil; v++) {
    const words = state.verses[v - 1];
    const statuses = state.marks?.get(v);
    const text = el('p', { class: 'vtext', lang: 'ar', dir: 'rtl' });
    words.forEach((w, i) => {
      const st = statuses?.[i];
      const cls = st && st !== 'pending' ? `w ${st}` : 'w';
      text.append(el('span', { class: cls, text: w }), ' ');
    });
    text.append(el('span', { class: 'marker', text: verseMarker(v) }));
    const start = v === state.verse;
    box.append(
      el('div', { class: start ? 'verse start' : 'verse' },
        el('div', { class: 'vnum', 'aria-label': `Vers ${v}` }, String(v)),
        el('div', { class: 'vbody' }, start ? el('p', { class: 'vtag', text: 'Ab hier' }) : null, text)),
    );
  }
  $('#more').hidden = state.shownUntil >= state.verses.length;
}

const dock = $('#dock');

function useTemplate(id) {
  dock.className = 'dock';
  dock.textContent = '';
  dock.append(document.getElementById(id).content.cloneNode(true));
}

function renderIdle() {
  state.phase = 'idle';
  useTemplate('tpl-idle');
  const ready = engine.model === state.model && engine.status === 'ready';
  dock.querySelector('[data-hint]').textContent = ready
    ? `Tippe auf den Knopf und rezitiere ab Vers ${state.verse}.`
    : 'Lade oben zuerst das Sprachmodell.';
  const btn = dock.querySelector('[data-action="start"]');
  btn.disabled = !ready;
  btn.addEventListener('click', startRecording);
  setControlsDisabled(false);
}

function setControlsDisabled(disabled) {
  for (const n of document.querySelectorAll('#surah, #verse, #verse-minus, #verse-plus, .seg')) n.disabled = disabled;
}

const ICONS = {
  retry: '<path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.5V8h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  forward: '<path d="M5 12h13M13 6.5 18.5 12 13 17.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  ear: '<path d="M7 9.5a5 5 0 0 1 10 0c0 3-2.5 3.8-3 6.2-.4 2-1.6 3.3-3.4 3.3A2.6 2.6 0 0 1 8 16.4M10 10a2 2 0 0 1 4 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  warning: '<path d="M12 3 2.5 20h19L12 3z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M12 10v4.5M12 17.3v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};

function icon(name) {
  const span = document.createElement('span');
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return span.firstChild;
}

function button(label, iconName, onClick, plain) {
  return el('button', { type: 'button', class: plain ? 'btn plain' : 'btn', onclick: onClick }, icon(iconName), label);
}

function gate(iconName, title, text, why, warn) {
  dock.className = 'dock result';
  dock.textContent = '';
  dock.append(
    el('div', { class: 'gate' },
      el('div', { class: warn ? 'gate-icon warn' : 'gate-icon' }, icon(iconName)),
      el('h2', { text: title }),
      el('p', { text }),
      why ? el('p', { class: 'why', text: why }) : null),
    el('div', { class: 'buttons' }, button('Nochmal', 'retry', backToIdle)),
  );
  setControlsDisabled(false);
}

function backToIdle() {
  renderIdle();
}

/** wie headline() in ResultSummary.tsx */
function headline(s) {
  if (s.correct === 0) {
    return {
      title: 'Das passte nicht zum Text',
      note: 'Hast du beim markierten Vers angefangen? Tippe sonst den Vers an, mit dem du beginnst.',
    };
  }
  if (s.correct === s.recited && s.unsure.length === 0) return { title: `Alle ${s.recited} Wörter richtig`, note: 'Mashallah – weiter so.' };
  const ratio = s.correct / Math.max(1, s.recited);
  return {
    title: `${s.correct} von ${s.recited} Wörtern richtig`,
    note: ratio >= 0.8 ? 'Fast geschafft. Schau dir die markierten Wörter an.' : 'Lies die markierten Stellen in Ruhe nach und versuch es nochmal.',
  };
}

/** wie „Nicht sicher erkannt“ in ResultSummary.tsx */
function unsureNote(unsure) {
  const more = unsure.length - 3;
  return el('p', { class: 'r-note' }, 'Nicht sicher erkannt: ',
    el('span', { class: 'ar', lang: 'ar', text: unsure.slice(0, 3).map((w) => w.expected).join(' · ') }),
    `${more > 0 ? ` und ${more} weitere` : ''}. Zählt nicht als Fehler.`);
}

function renderResult(job) {
  const summary = job.summary;
  const { title, note } = headline(summary);
  state.marks = new Map();
  let lastMarked = job.startVerse;
  for (const w of job.result.words) {
    if (!state.marks.has(w.verse)) state.marks.set(w.verse, []);
    state.marks.get(w.verse)[w.wordIndex] = w.status;
    if (w.status !== 'pending') lastMarked = Math.max(lastMarked, w.verse);
  }
  state.shownUntil = Math.max(state.shownUntil, Math.min(lastMarked + 1, job.toVerse, state.verses.length));
  renderVerses();

  dock.className = 'dock result';
  dock.textContent = '';
  // Lücken mitten im Rezitierten: nicht sicher gehört, deshalb weder grün noch rot.
  const all = job.result.words.map((w) => w.status);
  const heardUntil = all.findLastIndex((s) => s !== 'pending');
  const unheard = all.slice(0, heardUntil).filter((s) => s === 'pending').length;
  dock.append(
    el('div', null,
      el('h2', { class: 'r-title', text: unheard && summary.correct === summary.recited ? `${summary.correct} Wörter richtig` : title }),
      el('p', { class: 'r-note', text: note }),
      unheard ? el('p', { class: 'r-note', text: `${unheard} ${unheard === 1 ? 'Wort habe' : 'Wörter habe'} ich nicht sicher gehört. ${unheard === 1 ? 'Es bleibt' : 'Sie bleiben'} unmarkiert.` }) : null,
      summary.unsure.length ? unsureNote(summary.unsure) : null),
  );

  const statuses = job.result.words.map((w) => w.status).filter((s) => s !== 'pending' && s !== 'unsure');
  if (statuses.length > 0 && summary.correct > 0) {
    const bar = el('div', { class: 'wordbar', 'aria-hidden': 'true' });
    let segs = statuses.map((s) => ({ s, n: 1 }));
    if (statuses.length > 36) {
      segs = [];
      for (const s of statuses) {
        const last = segs[segs.length - 1];
        if (last && last.s === s) last.n++;
        else segs.push({ s, n: 1 });
      }
    }
    for (const seg of segs) {
      const span = el('span', { class: seg.s });
      span.style.flexGrow = String(seg.n);
      bar.append(span);
    }
    dock.append(bar);
  }

  const listed = summary.mistakes.slice(0, MAX_LISTED);
  if (listed.length > 0 && summary.correct > 0) {
    dock.append(
      el('div', { class: 'legend', 'aria-label': 'Legende: Grün heißt richtig, rot unterstrichen heißt falsch, blau gestrichelt heißt Vokal prüfen, gepunktet unterstrichen heißt ausgelassen.' },
        el('span', { class: 'l-correct' }, el('i'), 'richtig'),
        el('span', { class: 'l-wrong' }, el('i'), 'falsch'),
        summary.mistakes.some((m) => m.kind === 'vowel') ? el('span', { class: 'l-vowel' }, el('i'), 'Vokal prüfen') : null,
        el('span', { class: 'l-missing' }, el('i'), 'ausgelassen')),
    );
    const list = el('ul', { class: 'mistakes' });
    for (const m of listed) {
      if (m.kind === 'verse') {
        list.append(el('li', null, el('b', { class: 'verse-out', text: `Vers ${m.verse} ausgelassen` })));
        continue;
      }
      const li = el('li', null, el('b', { text: `Vers ${m.verse}: ` }));
      if (m.kind === 'missing') {
        li.append(el('span', { class: 'ar missing', lang: 'ar', text: m.expected }), ' ausgelassen');
      } else if (m.heard) {
        li.append('Gehört: ', el('span', { class: 'ar', lang: 'ar', text: m.heard }), ' statt ', el('span', { class: `ar ${m.kind}`, lang: 'ar', text: m.expected }), m.kind === 'vowel' ? ' · Vokal prüfen' : '');
      } else {
        li.append(el('span', { class: 'ar wrong', lang: 'ar', text: m.expected }), ' nicht richtig');
      }
      list.append(li);
    }
    const more = summary.mistakes.length - listed.length;
    if (more > 0) list.append(el('li', { class: 'more-note', text: `… und ${more} ${more === 1 ? 'weitere Stelle' : 'weitere Stellen'} im Text markiert` }));
    dock.append(list);
  }

  const buttons = el('div', { class: 'buttons' });
  const next = job.nextVerse;
  const again = () => { state.marks = null; renderVerses(); renderIdle(); };
  const goto = (v) => { setVerse(v); renderIdle(); };
  if (next === null) {
    buttons.append(button('Sure von vorn', 'retry', () => goto(1)), button('Nochmal', 'retry', again, true));
  } else if (next === job.startVerse) {
    buttons.append(button(`Nochmal ab Vers ${job.startVerse}`, 'retry', again));
  } else {
    buttons.append(button(`Weiter ab Vers ${next}`, 'forward', () => goto(next)), button(`Nochmal ab Vers ${job.startVerse}`, 'retry', again, true));
  }
  dock.append(buttons);
  setControlsDisabled(false);
  dock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderTech(job, extra) {
  const list = $('#tech-list');
  list.textContent = '';
  const add = (k, v, cls) => list.append(el('dt', { text: k }), el('dd', { class: cls, text: v }));
  const t = job.timing ?? {};
  const d = job.debug ?? {};
  add('Modell', job.modelLabel ?? '–');
  add('Erkennung', sec(t.recognitionSeconds));
  add('Gesamt', sec(t.totalSeconds));
  add('Rechnen', `${MULTI_THREAD ? THREADS + ' Threads' : '1 Thread (Seite eingebettet oder ohne Isolation)'} · WebAssembly`);
  add('Aufnahme', `${sec(d.audioSeconds)} · ${extra?.mime || '?'} · ${Math.round((job.uploadBytes ?? 0) / 1024)} KB`);
  if (d.chunks) add('Stücke', `${d.chunks} (${(d.chunkSeconds ?? []).map((s) => String(s).replace('.', ',')).join(' + ')} s)`);
  if (d.looks !== undefined) add('Zweiter Blick', `${d.looks} Ausschnitte`);
  add('Lautstärke', `max. RMS ${d.peakRms ?? '–'} (unter ${d.tooQuietRms ?? 300} = zu leise)`);
  if (job.reason) add('Nichts erkannt', job.reason);
  if (d.rawTranscript !== undefined) add('Roh-Text', d.rawTranscript || '(leer)', 'ar');
  if (job.result?.extraWords?.length) add('Zusätzlich gehört', job.result.extraWords.join(' '), 'ar');
  $('#tech').hidden = false;
}

// ---------------------------------------------------------------------------
// Aufnahme (MediaRecorder; iPhone Safari liefert audio/mp4)
// ---------------------------------------------------------------------------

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
    gate('warning', 'Aufnahme geht hier nicht', 'Dieser Browser kann nicht aufnehmen. Bitte öffne die Seite in Safari (ab iOS 14.3) oder Chrome.', null, true);
    return;
  }
  state.phase = 'starting';
  setControlsDisabled(true);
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
    if (denied && window.self !== window.top) $('#frame-hint').hidden = false;
    gate(
      'warning',
      'Mikrofon ist nicht erlaubt',
      denied
        ? 'Erlaube das Mikrofon für diese Seite (Safari: „aA“ in der Adressleiste → Website-Einstellungen → Mikrofon) und tippe dann auf „Nochmal“.'
        : 'Es wurde kein Mikrofon gefunden.',
      e && e.name ? `(${e.name})` : null,
      true,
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
  });
  rec = { recorder, stream, chunks, ctx, mime, startedAt: Date.now(), timer: null, raf: 0 };
  recorder.start(1000);
  state.phase = 'recording';
  useTemplate('tpl-recording');
  dock.querySelector('[data-action="stop"]').addEventListener('click', stopRecording);
  const timeEl = dock.querySelector('[data-time]');
  rec.timer = setInterval(() => {
    const ms = Date.now() - rec.startedAt;
    timeEl.textContent = formatTime(ms);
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
      const buf = new Float32Array(an.fftSize);
      const level = dock.querySelector('[data-level]');
      const tick = () => {
        if (!rec || state.phase !== 'recording') return;
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        level.style.transform = `scale(${1 + Math.min(0.6, rms * 4)})`;
        rec.raf = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* ohne Pegel */
    }
  }
}

function stopRecording() {
  if (!rec || state.phase !== 'recording') return;
  const r = rec;
  state.phase = 'uploading';
  clearInterval(r.timer);
  cancelAnimationFrame(r.raf);
  const done = new Promise((resolve) => r.recorder.addEventListener('stop', resolve, { once: true }));
  try {
    r.recorder.stop();
  } catch {
    /* schon gestoppt */
  }
  done.then(() => {
    r.stream.getTracks().forEach((t) => t.stop());
    r.ctx?.close().catch(() => {});
    rec = null;
    const type = r.recorder.mimeType || r.mime || (r.chunks[0] && r.chunks[0].type) || 'application/octet-stream';
    const blob = new Blob(r.chunks, { type });
    recognize(blob, type, Date.now() - r.startedAt);
  });
  useTemplate('tpl-busy');
  dock.querySelector('[data-note]').textContent = busyNote();
  dock.querySelector('[data-progress]').textContent = 'Aufnahme wird vorbereitet …';
}

// ---------------------------------------------------------------------------
// Erkennung im Browser – gleicher Ablauf wie die App:
//   transcribe()  in src/speech/whisper.ts
//   evaluate()    in src/components/useRecitationSession.ts
// ---------------------------------------------------------------------------

function busyNote() {
  if (MODELS[state.model].letters) return 'Das dauert meist nur ein paar Sekunden, bei langen Aufnahmen etwas länger.';
  const slow = state.model === 'turbo';
  if (!MULTI_THREAD) return slow ? 'Das genaue Modell braucht hier (1 Rechenkern) leider 1–3 Minuten.' : 'Das dauert hier ca. 10–40 s.';
  return slow ? 'Das genaue Modell braucht im Browser ca. 20–60 s.' : 'Das dauert ca. 5–20 s.';
}

/** Aufnahme (mp4/webm) → Int16-Samples, 16 kHz mono – wie die App aufnimmt. */
async function decodeTo16k(blob) {
  // Dekodieren mit einem OfflineAudioContext: braucht keine laufende Audio-Ausgabe (iOS).
  const data = await blob.arrayBuffer();
  const decoder = new OfflineAudioContext(1, 1, 48000);
  const decoded = await new Promise((resolve, reject) => {
    const p = decoder.decodeAudioData(data, resolve, reject);
    if (p && p.then) p.then(resolve, reject);
  });
  const rate = L.PCM_SAMPLE_RATE;
  const length = Math.max(1, Math.ceil(decoded.duration * rate));
  const off = new OfflineAudioContext(1, length, rate);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const rendered = await off.startRendering();
  const f = rendered.getChannelData(0);
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const v = Math.max(-1, Math.min(1, f[i]));
    out[i] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
  }
  return out;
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

function maxFrameRms(samples) {
  let max = 0;
  for (let start = 0; start < samples.length; start += 320) {
    const end = Math.min(samples.length, start + 320);
    let sum = 0;
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    max = Math.max(max, Math.sqrt(sum / Math.max(1, end - start)));
  }
  return Math.round(max);
}

async function recognize(blob, mime, durationMs) {
  state.phase = 'transcribing';
  const t0 = performance.now();
  const progress = (txt) => {
    const p = dock.querySelector('[data-progress]');
    if (p) p.textContent = txt;
  };
  const job = {
    model: state.model,
    modelLabel: MODELS[state.model].label,
    surah: state.surah,
    verse: state.verse,
    uploadBytes: blob.size,
    timing: {},
    debug: { tooQuietRms: L.TOO_QUIET_RMS, chunks: 0 },
  };
  let tick = null;
  try {
    let samples = await decodeTo16k(blob);
    blob = null; // Aufnahme nicht aufheben
    job.timing.convertSeconds = (performance.now() - t0) / 1000;
    job.debug.audioSeconds = L.samplesToMs(samples.length) / 1000;
    job.debug.peakRms = maxFrameRms(samples);

    const nothing = (reason) => {
      job.nothingRecognized = true;
      job.reason = reason;
    };
    if (samples.length < L.msToSamples(L.MIN_AUDIO_MS)) nothing('Aufnahme kürzer als 0,6 s');
    else if (L.isAllSilence(samples, L.TOO_QUIET_RMS)) nothing('zu leise (unter der Schwelle der App)');
    else {
      const chunks = L.planChunks(samples);
      job.debug.chunks = chunks.length;
      job.debug.chunkSeconds = chunks.map(([a, b]) => Math.round(L.samplesToMs(b - a) / 100) / 10);
      const texts = [];
      const rawParts = [];
      const tRec = performance.now();
      let current = 1;
      tick = setInterval(() => {
        const s = Math.round((performance.now() - tRec) / 1000);
        progress(chunks.length > 1 ? `Teil ${current} von ${chunks.length} · ${s} s` : `${s} s`);
      }, 250);
      const letterParts = [];
      const cutParts = []; // Ton ohne Stille, für den zweiten Blick
      let whisperSeconds = 0;
      for (let i = 0; i < chunks.length; i++) {
        current = i + 1;
        const [start, end] = chunks[i];
        if (end - start < L.msToSamples(L.MIN_AUDIO_MS)) continue;
        if (MODELS[job.model].letters) {
          const r = await letterChunk(samples.slice(start, end));
          whisperSeconds += r.seconds;
          rawParts.push(greedyText(r.logProbs, r.frames));
          const cut = L.cutSilence(samples.slice(start, end));
          letterParts.push({ audio: L.foldPosteriors(r.logProbs, r.frames), samples: cut.length });
          cutParts.push(cut);
          continue;
        }
        const pcm = new Float32Array(end - start);
        for (let k = 0; k < pcm.length; k++) pcm[k] = samples[start + k] / 32768;
        const r = await whisperChunk(pcm);
        whisperSeconds += r.seconds;
        const joined = L.joinSegments({ result: '', segments: r.text.split('\n').map((text) => ({ text })) });
        rawParts.push(joined);
        const text = L.cleanChunkTranscript(joined);
        if (text) texts.push(text);
      }
      let letterResult = null;
      if (letterParts.length) {
        const onsets = letterParts.reduce((n, p) => n + p.audio.onsets.reduce((a, b) => a + b, 0), 0);
        const toVerse = L.pickVerseWindowByLetters(state.verses, job.verse, onsets);
        const whole = new Int16Array(cutParts.reduce((n, c) => n + c.length, 0));
        cutParts.reduce((at, c) => (whole.set(c, at), at + c.length), 0);
        let looks = 0;
        clearInterval(tick);
        const evaluation = await L.alignStrict(L.getRefWords(job.surah, job.verse, toVerse), letterParts, async (from, to) => {
          looks++;
          progress(`Auffällige Wörter werden nochmal angehört … (${looks})`);
          const r = await letterChunk(whole.slice(from, to));
          whisperSeconds += r.seconds;
          return L.foldPosteriors(r.logProbs, r.frames);
        });
        job.debug.looks = looks;
        letterResult = { toVerse, evaluation };
      }
      clearInterval(tick);
      tick = null;
      samples = null;
      job.timing.recognitionSeconds = (performance.now() - tRec) / 1000;
      job.timing.whisperSeconds = whisperSeconds;
      job.debug.rawTranscript = rawParts.join(' | ');

      const text = L.cleanTranscript(texts.join(' ')).trim();
      if (letterResult) {
        const { toVerse, evaluation } = letterResult;
        if (evaluation.correctCount === 0) nothing('Aufnahme passt zu keinem Wort ab diesem Vers');
        else {
          job.startVerse = job.verse;
          job.toVerse = toVerse;
          job.result = evaluation;
          job.summary = L.summarizeResult(evaluation);
          job.nextVerse = L.nextStartVerse(evaluation, state.verses.length);
        }
      } else if (!text) nothing('nur Stille/Halluzination erkannt');
      else {
        const heard = text.split(/\s+/).length;
        const counts = state.verses.map((w) => w.length);
        const toVerse = L.pickVerseWindow(counts, job.verse, heard);
        const evaluation = L.evaluateRecitation(L.getRefWords(job.surah, job.verse, toVerse), text);
        job.debug.transcript = text;
        if (evaluation.nothingRecognized || evaluation.recitedCount === 0) {
          nothing('erkannter Text passt zu keinem Wort (Halluzination)');
        } else {
          job.startVerse = job.verse;
          job.toVerse = toVerse;
          job.result = evaluation;
          job.summary = L.summarizeResult(evaluation);
          job.nextVerse = L.nextStartVerse(evaluation, state.verses.length);
        }
      }
    }
    job.timing.totalSeconds = (performance.now() - t0) / 1000;
    window.__lastJob = job; // für automatische Tests
    renderTech(job, { mime, durationMs });
    if (job.nothingRecognized) {
      gate('ear', 'Ich habe nichts verstanden.', 'Sprich etwas lauter und näher am Handy.', `Nichts erkannt: ${job.reason}`);
    } else {
      renderResult(job);
    }
  } catch (e) {
    if (tick) clearInterval(tick);
    window.__lastJob = { error: e instanceof Error ? e.message : String(e) };
    gate('warning', 'Das hat nicht geklappt', e instanceof Error && e.message ? e.message : 'Bitte versuch es nochmal.', null, true);
  }
}

// ---------------------------------------------------------------------------
// Bedienelemente
// ---------------------------------------------------------------------------

function setVerse(v) {
  state.verse = v;
  clampVerse();
  state.marks = null;
  state.shownUntil = defaultShownUntil();
  renderVerses();
  if (state.phase === 'idle') renderIdle();
}

function setupControls() {
  const select = $('#surah');
  for (const s of state.surahs) {
    select.append(el('option', { value: String(s.number), text: `${s.number}. ${s.nameTransliterated} · ${s.nameArabic}` }));
  }
  select.value = String(state.surah);
  select.addEventListener('change', () => {
    state.surah = Number(select.value);
    state.verse = 1;
    loadSurah(state.surah);
    renderIdle();
  });
  const input = $('#verse');
  input.addEventListener('change', () => setVerse(Number(input.value)));
  $('#verse-minus').addEventListener('click', () => setVerse(state.verse - 1));
  $('#verse-plus').addEventListener('click', () => setVerse(state.verse + 1));
  $('#more').addEventListener('click', () => {
    state.shownUntil = Math.min(state.verses.length, state.shownUntil + 7);
    renderVerses();
  });
  for (const b of document.querySelectorAll('.seg')) {
    b.addEventListener('click', () => {
      state.model = b.dataset.model;
      for (const o of document.querySelectorAll('.seg')) o.setAttribute('aria-checked', String(o === b));
      renderModelStatus();
      if (state.phase === 'idle') renderIdle();
    });
  }
}

function init() {
  if (window.self !== window.top && !MULTI_THREAD) $('#frame-hint').hidden = false;
  state.surahs = L.getSurahs();
  const params = new URLSearchParams(location.search);
  const s = Number(params.get('sure'));
  if (s >= 1 && s <= 114) state.surah = s;
  const v = Number(params.get('vers'));
  if (v >= 1) state.verse = v;
  const m = params.get('modell');
  if (Object.hasOwn(MODELS, m ?? '')) state.model = m;
  setupControls();
  for (const o of document.querySelectorAll('.seg')) o.setAttribute('aria-checked', String(o.dataset.model === state.model));
  loadSurah(state.surah);
  renderIdle();
  renderModelStatus();
  $('#model-load').addEventListener('click', () => {
    engine.model = null;
    loadModel(state.model);
  });
  const b = window.KORAN_BUILD;
  if (b) $('#build').textContent = `App-Stand ${b.appCommit} · gebaut ${b.builtAt.slice(0, 10)} · whisper.cpp ${b.whisper} (WebAssembly, ${MULTI_THREAD ? THREADS + ' Threads' : '1 Thread'})`;
}

init();
