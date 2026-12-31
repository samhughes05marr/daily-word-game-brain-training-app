/**
 * Canvas confetti: a single short burst, ~1.8 s, then the canvas removes itself.
 * Skipped entirely under reduced motion (the medal animation is enough).
 */
import { reducedMotion } from './motion';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  shape: 0 | 1 | 2;
}

const PALETTE = ['#c99a1e', '#3b3fb6', '#0b6e8a', '#e0743a', '#8d2d5d', '#23683f', '#f2c14e'];

export function confetti(opts: { count?: number; origin?: { x: number; y: number }; spread?: number } = {}) {
  if (reducedMotion() || typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  document.body.appendChild(canvas);
  const g = canvas.getContext('2d');
  if (!g) return canvas.remove();
  g.scale(dpr, dpr);
  const count = opts.count ?? 140;
  const ox = (opts.origin?.x ?? 0.5) * W;
  const oy = (opts.origin?.y ?? 0.35) * H;
  const spread = opts.spread ?? 1;
  const bits: Bit[] = Array.from({ length: count }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1 * spread;
    const v = 7 + Math.random() * 9;
    return {
      x: ox,
      y: oy,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 6,
      color: PALETTE[(Math.random() * PALETTE.length) | 0],
      shape: ((Math.random() * 3) | 0) as 0 | 1 | 2,
    };
  });
  const start = performance.now();
  const frame = (t: number) => {
    const age = (t - start) / 1000;
    g.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.vy += 0.32;
      b.vx *= 0.985;
      b.vy *= 0.985;
      b.x += b.vx;
      b.y += b.vy;
      b.r += b.vr;
      g.save();
      g.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1.2) / 0.6);
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.fillStyle = b.color;
      if (b.shape === 0) g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.r * 2)));
      else if (b.shape === 1) {
        g.beginPath();
        g.arc(0, 0, b.h / 2, 0, Math.PI * 2);
        g.fill();
      } else {
        g.beginPath();
        g.moveTo(0, -b.h / 2);
        g.lineTo(b.w / 2, b.h / 2);
        g.lineTo(-b.w / 2, b.h / 2);
        g.fill();
      }
      g.restore();
    }
    if (age < 1.85) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/** Sweep away any burst still in flight (on navigation, so it doesn't rain on the next screen). */
export function clearConfetti() {
  document.querySelectorAll('.confetti-canvas').forEach((c) => c.remove());
}
