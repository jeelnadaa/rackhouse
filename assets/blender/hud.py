# The cue, cue ball and chalk used as on-screen controls. Rendered, so they look like the real things.
# blender -b --factory-startup -P hud.py -- <materials dir> <out dir>
import bpy,math,sys,os
from mathutils import Vector
MAT,OUT=sys.argv[sys.argv.index('--')+1:][:2]; H=math.pi/2
def lin(h): h=h.lstrip('#'); v=[int(h[i:i+2],16)/255 for i in(0,2,4)]; return tuple([x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in v]+[1])
def fresh():
    global S,col; bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; col=S.collection; S.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.refresh_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
    y=S.cycles; y.device='GPU'; y.samples=128; y.use_denoising=True; S.render.film_transparent=True; S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
    w=bpy.data.worlds.new('w'); S.world=w; w.color=(.03,.028,.026)
def mat(c,rough=.4,metal=0,coat=0,tex=None,scale=(1,1,1),sat=1,val=1,bump=0):
    m=bpy.data.materials.new('m'); m.use_nodes=True; t=m.node_tree; b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=lin(c); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.06
    if tex:
        d=f'{MAT}/{tex}'; pre=next(f for f in os.listdir(d) if f.endswith('_Color.jpg'))[:-10]; c_=t.nodes.new('ShaderNodeTexCoord'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=scale; t.links.new(c_.outputs['Object'],mp.inputs[0])
        def im(k,cs): i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(f'{d}/{pre}_{k}.jpg'); i.image.colorspace_settings.name=cs; i.projection='BOX'; i.projection_blend=.3; t.links.new(mp.outputs[0],i.inputs[0]); return i
        h=t.nodes.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value=sat; h.inputs['Value'].default_value=val; t.links.new(im('Color','sRGB').outputs[0],h.inputs['Color']); x=t.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; t.links.new(h.outputs[0],x.inputs[6]); x.inputs[7].default_value=lin(c); t.links.new(x.outputs[2],b.inputs['Base Color'])
        if bump: n=t.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value=bump; t.links.new(im('NormalGL','Non-Color').outputs[0],n.inputs['Color']); t.links.new(n.outputs[0],b.inputs['Normal'])
    return m
def lathe(p,m,n=96):
    v=[];f=[]
    for r,z in p:
        for i in range(n): a=2*math.pi*i/n; v.append((r*math.cos(a),r*math.sin(a),z))
    for j in range(len(p)-1):
        for i in range(n): k=(i+1)%n; f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    me=bpy.data.meshes.new('l'); me.from_pydata(v,[],f); me.materials.append(m); [setattr(q,'use_smooth',True) for q in me.polygons]; o=bpy.data.objects.new('l',me); col.objects.link(o); return o
def area(loc,to,e,c,sx,sy):
    l=bpy.data.lights.new('a','AREA'); l.energy=e; l.color=lin(c)[:3]; l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; o=bpy.data.objects.new('a',l); col.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def cam(loc,to,lens=50,ortho=None):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); col.objects.link(o); S.camera=o; o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); c.lens=lens; c.clip_start=.001
    if ortho: c.type='ORTHO'; c.ortho_scale=ortho
    return o
def shoot(name,w,h): S.render.resolution_x=w; S.render.resolution_y=h; S.render.filepath=f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True); print('HUD',name,flush=True)
CUES=dict(standard=(1.47,.0065,.0147,'#e8b98a','#1c1a18','#d9b36a','#f3dcb4','Wood067',1.0),lowSquirt=(1.47,.0059,.0147,'#3a3f46','#2a2f36','#c6ced6','#2a2d31',None,1),**{'break':(1.47,.0067,.0152,'#b8362a','#141212','#c9784a','#e2c79a','Wood067',1.3)},jump=(1.03,.0068,.0145,'#3f86ac','#16181a','#d8dcdf','#f3dcb4','Wood067',1.3))
for name,(L,tip,butt,wood,wrap,ring,shaft,wt,wv) in CUES.items():
    fresh(); at=lambda t: tip+(butt-tip)*t**.85; seg=lambda a,b,m,s=0:lathe([(at(a+(b-a)*i/24)+s,-(a+(b-a)*i/24)*L) for i in range(25)],m)
    mt=lambda c:mat(c,.2,1); wd=mat(wood,.25,0,1,wt,(9,9,2.2),1,wv*2.1) if wt else mat(wood,.3,.2,1); chalk=mat('#4f9fd0',.95); sh=mat(shaft,.3,0,.5,'WoodFloor040',(3,3,.5),.45,1.25) if shaft!='#2a2d31' else mat(shaft,.28,.1,.8)
    lathe([(1e-5,.0022),(tip*.55,.0016),(tip*.9,.0004),(tip,-.001),(tip,-.0125)],chalk); lathe([(tip+.0001,-.0125),(tip+.0001,-.0145)],mat('#1d3f58',.6)); seg(.0099,.027,mat('#f4eee0',.25,0,.6)); seg(.027,.52,sh)
    seg(.52,.529,mt(ring),.0004); seg(.529,.538,mat('#f1ead8',.25,0,.7),.0002); seg(.538,.546,mt(ring),.0004); seg(.546,.68,wd); seg(.68,.688,mt(ring),.0005); seg(.688,.88,mat(wrap,.85,0,0,'Fabric030',(26,26,26),0,1.4,1.0),.0005); seg(.88,.888,mt(ring),.0005); seg(.888,.965,wd); seg(.965,.973,mt(ring),.0005); seg(.973,1,mat('#0c0b0a',.6),.0004)
    if wt: # inlaid points running up from the joint of the butt
        for q in range(4):
            a=q*H+.785; r=at(.62)+.00025; pts=[]; n=14
            v=[];f=[]
            for i in range(n+1): t=.68-.115*i/n; w=.34*(1-i/n)+.004; rr=at(t)+.00022; v+=[(rr*math.cos(a-w),rr*math.sin(a-w),-t*L),(rr*math.cos(a),rr*math.sin(a),-t*L),(rr*math.cos(a+w),rr*math.sin(a+w),-t*L)]
            for i in range(n): k=i*3; f+=[(k,k+1,k+4,k+3),(k+1,k+2,k+5,k+4)]
            me=bpy.data.meshes.new('p'); me.from_pydata(v,[],f); me.materials.append(mat('#f1ead8',.25,0,1)); [setattr(z,'use_smooth',True) for z in me.polygons]; o=bpy.data.objects.new('p',me); col.objects.link(o)
    # laid flat, seen from the player's own eyes: the butt is near and wide, the tip far and thin
    root=bpy.data.objects.new('r',None); col.objects.link(root)
    for o in list(col.objects):
        if o.type=='MESH': o.parent=root
    root.rotation_euler=(-H,0,0) # tip now points along +y, body runs to -y
    area((-.5,-.6,.7),(0,-.7,0),15,'#fff1dc',.18,1.9); area((.6,-.7,.35),(0,-.7,0),6,'#ffd9b0',.12,1.9); area((0,-.6,1.2),(0,-.7,0),3,'#ffffff',.5,1.6)
    c=cam((0,-L-.62,.62),(0,-L*.62,0),50); S.render.resolution_x=220; S.render.resolution_y=1600; c.data.sensor_fit='VERTICAL'; c.data.sensor_height=24; c.data.lens=27
    from bpy_extras.object_utils import world_to_camera_view as wv_
    for _ in range(14): # frame it so the tip touches the top edge and the butt runs off the bottom
        bpy.context.view_layer.update(); a=wv_(S,c,Vector((0,.003,0))).y; b=wv_(S,c,Vector((0,-L,.0))).y; c.data.lens*=.94/max(.05,a-b)*1.0 if abs(a-b-.94)>.004 else 1; c.data.shift_y+=((a+b)/2-.5)*1.0
    shoot('cue_'+name,220,1600)
# cue ball: six red dots, soft lamp reflections
fresh(); R=.028575; me=bpy.data.meshes.new('s'); import bmesh; bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=128,v_segments=64,radius=R); bm.to_mesh(me); [setattr(p,'use_smooth',True) for p in me.polygons]; b=bpy.data.objects.new('s',me); col.objects.link(b)
m=mat('#fbf6ea',.12,0,1); t=m.node_tree; bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED'); bs.inputs['Subsurface Weight'].default_value=.25; bs.inputs['Subsurface Radius'].default_value=(.004,.003,.002); g=t.nodes.new('ShaderNodeNewGeometry'); prev=None
for d in((.62,-.55,.5),(-.72,-.52,-.42),(.3,-.5,-.86)):
    v=Vector(d).normalized(); n=t.nodes.new('ShaderNodeVectorMath'); n.operation='DOT_PRODUCT'; n.inputs[1].default_value=v; t.links.new(g.outputs['Normal'],n.inputs[0]); q=t.nodes.new('ShaderNodeMath'); q.operation='GREATER_THAN'; q.inputs[1].default_value=.9945; t.links.new(n.outputs['Value'],q.inputs[0])
    if prev: s=t.nodes.new('ShaderNodeMath'); s.operation='MAXIMUM'; t.links.new(prev.outputs[0],s.inputs[0]); t.links.new(q.outputs[0],s.inputs[1]); prev=s
    else: prev=q
x=t.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.inputs[6].default_value=lin('#fbf6ea'); x.inputs[7].default_value=lin('#a81d18'); t.links.new(prev.outputs[0],x.inputs[0]); t.links.new(x.outputs[2],bs.inputs['Base Color']); me.materials.append(m)
for px in(-.17,0,.17): area((px-.05,-.12,.3),(0,0,0),1.0,'#fff4e4',.05,.05)
area((-.35,-.4,.12),(0,0,0),2.4,'#fff6ea',.3,.3); area((.4,-.2,-.05),(0,0,0),.35,'#3f86c4',.4,.3); cam((0,-.5,0),(0,0,0),ortho=R*2.02); shoot('ball',512,512)
# chalk cube, worn in the middle
fresh(); import random; random.seed(4)
bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=40,use_grid_fill=True)
for v in bm.verts:
    c_=v.co
    if c_.z>.49: d=math.hypot(c_.x,c_.y); v.co.z-=max(0,.26*(1-(d/.4)**2)) if d<.4 else 0; v.co.z+=random.uniform(-.006,.006)
me=bpy.data.meshes.new('c'); bm.to_mesh(me); [setattr(p,'use_smooth',True) for p in me.polygons]; o=bpy.data.objects.new('c',me); col.objects.link(o); me.materials.append(mat('#2f7fb6',.95)); me.materials.append(mat('#16324a',.7)); me.materials.append(mat('#d9b36a',.5))
for p in me.polygons:
    if abs(p.normal.z)<.5: p.material_index=2 if -.12<p.center.z<-.02 else 1
b=o.modifiers.new('b','BEVEL'); b.width=.02; b.segments=3; b.limit_method='ANGLE'; b.angle_limit=1.2; area((-2,-2,4),(0,0,0),260,'#fff1dc',1.4,1.4); area((3,-1,1.4),(0,0,0),50,'#ffd0a0',1,1); cam((-1.7,-3.1,2.9),(0,0,-.08),ortho=1.75); shoot('chalk',384,384)
