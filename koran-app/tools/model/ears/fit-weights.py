# Gewichte für verdict.ts aus der ganzen Kette
import warnings; warnings.filterwarnings("ignore")
import json,glob,sys,zlib,numpy as np
from sklearn.linear_model import LogisticRegression
E='../letters/';L=lambda g:[json.loads(l) for f in sorted(glob.glob(E+g)) for l in open(f)]
RED=('wrong','missing')
def rows(xs,t):
    out=[]
    for x in xs:
        if x['kind']!='result': continue
        er={(e['v'],e['w']):e for e in x.get('err') or []};J={}
        for w,l,k,a,b,o,ti,ta in x['judged']: J.setdefault(w,[]).append((k,a,b,o,ti,ta))
        for i,w in enumerate(x['words']):
            if w['st']=='pending' or (t in('h0','h1') and w['v']!=x['v']): continue
            K=(w['v'],w['w']);e=er.get(K);near=not e and any(a==K[0] and abs(b-K[1])<=1 for a,b in er)
            out.append(dict(id=x['id'],r=x['id'].split('_')[0],t=t,K=K,s=x['s'],d=w['d'],err=e,near=near,base=w['st'] in RED or w['st']=='unsure' and False,st=w['st'],c=J.get(i,[])))
    return out
sc=lambda v:-2. if v is None else max(-12,min(12,v))/5
F=lambda c:[sc(c[3]),sc(c[4]),sc(c[5])]
KM={'letter':('letter',),'vowel':('vowel',),'ending':('vowel',)}
def want(e): return (e['from'][0],e['to'][0]) if e['k']=='letter' else (e['from'][1],e['to'][1])
def fit(R,lay=3,use=(0,1,2)):
    M={}
    for k in('vowel','letter','lost'):
        X=[];y=[];w=[]
        for r in R:
            if r['near'] or r['base']: continue
            for c in r['c']:
                if c[0]!=k: continue
                if r['err']:
                    if k!='lost' and (c[1],c[2])==want(r['err']): X.append(F(c));y.append(1);w.append(1)
                else: X.append(F(c));y.append(0);w.append(lay if r['t']=='h0' else 1)
        if sum(y)<5: continue
        m=LogisticRegression(C=.3,max_iter=3000).fit(np.array(X)[:,use],y,sample_weight=w);co=[0,0,0]
        for j,q in enumerate(use): co[q]=float(m.coef_[0][j])
        M[k]=(co,float(m.intercept_[0]))
    M['lost']=([0,M['vowel'][0][1],M['vowel'][0][2]],-2.0);return M
def val(M,r):
    b=-99;why=None
    for c in r['c']:
        co,b0=M[c[0]];s=b0+sum(a*f for a,f in zip(co,F(c)))
        if s>b:b,why=s,c
    return b,why
def show(n,R,s,t):
    f=lambda r:r['base'] or s[id(r)]>t
    e=[r for r in R if r['err']];g=[r for r in R if not r['err'] and not r['near']]
    p=' '.join(f"{k} {sum(f(r) for r in e if r['err']['k']==k)}/{sum(r['err']['k']==k for r in e)}" for k in('letter','vowel','ending'))+f" = {sum(map(f,e))}/{len(e)} " if e else ''
    print(n.ljust(10),p+f"falsch {sum(map(f,g))}/{len(g)}")
if __name__=='__main__':
    A=rows(L('f_sp_?.jsonl'),'sp');H=rows(L('x_h0.jsonl') or L('f_h0_?.jsonl'),'h0');B=rows(L('f_spB_?.jsonl'),'spB');H1=rows(L('f_h1_?.jsonl'),'h1')
    print({k:len({r['id'] for r in v}) for k,v in dict(A=A,H=H,B=B,H1=H1).items()})
    rs=sorted({r['r'] for r in A});fo=lambda r:zlib.crc32(r['id'].encode())%4 if r['t']=='h0' else rs.index(r['r'])%4;s={}
    for k in range(4):
        m=fit([r for r in A+H if fo(r)!=k])
        for r in A+H:
            if fo(r)==k: s[id(r)]=val(m,r)[0]
    M=fit(A+H)
    for r in B+H1: s[id(r)]=val(M,r)[0]
    for t in (-2,-1.5,-1,-.5,0,.5,1):
        print('Grenze',t)
        for n,R in (('alt',A),('Laien ein',H),('neu',B),('Laien neu',H1)):
            if R: show('  '+n,R,s,t)
    print(json.dumps(M))
    for r in sorted([r for r in H if not r['base'] and s[id(r)]>-.5],key=lambda r:-s[id(r)])[:20]: print(r['id'],r['s'],r['K'],r['d'],round(s[id(r)],2),val(M,r)[1])
