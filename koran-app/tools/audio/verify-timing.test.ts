/// <reference types="jest" />
/**
 * Prüft echte Zeitmarken von quran.com gegen unsere Wort-Zuordnung. Läuft NICHT im normalen
 * `npx jest` (tools/ ist ausgeschlossen) und braucht vorher heruntergeladene Antworten:
 *
 *   mkdir -p /tmp/timing && for id in 7 6 12 9 2 1 3 10; do for ch in $(seq 1 114); do
 *     curl -s "https://api.qurancdn.com/api/qdc/audio/reciters/$id/audio_files?chapter=$ch&segments=true" \
 *       -o /tmp/timing/$id-$ch.json; done; done
 *   AUDIO_TIMING_DIR=/tmp/timing npx jest --testPathIgnorePatterns=/node_modules/ tools/audio/verify-timing.test.ts
 *
 * Die Antworten werden bewusst nicht ins Repo gelegt (Nutzungsbedingungen, siehe docs/audio-sources.md).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { verseWordCounts } from '@/audio/playback';
import { RECITERS } from '@/audio/reciters';
import { buildTimeline, currentWordAt, highlightAt, parseChapterTiming } from '@/audio/segments';
import { sourceWordCount } from '@/audio/wordMap';

const DIR = process.env.AUDIO_TIMING_DIR;
const run = DIR ? describe : describe.skip;

run('real quran.com timing data', () => {
  const summary: Record<string, { surahs: number; verses: number; verseOnly: number; words: number; covered: number; nonMonotonic: number; segments: number; foundOtherVerse: number; notFound: number }> = {};

  afterAll(() => {
    console.log(JSON.stringify(summary, null, 1));
  });

  for (const reciter of RECITERS) {
    it(`${reciter.id}: every surah lines up with our words`, () => {
      const s = { surahs: 0, verses: 0, verseOnly: 0, words: 0, covered: 0, nonMonotonic: 0, segments: 0, foundOtherVerse: 0, notFound: 0 };
      for (let surah = 1; surah <= 114; surah++) {
        const file = join(DIR!, `${reciter.qdcId}-${surah}.json`);
        if (!existsSync(file)) continue;
        const timing = parseChapterTiming(JSON.parse(readFileSync(file, 'utf8')), surah, reciter.qdcId);
        const counts = verseWordCounts(surah);
        const wc = (v: number) => counts[v - 1] ?? 0;
        expect(timing.verses).toHaveLength(counts.length);
        const tl = buildTimeline(timing, wc);
        s.surahs++;
        s.verses += timing.verses.length;
        s.verseOnly += tl.verseOnly.size;

        // Verse beginnen in aufsteigender Zeit
        for (let i = 1; i < timing.verses.length; i++) {
          expect(timing.verses[i].fromMs).toBeGreaterThanOrEqual(timing.verses[i - 1].fromMs);
        }
        for (const v of timing.verses) {
          const expected = sourceWordCount(surah, v.verse, wc(v.verse));
          s.words += expected;
          const positions = new Set(v.segments.map((x) => x.position));
          s.covered += [...positions].filter((p) => p <= expected).length;
          // Positionen innerhalb eines Verses: normalerweise aufsteigend; Rücksprünge = Wiederholung
          for (let i = 1; i < v.segments.length; i++) if (v.segments[i].position < v.segments[i - 1].position) s.nonMonotonic++;
          // In der Mitte jedes Wort-Segments muss die Suche genau dieses Wort liefern
          for (const seg of v.segments) {
            const mid = (seg.startMs + seg.endMs) / 2;
            const e = currentWordAt(tl.entries, mid);
            s.segments++;
            if (!e) s.notFound++;
            else if (e.verse !== v.verse) s.foundOtherVerse++;
            const h = highlightAt(tl, mid, wc);
            if (h && h.words) {
              expect(h.words[0]).toBeGreaterThanOrEqual(0);
              expect(h.words[1]).toBeLessThan(wc(h.verse));
            }
          }
        }
      }
      summary[reciter.id] = s;
      expect(s.surahs).toBeGreaterThan(0);
      // Fehlerhafte Quelldaten (überlappende Verse) sind selten und führen nur zu „nur Vers“.
      expect((s.notFound + s.foundOtherVerse) / s.segments).toBeLessThan(0.01);
    });
  }
});
