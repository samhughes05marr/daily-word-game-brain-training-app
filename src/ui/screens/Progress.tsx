import { useState } from 'preact/hooks';
import { dayIndex, todayISO } from '../../engine/date';
import { EVENTS, SKILL_META } from '../../engine/events';
import { currentTitle, levelInfo, liveStreak } from '../../engine/progress';
import { clearWeakest, strongestSkill, weakestSkill, type SkillMap } from '../../engine/skills';
import { ALL_EVENTS, SKILLS, type Skill } from '../../engine/types';
import { useStore } from '../../state/store';
import { completedDays, eventForms } from '../../engine/insights';
import { FormBars } from '../components/Insight';
import { RadarChart, Sparkline, TrendChart } from '../components/Charts';
import { MedalDisc, Meter, Screen } from '../components/common';
import { EventGlyph } from '../components/EventGlyph';
import { Icon } from '../components/Icon';
import { navigate } from '../router';

export function ProgressScreen() {
  const progress = useStore((s) => s.progress);
  const days = useStore((s) => s.days);
  const [focus, setFocus] = useState<Skill>(() => weakestSkill(progress.skills) ?? 'vocab');
  const today = todayISO();
  const lvl = levelInfo(progress.xp);
  const hist = progress.skillHistory;
  const weak = clearWeakest(progress.skills);
  const strong = strongestSkill(progress.skills);
  const known = SKILLS.filter((s) => progress.skills[s] !== null).length;
  // context polygon: the latest snapshot at least 28 days old
  const ctx: SkillMap | null = [...hist].reverse().find((h) => dayIndex(today) - dayIndex(h.date) >= 28)?.skills ?? null;
  const twoWeeks = [...hist].reverse().find((h) => dayIndex(today) - dayIndex(h.date) >= 14)?.skills ?? hist[0]?.skills ?? null;
  const records = Object.values(days).filter((d) => d.record).map((d) => d.record!);
  const medals = { gold: 0, silver: 0, bronze: 0 };
  records.forEach((r) => r.events.forEach((e) => e.medal !== 'none' && medals[e.medal]++));
  const save = useStore((s) => s);
  const forms = eventForms(save, ALL_EVENTS);
  const recentDays = completedDays(save).slice(-14);

  return (
    <Screen title="Progress" class="progress">
      <section class="card level-card">
        <div class="level-row">
          <span class="level-badge level-badge-l">Lv {lvl.level}</span>
          <div>
            <p class="level-title">{currentTitle(progress).name}</p>
            <p class="muted small">
              {progress.xp.toLocaleString('en-US')} XP · {lvl.need - lvl.into} to level {lvl.level + 1}
            </p>
          </div>
        </div>
        <Meter value={lvl.into} max={lvl.need} label={`Level progress: ${lvl.into} of ${lvl.need} XP`} />
      </section>

      <section class="kpis" aria-label="Totals">
        <div class="kpi">
          <span class="kpi-num tabular">{liveStreak(progress, today).streak}</span>
          <span class="kpi-label">streak · best {progress.bestStreak}</span>
        </div>
        <div class="kpi">
          <span class="kpi-num tabular">{progress.dailiesDone + progress.archiveDone}</span>
          <span class="kpi-label">days played</span>
        </div>
        <div class="kpi">
          <span class="kpi-num tabular">{progress.perfectDays}</span>
          <span class="kpi-label">perfect days</span>
        </div>
        <div class="kpi">
          <span class="kpi-num tabular">{progress.practiceDone}</span>
          <span class="kpi-label">practice rounds</span>
        </div>
      </section>

      {recentDays.length >= 2 && (
        <section class="card" aria-labelledby="recent-h" style={{ '--hue': 168 }}>
          <h2 id="recent-h" class="section-title">
            Recent days
          </h2>
          <FormBars
            values={recentDays.map((r) => r.total)}
            max={Math.max(...recentDays.map((r) => r.events.length * 1000))}
            avg={recentDays.reduce((a, r) => a + r.total, 0) / recentDays.length}
            labels={recentDays.map((r) => new Date(`${r.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }))}
            caption={`Your last ${recentDays.length} completed day totals, oldest first: ${recentDays.map((r) => r.total).join(', ')}.`}
          />
        </section>
      )}

      <section class="card skills-card" aria-labelledby="skills-h">
        <h2 id="skills-h" class="section-title">
          Brain profile
        </h2>
        {known === 0 ? (
          <div class="empty">
            <RadarChart skills={progress.skills} />
            <p class="center muted">Play an event and your six skills start to appear here. Each event trains one or two of them.</p>
          </div>
        ) : (
          <>
            <RadarChart skills={progress.skills} context={ctx} />
            {!weak && known === 5 && <p class="center muted small">A beautifully balanced brain. Keep it that way: mix up your practice.</p>}
            {weak && known >= 3 && (
              <div class="weak-callout">
                <Icon name="target" size={20} />
                <p>
                  <span>
                    Weakest: <b>{SKILL_META[weak].name}</b>
                  </span>
                  {strong && strong !== weak && (
                    <span class="muted small">Strongest: {SKILL_META[strong].name}</span>
                  )}
                  <span class="muted small">{SKILL_META[weak].blurb}</span>
                </p>
                <button class="btn btn-ghost" onClick={() => navigate(`/practice?skill=${weak}`)}>
                  Train it
                </button>
              </div>
            )}
          </>
        )}
        <table class="skill-table">
          <caption class="sr-only">Skill scores out of 100, with change over two weeks</caption>
          <thead>
            <tr>
              <th scope="col">Skill</th>
              <th scope="col" class="num">
                Now
              </th>
              <th scope="col" class="num">
                2 wk
              </th>
              <th scope="col">
                <span class="sr-only">Trend</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {SKILLS.map((s) => {
              const v = progress.skills[s];
              const was = twoWeeks?.[s] ?? null;
              const delta = v !== null && was !== null ? Math.round(v - was) : null;
              return (
                <tr class={focus === s ? 'is-focus' : ''}>
                  <th scope="row">
                    <button class="skill-pick" aria-pressed={focus === s} onClick={() => setFocus(s)}>
                      {SKILL_META[s].name}
                    </button>
                  </th>
                  <td class="num tabular">{v === null ? '–' : Math.round(v)}</td>
                  <td class={`num tabular small ${delta && delta > 0 ? 'up' : delta && delta < 0 ? 'down' : 'muted'}`}>
                    {delta === null || delta === 0 ? '·' : delta > 0 ? `▲${delta}` : `▼${-delta}`}
                  </td>
                  <td>
                    <Sparkline values={hist.slice(-30).map((h) => h.skills[s])} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section class="card" aria-labelledby="trend-h">
        <h2 id="trend-h" class="section-title">
          Trend: {SKILL_META[focus].name}
        </h2>
        {hist.length >= 2 ? (
          <TrendChart history={hist.slice(-60)} focus={focus} />
        ) : (
          <p class="muted">Two days of play and a line appears here. Pick a skill in the table above to spotlight it.</p>
        )}
        <p class="muted small">Scores blend accuracy with how hard the day was: a gold on a Brutal Sunday is worth more than one on a Gentle Monday.</p>
      </section>

      <section class="card" aria-labelledby="form-h">
        <h2 id="form-h" class="section-title">
          Form by event
        </h2>
        <p class="muted small">Your last five plays against your best, with the trend over the five before.</p>
        <table class="form-table">
          <thead>
            <tr>
              <th scope="col">Event</th>
              <th scope="col" class="num">Recent</th>
              <th scope="col" class="num">Best</th>
              <th scope="col" class="trend-col">
                Trend
              </th>
            </tr>
          </thead>
          <tbody>
            {forms.map((f) => (
              <tr style={{ '--hue': EVENTS[f.id].hue }}>
                <th scope="row">
                  <span class="pb-ev">
                    <EventGlyph id={f.id} size={26} /> {EVENTS[f.id].name}
                  </span>
                </th>
                <td class="num tabular">{f.plays ? f.avg.toLocaleString('en-GB') : '–'}</td>
                <td class="num tabular">{f.plays ? f.best.toLocaleString('en-GB') : '–'}</td>
                <td class="trend-col">
                  {f.plays >= 2 ? <Sparkline values={f.spark} w={56} h={20} /> : null}
                  <span class={`form-trend ${f.trend === null ? '' : f.trend > 20 ? 'up' : f.trend < -20 ? 'down' : ''}`}>
                    {f.trend === null ? (f.plays ? `${f.plays} play${f.plays > 1 ? 's' : ''}` : 'not yet') : f.trend > 20 ? `+${f.trend}` : f.trend < -20 ? `−${-f.trend}` : 'steady'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="medal-tally">
          <MedalDisc medal="gold" size={20} /> {medals.gold} <MedalDisc medal="silver" size={20} /> {medals.silver} <MedalDisc medal="bronze" size={20} /> {medals.bronze}
          <span class="muted small">· best day {progress.pbs.day ? progress.pbs.day.toLocaleString('en-GB') : '–'}</span>
        </p>
      </section>
    </Screen>
  );
}
