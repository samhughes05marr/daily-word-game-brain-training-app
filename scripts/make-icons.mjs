// Rasterise the app icon (an inline SVG) to the PNG sizes a PWA manifest needs, using Playwright.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(out, { recursive: true });

// "L" monogram on ink, gold dot (the wordmark's full stop). maskable keeps it inside the safe zone.
const svg = (maskable) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="#1d1a16"/>
  <g transform="${maskable ? 'translate(76 76) scale(0.703)' : ''}">
    <path d="M150 104h78v236h132v68H150z" fill="#f6f1e7"/>
    <circle cx="372" cy="148" r="44" fill="#e0a526"/>
    <path d="M150 440h212" stroke="#e0a526" stroke-width="10" stroke-linecap="round" opacity=".55"/>
  </g>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, maskable] of [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
  ['apple-touch-180.png', 180, true],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(maskable).replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
  const buf = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  writeFileSync(join(out, name), buf);
  console.log('wrote', name);
}
writeFileSync(join(out, 'icon.svg'), svg(false));
await browser.close();
