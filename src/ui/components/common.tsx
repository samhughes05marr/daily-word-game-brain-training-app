import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Medal } from '../../engine/types';
import { Icon } from './Icon';
import { navigate } from '../router';

// ------------------------------------------------------------------ layout
export function Screen(props: {
  title: ComponentChildren;
  back?: string;
  backLabel?: string;
  actions?: ComponentChildren;
  children: ComponentChildren;
  class?: string;
  hue?: number;
  wide?: boolean;
}) {
  const h1 = useRef<HTMLHeadingElement>(null);
  // move focus to the new screen's heading so screen-reader users know where they are
  useLayoutEffect(() => {
    h1.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  return (
    <div class={`screen ${props.class ?? ''}`} style={props.hue !== undefined ? { '--hue': props.hue } : undefined}>
      <header class="topbar">
        <div class="topbar-inner">
          {props.back !== undefined ? (
            <button class="icon-btn" onClick={() => navigate(props.back!)} aria-label={props.backLabel ?? 'Back'}>
              <Icon name="back" />
            </button>
          ) : (
            <span class="topbar-spacer" />
          )}
          <h1 class="topbar-title" tabIndex={-1} ref={h1}>
            {props.title}
          </h1>
          <div class="topbar-actions">{props.actions ?? <span class="topbar-spacer" />}</div>
        </div>
      </header>
      <main id="main" tabIndex={-1} class={`content ${props.wide ? "content-wide" : ""}`}>
        {props.children}
      </main>
    </div>
  );
}

const TABS = [
  { path: '/', label: 'Today', icon: 'today' },
  { path: '/practice', label: 'Practice', icon: 'practice' },
  { path: '/archive', label: 'Archive', icon: 'archive' },
  { path: '/progress', label: 'Progress', icon: 'progress' },
  { path: '/locker', label: 'Locker', icon: 'locker' },
];

export function TabBar({ current }: { current: string }) {
  return (
    <nav class="tabbar" aria-label="Main">
      {TABS.map((t) => {
        const active = t.path === '/' ? current === '/' || current === '' : current.startsWith(t.path);
        return (
          <a href={`#${t.path}`} class={`tab ${active ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined}>
            <Icon name={t.icon} size={22} />
            <span>{t.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

// ------------------------------------------------------------------ medals
const MEDAL_LABEL: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', none: 'No medal' };

export function MedalDisc({ medal, size = 28, animate = false }: { medal: Medal; size?: number; animate?: boolean }) {
  return (
    <span class={`medal medal-${medal} ${animate ? 'medal-pop' : ''}`} style={{ '--size': `${size}px` }} role="img" aria-label={MEDAL_LABEL[medal]}>
      {medal !== 'none' && (
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path fill="currentColor" d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
        </svg>
      )}
    </span>
  );
}

export const medalLabel = (m: Medal) => MEDAL_LABEL[m];

// ------------------------------------------------------------------ bars & meters
export function Meter({ value, max, label, tone = 'accent' }: { value: number; max: number; label: string; tone?: 'accent' | 'ev' | 'gold' }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div class={`meter meter-${tone}`} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)} aria-label={label}>
      <div class="meter-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Count-up number for result screens (instant under reduced motion). */
export function CountUp({ to, ms = 900 }: { to: number; ms?: number }) {
  const [v, setV] = useState(document.documentElement.dataset.motion === 'reduce' ? to : 0);
  useEffect(() => {
    if (document.documentElement.dataset.motion === 'reduce') return setV(to);
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setV(Math.round(to * eased));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <span class="tabular">{v.toLocaleString('en-US')}</span>;
}

// ------------------------------------------------------------------ dialogs
export function Sheet(props: { open: boolean; title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);
  return (
    <dialog ref={ref} class="sheet" aria-label={props.title} onClose={props.onClose} onClick={(e) => e.target === ref.current && props.onClose()}>
      <div class="sheet-body">
        <div class="sheet-head">
          <h2>{props.title}</h2>
          <button class="icon-btn" onClick={props.onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {props.children}
      </div>
    </dialog>
  );
}

// ------------------------------------------------------------------ hooks
/** Global keyboard handler while mounted; ignores keys typed into inputs unless allowInputs. */
/**
 * Ref callback that focuses an element when it appears. The autofocus attribute is only honoured
 * once per page load, and a button that was clicked and then disabled keeps focus while Chrome
 * swallows its key presses, so moving focus to the next action matters for keyboard play.
 * Keep the reference stable (it's module-level) so it only runs on mount.
 */
export const focusOnMount = (el: HTMLElement | null) => {
  if (el) queueMicrotask(() => el.isConnected && el.focus({ preventScroll: true }));
};

export function useKeys(handler: (e: KeyboardEvent) => void, _deps?: unknown[], allowInputs = false) {
  // Subscribe once and always call the handler from the latest render. Re-subscribing in an
  // effect left a frame after every state change where keys reached the previous render's
  // closure (a fast "next, then answer" lost the answer). A layout effect, so a component that
  // mounts mid-game (a number pad for the next round) listens from its first commit, not a frame later.
  const latest = useRef(handler);
  latest.current = handler;
  useLayoutEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (!allowInputs && t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (document.querySelector('dialog[open]')) return;
      latest.current(e);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [allowInputs]);
}

/** Wall-clock stopwatch that pauses while the tab is hidden. */
export function useStopwatch() {
  const acc = useRef(0);
  const since = useRef<number | null>(performance.now());
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === 'hidden' && since.current !== null) {
        acc.current += performance.now() - since.current;
        since.current = null;
      } else if (document.visibilityState === 'visible' && since.current === null) since.current = performance.now();
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return {
    elapsed: () => acc.current + (since.current !== null ? performance.now() - since.current : 0),
  };
}

/**
 * Countdown bar. Calls onExpire once. `paused` freezes it (and it also freezes while the tab is
 * hidden, so a phone call never costs you a round).
 */
export function TimerBar({ ms, running, onExpire, resetKey, warnAt = 0.25 }: { ms: number; running: boolean; onExpire: () => void; resetKey: unknown; warnAt?: number }) {
  const fill = useRef<HTMLDivElement>(null);
  const left = useRef(ms);
  const fired = useRef(false);
  const key = useRef<unknown>(resetKey);
  const expire = useRef(onExpire);
  expire.current = onExpire;
  const [warn, setWarn] = useState(false);
  // One effect owns the clock: it resets on a new key, and each run's frame loop checks its own
  // `alive` flag, so an orphaned loop can never keep draining the next round's time.
  useEffect(() => {
    if (key.current !== resetKey) {
      key.current = resetKey;
      left.current = ms;
      fired.current = false;
      setWarn(false);
    }
    if (fill.current) fill.current.style.transform = `scaleX(${left.current / ms})`;
    if (!running || fired.current) return;
    let alive = true;
    let raf = 0;
    // performance.now() rather than rAF timestamps (which can be stale after idle frames), and a
    // cap per step, so a stalled or backgrounded page never loses the clock in one jump
    let last = performance.now();
    const step = () => {
      if (!alive) return;
      const now = performance.now();
      const dt = document.visibilityState === 'visible' ? Math.min(250, Math.max(0, now - last)) : 0;
      last = now;
      left.current = Math.max(0, left.current - dt);
      const k = left.current / ms;
      if (fill.current) fill.current.style.transform = `scaleX(${k})`;
      if (k < warnAt) setWarn(true);
      if (left.current <= 0) {
        fired.current = true;
        expire.current();
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [running, resetKey, ms]);
  return (
    <div class={`timerbar ${warn ? 'is-warn' : ''}`} aria-hidden="true">
      <div class="timerbar-fill" ref={fill} />
    </div>
  );
}

export function Dots({ total, current, states }: { total: number; current: number; states?: Array<'good' | 'bad' | 'mid' | undefined> }) {
  return (
    <div class="dots" aria-label={`Item ${Math.min(current + 1, total)} of ${total}`} role="img">
      {Array.from({ length: total }, (_, i) => (
        <span class={`dot ${i === current ? 'is-current' : ''} ${states?.[i] ? `is-${states[i]}` : ''}`} />
      ))}
    </div>
  );
}

export function Pill({ children, tone, icon, title }: { children: ComponentChildren; tone?: string; icon?: string; title?: string }) {
  return (
    <span class={`pill ${tone ? `pill-${tone}` : ''}`} title={title}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </span>
  );
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

// ------------------------------------------------------------------ badge seal
/** A badge as an engraved seal: its initials in a fine double ring (no emoji in the chrome). */
export function BadgeSeal({ name, earned = true, size = 44 }: { name: string; earned?: boolean; size?: number }) {
  const initials = name
    .split(/[\s-]+/)
    .filter((w) => /^[A-Za-z0-9]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  return (
    <span class={`seal ${earned ? 'is-earned' : 'is-locked'}`} style={{ '--size': `${size}px` }} aria-hidden="true">
      {earned ? initials : <Icon name="lock" size={Math.round(size * 0.4)} />}
    </span>
  );
}
