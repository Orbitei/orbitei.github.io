import cv2,numpy as np
def traco(n,L=2600,H=620,seed=1,seco=.55,cor=(30,38,196),curva=60):
    r=np.random.default_rng(seed); Y=np.arange(H)/H
    dens=cv2.GaussianBlur(r.normal(size=(H,1)).astype(np.float32),(1,0+1),0) if 0 else np.convolve(r.normal(size=H+20),np.ones(5)/5,'same')[10:-10]
    grosso=np.convolve(r.normal(size=H+200),np.ones(60)/60,'same')[100:-100]*5
    ini=(r.uniform(0,.03,H)+.05*np.abs(Y-.5)**1.2+np.convolve(r.uniform(0,.05,H+20),np.ones(9)/9,'same')[10:-10])*L
    fim=(1-(np.convolve(r.uniform(0,.26,H+20),np.ones(7)/7,'same')[10:-10]+.10*np.clip(grosso,-1,1)+.10))*L
    x=np.arange(L)[None,:]; X=x/L
    veio=cv2.resize(r.normal(size=(H,L//220)).astype(np.float32),(L,H),interpolation=cv2.INTER_CUBIC)
    veio=cv2.GaussianBlur(veio,(0,0),sigmaX=6,sigmaY=1.1); veio/=veio.std()
    lim=2.5-seco*3.1*X**2.1-.35*dens[:,None]-.5*np.clip(np.abs(Y-.5)*2-.80,0,1)[:,None]*8
    a=((x>ini[:,None])&(x<fim[:,None])&(veio<lim)).astype(np.float32)
    a=cv2.GaussianBlur(a,(0,0),1.3)
    tom=1+.10*cv2.GaussianBlur(veio,(0,0),2)-.10*X
    pad=curva+20; a=cv2.copyMakeBorder(a,pad,pad,0,0,cv2.BORDER_CONSTANT); tom=cv2.copyMakeBorder(tom.astype(np.float32),pad,pad,0,0,cv2.BORDER_REPLICATE)
    yy,xx=np.mgrid[0:a.shape[0],0:L].astype(np.float32); my=yy+curva*np.sin(xx/L*np.pi)
    a=cv2.remap(a,xx,my,cv2.INTER_LINEAR); tom=cv2.remap(tom,xx,my,cv2.INTER_LINEAR)
    c=np.clip(np.array(cor,np.float32)*tom[:,:,None],0,255); cv2.imwrite(f'k/{n}.png',np.dstack([c,a*255]).astype(np.uint8))
traco('p1',2600,820,3,.55); traco('p2',2200,300,8,.7,curva=20); traco('p3',1800,210,12,.6,curva=10)
