/// <reference types="jest" />
/**
 * Prüft echte Wortzeiten aller Rezitatoren gegen unseren Text, mit dem Code der App. Läuft NICHT im normalen `npx jest`
 * (tools/ ist ausgeschlossen) und braucht vorher heruntergeladene Antworten, je Datei `<Rezitator>-<Sure>.json`:
 *
 *   AUDIO_TIMING_DIR=/tmp/timing npx jest --testPathIgnorePatterns=/node_modules/ --testPathPatterns=verify-timing
 *
 * Adressen: `sourceFor(reciter).timingUrl(surah)` (src/audio/sources.ts). Bei mp3quran höchstens 600 Abrufe je Minute.
 * Die Antworten werden bewusst nicht ins Repo gelegt (siehe docs/audio-sources.md).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { verseWordCounts } from '@/audio/playback';
import { RECITERS } from '@/audio/reciters';
import { buildTimeline, currentWordAt, highlightAt } from '@/audio/segments';
import { sourceFor } from '@/audio/sources';
import { sourceWordCount } from '@/audio/wordMap';

const DIR = process.env.AUDIO_TIMING_DIR;
const run = DIR ? describe : describe.skip;

run('real timing data', () => {
  const summary: string[] = [];
  afterAll(() => console.log(summary.join('\n')));

  for (const reciter of RECITERS) {
    it(`${reciter.id}: every surah lines up with our words`, () => {
      const source = sourceFor(reciter);
      let surahs = 0;
      let missingVerses = 0;
      let verseOnly = 0;
      let words = 0;
      let covered = 0;
      let segments = 0;
      let lost = 0;
      // gezählt statt je Wort `expect`: 2,7 Millionen Aufrufe wären zu langsam
      let broken = 0;
      for (let surah = 1; surah <= 114; surah++) {
        const file = join(DIR!, `${reciter.id}-${surah}.json`);
        if (!existsSync(file)) continue;
        const timing = source.parseTiming(JSON.parse(readFileSync(file, 'utf8')), surah);
        const counts = verseWordCounts(surah);
        const wc = (v: number) => counts[v - 1] ?? 0;
        const tl = buildTimeline(timing, wc, { words: source.words, versesOnly: source.versesOnly(surah) });
        surahs++;
        missingVerses += counts.length - timing.verses.length;
        verseOnly += tl.verseOnly.size;
        for (let i = 1; i < timing.verses.length; i++) {
          if (timing.verses[i].fromMs < timing.verses[i - 1].fromMs) broken++;
        }
        for (const v of timing.verses) {
          if (v.toMs <= v.fromMs) broken++;
          const expected = sourceWordCount(surah, v.verse, wc(v.verse), source.words);
          words += expected;
          covered += new Set(v.segments.map((x) => x.position).filter((p) => p <= expected)).size;
          for (const seg of v.segments) {
            const mid = (seg.startMs + seg.endMs) / 2;
            segments++;
            if (currentWordAt(tl.entries, mid)?.verse !== v.verse) lost++;
            const h = highlightAt(tl, mid, wc);
            if (h?.words && (h.words[0] < 0 || h.words[1] >= wc(h.verse))) broken++;
          }
        }
      }
      summary.push(`${reciter.id}: Suren ${surahs}, Verse ohne Zeiten ${missingVerses}, nur Vers ${verseOnly}, Wörter ${covered}/${words}, falsch zugeordnet ${lost}/${segments}`);
      expect(surahs).toBeGreaterThan(0);
      expect(broken).toBe(0);
      expect(lost / segments).toBeLessThan(0.01);
    });
  }
});
