// The same shots must come out the same, bit for bit, in every browser and on the server.
import { readFileSync } from 'node:fs';
import { build } from 'vite';
import { expect, test } from '@playwright/test';
import { shots } from './shots.ts';
let code = ''; const N = 1500;
test.beforeAll(async ({}, info) => { const out = info.outputPath('bundle'); await build({ configFile: false, logLevel: 'error', build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: 'tests/e2e/shots.ts', name: 'shotTest', formats: ['iife'], fileName: () => 'shots.js' } } }); code = readFileSync(`${out}/shots.js`, 'utf8'); });
test(`${N} random shots and 30 Fun Tables match the server exactly`, async ({ page }) => {
  await page.goto('/icon.svg'); await page.evaluate(`${code};window.shotTest=shotTest;0`); const there = await page.evaluate((n) => (window as any).shotTest.shots(n), N); expect(there.length).toBe(N + 30); const here = shots(N); let off = 0; here.forEach((c, i) => { if (c !== there[i]) off++; }); expect(off, 'shots that differ').toBe(0);
});
test('the game opens and a ball can be struck', async ({ page }) => {
  test.setTimeout(90000); await page.goto('/'); await page.waitForSelector('.cask'); await page.getByRole('button', { name: 'Practice', exact: true }).click(); await page.getByRole('button', { name: 'Sandbox' }).click(); await page.waitForFunction(() => (window as any).rackhouse?.ui?.stage === 'aim', null, { timeout: 60000 }); await page.evaluate(() => (window as any).rackhouse.shoot(0.4)); await page.waitForFunction(() => { const g = (window as any).rackhouse; return g.s.shots === 1 && g.ui.stage === 'aim'; }, null, { timeout: 60000 });
});
