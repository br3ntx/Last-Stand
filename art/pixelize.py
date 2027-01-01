"""Turns smooth renders into pixel art: few colors per material, dark outlines, a little dithering."""
import numpy as np, pickle
from functools import lru_cache
SS=6
def s2l(c): c=c/255; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def l2s(c): c=np.clip(c,0,1); return np.round(255*np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055))
M1=np.array([[.4122214708,.5363325363,.0514459929],[.2119034982,.6806995451,.1073969566],[.0883024619,.2817188376,.6299787005]])
M2=np.array([[.2104542553,.793617785,-.0040720468],[1.9779984951,-2.428592205,.4505937099],[.0259040371,.7827717662,-.808675766]])
def lab(rgb): return M2@np.cbrt(M1@s2l(np.array(rgb,float)))
def rgb(l): return tuple(int(v) for v in l2s(np.linalg.inv(M1)@((np.linalg.inv(M2)@l)**3)))
def hx(h): h=h.lstrip('#'); h=h if len(h)==6 else ''.join(q*2 for q in h); return tuple(int(h[i:i+2],16) for i in (0,2,4))
COOL=lab(hx('#2b1266')); WARM=lab(hx('#fff3b8'))
@lru_cache(None)
def ramp(c):
    """Six steps: shadows drift to violet, lights to warm yellow, and the middle stays saturated."""
    b=lab(c); out=[]
    L,C,h=b[0],float(np.hypot(b[1],b[2])),float(np.arctan2(b[2],b[1]))
    def turn(h,to,most):
        d=(to-h+np.pi)%(2*np.pi)-np.pi
        return h+np.clip(d,-most,most)
    def fit(l,a,bb):
        for _ in range(24):
            lin=np.linalg.inv(M1)@((np.linalg.inv(M2)@np.array([l,a,bb]))**3)
            if lin.min()>-.004 and lin.max()<1.004: break
            a*=.94; bb*=.94
        return rgb(np.array([l,a,bb]))
    for dl,to,most,sat,add in ((-.33,-1.1,.42,.85,.022),(-.215,-1.1,.27,.95,.016),(-.1,-1.1,.13,1.03,.007),(0,0,0,1.04,0),(.07,1.5,.07,.98,.004),(.155,1.5,.15,.72,.012)):
        l=min(.985,max(.13,L+dl*(.5+.6*L))); c2=C*sat; q=turn(h,to,most)
        out.append(fit(l,c2*np.cos(q)+add*np.cos(to)*(dl!=0),c2*np.sin(q)+add*np.sin(to)*(dl!=0)))
    return out
INK=hx('#1b1036')
def pixelize(A,B,outline=True,dither=.022,eyes=1.5,round=False,lo=.2,hi=1.0):
    H,W=A.shape[0]//SS,A.shape[1]//SS
    a=A.reshape(H,SS,W,SS,4).transpose(0,2,1,3,4).reshape(H,W,SS*SS,4).astype(int)
    b=B.reshape(H,SS,W,SS,4).transpose(0,2,1,3,4).reshape(H,W,SS*SS,4).astype(float)/255
    out=np.zeros((H,W,4),np.uint8); idx=np.full((H,W),-1); key=np.zeros((H,W),int); dep=np.full((H,W),9.); glow=np.zeros((H,W),bool)
    cov=(a[...,3]>128).sum(2)
    for y,x in zip(*np.where(cov>=SS*SS*.45)):
        m=a[y,x,:,3]>128; k=(a[y,x,:,0]<<16)|(a[y,x,:,1]<<8)|a[y,x,:,2]
        g=b[y,x,:,2]>.95
        wt=np.where(m,1.,0.)*np.where(g,eyes,1.)
        u,inv=np.unique(k,return_inverse=True); best=u[np.argmax(np.bincount(inv,wt))]
        s=m&(k==best); key[y,x]=best; l=b[y,x,s,0].mean()+ b[y,x,s,2].mean()*.5*(not g[s].mean()>.5); dep[y,x]=b[y,x,s,1].mean(); glow[y,x]=g[s].mean()>.5
        l=(l-lo)/(hi-lo)+(dither if (x+y)%2 else -dither)
        idx[y,x]=int(np.clip(l*5.2,0,5))
    if round:
        for y in range(H):
            n=(idx[y]>=0).sum()
            if n>=7: break
            idx[y]=-1; dep[y]=9.; glow[y]=False
    solid=idx>=0
    P=lambda m,dy,dx:np.pad(m,1,constant_values=(0 if m.dtype==bool else 9))[1+dy:H+1+dy,1+dx:W+1+dx]
    # edges where something sits in front of something else
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
        nd=P(dep,dy,dx); behind=solid&(nd<dep-.022)&(nd<8); idx[behind&~glow]=np.maximum(0,idx[behind&~glow]-2)
    up=~P(solid,-1,0); left=~P(solid,0,-1); dn=~P(solid,1,0); rt=~P(solid,0,1)
    e=solid&(up|left)&~glow; idx[e]=np.minimum(5,idx[e]+1)
    e=solid&(dn|rt)&~glow; idx[e]=np.maximum(0,idx[e]-1)
    for y,x in zip(*np.where(solid)):
        k=int(key[y,x]); c=(k>>16,(k>>8)&255,k&255)
        out[y,x]=(*(c if glow[y,x] else ramp(c)[idx[y,x]]),255)
    if outline:
        ed=~solid&(P(solid,-1,0)|P(solid,1,0)|P(solid,0,-1)|P(solid,0,1)); out[ed]=(*INK,255)
    return out
