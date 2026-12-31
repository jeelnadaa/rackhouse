// Where the time in a frame goes, in a match with people on High.  pnpm build, then node tools/lag.ts
import { chromium } from '@playwright/test';
import { startServer } from '../apps/server/src/server.ts';
const s = await startServer({ port: 0, web: 'apps/web/dist', data: 'tools/scratch/lag' });
for (const [gpu, extra] of [['default', []], ['fast card', ['--force_high_performance_gpu']]] as const) {
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...extra] });
  for (const [w, h, dpr] of [[1920, 1080, 1], [2560, 1440, 1]] as const) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }), p = await c.newPage(); await p.addInitScript(() => { localStorage.setItem('rackhouse.settings', JSON.stringify({ people: 'Full', quality: 'High', view: 'eye', fps: '60' })); localStorage.setItem('rackhouse.pick', JSON.stringify({ mode: '8ball', level: 'Club', who: 'Silas' })); }); await p.goto(`http://localhost:${s.port}/`); await p.waitForSelector('.cask'); await p.getByRole('button', { name: 'Play now' }).click(); await p.waitForFunction(() => { const g = (window as any).rackhouse; return g?.ui?.stage && !g.ui.loading && g.people && [...g.people.f.values()].every((f: any) => f.ready); }, null, { timeout: 40000 }); await p.waitForTimeout(6000);
    console.log(gpu, `${w}x${h}@${dpr}`, await p.evaluate(async () => {
      const g = (window as any).rackhouse, time: Record<string, number> = {}, wrap = (o: any, k: string, n: string) => { const f = o[k]; o[k] = function (...a: unknown[]) { const t = performance.now(); try { return f.apply(this, a); } finally { time[n] = (time[n] ?? 0) + performance.now() - t; } }; }; wrap(g, 'tick', 'whole tick'); wrap(g.people, 'tick', 'people'); wrap(g.stage, 'render', 'draw calls'); wrap(g, 'look', 'guide'); wrap(g, 'emit', 'emit');
      const run = async (label: string) => { for (const k of Object.keys(time)) time[k] = 0; let n = 0, last = performance.now(), worst = 0, long = 0; const t = last; while (performance.now() - t < 2200) { await new Promise((r) => requestAnimationFrame(r)); const x = performance.now(); worst = Math.max(worst, x - last); if (x - last > 25) long++; last = x; n++; } return `${label}: ${(n / 2.2).toFixed(0)} fps, worst ${worst.toFixed(0)} ms, ${long} slow; per frame ${Object.entries(time).map(([k, v]) => `${k} ${(v / n).toFixed(2)}`).join(', ')}`; };
      const out = [`sharpness ${g.stage.sharp.toFixed(2)}`, await run('waiting')]; for (let i = 0; i < 60 && g.ui.stage !== 'aim'; i++) { if (g.ui.stage === 'choice') g.choose(g.s.choice.options[0]); await new Promise((r) => setTimeout(r, 250)); } if (g.ui.stage === 'aim') { g.shoot(0.8); out.push(await run('rolling')); } return out.join('\n   '); })); await c.close();
  }
  await b.close();
}
await s.stop(); process.exit(0);
