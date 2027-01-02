# Writes web/studio/olcu.css: every padding, margin and gap of style.css snapped to 0 8 16 24 32 48, only for the look "sade". Run it after style.css was changed:  python3 tools/olcu.py
import re
import os
B=os.path.dirname(os.path.abspath(__file__))+'/../web/studio/'
t=open(B+'style.css',encoding='utf8').read(); t=re.sub(r'/\*.*?\*/','',t,flags=re.S); t=t[t.index('@layer base{')+12:t.rstrip().rindex('}')]
def snap(m):
    v=float(m[1]); s=-1 if v<0 else 1; a=abs(v)
    if a>=56: r=round(a/8)*8
    else: r=min([0,8,16,24,32,48],key=lambda x:(abs(x-a),-x)) if a>=3 else 0
    return f'{s*r:g}'+('px' if r else '')
P=re.compile(r'(?:^|;)\s*((?:padding|margin|gap|row-gap|column-gap)(?:-(?:left|right|top|bottom|inline|block))?)\s*:([^;]*)')
def body(b):
    o=[]
    for k,v in P.findall(b):
        if '!important' in v: continue
        n=re.sub(r'(?<![\w.#])(-?\d*\.?\d+)px',snap,v) if 'calc' not in v else v
        if n!=v or True:o.append((k,v,n))
    return o
def rules(s):
    i=0;out=[]
    while True:
        j=s.find('{',i)
        if j<0:break
        sel=s[i:j].strip();d=1;k=j+1
        while d: d+={'{':1,'}':-1}.get(s[k],0);k+=1
        b=s[j+1:k-1];i=k
        if sel.startswith('@media'):
            r=rules(b)
            if r: out.append(sel+'{'+''.join(r)+'}')
        elif sel[0]!='@' and 'data-tema' not in sel and '.tmp' not in sel:
            x=body(b)
            if x: out.append(sel.replace('\n',' ')+'{'+';'.join(f'{k}:{n}' for k,_,n in x)+'}')
    return out
r=rules(t)
css='[data-tema=sade]{'
# selectors: nesting would change html/body/:root rules, so each one is prefixed
def pre(x):
    if x.startswith('@media'):
        h,b=x.split('{',1); return h+'{'+''.join(map(pre,re.findall(r'[^{}]+\{[^}]*\}',b[:-1])))+'}'
    s,b=x.split('{',1); parts=[];d=0;c=''
    for ch in s:
        d+={'(':1,')':-1}.get(ch,0)
        if ch==',' and not d: parts.append(c);c=''
        else: c+=ch
    parts.append(c); return ','.join('[data-tema=sade] '+p.strip() for p in parts if not re.match(r'\s*(html|:root)',p))+'{'+b
out='\n'.join(map(pre,r))
open(B+'olcu.css','w',encoding='utf8').write('/* Written by tools/olcu.py from style.css: the same rules with every padding, margin and gap on the 8-point grid (8, 16, 24, 32, 48), for the look "sade". */\n@layer imp,base,olcu;\n@layer olcu{\n'+out+'\n}\n')
print(len(r),len(out))
