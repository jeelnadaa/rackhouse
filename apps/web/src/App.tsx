import { useEffect, useRef, useState } from 'react';
import { DEFAULTS } from '@rackhouse/rules';
import { still } from '@rackhouse/physics';
import { Home, setupFrom, type Panel, type PracticeId } from './ui/Home.tsx';
import { SettingsPage } from './ui/SettingsPage.tsx';
import { TableScreen } from './ui/TableScreen.tsx';
import { readLink } from './ui/ReplayStudio.tsx';
import type { Setup } from './game/game.ts';
import { sound } from './game/audio.ts';
import { settings } from './game/settings.ts';
import { Practice, type PracticeStart } from './ui/Practice.tsx';
import { Party } from './ui/Party.tsx';

type Screen = { at: 'home'; panel?: Panel; notice?: string } | { at: 'settings' } | { at: 'table'; setup: Setup; key: number } | { at: 'practice'; start: PracticeStart; key: number } | { at: 'party'; code: string | null; key: number };
const first = (): Screen => { const m = /^\/p\/([A-Za-z0-9]{6})\/?$/.exec(location.pathname); if (m) return { at: 'party', code: m[1].toUpperCase(), key: 1 }; const l = readLink(location.hash); if (l) return { at: 'practice', start: { id: l.kind === 'f' ? 'fun' : 'sandbox', shared: l.data }, key: 1 }; return { at: 'home' }; };
export function App() {
  const [s, setS] = useState<Screen>(first), n = useRef(1), go = (x: Screen) => { if (location.pathname !== '/' || location.hash) history.replaceState(null, '', '/'); setS(x); }, home = (panel?: Panel, notice?: string) => go({ at: 'home', panel, notice });
  useEffect(() => { const f = () => { const l = first(); if (l.at !== 'home') setS(l); }; addEventListener('hashchange', f); const vis = () => { if (!document.hidden && s.at !== 'home') sound.wake(); }; document.addEventListener('visibilitychange', vis); return () => { removeEventListener('hashchange', f); document.removeEventListener('visibilitychange', vis); }; }, [s.at]);
  // Phones play sideways. Where the browser allows it, hold the screen that way.
  useEffect(() => { if (!matchMedia('(pointer: coarse)').matches || s.at === 'home') return; const el = document.documentElement; const lock = async () => { try { if (!document.fullscreenElement) await el.requestFullscreen({ navigationUI: 'hide' }); await (screen.orientation as unknown as { lock(o: string): Promise<void> }).lock('landscape'); } catch { /* iPhones do not allow it; the turn-your-phone screen covers that */ } }; void lock(); }, [s.at]);
  const practice = (id: PracticeId) => go({ at: 'practice', start: { id }, key: ++n.current });
  return <>{s.at === 'home' && <Home first={s.panel} notice={s.notice} start={(setup) => go({ at: 'table', setup, key: ++n.current })} practice={practice} openSettings={() => go({ at: 'settings' })} party={() => go({ at: 'party', code: null, key: ++n.current })} join={(code) => go({ at: 'party', code, key: ++n.current })} />}{s.at === 'settings' && <SettingsPage back={() => home()} />}{s.at === 'table' && <TableScreen key={s.key} setup={s.setup} exit={() => home()} change={() => home('play')} tryShot={(shared) => go({ at: 'practice', start: { id: 'sandbox', shared }, key: ++n.current })} />}{s.at === 'practice' && <Practice key={s.key} start={s.start} exit={() => home('practice')} />}{s.at === 'party' && <Party key={s.key} code={s.code} exit={(why) => home(why ? undefined : 'friends', why)} />}
    <div className="turnit" role="alert"><div><svg viewBox="0 0 92 92" fill="none" stroke="#7cc0e8" strokeWidth="4" aria-hidden="true"><rect x="26" y="8" width="40" height="76" rx="7" /><path d="M41 76h10" strokeLinecap="round" /></svg>Turn your phone sideways to play</div></div></>;
}
void setupFrom; void DEFAULTS; void still; void settings;
