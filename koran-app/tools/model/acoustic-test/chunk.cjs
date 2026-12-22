/* global Buffer */
// chunk.cjs: schneidet jede Aufnahme mit dem App-Code (planChunks) in chunks/<id>_<k>.wav
const fs=require('fs');const L=require('../../test-space/dist/app/logic.cjs');
fs.mkdirSync('chunks',{recursive:true});let n=0,sil=0;
for(const m of JSON.parse(fs.readFileSync('manifest.json'))){const b=fs.readFileSync(m.wav);const at=b.indexOf('data')+8;const pcm=new Int16Array(b.buffer.slice(b.byteOffset+at,b.byteOffset+b.length-((b.length-at)%2)));
 if(pcm.length<L.msToSamples(L.MIN_AUDIO_MS)||L.isQuiet(L.frameRms(pcm),L.TOO_QUIET_RMS)){sil++;continue}
 L.planChunks(pcm).forEach(([a,e],k)=>{if(e-a<9600)return;const d=Buffer.from(pcm.slice(a,e).buffer);const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(36+d.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(16000,24);h.writeUInt32LE(32000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(d.length,40);fs.writeFileSync(`chunks/${m.id}_${String(k).padStart(2,'0')}.wav`,Buffer.concat([h,d]));n++;});}
console.log('Stücke',n,'zu leise/kurz',sil);
