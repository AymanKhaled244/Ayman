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
  await ear.releaseEars();
  await ear.stopRecording();
  await expect(ear.loadModel('/x')).rejects.toThrow('nicht verfügbar');
  await expect(ear.letters(new Int16Array(1))).rejects.toThrow('nicht verfügbar');
  await expect(ear.loadEar('tilawa', '/x')).rejects.toThrow('nicht verfügbar');
  await expect(ear.runEar('tilawa', new Float32Array(80), 1)).rejects.toThrow('nicht verfügbar');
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

test('runEar: Form, Ein- und Ausgang je Modell; Rahmen und Klassen stehen vor den Werten', async () => {
  const out = new Uint8Array(8 + 6 * 4);
  new Int32Array(out.buffer, 0, 2).set([2, 3]);
  new Float32Array(out.buffer, 8).set([-1, -2, -3, -4, -5, -6]);
  const runEar = jest.fn(async (..._args: unknown[]) => out.buffer);
  const loadEar = jest.fn(async () => undefined);
  const ear = load({ loadEar, runEar });

  await ear.loadEar('tajweed', 'file:///a%20b/e.onnx');
  expect(loadEar).toHaveBeenCalledWith('tajweed', '/a b/e.onnx');

  // Nur der Ausschnitt wird übergeben, nicht der ganze Puffer dahinter.
  const features = new Float32Array(3 * 80).fill(1).subarray(80);
  expect(await ear.runEar('tilawa', features, 2)).toEqual({ frames: 2, classes: 3, logProbs: Float32Array.of(-1, -2, -3, -4, -5, -6) });
  expect(runEar.mock.calls[0].slice(2)).toEqual([[2, 80], 'fbank_all', 'log_probs', null, 0]);
  expect(runEar.mock.calls[0][1]).toHaveLength(2 * 80 * 4);

  await ear.runEar('tajweed', features, 2);
  expect(runEar.mock.calls[1].slice(2)).toEqual([[1, 80, 2], 'mel', 'logprobs', 'riwaya', 0]);

  // Muaalem will die Länge wissen.
  await ear.runEar('muaalem', features, 2);
  expect(runEar.mock.calls[2].slice(2)).toEqual([[1, 80, 2], 'features', 'log_probs', 'lengths', 2]);
});

test('ältere installierte Version ohne Aussprache-Modelle: verständlicher Fehler statt Absturz', async () => {
  const ear = load({});
  await ear.releaseEars();
  await expect(ear.loadEar('tilawa', '/x')).rejects.toThrow('noch nicht');
  await expect(ear.runEar('tilawa', new Float32Array(80), 1)).rejects.toThrow('noch nicht');
});
