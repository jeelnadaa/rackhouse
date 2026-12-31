import { expect, test as base, type Page } from '@playwright/test';
export { expect };
/** Every test fails if the page logs an error. */
export const test = base.extend<{ noErrors: void }>({ noErrors: [async ({ page }, use) => { const bad: string[] = []; page.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|WebSocket/.test(m.text())) bad.push(m.text()); }); page.on('pageerror', (e) => bad.push(String(e))); await use(); expect(bad).toEqual([]); }, { auto: true }] });
export const home = async (p: Page, opts: { settings?: object; pick?: object; /** Leave graphics as the device would choose them. */ asIs?: boolean } = {}) => { await p.addInitScript((o) => { if (sessionStorage.getItem('set')) return; sessionStorage.setItem('set', '1'); const k = 'rackhouse.settings', d = JSON.parse(localStorage.getItem(k) ?? '{}'); localStorage.setItem(k, JSON.stringify({ ...d, ...(o.asIs ? {} : { quality: 'Low', people: 'Off' }), ...o.settings })); if (o.pick) localStorage.setItem('rackhouse.pick', JSON.stringify(o.pick)); }, opts); await p.goto('/'); await p.waitForSelector('.cask'); };
export const ready = (p: Page) => p.waitForFunction(() => { const g = (window as any).rackhouse; return g?.ui?.stage && !g.ui.loading; }, null, { timeout: 30000 });
export const sandbox = async (p: Page) => { await p.getByRole('button', { name: 'Practice', exact: true }).click(); await p.getByRole('button', { name: 'Sandbox' }).click(); await ready(p); };
export const press = (p: Page, name: string | RegExp) => p.getByRole('button', { name }).first().click();
