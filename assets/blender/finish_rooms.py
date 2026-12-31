# python finish_rooms.py <materials dir> <work dir> <web public dir> <room...>
# Turns what bake.py wrote into what the game downloads.
import sys,json,struct,os,subprocess,numpy as np
from PIL import Image,ImageFilter
MAT,W,PUB,*ROOMS=sys.argv[1:]; os.makedirs(f'{PUB}/rooms',exist_ok=True); os.makedirs(f'{PUB}/mats',exist_ok=True)
CLI=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../node_modules/@gltf-transform/cli/bin/cli.js')
for r in ROOMS:
    a=np.load(f'{W}/{r}_light.npy').astype('f4'); lum=a.max(2); hi=float(np.percentile(lum[lum>0],98.8)); 
    # stray bright dots from the path tracer: pull them down to what surrounds them
    from scipy.ndimage import median_filter
    m=np.dstack([median_filter(a[...,c],3) for c in range(3)]); ml=m.max(2); hot=lum>ml*1.6+.01; a[hot]=m[hot]; a=a*.4+m*.6
    v=np.clip(a/hi,0,1)**(1/2.2); im=Image.fromarray((v*255+.5).astype('uint8')); im.save(f'{PUB}/rooms/{r}_l.webp',quality=90,method=6); im.resize((1024,1024),Image.LANCZOS).save(f'{PUB}/rooms/{r}_ls.webp',quality=86,method=6)
    g=open(f'{W}/{r}.glb','rb').read(); n=struct.unpack('<I',g[12:16])[0]; j=json.loads(g[20:20+n]); looks=[json.loads(m['extras']['look']) for m in j['materials']]
    for l in looks: l['light']=hi
    for m,l in zip(j['materials'],looks):
        m['extras']={'look':l}; [m.pop(k,None) for k in('pbrMetallicRoughness','emissiveFactor','extensions')]
    for k in('extensionsUsed','images','textures','samplers'): j.pop(k,None)
    t=json.dumps(j,separators=(',',':')).encode(); t+=b' '*(-len(t)%4); rest=g[20+n:]; out=struct.pack('<4sII',b'glTF',2,20+len(t)+len(rest))+struct.pack('<I4s',len(t),b'JSON')+t+rest; open(f'{W}/{r}_t.glb','wb').write(out)
    subprocess.run(['node',CLI,'meshopt',f'{W}/{r}_t.glb',f'{PUB}/rooms/{r}.glb','--quantize-texcoord','14','--quantize-position','15'],check=True,stdout=subprocess.DEVNULL)
    subprocess.run(['node',CLI,'simplify',f'{W}/{r}_t.glb',f'{W}/{r}_v.glb','--ratio','0.3','--error','0.0022' if r=='rackhouse' else '0.0012'],check=True,stdout=subprocess.DEVNULL); subprocess.run(['node',CLI,'meshopt',f'{W}/{r}_v.glb',f'{PUB}/rooms/{r}_s.glb','--quantize-texcoord','14','--quantize-position','15'],check=True,stdout=subprocess.DEVNULL) # a lighter copy for Low
    if os.path.exists(f'{W}/{r}_sky.png'): s=Image.open(f'{W}/{r}_sky.png').convert('RGB'); s.save(f'{PUB}/rooms/{r}_sky.webp',quality=82,method=6); s.resize((2048,1024),Image.LANCZOS).save(f'{PUB}/rooms/{r}_skys.webp',quality=78,method=6)
    for l in looks:
        if 'tex' not in l: continue
        d=f"{MAT}/{l['tex']}"; pre=next(f for f in os.listdir(d) if f.endswith('_Color.jpg'))[:-10]; o=f"{PUB}/mats/{l['tex']}_{round(l['sat']*100)}.webp"
        if not os.path.exists(o):
            c=np.asarray(Image.open(f'{d}/{pre}_Color.jpg').convert('RGB').resize((1024,1024),Image.LANCZOS)).astype('f4'); y=c.max(2,keepdims=True); c=y+(c-y)*l['sat']; Image.fromarray(np.clip(c,0,255).astype('uint8')).save(o,quality=80,method=6)
        o=f"{PUB}/mats/{l['tex']}_n.webp"
        if not os.path.exists(o):
            # normal in red and blue, roughness in green: one download instead of two
            q=np.asarray(Image.open(f'{d}/{pre}_NormalGL.jpg').convert('RGB').resize((1024,1024),Image.LANCZOS)); f=np.asarray(Image.open(f'{d}/{pre}_Roughness.jpg').convert('L').resize((1024,1024),Image.LANCZOS)); Image.fromarray(np.dstack([q[...,0],f,q[...,1]])).save(o,quality=82,method=6)
    print(r,{k:os.path.getsize(f'{PUB}/rooms/{r}{k}')//1024 for k in('.glb','_l.webp','_ls.webp')},'KB, light up to',round(hi,2),len(looks),'materials')
