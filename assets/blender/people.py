# Makes one player: body, clothes, hair and a skeleton with fingers. Needs the MPFB add-on and the MakeHuman system assets (CC0).
# blender -b -P people.py -- <name> <out dir> [preview]
import bpy,sys,os,math,json
A=sys.argv[sys.argv.index('--')+1:]; NAME,OUT=A[:2]; PREV=len(A)>2
from bl_ext.user_default.mpfb.services.humanservice import HumanService as HS
from bl_ext.user_default.mpfb.services.locationservice import LocationService as LS
D=LS.get_user_data().replace('\\','/'); 
def P(g,a,w,m,h,race,skin,wear,hair,hairtint=(1,1,1),tint={},brow='eyebrow001',prop=.6): return dict(g=g,a=a,w=w,m=m,h=h,race=race,skin=skin,wear=wear,hair=hair,hairtint=hairtint,tint=tint,brow=brow,prop=prop)
C,E_,F=(0,1,0),(1,0,0),(0,0,1) # asian, caucasian, african shares are (a,c,f)
W=dict(
 nora =P(0,.86,.5,.45,.45,(0,1,0),'old_caucasian_female',['male_elegantsuit01','shoes04'],'bob02',(.86,.86,.9),{'male_elegantsuit01':(1.0,1.25,1.7)},'eyebrow005'),
 tico =P(1,.5,.62,.75,.3,(.25,.55,.2),'young_caucasian_male2',['male_casualsuit06','shoes05'],'short01',(.7,.6,.55),{'skin':(.86,.72,.6),'male_casualsuit06':(.95,.55,.3)},'eyebrow008'),
 priya=P(0,.5,.45,.45,.5,(.4,.45,.15),'young_asian_female',['male_casualsuit01','shoes01'],'braid01',(.8,.7,.7),{'skin':(.76,.6,.5),'male_casualsuit01':(1.0,.8,.72)},'eyebrow010'),
 ace  =P(1,.56,.45,.6,.5,(0,.1,.9),'middleage_african_male',['male_elegantsuit01','shoes03','fedora_cocked'],None,(1,1,1),{'male_elegantsuit01':(1.5,.9,.9),'fedora_cocked':(.8,.6,.55)},'eyebrow006'),
 silas=P(1,.9,.55,.4,.55,(0,1,0),'old_caucasian_male',['male_casualsuit03','shoes01'],'short02',(2.6,2.6,2.7),{'male_casualsuit03':(.9,1.05,.9)},'eyebrow012'),
 jun  =P(0,.46,.4,.5,.62,(1,0,0),'young_asian_female',['male_casualsuit05','shoes06'],'bob01',(1,1,1),{'male_casualsuit05':(1.0,1.05,1.3)},'eyebrow009'),
 you_a=P(1,.5,.45,.6,.55,(.33,.34,.33),'young_caucasian_male',['male_casualsuit06','shoes04'],'short04',(1,1,1),{'male_casualsuit06':(.34,.4,.46)}),
 you_b=P(0,.5,.45,.5,.5,(.33,.34,.33),'young_caucasian_female',['male_casualsuit06','shoes04'],'ponytail01',(.7,.6,.55),{'male_casualsuit06':(.34,.4,.46)},'eyebrow010'))[NAME]
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
b=HS.create_human(mask_helpers=True,detailed_helpers=True,extra_vertex_groups=True,feet_on_ground=True,scale=.1,macro_detail_dict=dict(gender=W['g'],age=W['a'],muscle=W['m'],weight=W['w'],proportions=W['prop'],height=W['h'],cupsize=.4,firmness=.6,race=dict(asian=W['race'][0],caucasian=W['race'][1],african=W['race'][2])))
rig=HS.add_builtin_rig(b,'game_engine'); parts=[]
def add(kind,sub,folder,label):
    f=f'{D}/{folder}/{sub}/{sub}.mhclo'; o=HS.add_mhclo_asset(f,b,asset_type=kind,subdiv_levels=0,material_type='MAKESKIN'); o['part']=label; parts.append((o,f'{D}/{folder}/{sub}',sub)); return o
for w in W['wear']: add('Clothes',w,'clothes','wear')
if W['hair']: add('Hair',W['hair'],'hair','hair')
add('Eyes','low-poly','eyes','eyes'); add('Eyebrows',W['brow'],'eyebrows','brow'); add('Eyelashes','eyelashes01','eyelashes','brow')
def texmat(n,img,tint=(1,1,1),alpha=False,rough=.8,nrm=None):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; bs=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED'); bs.inputs['Roughness'].default_value=rough
    if img:
        i=bpy.data.images.load(img); s=1024 if n in('skin',) else 512; 
        if max(i.size)>s: i.scale(s,s)
        import numpy as np; px=np.empty(len(i.pixels),'f4'); i.pixels.foreach_get(px); px=px.reshape(-1,4)
        if n=='wear' and os.path.basename(img).startswith('fedora')==False: pass
        k=np.array([*tint,1.0],'f4')
        if n=='wear' and 'casualsuit' in img and tint!=(1,1,1):
            # colour the shirt, leave the jeans alone
            rgb=px[:,:3]; jean=(rgb[:,2]>rgb[:,0]*1.12)&(rgb.max(1)<.85) if 'suit06' in img else np.zeros(len(rgb),bool); px[~jean]=np.clip(px[~jean]*k,0,1)
        else: px[:]=np.clip(px*k,0,1)
        i.pixels.foreach_set(px.ravel()); i.pack(); x=t.nodes.new('ShaderNodeTexImage'); x.image=i; t.links.new(x.outputs[0],bs.inputs['Base Color'])
        if alpha: t.links.new(x.outputs[1],bs.inputs['Alpha']); m.blend_method='CLIP'
    return m
sd=f"{D}/skins/{W['skin']}"; skin=texmat('skin',f"{sd}/"+next(f for f in os.listdir(sd) if 'diffuse' in f and f.endswith('.png')),W['tint'].get('skin',(1,1,1)),rough=.52)
b.data.materials.clear(); b.data.materials.append(skin); b['part']='skin'
for o,d,sub in parts:
    pn=o['part']; fs=[f for f in os.listdir(d) if f.endswith('.png') and 'normal' not in f and '_ao' not in f and 'bump' not in f and 'spec' not in f] if os.path.isdir(d) else []
    img=f'{d}/{fs[0]}' if fs else None
    if pn=='eyes': md=f'{D}/eyes/materials'; img=f'{md}/'+next(f for f in sorted(os.listdir(md)) if f.endswith('.png') and 'brown' in f)
    m=texmat(pn,img,W['hairtint'] if pn in('hair','brow') and pn!='brow' else W['tint'].get(sub,(1,1,1)),alpha=pn in('hair','brow','eyes'),rough={'hair':.55,'eyes':.12,'wear':.85}.get(pn,.8)); o.data.materials.clear(); o.data.materials.append(m)
def trim():
    # skin that clothes cover is never seen, and would poke through when the body bends
    from mathutils.bvhtree import BVHTree
    import bmesh
    V=[];F=[]
    for o,_,sub in parts:
        if o['part']!='wear' or 'fedora' in sub: continue
        n=len(V); V+=[o.matrix_world@v.co for v in o.data.vertices]; F+=[[n+i for i in p.vertices] for p in o.data.polygons]
    t=BVHTree.FromPolygons(V,F); bm=bmesh.new(); bm.from_mesh(b.data); bm.normal_update(); cov={v for v in bm.verts if t.ray_cast(b.matrix_world@v.co-v.normal*.004,v.normal,.06)[0] is not None}; deep=set(cov)
    for _ in range(2): deep={v for v in deep if all(e.other_vert(v) in deep for e in v.link_edges)}
    for v in cov-deep: v.co-=v.normal*.013
    f=[q for q in bm.faces if all(v in deep for v in q.verts)]; print('PEOPLE hidden skin removed',len(f),'of',len(bm.faces)); bmesh.ops.delete(bm,geom=f,context='FACES'); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bm.to_mesh(b.data); bm.free()
# freeze the shape and every mask, then cut the triangle count
bpy.context.view_layer.update(); objs=[o for o,_,_ in parts]+[b]
for o in objs:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    if o.data.shape_keys: bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
    for md in list(o.modifiers):
        if md.type in('MASK','SUBSURF'):
            if md.type=='SUBSURF': o.modifiers.remove(md); continue
            try: bpy.ops.object.modifier_apply(modifier=md.name)
            except Exception as e: print('PEOPLE',md.name,e)
    if o is b: trim()
    n=sum(len(p.vertices)-2 for p in o.data.polygons); cap={'skin':8000,'wear':9000,'hair':3500}.get(o['part'],9e9); 
    if o['part']=='wear' and 'shoes' in o.name: cap=1800
    if n>cap:
        # hands stay at full detail, because they are the closest thing to the camera
        g=o.vertex_groups.new(name='dec'); hands=[g_.index for g_ in o.vertex_groups if any(k in g_.name for k in('index','middle','ring_','pinky','thumb','hand_'))]
        for v in o.data.vertices: g.add([v.index],0.02 if any(q.group in hands and q.weight>.05 for q in v.groups) else 1,'REPLACE')
        d=o.modifiers.new('d','DECIMATE'); d.ratio=cap/n; d.vertex_group='dec'; d.use_collapse_triangulate=True; o.modifiers.move(len(o.modifiers)-1,0); bpy.ops.object.modifier_apply(modifier='d')
    for p in o.data.polygons: p.use_smooth=True
    for g in [g for g in o.vertex_groups if g.name not in rig.data.bones]: o.vertex_groups.remove(g)
    print('PEOPLE',NAME,o['part'],o.name,sum(len(p.vertices)-2 for p in o.data.polygons),flush=True)
os.makedirs(OUT,exist_ok=True); bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=f'{OUT}/{NAME}.glb',use_selection=True,export_animations=False,export_extras=True,export_yup=True,export_skins=True,export_morph=False,export_image_format='AUTO')
print('PEOPLE',NAME,'height',round(max((b.matrix_world@v.co).z for v in b.data.vertices),2),{k:[round(q,3) for q in rig.data.bones[k].head_local] for k in('hand_r','upperarm_r','index_01_r')},flush=True)
if PREV:
    S=bpy.context.scene; S.render.engine='CYCLES'; pf=bpy.context.preferences.addons['cycles'].preferences; pf.compute_device_type='OPTIX'; pf.refresh_devices(); [setattr(d,'use',d.type=='OPTIX') for d in pf.devices]; S.cycles.device='GPU'; S.cycles.samples=48; S.cycles.use_denoising=True
    from mathutils import Vector
    def ar(l,e,s): L=bpy.data.lights.new('a','AREA'); L.energy=e; L.size=s; o=bpy.data.objects.new('a',L); S.collection.objects.link(o); o.location=l; o.rotation_euler=(Vector((0,0,1.2))-Vector(l)).to_track_quat('-Z','Y').to_euler()
    ar((-2,-2.5,3),160,1.5); ar((2.5,-1.5,2),60,2); ar((0,2.5,2.5),80,1); w=bpy.data.worlds.new('w'); S.world=w; w.color=(.05,.05,.055)
    c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); S.collection.objects.link(co); S.camera=co; co.location=(0,-4.6,1.0); co.rotation_euler=(math.pi/2,0,0); c.lens=70; S.render.resolution_x=520; S.render.resolution_y=960; S.render.filepath=f'{OUT}/{NAME}.png'; bpy.ops.render.render(write_still=True)
