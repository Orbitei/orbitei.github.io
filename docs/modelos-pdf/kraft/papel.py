import cv2,numpy as np
from tinta import grava
r=np.random.default_rng(7); W,H=1488,2104
n=sum(cv2.resize(r.normal(size=(H//k+2,W//k+2)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)*p for k,p in((1,2.6),(3,2.2),(24,1.5),(160,2.6)))
f=np.zeros((H,W),np.float32)
for _ in range(5200):
    x,y=r.integers(W),r.integers(H); t=r.uniform(0,np.pi); l=r.uniform(5,24); cv2.line(f,(x,y),(int(x+l*np.cos(t)),int(y+l*np.sin(t))),float(r.choice([-13,10])),1,cv2.LINE_AA)
b=np.clip(np.array([118,166,208],np.float32)+(n+f)[:,:,None]*[1.05,1,.95],0,255); cv2.imwrite('k/papel.jpg',b,[1,86])
# falhas de tinta (carimbo gasto): pintinhas transparentes usadas como máscara
W2,H2=1600,1600; g=cv2.GaussianBlur(r.normal(size=(H2,W2)).astype(np.float32),(0,0),2.1); g/=g.std(); g2=cv2.GaussianBlur(r.normal(size=(H2,W2)).astype(np.float32),(0,0),40); g2/=g2.std()
m=np.where(g>1.72-.42*g2,0,255).astype(np.uint8); m=cv2.GaussianBlur(m,(0,0),.7); cv2.imwrite('k/gasto.png',np.dstack([m*0]*3+[m]))
P=(140,182,222)
for a in('xerife','brutao','smasho','classic'): grava(a,a,papel=P,W=1300)
grava('fritas','fritas',papel=P,W=1500,claro=1.1); grava('combo','combo',papel=P,W=1600)
