# Neue Fassung (Grenze -0.5 / Ende 0 / anderer Endbuchstabe 3) gegen die Online-Fassung, dieselben Aufnahmen, gepaart
import re,json,random
n4={}; exec(open('tune5.py').read().split("if __name__=='__main__':")[0],n4)
n4['LE'],n4['SH']=3,0
ns={}; exec(open('lenval.py').read().split("print(len(R))")[0],ns); OLD={x['id']:x for x in ns['R']}
R=n4['R'];norm=n4['norm'];RF=n4['RF'];meta=n4['meta'];MARK=('wrong','missing','vowel')
new={};old={}
for i,x in R.items():
    if x['kind']!='result': continue
    new[i]={(w['v'],w['w']):bool(r or a>-.5 or z>0) for _,w,r,a,z in n4['words'](x)}
    o=OLD.get(i)
    if o and o['kind']=='result': old[i]={(w['v'],w['w']):w['st'] in MARK for w in o['words'] if w['st']!='pending'}
print('Aufnahmen',len(new),len(old))
P=[];fals=[]
for i in new:
    if i[0]!='q' or i not in old: continue
    sd=[norm(w) for w in meta[i[1:]]['ph'].split()]
    if len(sd)!=8: continue
    for (v,w),m in new[i].items():
        if v==109 and w>=7 and (v,w) in old[i]: P.append((i,sd[w-7]!=RF[w-7],m,old[i][(v,w)]))
from collections import Counter
print('Fehler   (neu,alt):',Counter((m,o) for _,e,m,o in P if e)); print('richtig  (neu,alt):',Counter((m,o) for _,e,m,o in P if not e))
ids=sorted({p[0] for p in P});by={i:[p for p in P if p[0]==i] for i in ids};random.seed(1);d=[]
for _ in range(2000):
    b=[p for i in random.choices(ids,k=len(ids)) for p in by[i]];d.append(sum(p[2]-p[3] for p in b if not p[1]))
d.sort();print('Unterschied Fehlalarme, 95%-Bereich',d[50],d[1949])
for k in 'gb':
    c=Counter()
    for i in new:
        if i[0]==k and i in old: vv=R[i]['v'];c[(any(m for (v,w),m in new[i].items() if v==vv),any(m for (v,w),m in old[i].items() if v==vv))]+=1
    print({'g':'als richtig bewertet','b':'als falsch bewertet'}[k],dict(c))
