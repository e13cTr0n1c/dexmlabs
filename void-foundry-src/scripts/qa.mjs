import { chromium } from 'playwright-core';
import fs from 'fs';

const out = '/tmp/vf-shots';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/local/bin/google-chrome', headless: true });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => errors.push('page:' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console:' + m.text()); });

await page.goto('http://127.0.0.1:4173/?qa=1', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('canvas');
await page.waitForTimeout(400);
await page.screenshot({ path: out + '/01-menu.png' });

const title = await page.locator('.mark').locator('visible=true').first().innerText().catch(() => page.getByText('VOID FOUNDRY').innerText());
await page.getByRole('button', { name: 'New expedition' }).click();
await page.waitForTimeout(200);
await page.screenshot({ path: out + '/02-new.png' });
await page.getByRole('button', { name: 'Start expedition' }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: out + '/03-play.png' });

const placed = await page.evaluate(() => {
  const api = window.__foundry;
  const w = api.world;
  const rocks = w.asteroids;
  for (const a of rocks) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]]) {
      const x = a.x + dx, y = a.y + dy;
      const blocked = w.machines.some((m) => m.x === x && m.y === y) || w.asteroids.some((r) => r.x === x && r.y === y);
      const reactor = x >= 15 && x <= 16 && y >= 15 && y <= 16;
      if (!blocked && !reactor && x > 0 && y > 0 && x < 31 && y < 31) {
        return { x, y, aim: api.aim(x + 0.5, y + 0.5), matter: w.resources.matter };
      }
    }
  }
  return null;
});
if (!placed) throw new Error('no cell');
await page.keyboard.press('1');
await page.mouse.click(placed.aim.sx, placed.aim.sy);
await page.waitForTimeout(300);
const after = await page.evaluate(() => ({
  matter: window.__foundry.world.resources.matter,
  machines: window.__foundry.world.machines.length,
  objective: document.querySelector('.objective')?.textContent,
}));
await page.screenshot({ path: out + '/04-placed.png' });

await page.keyboard.press(' ');
await page.waitForTimeout(200);
await page.screenshot({ path: out + '/05-pause.png' });
await page.getByRole('button', { name: 'Resume' }).click();
await page.getByRole('button', { name: 'Research', exact: true }).click();
await page.waitForTimeout(200);
await page.screenshot({ path: out + '/06-research.png' });
await page.keyboard.press('Escape');
await page.getByRole('button', { name: 'Journal' }).click();
await page.waitForTimeout(150);
await page.keyboard.press('Escape');

const beforeReload = await page.evaluate(() => ({
  tick: window.__foundry.world.tick,
  matter: window.__foundry.world.resources.matter,
  machines: window.__foundry.world.machines.map((m) => [m.kind, m.x, m.y]),
  seed: window.__foundry.world.seed,
}));
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: 'Continue' }).click();
await page.waitForTimeout(300);
const afterReload = await page.evaluate(() => ({
  tick: window.__foundry.world.tick,
  matter: window.__foundry.world.resources.matter,
  machines: window.__foundry.world.machines.map((m) => [m.kind, m.x, m.y]),
  seed: window.__foundry.world.seed,
  screen: window.__foundry.screen,
}));

const perf = await page.evaluate(() => {
  const w = window.__foundry.world;
  let id = 500;
  for (let y = 0; y < 32 && w.machines.length < 150; y++) {
    for (let x = 0; x < 32 && w.machines.length < 150; x++) {
      if (w.machines.some((m) => m.x === x && m.y === y)) continue;
      if (w.asteroids.some((a) => a.x === x && a.y === y)) continue;
      if (x >= 15 && x <= 16 && y >= 15 && y <= 16) continue;
      w.machines.push({ id: id++, kind: 'solar', x, y, level: 1, stunned: 0, worked: true, born: w.time, cool: 0, targetX: -1, targetY: -1, angle: 0, latch: 0 });
    }
  }
  return w.machines.length;
});
await page.waitForTimeout(1200);
const fps = await page.evaluate(() => window.__foundry.fps);
await page.screenshot({ path: out + '/07-crowd.png' });

await page.evaluate(() => {
  const w = window.__foundry.world;
  w.machines = w.machines.filter((m) => m.id < 500);
  w.hull = 3;
  w.threats.push({ id: 900, kind: 'drifter', x: 16, y: 16, hp: 40, maxHp: 40, latch: 0, cool: 0, flag: 0, hit: 30, age: 0, angle: 0 });
  window.__foundry.step(2);
});
await page.waitForTimeout(300);
const lost = await page.locator('#sum-title').innerText();
const lostCause = await page.locator('#sum-cause').innerText();
await page.screenshot({ path: out + '/08-lose.png' });

await page.getByRole('button', { name: 'New expedition' }).click();
await page.getByRole('button', { name: 'Start expedition' }).click();
await page.waitForTimeout(200);
const win = await page.evaluate(() => window.__foundry.autoplay('balanced'));
await page.waitForTimeout(300);
const wonTitle = await page.locator('#sum-title').innerText();
await page.screenshot({ path: out + '/09-win.png' });

await page.setViewportSize({ width: 390, height: 844 });
await page.getByRole('button', { name: 'Main menu' }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: out + '/10-phone-menu.png' });
await page.getByRole('button', { name: 'New expedition' }).click();
await page.getByRole('button', { name: 'Start expedition' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: out + '/11-phone-play.png' });

console.log(JSON.stringify({
  title, placed, after, beforeReload, afterReload, perf, fps, lost, lostCause, wonTitle,
  win: win && { status: win.status, seconds: Math.round(win.seconds), cause: win.cause, discoveries: win.discoveries.length },
  errors,
}, null, 2));
await browser.close();
