// Rackhouse on Cloudflare. The website is served as static files. Each party is one Durable Object, which runs the same room code as the Node server.
import { DurableObject } from 'cloudflare:workers';
import { decide, think, type ThinkOptions } from '@rackhouse/ai';
import { CODE_CHARS, PROTOCOL, type ToClient, type ToServer } from '@rackhouse/shared';
import { Room, TIMING, type Saved } from '../../server/src/room.ts';

export interface Env { PARTIES: DurableObjectNamespace<Party>; ASSETS: Fetcher; JOINS?: { limit(o: { key: string }): Promise<{ success: boolean }> } }
const CODE = /^[A-Z0-9]{6}$/, newCode = () => { const r = crypto.getRandomValues(new Uint32Array(6)); return [...r].map((n) => CODE_CHARS[n % CODE_CHARS.length]).join(''); };
/** Accept the connection only to say why it cannot stay, so the player reads a sentence and not an error code. */
const refuse = (why: string) => { const [client, server] = Object.values(new WebSocketPair()); server.accept(); server.send(JSON.stringify({ t: 'bye', why } satisfies ToClient)); server.close(1000, 'bye'); return new Response(null, { status: 101, webSocket: client }); };

export default {
  async fetch(q: Request, env: Env): Promise<Response> {
    const u = new URL(q.url); if (u.pathname === '/health') return Response.json({ ok: true }); if (u.pathname !== '/ws') return env.ASSETS.fetch(q);
    if (q.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('This address is for the game', { status: 426 });
    if (env.JOINS && !(await env.JOINS.limit({ key: q.headers.get('CF-Connecting-IP') ?? '?' })).success) return refuse('Too many tries. Wait a minute');
    const asked = (u.searchParams.get('c') ?? '').toUpperCase(); if (asked !== 'NEW') return CODE.test(asked) ? env.PARTIES.get(env.PARTIES.idFromName(asked)).fetch(new Request(`https://party/${asked}`, q)) : refuse('No party has that code. It may have ended');
    for (let i = 0; i < 8; i++) { const c = newCode(), r = await env.PARTIES.get(env.PARTIES.idFromName(c)).fetch(new Request(`https://party/${c}?new`, q)); if (r.status !== 409) return r; } return refuse('The hall is full. Try again soon');
  },
} satisfies ExportedHandler<Env>;

interface Seat { code: string; id?: string; fresh?: boolean }
export class Party extends DurableObject<Env> {
  private room: Room | null = null; private quota = new WeakMap<WebSocket, { n: number; t: number }>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
    // Waking up after a sleep or a restart: put the party back as it was, and everyone who is still connected back in their place
    void ctx.blockConcurrencyWhile(async () => { const s = await ctx.storage.get<Saved>('party'); if (!s) return; if (Date.now() - s.at > TIMING.idle) { await this.forget(); return; } this.open(s.party.code, s); for (const ws of ctx.getWebSockets()) { const a = ws.deserializeAttachment() as Seat | null; if (a?.id) this.room!.resume(a.id, this.sender(ws)); } });
  }
  private sends = new WeakMap<WebSocket, (m: ToClient) => void>();
  private sender(ws: WebSocket) { let f = this.sends.get(ws); if (!f) { f = (m) => { try { ws.send(JSON.stringify(m)); if (m.t === 'bye') ws.close(1000, 'bye'); } catch { /* they have gone */ } }; this.sends.set(ws, f); } return f; }
  private open(code: string, saved?: Saved) {
    const r = new Room(code, { think: async (s, o) => think(s, o as ThinkOptions), decide: async (s, o) => decide(s, o as ThinkOptions) }, TIMING, saved);
    r.onChange = () => { void this.ctx.storage.put('party', r.save()); void this.ctx.storage.setAlarm(Date.now() + (r.online ? TIMING.idle : TIMING.empty + 30_000)); }; r.onClose = () => { this.room = null; void this.forget(); }; this.room = r; return r;
  }
  /** Nothing about a party is kept once it is over. */
  private async forget() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async fetch(q: Request): Promise<Response> {
    const u = new URL(q.url), code = u.pathname.slice(1), fresh = u.searchParams.has('new'); if (fresh && this.room) return new Response(null, { status: 409 }); if (!fresh && !this.room) return refuse('No party has that code. It may have ended');
    const [client, server] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(server); server.serializeAttachment({ code, fresh } satisfies Seat); return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const send = this.sender(ws), now = Date.now(), b = this.quota.get(ws) ?? { n: 120, t: now }; b.n = Math.min(120, b.n + ((now - b.t) / 1000) * 50) - 1; b.t = now; this.quota.set(ws, b); if (b.n < 0) { if (b.n < -200) ws.close(4008, 'Too many messages'); return; }
    if (typeof raw !== 'string' || raw.length > 16_384) { ws.close(1009, 'Too big'); return; } let m: ToServer; try { m = JSON.parse(raw); } catch { send({ t: 'error', message: 'That message made no sense' }); return; } if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    const seat = ws.deserializeAttachment() as Seat; if (seat.id) { if (!this.room) { send({ t: 'bye', why: 'That party has ended' }); return; } try { this.room.handle(seat.id, m); } catch (e) { console.error('Room error', (e as Error).stack); send({ t: 'error', message: 'Something went wrong on the server' }); } if (m.t === 'leave') { ws.serializeAttachment({ code: seat.code } satisfies Seat); ws.close(1000, 'left'); } return; }
    if (m.t !== 'hello') return; if (m.v !== PROTOCOL) { send({ t: 'bye', why: 'The game has been updated. Refresh the page' }); return; } if (!this.room && !seat.fresh) { send({ t: 'bye', why: 'No party has that code. It may have ended' }); return; }
    const id = (this.room ?? this.open(seat.code)).join(String(m.name ?? ''), typeof m.token === 'string' ? m.token : undefined, send); if (id) ws.serializeAttachment({ code: seat.code, id } satisfies Seat);
  }
  webSocketClose(ws: WebSocket) { this.gone(ws); }
  webSocketError(ws: WebSocket) { this.gone(ws); }
  private gone(ws: WebSocket) { const a = ws.deserializeAttachment() as Seat | null; if (a?.id) this.room?.drop(a.id, this.sender(ws)); }
  async alarm() { const r = this.room; if (!r) { await this.forget(); return; } if (!r.online) r.close('Everyone left'); else if (Date.now() - r.touched > TIMING.idle - 5000) r.close('The party was idle for too long'); else await this.ctx.storage.setAlarm(r.touched + TIMING.idle); }
}
