import re,cv2,numpy as np,subprocess
from playwright.sync_api import sync_playwright
r=np.random.default_rng(5)
# madeira escura: tábuas verticais com veio
W,H=1488,2104; b=np.zeros((H,W),np.float32); x=0; i=0
while x<W:
    w=248; v=cv2.resize(r.normal(size=(14,w//3)).astype(np.float32),(w,H),interpolation=cv2.INTER_CUBIC); v2=cv2.resize(r.normal(size=(40,w)).astype(np.float32),(w,H),interpolation=cv2.INTER_CUBIC)
    t=v*5+v2*2.6+r.uniform(-5,5); t[:,:3]=-20; t[:,3:5]=8; b[:,x:x+w]=t[:,:W-x]; x+=w
cv2.imwrite('k/madeira.jpg',np.clip(np.array([24,33,47],np.float32)+b[:,:,None]*[.6,.8,1.05],0,255).astype(np.uint8),[1,88])
# estampa de lanchonete, desenho próprio em traço
ic=['<path d="M4 17q0-11 14-11t14 11zM3 21h30M5 25q4 4 8 0t8 0 10 0M5 29h26q0 5-5 5H10q-5 0-5-5z"/>','<path d="M9 16l2 18h14l2-18zM11 16V6h4v10M16 16V3h4v13M21 16V7h4v9"/>','<path d="M9 11h18l-2 24H11zM7 11h22M19 11l3-9h5M10 20h16"/>','<path d="M18 4l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z"/>','<path d="M14 12h8l2 6v16H12V18zM16 12l2-9 2 9M12 23h12"/>']
def est(cor,op):
    o=''; k=0
    for y in range(4):
        for x in range(5): o+=f'<g transform="translate({x*56+(y%2)*28} {y*56+6}) rotate({[-14,10,-6,18,0][(k+y)%5]} 18 18)">{ic[(k*2+y)%5]}</g>'; k+=1
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 224" width="1120" height="896"><g fill="none" stroke="{cor}" stroke-opacity="{op}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">{o}</g></svg>'
open('k/est_v.svg','w').write(est('#F6E7C4','.13')); open('k/est_c.svg','w').write(est('#7A4A1E','.16'))
base=open('lousa.html').read()
O={'1 Preto liso':('#141414',None,'dark'),'2 Verde da logo':('#12301F',None,'dark'),'3 Verde com desenhos':('#12301F','url(k/est_v.svg) 0 0/88mm','dark'),'4 Vinho':('#5E1512',None,'dark'),'5 Madeira escura':('#2F2118','url(k/madeira.jpg) 0 0/100% 100%','dark'),'6 Creme claro':('#FFF3DC','url(k/est_c.svg) 0 0/88mm','light')}
m=255-cv2.imread('k/gasto.png',-1)[:,:,3]
with sync_playwright() as p:
    br=p.chromium.launch(); g=br.new_page(viewport=dict(width=794,height=1123),device_scale_factor=1.6)
    for n,(c,img,t) in O.items():
        k=n[0]; rgb=[int(c[j:j+2],16) for j in(5,3,1)]; cv2.imwrite(f'k/g_o{k}.png',np.dstack([np.full_like(m,v) for v in rgb]+[m]))
        bg=(img+' '+c) if img else c; x=f'.pg{{background:{bg}!important}}.gt:after{{background-image:url(k/g_o{k}.png)!important}}'
        if t=='light': x+='body,h2,td:first-child,.pg>div{color:#1F1A14!important}li p,th,td small{color:#5b4c3c!important}li strong,td{color:#B3261A!important}li em{border-color:#1F1A1488!important}td{border-color:#1F1A1444!important}span[style*="FFB52B"],div[style*="color:#FFB52B"]{color:#B3261A!important}.ft{box-shadow:0 1mm 3mm #0005!important}.ri path{stroke:#F0A51E}'
        if t=='dark' and k=='4': x+='.tag b{color:#5E1512}'
        open('fx.html','w').write(base.replace('</style>',x+'</style>')); g.goto('file:///tmp/men/fx.html'); g.wait_for_timeout(500); g.pdf(path=f'fundo_{k}.pdf',prefer_css_page_size=True,print_background=True)
        subprocess.run(['pdftoppm','-r','100','-png','-singlefile',f'fundo_{k}.pdf',f'fundo_{k}'])
    br.close()
