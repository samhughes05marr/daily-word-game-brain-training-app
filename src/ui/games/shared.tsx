import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Mode } from '../../engine/types';
import { Icon } from '../components/Icon';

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
