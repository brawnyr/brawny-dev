// The orb: the play button. A ball of fine pixels that's ice while nothing plays and fire
// while music does, switching cell by cell like the jungle. As ice, frost swirls slowly
// around a white core and glints drift off it; as fire, flames run up through it around a
// white-hot core and embers rise off the top. Tap it to play / pause; hold it and it
// charges (its pixels draw in) until the list of every loop opens. Like every pixel here
// it scatters under the pointer, and knocked-away pixels go pale.
//
// Nothing says "hold": while paused, now and then the orb acts it out. It draws in as if
// held, then a little stack of pixel lines pops up out of its top, a tiny list, and fades.
// Once someone has opened the list, that hint stops for good on that device.

import { subscribe, reduceMotion, fit } from './ticker.js';

const CELL = 3; // CSS px per pixel
const PAD = 34; // room around the ball for scattered pixels, embers and frost (the canvas overflows)
// cold → hot within each mode
const FIRE = [[70, 8, 10], [176, 16, 26], [255, 59, 31], [255, 130, 40], [255, 200, 87], [255, 242, 205]];
const ICE = [[12, 30, 92], [30, 96, 235], [64, 156, 255], [120, 214, 255], [186, 236, 255], [240, 250, 255]];
const PALE = [214, 238, 255];
const SHINE = [250, 252, 255];

const LEARNED = 'brawny.listed';
const ghostRows = [10, 10, 7]; // the tiny list's lines, in pixels, bottom up

const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function ramp(stops, v) {
  const f = Math.min(0.9999, Math.max(0, v)) * (stops.length - 1), i = f | 0;
  return mix(stops[i], stops[i + 1], f - i);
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
    this.sparks = [];
    this.D = 0;
    this.phase = 0;
    this.heat = 0; // 0 ice (paused) → 1 fire (playing)
    this.heatTarget = 0;
    this.lit = 0; // brighter while the list is open
    this.litTarget = 0;
    this.charge = 0; // 0..1 while it's held, before the list opens
    this.charging = false;
    this.mouse = { x: -1e4, y: -1e4 };
    // the press-and-hold hint
    this.hint = (() => { try { return !localStorage.getItem(LEARNED); } catch { return true; } })();
    this.hintT = -1; // seconds into a hint, or -1
    this.nextHint = 0; // when the next one starts (set on the first frame)
    this.ghost = -1; // seconds since the tiny list popped up, or -1

    button.addEventListener('pointermove', (e) => this.point(e));
    button.addEventListener('pointerleave', () => { this.mouse.x = this.mouse.y = -1e4; });
    document.addEventListener('brawny:playing', (e) => {
      this.heatTarget = e.detail.on ? 1 : 0;
      this.burst(0.45); // a small kick as it ignites / freezes
    });
    subscribe(this);
  }

  point(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - r.left;
    this.mouse.y = e.clientY - r.top;
  }

  // held down: the pixels draw in while it charges toward opening the list
  setCharge(on) {
    this.charging = on;
    if (on) this.hintT = -1; // a real press takes over from the hint
  }

  // the list has been opened: no more hints on this device
  learned() {
    this.hint = false;
    this.hintT = -1;
    try { localStorage.setItem(LEARNED, '1'); } catch {}
  }

  // the list opened (or closed): a pulse outward, and it burns brighter while open
  setOpen(on) {
    this.litTarget = on ? 1 : 0;
    this.burst(on ? 1.1 : 0.5);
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

    // ice ↔ fire in about the time the jungle's wave takes (a straight ramp, no long tail)
    const step = dt / 0.3;
    this.heat += Math.max(-step, Math.min(step, this.heatTarget - this.heat));
    if (reduceMotion) this.heat = this.heatTarget;
    this.lit += (this.litTarget - this.lit) * (1 - Math.exp(-dt / 0.15));
    this.charge = this.charging ? Math.min(1, this.charge + dt / 0.38) : Math.max(0, this.charge - dt / 0.12);

    // the hint: paused, list closed, nobody touching it → every few seconds, draw in
    // (as if held) for half a second, then pop the tiny list out of the top
    let hintDraw = 0;
    if (this.hint && !reduceMotion) {
      if (!this.nextHint) this.nextHint = t + 2.5;
      const calm = this.heat < 0.05 && this.lit < 0.05 && !this.charging;
      if (this.hintT < 0 && calm && t > this.nextHint) this.hintT = 0;
      if (this.hintT >= 0) {
        if (!calm) this.hintT = -1;
        else {
          const before = this.hintT;
          this.hintT += dt;
          const u = this.hintT;
          hintDraw = u < 0.5 ? 0.75 * (1 - (1 - u / 0.5) ** 2) : Math.max(0, 0.75 * (1 - (u - 0.5) / 0.08));
          if (before < 0.5 && u >= 0.5) { this.burst(0.3); this.ghost = 0; }
          if (u > 1.7) { this.hintT = -1; this.nextHint = t + 4 + Math.random() * 2.5; }
        }
      }
    }
    if (this.ghost >= 0) this.ghost += dt;
    if (this.ghost > 1.1) this.ghost = -1;

    const speed = 0.7 + this.heat * 1.9;
    if (!reduceMotion) this.phase += dt * speed;
    const ph = this.phase;
    const c = PAD + D / 2;
    const breath = reduceMotion ? 1
      : (1 + 0.03 * Math.sin(t * 1.7) + 0.015 * this.heat * Math.sin(t * 9.3)) * (1 - 0.14 * Math.max(this.charge, hintDraw));
    const k = 90, damp = Math.exp(-9 * dt);
    const R = D * 0.42, R2 = R * R, kick = D / 80;
    const size = CELL - 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const snap = (v) => Math.round(v * dpr) / dpr;
    const glow = 0.82 + 0.1 * this.lit + 0.12 * Math.max(this.charge, hintDraw);

    for (const p of this.parts) {
      const hx = c + (p.hx - c) * breath, hy = c + (p.hy - c) * breath;
      if (!reduceMotion) {
        const mx = p.x - this.mouse.x, my = p.y - this.mouse.y, d2 = mx * mx + my * my;
        if (d2 < R2 && !this.charging) {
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

      // each cell flips ice → fire at its own moment, so the switch dissolves across the ball
      const m = Math.min(1, Math.max(0, this.heat * 1.6 - p.h * 0.6));
      let col;
      if (m < 1) {
        // frost: slow sideways swirls around a pale core
        const v = (Math.sin(p.nx * 3.4 + ph * 0.8) + Math.sin(p.ny * 2.9 - ph * 0.6)
          + Math.sin((p.nx - p.ny) * 2.6 + ph * 0.5) + Math.sin(Math.hypot(p.nx, p.ny) * 5 - ph)) / 8 + 0.5;
        col = ramp(ICE, (v * 0.5 + p.z * 0.6 - 0.08) * glow);
      }
      if (m > 0) {
        // flames: waves running up through the ball around a white-hot core
        const sway = Math.sin(p.ny * 2.3 + ph * 1.3) * 0.35;
        const v = (Math.sin(p.ny * 5.2 + ph * 3.1 + Math.sin(p.nx * 3 + ph) * 1.2)
          + Math.sin((p.nx + sway) * 4.1 - ph * 0.9)
          + Math.sin((p.nx * 1.6 + p.ny * 3.4) + ph * 2.4)
          + Math.sin(Math.hypot(p.nx, p.ny + 0.3) * 6 + ph * 2.7)) / 8 + 0.5;
        const f = ramp(FIRE, (v * 0.55 + p.z * 0.6 - 0.1) * (glow + 0.12));
        col = m >= 1 ? f : mix(col, f, m);
      }
      // a soft shine up and to the left, like the light on a sphere
      const shine = Math.max(0, 1 - Math.hypot(p.nx + 0.38, p.ny + 0.42) / 0.45);
      col = mix(col, SHINE, shine * shine * 0.4);
      // knocked away, it goes pale
      const disp = Math.hypot(p.x - hx, p.y - hy);
      if (disp > 1) col = mix(col, PALE, Math.min(0.85, disp / (D * 0.22)));
      const flick = reduceMotion ? 1 : 0.8 + 0.2 * Math.sin(t * (3 + this.heat * 12) + p.h * 40);
      g.globalAlpha = Math.min(1, (0.42 + 0.58 * p.z) * flick + 0.1);
      g.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
      g.fillRect(snap(p.x), snap(p.y), size, size);
    }

    // fire throws embers up off the top; ice lets frost glints drift off and twinkle
    if (!reduceMotion) {
      const hot = this.heat > 0.5;
      let n = (hot ? 5 + 22 * this.heat : 6) * (1 + this.lit * 0.5) * dt;
      while (n > 0) {
        if (Math.random() < n) {
          const a = hot ? -Math.PI / 2 + (Math.random() - 0.5) * 1.8 : Math.random() * Math.PI * 2, r = D * 0.42;
          this.sparks.push({
            x: c + Math.cos(a) * r, y: c + Math.sin(a) * r,
            vx: hot ? (Math.random() - 0.5) * 14 : Math.cos(a) * (4 + Math.random() * 8),
            vy: hot ? -(16 + Math.random() * 30) * (0.7 + 0.6 * this.heat) : Math.sin(a) * (4 + Math.random() * 8) + 3,
            life: 1, ph: Math.random() * 6.3, fire: hot,
          });
        }
        n -= 1;
      }
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const e = this.sparks[i];
        e.life -= dt * (e.fire ? 1.1 : 0.8);
        if (e.life <= 0 || e.y < 2 || e.y > h - 2) { this.sparks.splice(i, 1); continue; }
        e.x += (e.vx + Math.sin(t * 3 + e.ph) * (e.fire ? 8 : 3)) * dt;
        e.y += e.vy * dt;
        let col, a = e.life;
        if (e.fire) col = ramp(FIRE, 0.45 + e.life * 0.5);
        else { const tw = 0.5 + 0.5 * Math.sin(t * 9 + e.ph); col = ramp(ICE, 0.7 + 0.3 * tw); a *= 0.4 + 0.6 * tw; }
        g.globalAlpha = a;
        g.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
        g.fillRect(snap(e.x), snap(e.y), size, size);
      }
    }
    // the hint's tiny list: three short lines of pixels popping up out of the top, one after
    // another, rising a little as they fade
    if (this.ghost >= 0) {
      const top = c - D * 0.5 * breath - 6;
      ghostRows.forEach((cells, b) => {
        const gt = this.ghost - b * 0.06;
        if (gt <= 0) return;
        const a = Math.min(1, gt / 0.08) * Math.max(0, 1 - gt / 0.95);
        const y = top - b * 6 - gt * 10 - (1 - Math.min(1, gt / 0.12)) * -4;
        const x0 = c - (cells * CELL) / 2;
        for (let i = 0; i < cells; i++) {
          const col = ramp(ICE, 0.72 + hash(i, b) * 0.28);
          g.globalAlpha = a * (0.8 + 0.2 * hash(i + 9, b));
          g.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
          g.fillRect(snap(x0 + i * CELL), snap(y), size, size);
        }
      });
    }
    g.globalAlpha = 1;
    // it never stops moving; only with reduced motion does it rest
    this.idle = reduceMotion && this.mouse.x < -1e3 && !this.charging;
  }
}
