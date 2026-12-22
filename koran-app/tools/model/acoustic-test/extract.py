# python3 extract.py: in einem Ordner mit p0..p2.parquet (RetaSy/quranic_audio_dataset) → wav/*.raw + raw.json
import pyarrow.parquet as pq,json,sys,os
os.makedirs('wav',exist_ok=True); m=[]
for i in range(3):
  t=pq.ParquetFile(f'p{i}.parquet')
  for b in t.iter_batches(200):
    for x in b.to_pylist():
      if x['final_label'] in('correct','in_correct','in_complete'):
        k=f"{len(m):04d}"; open(f'wav/{k}.raw','wb').write(x['audio']['bytes'])
        m.append(dict(id=k,label=x['final_label'],surah=x['Surah'],aya=x['Aya'],golden=x['golden'],rid=x['reciter_id'],g=x['reciter_gender'],c=x['reciter_country'],ms=x['duration_ms'],j=x['judgments_num']))
json.dump(m,open('raw.json','w'),ensure_ascii=False); print(len(m))
