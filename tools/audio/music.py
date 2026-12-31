# Three original pieces for the jukebox, written and played by this script. No samples.
# python tools/audio/music.py <out dir> [blues|jazz|soul]
import numpy as np,subprocess,sys,os,wave
SR=44100; out=sys.argv[1]; R=np.random.default_rng(5); hz=lambda m:440*2**((m-69)/12)
from scipy.signal import lfilter,butter,fftconvolve
def lp(x,f,o=2): b,a=butter(o,min(.99,f/(SR/2))); return lfilter(b,a,x)
def hp(x,f): b,a=butter(2,f/(SR/2),'high'); return lfilter(b,a,x)
def bp(x,lo,hi): b,a=butter(2,[lo/(SR/2),hi/(SR/2)],'band'); return lfilter(b,a,x)
def env(n,a,d): t=np.arange(n)/SR; return np.minimum(1,t/a)*np.exp(-t/d)
def rel(x,r=.03): n=min(len(x),int(r*SR)); x=x.copy(); x[-n:]*=np.linspace(1,0,n); return x
def pluck(m,d,bright=.5,damp=.996): # a plucked string
    f=hz(m); N=int(SR/f); n=int(d*SR); b=lp(R.uniform(-1,1,N),1200+7000*bright,1); x=np.zeros(n); x[:N]=b[:n]; a=np.zeros(N+2); a[0]=1; a[N]=-damp*.5; a[N+1]=-damp*.5; return rel(lfilter([1],a,x),.04)
def bass(m,d): f=hz(m); n=int(d*SR); t=np.arange(n)/SR; y=(np.sin(2*np.pi*f*t)+.42*np.sin(4*np.pi*f*t)*np.exp(-t/.25)+.16*np.sin(6*np.pi*f*t)*np.exp(-t/.12))*env(n,.006,.55); y[:900]+=lp(R.uniform(-1,1,900),900)*np.linspace(.5,0,900); return rel(np.tanh(y*1.2),.05)
def rhodes(m,d,v=.7): f=hz(m); n=int(d*SR); t=np.arange(n)/SR; return rel(np.sin(2*np.pi*f*t+v*1.5*np.exp(-t/.35)*np.sin(2*np.pi*f*t)+v*.5*np.exp(-t/.06)*np.sin(2*np.pi*f*14*t))*env(n,.003,1.3)*(1+.12*np.sin(2*np.pi*5.2*t)),.08)
def organ(m,d,v=.6): f=hz(m); n=int(d*SR); t=np.arange(n)/SR; w=.004*np.sin(2*np.pi*6.1*t); y=sum(a*np.sin(2*np.pi*f*k*t+w*k*6) for k,a in((.5,.6),(1,1),(1.5,.5),(2,.5),(3,.25),(4,.18))); return rel(y*np.minimum(1,t/.02)*v*(.85+.15*np.sin(2*np.pi*6.1*t)),.09)
def horn(m,d,v=.6): f=hz(m)*np.ones(int(d*SR)); t=np.arange(len(f))/SR; f*=1-.03*np.exp(-t/.04); f*=1+.006*np.sin(2*np.pi*5.4*t)*np.minimum(1,t/.35); p=2*np.pi*np.cumsum(f)/SR; y=sum(np.sin(k*p)/k**1.25*np.minimum(1,t/(.015*k)) for k in range(1,9)); return rel(lp(y,1900+1200*v)*np.minimum(1,t/.03)*v*.8+bp(R.normal(0,1,len(t)),1500,4000)*.012,.07)
def brush(d=.16): n=int(d*SR); return bp(R.normal(0,1,n),1800,7500)*env(n,.02,d*.4)
def snare(): n=int(.24*SR); t=np.arange(n)/SR; return bp(R.normal(0,1,n),900,8000)*np.exp(-t/.07)*.7+np.sin(2*np.pi*185*t)*np.exp(-t/.05)*.6
def kick(): n=int(.3*SR); t=np.arange(n)/SR; return np.sin(2*np.pi*(48*t+3.2*(1-np.exp(-t/.03))))*np.exp(-t/.11)
def hat(d=.05): n=int(max(.06,d*4)*SR); return hp(R.normal(0,1,n),7500)*np.exp(-np.arange(n)/SR/d)
def ride(): n=int(.7*SR); t=np.arange(n)/SR; return sum(np.sin(2*np.pi*f*t+R.uniform(0,6)) for f in(3170,4210,5330,6790,8120))*.16*np.exp(-t/.25)+hp(R.normal(0,1,n),6500)*np.exp(-t/.12)*.35
def clap(): n=int(.2*SR); y=np.zeros(n); [y.__setitem__(slice(k,None),y[k:]+bp(R.normal(0,1,n-k),900,3800)*np.exp(-np.arange(n-k)/SR/.03)) for k in(0,420,900)]; return y*.5
class Mix:
    def __init__(s,bpm,bars,beats=4,sw=0): s.b=60/bpm; s.n=int(bars*beats*s.b*SR); s.L=np.zeros(s.n+SR*4); s.Rr=np.zeros(s.n+SR*4); s.w=np.zeros(s.n+SR*4); s.sw=sw
    def at(s,beat,y,g=1,pan=0,wet=.15,loose=.006):
        f=beat%1; beat=beat+(s.sw if .4<f<.6 else 0); i=max(0,int(beat*s.b*SR+R.normal(0,loose)*SR)); g*=R.uniform(.9,1.06); y=y*g; s.L[i:i+len(y)]+=y*np.sqrt((1-pan)/2); s.Rr[i:i+len(y)]+=y*np.sqrt((1+pan)/2); s.w[i:i+len(y)]+=y*wet
    def save(s,name):
        n=int(1.7*SR); t=np.arange(n)/SR; out_=[]
        for ch,d in((s.L,0),(s.Rr,1)): ir=lp(np.random.default_rng(9+d).normal(0,1,n)*np.exp(-t/.42),4800); y=ch+fftconvolve(s.w,ir)[:len(ch)]*.035; y[:len(y)-s.n]+=y[s.n:]; out_.append(y[:s.n]) # the tail runs into the start, so it loops
        a=np.stack(out_,1); a=hp(a.T,32).T; a=np.tanh(a/np.percentile(np.abs(a),99.6)*.82); p=f'{out}/{name}.wav'; w=wave.open(p,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a*30000).astype('<i2').tobytes()); w.close(); subprocess.run(['ffmpeg','-y','-loglevel','error','-i',p,'-c:a','aac','-b:a','112k',f'{out}/{name}.m4a'],check=True); os.remove(p); print(name,round(s.n/SR,1),'s',os.path.getsize(f'{out}/{name}.m4a')//1024,'KB')
def blues(): # a slow shuffle in A, twelve bars, three times round
    m=Mix(86,36,sw=.17); roots=[45,45,45,45,50,50,45,45,52,50,45,52]; pent=[57,60,62,63,64,67,69,72,74,75,76]
    for c in range(3):
        k=5
        for b,r in enumerate(roots):
            o=(c*12+b)*4; walk=[0,4,7,9] if b%2==0 else [10,9,7,4]
            for q in range(4): m.at(o+q,bass(r-12+walk[q] if r-12+walk[q]>=28 else r+walk[q],m.b*1.05),.62,0,.05)
            for q in range(4):
                m.at(o+q,hat(.04),.12,.25); m.at(o+q+.5,hat(.03),.07,.25); m.at(o+q,pluck(r+(7 if q%2==0 else 9),m.b*.5,.35),.24,-.45,.1); m.at(o+q,pluck(r,m.b*.5,.3),.2,-.45,.1); m.at(o+q+.5,pluck(r+7,m.b*.3,.3),.14,-.45,.1)
            m.at(o,kick(),.7); m.at(o+2,kick(),.6); m.at(o+1,snare(),.3,.05,.3); m.at(o+3,snare(),.34,.05,.3)
            for n_ in(r+12+4,r+12+10,r+12+14 if b%3 else r+12+7): m.at(o+1.5,organ(n_,m.b*.35),.05,.5,.35)
            if c and b%4 in(0,1,3) or not c and b>7: # answering guitar line
                t=0
                while t<3.4:
                    s=R.choice([.5,.5,1,1.5]); k=int(np.clip(k+R.choice([-2,-1,-1,1,1,2]),0,10)); 
                    if R.random()<.8: m.at(o+t,pluck(pent[k],m.b*s*1.5,.75,.998),.34,.3,.45)
                    t+=s
    m.save('blues')
def jazz(): # a medium swing in B flat, with brushes and electric piano
    m=Mix(132,48,sw=.16); ch=[(58,'M'),(55,'7'),(60,'m'),(53,'7'),(62,'m'),(55,'7'),(60,'m'),(53,'7'),(58,'7'),(58,'7'),(51,'M'),(51,'m'),(62,'m'),(55,'7'),(60,'m'),(53,'7')]; sh=dict(M=(4,11,14,19),m=(3,10,14,17),**{'7':(4,10,14,21)}); sc=dict(M=(0,2,4,7,9,11),m=(0,2,3,5,7,10),**{'7':(0,2,4,7,9,10)}); mel=72
    for c in range(3):
        for b,(r,q_) in enumerate(ch):
            o=(c*16+b)*4; nx=ch[(b+1)%16][0]; t3=3 if q_=='m' else 4
            for q,i in enumerate((r-24,r-24+t3,r-24+7,nx-24+(1 if nx<r else -1))): m.at(o+q,bass(i if i>=28 else i+12,m.b*1.02),.6,-.05,.06)
            for q in range(4): m.at(o+q,ride(),.11,.35,.2); m.at(o+q,brush(m.b*.8),.1,-.2,.2)
            for q in(1.5,3.5): m.at(o+q,ride(),.07,.35,.2)
            for q in(1,3): m.at(o+q,hat(.03),.13,-.3); m.at(o+q,brush(.12),.16,-.1,.2)
            for q in((0,1.5),(.5,2.5),(1.5,3),(0,2.5))[R.integers(4)]:
                for n_ in sh[q_]: m.at(o+q,rhodes(r+n_-(12 if r+n_>76 else 0),m.b*1.1,.55),.12,.25,.3)
            if c!=2 or b<12: # a muted horn line that moves by step, resting every fourth bar
                if b%4!=3:
                    t=R.choice([0,.5,1])
                    while t<3.5:
                        s=R.choice([.5,.5,1,1,2]); ns=[r%12+x for x in sc[q_]]; al=[n for n in range(65,84) if (n-r)%12 in sc[q_]]; near=sorted(al,key=lambda n:abs(n-mel)+R.uniform(0,3)); mel=near[1] if near[0]==mel else near[0]
                        if R.random()<.8: m.at(o+t,horn(mel,m.b*s*.92,.5),.2,.05,.55)
                        t+=s
    m.save('jazz')
def soul(): # a warm groove in D minor
    m=Mix(98,40); ch=[(50,(3,7,10,14)),(55,(4,10,14,16)),(48,(4,7,11,14)),(53,(4,7,11,14)),(46,(4,7,11,14)),(52,(3,6,10,15)),(57,(4,7,10,13)),(50,(3,7,10,14))]; hook=[(0,69),(.75,72),(1.5,74),(2.5,72),(3,69)]
    for b in range(40):
        r,v=ch[b%8]; o=b*4; full=b>=4
        for t,n_,d in((0,0,.9),(1.5,0,.4),(2,7,.5),(2.75,10,.3),(3.25,12,.3),(3.75,-1,.25)): x=r-12+n_; m.at(o+t,bass(x if x>=28 else x+12,m.b*d*1.3),.66,0,.04)
        for t in(0,1.75,2.5): m.at(o+t,kick(),.8 if t!=1.75 else .5)
        for t in(1,3): m.at(o+t,snare(),.42,0,.35); full and m.at(o+t,clap(),.22,.15,.4)
        for e in range(8): m.at(o+e/2,hat(.03 if e%2==0 else .055),.13 if e%2==0 else .17,.3)
        for t,d in((0,1.4),(1.5,.4),(2.5,1.3)):
            for x in v: m.at(o+t,rhodes(r+x,m.b*d,.6),.13,-.25,.3)
        for t in(.5,1.5,2.5,3.5): full and [m.at(o+t,pluck(r+12+x,.09,.8),.16,.55,.15) for x in v[:3]]
        if b>=8 and b%8<6 and b%16<14:
            for t,n_ in hook: 
                y=n_+(0 if b%2==0 else -2 if b%4==1 else 3); w=min([z for z in range(60,82) if (z-r)%12 in (0,)+tuple(q%12 for q in v)],key=lambda z:abs(z-y)); m.at(o+t,horn(w,m.b*(.7 if t<2.5 else .9),.55),.17,-.05,.5); m.at(o+t,horn(w-12,m.b*.7,.4),.09,.1,.5)
        if b%8>=6:
            for x in v: m.at(o,organ(r+x,m.b*3.8,.5),.05,.4,.4)
    m.save('soul')
for k in(sys.argv[2:] or ['blues','jazz','soul']): globals()[k]()
