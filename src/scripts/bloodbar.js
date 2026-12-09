// Progress: a strip of kinetic pixels, the same kind as every other pixel on the site.
// Three rows of separate dots on a 3px grid: the played part lit (blood while playing,
// ice when stopped), the rest faint, a hot column at the playhead. Each dot springs to its
// spot, scatters away from the pointer and throws embers while playing. On a loop restart
// the old strip burns up: it flashes white-hot and its dots rise as embers and wink out,
// playhead first, while a fresh empty strip starts filling underneath.

import { subscribe, reduceMotion, fit } from './ticker.js';
import { theme, greenFor, mix3, blast } from './theme.js';

const CELL = 3, DOT = 2, ROWS = 3, TOP = 33; // grid pitch, dot size, rows, top (the canvas starts 30px above the bar)
const SPARK = [255, 190, 120], EMBER = [235, 80, 30], ASH = [70, 30, 24];
const DEEP = [110, 8, 14], MID = [170, 18, 26], BRIGHT = [225, 44, 44], HOT = [255, 120, 80];
// frozen blood when nothing is playing
const I_DEEP = [30, 70, 170], I_MID = [56, 120, 230], I_BRIGHT = [110, 186, 255], I_HOT = [200, 240, 255];
const DIM = [185, 171, 142]; // unplayed dots: faint bone

const hash = (x, y, z) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

export class BloodBar {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.target = 0;
    this.level = 0;
    this.playing = false;
    this.parts = [];
    this.cols = 0;
    this.burning = [];
    this.mouse = { x: -1e4, y: -1e4 };
    // the canvas ignores the pointer (the bar under it handles scrubbing), so listen on the bar
    const bar = canvas.parentElement || canvas;
    const point = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
    };
    bar.addEventListener('pointermove', point);
    bar.addEventListener('pointerdown', point);
    bar.addEventListener('pointerleave', () => { this.mouse.x = this.mouse.y = -1e4; });
    subscribe(this);
  }

  setProgress(f) { this.target = clamp01(f || 0); }
  setPlaying(on) { this.playing = on; }
  // while the user drags the bar: follow the finger tightly, never do the falling effect
  setScrub(on) { this.scrub = on; }

  layout(w) {
    const cols = Math.max(1, Math.floor((w - 2) / CELL));
    if (cols === this.cols) return;
    this.cols = cols;
    this.parts = [];
    for (let cx = 0; cx < cols; cx++) {
      for (let ry = 0; ry < ROWS; ry++) {
        const hx = 1 + cx * CELL, hy = TOP + ry * CELL;
        this.parts.push({ cx, ry, hx, hy, x: hx, y: hy, vx: 0, vy: 0, ph: Math.random() * Math.PI * 2 });
      }
    }
  }

  frame(dt, t) {
    const { w, h } = fit(this.canvas, this.ctx);
    const g = this.ctx;
    g.clearRect(0, 0, w, h);
    this.layout(w);

    // loop restart (or a big jump back while playing): the strip burns up and a new one
    // starts from empty, instead of draining backwards
    const fallNow = !reduceMotion && !this.scrub && this.playing && this.target < this.level - 0.3;

    // ease toward the target: tight when following playback, softer for big moves
    const diff = this.target - this.level;
    if (reduceMotion) this.level = this.target;
    else if (!fallNow) {
      const big = Math.min(1, Math.abs(diff) / 0.2);
      const tau = this.scrub ? 0.025 : 0.05 + big * (diff < 0 ? 0.28 : 0.2);
      this.level += diff * (1 - Math.exp(-dt / tau));
    }
    // frozen blood <-> fire: each dot flips as the play button's blast passes it
    const wm = blast.level;
    const pal = (f, i, k = wm) => { const c = mix(i, f, k); return theme.green > 0.002 ? mix3(c, greenFor(c), theme.green) : c; };
    const ROW_F = [BRIGHT, MID, DEEP], ROW_I = [I_BRIGHT, I_MID, I_DEEP];
    const rowCol = [pal(BRIGHT, I_BRIGHT), pal(MID, I_MID), pal(DEEP, I_DEEP)];
    const hotC = pal(HOT, I_HOT);
    const box = blast.p < 1 ? this.canvas.getBoundingClientRect() : null;
    const dim = theme.green > 0.002 ? mix3(DIM, greenFor(DIM), theme.green) : DIM;

    const front = clamp01(this.level) * this.cols; // in columns (fractional)
    const frame9 = Math.floor(t * 9);
    const k = 70, damp = Math.exp(-10 * dt), R = 16, R2 = R * R;
    const emberRate = reduceMotion || !this.playing ? 0 : 0.35;
    let moving = false;

    for (const p of this.parts) {
      const lit = clamp01(front - p.cx); // 1 played, 0 not, fractional at the playhead
      if (fallNow && lit > 0.5) {
        // burns from the playhead back to the start, fast
        const fromFront = (front - p.cx) / Math.max(1, front);
        // subtle: about a third of the dots rise as embers, the rest just glow and fade where they are
        const rises = Math.random() < 0.35;
        this.burning.push({ x: p.x, y: p.y, vx: rises ? (Math.random() - 0.5) * 8 : 0, vy: rises ? -(8 + Math.random() * 22) : 0,
          rises, wait: fromFront * 0.22 + Math.random() * 0.04, life: 1, rate: rises ? 2.2 + Math.random() * 1.2 : 3.5 + Math.random() * 1.5, ph: p.ph });
      }
      if (!reduceMotion) {
        // embers: now and then a lit dot hops up and springs back
        if (lit > 0.5 && Math.random() < emberRate * dt) { p.vy -= 40 + Math.random() * 50; p.vx += (Math.random() - 0.5) * 20; }
        const mx = p.x - this.mouse.x, my = p.y - this.mouse.y, d2 = mx * mx + my * my;
        if (d2 < R2) {
          const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 1600 * dt;
          p.vx += (mx / d) * f;
          p.vy += (my / d) * f;
        }
        p.vx += (p.hx - p.x) * k * dt;
        p.vy += (p.hy - p.y) * k * dt;
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (Math.abs(p.x - p.hx) + Math.abs(p.y - p.hy) > 0.25 || Math.abs(p.vx) + Math.abs(p.vy) > 2) moving = true;
      } else {
        p.x = p.hx; p.y = p.hy;
      }
    }
    if (fallNow) this.level = 0;
    const frontNow = clamp01(this.level) * this.cols;

    const snap = (v) => Math.round(v * 2) / 2;
    for (const p of this.parts) {
      const lit = fallNow ? 0 : clamp01(frontNow - p.cx);
      const disp = Math.hypot(p.x - p.hx, p.y - p.hy);
      const n = hash(p.cx, p.ry, frame9) - 0.5; // shimmer
      let col, a;
      if (lit > 0) {
        const hk = box ? blast.heatAt(box.left + p.hx, box.top + p.hy, hash(p.cx, p.ry, 1)) : wm;
        col = box ? pal(ROW_F[p.ry], ROW_I[p.ry], hk) : rowCol[p.ry];
        if (frontNow - p.cx < 1.5) col = mix(col, box ? pal(HOT, I_HOT, hk) : hotC, 0.55); // the playhead burns
        col = [col[0] * (1 + n * 0.25), col[1] * (1 + n * 0.3), col[2] * (1 + n * 0.3)];
        a = (0.55 + 0.45 * lit) * (this.playing ? 0.85 + 0.15 * Math.sin(t * 9 + p.ph) : 1);
      } else {
        col = dim;
        a = 0.16 + n * 0.06;
      }
      // knocked-away dots cool toward ice, like the other pixels
      if (disp > 1) col = mix(col, pal(I_HOT, I_HOT), Math.min(0.6, disp / 20));
      g.globalAlpha = clamp01(a);
      g.fillStyle = rgb(col);
      g.fillRect(snap(p.x), snap(p.y), DOT, DOT);
    }
    g.globalAlpha = 1;

    // the old strip burning up: each dot flashes white-hot, then rises as an ember and goes out
    for (let i = this.burning.length - 1; i >= 0; i--) {
      const b = this.burning[i];
      let col;
      if (b.wait > 0) {
        b.wait -= dt;
        col = mix(rowCol[1], SPARK, Math.min(0.5, 0.15 + (0.22 - b.wait) * 1.5)); // heating up before it goes
      } else {
        if (b.rises) {
          b.vy -= 25 * dt; // hot air: it speeds up a little as it rises
          b.vx += (Math.random() - 0.5) * 30 * dt;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt * b.rate;
        col = b.life > 0.6 ? mix(EMBER, SPARK, (b.life - 0.6) / 0.4) : mix(ASH, EMBER, b.life / 0.6);
      }
      if (b.life <= 0 || b.y < -4) { this.burning.splice(i, 1); continue; }
      if (theme.green > 0.002) col = mix3(col, greenFor(col), theme.green);
      g.globalAlpha = clamp01(b.life * 1.2) * 0.7 * (0.85 + 0.15 * Math.sin(t * 30 + b.ph));
      g.fillStyle = rgb(col);
      g.fillRect(snap(b.x), snap(b.y), DOT, DOT);
    }
    g.globalAlpha = 1;

    // settled: stopped, every dot home, nothing burning, the level and colours where they're
    // heading -> the ticker slows it down (all that moves then is the 9-a-second shimmer)
    this.idle = !this.playing && !this.scrub && this.mouse.x < -1e3 && !moving && !this.burning.length
      && Math.abs(this.target - this.level) < 1e-4 && blast.p >= 1 && Math.abs(theme.green - theme.greenTarget) < 0.005;
  }
}
