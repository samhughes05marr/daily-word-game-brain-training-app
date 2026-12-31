// Messy-human playtest + accessibility audit.
//
// Plays a full day the way a real (fallible) person might: wrong picks, hints, timeouts,
// give-ups, undos, keyboard-only stretches. Then plays an archive day in Zen mode. Checks the
// scores stay sane (not perfect, not zero), nothing errors, and runs axe-core on every screen.
//
// Usage: node scripts/qa.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const server = await createServer({ root, server: { port: 0 }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const errors = [];
const a11y = new Map();
let current = '';
let page;
let auditMid = false;
const mid = async (pg, id) => auditMid && audit(pg, `mid:${id}`);

async function audit(page, name) {
  // let entrance animations settle, or axe measures half-faded text
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
      new Promise((r) => setTimeout(r, 3000)),
    ]),
  );
  await page.addScriptTag({ content: axeSource });
  const res = await page.evaluate(async () => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, target: v.nodes[0]?.target?.join(' '), why: v.nodes.slice(0, 4).map((n) => `${n.html.slice(0, 90)} → ${n.failureSummary.split('\n').slice(1).join(' ').slice(0, 150)}`).join('\n      '), html: '' }));
  });
  for (const v of res) {
    const key = `${v.id}`;
    if (!a11y.has(key)) a11y.set(key, { ...v, screens: [] });
    a11y.get(key).screens.push(name);
  }
}

const cut = (w, i) => w.slice(0, i) + w.slice(i + 1);
const pts = async (page) => Number((await page.locator('.scorecard .sr-only').textContent()).match(/(\d+) points/)[1]);

// Imperfect strategies per event
const messy = {
  async bluff(page, p) {
    for (let r = 0; r < p.rounds.length; r++) {
      const round = p.rounds[r];
      if (r === 2 && (await page.locator('.timerbar').count())) {
        // let the clock run out (no clock in zen mode)
        await page.waitForSelector('.bluff-card.is-fake', { timeout: 20000 });
      } else if (r === 3) {
        await page.keyboard.press('h'); // strike one, then answer by keyboard
        await page.keyboard.press(String(round.fakeIndex + 1));
      } else if (r % 4 === 1) {
        await page.locator('.bluff-card').nth((round.fakeIndex + 1) % 3).click(); // wrong
        if (r === 1) await mid(page, 'bluff-wrong');
      } else {
        await page.keyboard.press(String(round.fakeIndex + 1));
      }
      await page.keyboard.press('Enter');
    }
  },
  async tangle(page, p) {
    for (let k = 0; k < p.items.length; k++) {
      const it = p.items[k];
      if (k === 0) {
        // a wrong pull of full length first, then type the right word on the keyboard
        const longer = it.a.length >= it.b.length ? it.a : it.b;
        for (let i = 0; i < longer.length; i++) await page.locator('.tangle-board .ltile').nth(i).click();
        await mid(page, 'tangle-miss');
        await page.keyboard.press('Escape');
        for (const ch of it.a) await page.keyboard.press(ch);
        // typed letters may pick the wrong duplicate: fall back to clicking the mask if unsolved
        if (!(await page.locator('.tangle-board.is-solved').count())) {
          await page.keyboard.press('Escape');
          const idx = it.mask.flatMap((m, i) => (m ? [i] : []));
          for (const i of idx) await page.locator('.tangle-board .ltile').nth(i).click();
        }
      } else if (k === 1) {
        await page.keyboard.press('?');
        await page.keyboard.press('?');
        const idx = it.mask.flatMap((m, i) => (m ? [i] : [])).slice(2);
        for (const i of idx) await page.locator('.tangle-board .ltile').nth(i).click();
      } else {
        await page.getByRole('button', { name: 'Give up' }).click();
      }
      await page.waitForSelector('.tangle-board.is-solved');
      await page.keyboard.press('Enter');
    }
  },
  async switcheroo(page, p) {
    await page.keyboard.press('Enter');
    for (let i = 0; i < p.cards.length; i++) {
      await page.waitForFunction((i) => document.querySelector('.counter')?.textContent?.startsWith(String(i + 1)) && document.querySelector('.sw-card:not(.is-good):not(.is-bad)'), i, { timeout: 10000 });
      if (i === 3) await page.keyboard.press('h'); // slow-mo
      if (i === 4) await mid(page, 'switcheroo-card');
      if (i === 5 && (await page.locator('.timerbar').count())) continue; // time out (zen has no clock)
      const right = p.cards[i].answer === 'L' ? 'a' : 'd';
      const wrong = right === 'a' ? 'd' : 'a';
      await page.keyboard.press(i % 6 === 2 ? wrong : right);
    }
  },
  async flashback(page, p) {
    await page.keyboard.press('Enter');
    await page.waitForSelector('.fb-grid', { timeout: 60000 });
    await page.keyboard.press('h'); // narrow
    const studied = p.grid.filter((c) => c.type === 'studied').map((c) => c.word);
    // forget two, fall for the lure
    for (const w of studied.slice(2)) await page.locator('.fb-cell', { hasText: new RegExp(`^${w}$`) }).first().click();
    await page.locator('.fb-cell', { hasText: new RegExp(`^${p.lures[0]}$`) }).first().click();
    await mid(page, 'flashback-recall');
    await page.getByRole('button', { name: /Lock it in/ }).click();
  },
  async whittle(page, p) {
    const w0 = p.path[0];
    // a slip (non-word cut), a good cut, an undo, then the par path by keyboard, stopping one short
    for (let i = 0; i < w0.length; i++) {
      if (!p.path.includes(cut(w0, i))) {
        await page.locator('.whittle-board .ltile').nth(i).click();
        break;
      }
    }
    const j0 = [...w0].findIndex((_, i) => cut(w0, i) === p.path[1]);
    await page.locator('.whittle-board .ltile').nth(j0).click();
    await mid(page, 'whittle-cut');
    await page.keyboard.press('u');
    for (let k = 0; k + 2 < p.path.length; k++) {
      const w = p.path[k];
      const j = [...w].findIndex((_, i) => cut(w, i) === p.path[k + 1]);
      await page.locator('.whittle-board .ltile').nth(j).focus();
      await page.keyboard.press('Enter');
    }
    await page.getByRole('button', { name: /Stop here|Bank it/ }).click();
  },
  async doublets(page, p) {
    const input = page.locator('.tileinput-native');
    await input.fill('zzzz'.slice(0, p.start.length));
    await page.keyboard.press('Enter'); // not a word
    await mid(page, 'doublets-error');
    await input.fill('');
    await page.getByRole('button', { name: /Next rung/ }).click(); // hint
    for (let k = 2; k < p.path.length - 1; k++) {
      await input.fill(p.path[k]);
      await page.keyboard.press('Enter');
    }
    await page.getByRole('button', { name: /end here/ }).click(); // stop one short: partial credit
  },
  async bridge(page, p) {
    for (let k = 0; k < p.links.length; k++) {
      const l = p.links[k];
      const input = page.locator('.tileinput-native');
      if (k === 4) {
        await page.getByRole('button', { name: 'Show me' }).click();
      } else {
        if (k === 1) {
          await input.fill(l.answer.slice(0, l.reveal) + 'q'.repeat(l.answer.length - l.reveal));
          await page.keyboard.press('Enter');
        }
        if (k === 2) await page.getByRole('button', { name: /Letter/ }).click();
        await input.fill(l.answer);
        await page.keyboard.press('Enter');
      }
      await page.locator('.after .btn-primary').click();
    }
  },
  async stowaways(page, p) {
    for (let k = 0; k < p.items.length; k++) {
      const it = p.items[k];
      if (k === 1) await page.getByRole('button', { name: /Torch/ }).click();
      if (k === 2) {
        await page.locator('#stow-input').fill('zebra');
        await page.keyboard.press('Enter');
        await mid(page, 'stowaways-nocharge');
      }
      if (k === 5) {
        await page.getByRole('button', { name: 'Show me' }).click();
        await mid(page, 'stowaways-shown');
      } else {
        await page.locator('#stow-input').fill(it.hidden);
        await page.keyboard.press('Enter');
      }
      await page.locator('.after .btn-primary').click();
    }
  },
};

async function playDay(page, href, label) {
  await page.goto(`${url}${href}`);
  await page.waitForSelector('.event-list');
  const hrefs = await page.$$eval('.event-row', (els) => els.map((e) => e.getAttribute('href')));
  const scores = {};
  for (const h of hrefs) {
    const id = h.split('/').pop();
    await page.goto(`${url}${h}`);
    await page.waitForSelector('.rules, .game');
    if (await page.locator('.rules').count()) {
      if (label === 'today') await audit(page, `rules:${id}`);
      await page.locator('.rules .btn-primary').click();
    }
    await page.waitForSelector('.game');
    if (label === 'today') await audit(page, `game:${id}`);
    const p = await page.evaluate(() => window.__puzzle);
    const t0 = Date.now();
    current = `${label}:${id}`;
    await messy[id](page, p);
    if (h === hrefs[hrefs.length - 1]) {
      await page.waitForSelector('.summary-hero');
    } else {
      await page.waitForSelector('.scorecard');
      scores[id] = await pts(page);
      if (label === 'today') await audit(page, `result:${id}`);
    }
    console.log(`  ${label} ${id.padEnd(10)} ${String(scores[id] ?? '(last)').padStart(6)}  ${((Date.now() - t0) / 1000).toFixed(1)}s bot time`);
  }
  return scores;
}

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForSelector('.welcome');
  await audit(page, 'welcome');
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.waitForSelector('.event-list');
  await audit(page, 'today');

  auditMid = true;
  const today = await playDay(page, '#/', 'today');
  auditMid = false;
  await audit(page, 'summary');
  for (const [id, s] of Object.entries(today)) {
    if (s >= 1000) errors.push(`${id}: messy play still scored a perfect ${s}`);
    if (s <= 0) errors.push(`${id}: messy play scored ${s}; partial credit missing?`);
  }

  // an archive day in Zen mode (a Monday, so the gentle end of the curve)
  await page.goto(`${url}#/settings`);
  await page.getByRole('radio', { name: 'Zen' }).click();
  const monday = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7);
    return d.toLocaleDateString('en-CA');
  });
  const arch = await playDay(page, `#/day/${monday}`, 'archive');
  void arch;

  for (const [route, sel] of [
    ['/practice', '.practice-grid'],
    ['/archive', '.calendar'],
    ['/progress', '.skills-card'],
    ['/locker', '.badge-grid'],
    ['/locker?tab=titles', '.choice-list'],
    ['/locker?tab=themes', '.theme-grid'],
    ['/settings', '.settings-group'],
  ]) {
    await page.goto(`${url}#${route}`);
    await page.waitForSelector(sel);
    await audit(page, route);
  }
  // dark theme audit (contrast); Ink is unlocked from the start
  await page.goto(`${url}#/locker?tab=themes`);
  await page.getByRole('radio', { name: /^Ink/ }).click();
  await page.goto(`${url}#/`);
  await page.waitForSelector('.event-list');
  await audit(page, 'today:ink');
  await page.goto(`${url}#/progress`);
  await page.waitForSelector('.skills-card');
  await audit(page, 'progress:ink');

  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('lexathlon:v1')));
  console.log(`  progress: level xp=${state.progress.xp}, streak=${state.progress.streak}, dailies=${state.progress.dailiesDone}, archive=${state.progress.archiveDone}, badges=${Object.keys(state.progress.badges).join(',')}`);
  if (state.progress.dailiesDone !== 1 || state.progress.archiveDone !== 1) errors.push('day counters wrong');
  if (state.progress.streak !== 1) errors.push('streak should be 1 after one daily (archive must not count)');
} catch (e) {
  errors.push(`during ${current}: ${String(e?.stack ?? e).split('\n').slice(0, 3).join(' ')}`);
  const out = process.env.QA_FAIL_SHOT;
  if (out) await page.screenshot({ path: out, fullPage: true }).catch(() => {});
} finally {
  await browser.close();
  await server.close();
}

if (a11y.size) {
  console.log('\naxe-core violations:');
  for (const v of a11y.values()) console.log(`  [${v.impact}] ${v.id}: ${v.help} (${v.n} nodes, e.g. ${v.target}) on ${[...new Set(v.screens)].join(', ')}\n      ${v.html}\n      ${v.why}`);
}
const serious = [...a11y.values()].filter((v) => v.impact === 'serious' || v.impact === 'critical');
if (errors.length || serious.length) {
  if (errors.length) console.error('✖ problems:\n' + errors.map((e) => '  ' + e).join('\n'));
  process.exit(1);
}
console.log('✔ messy playtest clean, no serious accessibility violations');
