import json,glob,re,collections
E='/tmp/claude-0/s/855018549217/scratchpad/';L=lambda g:[json.loads(l) for f in sorted(glob.glob(E+'letters/'+g)) for l in open(f)]
W={'vowel':((.11,1.03,1.18),.97),'letter':((1.49,.9,.69),-.52),'lost':((0,1.03,1.18),-2)};MARK=('wrong','missing','vowel')
meta={x['id']:x for x in json.load(open(E+'qdat/m.json'))}
norm=lambda p:re.sub(r'(.)\1+',r'\1',re.sub('[ڇۜ]','',p)).replace('ں','ن')
REF=[norm(x) for x in 'قَاالُۥۥ لَاا عِلمَ لَنَاا ءِننننَكَ ءَنتَ عَللَاامُ لغُيُۥۥب'.split()]
short=lambda p:re.sub('[اۥۦ]','',p)
clean=n=fa=0;er=[];kinds=collections.Counter();res=collections.Counter()
for x in L('q_?.jsonl'):
    said=[norm(w) for w in meta[x['id']]['ph'].split()]
    if x['kind']!='result': res['kein Ergebnis']+=1;continue
    ws={w['w']:w for w in x['words'] if w['v']==109}
    ok=len(said)==8
    for i in range(8):
        w=ws.get(7+i)
        if not w or w['st']=='pending': res['nicht gehört']+=1;continue
        m=w['st'] in MARK
        if ok and said[i]!=REF[i]: er.append((x['id'],REF[i],said[i],w['st'],w.get('h'),'nur Länge' if short(said[i])==short(REF[i]) else 'Laut'))
        elif ok: n+=1;fa+=m;kinds[(w['d'],w['st'],w.get('h'))]+=m
print('qdat: 159 Lernende, richtige Wörter',n,'davon markiert',fa,dict(res));print([k for k in kinds.most_common(12) if k[1]]);print('echte Fehler',len(er));[print('  ',e) for e in er]
def clip(rows,own=True):
    r=[x for x in rows if x['kind']=='result'];h=lambda x:any(w['st'] in MARK for w in x['words'] if w['v']==x['v']);return sum(map(h,r)),len(r),len(rows)-len(r)
print('RetaSy als falsch bewertet: mit Markierung',clip(L('bad_?.jsonl')));print('RetaSy als richtig bewertet (eingestellt+neu): mit Markierung',clip(L('f_h0_?.jsonl')+L('f_h1_?.jsonl')))
bad=L('bad_?.jsonl');print(collections.Counter(w['st'] for x in bad if x['kind']=='result' for w in x['words'] if w['v']==x['v']))
