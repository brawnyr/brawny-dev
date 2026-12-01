// The jungle, made of fine kinetic pixels.
//
// Vines grow in from both edges toward the center (organic stems that sometimes snap
// into 45° circuit traces, thorns, blade leaves). Every frame the geometry is drawn into
// a tiny hidden grid, one texel per pixel-cell; each lit cell becomes one fine pixel on
// screen. Idle, everything burns hot ice blue; while music plays it dissolves into fire
// red. The cursor scatters the pixels, and embers / frost glints drift off the branches.
// (The earlier rose + vein version lives in ./archive/jungle-roses-veins.js.)

import { theme } from './theme.js';
import { MIN_GAP } from './ticker.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

// kinds of lit cell, encoded by the colour they're drawn with in the hidden grid
const STEM = 0, LEAF = 1, BACK = 2;
const INK = ['rgb(255,0,0)', 'rgb(0,255,0)', 'rgb(0,0,255)'];

// [kind][variant] = [r, g, b]
const ICE = [
  [[40, 120, 255], [64, 156, 255], [30, 96, 235]], // stems: deep electric blue
  [[120, 214, 255], [90, 196, 255], [178, 238, 255]], // leaves: bright ice
  [[36, 84, 190], [44, 100, 210], [30, 70, 170]], // back layer
];
const FIRE = [
  [[210, 24, 30], [232, 56, 22], [176, 14, 26]], // stems: blood red
  [[255, 122, 40], [255, 168, 60], [255, 92, 32]], // leaves: flame
  [[150, 16, 24], [170, 30, 20], [130, 10, 22]], // back layer
];
// video screen: everything green
const GREEN = [
  [[30, 190, 90], [50, 220, 110], [24, 160, 76]],
  [[130, 255, 160], [96, 240, 140], [180, 255, 200]],
  [[20, 110, 56], [26, 130, 64], [16, 96, 48]],
];
const BACK_DIM = 0.45;

// stable per-cell noise in 0..1
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function startJungle(canvas) {
  const out = canvas.getContext('2d');
  const grid = document.createElement('canvas');
  const ctx = grid.getContext('2d', { willReadFrequently: true });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = canvas.parentElement;

  let W = 0, H = 0, dpr = 1, CELL = 3, DOT = 2, GW = 0, GH = 0, S = 1 / 3;
  let img = null, px32 = null, lit = new Int32Array(0);
  let roots = [];
  const embers = [];
  const t0 = performance.now();
  let lastRegrow = 0;
  const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, nx: 0, ny: 0, tnx: 0, tny: 0 };

  // global mode: 0 = idle ice, 1 = playing fire, and each switch reads at once, then it's done.
  // Play: a fast wave rings out from the play button; cells catch fire as it passes, its
  // front burns a bright band and shoves the pixels outward (a whoosh).
  // Pause: no wave. The fire crinkles up: every cell freezes at its own moment, all over at
  // once, jittering and crackling with a frost-white flash as it goes.
  const WAVE_ON = 0.3, WAVE_OFF = 0.36; // seconds for the whoosh / the crinkle
  const CRINKLE = 0.3; // how spread out the cells' freezing moments are
  const BAND = 0.14; // width of the wave's bright front, as a share of the screen
  let heat = 0; // overall level 0..1 (flicker speed, embers), follows the wave
  let from = 0, to = 0, wave = 1; // the wave goes from → to; progress 0..1
  let waveX = 0, waveY = 0; // where it starts, CSS px
  let flickPhase = 0; // flicker clock: advances by speed x dt, so changing speed never jolts it
  // play lifts the whole jungle a little, pause lets it settle back down: a soft spring with a
  // touch of overshoot, the front layer rising more than the back for depth
  const LIFT_FRONT = 12, LIFT_BACK = 6; // CSS px at full lift
  let lift = 0, liftV = 0;
  document.addEventListener('brawny:playing', (e) => {
    const on = e.detail.on ? 1 : 0;
    if (on === to) return;
    from = to;
    to = on;
    wave = reduce ? 1 : 0;
    const btn = document.querySelector('.player .play'), c = canvas.getBoundingClientRect();
    const b = btn && btn.getBoundingClientRect();
    waveX = b && b.width ? b.left + b.width / 2 - c.left : W / 2;
    waveY = b && b.width ? b.top + b.height / 2 - c.top : H / 2;
  });
  // the flash as a cell flips, start → end: white frost into ice blue when it freezes,
  // white gold into magenta when it ignites
  const FLARE = [
    [[244, 252, 255], [150, 210, 255]], // to ice
    [[255, 244, 190], [255, 40, 150]], // to fire
  ];

  const now = () => (reduce ? 1e5 : (performance.now() - t0) / 1000);
  const reach = () => (W < 700 ? 0.22 : W < 1100 ? 0.3 : 0.35);

  // ---------- generation ----------
  function makeVine(o) {
    const { side, depth, gen } = o;
    let { x, y } = o;
    const inward = side === 'L' ? 0 : Math.PI;
    const step = depth ? 7 : 6;
    const speed = rand(26, 44); // points per second
    const maxIn = W * reach() * (depth ? rand(0.65, 1.05) : rand(0.6, 1.1));
    const n = Math.floor(o.length / step);
    const v = { side, depth, gen, speed, delay: o.delay, pts: [], deco: [], children: [], alpha: 1, dying: 0 };
    let h = o.heading, circuit = 0, leafSide = Math.random() < 0.5 ? 1 : -1;
    const phase = rand(0, TAU);

    for (let i = 0; i < n; i++) {
      const t = i / n;
      const w = Math.max(1, o.width * Math.pow(1 - t, 0.75));
      v.pts.push({ x, y, w, h });

      if (i > 3) {
        if (i % 3 === 0 && Math.random() < 0.5) {
          v.deco.push({ i, type: 'thorn', side: Math.random() < 0.5 ? 1 : -1, size: rand(2.6, 5) * (0.6 + w / 7) });
        }
        if (circuit <= 0 && Math.random() < (depth ? 0.3 : 0.24)) {
          v.deco.push({
            i, type: 'leaf', side: leafSide,
            size: rand(8, 20) * (depth ? 1 : 1.1) * (1 - t * 0.35) * (gen ? 0.85 : 1),
            ratio: rand(0.18, 0.32),
            tilt: rand(0.5, 1.1), phase: rand(0, TAU),
          });
          leafSide *= -1;
        }
        if (gen < 2 && i > 8 && i < n - 12 && Math.random() < 0.028) {
          const bh = h + (Math.random() < 0.5 ? -1 : 1) * rand(0.55, 1.1);
          v.children.push(makeVine({
            x, y, heading: bh, side, depth, gen: gen + 1,
            length: (n - i) * step * rand(0.35, 0.7),
            width: w * 0.7,
            delay: o.delay + i / speed,
          }));
        }
      }

      if (circuit > 0) circuit--;
      else {
        h += rand(-0.17, 0.17) + Math.sin(i * 0.13 + phase) * 0.05;
        if (i > 6 && Math.random() < 0.03) {
          // snap into a circuit trace on the 45° grid
          let rel = Math.round(angDiff(h, inward) / (Math.PI / 4)) * (Math.PI / 4);
          rel = clamp(rel, -Math.PI / 2, Math.PI / 2);
          h = inward + rel;
          circuit = rand(6, 18) | 0;
        }
        const dev = angDiff(h, inward);
        if (Math.abs(dev) > 1.2) h = inward + Math.sign(dev) * 1.2;
      }

      x += Math.cos(h) * step;
      y += Math.sin(h) * step;
      const inDist = side === 'L' ? x : W - x;
      if (inDist > maxIn || y < -60 || y > H + 60) break;
    }
    return v;
  }

  function makeRoot(side, y, depth, delay) {
    const x = side === 'L' ? rand(-30, -4) : W + rand(4, 30);
    const inward = side === 'L' ? 0 : Math.PI;
    const toCenter = Math.atan2((H * 0.45 - y) * 0.5, W * 0.5 - x);
    let heading = toCenter + rand(-0.4, 0.4);
    const dev = angDiff(heading, inward);
    if (Math.abs(dev) > 1.0) heading = inward + Math.sign(dev) * 1.0;
    return makeVine({
      x, y, heading, side, depth, gen: 0,
      length: W * reach() * rand(1.1, 1.6),
      width: depth ? rand(3.6, 6.5) : rand(5, 9),
      delay,
    });
  }

  function build(grown) {
    roots = [];
    const t = now();
    for (const side of ['L', 'R']) {
      for (const depth of [0, 1]) {
        const count = clamp(Math.round(H / (depth ? 85 : 70)), 5, 16);
        for (let k = 0; k < count; k++) {
          const y = ((k + rand(0.1, 0.9)) / count) * H;
          const delay = grown ? t - 999 : t + rand(0, 1.6) + (depth ? 0.3 : 0);
          roots.push(makeRoot(side, y, depth, delay));
        }
      }
    }
  }

  // ---------- motion field: wind and a slow breath ----------
  let sx = 0, sy = 0;
  function sway(x, y, t, side) {
    const inDist = side === 'L' ? x : W - x;
    const f = Math.pow(clamp(inDist / (W * reach()), 0, 1), 1.4);
    sx = (Math.sin(t * 0.55 + y * 0.008) * 9 + Math.sin(t * 1.3 + x * 0.02) * 2.5) * f;
    sy = Math.cos(t * 0.45 + x * 0.01) * 6 * f;
    const breath = Math.sin(t * TAU * 0.11);
    sx += (side === 'L' ? 1 : -1) * breath * 5 * f;
    sy += ((y - H * 0.5) / H) * breath * 6 * f;
  }

  // ---------- drawing vines into the hidden grid ----------
  const setXf = (ox, oy, x, y, a) => {
    const c = Math.cos(a) * S, s = Math.sin(a) * S;
    ctx.setTransform(c, s, -s, c, (x + ox) * S, (y + oy) * S);
  };
  const baseXf = (ox, oy) => ctx.setTransform(S, 0, 0, S, ox * S, oy * S);

  function drawVine(v, t, ox, oy, parentAlpha) {
    const prog = (t - v.delay) * v.speed;
    if (prog <= 0) return;
    const total = v.pts.length;
    const whole = Math.min(total, Math.floor(prog) + 1);
    v.grown = prog >= total - 1;
    const n = Math.min(total, whole + 1);
    if (!v.P || v.P.length < total * 2) v.P = new Float32Array(total * 2);
    const P = v.P;
    for (let i = 0; i < n; i++) {
      const p = v.pts[i];
      if (reduce) { P[2 * i] = p.x; P[2 * i + 1] = p.y; continue; }
      sway(p.x, p.y, t, v.side);
      P[2 * i] = p.x + sx;
      P[2 * i + 1] = p.y + sy;
    }
    const alpha = parentAlpha * v.alpha;
    if (alpha <= 0.01) return;
    ctx.globalAlpha = alpha;
    const ink = v.depth ? INK[STEM] : INK[BACK];
    baseXf(ox, oy);

    // stem, in chunks of constant width for a taper; never thinner than a pixel cell
    ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const minW = (CELL / dpr) * 0.9;
    const frac = prog - Math.floor(prog);
    for (let i = 0; i < whole - 1; i += 3) {
      const end = Math.min(i + 3, whole - 1);
      ctx.beginPath();
      ctx.moveTo(P[2 * i], P[2 * i + 1]);
      for (let k = i + 1; k <= end; k++) ctx.lineTo(P[2 * k], P[2 * k + 1]);
      if (end === whole - 1 && whole < total) {
        const ax = P[2 * end], ay = P[2 * end + 1];
        ctx.lineTo(ax + (P[2 * end + 2] - ax) * frac, ay + (P[2 * end + 3] - ay) * frac);
      }
      ctx.lineWidth = Math.max(v.pts[i].w, minW);
      ctx.stroke();
    }

    for (const d of v.deco) {
      if (d.i >= prog) continue;
      const x = P[2 * d.i], y = P[2 * d.i + 1], hd = v.pts[d.i].h;
      if (d.type === 'leaf') {
        const s = d.size * clamp((prog - d.i) / 14, 0, 1);
        if (s < 0.5) continue;
        const a = hd + d.side * d.tilt + (reduce ? 0 : Math.sin(t * 1.2 + d.phase) * 0.14);
        setXf(ox, oy, x, y, a);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(s * 0.5, -s * d.ratio * 1.6, s * 1.9, 0);
        ctx.quadraticCurveTo(s * 0.5, s * d.ratio * 1.6, 0, 0);
        ctx.fillStyle = v.depth ? INK[LEAF] : INK[BACK];
        ctx.fill();
      } else {
        // thorn: sharp, leaning back toward the root
        const a = hd + d.side * (Math.PI / 2 + 0.5), s = d.size, w = v.pts[d.i].w;
        const nx = Math.cos(a), ny = Math.sin(a), bx = Math.cos(hd) * s * 0.4, by = Math.sin(hd) * s * 0.4;
        const ex = x + nx * w * 0.4, ey = y + ny * w * 0.4;
        baseXf(ox, oy);
        ctx.beginPath();
        ctx.moveTo(ex - bx, ey - by);
        ctx.lineTo(ex + nx * s * 1.5, ey + ny * s * 1.5);
        ctx.lineTo(ex + bx, ey + by);
        ctx.closePath();
        ctx.fillStyle = ink;
        ctx.fill();
      }
    }
    baseXf(ox, oy);
    for (const c of v.children) drawVine(c, t, ox, oy, alpha);
  }

  // ---------- lifecycle ----------
  function regrowOne(t) {
    const candidates = roots.filter((r) => !r.dying && r.grown);
    if (candidates.length) pick(candidates).dying = t;
  }
  function updateDying(t) {
    for (let k = 0; k < roots.length; k++) {
      const r = roots[k];
      if (!r.dying) continue;
      r.alpha = clamp(1 - (t - r.dying) / 4, 0, 1);
      if (r.alpha <= 0) {
        const y = clamp(r.pts[0].y + rand(-40, 40), 0, H);
        roots[k] = makeRoot(r.side, y, r.depth, t + rand(0, 1));
      }
    }
  }

  // ---------- pixels ----------
  function put(x, y, r, g, b, a) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x + DOT > img.width || y + DOT > img.height) return;
    // the wave's front pushes past full brightness; keep every channel in a byte
    if (r > 255) r = 255;
    if (g > 255) g = 255;
    if (b > 255) b = 255;
    if (a > 255) a = 255;
    const c = ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
    const w = img.width;
    for (let dy = 0; dy < DOT; dy++) {
      const row = (y + dy) * w + x;
      for (let dx = 0; dx < DOT; dx++) px32[row + dx] = c;
    }
  }

  function renderPixels(t, dt) {
    const data = ctx.getImageData(0, 0, GW, GH).data;
    px32.fill(0);
    const m = heat;
    const gmode = theme.green;
    flickPhase += dt * (1.6 + m * 6);
    const R = 80 * dpr, R2 = R * R, PUSH = 18 * dpr;
    const mx = mouse.x * dpr, my = mouse.y * dpr;
    let nLit = 0;
    // the wave: its front eases out (a quick burst that settles) from the play button
    const waving = wave < 1;
    const front = (1 - (1 - wave) ** 2) * (1 + BAND);
    const OX = waveX * dpr, OY = waveY * dpr;
    const maxD = Math.hypot(Math.max(OX, W * dpr - OX), Math.max(OY, H * dpr - OY)) || 1;
    const flare = FLARE[to], SHOVE = 7 * dpr, CRUMPLE = 6 * dpr;

    for (let cy = 0; cy < GH; cy++) {
      for (let cx = 0; cx < GW; cx++) {
        const i = (cy * GW + cx) << 2;
        const a = data[i + 3];
        if (a < 34) continue;
        const r0 = data[i], g0 = data[i + 1], b0 = data[i + 2];
        const kind = g0 > r0 && g0 > b0 ? LEAF : r0 >= b0 ? STEM : BACK;
        const hsh = hash(cx, cy);
        let x = cx * CELL, y = cy * CELL;

        // cursor scatters the pixels; scattered ones cool off and glint
        let push = 0;
        const ddx = x - mx, ddy = y - my, d2 = ddx * ddx + ddy * ddy;
        if (d2 < R2) {
          const d = Math.sqrt(d2) || 1;
          push = (1 - d / R) ** 2;
          x += (ddx / d) * push * PUSH;
          y += (ddy / d) * push * PUSH;
        }
        if (!reduce) { x += Math.sin(t * 0.9 + hsh * 50) * 0.6 * dpr; y += Math.cos(t * 0.7 + hsh * 70) * 0.6 * dpr; }

        // ice ↔ fire: w is how far this cell has flipped (0 → 1), band peaks mid-flip
        let w = 1, band = 0, crackle = 0;
        if (waving && to) {
          // igniting: the cell flips when the wave passes it (a ragged edge, not a perfect ring)
          const ddx0 = cx * CELL - OX, ddy0 = cy * CELL - OY, d0 = Math.hypot(ddx0, ddy0) || 1;
          w = clamp((front - (d0 / maxD) * 0.9 - hsh * 0.1) / BAND, 0, 1);
          if (w > 0 && w < 1) {
            band = 1 - Math.abs(w * 2 - 1);
            x += (ddx0 / d0) * band * SHOVE;
            y += (ddy0 / d0) * band * SHOVE;
          }
        } else if (waving) {
          // freezing: the cell crinkles at its own random moment, wherever it is
          w = clamp((wave * (1 + CRINKLE) - hash(cx * 7 + 3, cy * 13 + 5) * (1 - 0.15)) / CRINKLE, 0, 1);
          if (w > 0 && w < 1) {
            band = 1 - Math.abs(w * 2 - 1);
            crackle = band;
            x += (Math.random() - 0.5) * band * CRUMPLE;
            y += (Math.random() - 0.5) * band * CRUMPLE;
          }
        }
        const mix = clamp(from + (to - from) * w - push * 0.8, 0, 1);
        const vi = (hsh * 3) | 0;
        const ci = ICE[kind][vi], cf = FIRE[kind][vi];
        let rr = ci[0] + (cf[0] - ci[0]) * mix;
        let gg = ci[1] + (cf[1] - ci[1]) * mix;
        let bb = ci[2] + (cf[2] - ci[2]) * mix;
        if (band > 0) {
          // the front: a gradient from its leading colour to its trailing one
          const fa = flare[0], fb = flare[1], k = band * 0.85;
          rr += (fa[0] + (fb[0] - fa[0]) * w - rr) * k;
          gg += (fa[1] + (fb[1] - fa[1]) * w - gg) * k;
          bb += (fa[2] + (fb[2] - fa[2]) * w - bb) * k;
        }
        // video screen: dissolve into green, cell by cell
        const gm = clamp(gmode * 1.6 - hsh * 0.6, 0, 1);
        if (gm > 0) { const cg = GREEN[kind][vi]; rr += (cg[0] - rr) * gm; gg += (cg[1] - gg) * gm; bb += (cg[2] - bb) * gm; }
        let bright = reduce ? 1 : 0.8 + 0.2 * Math.sin(flickPhase + hsh * 40);
        if (kind === BACK) bright *= BACK_DIM;
        bright *= 1 + band * 0.6;
        // a freezing cell crackles: it flickers between dim and bright while it flips
        if (crackle > 0) bright *= 1 - crackle * Math.random() * 0.7;
        if (push > 0.05) { const k = push * 0.7; rr += (235 - rr) * k; gg += (248 - gg) * k; bb += (255 - bb) * k; }
        put(x, y, rr * bright, gg * bright, bb * bright, a * (0.55 + 0.45 * bright));
        if (kind !== BACK && nLit < lit.length) lit[nLit++] = cy * GW + cx;
      }
    }

    // embers rising in fire mode, frost glints drifting in ice mode
    if (!reduce && nLit) {
      let n = (14 + m * 40) * dt;
      while (n > 0 && embers.length < 260) {
        if (Math.random() < n) {
          const c = lit[(Math.random() * nLit) | 0];
          embers.push({
            x: (c % GW) * CELL, y: ((c / GW) | 0) * CELL,
            vx: (Math.random() - 0.5) * 14 * dpr,
            vy: (m > 0.5 ? -(18 + Math.random() * 34) : 4 + Math.random() * 10) * dpr,
            life: 1, fire: m > 0.5, ph: Math.random() * TAU,
          });
        }
        n -= 1;
      }
    }
    for (let k = embers.length - 1; k >= 0; k--) {
      const e = embers[k];
      e.life -= dt * (e.fire ? 0.9 : 0.6);
      if (e.life <= 0) { embers.splice(k, 1); continue; }
      e.x += (e.vx + Math.sin(t * 2 + e.ph) * 6 * dpr) * dt;
      e.y += e.vy * dt;
      const L = e.life;
      if (gmode > 0.5) put(e.x, e.y, 120 + 60 * L, 255, 150 + 40 * L, 255 * L);
      else if (e.fire) put(e.x, e.y, 255, 120 + 110 * L, 40 + 40 * L, 255 * L);
      else {
        const tw = 0.5 + 0.5 * Math.sin(t * 9 + e.ph);
        put(e.x, e.y, 200 + 55 * tw, 236, 255, 255 * L * (0.4 + 0.6 * tw));
      }
    }

    out.putImageData(img, 0, 0);
  }

  // ---------- frame ----------
  let lastT = now(), lastFrame = 0;
  // capped at about 60 frames a second like the ticker: a full jungle frame is heavy, and a
  // 120 Hz phone would otherwise try to draw it twice as often as it was made for
  function frame(ms) {
    requestAnimationFrame(frame);
    if (ms - lastFrame < MIN_GAP) return;
    lastFrame = ms;
    step();
  }
  // dev only: time one full frame of work, e.g. __jungleFrame() in the console
  if (import.meta.env?.DEV) window.__jungleFrame = () => { const s = performance.now(); step(); return performance.now() - s; };

  function step() {
    const t = now();
    const dt = Math.min(0.05, Math.max(0.001, t - lastT));
    lastT = t;

    mouse.x += (mouse.tx - mouse.x) * 0.12;
    mouse.y += (mouse.ty - mouse.y) * 0.12;
    mouse.nx += (mouse.tnx - mouse.nx) * 0.05;
    mouse.ny += (mouse.tny - mouse.ny) * 0.05;
    if (wave < 1) wave = reduce ? 1 : Math.min(1, wave + dt / (to ? WAVE_ON : WAVE_OFF));
    heat = from + (to - from) * wave;
    host.classList.toggle('hot', heat > 0.5);
    if (reduce) { lift = to; liftV = 0; }
    else {
      liftV += (170 * (to - lift) - 18 * liftV) * dt;
      lift += liftV * dt;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, GW, GH);
    const bx = -mouse.nx * 5, by = -mouse.ny * 4 - lift * LIFT_BACK;
    const fx = -mouse.nx * 16, fy = -mouse.ny * 10 - lift * LIFT_FRONT;
    for (const r of roots) if (!r.depth) drawVine(r, t, bx, by, 1);
    for (const r of roots) if (r.depth) drawVine(r, t, fx, fy, 1);
    ctx.globalAlpha = 1;

    renderPixels(t, dt);

    if (!reduce) {
      if (t - lastRegrow > 9) { regrowOne(t); lastRegrow = t; }
      updateDying(t);
    }
  }

  function resize(grown) {
    dpr = Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1)));
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    CELL = Math.max(2, Math.round(2.5 * dpr)); // device px per pixel cell
    DOT = CELL - 1; // a hairline gap between pixels
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    GW = Math.ceil(canvas.width / CELL);
    GH = Math.ceil(canvas.height / CELL);
    grid.width = GW;
    grid.height = GH;
    S = dpr / CELL; // CSS px → grid cells
    img = out.createImageData(canvas.width, canvas.height);
    px32 = new Uint32Array(img.data.buffer);
    lit = new Int32Array(GW * GH);
    build(grown);
  }

  let resizeTimer = 0, lastW = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      // mobile URL bars change height constantly; only rebuild on real changes
      if (Math.abs(canvas.clientWidth - lastW) < 2 && Math.abs(canvas.clientHeight - H) < 120) return;
      lastW = canvas.clientWidth;
      resize(true);
    }, 180);
  });

  window.addEventListener('pointermove', (e) => {
    mouse.tx = e.clientX;
    mouse.ty = e.clientY;
    mouse.tnx = (e.clientX / W) * 2 - 1;
    mouse.tny = (e.clientY / H) * 2 - 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => {
    mouse.tx = mouse.ty = -9999;
    mouse.tnx = mouse.tny = 0;
  });

  lastW = canvas.clientWidth;
  resize(false);
  requestAnimationFrame(frame);
}
