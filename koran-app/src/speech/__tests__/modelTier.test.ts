import { ACCURATE_MIN_MEMORY_BYTES, chooseModelTier, MODELS } from '../modelConfig';
import { joinSegments } from '../whisper';

const GB = 1024 ** 3;

describe('chooseModelTier', () => {
  it('iPhone 11/12/13 (4 GB) → schnelles Modell', () => {
    expect(chooseModelTier(3.7 * GB)).toBe('fast');
  });
  it('iPhone 14/15/16 (6–8 GB) → genaues Modell', () => {
    expect(chooseModelTier(5.6 * GB)).toBe('accurate');
    expect(chooseModelTier(7.5 * GB)).toBe('accurate');
  });
  it('unbekannt → genaues Modell', () => {
    expect(chooseModelTier(null)).toBe('accurate');
    expect(chooseModelTier(0)).toBe('accurate');
  });
  it('Grenze liegt zwischen 4 und 6 GB', () => {
    expect(ACCURATE_MIN_MEMORY_BYTES).toBeGreaterThan(4 * GB);
    expect(ACCURATE_MIN_MEMORY_BYTES).toBeLessThan(6 * GB);
  });
  it('beide Modelle haben Größe, Prüfsumme und verschiedene Dateinamen', () => {
    for (const m of Object.values(MODELS)) {
      expect(m.sizeBytes).toBeGreaterThan(100_000_000);
      expect(m.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(MODELS.accurate.fileName).not.toBe(MODELS.fast.fileName);
  });
});

describe('joinSegments', () => {
  it('setzt Segmente mit Leerzeichen zusammen (kein Zusammenkleben)', () => {
    expect(
      joinSegments({ result: 'بِإِذْنِهِيَعْلَمُ', segments: [{ text: 'بِإِذْنِهِ' }, { text: 'يَعْلَمُ ' }] as never }),
    ).toBe('بِإِذْنِهِ يَعْلَمُ');
  });
  it('ohne Segmente → result', () => {
    expect(joinSegments({ result: 'x', segments: [] })).toBe('x');
  });
});
