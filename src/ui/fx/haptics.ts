/** Vibration API haptics (Android/Chrome; silently ignored elsewhere). On by default, tiny pulses. */
let enabled = true;
export function setHapticsEnabled(on: boolean) {
  enabled = on;
}
function buzz(pattern: number | number[]) {
  if (!enabled || typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* ignore */
  }
}
export const haptic = {
  tap: () => buzz(8),
  good: () => buzz(18),
  bad: () => buzz([30, 40, 30]),
  medal: () => buzz([20, 60, 20, 60, 40]),
};
