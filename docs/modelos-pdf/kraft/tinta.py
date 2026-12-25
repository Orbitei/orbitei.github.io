import cv2,numpy as np
def tinta(n,W,modo,p=9,rec=None,claro=1.0):
    b=cv2.imread(f'f/{n}_c.png',-1)
    if rec: b=b[rec[1]:rec[3],rec[0]:rec[2]]
    b=cv2.copyMakeBorder(b,12,12,12,12,cv2.BORDER_CONSTANT,value=(0,0,0,0)); e=W/b.shape[1]; b=cv2.resize(b,None,fx=e,fy=e,interpolation=cv2.INTER_CUBIC)
    a=b[:,:,3]/255.; g=cv2.cvtColor(b[:,:,:3],cv2.COLOR_BGR2GRAY)
    g=cv2.bilateralFilter(g,9,40,9); g=cv2.createCLAHE(3,(6,6)).apply(g).astype(np.float32)/255
    d=a>.5; lo,hi=np.percentile(g[d],[4,94]); g=np.clip((g-lo)/(hi-lo),0,1)**(.8/claro); g[~d]=1
    s=W/1500; f=cv2.GaussianBlur(g,(0,0),2.2*s); f2=cv2.GaussianBlur(g,(0,0),2.2*s*1.7)
    x=f-.97*f2; ed=x<-.008   # contorno
    H,Wd=g.shape; yy,xx=np.mgrid[0:H,0:Wd].astype(np.float32)
    # linhas de gravura que acompanham a curva do pão
    cx=Wd/2; curva=yy-((xx-cx)/Wd)**2*Wd*.22*-1
    t=.5+.5*np.sin(2*np.pi*curva/(p*s)); t2=.5+.5*np.sin(2*np.pi*(xx*.8+yy*.6)/(p*s))
    f=cv2.GaussianBlur(g,(0,0),3*s)
    h=(f<t*.62) if modo=='g' else (f<.2)
    if modo=='g': h=h|((f<.34)&(f<t2*.36))|(f<.1)
    m=(h|ed)&d
    borda=cv2.morphologyEx(d.astype(np.uint8),cv2.MORPH_GRADIENT,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(9*s)|1,)*2))>0
    m=(m|borda).astype(np.uint8)*255; m=cv2.GaussianBlur(m,(0,0),1.1*s)
    return m,(a*255).astype(np.uint8)
def grava(n,o,W=1500,modo='g',cor=(24,20,18),papel=None,**k):
    m,a=tinta(n,W,modo,**k); out=np.zeros((*m.shape,4),np.uint8)
    if papel is None: out[:,:,:3]=cor; out[:,:,3]=m
    else:
        q=m[:,:,None]/255.; out[:,:,:3]=(np.array(papel)*(1-q)+np.array(cor)*q); out[:,:,3]=np.maximum(a,m)
    cv2.imwrite(f'k/{o}.png',out)
if __name__=='__main__':
    for n in('xerife','classic','brutao','smasho'):
        for md in 'gx': grava(n,f'{n}_{md}',modo=md,papel=(140,182,222))
