// Volume: a row of stepped pixel columns rising left to right, in the same fine pixels
// and colour mode as everything else (ice idle, fire playing). Each pixel springs to its
// spot and scatters away from the pointer, like the progress strip.
// Drag / click to set, mouse wheel over it, or arrow up / down when focused.

import { subscribe, reduceMotion, fit } from './ticker.js';
import { theme, greenFor, mix3, blast } from './theme.js';

const PX = 1.5;
const STEPS = 10;
const PAD = 12; // css px of room around the bar for scattered pixels (the canvas overhangs the slider)
const ICE = [96, 190, 255], FIRE = [255, 112, 40], COLD = [200, 240, 255];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hash = (x, y, z) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export class VolumeBar {
  constructor(host, value, onChange) {
    this.host = host;
    this.canvas = host.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.value = clamp01(value);
    this.shown = this.value;
    this.kick = new Float32Array(STEPS); // little hops when the level changes
    this.hover = false;
    this.onChange = onChange;
    this.parts = [];
    this.rows = 0;
    this.mouse = { x: -1e4, y: -1e4 };
    this.sync();

    const set = (e) => {
      const r = host.getBoundingClientRect();
      this.set((e.clientX - r.left) / r.width);
    };
    // the canvas ignores the pointer (the slider under it handles it), so track it here
    const point = (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
    };
    let dragging = false;
    host.addEventListener('pointerdown', (e) => { dragging = true; host.setPointerCapture(e.pointerId); point(e); set(e); });
    host.addEventListener('pointermove', (e) => { point(e); if (dragging) set(e); });
    host.addEventListener('pointerup', () => { dragging = false; });
    host.addEventListener('pointerenter', () => { this.hover = true; });
    host.addEventListener('pointerleave', () => { this.hover = false; this.mouse.x = this.mouse.y = -1e4; });
    host.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.set(this.value + (e.deltaY < 0 ? 0.05 : -0.05));
    }, { passive: false });
    host.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); this.set(this.value + 0.05); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); this.set(this.value - 0.05); }
    });
    subscribe(this);
  }

  set(v) {
    const nv = clamp01(Math.round(v * 100) / 100);
    if (nv === this.value) return;
    const from = Math.floor(Math.min(nv, this.value) * STEPS), to = Math.ceil(Math.max(nv, this.value) * STEPS);
    for (let i = Math.max(0, from - 1); i < Math.min(STEPS, to + 1); i++) this.kick[i] = 1;
    this.value = nv;
    this.sync();
    this.onChange?.(nv);
  }

  sync() {
    this.host.setAttribute('aria-valuenow', String(Math.round(this.value * 100)));
  }

  // one particle per pixel; dx / dy is how far it's been knocked from its spot
  layout(rows) {
    if (rows === this.rows) return;
    this.rows = rows;
    this.parts = [];
    for (let i = 0; i < STEPS; i++) {
      const hRows = Math.round(3 + (i / (STEPS - 1)) * (rows - 4)); // rising steps
      for (let cx = 0; cx < 3; cx++) {
        for (let ry = 0; ry < hRows; ry++) this.parts.push({ i, cx, ry, dx: 0, dy: 0, vx: 0, vy: 0 });
      }
    }
  }

  frame(dt, t) {
    const { w, h } = fit(this.canvas, this.ctx);
    const g = this.ctx;
    g.clearRect(0, 0, w, h);
    this.shown += (this.value - this.shown) * (reduceMotion ? 1 : 1 - Math.exp(-dt / 0.06));

    // ice / fire: each pixel flips as the play button's blast passes it
    const tint = (k) => { const c = mix3(ICE, FIRE, k); return theme.green > 0.002 ? mix3(c, greenFor(c), theme.green) : c; };
    const box = blast.p < 1 ? this.canvas.getBoundingClientRect() : null;
    const settled = tint(blast.level);
    const cold = theme.green > 0.002 ? mix3(COLD, greenFor(COLD), theme.green) : COLD;
    const colW = 3, gap = 1; // in pixel cells
    const iw = w - PAD * 2, ih = h - PAD * 2; // the slider's own box inside the overhang
    this.layout(Math.floor(ih / PX));
    const total = STEPS * (colW + gap) - gap;
    const x0 = PAD + Math.floor((iw - total * PX) / 2);
    const bottom = PAD + ih;
    const frame9 = Math.floor(t * 9);

    const hops = new Float32Array(STEPS);
    for (let i = 0; i < STEPS; i++) {
      if (this.kick[i] > 0) this.kick[i] = Math.max(0, this.kick[i] - dt * 4);
      hops[i] = reduceMotion ? 0 : Math.round(Math.sin(this.kick[i] * Math.PI) * 2);
    }

    const k = 70, damp = Math.exp(-10 * dt), R = 12, R2 = R * R;
    const snap = (v) => Math.round(v * 2) / 2;
    let moving = false;
    for (const p of this.parts) {
      const hx = x0 + (p.i * (colW + gap) + p.cx) * PX;
      const hy = bottom - (p.ry + 1) * PX - hops[p.i] * PX;
      if (!reduceMotion) {
        const mx = hx + p.dx - this.mouse.x, my = hy + p.dy - this.mouse.y, d2 = mx * mx + my * my;
        if (d2 < R2) {
          const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 1600 * dt;
          p.vx += (mx / d) * f;
          p.vy += (my / d) * f;
        }
        p.vx += -p.dx * k * dt;
        p.vy += -p.dy * k * dt;
        p.vx *= damp;
        p.vy *= damp;
        p.dx += p.vx * dt;
        p.dy += p.vy * dt;
        if (Math.abs(p.dx) + Math.abs(p.dy) > 0.25 || Math.abs(p.vx) + Math.abs(p.vy) > 2) moving = true;
      } else {
        p.dx = p.dy = 0;
      }

      const fill = clamp01(this.shown * STEPS - p.i); // 0..1 for this column
      const n = hash(p.i * colW + p.cx, p.ry, frame9) - 0.5;
      let a;
      if (fill >= 1) a = 0.85 + n * 0.25;
      else if (fill > 0) a = (0.2 + 0.65 * fill) + n * 0.2;
      else a = this.hover ? 0.22 : 0.13;
      const b = fill > 0 ? 1 + n * 0.25 : 0.7;
      const col = box ? tint(blast.heatAt(box.left + hx, box.top + hy, hash(p.i * colW + p.cx, p.ry, 1))) : settled;
      let c = [col[0] * b, col[1] * b, col[2] * b];
      // knocked-away pixels cool toward ice, like the other pixels
      const disp = Math.abs(p.dx) + Math.abs(p.dy);
      if (disp > 1) c = mix(c, cold, Math.min(0.6, disp / 14));
      g.globalAlpha = clamp01(a);
      g.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
      g.fillRect(snap(hx + p.dx), snap(hy + p.dy), PX, PX);
    }
    g.globalAlpha = 1;

    // settled: the level where it's heading, no hops, every pixel home, no pointer over it, colours
    // where they're heading -> the ticker slows it down (all that moves then is the 9-a-second shimmer)
    this.idle = Math.abs(this.value - this.shown) < 1e-4 && !this.kick.some((k) => k > 0)
      && this.mouse.x < -1e3 && !moving
      && blast.p >= 1 && Math.abs(theme.green - theme.greenTarget) < 0.005;
  }
}
