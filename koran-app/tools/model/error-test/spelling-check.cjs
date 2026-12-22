// Ganzer Koran in Standard-Schreibweise gegen den Mushaf-Text: kein Wort darf rot werden.
// Aufruf: node spelling-check.cjs <logic.cjs> <simple.txt>
const fs=require('fs');const L=require(require('path').resolve(process.argv[2]));let w=0,a=0,b=0;const c={};
for(const l of fs.readFileSync(process.argv[3],'utf8').split('\n')){const m=l.match(/^(\d+)\|(\d+)\|(.+)$/);if(!m)continue;const ref=L.getRefWords(+m[1],+m[2],+m[2]);
 const x=L.evaluateRecitation(ref,m[3],{strictWords:false}),y=L.evaluateRecitation(ref,m[3]);w+=ref.length;
 x.words.forEach((q,i)=>{const p=q.status==='wrong'||q.status==='missing',z=y.words[i],n=z.status==='wrong'||z.status==='missing';a+=p;b+=n;if(n){const k=(p?'ALT ':'NEU ')+z.display+' <- '+(z.heard??'-');(c[k]??=[]).push(m[1]+':'+m[2])}})}
console.log('Woerter',w,'rot vorher',a,'nachher',b);console.log(Object.entries(c).sort((p,q)=>q[1].length-p[1].length).slice(0,70).map(([k,v])=>v.length+'x '+k+' '+v[0]).join('\n'));
