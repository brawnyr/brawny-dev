// The orb: a ball of fire made of fine pixels in the middle of the screen. Flames swirl up
// through it around a white-hot core and embers drift off the top. It smoulders while
// nothing plays and blazes while music does. Tap it for the list of every loop. Like every
// pixel here it scatters under the pointer, and knocked-away pixels cool to ice.

import { subscribe, reduceMotion, fit } from './ticker.js';

const CELL = 3; // CSS px per pixel
const PAD = 34; // room around the ball for scattered pixels and embers (the canvas overflows)
// fire, cold → hot: ember, blood red, red, orange, yellow, white heat
const STOPS = [[70, 8, 10], [176, 16, 26], [255, 59, 31], [255, 130, 40], [255, 200, 87], [255, 242, 205]];
const ICE = [150, 210, 255];
const SHINE = [255, 246, 214];

const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function fire(v) {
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
    this.embers = [];
    this.D = 0;
    this.phase = 0;
    this.blaze = 0; // 0 smouldering (nothing playing) → 1 blazing (playing)
    this.blazeTarget = 0;
    this.lit = 0; // brighter while the list is open
    this.litTarget = 0;
    this.mouse = { x: -1e4, y: -1e4 };

    button.addEventListener('pointermove', (e) => this.point(e));
    button.addEventListener('pointerdown', (e) => { this.point(e); this.burst(0.5); });
    button.addEventListener('pointerleave', () => { this.mouse.x = this.mouse.y = -1e4; });
    document.addEventListener('brawny:playing', (e) => { this.blazeTarget = e.detail.on ? 1 : 0; });
    subscribe(this);
  }

  point(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - r.left;
    this.mouse.y = e.clientY - r.top;
  }

  // the list opened (or closed): a soft outward pulse, and it burns brighter while open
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

    this.blaze += (this.blazeTarget - this.blaze) * (1 - Math.exp(-dt / 0.15));
    this.lit += (this.litTarget - this.lit) * (1 - Math.exp(-dt / 0.15));
    const speed = 1 + this.blaze * 1.6;
    if (!reduceMotion) this.phase += dt * speed;
    const ph = this.phase;
    const c = PAD + D / 2;
    const breath = reduceMotion ? 1 : 1 + 0.03 * Math.sin(t * 1.7) + 0.015 * this.blaze * Math.sin(t * 9.3);
    const k = 90, damp = Math.exp(-9 * dt);
    const R = D * 0.42, R2 = R * R, kick = D / 80;
    const size = CELL - 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const snap = (v) => Math.round(v * dpr) / dpr;
    // how hot it burns: a low smoulder while idle, a full blaze while playing
    const burn = 0.72 + 0.24 * this.blaze + 0.08 * this.lit;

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

      // flames: waves that run upward through the ball (their phase climbs with time),
      // twisted sideways a little, around a core that's always hottest
      const sway = Math.sin(p.ny * 2.3 + ph * 1.3) * 0.35;
      const v = (Math.sin(p.ny * 5.2 + ph * 3.1 + Math.sin(p.nx * 3 + ph) * 1.2)
        + Math.sin((p.nx + sway) * 4.1 - ph * 0.9)
        + Math.sin((p.nx * 1.6 + p.ny * 3.4) + ph * 2.4)
        + Math.sin(Math.hypot(p.nx, p.ny + 0.3) * 6 + ph * 2.7)) / 8 + 0.5;
      const heat = (v * 0.55 + p.z * 0.6 - 0.12 - (p.ny > 0 ? 0 : -p.ny * 0.06)) * burn;
      let col = fire(heat);
      // a soft shine up and to the left, like the light on a sphere
      const shine = Math.max(0, 1 - Math.hypot(p.nx + 0.38, p.ny + 0.42) / 0.45);
      col = mix(col, SHINE, shine * shine * 0.45);
      // knocked away, it cools to ice like the rest of the pixels
      const disp = Math.hypot(p.x - hx, p.y - hy);
      if (disp > 1) col = mix(col, ICE, Math.min(0.85, disp / (D * 0.22)));
      const flick = reduceMotion ? 1 : 0.8 + 0.2 * Math.sin(t * (7 + this.blaze * 8) + p.h * 40);
      g.globalAlpha = Math.min(1, (0.42 + 0.58 * p.z) * flick + 0.1);
      g.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
      g.fillRect(snap(p.x), snap(p.y), size, size);
    }

    // embers drift up off the top and fade; more of them while it blazes
    if (!reduceMotion) {
      let n = (5 + 22 * this.blaze + 6 * this.lit) * dt;
      while (n > 0) {
        if (Math.random() < n) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8, r = D * 0.42;
          this.embers.push({
            x: c + Math.cos(a) * r, y: c + Math.sin(a) * r,
            vx: (Math.random() - 0.5) * 14, vy: -(16 + Math.random() * 30) * (0.7 + 0.6 * this.blaze),
            life: 1, ph: Math.random() * 6.3,
          });
        }
        n -= 1;
      }
      for (let i = this.embers.length - 1; i >= 0; i--) {
        const e = this.embers[i];
        e.life -= dt * 1.1;
        if (e.life <= 0 || e.y < 2) { this.embers.splice(i, 1); continue; }
        e.x += (e.vx + Math.sin(t * 3 + e.ph) * 8) * dt;
        e.y += e.vy * dt;
        const col = fire(0.45 + e.life * 0.5);
        g.globalAlpha = e.life;
        g.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
        g.fillRect(snap(e.x), snap(e.y), size, size);
      }
    }
    g.globalAlpha = 1;
    // the fire never stops moving; only with reduced motion does it rest
    this.idle = reduceMotion && this.mouse.x < -1e3;
  }
}
