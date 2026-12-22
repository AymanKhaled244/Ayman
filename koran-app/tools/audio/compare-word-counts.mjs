#!/usr/bin/env node
/**
 * Vergleicht die Wort-Zählung der App (Tanzil Uthmani, siehe src/quran/index.ts) mit der
 * Wort-Zählung von quran.com (Quelle der Wort-für-Wort-Audios und der Zeit-Segmente)
 * für alle 6236 Verse – und schreibt eine kleine Ausnahme-Liste für die App.
 *
 *   NODE_USE_ENV_PROXY=1 node tools/audio/compare-word-counts.mjs
 *   node tools/audio/compare-word-counts.mjs --cache /pfad/zum/cache   (Antworten zwischenspeichern)
 *   node tools/audio/compare-word-counts.mjs --check                    (nur prüfen, nichts schreiben)
 *
 * Schreibt: src/audio/data/wordMapExceptions.json
 *   {
 *     "source": "...", "generated": "YYYY-MM-DD",
 *     "totals": { "ours": 77433, "source": 77429, "mismatchedVerses": n },
 *     "verses": {
 *       "8:6": { "ours": 12, "source": 11, "map": [[0,0], [1,1], [2,2], [3,4], …] },
 *       …                                  // map[quellPosition-1] = [erster, letzter] unser wordIndex
 *     }
 *   }
 * Gespeichert werden nur Zählungen und Index-Zuordnungen (abgeleitete Fakten), kein Text und
 * keine Audio-/Zeitdaten von quran.com – siehe docs/audio-sources.md.
 *
 * `map` entsteht durch Abgleich der Buchstaben-Gerüste (ohne Vokalzeichen, Alif/Hamza): jedes
 * quran.com-Wort deckt die App-Wörter ab, deren Gerüst es überlappt. Passen die Gerüste nicht
 * zusammen, wird proportional zugeordnet und `"approx": true` gesetzt – die App hebt dann nur den
 * Vers hervor statt eines vielleicht falschen Wortes. Geprüft werden ALLE Verse (nicht nur die
 * Wortzahl), damit sich ausgleichende Unterschiede nicht unbemerkt bleiben.
 *
 * Hinweis: Die `audio_url` der Wörter in der API zählt Pausenzeichen mit und ist in vielen
 * Versen falsch (404). Auf dem CDN liegen fortlaufend 001…N – siehe check-wbw-files.mjs.
 *
 * Keine Abhängigkeiten, Node 22.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const QURAN_JSON = join(ROOT, 'src', 'quran', 'data', 'quran-uthmani.json');
const OUT = join(ROOT, 'src', 'audio', 'data', 'wordMapExceptions.json');

// Legacy-Endpunkt (ohne Schlüssel). Seit 2026-12-01 „deprecated“, aber online.
const SOURCE_BASE = 'https://api.qurancdn.com/api/qdc';
const SOURCE_LABEL = 'quran.com (api.qurancdn.com/api/qdc, verses/by_chapter?words=true)';

const args = process.argv.slice(2);
const cacheDir = args.includes('--cache') ? args[args.indexOf('--cache') + 1] : null;
const checkOnly = args.includes('--check');

// --- Unsere Tokenisierung: exakt wie src/quran/index.ts (splitVerse) ---------------------
const LETTER =
  /[A-Za-z0-9\u0621-\u063A\u0641-\u064A\u0660-\u0669\u066E\u066F\u0671-\u06D3\u06D5\u06EE-\u06FC\u06FF\u0750-\u077F\u08A0-\u08C9]/;

function splitVerse(text) {
  const words = [];
  let prefix = '';
  for (const token of text.split(' ')) {
    if (!LETTER.test(token)) {
      if (words.length > 0) words[words.length - 1] += ' ' + token;
      else prefix = prefix ? `${prefix} ${token}` : token;
    } else {
      words.push(prefix ? `${prefix} ${token}` : token);
      prefix = '';
    }
  }
  if (prefix) words.push(prefix);
  return words;
}

// --- Buchstaben-Gerüst: nur Grundbuchstaben, Varianten vereinheitlicht --------------------
const FOLD = new Map([
  ['\u0671', '\u0627'], // ٱ → ا
  ['\u0623', '\u0627'],
  ['\u0625', '\u0627'],
  ['\u0622', '\u0627'],
  ['\u06CC', '\u064A'],
  ['\u0629', '\u0647'], // ة → ه
  ['\u0624', '\u0621'], // ؤ → ء
  ['\u0626', '\u0621'], // ئ → ء
  ['\u06C1', '\u0647'],
]);
const BASE = /[\u0621-\u063A\u0641-\u064A\u0671\u06CC\u06C1]/;

function skeleton(word) {
  let out = '';
  for (const ch of word) {
    if (!BASE.test(ch)) continue;
    const f = FOLD.get(ch) ?? ch;
    // Alif, Alif maqsura und Hamza schreiben Tanzil und quran.com teils unterschiedlich
    // (z. B. 11:13 ٱفْتَرَىٰهُ / افْتَرَاهُ) → weglassen.
    if (f === '\u0627' || f === '\u0621' || f === '\u0649') continue;
    out += f;
  }
  return out;
}

const ARABIC_LETTER = /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3]/;

/**
 * Zuordnung Quell-Wort → Bereich unserer Wörter [erstes, letztes] (0-basiert).
 * exact = die Buchstaben-Gerüste beider Seiten sind (zusammengefügt) gleich.
 */
function buildMap(ours, source) {
  const so = ours.map(skeleton);
  const ss = source.map(skeleton);
  const exact = so.join('') === ss.join('');
  const weight = (s) => Math.max(1, s.length);
  const oursStart = [];
  let acc = 0;
  for (const s of so) {
    oursStart.push(acc);
    acc += weight(s);
  }
  const totalOurs = acc;
  const totalSrc = ss.reduce((a, s) => a + weight(s), 0);
  const scale = exact ? 1 : totalOurs / totalSrc;
  const indexAt = (pos) => {
    let i = 0;
    while (i + 1 < oursStart.length && oursStart[i + 1] <= pos) i++;
    return i;
  };
  const map = [];
  let srcAcc = 0;
  for (const s of ss) {
    const from = srcAcc * scale;
    const to = (srcAcc + weight(s)) * scale;
    srcAcc += weight(s);
    // Ein Quell-Wort deckt alle unsere Wörter ab, deren Gerüst es (überwiegend) überlappt.
    const first = indexAt(from + 0.01);
    const last = Math.max(first, indexAt(to - 0.01));
    map.push([first, last]);
  }
  return { map, exact };
}

async function getJson(url, cacheName) {
  if (cacheDir) {
    const file = join(cacheDir, cacheName);
    if (existsSync(file)) return JSON.parse(await readFile(file, 'utf8'));
  }
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (cacheDir) {
        await mkdir(cacheDir, { recursive: true });
        await writeFile(join(cacheDir, cacheName), JSON.stringify(data));
      }
      return data;
    } catch (error) {
      if (attempt >= 3) throw new Error(`${url}: ${error.message}`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function main() {
  const quran = JSON.parse(await readFile(QURAN_JSON, 'utf8'));
  let totalOurs = 0;
  let totalSrc = 0;
  let positionGaps = 0;
  let skeletonDiff = 0;
  let mismatched = 0;
  const verses = {};
  const histogram = {};

  for (let surah = 1; surah <= 114; surah++) {
    const url =
      `${SOURCE_BASE}/verses/by_chapter/${surah}?words=true&per_page=300` +
      `&word_fields=text_uthmani,char_type_name,position&fields=text_uthmani`;
    const data = await getJson(url, `words-${surah}.json`);
    const list = data.verses;
    if (list.length !== quran[surah - 1].length) {
      throw new Error(`Sure ${surah}: ${list.length} Verse bei der Quelle, ${quran[surah - 1].length} bei uns`);
    }
    for (const v of list) {
      const verse = v.verse_number;
      const text = quran[surah - 1][verse - 1];
      const ours = splitVerse(text);
      // Nur echte Wörter: Typ "word" UND arabische Buchstaben (die Quelle führt z. B. in 2:181
      // die Versnummer fälschlich als "word").
      const srcWords = v.words.filter(
        (w) => w.char_type_name === 'word' && ARABIC_LETTER.test(w.text_uthmani ?? ''),
      );
      srcWords.forEach((w, i) => {
        if (w.position !== i + 1) positionGaps++;
      });
      totalOurs += ours.length;
      totalSrc += srcWords.length;

      const { map, exact } = buildMap(ours, srcWords.map((w) => w.text_uthmani ?? ''));
      if (!exact) skeletonDiff++;
      const identity =
        ours.length === srcWords.length && map.every(([a, b], i) => a === i && b === i);

      if (!identity || !exact) {
        const entry = { ours: ours.length, source: srcWords.length };
        if (!identity) entry.map = map;
        if (!exact) entry.approx = true;
        verses[`${surah}:${verse}`] = entry;
        if (!identity) {
          mismatched++;
          const k = `${srcWords.length - ours.length > 0 ? '+' : ''}${srcWords.length - ours.length}`;
          histogram[k] = (histogram[k] ?? 0) + 1;
        }
        if (process.env.VERBOSE) {
          console.log(`\n${surah}:${verse}`, JSON.stringify(entry));
          console.log('  ours:  ', ours.join(' | '));
          console.log('  source:', srcWords.map((w) => w.text_uthmani).join(' | '));
        }
      }
    }
    process.stdout.write(`\rSure ${surah}/114`);
  }
  process.stdout.write('\n');

  console.log(`Wörter: App ${totalOurs}, quran.com ${totalSrc}`);
  console.log(`Verse, deren Wörter nicht 1:1 zusammenpassen: ${mismatched}`);
  console.log('  Differenz der Wortzahl (Quelle − App) → Anzahl Verse:', histogram);
  console.log(`Verse mit abweichendem Buchstaben-Gerüst (nur ungefähre Zuordnung): ${skeletonDiff}`);
  console.log(`Lücken in der Positions-Zählung der Quelle: ${positionGaps}`);

  if (checkOnly) return;
  const out = {
    source: SOURCE_LABEL,
    generated: new Date().toISOString().slice(0, 10),
    note: 'map[quellPosition-1] = [erster, letzter] wordIndex der App (fehlt = 1:1). approx = Zuordnung nur ungefähr. Wort-Audio-Datei = Quell-Position (geprüft mit check-wbw-files.mjs).',
    totals: { ours: totalOurs, source: totalSrc, mismatchedVerses: mismatched, approx: skeletonDiff },
    verses,
  };
  await mkdir(dirname(OUT), { recursive: true });
  // Eine Zeile pro Vers: gut lesbare Diffs.
  const lines = Object.entries(verses).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const head = JSON.stringify({ ...out, verses: undefined }, null, 2).replace(/\n}$/, '');
  await writeFile(OUT, `${head},\n  "verses": {\n${lines.join(',\n')}\n  }\n}\n`);
  console.log(`Geschrieben: ${OUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
