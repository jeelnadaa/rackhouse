import sys,functools,threading,http.server
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
class Srv(http.server.ThreadingHTTPServer): request_queue_size=128
srv=Srv(('127.0.0.1',0),functools.partial(H,directory=sys.argv[1])); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'
out=sys.argv[2] if len(sys.argv)>2 else None
ok=bad=0
def t(n,c,info=''):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FAIL',n,info)
RUN="()=>document.getAnimations().filter(a=>a.playState==='running').length"
css=lambda pg,sel,prop,ps=None: pg.evaluate("([s,p,x])=>getComputedStyle(document.querySelector(s),x)[p]",[sel,prop,ps])
with sync_playwright() as p:
    b=p.chromium.launch()
    # entrance
    pg=b.new_page(viewport={'width':1440,'height':900}); er=[]; pg.on('pageerror',lambda e:er.append(str(e)))
    pg.goto(U+'Main.dc.html'); pg.wait_for_selector('.dark')
    names=pg.evaluate("()=>[...new Set(document.getAnimations().map(a=>a.animationName).filter(Boolean))]"); t('M-01 opening runs',{'dark','on','sign','spray','rise'}<=set(names),names); t('M-02 room is alive',{'breathe','drift'}<=set(names),names)
    # freeze the opening at set moments
    if out:
        for ms in (150,420,760,1300):
            pg.evaluate("m=>document.getAnimations().forEach(a=>{if(['dark','on','sign','spray','rise'].includes(a.animationName)){a.pause();a.currentTime=m}})",ms); pg.screenshot(path=f'{out}/m_open_{ms}.png')
        pg.evaluate("()=>document.getAnimations().forEach(a=>{if(a.playState=='paused')a.finish()})")
    pg.wait_for_timeout(1500); t('opening ends clear',float(css(pg,'.dark','opacity'))==0 and float(css(pg,'.sign','opacity'))==1)
    # barrel hover and press
    k=pg.get_by_role('button',name='Practice',exact=True); k.hover(); pg.wait_for_timeout(700)
    t('M-04 barrel rolls',k.locator('.roll').evaluate('e=>getComputedStyle(e).rotate')=='-12deg'); t('M-04 chalk ring drawn',k.locator('.ring circle').first.evaluate('e=>parseFloat(getComputedStyle(e).strokeDashoffset)')==0)
    if out: pg.screenshot(path=f'{out}/m_hover.png')
    pg.mouse.down(); pg.wait_for_timeout(110); t('M-04 barrel presses in',abs(float(k.evaluate('e=>getComputedStyle(e).scale'))-.93)<.01); t('M-09 dust on tap',pg.locator('.puff i').count()==18 and any(n.startswith('dust') for n in pg.evaluate("()=>document.getAnimations().map(a=>a.animationName||'')")))
    if out: pg.screenshot(path=f'{out}/m_tap.png')
    if out: pg.evaluate("()=>document.getAnimations().forEach(a=>{if((a.animationName||'').startsWith('dust')){a.pause();a.currentTime=190}})"); pg.screenshot(path=f'{out}/m_dust.png'); pg.evaluate("()=>document.getAnimations().forEach(a=>{if((a.animationName||'').startsWith('dust'))a.finish()})")
    pg.mouse.up(); pg.wait_for_timeout(60); n1=pg.evaluate("()=>document.getAnimations().map(a=>a.animationName||'')"); t('M-06 panel slides in','sheet' in n1 and any(x.startswith('slide') for x in n1),n1)
    if out: pg.screenshot(path=f'{out}/m_panel.png')
    pg.wait_for_timeout(600); pg.keyboard.press('Escape'); pg.wait_for_timeout(60); t('M-06 panel slides out',pg.locator('.sheet.out').count()==1); pg.wait_for_timeout(300); t('Escape closes',pg.locator('.sheet').count()==0)
    # switching barrels quickly must not lose the new panel
    pg.get_by_role('button',name='Friends').click(); pg.get_by_role('button',name='Close').click(); pg.wait_for_timeout(40); pg.get_by_role('button',name='Rooms').click(); pg.wait_for_timeout(500); t('fast switching keeps the panel',pg.locator('.sheet h2').inner_text().lower()=='rooms'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # button, pointer light, lean
    pg.locator('.now').hover(); pg.wait_for_timeout(750); t('M-05 button lifts',css(pg,'.now','translate')=='0px -2px',css(pg,'.now','translate')); t('M-05 8-ball rolls',css(pg,'.eight','rotate')=='360deg')
    pg.mouse.move(200,200); pg.wait_for_timeout(600); l1=css(pg,'.stage','translate'); pg.mouse.move(1300,700); pg.wait_for_timeout(600); t('M-03 view leans',l1!=css(pg,'.stage','translate')); bx=pg.get_by_role('button',name='Play',exact=True).bounding_box(); t('barrels stay on screen when leaning',bx['x']>=0,bx); t('page never slides sideways',pg.evaluate("()=>document.querySelector('.rk').scrollLeft+document.documentElement.scrollLeft")==0); t('M-03 light follows',float(css(pg,'.torch','opacity'))==1)
    # pause
    pg.get_by_role('button',name='Pause background motion').click(); pg.wait_for_timeout(900); r=pg.evaluate("()=>document.getAnimations().filter(a=>a.playState==='running'&&a.effect.getTiming().iterations===Infinity).map(a=>a.animationName)"); t('pause stops everything that loops',not r,r); pg.get_by_role('button',name='Play background motion').click(); t('play resumes',pg.evaluate(RUN)>5)
    # smoothness
    f=pg.evaluate("()=>new Promise(r=>{const d=[];let l=performance.now(),n=0;const g=t=>{d.push(t-l);l=t;++n<90?requestAnimationFrame(g):r(d.slice(5).sort((a,b)=>a-b))};requestAnimationFrame(g)})"); t('frames stay smooth',f[int(len(f)*.95)]<34,f[int(len(f)*.95)]); print('95th percentile frame: %.1f ms (software rendering)'%f[int(len(f)*.95)])
    # settings
    pg.goto(U+'Settings.dc.html'); pg.wait_for_selector('.pill'); pg.wait_for_timeout(1500); y=lambda:pg.locator('.pill').bounding_box()['y']; y0=y(); pg.locator('.tab',has_text='Display').click(); pg.wait_for_timeout(90); ym=y(); pg.wait_for_timeout(600); y1=y(); t('M-08 highlight glides',y0<ym<y1,(y0,ym,y1)); t('M-08 highlight lands on tab',abs(y1-pg.locator('.tab',has_text='Display').bounding_box()['y'])<1.5)
    if out: pg.screenshot(path=f'{out}/m_set.png')
    s=pg.get_by_role('switch').first; q="e=>getComputedStyle(e.nextElementSibling,'::after').transform"; a=s.evaluate(q); s.click(); pg.wait_for_timeout(120); m=s.evaluate(q); pg.wait_for_timeout(500); z=s.evaluate(q); t('M-07 switch ball rolls',len({a,m,z})==3,(a,m,z))
    pg.get_by_role('button',name='Accessibility').click(); pg.wait_for_timeout(500); pg.get_by_role('switch',name='Reduce motion').click(); pg.wait_for_timeout(100); pg.get_by_role('button',name='Sound').first.click(); pg.wait_for_timeout(80); t('the Reduce motion setting works',pg.evaluate("()=>document.getAnimations().filter(a=>a.animationName).length")==0)
    t('no page errors',not er,er); pg.close()
    # reduced motion from the device
    c=b.new_context(viewport={'width':1440,'height':900},reduced_motion='reduce'); pg=c.new_page(); pg.goto(U+'Main.dc.html'); pg.wait_for_selector('.sign'); pg.wait_for_timeout(100)
    t('reduced: nothing animates',pg.evaluate("()=>document.getAnimations().filter(a=>a.animationName).length")==0); t('reduced: all visible',float(css(pg,'.dark','opacity'))==0 and float(css(pg,'.cask b','opacity'))==1)
    pg.get_by_role('button',name='Play',exact=True).click(); t('reduced: panel opens at once',pg.locator('.sheet').count()==1); t('reduced: ring still marks the choice',pg.locator('.cask[aria-expanded=true] .ring circle').first.evaluate('e=>parseFloat(getComputedStyle(e).strokeDashoffset)')==0); pg.get_by_role('button',name='Close').click(); t('reduced: closes at once',pg.locator('.sheet').count()==0); c.close()
    # touch
    c=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True); pg=c.new_page(); pg.goto(U+'PhoneHome.dc.html'); pg.wait_for_selector('.cask'); pg.wait_for_timeout(1500); t('touch: no lean on phones',css(pg,'.stage','scale')=='none')
    pg.get_by_role('button',name='Friends').tap(); pg.wait_for_timeout(60); t('touch: tap gives dust and a panel',pg.locator('.puff i').count()==18 and pg.locator('.sheet').count()==1)
    if out: pg.wait_for_timeout(500); pg.keyboard.press('Escape'); pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/m_phone.png')
    c.close(); b.close()
print('motion passed',ok,'failed',bad)
