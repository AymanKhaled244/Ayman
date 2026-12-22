import { cutSilence } from '../silence';

const tone = (ms: number, amp = 5000): number[] =>
  Array.from({ length: ms * 16 }, (_, i) => Math.round(amp * Math.sin((2 * Math.PI * 400 * i) / 16000)));
const quiet = (ms: number, amp = 0): number[] => Array.from({ length: ms * 16 }, (_, i) => (i % 2 ? amp : -amp));
const ms = (x: Int16Array): number => x.length / 16;

describe('cutSilence', () => {
  it('kürzt Stille am Anfang und Ende auf 100 ms', () => {
    const out = cutSilence(Int16Array.from([...quiet(2000), ...tone(1000), ...quiet(3000)]));
    expect(ms(out)).toBe(1200);
    expect(out.slice(1600, 1600 + 16000)).toEqual(Int16Array.from(tone(1000)));
  });
  it('kürzt auch leises Raumrauschen und lange Pausen mittendrin', () => {
    const out = cutSilence(Int16Array.from([...quiet(1000, 20), ...tone(500), ...quiet(4000, 20), ...tone(500), ...quiet(1000, 20)]));
    expect(ms(out)).toBe(100 + 500 + 200 + 500 + 100);
  });
  it('lässt kurze Pausen und leise gesprochene Stellen stehen', () => {
    const x = Int16Array.from([...tone(500), ...quiet(200), ...tone(500, 400), ...tone(500)]);
    expect(cutSilence(x)).toEqual(x);
  });
  it('kommt mit leeren und ganz stillen Aufnahmen zurecht', () => {
    expect(cutSilence(new Int16Array(0))).toHaveLength(0);
    expect(cutSilence(new Int16Array(16000)).length).toBeLessThanOrEqual(3200);
  });
});
