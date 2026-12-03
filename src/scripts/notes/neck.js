// The guitar from the player's chair: guitar in the lap, tilted back, looking down at the
// pickups, the neck running off to the left. A small 3D scene (inches) projected through the
// player's eye, drawn on a coarse grid and blown up into square pixels with a gap, like the rest
// of the site's pixels. The head turns toward whatever fret it's asked to look at.
//
// This is its own renderer, made for this page only: it shares nothing with pixeltext.js / the
// jungle except the ticker (read-only) and the bitmap font.

import { glyph } from '../pixelfont.js';

const S = 25.5;                               // scale length
export const fretU = (n) => S * (1 - 2 ** (-n / 12));
export const FRETS = 22;
const BOARD_END = fretU(FRETS) + 0.3;
const hw = (u) => 0.84 + 0.27 * Math.min(1, Math.max(0, u / BOARD_END)); // fretboard half width
const sw = (u) => 0.70 + 0.33 * Math.min(1, u / S);                        // string spread, half
export const stringV = (i, u) => sw(u) * (1 - (2 * i) / 5);               // 0 = low e (on top) .. 5 = high e

// where a finger goes for a fret: just behind the fret wire; open strings sit past the nut
export function spotU(fret) {
  return fret === 0 ? -0.45 : fretU(fret - 1) * 0.36 + fretU(fret) * 0.64;
}

// ---- the guitar in the room ----
const deg = Math.PI / 180;
const A = 11 * deg;   // the neck rises toward the headstock
const B = 18 * deg;   // and points a little away from you
const PHI = 68 * deg; // the top is tilted back toward your face
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const U = [Math.cos(A) * Math.cos(B), -Math.cos(A) * Math.sin(B), -Math.sin(A)]; // toward the body
const N0 = [Math.sin(B) * Math.cos(PHI), Math.cos(B) * Math.cos(PHI), Math.sin(PHI)];
const W = norm([N0[0] - dot(N0, U) * U[0], N0[1] - dot(N0, U) * U[1], N0[2] - dot(N0, U) * U[2]]); // out of the top
const V = cross(U, W);                        // across the strings, toward the low e
const U0 = 20, O = [1.5, 6.5, -17.5];         // the neck pickup sits here, below your eyes

function world(u, v, w = 0) {
  const d = u - U0;
  return [O[0] + d * U[0] + v * V[0] + w * W[0], O[1] + d * U[1] + v * V[1] + w * W[1], O[2] + d * U[2] + v * V[2] + w * W[2]];
}

// ---- shapes, in (u, v) on the guitar's top ----
const smooth = (pts, steps = 4) => {
  // corner-cut a closed outline so it reads round at pixel size
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], c = pts[(i + 2) % pts.length];
    const m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m2 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, q = 1 - t;
      out.push([q * q * m1[0] + 2 * q * t * b[0] + t * t * m2[0], q * q * m1[1] + 2 * q * t * b[1] + t * t * m2[1]]);
    }
  }
  return out;
};
const BODY = smooth([
  [18.4, 1.2], [17.0, 2.1], [15.5, 3.3], [15.6, 4.3], [17.0, 4.8], [19.0, 5.2], [21.5, 6.0], [24.5, 6.5],
  [28.0, 6.6], [31.2, 6.0], [33.2, 4.3], [33.8, 1.4], [33.8, -1.4], [33.2, -4.4], [31.2, -6.3], [28.0, -6.9],
  [24.5, -6.7], [21.8, -6.1], [19.8, -5.0], [17.8, -4.4], [16.5, -3.8], [16.4, -2.9], [17.3, -2.1], [18.4, -1.2],
]);
const HEAD = smooth([
  [0.2, 0.86], [-0.6, 1.35], [-2.6, 1.8], [-6.6, 1.85], [-7.5, 1.3], [-7.8, 0], [-7.5, -1.3], [-6.6, -1.85],
  [-2.6, -1.8], [-0.6, -1.35], [0.2, -0.86],
], 3);
// tuner posts, 3 a side: the d, a, low e on your side; g, b, high e on the far side
const POSTS = [[-5.6, 1.2], [-4.0, 1.25], [-2.4, 1.25], [-2.4, -1.25], [-4.0, -1.25], [-5.6, -1.2]];
const INLAYS = [3, 5, 7, 9, 15, 17, 19, 21];
const SIDE = [3, 5, 7, 9, 12, 15, 17, 19, 21];

// ---- colours ----
const C = {
  body: [52, 20, 15], bodyEdge: [128, 46, 24],
  board: [66, 38, 25], side: [38, 22, 15], head: [40, 22, 15], headEdge: [96, 50, 30],
  fret: [156, 146, 126], nut: [236, 223, 196], inlay: [126, 112, 92],
  pickup: [20, 15, 12], pickupEdge: [78, 64, 52], pole: [170, 156, 130], metal: [150, 140, 122],
  wound: [200, 172, 128], plain: [222, 216, 202],
  knob: [30, 20, 16], knobTop: [120, 104, 80],
};
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const EMBER = [255, 106, 43], GOLD = [255, 196, 90], ICE = [120, 196, 255], BONE = [236, 223, 196];

export class Neck {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lo = document.createElement('canvas');
    this.lx = this.lo.getContext('2d', { willReadFrequently: true });
    this.cell = 2;          // css px per scene pixel
    this.look = 4;          // the fret position (u) the head is turned toward
    this.lookTo = 4;
    this.lookV = 0;
    this.spot = null;       // { string, fret } being asked
    this.mood = 'ask';      // ask | right | wrong
    this.pluck = null;      // { string, fret, t }
    this.label = null;      // the kinetic text above the spot
    this.sparks = [];
    this.t = 0;
    this.size();
  }

  size() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cellDev = Math.max(2, Math.round(this.cell * dpr));
    this.dpr = dpr;
    this.cols = Math.ceil((r.width * dpr) / this.cellDev);
    this.rows = Math.ceil((r.height * dpr) / this.cellDev);
    this.lo.width = this.cols; this.lo.height = this.rows;
    this.canvas.width = this.cols * this.cellDev;
    this.canvas.height = this.rows * this.cellDev;
    this.canvas.style.width = `${this.canvas.width / dpr}px`;
    this.canvas.style.height = `${this.canvas.height / dpr}px`;
    this.cssW = r.width; this.cssH = r.height;
    // a one-device-pixel gap between squares once they're big enough to keep one
    this.gap = this.cellDev >= 3 ? 1 : 0;
    this.grid = null;
    // how far the eye sees: a phone held upright sees a few frets and turns its head, a wide
    // screen sees most of the neck
    const wide = Math.min(1, Math.max(0, (r.width / r.height - 0.6) / 1.4));
    this.wide = wide;
    this.f = (Math.min(r.height, r.width * 1.25) * (2.9 - 0.45 * wide) * dpr) / this.cellDev;
    this.dirty = true;
  }

  // where to look for a given fret: on a narrow screen right at it, on a wide one a bit back
  // toward the middle of the board so more of the neck stays in view
  aim(fret, max) {
    const mid = spotU(Math.round(max * 0.45));
    this.lookTo = spotU(fret) * (1 - 0.55 * this.wide) + mid * 0.55 * this.wide;
  }

  camera() {
    const T = world(this.look, 0, 0);
    const F = norm(T);
    // the eyes stay level with the neck: screen-right runs along it toward the body, so it always
    // lies across the screen with the headstock off to the left, however far the head turns
    const R = norm([U[0] - dot(U, F) * F[0], U[1] - dot(U, F) * F[1], U[2] - dot(U, F) * F[2]]);
    const Up0 = cross(R, F);
    // roll the head a touch so the neck climbs toward the headstock, the way it's held
    const k = 0.14;
    const R2 = norm([R[0] - k * Up0[0], R[1] - k * Up0[1], R[2] - k * Up0[2]]);
    const Up = norm([Up0[0] + k * R[0], Up0[1] + k * R[1], Up0[2] + k * R[2]]);
    // the spot under look sits a bit above the middle of the screen
    return { F, R: R2, Up, cx: this.cols / 2, cy: this.rows * 0.46 };
  }

  proj(cam, p) {
    const z = dot(p, cam.F);
    // turned over the way it looks from the chair: the low e on top, the neck's edge above it
    return [cam.cx + (this.f * dot(p, cam.R)) / z, cam.cy + (this.f * dot(p, cam.Up)) / z, z];
  }

  P(cam, u, v, w = 0) { return this.proj(cam, world(u, v, w)); }

  poly(cam, pts, w, fill, edge) {
    const x = this.lx;
    x.beginPath();
    pts.forEach(([u, v], i) => { const [sx, sy] = this.P(cam, u, v, w); i ? x.lineTo(sx, sy) : x.moveTo(sx, sy); });
    x.closePath();
    if (fill) { x.fillStyle = rgb(fill); x.fill(); }
    if (edge) { x.strokeStyle = rgb(edge); x.lineWidth = 1; x.stroke(); }
  }

  line(cam, a, b, color, width = 1) {
    const x = this.lx;
    const p = this.P(cam, ...a), q = this.P(cam, ...b);
    x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]);
    x.strokeStyle = rgb(color); x.lineWidth = width; x.stroke();
  }

  disc(cam, u, v, w, r, color) {
    const [sx, sy, z] = this.P(cam, u, v, w);
    const rad = Math.max(0.6, (this.f * r) / z);
    const x = this.lx;
    x.beginPath(); x.arc(sx, sy, rad, 0, Math.PI * 2); x.fillStyle = rgb(color); x.fill();
  }

  rect(cam, u0, u1, v0, v1, w, fill, edge) {
    this.poly(cam, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], w, fill, edge);
  }

  // where the spot for string i, fret n lands on the screen (scene pixels) and its size
  spotAt(cam, s, n) {
    const u = spotU(n);
    const [x, y, z] = this.P(cam, u, stringV(s, u), 0.15);
    const gapPx = (this.f * (2 * sw(u) / 5)) / z; // one string spacing on screen
    // the top of the neck (its edge, above the low e) here: the label floats over it
    const top = Math.min(this.P(cam, u, hw(u) + 0.04, -0.55)[1], this.P(cam, u, hw(u), 0)[1]);
    return { x, y, r: Math.max(1.6, gapPx * 0.5), top };
  }

  scene(cam, t) {
    const x = this.lx;
    x.clearRect(0, 0, this.cols, this.rows);
    x.lineCap = 'round'; x.lineJoin = 'round';

    // body, pickups, bridge, knobs
    this.poly(cam, BODY, -0.05, C.body, C.bodyEdge);
    for (const [cu, sel] of [[19.95, 0], [24.1, 1]]) {
      this.rect(cam, cu - 0.78, cu + 0.78, -1.5, 1.5, 0.05, C.pickupEdge);
      this.rect(cam, cu - 0.68, cu + 0.68, -1.4, 1.4, 0.06, C.pickup);
      for (const du of [-0.33, 0.33]) for (let s = 0; s < 6; s++) {
        this.disc(cam, cu + du, stringV(s, cu) * 1.02, 0.07, 0.07, C.pole);
      }
    }
    this.rect(cam, 25.35, 25.75, -1.35, 1.35, 0.25, C.metal);
    this.rect(cam, 27.0, 27.55, -1.45, 1.45, 0.2, C.metal);
    for (const [ku, kv] of [[28.3, -3.6], [30.3, -3.3], [28.7, -5.2], [30.7, -4.9]]) {
      this.disc(cam, ku, kv, 0.3, 0.42, C.knob);
      this.disc(cam, ku, kv, 0.45, 0.2, C.knobTop);
    }
    this.disc(cam, 17.4, 4.1, 0.2, 0.25, C.knobTop); // the pickup switch

    // the neck's near side, then the board on top
    x.beginPath();
    const side = [[0, hw(0), 0], [BOARD_END, hw(BOARD_END), 0], [BOARD_END, hw(BOARD_END) + 0.04, -0.55], [0, hw(0) + 0.04, -0.45]];
    side.forEach((p, i) => { const [sx, sy] = this.P(cam, ...p); i ? x.lineTo(sx, sy) : x.moveTo(sx, sy); });
    x.closePath(); x.fillStyle = rgb(C.side); x.fill();

    this.poly(cam, HEAD, -0.1, C.head, C.headEdge);
    for (const [pu, pv] of POSTS) {
      const out = pv > 0 ? 1 : -1;
      this.rect(cam, pu - 0.25, pu + 0.25, pv + out * 0.6, pv + out * 1.25, -0.2, C.metal);
      this.disc(cam, pu, pv, 0.15, 0.17, C.metal);
    }
    this.poly(cam, [[0, -hw(0)], [BOARD_END, -hw(BOARD_END)], [BOARD_END, hw(BOARD_END)], [0, hw(0)]], 0, C.board);

    // inlays
    for (const n of INLAYS) this.disc(cam, (fretU(n - 1) + fretU(n)) / 2, 0, 0.02, 0.15, C.inlay);
    const u12 = (fretU(11) + fretU(12)) / 2;
    this.disc(cam, u12, 0.45, 0.02, 0.14, C.inlay);
    this.disc(cam, u12, -0.45, 0.02, 0.14, C.inlay);

    // frets and the nut
    for (let n = 1; n <= FRETS; n++) {
      const u = fretU(n);
      this.line(cam, [u, -hw(u), 0.04], [u, hw(u), 0.04], C.fret, 1);
    }
    this.line(cam, [0, -hw(0), 0.06], [0, hw(0), 0.06], C.nut, 1.5);

    // strings: post → nut → saddle → tailpiece; a plucked one shakes
    const pl = this.pluck, age = pl ? t - pl.t : 9;
    for (let s = 0; s < 6; s++) {
      const col = s < 3 ? C.wound : C.plain;
      const post = POSTS[s];
      this.line(cam, [post[0], post[1], 0.15], [0, stringV(s, 0), 0.12], col, 0.9);
      x.beginPath();
      const shake = pl && pl.string === s && age < 1.6;
      const from = shake ? fretU(pl.fret) : 0;
      if (shake && pl.fret > 0) { // the fretted part, still
        const a = this.P(cam, 0, stringV(s, 0), 0.12), b = this.P(cam, from, stringV(s, from), 0.12);
        x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]);
      }
      const steps = shake ? 28 : 1;
      for (let k = 0; k <= steps; k++) {
        const u = from + ((S - from) * k) / steps;
        let v = stringV(s, u);
        if (shake) v += 0.07 * Math.exp(-age * 2.6) * Math.sin((Math.PI * k) / steps) * Math.sin(age * 70 + s);
        const [sx, sy] = this.P(cam, u, v, 0.12);
        k || (shake && pl.fret > 0) ? x.lineTo(sx, sy) : x.moveTo(sx, sy);
      }
      x.strokeStyle = rgb(col); x.lineWidth = s < 3 ? 1.15 : 0.9; x.stroke();
      this.line(cam, [S, stringV(s, S), 0.12], [27.2, stringV(s, S) * 0.95, 0.22], col, 0.9);
    }
  }

  setLabel(text, color) {
    const old = this.label;
    const { pts, cols } = shapeOf(text);
    const cells = pts.map(([px, py], i) => {
      const hx = px - cols / 2, hy = py - 8;
      // each pixel flies up out of the spot to its place, in a quick ripple left to right
      return { hx, hy, x: 0, y: 4, vx: 0, vy: 0, delay: (px / cols) * 0.12 + Math.random() * 0.05 };
    });
    if (old) for (const c of old.cells) this.sparks.push({ x: c.x, y: c.y, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, life: 0.35, label: true, color: old.color });
    this.label = { text, color, cells, born: null };
  }

  frame(dt, t) {
    this.t = t;
    // the head turns: a soft spring, no overshoot
    const w = 8; // critically damped: the head gets there in about half a second
    this.lookV += (w * w * (this.lookTo - this.look) - 2 * w * this.lookV) * dt;
    this.look += this.lookV * dt;
    if (Math.abs(this.lookTo - this.look) < 0.003 && Math.abs(this.lookV) < 0.01) { this.look = this.lookTo; this.lookV = 0; }

    const cam = this.camera();
    this.scene(cam, t);

    // crisp it: every scene pixel is either there or not, with a faint living shimmer
    const img = this.lx.getImageData(0, 0, this.cols, this.rows);
    const d = img.data;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const a = d[i + 3];
      if (a < 90) { d[i + 3] = 0; continue; }
      const k2 = 255 / a;
      const sh = 1 + 0.05 * Math.sin(t * 1.7 + ((p * 2654435761) >>> 0) % 628 / 100);
      d[i] = Math.min(255, d[i] * k2 * sh); d[i + 1] = Math.min(255, d[i + 1] * k2 * sh); d[i + 2] = Math.min(255, d[i + 2] * k2 * sh);
      d[i + 3] = 255;
    }

    // the spot being asked: a burning dot that breathes, with a ring going out
    let spot = null;
    if (this.spot) {
      spot = this.spotAt(cam, this.spot.string, this.spot.fret);
      const base = this.mood === 'wrong' ? ICE : this.mood === 'right' ? GOLD : EMBER;
      const breathe = this.mood === 'ask' ? 0.12 * Math.sin(t * 4) : 0.1;
      const r = spot.r * (1 + breathe);
      const ring = spot.r * (1.6 + ((t * 0.9) % 1) * 1.6), ringA = 1 - ((t * 0.9) % 1);
      const x0 = Math.floor(spot.x - ring - 2), x1 = Math.ceil(spot.x + ring + 2);
      const y0 = Math.floor(spot.y - ring - 2), y1 = Math.ceil(spot.y + ring + 2);
      for (let y = Math.max(0, y0); y <= Math.min(this.rows - 1, y1); y++) {
        for (let x = Math.max(0, x0); x <= Math.min(this.cols - 1, x1); x++) {
          const dd = Math.hypot(x + 0.5 - spot.x, y + 0.5 - spot.y);
          const i = (y * this.cols + x) * 4;
          let c = null;
          if (dd <= r) c = dd < r * 0.45 ? GOLD : base;
          else if (this.mood === 'ask' && Math.abs(dd - ring) < 0.6 && Math.random() < ringA * 0.9) c = EMBER;
          if (c) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
        }
      }
      // embers drift up off it while it waits
      if (this.mood === 'ask' && Math.random() < dt * 10) {
        this.sparks.push({ x: spot.x + (Math.random() - 0.5) * spot.r, y: spot.y - spot.r * 0.5, vx: (Math.random() - 0.5) * 4, vy: -6 - Math.random() * 8, life: 0.7 + Math.random() * 0.6 });
      }
    }
    for (const s of this.sparks) {
      if (s.label) continue;
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      const x = Math.round(s.x), y = Math.round(s.y);
      if (s.life > 0 && x >= 0 && y >= 0 && x < this.cols && y < this.rows && Math.random() < Math.min(1, s.life * 1.6)) {
        const i = (y * this.cols + x) * 4, c = s.life > 0.5 ? GOLD : EMBER;
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
      }
    }
    this.lx.putImageData(img, 0, 0);

    // blow it up into squares
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.lo, 0, 0, this.cols * this.cellDev, this.rows * this.cellDev);
    if (this.gap) {
      if (!this.grid) {
        const g = document.createElement('canvas');
        g.width = g.height = this.cellDev;
        const gx = g.getContext('2d');
        gx.fillRect(this.cellDev - this.gap, 0, this.gap, this.cellDev);
        gx.fillRect(0, this.cellDev - this.gap, this.cellDev, this.gap);
        this.grid = ctx.createPattern(g, 'repeat');
      }
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = this.grid;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalCompositeOperation = 'source-over';
    }

    this.drawNumbers(ctx, cam);
    // the label above the spot: chunky 3px letters that pop out of the dot
    if (spot) this.drawLabel(ctx, spot, dt);
    this.sparks = this.sparks.filter((s) => {
      if (!s.label) return s.life > 0;
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.life <= 0 || !spot) return false;
      this.square(ctx, spot, s.x, s.y, s.color, s.life / 0.35);
      return true;
    });

    this.idle = this.look === this.lookTo && !this.spot;
  }

  // fret numbers under the inlays, below the neck
  drawNumbers(ctx, cam) {
    const L = Math.round(2 * this.dpr), g = L >= 3 ? 1 : 0;
    for (const n of SIDE) {
      const u = (fretU(n - 1) + fretU(n)) / 2;
      const [x, y] = this.P(cam, u, -hw(u), 0); // under the high e edge
      const { pts, cols } = shapeOf(String(n));
      const ox = x * this.cellDev - (cols * L) / 2, oy = y * this.cellDev + 5 * this.dpr;
      if (ox < -40 || ox > this.canvas.width + 40) continue;
      ctx.fillStyle = rgb(this.spot && this.spot.fret === n && this.mood !== 'ask' ? GOLD : C.inlay);
      for (const [px, py] of pts) ctx.fillRect(Math.round(ox + px * L), Math.round(oy + py * L), L - g, L - g);
    }
  }

  // label pixels: 3 css px squares, laid out around an anchor above the spot
  square(ctx, spot, lx, ly, color, alpha = 1) {
    const L = (this.cssW > 700 ? 4 : 3) * this.dpr;
    const ax = spot.x * this.cellDev, oy = spot.top * this.cellDev - 10 * this.dpr;
    ctx.fillStyle = rgb(color, Math.max(0, Math.min(1, alpha)));
    const g = L >= 3 ? 1 : 0;
    ctx.fillRect(Math.round(ax + lx * L), Math.round(oy + ly * L), L - g, L - g);
  }

  drawLabel(ctx, spot, dt) {
    const lab = this.label;
    if (!lab) return;
    if (lab.born === null) lab.born = this.t;
    const age = this.t - lab.born;
    const k = 260, c = 2 * Math.sqrt(k) * 0.62;
    for (const p of lab.cells) {
      if (age < p.delay) continue;
      const ax = k * (p.hx - p.x) - c * p.vx, ay = k * (p.hy - p.y) - c * p.vy;
      p.vx += ax * dt; p.vy += ay * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const settle = Math.min(1, (age - p.delay) / 0.25);
      const col = settle < 1 ? lerp(GOLD, lab.color, settle) : lab.color;
      this.square(ctx, spot, p.x, p.y, col, settle * 1.5);
    }
  }
}

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// a flat sign for the 5x7 font (the font has # for sharps but no ♭)
export const FLAT = ['#....', '#....', '#.##.', '##..#', '#..#.', '#.#..', '##...'];
// text → lit cells in the bitmap font, with ♯ and ♭
export function shapeOf(text) {
  const pts = []; let cx = 0;
  for (const ch of text) {
    const g = ch === '♯' ? glyph('#') : ch === '♭' ? FLAT : glyph(ch);
    if (g) g.forEach((row, y) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') pts.push([cx + i, y]); });
    cx += 6;
  }
  return { pts, cols: cx - 1, rows: 8 };
}
