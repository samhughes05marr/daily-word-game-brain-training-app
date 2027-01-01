import { describe, expect, it } from 'vitest';
import { Rng } from '../src/engine/rng';
import { buildDay, buildPractice, generate, verify, wildcardFor, type Puzzle } from '../src/engine/daily';
import { addDays } from '../src/engine/date';
import { ALL_EVENTS, type EventId } from '../src/engine/types';
import { generateBluffFormat, verifyBluff, type BluffPuzzle } from '../src/engine/puzzles/bluff';
import { solveTangle, verifyTangleItem, weave } from '../src/engine/puzzles/tangle';
import { verifySwitcheroo, type SwitcherooPuzzle } from '../src/engine/puzzles/switcheroo';
import { verifyFlashback, type FlashbackPuzzle } from '../src/engine/puzzles/flashback';
import { WhittleSolver, fairPredicate, verifyWhittle, whittleHint, type WhittlePuzzle } from '../src/engine/puzzles/whittle';
import { doubletsHint, ladderGraph, oneLetterApart, verifyDoublets, type DoubletsPuzzle } from '../src/engine/puzzles/doublets';
import { solveBridge, verifyBridge, type BridgePuzzle } from '../src/engine/puzzles/bridge';
import { isGiveaway, membersInside, broadMembers, verifyStowaways, type StowawaysPuzzle } from '../src/engine/puzzles/stowaways';
import { CATEGORIES } from '../src/data/categories';
import { ctx, data } from './helpers';

const { lex } = data;
const DIFFS = [1, 2.4, 3.6, 5];

describe.each(ALL_EVENTS)('%s generator + solver', (id: EventId) => {
  it('produces verified puzzles across seeds and difficulties', () => {
    for (const d of DIFFS) {
      for (let s = 0; s < 12; s++) {
        const c = ctx(s * 37 + Math.round(d * 10), s % 2 === 0);
        const p = generate(id, new Rng(`${id}-${d}-${s}`), d, c);
        const v = verify(p, c);
        expect(v.issues, `${id} d=${d} s=${s}`).toEqual([]);
      }
    }
  });

  it('is deterministic for the same seed', () => {
    const a = generate(id, new Rng('same-seed'), 3, ctx(42));
    const b = generate(id, new Rng('same-seed'), 3, ctx(42));
    expect(a).toEqual(b);
  });
});

describe('daily set', () => {
  it('is identical for the same date and different across dates', () => {
    const a = buildDay('2027-03-14', data);
    const b = buildDay('2027-03-14', data);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(buildDay('2027-03-15', data).events)).not.toBe(JSON.stringify(a.events));
    expect(a.events.map((e) => e.id).slice(0, 5)).toEqual(['bluff', 'tangle', 'switcheroo', 'flashback', 'whittle']);
    expect(a.events).toHaveLength(7); // 2027 edition: five core events, a numbers event, a wildcard
    expect(buildDay('2026-03-14', data).events).toHaveLength(6);
  });

  it('never repeats the wildcard on consecutive days, and uses all three', () => {
    const seen = new Set<string>();
    let prev = wildcardFor('2026-01-01');
    for (let i = 1; i < 120; i++) {
      const w = wildcardFor(addDays('2026-01-01', i));
      expect(w).not.toBe(prev);
      seen.add(w);
      prev = w;
    }
    expect(seen.size).toBe(3);
  });

  it('practice puzzles vary by seed', () => {
    const a = buildPractice('whittle', 2, 'a', data) as WhittlePuzzle;
    const b = buildPractice('whittle', 2, 'b', data) as WhittlePuzzle;
    expect(a.start === b.start && a.path.join() === b.path.join()).toBe(false);
  });
});

// ---------------------------------------------------------------- solver negative tests
describe('solvers reject unfair puzzles', () => {
  it('bluff: a "fake" that is really a word is caught', () => {
    const p = generate('bluff', new Rng('neg'), 2, ctx()) as BluffPuzzle;
    const bad: BluffPuzzle = structuredClone(p);
    bad.rounds[0].words[bad.rounds[0].fakeIndex] = 'garden';
    expect(verifyBluff(bad, ctx()).ok).toBe(false);
  });

  it('tangle: finds the planted pair and rejects ambiguous weaves', () => {
    const sols = solveTangle('pleeamorn', 5, 4, lex);
    expect(sols.some(([a, b]) => [a, b].sort().join() === 'lemon,pear')).toBe(true);
    // CAT + DOG woven as "cdaotg": also must have exactly one split for 3+3
    const { woven, mask } = weave(new Rng('w'), 'lemon', 'pear', 1);
    expect(woven.length).toBe(9);
    expect(mask.filter(Boolean).length).toBe(5);
    // "tops" + "spot" style anagram pairs are ambiguous: both orders and other splits exist
    const amb = verifyTangleItem(
      { woven: 'sptoopts', a: 'spot', b: 'tops', mask: [true, true, false, true, false, false, true, false], categoryId: 'x', categoryLabel: 'x' },
      lex,
      1,
    );
    expect(amb.ok).toBe(false);
  });

  it('switcheroo: a wrong answer key is caught', () => {
    const p = generate('switcheroo', new Rng('neg'), 3, ctx()) as SwitcherooPuzzle;
    const bad: SwitcherooPuzzle = structuredClone(p);
    bad.cards[0].answer = bad.cards[0].answer === 'L' ? 'R' : 'L';
    expect(verifySwitcheroo(bad).ok).toBe(false);
  });

  it('flashback: a lure that was actually studied is caught', () => {
    const p = generate('flashback', new Rng('neg'), 1, ctx()) as FlashbackPuzzle;
    const bad: FlashbackPuzzle = structuredClone(p);
    bad.study.push(bad.lures[0]);
    expect(verifyFlashback(bad, lex).ok).toBe(false);
  });

  it('whittle: computes the classic STARTLING chain and rejects a broken path', () => {
    const solver = new WhittleSolver((w) => lex.accept(w));
    expect(solver.solve('startling').best).toBe(2);
    const p = generate('whittle', new Rng('neg'), 3, ctx()) as WhittlePuzzle;
    const bad: WhittlePuzzle = { ...p, path: [p.start, p.start.slice(2)] };
    expect(verifyWhittle(bad, lex).ok).toBe(false);
    const hint = whittleHint(p.start, lex);
    expect(hint && hint.length).toBe(p.start.length - 1);
    expect(new WhittleSolver(fairPredicate(lex, 2)).solve(hint!).best).toBe(p.par);
  });

  it('doublets: a wrong par is caught and hints step toward the target', () => {
    const p = generate('doublets', new Rng('neg'), 2, ctx()) as DoubletsPuzzle;
    expect(verifyDoublets({ ...p, par: p.par + 1 }, lex).ok).toBe(false);
    const next = doubletsHint(p.start, p.target, lex)!;
    expect(oneLetterApart(p.start, next)).toBe(true);
    const tier = p.start.length === 4 ? 2 : 3;
    expect(ladderGraph(lex, p.start.length, tier).distances(next).get(p.target)).toBe(p.par - 1);
    expect(verifyDoublets({ ...p, start: 'cold', target: 'warm', par: 4, path: ['cold', 'cord', 'card', 'ward', 'warm'] }, lex).ok).toBe(true);
  });

  it('bridge: SUN_POT has a unique answer, CAR_ has many and is rejected', () => {
    expect(solveBridge('sun', 'pot', lex)).toEqual(['flower']);
    const p = generate('bridge', new Rng('neg'), 2, ctx()) as BridgePuzzle;
    const bad: BridgePuzzle = structuredClone(p);
    bad.links[0] = { left: 'sun', answer: 'set', right: 'pot', reveal: 0 }; // sunset, but no "setpot"
    expect(verifyBridge(bad, lex).ok).toBe(false);
    expect(solveBridge('fire', 'work', lex).sort()).toEqual(['brick', 'house', 'wood']); // ambiguous: never shipped
    expect(solveBridge('foot', 'man', lex)).toEqual(['work']);
  });

  it('stowaways: SCOWL hides both COW and OWL so it can never be used', () => {
    const animals = CATEGORIES.find((c) => c.id === 'animals')!;
    const broad = broadMembers(animals);
    expect(membersInside('scowl', broad).sort()).toEqual(['cow', 'owl']);
    expect(isGiveaway('cats', 'cat', lex, broad)).toBe(true);
    expect(isGiveaway('horseshoe', 'horse', lex, broad)).toBe(true);
    expect(isGiveaway('pavilion', 'lion', lex, broad)).toBe(false);
    const p = generate('stowaways', new Rng('neg'), 3, ctx()) as StowawaysPuzzle;
    const bad: StowawaysPuzzle = structuredClone(p);
    bad.items[0] = { host: 'scowl', hidden: 'cow', index: 1 };
    bad.categoryId = 'animals';
    expect(verifyStowaways(bad, lex).ok).toBe(false);
  });
});

describe('difficulty actually scales', () => {
  const avg = (id: EventId, d: number, f: (p: Puzzle) => number) => {
    let s = 0;
    for (let i = 0; i < 10; i++) s += f(generate(id, new Rng(`scale-${id}-${i}`), d, ctx(i * 11)));
    return s / 10;
  };
  it('bluff gets rarer words and less time', () => {
    const tierAvg = (p: Puzzle) => {
      const b = p as BluffPuzzle;
      const ts = b.rounds.flatMap((r) => r.words.filter((_, i) => i !== r.fakeIndex).map((w) => data.bluff.reals.find((x) => x[0] === w)![1]));
      return ts.reduce((a, c) => a + c, 0) / ts.length;
    };
    const classic = (d: number) => {
      let t = 0;
      for (let i = 0; i < 10; i++) t += tierAvg(generateBluffFormat(new Rng(`scale-bluff-${i}`), d, ctx(i * 11), 'classic'));
      return t / 10;
    };
    expect(classic(5)).toBeGreaterThan(classic(1) + 1.5);
    expect((generate('bluff', new Rng('t'), 5, ctx()) as BluffPuzzle).timeMs).toBeLessThan((generate('bluff', new Rng('t'), 1, ctx()) as BluffPuzzle).timeMs);
  });
  it('tangles, whittles and doublets get longer', () => {
    expect(avg('tangle', 5, (p) => (p.kind === 'tangle' ? p.items[2].woven.length : 0))).toBeGreaterThan(avg('tangle', 1, (p) => (p.kind === 'tangle' ? p.items[2].woven.length : 0)));
    expect(avg('whittle', 5, (p) => (p.kind === 'whittle' ? p.start.length : 0))).toBeGreaterThan(avg('whittle', 1, (p) => (p.kind === 'whittle' ? p.start.length : 0)));
    expect(avg('doublets', 5, (p) => (p.kind === 'doublets' ? p.par : 0))).toBeGreaterThan(avg('doublets', 1, (p) => (p.kind === 'doublets' ? p.par : 0)));
  });
  it('switcheroo switches randomly and faster at the weekend', () => {
    const mon = generate('switcheroo', new Rng('sw'), 1, ctx()) as SwitcherooPuzzle;
    const sun = generate('switcheroo', new Rng('sw'), 5, ctx()) as SwitcherooPuzzle;
    expect(mon.switchMode).toBe('blocks');
    expect(sun.switchMode).toBe('random');
    expect(sun.timeMs).toBeLessThan(mon.timeMs);
  });
});

describe('schedules', () => {
  it('wildcard ordinal counts earlier appearances of the same wildcard', async () => {
    const { wildcardAt, wildcardDay } = await import('../src/engine/schedule');
    const seen = new Map<string, number>();
    for (let i = 0; i < 200; i++) {
      const w = wildcardAt(i);
      expect(w.ordinal).toBe(seen.get(w.id) ?? 0);
      expect(wildcardDay(w.id, w.ordinal)).toBe(i);
      seen.set(w.id, w.ordinal + 1);
    }
  });

  it('stowaways rotation: categories never repeat back to back; hosts rest at least a month', async () => {
    const { STOW_CYCLE, stowAppearance, stowOrdinal } = await import('../src/engine/puzzles/stowaways');
    const { buildDay } = await import('../src/engine/daily');
    const { isoFromIndex } = await import('../src/engine/date');
    for (let i = 0; i < STOW_CYCLE.length; i++) expect(STOW_CYCLE[i]).not.toBe(STOW_CYCLE[(i + 1) % STOW_CYCLE.length]);
    for (let ord = 0; ord < 60; ord++) {
      const a = stowAppearance(ord);
      expect(stowOrdinal(a.catId, a.j)).toBe(ord);
    }
    const last = new Map<string, number>();
    for (let i = 300; i < 420; i++) {
      const p = buildDay(isoFromIndex(i), data).events.map((e) => e.puzzle).find((x) => x.kind === 'stowaways');
      if (!p || p.kind !== 'stowaways') continue;
      for (const it of p.items) {
        const prev = last.get(it.host);
        if (prev !== undefined) expect(i - prev, it.host).toBeGreaterThanOrEqual(30);
        last.set(it.host, i);
      }
    }
  });

  it('daily content rests: tangle pairs for 10+ days, bluff real words for 4+ days', async () => {
    const { isoFromIndex } = await import('../src/engine/date');
    const pairs = new Map<string, number>();
    const reals = new Map<string, number>();
    for (let i = 150; i < 260; i++) {
      for (const { puzzle: p } of buildDay(isoFromIndex(i), data).events) {
        if (p.kind === 'tangle')
          for (const it of p.items) {
            const k = [it.a, it.b].sort().join('+');
            const prev = pairs.get(k);
            if (prev !== undefined) expect(i - prev, k).toBeGreaterThanOrEqual(10);
            pairs.set(k, i);
          }
        if (p.kind === 'bluff')
          for (const r of p.rounds)
            r.words.forEach((w, j) => {
              if (j === r.fakeIndex) return;
              const prev = reals.get(w);
              if (prev !== undefined) expect(i - prev, w).toBeGreaterThanOrEqual(4);
              reals.set(w, i);
            });
      }
    }
  });
});
