// Ganze Kette mit allen drei Modellen: Meinungen je Kandidat sammeln.   node e2e_fit.mjs <liste.json> <teil> <von> <ziel> <sure-modus>
import fs from 'node:fs'; import {createRequire} from 'node:module'; import { loadLetters, readWav } from '/home/user/ayman/koran-app/tools/model/acoustic-test/letters.mjs';
const rq=createRequire(import.meta.url), rq2=createRequire('/home/user/ayman/koran-app/tools/test-space/package.json'); const ort=rq2('onnxruntime-web/wasm'); const E=new URL('.',import.meta.url).pathname, O=E+'../onnx/ears/';
const L=rq('./e2e_lead.cjs'); const letters=await loadLetters(E+'model.onnx'); const open=f=>ort.InferenceSession.create(new Uint8Array(fs.readFileSync(O+f))); const ti=await open('tilawa-int8.onnx'),ta=await open(process.env.TAJ||'tajweed-int8.onnx'),mu=await open('muaalem-int8.onnx');
const pack=t=>({frames:t.dims[1],classes:t.dims[2],logProbs:Float32Array.from(t.data)});
export const ears=L.createEars({muaalem:async f=>pack((await mu.run({features:new ort.Tensor('float32',f.data,[1,80,f.frames]),lengths:new ort.Tensor('int64',BigInt64Array.of(BigInt(f.frames)),[1])},['log_probs'])).log_probs),tilawa:async f=>pack((await ti.run({fbank_all:new ort.Tensor('float32',f.data,[f.frames,80])})).log_probs),tajweed:async f=>pack((await ta.run({mel:new ort.Tensor('float32',f.data,[1,80,f.frames]),riwaya:new ort.Tensor('int64',BigInt64Array.of(0n),[1])},['logprobs'])).logprobs)});
const [,,list,part,of,out]=process.argv; const w=fs.createWriteStream(out);
for(const [i,m] of JSON.parse(fs.readFileSync(list)).entries()){ if(i%+of!==+part)continue; globalThis.JUDGED=[]; const t0=Date.now();
 const o=await L.recognizeRecitation({samples:readWav(m.wav).subarray(m.cut||0),surah:m.s,startVerse:m.err?1:m.v,letters,ears:process.env.NURBUCH?undefined:ears});
 w.write(JSON.stringify({id:m.id,s:m.s,v:m.v,err:m.err,kind:o.kind,ms:Date.now()-t0,words:o.result?.words.map(x=>({v:x.verse,w:x.wordIndex,d:x.display,st:x.status,h:x.heard})),judged:globalThis.JUDGED})+'\n'); }
w.end();
