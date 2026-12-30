import json,io,subprocess,os
import pyarrow.parquet as pq
from collections import Counter
os.makedirs('nur/wav',exist_ok=True);L=[]
for s in('train','test'):
    J={x['case_id']:x for x in map(json.loads,open(f'nur/{s}.jsonl'))}; t=pq.read_table(f'nur/{s}.parquet'); 
    if s=='train': print(t.schema.names)
    for r in t.to_pylist():
        x=J[r['case_id']]; a=next(v for k,v in r.items() if isinstance(v,(dict,bytes)) and k!='case_id'); b=a['bytes'] if isinstance(a,dict) else a
        f=f"nur/wav/{r['case_id']}.wav"; subprocess.run(['ffmpeg','-v','error','-y','-i','pipe:0','-ar','16000','-ac','1',f],input=b,check=True)
        ay=[u['ayah_id'] for u in x['units'] if u['ayah_id']]
        if not ay: continue
        L.append(dict(id=r['case_id'],s=int(ay[0][:3]),v=int(ay[0][3:]),bis=int(ay[-1][3:]),eine=len({a[:3] for a in ay})==1,wav=os.path.abspath(f),sek=os.path.getsize(f)/32000,reciter=r.get('reciter'),events=[dict(label=e['label'],**(e['reference'] or {})) for e in x['events']]))
json.dump(L,open('nur/l.json','w'),ensure_ascii=False); print(len(L),sum(x['eine'] for x in L),round(sum(x['sek'] for x in L)/60),'min',Counter(e['label'] for x in L if x['eine'] for e in x['events']),sorted(round(x['sek']) for x in L)[::12])
