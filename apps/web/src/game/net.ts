import { PROTOCOL, type ToClient, type ToServer } from '@rackhouse/shared';
export type NetState = 'joining' | 'open' | 'lost' | 'ended';
const key = (c: string) => `rackhouse.party.${c}`;
/** Keeps one party connection alive, and quietly comes back after a dropout. */
export class Net {
  private ws?: WebSocket; private tries = 0; private done = false; private name: string; code: string | null; you = ''; private t = 0; private beat = 0; onMessage: (m: ToClient) => void = () => {}; onState: (s: NetState, why?: string) => void = () => {};
  constructor(code: string | null, name: string) { this.code = code; this.name = name; addEventListener('online', this.now); document.addEventListener('visibilitychange', this.now); this.open(); }
  private now = () => { if (!document.hidden && !this.done && (!this.ws || this.ws.readyState > 1)) { clearTimeout(this.t); this.open(); } };
  private open() {
    if (this.done) return; const base = (import.meta.env.VITE_SERVER as string | undefined) ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`, ws = (this.ws = new WebSocket(`${base}/ws?c=${this.code ?? 'new'}`)); this.onState(this.you ? 'lost' : 'joining'); const slow = setTimeout(() => { if (ws.readyState === 0) ws.close(); }, 8000);
    ws.onopen = () => { clearTimeout(slow); let token: string | undefined; if (this.code) try { token = JSON.parse(localStorage.getItem(key(this.code)) ?? 'null')?.token; } catch { /* first visit */ } ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, code: this.code, name: this.name, token } satisfies ToServer)); clearInterval(this.beat); this.beat = window.setInterval(() => this.send({ t: 'ping' }), 20000); };
    ws.onmessage = (e) => { let m: ToClient; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'welcome') { this.tries = 0; this.you = m.you; this.code = m.party.code; try { for (const k of Object.keys(localStorage)) if (k.startsWith('rackhouse.party.') && Date.now() - (JSON.parse(localStorage.getItem(k)!)?.at ?? 0) > 864e5) localStorage.removeItem(k); localStorage.setItem(key(m.party.code), JSON.stringify({ token: m.token, at: Date.now() })); } catch { /* private mode: they can still play */ } this.onState('open'); } if (m.t === 'bye') { this.done = true; this.onState('ended', m.why); ws.close(); return; } this.onMessage(m); };
    ws.onclose = () => { clearTimeout(slow); clearInterval(this.beat); if (this.done || ws !== this.ws) return; this.tries++; if (!this.you && this.tries > 3) { this.done = true; this.onState('ended', 'Could not reach the party server. Check your connection and try again'); return; } this.onState(this.you ? 'lost' : 'joining'); this.t = window.setTimeout(() => this.open(), Math.min(6000, 350 * 1.7 ** this.tries)); };
  }
  send(m: ToServer) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  leave() { this.send({ t: 'leave' }); if (this.code) try { localStorage.removeItem(key(this.code)); } catch { /* fine */ } this.close(); }
  close() { this.done = true; clearTimeout(this.t); clearInterval(this.beat); removeEventListener('online', this.now); document.removeEventListener('visibilitychange', this.now); setTimeout(() => this.ws?.close(), 60); }
}
