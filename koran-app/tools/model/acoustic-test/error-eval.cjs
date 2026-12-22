/* global Buffer */
// Fehler-Test (../error-test, echte Fehler im Ton) mit dem Soll-Text-Abgleich:
//   node error-eval.cjs <arbeitsordner-des-fehler-tests> ['{"substitute":5}'] [-v]     vorher: infer.mjs auf denselben Ordner
const fs = require('fs'), path = require('path');
const L = require('../../test-space/dist/app/logic.cjs');
const [, , dir, costs = '{}', v] = process.argv;
const st = {}, notes = [];
const bad = (w) => !!w && (w.status === 'wrong' || w.status === 'missing');
for (const m of JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json')))) {
  const f = path.join(dir, 'lp', `${m.id}.f32`);
  if (!fs.existsSync(f)) continue;
  const b = fs.readFileSync(f), lp = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const w = L.alignAcoustic(L.getRefWords(m.surah, m.verse, m.verse), L.foldPosteriors(lp, lp.length / L.CTC_VOCAB_SIZE), { ...L.DEFAULT_ACOUSTIC_COSTS, ...JSON.parse(costs) }).words;
  const s = (st[m.kind] ??= { clips: 0, erkannt: 0, erkanntOderNachbar: 0, woerter: 0, falschRot: 0, offen: 0 });
  const next = bad(w[m.idx]) || bad(w[m.idx - 1]) || bad(w[m.idx + 1]);
  const red = w.filter((x, i) => bad(x) && (m.kind === 'ok' || Math.abs(i - m.idx) > 1)).length;
  s.clips++; s.woerter += w.length; s.falschRot += red; s.offen += w.filter((x) => x.status === 'pending').length;
  if (m.kind !== 'ok') { s.erkannt += bad(w[m.idx]); s.erkanntOderNachbar += next; }
  if (m.kind === 'ok' ? red : !next) notes.push(`${m.id} Soll ${m.word} gesagt ${m.said ?? '–'}`);
}
console.table(st);
if (v) console.log(notes.join('\n'));
