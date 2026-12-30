import sys,functools,threading,http.server
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
class Srv(http.server.ThreadingHTTPServer): request_queue_size=128
srv=Srv(('127.0.0.1',0),functools.partial(H,directory=sys.argv[1])); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'
ok=bad=0
def t(n,c):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FAIL',n)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900}); pg.set_default_timeout(4000); er=[]; pg.on('pageerror',lambda e:er.append(str(e)))
    def go(f): pg.goto(U+f+'.dc.html'); pg.wait_for_selector('.rk')
    go('Main')
    for n in ['Play','Friends','Practice','Rooms','Music']:
        pg.get_by_role('button',name=n,exact=True).click(); t('open '+n,pg.locator('.sheet h2').inner_text().lower()==n.lower()); pg.get_by_role('button',name='Close').click(); pg.locator('.sheet').wait_for(state='detached',timeout=1000); t('close '+n,True)
    pg.get_by_role('button',name='Play',exact=True).click(); pg.get_by_role('radio',name='Snooker').click(); t('snooker hides table sizes',pg.get_by_role('radio',name='9 ft').count()==0 and '12 ft' in pg.locator('.sheet').inner_text())
    pg.get_by_role('radio',name='Master').click(); t('level changes guideline','guideline on Off' in pg.locator('.sheet').inner_text()); pg.get_by_role('radio',name='Jun').click()
    pg.get_by_role('button',name='Close').click(); t('play now remembers setup','Snooker against Jun, Master' in pg.locator('.now').inner_text())
    pg.get_by_role('button',name='Play',exact=True).click(); pg.get_by_role('radio',name='Someone here').click(); t('same device hides AI choices',pg.get_by_role('radio',name='Rookie').count()==0)
    pg.get_by_role('link',name='Rack up').click(); pg.wait_for_url('**/Table.dc.html'); t('goes to placeholder',pg.get_by_text('Gameplay goes here').count()==1)
    pg.get_by_role('link',name='Settings').click(); pg.wait_for_url('**/Settings.dc.html'); pg.wait_for_selector('.rk')
    look=pg.evaluate('''()=>[...document.querySelectorAll('.seg input:checked')].map(i=>{let e=i.nextElementSibling;while(e.firstElementChild)e=e.firstElementChild;let b=e;while(getComputedStyle(b).backgroundColor==='rgba(0, 0, 0, 0)')b=b.parentElement;return [e.textContent,getComputedStyle(e).color,getComputedStyle(b).backgroundColor]})''')
    t('selected choices readable '+str(look),len(look)==3 and all(c=='rgb(23, 18, 15)' and g=='rgb(236, 238, 236)' for _,c,g in look))
    pg.get_by_role('radio',name='Low').click(); t('quality hint',pg.get_by_text('Stays on Low').count()==1); pg.get_by_role('button',name='Reset Graphics').click(); t('reset',pg.get_by_role('radio',name='Auto').is_checked())
    sw=pg.get_by_role('switch',name='Battery saver'); a=sw.is_checked(); sw.click(); t('switch flips',pg.get_by_role('switch',name='Battery saver').is_checked()!=a)
    for n in ['Sound','Controls','Table','Display','Accessibility','Help']: pg.get_by_role('button',name=n).first.click(); t('tab '+n,pg.locator('.main h2').inner_text().lower()==n.lower())
    pg.get_by_role('button',name='Clear my data').click(); t('wipe asks first',pg.get_by_text('cannot be undone').count()==1)
    pg.get_by_role('button',name='Sound').first.click(); s=pg.get_by_role('slider',name='Everything'); s.focus(); s.press('ArrowRight'); t('slider by keyboard',pg.locator('output').first.inner_text()=='81')
    pg.get_by_role('link',name='Back to the hall').click(); pg.wait_for_url('**/Main.dc.html'); t('back home',True)
    pg.set_viewport_size({'width':390,'height':844}); go('PhoneHome'); pg.get_by_role('link',name='Settings').click(); pg.wait_for_url('**/PhoneSettings.dc.html'); pg.wait_for_selector('.rk'); pg.get_by_role('button',name='Graphics').click(); t('phone defaults: people off',pg.get_by_role('radio',name='Off').is_checked()); t('phone auto = low',pg.get_by_text('Set to Low for this phone').count()==1); pg.get_by_role('button',name='All settings').click(); t('phone back to list',pg.get_by_role('button',name='Sound').is_visible())
    t('no page errors '+str(er),not er); b.close()
print('passed',ok,'failed',bad)
