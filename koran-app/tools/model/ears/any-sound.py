# Allgemeine Laut-Prüfung: passt an dieser Stelle irgendein anderer Laut (oder keiner) besser als der richtige?
import json,sys,os,numpy as np
from sc2 import ref
from sc import ctc,vit
S='/tmp/claude-0/s/855018549217/scratchpad/'
VT='ءبتثجحخدذرزسشصضطظعغفقكلمنهوياۦۥَُِ۪ـٲڇں۾ؙۜ'; TT='_ءهعحغخقكجشيضلɫرʀنمتدطسزصثذظفبوŋɱaiuāīū§QTBJD'
VO='َُِ';LG='اۥۦ';CO='ءبتثجحخدذرزسشصضطظعغفقكلمنهوي'
FOLD={'ɫ':'ل','ʀ':'ر','ŋ':'ن','ɱ':'م','Q':'ق','T':'ط','B':'ب','J':'ج','D':'د'};TW={c:c for c in CO};TW.update({'َ':'a','ُ':'u','ِ':'i','ں':'ن','۾':'م','ؙ':'u','۪':'i','ٲ':'a'});TL={'ا':'ā','ۥ':'ū','ۦ':'ī'}
def units(s,vs,skip=0):
    u=[]
    for v in vs:
        for c,w,l in ref(s,v):
            if w[1]<skip: continue
            if c in 'ڇۜ': continue
            if u and u[-1][0]==c and u[-1][1]<6: u[-1][1]+=1
            else: u.append([c,1,w,l])
    return u
def load(f,n):
    a=np.fromfile(f,np.float32).reshape(-1,n).astype(float);return a
def prep(ear,id):
    if ear=='ta':
        lp=load(f'{S}lpr/{id}.ta',43);k=VT.index('ڇ')+1;lp[:,0]=np.logaddexp(lp[:,0],lp[:,k]);n=VT.index('ں')+1;m=VT.index('ن')+1;lp[:,m]=np.logaddexp(lp[:,m],lp[:,n]);return lp
    lp=load(f'{S}lpr/{id}.ti',45)
    for a,b in FOLD.items(): i,j=TT.index(a),TT.index(b);lp[:,j]=np.logaddexp(lp[:,j],lp[:,i])
    return lp
def spell(ear,u):
    out=[] # (Klassen, Einheit, Gruppe)
    if ear=='ta':
        I={c:i+1 for i,c in enumerate(VT)};I['ں']=I['ن']
        for i,(c,m,w,l) in enumerate(u): out.append([[I[c]]*min(m,2 if c not in LG else (2 if m<4 else m)),i,c])
        return out
    for i,(c,m,w,l) in enumerate(u):
        if c in LG and out and out[-1][2] in VO: out[-1]=[[TT.index(TL[c])],out[-1][1],out[-1][2],i];continue
        if c not in TW: continue
        k=TT.index(TW[c])
        if out and out[-1][0]==[k]: continue
        out.append([[k],i,c])
    return out
GC={'ta':[VT.index(c)+1 for c in CO],'ti':[TT.index(c) for c in CO]};GV={'ta':[VT.index(c)+1 for c in VO],'ti':[TT.index(c) for c in 'aiu']};GL={'ta':[VT.index(c)+1 for c in LG],'ti':[TT.index(c) for c in 'āīū']}
SAME={'ta':{},'ti':{}}
def scores(ear,id,s,vs,skip=0):
    lp=prep(ear,id);u=units(s,vs,skip);sp=spell(ear,u);seq=[];st=[]
    for x in sp: st.append(len(seq));seq+=x[0]
    st.append(len(seq));n=len(seq)
    if len(lp)<n: return None
    fr,to=vit(lp,seq)
    if any(f is None for f in fr): return None
    wild=lp.shape[1];lp=np.concatenate([lp,np.zeros((len(lp),1))],1);R=[]
    for k,x in enumerate(sp):
        ids,i,c=x[:3];a=max(0,st[k]-3);b=min(n,st[k+1]+3);f=max(0,fr[a]-1);t=min(len(lp),(fr[b] if b<n else to[n-1]+3));own=ids[0]
        if t<=f: continue
        base=ctc(lp[f:t],seq[a:b]);pre,post=seq[a:st[k]],seq[st[k+1]:b]
        def alt(q): return float(ctc(lp[f:t],pre+q+post)-base)
        def wd(g):
            g=[q for q in g if q!=own];lp[f:t,wild]=lp[f:t][:,g].max(1);return alt([wild]*len(ids))
        w,l=u[i][2],u[i][3];nxt=sp[k+1][2] if k+1<len(sp) else None
        if ear=='ti' and len(x)==4: # langer Vokal
            R.append((w,l,'long',c,alt([TT.index({'َ':'a','ُ':'u','ِ':'i'}[c])]),i));R.append((w,l,'vsub',c,wd(GL['ti']+[q for q in GV['ti'] if TT[q]!={'َ':'a','ُ':'u','ِ':'i'}[c]]),i));continue
        if c in VO:
            if ear=='ta' and nxt in LG and nxt is not None:
                R.append((w,l,'long',c,alt([own]+[]) if False else float(ctc(lp[f:t],pre+[own]+seq[st[k+2]:b])-base) if k+2<len(st) and st[k+2]<=b else -9.,i));continue
            R.append((w,l,'vsub',c,wd(GV[ear]),i));R.append((w,l,'vdel',c,alt([]),i))
            R.append((w,l,'vlong',c,alt([own]+[GL[ear][VO.index(c)] if ear=='ta' and False else (VT.index(LG[VO.index(c)])+1)]*2) if ear=='ta' else alt([TT.index({'َ':'ā','ُ':'ū','ِ':'ī'}[c])]),i))
        elif c in LG: continue
        else: R.append((w,l,'csub',c,wd(GC[ear]),i));R.append((w,l,'cdel',c,alt([]),i))
    return R
if __name__=='__main__':
    L=json.load(open(S+'letters/gr.json'));k=int(sys.argv[1]);o=open(f'gop_{k}.jsonl','w')
    for i,x in enumerate(L):
        if i%4!=k: continue
        r={e:scores(e,x['id'],x['s'],[x['v']],7 if x['id'][0]=='q' else 0) for e in('ta','ti')}
        o.write(json.dumps({'id':x['id'],'rid':x.get('rid'),**r},ensure_ascii=False)+'\n')
