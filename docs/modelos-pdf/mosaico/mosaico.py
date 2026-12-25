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
S=FONT+f'''@page{{size:210mm 297mm;margin:0}}*{{box-sizing:border-box;margin:0;padding:0}}ul{{list-style:none}}body{{font:500 3.700mm/1.22 C;color:{G};-webkit-print-color-adjust:exact}}
.pg{{position:relative;width:210mm;height:297mm;overflow:hidden;background:#EFE3CB}}.bx{{position:absolute;border-radius:4mm;overflow:hidden;background-repeat:no-repeat}}
h2{{font:800 9.500mm/.95 H;letter-spacing:-.035em}}h3{{font:800 5.300mm/1 H;letter-spacing:-.025em}}strong{{font:800 6mm/1 H;letter-spacing:-.012em;white-space:nowrap}}
.lg{{position:absolute;left:0;right:0;bottom:0;padding:13mm 5mm 4mm;color:#fff;display:flex;justify-content:space-between;align-items:flex-end;gap:4mm;background:linear-gradient(#0000,#000a 60%)}}.lg b{{font:800 1em/.95 H;letter-spacing:-.035em;display:block}}.lg p{{font-size:4mm;margin-top:1.200mm}}.lg strong{{font-size:1.050em;color:{Y}}}
.cd{{background:{CR}}}.fo{{height:38mm;background-repeat:no-repeat}}.tx{{padding:2.600mm 2.500mm 2.600mm 3.500mm}}.tx p{{font-size:3.200mm;line-height:1.170;margin-top:1mm;color:#3d4a40}}.tx strong{{position:absolute;left:3.500mm;bottom:2.600mm;color:{R};font-size:6.400mm}}
table{{border-collapse:collapse;width:100%;table-layout:fixed}}th{{font:600 3.700mm/1 C;width:23mm;padding-bottom:1.500mm;color:#e9dfc6}}th:first-child{{width:auto}}td{{border-top:.25mm solid #ffffff3d;text-align:center;font:800 5.300mm/1 H;letter-spacing:-.012em;padding:.95mm 0;color:{Y}}}td:first-child{{text-align:left;color:#fff;font-size:4.700mm}}td small{{display:block;font:500 3.400mm/1 C;letter-spacing:0;color:#d9d3bd;margin-top:.7mm}}
li{{display:flex;justify-content:space-between;align-items:baseline;gap:2mm;padding:.850mm 0}}li b{{font:600 3.700mm/1.1 C;white-space:nowrap}}li strong{{font-size:4mm}}ul{{margin-top:2.200mm}}'''
pg=f'''<section class="pg">
{bx(7,7,123,97,leg('Burguer do Xerife','22,99','Carne de 120 g, requeijão e farofa de bacon',11),'',bg('xerife','50% 44%'))}
{bx(133,7,70,34,f'<img src="f/logo_c.png" style="position:absolute;left:4mm;top:2.200mm;width:30.500mm"><img src="qr.svg" style="position:absolute;right:4mm;top:4mm;width:26mm;border-radius:1.500mm">','',f'background-color:{G}')}
{bx(133,44,70,60,f'<div class="fo" style="height:41.500mm;{bg("brutao","45% 62%","103%")}"></div><div class="tx" style="padding:2.600mm 4mm"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3 style="font-size:6mm">Duplo Brutão</h3><strong style="position:static">37,99</strong></div><p>2 carnes de 120 g, requeijão, molho da casa e 2 fatias de bacon.</p></div>','cd')}
{card(2,7,'classic','50% 28%','108%')}{card(3,56.75,'smashd','40% 45%')}{card(4,106.5,'smasho','60% 60%','112%')}{card(5,156.25,'basico','40% 72%','108%')}
{bx(7,183.5,123,63.5,f'<div style="padding:4mm 6mm"><div style="display:flex;align-items:baseline;gap:4mm;margin-bottom:1mm"><h2 style="color:{Y}">Combos</h2><span style="color:#fff;font:600 4mm/1 C">com batata e refrigerante</span></div>{comb}</div>','',f'background-color:{G}')}
{bx(133,183.5,70,63.5,leg('Combo do Chef','41,99','',6.4),'',bg('combo','50% 74%','112%'))}
{bx(7,250,64,40,f'<div style="padding:4mm 5mm"><h2 style="font-size:7.500mm">Batatas</h2>{li([("Simples","11,99"),("Molho e bacon","17,99"),("Queijo e bacon","19,99"),("Queijo, bacon e calabresa","24,99")])}</div>','',f'background-color:{Y}')}
{bx(74,250,78,40,f'<div style="padding:4mm 5mm"><h2 style="font-size:7.500mm;color:{R}">Turbine</h2><div style="display:grid;grid-template-columns:29mm 1fr;column-gap:4mm">{li([(a.replace("Queijo muçarela","Muçarela"),p) for a,p in AD[:4]],"+")}{li([(a.replace("Molho barbecue","Barbecue"),p) for a,p in AD[4:]],"+")}</div></div>','',f'background-color:{CR}')}
{bx(155,250,48,40,f'<div style="padding:4mm 5mm;color:#fff"><h2 style="font-size:7.500mm">Bebidas</h2>{li(BE)}<p style="font:800 4.700mm/1 H;margin-top:2.200mm;white-space:nowrap;color:{Y}">(86) 99425-3258</p></div>','',f'background-color:{R}')}
</section>'''
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(); open('mosaico.html','w').write(f'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Cardápio JottaV Burguer</title><style>{S}</style><body>{pg}')
    g.goto('file:///tmp/men/mosaico.html'); g.wait_for_timeout(600); g.pdf(path='mosaico.pdf',prefer_css_page_size=True,print_background=True); b.close()
