"""A tiny low-resolution canvas for drawing the backgrounds."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from pixelize import hx
TAU=math.tau
def mg(y0,y1,x0,x1): return np.mgrid[y0:max(y0,y1),x0:max(x0,x1)]
BAY=np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]])/16
def noise(w,h,cx,cy,seed,tile=True):
    r=np.random.default_rng(seed); g=r.random((cy,cx)); y,x=np.mgrid[0:h,0:w]; fx,fy=x/w*cx,y/h*cy; x0,y0=fx.astype(int),fy.astype(int); u,v=fx-x0,fy-y0; u,v=u*u*(3-2*u),v*v*(3-2*v)
    a=lambda i,j:g[j%cy,i%cx]; return (a(x0,y0)*(1-u)+a(x0+1,y0)*u)*(1-v)+(a(x0,y0+1)*(1-u)+a(x0+1,y0+1)*u)*v
def fbm(w,h,c,seed): return sum(noise(w,h,max(1,int(w/c*2**i)),max(1,int(h/c*2**i)),seed+i)*k for i,k in enumerate((.5,.3,.2)))
def steps(v,cols,d=.5):
    """A 0..1 field turned into flat color bands with dithered borders."""
    h,w=v.shape; b=np.tile(BAY,(h//4+1,w//4+1))[:h,:w]-.47; i=np.clip(v*len(cols)+b*d,0,len(cols)-1e-3).astype(int); return np.array(cols,np.uint8)[i]
class C:
    def __init__(s,w,h,bg=None): s.w,s.h=w,h; s.a=np.zeros((h,w,3),np.uint8) if bg is None else bg.copy()
    def put(s,sp,x,y,base=None,flash=False,flip=False,dark=0,clip=None,tint=None,cx=None):
        """x is the middle, y is the ground line."""
        sh,sw=sp.shape[:2]; base=8 if base is None else base; X=int(round(x-(sw/2 if cx is None else cx))); Y=int(round(y-(sh-base)))
        if flip: sp=sp[:,::-1]
        x0,y0,x1,y1=max(X,0),max(Y,0),min(X+sw,s.w),min(Y+sh,s.h)
        if clip: y0=max(y0,clip[0]); y1=min(y1,clip[1])
        if x0>=x1 or y0>=y1: return
        q=sp[y0-Y:y1-Y,x0-X:x1-X]; m=q[...,3]>0; c=q[...,:3]
        if flash: c=np.where((c.sum(2)<150)[...,None],c,np.clip(c.astype(int)*.25+np.array([255,250,235])*.75,0,255).astype(np.uint8))
        if tint is not None: c=(c*(1-tint[1])+np.array(tint[0])*tint[1]).astype(np.uint8)
        s.a[y0:y1,x0:x1][m]=c[m]
    def shade(s,x,y,rx,ry,k=.62,col=(30,14,70)):
        Y,X=mg(max(0,int(y-ry)),min(s.h,int(y+ry)+1),max(0,int(x-rx)),min(s.w,int(x+rx)+1))
        if not Y.size: return
        m=((X-x)/rx)**2+((Y-y)/ry)**2<=1; v=s.a[Y[m],X[m]]; s.a[Y[m],X[m]]=(v*k+np.array(col)*(1-k)).astype(np.uint8)
    def glow(s,x,y,r,col,a=.5,ry=None):
        ry=ry or r; x,y=int(x),int(y); Y,X=mg(max(0,int(y-ry)),min(s.h,int(y+ry)+1),max(0,int(x-r)),min(s.w,int(x+r)+1))
        if not Y.size: return
        d=1-np.hypot((X-x)/r,(Y-y)/ry); q=np.clip(np.floor(d*4+BAY[Y%4,X%4]*.9)/4,0,1)*a
        v=s.a[Y,X].astype(float); s.a[Y,X]=np.clip(v+(255-v)*(np.array(col)/255)*q[...,None],0,255).astype(np.uint8)
    def px(s,x,y,c,w=1,h=1):
        x,y=int(round(x)),int(round(y)); s.a[max(0,y):max(0,min(s.h,y+h)),max(0,x):max(0,min(s.w,x+w))]=hx(c) if isinstance(c,str) else c
    def frame(s,x,y,w,h,fill,edge='#1b1036',hi=None,lo=None):
        s.px(x+1,y,edge,w-2,h); s.px(x,y+1,edge,w,h-2); s.px(x+1,y+1,fill,w-2,h-2)
        if hi: s.px(x+1,y+1,hi,w-2,1); s.px(x+1,y+1,hi,1,h-2)
        if lo: s.px(x+1,y+h-2,lo,w-2,1); s.px(x+w-2,y+1,lo,1,h-2)
    def text(s,t,x,y,c='#ffffff',f=None,al='l',out=None,sh=None):
        w=int(f.getlength(t)); x=int(x-(w/2 if al=='c' else w if al=='r' else 0)); y=int(y); im=Image.new('1',(w+4,f.size+8)); d=ImageDraw.Draw(im); d.fontmode='1'; d.text((1,2),t,1,font=f); m=np.array(im)
        def st(dx,dy,col):
            yy,xx=np.where(m); yy=yy+y-2+dy; xx=xx+x-1+dx; k=(yy>=0)&(yy<s.h)&(xx>=0)&(xx<s.w); s.a[yy[k],xx[k]]=hx(col) if isinstance(col,str) else col
        if out:
            for dx in (-1,0,1):
                for dy in (-1,0,1): st(dx,dy,out)
            if sh: [st(dx,2,out) for dx in (-1,0,1)]
        elif sh: st(0,1,sh)
        st(0,0,c); return w
    def shift(s,dx,dy): s.a=np.roll(s.a,(dy,dx),(0,1))
def burst(c,x,y,t,T,cols,n=12,r=16,seed=1,grav=0):
    """A puff that flies apart: round chunks that shrink."""
    if not 0<=t<T: return
    k=t/T; R=np.random.default_rng(seed); e=1-(1-k)**2.2
    if k<.3: q=6*(1-k*2.2); c.glow(x,y,r*1.3,hx(cols[1]),.8); c.a; disc(c,x,y,q+2,'#ffffff')
    for i in range(n):
        a=i/n*TAU+R.random()*.7; d=r*(.45+.75*R.random())*e; z=3.4*(1-k)*(.6+.7*R.random()); X=x+math.cos(a)*d; Y=y+math.sin(a)*d*.85+grav*k*k
        col=cols[min(len(cols)-1,int(k*len(cols)+R.random()*.9))]; disc(c,X,Y,z,col)
def disc(c,x,y,r,col):
    if r<.6: c.px(x,y,col); return
    Y,X=np.mgrid[int(y-r):int(y+r)+2,int(x-r):int(x+r)+2]; m=(X-x)**2+(Y-y)**2<=r*r; Y,X=Y[m],X[m]; k=(Y>=0)&(Y<c.h)&(X>=0)&(X<c.w); c.a[Y[k],X[k]]=hx(col) if isinstance(col,str) else col
def ring(c,x,y,r,col,th=1.3,ry=.5):
    n=int(r*9)+8
    for i in range(n): a=i/n*TAU; c.px(x+math.cos(a)*r,y+math.sin(a)*r*ry,col)
def ease(t): t=max(0,min(1,t)); return t*t*(3-2*t)
def span(f,a,b): return max(0,min(1,(f-a)/(b-a)))
def spline(pts,t):
    n=len(pts)-1; t=max(0,min(.99999,t))*n; i=int(t); u=t-i; p=[pts[max(0,min(n,i+k))] for k in (-1,0,1,2)]
    f=lambda a,b,c,d:.5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u**3); return f(*[q[0] for q in p]),f(*[q[1] for q in p])
