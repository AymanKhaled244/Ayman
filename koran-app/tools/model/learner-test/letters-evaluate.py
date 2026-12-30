"""evs.py <glob>...: geprüfte Lernende (sobolev210, Hafs), Fehler je Art und Fehlalarme an unbeanstandeten Wörtern"""
import json,glob,sys
from collections import Counter,defaultdict
L={x['id']:x for x in json.load(open('/tmp/claude-0/s/855018549217/scratchpad/neu/sob/l.json'))}
for g in sys.argv[1:]:
    H=Counter();N=Counter();fa=Counter();ok=0;none=0;miss=[]
    for f in glob.glob(g):
        for l in open(f):
            x=json.loads(l);m=L[x['id']]
            if x['kind']!='result': none+=1;continue
            E={e['w']:e['art'] for e in m['fehler']}
            for w in x['words']:
                if w['v']!=m['v'] or w['st']=='pending': continue
                r=w['st'] in('wrong','missing','vowel')
                if w['w'] in E:
                    for a in E[w['w']]: N[a]+=1;H[a]+=r
                    if not r: miss.append((m['s'],m['v'],w['d'],E[w['w']][0]))
                else: ok+=1;fa[w['st']]+=1
    bad=sum(fa[k] for k in('wrong','missing','vowel')); print(g.split('/')[-1],{a:f'{H[a]}/{N[a]}' for a in N},'| zu Unrecht',bad,'von',ok,dict(fa),'| ohne Ergebnis',none)
    if len(sys.argv)==2: print(miss)
