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
  model: 'turbo',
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
// Daten laden
// ---------------------------------------------------------------------------

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

async function loadStatus() {
  try {
    state.status = await getJson('api/status');
  } catch {
    state.status = null;
  }
  renderModelStatus();
  const s = state.status;
  if (s?.build) $('#build').textContent = `App-Stand ${s.build.appCommit} · gebaut ${s.build.builtAt.slice(0, 10)} · ${s.threads} Threads auf ${s.cpus} CPU-Kernen`;
  const loading = !s || Object.values(s.models).some((m) => m.status === 'loading');
  if (loading) setTimeout(loadStatus, 3000);
}

function renderModelStatus() {
  const box = $('#model-status');
  const m = state.status?.models?.[state.model];
  box.textContent = '';
  if (!state.status) {
    box.append(el('span', { class: 'dot wait' }), 'Server startet gerade … (nach längerer Pause bis zu 2 Minuten)');
  } else if (m?.status === 'ready') {
    box.append(
      el('span', { class: 'dot' }),
      state.model === 'turbo' ? 'Bereit · das genaue Modell der App (574 MB)' : 'Bereit · das kleine Modell der App (264 MB), ca. 3× schneller',
    );
  } else if (m?.status === 'loading') {
    box.append(el('span', { class: 'dot wait' }), 'Modell wird geladen …');
  } else {
    box.append(el('span', { class: 'dot err' }), 'Modell nicht verfügbar');
  }
}

async function loadSurah(n) {
  const data = await getJson(`api/verses?surah=${n}`);
  if (state.surah !== n) return;
  state.verses = data.verses;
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
      const cls = st === 'correct' || st === 'wrong' || st === 'missing' ? `w ${st}` : 'w';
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
  dock.querySelector('[data-hint]').textContent = `Tippe auf den Knopf und rezitiere ab Vers ${state.verse}.`;
  dock.querySelector('[data-action="start"]').addEventListener('click', startRecording);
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
  if (s.correct === s.recited) return { title: `Alle ${s.recited} Wörter richtig`, note: 'Mashallah – weiter so.' };
  const ratio = s.correct / Math.max(1, s.recited);
  return {
    title: `${s.correct} von ${s.recited} Wörtern richtig`,
    note: ratio >= 0.8 ? 'Fast geschafft. Schau dir die markierten Wörter an.' : 'Lies die markierten Stellen in Ruhe nach und versuch es nochmal.',
  };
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
  dock.append(el('div', null, el('h2', { class: 'r-title', text: title }), el('p', { class: 'r-note', text: note })));

  const statuses = job.result.words.map((w) => w.status).filter((s) => s !== 'pending');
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
      el('div', { class: 'legend', 'aria-label': 'Legende: Grün heißt richtig, rot unterstrichen heißt falsch, gepunktet unterstrichen heißt ausgelassen.' },
        el('span', { class: 'l-correct' }, el('i'), 'richtig'),
        el('span', { class: 'l-wrong' }, el('i'), 'falsch'),
        el('span', { class: 'l-missing' }, el('i'), 'ausgelassen')),
    );
    const list = el('ul', { class: 'mistakes' });
    for (const m of listed) {
      const li = el('li', null, el('b', { text: `Vers ${m.verse}: ` }));
      if (m.kind === 'missing') {
        li.append(el('span', { class: 'ar missing', lang: 'ar', text: m.expected }), ' ausgelassen');
      } else if (m.heard) {
        li.append('Gehört: ', el('span', { class: 'ar', lang: 'ar', text: m.heard }), ' statt ', el('span', { class: 'ar wrong', lang: 'ar', text: m.expected }));
      } else {
        li.append(el('span', { class: 'ar wrong', lang: 'ar', text: m.expected }), ' nicht richtig');
      }
      list.append(li);
    }
    const more = summary.mistakes.length - listed.length;
    if (more > 0) list.append(el('li', { class: 'more-note', text: `… und ${more} ${more === 1 ? 'weiteres Wort' : 'weitere Wörter'} im Text markiert` }));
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
  add('Gesamt (Server)', sec(t.totalSeconds));
  if (t.queueSeconds > 0.5) add('Wartezeit', sec(t.queueSeconds));
  if (extra?.roundTrip) add('Gesamt (mit Hochladen)', sec(extra.roundTrip));
  add('Aufnahme', `${sec(d.audioSeconds)} · ${extra?.mime || '?'} · ${Math.round((job.uploadBytes ?? 0) / 1024)} KB`);
  if (d.chunks) add('Stücke', `${d.chunks} (${(d.chunkSeconds ?? []).map((s) => String(s).replace('.', ',')).join(' + ')} s)`);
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
        ? 'Erlaube das Mikrofon für diese Seite (Safari: „aA“ in der Adressleiste → Website-Einstellungen → Mikrofon). Öffne die Seite am besten direkt unter koranapp-koran-test.hf.space.'
        : 'Es wurde kein Mikrofon gefunden.',
      e && e.name ? `(${e.name})` : null,
      true,
    );
    return;
  }
  const mime = pickMime();
  let recorder;
  try {
    recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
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
    upload(blob, type, Date.now() - r.startedAt);
  });
  useTemplate('tpl-busy');
  dock.querySelector('[data-progress]').textContent = 'Aufnahme wird hochgeladen …';
}

// ---------------------------------------------------------------------------
// Hochladen + Ergebnis abholen
// ---------------------------------------------------------------------------

async function upload(blob, mime, durationMs) {
  state.phase = 'transcribing';
  const t0 = Date.now();
  const progress = () => dock.querySelector('[data-progress]');
  let tick = null;
  try {
    const url = `api/recognize?model=${state.model}&surah=${state.surah}&verse=${state.verse}`;
    const res = await fetch(url, { method: 'POST', body: blob, headers: { 'Content-Type': mime } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Fehler ${res.status}`);
    let last = null;
    tick = setInterval(() => {
      const p = progress();
      if (!p) return;
      const s = Math.round((Date.now() - t0) / 1000);
      let txt = `${s} s`;
      if (last?.state === 'queued') txt = `Wartet auf freien Platz (Nr. ${last.position ?? '?'}) · ${s} s`;
      else if (last?.phase === 'Modell wird geladen') txt = `Modell wird geladen … · ${s} s`;
      else if (last?.progress && last.progress.of > 1) txt = `Teil ${last.progress.chunk} von ${last.progress.of} · ${s} s`;
      p.textContent = txt;
    }, 250);
    for (;;) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      const jr = await fetch(`api/job?id=${encodeURIComponent(data.id)}`, { cache: 'no-store' });
      if (jr.status === 404) throw new Error('Der Auftrag ging verloren (Server neu gestartet?). Bitte nochmal.');
      if (!jr.ok) continue;
      last = await jr.json();
      if (last.state === 'done' || last.state === 'error') break;
    }
    clearInterval(tick);
    const extra = { roundTrip: (Date.now() - t0) / 1000, mime, durationMs };
    renderTech(last, extra);
    if (last.state === 'error') {
      gate('warning', 'Das hat nicht geklappt', last.message, null, true);
    } else if (last.nothingRecognized) {
      gate('ear', 'Ich habe nichts verstanden.', 'Sprich etwas lauter und näher am Handy.', `Nichts erkannt: ${last.reason}`);
    } else {
      renderResult(last);
    }
  } catch (e) {
    if (tick) clearInterval(tick);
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
    loadSurah(state.surah).then(() => renderIdle());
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
    });
  }
}

async function init() {
  const direct = 'https://koranapp-koran-test.hf.space/';
  $('#direct-link').href = direct;
  if (window.self !== window.top) $('#frame-hint').hidden = false;
  loadStatus();
  try {
    state.surahs = await getJson('api/surahs');
  } catch {
    gate('warning', 'Server nicht erreichbar', 'Der Gratis-Server startet vielleicht gerade. Lade die Seite in einer Minute neu.', null, true);
    return;
  }
  const params = new URLSearchParams(location.search);
  const s = Number(params.get('sure'));
  if (s >= 1 && s <= 114) state.surah = s;
  const v = Number(params.get('vers'));
  if (v >= 1) state.verse = v;
  setupControls();
  await loadSurah(state.surah);
  renderIdle();
}

init();
