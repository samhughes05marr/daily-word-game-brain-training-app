import { useState } from 'preact/hooks';
import { prettyDate } from '../../engine/date';
import { BADGES, TITLES, THEMES, currentTitle, levelInfo, themeUnlocked, unlockedTitles } from '../../engine/progress';
import { setTitle } from '../../state/actions';
import { updateSettings, useStore } from '../../state/store';
import { BadgeSeal, Screen } from '../components/common';
import { Icon } from '../components/Icon';

type Tab = 'badges' | 'titles' | 'themes';

export function LockerScreen({ tab: initial }: { tab?: string | null }) {
  const progress = useStore((s) => s.progress);
  const theme = useStore((s) => s.settings.theme);
  const [tab, setTab] = useState<Tab>((['badges', 'titles', 'themes'] as const).find((t) => t === initial) ?? 'badges');
  const earned = BADGES.filter((b) => progress.badges[b.id]).length;
  const titles = unlockedTitles(progress);
  const current = currentTitle(progress);
  const lvl = levelInfo(progress.xp).level;

  return (
    <Screen title="Locker" class="locker">
      <div class="tabs" role="tablist" aria-label="Locker sections">
        {(['badges', 'titles', 'themes'] as const).map((t) => (
          <button role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`panel-${t}`} class={`tab-btn ${tab === t ? 'is-on' : ''}`} onClick={() => setTab(t)}>
            {t === 'badges' ? `Badges ${earned}/${BADGES.length}` : t === 'titles' ? 'Titles' : 'Themes'}
          </button>
        ))}
      </div>

      {tab === 'badges' && (
        <section id="panel-badges" role="tabpanel" aria-labelledby="tab-badges">
          <ul class="badge-grid">
            {BADGES.map((b) => {
              const got = progress.badges[b.id];
              return (
                <li class={`badge-card ${got ? 'is-earned' : 'is-locked'}`}>
                  <BadgeSeal name={b.name} earned={!!got} size={44} />
                  <span class="badge-name">{b.name}</span>
                  <span class="badge-desc">{b.desc}</span>
                  <span class="badge-date">{got ? `Earned ${prettyDate(got)}` : 'Not yet'}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tab === 'titles' && (
        <section id="panel-titles" role="tabpanel" aria-labelledby="tab-titles">
          <p class="lede">Your title shows under your level. Earn more by levelling up or winning certain badges.</p>
          <div class="choice-list" role="radiogroup" aria-label="Title">
            {TITLES.map((t) => {
              const open = titles.some((x) => x.id === t.id);
              const on = current.id === t.id;
              return (
                <div>
                  <button role="radio" aria-checked={on} class={`choice ${on ? 'is-on' : ''}`} disabled={!open} onClick={() => setTitle(t.id)}>
                    <span class="choice-name">{t.name}</span>
                    <span class="choice-meta">
                      {open ? (on ? 'Wearing it' : 'Unlocked') : t.level ? `Level ${t.level}` : `Badge: ${BADGES.find((b) => b.id === t.badge)?.name}`}
                    </span>
                    {on ? <Icon name="check" size={18} /> : !open ? <Icon name="lock" size={16} /> : null}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'themes' && (
        <section id="panel-themes" role="tabpanel" aria-labelledby="tab-themes">
          <p class="lede">You're level {lvl}. Themes unlock with levels and badges, never with money.</p>
          <div class="theme-grid" role="radiogroup" aria-label="Theme">
            <div>
              <button role="radio" aria-checked={theme === 'auto'} class={`theme-tile ${theme === 'auto' ? 'is-on' : ''}`} onClick={() => updateSettings({ theme: 'auto' })}>
                <span class="theme-swatch theme-auto" aria-hidden="true">
                  <span data-skin="paper" />
                  <span data-skin="ink" />
                </span>
                <span class="theme-name">Auto</span>
                <span class="theme-blurb">Paper by day, Ink by night (follows your device).</span>
              </button>
            </div>
            {THEMES.map((t) => {
              const open = themeUnlocked(progress, t);
              const on = theme === t.id;
              return (
                <div>
                  <button role="radio" aria-checked={on} class={`theme-tile ${on ? 'is-on' : ''}`} disabled={!open} onClick={() => updateSettings({ theme: t.id })}>
                    <span class="theme-swatch" data-skin={t.id} aria-hidden="true">
                      <span class="sw-bg" />
                      <span class="sw-surface" />
                      <span class="sw-accent" />
                    </span>
                    <span class="theme-name">
                      {t.name} {!open && <Icon name="lock" size={14} />}
                    </span>
                    <span class="theme-blurb">{t.blurb}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </Screen>
  );
}
