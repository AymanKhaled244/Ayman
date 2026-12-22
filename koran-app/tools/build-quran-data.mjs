#!/usr/bin/env node
/**
 * Erzeugt die Koran-Daten der App aus Tanzil (https://tanzil.net).
 *
 *   node tools/build-quran-data.mjs
 *   node tools/build-quran-data.mjs --text quran.txt --meta quran-data.xml   (offline, lokale Dateien)
 *
 * Hinter einem HTTPS-Proxy braucht Nodes eingebautes fetch: NODE_USE_ENV_PROXY=1 (Node >= 22.21).
 *
 * Schreibt:
 *   src/quran/data/quran-uthmani.json   string[][]  (Index 0 = Sure 1, innerer Index 0 = Vers 1)
 *   src/quran/data/surahs.json          SurahInfo[] (siehe src/types.ts)
 *   src/quran/data/TANZIL-LICENSE.txt   Copyright-Block aus dem Tanzil-Download, wörtlich
 *
 * Der Text bleibt wörtlich so, wie Tanzil ihn liefert. Einzige Ausnahme: Tanzil stellt Vers 1
 * jeder Sure außer 1 und 9 die Basmala voran (Satz-/Layout-Konvention, die Basmala ist dort nicht
 * Teil von Vers 1). Diese vorangestellte Basmala wird entfernt; die App zeigt sie separat an
 * (BISMILLAH = Text von 1:1).
 *
 * Keine Abhängigkeiten, Node 22.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'src', 'quran', 'data');

/**
 * Tanzil Uthmani, "Text (with aya numbers)" = Zeilen "sura|aya|text".
 * marks/sajdah/rub: Pausenzeichen (ۖ ۗ ۚ …), Sajda-Zeichen ۩ und Rub-el-Hizb ۞ wie im
 * Madina-Mushaf. Ohne diese Parameter liefert Tanzil den Text ganz ohne diese Zeichen.
 * Kein tatweel (Amiri Quran setzt hochgestellte Alifs auch ohne Tatweel korrekt).
 */
const TEXT_URL =
  'https://tanzil.net/pub/download/index.php?quranType=uthmani&outType=txt-2&agree=true' +
  '&marks=true&sajdah=true&rub=true';
const META_URL = 'https://tanzil.net/res/text/metadata/quran-data.xml';

const EXPECTED_SURAHS = 114;
const EXPECTED_VERSES = 6236;

/**
 * Deutsche Bedeutung der Sure-Namen (kuratiert, angelehnt an Bubenheim/Elyas bzw. Rassoul).
 * Prophetennamen: arabische Form + gebräuchliche deutsche Form. Buchstaben-Suren: Buchstaben.
 */
const GERMAN_NAMES = [
  'Die Eröffnende', // 1 Al-Fatiha
  'Die Kuh', // 2 Al-Baqara
  'Die Sippe Imrans', // 3 Al Imran
  'Die Frauen', // 4 An-Nisa
  'Der Tisch', // 5 Al-Maida
  'Das Vieh', // 6 Al-Anam
  'Die Höhen', // 7 Al-Araf
  'Die Beute', // 8 Al-Anfal
  'Die Reue', // 9 At-Tawba
  'Yunus (Jona)', // 10 Yunus
  'Hud', // 11 Hud
  'Yusuf (Josef)', // 12 Yusuf
  'Der Donner', // 13 Ar-Rad
  'Ibrahim (Abraham)', // 14 Ibrahim
  'Das steinige Land', // 15 Al-Hijr
  'Die Bienen', // 16 An-Nahl
  'Die Nachtreise', // 17 Al-Isra
  'Die Höhle', // 18 Al-Kahf
  'Maryam (Maria)', // 19 Maryam
  'Ta-Ha', // 20 Ta-Ha
  'Die Propheten', // 21 Al-Anbiya
  'Die Pilgerfahrt', // 22 Al-Hajj
  'Die Gläubigen', // 23 Al-Muminun
  'Das Licht', // 24 An-Nur
  'Die Unterscheidung', // 25 Al-Furqan
  'Die Dichter', // 26 Ash-Shuara
  'Die Ameisen', // 27 An-Naml
  'Die Geschichte', // 28 Al-Qasas
  'Die Spinne', // 29 Al-Ankabut
  'Die Römer', // 30 Ar-Rum
  'Luqman', // 31 Luqman
  'Die Niederwerfung', // 32 As-Sajda
  'Die Gruppierungen', // 33 Al-Ahzab
  'Saba', // 34 Saba
  'Der Erschaffer', // 35 Fatir
  'Ya-Sin', // 36 Ya-Sin
  'Die sich Reihenden', // 37 As-Saffat
  'Sad', // 38 Sad
  'Die Scharen', // 39 Az-Zumar
  'Der Vergebende', // 40 Ghafir
  'Ausführlich dargelegt', // 41 Fussilat
  'Die Beratung', // 42 Ash-Shura
  'Der Prunk', // 43 Az-Zukhruf
  'Der Rauch', // 44 Ad-Dukhan
  'Die Kniende', // 45 Al-Jathiya
  'Die Sanddünen', // 46 Al-Ahqaf
  'Muhammad', // 47 Muhammad
  'Der Sieg', // 48 Al-Fath
  'Die Gemächer', // 49 Al-Hujurat
  'Qaf', // 50 Qaf
  'Die Aufwirbelnden', // 51 Adh-Dhariyat
  'Der Berg', // 52 At-Tur
  'Der Stern', // 53 An-Najm
  'Der Mond', // 54 Al-Qamar
  'Der Allerbarmer', // 55 Ar-Rahman
  'Das eintreffende Ereignis', // 56 Al-Waqia
  'Das Eisen', // 57 Al-Hadid
  'Die Streitende', // 58 Al-Mujadila
  'Die Versammlung', // 59 Al-Hashr
  'Die Geprüfte', // 60 Al-Mumtahana
  'Die Reihe', // 61 As-Saff
  'Der Freitag', // 62 Al-Jumua
  'Die Heuchler', // 63 Al-Munafiqun
  'Die Übervorteilung', // 64 At-Taghabun
  'Die Scheidung', // 65 At-Talaq
  'Das Verbot', // 66 At-Tahrim
  'Die Herrschaft', // 67 Al-Mulk
  'Das Schreibrohr', // 68 Al-Qalam
  'Die fällig Werdende', // 69 Al-Haqqa
  'Die Aufstiegswege', // 70 Al-Maarij
  'Nuh (Noah)', // 71 Nuh
  'Die Dschinn', // 72 Al-Jinn
  'Der Eingehüllte', // 73 Al-Muzzammil
  'Der Zugedeckte', // 74 Al-Muddaththir
  'Die Auferstehung', // 75 Al-Qiyama
  'Der Mensch', // 76 Al-Insan
  'Die Entsandten', // 77 Al-Mursalat
  'Die Kunde', // 78 An-Naba
  'Die Entreißenden', // 79 An-Naziat
  'Er runzelte die Stirn', // 80 Abasa
  'Das Zusammenrollen', // 81 At-Takwir
  'Das Zerbrechen', // 82 Al-Infitar
  'Die das Maß Verkürzenden', // 83 Al-Mutaffifin
  'Das Zerreißen', // 84 Al-Inshiqaq
  'Die Türme', // 85 Al-Buruj
  'Der Pochende', // 86 At-Tariq
  'Der Höchste', // 87 Al-Ala
  'Die Bedeckende', // 88 Al-Ghashiya
  'Die Morgendämmerung', // 89 Al-Fajr
  'Die Stadt', // 90 Al-Balad
  'Die Sonne', // 91 Ash-Shams
  'Die Nacht', // 92 Al-Lail
  'Die Morgenhelle', // 93 Ad-Duha
  'Das Weiten', // 94 Ash-Sharh
  'Die Feige', // 95 At-Tin
  'Das Anhaftende', // 96 Al-Alaq
  'Die Bestimmung', // 97 Al-Qadr
  'Der klare Beweis', // 98 Al-Bayyina
  'Das Beben', // 99 Az-Zalzala
  'Die Rennenden', // 100 Al-Adiyat
  'Das Verhängnis', // 101 Al-Qaria
  'Die Vermehrung', // 102 At-Takathur
  'Das Zeitalter', // 103 Al-Asr
  'Der Stichler', // 104 Al-Humaza
  'Der Elefant', // 105 Al-Fil
  'Die Quraisch', // 106 Quraish
  'Die Hilfeleistung', // 107 Al-Maun
  'Der Überfluss', // 108 Al-Kawthar
  'Die Ungläubigen', // 109 Al-Kafirun
  'Die Hilfe', // 110 An-Nasr
  'Die Palmfasern', // 111 Al-Masad
  'Die Aufrichtigkeit', // 112 Al-Ikhlas
  'Das Frühlicht', // 113 Al-Falaq
  'Die Menschen', // 114 An-Nas
];

// Harakat, Koran-Zeichen, hochgestellte Buchstaben: nur für den Basmala-Vergleich entfernt.
const COMBINING_MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const bare = (s) => s.replace(COMBINING_MARKS, '');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--text' || a === '--meta') args[a.slice(2)] = argv[++i];
    else if (a === '-h' || a === '--help') args.help = true;
    else throw new Error(`Unbekanntes Argument: ${a}`);
  }
  return args;
}

async function load(localPath, url) {
  if (localPath) return readFile(localPath, 'utf8');
  console.log(`Lade ${url}`);
  const res = await fetch(url, { headers: { 'User-Agent': 'quran-data-builder' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} für ${url}`);
  return res.text();
}

function assert(cond, msg) {
  if (!cond) throw new Error(`Prüfung fehlgeschlagen: ${msg}`);
}

function decodeXml(s) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&amp;/g, '&');
}

/** Liest die <sura .../>-Einträge aus quran-data.xml. */
function parseMetadata(xml) {
  const suras = [];
  for (const m of xml.matchAll(/<sura\s([^>]*?)\/?>/g)) {
    const attrs = {};
    for (const a of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = decodeXml(a[2]);
    suras.push(attrs);
  }
  assert(suras.length === EXPECTED_SURAHS, `${EXPECTED_SURAHS} Suren in den Metadaten (gefunden: ${suras.length})`);
  return suras.map((s, i) => {
    const number = Number(s.index);
    assert(number === i + 1, `Metadaten in Reihenfolge (Eintrag ${i + 1} hat index=${s.index})`);
    const type = (s.type || '').toLowerCase();
    assert(type === 'meccan' || type === 'medinan', `Sure ${number}: type Meccan/Medinan (ist "${s.type}")`);
    const verseCount = Number(s.ayas);
    assert(Number.isInteger(verseCount) && verseCount > 0, `Sure ${number}: ayas`);
    assert(s.name && s.tname, `Sure ${number}: name und tname`);
    return {
      number,
      // Tanzil schreibt den Namen von Sure 14 ohne Hamza; nur der Name, nie der Koran-Text.
      nameArabic: number === 14 ? '\u0625\u0628\u0631\u0627\u0647\u064a\u0645' : s.name,
      nameTransliterated: s.tname,
      nameGerman: GERMAN_NAMES[i],
      verseCount,
      revelation: type,
    };
  });
}

/** Zerlegt den Tanzil-Download in Verse und den Copyright-Block. */
function parseText(raw) {
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
  const verses = [];
  const license = [];
  for (const line of lines) {
    if (line.startsWith('#')) {
      license.push(line);
      continue;
    }
    if (line.trim() === '') continue;
    const m = /^(\d+)\|(\d+)\|(.+)$/.exec(line);
    assert(m, `Zeilenformat "sura|aya|text": ${line.slice(0, 40)}`);
    verses.push({ surah: Number(m[1]), verse: Number(m[2]), text: m[3] });
  }
  assert(license.length > 0, 'Copyright-Block vorhanden');
  assert(verses.length === EXPECTED_VERSES, `${EXPECTED_VERSES} Verse (gefunden: ${verses.length})`);
  return { verses, license };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('node tools/build-quran-data.mjs [--text quran.txt] [--meta quran-data.xml]');
    return;
  }

  const [rawText, rawMeta] = await Promise.all([load(args.text, TEXT_URL), load(args.meta, META_URL)]);
  const surahs = parseMetadata(rawMeta);
  const { verses, license } = parseText(rawText);

  // In Suren gruppieren, Reihenfolge und Anzahl prüfen.
  const quran = surahs.map(() => []);
  for (const v of verses) {
    assert(v.surah >= 1 && v.surah <= EXPECTED_SURAHS, `Sure ${v.surah} im Bereich`);
    const list = quran[v.surah - 1];
    assert(v.verse === list.length + 1, `Vers ${v.surah}:${v.verse} in Reihenfolge`);
    assert(v.text === v.text.trim() && !v.text.includes('  '), `Vers ${v.surah}:${v.verse} ohne doppelte/Rand-Leerzeichen`);
    list.push(v.text);
  }
  surahs.forEach((s, i) =>
    assert(quran[i].length === s.verseCount, `Sure ${s.number}: ${s.verseCount} Verse (Text hat ${quran[i].length})`),
  );

  // Basmala vor Vers 1 entfernen (alle Suren außer 1 und 9).
  const bismillah = quran[0][0];
  const bismillahWords = bismillah.split(' ');
  const bismillahBare = bare(bismillah);
  assert(bismillahWords.length === 4 && bismillahBare === 'بسم ٱلله ٱلرحمن ٱلرحيم', `1:1 ist die Basmala (${bismillah})`);
  let stripped = 0;
  const variants = new Map();
  for (const s of surahs) {
    const first = quran[s.number - 1][0];
    const words = first.split(' ');
    const prefix = words.slice(0, 4).join(' ');
    const hasBasmala = bare(prefix) === bismillahBare;
    if (s.number === 1) continue;
    if (s.number === 9) {
      assert(!hasBasmala, 'Sure 9 beginnt ohne Basmala');
      continue;
    }
    assert(hasBasmala && words.length > 4, `Sure ${s.number}: Vers 1 beginnt mit vorangestellter Basmala`);
    if (prefix !== bismillah) {
      const list = variants.get(prefix) ?? [];
      list.push(s.number);
      variants.set(prefix, list);
    }
    quran[s.number - 1][0] = words.slice(4).join(' ');
    stripped++;
  }

  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'quran-uthmani.json'), JSON.stringify(quran, null, 1) + '\n');
  await writeFile(join(OUT_DIR, 'surahs.json'), JSON.stringify(surahs, null, 2) + '\n');
  await writeFile(join(OUT_DIR, 'TANZIL-LICENSE.txt'), license.join('\n') + '\n');

  console.log(`OK: ${surahs.length} Suren, ${verses.length} Verse.`);
  console.log(`Vorangestellte Basmala entfernt in ${stripped} Suren (alle außer 1 und 9).`);
  for (const [prefix, nums] of variants) {
    console.log(`  Abweichende Schreibung der vorangestellten Basmala "${prefix}" in Sure ${nums.join(', ')}`);
  }
  console.log(`Geschrieben nach ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
