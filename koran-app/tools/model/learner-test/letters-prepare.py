import json,re,subprocess,urllib.request,urllib.parse
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
R=[json.loads(l) for l in open('sob/quran-recitation-errors.jsonl')]
R=[x for x in R if x['riwayah']=='Hafs' and x['reviewer_id']!='not reviewed' and x['surah'].isdigit() and x['ayah'].isdigit() and int(x['ayah'])>0]
import quran_transcript as qt
strip=lambda s:re.sub('[^ء-غف-ي ]','',s.replace('ٱ','ا').replace('ٰ','ا').replace('آ','ا').replace('أ','ا').replace('إ','ا').replace('ى','ي').replace('ة','ه').replace('ؤ','و').replace('ئ','ي'))
skel=lambda s:re.sub('[اوي ء]','',strip(s))
L=[];lost=[]
def get(a):
    i,x=a; f=f'sob/wav/s{i}.wav'
    b=urllib.request.urlopen('https://huggingface.co/datasets/sobolev210/quran-recitation-errors/resolve/main/'+urllib.parse.quote(x['file_name']),timeout=60).read()
    subprocess.run(['ffmpeg','-v','error','-y','-i','pipe:0','-ar','16000','-ac','1',f],input=b,check=True); return f
with ThreadPoolExecutor(12) as ex: F=list(ex.map(get,enumerate(R)))
for i,(x,f) in enumerate(zip(R,F)):
    s,v=int(x['surah']),int(x['ayah']); W=qt.Aya(s,v).get().uthmani.split(); er=[]
    for w,k in (x['errors'] or {}).items():
        if not k: continue
        hit=[j for j,u in enumerate(W) if skel(u)==skel(w)] or [j for j,u in enumerate(W) if skel(w) and skel(w) in skel(u)]
        if len(hit)>=1: er.append(dict(v=v,w=hit[-1] if len(hit)>1 else hit[0],art=k,mehrdeutig=len(hit)>1))
        else: lost.append((s,v,w,' '.join(W)))
    L.append(dict(id=f'x{i}',s=s,v=v,wav=f'/tmp/claude-0/s/855018549217/scratchpad/neu/{f}',fehler=er,rec=x['recording_id'],n=len(W)))
json.dump(L,open('sob/l.json','w'),ensure_ascii=False); print(len(L),'Aufnahmen',len({x['rec'] for x in L}),'Personen',Counter(k for x in L for e in x['fehler'] for k in e['art']),'nicht zugeordnet',lost,'mehrdeutig',sum(e['mehrdeutig'] for x in L for e in x['fehler'])); print(Counter(x['s'] for x in L).most_common(8))
