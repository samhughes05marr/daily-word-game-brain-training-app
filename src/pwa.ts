/** Service worker registration (offline play). Updates apply on the next launch: never mid-game. */
import { registerSW } from 'virtual:pwa-register';

export function setupPWA() {
  if (import.meta.env.DEV) return;
  try {
    // sandboxed frames and some privacy modes refuse service workers: the app still runs, just
    // not offline, so a refusal stays quiet
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker) return;
    registerSW({ immediate: true, onRegisterError: () => {} });
  } catch {
    /* no offline support here */
  }
}
