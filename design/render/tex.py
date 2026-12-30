from PIL import Image, ImageDraw, ImageFont
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
C={1:(238,178,20),2:(20,60,160),3:(196,30,26),4:(74,34,120),5:(232,98,20),6:(12,98,58),7:(116,20,26),8:(14,14,16)}
W,H=2048,1024; iv=(240,234,218)
for n in range(16):
    im=Image.new('RGB',(W,H),iv); d=ImageDraw.Draw(im)
    if n:
        c=C[(n-1)%8+1] if n>8 else C[n]
        if n<=8: d.rectangle([0,0,W,H],fill=c)
        else: d.rectangle([0,int(H*.30),W,int(H*.70)],fill=c)
        f=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',150)
        for cx in (W//4,3*W//4):
            r=118; d.ellipse([cx-r,H//2-r,cx+r,H//2+r],fill=iv)
            s=str(n); b=d.textbbox((0,0),s,font=f); d.text((cx-(b[0]+b[2])/2,H//2-(b[1]+b[3])/2),s,font=f,fill=(16,16,18))
            if n in(6,9): d.rectangle([cx-42,H//2+66,cx+42,H//2+76],fill=(16,16,18))
    os.makedirs("tex",exist_ok=True); im.save(f'tex/b{n}.png')
