import warnings; warnings.filterwarnings('ignore')
import sys,io,contextlib,json,zlib,numpy as np
from three import *
from sklearn.linear_model import LogisticRegression
KD=['csub','cdel','vsub','vdel','vlong','long']
SP=L('gops_?.jsonl')
def ft(s,k):
    v=[s.get(e) for e in('mu','ta','ti')];o=[x for x in v[1:] if x is not None]
    m=-10 if v[0] is None else v[0];a=v[1] if v[1] is not None else (o[0] if o else -10);b=v[2] if v[2] is not None else (o[0] if o else -10)
    return [m/5,a/5,b/5,min(m,max(a,b))/5,min(m,a,b)/5]
# Beispiele: (Kandidat-Merkmale je Wort), Etikett, Gruppe, Gewicht
data=[]
for x in SP:
    er={(e['v'],e['w']) for e in x['err']};per=x['id'][1:].split('_')[0]
    for w,W in words(x).items():
        if w in er: data.append((W,1,'s'+per,1.,'spB' if x['id'].startswith('sspB') else 'sp'))
        elif not any(a==w[0] and abs(b-w[1])<=1 for a,b in er): data.append((W,0,'s'+per,.3,'spB' if x['id'].startswith('sspB') else 'sp'))
qi=[i for i in G if i[0]=='q'];n=0
for i in qi:
    sd=[norm(w) for w in meta[i[1:]]['ph'].split()]
    if len(sd)!=8: continue
    W=words(G[i])
    for w in range(8):
        if (109,7+w) in W: data.append((W[109,7+w],int(sd[w]!=RF[w]),i,6. if sd[w]!=RF[w] else 1.,'q'))
man={x['id']:x for x in json.load(open('../retasy/manifest.json'))};rc=[]
for i,x in G.items():
    if i[0]=='q': continue
    g='r'+str(man[i[1:]]['rid'] or i)
    W=words(x)
    if i[0]=='g':
        for w in W.values(): data.append((w,0,g,.5,'r'))
    rc.append((i[0]=='b',g,W))
fo=lambda g:zlib.crc32(g.encode())%5
def fx(s,k): return ft(s,k)+[float(k==q) for q in KD]
def fit(D,it=3):
    m=None;allX=[np.array([fx(s,k[1]) for k,s in W.items()]) if W else np.zeros((0,11)) for W,*_ in D]
    neg=np.concatenate([x for x,d in zip(allX,D) if not d[1] and len(x)]);nw=np.concatenate([np.full(len(x),d[3]) for x,d in zip(allX,D) if not d[1] and len(x)])
    pos=[(x,d[3]) for x,d in zip(allX,D) if d[1] and len(x)]
    for r in range(it):
        q=np.array([x[int((x[:,0]+x[:,3]).argmax() if m is None else m.decision_function(x).argmax())] for x,_ in pos])
        m=LogisticRegression(C=.3,max_iter=3000).fit(np.concatenate([q,neg]),[1]*len(q)+[0]*len(neg),sample_weight=np.r_[[w for _,w in pos],nw])
    return m
def sw(m,W):
    if not W: return -99
    return float(m.decision_function(np.array([fx(s,k[1]) for k,s in W.items()])).max())
if __name__=='__main__':
    s=np.zeros(len(data));rs=np.zeros((len(rc)))
    for f in range(5):
        M=fit([d for d in data if fo(d[2])!=f])
        for i,d in enumerate(data):
            if fo(d[2])==f: s[i]=sw(M,d[0])
        for i,(b,g,W) in enumerate(rc):
            if fo(g)==f: rs[i]=max((sw(M,w) for w in W.values()),default=-99)
    y=np.array([d[1] for d in data]);t_=np.array([d[4] for d in data]);b=np.array([r[0] for r in rc])
    from sklearn.metrics import roc_auc_score as auc
    print({t:round(auc(y[t_==t],s[t_==t]),3) for t in('sp','spB','q')},'Sammlung',round(auc(b,rs),3))
    for t in np.arange(-3,.6,.5):
        print(f'{t:5.1f}',*[f"{n}: {(s[(t_==n)&(y==1)]>t).sum()}/{((t_==n)&(y==1)).sum()} falsch {(s[(t_==n)&(y==0)]>t).sum()}/{((t_==n)&(y==0)).sum()} |" for n in('q','sp','spB')],f'Sammlung {np.mean(rs[b]>t):.0%} / {np.mean(rs[~b]>t):.0%}')

    M=fit(data);print('Gewichte mu ta ti min(mu,max) min(alle)',M.coef_[0][:5].round(2),dict(zip(KD,M.coef_[0][5:].round(2))),M.intercept_.round(2))
