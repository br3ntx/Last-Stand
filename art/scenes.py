"""Backgrounds for every world: the road from above, the ground beside it, and the title scene."""
import math
import numpy as np
from pixelize import hx
from paint import C, BAY, TAU, disc, fbm, noise, steps
INK='#1b1036'
W,H,L,R=195,726,17,178
def rgba(a,alpha=255): out=np.zeros((*a.shape[:2],4),np.uint8); out[...,:3]=a[...,:3]; out[...,3]=alpha; return out
def cracks(c,r,n,dark,light,x0=L+8,x1=R-8):
    for _ in range(n):
        x,y=r.integers(x0,x1),r.integers(10,H-10); dx=r.choice([-1,1])
        for _ in range(r.integers(7,20)): c.px(x,y,dark); c.px(x+1,y+1,light); x+=dx*(r.random()<.6); y+=r.random()<.75
def tracks(c,r,n,k=.8):
    for _ in range(n):
        x,y=r.integers(L+14,R-24),r.integers(20,H-90)
        for i in range(r.integers(30,80)):
            for d in (0,9): X=int(x+d+math.sin(i/14)*3); c.a[y+i,X:X+2]=(c.a[y+i,X:X+2]*k).astype(np.uint8)
def edges(seed,amp=5):
    """A wobbly line for each side of a road, the same at the top and bottom."""
    y=np.arange(H); q=np.random.default_rng(seed); f=lambda:sum(np.sin(y/H*TAU*k+q.random()*TAU)*amp/(1+k/9) for k in (5,11,23))/1.6
    return (L-7+f()).astype(int),(R+7+f()).astype(int)

def sand_tile():
    S=256; yy,xx=np.mgrid[0:S,0:S]; n=fbm(S,S,46,2); w=np.sin(yy/S*TAU*8+np.sin(xx/S*TAU*2)*1.6+n*9)*.5+.5
    c=C(S,S,steps(np.clip(n*.62+w*.2+.16,0,1),[hx(x) for x in ('#b8683c','#cf8049','#e29a58','#efb26a','#f8c982','#ffdfa2')],.7)); q=np.random.default_rng(4)
    for _ in range(130): c.px(q.integers(0,S),q.integers(0,S),'#fff0c4' if q.random()<.5 else '#a85c36',1+(q.random()<.3))
    return c.a
def snow_tile():
    S=256; yy,xx=np.mgrid[0:S,0:S]; n=fbm(S,S,54,8); w=np.sin(yy/S*TAU*6+np.sin(xx/S*TAU*2)*1.4+n*8)*.5+.5
    c=C(S,S,steps(np.clip(n*.7+w*.22+.14,0,1),[hx(x) for x in ('#9db8e2','#b9cff0','#d2e2f8','#e6f0fc','#f6faff','#ffffff')],.7)); q=np.random.default_rng(4)
    for _ in range(90): c.px(q.integers(0,S),q.integers(0,S),'#ffffff' if q.random()<.6 else '#8fa9d8')
    for _ in range(5):                                       # footprints
        x,y=q.integers(20,S-20),q.integers(10,S-60)
        for i in range(7): c.px(x+(i%2)*4+i*1.5,y+i*7,'#a3bbe2',2,3); c.px(x+(i%2)*4+i*1.5,y+i*7+3,'#ffffff',2,1)
    return c.a
def city_tile(n,seed,cols,size,dim):
    """Lights of a city far below. See-through everywhere else."""
    w,h=192,256; q=np.random.default_rng(seed); a=np.zeros((h,w,4),np.uint8)
    for _ in range(n):
        x,y=q.integers(0,w),q.integers(0,h); bw,bh=q.integers(*size),q.integers(*size); col=np.array(hx(cols[q.integers(len(cols))]))
        for j in range(bh):
            for i in range(bw):
                if i%3<2 and j%3<2 and q.random()<.7: a[(y+j)%h,(x+i)%w]=(*(col*dim*(.6+.4*int(q.random()*3)/2)).astype(int),255)
    return a
def roof(w,h,seed):
    """A rooftop seen from above, for the city level."""
    q=np.random.default_rng(seed); c=C(w,h+14); wall,lit=('#2a2070','#3df0e0') if seed%2 else ('#3a1f78','#ff5fb8')
    c.px(0,h-2,INK,w,16); c.px(1,h-2,wall,w-2,15)
    for i in range(4,w-5,6):
        for j in range(h+1,h+11,5): c.px(i,j,lit if q.random()<.6 else '#1b1450',3,3)
    c.frame(0,0,w,h,'#4a3aa8',INK,'#8f78f0','#2b1c6a'); c.frame(3,3,w-6,h-6,'#3b2e92','#2b1c6a')
    for _ in range(3): x,y=q.integers(6,w-16),q.integers(6,h-14); c.frame(x,y,10,8,'#6a5bd0',INK,'#a99cf8','#3a2c88'); c.px(x+2,y+3,'#2b1c6a',6,1); c.px(x+2,y+5,'#2b1c6a',6,1)
    x=q.integers(8,w-8); c.px(x,6,INK,3,h-14); c.px(x+1,6,'#c6cbea',1,h-15)
    return rgba(c.a)

def dirt_road():
    n=fbm(W,H,20,5); a=steps(np.clip(n*.8+noise(W,H,80,290,7)*.25-.02,0,1),[hx(x) for x in ('#5a3c46','#6c4a50','#80595a','#926a64','#a57d70')],.5); c=C(W,H,a); r=np.random.default_rng(3)
    for _ in range(26):
        x,y=r.integers(L,R),r.integers(0,H)
        for _ in range(20): disc(c,x+r.normal(0,10),y+r.normal(0,2),r.random()*1.6,'#cf8049' if r.random()<.5 else '#b8683c')
    cracks(c,r,26,'#4b303c','#b58c7c'); tracks(c,r,7,.86)
    for _ in range(190): c.px(r.integers(L-4,R+4),r.integers(0,H),'#c9a08c' if r.random()<.5 else '#4f3640')
    for _ in range(16): x,y=r.integers(L,R),r.integers(0,H); disc(c,x,y,2,'#6c4a50'); disc(c,x,y-1,1.4,'#b58c7c')
    out=rgba(c.a); lo,hi=edges(6); xx=np.arange(W)
    for y in range(H):
        out[y,(xx<lo[y])|(xx>hi[y]),3]=0
        for x,s in ((lo[y],1),(hi[y],-1)):
            for i,col in enumerate(('#7a3f2c','#9a5a3a','#c98a5c')):
                if 0<=x+s*i<W: out[y,x+s*i]=(*hx(col),255)
    return out
def snow_road():
    n=fbm(W,H,24,15); a=steps(np.clip(n*.75+noise(W,H,65,240,4)*.28,0,1),[hx(x) for x in ('#46567c','#54668c','#65789e','#778bb0','#8a9ec0')],.55); c=C(W,H,a); r=np.random.default_rng(9)
    for y in range(30,H,66): c.px(L,y,'#3a4868',R-L,1); c.px(L,y+1,'#9fb2d0',R-L,1)
    cracks(c,r,18,'#33405f','#a3b6d4'); tracks(c,r,8,.84)
    for _ in range(15):                                      # ice
        x,y=r.integers(L+14,R-14),r.integers(0,H); w,h=r.integers(8,17),r.integers(3,6)
        for j in range(-h,h+1): k=int(w*math.sqrt(1-(j/(h+.5))**2)); c.px(x-k,y+j,'#9fd6f4',2*k,1); c.px(x-k,y+j,'#c8ecff',max(1,k//2),1)
        c.px(x-w//2,y-h//2,'#ffffff',5,1); c.px(x-w//2+2,y-h//2+1,'#ffffff',2,1)
    for _ in range(26):                                      # drifts
        side=r.random(); x=(L+r.integers(0,12)) if side<.45 else (R-r.integers(0,12)) if side<.9 else r.integers(L,R); y=r.integers(0,H)
        for _ in range(22): disc(c,x+r.normal(0,7),y+r.normal(0,2.5),r.random()*2.6,'#e6f0fc' if r.random()<.6 else '#ffffff')
    for _ in range(230): c.px(r.integers(L,R),r.integers(0,H),'#e6f0fc')
    out=rgba(c.a); lo,hi=edges(12,4); xx=np.arange(W)
    for y in range(H):
        out[y,(xx<lo[y]-5)|(xx>hi[y]+5),3]=0
        for x,s in ((lo[y]-5,1),(hi[y]+5,-1)):               # banks of ploughed snow
            for i,col in enumerate(('#9db8e2','#ffffff','#ffffff','#ffffff','#f0f6ff','#e0ebfa','#c3d5f0','#8fa9d8')):
                if 0<=x+s*i<W: out[y,x+s*i]=(*hx(col),255)
    for y in range(12,H,44):                                 # marker posts
        for x in (L-9,R+4):
            for j in range(-4,12): Y=(y+j)%H; out[Y,x:x+5]=(*hx(INK),255); out[Y,x+1:x+4]=(*hx('#ff5c5c' if j//4%2 else '#ffffff'),255)
            out[y-5,x:x+5]=(*hx('#ffffff'),255); out[y-6,x+1:x+4]=(*hx('#ffffff'),255)
    return out
def glass_road():
    """Lets the city shine through."""
    n=fbm(W,H,30,4); c=C(W,H,steps(n,[hx(x) for x in ('#120b38','#171046','#1e1759','#262070')],.5)); yy,xx=np.mgrid[0:H,0:W]; s=(yy*.6+xx)%195
    for lo,hi in ((0,16),(20,23)): m=(s>=lo)&(s<hi); c.a[m]=np.clip(c.a[m].astype(int)+[14,12,40],0,255)
    out=rgba(c.a,118); out[:,:7]=0; out[:,188:]=0
    for y in range(30,H,66): out[y,L:R]=(*hx('#5a4cc0'),255); out[y+1,L:R]=(*hx('#0d0828'),255)
    for x in range(L,R,54): out[:,x,3]=215; out[:,x,:3]=hx('#3a2f8f')
    for x in (7,180):
        out[:,x:x+8]=(*hx(INK),255); out[:,x+1:x+7]=(*hx('#4a3aa8'),255); out[:,x+1]=(*hx('#8f78f0'),255); out[:,x+3:x+5]=(*hx('#ff3d9a'),255); out[:,x+3]=(*hx('#ff9ad0'),255)
        for y in range(8,H-10,44): out[y:y+9,x-1:x+9]=(*hx(INK),255); out[y+1:y+8,x:x+8]=(*hx('#6a5bd0'),255); out[y+1,x:x+8]=(*hx('#a99cf8'),255); out[y+3:y+6,x+2:x+6]=(*hx('#3df0e0'),255)
    return out

def wall(world):
    """One piece of the low wall between lanes: 9 wide, 22 long, repeats."""
    c=C(9,22); m=np.zeros((22,9),bool); m[:,1:8]=True
    if world=='desert':
        c.px(3,0,INK,3,22); c.px(4,0,'#8a5a34',1,22); c.px(1,2,INK,7,13); c.px(2,3,'#a86e3e',5,11); c.px(2,3,'#d09a5c',2,11); c.px(6,3,'#7a4a2c',1,11); c.px(3,5,'#4b303c'); c.px(3,11,'#4b303c'); m[:]=False; m[:,3:6]=True; m[2:15,1:8]=True
    elif world=='snow': c.px(1,0,INK,7,22); c.px(2,0,'#4aa3d8',5,22); c.px(6,0,'#2a6fa8',1,22); c.px(2,0,'#ffffff',3,22); c.px(2,9,'#ffffff',5,7); c.px(5,9,'#c3d5f0',2,7)
    else: c.px(1,0,INK,7,22); c.px(2,0,'#3a2c88',5,22); c.px(3,0,'#3df0e0',3,22); c.px(4,0,'#e8fffb',1,22); c.px(2,18,'#8f78f0',5,3)
    a=rgba(c.a); a[~m]=0; return a

# ------------------------------------------------------------------ title scenes: 900 wide, laid out like the sunset in make.py
TOP=200; SW,SH,HZ=900,TOP+470,TOP+190; M=SW//2
def sky(cols,start=.55):
    yy=np.mgrid[0:SH,0:SW][0]; t=np.clip((yy[:HZ]-TOP*start)/(HZ-TOP*start),0,1); a=np.zeros((SH,SW,3),np.uint8); a[:HZ]=steps(t,[hx(s) for s in cols],.9); return C(SW,SH,a)
def floor(c,cols,rail,seed=6):
    dy=TOP+226; yy=np.mgrid[0:SH,0:SW][0]; n=fbm(SW,SH,22,seed); c.a[dy:]=steps(np.clip(n[dy:]*.6+.3-(yy[dy:]-dy)/300,0,1),[hx(s) for s in cols],.6); c.px(0,dy,INK,SW,2)
    for x in range(-10,SW,26):
        a,b,d=rail[(x//26)%2]; c.px(x,dy-9,INK,26,11); c.px(x,dy-8,a,26,8); c.px(x,dy-8,b,26,2); c.px(x,dy-2,d,26,2)
def ridge(c,base,height,wob,seed,cols,snow=None):
    """A line of hills. cols goes from the lit edge down."""
    q=np.random.default_rng(seed); ph=q.random(5)*TAU; x=np.arange(SW); y=base-height*(.5+.5*sum(np.sin(x/SW*TAU*k+p)/(i+1.4) for i,(k,p) in enumerate(zip(wob,ph)))/1.2)
    for i in range(SW):
        t=int(y[i]); up=y[i]<y[max(0,i-1)]
        c.px(i,t,cols[0 if up else 1],1,3); c.px(i,t+3,cols[1 if up else 2],1,HZ+40-t)
        if snow: k=int(7+4*math.sin(i*1.3)+5*math.sin(i*.37)); c.px(i,t,snow[0] if up else snow[1],1,max(3,k))
def mesa_scene():
    c=sky(('#3a1450','#5c1d5c','#8a2a5c','#b8404e','#dd6244','#f28a45','#ffb35a','#ffd88a')); s=TOP+140; c.glow(M,s,100,hx('#ffd08a'),.5); disc(c,M,s,42,'#ffca70'); disc(c,M,s,38,'#ffe6a0'); disc(c,M,s,31,'#fff6d0'); q=np.random.default_rng(2)
    for far,(cols,hh,n) in enumerate(((('#c8604a','#b04a48','#96404a'),(45,80),13),(('#9a3f3c','#7f3040','#64263c'),(28,62),11))):
        for i in range(n):
            x=i*SW//n+q.integers(-18,18); w=q.integers(34,70); h=q.integers(*hh)
            if abs(x+w/2-M)<72 and far: h=14
            for j in range(h): e=int((j/h)**2*9+(j//9)%2*2); c.px(x-e,HZ-h+j,cols[1 if (j//9)%2 else 0],int((w+2*e)*.6),1); c.px(x-e+int((w+2*e)*.6),HZ-h+j,cols[2],int((w+2*e)*.4)+1,1)
    yy,xx=np.mgrid[HZ:HZ+40,0:SW]; v=np.sin((yy-HZ)/3.2+np.sin(xx/37)*2.2+fbm(SW,40,30,3)*4)*.5+.5; c.a[HZ:HZ+40]=steps(np.clip(v*.5+(yy-HZ)/80,0,1),[hx(s) for s in ('#8f3f3a','#b05a40','#cf7a48','#e89a58')],.8)
    floor(c,('#3b2434','#553442','#70484c','#8a5d56','#a37466'),(('#d09a5c','#f0c080','#8a5a34'),('#b87c48','#d8a066','#7a4a2c'))); return c.a
def snow_scene():
    c=sky(('#0b1440','#101c56','#17307a','#1f4a98','#2f6fb4','#5c9fd0','#9fd0e8','#dcf2f8'))
    yy,xx=np.mgrid[0:HZ,0:SW]                                 # northern lights
    for k,(y0,col,ph) in enumerate(((TOP+20,'#3df0b0',0),(TOP+44,'#4fb0ff',2),(TOP+2,'#b070ff',4))):
        d=yy-(y0+np.sin(xx/70+ph)*13+np.sin(xx/29+ph)*5); v=np.where(d<0,np.exp(d/22),np.exp(-d/4.)); v*=.55+.45*np.sin(xx/9+np.sin(xx/40)*3+ph); q=np.clip(np.floor(v*4+BAY[yy%4,xx%4]*.9)/4,0,1)*.6
        c.a[:HZ]=(c.a[:HZ]*(1-q[...,None])+np.array(hx(col))*q[...,None]).astype(np.uint8)
    disc(c,M+4,TOP+150,25,'#cfe8ff'); disc(c,M+4,TOP+150,22,'#ffffff'); disc(c,M-3,TOP+144,4,'#dcecff'); disc(c,M+11,TOP+156,5,'#dcecff')
    ridge(c,HZ-22,88,(4,9,17,31,53),5,('#5f7fb8','#48659f','#3a5288'),('#ffffff','#b9cff0')); ridge(c,HZ-2,34,(5,13,23,41,67),8,('#3f6294','#2f4c7c','#263f6a'),('#e6f0fc','#9db8e2')); q=np.random.default_rng(5)
    for i in range(54):
        x,h=q.integers(0,SW),q.integers(20,40)
        for j in range(h): w=int((j%9)*.55+j*.2)+1; c.px(x-w,HZ+6-h+j,'#1f4a5c' if j%9>2 else '#f0f6ff',w,1); c.px(x,HZ+6-h+j,'#163a4c' if j%9>2 else '#b9cff0',w,1)
    yy,xx=np.mgrid[HZ:HZ+40,0:SW]; v=fbm(SW,40,36,3)*.8+np.clip(1-np.abs(xx-M)/60,0,1)*.4; c.a[HZ:HZ+40]=steps(np.clip(v,0,1),[hx(s) for s in ('#5c8fc4','#7fb4de','#a8d6f2','#d8f2ff')],.8); c.px(0,HZ,'#ffffff',SW,2)
    floor(c,('#6f88b8','#8fa9d4','#b4cbea','#d6e5f7','#f4f9ff'),(('#ffffff','#ffffff','#c3d5f0'),('#4aa3d8','#9fdcff','#2a6fa8'))); return c.a
def city_scene():
    c=sky(('#0d0728','#150c3c','#221257','#38196f','#5a2288','#8a2c98','#c83c9c','#ff6aa0')); s=TOP+146; c.glow(M,s,95,hx('#ff5fb8'),.5)
    for j in range(-38,39):                                   # a striped sun
        if j>2 and j%8>=8-j//7: continue
        k=int(math.sqrt(38*38-j*j)); t=(j+38)/77; col=('#fff27a','#ffc25a','#ff8a6a','#ff5f9a')[min(3,int(t*4))]; c.px(M-k,s+j,col,2*k,1)
    q=np.random.default_rng(3)
    for far,(cols,lits,hh,n) in enumerate(((('#3a2280','#2e1a6c'),('#8f5bff','#5a3ac0'),(50,112),30),(('#21134f','#180d3e'),('#3df0e0','#ff5fb8','#fff27a'),(26,84),22))):
        for i in range(n):
            x=i*SW//n+q.integers(-8,8); w=q.integers(20,36); h=q.integers(*hh)
            if abs(x+w/2-M)<58: h=min(h,30 if far else 42)
            c.px(x,HZ-h,cols[0],w,h+40); c.px(x+int(w*.7),HZ-h,cols[1],w-int(w*.7),h+40); c.px(x,HZ-h,lits[0],w,1)
            if q.random()<.5: c.px(x+w//2,HZ-h-9,cols[0],1,9); c.px(x+w//2,HZ-h-10,'#ff5c7a',1,2)
            for wy in range(HZ-h+5,HZ,6):
                for wx in range(x+3,x+w-3,5):
                    if q.random()<.42: c.px(wx,wy,lits[q.integers(len(lits))],2,3)
    c.px(0,HZ,INK,SW,40)
    for j in range(40):
        for x in range(0,SW,3):
            if q.random()<.3: c.px(x+q.integers(0,3),HZ+j,('#3df0e0','#ff5fb8','#8f5bff','#5a3ac0')[q.integers(4)],q.integers(1,5),1)
    k=np.clip(1-np.abs(np.arange(SW)-M)/46,0,1); 
    for j in range(2,40,3): w=int(12+j*.9); c.px(M-w+int(5*math.sin(j)),HZ+j,'#ff8a6a' if j<18 else '#ff5f9a',2*w,1)
    floor(c,('#140c3c','#1e1454','#2a1e70','#382a8c','#4a3aa8'),(('#ff3d9a','#ffc2e0','#a01a6a'),('#4a3aa8','#8f78f0','#2b1c6a')))
    dy=TOP+226
    for i in range(1,9): c.px(0,dy+int(i*i*2.9),'#5fdcff' if i%2 else '#8f5bff',SW,1)
    return c.a
