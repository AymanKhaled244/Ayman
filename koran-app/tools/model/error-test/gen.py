import sys,json,random,re,wave,unicodedata,difflib,os
import numpy as np
random.seed(7)
Q=json.load(open(sys.argv[1]))
CH=[1,36,55,67,78,93,112]; SR=16000
def skel(w):
    w=w.replace('\u0670','ا').replace('\u0671','ا')
    w=''.join(c for c in unicodedata.normalize('NFKD',w) if unicodedata.category(c)!='Mn' and c!='\u0640')
    return re.sub('[^\u0621-\u064a]','',re.sub('[إأآٱ]','ا',w))
def words(v):
    return [t for t in v.split() if re.search('[\u0621-\u064a\u0671]',t)]
def rd(p):
    w=wave.open(p);return np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)
def fade(a,ms=8):
    a=a.copy();n=min(int(SR*ms/1000),len(a)//2)
    if n: a[:n]*=np.linspace(0,1,n);a[-n:]*=np.linspace(1,0,n)
    return a
def save(name,parts):
    a=np.concatenate([np.zeros(SR//4)]+parts+[np.zeros(SR//4)])
    w=wave.open('clips/'+name+'.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes(np.clip(a,-32767,32767).astype(np.int16).tobytes());w.close()
man=[]
for r in (7,6,9):
    pool=[];cands=[]
    for c in CH:
        t=json.load(open(f'timing/{r}-{c}.json'))['audio_files'][0]; au=rd(f'mp3/{r}-{c}.wav')
        for v in t['verse_timings']:
            n=int(v['verse_key'].split(':')[1]); ws=words(Q[c-1][n-1]); seg=[s for s in v['segments'] if len(s)==3]
            if [s[0] for s in seg]!=list(range(1,len(ws)+1)): continue
            cut=lambda i:au[int(seg[i][1]*16):int(seg[i][2]*16)]
            if any(s[2]-s[1]<150 for s in seg): continue
            for i,w in enumerate(ws):
                if 1<i<len(ws)-1 and len(skel(w))>=3: pool.append((skel(w),w,cut(i)))
            if 5<=len(ws)<=13: cands.append((c,n,ws,[cut(i) for i in range(len(ws))]))
    random.shuffle(cands); k=0
    for c,n,ws,cs in cands:
        idx=[i for i in range(1,len(ws)-1) if len(skel(ws[i]))>=4]
        if not idx: continue
        i=random.choice(idx); s=skel(ws[i])
        rat=lambda x:difflib.SequenceMatcher(None,s,x).ratio()
        near=[p for p in pool if p[0]!=s and .72<=rat(p[0])<1]; diff=[p for p in pool if rat(p[0])<.35 and len(p[0])>=4]
        if not diff: continue
        base=f'{r}_{c}_{n}'; meta=dict(reciter=r,surah=c,verse=n,idx=i,word=ws[i])
        F=[fade(x) for x in cs]
        save(base+'_ok',F); man.append(dict(meta,id=base+'_ok',kind='ok'))
        save(base+'_omit',F[:i]+F[i+1:]); man.append(dict(meta,id=base+'_omit',kind='omit'))
        d=random.choice(diff); save(base+'_diff',F[:i]+[fade(d[2])]+F[i+1:]); man.append(dict(meta,id=base+'_diff',kind='diff',said=d[1]))
        if near:
            d=random.choice(near); save(base+'_near',F[:i]+[fade(d[2])]+F[i+1:]); man.append(dict(meta,id=base+'_near',kind='near',said=d[1]))
        k+=1
        if k==14: break
json.dump(man,open('manifest.json','w'),ensure_ascii=False)
from collections import Counter;print(Counter(m['kind'] for m in man))
print([(m['word'],m['said']) for m in man if m['kind']=='near'][:12])
