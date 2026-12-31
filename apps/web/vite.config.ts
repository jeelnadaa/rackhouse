import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [offline(), react()], worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // Tunnels to the development server, so friends can try unfinished work
  server: { port: 5173, allowedHosts: ['.trycloudflare.com', '.ngrok-free.app', '.ngrok.app', '.ngrok.io', '.loca.lt', '.devtunnels.ms'], proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } } },
});

/** Writes the service worker, listing what has to be there for a game without a connection. */
function offline() {
  let dir = 'dist'; const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(d, f.name)) : [join(d, f.name)]));
  return { name: 'rackhouse-offline', apply: 'build' as const, configResolved(c: { root: string; build: { outDir: string } }) { dir = join(c.root, c.build.outDir); }, closeBundle() { const all = walk(dir).map((f) => f.slice(dir.length).replaceAll('\\', '/')).filter((f) => !/^\/(rooms|mats|people|music)\//.test(f) && !/\.map$|^\/sw\.js$|^\/index\.html$|^\/_headers$/.test(f)), h = createHash('sha256'); for (const f of [...all, '/index.html']) h.update(f).update(readFileSync(join(dir, f))); writeFileSync(join(dir, 'sw.js'), readFileSync(join(dir, '../sw.template.js'), 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(['/', ...all]))); } };
}
