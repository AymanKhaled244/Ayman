#!/usr/bin/env python3
"""Prüft auf einem (simulierten) Android-Handy, ob jedes Wort der Seite da ist, im Bild liegt und keins ein anderes überlappt.

    python3 tools/mushaf/check_android.py <adb> <bild-anfang> 5:17 2:255 …

Nötig nach jeder Änderung an MushafPage: Im Browser kann alles stimmen und auf dem Handy trotzdem ein Wort fehlen (so am 01.01.2027).
"""
import json, re, subprocess, sys, time
import xml.etree.ElementTree as ET
from pathlib import Path

data = Path(__file__).resolve().parents[2] / 'src/quran/data'
A=sys.argv[1]; out=sys.argv[2]; T=json.loads((data / 'mushaf.json').read_text()); P=json.loads((data / 'pages.json').read_text())
sh=lambda c:subprocess.run([A,'shell',c],capture_output=True,text=True,timeout=60).stdout
for link in sys.argv[3:]:
    s,v=map(int,link.split(':')); page=max(i+1 for i,p in enumerate(P) if tuple(p)<=(s,v)); want=sum(c for _,c,_ in T['lines'][page-1])
    sh('am force-stop com.aymankhaled.koranapp')
    sh(f"am start -a android.intent.action.VIEW -d 'koranapp://surah/{s}?verse={v}' com.aymankhaled.koranapp"); ok=False
    for _ in range(7):
        time.sleep(7); sh('uiautomator dump /sdcard/u.xml'); x=sh('cat /sdcard/u.xml')
        if f'Seite {page}' in x and x.count('content-desc')>want: ok=True; break
    if not ok: print(link,'Seite',page,'nicht erschienen'); continue
    W=[]
    for n in ET.fromstring(x[x.index('<?xml'):]).iter('node'):
        d=n.get('content-desc') or ''
        if re.search('[\u0621-\u064a]',d) or re.match(r'Vers \d+(, gewählt)?$',d):
            if d.startswith('Sure'): continue
            a=list(map(int,re.findall(r'\d+',n.get('bounds')))); W.append((d,*a))
    words=[w for w in W if not w[0].startswith('Vers')]; rows={}
    for w in W: rows.setdefault((w[2]+w[4])//2//20,[]).append(w)
    bad=[w[0] for w in W if w[1]<4 or w[3]>716 or w[3]-w[1]<4]; lap=0; links=[]
    for r in rows.values():
        r.sort(key=lambda w:w[1]); lap+=sum(b[1]<a[3]-1 for a,b in zip(r,r[1:])); links.append((r[0][1],r[-1][3]))
    print(f'{link} Seite {page}: {len(words)}/{want} Wörter, außerhalb {bad[:4]}, überlappt {lap}, linker Rand {min(l for l,_ in links)}-{sorted(l for l,_ in links)[-1]}, rechter {min(r for _,r in links)}-{max(r for _,r in links)}',flush=True)
    open(f'{out}{page}.png','wb').write(subprocess.run([A,'exec-out','screencap','-p'],capture_output=True).stdout)
