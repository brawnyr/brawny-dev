// Every loop in the middle of the screen, newest at the top (the first one ever at the
// bottom). Scroll it and tap one to select it (play starts it). Built for a long list:
// - only the rows on screen exist, so 500 loops scroll as smoothly as 5
// - the rail on the right drags straight to anywhere, with a bubble saying where you'll land
// - it starts on the loop you're on, and follows when the arrows change it
// - a short list sits centred; the top and bottom edges fade into the jungle
// From the keyboard (once it has focus): up / down, page up / down, home / end, enter to select.

// The list burns with the rest of the page: idle it's ice, the other loops greyed out and dim and
// the loop you're on bright; play and the blast sets the whole list alight as it passes, the loop
// you're on burning bright, the others greyed out but still burning; pause and it crinkles back.

import { textShape } from './pixelfont.js';
import { subscribe, reduceMotion } from './ticker.js';
import { theme, blast, mix3, greenFor } from './theme.js';

const ROW = 56; // px per row: an easy target for a thumb
const BUFFER = 6; // rows kept drawn above and below the visible ones
const TITLE = 3; // pixel cell size for the names
const EDGE = 40; // px of fade at the top and bottom (rows can scroll out of it)

// the same palettes as the kinetic pixels: ice idle, fire while playing
const FIRE = [[255, 59, 31], [255, 106, 43], [255, 154, 60], [255, 200, 87]];
const ICE = [[120, 200, 255], [88, 168, 255], [176, 228, 255], [64, 140, 240]];
const MARK = [[255, 200, 87], [255, 154, 60], [255, 106, 43]];
const MARK_ICE = [[176, 228, 255], [120, 200, 255], [88, 168, 255]];
// the loops you're not on: this much of the colour goes grey, and this bright they sit
const GREY = 0.55, DIM = 0.55;
// the rail's thumb: a pill of fire pixels, hotter at the top
const THUMB_CELL = 3, THUMB_COLS = 5, THUMB_ROWS = 15;
const THUMB = [[176, 16, 26], [255, 59, 31], [255, 106, 43], [255, 154, 60], [255, 200, 87]];

const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// a pixel's colour: ice → fire by how hot its spot is (0..1), greyed out unless it's the loop
// you're on, and green on the videos screen like everything else
function tint(ice, fire, k, bright) {
  let c = mix3(ice, fire, k);
  if (!bright) {
    const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    c = mix3(c, [l, l, l], GREY);
  }
  if (theme.green > 0.002) c = mix3(c, greenFor(c), theme.green);
  return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
}

// draw text in the bitmap pixel font. heatAt(px, py, h) says how hot each pixel's spot is (0 ice ..
// 1 fire). Given a time, each pixel glints on its own clock the way the kinetic pixels do: ice
// glints slowly, fire flickers
function drawText(g, text, x, y, cell, bright, seed, heatAt, t = null) {
  const { pts } = textShape(text);
  const size = cell >= 3 ? cell - 1 : cell - 0.5;
  const alpha = bright ? 1 : DIM;
  g.globalAlpha = alpha;
  for (const [px, py] of pts) {
    const h = hash(px + seed, py), k = heatAt(px, py, h);
    const ci = (h * ICE.length) | 0;
    if (t !== null) {
      const ph = hash(px + seed, py + 7) * 2 * Math.PI;
      // popping between steps like the pixel labels, instead of fading too gently to see
      const fire = Math.round((0.8 + 0.2 * Math.sin(t * 6 + ph)) * 10) / 10;
      const ice = 0.88 + 0.12 * Math.sin(t * 1.7 + ph) >= 0.94 ? 1 : 0.85;
      g.globalAlpha = alpha * (k > 0.5 ? fire : ice);
    }
    g.fillStyle = tint(ICE[ci], FIRE[ci], k, bright);
    g.fillRect(x + px * cell, y + py * cell, size, size);
  }
  g.globalAlpha = 1;
}
const textW = (text, cell) => (text.length * 6 - 1) * cell;
const fits = (text, cell, room) => {
  const max = Math.max(1, Math.floor((room + cell) / (6 * cell)));
  return text.length <= max ? text : text.slice(0, Math.max(1, max - 1)) + '·';
};

export class LoopList {
  constructor(root, { onPick }) {
    this.root = root;
    this.onPick = onPick;
    this.items = [];
    this.current = -1; // the loop you're on (list index)
    this.active = -1; // keyboard highlight
    this.started = false; // scrolled to the current loop yet
    this.top = EDGE; // where row 0 sits inside the scroller
    this.rows = new Map(); // list index → row element, only for rows near the screen
    this.spare = [];

    const el = (tag, cls, parent) => { const e = document.createElement(tag); e.className = cls; parent.appendChild(e); return e; };
    this.scroll = el('div', 'loops-scroll', root);
    this.scroll.setAttribute('role', 'listbox');
    this.scroll.setAttribute('aria-label', 'All loops, newest first');
    this.scroll.tabIndex = 0;
    this.space = el('div', 'loops-space', this.scroll);
    this.rail = el('div', 'loops-rail', root);
    this.rail.setAttribute('aria-hidden', 'true');
    this.thumb = el('div', 'loops-thumb', this.rail);
    this.bubble = el('canvas', 'loops-bubble', root);

    let queued = false;
    this.scroll.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; this.render(); });
    }, { passive: true });
    this.scroll.addEventListener('click', (e) => {
      const row = e.target.closest('.loop-row');
      if (row) this.onPick(+row.dataset.i);
    });
    this.scroll.addEventListener('keydown', (e) => this.key(e));
    let resized = 0;
    addEventListener('resize', () => { cancelAnimationFrame(resized); resized = requestAnimationFrame(() => this.render(true)); });
    this.wireRail();
    // the names glint like every other pixel on the page: the rows on screen are redrawn 30 times a second
    this.idle = true;
    if (!reduceMotion) subscribe(this);
    // with no animation, play / pause still turns the list to fire / ice (after the blast has started)
    else document.addEventListener('brawny:playing', () => requestAnimationFrame(() => this.render(true)));
  }

  frame(dt, t) {
    // full speed while the blast goes through, so the fire sweeps over the list smoothly
    this.idle = blast.p >= 1;
    const st = this.scroll.scrollTop, h = this.scroll.clientHeight;
    for (const [i, row] of this.rows) {
      const y = this.top + i * ROW;
      if (row._name && y + ROW > st && y < st + h) this.paintName(row, t);
    }
  }

  // the name (and the mark beside the loop you're on), each pixel as hot as the blast has made its spot
  paintName(row, t) {
    const { text, x, y, cur, i, tw } = row._name, cv = row.firstChild, g = cv.getContext('2d');
    const box = blast.p < 1 ? cv.getBoundingClientRect() : null;
    const at = (lx, ly, h) => (box ? blast.heatAt(box.left + lx, box.top + ly, h) : blast.to);
    g.clearRect(x - 19, y - 1, tw + 20, 7 * TITLE + 2);
    drawText(g, text, x, y, TITLE, cur, i * 13, (px, py, h) => at(x + px * TITLE, y + py * TITLE, h), t);
    if (!cur) return;
    const my0 = ROW / 2 - 4;
    for (let my = 0; my < 3; my++) for (let mx = 0; mx < 3; mx++) {
      if ((mx === 0 || mx === 2) && (my === 0 || my === 2)) continue;
      const h = hash(mx, my + i), ci = (h * MARK.length) | 0;
      g.fillStyle = tint(MARK_ICE[ci], MARK[ci], at(x - 18 + mx * 3, my0 + my * 3, h), true);
      g.fillRect(x - 18 + mx * 3, my0 + my * 3, 2, 2);
    }
  }

  setItems(items) {
    this.items = items; // [{ title }], newest first
    this.render(true);
  }

  // the loop you're on: it burns, and the list keeps it in view
  setCurrent(i) {
    if (i === this.current) return;
    this.current = i;
    this.active = i;
    if (!this.started) { this.started = true; this.centre(i); }
    else this.reveal(i, true);
    this.render(true);
  }

  centre(i) {
    this.scroll.scrollTop = Math.max(0, this.top + i * ROW - (this.scroll.clientHeight - ROW) / 2);
  }

  // ---- rows: only the ones near the screen exist ----
  render(force = false) {
    const n = this.items.length, h = this.scroll.clientHeight;
    if (!h) return;
    // a short list sits in the middle; a long one scrolls, with room to clear the faded edges
    const content = n * ROW;
    this.long = content + EDGE * 2 > h + 1;
    this.root.classList.toggle('long', this.long);
    const top = this.long ? EDGE : Math.round((h - content) / 2);
    if (top !== this.top) { this.top = top; force = true; }
    this.space.style.height = `${this.long ? content + EDGE * 2 : h}px`;

    const st = this.scroll.scrollTop;
    const first = Math.max(0, Math.floor((st - this.top) / ROW) - BUFFER);
    const last = Math.min(n - 1, Math.ceil((st - this.top + h) / ROW) + BUFFER);
    for (const [i, row] of this.rows) {
      if (i < first || i > last) { this.rows.delete(i); row.remove(); this.spare.push(row); }
    }
    const width = this.scroll.clientWidth;
    for (let i = first; i <= last; i++) {
      let row = this.rows.get(i);
      if (!row) {
        row = this.spare.pop() || this.makeRow();
        row._key = '';
        this.rows.set(i, row);
        this.space.appendChild(row);
      }
      const key = `${i}|${i === this.current}|${i === this.active}|${width}|${this.top}|${this.items[i].title}`;
      if (force || row._key !== key) this.drawRow(row, i, width, key);
    }
    this.placeThumb();
  }

  makeRow() {
    const row = document.createElement('div');
    row.className = 'loop-row';
    row.setAttribute('role', 'option');
    row.appendChild(document.createElement('canvas'));
    return row;
  }

  drawRow(row, i, width, key) {
    row._key = key;
    const item = this.items[i], cur = i === this.current;
    row.dataset.i = i;
    row.id = `loop-row-${i}`;
    row.style.transform = `translateY(${this.top + i * ROW}px)`;
    row.classList.toggle('current', cur);
    row.classList.toggle('active', i === this.active);
    row.setAttribute('aria-selected', String(cur));
    row.setAttribute('aria-label', item.title);

    const cv = row.firstChild, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = width, h = ROW;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = `${w}px`;
    cv.style.height = `${h}px`;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    // the name, centred; the loop you're on is bright, with a small mark beside it
    const text = fits(item.title, TITLE, w - 60), tw = textW(text, TITLE);
    const x = Math.round((w - tw) / 2), y = Math.round((h - 7 * TITLE) / 2);
    row._name = { text, x, y, cur, i, tw };
    this.paintName(row, reduceMotion ? null : performance.now() / 1000);
  }

  // ---- keyboard ----
  key(e) {
    const n = this.items.length, page = Math.max(1, Math.floor(this.scroll.clientHeight / ROW) - 1);
    const moves = { ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page, Home: -n, End: n };
    if (e.key in moves) {
      e.preventDefault();
      e.stopPropagation();
      this.active = Math.max(0, Math.min(n - 1, (this.active < 0 ? this.current : this.active) + moves[e.key]));
      this.reveal(this.active);
      this.scroll.setAttribute('aria-activedescendant', `loop-row-${this.active}`);
      this.render();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      if (this.active >= 0) this.onPick(this.active);
    }
  }

  reveal(i, smooth = false) {
    const top = this.top + i * ROW, h = this.scroll.clientHeight, st = this.scroll.scrollTop;
    let to = null;
    if (top < st + EDGE) to = top - EDGE;
    else if (top + ROW > st + h - EDGE) to = top + ROW - h + EDGE;
    if (to !== null) this.scroll.scrollTo({ top: Math.max(0, to), behavior: smooth ? 'smooth' : 'auto' });
  }

  // ---- the rail: grab it and drag straight to anywhere in a long list ----
  railRange() {
    const railH = this.rail.clientHeight, thumbH = this.thumb.offsetHeight;
    return { thumbH, travel: Math.max(1, railH - thumbH), max: Math.max(1, this.scroll.scrollHeight - this.scroll.clientHeight) };
  }

  placeThumb() {
    if (!this.long) return;
    const { travel, max } = this.railRange();
    this.thumb.style.transform = `translateY(${(this.scroll.scrollTop / max) * travel}px)`;
  }

  // the thumb is drawn in pixels like everything else; it burns hotter while it's held
  drawThumb(hot) {
    let cv = this.thumb.firstChild;
    if (!cv) { cv = document.createElement('canvas'); this.thumb.appendChild(cv); }
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = THUMB_COLS * THUMB_CELL, h = THUMB_ROWS * THUMB_CELL;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = `${w}px`;
    cv.style.height = `${h}px`;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    for (let y = 0; y < THUMB_ROWS; y++) {
      for (let x = 0; x < THUMB_COLS; x++) {
        // round ends: the corner pixels stay dark
        const end = y === 0 || y === THUMB_ROWS - 1;
        if (end && (x === 0 || x === THUMB_COLS - 1)) continue;
        const up = 1 - y / (THUMB_ROWS - 1); // 1 at the top
        const v = Math.min(THUMB.length - 1, Math.max(0, Math.round(up * 2.2 + hash(x, y) * 1.6 + (hot ? 1.2 : 0))));
        const c = THUMB[v];
        g.globalAlpha = hot ? 1 : 0.88;
        g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        g.fillRect(x * THUMB_CELL, y * THUMB_CELL, THUMB_CELL - 1, THUMB_CELL - 1);
      }
    }
    g.globalAlpha = 1;
  }

  wireRail() {
    this.drawThumb(false);
    let dragging = false;
    const to = (e) => {
      const r = this.rail.getBoundingClientRect(), { thumbH, travel, max } = this.railRange();
      const f = Math.min(1, Math.max(0, (e.clientY - r.top - thumbH / 2) / travel));
      this.scroll.scrollTop = f * max;
      // where you'd land: the row in the middle of the list
      const mid = Math.min(this.items.length - 1, Math.max(0, Math.floor((f * max + this.scroll.clientHeight / 2 - this.top) / ROW)));
      this.showBubble(mid, r.top + thumbH / 2 + f * travel);
    };
    this.rail.addEventListener('pointerdown', (e) => {
      dragging = true;
      try { this.rail.setPointerCapture(e.pointerId); } catch {}
      this.rail.classList.add('drag');
      this.drawThumb(true);
      to(e);
    });
    this.rail.addEventListener('pointermove', (e) => { if (dragging) to(e); });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      this.rail.classList.remove('drag');
      this.drawThumb(false);
      this.hideBubble();
    };
    this.rail.addEventListener('pointerup', end);
    this.rail.addEventListener('pointercancel', end);
  }

  showBubble(i, y) {
    const item = this.items[i];
    if (!item) return;
    const cell = 3, text = fits(item.title, cell, 240), pw = textW(text, cell) + 28, ph = 8 * cell + 20;
    const cv = this.bubble, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const look = `${text}|${i === this.current}|${blast.to}`;
    if (cv._look !== look) {
      cv._look = look;
      cv.width = Math.round(pw * dpr);
      cv.height = Math.round(ph * dpr);
      cv.style.width = `${pw}px`;
      cv.style.height = `${ph}px`;
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, pw, ph);
      drawText(g, text, 14, 10, cell, i === this.current, i * 13, () => blast.to);
    }
    const rr = this.root.getBoundingClientRect();
    cv.style.transform = `translateY(${Math.round(y - rr.top - ph / 2)}px)`;
    cv.classList.add('show');
  }

  hideBubble() { this.bubble.classList.remove('show'); }
}
