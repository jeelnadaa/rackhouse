# Run from rooms.py with "bake": turns the room into one real-time mesh with its light baked into a picture.
# Writes <room>.glb (geometry only), <room>_light.exr, and for the rooftop a picture of the far city and sky.
import numpy as np, time
T0=time.time(); say=lambda *a: print('BAKE',ROOM,round(time.time()-T0,1),*a,flush=True)
S.render.engine='CYCLES'; prefs=bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type='OPTIX'; prefs.refresh_devices()
for d in prefs.devices: d.use=d.type=='OPTIX'
S.cycles.device='GPU'; S.cycles.samples=SPP; S.cycles.max_bounces=6; S.cycles.caustics_reflective=False; S.cycles.caustics_refractive=False; S.cycles.sample_clamp_indirect=4
if S.world is None: w=bpy.data.worlds.new('w'); S.world=w; w.color=(.002,.002,.003)
if ROOM=='rooftop':
    # everything further than 30 m is a picture: at that distance nothing moves as you walk round the table
    far=[o for o in col.objects if o.type!='LIGHT' and o.location.xy.length>30]; near=[o for o in col.objects if o.type!='LIGHT' and o not in far]
    for o in near: o.hide_render=True
    c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); col.objects.link(co); S.camera=co; co.location=(0,0,1.35); co.rotation_euler=(H,0,0); c.type='PANO'
    try: c.panorama_type='EQUIRECTANGULAR'
    except Exception: c.cycles.panorama_type='EQUIRECTANGULAR'
    k=S.cycles.samples; S.cycles.samples=40; S.cycles.use_denoising=True; S.view_settings.view_transform='Standard'; S.view_settings.exposure=0; S.render.resolution_x=4096; S.render.resolution_y=2048; S.render.image_settings.file_format='PNG'; S.render.filepath=f'{OUT}/{ROOM}_sky.png'; bpy.ops.render.render(write_still=True); S.cycles.samples=k; S.cycles.use_denoising=False; say('sky')
    for o in near: o.hide_render=False
    for o in far: o.hide_render=True; bpy.data.objects.remove(o)
    bpy.data.objects.remove(co)
dg=bpy.context.evaluated_depsgraph_get(); parts=[]; src=[o for o in col.objects if o.type in('MESH','CURVE','FONT')]; hidden=[o for o in src if not o.visible_camera]
def look(m):
    """What the game needs to know about a material."""
    if 'info' in m: return json.loads(m['info'])
    b=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None); g=lambda k:b.inputs[k].default_value; e=g('Emission Strength'); base=[*g('Base Color')][:3]; art=next((n for n in m.node_tree.nodes if n.type=='VALTORGB'),None)
    return dict(kind='glow' if e>3 or (e>0 and sum(base)<.01) else 'glass' if g('Transmission Weight')>.3 else 'metal' if g('Metallic')>.5 else 'art' if art else 'gloss' if g('Roughness')<.45 else 'matt',col=base,rough=g('Roughness'),em=[v*e for v in [*g('Emission Color')][:3]],art=[[*q.color][:3] for q in art.color_ramp.elements] if art else None)
def keyof(i): return 'T:'+json.dumps([i[k] for k in('tex','scale','tint','rough','bump','sat','val','mix')]) if 'tex' in i else 'P:'+i['kind']
keys={}; tris=0
for o in src:
    if o in hidden: continue
    me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg); mw=o.matrix_world
    if not len(me.polygons): continue
    mat=(o.data.materials[0] if len(o.data.materials) else None) or BLK; i=look(mat); k=keyof(i); keys.setdefault(k,i); nl=len(me.loops); li=np.empty(nl,'i4'); me.loops.foreach_get('vertex_index',li); co=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); s_=np.array(o.scale); uv=np.zeros((nl,2),'f4')
    if 'tex' in i:
        # the same box mapping as the material uses in Blender, done once and stored
        a=i['rot']; R=np.array([[math.cos(a),-math.sin(a),0],[math.sin(a),math.cos(a),0],[0,0,1]]); q=co@R.T/i['scale']
        for p in me.polygons:
            n=np.abs(R@np.array(p.normal)); ax=int(np.argmax(n)); l=np.arange(p.loop_start,p.loop_start+p.loop_total); w_=q[li[l]]; uv[l]=w_[:,(1,2)] if ax==0 else w_[:,(0,2)] if ax==1 else w_[:,(0,1)]
    elif i['kind']=='art':
        lo,hi=co.min(0),co.max(0)
        for p in me.polygons: l=np.arange(p.loop_start,p.loop_start+p.loop_total); w_=(co[li[l]]-lo)/np.maximum(hi-lo,1e-5); uv[l]=w_[:,(0,2)]
    while len(me.uv_layers): me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap').data.foreach_set('uv',uv.ravel()); me.uv_layers.new(name='lm')
    for a in [a for a in me.color_attributes]: me.color_attributes.remove(a)
    ca=me.color_attributes.new('Col','FLOAT_COLOR','CORNER'); c4=[1,1,1,1] if 'tex' in i else [*(i['em'] if i['kind']=='glow' else i['col']),1]
    if 'em' in i and i['kind']!='glow' and sum(i['em'])>0: c4=[a+b for a,b in zip(c4,[*i['em'],0])]
    if i.get('kind')=='glow': m_=max(max(c4[:3]),1e-6); q_=min(1,max(.22,m_/9)); c4=[c4[0]/m_*q_,c4[1]/m_*q_,c4[2]/m_*q_,1] # dim things such as a television stay dim
    if i.get('kind')=='art': c4=[1,1,1,1]
    ca.data.foreach_set('color',np.tile(np.array(c4,'f4'),nl)); me.materials.clear(); me.materials.append(mat); me.transform(mw); n=bpy.data.objects.new('p',me); n['k']=k; parts.append((n,k)); tris+=sum(len(p.vertices)-2 for p in me.polygons)
for o in src:
    if o not in hidden: bpy.data.objects.remove(o)
for n,_ in parts: col.objects.link(n)
say('parts',len(parts),'tris',tris,'groups',len(keys)); slotkey={n.data.materials[0].name:k for n,k in parts}
bpy.ops.object.select_all(action='DESELECT')
for n,_ in parts: n.select_set(True)
J=parts[0][0]; bpy.context.view_layer.objects.active=J; bpy.ops.object.join(); me=J.data; say('joined',len(me.vertices)); me.uv_layers['lm'].active=True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=0,area_weight=0,scale_to_bounds=False); say('unwrapped')
bpy.ops.object.mode_set(mode='OBJECT')
# give surfaces near the table more of the picture than the far corners and the ceiling
uvl=me.uv_layers['lm']; U=np.empty(len(me.loops)*2,'f4'); uvl.data.foreach_get('uv',U); U=U.reshape(-1,2); VI=np.empty(len(me.loops),'i4'); me.loops.foreach_get('vertex_index',VI); CO=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',CO); CO=CO.reshape(-1,3)
F=[(p.loop_start,p.loop_total,p.material_index) for p in me.polygons]; par=list(range(len(F))); 
def find(a):
    while par[a]!=a: par[a]=par[par[a]]; a=par[a]
    return a
seen={}
for f,(s0,t,_) in enumerate(F):
    for l in range(s0,s0+t):
        key=(int(VI[l]),round(float(U[l,0]),5),round(float(U[l,1]),5)); g=seen.get(key)
        if g is None: seen[key]=f
        else: par[find(f)]=find(g)
isl={}
for f in range(len(F)): isl.setdefault(find(f),[]).append(f)
glow={j for j,m in enumerate(me.materials) if keys[slotkey[m.name]].get('kind') in('glow','glass','metal')}
for fs in isl.values():
    L=np.concatenate([np.arange(F[f][0],F[f][0]+F[f][1]) for f in fs]); P_=CO[VI[L]]; d=np.linalg.norm(P_[:,:2],axis=1).min(); size=np.ptp(P_,axis=0).max(); k=1.25 if d<3 else .85 if d<5 else .6
    if P_[:,2].min()>2.3: k*=.5
    if size<.12: k*=.7
    if F[fs[0]][2] in glow: k=.02
    c=U[L].mean(0); U[L]=c+(U[L]-c)*k
uvl.data.foreach_set('uv',U.ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.0009,shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); say('packed',len(isl),'islands')
img=bpy.data.images.new('lm',WID,WID,float_buffer=True,alpha=False)
for m in me.materials:
    n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=img; m.node_tree.nodes.active=n
    for q in m.node_tree.nodes: q.select=q==n
bpy.ops.object.select_all(action='DESELECT'); J.select_set(True); bpy.context.view_layer.objects.active=J; b=S.render.bake; b.use_pass_direct=True; b.use_pass_indirect=True; b.use_pass_color=False; b.margin=6; b.margin_type='EXTEND'
bpy.ops.object.bake(type='DIFFUSE'); say('baked'); px=np.empty(WID*WID*4,'f4'); img.pixels.foreach_get(px); np.save(f'{OUT}/{ROOM}_light.npy',px.reshape(WID,WID,4)[::-1,:,:3].astype('f2'))
# one material per look, so the whole room takes about a dozen draw calls
names=list(keys); new=[]
for j,k in enumerate(names): m=bpy.data.materials.new(f'm{j}'); m.use_nodes=True; i=dict(keys[k]); m['look']=json.dumps(i); new.append(m)
idx=np.empty(len(me.polygons),'i4'); me.polygons.foreach_get('material_index',idx); remap=np.array([names.index(slotkey[m.name]) for m in me.materials]); me.materials.clear()
for m in new: me.materials.append(m)
me.polygons.foreach_set('material_index',remap[idx]); me.update()
for o in hidden: bpy.data.objects.remove(o)
J.name=ROOM; bpy.ops.export_scene.gltf(filepath=f'{OUT}/{ROOM}.glb',use_selection=True,export_materials='EXPORT',export_extras=True,export_texcoords=True,export_normals=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_yup=True,export_apply=False); say('done')
