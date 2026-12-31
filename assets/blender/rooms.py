# The six rooms, rendered as 360 degree pictures from above the table, plus depth.
# blender -b --factory-startup -P rooms.py -- <room> <outdir> <materials dir> <width> <samples> [preview]
import bpy,math,random,sys,os,json
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:]; ROOM,OUT,MAT,WID,SPP=A[0],A[1],A[2],int(A[3]),int(A[4]); PREV=len(A)>5
random.seed(11); bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; col=S.collection
def lin(h):
    h=h.lstrip('#'); v=[int(h[i:i+2],16)/255 for i in(0,2,4)]; return tuple([x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in v]+[1])
class M:
    def __init__(s,n,**k):
        s.m=bpy.data.materials.new(n); s.m.use_nodes=True; s.t=s.m.node_tree; s.b=next(x for x in s.t.nodes if x.type=='BSDF_PRINCIPLED')
        for a,v in k.items(): s.b.inputs[a.replace('_',' ')].default_value=v
    def n(s,t): return s.t.nodes.new('ShaderNode'+t)
    def l(s,a,b): s.t.links.new(a,b)
def simple(n,c,**k): return M(n,Base_Color=lin(c),**k).m
BAKE='bake' in A; LOD=.55 if BAKE else 1 # the real-time rooms use fewer sides on round things
def emit(n,c,s): return M(n,Base_Color=(0,0,0,1),Emission_Color=lin(c),Emission_Strength=s).m
def pbr(name,scale,tint=None,mix=1,rough=1.0,bump=1.0,sat=1,val=1,rot=0):
    """A scanned material, box-mapped in world space."""
    m=M(name+str(random.random())); m.m['info']=json.dumps(dict(tex=name,scale=scale,tint=lin(tint)[:3] if tint else [1,1,1],mix=mix,rough=rough,bump=bump,sat=sat,val=val,rot=rot)); d=f'{MAT}/{name}'; pre=next(f for f in os.listdir(d) if f.endswith('_Color.jpg'))[:-10]
    c=m.n('TexCoord'); mp=m.n('Mapping'); mp.inputs['Scale'].default_value=(1/scale,)*3; mp.inputs['Rotation'].default_value=(0,0,rot); m.l(c.outputs['Object'],mp.inputs[0])
    def img(k,cs):
        t=m.n('TexImage'); t.image=bpy.data.images.load(f'{d}/{pre}_{k}.jpg',check_existing=True); t.image.colorspace_settings.name=cs; t.projection='BOX'; t.projection_blend=.12; m.l(mp.outputs[0],t.inputs[0]); return t.outputs[0]
    h=m.n('HueSaturation'); h.inputs['Saturation'].default_value=sat; h.inputs['Value'].default_value=val; m.l(img('Color','sRGB'),h.inputs['Color']); o=h.outputs[0]
    if tint: x=m.n('Mix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=mix; m.l(o,x.inputs[6]); x.inputs[7].default_value=lin(tint); o=x.outputs[2]
    m.l(o,m.b.inputs['Base Color']); r=m.n('Math'); r.operation='MULTIPLY'; r.inputs[1].default_value=rough; m.l(img('Roughness','Non-Color'),r.inputs[0]); m.l(r.outputs[0],m.b.inputs['Roughness'])
    nm=m.n('NormalMap'); nm.inputs['Strength'].default_value=bump; m.l(img('NormalGL','Non-Color'),nm.inputs['Color']); m.l(nm.outputs[0],m.b.inputs['Normal']); return m.m
def ob(me,mat,loc=(0,0,0),rot=(0,0,0),smooth=False):
    o=bpy.data.objects.new('o',me); col.objects.link(o); o.location=loc; o.rotation_euler=rot
    if mat: me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth=True
    return o
def mesh(v,f): m=bpy.data.meshes.new('m'); m.from_pydata(v,[],f); m.update(); return m
def box(c,s,mat,bev=0,rot=(0,0,0)):
    x,y,z=[q/2 for q in s]; v=[(a*x,b*y,e*z) for a in(-1,1) for b in(-1,1) for e in(-1,1)]
    o=ob(mesh(v,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]),mat,c,rot)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=min(bev,min(s)*.45); b.segments=1 if BAKE else 4; [setattr(p,'use_smooth',True) for p in o.data.polygons]
    return o
def lathe(p,mat,loc=(0,0,0),rot=(0,0,0),n=48,smooth=True):
    v=[];f=[]; n=max(7,int(n*LOD))
    for r,z in p:
        for i in range(n): a=2*math.pi*i/n; v.append((r*math.cos(a),r*math.sin(a),z))
    for j in range(len(p)-1):
        for i in range(n): k=(i+1)%n; f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    return ob(mesh(v,f),mat,loc,rot,smooth)
def cyl(r,h,mat,loc,rot=(0,0,0),n=32): return lathe([(1e-4,-h/2),(r,-h/2),(r,h/2),(1e-4,h/2)],mat,loc,rot,n,False)
def tube(pts,r,mat,cyc=False):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=1 if BAKE else 3; s=cu.splines.new('POLY'); s.points.add(len(pts)-1); s.use_cyclic_u=cyc
    for i,p in enumerate(pts): s.points[i].co=(*p,1)
    cu.materials.append(mat); o=bpy.data.objects.new('c',cu); col.objects.link(o); return o
FONT=bpy.data.fonts.load('C:/Windows/Fonts/impact.ttf') if os.path.exists('C:/Windows/Fonts/impact.ttf') else None
def text(s,size,loc,rot,mat,ex=.004,bev=0):
    c=bpy.data.curves.new('t','FONT'); c.body=s; c.size=size; c.align_x='CENTER'; c.align_y='CENTER'; c.extrude=ex; c.bevel_depth=0 if BAKE else bev; c.resolution_u=2 if BAKE else 12; c.font=FONT or c.font; c.materials.append(mat); o=bpy.data.objects.new('t',c); col.objects.link(o); o.location=loc; o.rotation_euler=rot; return o
def area(loc,to,e,c,size,sy=None,spread=180):
    l=bpy.data.lights.new('a','AREA'); l.energy=e; l.color=lin(c)[:3]; l.size=size; l.spread=math.radians(spread)
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=bpy.data.objects.new('a',l); col.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; return o
def point(loc,e,c,r=.05): l=bpy.data.lights.new('p','POINT'); l.energy=e; l.color=lin(c)[:3]; l.shadow_soft_size=r; o=bpy.data.objects.new('p',l); col.objects.link(o); o.location=loc; return o
def spot(loc,to,e,c,ang,blend=.4): l=bpy.data.lights.new('s','SPOT'); l.energy=e; l.color=lin(c)[:3]; l.spot_size=math.radians(ang); l.spot_blend=blend; l.shadow_soft_size=.08; o=bpy.data.objects.new('s',l); col.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
H=math.pi/2
IRON=simple('iron','#262422',Metallic=1,Roughness=.42); BRASS=simple('brass','#c79a4b',Metallic=1,Roughness=.25); COP=simple('cop','#c9784a',Metallic=1,Roughness=.28); BLK=simple('blk','#0b0a0a',Roughness=.55); WHT=simple('wht','#e9e4d8',Roughness=.6); GLASS=M('gl',Base_Color=lin('#ffffff'),Roughness=.03,Transmission_Weight=1).m
WARM=emit('warm','#ffb566',22); CAND=emit('cand','#ffa94a',14)
W66=lambda s=.9,**k: pbr('Wood066',s,**k); W67=lambda s=.9,**k: pbr('Wood067',s,**k)
def shell(x0,x1,y0,y1,h,wall,floor,ceil,walls='nesw'):
    box(((x0+x1)/2,(y0+y1)/2,-.05),(x1-x0,y1-y0,.1),floor)
    if ceil: box(((x0+x1)/2,(y0+y1)/2,h+.05),(x1-x0,y1-y0,.1),ceil)
    if 'n' in walls: box(((x0+x1)/2,y1+.1,h/2),(x1-x0+.4,.2,h),wall)
    if 's' in walls: box(((x0+x1)/2,y0-.1,h/2),(x1-x0+.4,.2,h),wall)
    if 'e' in walls: box((x1+.1,(y0+y1)/2,h/2),(.2,y1-y0+.4,h),wall)
    if 'w' in walls: box((x0-.1,(y0+y1)/2,h/2),(.2,y1-y0+.4,h),wall)
def skirting(x0,x1,y0,y1,mat,h=.14,z=.07):
    for y in(y0+.012,y1-.012): box(((x0+x1)/2,y,z),(x1-x0,.025,h),mat,.004)
    for x in(x0+.012,x1-.012): box((x,(y0+y1)/2,z),(.025,y1-y0,h),mat,.004)
def pooltable(x,y,cl,rot=0,L=2.54,W=1.27,wood=None,lamps=None):
    w=wood or W67(.7); c=math.cos(rot); s=math.sin(rot); P=lambda a,b,z:(x+a*c-b*s,y+a*s+b*c,z)
    box(P(0,0,.755),(L,W,.03),cl,0,(0,0,rot))
    for q in(-1,1):
        box(P(0,q*(W/2+.08),.75),(L+.34,.16,.1),w,.012,(0,0,rot)); box(P(q*(L/2+.08),0,.75),(.16,W+.02,.1),w,.012,(0,0,rot)); box(P(0,q*(W/2+.012),.775),(L-.1,.05,.035),cl,.008,(0,0,rot)); box(P(q*(L/2+.012),0,.775),(.05,W-.1,.035),cl,.008,(0,0,rot))
    box(P(0,0,.58),(L+.1,W+.1,.26),w,.02,(0,0,rot))
    for a in(-1,0,1):
        for b in(-1,1): cyl(.055,.03,BLK,P(a*L/2,b*W/2,.795))
    for a in(-1,1):
        for b in(-1,1): lathe([(1e-4,0),(.08,0),(.08,.05),(.05,.08),(.06,.22),(.08,.34),(.085,.5)],w,P(a*(L/2-.2),b*(W/2-.15),0),n=32)
    for i in range(6): lathe([(.0286*math.sin(math.pi*k/12)+1e-5,-.0286*math.cos(math.pi*k/12)) for k in range(13)],simple('b',random.choice(['#c1241c','#e8b21c','#1b3f9a','#efe6d2','#0c5f38','#d9621a','#111113']),Roughness=.1),P(random.uniform(-L/2.4,L/2.4),random.uniform(-W/2.6,W/2.6),.80),n=24)
def shade(x,y,z,mat,inner,e,r=.19,rod=1.6,c='#ffcf94'):
    pr=[(.03,.2),(.035,.17),(.06,.15),(.12,.09),(r,0)]; lathe(pr,mat,(x,y,z)); lathe([(a-.004,h-.004) for a,h in pr],inner,(x,y,z)); lathe([(1e-4,-.045),(.03,-.035),(.043,0),(.03,.035),(1e-4,.045)],emit('bulb','#ffd9a0',26),(x,y,z+.07)); cyl(.005,rod,IRON,(x,y,z+.2+rod/2)); area((x,y,z+.01),(x,y,0),e,c,.28,spread=150)
def bulb(x,y,z,e=8,drop=.4,c='#ff9f52'):
    lathe([(1e-4,-.06),(.035,-.045),(.05,0),(.035,.05),(1e-4,.065)],WARM,(x,y,z)); cyl(.02,.04,BRASS,(x,y,z+.08)); cyl(.004,drop,BLK,(x,y,z+.09+drop/2)); point((x,y,z),e,c)
def stool(x,y,seat,h=.76):
    cyl(.17,.06,seat,(x,y,h)); cyl(.175,.02,BRASS,(x,y,h-.035)); cyl(.022,h-.05,IRON,(x,y,h/2)); cyl(.19,.025,IRON,(x,y,.013)); tube([(x+.15*math.cos(a*.262),y+.15*math.sin(a*.262),.28) for a in range(24)],.009,BRASS,True)
def bottles(x0,x1,y,z,n,ax='x'):
    for i in range(n):
        p=x0+(x1-x0)*(i+.5)/n+random.uniform(-.012,.012); c=random.choice(['#5a2408','#1d4a22','#8a4a10','#dfe6e0','#3a1206','#a8641c','#102a3c','#7a1414']); h=random.uniform(.24,.31); r=random.uniform(.034,.042); g=M('bt',Base_Color=lin(c),Roughness=.08,Transmission_Weight=.55,Coat_Weight=.5).m
        loc=(p,y,z) if ax=='x' else (y,p,z); lathe([(1e-4,0),(r,0),(r,h*.58),(r*.8,h*.68),(.013,h*.78),(.013,h*.97),(.016,h*.97),(.016,h),(1e-4,h)],g,loc,n=20)
        if random.random()<.6: lathe([(r+.001,h*.18),(r+.001,h*.46)],simple('lb',random.choice(['#e9dfc4','#b8241c','#1a1a1a','#d8a63a']),Roughness=.7),loc,n=20)
def bar(x0,x1,y,face,wood,top,back=True,n=26,glow='#ffb066'):
    """A bar along y. face is -1 when customers sit on the low-y side."""
    L=x1-x0; cx=(x0+x1)/2; f=face; box((cx,y,.53),(L,.5,1.06),wood,.01); box((cx,y+f*.06,1.09),(L+.12,.68,.06),top,.02)
    for i in range(int(L/.62)): box((x0+.31+i*.62,y+f*.255,.55),(.5,.03,.78),wood,.015)
    tube([(x0,y+f*.36,.18),(x1,y+f*.36,.18)],.022,BRASS)
    if back:
        yb=y-f*1.15; box((cx,yb,.5),(L,.4,1.0),wood,.01); box((cx,yb,1.02),(L+.05,.46,.05),top,.01)
        for z in(1.36,1.74,2.12): box((cx,yb-f*.05,z),(L,.28,.03),wood,.004); bottles(x0+.1,x1-.1,yb-f*.03,z+.016,int(n*L/3)); area((cx,yb+f*.1,z+.36),(cx,yb-f*.4,z+.1),2.2*L,glow,L*.95,.04)
        for x in(x0,cx,x1): box((x,yb-f*.05,1.7),(.07,.32,1.4),wood,.008)
        box((cx,yb-f*.05,2.46),(L+.2,.4,.1),wood,.02); bottles(x0+.2,x1-.2,yb,1.05,int(n*L/5))
def booth(x,y,rot,lea,wood,w=1.7):
    c=math.cos(rot);s=math.sin(rot);P=lambda a,b,z:(x+a*c-b*s,y+a*s+b*c,z); R=(0,0,rot)
    box(P(0,0,.22),(w,.55,.44),wood,.01,R); box(P(0,-.01,.49),(w-.02,.56,.13),lea,.05,R)
    k=int(w/.21)
    for i in range(k): box(P(-w/2+.105+i*(w-.0)/k+.0,.27,.86),(w/k*.97,.16,.72),lea,.055,R)
    box(P(0,.34,1.24),(w,.1,.06),wood,.015,R)
def rtable(x,y,wood,candle=True):
    cyl(.36,.04,wood,(x,y,.74)); cyl(.035,.7,IRON,(x,y,.37)); cyl(.24,.03,IRON,(x,y,.015))
    if candle: lathe([(.034,0),(.036,.07)],GLASS,(x+.05,y,.762),n=24); cyl(.02,.05,CAND,(x+.05,y,.79)); point((x+.05,y,.86),2.2,'#ff9a3c',.02)
    for q in range(2): a=random.uniform(0,6); lathe([(1e-4,0),(.03,.002),(.036,.13),(.033,.13),(.028,.006)],GLASS,(x+.2*math.cos(a),y+.2*math.sin(a),.762),n=20)
def frame(x,y,z,w,h,rot,art,fr):
    c=math.cos(rot);s=math.sin(rot);P=lambda a,b:(x-b*s*1,y+b*c,z); R=(0,0,rot); box((x,y,z),(w+.08,.03,h+.08),fr,.008,R); box((x+.017*s,y-.017*c,z),(w,.01,h),art,0,R)
def art(cols):
    m=M('art',Roughness=.5); v=m.n('TexVoronoi'); v.inputs['Scale'].default_value=random.uniform(2,5); r=m.n('ValToRGB'); r.color_ramp.interpolation='CONSTANT'; e=r.color_ramp.elements
    while len(e)<len(cols): e.new(.5)
    for i,c in enumerate(cols): e[i].position=i/len(cols); e[i].color=lin(c)
    m.l(v.outputs['Distance'],r.inputs[0]); m.l(r.outputs[0],m.b.inputs['Base Color']); return m.m
def cuerack(x,y,rot,wood):
    c=math.cos(rot);s=math.sin(rot);P=lambda a,b,z:(x+a*c-b*s,y+a*s+b*c,z); R=(0,0,rot); box(P(0,0,1.62),(.8,.05,.12),wood,.01,R); box(P(0,-.03,.62),(.8,.12,.06),wood,.01,R); mp=simple('mp','#d8b27a',Roughness=.3)
    for i in range(6): q=P(-.32+i*.128,-.04,0); lathe([(.0145,.64),(.0135,1.0),(.0105,1.38),(.0066,2.09)],mp,q,n=16); lathe([(.0148,.64),(.0142,.95)],simple('bt',random.choice(['#1a1210','#3d140c','#101a2a']),Roughness=.3),q,n=16)
def plant(x,y,pot,h=1.2):
    lathe([(1e-4,0),(.16,0),(.21,.36),(.19,.36),(.17,.3),(1e-4,.3)],pot,(x,y,0)); g=simple('leaf','#23451f',Roughness=.45); random.seed(int(x*100+y*10))
    for i in range(26):
        a=random.uniform(0,6.28);t=random.uniform(.25,.75);L=random.uniform(.5,1)*h*.75;b=Vector((x,y,.34));pts=[]
        for k in range(7): q=k/6; pts.append(b+Vector((math.cos(a)*t*L*q*q**.3,math.sin(a)*t*L*q*q**.3,L*q*(1-.35*t*q))))
        v=[];sd=Vector((-math.sin(a),math.cos(a),0))
        for k,p in enumerate(pts): w=.045*math.sin(math.pi*min(1,.12+k/6*.88)); v+=[tuple(p-sd*w),tuple(p+sd*w)]
        ob(mesh(v,[(2*k,2*k+1,2*k+3,2*k+2) for k in range(6)]),g,smooth=True)
def neon(pts,c,e=18,r=.008,cyc=False): return tube(pts,r,emit('n',c,e),cyc)
def sofa(x,y,rot,mat,w=2.1):
    c=math.cos(rot);s=math.sin(rot);P=lambda a,b,z:(x+a*c-b*s,y+a*s+b*c,z); R=(0,0,rot); box(P(0,0,.2),(w,.85,.24),mat,.05,R); n=int(w/.68)
    for i in range(n): box(P(-w/2+.12+(w-.24)*(i+.5)/n,-.05,.4),((w-.24)/n*.98,.7,.2),mat,.07,R); box(P(-w/2+.12+(w-.24)*(i+.5)/n,.3,.66),((w-.24)/n*.98,.22,.46),mat,.09,(0,0,rot))
    for q in(-1,1): box(P(q*(w/2-.02),0,.38),(.2,.85,.5),mat,.08,R)
def armchair(x,y,rot,mat): sofa(x,y,rot,mat,.95)
def beams(xs,y0,y1,z,mat):
    for x in xs: box((x,(y0+y1)/2,z),(.2,y1-y0,.26),mat,.012)
# The live table is drawn by the game. Here it only casts its shadow and catches light.
def proxy(cloth='#0b5078',e=17,c='#ffcf94',z=1.68):
    before=set(col.objects); box((0,0,.72),(2.9,1.62,.16),simple('px','#2a130a',Roughness=.4),.01); box((0,0,.803),(2.5,1.23,.004),simple('cl',cloth,Roughness=.9)); box((0,0,.52),(2.6,1.35,.26),simple('px','#2a130a',Roughness=.4))
    for a in(-1,1):
        for b in(-1,1): cyl(.08,.45,simple('px','#2a130a'),(a*1.05,b*.47,.22))
    for o in set(col.objects)-before: o.visible_camera=False
    for x in(-.82,0,.82): area((x,0,z),(x,0,0),e,c,.3,spread=140)
def barrel(x,y,z,rot,wd,hd):
    R=.26;ln=.86;c=math.cos(rot);s=math.sin(rot);rx=(H,0,rot); lathe([(R+.055*(1-(2*i/12-1)**2),-ln/2+ln*i/12) for i in range(13)],wd,(x,y,z),rx,40,False)
    for t in(.03,.16,.32,.68,.84,.97): r=R+.055*(1-(2*t-1)**2)+.003; q=(t-.5)*ln; lathe([(r,-.018),(r+.003,-.016),(r+.003,.016),(r,.018)],IRON,(x-s*q*-1*-1,y+c*q,z),rx,40)
    cyl(R+.004,.01,hd,(x+s*(ln/2-.035),y-c*(ln/2-.035),z),rx,48); cyl(R+.004,.01,hd,(x-s*(ln/2-.035),y+c*(ln/2-.035),z),rx,48)
def rick(cx,cy,rot,n,tiers,labs=True):
    wd=pbr('WoodFloor043',.8,tint='#b98a62',rot=H,val=.9); hd=pbr('WoodFloor040',.55,tint='#d9a878',val=.8); bm=W67(1.2,val=.7); c=math.cos(rot);s=math.sin(rot);P=lambda a,b,z:(cx+a*c-b*s,cy+a*s+b*c,z); st=.7; R=(0,0,rot)
    for t in range(tiers):
        zb=.13+t*.74
        for b in(-.3,.3): box(P(0,b,zb-.06),(n*st+.2,.12,.11),bm,.008,R)
        for i in range(n):
            a=(i-(n-1)/2)*st; barrel(*P(a,0,zb+.32),rot,wd,hd)
            if labs and random.random()<.55: text(random.choice(['LOT %02d'%random.randint(2,98),'OAK','No. %d'%random.randint(2,60),'9 FT','XV']),.11,P(a,-.405,zb+.34),(H,0,rot),BLK,.0006)
    for i in range(n//2+1):
        for b in(-.36,.36): box(P(-n*st/2+i*(n*st/(n//2)),b,tiers*.37+.1),(.12,.11,tiers*.74+.25),bm,.01,R)
EXPO=.55
def rackhouse():
    stone=pbr('Bricks100',1.9,tint='#b9a894',sat=.45,val=.62); fl=pbr('Planks037A',1.7,val=.62,rough=.75); dk=W67(1.4,val=.55)
    shell(-6.2,6.4,-4.6,4.9,3.7,stone,fl,dk); beams([-5,-3,-1,1,3,5],-4.6,4.9,3.5,W67(1.2,val=.65)); box((0,.1,3.28),(12.6,.24,.24),W67(1.2,val=.6),.012)
    rick(-1.9,4.15,0,7,3); rick(-5.4,.4,H,7,3); rick(4.7,4.2,0,3,3)
    bar(-3.4,2.6,-3.0,1,W66(.8,val=.75),simple('ct','#b9683c',Metallic=1,Roughness=.3))
    for i in range(6): stool(-2.9+i*1.05,-2.15,pbr('Leather030',.5))
    pooltable(4.35,.6,simple('gc','#0e5a32',Roughness=.95),H); 
    for d in(-.7,0,.7): shade(4.35,.6+d,1.72,COP,WHT,9)
    for x,y in[(-4.3,3.0),(-2.6,3.05),(-.9,3.0),(.8,3.05),(-4.3,1.4),(-4.3,-.6),(-4.3,-2.4),(3.4,3.0),(5.6,3.1)]: bulb(x,y,2.62,11,.75)
    # copper still in the corner
    lathe([(1e-4,.35),(.5,.4),(.62,.7),(.6,1.05),(.42,1.35),(.16,1.6),(.12,2.1),(.16,2.2),(.1,2.35),(1e-4,2.38)],COP,(5.5,-3.7,0),n=64); lathe([(.55,0),(.55,.4)],pbr('Bricks097',1.0,val=.6),(5.5,-3.7,0)); tube([(5.5,-3.7,2.3),(5.0,-3.7,2.5),(4.4,-3.7,2.2),(4.1,-3.75,1.2)],.05,COP); area((4.2,-2.4,2.6),(5.5,-3.7,1.2),22,'#ffb36b',.5)
    text('RACKHOUSE',.36,(-.4,-4.48,2.95),(H,0,math.pi),COP,.02,.004); area((-.4,-3.7,3.3),(-.4,-4.6,2.9),16,'#ffc78a',2.6,.1)
    rtable(3.2,-1.7,W66(.6)); cuerack(6.35,-1.8,-H,W66(.6)); area((5,-1.8,2.6),(6.3,-1.8,1.4),10,'#ffbf80',.6); proxy(); area((0,0,3.3),(0,0,0),22,'#ffbd84',7)
def cornerbar():
    br=pbr('Bricks097',1.6,val=.62); fl=pbr('WoodFloor043',1.6,val=.6,rough=.7); shell(-5.6,5.6,-4.3,4.3,3.3,br,fl,simple('cl','#1a1413',Roughness=.8)); lea=pbr('Leather037',.55,val=.8); wd=W67(.8)
    box((0,4.27,.55),(11.2,.05,1.1),wd,.01); box((-5.57,0,.55),(.05,8.6,1.1),wd,.01)
    for x in(-4.2,-2.2,-.2,1.8): booth(x,3.85,0,lea,wd,1.85)
    for x in(-3.2,-1.2,.8): rtable(x,2.95,wd)
    bar(-3.2,2.4,-2.75,1,wd,W66(.8,rough=.5),glow='#ff9a55')
    for i in range(6): stool(-2.8+i*.98,-1.9,lea)
    # neon
    a=lambda cx,cz,r,n=40:[(cx+r*math.cos(k*2*math.pi/n),4.24,cz+r*math.sin(k*2*math.pi/n)) for k in range(n)]
    neon(a(3.9,2.2,.42),'#ff4a3a',22,.012,True); neon(a(3.9,2.33,.12,24),'#8fe3ff',26,.01,True); neon(a(3.9,2.06,.15,24),'#8fe3ff',26,.01,True); point((3.9,3.7,2.2),16,'#ff5a48',.3)
    text('OPEN LATE',.34,(-2.2,4.22,2.5),(H,0,0),emit('ne','#ffb43c',12),.004); point((-2.2,3.6,2.5),20,'#ffa030',.4)
    text('POOL',.42,(-5.47,1.4,2.45),(H,0,H),emit('nb','#3cc8ff',13),.004); point((-4.8,1.4,2.45),20,'#3cb4ff',.4)
    # street window
    box((5.58,.9,1.75),(.06,2.6,1.5),simple('ng','#0a1626',Emission_Color=lin('#17375e'),Emission_Strength=1.6,Roughness=.05)); 
    for y in(-.4,.9,2.2): box((5.52,y,1.75),(.1,.07,1.6),wd,.01)
    for z in(.98,2.52): box((5.52,.9,z),(.12,2.7,.08),wd,.01)
    for i in range(26): p=(5.545,random.uniform(-.3,2.1),random.uniform(1.1,2.4)); cyl(random.uniform(.012,.05),.004,emit('bk',random.choice(['#ffb45a','#ff5a3a','#6ab4ff','#ffe0a0']),random.uniform(2,7)),p,(0,H,0),16)
    area((5.3,.9,1.8),(3,.9,1),26,'#4a86d8',2.2,1.3)
    # jukebox
    x,y=5.0,-1.6; box((x,y,.6),(.55,.9,1.2),W66(.6),.05); arc=lambda r:[(x-.29,y-r*math.cos(k*math.pi/24),1.0+r*math.sin(k*math.pi/24)) for k in range(25)]
    for r,c in((.44,'#ff7a2a'),(.38,'#ffd23c'),(.32,'#ff3c78')): neon([(x-.29,y-r,.2)]+arc(r)+[(x-.29,y+r,.2)],c,11,.018)
    lathe([(.42,-.25),(.42,.25)],W66(.6),(x,y,1.0),(0,H,0)); box((x-.285,y,.95),(.01,.5,.34),emit('jb','#ffd9a0',2.2)); box((x-.285,y,.45),(.012,.55,.42),BRASS); point((x-.7,y,1),16,'#ff9040',.2)
    cyl(.24,.04,BLK,(5.56,-3.2,1.75),(0,H,0)); cyl(.2,.045,simple('db','#c9b98c',Roughness=.8),(5.555,-3.2,1.75),(0,H,0)); 
    for r in(.2,.13,.06): tube([(5.53,-3.2+r*math.cos(k*.2618),1.75+r*math.sin(k*.2618)) for k in range(24)],.003,simple('dr','#b0241c'),True)
    area((4.6,-3.2,2.7),(5.6,-3.2,1.7),7,'#ffd0a0',.3)
    for x in(-4,-1.4,1.2): bulb(x,3.0,2.35,9,.8)
    for x in(-2.5,-.4,1.7): shade(x,-2.6,2.05,simple('gs','#0d3b2a',Roughness=.25,Coat_Weight=.8),WHT,6,.15,1)
    cuerack(-5.52,-1.5,H,W66(.6)); area((-4.4,-1.5,2.6),(-5.6,-1.5,1.4),9,'#ffc890',.5); 
    for y,c in((-2.7,['#c8a040','#20303c','#7a2418']),(3.0,['#1f3a30','#d8c08a','#8c2a1c'])): frame(-5.53,y,1.85,.6,.8,H,art(c),BLK)
    plant(4.9,3.7,simple('pt','#8c3b24',Roughness=.8)); proxy('#0b5078',16); area((0,0,3.1),(0,0,0),12,'#ff9a68',6)
def basement():
    wl=pbr('Bricks066',2.0,tint='#d9cdb8',val=.9,rough=1.1); pn=pbr('PaintedPlaster017',2.2,tint='#5d7265'); fl=pbr('Carpet012',.9,tint='#8a7a72',val=.75,sat=.5); wd=pbr('WoodFloor040',1.2,val=.8)
    shell(-4.6,4.6,-3.6,3.6,2.65,wl,fl,simple('cg','#d6cfc2',Roughness=.9)); box((0,3.57,1.32),(9.2,.05,2.64),pn); skirting(-4.6,4.6,-3.6,3.55,WHT)
    beams([-3.4,-1.7,0,1.7,3.4],-3.6,3.6,2.58,pbr('WoodFloor040',1.4,val=.6)); tube([(-4.6,-2.9,2.45),(4.6,-2.9,2.45)],.05,COP); tube([(-4.6,-3.1,2.45),(4.6,-3.1,2.45)],.03,WHT)
    sofa(-1.2,3.0,0,pbr('Leather030',.6,val=1.1),2.6); armchair(2.2,2.8,-.5,simple('ac','#7a3b22',Roughness=.9)); box((-.9,1.9,.2),(1.1,.55,.05),wd,.01); 
    for a in(-.5,.5):
        for b in(-.2,.2): box((-.9+a,1.9+b,.09),(.05,.05,.18),IRON)
    for i in range(3): box((-1.9+i*.55,2.85,.62),(.42,.14,.42),simple('cu',['#c8622a','#e2c27a','#27495a'][i],Roughness=.95),.07,(.25,0,.1*i))
    # string lights
    for y in(-3.5,3.5):
        pts=[(-4.5+9*k/60,y,2.42-.16*abs(math.sin(k*math.pi/12))) for k in range(61)]; tube(pts,.004,BLK)
        for k in range(1,60,3): lathe([(1e-4,-.03),(.017,-.012),(.018,.008),(1e-4,.02)],emit('fl','#ffc070',16),(pts[k][0],pts[k][1]*.995,pts[k][2]-.03),n=12)
        area((0,y*.93,2.3),(0,y*.2,0),20,'#ffb868',8.5,.1)
    # telly, shelves, fridge, stairs
    box((4.52,1.0,1.45),(.06,1.5,.88),BLK,.01); box((4.485,1.0,1.45),(.01,1.42,.8),emit('tv','#3f78b0',1.6)); area((4.3,1.0,1.45),(2,1,.8),14,'#6aa4e8',1.3,.7); box((4.3,1.0,.32),(.45,1.8,.5),wd,.01)
    for z in(.5,1.0,1.5,2.0): box((4.42,-1.6,z),(.32,1.5,.03),wd)
    for z in(.52,1.02,1.52):
        y=-2.3
        while y<-1.0: h=random.uniform(.16,.27);t=random.uniform(.02,.05); box((4.42,y,z+h/2),(.2,t,h),simple('bk',random.choice(['#7a2a1c','#22405a','#c8a040','#2f4a30','#d8cdb4','#4a2a4a']),Roughness=.8)); y+=t+.004
    box((-4.2,-2.9,.6),(.62,.6,1.2),simple('fr','#b8352a',Roughness=.25,Coat_Weight=.6),.06); box((-3.88,-2.7,.75),(.03,.03,.4),BRASS)
    for i in range(9): box((-4.35+0*i,-.6+i*.27,.1+i*.2),(.5*2,.27,.04),wd,.005); box((-4.35,-.46+i*.27,.0+i*.2),(1.0,.02,.2),WHT)
    for x,c in((-3.2,['#d8622a','#20303c','#e8d8b0']),(-1.2,['#27495a','#e2c27a','#b0341c']),(.8,['#1c1c1c','#c8a040','#e8e0d0']),(3.4,['#3c5a48','#d8b27a','#7a2418'])): frame(x,3.53,1.75,.55,.75,0,art(c),BLK)
    text('GAME ROOM',.2,(1.9,-3.48,1.9),(H,0,math.pi),emit('gr','#ffd08a',5),.01); cuerack(-.6,-3.55,math.pi,wd); plant(3.9,3.1,WHT,1.0); 
    lathe([(.16,1.45),(.22,1.2)],simple('ls','#e8d4a8',Emission_Color=lin('#ffc880'),Emission_Strength=2.5),(3.4,3.1,0)); cyl(.012,1.3,BRASS,(3.4,3.1,.65)); cyl(.14,.02,BRASS,(3.4,3.1,.01)); point((3.4,3.1,1.3),18,'#ffc07a',.1)
    proxy('#0b5078',13,z=1.62); area((0,0,2.4),(0,0,0),26,'#ffd3a6',4)
def arena():
    fl=simple('af','#0e0f12',Roughness=.35); shell(-9,9,-8,8,6.5,simple('aw','#07080b',Roughness=.9),fl,simple('ac','#050608',Roughness=.9)); box((0,0,.004),(6.6,5.0,.012),pbr('Carpet012',1.2,tint='#4a6a98',val=.7)); sk=[simple('sk',c,Roughness=.7) for c in('#c89a78','#8a5a3c','#e2bb98','#5a3824')]; cl=[simple('ct',c,Roughness=.9) for c in('#1c2430','#3a1c1c','#24301f','#3a3a40','#0f1a2c','#4a3a28','#20202a','#5a5a60')]; st=simple('seat','#15223c',Roughness=.7)
    def crowd(cx,cy,rot,n,rows):
        c=math.cos(rot);s=math.sin(rot)
        for r in range(rows):
            z=.3+r*.42; P=lambda a,b,h:(cx+a*c-b*s,cy+a*s+b*c,h); box(P(0,r*.85,z/2),(n*.56+.3,.85,z),simple('rs','#101218',Roughness=.8),0,(0,0,rot)); box(P(0,r*.85-.42,z-.03),(n*.56+.3,.02,.03),emit('st','#2a6ac8',1.4),0,(0,0,rot))
            for i in range(n):
                a=(i-(n-1)/2)*.56; box(P(a,r*.85+.05,z+.24),(.46,.42,.08),st,.03,(0,0,rot)); box(P(a,r*.85+.25,z+.52),(.46,.08,.5),st,.03,(0,0,rot))
                if random.random()<.82:
                    k=random.choice(cl);h=random.uniform(-.03,.05); lathe([(1e-4,0),(.15,.02),(.18,.3),(.17,.46),(.07,.54),(1e-4,.55)],k,P(a,r*.85+.05,z+.28+h),n=16); lathe([(.095*math.sin(math.pi*q/10)+1e-5,-.125*math.cos(math.pi*q/10)) for q in range(11)],random.choice(sk),P(a+random.uniform(-.03,.03),r*.85+.02,z+.95+h),n=16)
                    if random.random()<.8: lathe([(.105*math.sin(math.pi*q/10)+1e-5,-.12*math.cos(math.pi*q/10)) for q in range(4,11)],simple('hr',random.choice(['#120c08','#3a2212','#6a4a24','#1a1a1c']),Roughness=.8),P(a,r*.85+.05,z+.99+h),n=16)
                    box(P(a,r*.85-.22,z+.3),(.3,.36,.13),k,.05,(0,0,rot))
    crowd(0,4.6,0,17,4); crowd(0,-4.6,math.pi,17,4); crowd(5.4,0,-H,11,4); crowd(-5.4,0,H,11,4)
    for x in(-3.2,3.2): tube([(x,-7,5.2),(x,7,5.2)],.05,IRON)
    for y in(-2.6,2.6): tube([(-8,y,5.2),(8,y,5.2)],.05,IRON)
    for x in(-3,-1,1,3):
        for y in(-2.6,2.6): lathe([(.09,.3),(.13,0)],BLK,(x,y,4.8)); cyl(.1,.01,emit('sp','#dfeaff',40),(x,y,4.8)); spot((x,y,4.7),(x*.25,y*.12,.8),260,'#eaf1ff',30)
    for x in(-6.5,6.5):
        for y in(-6.6,6.6): spot((x,y,6),(x*.6,y*.6,0),700,random.choice(['#2a5cff','#7a3cff']),40)
    for sx in(-1,1): box((sx*8.85,0,4.4),(.1,4.4,2.2),emit('scr','#123a7a',1.2)); text('RACKHOUSE  OPEN',.42,(sx*8.76,0,4.75),(H,0,-sx*H),emit('tx','#dff0ff',5),.004); text('RACE TO 9',.26,(sx*8.76,0,4.1),(H,0,-sx*H),emit('tx','#ffc65a',5),.004)
    for y in(4.05,-4.05): box((0,y,.3),(9.6,.05,.6),simple('bd','#0b1a34',Emission_Color=lin('#1a4c9a'),Emission_Strength=.8)); text('RACKHOUSE     RACKHOUSE     RACKHOUSE',.24,(0,y-.03*(1 if y>0 else -1),.32),(H,0,0 if y>0 else math.pi),emit('bt','#cfe6ff',2.5),.002)
    for x,y in((0,1.5),(0,-1.5)): area((x,y,4.4),(x,y*4,1.2),190,'#9db4e8',7,1)
    for x in(1.8,-1.8): area((x,0,4.4),(x*4,0,1.2),150,'#9db4e8',5,1)
    proxy('#0b5078',22,'#fff1df',2.4); area((0,0,5.8),(0,0,0),120,'#5a78c8',9)
def rooftop():
    fl=pbr('PavingStones128',2.4,val=.75,rough=.9); box((0,0,-.05),(13,11,.1),fl); wl=pbr('Concrete034',2.5,val=.55); rail=W66(1.0)
    for y in(-5.4,5.4): box((0,y,.45),(13,.16,.9),wl,.02); box((0,y,.94),(13,.22,.07),rail,.015)
    for x in(-6.4,6.4): box((x,0,.45),(.16,11,.9),wl,.02); box((x,0,.94),(.22,11,.07),rail,.015)
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; nt=w.node_tree; bg=next(n for n in nt.nodes if n.type=='BACKGROUND'); tc=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); rp=nt.nodes.new('ShaderNodeValToRGB'); nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=2.4; nz.inputs['Detail'].default_value=6; ad=nt.nodes.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=.16; mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,1,4)
    e=rp.color_ramp.elements; stops=[(0,'#2a1a2c'),(.06,'#e0764a'),(.14,'#a24a62'),(.3,'#43386e'),(.62,'#152248'),(1,'#080e22')]
    while len(e)<len(stops): e.new(.5)
    for i,(p,c) in enumerate(stops): e[i].position=p; e[i].color=lin(c)
    nt.links.new(tc.outputs['Generated'],sp.inputs[0]); nt.links.new(tc.outputs['Generated'],mp.inputs[0]); nt.links.new(mp.outputs[0],nz.inputs['Vector']); nt.links.new(nz.outputs[0],ad.inputs[0]); nt.links.new(sp.outputs['Z'],ad.inputs[2]); nt.links.new(ad.outputs[0],rp.inputs[0]); nt.links.new(rp.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=.55
    # city
    def tower(x,y,w_,d,h,z0=-60):
        m=M('tw'+str(x),Base_Color=lin('#0b0e16'),Roughness=.5); c=m.n('TexCoord'); mp=m.n('Mapping'); mp.inputs['Scale'].default_value=(.32,.32,.28); br=m.n('TexBrick'); br.offset=0; br.inputs['Scale'].default_value=1; br.inputs['Mortar Size'].default_value=.12; br.inputs['Brick Width'].default_value=.62; br.inputs['Row Height'].default_value=1; br.inputs['Color1'].default_value=(0,0,0,1); br.inputs['Color2'].default_value=(1,1,1,1); br.inputs['Mortar'].default_value=(0,0,0,1)
        mp.inputs['Rotation'].default_value=(H,0,0) if abs(y)>abs(x) else (H,0,H); m.l(c.outputs['Object'],mp.inputs[0]); m.l(mp.outputs[0],br.inputs[0]); g=m.n('ValToRGB'); g.color_ramp.elements[0].position=.52; g.color_ramp.elements[1].position=.72; m.l(br.outputs[0],g.inputs[0]); mx=m.n('Mix'); mx.data_type='RGBA'; mx.inputs[6].default_value=(0,0,0,1); mx.inputs[7].default_value=lin(random.choice(['#ffc878','#ffdca8','#bcd8ff'])); m.l(g.outputs[0],mx.inputs[0]); m.l(mx.outputs[2],m.b.inputs['Emission Color']); m.b.inputs['Emission Strength'].default_value=random.uniform(.6,1.5); box((x,y,(h+z0)/2),(w_,d,h-z0),m.m)
        if random.random()<.4: cyl(.12,random.uniform(4,12),BLK,(x,y,h+3)); cyl(.3,.4,emit('rd','#ff3020',30),(x,y,h+7))
    for i in range(90): a=i/90*6.283+random.uniform(-.03,.03); d=random.uniform(110,360); tower(d*math.cos(a),d*math.sin(a),random.uniform(16,34),random.uniform(16,34),random.uniform(-20,4)+d*random.uniform(.03,.24))
    # posts and string lights
    P=[(-5.6,-4.6),(5.6,-4.6),(5.6,4.6),(-5.6,4.6)]
    for x,y in P: box((x,y,1.5),(.1,.1,3),W67(.8),.01)
    for a,b in((0,1),(1,2),(2,3),(3,0)):
        (x0,y0),(x1,y1)=P[a],P[b]; n=int(math.hypot(x1-x0,y1-y0)/.36); pts=[(x0+(x1-x0)*k/n,y0+(y1-y0)*k/n,2.95-.45*math.sin(math.pi*k/n)*(1 if a!=0 or b!=2 else .6)) for k in range(n+1)]; tube(pts,.005,BLK)
        for k in range(1,n): lathe([(1e-4,-.045),(.026,-.022),(.03,.005),(.012,.03),(1e-4,.034)],emit('sb','#ffc77a',20),(pts[k][0],pts[k][1],pts[k][2]-.045),n=14)
    for x,y in((-3,-3.6),(3,-3.6),(3,3.6),(-3,3.6),(0,-3.8),(0,3.8),(-5,0),(5,0)): point((x,y,2.4),20,'#ffb765',.4)
    cr=pbr('Fabric030',.5,tint='#e2d3b8'); sofa(-2.2,4.5,0,cr,2.7); sofa(1.4,4.5,0,cr,2.0); sofa(-5.4,1.0,H,cr,2.4); 
    lathe([(1e-4,.12),(.3,.16),(.44,.42),(.4,.42),(.28,.22),(1e-4,.2)],simple('fb','#1a1716',Roughness=.6),(-3.6,2.9,0)); 
    for i in range(16): a=random.uniform(0,6.28);r=random.uniform(0,.24);h=random.uniform(.12,.38); lathe([(1e-4,0),(.045,h*.3),(.02,h*.75),(1e-4,h)],emit('fire',random.choice(['#ff7a1c','#ffb23c','#ff4a10']),16),(-3.6+r*math.cos(a),2.9+r*math.sin(a),.36),n=10)
    point((-3.6,2.9,.75),70,'#ff7a28',.2)
    pt=simple('pl','#2a2d2c',Roughness=.7)
    for x,y,h in((-5.6,-3.6,1.5),(5.5,3.7,1.6),(3.9,4.7,1.2),(-.4,4.8,1.1),(5.6,-2.2,1.3),(-5.5,3.6,1.4)): plant(x,y,pt,h)
    bar(1.0,4.4,-4.3,1,W66(.8),pbr('Concrete034',1.5,val=.5),False); bottles(1.4,4.0,-4.35,1.125,12)
    for i in range(4): stool(1.4+i*.85,-3.5,cr)
    cuerack(-3.2,-5.28,math.pi,W66(.6)); rtable(-3.3,-3.3,W66(.6)); proxy('#0b5078',17,'#ffe0b8'); area((8,10,14),(0,0,0),260,'#6a7cc8',8)
def snookerclub():
    wd=W66(1.1,val=.72); dk=W67(1.0,val=.8); up=pbr('PaintedPlaster017',2.6,tint='#24483a',val=.8); fl=pbr('Carpet015',1.1,tint='#4a7a58',sat=.35,val=.55); shell(-6.0,6.0,-4.6,4.6,3.6,up,fl,simple('cg','#cfc4ac',Roughness=.9)); 
    for y,r in((4.55,0),(-4.55,math.pi)):
        box((0,y,.75),(12,.08,1.5),wd,.01); box((0,y*.988,1.53),(12,.14,.08),dk,.02)
        for i in range(10): box((-5.4+i*1.2,y*.986,.78),(.95,.04,1.05),dk,.025); box((-5.4+i*1.2,y*.981,.78),(.8,.03,.9),wd,.02)
    for x in(5.95,-5.95):
        box((x,0,.75),(.08,9.2,1.5),wd,.01); box((x*.99,0,1.53),(.14,9.2,.08),dk,.02)
        for i in range(8): box((x*.989,-4.0+i*1.14,.78),(.04,.9,1.05),dk,.025); box((x*.985,-4.0+i*1.14,.78),(.03,.76,.9),wd,.02)
    for x in(-3,0,3): box((x,0,3.5),(.16,9.2,.2),dk,.02)
    for y in(-2.3,2.3): box((0,y,3.5),(12,.16,.2),dk,.02)
    lea=pbr('Leather030',.5,tint='#c8a088'); 
    for x,r in((-4.9,.35),(-3.5,-.2),(3.4,.2),(4.8,-.35)): armchair(x,3.75,r,lea)
    for x in(-4.2,4.1): rtable(x,2.9,dk)
    for x,r in((-4.4,math.pi-.3),(-2.9,math.pi+.2)): armchair(x,-3.75,r,lea)
    for x,c in((-4.6,['#5a4a30','#8c7a50','#20281c']),(-2.9,['#3a2a1c','#a08a5c','#4a5a48']),(2.9,['#6a5a3c','#2c3428','#b8a274']),(4.6,['#40301f','#7a6a48','#1c241c'])): frame(x,4.5,2.35,.8,.6,0,art(c),BRASS); area((x,4.0,3.0),(x,4.6,2.3),4,'#ffd49a',.5,.05)
    # fireplace
    box((0,4.4,.85),(2.0,.4,1.7),pbr('Bricks097',1.0,val=.55),.01); box((0,4.18,.55),(1.1,.1,.9),BLK); box((0,4.25,1.75),(2.3,.6,.12),dk,.02); 
    for i in range(14): h=random.uniform(.14,.42); lathe([(1e-4,0),(.05,h*.3),(.02,h*.75),(1e-4,h)],emit('fi',random.choice(['#ff7a1c','#ffb23c','#ff4a10']),13),(random.uniform(-.36,.36),4.12,.14),n=10)
    point((0,3.95,.5),60,'#ff7a28',.2); cyl(.3,.04,BRASS,(0,4.32,2.5),(H,0,0)); cyl(.26,.05,WHT,(0,4.31,2.5),(H,0,0)); box((0,4.27,2.57),(.015,.01,.16),BLK); box((.05,4.27,2.5),(.11,.01,.012),BLK)
    bar(.6,4.8,-3.35,1,wd,simple('gm','#101614',Roughness=.12,Coat_Weight=1)); 
    for i in range(4): stool(1.2+i*1.0,-2.5,lea)
    # scoreboard, cues
    box((-5.88,-1.2,2.1),(.06,1.6,.7),dk,.02); 
    for k in range(2): box((-5.84,-1.2,2.24-k*.28),(.02,1.45,.2),simple('sb','#e9dfc2',Roughness=.5)); text('0  10  20  30  40  50  60  70',.09,(-5.825,-1.2,2.24-k*.28),(H,0,H),BLK,.001)
    area((-5.0,-1.2,2.9),(-5.9,-1.2,2.0),7,'#ffd8a0',.8,.1); cuerack(-5.86,1.3,H,wd); cuerack(5.86,-.4,-H,wd); area((4.9,-.4,2.8),(5.9,-.4,1.4),8,'#ffd8a0',.6)
    for y in(1.6,3.2): box((5.86,y,2.35),(.05,.95,1.3),simple('wn','#0c1626',Emission_Color=lin('#1c3560'),Emission_Strength=1.3,Roughness=.08)); [box((5.8,y+q*.56,2.35),(.12,.26,1.6),simple('ct','#5a1a1c',Roughness=.95),.05) for q in(-1,1)]
    grn=simple('gs','#0d4a30',Roughness=.2,Coat_Weight=1)
    for x,y in((-5.8,3.1),(-5.8,-3.2),(5.8,.5),(5.8,-2.6)): lathe([(.05,.16),(.12,0)],grn,(x*.985,y,2.05)); cyl(.03,.05,WARM,(x*.985,y,2.08)); point((x*.96,y,2.05),14,'#ffc07a',.06)
    plant(-5.4,4.0,BRASS,1.3); plant(5.4,4.1,BRASS,1.3); proxy('#0d5a34',26,'#fff0d4',1.85); area((0,0,3.3),(0,0,0),24,'#ffd6a4',7)
globals()[ROOM]()
GAIN=dict(rackhouse=5.2,cornerbar=3.4,basement=2.3,arena=2.0,rooftop=1.7,snookerclub=2.9)[ROOM]
for o in col.objects:
    if o.type=='LIGHT': o.data.energy*=GAIN
if BAKE: exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'bake.py')).read()); sys.exit(0)
if S.world is None: w=bpy.data.worlds.new('w'); S.world=w; w.color=(.002,.002,.003)
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); col.objects.link(co); S.camera=co; co.location=(0,0,1.35)
S.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.refresh_devices()
for d in p.devices: d.use=d.type=='OPTIX'
y=S.cycles; y.device='GPU'; y.samples=SPP; y.use_denoising=True; y.max_bounces=7; y.caustics_reflective=False; y.caustics_refractive=False; y.sample_clamp_indirect=5; y.denoiser='OPENIMAGEDENOISE'
try: y.denoising_use_gpu=True
except Exception: pass
S.view_settings.view_transform='AgX'
try: S.view_settings.look='AgX - Medium High Contrast'
except Exception as e: print(e)
S.view_settings.exposure=EXPO; S.render.image_settings.file_format='PNG'
if PREV: co.rotation_euler=(H,0,0); c.type='PANO'
c.type='PANO'
try: c.panorama_type='EQUIRECTANGULAR'
except Exception: c.cycles.panorama_type='EQUIRECTANGULAR'
co.rotation_euler=(H,0,0)
S.render.resolution_x=WID; S.render.resolution_y=WID//2; S.render.filepath=f'{OUT}/{ROOM}.png'; bpy.ops.render.render(write_still=True)
# depth: near is white. 1/d squeezed between 0.6 m and 60 m
m=bpy.data.materials.new('depth'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); cd=nt.nodes.new('ShaderNodeCameraData'); dv=nt.nodes.new('ShaderNodeMath'); dv.operation='DIVIDE'; dv.inputs[0].default_value=.6; nt.links.new(cd.outputs['View Distance'],dv.inputs[1]); em=nt.nodes.new('ShaderNodeEmission'); nt.links.new(dv.outputs[0],em.inputs[0]); out=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs[0],out.inputs[0])
S.view_layers[0].material_override=m; S.world.use_nodes=False; S.world.color=(0,0,0)
for o in col.objects:
    if o.type=='LIGHT': o.hide_render=True
y.samples=1; y.use_denoising=False; y.pixel_filter_type='BOX'; y.filter_width=.01; S.view_settings.view_transform='Raw'; S.view_settings.look='None'; S.view_settings.exposure=0; S.render.image_settings.color_mode='BW'; S.render.image_settings.color_depth='16'
S.render.resolution_x=1024; S.render.resolution_y=512; S.render.filepath=f'{OUT}/{ROOM}_depth.png'; bpy.ops.render.render(write_still=True)
