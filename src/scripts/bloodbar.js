// Progress: a hard-edged ("gamey") bar of super-fine pixel blood, no container.
// Motion is smooth: the level eases toward the real position (tight while playing,
// softer for seeks and the drain when a loop restarts), and the leading edge and the
// surface are drawn with sub-pixel coverage so nothing steps or pops.

import { subscribe, reduceMotion, fit } from './ticker.js';
import { theme, greenFor, mix3 } from './theme.js';

const PX = 1.5; // blood pixel size in CSS px
const DEEP = [74, 4, 8], MID = [140, 12, 18], BRIGHT = [205, 30, 36], HOT = [255, 92, 84];
// frozen blood when nothing is playing
const I_DEEP = [16, 44, 120], I_MID = [36, 96, 210], I_BRIGHT = [96, 176, 255], I_HOT = [190, 236, 255];

// cheap stable hash → 0..1
const hash = (x, y, z) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class BloodBar {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.target = 0;
    this.level = 0;
    this.speed = 0;
    this.playing = false;
    this.warm = 0;
    this.bubbles = [];
    this.splash = [];
    this.falling = [];
    subscribe(this);
  }

  setProgress(f) { this.target = clamp01(f || 0); }
  setPlaying(on) { this.playing = on; }
  // while the user drags the bar: follow the finger tightly, never do the falling effect
  setScrub(on) { this.scrub = on; }

  frame(dt, t) {
    const { w, h } = fit(this.canvas, this.ctx);
    const g = this.ctx;
    g.clearRect(0, 0, w, h);

    // loop restart (or a big jump back while playing): the blood falls out of the bar
    // and it starts over from empty, instead of draining backwards
    const fallNow = !reduceMotion && !this.scrub && this.playing && this.target < this.level - 0.3;

    // ease toward the target: tight when following playback, softer for big moves
    const before = this.level;
    const diff = this.target - this.level;
    if (reduceMotion || fallNow) this.level = fallNow ? before : this.target;
    else {
      const big = Math.min(1, Math.abs(diff) / 0.2);
      const tau = this.scrub ? 0.025 : 0.05 + big * (diff < 0 ? 0.28 : 0.2);
      this.level += diff * (1 - Math.exp(-dt / tau));
    }
    const level = clamp01(this.level);
    this.warm += ((this.playing ? 1 : 0) - this.warm) * (1 - Math.exp(-dt / (this.playing ? 0.45 : 0.8)));
    const wm = reduceMotion ? (this.playing ? 1 : 0) : this.warm;
    const pal = (f, i) => { const c = mix(i, f, wm); return theme.green > 0.002 ? mix3(c, greenFor(c), theme.green) : c; };
    const deep = pal(DEEP, I_DEEP), midC = pal(MID, I_MID), bright = pal(BRIGHT, I_BRIGHT), hotC = pal(HOT, I_HOT);
    const speed = (this.level - before) / Math.max(dt, 1e-3);
    this.speed += (speed - this.speed) * Math.min(1, dt * 10);

    const th = 9, top = 4; // tank sits at the top; the canvas runs taller so pixels can fall
    const x0 = 1, x1 = Math.floor(w) - 1;
    const cols = Math.floor((x1 - x0) / PX), rows = Math.floor(th / PX);
    const front = level * cols; // in pixel columns (fractional)
    const slosh = reduceMotion ? 0 : 0.3 + Math.min(2, Math.abs(this.speed) * 3) + (this.playing ? 0.25 : 0);
    const frame9 = Math.floor(t * 9);

    if (front > 0.01) {
      for (let cx = 0; cx < Math.ceil(front) + 3 && cx < cols; cx++) {
        // continuous surface height (in rows) for this column
        const surf = 0.6 + Math.sin(cx * 0.21 - t * 2.4) * 0.45 * slosh + Math.sin(cx * 0.07 + t * 1.2) * 0.3 * slosh;
        for (let ry = Math.max(0, Math.floor(surf)); ry < rows; ry++) {
          // leading edge bulges in the middle rows and wobbles gently
          const edge = front + Math.sin(((ry + 0.5) / rows) * Math.PI) * 1.2 * Math.min(1, front / 3)
            + Math.sin(t * 4 + ry * 0.9) * 0.3 * slosh;
          const xCover = clamp01(edge - cx);
          const yCover = clamp01(ry + 1 - surf);
          const a = xCover * yCover;
          if (a <= 0.02) continue;
          const depth = clamp01((ry - surf) / Math.max(1, rows - surf - 1)); // 0 surface → 1 bottom
          let col = depth < 0.5 ? mix(bright, midC, depth * 2) : mix(midC, deep, (depth - 0.5) * 2);
          const n = hash(cx, ry, frame9) - 0.5; // fine shimmer
          col = [col[0] * (1 + n * 0.2), col[1] * (1 + n * 0.28), col[2] * (1 + n * 0.28)];
          if (yCover < 1 || ry === Math.floor(surf) + 1) col = mix(col, hotC, 0.3); // glossy skin
          if (this.playing && edge - cx < 2) col = mix(col, hotC, 0.3 * (1 - (edge - cx) / 2)); // warm front
          if (fallNow) {
            this.falling.push({
              x: x0 + cx * PX, y: top + ry * PX, a,
              c: `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`,
              vx: (Math.random() - 0.5) * 8, vy: Math.random() * 12,
              wait: Math.random() * 0.12 + (ry / rows) * 0.04, life: 1,
            });
            continue;
          }
          g.globalAlpha = a;
          g.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
          g.fillRect(x0 + cx * PX, top + ry * PX, PX, PX);
        }
      }
      g.globalAlpha = 1;
    }
    if (fallNow) { this.level = 0; this.bubbles.length = 0; }

    // falling blood: gravity, a little scatter, fading as it drops away
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      if (f.wait > 0) { f.wait -= dt; } else {
        f.vy += 520 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.life -= dt * 1.6;
      }
      if (f.life <= 0 || f.y > h) { this.falling.splice(i, 1); continue; }
      g.globalAlpha = f.a * Math.min(1, f.life * 1.3);
      g.fillStyle = f.c;
      g.fillRect(Math.round(f.x / PX) * PX, Math.round(f.y / PX) * PX, PX, PX);
    }
    g.globalAlpha = 1;

    if (reduceMotion) return;

    // bubbles: single bright pixels rising through the blood
    if (this.playing && Math.random() < dt * 3 && front > 6) {
      this.bubbles.push({ cx: Math.floor(Math.random() * (front - 3)), y: rows - 1, v: 2 + Math.random() * 3 });
    }
    g.fillStyle = 'rgba(255, 150, 140, 0.5)';
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y -= b.v * dt;
      if (b.y < 1 || b.cx > front) { this.bubbles.splice(i, 1); continue; }
      g.fillRect(x0 + b.cx * PX, top + Math.round(b.y) * PX, PX, PX);
    }

    // splash: a sudden jump throws a few loose blood pixels off the front
    if (Math.abs(this.speed) > 0.9 && level > 0.01 && Math.random() < dt * 30) {
      this.splash.push({
        x: x0 + front * PX, y: top + Math.random() * th,
        vx: (Math.random() - 0.3) * 30 * Math.sign(this.speed), vy: -15 - Math.random() * 25, life: 1,
      });
    }
    for (let i = this.splash.length - 1; i >= 0; i--) {
      const s = this.splash[i];
      s.life -= dt * 2.2;
      if (s.life <= 0) { this.splash.splice(i, 1); continue; }
      s.vy += 110 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      g.globalAlpha = s.life;
      g.fillStyle = 'rgb(180, 18, 26)';
      g.fillRect(Math.round(s.x / PX) * PX, Math.round(s.y / PX) * PX, PX, PX);
    }
    g.globalAlpha = 1;
  }
}
