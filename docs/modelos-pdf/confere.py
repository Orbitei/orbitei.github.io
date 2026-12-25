"""Confere cada modelo contra o catálogo: item faltando, preço errado, texto diferente, tapado ou fora da folha."""
import re,sys
from playwright.sync_api import sync_playwright
from catalogo import H,K,A,D,F,X
from kraft_dados import br
norm=lambda t:re.sub(r'\s+',' ',t or '').strip()
JS='''()=>{const tx=e=>e.textContent.replace(/\\s+/g,' ').trim();const vis=e=>{const r=document.createRange();r.selectNodeContents(e);const q=[...r.getClientRects()].filter(b=>b.width>1);const pg=document.querySelector('.pg').getBoundingClientRect();let ruim=0;for(const b of q)for(const f of [.1,.5,.9]){const x=b.left+b.width*f,y=b.top+b.height/2;if(x<pg.left||x>pg.right||y>pg.bottom){ruim++;continue}const t=document.elementFromPoint(x,y);if(!t||!(t===e||e.contains(t)||t.contains(e)))ruim++;else if(t!==e&&!e.contains(t)&&t.contains(e)===false)ruim++}return ruim};
const l=[];for(const li of document.querySelectorAll('li')){const b=li.querySelector('b'),s=li.querySelector('strong'),p=li.querySelector('p');l.push([tx(b),tx(s),p?tx(p):'',vis(b)+vis(s)+(p?vis(p):0)])}
const c=[];for(const tr of [...document.querySelectorAll('tr')].slice(1)){const d=[...tr.children];const s=d[0].querySelector('small');c.push([tx(d[0]).slice(0,tx(d[0]).length-tx(s).length).trim(),tx(s),...d.slice(1).map(tx),d.reduce((a,x)=>a+vis(x),0)])}
return {l,c,todo:document.body.textContent.replace(/\\s+/g,' ')}}'''
erros=0
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport=dict(width=794,height=1123))
    for n in('kraft','lousa','pincelada','faroeste'):
        g.goto(f'file:///tmp/men/{n}.html'); g.wait_for_timeout(600); r=g.evaluate(JS); e=[]; L={}
        for a,s,d,v in r['l']:
            L[a]=(s,d)
            if v: e.append(f'tapado ou fora: {a}')
        for a,pr,d in H:
            if a in L:
                if L[a]!=(br(pr),d): e.append(f'{a}: {L[a]}')
            elif not(a=='Burguer do Xerife' and br(pr) in r['todo'] and d in r['todo']): e.append(f'falta {a}')
        for a,pr,_ in A+F+D:
            if L.get(a,('',))[0]!=br(pr): e.append(f'{a}: {L.get(a)}')
        for a,pr in X:
            if L.get(a,('',))[0]!='+'+br(pr): e.append(f'adicional {a}: {L.get(a)}')
        T={}
        for nome,base,i,c,f,v in r['c']:
            if v: e.append(f'tapado: combo {nome}')
            for t,q,rf,val in(('Individual',1,'lata',i),('Casal',2,'1L',c),('Família',4,'1L',f)): T[f'Combo {nome} {t}'.replace('Do Chef','do Chef')]=(val,f'{q} {base} + batata frita + refrigerante {rf}.')
        for a,pr,d in K:
            if T.get(a)!=(br(pr),d): e.append(f'{a}: {T.get(a)}')
        extra=set(L)-{x[0] for x in H+A+F+D+X}
        if extra: e.append(f'item que não existe: {extra}')
        print(n,'OK, 32 itens conferidos' if not e else e); erros+=len(e)
    b.close()
sys.exit(bool(erros))
