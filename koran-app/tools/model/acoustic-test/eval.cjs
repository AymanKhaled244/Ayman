/* global Buffer */
// node eval.cjs <ordner> <neu|out-name> <0|1|a> ['{"substitute":5}'] [-v20]
// neu = Soll-Text-Abgleich (lp/ aus infer.mjs), out-name = whisper-cli-Ausgaben mit dem bisherigen Abgleich.
// 0 = Hälfte zum Einstellen, 1 = zurückgehaltene Hälfte, a = alle. ONLY=out-name: nur Clips, die es dort auch gibt.
const fs=require('fs'),path=require('path'),z=require('zlib');const L=require('../../test-space/dist/app/logic.cjs');
const [,,d,src,half='a',cj='{}',v]=process.argv;process.chdir(d);
const only=process.env.ONLY;const costs={...L.DEFAULT_ACOUSTIC_COSTS,...JSON.parse(cj)};const refs=JSON.parse(fs.readFileSync('refs.json'));const files=fs.readdirSync('chunks').sort();
const load=f=>{const b=fs.readFileSync(f),a=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));return L.foldPosteriors(a,a.length/63)};
const st={n:0,rein:0,w:0,rot:0,offen:0},k={},rows=[];
const crc=s=>z.crc32(Buffer.from(s));
for(const m of JSON.parse(fs.readFileSync('manifest.json'))){
 if(m.label!=='correct')continue;if(half!=='a'&&crc(String(m.rid||m.id))%2!==+half)continue;
 const cs=files.filter(f=>f.startsWith(m.id+'_')).map(f=>f.slice(0,-4));if(!cs.length)continue;
 if(only&&!cs.every(c=>fs.existsSync(`${only}/${c}.json`)))continue;
 const R=refs[m.id],mk=l=>l.map((x,i)=>({surah:m.s,verse:m.s===1&&m.v===1&&i>=4?2:m.v,wordIndex:i,display:x}));let run;
 if(src==='neu'){if(!cs.every(c=>fs.existsSync(`lp/${c}.f32`)))continue;const a=L.concatFrames(cs.map(c=>load(`lp/${c}.f32`)));run=l=>L.alignAcoustic(mk(l),a,costs).words}
 else{const t=[];let ok=1;for(const c of cs){const p=`${src}/${c}.json`;if(!fs.existsSync(p)){ok=0;break}const x=L.cleanChunkTranscript(JSON.parse(fs.readFileSync(p)).transcription.map(s=>s.text.trim()).filter(Boolean).join(' '));if(x)t.push(x)}if(!ok)continue;const txt=L.cleanTranscript(t.join(' ')).trim();run=l=>L.evaluateRecitation(mk(l),txt).words}
 const s=run(R.ref).slice(0,R.n).map(w=>w.status);const c=x=>s.filter(y=>y===x).length;const rot=c('wrong')+c('missing'),of=c('pending');
 st.n++;st.w+=s.length;st.rot+=rot;st.offen+=of;st.rein+=rot===0&&of===0;if(rot)rows.push(`${m.id} ${m.s}:${m.v} `+R.ref.slice(0,R.n).map((w,i)=>w+{correct:'',wrong:'✗',missing:'∅',pending:'…'}[s[i]]).join(' '));
 for(const e of R.err){const q=k[e.kind]??={gefunden:0,von:0};if(s[e.i]!=='correct')continue;q.von++;const r=run(e.ref)[e.i].status;q.gefunden+=r==='wrong'||r==='missing'}}
console.log(d,src,'H'+half,cj,`Clips ${st.n} Wörter ${st.w} | rot ${(100*st.rot/st.w).toFixed(2)}% offen ${(100*st.offen/st.w).toFixed(1)}% fehlerfrei ${(100*st.rein/st.n).toFixed(0)}% |`,Object.entries(k).map(([a,b])=>`${a} ${b.gefunden}/${b.von}=${(100*b.gefunden/b.von).toFixed(0)}%`).join(' '));
if(v)console.log(rows.slice(0,+v.slice(2)).join('\n'));
