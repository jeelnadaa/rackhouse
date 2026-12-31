import { expect, home, press, ready, sandbox, test } from './help.ts';
const VIEWS = ['eye', 'standing', 'top', 'side', 'corner', 'free'];
test('the same shot, played from every view, ends the same', async ({ page }) => {
  await home(page); await sandbox(page); const ends = new Set<string>();
  for (const v of VIEWS) { await page.evaluate((v) => { const g = (window as any).rackhouse; g.setView(v); g.setFast(true); g.setAim(0.62); g.setTip(0.3, -0.2); }, v); await page.waitForTimeout(150); const n = await page.evaluate(() => { const g = (window as any).rackhouse, n = g.log.length; g.shoot(0.45); return n; }); await page.waitForFunction((n) => { const g = (window as any).rackhouse; return g.log.length === n + 1 && g.ui.stage === 'aim'; }, n, { timeout: 20000 }); ends.add(await page.evaluate(() => { const g = (window as any).rackhouse, c = g.log.at(-1).result.checksum; g.undo(); return c; })); await page.waitForTimeout(80); }
  expect(ends.size).toBe(1);
});
test('aiming by dragging and shooting with the cue work in every view', async ({ page, isMobile }) => {
  await home(page); await sandbox(page); const size = page.viewportSize()!;
  for (const v of VIEWS) {
    await page.evaluate((v) => { const g = (window as any).rackhouse; g.setView(v); g.edit(g.s.balls.filter((b: any) => b.id < 2).map((b: any) => ({ ...b, motion: 'still', pos: b.id ? { x: 1.1, y: -0.5, z: 0 } : { x: -0.6, y: 0, z: 0 } }))); g.begin(); g.setAim(0.3); }, v); await page.waitForTimeout(700); const a0 = await page.evaluate(() => (window as any).rackhouse.angle()), y = size.height * 0.36, x = size.width * 0.42;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 8, { steps: 5 }); await page.mouse.move(x + 90, y + 10, { steps: 4 }); await page.mouse.up(); expect(Math.abs((await page.evaluate(() => (window as any).rackhouse.angle())) - a0), `${v} turns`).toBeGreaterThan(0.004);
    const n = await page.evaluate(() => (window as any).rackhouse.log.length), b = (await page.locator('.power').boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + 30); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + 30 + b.height * 0.35, { steps: 6 }); await page.mouse.up(); await page.evaluate(() => (window as any).rackhouse.setFast(true)); await page.waitForFunction((n) => { const g = (window as any).rackhouse; return g.log.length === n + 1 && g.ui.stage === 'aim'; }, n, { timeout: 20000 });
  } void isMobile;
});
test('controls stay on screen and never cover each other', async ({ page }) => {
  await home(page); await sandbox(page); const size = page.viewportSize()!, box: Record<string, { x: number; y: number; width: number; height: number }> = {}; for (const s of ['.tools', '.power', '.low', '.sandbar', '.hud-btns']) { const b = (await page.locator(s).boundingBox())!; expect(b, s).toBeTruthy(); expect(b.x, s).toBeGreaterThanOrEqual(-1); expect(b.y, s).toBeGreaterThanOrEqual(-1); expect(b.x + b.width, s).toBeLessThanOrEqual(size.width + 1); expect(b.y + b.height, s).toBeLessThanOrEqual(size.height + 1); box[s] = b; }
  const k = Object.keys(box); for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const a = box[k[i]], b = box[k[j]], w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x), h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y); expect(w > 2 && h > 2, `${k[i]} over ${k[j]}`).toBe(false); }
});
test('a whole match against the computer finishes properly', async ({ page }) => {
  test.setTimeout(100000); await home(page, { settings: { chalk: false }, pick: { mode: 'killer', level: 'Pro', who: 'Ace', size: '7 ft', pockets: 'Forgiving', lives: '1' } }); await press(page, 'Play now'); await ready(page); const t = Date.now();
  while (Date.now() - t < 85000) { const s = await page.evaluate(() => { const g = (window as any).rackhouse; g.setFast?.(true); if (g.ui.stage === 'choice') g.choose(g.s.choice.options[0]); else if (g.ui.stage === 'aim') g.shoot(0.6); else if (g.ui.stage === 'over' && g.s.phase === 'rackOver') g.next(); return g.s.phase; }); if (s === 'matchOver') break; await page.waitForTimeout(250); }
  expect(await page.evaluate(() => (window as any).rackhouse.s.phase)).toBe('matchOver'); await expect(page.getByRole('dialog', { name: 'Result' })).toBeVisible();
});
test('a match is still there after closing the page', async ({ page }) => {
  await home(page, { pick: { mode: '9ball', level: 'Club', who: 'Nora' } }); await press(page, 'Play now'); await ready(page); await page.waitForTimeout(500); const seed = await page.evaluate(() => (window as any).rackhouse.s.options.seed); await page.goto('/'); await page.waitForSelector('.cask'); await page.getByRole('button', { name: /carry on/i }).first().click(); await ready(page); expect(await page.evaluate(() => (window as any).rackhouse.s.options.seed)).toBe(seed);
});
test('a shot taken straight after aiming is the same as one taken later', async ({ page }) => {
  await home(page); await sandbox(page); const r = await page.evaluate(async () => { const g = (window as any).rackhouse, at = (x: number, y: number) => g.edit(g.s.balls.map((b: any) => (b.id ? b : { ...b, pos: { x, y, z: 0 } }))); at(-1.2, 0.3); g.setAim(2.2); await new Promise((q) => setTimeout(q, 300)); const wait = async () => { g.setFast(true); while (g.ui.stage !== 'aim') await new Promise((q) => setTimeout(q, 50)); return g.log.at(-1).shot.elevation; }; g.setAim(0.1); g.shoot(0.4); const quick = await wait(); g.undo(); g.setAim(0.1); await new Promise((q) => setTimeout(q, 300)); g.shoot(0.4); return [quick, await wait()]; }); expect(r[0]).toBe(r[1]);
});
