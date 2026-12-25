from playwright.sync_api import sync_playwright
import math
from kraft_dados import *
F='npm/node_modules/@fontsource/'
Y,K,CR='#F0A51E','#16120E','#FFF0D2'
ff=lambda n,p,w=400:f'@font-face{{font-family:{n};font-weight:{w};src:url({F}{p})}}'
FONT=ff('A','abril-fatface/files/abril-fatface-latin-400-normal.woff2')+''.join(ff('C',f'barlow-condensed/files/barlow-condensed-latin-{w}-normal.woff2',w) for w in(500,600,700))
def selo(p,cor=CR,tx=K):
    n=14; pts=' '.join(f"{50+(48 if i%2 else 42.5)*math.cos(math.pi*i/n):.1f},{50+(48 if i%2 else 42.5)*math.sin(math.pi*i/n):.1f}" for i in range(2*n))
    return f'<svg class="selo" viewBox="0 0 100 100"><polygon points="{pts}" fill="{cor}" stroke="{cor}" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="50" r="37" fill="none" stroke="{tx}" stroke-width="1.2"/><text x="50" y="35" font-family="C" font-weight="700" font-size="13" text-anchor="middle" fill="{tx}">R$</text><text x="50" y="61" font-family="A" font-size="23.5" text-anchor="middle" fill="{tx}">{p}</text></svg>'
def prato(img,p,d,w,est='',c=K,anel=K,dentro=False):
    return f'<div class="prato" style="--d:{d}mm;--c:{c};--a:{anel};{est}"><div class="disc">{f"<img src=f/{img}_c.png style=width:{w}mm>" if dentro else ""}</div>{"" if dentro else f"<img src=f/{img}_c.png style=width:{w}mm>"}{selo(p) if p else ""}</div>'
pil=lambda t:f'<div class="pil"><i></i><h2>{t}</h2><i></i></div>'
it=''.join(f'<li><div><b>{n}</b><em></em><strong>{p}</strong></div><p>{d}</p></li>' for n,d,p in B)
li=lambda l,m='':''.join(f'<li><div><b>{a}</b><em></em><strong>{m}{p}</strong></div></li>' for a,p in l)
comb='<table><tr><th></th><th>Individual</th><th>Casal</th><th>Família</th></tr>'+''.join(f'<tr><td>{a}<small>com {b}</small></td><td>{x}</td><td>{y}</td><td>{z}</td></tr>' for a,b,x,y,z in C)+'</table>'
S=FONT+f'''@page{{size:210mm 297mm;margin:0}}*{{box-sizing:border-box;margin:0;padding:0}}ul{{list-style:none}}body{{font:600 4.05mm/1.16 C;color:{K};-webkit-print-color-adjust:exact}}
.pg{{position:relative;width:210mm;height:297mm;overflow:hidden;break-after:page}}.y{{background:{Y}}}.k{{background:{K};color:{CR}}}.a{{position:absolute}}
h1,h2,h3{{font-family:A;font-weight:400;line-height:.95}}h2{{font-size:7.6mm}}
.pil{{display:flex;align-items:center;gap:3mm;margin-bottom:3mm}}.pil i{{flex:1;height:1.3mm;border-top:.35mm solid;border-bottom:.35mm solid}}.pil h2{{background:{K};color:{Y};border-radius:9mm;padding:1.3mm 6mm 2.1mm}}
li div{{display:flex;align-items:baseline;gap:1.500mm}}li em{{flex:1;border-bottom:.5mm dotted;opacity:.6;min-width:3mm}}li b{{font:400 5.2mm/1.1 A}}li strong{{font:400 5.6mm/1 A;white-space:nowrap}}li{{padding:1.55mm 0}}li p{{margin-top:.4mm;font-size:3.95mm}}
.dl li{{padding:1.35mm 0}}.dl b{{font:700 4.9mm/1.1 C}}.dl strong{{font-size:5mm}}
table{{border-collapse:collapse;width:100%;table-layout:fixed}}th{{font:700 3.8mm/1 C;width:16.500mm;padding-bottom:1.500mm}}th:first-child{{width:auto}}td{{border-top:.3mm solid {K};text-align:center;font:400 4.9mm/1 A;padding:1.550mm 0}}td:first-child{{text-align:left;white-space:nowrap}}td small{{display:block;font:600 3.8mm/1.1 C;margin-top:.6mm}}
.prato{{position:absolute;width:var(--d);height:var(--d)}}.disc{{position:absolute;inset:0;border-radius:50%;background:var(--c);overflow:hidden;box-shadow:0 0 0 1.300mm var(--f),0 0 0 1.900mm var(--a)}}.y .prato{{--f:{Y}}}.k .prato{{--f:{K}}}
.prato img{{position:absolute;left:50%;bottom:14%;transform:translateX(-50%);filter:drop-shadow(0 1.500mm 1.200mm #0007)}}.selo{{position:absolute;width:21mm;right:-5mm;bottom:-4mm}}
.nm{{position:absolute;text-align:center;font:400 6.2mm/1 A}}.nm p{{font:600 4mm/1.16 C;margin-top:1.500mm;opacity:.9}}'''
f1=f'''<section class="pg y"><img class="a" src="f/logo_c.png" style="left:12mm;top:9mm;width:33mm">
<div class="a" style="left:12mm;top:47mm;width:92mm"><h1 style="font-size:15.200mm">Hambúrguer</h1><h2 style="display:inline-block;background:{K};color:{Y};border-radius:12mm;padding:1.500mm 7mm 2.600mm;font-size:10.500mm;margin-top:2.500mm">artesanal</h2></div>
{prato('brutao','37,99',42,39,'left:105mm;top:19mm')}{prato('combo','41,99',42,44,'left:155mm;top:19mm;',dentro=True)}<div class="nm" style="left:101mm;width:50mm;top:69mm">Duplo Brutão</div><div class="nm" style="left:151mm;width:50mm;top:69mm">Combo do Chef</div>
<div class="a" style="left:12mm;top:84mm;width:90mm">{pil('Hambúrgueres')}<ul>{it}</ul></div><div class="a" style="left:106.500mm;top:84mm;height:120mm;width:1.300mm;border-left:.35mm solid;border-right:.35mm solid"></div>
<div class="a" style="left:112mm;top:84mm;width:86mm">{pil('Combos')}<p style="text-align:center;font:700 4.300mm/1 C;margin:-.8mm 0 2.500mm">Todos com batata e refrigerante</p>{comb}</div>
<div class="a" style="left:112mm;top:163.500mm;width:86mm">{pil('Batatas')}<ul class="dl">{li([(a,p) for a,_,p in BT])}</ul></div>
<div class="a" style="left:12mm;right:12mm;top:210mm">{pil('Turbine o seu')}<div style="display:grid;grid-template-columns:1fr 1fr 1fr;column-gap:9mm"><ul class="dl">{li(AD[:3],'+')}</ul><ul class="dl">{li(AD[3:5],'+')}</ul><ul class="dl">{li(AD[5:],'+')}</ul></div></div>
{prato('fritas','',45,56,'left:-7mm;top:250mm;',dentro=True)}<div class="a" style="left:48mm;top:251mm;width:62mm">{pil('Bebidas')}<ul class="dl">{li(BE)}</ul></div>
<div class="a" style="left:119mm;top:252mm;width:45mm"><h3 style="font-size:9mm">Peça já</h3><p style="font:400 5.500mm/1 A;white-space:nowrap;margin:2.500mm 0 2mm">(86) 99425-3258</p><p style="font-size:4.500mm">@jottavburguer<br>Entrega ou retirada<br>Pix, cartão ou dinheiro</p></div><img class="a" src="qr.svg" style="right:12mm;top:252mm;width:33mm;border-radius:2mm"></section>'''
lac=f'<svg class="a" style="left:0;top:0;width:210mm;height:297mm" viewBox="0 0 210 297" fill="none" stroke="{Y}"><g transform="rotate(-14 110 124)"><ellipse cx="110" cy="124" rx="122" ry="60" stroke-width="1.1"/><ellipse cx="110" cy="124" rx="119.5" ry="57.5" stroke-width=".4"/></g><g transform="rotate(17 110 130)"><ellipse cx="110" cy="130" rx="118" ry="43" stroke-width="1.1"/><ellipse cx="110" cy="130" rx="115.500" ry="40.500" stroke-width=".4"/></g></svg>'
def pq(x,img,w,n,d,p): return prato(img,p,50,w,f'left:{x}mm;top:197mm',c=Y,anel=Y)+f'<div class="nm" style="left:{x-5}mm;width:60mm;top:255mm;color:{Y}">{n}<p style="color:{CR}">{d}</p></div>'
f2=f'''<section class="pg k">{lac}<div class="a" style="left:12mm;top:12mm;width:111mm;background:{K};padding-bottom:2mm"><h1 style="font-size:12.500mm;color:{CR}">Burguer do</h1><h1 style="font-size:37mm;color:{Y};line-height:.86">Xerife</h1></div>
<img class="a" src="f/xerife_c.png" style="left:39mm;top:56mm;width:142mm;filter:drop-shadow(0 4mm 5mm #000)"><div class="a" style="right:9mm;top:44mm;width:46mm;transform:rotate(8deg)">{selo('22,99').replace('class="selo"','')}</div>
<p class="a" style="left:12mm;top:59mm;width:34mm;font:600 5.300mm/1.14 C">Carne de 120 g, requeijão e farofa de bacon.</p>
{pq(12,'classic',42,'Jotta Classic','Barbecue, bacon e queijo muçarela','25,99')}{pq(80,'smashd',46,'Smash Duplo','2 carnes, 2 queijos e cebola caramelizada','24,99')}{pq(148,'smasho',46,'Smash Original','Cebola caramelizada e molho da casa','19,99')}
<div class="a" style="left:0;right:0;bottom:0;height:19mm;background:{Y};color:{K};display:flex;justify-content:space-between;align-items:center;padding:0 12mm;font:400 7mm/1 A"><span>Peça pelo WhatsApp</span><span>(86) 99425-3258</span></div></section>'''
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(); open('most.html','w').write(f'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Cardápio JottaV Burguer</title><style>{S}</style><body>{f1}{f2}')
    g.goto('file:///tmp/men/most.html'); g.wait_for_timeout(600); g.pdf(path='most.pdf',prefer_css_page_size=True,print_background=True); b.close()
