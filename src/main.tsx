import { render } from 'preact';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './styles/base.css';
import './styles/screens.css';
import './styles/games.css';
import { App } from './ui/App';
import { setupPWA } from './pwa';
import { startCloud } from './state/cloud';

const root = document.getElementById('app')!;
root.textContent = '';
void startCloud();
render(<App />, root);
setupPWA();

// QA hook for the automated playthrough script (dev server only)
if (import.meta.env.DEV) {
  void import('./state/data').then((m) => ((window as unknown as { __lex: unknown }).__lex = m));
}
