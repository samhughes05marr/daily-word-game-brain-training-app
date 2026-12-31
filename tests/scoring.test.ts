import { describe, expect, it } from 'vitest';
import { Rng } from '../src/engine/rng';
import { generate, score } from '../src/engine/daily';
import { ALL_EVENTS, type EventId } from '../src/engine/types';
import { scoreBluff, type BluffPuzzle } from '../src/engine/puzzles/bluff';
import { scoreFlashback, type FlashbackPuzzle } from '../src/engine/puzzles/flashback';
import { scoreSwitcheroo, type SwitcherooPuzzle } from '../src/engine/puzzles/switcheroo';
import { scoreWhittle, type WhittlePuzzle } from '../src/engine/puzzles/whittle';
import { scoreDoublets, type DoubletsPuzzle } from '../src/engine/puzzles/doublets';
import { scoreTangle, type TanglePuzzle } from '../src/engine/puzzles/tangle';
import { scoreBridge, type BridgePuzzle } from '../src/engine/puzzles/bridge';
import { scoreStowaways, type StowawaysPuzzle } from '../src/engine/puzzles/stowaways';
import { ctx, data, emptyResult, perfectResult } from './helpers';

const gen = <T>(id: EventId, d = 3) => generate(id, new Rng(`score-${id}`), d, ctx()) as T;

describe.each(ALL_EVENTS)('%s scoring', (id) => {
  it('a flawless run scores 1000 and gold in every mode; doing nothing scores 0', () => {
    const p = gen<Parameters<typeof score>[0]>(id);
    for (const mode of ['standard', 'zen'] as const) {
      const s = score(p, perfectResult(p), mode, data.lex);
      expect(s.points, `${id} ${mode}`).toBeGreaterThanOrEqual(950);
      expect(s.medal).toBe('gold');
      expect(s.hints).toBe(0);
    }
    const e = score(p, emptyResult(p), 'standard', data.lex);
    expect(e.points).toBe(0);
    expect(e.medal).toBe('none');
  });

  it('reports skill performance only for the skills it trains, in 0..1', () => {
    const p = gen<Parameters<typeof score>[0]>(id);
    const s = score(p, perfectResult(p), 'standard', data.lex);
    const keys = Object.keys(s.skillPerf);
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) {
      const v = s.skillPerf[k as keyof typeof s.skillPerf]!;
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe('event-specific scoring rules', () => {
  it('bluff: speed matters in standard but not in zen; hints cost 30', () => {
    const p = gen<BluffPuzzle>('bluff');
    const slow = { answers: p.rounds.map((r) => ({ chosen: r.fakeIndex, rtMs: p.timeMs - 10, hinted: false })) };
    expect(scoreBluff(p, slow, 'standard').points).toBe(700);
    expect(scoreBluff(p, slow, 'zen').points).toBe(1000);
    const hinted = { answers: p.rounds.map((r, i) => ({ chosen: r.fakeIndex, rtMs: 100, hinted: i === 0 })) };
    expect(scoreBluff(p, hinted, 'standard').points).toBe(970);
    expect(scoreBluff(p, hinted, 'standard').hints).toBe(1);
    const wrong = { answers: p.rounds.map((r) => ({ chosen: (r.fakeIndex + 1) % 3, rtMs: 100, hinted: false })) };
    expect(scoreBluff(p, wrong, 'standard').points).toBe(0);
  });

  it('flashback: tapping everything is punished, the lure costs double', () => {
    const p = gen<FlashbackPuzzle>('flashback', 1);
    const all = scoreFlashback(p, { selected: p.grid.map((c) => c.word), hintUsed: false }, 'standard');
    expect(all.points).toBeLessThan(400);
    const studied = p.grid.filter((c) => c.type === 'studied').map((c) => c.word);
    const withLure = scoreFlashback(p, { selected: [...studied, p.lures[0]], hintUsed: false }, 'standard');
    const foil = p.grid.find((c) => c.type === 'foil')!.word;
    const withFoil = scoreFlashback(p, { selected: [...studied, foil], hintUsed: false }, 'standard');
    expect(withLure.points).toBeLessThan(withFoil.points);
    expect(withLure.flags).not.toContain('lure-dodged');
    expect(withFoil.flags).toContain('lure-dodged');
  });

  it('switcheroo: timeouts are misses and slow-mo costs 80', () => {
    const p = gen<SwitcherooPuzzle>('switcheroo');
    const half = { answers: p.cards.map((c, i) => ({ side: i % 2 ? c.answer : null, rtMs: 300 })), slowMoUsed: false };
    const s = scoreSwitcheroo(p, half, 'standard');
    expect(s.accuracy).toBeCloseTo(Math.floor(p.cards.length / 2) / p.cards.length, 5);
    const perfect = { answers: p.cards.map((c) => ({ side: c.answer, rtMs: 300 })), slowMoUsed: false };
    expect(scoreSwitcheroo(p, perfect, 'zen').points - scoreSwitcheroo(p, { ...perfect, slowMoUsed: true }, 'zen').points).toBe(80);
  });

  it('whittle: stopping halfway gives half; undos and hints cost', () => {
    const p = gen<WhittlePuzzle>('whittle');
    const half = Math.floor((p.path.length - 1) / 2);
    const s = scoreWhittle(p, { chain: p.path.slice(0, half + 1), undos: 0, hints: 0, slips: 0, timeMs: 1 }, 'standard');
    expect(s.points).toBe(Math.round((1000 * half) / (p.path.length - 1)));
    const full = scoreWhittle(p, { chain: p.path, undos: 2, hints: 1, slips: 5, timeMs: 1 }, 'standard');
    expect(full.points).toBe(1000 - 120 - 150);
    expect(full.flags).toContain('whittle-par');
  });

  it('doublets: each extra step costs 120', () => {
    const p = gen<DoubletsPuzzle>('doublets');
    const oneExtra = [...p.path.slice(0, -1), 'detour', p.target];
    expect(scoreDoublets(p, { chain: oneExtra, reached: true, hints: 0, timeMs: 1 }, 'standard').points).toBe(880);
    expect(scoreDoublets(p, { chain: p.path, reached: true, hints: 1, timeMs: 1 }, 'standard').points).toBe(850);
  });

  it('tangle, bridge, stowaways: partial credit is proportional', () => {
    const t = gen<TanglePuzzle>('tangle');
    expect(scoreTangle(t, { items: [{ solved: true, misses: 0, hints: 0, timeMs: 1 }, { solved: false, misses: 0, hints: 0, timeMs: 1 }, { solved: false, misses: 0, hints: 0, timeMs: 1 }] }, 'standard').points).toBe(333);
    const b = gen<BridgePuzzle>('bridge');
    const br = { links: b.links.map((_, i) => ({ solved: i < 3, wrong: 0, hints: 0 })), timeMs: 1 };
    expect(scoreBridge(b, br, 'standard').points).toBe(600);
    const st = gen<StowawaysPuzzle>('stowaways');
    const sr = { items: st.items.map((_, i) => ({ found: i < 3, wrong: 0, hinted: false })), timeMs: 1 };
    expect(scoreStowaways(st, sr, 'standard').points).toBe(500);
  });

  it('timed mode rewards speed on thinking events', () => {
    const p = gen<WhittlePuzzle>('whittle');
    const fast = scoreWhittle(p, { chain: p.path, undos: 0, hints: 0, slips: 0, timeMs: 5000 }, 'timed');
    const slow = scoreWhittle(p, { chain: p.path, undos: 0, hints: 0, slips: 0, timeMs: 600000 }, 'timed');
    expect(fast.points).toBe(1000);
    expect(slow.points).toBe(800);
  });
});
