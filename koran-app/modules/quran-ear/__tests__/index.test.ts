import { requireOptionalNativeModule } from 'expo';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));

function load(native: object | null): typeof import('../index') {
  jest.mocked(requireOptionalNativeModule).mockReturnValue(native);
  let ear!: typeof import('../index');
  jest.isolateModules(() => {
    ear = jest.requireActual('../index');
  });
  return ear;
}

test('ohne natives Modul: nichts stürzt ab, Laden und Aufnehmen melden einen Fehler', async () => {
  const ear = load(null);
  expect(ear.isAvailable()).toBe(false);
  expect(ear.recordingState()).toEqual({ recording: false, durationMs: 0, meteringDb: -160 });
  await ear.releaseModel();
  await ear.stopRecording();
  await expect(ear.loadModel('/x')).rejects.toThrow('nicht verfügbar');
  await expect(ear.letters(new Int16Array(1))).rejects.toThrow('nicht verfügbar');
  await expect(ear.startRecording('/x')).rejects.toThrow('nicht verfügbar');
});

test('letters: übergibt nur den Ausschnitt und zählt die Rahmen', async () => {
  const letters = jest.fn(async (_pcm: Uint8Array) => new Float32Array(2 * 63).fill(-1).buffer);
  const ear = load({ letters });
  const result = await ear.letters(Int16Array.of(1, 2, 3, 4).subarray(1, 3));
  expect(Array.from(letters.mock.calls[0][0])).toEqual([2, 0, 3, 0]);
  expect(result.frames).toBe(2);
  expect(result.logProbs).toHaveLength(126);
  letters.mockResolvedValue(new ArrayBuffer(0));
  expect(await ear.letters(new Int16Array(10))).toEqual({ frames: 0, logProbs: new Float32Array(0) });
});

test('Pfad aus file://-URI, Fehlermeldung ohne technischen Vorspann', async () => {
  const loadModel = jest.fn(async (_path: string) => {
    throw new Error("Call to function 'QuranEar.loadModel' has been rejected.\n→ Caused by: Die Modell-Datei fehlt.");
  });
  const ear = load({ loadModel });
  await expect(ear.loadModel('file:///a%20b/m.onnx')).rejects.toThrow(/^Die Modell-Datei fehlt\.$/);
  expect(loadModel).toHaveBeenCalledWith('/a b/m.onnx');
});
