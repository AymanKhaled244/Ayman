/**
 * Server der Testseite (keine npm-Abhängigkeiten, nur Node ≥ 22).
 *
 * Ablauf einer Erkennung – genau wie in der App (src/speech/whisper.ts → transcribe,
 * src/components/useRecitationSession.ts → evaluate):
 *   Aufnahme (iPhone Safari: audio/mp4) → ffmpeg → 16 kHz mono PCM
 *   → zu kurz / zu leise? → „Nichts erkannt“
 *   → planChunks (≤ 28 s, an der leisesten Stelle) → je Stück whisper.cpp (ar, greedy,
 *     kein Prompt, Temperatur-Fallback) → Segmente mit Leerzeichen verbinden → Filter
 *   → cleanTranscript → pickVerseWindow → evaluateRecitation (Abgleich der App)
 *
 * whisper.cpp läuft als `whisper-server` je Modell dauerhaft mit geladenem Modell
 * (kein Neuladen von 574 MB pro Aufnahme). Aufnahmen werden nur in einem eigenen
 * Temp-Ordner abgelegt und sofort danach gelöscht; Audio wird nie geloggt.
 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(import.meta.url);
/** Das gebündelte App-TypeScript (build.mjs). */
const L = require(path.join(root, 'app', 'logic.cjs'));
const BUILD_INFO = JSON.parse(fs.readFileSync(path.join(root, 'app', 'build-info.json'), 'utf8'));

const env = process.env;
const PORT = Number(env.PORT ?? 7860);
const HOST = env.HOST ?? '0.0.0.0';
const THREADS = String(env.WHISPER_THREADS ?? 2);
const WHISPER_SERVER = env.WHISPER_SERVER ?? '/opt/whisper/bin/whisper-server';
const FFMPEG = env.FFMPEG ?? 'ffmpeg';
const MODEL_DIR = env.MODEL_DIR ?? '/models';
/** whisper.rn in der App: useFlashAttn false → hier genauso (abschaltbar zum Vergleichen). */
const FLASH_ATTN = env.WHISPER_FLASH_ATTN === '1';
const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;
const MAX_AUDIO_SECONDS = 6 * 60;
const JOB_TTL_MS = 10 * 60 * 1000;

const MODELS = {
  turbo: {
    id: 'turbo',
    label: 'Genau (Turbo)',
    file: env.MODEL_TURBO ?? path.join(MODEL_DIR, 'quran-turbo-q5_0-v1.bin'),
    port: 8178,
  },
  small: {
    id: 'small',
    label: 'Schnell (Small)',
    file: env.MODEL_SMALL ?? path.join(MODEL_DIR, 'quran-small-q8_0-v1.bin'),
    port: 8179,
  },
};

// ---------------------------------------------------------------------------
// whisper-server je Modell
// ---------------------------------------------------------------------------

const backends = new Map();

function startBackend(model) {
  const state = { status: 'loading', error: null, proc: null, startedAt: Date.now(), readyMs: null };
  backends.set(model.id, state);
  if (!fs.existsSync(model.file)) {
    state.status = 'error';
    state.error = `Modelldatei fehlt: ${model.file}`;
    console.error(`[${model.id}] ${state.error}`);
    return;
  }
  // Gleiche Dekodierung wie die App (whisper.rn-Standard, siehe TRANSCRIBE_OPTIONS in
  // src/speech/whisper.ts): Sprache ar, greedy mit best_of 5, Zeitstempel-Dekodierung an,
  // kein Prompt, kein Kontext, Temperatur 0 + 0,2 Fallback.
  const args = [
    '-m', model.file,
    '-t', THREADS,
    '-l', L.TRANSCRIBE_OPTIONS.language,
    '-bs', '-1',
    '-bo', '5',
    '--host', '127.0.0.1',
    '--port', String(model.port),
  ];
  if (!FLASH_ATTN) args.push('-nfa');
  const proc = spawn(WHISPER_SERVER, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  state.proc = proc;
  // Nur Start-/Fehlermeldungen weitergeben (whisper-server schreibt keine Audiodaten).
  let startupLog = '';
  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', (chunk) => {
    if (state.status === 'loading') startupLog = (startupLog + chunk).slice(-4000);
    for (const line of chunk.split('\n')) {
      if (/error|failed|exception/i.test(line)) console.error(`[${model.id}] ${line.trim()}`);
    }
  });
  proc.on('exit', (code, signal) => {
    state.status = 'error';
    state.error = `whisper-server beendet (${code ?? signal})`;
    console.error(`[${model.id}] ${state.error}\n${startupLog.slice(-1500)}`);
    // Neu starten (z. B. nach Absturz), aber nicht in einer schnellen Schleife.
    setTimeout(() => startBackend(model), 5000).unref();
  });
  const poll = async () => {
    if (state.proc !== proc || proc.exitCode !== null) return;
    try {
      const res = await fetch(`http://127.0.0.1:${model.port}/health`, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        state.status = 'ready';
        state.readyMs = Date.now() - state.startedAt;
        console.log(`[${model.id}] bereit nach ${(state.readyMs / 1000).toFixed(1)} s`);
        return;
      }
    } catch {
      /* lädt noch */
    }
    setTimeout(poll, 500);
  };
  setTimeout(poll, 300);
}

/** Eine WAV-Datei (16 kHz, mono, 16 bit) im Speicher. */
function makeWav(samples) {
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(L.PCM_SAMPLE_RATE, 24);
  h.writeUInt32LE(L.PCM_SAMPLE_RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

/** Ein Stück erkennen → Segmenttexte (whisper-server "text" = ein Segment pro Zeile). */
async function whisperSegments(model, samples) {
  const form = new FormData();
  form.append('file', new Blob([makeWav(samples)], { type: 'audio/wav' }), 'stueck.wav');
  form.append('response_format', 'text');
  form.append('language', L.TRANSCRIBE_OPTIONS.language);
  form.append('temperature', String(L.TRANSCRIBE_OPTIONS.temperature ?? 0));
  form.append('temperature_inc', String(L.TRANSCRIBE_OPTIONS.temperatureInc ?? 0.2));
  const res = await fetch(`http://127.0.0.1:${model.port}/inference`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(15 * 60 * 1000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`whisper-server ${res.status}: ${body.slice(0, 200)}`);
  return body.split('\n').map((text) => ({ text }));
}

// ---------------------------------------------------------------------------
// Audio umwandeln
// ---------------------------------------------------------------------------

const EXT_BY_MIME = [
  [/mp4|m4a|aac/i, '.m4a'],
  [/webm/i, '.webm'],
  [/ogg|opus/i, '.ogg'],
  [/wav/i, '.wav'],
  [/mpeg|mp3/i, '.mp3'],
];

function runFfmpeg(input, output) {
  return new Promise((resolve, reject) => {
    const args = [
      '-nostdin', '-hide_banner', '-loglevel', 'error',
      '-protocol_whitelist', 'file',
      '-i', input,
      '-vn', '-ac', '1', '-ar', String(L.PCM_SAMPLE_RATE),
      '-t', String(MAX_AUDIO_SECONDS),
      '-f', 's16le', '-acodec', 'pcm_s16le',
      '-y', output,
    ];
    const p = spawn(FFMPEG, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err = (err + d).slice(-600)));
    const timer = setTimeout(() => p.kill('SIGKILL'), 60_000);
    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg ${code}: ${err.trim()}`));
    });
  });
}

/** Aufnahme → Int16-Samples (16 kHz mono). Alle Dateien sind danach gelöscht. */
async function decodeAudio(buf, mime) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koran-'));
  try {
    const ext = EXT_BY_MIME.find(([re]) => re.test(mime ?? ''))?.[1] ?? '.bin';
    const input = path.join(dir, 'aufnahme' + ext);
    const output = path.join(dir, 'pcm.raw');
    fs.writeFileSync(input, buf);
    await runFfmpeg(input, output);
    const raw = fs.readFileSync(output);
    const samples = new Int16Array(raw.length >> 1);
    for (let i = 0; i < samples.length; i++) samples[i] = raw.readInt16LE(2 * i);
    return samples;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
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

// ---------------------------------------------------------------------------
// Koran-Daten (aus dem App-Bündel)
// ---------------------------------------------------------------------------

const SURAHS = L.getSurahs();
const verseWordsCache = new Map();

/** Anzeige-Wörter je Vers, genau wie die App sie trennt (getRefWords). */
function verseWords(surah) {
  let cached = verseWordsCache.get(surah);
  if (!cached) {
    cached = [];
    for (const w of L.getRefWords(surah, 1, Infinity)) {
      (cached[w.verse - 1] ??= [])[w.wordIndex] = w.display;
    }
    verseWordsCache.set(surah, cached);
  }
  return cached;
}

// ---------------------------------------------------------------------------
// Aufträge (nacheinander – 2 CPU-Kerne)
// ---------------------------------------------------------------------------

const jobs = new Map();
let queue = Promise.resolve();

function publicJob(job) {
  const { audio: _a, mime: _m, ...rest } = job;
  if (rest.state === 'queued') rest.position = queuedBefore(job) + 1;
  return rest;
}

function queuedBefore(job) {
  let n = 0;
  for (const j of jobs.values()) if (j.state === 'queued' && j.created < job.created) n++;
  for (const j of jobs.values()) if (j.state === 'running') n++;
  return n;
}

function finish(job, patch) {
  Object.assign(job, patch, { finishedAt: Date.now() });
  job.audio = null;
  setTimeout(() => jobs.delete(job.id), JOB_TTL_MS).unref();
}

async function runJob(job) {
  job.state = 'running';
  job.startedAt = Date.now();
  const timing = { queueSeconds: (job.startedAt - job.created) / 1000 };
  const model = MODELS[job.model];
  try {
    let t = Date.now();
    let samples;
    try {
      samples = await decodeAudio(job.audio, job.mime);
    } catch (e) {
      console.error('[decode]', e instanceof Error ? e.message.split('\n')[0] : e);
      throw new Error('Die Aufnahme konnte nicht gelesen werden. Bitte versuch es nochmal.');
    } finally {
      job.audio = null; // Aufnahme sofort vergessen
    }
    timing.convertSeconds = (Date.now() - t) / 1000;
    const audioSeconds = L.samplesToMs(samples.length) / 1000;
    const debug = { audioSeconds, peakRms: maxFrameRms(samples), tooQuietRms: L.TOO_QUIET_RMS, chunks: 0 };

    const nothing = (reason) =>
      finish(job, { state: 'done', nothingRecognized: true, reason, debug, timing: finalTiming(timing, job) });

    // Wie transcribe() in src/speech/whisper.ts
    if (samples.length < L.msToSamples(L.MIN_AUDIO_MS)) return nothing('Aufnahme kürzer als 0,6 s');
    if (L.isAllSilence(samples, L.TOO_QUIET_RMS)) return nothing('zu leise (unter der Schwelle der App)');

    const backend = backends.get(model.id);
    if (backend?.status !== 'ready') {
      const waitUntil = Date.now() + 5 * 60 * 1000;
      job.phase = 'Modell wird geladen';
      while (backends.get(model.id)?.status !== 'ready') {
        if (backends.get(model.id)?.status === 'error' && !fs.existsSync(model.file)) {
          throw new Error('Das Sprachmodell fehlt auf dem Server.');
        }
        if (Date.now() > waitUntil) throw new Error('Das Sprachmodell lädt noch. Bitte gleich nochmal versuchen.');
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    const chunks = L.planChunks(samples);
    debug.chunks = chunks.length;
    debug.chunkSeconds = chunks.map(([a, b]) => Math.round(L.samplesToMs(b - a) / 100) / 10);
    const texts = [];
    const rawParts = [];
    t = Date.now();
    for (let i = 0; i < chunks.length; i++) {
      const [start, end] = chunks[i];
      job.progress = { chunk: i + 1, of: chunks.length };
      job.phase = 'Erkennung läuft';
      const piece = samples.slice(start, end);
      if (piece.length < L.msToSamples(L.MIN_AUDIO_MS)) continue;
      const segments = await whisperSegments(model, piece);
      const joined = L.joinSegments({ result: '', segments });
      rawParts.push(joined);
      const text = L.cleanChunkTranscript(joined);
      if (text) texts.push(text);
    }
    timing.recognitionSeconds = (Date.now() - t) / 1000;
    const raw = texts.join(' ');
    debug.rawTranscript = rawParts.join(' | ');

    // Wie evaluate() in src/components/useRecitationSession.ts
    t = Date.now();
    const text = L.cleanTranscript(raw).trim();
    if (!text) {
      timing.alignSeconds = 0;
      return nothing('nur Stille/Halluzination erkannt');
    }
    const heard = text.split(/\s+/).length;
    const counts = verseWords(job.surah).map((w) => w.length);
    const toVerse = L.pickVerseWindow(counts, job.verse, heard);
    const evaluation = L.evaluateRecitation(L.getRefWords(job.surah, job.verse, toVerse), text);
    timing.alignSeconds = (Date.now() - t) / 1000;
    debug.transcript = text;
    if (evaluation.nothingRecognized || evaluation.recitedCount === 0) {
      return nothing('erkannter Text passt zu keinem Wort (Halluzination)');
    }
    finish(job, {
      state: 'done',
      nothingRecognized: false,
      startVerse: job.verse,
      toVerse,
      result: {
        words: evaluation.words.map(({ verse, wordIndex, status, heard: h }) => ({ verse, wordIndex, status, heard: h })),
        extraWords: evaluation.extraWords,
        correctCount: evaluation.correctCount,
        recitedCount: evaluation.recitedCount,
      },
      summary: L.summarizeResult(evaluation),
      nextVerse: L.nextStartVerse(evaluation, SURAHS[job.surah - 1].verseCount),
      debug,
      timing: finalTiming(timing, job),
    });
  } catch (e) {
    finish(job, {
      state: 'error',
      message: e instanceof Error && e.message ? e.message : 'Das Auswerten hat nicht geklappt.',
      timing: finalTiming(timing, job),
    });
    if (!(e instanceof Error) || !/Aufnahme konnte nicht|Sprachmodell/.test(e.message)) console.error('[job]', e);
  }
}

function finalTiming(timing, job) {
  return { ...timing, totalSeconds: (Date.now() - job.startedAt) / 1000 };
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
};

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  });
  res.end(data);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('zu groß'), { status: 413 }));
        req.destroy();
        return;
      }
      parts.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

function intParam(url, name) {
  const v = Number(url.searchParams.get(name));
  return Number.isInteger(v) ? v : NaN;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  try {
    if (req.method === 'GET' && STATIC[url.pathname]) {
      const [file, type] = STATIC[url.pathname];
      return send(res, 200, fs.readFileSync(path.join(root, 'public', file)), type);
    }
    if (req.method === 'GET' && url.pathname === '/api/status') {
      const models = {};
      for (const m of Object.values(MODELS)) {
        const b = backends.get(m.id);
        models[m.id] = { label: m.label, status: b?.status ?? 'off', readySeconds: b?.readyMs ? b.readyMs / 1000 : null };
      }
      return send(res, 200, { models, threads: Number(THREADS), cpus: os.cpus().length, build: BUILD_INFO, tanzil: L.TANZIL_ATTRIBUTION });
    }
    if (req.method === 'GET' && url.pathname === '/api/surahs') {
      return send(res, 200, SURAHS, undefined, { 'Cache-Control': 'public, max-age=3600' });
    }
    if (req.method === 'GET' && url.pathname === '/api/verses') {
      const s = intParam(url, 'surah');
      if (!(s >= 1 && s <= 114)) return send(res, 400, { error: 'Sure ungültig' });
      return send(res, 200, { surah: s, verses: verseWords(s) }, undefined, { 'Cache-Control': 'public, max-age=3600' });
    }
    if (req.method === 'POST' && url.pathname === '/api/recognize') {
      const model = url.searchParams.get('model') ?? 'turbo';
      const surah = intParam(url, 'surah');
      const verse = intParam(url, 'verse');
      if (!MODELS[model]) return send(res, 400, { error: 'Modell unbekannt' });
      if (!(surah >= 1 && surah <= 114)) return send(res, 400, { error: 'Sure ungültig' });
      if (!(verse >= 1 && verse <= SURAHS[surah - 1].verseCount)) return send(res, 400, { error: 'Vers ungültig' });
      if ([...jobs.values()].filter((j) => j.state === 'queued').length >= 8) {
        return send(res, 503, { error: 'Der Server ist gerade beschäftigt. Bitte gleich nochmal versuchen.' });
      }
      const audio = await readBody(req, MAX_UPLOAD_BYTES);
      if (audio.length === 0) return send(res, 400, { error: 'Leere Aufnahme' });
      const job = {
        id: crypto.randomUUID(),
        state: 'queued',
        created: Date.now(),
        model,
        modelLabel: MODELS[model].label,
        surah,
        verse,
        audio,
        mime: String(req.headers['content-type'] ?? ''),
        uploadBytes: audio.length,
      };
      jobs.set(job.id, job);
      queue = queue.then(() => runJob(job));
      return send(res, 202, { id: job.id });
    }
    if (req.method === 'GET' && url.pathname === '/api/job') {
      const job = jobs.get(url.searchParams.get('id') ?? '');
      if (!job) return send(res, 404, { error: 'Auftrag nicht gefunden' });
      return send(res, 200, publicJob(job));
    }
    send(res, 404, { error: 'Nicht gefunden' });
  } catch (e) {
    const status = e?.status ?? 500;
    if (status === 500) console.error('[http]', e);
    if (!res.headersSent) send(res, status, { error: status === 413 ? 'Aufnahme zu groß' : 'Serverfehler' });
  }
});

for (const m of Object.values(MODELS)) startBackend(m);
server.listen(PORT, HOST, () => {
  console.log(`Testseite läuft auf http://${HOST}:${PORT} (App-Stand ${BUILD_INFO.appCommit}, ${THREADS} Threads)`);
});

function shutdown() {
  for (const b of backends.values()) b.proc?.kill('SIGTERM');
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
