describe('Spracherkennung in Jest (ohne natives Modul)', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('isSpeechSupported() ist false, mit deutscher Begründung', () => {
    const { isSpeechSupported, unsupportedReason } = require('../support');
    expect(isSpeechSupported()).toBe(false);
    expect(unsupportedReason()).toMatch(/Spracherkennung/);
  });

  it('der ganze öffentliche Teil lässt sich ohne native Module importieren', () => {
    expect(() => require('../index')).not.toThrow();
  });

  it('getModelState() liefert unsupported, ohne expo-file-system zu nutzen', async () => {
    const speech = require('../index');
    await expect(speech.getModelState()).resolves.toEqual({
      kind: 'unsupported',
      reason: speech.unsupportedReason(),
    });
    await expect(speech.downloadModel(() => undefined)).resolves.toMatchObject({ kind: 'unsupported' });
  });

  it('recognizeRecording() wirft eine deutsche Meldung statt abzustürzen', async () => {
    const speech = require('../index');
    const at = { surah: 1, startVerse: 1 };
    await expect(speech.recognizeRecording('file:///x.wav', 'file:///m.onnx', at)).rejects.toThrow(/Spracherkennung/);
  });

  it('Expo Go → eigene Meldung', () => {
    jest.doMock('expo-constants', () => {
      const actual = jest.requireActual('expo-constants');
      return {
        __esModule: true,
        ...actual,
        default: { ...actual.default, executionEnvironment: actual.ExecutionEnvironment.StoreClient },
      };
    });
    const { isSpeechSupported, unsupportedReason } = require('../support');
    expect(isSpeechSupported()).toBe(false);
    expect(unsupportedReason()).toBe(
      'Die Spracherkennung funktioniert nur in der installierten App, nicht in Expo Go. Lesen und Auswendiglernen ohne Prüfung gehen trotzdem.',
    );
    jest.dontMock('expo-constants');
  });

  it('Web → false', () => {
    const RN = require('react-native');
    const original = RN.Platform.OS;
    Object.defineProperty(RN.Platform, 'OS', { value: 'web', configurable: true });
    try {
      const { isSpeechSupported, unsupportedReason } = require('../support');
      expect(isSpeechSupported()).toBe(false);
      expect(unsupportedReason()).toMatch(/Browser/);
    } finally {
      Object.defineProperty(RN.Platform, 'OS', { value: original, configurable: true });
    }
  });

  it('mit vorhandenem nativen Modul (Dev-Build) → true', () => {
    jest.doMock('../../../modules/quran-ear', () => ({ isAvailable: () => true }));
    jest.doMock('expo-constants', () => {
      const actual = jest.requireActual('expo-constants');
      return {
        __esModule: true,
        ...actual,
        default: { ...actual.default, executionEnvironment: actual.ExecutionEnvironment.Bare },
      };
    });
    try {
      const { isSpeechSupported, unsupportedReason } = require('../support');
      expect(isSpeechSupported()).toBe(true);
      expect(unsupportedReason()).toBe('');
    } finally {
      jest.dontMock('../../../modules/quran-ear');
      jest.dontMock('expo-constants');
    }
  });
});
