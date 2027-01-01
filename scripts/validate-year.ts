/**
 * Generate and validate a year of daily puzzles.
 *
 *   npm run validate              # 365 days from today
 *   npm run validate -- 2027-01-01 730
 *
 * For every day: builds the set, re-runs every solver, re-checks content safety, checks that a
 * flawless run scores gold and an empty run scores zero, and measures repetition and difficulty.
 * Writes reports/validation.md and exits non-zero on any failure.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from './lib/load-data';
import { buildDay, score, verify, type DaySet } from '../src/engine/daily';
import { addDays, dayIndex, todayISO } from '../src/engine/date';
import { FAKE_SUBSTRINGS } from '../src/data/blocklist';
import { ALL_EVENTS, type EventId } from '../src/engine/types';
import { emptyResult, perfectResult } from '../tests/helpers';
import { bridgeCandidates, type BridgeLink } from '../src/engine/puzzles/bridge';
import { answerOf, roundFormat, type BluffRound } from '../src/engine/puzzles/bluff';
import { editionOf } from '../src/engine/edition';

/** Real words and fakes on show in a Bluff round, whatever its format. */
const bluffSplit = (r: BluffRound) => {
  const f = roundFormat(r);
  const a = answerOf(r);
  if (f === 'classic') return { reals: r.words.filter((_, j) => j !== a), fakes: [r.words[a]] };
  if (f === 'lone') return { reals: [r.words[a]], fakes: r.words.filter((_, j) => j !== a) };
  if (f === 'meaning') return { reals: [r.words[0]], fakes: [] };
  return a === 1 ? { reals: [], fakes: [r.words[0]] } : { reals: [r.words[0]], fakes: [] };
};

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const start = process.argv[2] ?? todayISO();
const days = Number(process.argv[3] ?? 365);
const data = loadData();
const ctx = { ...data, dayIndex: 0, practice: false };

const failures: string[] = [];
let puzzleCount = 0;
const bluffFormats = new Map<string, number>();
const switchSets = new Map<string, number>();
const genMs: number[] = [];
const bridgeIndex = new Map(bridgeCandidates(data.lex).map((c) => [`${c.left}|${c.hub}|${c.right}`, c.hardness]));
const bridgeHardness = (l: BridgeLink) => bridgeIndex.get(`${l.left}|${l.answer}|${l.right}`) ?? 0;
const perEvent = new Map<EventId, { count: number; ms: number[]; metrics: Map<number, number[]> }>();
const lastSeen = new Map<string, number>(); // content key -> day index
const minGap = new Map<string, { gap: number; key: string }>();
const repeats = new Map<string, number>();
const gaps = new Map<string, number[]>();

function trackRepeat(kind: string, key: string, idx: number) {
  const k = `${kind}:${key}`;
  const prev = lastSeen.get(k);
  if (prev !== undefined) {
    const gap = idx - prev;
    repeats.set(kind, (repeats.get(kind) ?? 0) + 1);
    if (!gaps.has(kind)) gaps.set(kind, []);
    gaps.get(kind)!.push(gap);
    const cur = minGap.get(kind);
    if (!cur || gap < cur.gap) minGap.set(kind, { gap, key });
  }
  lastSeen.set(k, idx);
}

/** Every string the player will read, for a final safety sweep. */
function shownWords(day: DaySet): string[] {
  const out: string[] = [];
  for (const { puzzle: p } of day.events) {
    switch (p.kind) {
      case 'bluff': p.rounds.forEach((r) => out.push(...bluffSplit(r).reals)); break;
      case 'tangle': p.items.forEach((t) => out.push(t.a, t.b, ...(t.c ? [t.c] : []))); break;
      case 'switcheroo': p.cards.forEach((c) => out.push(c.word)); break;
      case 'flashback': out.push(...p.study, ...p.grid.map((c) => c.word)); break;
      case 'whittle': out.push(p.start); break;
      case 'doublets': out.push(p.start, p.target); break;
      case 'bridge': p.links.forEach((l) => out.push(l.left, l.answer, l.right, l.left + l.answer, l.answer + l.right)); break;
      case 'stowaways': p.items.forEach((i) => out.push(i.host, i.hidden)); break;
      case 'ledger': p.rounds.forEach((r) => out.push(r.target, ...r.clues.map((c) => c.word))); break;
    }
  }
  return out;
}

function metric(id: EventId, d: number, v: number) {
  const e = perEvent.get(id)!;
  const arr = e.metrics.get(d) ?? [];
  arr.push(v);
  e.metrics.set(d, arr);
}

for (const id of ALL_EVENTS) perEvent.set(id, { count: 0, ms: [], metrics: new Map() });

const t0 = performance.now();
for (let i = 0; i < days; i++) {
  const iso = addDays(start, i);
  const idx = dayIndex(iso);
  let day: DaySet;
  const ts = performance.now();
  try {
    day = buildDay(iso, data);
  } catch (e) {
    failures.push(`${iso}: generation failed: ${(e as Error).message}`);
    continue;
  }
  genMs.push(performance.now() - ts);
  const want = editionOf(iso) === 2 ? 7 : 6;
  puzzleCount += day.events.length;
  if (day.events.length !== want) failures.push(`${iso}: ${day.events.length} events`);

  for (const ev of day.events) {
    const p = ev.puzzle;
    const st = perEvent.get(ev.id)!;
    st.count++;
    const v = verify(p, ctx);
    if (!v.ok) failures.push(`${iso} ${ev.id}: ${v.issues.join('; ')}`);
    const best = score(p, perfectResult(p), 'standard', data.lex);
    if (best.medal !== 'gold') failures.push(`${iso} ${ev.id}: flawless run scored ${best.points}`);
    const worst = score(p, emptyResult(p), 'standard', data.lex);
    if (worst.points !== 0) failures.push(`${iso} ${ev.id}: empty run scored ${worst.points}`);

    switch (p.kind) {
      case 'bluff':
        bluffFormats.set(p.format ?? 'classic (2026)', (bluffFormats.get(p.format ?? 'classic (2026)') ?? 0) + 1);
        p.rounds.forEach((r) => {
          const { reals, fakes } = bluffSplit(r);
          fakes.forEach((w) => trackRepeat('bluff-fake', w, idx));
          reals.forEach((w) => trackRepeat('bluff-real', w, idx));
          if (fakes.some((w) => FAKE_SUBSTRINGS.some((s) => w.includes(s)))) failures.push(`${iso} bluff fake unsafe`);
        });
        {
          const reals = p.rounds.flatMap((r) => bluffSplit(r).reals);
          metric('bluff', day.difficulty, reals.reduce((a, w) => a + (data.bluff.reals.find((x) => x[0] === w)?.[1] ?? 0), 0) / Math.max(1, reals.length));
        }
        break;
      case 'tangle':
        p.items.forEach((t) => trackRepeat('tangle-pair', [t.a, t.b, ...(t.c ? [t.c] : [])].sort().join('+'), idx));
        metric('tangle', day.difficulty, p.items.reduce((a, t) => a + t.woven.length, 0) / 3);
        break;
      case 'switcheroo':
        trackRepeat('switch-rules', `${p.meaning.id}/${p.spelling.id}/${p.cards.map((c) => c.word).join()}`, idx);
        trackRepeat('switch-pairing', `${p.meaning.id}/${p.spelling.id}`, idx);
        switchSets.set(p.meaning.id, (switchSets.get(p.meaning.id) ?? 0) + 1);
        metric('switcheroo', day.difficulty, p.timeMs);
        break;
      case 'flashback':
        trackRepeat('flash-lists', [...p.study].sort().join(), idx);
        metric('flashback', day.difficulty, p.study.length);
        break;
      case 'whittle':
        trackRepeat('whittle-start', p.start, idx);
        metric('whittle', day.difficulty, p.start.length);
        break;
      case 'doublets':
        trackRepeat('doublets-pair', `${p.start}>${p.target}`, idx);
        metric('doublets', day.difficulty, p.par);
        break;
      case 'bridge':
        p.links.forEach((l) => trackRepeat('bridge-link', `${l.left}_${l.right}`, idx));
        metric('bridge', day.difficulty, p.links.reduce((a, l) => a + bridgeHardness(l), 0) / p.links.length);
        break;
      case 'stowaways':
        p.items.forEach((it) => trackRepeat('stow-host', it.host, idx));
        metric('stowaways', day.difficulty, p.items.reduce((a, it) => a + it.host.length, 0) / p.items.length);
        break;
      case 'tally':
        metric('tally', day.difficulty, p.rounds.reduce((a, r) => a + r.ops.length, 0) / p.rounds.length);
        break;
      case 'ledger':
        p.rounds.forEach((r) => trackRepeat('ledger-target', r.target, idx));
        metric('ledger', day.difficulty, p.rounds.reduce((a, r) => a + r.clues.length, 0) / p.rounds.length);
        break;
      case 'sequel':
        p.rounds.forEach((r) => trackRepeat('sequel-terms', r.terms.join(','), idx));
        metric('sequel', day.difficulty, p.rounds.reduce((a, r) => a + r.answer, 0) / p.rounds.length);
        break;
    }
  }
  for (const w of shownWords(day)) {
    if (data.lex.sensitive(w)) failures.push(`${iso}: shows sensitive word "${w}"`);
  }
}
const totalMs = performance.now() - t0;

// ---------------------------------------------------------------- report
const METRIC_NAME: Record<EventId, string> = {
  bluff: 'avg real-word tier (1 common … 5 rare)',
  tangle: 'avg woven length',
  switcheroo: 'ms per card',
  flashback: 'words to memorise',
  whittle: 'start-word length',
  doublets: 'par (steps)',
  bridge: "avg link hardness (word tiers, 0 easy … 9 hard)",
  stowaways: 'avg host length',
  tally: 'steps per round',
  ledger: 'clue words per ledger',
  sequel: 'avg answer size',
};
const fmt = (n: number) => (Math.round(n * 10) / 10).toString();
const sortedMs = genMs.slice().sort((a, b) => a - b);
const lines: string[] = [];
lines.push(`# Lexathlon validation: ${days} days from ${start}`, '');
lines.push(failures.length ? `**❌ ${failures.length} failure(s)**` : `**✅ All ${puzzleCount} puzzles valid.** Solvers re-run, content-safety sweep clean, flawless runs score gold, empty runs score zero.`, '');
lines.push(`Generation: median ${fmt(sortedMs[sortedMs.length >> 1])} ms/day, p95 ${fmt(sortedMs[Math.floor(sortedMs.length * 0.95)])} ms, max ${fmt(sortedMs[sortedMs.length - 1])} ms (total ${fmt(totalMs / 1000)} s incl. checks).`, '');
lines.push('## Difficulty curve (metric by weekday difficulty)', '');
const diffs = [1, 1.7, 2.4, 3, 3.6, 4.3, 5];
lines.push(`| Event | Metric | ${diffs.map((d) => `d=${d}`).join(' | ')} | Days |`);
lines.push(`|---|---|${diffs.map(() => '---').join('|')}|---|`);
for (const id of ALL_EVENTS) {
  const e = perEvent.get(id)!;
  const cells = diffs.map((d) => {
    const arr = e.metrics.get(d);
    return arr && arr.length ? fmt(arr.reduce((a, b) => a + b, 0) / arr.length) : '–';
  });
  lines.push(`| ${id} | ${METRIC_NAME[id]} | ${cells.join(' | ')} | ${e.count} |`);
}
lines.push('', '## Repetition', '', '| Content | Repeats in period | Closest repeat | Median gap |', '|---|---|---|---|');
for (const kind of ['bluff-real', 'bluff-fake', 'tangle-pair', 'switch-rules', 'switch-pairing', 'flash-lists', 'whittle-start', 'doublets-pair', 'bridge-link', 'stow-host', 'ledger-target', 'sequel-terms']) {
  const g = minGap.get(kind);
  const gs = (gaps.get(kind) ?? []).sort((a, b) => a - b);
  const med = gs.length ? `${gs[Math.floor(gs.length / 2)]} days` : '-';
  lines.push(`| ${kind} | ${repeats.get(kind) ?? 0} | ${g ? `${g.gap} days (${g.key.slice(0, 40)})` : 'never'} | ${med} |`);
}
lines.push('', '## Variety', '', `Bluff formats: ${[...bluffFormats].map(([f, n]) => `${f} ${n}`).join(' · ')}`, '', `Switcheroo meaning sets used: ${switchSets.size} (${[...switchSets].map(([f, n]) => `${f} ${n}`).join(' · ')})`);
if (failures.length) lines.push('', '## Failures', '', ...failures.slice(0, 200).map((f) => `- ${f}`));
mkdirSync(join(root, 'reports'), { recursive: true });
writeFileSync(join(root, 'reports', 'validation.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
process.exit(failures.length ? 1 : 0);
