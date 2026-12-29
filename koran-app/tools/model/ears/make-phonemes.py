# Erzeugt src/quran/data/phonemes.json (pip install quran-transcript==0.13.0). own_words.json = {Sure: [[Wort,…],…]} aus getRefWords.
import json,sys,re
import quran_transcript as q
LET=re.compile('[\u0621-\u063a\u0641-\u064a\u0671]')
MO=q.MoshafAttributes(rewaya='hafs',madd_monfasel_len=4,madd_mottasel_len=4,madd_mottasel_waqf=4,madd_aared_len=4)
own=json.load(open('own_words.json')); out=[];bad=[];chars=set()
A,Z=int(sys.argv[1]),int(sys.argv[2])
for s in range(A,Z):
    vs=[]
    for v,ws in enumerate(own[str(s)],1):
        u=q.Aya(s,v).get().uthmani; t=u.split(' ')
        if len(t)!=len(ws): bad.append((s,v,len(t),len(ws)))
        else:
            for a,b in zip(t,ws):
                if len(LET.findall(a))!=len(LET.findall(b)): bad.append((s,v,a,b))
        try: o=q.quran_phonetizer(u,MO,remove_spaces=True)
        except Exception as e: bad.append((s,v,str(e)[:80])); vs.append(None); continue
        W=[];cur=-1
        for c,k in zip(o.phonemes,o.mappings.ph_to_uth):
            k=min(k,len(u)-1);w=u[:k].count(' ');st=u.rfind(' ',0,k)+1;l=max(0,len(LET.findall(u[st:k+1]))-1)
            while cur<w: W.append(['','']);cur+=1
            W[w][0]+=c;W[w][1]+=chr(97+min(l,25));chars.add(c)
        while len(W)<len(ws): W.append(['',''])
        vs.append(W)
    out.append(vs)
json.dump(out,open(f'phon_{A}.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(bad,open(f'bad_{A}.json','w'),ensure_ascii=False);print(len(bad),bad[:25],''.join(sorted(chars)))
# Danach je Vers zusammengefasst: '|'.join(laute+' '+buchstaben)
