// One shared colour mode for every pixel on the page.
//   heat:  0 = idle ice blue, 1 = playing fire red   (driven by `brawny:playing`)
//   green: 0 = loops screen,  1 = video screen, everything goes green (`brawny:screen`)
// Both ease smoothly; every pixel renderer reads them each frame.

import { subscribe, reduceMotion } from './ticker.js';

export const theme = { heat: 0, green: 0, heatTarget: 0, greenTarget: 0 };

document.addEventListener('brawny:playing', (e) => { theme.heatTarget = e.detail.on ? 1 : 0; });
document.addEventListener('brawny:screen', (e) => {
  theme.greenTarget = e.detail.screen === 'videos' ? 1 : 0;
  document.body.classList.toggle('green', theme.greenTarget === 1);
});

subscribe({
  frame(dt) {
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
