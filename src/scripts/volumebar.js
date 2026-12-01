// Volume: a row of stepped pixel columns rising left to right, in the same fine pixels
// and colour mode as everything else (ice idle, fire playing).
// Drag / click to set, mouse wheel over it, or arrow up / down when focused.

import { subscribe, reduceMotion, fit } from './ticker.js';
import { theme, greenFor, mix3 } from './theme.js';

const PX = 1.5;
const STEPS = 10;
const ICE = [96, 190, 255], FIRE = [255, 112, 40];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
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
    this.sync();

    const set = (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.set((e.clientX - r.left) / r.width);
    };
    let dragging = false;
    host.addEventListener('pointerdown', (e) => { dragging = true; host.setPointerCapture(e.pointerId); set(e); });
    host.addEventListener('pointermove', (e) => { if (dragging) set(e); });
    host.addEventListener('pointerup', () => { dragging = false; });
    host.addEventListener('pointerenter', () => { this.hover = true; });
    host.addEventListener('pointerleave', () => { this.hover = false; });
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

  frame(dt, t) {
    const { w, h } = fit(this.canvas, this.ctx);
    const g = this.ctx;
    g.clearRect(0, 0, w, h);
    this.shown += (this.value - this.shown) * (reduceMotion ? 1 : 1 - Math.exp(-dt / 0.06));

    let col = mix3(ICE, FIRE, theme.heat);
    if (theme.green > 0.002) col = mix3(col, greenFor(col), theme.green);
    const colW = 3, gap = 1; // in pixel cells
    const rows = Math.floor(h / PX);
    const total = STEPS * (colW + gap) - gap;
    const x0 = Math.floor((w - total * PX) / 2);
    const frame9 = Math.floor(t * 9);

    for (let i = 0; i < STEPS; i++) {
      const hRows = Math.round(3 + (i / (STEPS - 1)) * (rows - 4)); // rising steps
      const fill = clamp01(this.shown * STEPS - i); // 0..1 for this column
      if (this.kick[i] > 0) this.kick[i] = Math.max(0, this.kick[i] - dt * 4);
      const hop = reduceMotion ? 0 : Math.round(Math.sin(this.kick[i] * Math.PI) * 2);
      for (let cx = 0; cx < colW; cx++) {
        for (let ry = 0; ry < hRows; ry++) {
          const x = x0 + (i * (colW + gap) + cx) * PX;
          const y = h - (ry + 1) * PX - hop * PX;
          const n = hash(i * colW + cx, ry, frame9) - 0.5;
          let a;
          if (fill >= 1) a = 0.85 + n * 0.25;
          else if (fill > 0) a = (0.2 + 0.65 * fill) + n * 0.2;
          else a = this.hover ? 0.22 : 0.13;
          g.globalAlpha = clamp01(a);
          const b = fill > 0 ? 1 + n * 0.25 : 0.7;
          g.fillStyle = `rgb(${(col[0] * b) | 0},${(col[1] * b) | 0},${(col[2] * b) | 0})`;
          g.fillRect(x, y, PX, PX);
        }
      }
    }
    g.globalAlpha = 1;

    // settled: the level where it's heading, no hops, colours where they're heading -> the ticker
    // slows it down (all that moves then is the 9-a-second shimmer)
    this.idle = Math.abs(this.value - this.shown) < 1e-4 && !this.kick.some((k) => k > 0)
      && Math.abs(theme.heat - theme.heatTarget) < 0.005 && Math.abs(theme.green - theme.greenTarget) < 0.005;
  }
}
