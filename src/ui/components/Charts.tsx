/**
 * Skill charts. One accent hue + recessive grey context (an "emphasis" form, not categorical),
 * thin 2px lines, a crosshair readout listing every skill, and the skill list beside the
 * charts doubles as the table view. Text always wears text tokens, never series colour.
 */
import { useRef, useState } from 'preact/hooks';
import { SKILL_META } from '../../engine/events';
import type { SkillMap } from '../../engine/skills';
import { SKILLS, type Skill } from '../../engine/types';

const fmt = (v: number | null | undefined) => (v === null || v === undefined ? '–' : Math.round(v).toString());

export function RadarChart({ skills, context, size = 300 }: { skills: SkillMap; context?: SkillMap | null; size?: number }) {
  const [hover, setHover] = useState<Skill | null>(null);
  const pad = 58;
  const c = size / 2;
  const R = c - pad;
  const n = SKILLS.length;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i: number, v: number) => [c + Math.cos(angle(i)) * R * (v / 100), c + Math.sin(angle(i)) * R * (v / 100)] as const;
  const poly = (m: SkillMap) =>
    SKILLS.map((s, i) => pt(i, Math.max(0, Math.min(100, m[s] ?? 0))))
      .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
      .join(' ');
  const known = SKILLS.filter((s) => skills[s] !== null).length;
  const desc = SKILLS.map((s) => `${SKILL_META[s].name} ${fmt(skills[s])}`).join(', ');

  return (
    <figure class="radar">
      <svg viewBox={`0 0 ${size} ${size}`} width="100%" role="img" aria-label={`Skill radar, out of 100: ${desc}`}>
        {[25, 50, 75, 100].map((ring) => (
          <polygon class={`radar-ring ${ring === 100 ? 'is-outer' : ''}`} points={SKILLS.map((_, i) => pt(i, ring).join(',')).join(' ')} />
        ))}
        {SKILLS.map((_, i) => {
          const [x, y] = pt(i, 100);
          return <line class="radar-spoke" x1={c} y1={c} x2={x} y2={y} />;
        })}
        {context && <polygon class="radar-context" points={poly(context)} />}
        {known > 0 && <polygon class="radar-area" points={poly(skills)} />}
        {SKILLS.map((s, i) => {
          const v = skills[s];
          const [x, y] = pt(i, Math.max(0, Math.min(100, v ?? 0)));
          const [lx, ly] = pt(i, 128);
          const anchor = Math.abs(lx - c) < 8 ? 'middle' : lx < c ? 'end' : 'start';
          return (
            <g
              class={`radar-vertex ${hover === s ? 'is-hover' : ''}`}
              tabIndex={0}
              onPointerEnter={() => setHover(s)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(s)}
              onBlur={() => setHover(null)}
              aria-label={`${SKILL_META[s].name}: ${fmt(v)}${context ? `, four weeks ago ${fmt(context[s])}` : ''}`}
            >
              <circle class="radar-hit" cx={x} cy={y} r={14} />
              {v !== null && <circle class="radar-dot" cx={x} cy={y} r={hover === s ? 6 : 4.5} />}
              <text class="radar-label" x={lx} y={ly - 6} text-anchor={anchor}>
                {SKILL_META[s].short}
              </text>
              <text class="radar-value" x={lx} y={ly + 12} text-anchor={anchor}>
                {fmt(v)}
                {hover === s && context && context[s] !== null ? ` (was ${fmt(context[s])})` : ''}
              </text>
            </g>
          );
        })}
      </svg>
      {context && (
        <figcaption class="chart-legend">
          <span class="legend-item">
            <span class="legend-swatch is-accent" /> Now
          </span>
          <span class="legend-item">
            <span class="legend-swatch is-context" /> 4 weeks ago
          </span>
        </figcaption>
      )}
    </figure>
  );
}

export function Sparkline({ values, w = 72, h = 22 }: { values: Array<number | null>; w?: number; h?: number }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] !== null);
  if (pts.length < 2) return <svg width={w} height={h} aria-hidden="true" />;
  const lo = Math.min(...pts.map((p) => p[1]));
  const hi = Math.max(...pts.map((p) => p[1]));
  const span = Math.max(8, hi - lo);
  const x = (i: number) => 2 + (i / Math.max(1, values.length - 1)) * (w - 4);
  const y = (v: number) => h - 3 - ((v - lo) / span) * (h - 6);
  const d = pts.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const [li, lv] = pts[pts.length - 1];
  return (
    <svg class="sparkline" width={w} height={h} aria-hidden="true">
      <path d={d} />
      <circle cx={x(li)} cy={y(lv)} r={2.5} />
    </svg>
  );
}

export function TrendChart({ history, focus }: { history: Array<{ date: string; skills: SkillMap }>; focus: Skill }) {
  const [hx, setHx] = useState<number | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const W = 340;
  const H = 190;
  const m = { l: 30, r: 54, t: 12, b: 26 };
  const n = history.length;
  const x = (i: number) => m.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - m.l - m.r));
  const y = (v: number) => m.t + (1 - v / 100) * (H - m.t - m.b);
  const path = (s: Skill) => {
    let d = '';
    let pen = false;
    history.forEach((h, i) => {
      const v = h.skills[s];
      if (v === null || v === undefined) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const onMove = (e: PointerEvent) => {
    const svg = box.current;
    if (!svg || n < 2) return;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - m.l) / (W - m.l - m.r)) * (n - 1));
    setHx(Math.max(0, Math.min(n - 1, i)));
  };
  const last = [...history].reverse().find((h) => h.skills[focus] !== null);
  const lastIdx = last ? history.lastIndexOf(last) : -1;
  const hovered = hx !== null ? history[hx] : null;
  const shortDate = (iso: string) => {
    const [, mo, d] = iso.split('-').map(Number);
    return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1]}`;
  };

  return (
    <figure class="trend">
      <div class="trend-wrap">
        <svg
          ref={box}
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          role="img"
          aria-label={`${SKILL_META[focus].name} over ${n} sessions, from ${fmt(history.find((h) => h.skills[focus] !== null)?.skills[focus])} to ${fmt(last?.skills[focus])}.`}
          onPointerMove={onMove}
          onPointerLeave={() => setHx(null)}
        >
          {[0, 50, 100].map((t) => (
            <g>
              <line class="trend-grid" x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} />
              <text class="trend-tick" x={m.l - 6} y={y(t) + 4} text-anchor="end">
                {t}
              </text>
            </g>
          ))}
          {n > 1 && (
            <>
              <text class="trend-tick" x={m.l} y={H - 6} text-anchor="start">
                {shortDate(history[0].date)}
              </text>
              <text class="trend-tick" x={W - m.r} y={H - 6} text-anchor="end">
                {shortDate(history[n - 1].date)}
              </text>
            </>
          )}
          {SKILLS.filter((s) => s !== focus).map((s) => (
            <path class="trend-context" d={path(s)} />
          ))}
          <path class="trend-line" d={path(focus)} />
          {n === 1 && last && <circle class="trend-dot" cx={x(0)} cy={y(last.skills[focus]!)} r={4} />}
          {last && lastIdx >= 0 && (
            <>
              <circle class="trend-dot" cx={x(lastIdx)} cy={y(last.skills[focus]!)} r={4} />
              <text class="trend-end" x={x(lastIdx) + 8} y={y(last.skills[focus]!) + 4}>
                {SKILL_META[focus].short}
              </text>
            </>
          )}
          {hx !== null && <line class="trend-cross" x1={x(hx)} x2={x(hx)} y1={m.t} y2={H - m.b} />}
          {hx !== null && hovered?.skills[focus] !== null && hovered && <circle class="trend-dot" cx={x(hx)} cy={y(hovered.skills[focus]!)} r={5} />}
        </svg>
        {hovered && hx !== null && (
          <div class="tooltip" style={{ left: `${(x(hx) / W) * 100}%` }} role="presentation">
            <p class="tooltip-date">{shortDate(hovered.date)}</p>
            {SKILLS.map((s) => (
              <p class={`tooltip-row ${s === focus ? 'is-focus' : ''}`}>
                <b class="tabular">{fmt(hovered.skills[s])}</b> <span>{SKILL_META[s].short}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <figcaption class="chart-legend">
        <span class="legend-item">
          <span class="legend-swatch is-accent" /> {SKILL_META[focus].name}
        </span>
        <span class="legend-item">
          <span class="legend-swatch is-context" /> other skills
        </span>
      </figcaption>
    </figure>
  );
}
