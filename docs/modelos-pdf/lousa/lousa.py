from playwright.sync_api import sync_playwright
from kraft_dados import *
F='npm/node_modules/@fontsource/'
Y,W,M='#FFB52B','#FBF7EC','#C9C8C0'
ff=lambda n,p,w=400:f'@font-face{{font-family:{n};font-weight:{w};src:url({F}{p})}}'
FONT=ff('G','caveat-brush/files/caveat-brush-latin-400-normal.woff2')+ff('K','kaushan-script/files/kaushan-script-latin-400-normal.woff2')+''.join(ff('C',f'barlow-condensed/files/barlow-condensed-latin-{w}-normal.woff2',w) for w in(500,600,700))
def foto(a,x,y,w,h,pos='50% 50%',rot=0,z=100,extra=''): return f'<div class="ft" style="left:{x}mm;top:{y}mm;width:{w}mm;height:{h}mm;transform:rotate({rot}deg);background-image:url(f/{a}.png);background-position:{pos};background-size:{z}%">{extra}</div>'
tag=lambda n,p:f'<div class="tag"><span>{n}</span><b>R$ {p}</b></div>'
risco='<svg class="ri" viewBox="0 0 200 6" preserveAspectRatio="none"><path d="M1 3.600C40 1.200 90 4.800 199 2.200" fill="none" stroke="#FFB52B" stroke-width="2.200" stroke-linecap="round"/></svg>'
T=lambda t,s=11:f'<h2 style="font-size:{s}mm"><span class="gt">{t}</span>{risco}</h2>'
it=''.join(f'<li><div><b>{n}</b><em></em><strong>{p}</strong></div><p>{d}</p></li>' for n,d,p in B)
li=lambda l,m='':''.join(f'<li><div><b{g(a)}>{a}</b><em></em><strong>{m}{p}</strong></div></li>' for a,p in l)
comb='<table><tr>'+TH+'</tr>'+''.join(f'<tr><td>{a}<small>{b}</small></td><td>{x}</td><td>{y}</td><td>{z}</td></tr>' for a,b,x,y,z in C)+'</table>'
S=FONT+f'''@page{{size:210mm 297mm;margin:0}}*{{box-sizing:border-box;margin:0;padding:0}}ul{{list-style:none}}body{{font:500 4.050mm/1.14 C;color:{W};-webkit-print-color-adjust:exact}}
.pg{{position:relative;width:210mm;height:297mm;overflow:hidden;background:url(k/lousa.jpg) 0 0/100% 100%}}.a{{position:absolute}}
h2{{font-family:G;font-weight:400;line-height:.95;color:{W};margin-bottom:1.500mm;display:inline-block}}.ri{{display:block;width:0;min-width:100%;height:1.700mm;margin-top:.6mm}}.gt{{position:relative;display:inline-block}}.gt:after{{content:"";position:absolute;inset:0;background:url(k/g_lo.png) 4mm 6mm/70mm}}
li div{{display:flex;align-items:baseline;gap:1.500mm}}li em{{flex:1;border-bottom:.45mm dotted #fff8;min-width:1mm}}li b{{font:700 5.300mm/1.05 C;letter-spacing:.01em}}li strong{{font:700 5.500mm/1 C;color:{Y};white-space:nowrap}}li{{padding:1mm 0}}li p{{color:{M};margin-top:.4mm}}.dl li{{padding:1mm 0}}.dl b{{font-size:4.350mm;font-weight:600;white-space:nowrap}}.dl strong{{font-size:4.900mm}}
table{{border-collapse:collapse;width:100%;table-layout:fixed}}th{{font:600 4.200mm/1 C;color:{M};width:23mm;padding-bottom:1.500mm}}th:first-child{{width:auto}}td{{border-top:.3mm solid #ffffff38;text-align:center;font:700 5.900mm/1 C;color:{Y};padding:1.750mm 0}}td:first-child{{text-align:left;color:{W};font-size:5.300mm}}td small{{font:500 4.100mm/1 C;color:{M};margin-left:1.500mm}}
.dl b.gd{{white-space:normal;line-height:1.050}}th small{{display:block;font:500 3.300mm/1.1 C;margin:.8mm 0 0;letter-spacing:0;color:inherit;opacity:.85}}.dl b.gd{{font-size:3.850mm}}.dl b.gd+em{{display:none}}td:first-child{{white-space:nowrap}}.ft{{position:absolute;border:1.500mm solid #fff;background-repeat:no-repeat;box-shadow:0 1.500mm 4mm #000a}}.tag{{position:absolute;left:-1.500mm;right:-1.500mm;bottom:-1.500mm;background:#fff;color:#1d2226;display:flex;justify-content:space-between;align-items:baseline;padding:1.600mm 3mm 1.900mm;font:700 5mm/1 C}}.tag b{{color:#B3261A}}'''
pg=f'''<section class="pg"><img class="a" src="f/logo_c.png" style="left:11mm;top:9mm;width:35mm"><div class="a" style="left:51mm;top:12mm;font:400 17mm/1.150 K;color:{W}">Cardápio</div><div class="a" style="left:52mm;top:34mm;font:400 5.800mm/1.05 G;color:{Y}">O verdadeiro sabor do<br>hambúrguer artesanal!</div>
{foto('brutao',125,9,37,37,'32% 45%',-2,130)}{foto('smasho',162,11,37,37,'45% 55%',2.5,125)}
<div class="a" style="left:11mm;top:48mm;width:93mm">{T('Hambúrgueres',12)}<ul>{it}</ul></div>
{foto('xerife',111,55,88,92,'50% 62%',0,103,tag('Burguer do Xerife','22,99'))}
{foto('combo',11,165,53,60,'60% 70%',-1.5,108,tag('Combo do Chef Individual','41,99').replace('<span>','<span style="font-size:3.5mm;white-space:nowrap">').replace('<b>','<b style="font-size:4.2mm;white-space:nowrap">'))}
<div class="a" style="left:73mm;top:160mm;width:126mm">{T('Combos',14)}<span style="font:400 6mm/1 G;color:{Y};margin-left:5mm;white-space:nowrap">todos com batata frita e refrigerante</span>{comb}</div>
<div class="a" style="left:11mm;top:231mm;width:57mm">{T('Batatas')}<ul class="dl">{li(BT2)}</ul></div>
<div class="a" style="left:75mm;top:231mm;width:80mm">{T('Adicionais')}<div style="display:grid;grid-template-columns:1fr 1fr;column-gap:4mm"><ul class="dl">{li([(a,p) for a,p in AD[:4]],'+')}</ul><ul class="dl">{li([(a,p) for a,p in AD[4:]],'+')}</ul></div></div>
<div class="a" style="left:161mm;top:231mm;width:38mm">{T('Bebidas')}<ul class="dl">{li(BE)}</ul></div>
<div class="a" style="left:0;right:0;bottom:0;height:15mm;background:{Y};color:#1d2226;display:flex;align-items:center;justify-content:space-between;padding:0 11mm;font:700 5.600mm/1 C"><span style="font:400 8mm/1 G">Peça já: (86) 99425-3258</span><span>@jottavburguer</span><span style="margin-right:29mm">Entrega ou retirada</span></div><img class="a" src="qr.svg" style="right:11mm;bottom:3mm;width:24mm;box-shadow:0 1mm 3mm #0006"></section>'''
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(); open('lousa.html','w').write(f'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Cardápio JottaV Burguer</title><style>{S}</style><body>{pg}')
    g.goto('file:///tmp/men/lousa.html'); g.wait_for_timeout(600); g.pdf(path='lousa.pdf',prefer_css_page_size=True,print_background=True); b.close()
