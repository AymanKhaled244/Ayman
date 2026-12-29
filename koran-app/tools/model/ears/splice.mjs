/* global Buffer, DBG */
// Erzeugt Aufnahmen mit eingesetzten Lautfehlern (gleicher Rezitator) und misst ganz/allein/paar je Wort.
import {createRequire} from 'node:module'; import {execFileSync} from 'node:child_process'; import fs from 'node:fs'; import { loadLetters, readWav } from '../../../tools/model/acoustic-test/letters.mjs';
const rq=createRequire(import.meta.url); const [,,E,bundle,out,seedS,...who]=process.argv; const L=rq(bundle), X=rq('./extra.cjs'); const model=await loadLetters(E+'/model.onnx'); const F=L.SAMPLES_PER_FRAME;
let seed=+seedS; const rnd=()=>((seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff); const C=L.CTC_CHARS, sp=C.indexOf(' ');
const cat=(...a)=>{const o=new Int16Array(a.reduce((n,x)=>n+x.length,0));let p=0;for(const x of a){o.set(x,p);p+=x.length}return o};
const VOW=['\u064e','\u064f','\u0650']; const CONS=/[\u0628-\u063a\u0641-\u0648]/; const PAIRS=[...'سص سش ذز ذد دت دض تط قك هح حخ خغ ثس ظذ ضظ عح'.split(' ')].flatMap(p=>[[p[0],p[1]],[p[1],p[0]]]);
const FX={sauber:null,schnell:'atempo=1.5',handy:'highpass=f=200,lowpass=f=3800,aecho=0.8:0.7:40|75:0.35|0.2,volume=0.6'}; const NV={97:5,103:3,105:5,106:4,107:7,108:3,110:3,111:5};
const w=fs.createWriteStream(out);
for(const r of who){ const wav={},cv=[]; // cv = jede Silbe Konsonant+Kurzvokal, gefolgt von einem weiteren Zeichen
 for(const s of [97,103,105,106,107,108,110,111])for(let v=1;v<=NV[s];v++){const a=wav[s+':'+v]=readWav(`${E}/proB/${r}_${String(s).padStart(3,'0')}_00${v}.wav`);const h=await model(a);
  const seq=[],m=[];L.getRefWords(s,v,v).forEach((x,k)=>{if(k)seq.push(sp),m.push(null);for(const o of X.modelOutputs(x.display))seq.push(o),m.push(k)});const p=X.alignOutputs(h.logProbs,seq,0,h.frames);if(!p)continue;
  for(let i=0;i+2<seq.length;i++){const c=C[seq[i]],u=C[seq[i+1]],n=C[seq[i+2]];if(!CONS.test(c)||!VOW.includes(u)||n==='ا'||n==='و'||n==='ي'||n==='ى'||n==='ـ'||n==='\u0670')continue; if(m[i]===null||m[i+1]!==m[i])continue;
   const last=m[i+2]!==m[i]; const from=(p[i].from-2)*F,to=(p[i+2].from-(C[seq[i+2]]===' '?0:1))*F; if(from<0||to-from<1600||to-from>9600)continue; cv.push({s,v,word:m[i],c,u,from,to,last,verseEnd:i>=seq.length-4})}}
 const kinds=x=>[...cv.filter(y=>y.c===x.c&&y.u!==x.u).map(y=>[x.last?'ending':'vowel',y]),...cv.filter(y=>y.u===x.u&&PAIRS.some(([a,b])=>a===x.c&&b===y.c)).map(y=>['letter',y])];
 for(const s of [97,103,105,106,107,108,110,111])for(const fx of Object.keys(FX)){
  const cand=cv.filter(x=>x.s===s&&!x.verseEnd).sort(()=>rnd()-.5),picked=[];
  for(const x of cand){if(picked.length===2)break;if(picked.some(q=>q.x.v===x.v&&Math.abs(q.x.word-x.word)<3))continue;const k=kinds(x).filter(([k])=>k!=='ending'||!x.last||true);if(!k.length)continue;const want=['letter','vowel','ending'][Math.floor(rnd()*3)];const kk=k.filter(q=>q[0]===want);const [kind,y]=(kk.length?kk:k)[Math.floor(rnd()*(kk.length?kk:k).length)];picked.push({x,y,kind})}
  const parts=[];for(let v=1;v<=NV[s];v++){let a=wav[s+':'+v];for(const q of picked.filter(q=>q.x.v===v).sort((a,b)=>b.x.from-a.x.from))a=cat(a.subarray(0,q.x.from),wav[q.y.s+':'+q.y.v].subarray(q.y.from,q.y.to),a.subarray(q.x.to));parts.push(a)}
  let pcm=cat(...parts);if(FX[fx]){const t=out+'.tmp';fs.writeFileSync(t+'.raw',Buffer.from(pcm.buffer));execFileSync('ffmpeg',['-v','error','-y','-f','s16le','-ar','16000','-ac','1','-i',t+'.raw','-filter_complex',FX[fx],'-ar','16000','-ac','1',t+'.wav']);pcm=readWav(t+'.wav')}
  {const id=`${r}_${s}_${fx}`,b=Buffer.from(pcm.buffer,pcm.byteOffset,pcm.byteLength),h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(36+b.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(16000,24);h.writeUInt32LE(32000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(b.length,40);fs.writeFileSync(`${E}/../mua/spB/${id}.wav`,Buffer.concat([h,b]));}
  globalThis.DBG=[];const o=await L.recognizeRecitation({samples:pcm,surah:s,startVerse:1,letters:model});const d=new Map();for(const x of DBG)d.set(x.i,{...d.get(x.i),...x});
  w.write(JSON.stringify({id:`${r}_${s}_${fx}`,r,s,fx,kind:o.kind,err:picked.map(q=>({v:q.x.v,w:q.x.word,k:q.kind,from:q.x.c+q.x.u,to:q.y.c+q.y.u})),words:o.result?.words.map(x=>({v:x.verse,w:x.wordIndex,d:x.display,st:x.status,h:x.heard})),dbg:[...d.values()]})+'\n')}
}
w.end();
