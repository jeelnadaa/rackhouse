# bash render_rooms.sh <materials dir> <work dir> <web asset dir>
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"; H=$(cygpath -m "$(cd "$(dirname "$0")"; pwd)"); mkdir -p "$2" "$3"
for r in rackhouse cornerbar basement arena rooftop snookerclub; do "$B" -b --factory-startup -P $H/rooms.py -- $r "$(cygpath -m "$2")" "$(cygpath -m "$1")" 4096 110 > "$2/$r.log" 2>&1
python - "$2" "$3" $r <<'P'
import sys; from PIL import Image
w,o,r=sys.argv[1:]; i=Image.open(f'{w}/{r}.png').convert('RGB'); i.save(f'{o}/{r}.webp',quality=84,method=6); i.resize((2048,1024),Image.LANCZOS).save(f'{o}/{r}_s.webp',quality=80,method=6)
import numpy as np; d=np.asarray(Image.open(f'{w}/{r}_depth.png')).astype(float); d=d/65535 if d.max()>255 else d/255; 
v=np.clip(d,0,1)**.5; e=v.copy()
# grow near things by a pixel, so their edges stay with them instead of stretching into the wall behind
for a in(-1,0,1):
    for b in(-1,0,1): e=np.maximum(e,np.roll(np.roll(v,a,0),b,1))
q=(np.where(e-v>.03,e,v)*65535).astype('uint16'); Image.fromarray(np.dstack([q>>8,q&255,q*0]).astype('uint8')).save(f'{o}/{r}_d.png',optimize=True)
P
done; echo rooms finished
