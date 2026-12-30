import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.ts';
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)), s = await startServer({ port: +(process.env.PORT ?? 8787), web: process.env.WEB_DIR ?? here('../../web/dist'), data: process.env.DATA_DIR ?? here('../../../data/rooms'), trustProxy: process.env.TRUST_PROXY === '1', joinsPerMinute: +(process.env.JOINS_PER_MINUTE ?? 30) });
console.log(`Rackhouse is open at http://localhost:${s.port}`); for (const l of Object.values(networkInterfaces()).flat()) if (l?.family === 'IPv4' && !l.internal) console.log(`On your network:     http://${l.address}:${s.port}`);
let going = false; for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { if (going) return; going = true; console.log('Saving open parties and closing'); void s.stop().then(() => process.exit(0)); });
