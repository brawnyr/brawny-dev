// One shared colour mode for every pixel on the page.
//   heat:  0 = idle ice blue, 1 = playing fire red   (driven by `brawny:playing`)
//   green: 0 = loops screen,  1 = video screen, everything goes green (`brawny:screen`)
// Both ease smoothly; every pixel renderer reads them each frame.

import { subscribe, reduceMotion } from './ticker.js';

export const theme = { heat: 0, green: 0, heatTarget: 0, greenTarget: 0 };

// The blast: play sends a fast wave out from the play button and everything on the page catches
// fire as it passes; pause has no wave, the fire crinkles out, every spot freezing at its own
// moment all over at once. The jungle draws the same wave (same timing) itself; every other
// pixel asks here how hot its spot is. Pixel labels that sit frozen when idle join `shapes`.
const WAVE_ON = 0.3, WAVE_OFF = 0.36, CRINKLE = 0.3, BAND = 0.14;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const blast = {
  from: 0, to: 0, p: 1, x: 0, y: 0, maxD: 1, shapes: new Set(),
  start(on) {
    on = on ? 1 : 0;
    if (on === this.to) return;
    this.from = this.to;
    this.to = on;
    this.p = reduceMotion ? 1 : 0;
    for (const s of this.shapes) s._from = s.warm; // each shape flips from wherever it was
    const b = document.querySelector('.player .play')?.getBoundingClientRect();
    this.x = b && b.width ? b.left + b.width / 2 : innerWidth / 2;
    this.y = b && b.width ? b.top + b.height / 2 : innerHeight / 2;
    this.maxD = Math.hypot(Math.max(this.x, innerWidth - this.x), Math.max(this.y, innerHeight - this.y)) || 1;
  },
  // how far the spot at x, y (viewport px; h: its own 0..1 seed) has flipped, 0 → 1
  flip(x, y, h) {
    if (this.p >= 1) return 1;
    if (this.to) return clamp01(((1 - (1 - this.p) ** 2) * (1 + BAND) - (Math.hypot(x - this.x, y - this.y) / this.maxD) * 0.9 - h * 0.1) / BAND);
    return clamp01((this.p * (1 + CRINKLE) - ((h * 7.31) % 1) * 0.85) / CRINKLE);
  },
  // how hot the spot is now, 0 ice .. 1 fire
  heatAt(x, y, h) { return this.p >= 1 ? this.to : this.from + (this.to - this.from) * this.flip(x, y, h); },
  // the page as a whole, for things that don't have a spot
  get level() { return this.p >= 1 ? this.to : this.from + (this.to - this.from) * this.p; },
};

document.addEventListener('brawny:playing', (e) => { theme.heatTarget = e.detail.on ? 1 : 0; blast.start(e.detail.on); });
document.addEventListener('brawny:screen', (e) => {
  theme.greenTarget = e.detail.screen === 'videos' ? 1 : 0;
  document.body.classList.toggle('green', theme.greenTarget === 1);
});

subscribe({
  frame(dt) {
    if (blast.p < 1) {
      blast.p = Math.min(1, blast.p + dt / (blast.to ? WAVE_ON : WAVE_OFF));
      if (blast.p >= 1) for (const s of blast.shapes) s.warm = s.heat > 0 ? 1 : s.idleWarm; // done: everything where it's going
    }
    if (reduceMotion) { theme.heat = theme.heatTarget; theme.green = theme.greenTarget; return; }
    // play / pause lands at once: a straight 0.3 s ramp, no long tail
    theme.heat += Math.max(-dt / 0.3, Math.min(dt / 0.3, theme.heatTarget - theme.heat));
    theme.green += (theme.greenTarget - theme.green) * (1 - Math.exp(-dt / 0.5));
  },
});

// green variants matched loosely to brightness: deep → bright
export const GREENS = [[20, 150, 70], [40, 210, 100], [90, 255, 140], [170, 255, 190]];
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// pick a green with roughly the same brightness as an ice/fire colour
export function greenFor(c) {
  const l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
  return GREENS[Math.min(3, Math.max(0, Math.round(l * 3.2)))];
}
