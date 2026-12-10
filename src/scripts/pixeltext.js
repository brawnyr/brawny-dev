// Kinetic pixels: a shape (rasterized text or an icon bitmap) where each lit cell is
// a particle springing to its spot. Pixels at home burn hot (fire); pixels knocked
// away cool to ice. Pointer scatters them and they re-form. Changing the shape makes
// pixels fly from the old one into the new one. While "heat" is up (playing) they
// flicker and throw embers; with `bleed`, pixels now and then drip down like blood
// before springing back.
//
// Copies of this engine live in work-log, food-workout-log, music-tools (rec_assets) and
// e-pentatonic-fretboard (inlined). Each project keeps its own copy on purpose, but fixes and
// improvements go into all of them. Only this site's own options (rainbow, steady, bitmap,
// ignite) stay here alone.

import { subscribe, unsubscribe, reduceMotion, fit } from './ticker.js';
import { textShape } from './pixelfont.js';
import { theme, greenFor, mix3, blast } from './theme.js';

const FIRE = [[255, 59, 31], [255, 106, 43], [255, 154, 60], [255, 200, 87]];
const ICE = [[120, 200, 255], [88, 168, 255], [176, 228, 255], [64, 140, 240]];
const BLOOD = [176, 16, 30];
const FROST_SHARE = 0.07; // a few pixels stay icy inside the fire

// hue (0..360) → [r, g, b]; used by `rainbow` shapes
const hue = (h, sat = 0.9, l = 0.64) => {
  const k = (n) => (n + h / 30) % 12, a = sat * Math.min(l, 1 - l);
  const f = (n) => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
  return [f(0), f(8), f(4)];
};
const WHITE = [235, 240, 255];

const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---- icon bitmaps (lists of [x, y] cells) ----
function cells(w, h, test) {
  const out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (test(x, y)) out.push([x, y]);
  return out;
}
const tri = (x, y, ox, oy, size, dir) => {
  // right-pointing (dir 1) or left-pointing (dir -1) triangle in a size x size box
  const dy = Math.abs(y - oy - (size - 1) / 2);
  const len = (size - 1) / 2 - dy;
  const lx = dir > 0 ? x - ox : ox + size - 1 - x;
  return lx >= 0 && lx <= len * 1.7 && y >= oy && y < oy + size;
};
const arrowR = () => cells(10, 11, (x, y) => tri(x, y, 0, 0, 11, 1));
export const ICONS = {
  right: arrowR,
  left: () => arrowR().map(([x, y]) => [9 - x, y]),
  play: (n = 15) => cells(n, n, (x, y) => tri(x, y, 2, 0, n, 1)),
  pause: (n = 15) => cells(n, n, (x, y) => (x >= 2 && x <= 5) || (x >= 9 && x <= 12)),
  prev: (n = 13) => cells(n, n, (x, y) => x <= 1 || tri(x, y, 2, 0, n, -1) && x >= 3),
  next: (n = 13) => cells(n, n, (x, y) => x >= n - 2 || tri(x, y, 0, 0, n, 1) && x <= n - 4),
  ring: (n = 31, inner = 15) => {
    const c = (n - 1) / 2, r = c - 0.5;
    const ring = cells(n, n, (x, y) => Math.abs(Math.hypot(x - c, y - c) - r) < 0.75);
    return { ring, offset: Math.round(c - (inner - 1) / 2) };
  },
};

export class PixelText {
  // sweepAt (the player sets it): (shape, x, y, pixel, warm) -> 0..1, how far a frozen-at-idle shape's pixel at
  // viewport x, y has caught fire, so it lights up as the play button's blast passes it. Unset: left to right.
  static sweepAt = null;

  constructor(host, { cell = 3, glyph = 11, pad = 28, weight = 800, bleed = false, repel = 1, embers = 1, idleWarm = 1,
    family = '"JetBrains Mono Variable", ui-monospace, monospace', tight = false, style = 'normal', rainbow = false,
    bitmap = false, steady = false, dot = 0, ignite = 1, alive = 0 } = {}) {
    // alive: the shape never fully rests. Each pixel wanders a little around its spot on its own
    // slow path and the whole shape breathes, a touch livelier while playing (the player buttons).
    // 1 = the usual amount; 0 = still.
    this.alive = alive;
    // ignite: how long an idleWarm < 1 shape takes to catch fire / freeze, as a multiple of the
    // usual (~1 s). The player's words use a short one so play / pause lands at once.
    this.ignite = ignite;
    this.dot = dot; // square size in px; 0 = cell minus a one-pixel gap (solid below 3px cells on 1x screens)
    // steady: when the text changes, pixels that stay lit stay put and only the characters that
    // change morph, like murk's readouts. For counters (the time): " / 0:30" never twitches.
    this.steady = steady;
    // rainbow: neutral colours that ignore fire / ice / green (the loops / videos selector)
    this.rainbow = rainbow;
    // bitmap: text drawn from the hand-made 5x7 pixel font (pixelfont.js), like the recorder and
    // the plugins, instead of sampled from a smooth font. Chunkier, and easier to read.
    this.bitmap = bitmap;
    this.family = family;
    this.fontStyle = style;
    this.tight = tight; // crop to the glyphs' real height (display fonts) instead of a fixed line
    this.host = host;
    this.cell = cell;
    this.glyph = glyph;
    this.pad = pad;
    this.weight = weight;
    this.bleed = bleed;
    this.repel = repel;
    this.embers = embers;
    this.heat = 0; // 0 idle, 1 playing
    // idleWarm < 1: the shape sits frozen (icy) when idle and ignites while playing,
    // fire sweeping left to right; it cools back down when playback stops
    this.idleWarm = idleWarm;
    this.warm = idleWarm;
    this.widthPx = 1;
    this.parts = [];
    this.dying = [];
    this.key = null;
    this.formed = false;
    this.mouse = { x: -1e4, y: -1e4 };
    this.em = cell * glyph; // overall scale of the shape in px

    host.classList.add('pix-host');
    if (rainbow) host.classList.add('rainbow');
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pix-canvas';
    // a canvas doesn't stretch to `inset` like a div (it keeps its 300x150 default),
    // so size it explicitly: the host's box plus room on every side for scattered pixels
    Object.assign(this.canvas.style, {
      left: `${-pad}px`, top: `${-pad}px`,
      width: `calc(100% + ${pad * 2}px)`, height: `calc(100% + ${pad * 2}px)`,
    });
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    const target = host.closest('button') || host;
    target.addEventListener('pointermove', (e) => this.point(e));
    target.addEventListener('pointerdown', (e) => this.point(e));
    target.addEventListener('pointerleave', () => { this.mouse.x = this.mouse.y = -1e4; });
    if (import.meta.env?.DEV) (window.__pixelTexts ||= []).push(this); // dev inspection only
    // don't animate pixels that are off screen
    this.visible = true;
    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }, { rootMargin: '120px' });
      this.io.observe(host);
    }
    subscribe(this);
  }

  // drop a pixel label the page no longer shows
  destroy() {
    unsubscribe(this);
    if (this.io) this.io.disconnect();
    this.canvas.remove();
  }

  point(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - r.left;
    this.mouse.y = e.clientY - r.top;
  }

  rasterize(text) {
    if (this.bitmap) return textShape(text);
    const c = document.createElement('canvas');
    const g = c.getContext('2d', { willReadFrequently: true });
    const font = `${this.fontStyle} ${this.weight} ${this.glyph}px ${this.family}`;
    g.font = font;
    // generous margins: display fonts often draw past their reported width / height
    const m = Math.ceil(this.glyph * 0.5);
    const w = Math.ceil(g.measureText(text).width) + m * 2;
    const h = Math.ceil(this.glyph * 1.6) + m * 2;
    c.width = w;
    c.height = h;
    g.font = font;
    g.textBaseline = 'top';
    g.fillStyle = '#fff';
    g.fillText(text, m, m);
    const d = g.getImageData(0, 0, w, h).data;
    const pts = [];
    let minX = w, maxX = 0, minY = h, maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 110) {
          pts.push([x, y]);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    // mono text keeps a constant line height so changing digits don't jump;
    // display fonts crop to the glyphs' real extent
    const top = this.tight ? minY : m + Math.round(this.glyph * 0.12);
    return {
      pts: pts.map(([x, y]) => [x - minX, y - top]),
      cols: pts.length ? maxX - minX + 1 : 0,
      rows: this.tight ? maxY - minY + 1 : Math.round(this.glyph * 1.05),
    };
  }

  async setText(text) {
    if (text === this.key) return;
    this.key = text;
    // make sure the face is actually loaded before reading its pixels
    try { await document.fonts.load(`${this.fontStyle} ${this.weight} ${this.glyph}px ${this.family}`, text); } catch {}
    if (text !== this.key) return;
    const { pts, cols, rows } = this.rasterize(text);
    this.setPoints(pts, cols, rows);
  }

  setShape(key, pts, cols, rows) {
    if (key === this.key) return;
    this.key = key;
    this.setPoints(pts, cols, rows);
  }

  // a steady change, like murk's readouts: pixels whose spot is still lit stay exactly where they
  // are (so " / 0:30" holds still), the spots that change take the nearest pixels the old text no
  // longer needs, which fly over and morph the digit; whatever's left joins the new text
  setSteady(pts, c, pad) {
    const old = this.parts;
    const byHome = new Map(old.map((p, i) => [`${p.hx},${p.hy}`, i]));
    const used = new Uint8Array(old.length);
    const homes = pts.map(([tx, ty]) => [pad + tx * c, pad + ty * c]);
    const next = new Array(homes.length);
    // first pass: every spot that's still lit keeps its pixel, untouched
    homes.forEach(([hx, hy], n) => {
      const i = byHome.get(`${hx},${hy}`);
      if (i !== undefined && !used[i]) { used[i] = 1; next[n] = old[i]; }
    });
    // second pass: the new spots morph in from the nearest pixels nothing kept
    const reach = (this.em * 1.5) ** 2;
    homes.forEach(([hx, hy], n) => {
      if (next[n]) return;
      let best = -1, bd = reach;
      for (let i = 0; i < old.length; i++) {
        if (used[i]) continue;
        const dx = old[i].hx - hx, dy = old[i].hy - hy, dd = dx * dx + dy * dy;
        if (dd < bd) { bd = dd; best = i; }
      }
      if (best >= 0) {
        used[best] = 1;
        old[best].hx = hx;
        old[best].hy = hy;
        old[best].arriving = true;
        next[n] = old[best];
      } else next[n] = this.spawn(hx, hy);
    });
    this.retire(old, used, next);
  }

  setPoints(pts, cols, rows) {
    const c = this.cell, pad = this.pad;
    this.host.style.width = `${cols * c}px`;
    this.widthPx = Math.max(1, cols * c);
    this.heightPx = Math.max(1, rows * c);
    this.host.style.height = `${rows * c}px`;

    if (this.steady && this.formed) return this.setSteady(pts, c, pad);

    const old = this.parts;
    const used = new Uint8Array(old.length);
    const reach = (this.em * 1.5) ** 2;
    const next = [];
    for (const [tx, ty] of pts) {
      const hx = pad + tx * c, hy = pad + ty * c;
      let best = -1, bd = Infinity;
      for (let i = 0; i < old.length; i++) {
        if (used[i]) continue;
        const dx = old[i].hx - hx, dy = old[i].hy - hy, dd = dx * dx + dy * dy;
        if (dd < bd) { bd = dd; best = i; }
      }
      if (best >= 0 && bd < reach) {
        used[best] = 1;
        old[best].hx = hx;
        old[best].hy = hy;
        old[best].arriving = true;
        next.push(old[best]);
      } else {
        next.push(this.spawn(hx, hy));
      }
    }
    this.retire(old, used, next);
  }

  // leftover pixels: if there's a new shape, they fly into the nearest part of it
  // and dissolve as they land (no stray letter hanging around); if the text is
  // gone entirely, they scatter, freeze and fade
  retire(old, used, next) {
    const kick = this.em / 55;
    old.forEach((p, i) => {
      if (used[i]) return;
      p.life = 1;
      if (next.length) {
        let best = next[0], bd = Infinity;
        for (const q of next) {
          const dx = q.hx - p.x, dy = q.hy - p.y, dd = dx * dx + dy * dy;
          if (dd < bd) { bd = dd; best = q; }
        }
        p.hx = best.hx;
        p.hy = best.hy;
        p.merge = true;
      } else {
        p.merge = false;
        p.vx += (Math.random() - 0.5) * 120 * kick;
        p.vy += (-40 - Math.random() * 90) * kick;
      }
      this.dying.push(p);
    });
    this.parts = next;
    this.formed = true;
  }

  spawn(hx, hy) {
    const em = this.em;
    let x = hx, y = hy;
    if (!reduceMotion) {
      const a = Math.random() * Math.PI * 2;
      const d = this.formed ? em * (0.1 + Math.random() * 0.4) : em * (0.3 + Math.random() * 1.1);
      x = hx + Math.cos(a) * d;
      y = hy + Math.sin(a) * d * 0.6;
    }
    return {
      x, y, hx, hy, vx: 0, vy: 0, drip: 0,
      fire: (Math.random() * FIRE.length) | 0,
      ice: (Math.random() * ICE.length) | 0,
      frost: Math.random() < FROST_SHARE,
      arriving: true, // flying to a new spot in a changed shape: it burns as hot as it will there
      ph: Math.random() * Math.PI * 2,
    };
  }

  frame(dt, t) {
    if (!this.visible) return;
    const { w, h } = fit(this.canvas, this.ctx);
    const g = this.ctx;
    g.clearRect(0, 0, w, h);
    if (!this.parts.length && !this.dying.length) { this.idle = true; return; }

    const c = this.cell, em = this.em, kick = em / 55;
    let busy = this.mouse.x > -1e3; // the pointer is over it: react every frame
    // squares snap to whole screen pixels: a 1.5px square at a fractional spot blurs on a 1x screen
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const snap = (v) => Math.round(v * dpr) / dpr;
    const size = this.dot || (c >= 3 ? c - 1 : dpr >= 2 ? c - 0.5 : c);
    const heat = this.heat;
    const k = 70, damp = Math.exp(-10 * dt);
    const R = em * 0.8 * this.repel, R2 = R * R;
    // keep the overall ember / drip count similar no matter how fine the pixels are
    const density = Math.min(1, (c / 4) ** 2);
    const cool = em * 0.45;
    const goal = heat > 0 ? 1 : this.idleWarm;
    if (reduceMotion) this.warm = goal;
    else this.warm += (goal - this.warm) * (1 - Math.exp(-dt / ((goal > this.warm ? 0.35 : 0.6) * this.ignite)));
    const warm = this.warm, sweep = this.idleWarm < 1;
    if (sweep) this.host.classList.toggle('frozen', warm < 0.4);
    // frozen pixels don't throw embers or bleed
    const emberRate = reduceMotion ? 0 : (0.05 + heat * 0.9) * density * this.embers * warm;
    const dripRate = reduceMotion || !this.bleed ? 0 : (0.06 + heat * 0.25) * density * warm;
    // alive: where each pixel's spot sits this frame (its home, breathing and wandering)
    const alive = reduceMotion ? 0 : this.alive;
    if (alive) busy = true;
    const ox = this.pad + this.widthPx / 2, oy = this.pad + (this.heightPx || 0) / 2;
    const breath = 1 + Math.sin(t * (1.5 + heat * 0.6)) * 0.03 * alive;
    const wander = c * 0.4 * alive * (1 + heat * 0.4), pace = 1 + heat * 0.5;
    const sweepAt = sweep && PixelText.sweepAt, box = sweepAt && this.canvas.getBoundingClientRect();
    const sweepW = (p) => sweepAt
      ? sweepAt(this, box.left + p.hx, box.top + p.hy, p, warm)
      : Math.max(0, Math.min(1, warm * 1.5 - ((p.hx - this.pad) / this.widthPx) * 0.5)); // 0 left → 1 right

    for (const p of this.parts) {
      let hx = p.hx, hy = p.hy;
      if (alive) {
        hx = ox + (p.hx - ox) * breath + Math.sin(t * (0.8 + p.ph * 0.12) * pace + p.ph * 3) * wander;
        hy = oy + (p.hy - oy) * breath + Math.cos(t * (0.7 + p.ph * 0.1) * pace + p.ph * 5) * wander;
      }
      if (!reduceMotion) {
        if (Math.random() < emberRate * dt) {
          p.vy -= (30 + Math.random() * 70 * (0.4 + heat)) * kick;
          p.vx += (Math.random() - 0.5) * 30 * kick;
          p.arriving = false;
        }
        if (p.drip <= 0 && Math.random() < dripRate * dt) p.drip = 0.9 + Math.random() * 1.2;
        const mx = p.x - this.mouse.x, my = p.y - this.mouse.y, d2 = mx * mx + my * my;
        if (d2 < R2) {
          const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 2200 * kick * dt;
          p.vx += (mx / d) * f;
          p.vy += (my / d) * f;
          p.arriving = false;
        }
        if (p.drip > 0) {
          // bleeding: slide down slowly, ignoring the spring until the drip ends
          p.drip -= dt;
          p.vy += 60 * kick * dt;
          p.vx *= 0.9;
        } else {
          p.vx += (hx - p.x) * k * dt;
          p.vy += (hy - p.y) * k * dt;
        }
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        p.x = p.hx; p.y = p.hy;
      }

      const disp = Math.hypot(p.x - hx, p.y - hy);
      if (disp > 0.25 || p.drip > 0 || Math.abs(p.vx) + Math.abs(p.vy) > 2) busy = true;
      // Pushed or flicked away it cools with the distance; flying into a changed shape (text that
      // changes while it burns) it keeps the state at hand, so no blue pixels morph into burning text
      if (p.arriving && disp < 0.25 && Math.abs(p.vx) + Math.abs(p.vy) < 2) p.arriving = false; // home
      let hot = p.arriving ? 1 : Math.max(0, 1 - disp / cool);
      if (sweep) hot *= 0.05 + 0.95 * sweepW(p);
      if (p.frost) hot *= 0.12;
      let col;
      if (this.rainbow) {
        // hue flows slowly across the word; knocked-away pixels go pale
        col = lerp3(WHITE, hue(((p.hx - this.pad) / this.widthPx) * 280 + t * 36 + p.ice * 6), hot);
      } else {
        col = lerp3(ICE[p.ice], FIRE[p.fire], hot);
        if (p.drip > 0) col = lerp3(col, BLOOD, Math.min(1, disp / (em * 0.15)));
        if (theme.green > 0.002) col = mix3(col, greenFor(col), theme.green);
      }
      const flick = 0.8 + 0.2 * Math.sin(t * (6 + heat * 10) + p.ph);
      const shimmer = sweep ? 0.88 + 0.12 * Math.sin(t * 1.7 + p.ph) : 1; // frost glints
      // the glint pops between steps, like the recorder, murk and christ, instead of fading too gently to see
      const glint = hot > 0.5 ? Math.round(flick * 10) / 10 : (shimmer >= 0.94 ? 1 : 0.85);
      g.globalAlpha = (sweep ? 0.72 + 0.28 * hot : 0.55 + 0.45 * hot) * glint;
      g.fillStyle = rgb(col);
      g.fillRect(snap(p.x), snap(p.y), size, size);
    }

    for (let i = this.dying.length - 1; i >= 0; i--) {
      const p = this.dying[i];
      if (p.merge) {
        // absorbed: spring into the new word, fading out as it closes in
        p.vx += (p.hx - p.x) * k * 1.4 * dt;
        p.vy += (p.hy - p.y) * k * 1.4 * dt;
        p.life -= dt * 2.6;
      } else {
        p.life -= dt * 1.4;
      }
      if (p.life <= 0 || reduceMotion) { this.dying.splice(i, 1); continue; }
      p.vx *= damp; p.vy *= damp;
      p.x += p.vx * dt; p.y += p.vy * dt;
      let col;
      if (p.merge) {
        // same colour logic as the word it's joining
        let hot = 1;
        if (sweep) hot *= 0.05 + 0.95 * sweepW(p);
        col = lerp3(ICE[p.ice], FIRE[p.fire], hot);
      } else col = ICE[p.ice];
      if (this.rainbow) col = lerp3(WHITE, hue(((p.hx - this.pad) / this.widthPx) * 280 + t * 36), p.merge ? 0.8 : 0.3);
      else if (theme.green > 0.002) col = mix3(col, greenFor(col), theme.green);
      g.globalAlpha = p.life * (p.merge ? 0.7 : 0.8);
      g.fillStyle = rgb(col);
      g.fillRect(snap(p.x), snap(p.y), size, size);
    }
    g.globalAlpha = 1;
    // settled: every pixel home, nothing fading, warmth where it's heading -> the ticker slows it down
    // (a rainbow word's colours flow all the time, so it never rests)
    this.idle = !this.rainbow && !busy && !this.dying.length && Math.abs(goal - this.warm) < 0.005 && !(sweepAt && blast.p < 1)
      && Math.abs(theme.green - theme.greenTarget) < 0.005;
  }
}
