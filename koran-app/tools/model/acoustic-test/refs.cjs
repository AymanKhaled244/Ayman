// node refs.cjs <ordner>: künstliche Fehler im SOLL-Text (Stimme bleibt echt) → refs.json. near = ähnliches Koranwort, diff = anderes, omit = Wort, das nicht gesagt wurde
const fs=require('fs'),path=require('path');const L=require('../../test-space/dist/app/logic.cjs');
let seed=7;const rnd=()=>((seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff);const pick=a=>a[Math.floor(rnd()*a.length)];
const B=s=>s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'').replace(/[ٱأإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^\u0621-\u064A]/g,'');
const lex=new Map();for(const {number:n} of L.getSurahs())for(const w of L.getRefWords(n,1,Infinity)){const b=B(w.display);if(b.length>=2&&!lex.has(b))lex.set(b,w.display)}
const keys=[...lex.keys()];const byLen={};for(const k of keys)(byLen[k.length]??=[]).push(k);
const ed=(a,b)=>{const d=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const u=d[j];d[j]=Math.min(p+(a[i-1]!==b[j-1]),u+1,d[j-1]+1);p=u}}return d[b.length]};
const near=k=>{const c=[];for(const l of [k.length-1,k.length,k.length+1])for(const x of byLen[l]??[]){if(x===k||ed(x,k)!==1)continue;if(x.replace(/[اويء]/g,'')===k.replace(/[اويء]/g,''))continue;c.push(x)}return c};
for(const d of process.argv.slice(2)){const man=JSON.parse(fs.readFileSync(path.join(d,'manifest.json')));const out={};
 for(const m of man){const all=L.getRefWords(m.s,m.v,m.to+3).map(w=>({d:w.display,v:w.verse}));const n=all.filter(w=>w.v<=m.to).length;const e={n,ref:all.map(w=>w.d),err:[]};
  if(n>=3)for(const kind of ['near','diff','omit']){const i=1+Math.floor(rnd()*(n-2));const k=B(all[i].d);let w;if(kind==='near'){if(k.length<3)continue;const c=near(k);if(!c.length)continue;w=lex.get(pick(c))}else w=lex.get(pick(byLen[3+Math.floor(rnd()*3)]));
   if(kind!=='near'&&(ed(B(w),k)<=2||ed(B(w),B(all[i+1].d))<=2||ed(B(w),B(all[i-1].d))<=2))continue;const r=e.ref.slice();if(kind==='omit')r.splice(i,0,w);else r[i]=w;e.err.push({kind,i,ref:r,w,was:all[i].d})}
  out[m.id]=e}
 fs.writeFileSync(path.join(d,'refs.json'),JSON.stringify(out));const c={};for(const e of Object.values(out))for(const x of e.err)c[x.kind]=(c[x.kind]??0)+1;console.log(d,c,Object.values(out).flatMap(e=>e.err).filter(x=>x.kind==='near').slice(0,6).map(x=>x.was+'→'+x.w).join(' '))}
