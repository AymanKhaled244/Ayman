// Aufruf (im Arbeitsordner): node eval.cjs <name> <logic.cjs>  – logic.cjs entsteht in tools/test-space mit `npm run build`
const fs=require('fs');const L=require(require('path').resolve(process.argv[3]));const n=process.argv[2];const man=JSON.parse(fs.readFileSync('manifest.json'));
const st={};const miss=[];
for(const m of man){const f=`out-${n}/${m.id}.json`;if(!fs.existsSync(f))continue;let j;try{j=JSON.parse(fs.readFileSync(f))}catch{continue}
 const txt=L.cleanChunkTranscript(j.transcription.map(s=>s.text.trim()).filter(Boolean).join(' '));
 const r=L.evaluateRecitation(L.getRefWords(m.surah,m.verse,m.verse),txt);
 const bad=w=>w&&(w.status==='wrong'||w.status==='missing');const s=st[m.kind]??={n:0,exact:0,near1:0,falseW:0,words:0,clipsFalse:0};s.n++;
 const hit=bad(r.words[m.idx]);const nb=hit||bad(r.words[m.idx-1])||bad(r.words[m.idx+1]);
 if(m.kind!=='ok'){s.exact+=hit;s.near1+=nb;}
 const fw=r.words.filter((w,i)=>bad(w)&&(m.kind==='ok'||Math.abs(i-m.idx)>1)).length;s.falseW+=fw;s.words+=r.words.length;s.clipsFalse+=fw>0;
 if((m.kind!=='ok'&&!nb)||(m.kind==='ok'&&fw))miss.push(`${m.id} soll=${m.word} gesagt=${m.said??'-'} | ${txt}`);}
console.table(st);console.log(miss.join('\n'));
