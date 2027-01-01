import { useEffect, useMemo, useState } from 'preact/hooks';
import { prettyDate, puzzleNumber, todayISO } from '../../engine/date';
import { labelFor } from '../../engine/difficulty';
import { EVENTS } from '../../engine/events';
import { BADGES, levelInfo, liveStreak, MAX_FREEZES, type StreakEvent } from '../../engine/progress';
import { shareText } from '../../engine/share';
import { useStore } from '../../state/store';
import { BadgeSeal, CountUp, MedalDisc, Meter, Screen, plural } from '../components/common';
import { DayInsightCard } from '../components/Insight';
import { dayInsight } from '../../engine/insights';
import { SKILL_META } from '../../engine/events';
import { SKILLS } from '../../engine/types';
import { getState } from '../../state/store';
import { EventGlyph } from '../components/EventGlyph';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { confetti } from '../fx/confetti';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { navigate } from '../router';

export function BadgeToast({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  return (
    <section class="card badges-new" aria-label="New badges">
      <h2 class="section-title">New badge{ids.length > 1 ? 's' : ''}!</h2>
      <ul class="badge-row">
        {ids.map((id) => {
          const b = BADGES.find((x) => x.id === id);
          if (!b) return null;
          return (
            <li class="badge-new">
              <BadgeSeal name={b.name} size={40} />
              <span>
                <b>{b.name}</b>
                <span class="muted small">{b.desc}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SkillMoves({ before, after }: { before: Record<string, number | null>; after: Record<string, number | null> }) {
  const moves = SKILLS.map((k) => ({ k, b: before[k], a: after[k] }))
    .filter((m) => m.a !== null)
    .map((m) => ({ ...m, d: m.b === null ? null : Math.round(m.a! - m.b) }));
  if (!moves.length) return null;
  return (
    <div class="skill-moves">
      <p class="small muted">Skill estimates after today</p>
      <ul>
        {moves.map((m) => (
          <li>
            <span>{SKILL_META[m.k].name}</span>
            <b class="tabular">{Math.round(m.a!)}</b>
            <span class={`skill-move ${m.d === null ? '' : m.d > 0 ? 'is-up' : m.d < 0 ? 'is-down' : ''}`}>{m.d === null ? 'new' : m.d === 0 ? '±0' : `${m.d > 0 ? '+' : '−'}${Math.abs(m.d)}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const STREAK_COPY: Record<StreakEvent, (n: number) => string> = {
  started: () => 'Day one of your streak. Every legend starts somewhere.',
  continued: (n) => `${n} days running. Your vocabulary is getting suspiciously fit.`,
  'freeze-used': (n) => `A streak freeze covered the gap. ${n} days and counting.`,
  'fresh-start': () => 'Fresh start! Welcome back. Streaks are nice; showing up is nicer.',
  'same-day': (n) => `${n}-day streak.`,
  archive: () => 'Archive days earn XP but don’t touch your streak.',
};

function headlineFor(total: number, golds: number, perfect: boolean) {
  if (perfect) return 'A perfect day';
  if (golds >= 4) return 'Gold rush';
  if (total >= 4800) return 'Podium finish';
  if (total >= 3600) return 'Strong showing';
  if (total >= 2400) return 'Solid session';
  return 'Every rep counts';
}

export function SummaryScreen({ date }: { date: string }) {
  const play = useStore((s) => s.days[date]);
  const progress = useStore((s) => s.progress);
  const [copied, setCopied] = useState<'idle' | 'copied' | 'shared' | 'failed'>('idle');
  const rec = play?.record;
  const out = play?.outcome;
  const isToday = date === todayISO();
  const streakNow = liveStreak(progress, todayISO()).streak;
  const text = useMemo(() => (rec ? shareText(rec, puzzleNumber(date), rec.kind === 'daily' ? progress.streak : 0) : ''), [rec, progress.streak]);

  useEffect(() => {
    if (!rec) return;
    const golds = rec.events.filter((e) => e.medal === 'gold').length;
    if (rec.perfect || golds >= 2) {
      setTimeout(() => confetti({ count: rec.perfect ? 220 : 140, spread: 1.2 }), 250);
      sfx.fanfare();
      haptic.medal();
    }
    announce(`Day complete. ${rec.total} points. ${golds} golds.`, true);
  }, []);

  if (!rec || !out) {
    return (
      <Screen title="Not finished yet" back="/">
        <p class="center">Finish every event to see the day's summary.</p>
        <button class="btn btn-primary" onClick={() => navigate(isToday ? '/' : `/day/${date}`)}>
          Back to the card
        </button>
      </Screen>
    );
  }

  const golds = rec.events.filter((e) => e.medal === 'gold').length;
  const lvl = levelInfo(progress.xp);
  const label = labelFor(rec.difficulty);

  const share = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try {
          await navigator.share({ text });
          setCopied('shared');
          announce('Result shared. No spoilers inside.');
          return;
        } catch (e) {
          if ((e as Error)?.name === 'AbortError') return; // the player changed their mind
          // share sheet unavailable (sandboxed frames, some browsers): copy instead
        }
      }
      await navigator.clipboard.writeText(text);
      setCopied('copied');
      announce('Result copied. No spoilers inside.');
    } catch {
      setCopied('failed');
    }
  };

  return (
    <Screen title={`Lexathlon #${puzzleNumber(date)}`} back={isToday ? '/' : `/day/${date}`} backLabel="Back to the card" class="summary">
      <section class={`card summary-hero ${rec.perfect ? 'is-perfect' : ''}`}>
        <p class="eyebrow">
          {prettyDate(date)} · {label.name}
          {rec.kind === 'archive' ? ' · archive' : ''}
        </p>
        <h2 class="summary-headline">{headlineFor(rec.total, golds, rec.perfect)}</h2>
        <p class="summary-total">
          <CountUp to={rec.total} ms={1300} />
          <span class="muted"> / {(rec.events.length * 1000).toLocaleString('en-GB')}</span>
        </p>
        <ul class="summary-medals" aria-label="Medals by event">
          {rec.events.map((e, i) => (
            <li style={{ '--d': `${i * 90}ms` }}>
              <EventGlyph id={e.id} size={34} />
              <MedalDisc medal={e.medal} size={30} animate />
              <span class="small tabular">{e.points}</span>
              <span class="sr-only">{EVENTS[e.id].name}</span>
            </li>
          ))}
        </ul>
        {rec.perfect && (
          <p class="perfect-banner">
            <Icon name="star" size={18} /> Gold in every event. +100 XP perfect-day bonus.
          </p>
        )}
      </section>

      <DayInsightCard insight={dayInsight(getState(), rec)} />

      <section class="card share-card">
        <h2 class="section-title">Brag, spoiler-free</h2>
        <pre class="share-preview" aria-label="Share text preview">
          {text}
        </pre>
        <button class="btn btn-primary btn-big" onClick={share}>
          <Icon name="share" size={18} />
          {copied === 'copied' ? 'Copied!' : copied === 'shared' ? 'Shared!' : 'Share result'}
        </button>
        {copied === 'failed' && <p class="small muted">Couldn't reach the clipboard. Long-press the text above to copy it.</p>}
      </section>

      <section class="card xp-card">
        <h2 class="section-title">Rewards</h2>
        <dl class="xp-lines">
          <div>
            <dt>Points</dt>
            <dd>+{out.xp.base} XP</dd>
          </div>
          {out.xp.streak > 0 && (
            <div>
              <dt>Streak bonus</dt>
              <dd>+{out.xp.streak} XP</dd>
            </div>
          )}
          {out.xp.perfect > 0 && (
            <div>
              <dt>Perfect day</dt>
              <dd>+{out.xp.perfect} XP</dd>
            </div>
          )}
          <div class="xp-total">
            <dt>Total</dt>
            <dd>+{out.xp.total} XP</dd>
          </div>
        </dl>
        <div class="level-line">
          <span class="level-badge">Lv {lvl.level}</span>
          <Meter value={lvl.into} max={lvl.need} label={`Level ${lvl.level} progress`} />
          <span class="small muted tabular">
            {lvl.into}/{lvl.need}
          </span>
        </div>
        {out.levelUp && (
          <p class="levelup">
            <Icon name="bolt" size={18} /> Level up! {out.levelUp.from} → {out.levelUp.to}
          </p>
        )}
        <p class="streak-line">
          <Icon name="flame" size={18} /> {STREAK_COPY[out.streakEvent](rec.kind === 'daily' ? progress.streak : streakNow)}
        </p>
        {out.freezeEarned && (
          <p class="streak-line">
            <Icon name="freeze" size={18} /> Streak freeze earned ({progress.freezes}/{MAX_FREEZES}). It kicks in automatically if you miss a day.
          </p>
        )}
        {play.skills && <SkillMoves before={play.skills.before} after={play.skills.after} />}
        {out.newPbs.length > 0 && (
          <p class="streak-line">
            <Icon name="star" size={18} /> Personal best{out.newPbs.length > 1 ? 's' : ''}: {out.newPbs.map((p) => (p === 'day' ? 'day total' : EVENTS[p as keyof typeof EVENTS]?.name ?? p)).join(', ')}
          </p>
        )}
      </section>

      <BadgeToast ids={out.newBadges} />

      <div class="after">
        {isToday ? (
          <>
            <p class="center muted">
              That's today done. New card at midnight. {plural(golds, 'gold')} today, and {progress.dailiesDone === 1 ? 'your first daily in the books' : `${progress.dailiesDone} dailies in the books`}.
            </p>
            <div class="row-gap">
              <button class="btn btn-ghost" onClick={() => navigate('/practice')}>
                Keep training
              </button>
              <button class="btn btn-ghost" onClick={() => navigate('/archive')}>
                Play a past day
              </button>
            </div>
          </>
        ) : (
          <button class="btn btn-ghost" onClick={() => navigate('/archive')}>
            Back to the archive
          </button>
        )}
      </div>
    </Screen>
  );
}
