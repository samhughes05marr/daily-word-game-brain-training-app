/** History-aware feedback blocks: the sentence that matters, the numbers behind it, and recent form. */
import { useState } from 'preact/hooks';
import type { DayInsight, EventInsight, Stat, Tone } from '../../engine/insights';
import { Icon } from './Icon';

const TONE_ICON: Record<Tone, string> = { first: 'star', best: 'star', up: 'trend', steady: 'target', down: 'info' };

/** Recent scores as thin columns; the latest is drawn in the event colour, the rest recede. */
export function FormBars({ values, max, avg, unit = 'pts', labels, caption }: { values: number[]; max: number; avg?: number; unit?: string; labels?: string[]; caption: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (values.length < 2) return null;
  const W = 300;
  const H = 72;
  const top = 16;
  const n = values.length;
  const slot = W / Math.max(n, 6);
  const bw = Math.min(18, slot * 0.56);
  const y = (v: number) => top + (1 - Math.max(0, Math.min(1, v / max))) * (H - top);
  const x0 = (i: number) => W - (n - i) * slot + (slot - bw) / 2;
  const last = n - 1;
  const fmt = (v: number) => Math.round(v).toLocaleString('en-GB');
  const tip = hover ?? null;
  return (
    <figure class="formbars">
      <svg viewBox={`0 0 ${W} ${H + 2}`} role="img" aria-label={caption} onPointerLeave={() => setHover(null)}>
        {avg !== undefined && <line class="formbars-avg" x1={0} x2={W} y1={y(avg)} y2={y(avg)} />}
        {values.map((v, i) => (
          <g onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
            <rect class="formbars-hit" x={x0(i) - (slot - bw) / 2} y={0} width={slot} height={H} />
            <rect class={`formbars-bar ${i === last ? 'is-now' : ''} ${tip === i ? 'is-hover' : ''}`} x={x0(i)} y={y(v)} width={bw} height={Math.max(2, H - y(v))} rx={Math.min(4, bw / 2)} />
          </g>
        ))}
        <text class="formbars-now" x={Math.min(W - 2, x0(last) + bw)} y={Math.max(11, y(values[last]) - 5)} text-anchor="end">
          {fmt(values[last])}
        </text>
      </svg>
      {tip !== null && (
        <div class="formbars-tip" style={{ left: `${((x0(tip) + bw / 2) / W) * 100}%` }} aria-hidden="true">
          <b>{fmt(values[tip])}</b> {unit}
          <span>{labels?.[tip] ?? (tip === last ? 'this time' : `${last - tip} ago`)}</span>
        </div>
      )}
      {avg !== undefined && (
        <figcaption class="formbars-key" aria-hidden="true">
          <span class="formbars-key-avg" /> recent average · <span class="formbars-key-now" /> this result
        </figcaption>
      )}
    </figure>
  );
}

export function StatRow({ stats }: { stats: Stat[] }) {
  if (!stats.length) return null;
  return (
    <dl class="statrow">
      {stats.map((s) => (
        <div>
          <dt>{s.label}</dt>
          <dd>
            <span class="statrow-value tabular">{s.value}</span>
            {s.note && (
              <span class={`statrow-note ${s.dir ? `is-${s.dir}` : ''}`}>
                {s.dir === 'up' && <Icon name="trend" size={13} />}
                {s.note}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function EventInsightCard({ insight, max = 1000 }: { insight: EventInsight; max?: number }) {
  const prior = insight.spark.slice(0, -1);
  const avg = prior.length >= 2 ? prior.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, prior.length) : undefined;
  return (
    <section class={`insight card is-${insight.tone}`} aria-labelledby="insight-h">
      <p class="insight-kicker">
        <Icon name={TONE_ICON[insight.tone]} size={16} /> Against your history
      </p>
      <h2 id="insight-h" class="insight-head">
        {insight.headline}
      </h2>
      {insight.detail && <p class="insight-detail">{insight.detail}</p>}
      <FormBars values={insight.spark} max={max} avg={avg} caption={`Your last ${insight.spark.length} scores, oldest first: ${insight.spark.join(', ')}.`} />
      <StatRow stats={insight.stats} />
    </section>
  );
}

export function DayInsightCard({ insight }: { insight: DayInsight }) {
  const totals = insight.spark.map((s) => s.total);
  const prior = totals.slice(0, -1);
  const avg = prior.length >= 2 ? prior.slice(-7).reduce((a, b) => a + b, 0) / Math.min(7, prior.length) : undefined;
  const labels = insight.spark.map((s) => new Date(`${s.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }));
  return (
    <section class={`insight card is-${insight.tone}`} aria-labelledby="day-insight-h">
      <p class="insight-kicker">
        <Icon name={TONE_ICON[insight.tone]} size={16} /> Against your history
      </p>
      <h2 id="day-insight-h" class="insight-head">
        {insight.headline}
      </h2>
      <ul class="insight-lines">
        {insight.lines.map((l) => (
          <li>{l}</li>
        ))}
      </ul>
      <FormBars values={totals} max={Math.max(6000, ...totals)} avg={avg} labels={labels} caption={`Your last ${totals.length} day totals, oldest first: ${totals.join(', ')}.`} />
      <StatRow stats={insight.stats} />
    </section>
  );
}
