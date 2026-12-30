import sys,functools,threading,http.server
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
root,out=sys.argv[1],sys.argv[2]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
class Srv(http.server.ThreadingHTTPServer): request_queue_size=128
srv=Srv(('127.0.0.1',0),functools.partial(H,directory=root)); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'
J=[('home','Main',1440,900,[]),('home_play','Main',1440,900,['Play']),('home_friends','Main',1440,900,['Friends']),('home_1920','Main',1920,1080,[]),('home_tab','Main',1024,768,['Rooms']),('home_ipad','Main',768,1024,[]),
('phone','PhoneHome',390,844,[]),('phone_play','PhoneHome',390,844,['Play']),('phone_320','PhoneHome',320,568,[]),('set','Settings',1440,900,[]),('set_sound','Settings',1440,900,['Sound']),('set_controls','Settings',1440,900,['Controls']),('set_table','Settings',1024,768,['Table']),('set_access','Settings',1440,900,['Accessibility']),
('pset','PhoneSettings',390,844,[]),('pset_g','PhoneGraphics',390,844,[]),('pset_c','PhoneSettings',320,568,['Controls']),('table','Table',1440,900,[]),('ptable','PhoneTable',390,844,[])]
def run(j):
    n,f,w,h,cl=j
    with sync_playwright() as p:
        b=p.chromium.launch(); pg=b.new_page(viewport={'width':w,'height':h}); er=[]
        pg.on('console',lambda m:er.append(m.text) if m.type=='error' else None); pg.on('pageerror',lambda e:er.append(str(e)))
        pg.goto(U+f+'.dc.html'); pg.wait_for_selector('.rk'); pg.wait_for_load_state('networkidle')
        for c in cl: pg.locator('button',has_text=c).first.click(); pg.wait_for_timeout(350)
        pg.evaluate('document.fonts.ready'); pg.screenshot(path=f'{out}/{n}.png',animations='disabled')
        r=pg.evaluate('''()=>{const W=innerWidth,o=[];if(document.documentElement.scrollWidth>W)o.push('page wider: '+document.documentElement.scrollWidth);
        for(const e of document.querySelectorAll('button,a,input,h1,h2,p,strong,small,span,b,legend')){const r=e.getBoundingClientRect();if(!r.width||getComputedStyle(e).clipPath!='none')continue;if(!e.closest('.stage')&&(r.right>W+1||r.left<-1))o.push('off-screen '+e.tagName+' '+e.textContent.slice(0,20));if(e.matches('.cask')){const l=e.querySelector('b').getBoundingClientRect();if(l.width>r.width*.93)o.push('label too wide '+e.textContent)}else if(e.scrollWidth>e.clientWidth+2&&e.clientWidth&&getComputedStyle(e).display!='inline')o.push('overflow '+e.tagName+' '+e.textContent.slice(0,20))}
        for(const e of document.querySelectorAll('button,a,label')){const r=e.getBoundingClientRect();if(r.width&&(r.height<43||r.width<43))o.push('small target '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.slice(0,20))}
        if(document.body.innerText.includes('{{'))o.push('raw hole');return [...new Set(o)].slice(0,8)}'''); b.close()
        return n,er[:3],r
with ThreadPoolExecutor(5) as ex:
    for n,e,r in ex.map(run,J): print(n,'errors:',e,'issues:',r)
