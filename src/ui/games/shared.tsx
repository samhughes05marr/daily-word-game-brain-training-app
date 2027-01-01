import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Mode } from '../../engine/types';
import { Icon } from '../components/Icon';
import { useKeys } from '../components/common';

export interface GameProps<P, R> {
  puzzle: P;
  mode: Mode;
  onDone: (result: R) => void;
}

export function HintButton({ onClick, cost, disabled, label = 'Hint' }: { onClick: () => void; cost: string; disabled?: boolean; label?: string }) {
  return (
    <button class="btn btn-ghost btn-hint" onClick={onClick} disabled={disabled} aria-keyshortcuts="h">
      <Icon name="hint" size={18} />
      <span>{label}</span>
      <span class="cost">{cost}</span>
    </button>
  );
}

export function GameBar({ children }: { children: ComponentChildren }) {
  return <div class="gamebar">{children}</div>;
}

/** A row of letter tiles (display only). */
export function WordTiles({ word, size = 'm', marks }: { word: string; size?: 's' | 'm' | 'l'; marks?: Array<string | undefined> }) {
  return (
    <span class={`tiles tiles-${size}`} aria-label={word} role="img">
      {word.split('').map((ch, i) => (
        <span class={`tile ${marks?.[i] ?? ''}`} aria-hidden="true">
          {ch}
        </span>
      ))}
    </span>
  );
}

export function Feedback({ tone, children }: { tone: 'good' | 'bad' | 'info' | null; children?: ComponentChildren }) {
  return (
    <p class={`feedback ${tone ? `feedback-${tone}` : ''}`} aria-live="polite">
      {tone === 'good' && <Icon name="check" size={18} />}
      {tone === 'bad' && <Icon name="cross" size={18} />}
      {children}
    </p>
  );
}

export function fmtTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Shake an element (CSS animation), respecting reduced motion via CSS. */
export function shake(el: Element | null | undefined) {
  if (!el) return;
  el.classList.remove('shake');
  void (el as HTMLElement).offsetWidth;
  el.classList.add('shake');
}

/**
 * A real <input> drawn as letter tiles: native keyboards, autofill off, screen readers see a
 * normal text field. `locked` letters (revealed hints) form a prefix that can't be deleted.
 */
export function TileInput(props: {
  length: number;
  value: string;
  onInput: (v: string) => void;
  onSubmit: () => void;
  label: string;
  locked?: number;
  disabled?: boolean;
  tone?: 'good' | 'bad' | null;
  inputRef?: { current: HTMLInputElement | null };
  autoFocus?: boolean;
  onKeyDown?: (e: KeyboardEvent) => void;
}) {
  const locked = props.locked ?? 0;
  const v = props.value;
  const own = useRef<HTMLInputElement | null>(null);
  // autofocus attributes only work once per page; focus fresh inputs ourselves
  useEffect(() => {
    if (props.autoFocus) own.current?.focus({ preventScroll: true });
  }, []);
  return (
    <label class={`tileinput ${props.tone ? `is-${props.tone}` : ''} ${props.disabled ? 'is-disabled' : ''}`}>
      <span class="sr-only">{props.label}</span>
      <input
        ref={(el) => {
          own.current = el;
          if (props.inputRef) props.inputRef.current = el;
        }}
        class="tileinput-native"
        value={v}
        maxLength={props.length}
        disabled={props.disabled}
        autocomplete="off"
        autocapitalize="off"
        spellcheck={false}
        enterKeyHint="go"
        aria-describedby={undefined}
        onInput={(e) => {
          let nv = (e.currentTarget as HTMLInputElement).value.toLowerCase().replace(/[^a-z]/g, '').slice(0, props.length);
          if (nv.length < locked) nv = v.slice(0, locked);
          if (locked && nv.slice(0, locked) !== v.slice(0, locked)) nv = v.slice(0, locked) + nv.slice(locked);
          (e.currentTarget as HTMLInputElement).value = nv;
          props.onInput(nv);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            props.onSubmit();
          }
          props.onKeyDown?.(e);
        }}
      />
      <span class="tiles tiles-input" aria-hidden="true">
        {Array.from({ length: props.length }, (_, i) => (
          <span class={`tile ${i < v.length ? 'is-filled' : ''} ${i < locked ? 'is-locked' : ''} ${i === v.length && !props.disabled ? 'is-caret' : ''}`}>{v[i] ?? ''}</span>
        ))}
      </span>
    </label>
  );
}

/**
 * A number pad for the numbers events: on-screen digits (big, thumb-friendly) plus the keyboard.
 * The value shows in a live region so screen readers hear each digit.
 */
export function NumPad(props: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (value: string) => void;
  disabled?: boolean;
  maxLen?: number;
  label: string;
  tone?: 'good' | 'bad' | null;
  submitLabel?: string;
}) {
  const max = props.maxLen ?? 5;
  // Keys can arrive faster than renders: track the value as typed, not as last rendered, so a
  // quick "4, 2, Enter" submits 42 rather than 4 (or nothing).
  const typed = useRef(props.value);
  const seen = useRef(props.value);
  if (props.value !== seen.current) seen.current = typed.current = props.value;
  const set = (v: string) => {
    typed.current = seen.current = v;
    props.onChange(v);
  };
  const press = (k: string) => {
    if (props.disabled) return;
    const v = typed.current;
    if (k === 'back') set(v.slice(0, -1));
    else if (k === 'ok') {
      if (v) props.onSubmit(v);
    } else if (v.length < max) set(v === '0' ? k : v + k);
  };
  useKeys((e) => {
    if (props.disabled) return;
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('back');
    else if (e.key === 'Enter') {
      e.preventDefault();
      // this Enter is the answer: don't let the game's own "Enter for next" see it too
      if (typed.current) e.stopImmediatePropagation();
      press('ok');
    }
  });
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'];
  return (
    <div class={`numpad ${props.disabled ? 'is-disabled' : ''}`}>
      <output class={`numpad-display ${props.tone ? `is-${props.tone}` : ''}`} aria-live="polite" aria-label={props.label}>
        {props.value || <span class="numpad-placeholder">?</span>}
      </output>
      <div class="numpad-keys" role="group" aria-label="Number pad">
        {keys.map((k) => (
          <button
            class={`numpad-key ${k === 'ok' ? 'is-ok' : ''} ${k === 'back' ? 'is-back' : ''}`}
            onClick={() => press(k)}
            disabled={props.disabled || (k === 'ok' && !props.value)}
            aria-label={k === 'back' ? 'Delete' : k === 'ok' ? props.submitLabel ?? 'Submit' : k}
          >
            {k === 'back' ? <Icon name="backspace" size={22} /> : k === 'ok' ? <Icon name="check" size={22} /> : k}
          </button>
        ))}
      </div>
    </div>
  );
}
