import bpy,math,random,sys,os
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:]; shot,out,rx,ry,spp=A[0],A[1],int(A[2]),int(A[3]),int(A[4])
D=os.path.dirname(os.path.abspath(__file__)); random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; col=S.collection
def lin(h):
    h=h.lstrip('#'); v=[int(h[i:i+2],16)/255 for i in(0,2,4)]
    return tuple([x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in v]+[1])
class M:
    def __init__(s,n,**k):
        s.m=bpy.data.materials.new(n); 
        try: s.m.use_nodes=True
        except Exception: pass
        s.t=s.m.node_tree; s.b=next(x for x in s.t.nodes if x.type=='BSDF_PRINCIPLED')
        for a,v in k.items(): s.b.inputs[a.replace('_',' ')].default_value=v
    def n(s,t,**k):
        x=s.t.nodes.new('ShaderNode'+t)
        for a,v in k.items():
            if hasattr(x,a): setattr(x,a,v)
            else: x.inputs[a.replace('_',' ')].default_value=v
        return x
    def l(s,a,b): s.t.links.new(a,b)
    def ramp(s,f,stops):
        r=s.n('ValToRGB'); e=r.color_ramp.elements
        while len(e)<len(stops): e.new(.5)
        for i,(p,c) in enumerate(stops): e[i].position=p; e[i].color=c if len(c)==4 else(*c,1)
        s.l(f,r.inputs[0]); return r.outputs[0]
    def coord(s,scale=(1,1,1),k='Object',rot=(0,0,0)):
        c=s.n('TexCoord'); m=s.n('Mapping'); m.inputs['Scale'].default_value=scale; m.inputs['Rotation'].default_value=rot
        s.l(c.outputs[k],m.inputs[0]); return m.outputs[0]
    def bump(s,h,st,dist=.002):
        b=s.n('Bump'); b.inputs['Strength'].default_value=st; b.inputs['Distance'].default_value=dist; s.l(h,b.inputs['Height']); s.l(b.outputs[0],s.b.inputs['Normal'])
def wood(n,a,b,scale=(1.2,14,14),rough=.35,coat=.0):
    m=M(n,Roughness=rough,Coat_Weight=coat,Coat_Roughness=.12); v=m.coord(scale)
    x=m.n('TexNoise',Scale=2.2,Detail=9,Roughness=.62,Distortion=.9); m.l(v,x.inputs['Vector'])
    m.l(m.ramp(x.outputs[0],[(.3,lin(a)),(.68,lin(b))]),m.b.inputs['Base Color']); m.bump(x.outputs[0],.25,.0012); return m.m
def cloth(n,h):
    m=M(n,Roughness=.92,Sheen_Weight=.10,Sheen_Roughness=.4,Specular_IOR_Level=.08)
    v=m.coord(); c=m.n('TexNoise',Scale=5,Detail=4); m.l(v,c.inputs['Vector'])
    L=lin(h); base=m.ramp(c.outputs[0],[(.25,tuple(x*.86 for x in L[:3])),(.75,tuple(min(1,x*1.1) for x in L[:3]))])
    sp=m.n('TexNoise',Scale=26,Detail=6,Roughness=.7); m.l(v,sp.inputs['Vector']); mk=m.ramp(sp.outputs[0],[(.66,(0,0,0)),(.8,(.16,.16,.16))])
    mx=m.n('Mix',data_type='RGBA'); m.l(mk,mx.inputs[0]); m.l(base,mx.inputs[6]); mx.inputs[7].default_value=(.75,.86,.92,1); m.l(mx.outputs[2],m.b.inputs['Base Color'])
    w=m.n('TexNoise',Scale=1500,Detail=2); m.l(v,w.inputs['Vector']); m.bump(w.outputs[0],.35,.0004); return m.m
def simple(n,c,**k): return M(n,Base_Color=lin(c),**k).m
def emit(n,c,s): return M(n,Base_Color=(0,0,0,1),Emission_Color=lin(c),Emission_Strength=s).m
OAK=wood('oak','#1d0f08','#6b3a1e',rough=.28,coat=.6); DARK=wood('dark','#0c0705','#2c190f',rough=.45); 
BAR=wood('barrel','#3a2112','#a2683a',(2,22,22),.55); HEAD=wood('head','#6b4425','#c08a55',(2.5,20,20),.6)
BEAM=wood('beam','#120b07','#3c2516',(1,9,9),.7)
IRON=simple('iron','#2a2826',Metallic=1,Roughness=.45); COP=M('copper',Base_Color=lin('#c9784a'),Metallic=1,Roughness=.22)
nn=COP.n('TexNoise',Scale=14,Detail=5); COP.l(COP.ramp(nn.outputs[0],[(.3,(.16,.16,.16)),(.8,(.38,.38,.38))]),COP.b.inputs['Roughness']); COP=COP.m
ENAM=simple('enamel','#f3ead8',Roughness=.4); BLK=simple('leather','#0d0a08',Roughness=.5); PEARL=simple('pearl','#efe8da',Roughness=.2)
BULB=emit('bulb','#ffd9a0',38); WARM=emit('warm','#ffb566',26); CHALK=simple('chalk','#3f8fc4',Roughness=.95); STEN=simple('stencil','#12100e',Roughness=.8); PAPER=simple('paper','#2f5f86',Roughness=.7)
MAPLE=wood('maple','#b98a55','#e3bd86',(1,30,30),.25,.7); IVO=simple('ivo','#efe6d2',Roughness=.3)
def ob(n,me,mat,loc=(0,0,0),rot=(0,0,0),smooth=False):
    o=bpy.data.objects.new(n,me); col.objects.link(o); o.location=loc; o.rotation_euler=rot
    if mat: me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth=True
    return o
def mesh(v,f): 
    m=bpy.data.meshes.new('m'); m.from_pydata(v,[],f); m.update(); return m
def box(c,s,mat,bev=0,rot=(0,0,0)):
    x,y,z=[q/2 for q in s]; v=[(a*x,b*y,c_*z) for a in(-1,1) for b in(-1,1) for c_ in(-1,1)]
    o=ob('box',mesh(v,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]),mat,c,rot)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3
    return o
def lathe(p,mat,loc=(0,0,0),rot=(0,0,0),n=64,smooth=True):
    v=[];f=[]
    for r,z in p:
        for i in range(n): a=2*math.pi*i/n; v.append((r*math.cos(a),r*math.sin(a),z))
    for j in range(len(p)-1):
        for i in range(n): k=(i+1)%n; f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    return ob('lathe',mesh(v,f),mat,loc,rot,smooth)
def cyl(r,h,mat,loc,rot=(0,0,0),n=48): return lathe([(0.0001,-h/2),(r,-h/2),(r,h/2),(0.0001,h/2)],mat,loc,rot,n,False)
L2,W2=1.27,.635; Z=.76
def table(ox,oy,cl,rot=0,wood_=OAK):
    before=set(col.objects); pk=[(sx*(L2+.022),sy*(W2+.022),.062) for sx in(-1,1) for sy in(-1,1)]+[(0,sy*(W2+.042),.058) for sy in(-1,1)]
    # bed
    cu=bpy.data.curves.new('bed','CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=.012
    def spl(pts):
        s=cu.splines.new('POLY'); s.points.add(len(pts)-1); s.use_cyclic_u=True
        for i,p in enumerate(pts): s.points[i].co=(*p,0,1)
    e=.13; spl([(-L2-e,-W2-e),(L2+e,-W2-e),(L2+e,W2+e),(-L2-e,W2+e)])
    for x,y,r in pk: spl([(x+r*math.cos(a*math.pi/24),y+r*math.sin(a*math.pi/24)) for a in range(48)])
    b=bpy.data.objects.new('bed',cu); cu.materials.append(cl); col.objects.link(b); b.location=(0,0,Z-.012)
    # cushions
    cw=.05; nz=.0365
    def cush(p0,p1,nrm,c0,c1):
        p0=Vector((*p0,0));p1=Vector((*p1,0));n=Vector((*nrm,0));d=(p1-p0).normalized()
        q0=p0-d*c0+n*cw; q1=p1+d*c1+n*cw; u=Vector((0,0,1)); i0=p0-d*c0*.2+n*.014; i1=p1+d*c1*.2+n*.014
        v=[p0+u*nz,p1+u*nz,q1+u*.043,q0+u*.043,i0,i1,q1,q0,p0+u*(nz-.006),p1+u*(nz-.006)]
        o=ob('cush',mesh([tuple(a) for a in v],[(0,1,2,3),(0,8,9,1),(8,4,5,9),(4,7,6,5),(3,2,6,7),(0,3,7,4,8),(1,9,5,6,2)]),cl,(0,0,Z)); bv=o.modifiers.new('b','BEVEL'); bv.width=.0025; bv.segments=2
    g=.083; s=.066
    for sy in(-1,1):
        cush((-L2+g,sy*W2),(-s,sy*W2),(0,sy),.045,.012); cush((s,sy*W2),(L2-g,sy*W2),(0,sy),.012,.045)
    for sx in(-1,1): cush((sx*L2,-W2+g),(sx*L2,W2-g),(sx,0),.045,.045)
    # rails
    rw=.125; r=box((0,0,Z-.02),(2*(L2+cw+rw),2*(W2+cw+rw),.128),wood_)
    cut=[box((0,0,Z),(2*(L2+cw),2*(W2+cw),.4),None)]+[cyl(rr+.004,.5,None,(x,y,Z)) for x,y,rr in pk]
    for c in cut:
        m=r.modifiers.new('c','BOOLEAN'); m.object=c; m.operation='DIFFERENCE'; m.solver='EXACT'; c.hide_render=True; c.hide_set(True)
    m=r.modifiers.new('b','BEVEL'); m.width=.007; m.segments=3; m.limit_method='ANGLE'; m.angle_limit=.9
    for x,y,rr in pk:
        lathe([(rr+.003,.03),(rr+.003,-.1),(rr*.85,-.16),(.0001,-.17)],BLK,(x,y,Z)); 
        a0=math.atan2(y,x) if abs(x)>.1 else math.copysign(math.pi/2,y); sp=math.radians(128 if abs(x)>.1 else 88)
        cu=bpy.data.curves.new('arc','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0085; cu.bevel_resolution=4; q=cu.splines.new('POLY'); q.points.add(40)
        for i in range(41): t=a0-sp+2*sp*i/40; q.points[i].co=((rr+.004)*math.cos(t),(rr+.004)*math.sin(t),0,1)
        o=bpy.data.objects.new('arc',cu); cu.materials.append(COP); col.objects.link(o); o.location=(x,y,Z+.044)
    for sy in(-1,1):
        for i in(-3,-2,-1,1,2,3): box((i*L2/4,sy*(W2+cw+.062),Z+.0442),(.013,.013,.001),PEARL,rot=(0,0,math.pi/4))
    for sx in(-1,1):
        for i in(-1,0,1): box((sx*(L2+cw+.062),i*W2/2,Z+.0442),(.013,.013,.001),PEARL,rot=(0,0,math.pi/4))
    # cabinet, legs
    box((0,0,Z-.19),(2*(L2+.11),2*(W2+.11),.24),wood_,.012); box((0,0,Z-.095),(2*(L2+.15),2*(W2+.15),.03),COP,.004)
    for sx in(-1,1):
        for sy in(-1,1): lathe([(.0001,0),(.085,0),(.085,.05),(.05,.08),(.06,.22),(.085,.34),(.07,.4),(.09,.43),(.09,.5)],wood_,(sx*1.05,sy*.47,0),n=40)
    new=[o for o in col.objects if o not in before]; e=bpy.data.objects.new('T',None); col.objects.link(e)
    for o in new: o.parent=e
    e.location=(ox,oy,0); e.rotation_euler=(0,0,rot); return e
BR=.028575
CAMP={'wide':(-2.75,-2.35,1.42),'head':(0,-5,0),'phone':(-2.15,-1.35,1.66),'close':(-1.2,-.66,1.0)}[shot]
def ball(n,x,y,rot=None,z=None):
    me=bpy.data.meshes.new('ball'); import bmesh; bm=bmesh.new(); bm.loops.layers.uv.new('UVMap'); bmesh.ops.create_uvsphere(bm,u_segments=64,v_segments=32,radius=BR,calc_uvs=True); bm.to_mesh(me); bm.free()
    mt=M(f'b{n}',Roughness=.09,Coat_Weight=1,Coat_Roughness=.02,Specular_IOR_Level=.6); t=mt.n('TexImage'); t.image=bpy.data.images.load(f'{D}/tex/b{n}.png'); mt.l(t.outputs[0],mt.b.inputs['Base Color'])
    o=ob('ball',me,mt.m,(x,y,(z or Z)+BR),(0,0,0),True); uv=me.uv_layers[0].data
    li=min(range(len(uv)),key=lambda i:(uv[i].uv[0]-.25)**2+(uv[i].uv[1]-.5)**2); nl=me.vertices[me.loops[li].vertex_index].co.normalized()
    from mathutils import Quaternion
    tgt=(Vector(CAMP)-o.location).normalized()+Vector([random.uniform(-.55,.55) for _ in range(3)]); q=nl.rotation_difference(tgt.normalized()); o.rotation_mode='QUATERNION'; o.rotation_quaternion=Quaternion(tgt.normalized(),random.uniform(-.9,.9))@q
    return o
def cue(p,q):
    p,q=Vector(p),Vector(q); d=q-p; ln=d.length; rot=d.to_track_quat('Z','Y').to_euler()
    lathe([(.0001,0),(.0062,.001),(.0064,.012)],CHALK,p,rot,32); lathe([(.0064,.012),(.0066,.034)],IVO,p,rot,32); lathe([(.0066,.034),(.0105,ln*.52)],MAPLE,p,rot,32)
    lathe([(.0107,ln*.52),(.0109,ln*.545)],COP,p,rot,32); lathe([(.0109,ln*.545),(.0125,ln*.7)],DARK,p,rot,32); lathe([(.0126,ln*.7),(.0138,ln*.9)],simple('wrap','#23211f',Roughness=.8),p,rot,32); lathe([(.0138,ln*.9),(.0145,ln),(.0001,ln)],DARK,p,rot,32)
def lamp(x,y,z,pw,axis=0):
    pr=[(.03,.2),(.035,.17),(.06,.15),(.12,.09),(.185,0)]; lathe(pr,COP,(x,y,z)); lathe([(r-.004,h-.004) for r,h in pr],ENAM,(x,y,z)); lathe([(.186,.004),(.188,0),(.184,-.003)],COP,(x,y,z))
    me=lathe([(.0001,-.045),(.03,-.035),(.043,0),(.03,.035),(.0001,.045)],BULB,(x,y,z+.075)); cyl(.004,2.2,IRON,(x,y,z+1.3))
    l=bpy.data.lights.new('l','AREA'); l.shape='DISK'; l.size=.3; l.energy=pw; l.color=(1,.80,.56); l.spread=math.radians(150); o=bpy.data.objects.new('l',l); col.objects.link(o); o.location=(x,y,z+.012); o.visible_camera=False
FONT=None
for f in('STENCIL.TTF','impact.ttf'):
    if os.path.exists('C:/Windows/Fonts/'+f): FONT=bpy.data.fonts.load('C:/Windows/Fonts/'+f); break
def text(s,size,loc,rot,mat=STEN):
    c=bpy.data.curves.new('t','FONT'); c.body=s; c.size=size; c.align_x='CENTER'; c.align_y='CENTER'; c.extrude=.0006; c.font=FONT or c.font; c.materials.append(mat); o=bpy.data.objects.new('t',c); col.objects.link(o); o.location=loc; o.rotation_euler=rot; return o
# barrel (axis along Y, head faces -Y)
def barrel(x,y,z,lab=None):
    R=.26; ln=.86; rot=(math.pi/2,random.uniform(0,6),0); pr=[(R+.055*(1-(2*i/12-1)**2),-ln/2+ln*i/12) for i in range(13)]
    b=lathe(pr,BAR,(x,y,z),rot,40,False)
    for t in(.03,.16,.32,.68,.84,.97): r=R+.055*(1-(2*t-1)**2)+.003; lathe([(r,-.018),(r+.003,-.016),(r+.003,.016),(r,.018)],IRON,(x,y-ln/2+ln*t,z),(math.pi/2,0,0),40)
    cyl(R+.006,.01,HEAD,(x,y-ln/2+.035,z),(math.pi/2,random.uniform(-.2,.2),0),48)
    for i in range(-3,4): box((x+i*.068,y-ln/2+.0295,z),(.002,.001,2*math.sqrt(max(.001,(R-.02)**2-(i*.068)**2))),STEN)
    if lab:
        for j,(s,sz) in enumerate(lab): text(s,sz,(x,y-ln/2+.028,z+.07-.115*j),(math.pi/2,0,0))
def rick(x0,y,n,tiers,labs):
    st=.70
    for t in range(tiers):
        zb=.18+t*.82
        for yy in(-.3,.3): box((x0+(n-1)*st/2,y+yy,zb-.06),(n*st+.3,.12,.11),BEAM,.008)
        for i in range(n): barrel(x0+i*st,y+random.uniform(-.03,.03),zb+.32,labs.get((i,t),[('LOT %02d'%(random.randint(3,96)),.125)] if random.random()<.5 else None))
    for i in range(n+1):
        if i%2==0:
            for yy in(-.36,.36): box((x0-st/2+i*st,y+yy,tiers*.82/2+.1),(.13,.12,tiers*.82+.3),BEAM,.01)
# room
f=M('floor',Roughness=.32,Coat_Weight=.15); v=f.coord((1,1,1)); br=f.n('TexBrick',offset=.37); 
for k,vv in dict(Scale=1,Mortar_Size=.003,Brick_Width=1.9,Row_Height=.16,Bias=0).items(): br.inputs[k.replace('_',' ')].default_value=vv
br.inputs['Color1'].default_value=(.25,.25,.25,1); br.inputs['Color2'].default_value=(.9,.9,.9,1); br.inputs['Mortar'].default_value=(0,0,0,1); f.l(v,br.inputs[0])
g=f.n('TexNoise',Scale=3,Detail=9,Roughness=.65,Distortion=.6); f.l(f.coord((1,12,1)),g.inputs['Vector']); w=f.ramp(g.outputs[0],[(.28,lin('#1a0f09')),(.72,lin('#5e3a22'))])
mx=f.n('Mix',data_type='RGBA',blend_type='MULTIPLY'); mx.inputs[0].default_value=.75; f.l(w,mx.inputs[6]); f.l(br.outputs[0],mx.inputs[7]); f.l(mx.outputs[2],f.b.inputs['Base Color']); f.l(f.ramp(g.outputs[0],[(.3,(.22,.22,.22)),(.8,(.5,.5,.5))]),f.b.inputs['Roughness']); f.bump(br.outputs[0],.3,.002)
ob('floor',mesh([(-9,-8,0),(9,-8,0),(9,9,0),(-9,9,0)],[(0,1,2,3)]),f.m)
s=M('stone',Roughness=.88); 
def stone_wall(c,sz,rot):
    o=box(c,sz,s.m,rot=rot); return o
v=s.coord((1,1,1),'Object',(math.pi/2,0,0)); nz=s.n('TexNoise',Scale=2.5,Detail=3); s.l(v,nz.inputs['Vector']); vm=s.n('VectorMath',operation='ADD'); sc=s.n('VectorMath',operation='SCALE'); sc.inputs['Scale'].default_value=.05; s.l(nz.outputs[1],sc.inputs[0]); s.l(v,vm.inputs[0]); s.l(sc.outputs[0],vm.inputs[1])
bk=s.n('TexBrick',offset=.42,squash=1.35,squash_frequency=3); 
for k,vv in dict(Scale=1,Mortar_Size=.012,Mortar_Smooth=.5,Brick_Width=.46,Row_Height=.21).items(): bk.inputs[k.replace('_',' ')].default_value=vv
bk.inputs['Color1'].default_value=lin('#5d564c'); bk.inputs['Color2'].default_value=lin('#8b8172'); bk.inputs['Mortar'].default_value=lin('#2b2723'); s.l(vm.outputs[0],bk.inputs[0])
n2=s.n('TexNoise',Scale=9,Detail=10,Roughness=.7); s.l(v,n2.inputs['Vector']); mx=s.n('Mix',data_type='RGBA',blend_type='MULTIPLY'); mx.inputs[0].default_value=.8; s.l(bk.outputs[0],mx.inputs[6]); s.l(s.ramp(n2.outputs[0],[(.25,(.35,.33,.3)),(.75,(1,1,1))]),mx.inputs[7]); s.l(mx.outputs[2],s.b.inputs['Base Color'])
ad=s.n('Math',operation='SUBTRACT'); s.l(n2.outputs[0],ad.inputs[0]); s.l(bk.outputs[1],ad.inputs[1]); s.bump(ad.outputs[0],.8,.02)
stone_wall((0,5.2,2),(18,.3,4.4),(0,0,0)); stone_wall((6.4,0,2),(14,.3,4.4),(0,0,math.pi/2)); stone_wall((-8.6,0,2),(14,.3,4.4),(0,0,math.pi/2))
ob('ceil',mesh([(-9,-8,3.9),(9,-8,3.9),(9,9,3.9),(-9,9,3.9)],[(3,2,1,0)]),DARK)
for x in range(-8,9,2): box((x,0,3.62),(.24,16,.34),BEAM,.015)
for y in(-3.5,2.9): box((0,y,3.36),(18,.28,.3),BEAM,.015)
rick(-6.4,4.35,9,3,{(3,1):[('RACK',.15),('HOUSE',.15)],(5,1):[('LOT 08',.12),('9 FT',.12)],(2,0):[('OAK',.15),('No. 4',.12)],(4,2):[('LOT 15',.125)],(4,0):[('8 BALL',.12)],(2,1):[('LOT 21',.125)],(6,1):[('OAK',.15)],(3,2):[('No. 57',.125)]})
MAIN=table(0,0,cloth('blue','#07476f'))
table(3.9,2.75,cloth('green','#0d4a2a'),0,DARK)
# menu rick, faces the camera
HEADS=[]
if shot=='wide':
    cam=Vector((-2.75,-2.35,0)); fw=Vector((1.63,2.81,0)).normalized(); lf=Vector((-fw.y,fw.x,0)); cen=cam+fw*3.12+lf*1.50
    face=-fw; ang=math.atan2(face.y,face.x)+math.pi/2; before=set(col.objects); st=.70; th=.715
    for t in range(3):
        zb=.13+t*th
        for yy in(-.28,.30): box((0,yy,zb-.05),(2*st+.16,.12,.10),BEAM,.008)
        for i in range(2): barrel((i-.5)*st,0,zb+.315); HEADS.append(((i-.5)*st,-.43,zb+.315))
    for x in(-st-.01,st+.01):
        for yy in(-.34,.34): box((x,yy,1.1),(.13,.12,2.16),BEAM,.01)
    box((0,-.36,2.325),(2*st+.3,.05,.27),wood('signb','#120a06','#2a170d',(1.2,14,14),.85),.008)
    new=[o for o in col.objects if o not in before]; e=bpy.data.objects.new('R',None); col.objects.link(e)
    for o in new: o.parent=e
    e.location=cen; e.rotation_euler=(0,0,ang); R_=e
    l=bpy.data.lights.new('rk','AREA'); l.size=.9; l.energy=25; l.color=(1,.77,.52); o=bpy.data.objects.new('rk',l); col.objects.link(o); o.location=cen+face*1.7+Vector((0,0,2.75)); o.rotation_euler=(cen+Vector((0,0,1.05))-o.location).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False
    if shot=='wide':
        l=bpy.data.lights.new('rk2','AREA'); l.size=.7; l.energy=7; l.color=(1,.77,.52); o=bpy.data.objects.new('rk2',l); col.objects.link(o); o.location=cen+face*1.5+Vector((0,0,.9)); o.rotation_euler=(cen+Vector((0,0,.4))-o.location).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; o.visible_glossy=False
if shot=='head':
    barrel(0,.43,0)
# main balls
fx=L2/2; k=0; order=[1,9,2,10,8,3,11,7,14,4,5,13,15,6,12]
if shot!='close':
    for r in range(5):
        for i in range(r+1): ball(order[k],fx+r*BR*1.735,(i-r/2)*BR*2.004); k+=1
    ball(0,-.70,-.13)
    cue((-.80,-.158,Z+.031),(-2.18,-.55,Z+.115)) if shot=='wide' else None
    for i,(a,b) in enumerate([(3.4,2.6),(4.3,3.0),(4.55,2.5),(3.7,3.1),(3.1,2.9)]): ball([3,1,7,11,6][i],a,b)
else:
    for n,x,y,rt in [(0,-.62,-.10,(.3,.2,.4)),(1,-.40,.08,(1.45,0,.5)),(8,-.27,-.05,(1.5,.05,.1)),(11,-.12,.16,(1.4,.4,.35)),(3,-.02,-.14,(1.6,0,-.2)),(14,.2,.02,(1.3,.5,.9)),(6,.38,.2,(1.5,.1,.3)),(2,.5,-.12,(1.5,0,.3)),(13,.72,.1,(1.2,.6,.2))]: ball(n,x,y,rt)
    cue((-.735,-.125,Z+.031),(-2.1,-.42,Z+.13))
box((-.95,-W2-.05-.07,Z+.057),(.023,.023,.023),PAPER,.0015,(0,0,.4)); box((-.95,-W2-.12,Z+.0690),(.0215,.0215,.003),CHALK,.0008,(0,0,.4))
# lamps
for x in(-.82,0,.82): lamp(x,0,1.62,17)
cyl(.014,2.3,COP,(0,0,1.93),(0,math.pi/2,0))
for x in(3.1,3.9,4.7): lamp(x,2.75,1.66,10)
def sconce(x,y,z,p=9):
    lathe([(.0001,-.06),(.035,-.045),(.05,0),(.035,.05),(.0001,.065)],WARM,(x,y,z)); cyl(.05,.02,COP,(x,y,z+.085)); cyl(.008,.3,IRON,(x,y,z+.22)); l=bpy.data.lights.new('p','POINT'); l.energy=p; l.color=(1,.62,.32); l.shadow_soft_size=.05; o=bpy.data.objects.new('p',l); col.objects.link(o); o.location=(x,y,z)
for x in(-5.0,-3.2,-1.5,.3): sconce(x,3.35,2.72,34)
sconce(5.9,1.2,2.2,14); sconce(5.9,-2,2.2,10); sconce(3.0,4.7,2.5,18); sconce(5.2,4.7,2.5,18)
l=bpy.data.lights.new('moon','AREA'); l.size=3; l.energy=70; l.color=(.42,.6,1); o=bpy.data.objects.new('moon',l); col.objects.link(o); o.location=(-6.5,-5,3.4); o.rotation_euler=(math.radians(58),0,math.radians(-40)); o.visible_camera=False
for (px,py,pz),(tx,ty,tz),en,cl,sz in [((-4.5,-3.5,3.3),(-1,1,1.4),46,(1,.72,.48),2.4),((-3.6,.6,3.2),(-3.4,4,1.2),60,(1,.66,.38),1.4),((3.5,-3.5,3.2),(1,0,1),30,(1,.7,.45),2)]:
    l=bpy.data.lights.new('fill','AREA'); l.size=sz; l.energy=en; l.color=cl; o=bpy.data.objects.new('fill',l); col.objects.link(o); o.location=(px,py,pz); o.rotation_euler=(Vector((tx,ty,tz))-Vector((px,py,pz))).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; o.visible_glossy=True
l=bpy.data.lights.new('sky','AREA'); l.size=7; l.energy=42; l.color=(1,.74,.5); o=bpy.data.objects.new('sky',l); col.objects.link(o); o.location=(-.5,0,3.3); o.visible_camera=False
# haze
h=bpy.data.materials.new('haze'); 
try: h.use_nodes=True
except Exception: pass
nt=h.node_tree; 
for x in list(nt.nodes):
    if x.type=='BSDF_PRINCIPLED': nt.nodes.remove(x)
vs=nt.nodes.new('ShaderNodeVolumeScatter'); vs.inputs['Density'].default_value=.011; vs.inputs['Anisotropy'].default_value=.3; o_=next(x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'); nt.links.new(vs.outputs[0],o_.inputs['Volume'])
hb=box((0,.5,1.9),(16.5,15,3.75),None); hb.data.materials.append(h)
w=bpy.data.worlds.new('w'); S.world=w; w.color=(.002,.002,.003)
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); col.objects.link(co); S.camera=co; c.dof.use_dof=True
def look(p,t,lens,fs,focus): co.location=p; co.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler(); c.lens=lens; c.dof.aperture_fstop=fs; c.dof.focus_distance=(Vector(focus)-Vector(p)).length
if shot=='wide': look((-2.75,-2.35,1.42),(-1.12,.46,1.07),22,5.6,(-1.6,.2,1.0))
if shot=='phone': look((-2.15,-1.35,1.66),(.55,.62,.98),30,4,(-.4,-.1,.8)); c.sensor_fit='VERTICAL' if ry>rx else 'AUTO'
if shot=='close': look((-1.2,-.66,1.0),(-.22,.03,.80),36,3.5,(-.45,0,.79))
if shot=='head':
    for o in list(col.objects):
        if o.location.z>1.2 or o.type=='LIGHT' or o.name.startswith(('floor','ceil','T')) or (o.type=='MESH' and (abs(o.location.x)>.5 or o.location.y>1)): o.hide_render=True
    for o in MAIN.children: o.hide_render=True
    hb.hide_render=True; S.render.film_transparent=True; c.type='ORTHO'; c.ortho_scale=.655; c.dof.use_dof=False; co.location=(0,-5,0); co.rotation_euler=(math.pi/2,0,0)
    for p_,e_,z_ in [((-1.1,-1.7,1.5),30,.8),((1.4,-1.5,-.5),5,1.2)]:
        l=bpy.data.lights.new('h','AREA'); l.size=z_; l.energy=e_; l.color=(1,.8,.58); o=bpy.data.objects.new('h',l); col.objects.link(o); o.location=p_; o.rotation_euler=(-Vector(p_)).to_track_quat('-Z','Y').to_euler()
if shot=='wide':
    from bpy_extras.object_utils import world_to_camera_view as wc
    S.render.resolution_x=rx; S.render.resolution_y=ry; bpy.context.view_layer.update()
    for h_ in HEADS:
        a=wc(S,co,R_.matrix_world@Vector(h_)); b_=wc(S,co,R_.matrix_world@(Vector(h_)+Vector((.26,0,0)))); print('HEAD %.2f %.2f r=%.2f'%(a.x*100,100-a.y*100,abs(b_.x-a.x)*100))
    a=wc(S,co,R_.matrix_world@Vector((0,-.39,2.325))); print('SIGN %.2f %.2f'%(a.x*100,100-a.y*100))
S.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.refresh_devices()
for d in p.devices: d.use=d.type=='OPTIX'
y=S.cycles; y.device='GPU'; y.samples=spp; y.use_denoising=True; y.max_bounces=9; y.volume_bounces=1; y.caustics_reflective=False; y.caustics_refractive=False; y.sample_clamp_indirect=6
try: y.denoiser='OPENIMAGEDENOISE'; y.denoising_use_gpu=True
except Exception as e: print(e)
S.view_settings.view_transform='AgX'
try: S.view_settings.look='AgX - Medium High Contrast'
except Exception as e: print(e)
S.view_settings.exposure=.35
S.render.resolution_x=rx; S.render.resolution_y=ry; S.render.image_settings.file_format='PNG'; S.render.filepath=out; bpy.ops.render.render(write_still=True)
