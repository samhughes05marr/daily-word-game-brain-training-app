// End-to-end playthrough + screenshots.
//
// Starts a Vite dev server, opens the app in Chromium (Playwright), then:
//   1. onboarding, today's card
//   2. plays every one of today's events through the real UI with the right answers
//      (read from a dev-only hook), screenshotting rules, mid-game and result screens
//   3. the day summary, practice for the other wildcards, archive, progress, locker, settings
//   4. a dark-theme pass
// Fails (exit 1) on any console error, page error or a non-gold perfect run.
//
// The browser clock is set to --date (default 2027-01-04, a Monday on the 2027 card with a
// numbers event) and then runs in real time.
//
// Usage: node scripts/screenshots.mjs [--out screenshots] [--dsf 2] [--date 2027-01-04]
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const outDir = resolve(root, arg('out', 'screenshots'));
const dsf = Number(arg('dsf', '2'));
mkdirSync(outDir, { recursive: true });

const server = await createServer({ root, server: { port: 0, strictPort: false }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dsf, colorScheme: 'light' });
const page = await ctx.newPage();
await page.clock.install({ time: new Date(`${arg('date', '2027-01-04')}T09:30:00`) });
await page.clock.resume();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

let n = 0;
const shot = async (name, opts = {}) => {
  n++;
  const file = join(outDir, `${String(n).padStart(2, '0')}-${name}.png`);
  await page.waitForTimeout(opts.wait ?? 350);
  await page.screenshot({ path: file, fullPage: !!opts.full });
  console.log('  📸', file.replace(root + '/', ''));
};
const puzzle = () => page.evaluate(() => window.__puzzle);
const click = (sel) => page.locator(sel).first().click();
const cut = (w, i) => w.slice(0, i) + w.slice(i + 1);

// ------------------------------------------------------------------ solvers that drive the UI
const play = {
  async bluff(p, snap) {
    const SEL = { classic: '.bluff-card', lone: '.bluff-card', meaning: '.bluff-option', verdict: '.bluff-vbtn' };
    for (let r = 0; r < p.rounds.length; r++) {
      const round = p.rounds[r];
      const fmt = round.format ?? p.format ?? 'classic';
      await page.locator(SEL[fmt]).nth(round.answer ?? round.fakeIndex).click();
      if (r === 0 && snap) await snap('bluff-reveal');
      await click('.after .btn-primary');
    }
  },
  async tangle(p, snap) {
    for (let k = 0; k < p.items.length; k++) {
      const it = p.items[k];
      const owner = it.owner ?? it.mask.map((m) => (m ? 0 : 1));
      const words = it.c ? 2 : 1; // pull all but the last word; the leftover letters are the last
      for (let w = 0; w < words; w++) {
        const idx = owner.flatMap((o, i) => (o === w ? [i] : []));
        for (let j = 0; j < idx.length; j++) {
          await page.locator('.tangle-board .ltile').nth(idx[j]).click();
          if (k === 0 && j === 2 && snap) await snap('tangle-pulling');
        }
        if (p.pull === 'submit') await page.getByRole('button', { name: /Pull/ }).click();
        if (it.c && w === 0 && snap) await snap('tangle-triple');
      }
      if (k === 0 && snap) await snap('tangle-solved');
      await click('.after .btn-primary');
    }
  },
  async switcheroo(p, snap) {
    if (snap) await snap('switcheroo-rules');
    await click('.after .btn-primary');
    for (let i = 0; i < p.cards.length; i++) {
      await page.waitForFunction((i) => document.querySelector('.counter')?.textContent?.startsWith(String(i + 1)) && document.querySelector('.sw-card:not(.is-good):not(.is-bad)'), i, { timeout: 8000 });
      if (i === 1 && snap) await snap('switcheroo-card', { wait: 60 });
      await page.keyboard.press(p.cards[i].answer === 'L' ? 'ArrowLeft' : 'ArrowRight');
    }
  },
  async flashback(p, snap) {
    await click('.after .btn-primary');
    if (snap) {
      await page.waitForSelector('.fb-word.is-visible');
      await snap('flashback-study', { wait: 50 });
    }
    await page.waitForSelector('.fb-grid', { timeout: 60000 });
    for (const w of p.study) {
      const cell = page.locator('.fb-cell', { hasText: new RegExp(`^${w}$`) });
      if (await cell.count()) await cell.first().click();
    }
    if (snap) await snap('flashback-recall');
    await click('.after .btn-primary');
  },
  async whittle(p, snap) {
    for (let k = 0; k + 1 < p.path.length; k++) {
      const w = p.path[k];
      const j = [...w].findIndex((_, i) => cut(w, i) === p.path[k + 1]);
      await page.locator('.whittle-board .ltile').nth(j).click();
      if (k === 1 && snap) await snap('whittle-cutting');
    }
    await page.getByRole('button', { name: /Bank it|Stop here/ }).click();
  },
  async doublets(p, snap) {
    for (let k = 1; k < p.path.length; k++) {
      await page.locator('.tileinput-native').fill(p.path[k]);
      if (k === 1 && snap) await snap('doublets-typing');
      await page.keyboard.press('Enter');
    }
  },
  async bridge(p, snap) {
    for (let k = 0; k < p.links.length; k++) {
      await page.locator('.tileinput-native').fill(p.links[k].answer.slice(0, -1));
      if (k === 0 && snap) await snap('bridge-typing');
      await page.locator('.tileinput-native').fill(p.links[k].answer);
      await page.keyboard.press('Enter');
      if (k === 0 && snap) await snap('bridge-built');
      await click('.after .btn-primary');
    }
  },
  async tally(p, snap) {
    for (let k = 0; k < p.rounds.length; k++) {
      await click('.tally-stage .btn-primary');
      if (k === 0 && snap) await snap('tally-flash', { wait: 900 });
      await page.waitForSelector('.numpad:not(.is-disabled)', { timeout: 60000 });
      await page.keyboard.type(String(p.rounds[k].answer));
      if (k === 0 && snap) await snap('tally-answer', { wait: 100 });
      await page.keyboard.press('Enter');
      if (k === 0 && snap) await snap('tally-revealed');
      await click('.after .btn-primary');
    }
  },
  async ledger(p, snap) {
    for (let k = 0; k < p.rounds.length; k++) {
      await page.keyboard.type(String(p.rounds[k].answer));
      await page.keyboard.press('Enter');
      if (k === 0 && snap) await snap('ledger-solved');
      await click('.after .btn-primary');
    }
  },
  async sequel(p, snap) {
    for (let k = 0; k < p.rounds.length; k++) {
      await page.keyboard.type(String(p.rounds[k].answer));
      await page.keyboard.press('Enter');
      if (k === 0 && snap) await snap('sequel-solved');
      await click('.after .btn-primary');
    }
  },
  async stowaways(p, snap) {
    for (let k = 0; k < p.items.length; k++) {
      const it = p.items[k];
      if (k === 0) {
        await page.locator('.stow-board .ltile').nth(it.index).click();
        if (snap) await snap('stowaways-tapping');
        await page.locator('.stow-board .ltile').nth(it.index + it.hidden.length - 1).click();
        if (snap) await snap('stowaways-found');
      } else {
        await page.locator('#stow-input').fill(it.hidden);
        await page.keyboard.press('Enter');
      }
      await click('.after .btn-primary');
    }
  },
};

try {
  console.log(`▶ ${url}`);
  await page.goto(url);
  await page.waitForSelector('.welcome');
  await shot('welcome');
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.waitForSelector('.event-list');
  await shot('today');

  const hrefs = await page.$$eval('.event-row', (els) => els.map((e) => e.getAttribute('href')));
  const ids = hrefs.map((h) => h.split('/').pop());
  console.log('  events:', ids.join(', '));
  for (const [k, id] of ids.entries()) {
    await page.goto(`${url}${hrefs[k]}`);
    await page.waitForSelector('.rules');
    if (k < 2 || id === 'stowaways' || id === 'bridge' || id === 'doublets') await shot(`${id}-rules`);
    await click('.rules .btn-primary');
    await page.waitForSelector('.game');
    if (!['switcheroo', 'flashback'].includes(id)) await shot(`${id}-start`);
    const p = await puzzle();
    await play[id](p, (name, o) => shot(name, o));
    if (k < ids.length - 1) {
      await page.waitForSelector('.scorecard');
      const pts = Number((await page.locator('.scorecard .sr-only').textContent()).match(/(\d+) points/)[1]);
      console.log(`  ${id}: ${pts}`);
      if (pts < 850) errors.push(`${id}: perfect play scored only ${pts}`);
      await shot(`${id}-result`, { wait: 1100 });
    }
  }
  await page.waitForSelector('.summary-hero');
  await shot('summary', { wait: 1800 });
  await shot('summary-full', { full: true, wait: 200 });

  // the other wildcards and numbers events, via practice
  const wild = ['doublets', 'bridge', 'stowaways', 'tally', 'ledger', 'sequel'].filter((w) => !ids.includes(w));
  for (const id of wild) {
    await page.goto(`${url}#/practice/${id}`);
    await page.waitForSelector('.rules');
    await shot(`${id}-rules`);
    await click('.rules .btn-primary');
    await page.waitForSelector('.game');
    await shot(`${id}-start`);
    await play[id](await puzzle(), (name, o) => shot(name, o));
    await page.waitForSelector('.scorecard');
    await shot(`${id}-practice-result`, { wait: 1100 });
  }

  for (const [route, name, sel] of [
    ['/practice', 'practice', '.practice-grid'],
    ['/archive', 'archive', '.calendar'],
    ['/progress', 'progress', '.skills-card'],
    ['/locker', 'locker-badges', '.badge-grid'],
    ['/locker?tab=themes', 'locker-themes', '.theme-grid'],
    ['/settings', 'settings', '.settings-group'],
  ]) {
    await page.goto(`${url}#${route}`);
    await page.waitForSelector(sel);
    await shot(name);
  }
  await page.goto(`${url}#/progress`);
  await page.waitForSelector('.skills-card');
  await shot('progress-full', { full: true });

  // dark theme pass, switched through the Locker like a player would
  await page.goto(`${url}#/locker?tab=themes`);
  await page.getByRole('radio', { name: /^Ink/ }).click();
  await page.goto(`${url}#/`);
  await page.waitForSelector('.event-list');
  if ((await page.evaluate(() => document.documentElement.dataset.skin)) !== 'ink') errors.push('theme switch did not apply');
  await shot('today-dark');
  await page.goto(`${url}#/practice/bluff`);
  await page.waitForSelector('.game');
  await page.locator('.bluff-card, .bluff-option, .bluff-vbtn').first().click();
  await shot('bluff-dark');
  await page.goto(`${url}#/practice/tally`);
  await page.waitForSelector('.rules, .game');
  if (await page.locator('.rules').count()) await click('.rules .btn-primary');
  await click('.tally-stage .btn-primary');
  await shot('tally-dark', { wait: 900 });
} catch (e) {
  errors.push(String(e?.stack ?? e));
  await page.screenshot({ path: join(outDir, 'zz-failure.png') });
} finally {
  await browser.close();
  await server.close();
}

if (errors.length) {
  console.error('✖ problems:\n' + errors.map((e) => '  ' + e).join('\n'));
  process.exit(1);
}
console.log(`✔ playthrough clean, ${n} screenshots in ${outDir.replace(root + '/', '')}/`);
