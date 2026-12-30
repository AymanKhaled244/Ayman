"""evn.py <glob>: ausgelassene und vertauschte Stellen (nurlingo). Wort-Nummern über das Buchstaben-Gerüst zugeordnet"""
import json,glob,sys,re,difflib
from collections import Counter
L={x['id']:x for x in json.load(open('nur/l.json'))};REF={}
for s in('train','test'):
    for x in map(json.loads,open(f'nur/{s}.jsonl')):
        for u in x['units']:
            if u['ayah_id']: REF[u['ayah_id']]=u['reference_tokens']
sk=lambda s:re.sub('[^بتثجحخدذرزسشصضطظعغفقكلمنهة]','',s).replace('ة','ه')
H=Counter();N=Counter();ok=fa=0;none=0;FA=Counter();miss=[]
for f in glob.glob(sys.argv[1]):
    for l in open(f):
        x=json.loads(l);m=L[x['id']]
        if x['kind']!='result': none+=1;continue
        by={}
        for w in x['words']: by.setdefault(w['v'],[]).append(w)
        flagged=set()
        for e in m['events']:
            if not e.get('ayah_id') or int(e['ayah_id'][:3])!=m['s']: continue
            v=int(e['ayah_id'][3:]);W=by.get(v)
            if not W: continue
            R=REF[e['ayah_id']];a,b=e['span']
            sm=difflib.SequenceMatcher(None,[sk(t) for t in R],[sk(w['d']) for w in W],autojunk=False);mp={}
            for t,i1,i2,j1,j2 in sm.get_opcodes():
                for i in range(i1,i2): mp[i]=min(j2-1,j1+i-i1) if j2>j1 else max(0,j1-1)
            idx=[mp.get(i) for i in range(a,max(b,a+1))];idx=[i for i in idx if i is not None]
            for i in idx+[min(idx)-1,max(idx)+1] if idx else []: flagged.add((v,i))
            if e['label'] in('omission_mistake','substitution_mistake') and idx:
                N[e['label']]+=1; st=[W[i]['st'] for i in idx]; h=any(q in('missing','wrong','vowel') for q in st)
                H[e['label']]+=h
                if not h: miss.append((x['id'],v,e['words'],st))
        for v,W in by.items():
            if not(m['v']<=v<=m['bis']): continue
            for i,w in enumerate(W):
                if w['st']=='pending' or (v,i) in flagged: continue
                ok+=1;FA[w['st']]+=1
print(sys.argv[1],{k:f'{H[k]}/{N[k]}' for k in N},'zu Unrecht',{k:FA[k] for k in('missing','wrong','vowel')},'von',ok,'unsicher',FA['unsure'],'ohne Ergebnis',none); print(miss[:14])
