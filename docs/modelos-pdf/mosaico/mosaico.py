from playwright.sync_api import sync_playwright
from kraft_dados import *
F='npm/node_modules/@fontsource/'
G,R,Y,CR='#12301F','#C42B1C','#FFB52B','#FFF7E8'
ff=lambda n,p,w=400:f'@font-face{{font-family:{n};font-weight:{w};src:url({F}{p})}}'
FONT=ff('H','bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2',800)+''.join(ff('C',f'figtree/files/figtree-latin-{w}-normal.woff2',w) for w in(500,600,700))
bx=lambda x,y,w,h,c,cls='',st='':f'<div class="bx {cls}" style="left:{x}mm;top:{y}mm;width:{w}mm;height:{h}mm;{st}">{c}</div>'
bg=lambda a,pos,z='cover':f'background-image:url(f/{a}.png);background-position:{pos};background-size:{z}'
def leg(n,p,d='',s=6): return f'<div class="lg" style="font-size:{s}mm"><div><b>{n}</b>{f"<p>{d}</p>" if d else ""}</div><strong>{p}</strong></div>'
def card(i,x,a,pos,z='cover'):
    n,d,p=B[i]; return bx(x,107,46.75,73.5,f'<div class="fo" style="{bg(a,pos,z)}"></div><div class="tx"><h3>{n}</h3><p>{d}</p><strong>{p}</strong></div>','cd')
li=lambda l,m='':'<ul>'+''.join(f'<li><b>{a}</b><strong>{m}{p}</strong></li>' for a,p in l)+'</ul>'
comb='<table><tr><th></th><th>Individual</th><th>Casal</th><th>Família</th></tr>'+''.join(f'<tr><td>{a}<small>com {b}</small></td><td>{x}</td><td>{y}</td><td>{z}</td></tr>' for a,b,x,y,z in C)+'</table>'
R='#B3261A'
def card2(i,cx,cy,a,pos,z='cover'):
    n,d,p=B[i]; x=11+cx*64.5; y=41+cy*75
    return f'<div class="cd" style="left:{x}mm;top:{y}mm"><div class="fo" style="{bg(a,pos,z)}"></div><div class="l"><h3>{n}</h3><strong>{p}</strong></div><p>{d}</p></div>'
tit=lambda t,x='':f'<h2>{t}{x}</h2>'
comb='<table><tr><th></th><th>Individual</th><th>Casal</th><th>Família</th></tr>'+''.join(f'<tr><td>{a}{'' if a==b else f'<small>{b}</small>'}</td><td>{x}</td><td>{y}</td><td>{z}</td></tr>' for a,b,x,y,z in C)+'</table>'
S=FONT+f'''@page{{size:210mm 297mm;margin:0}}*{{box-sizing:border-box;margin:0;padding:0}}ul{{list-style:none}}body{{font:500 3.700mm/1.25 C;color:{G};-webkit-print-color-adjust:exact}}
.pg{{position:relative;width:210mm;height:297mm;overflow:hidden;background:#FFFBF3}}.a{{position:absolute}}
h1{{font:800 15mm/.95 H;letter-spacing:-.04em}}h2{{font:800 7mm/1 H;letter-spacing:-.025em;margin-bottom:2.600mm}}h2 span{{font:500 3.900mm/1 C;letter-spacing:0;margin-left:3mm;color:#5d6a60}}h3{{font:800 5.200mm/1 H;letter-spacing:-.02em}}strong{{font:800 5.200mm/1 H;letter-spacing:-.01em;color:{R};white-space:nowrap}}
.cd{{position:absolute;width:59mm}}.fo{{height:49mm;border-radius:3mm;background-repeat:no-repeat}}.l{{display:flex;justify-content:space-between;align-items:baseline;margin:3mm 0 1.300mm}}.cd p{{font-size:3.450mm;line-height:1.250;color:#4d5a50}}
table{{border-collapse:collapse;width:100%;table-layout:fixed}}th{{font:500 3.700mm/1 C;color:#5d6a60;width:19mm;padding-bottom:1.800mm;text-align:right}}th:first-child{{width:auto}}td{{border-top:.25mm solid #12301f2e;text-align:right;font:700 4.400mm/1 C;padding:2.050mm 0;white-space:nowrap}}td:first-child{{text-align:left}}td small{{font:500 3.600mm/1 C;color:#5d6a60;margin-left:2mm}}
li{{display:flex;justify-content:space-between;align-items:baseline;gap:3mm;padding:1.450mm 0;border-top:.25mm solid #12301f2e}}li b{{font:500 3.950mm/1.1 C;white-space:nowrap}}li strong{{font:700 4.100mm/1 C;color:{G}}}'''
pg=f'''<section class="pg"><img class="a" src="f/logo_c.png" style="left:11mm;top:8mm;width:29mm"><h1 class="a" style="left:45mm;top:15mm">Cardápio</h1>
{card2(0,0,0,'xerife','50% 58%','104%')}{card2(1,1,0,'brutao','40% 45%','125%')}{card2(2,2,0,'classic','30% 21%','104%')}{card2(3,0,1,'smashd','40% 46%')}{card2(4,1,1,'smasho','60% 62%','108%')}{card2(5,2,1,'basico','40% 74%','104%')}
<div class="a" style="left:11mm;top:194mm;width:112mm">{tit('Combos','<span>com batata e refrigerante</span>')}{comb}</div>
<div class="a" style="left:134mm;top:194mm;width:65mm">{tit('Batatas')}{li([("Simples","11,99"),("Molho e bacon","17,99"),("Queijo e bacon","19,99"),("Queijo, bacon e calabresa","24,99")])}</div>
<div class="a" style="left:11mm;top:250.5mm;width:112mm">{tit('Turbine')}<div style="display:grid;grid-template-columns:1fr 1fr;column-gap:8mm">{li(AD[:4],"+")}{li(AD[4:],"+")}</div></div>
<div class="a" style="left:134mm;top:250.5mm;width:34mm">{tit('Bebidas')}{li([('Coca lata','7,00'),('Guaraná lata','6,00'),('Guaraná 1 L','9,00')])}</div>
<div class="a" style="right:11mm;top:250.5mm;width:25mm;text-align:center"><img src="qr.svg" style="width:25mm;display:block;mix-blend-mode:multiply"><p style="font:700 3.400mm/1.250 C;margin:1mm -3mm 0;white-space:nowrap">(86) 99425-3258</p></div></section>'''
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(); open('calmo.html','w').write(f'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Cardápio JottaV Burguer</title><style>{S}</style><body>{pg}')
    g.goto('file:///tmp/men/calmo.html'); g.wait_for_timeout(600); g.pdf(path='calmo.pdf',prefer_css_page_size=True,print_background=True); b.close()
