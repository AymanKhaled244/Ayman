/**
 * Das Buchstaben-Modell versteht in langen Stücken manchmal eine Stelle nicht, die es allein gut versteht. Entweder
 * setzt es sekundenlang aus, oder es zerfällt: „bisiii lll-ali“ statt der Basmala, viele Zeichen, alle unsicher.
 * Beides wird hier nochmal kürzer angehört und eingesetzt. Was eingesetzt wird, hängt nie vom Soll-Text ab, nur davon,
 * was und wie sicher das Modell hört: Ausgelassenes wird so nicht zu Gelesenem.
 */
import { foldPosteriors, type AcousticFrames, type AcousticResult, type FrameSpan } from './alignAcoustic';
import { CTC_BLANK, CTC_VOCAB_SIZE, SAMPLES_PER_FRAME } from './vocab';
import { transcribe } from './wordCheck';

type Hear = (pcm: Int16Array) => Promise<{ frames: number; logProbs: Float32Array }>;
interface Part {
  audio: AcousticFrames;
  pcm: Int16Array;
}

/** So viel Ton vor einer Lücke hört das Modell mit. Ton danach lässt es wieder aussetzen (gemessen). */
export const GAP_LEAD_FRAMES = 50;
/** Weniger neue Buchstaben sind nur ein Rest vom Rand, z. B. bei einer langen Dehnung. */
export const MIN_GAP_LETTERS = 4;
/** Ab so langer Stille am Stück (2 s) lohnt ein zweites Hören. Ob ein Wort wirklich fehlt, entscheidet erst `DROPOUT_FRAMES`. */
const SILENT_FRAMES = 50;
/**
 * Ein einzelner verirrter Buchstabe teilt eine Lücke oft in zwei kurze. Teile ab dieser Länge gehören zusammen,
 * wenn sie zusammen `LONG_GAP_FRAMES` ergeben (kürzer sind sie meist nur gedehnt gelesen).
 */
const GAP_PIECE_FRAMES = 20;
const LONG_GAP_FRAMES = 75;

interface Gap extends FrameSpan {
  /** Buchstaben, die trotzdem darin stehen */
  letters: number;
}

/** Wo das Modell zu lange (fast) nichts gehört hat. */
function findGaps(onsets: Uint8Array): Gap[] {
  const gaps: Gap[] = [];
  const silentUntil = (from: number): number => {
    let to = from;
    while (to < onsets.length && !onsets[to]) to++;
    return to;
  };
  for (let from = 0; from < onsets.length; ) {
    let to = silentUntil(from);
    let longest = to - from;
    let letters = 0;
    for (let piece = longest; piece >= GAP_PIECE_FRAMES && to < onsets.length; ) {
      const next = silentUntil(to + 1);
      piece = next - to - 1;
      if (piece < GAP_PIECE_FRAMES) break;
      letters++;
      longest = Math.max(longest, piece);
      to = next;
    }
    if (longest >= SILENT_FRAMES || to - from >= LONG_GAP_FRAMES) gaps.push({ from, to, letters });
    from = to + 1;
  }
  return gaps;
}

/**
 * Fehlt rund um diese Stelle ein Wort? Meist ist eine Lücke nur eine lange Dehnung mitten in richtig gefundenen Wörtern;
 * dort nochmal zu hören kostet nur Zeit. `found` = Abgleich, Rahmen über alle Stücke gezählt.
 */
function lacksWord(found: AcousticResult, from: number, to: number): boolean {
  const { words, spans } = found;
  let left = -1;
  let right = -1;
  spans.forEach((span, i) => {
    if (!span || words[i].status !== 'correct') return;
    if (span.from < from && span.from >= (spans[left]?.from ?? 0)) left = i;
    if (span.from >= from && span.from < (spans[right]?.from ?? Infinity)) right = i;
  });
  if (right < 0) return left < 0 || (spans[left] as FrameSpan).to < to;
  return words.slice(left + 1, right).some((w) => w.status !== 'correct');
}

/** Hört jede Lücke, in der ein Wort fehlt, nochmal an und setzt ein, was dort zu hören ist. */
export async function fillGaps(hear: Hear, parts: readonly Part[], align: () => Promise<AcousticResult>): Promise<void> {
  const gaps = parts.map((part) => findGaps(part.audio.onsets));
  if (gaps.every((g) => g.length === 0)) return;
  const found = await align();
  let offset = 0;
  for (const [i, part] of parts.entries()) {
    const start = offset;
    offset += part.audio.frames;
    await fillPart(hear, part, gaps[i].filter((gap) => lacksWord(found, start + gap.from, start + gap.to)));
  }
}

async function fillPart(hear: Hear, part: Part, gaps: readonly Gap[]): Promise<void> {
  const { frames, logProbs } = part.audio;
  if (!logProbs) return;
  let filled = false;
  for (const { from, to, letters: before } of gaps) {
    const start = Math.max(0, from - GAP_LEAD_FRAMES);
    const again = await hear(part.pcm.subarray(start * SAMPLES_PER_FRAME, to * SAMPLES_PER_FRAME));
    const end = Math.min(to, start + again.frames);
    if (end <= from) continue;
    const inside = again.logProbs.subarray((from - start) * CTC_VOCAB_SIZE, (end - start) * CTC_VOCAB_SIZE);
    const heard = foldPosteriors(inside, end - from).onsets.reduce((a, b) => a + b, 0);
    if (heard < before + MIN_GAP_LETTERS) continue;
    logProbs.set(inside, from * CTC_VOCAB_SIZE);
    filled = true;
  }
  if (filled) part.audio = foldPosteriors(logProbs, frames);
}

/** Zerfallen = in 3 s mindestens so viele Zeichen, im Mittel so unsicher. Verstandenes liegt über 0,75, meist bei 1. */
const CRUMBLED_FRAMES = 75;
const CRUMBLED_SIGNS = 5;
const CRUMBLED = 0.7;
/** So sicher muss es beim zweiten Mal sein; ab `CLEAR` wird nicht weiter probiert. */
const UNDERSTOOD = 0.8;
const CLEAR = 0.9;
/** Ein Satz zum Nachhören: 3 bis 8 s bis zur ersten Atempause (so leise im Vergleich), sonst bis zur leisesten Stelle. */
const BREATH = 0.3;
const PHRASE_MIN = 75;
const PHRASE_MAX = 200;
/** Kürzere Reste gehören noch zum Satz davor. */
const REST_FRAMES = 40;
/** Beginnt ein Ausschnitt genau am Satzanfang, erwartet das Modell oft eine Basmala. Etwas später nicht mehr. */
const SKIP_FRAMES = 8;

/** Wo das Modell zwar etwas hinschreibt, sich aber bei fast keinem Zeichen sicher ist. */
function findCrumbled(logProbs: Float32Array, frames: number): FrameSpan[] {
  const signs = transcribe(logProbs, 0, frames);
  const out: FrameSpan[] = [];
  for (let first = 0, last = 0, sum = 0; first < signs.length; sum -= signs[first++].p) {
    while (last < signs.length && signs[last].from < signs[first].from + CRUMBLED_FRAMES) sum += signs[last++].p;
    if (last - first < CRUMBLED_SIGNS || sum / (last - first) >= CRUMBLED) continue;
    const previous = out[out.length - 1];
    const place = { from: signs[first].from, to: signs[last - 1].to };
    if (previous && place.from < previous.to + CRUMBLED_FRAMES) previous.to = Math.max(previous.to, place.to);
    else out.push(place);
  }
  return out;
}

function certainty(logProbs: Float32Array, from: number, to: number): number {
  const signs = transcribe(logProbs, from, to);
  return signs.length < CRUMBLED_SIGNS ? 0 : signs.reduce((sum, s) => sum + s.p, 0) / signs.length;
}

/** Hört zerfallene Stellen Satz für Satz nochmal an und übernimmt, was das Modell dann sicher versteht. */
export async function rehearCrumbled(hear: Hear, part: Part): Promise<void> {
  const { frames, logProbs } = part.audio;
  if (!logProbs) return;
  const { pcm } = part;
  const loudness = Float32Array.from({ length: frames + 1 }, (_, t) => {
    let sum = 0;
    for (let k = Math.max(0, t - 2) * SAMPLES_PER_FRAME; k < (t + 3) * SAMPLES_PER_FRAME; k++) sum += (pcm[k] ?? 0) ** 2;
    return Math.sqrt(sum);
  });
  const quietest = (from: number, to: number): number => {
    let best = from;
    for (let t = from; t <= to; t++) if (loudness[t] < loudness[best]) best = t;
    return best;
  };
  const phraseEnd = (from: number): number => {
    const latest = Math.min(frames, from + PHRASE_MAX);
    const breath = (BREATH * loudness.subarray(from, latest).reduce((a, b) => a + b, 0)) / (latest - from);
    let end = from + PHRASE_MIN;
    while (end < latest && loudness[end] > breath) end++;
    if (end < latest) end = quietest(end, Math.min(latest, end + REST_FRAMES));
    else if (latest < frames) end = quietest(from + PHRASE_MIN, latest);
    return frames - end < REST_FRAMES ? frames : end;
  };
  let changed = false;
  let done = 0;
  for (const place of findCrumbled(logProbs, frames)) {
    let from = place.from < PHRASE_MIN ? 0 : quietest(place.from - PHRASE_MIN, place.from);
    from = Math.max(from, done);
    let lead = from < PHRASE_MIN ? 0 : quietest(Math.max(0, from - PHRASE_MAX), from - PHRASE_MIN);
    while (from < place.to) {
      const to = phraseEnd(from);
      // Mit dem Satz davor versteht es am besten, sonst hilft ein etwas späterer Anfang.
      const starts = certainty(logProbs, from, Math.min(to, place.to)) < UNDERSTOOD ? [...new Set([lead, from, from + SKIP_FRAMES])] : [];
      let best: { start: number; end: number; sure: number; logProbs: Float32Array } | null = null;
      for (const start of starts) {
        const again = await hear(pcm.subarray(start * SAMPLES_PER_FRAME, to * SAMPLES_PER_FRAME));
        const end = Math.min(to, start + again.frames);
        const sure = certainty(again.logProbs, Math.max(from, start) - start, end - start);
        if (sure >= UNDERSTOOD && sure > (best?.sure ?? 0)) best = { start, end, sure, logProbs: again.logProbs };
        if (sure >= CLEAR) break;
      }
      if (best) {
        for (let t = from; t < to; t++) {
          if (t >= best.start && t < best.end) continue;
          logProbs.fill(Math.log(1e-6), t * CTC_VOCAB_SIZE, (t + 1) * CTC_VOCAB_SIZE);
          logProbs[t * CTC_VOCAB_SIZE + CTC_BLANK] = 0;
        }
        const first = Math.max(from, best.start);
        logProbs.set(best.logProbs.subarray((first - best.start) * CTC_VOCAB_SIZE, (best.end - best.start) * CTC_VOCAB_SIZE), first * CTC_VOCAB_SIZE);
        changed = true;
      }
      lead = from;
      from = to;
    }
    done = from;
  }
  if (changed) part.audio = foldPosteriors(logProbs, frames);
}
