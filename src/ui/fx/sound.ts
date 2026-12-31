/**
 * Tiny WebAudio synth: every sound is generated, so there are no audio files to download.
 * Off by default (sound in public is a dark pattern of its own); toggled in Settings.
 */
let ctx: AudioContext | null = null;
let enabled = false;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.12) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sfx = {
  tap: () => tone(660, 0, 0.05, 'triangle', 0.05),
  select: () => tone(520, 0, 0.07, 'triangle', 0.07),
  good: () => {
    tone(660, 0, 0.12, 'triangle');
    tone(990, 0.07, 0.16, 'triangle');
  },
  bad: () => {
    tone(196, 0, 0.16, 'sawtooth', 0.05);
    tone(165, 0.06, 0.18, 'sawtooth', 0.04);
  },
  tick: () => tone(1200, 0, 0.03, 'square', 0.025),
  switch: () => tone(440, 0, 0.09, 'square', 0.04),
  medal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.28, 'triangle', 0.1)),
  fanfare: () => [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.32, 'triangle', 0.09)),
};
