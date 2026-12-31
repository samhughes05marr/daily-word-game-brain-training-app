/** Screen-reader announcements through two aria-live regions (polite and assertive). */
let politeEl: HTMLElement | null = null;
let assertiveEl: HTMLElement | null = null;

function region(assertive: boolean): HTMLElement {
  const existing = assertive ? assertiveEl : politeEl;
  if (existing) return existing;
  const el = document.createElement('div');
  el.className = 'sr-only';
  el.setAttribute('aria-live', assertive ? 'assertive' : 'polite');
  el.setAttribute('aria-atomic', 'true');
  document.body.appendChild(el);
  if (assertive) assertiveEl = el;
  else politeEl = el;
  return el;
}

export function announce(msg: string, assertive = false) {
  const el = region(assertive);
  el.textContent = '';
  // re-set on the next frame so identical consecutive messages are still read
  requestAnimationFrame(() => {
    el.textContent = msg;
  });
}
