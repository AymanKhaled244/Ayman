// node ../acoustic-test/verses.cjs (im Datenordner): ordnet raw.json den Koranversen zu → manifest.json
const fs=require('fs');const L=require('../../test-space/dist/app/logic.cjs');
const N=s=>s.replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]/g,'').replace(/\u0670/g,'ا').replace(/[ٱأإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/[^\u0621-\u064A]/g,'').replace(/[اويء]/g,'');
const idx=new Map();for(const {number:n} of L.getSurahs())L.getVerses(n).forEach((t,i)=>{const k=N(typeof t==='string'?t:t.text);if(!idx.has(k))idx.set(k,[n,i+1]);});
const out=[],bad={};for(const m of JSON.parse(fs.readFileSync('raw.json'))){const h=idx.get(N(m.aya));if(!h){bad[m.aya]=(bad[m.aya]??0)+1;continue}out.push({...m,s:h[0],v:h[1],to:h[1],wav:'wav/'+m.id+'.wav'});}
fs.writeFileSync('manifest.json',JSON.stringify(out));console.log(out.length,out.filter(x=>x.label==='correct').length,bad);
