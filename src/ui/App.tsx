import { useEffect, useState } from 'preact/hooks';
import { EPOCH, isValidISO, todayISO } from '../engine/date';
import { ALL_EVENTS, type EventId } from '../engine/types';
import { cloudSettled } from '../state/cloud';
import { loadWordData } from '../state/data';
import { useStore } from '../state/store';
import { Screen, TabBar } from './components/common';
import { setHapticsEnabled } from './fx/haptics';
import { setMotionPref } from './fx/motion';
import { setSoundEnabled } from './fx/sound';
import { navigate, useRoute } from './router';
import { clearConfetti } from './fx/confetti';
import { ArchiveScreen } from './screens/Archive';
import { DayScreen } from './screens/Day';
import { LockerScreen } from './screens/Locker';
import { PlayDayEvent, PlayPractice } from './screens/Play';
import { PracticeScreen } from './screens/Practice';
import { ProgressScreen } from './screens/Progress';
import { SettingsScreen } from './screens/Settings';
import { SummaryScreen } from './screens/Summary';
import { WelcomeScreen } from './screens/Welcome';

const DARK = new Set(['ink', 'midnight', 'neon']);

function useAppearance() {
  const s = useStore((st) => st.settings);
  const [sysDark, setSysDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => setSysDark(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    const theme = s.theme === 'auto' ? (sysDark ? 'ink' : 'paper') : s.theme;
    const root = document.documentElement;
    root.dataset.skin = theme;
    root.dataset.dark = DARK.has(theme) ? '1' : '0';
    root.dataset.palette = s.palette;
    root.dataset.text = s.textSize;
    setMotionPref(s.motion);
    setSoundEnabled(s.sound);
    setHapticsEnabled(s.haptics);
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || '#f3f4f1');
  }, [s.theme, s.palette, s.textSize, s.motion, s.sound, s.haptics, sysDark]);
}

/** Re-render when the tab comes back (so the card rolls over at midnight). */
function useDayTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && setTick((t) => t + 1);
    document.addEventListener('visibilitychange', on);
    const timer = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => {
      document.removeEventListener('visibilitychange', on);
      clearInterval(timer);
    };
  }, []);
}

function Splash({ error }: { error?: string }) {
  return (
    <div class="splash" role="status" aria-live="polite">
      <div class="splash-mark" aria-hidden="true">
        L
      </div>
      <p class="splash-text">{error ?? 'Lacing up…'}</p>
      {error && (
        <button class="btn btn-primary" onClick={() => location.reload()}>
          Try again
        </button>
      )}
    </div>
  );
}

function NotFound({ msg }: { msg: string }) {
  return (
    <Screen title="Hmm" back="/">
      <p class="center lede">{msg}</p>
      <button class="btn btn-primary" onClick={() => navigate('/')}>
        Back to today
      </button>
    </Screen>
  );
}

function validDay(iso: string | undefined): string | null {
  if (!iso || !isValidISO(iso)) return 'That date doesn’t look right.';
  if (iso < EPOCH) return 'Lexathlon #1 was on 1 January 2026. Nothing before that, we promise.';
  if (iso > todayISO()) return 'No peeking at future puzzles. Come back when it’s that day!';
  return null;
}

export function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();
  const route = useRoute();
  const onboarded = useStore((s) => s.settings.onboarded);
  useAppearance();
  useDayTick();

  useEffect(() => clearConfetti(), [route.path]);

  useEffect(() => {
    // wait briefly for the cloud copy too, so a returning player never sees the first-run welcome
    Promise.all([loadWordData(), cloudSettled(4000)])
      .then(() => setReady(true))
      .catch(() => setError('Couldn’t load the word lists. Check your connection for the very first visit.'));
  }, []);

  if (!ready) return <Splash error={error} />;

  const [a, b, c] = route.parts;
  const isEvent = (x?: string): x is EventId => !!x && (ALL_EVENTS as readonly string[]).includes(x);
  let screen;
  let tabs = true;

  if (!onboarded && a !== 'welcome') {
    screen = <WelcomeScreen />;
    tabs = false;
  } else if (!a) screen = <DayScreen key={todayISO()} date={todayISO()} />;
  else if (a === 'welcome') {
    screen = <WelcomeScreen />;
    tabs = false;
  } else if (a === 'day') {
    const err = validDay(b);
    screen = err ? <NotFound msg={err} /> : <DayScreen key={b} date={b!} />;
  } else if (a === 'play') {
    const err = validDay(b) ?? (isEvent(c) ? null : 'Unknown event.');
    screen = err ? <NotFound msg={err} /> : <PlayDayEvent key={`${b}/${c}`} date={b!} id={c as EventId} />;
    tabs = false;
  } else if (a === 'summary') {
    const err = validDay(b);
    screen = err ? <NotFound msg={err} /> : <SummaryScreen key={b} date={b!} />;
  } else if (a === 'practice') {
    if (b && isEvent(b)) {
      screen = <PlayPractice key={b} id={b} />;
      tabs = false;
    } else screen = <PracticeScreen key={route.query.get('skill') ?? ''} skill={route.query.get('skill')} />;
  } else if (a === 'archive') screen = <ArchiveScreen />;
  else if (a === 'progress') screen = <ProgressScreen />;
  else if (a === 'locker') screen = <LockerScreen key={route.query.get('tab') ?? ''} tab={route.query.get('tab')} />;
  else if (a === 'settings') screen = <SettingsScreen />;
  else screen = <NotFound msg="That page wandered off." />;

  return (
    <div class={`app ${tabs ? 'has-tabs' : ''}`}>
      <a class="skip-link" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        Skip to content
      </a>
      {screen}
      {tabs && <TabBar current={route.path} />}
    </div>
  );
}
