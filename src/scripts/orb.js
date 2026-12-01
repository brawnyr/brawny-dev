// The orb: a small ball of fine pixels in the middle of the screen. Neither fire nor ice but
// what the two pass through when they switch: violet into magenta, a slow plasma swirling
// inside a lit sphere. Tap it for the list of every loop. Like every pixel here it scatters
// under the pointer and springs back, and it swirls faster while music plays.

import { subscribe, reduceMotion, fit } from './ticker.js';

const CELL = 3; // CSS px per pixel
const PAD = 26; // room around the ball for scattered pixels (the canvas overflows the button)
// plasma, low → high: deep indigo, violet, magenta, hot pink, pink-white
const STOPS = [[46, 22, 128], [112, 58, 250], [206, 52, 222], [255, 66, 168], [255, 212, 244]];
const GLINT = [236, 228, 255];

const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function plasma(v) {
  const f = Math.min(0.9999, Math.max(0, v)) * (STOPS.length - 1), i = f | 0;
  return mix(STOPS[i], STOPS[i + 1], f - i);
}

export class Orb {
  constructor(button) {
    this.el = button;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'orb-canvas';
    Object.assign(this.canvas.style, {
      left: `${-PAD}px`, top: `${-PAD}px`,
      width: `calc(100% + ${PAD * 2}px)`, height: `calc(100% + ${PAD * 2}px)`,
    });
    button.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.parts = [];
    this.D = 0;
    this.phase = 0;
    this.speed = 1;
    this.speedTarget = 1;
    this.lit = 0; // 0..1, brighter while the list is open
    this.litTarget = 0;
    this.mouse = { x: -1e4, y: -1e4 };

    button.addEventListener('pointermove', (e) => this.point(e));
    button.addEventListener('pointerdown', (e) => { this.point(e); this.burst(0.5); });
    button.addEventListener('pointerleave', () => { this.mouse.x = this.mouse.y = -1e4; });
    document.addEventListener('brawny:playing', (e) => { this.speedTarget = e.detail.on ? 2.6 : 1; });
    subscribe(this);
  }

  point(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - r.left;
    this.mouse.y = e.clientY - r.top;
  }

  // the list opened (or closed): a soft outward pulse, and it glows while open
  setOpen(on) {
    this.litTarget = on ? 1 : 0;
    this.burst(on ? 1 : 0.6);
  }

  burst(k) {
    if (reduceMotion) return;
    const c = PAD + this.D / 2;
    for (const p of this.parts) {
      const dx = p.hx - c, dy = p.hy - c, d = Math.hypot(dx, dy) || 1;
      const s = k * (60 + Math.random() * 70) * (0.4 + d / (this.D / 2));
      p.vx += (dx / d) * s;
      p.vy += (dy / d) * s;
    }
  }

  build(D) {
    this.D = D;
    const n = Math.floor(D / CELL), r = n / 2, c = PAD + (D - n * CELL) / 2;
    this.parts = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const nx = (i + 0.5 - r) / r, ny = (j + 0.5 - r) / r, d = Math.hypot(nx, ny);
        const h = hash(i, j);
        if (d > 1 - h * 0.09) continue; // a slightly ragged rim, not a perfect circle
        const hx = c + i * CELL, hy = c + j * CELL;
        this.parts.push({ hx, hy, x: hx, y: hy, vx: 0, vy: 0, nx, ny, z: Math.sqrt(Math.max(0, 1 - d * d)), h });
      }
    }
  }

  frame(dt, t) {
    const { w, h } = fit(this.canvas, this.ctx);
    const D = this.el.clientWidth;
    if (!D) return;
    if (D !== this.D) this.build(D);
    const g = this.ctx;
    g.clearRect(0, 0, w, h);

    this.speed += (this.speedTarget - this.speed) * (1 - Math.exp(-dt / 0.2));
    this.lit += (this.litTarget - this.lit) * (1 - Math.exp(-dt / 0.15));
    if (!reduceMotion) this.phase += dt * this.speed;
    const ph = this.phase;
    const c = PAD + D / 2;
    const breath = reduceMotion ? 1 : 1 + 0.035 * Math.sin(t * 1.7);
    const k = 90, damp = Math.exp(-9 * dt);
    const R = D * 0.42, R2 = R * R, kick = D / 80;
    const rot = ph * 0.45, cr = Math.cos(rot), sr = Math.sin(rot);
    const size = CELL - 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const snap = (v) => Math.round(v * dpr) / dpr;

    for (const p of this.parts) {
      const hx = c + (p.hx - c) * breath, hy = c + (p.hy - c) * breath;
      if (!reduceMotion) {
        const mx = p.x - this.mouse.x, my = p.y - this.mouse.y, d2 = mx * mx + my * my;
        if (d2 < R2) {
          const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 1900 * kick * dt;
          p.vx += (mx / d) * f;
          p.vy += (my / d) * f;
        }
        p.vx += (hx - p.x) * k * dt;
        p.vy += (hy - p.y) * k * dt;
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else { p.x = hx; p.y = hy; }

      // the plasma turns slowly inside the ball; four waves summed give the swirl its veins
      const rx = p.nx * cr - p.ny * sr, ry = p.nx * sr + p.ny * cr;
      const v = (Math.sin(rx * 3.1 + ph * 1.1) + Math.sin(ry * 2.7 - ph * 0.8)
        + Math.sin((rx + ry) * 2.2 + ph * 0.6) + Math.sin(Math.hypot(rx, ry) * 4.2 - ph * 1.6)) / 8 + 0.5;
      let col = plasma(v * (0.85 + 0.15 * this.lit) + 0.08 * this.lit);
      // lit like a sphere: dimmer toward the rim, a soft highlight up and to the left
      const shade = 0.32 + 0.68 * p.z;
      const spec = Math.max(0, 1 - Math.hypot(p.nx + 0.38, p.ny + 0.42) / 0.5);
      col = mix(col, GLINT, spec * spec * 0.6);
      // knocked away: it glints pale, like the rest of the pixels do
      const disp = Math.hypot(p.x - hx, p.y - hy);
      if (disp > 1) col = mix(col, GLINT, Math.min(0.8, disp / (D * 0.25)));
      const flick = reduceMotion ? 1 : 0.86 + 0.14 * Math.sin(t * (4 + this.speed * 2) + p.h * 40);
      g.globalAlpha = Math.min(1, (0.5 + 0.5 * shade) * flick * (0.9 + 0.1 * this.lit));
      g.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
      g.fillRect(snap(p.x), snap(p.y), size, size);
    }
    g.globalAlpha = 1;
    // the plasma never stops turning; only with reduced motion does it rest
    this.idle = reduceMotion && this.mouse.x < -1e3;
  }
}
