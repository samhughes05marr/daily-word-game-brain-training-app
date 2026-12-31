import { useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { todayISO } from '../../engine/date';
import { SaveStatus } from '../components/SaveStatus';
import { useCloudStatus } from '../../state/cloud';
import { freshState, getState, mergeIn, migrate, replaceState, storageHealthy, updateSettings, useStore, type Settings } from '../../state/store';
import { Screen, Sheet } from '../components/common';
import { Icon } from '../components/Icon';
import { sfx } from '../fx/sound';
import { navigate } from '../router';

function Toggle({ label, desc, on, onChange }: { label: string; desc?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="setting">
      <span class="setting-text">
        <span class="setting-label">{label}</span>
        {desc && <span class="setting-desc">{desc}</span>}
      </span>
      <input type="checkbox" role="switch" class="switch" checked={on} onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)} />
    </label>
  );
}

function Choice<T extends string>({ label, desc, value, options, onChange }: { label: string; desc?: string; value: T; options: Array<{ v: T; label: string }>; onChange: (v: T) => void }) {
  const id = label.replace(/\W+/g, '-').toLowerCase();
  return (
    <div class="setting setting-col">
      <span class="setting-text">
        <span class="setting-label" id={id}>
          {label}
        </span>
        {desc && <span class="setting-desc">{desc}</span>}
      </span>
      <div class="segmented" role="radiogroup" aria-labelledby={id}>
        {options.map((o) => (
          <button role="radio" aria-checked={value === o.v} class={`seg ${value === o.v ? 'is-on' : ''}`} onClick={() => onChange(o.v)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="card settings-group" aria-label={title}>
      <h2 class="section-title">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsScreen() {
  const s = useStore((st) => st.settings);
  const cloud = useCloudStatus();
  const [confirmReset, setConfirmReset] = useState(false);
  const [note, setNote] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Settings>) => updateSettings(patch);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(getState(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lexathlon-backup-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setNote('Backup downloaded. Keep it somewhere safe.');
  };

  const importData = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text());
      if (!parsed || typeof parsed !== 'object' || !('progress' in parsed)) throw new Error('not a Lexathlon backup');
      mergeIn(migrate(parsed));
      setNote('Backup restored and merged with what was already here.');
    } catch {
      setNote('That file isn’t a Lexathlon backup. Nothing changed.');
    }
  };

  return (
    <Screen title="Settings" back="/" backLabel="Back to today" class="settings">
      <Group title="Play">
        <Choice
          label="Mode"
          desc="Applies from your next unstarted day. Zen removes every clock; Timed adds speed bonuses everywhere."
          value={s.mode}
          options={[
            { v: 'standard', label: 'Standard' },
            { v: 'timed', label: 'Timed' },
            { v: 'zen', label: 'Zen' },
          ]}
          onChange={(v) => set({ mode: v })}
        />
        <Toggle label="Show rules before every event" desc="Otherwise you see them the first time, and any time from the Rules link." on={s.rulesEvery} onChange={(v) => set({ rulesEvery: v })} />
      </Group>

      <Group title="Look & feel">
        <div class="setting">
          <span class="setting-text">
            <span class="setting-label">Theme</span>
            <span class="setting-desc">{s.theme === 'auto' ? 'Auto (follows your device)' : s.theme[0].toUpperCase() + s.theme.slice(1)}</span>
          </span>
          <button class="btn btn-ghost" onClick={() => navigate('/locker?tab=themes')}>
            Choose <Icon name="next" size={16} />
          </button>
        </div>
        <Choice
          label="Text size"
          value={s.textSize}
          options={[
            { v: 'm', label: 'Regular' },
            { v: 'l', label: 'Large' },
            { v: 'xl', label: 'Huge' },
          ]}
          onChange={(v) => set({ textSize: v })}
        />
        <Choice
          label="Right/wrong colours"
          desc="Right is always blue with a tick and wrong is orange with a cross, so red/green colour blindness never matters. High contrast makes them bolder."
          value={s.palette}
          options={[
            { v: 'standard', label: 'Standard' },
            { v: 'contrast', label: 'High contrast' },
          ]}
          onChange={(v) => set({ palette: v })}
        />
        <Choice
          label="Motion"
          desc="Reduced motion turns off confetti, shakes and slides."
          value={s.motion}
          options={[
            { v: 'system', label: 'Device' },
            { v: 'reduce', label: 'Reduced' },
            { v: 'full', label: 'Full' },
          ]}
          onChange={(v) => set({ motion: v })}
        />
      </Group>

      <Group title="Sound & haptics">
        <Toggle
          label="Sound effects"
          desc="Tiny synthesised blips. Off by default, because you might be on a train."
          on={s.sound}
          onChange={(v) => {
            set({ sound: v });
            if (v) setTimeout(() => sfx.good(), 50);
          }}
        />
        <Toggle label="Haptics" desc="Little buzzes on phones that support them." on={s.haptics} onChange={(v) => set({ haptics: v })} />
      </Group>

      <Group title="Your data">
        <SaveStatus long />
        {cloud === 'local' && !storageHealthy() && <p class="feedback feedback-bad">This browser is refusing to save. Private mode? Progress may not stick.</p>}
        <div class="row-gap">
          <button class="btn btn-ghost" onClick={exportData}>
            <Icon name="share" size={18} /> Export backup
          </button>
          <button class="btn btn-ghost" onClick={() => file.current?.click()}>
            <Icon name="archive" size={18} /> Import backup
          </button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => (e.currentTarget as HTMLInputElement).files?.[0] && importData((e.currentTarget as HTMLInputElement).files![0])} />
        </div>
        {note && (
          <p class="feedback feedback-info" role="status">
            {note}
          </p>
        )}
        <button class="btn btn-danger" onClick={() => setConfirmReset(true)}>
          Reset all progress
        </button>
        <button class="btn btn-link" onClick={() => {
            set({ onboarded: false });
            navigate('/welcome');
          }}>
          Replay the welcome tour
        </button>
      </Group>

      <Group title="About">
        <p class="small">
          Lexathlon v1.0 · puzzles generated on your device from the date, verified by a solver before you see them. Word lists: SCOWL (Kevin Atkinson), WordNet 3.1
          (Princeton), offensive-word filter from LDNOOBW (CC BY 4.0). See LICENSES.md.
        </p>
      </Group>

      <Sheet open={confirmReset} title="Reset everything?" onClose={() => setConfirmReset(false)}>
        <p>Streak, XP, badges, history: all gone, on this device. There's no undo. (Export a backup first if you might want it back.)</p>
        <div class="row-gap">
          <button class="btn btn-ghost" onClick={() => setConfirmReset(false)}>
            Keep my progress
          </button>
          <button
            class="btn btn-danger"
            onClick={() => {
              const fresh = freshState();
              fresh.settings = { ...getState().settings };
              fresh.settingsAt = Date.now();
              fresh.resetAt = Date.now();
              replaceState(fresh);
              setConfirmReset(false);
              setNote('Fresh slate. Every champion has a day one.');
            }}
          >
            Reset
          </button>
        </div>
      </Sheet>
    </Screen>
  );
}
