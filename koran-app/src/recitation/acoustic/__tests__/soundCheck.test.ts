import { getRefWords } from '@/quran';

import { scoreChanges, soundChanges, type SoundContext } from '../soundCheck';
import { freeSound } from '../readings';
import { alignOutputs, modelOutputs, sequenceScore } from '../soundScore';
import { CTC_BLANK, CTC_CHARS, CTC_VOCAB_SIZE } from '../vocab';

const word = (surah: number, verse: number, i: number): string => getRefWords(surah, verse, verse)[i].display;
const changes = (display: string, kind: string, context: Partial<SoundContext> = {}): string[] =>
  soundChanges(display, { stopped: false, next: null, ...context })
    .filter((c) => c.kind === kind)
    .map((c) => c.word);

/** Ton, in dem jedes Zeichen 2 Rahmen dauert, danach 1 Rahmen Leerlauf. `share` = so sicher ist das Modell. */
function speak(outputs: readonly number[], share = 0.98): Float32Array {
  const frames = outputs.flatMap((v) => [v, v, CTC_BLANK]);
  const p = new Float32Array(frames.length * CTC_VOCAB_SIZE).fill(Math.log((1 - share) / CTC_VOCAB_SIZE));
  frames.forEach((v, t) => (p[t * CTC_VOCAB_SIZE + v] = Math.log(share)));
  return p;
}

describe('modelOutputs', () => {
  const text = (w: string): string => modelOutputs(w).map((v) => CTC_CHARS[v]).join('');

  it('ohne Pausenzeichen, sonst wie im Koran-Text', () => {
    expect(text('\u0648\u064e\u0644\u064e\u062f\u064c\u06d6')).toBe('\u0648\u064e\u0644\u064e\u062f\u064c');
  });

  it('kleines Alif: Verbindungsstrich nur nach verbindenden Buchstaben und nicht am Wortende', () => {
    expect(text(word(1, 1, 2))).toBe('\u0671\u0644\u0631\u0651\u064e\u062d\u0652\u0645\u064e\u0640\u0670\u0646\u0650');
    expect(text(word(1, 6, 1))).toBe(word(1, 6, 1)); // sirat: nach ra keiner
    expect(text('\u0639\u064e\u0644\u064e\u0649\u0670')).toBe('\u0639\u064e\u0644\u064e\u0649\u0670');
  });
});

describe('sequenceScore und alignOutputs', () => {
  const [a, b, c] = [10, 20, 30];

  it('die gesprochene Folge passt besser als jede andere', () => {
    const p = speak([a, b, c]);
    const end = p.length / CTC_VOCAB_SIZE;
    const own = sequenceScore(p, [a, b, c], 0, end);
    for (const other of [[a, b], [a, c, b], [a, b, c, a], [a, 21, c]]) expect(sequenceScore(p, other, 0, end)).toBeLessThan(own - 5);
  });

  it('zweimal derselbe Buchstabe braucht Leerlauf dazwischen', () => {
    const p = speak([a, a]);
    const end = p.length / CTC_VOCAB_SIZE;
    expect(sequenceScore(p, [a, a], 0, end)).toBeGreaterThan(sequenceScore(p, [a], 0, end) + 3);
  });

  it('findet jedes Zeichen; zu kurzer Ton ergibt nichts', () => {
    const p = speak([a, b, c]);
    expect(alignOutputs(p, [a, b, c], 0, 9)?.map((s) => s.from)).toEqual([0, 3, 6]);
    expect(alignOutputs(p, [a, b, c], 0, 2)).toBeNull();
    expect(sequenceScore(p, [a, b, c], 0, 2)).toBe(-Infinity);
  });
});

describe('soundChanges', () => {
  it('Endvokal: alle anderen Endungen, ar-rahmanu statt ar-rahmani', () => {
    const own = word(1, 3, 0);
    const found = changes(own, 'ending', { next: word(1, 3, 1) });
    expect(found).toContain(own.replace(/\u0650$/, '\u064f'));
    expect(found).toContain(own.replace(/\u0650$/, '\u064e'));
    expect(found).not.toContain(own);
  });

  it('beim Anhalten (Waqf) entfällt der Endvokal, der Rest des Wortes wird weiter geprüft', () => {
    expect(changes(word(1, 3, 0), 'ending', { stopped: true })).toEqual([]);
    expect(changes(word(112, 1, 3), 'vowel', { stopped: true }).length).toBeGreaterThan(0);
  });

  it('Tanwin: nabiyyun statt nabiyyin; -an ohne stummes Alif', () => {
    const nabiy = word(43, 6, 3);
    expect(nabiy.endsWith('\u064d')).toBe(true);
    expect(changes(nabiy, 'ending')).toContain(nabiy.replace('\u064d', '\u064c'));
    expect(changes('\u0647\u064f\u062f\u064b\u0627', 'ending')).toContain('\u0647\u064f\u062f\u064c');
  });

  it('Tanwin vor Hamzat al-Wasl bekommt einen Hilfsvokal und wird nicht geprüft', () => {
    expect(changes(word(112, 1, 3), 'ending', { next: word(112, 2, 0) })).toEqual([]);
  });

  it('ihad statt ahad: Hamza wechselt die Schreibung', () => {
    expect(changes(word(112, 1, 3), 'vowel')).toContain('\u0625\u0650\u062d\u064e\u062f\u064c');
  });

  it('Vokal vor einer Dehnung gehört zur Dehnung', () => {
    // qala, fihi, yaqulu: der lange Vokal wird nicht geprüft
    expect(changes('\u0642\u064e\u0627\u0644\u064e', 'vowel')).toEqual([]);
    expect(changes('\u0641\u0650\u064a\u0647\u0650', 'vowel')).toEqual([]);
    expect(changes('\u064a\u064e\u0642\u064f\u0648\u0644\u064f', 'vowel').every((w) => w.includes('\u0642\u064f\u0648'))).toBe(true);
  });

  it('-hu und -hi mit kleinem Waw oder Ya: das kleine Zeichen gehört zum Vokal', () => {
    expect(changes('\u0644\u064e\u0647\u064f\u06e5', 'ending')).toContain('\u0644\u064e\u0647\u0650');
  });

  it('verschluckter Vokal: kufwan statt kufuwan', () => {
    const own = word(112, 4, 3);
    expect(changes(own, 'vowel')).toContain(own.replace('\u0641\u064f', '\u0641\u0652'));
  });

  it('ähnliche Buchstaben: kul statt qul, sirat mit sin, ahat statt ahad', () => {
    expect(changes(word(112, 1, 0), 'letter')).toContain('\u0643\u064f\u0644\u0652');
    expect(changes(word(1, 7, 0), 'letter')).toContain(word(1, 7, 0).replace('\u0635', '\u0633'));
    expect(changes(word(112, 1, 3), 'letter')).toContain(word(112, 1, 3).replace('\u062f', '\u062a'));
  });

  it('angeglichener Buchstabe ist kein eigener Laut: qad tabayyana', () => {
    const qad = changes('\u0642\u064e\u062f', 'letter');
    expect(qad).toContain('\u0643\u064e\u062f');
    expect(qad.every((w) => w.endsWith('\u062f'))).toBe(true);
    expect(changes('\u0639\u064e\u0628\u064e\u062f\u062a\u0651\u064f\u0645\u0652', 'letter').some((w) => !w.includes('\u062f'))).toBe(false);
  });

  it('Tanwin geht vor den meisten Buchstaben in diesen auf: der Kurzvokal klingt dort genauso', () => {
    // 2:182 musin janafan, 5:28 bibasitin yadiya, 2:218 ghafurun rahim
    for (const [s, v, i] of [[2, 182, 3], [5, 28, 7], [2, 218, 14]]) {
      const own = word(s, v, i);
      expect(own).toMatch(/[\u064b-\u064d]$/);
      const found = changes(own, 'ending', { next: word(s, v, i + 1) });
      expect(found.length).toBeGreaterThan(0);
      expect(found.every((w) => /[\u064b-\u064d]$/.test(w))).toBe(true);
    }
    // vor einem Kehllaut bleibt das -n hörbar (samiʿun ʿalim, 2:181)
    const sami = '\u0633\u064e\u0645\u0650\u064a\u0639\u064c';
    expect(changes(sami, 'ending', { next: '\u0639\u064e\u0644\u0650\u064a\u0645\u064c' })).toContain(sami.replace('\u064c', '\u064f'));
  });

  it('umgekehrt klingt ein Kurzvokal vor r l m n w y wie Tanwin', () => {
    const own = word(1, 5, 1); // naʿbudu wa-iyyaka
    const before = (next: string): string[] => changes(own, 'ending', { next });
    expect(before(word(1, 5, 2)).some((w) => /[\u064b-\u064d]/.test(w))).toBe(false);
    expect(before(word(1, 5, 2))).toHaveLength(2);
    expect(before('\u0642\u064e\u0627\u0644\u064e')).toContain(own.replace(/\u064f$/, '\u064c'));
  });

  it('sad mit kleinem sin: beide Aussprachen sind richtig', () => {
    for (const [s, v, i] of [[2, 245, 13], [7, 69, 21], [52, 37, 6], [88, 22, 2]]) {
      const [ref] = getRefWords(s, v, v).slice(i);
      expect(ref.display).toContain('\u0635');
      expect(changes(ref.display, 'letter').some((w) => !w.includes('\u0635'))).toBe(true);
      const found = changes(ref.display, 'letter', { free: freeSound(ref) });
      expect(found.every((w) => w.includes('\u0635'))).toBe(true);
      expect(changes(ref.display, 'vowel', { free: freeSound(ref) }).length).toBeGreaterThan(0);
    }
  });

  it('daʿf/duʿf in 30:54: a und u sind richtig, der Vokal zählt dort nicht; anderswo schon', () => {
    const at = (s: number, v: number, i: number): string[] => {
      const ref = getRefWords(s, v, v)[i];
      return changes(ref.display, 'vowel', { free: freeSound(ref) }).filter((w) => !/^\u0636\u064e/.test(w));
    };
    for (const i of [4, 9, 16]) expect(at(30, 54, i)).toEqual([]);
    const daf = getRefWords(8, 66, 66).findIndex((w) => /^\u0636\u064e\u0639\u0652\u0641/.test(w.display));
    expect(at(8, 66, daf)).toHaveLength(2);
  });

  it('-iya am Wortende: i und y verschmelzen, „-ya“ ist kein eigener Fehler (yadiya)', () => {
    const own = word(5, 28, 8);
    expect(own).toBe('\u064a\u064e\u062f\u0650\u0649\u064e');
    expect(changes(own, 'vowel').some((w) => w.includes('\u062f\u0652'))).toBe(false);
    expect(changes(own, 'vowel')).toContain(own.replace('\u0650', '\u064f'));
  });

  it('Hamza und kleines Ya auf dem Verbindungsstrich bleiben erhalten', () => {
    // shayʾan, ibrahim (2:124), al-akhira (2:4)
    const shay = '\u0634\u064e\u064a\u0652\u0640\u0654\u064b\u0627';
    expect(changes(shay, 'ending')).toContain('\u0634\u064e\u064a\u0652\u0640\u0654\u064c');
    expect(changes(shay, 'vowel')).toContain('\u0634\u064f\u064a\u0652\u0640\u0654\u064b\u0627');
    const ibrahim = '\u0625\u0650\u0628\u0652\u0631\u064e\u0670\u0647\u0650\u0640\u06e7\u0645\u064e';
    const all = soundChanges(ibrahim, { stopped: false, next: null }).map((c) => c.word);
    expect(all.every((w) => w.includes('\u0640\u06e7'))).toBe(true);
    // das lange i wird wie bei fihi nicht geprüft
    expect(all.every((w) => /[\u0647\u062d\u062e]\u0650\u0640/.test(w))).toBe(true);
  });
});

describe('scoreChanges', () => {
  const words = getRefWords(1, 3, 3).map((w) => w.display);
  const said = (first: string): Float32Array => speak([...modelOutputs(first), 0, ...modelOutputs(words[1])]);
  const score = (p: Float32Array, change: string): number =>
    scoreChanges(p, { from: 0, to: p.length / CTC_VOCAB_SIZE }, words, 0, [{ kind: 'ending', word: change, letter: 0, sound: null }])?.[0] ?? NaN;
  const rahmanu = words[0].replace(/\u0650$/, '\u064f');

  it('über 0, wenn die Abweichung gesagt wurde, sonst darunter', () => {
    expect(score(said(rahmanu), rahmanu)).toBeGreaterThan(5);
    expect(score(said(words[0]), rahmanu)).toBeLessThan(-5);
  });

  it('zu kurzer Ausschnitt: kein Ergebnis', () => {
    expect(scoreChanges(said(words[0]), { from: 0, to: 4 }, words, 0, [])).toBeNull();
  });
});
