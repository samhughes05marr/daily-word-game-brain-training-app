/** Reduced-motion preference: the OS setting unless the player overrides it in Settings. */
let override: 'system' | 'reduce' | 'full' = 'system';
export function setMotionPref(p: 'system' | 'reduce' | 'full') {
  override = p;
  document.documentElement.dataset.motion = reducedMotion() ? 'reduce' : 'full';
}
export function reducedMotion(): boolean {
  if (override === 'reduce') return true;
  if (override === 'full') return false;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
