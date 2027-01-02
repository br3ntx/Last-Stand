"""Makes every picture the pixel version uses. Run it from the project folder: python art/make.py

1. art/sprites.ts poses the 3D models and renders each one twice: flat colors, then light.
2. pixelize.py turns those into pixel art.
3. Everything is packed into src/pixel/assets: one sheet with what every level needs and one for each later world.
   atlas.json says where each sprite is. The backgrounds are painted by scenes.py.

Needs Node, Python, and: pip install numpy pillow playwright, then: playwright install chromium
"""
import base64, io, json, math, os, pickle, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
from pixelize import pixelize, hx
from paint import C, BAY, TAU, disc, fbm, noise, steps
import scenes
OUT=os.path.join(HERE,'..','src','pixel','assets'); CACHE=os.path.join(tempfile.gettempdir(),'last-stand-raw.pkl')
PI=math.pi
WALK=['#b02fd6','#7a3fe0','#d13bb0']; RUN=['#12b8b0','#2a8de0','#19c7a0']

# ------------------------------------------------------------------ what to render
# w, h: size in pixels. s: pixels per model unit. base: how far the feet are from the bottom. el: camera height in degrees.
JOBS={
 'soldier':('soldier',dict(w=28,h=38,s=11.4,base=7,el=30,turn=PI,n=8,swing=.5,sway=.05)),
 'hero':('soldier',dict(el=12,w=54,h=66,s=18,base=12,turn=.25,n=8,swing=0,sway=.03,squash=.02)),
 'captive':('soldier',dict(w=32,h=40,s=10.4,base=7,el=12,turn=.15,n=8,swing=0,sway=.16,squash=.05)),
 'joiner':('soldier',dict(w=32,h=40,s=10.8,base=7,el=14,turn=.1,n=8,swing=.9,sway=.1,squash=.03)),
 'toad':('toad',dict(w=66,h=72,s=12,base=9,el=6,pitch=-.1,n=8,swing=.8,sway=.06,squash=.03)),
 'tank':('spin',dict(w=26,h=26,s=9.5,base=13,of='tank',n=8,turns=1,roll=.5)),
 'coin':('spin',dict(w=12,h=12,s=12,base=6,of='coin',n=8,el=10)),
 'gun':('spin',dict(w=40,h=30,s=12,base=14,of='gun',n=12,turn=.6,turns=1)),
}
for i,c in enumerate(WALK): JOBS[f'walker{i}']=('walker',dict(w=32,h=42,s=12,base=7,el=6,pitch=-.12,tint=c,n=8,swing=.9,sway=.13,squash=.04))
for i,c in enumerate(RUN): JOBS[f'runner{i}']=('runner',dict(w=30,h=44,s=11.5,base=8,el=4,pitch=-.2,tint=c,n=8,swing=.9,sway=.08,squash=.04))
# The Puffball and the Tank hugger wear something from the world they are in.
def extras(world,to):
    to['puffball']=('mob',dict(w=46,h=58,s=12.5,base=7,el=8,of='puffball',world=world,n=8,swing=.9,sway=.1,squash=.07)); to['hugger']=('mob',dict(w=64,h=50,s=12.5,base=6,el=8,of='hugger',world=world,n=8,sway=.06,squash=.05))
extras('bridge',JOBS)
JOBS['healer']=('thing',dict(w=46,h=50,s=13,base=8,el=16,of='healer',n=8,sway=.04,squash=.06))   # King Cap's mushroom
for name,of,s_ in (('speaker','speaker',12.5),('battery','battery',12.5),('ice','iceBlock',12)): JOBS[name]=('thing',dict(w=46,h=50,s=s_,base=7,el=12,of=of,n=4,sway=.03,squash=.05 if name=='speaker' else .02))
for l in ('row','rack','bulk'): JOBS['rack_'+l]=('rack',dict(w=64,h=64,s=14,base=18,look=l))
for k,c,t in (('a','dome','#e0225f'),('b','dome','#7a3fe0'),('c','spike','#12b8b0'),('d','dome','#ff9a2e')):
  JOBS['shroom_'+k]=('shroom',dict(w=44,h=46,s=10.5,base=8,el=20,cap=c,tint=t,n=8)); JOBS['sprout_'+k]=('shroom',dict(w=28,h=30,s=6.2,base=5,el=18,cap=c,tint=t,n=8))
for l in ('row','rack','bulk'): JOBS[f'rack_{l}_3']=('rack',dict(w=54,h=56,s=11.6,base=16,look=l))   # for roads with three lanes
# Each boss needs one set of frames for every size he appears in: small and medium on the way, large at the end.
LIFT=[-.35,-.7,-1,-1.08, .85,1,1,.5]; CROUCH=[-.3,-.5,-.7,-.75, 1,1,.8,.3]
def boss(name,who,s,to=JOBS):
    n=16 if who=='queen' else 8
    o=dict(w=int(s*9.6),h=int(s*9),s=s,base=int(s*1.3),el=11,cut=-.05,id=who,n=n); to[name]=('boss',o); to[name+'_hit']=('boss',dict(o,n=8,freeze=0,lifts=LIFT,crouch=CROUCH))
for name,who,s in (('king_s','king',14),('king_m','king',16),('king_l','king',19.5),('jelly_l','jelly',19),('jelly_x','jelly',22.5)): boss(name,who,s)

# What only one world needs goes on a sheet of its own.
WORLDS={
 'desert':dict(walk=['#b02fd6','#d8246a','#7a3fe0'],run=['#12b8b0','#2f9e8f','#2a8de0'],bosses=(('cactus',11.5,13.2,15.5),('worm',0,0,16.5)),props=(('cactus',12,.02,8),('rock',12,0,1),('bones',11,0,1)),shrooms=(('a','dome','#e0225f'),('b','dome','#d8246a'),('c','dome','#7a3fe0'),('d','spike','#12b8b0'))),
 'snow':dict(walk=['#2a7de0','#7a3fe0','#b02fd6'],run=['#e0225f','#12b8b0','#d13bb0'],bosses=(('yeti',12,13.8,16.5),('queen',0,16,19)),props=(('pine',12,.025,8),('snowman',10,.03,8),('crystal',11,0,1),('icerock',12,0,1)),shrooms=(('a','snowy','#2a7de0'),('b','snowy','#7a3fe0'),('c','spike','#e0225f'),('d','snowy','#b02fd6'))),
 'neon':dict(walk=['#d86bff','#ff5fb8','#a07bff'],run=['#3df0e0','#5fdcff','#8dff6a'],bosses=(('dj',11.5,13.2,15.5),('mecha',0,0,16)),props=(),shrooms=(('a','dome','#ff5fb8'),('b','dome','#8f5bff'),('c','spike','#3df0e0'),('d','dome','#ffd23d'))),
}
SHEETS={}
for world,o in WORLDS.items():
    to=SHEETS[world]={}
    for i,c in enumerate(o['walk']): to[f'walker{i}']=('mob',dict(JOBS['walker0'][1],w=40,h=52,of='walkerIn',world=world,tint=c))
    for i,c in enumerate(o['run']): to[f'runner{i}']=('mob',dict(JOBS['runner0'][1],w=40,h=50,base=9,of='runnerIn',world=world,tint=c))
    to['toad']=('mob',dict(JOBS['toad'][1],w=76,h=84,of='toadstoolIn',world=world)); extras(world,to)
    for name,size,up in (('shield',.88,.72),('shield_big',1.4,1.05)): to[name]=('shield',dict(w=64,h=70,s=12.5,base=14,el=6,world=world,size=size,up=up))
    for who,*sizes in o['bosses']:
        for size,s in zip('sml',sizes):
            if s: boss(f'{who}_{size}',who,s,to)
    for id,s,sway,n in o['props']: to[id]=('prop',dict(w=60,h=66,s=s,base=10,el=18,id=id,n=n,sway=sway))
    for k,c,t in o['shrooms']: to['shroom_'+k]=('shroom',dict(w=44,h=48,s=10.5,base=8,el=20,cap=c,tint=t,n=8)); to['sprout_'+k]=('shroom',dict(w=28,h=32,s=6.2,base=5,el=18,cap=c,tint=t,n=8))

def render():
    from playwright.sync_api import sync_playwright
    out=pickle.load(open(CACHE,'rb')) if os.path.exists(CACHE) else {}
    every={**JOBS,**{f'{w}/{k}':v for w,jobs in SHEETS.items() for k,v in jobs.items()}}
    todo={k:v for k,v in every.items() if k not in out or out[k][0]!=v}
    if todo:
        with tempfile.TemporaryDirectory() as d:
            subprocess.run(['npx','--yes','esbuild',os.path.join(HERE,'sprites.ts'),'--bundle','--log-level=error','--outfile='+d+'/s.js'],check=True,shell=os.name=='nt')
            open(d+'/s.html','w').write('<!doctype html><script src="s.js"></script>')
            with sync_playwright() as p:
                b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); pg=b.new_page(); pg.on('pageerror',lambda e:print('ERR',e)); pg.goto('file://'+d+'/s.html')
                im=lambda u:np.array(Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA'))
                for k,(kind,o) in todo.items(): out[k]=(( kind,o),[(im(a),im(c)) for a,c in pg.evaluate('([k,o])=>make(k,o)',[kind,o])])
        pickle.dump(out,open(CACHE,'wb'))
    return {k:out[k][1] for k in every}

# ------------------------------------------------------------------ small things drawn by hand
INK='#1b1036'
def grid(rows,colors):
    a=np.zeros((len(rows),max(map(len,rows)),4),np.uint8)
    for y,r in enumerate(rows):
        for x,ch in enumerate(r):
            if ch in colors: a[y,x]=(*hx(colors[ch]),255)
    return a
K={'K':INK,'W':'#ffffff','O':'#ff7a1c','L':'#ffb066','D':'#c2481a','R':'#ff6a4a','Y':'#ffd23d','G':'#9dff3a','g':'#4fa81c','B':'#3df0c0','b':'#1ba98a'}
SKULL=['.KKKKK.','KWWWWWK','KWKWKWK','KWWWWWK','.KWKWK.','..KKK..']
ICONS={
 'helmet':grid(['..KKKKK..','.KOOWOOK.','KOOOWOOOK','KOLLWLOOK','KOOOWOODK','KDOOWODDK','.KDDDDDK.','..KKKKK..'],K),
 'skull':grid(SKULL,K),'skull_final':grid(SKULL,{**K,'W':'#ff8a7a'}),
 'pause':grid(['WW..WW']*7,K),
 'sound_on':grid(['....W..W.','...WW...W','WWWWW.W.W','WWWWW.W.W','WWWWW.W.W','...WW...W','....W..W.'],K),
 'sound_off':grid(['....W....','...WW....','WWWWW.W.W','WWWWW..W.','WWWWW.W.W','...WW....','....W....'],K),
 'back':grid(['...WW','..WW.','.WW..','WW...','.WW..','..WW.','...WW'],K),
 'damage':grid(['....KK....','...KWLK...','..KWYYLK..','..KYYYOK..','..KYYYOK..','..KYYYOK..','..KKKKKK..','..KWRRDK..','..KWRRDK..','..KKKKKK..'],K),
 'rate':grid(['KK..KK....','KBK.KBK...','KBBKKBBK..','KBBBKBBBK.','KBBBBBBBBK','KBBBbBBBbK','KBBbKBBbK.','KBbKKBbK..','KbK.KbK...','KK..KK....'],K),
 'medal':grid(['..KKK..','.KRRRK.','KRWRRWK','KRRWRRK','KKKKKKK','..KWK..','..KWK..','..KKK..'],{**K,'R':'#ff3d6e'}),
}

def font(name,file,size,chars):
    """Letters for the numbers on the road, white on nothing. The game colors them."""
    f=ImageFont.truetype(os.path.join(HERE,file),size); out={}
    for ch in chars:
        w=int(f.getlength(ch)); im=Image.new('1',(w+2,size+6)); d=ImageDraw.Draw(im); d.fontmode='1'; d.text((1,2),ch,1,font=f); m=np.array(im); a=np.zeros((*m.shape,4),np.uint8); a[m]=255; out[ch]=(a,w)
    return out

# ------------------------------------------------------------------ backgrounds
def deck():
    """The bridge from above: 195 wide, see-through outside the cables."""
    W,H,L,R=195,726,17,178; n=fbm(W,H,26,11); g=noise(W,H,65,240,12)
    a=steps(n*.75+g*.3,[hx(x) for x in ('#474b6b','#535a7b','#5f688a','#6b7697','#7985a3','#8894ae')],.55); c=C(W,H,a); r=np.random.default_rng(5)
    for y in range(30,H,66):
        c.px(L,y,'#343555',R-L,1); c.px(L,y+1,'#3d4060',R-L,1); c.px(L,y+2,'#96a2ba',R-L,1)
        for x in range(L+5,R,13): c.px(x,y-3,'#3d4060',2,2); c.px(x,y-3,'#a7b2c6')
    for _ in range(22):
        x,y=r.integers(L+8,R-8),r.integers(10,H-10); dx=r.choice([-1,1])
        for _ in range(r.integers(7,20)): c.px(x,y,'#383a5a'); c.px(x+1,y+1,'#8894ae'); x+=dx*(r.random()<.6); y+=r.random()<.75
    for _ in range(160): x,y=r.integers(L+2,R-3),r.integers(0,H); c.px(x,y,'#9aa6bd' if r.random()<.5 else '#454867')
    for _ in range(26):
        x=(L+r.integers(0,13)) if r.random()<.5 else (R-r.integers(0,13)); y=r.integers(5,H); cols=('#2f8f63','#45b573','#7fe08a') if r.random()<.55 else ('#5a2fa8','#7f49d8','#b98aff')
        for _ in range(r.integers(10,26)): disc(c,x+r.normal(0,4),y+r.normal(0,3),r.random()*2,cols[0 if r.random()<.5 else 1])
        for _ in range(4): c.px(x+r.normal(0,3),y+r.normal(0,2),cols[2])
    for _ in range(5):                                        # tire marks
        x,y=r.integers(L+14,R-24),r.integers(20,H-80)
        for i in range(r.integers(30,70)):
            for d in (0,9): X=int(x+d+math.sin(i/14)*3); c.a[y+i,X:X+2]=(c.a[y+i,X:X+2]*.78).astype(np.uint8)
    for x in (L+3,R-5): c.px(x,0,'#dfe5f2',2,H); [c.px(x+r.integers(0,2),r.integers(0,H),'#6b7697',1,2) for _ in range(120)]
    for x0 in (9,178):
        for y in range(H):
            b=('#ff6a3d','#ff9a5c','#c8412c') if (y//22)%2 else ('#eef1fa','#ffffff','#b4b9d6')
            c.px(x0,y,INK,8,1); c.px(x0+1,y,b[2],6,1); c.px(x0+1,y,b[1],2,1); c.px(x0+3,y,b[0],2,1)
        for y in range(8,H,44): c.frame(x0-2,y,12,11,'#8d93c0',INK,'#c6cbea','#5a5f92'); c.px(x0+3,y+4,'#fff2a0',2,2)
    out=np.zeros((H,W,4),np.uint8); out[...,:3]=c.a; out[:,7:188,3]=255
    for x in (4,188): out[:,x:x+3]=(*hx(INK),255); out[:,x+1]=(*hx('#ffc93d'),255); out[::6,x+1]=(*hx('#c8862a'),255)
    return out
def isle(w,h,seed):
    """A patch of sand in the sea."""
    Y,X=np.mgrid[0:h,0:w]; n=fbm(w,h,12,seed); d=1-np.hypot((X-w/2)/(w/2),(Y-h/2)/(h/2))+(n-.5)*.45; out=np.zeros((h,w,4),np.uint8)
    for lo,col in ((.12,'#dff8ff'),(.17,'#57bff2'),(.22,'#c98a4b'),(.27,'#e9b46a'),(.38,'#f7d48c')): out[d>lo]=(*hx(col),255)
    m=(d>.45)&(n>.5); out[m]=(*hx('#5fbf63'),255); m=(d>.45)&(n>.58); out[m]=(*hx('#3f9a56'),255); return out
def bubble(f):
    """Captain Jelly's bubble, seen from the front. It wobbles, and you can see who is inside."""
    W,H=46,46; Y,X=np.mgrid[0:H,0:W]; t=f/8*TAU; rx,ry=19+1.2*math.sin(t),19-1.2*math.sin(t); d=np.hypot((X-W/2+.5)/rx,(Y-H/2+.5)/ry); a=np.arctan2(Y-H/2,X-W/2); out=np.zeros((H,W,4),np.uint8)
    out[d<1]=(*hx('#7fd8ff'),56); out[(d<1)&(d>.8)]=(*hx('#a8ecff'),110); out[(d<1.05)&(d>.93)]=(*hx('#ffffff'),235)
    for lo,hi,c in ((-.4,.5,'#ff9ad0'),(.5,1.3,'#b98aff'),(1.3,2.2,'#3df0e0')): out[(d<1.05)&(d>.93)&(a>lo+.2*math.sin(t))&(a<hi+.2*math.sin(t))]=(*hx(c),235)
    out[(d>=1.05)&(d<1.11)]=(*hx(INK),255); out[(d>.66)&(d<.82)&(a>-2.6)&(a<-1.75)]=(*hx('#ffffff'),255); out[np.hypot(X-W/2-9,Y-H/2-9)<1.8]=(*hx('#ffffff'),230); return out
def spike():
    """What Prickles shoots, flying toward the squad."""
    return grid(['..KKK..','.KgggK.','KgGWGgK','KgGWGgK','KgGWGgK','KgGWgbK','.KGWgK.','.KGWgK.','.KGWgK.','.KGWgK.','..KWK..','..KWK..','..KWK..','...K...'],{**K,'g':'#3f9a56','G':'#8fe07a','W':'#fff3d0','b':'#2a6b4a'})
def mound(f):
    """The sand over Sand Maw while he digs."""
    W,H=84,34; Y,X=np.mgrid[0:H,0:W]; n=fbm(W,H,9,40+f); d=1-np.hypot((X-W/2)/(W/2-1),(Y-H+6)/(H-8))+(n-.5)*.35; out=np.zeros((H,W,4),np.uint8); d[H-5:]-=(np.arange(5)[:,None]+1)*.09
    for lo,c in ((.02,INK),(.08,'#7a4028'),(.2,'#a85c36'),(.34,'#d98f4e'),(.5,'#efb26a'),(.66,'#ffdfa2')): out[d+(X/W-.5)*-.12>lo]=(*hx(c),255)
    for k in range(5): x=int(W*(.2+.14*k)+math.sin(k*2.3+f*1.57)*3); y=int(H*.62-10*math.sin((k+.6)/5*PI)); out[y:y+2,x:x+5]=(*hx('#7a4028'),255)
    return out
def divider():
    """One piece of the low wall between lanes, and the lamp at its end."""
    c=C(9,22); c.px(1,0,INK,7,22); c.px(2,0,'#b4b9d6',5,22); c.px(2,0,'#ffffff',2,22); c.px(4,0,'#e3e7f5',2,22); c.px(2,0,'#ff6a3d',5,7); c.px(2,0,'#ff9a5c',2,7); c.px(6,0,'#c8412c',1,7); a=np.zeros((22,9,4),np.uint8); a[...,:3]=c.a; a[:,1:8,3]=255
    c=C(13,15); c.frame(0,0,13,15,'#8d93c0',INK,'#d6daf2','#5a5f92'); c.frame(3,3,7,7,'#ffd23d',INK,'#fff6a8','#ff8a2a'); b=np.zeros((15,13,4),np.uint8); b[...,:3]=c.a; b[...,3]=255; b[0,0]=b[0,-1]=b[-1,0]=b[-1,-1]=0
    return a,b
def logo():
    f=ImageFont.truetype(os.path.join(HERE,'lilita.ttf'),50); im=Image.new('1',(180,112)); d=ImageDraw.Draw(im); d.fontmode='1'
    for i,t in enumerate(('LAST','STAND')): w=d.textlength(t,font=f); d.text(((180-w)/2,4+i*40),t,1,font=f)
    M=np.array(im); ys,xs=np.where(M); out=np.zeros((112,180,4),np.uint8)
    def st(Y,X,col): k=(Y>=0)&(Y<112)&(X>=0)&(X<180); out[Y[k],X[k]]=(*hx(col),255) if isinstance(col,str) else np.concatenate([col[k],np.full((k.sum(),1),255)],1)
    for d in range(8):
        for dx in range(-2,3):
            for dy in range(-2,3): st(ys+dy+d,xs+dx,INK)
    for d in range(5,0,-1): st(ys+d,xs,'#8f2413' if d>2 else '#c8412c')
    row=np.where(ys<46,(ys-11)/32,(ys-51)/32); cols=np.array([hx(x) for x in ('#fffbe0','#fff0a0','#ffd84a','#ffb52e','#ff8f24','#ff6f1c')],np.uint8); st(ys,xs,cols[np.clip(row*6+BAY[ys%4,xs%4]-.5,0,5).astype(int)])
    up=~np.roll(M,1,0)[ys,xs]; st(ys[up],xs[up],'#ffffff'); dn=~np.roll(M,-1,0)[ys,xs]; st(ys[dn],xs[dn],'#e0520c')
    return out
TOP=200   # extra sky above, for tall screens
def sunset():
    """Title screen: sky, sun and the bridge. The game paints a moving sea over the still one."""
    W,H,HZ=900,TOP+470,TOP+190; yy,xx=np.mgrid[0:H,0:W]; M=W//2
    t=np.clip((yy[:HZ]-TOP*.55)/(HZ-TOP*.55),0,1); base=np.zeros((H,W,3),np.uint8); base[:HZ]=steps(t,[hx(s) for s in ('#20124f','#2b1a6e','#472286','#6d2c9c','#9a3aa6','#cc4f9c','#f0708a','#ff9a78','#ffc27a','#ffe3a0')],.9); c=C(W,H,base)
    s=TOP+150; c.glow(M,s,90,hx('#ffd08a'),.45); disc(c,M,s,36,'#ffd98a'); disc(c,M,s,33,'#fff0b8'); disc(c,M,s,27,'#fffbe6')
    towers=[M+67+k*135 for k in range(-4,4)]
    for x in range(W):
        k=(x-towers[0])//135; u=((x-towers[0])%135)/135; y=int(TOP+150-abs((u-.5)*2)**2*72); c.px(x,y,'#5a2a7a',1,2)
        if x%8==0: c.px(x,y,'#7a3a8a',1,HZ-y)
    for x in towers:
        c.px(x-5,TOP+70,'#5a2a7a',10,120); c.px(x-5,TOP+70,'#a04a8a',2,120); c.px(x+3,TOP+70,'#3a1c60',2,120)
        for y in range(78,190,22): c.px(x-5,TOP+y,'#3a1c60',10,3); c.px(x-3,TOP+y+8,'#ffc27a',2,3)
    c.px(0,HZ-3,'#3a1c60',W,5); c.px(0,HZ-3,'#a04a8a',W,1)
    j,i=np.mgrid[0:40,0:W]; v=fbm(W,40,14,9)*.55+np.clip(1-np.abs(i-M)/(20+j*.9),0,1)*.6; c.a[HZ+2:HZ+40]=steps(np.clip(v,0,1),[hx(x) for x in ('#3a1f78','#54288c','#7f3a9c','#c4559a','#ff9a80','#ffe7a8')],.6)[2:]   # a still sea, for the level list
    dy=TOP+226; n=fbm(W,H,22,6); c.a[dy:]=steps(np.clip(n[dy:]*.6+.3-(yy[dy:]-dy)/300,0,1),[hx(s) for s in ('#2a2350','#3b3266','#51457e','#6a5a92','#8a719f')],.6); c.px(0,dy,INK,W,2); c.px(0,dy+2,'#b488b0',W,1)
    for x in range(-10,W,26): k=(x//26)%2; c.px(x,dy-9,INK,26,11); c.px(x,dy-8,'#ff6a3d' if k else '#f3e9f4',26,8); c.px(x,dy-8,'#ffb08a' if k else '#ffffff',26,2); c.px(x,dy-2,'#b03a2c' if k else '#b79cc8',26,2)
    return c.a
def cloud(w,h,seed):
    q=np.random.default_rng(seed); m=np.zeros((h,w)); Y,X=np.mgrid[0:h,0:w]
    for _ in range(9): cx,r=q.uniform(h*.6,w-h*.6),q.uniform(h*.3,h*.58); m=np.maximum(m,1-np.hypot((X-cx)/1.25,(Y-(h-2-r*.55)))/r)
    Y,X=np.where(m>0); out=np.zeros((h,w,4),np.uint8); cols=np.array([hx(s) for s in ('#8f3aa0','#c95a9c','#ff9a90','#ffd0a8')]); li=np.clip((h-Y)/h*2.6+m[Y,X]*1.3+BAY[Y%4,X%4]*.6-.5,0,3).astype(int); out[Y,X,:3]=cols[li]; out[Y,X,3]=255; return out

# ------------------------------------------------------------------ packing
def pack(items,width=1024):
    """items: key -> list of (picture, origin x, origin y). Returns the sheet and where everything went."""
    flat=[]
    for k,fr in items.items():
        for i,(a,ox,oy) in enumerate(fr):
            ys,xs=np.where(a[...,3]>0); y0,y1,x0,x1=(ys.min(),ys.max()+1,xs.min(),xs.max()+1) if len(ys) else (0,1,0,1); flat.append((k,i,a[y0:y1,x0:x1],ox-x0,oy-y0))
    flat.sort(key=lambda t:-t[2].shape[0]); pos={k:[None]*len(v) for k,v in items.items()}; x=y=row=0; put=[]; seen={}
    for k,i,a,ox,oy in flat:
        key=(a.shape,a.tobytes())
        if key not in seen:
            h,w=a.shape[:2]
            if x+w>width: x=0; y+=row+1; row=0
            seen[key]=(x,y); put.append((a,x,y)); x+=w+1; row=max(row,h)
        X,Y=seen[key]; pos[k][i]=[int(v) for v in (X,Y,a.shape[1],a.shape[0],ox,oy)]
    sheet=np.zeros((y+row,width,4),np.uint8)
    for a,X,Y in put: sheet[Y:Y+a.shape[0],X:X+a.shape[1]]=a
    return sheet,pos
def save(a,name,colors=256):
    im=Image.fromarray(a); p=os.path.join(OUT,name); n=len(im.getcolors(1<<24))
    if a.shape[-1]==3 and n<=256: im=im.convert('P',palette=Image.ADAPTIVE,colors=n)
    im.save(p,optimize=True); print(name,im.size,n,'colors',os.path.getsize(p)//1024,'KB')

def finish(frames,o,name):
    eyes=5 if name[:4] in ('walk','runn') else 2
    pics=[pixelize(a,b,eyes=eyes,round=name in ('soldier','captive','joiner')) for a,b in frames]; return [(p,p.shape[1]//2,p.shape[0]-o['base']) for p in pics]
def main():
    os.makedirs(OUT,exist_ok=True); raw=render(); items={k:finish(raw[k],o,k) for k,(_,o) in JOBS.items()}
    for k in ('isle0','isle1','isle2'): i=int(k[-1]); a=isle((58,44,76)[i],(40,30,50)[i],20+i); items[k]=[(a,a.shape[1]//2,a.shape[0]//2)]
    a,b=divider(); items['divider']=[(a,4,0)]; items['lamp']=[(b,6,7)]
    for i,(w,h,s) in enumerate(((70,20,1),(54,15,2),(90,24,3),(40,12,4))): items[f'cloud{i}']=[(cloud(w,h,s),0,0)]
    items['spike']=[(spike(),3,13)]; items['mound']=[(mound(f),42,29) for f in range(4)]
    items['bubble']=[(bubble(f),23,42) for f in range(8)]
    items['logo']=[(logo(),90,0)]
    fonts={}
    letters='0123456789+-.,%KM!ABCDEFGHIJKLMNOPQRSTUVWXYZ '
    for name,file in (('big','press-start-2p.ttf'),('small','silkscreen.ttf')):
        fonts[name]={}
        for ch,(g,w) in font(name,file,8,letters).items(): items[f'{name}:{ch}']=[(g,1,0)]; fonts[name][ch]=w
    sheet,pos=pack(items); save(sheet,'atlas.png'); worlds={}
    for w,jobs in SHEETS.items():
        mine={k:finish(raw[f'{w}/{k}'],o,k) for k,(_,o) in jobs.items()}; mine['divider']=[(scenes.wall(w),4,0)]
        if w=='neon':
            for i,(a,b) in enumerate(((52,44),(40,58),(64,38))): mine[f'roof{i}']=[(scenes.roof(a,b,i+1),a//2,b)]
        sheet,worlds[w]=pack(mine); save(sheet,f'atlas-{w}.png')
    json.dump({'frames':pos,'worlds':worlds,'fonts':fonts},open(os.path.join(OUT,'atlas.json'),'w'),separators=(',',':'))
    save(deck(),'deck.png'); save(sunset(),'sunset.png')
    save(scenes.dirt_road(),'road-desert.png'); save(scenes.snow_road(),'road-snow.png'); save(scenes.glass_road(),'road-neon.png')
    save(scenes.sand_tile(),'ground-desert.png'); save(scenes.snow_tile(),'ground-snow.png')
    save(scenes.city_tile(70,1,['#3b2a8a','#4a2f9e','#2f3aa0','#5a2a8a'],(6,18),1),'city-far.png'); save(scenes.city_tile(34,2,['#ff3d9a','#3df0e0','#ffd23d','#8f5bff'],(4,11),.85),'city-near.png')
    save(scenes.mesa_scene(),'scene-desert.png'); save(scenes.snow_scene(),'scene-snow.png'); save(scenes.city_scene(),'scene-neon.png')
    for k,a in ICONS.items(): save(a,f'icon-{k}.png')
    save(np.concatenate([items['coin'][i][0] for i in range(8)],1),'icon-coin.png')
if __name__=='__main__': main()
