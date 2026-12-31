import { useState } from 'preact/hooks';
import { EPOCH, isoFromDate, monthName, prettyDate, puzzleNumber, todayISO } from '../../engine/date';
import { labelFor, difficultyFor } from '../../engine/difficulty';
import { useStore } from '../../state/store';
import { SaveStatus } from '../components/SaveStatus';
import { MedalDisc, Screen } from '../components/common';
import { Icon } from '../components/Icon';
import { navigate } from '../router';

function monthKey(iso: string) {
  return iso.slice(0, 7);
}

function addMonths(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function ArchiveScreen() {
  const today = todayISO();
  const days = useStore((s) => s.days);
  const [month, setMonth] = useState(monthKey(today));
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first grid
  const minMonth = monthKey(EPOCH);
  const maxMonth = monthKey(today);
  const done = Object.values(days).filter((d) => d.record);
  const archiveDone = done.filter((d) => d.record!.kind === 'archive').length;

  return (
    <Screen title="Archive" class="archive">
      <p class="lede">Every past day, playable any time. Same puzzles everyone got that day. Archive days earn XP but leave your streak alone.</p>
      <section class="card calendar" aria-labelledby="cal-h">
        <div class="cal-head">
          <button class="icon-btn" onClick={() => setMonth(addMonths(month, -1))} disabled={month <= minMonth} aria-label="Previous month">
            <Icon name="back" />
          </button>
          <h2 id="cal-h" class="cal-title">
            {monthName(m - 1)} {y}
          </h2>
          <button class="icon-btn" onClick={() => setMonth(addMonths(month, 1))} disabled={month >= maxMonth} aria-label="Next month">
            <Icon name="next" />
          </button>
        </div>
        <div class="cal-grid">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => (
            <span class="cal-dow" aria-hidden="true">
              {d}
            </span>
          ))}
          {Array.from({ length: lead }, () => (
            <span />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const iso = isoFromDate(new Date(Date.UTC(y, m - 1, i + 1)));
            const future = iso > today;
            const before = iso < EPOCH;
            const play = days[iso];
            const rec = play?.record;
            const golds = rec ? rec.events.filter((e) => e.medal === 'gold').length : 0;
            const started = !!play && !rec;
            const label = labelFor(difficultyFor(iso));
            const aria = `${prettyDate(iso)}, ${label.name}${rec ? `, done, ${rec.total} points, ${golds} golds` : started ? ', in progress' : ''}`;
            return future || before ? (
              <span class="cal-day is-future" aria-hidden="true">
                {i + 1}
              </span>
            ) : (
              <button
                class={`cal-day ${iso === today ? 'is-today' : ''} ${rec ? 'is-done' : ''} ${rec?.perfect ? 'is-perfect' : ''} ${started ? 'is-started' : ''}`}
                style={{ '--diff': difficultyFor(iso) }}
                onClick={() => navigate(iso === today ? '/' : `/day/${iso}`)}
              >
                <span class="cal-num" aria-hidden="true">
                  {i + 1}
                </span>
                <span class="sr-only">{aria}</span>
                <span class="cal-mark" aria-hidden="true">{rec ? <MedalDisc medal={golds >= 3 ? 'gold' : golds >= 1 ? 'silver' : 'bronze'} size={14} /> : <span class="cal-diff" />}</span>
              </button>
            );
          })}
        </div>
        <p class="cal-legend small muted">
          <span class="cal-diff cal-diff-demo" aria-hidden="true" /> difficulty · <MedalDisc medal="gold" size={12} /> 3+ golds · <MedalDisc medal="silver" size={12} /> 1–2 ·{' '}
          <MedalDisc medal="bronze" size={12} /> finished
        </p>
      </section>
      <section class="kpis kpis-3">
        <div class="kpi">
          <span class="kpi-num tabular">{done.length}</span>
          <span class="kpi-label">days completed</span>
        </div>
        <div class="kpi">
          <span class="kpi-num tabular">{done.length ? Math.round(done.reduce((a, d) => a + d.record!.total, 0) / done.length).toLocaleString('en-GB') : '–'}</span>
          <span class="kpi-label">average day</span>
        </div>
        <div class="kpi">
          <span class="kpi-num tabular">{done.length ? Math.max(...done.map((d) => d.record!.total)).toLocaleString('en-GB') : '–'}</span>
          <span class="kpi-label">best day</span>
        </div>
      </section>
      <p class="muted small center">
        {archiveDone ? `${archiveDone} played from the archive · ` : ''}
        {puzzleNumber(today)} days of Lexathlon so far
      </p>
      <SaveStatus />
    </Screen>
  );
}
