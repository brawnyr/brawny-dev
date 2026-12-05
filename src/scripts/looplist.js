// Every loop in the middle of the screen, newest at the top (the first one ever at the
// bottom). Scroll it and tap one to select it (play starts it). Built for a long list:
// - only the rows on screen exist, so 500 loops scroll as smoothly as 5
// - the rail on the right drags straight to anywhere, with a bubble saying where you'll land
// - it starts on the loop you're on, and follows when the arrows change it
// - a short list sits centred; the top and bottom edges fade into the jungle
// From the keyboard (once it has focus): up / down, page up / down, home / end, enter to select.

import { textShape } from './pixelfont.js';
import { PixelText } from './pixeltext.js';

const ROW = 56; // px per row: an easy target for a thumb
const BUFFER = 6; // rows kept drawn above and below the visible ones
const TITLE = 3; // pixel cell size for the names
const EDGE = 40; // px of fade at the top and bottom (rows can scroll out of it)

// the same palettes as the kinetic pixels: the loop you're on burns, the rest are ice
const FIRE = [[255, 59, 31], [255, 106, 43], [255, 154, 60], [255, 200, 87]];
const ICE = [[120, 200, 255], [88, 168, 255], [176, 228, 255], [64, 140, 240]];
const MARK = [[255, 200, 87], [255, 154, 60], [255, 106, 43]];
// the rail's thumb: a pill of fire pixels, hotter at the top
const THUMB_CELL = 3, THUMB_COLS = 5, THUMB_ROWS = 15;
const THUMB = [[176, 16, 26], [255, 59, 31], [255, 106, 43], [255, 154, 60], [255, 200, 87]];

const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// draw text in the bitmap pixel font
function drawText(g, text, x, y, cell, palette, alpha, seed) {
  const { pts } = textShape(text);
  const size = cell >= 3 ? cell - 1 : cell - 0.5;
  g.globalAlpha = alpha;
  for (const [px, py] of pts) {
    const c = palette[(hash(px + seed, py) * palette.length) | 0];
    g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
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
    this.playing = false; // the loop you're on is playing: its name moves (still fire while it's only selected)
    this.live = null; // while it plays, its name as kinetic pixels: { row, i, host, pix }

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

  setPlaying(on) {
    if (on === this.playing) return;
    this.playing = on;
    this.render(true);
  }

  // where a row's name sits (centred) and what fits of it
  nameAt(i, w) {
    const text = fits(this.items[i].title, TITLE, w - 60), tw = textW(text, TITLE);
    return { text, x: Math.round((w - tw) / 2), y: Math.round((ROW - 7 * TITLE) / 2) };
  }

  // while the loop you're on plays, its name is kinetic pixels that dance exactly like "uploaded ..." under the
  // scrubber (the same engine, settings and heat); paused, it goes back to the still fire drawn on the row
  syncLive() {
    const row = this.playing ? this.rows.get(this.current) : null;
    const l = this.live;
    if (l && l.row === row && l.i === this.current) return;
    if (l) {
      l.pix.destroy();
      l.host.remove();
      this.live = null;
      if (l.row.isConnected && this.rows.get(l.i) === l.row) this.paintRow(l.row, l.i);
    }
    if (!row) return;
    const { text, x, y } = this.nameAt(this.current, row._w);
    const host = document.createElement('span');
    Object.assign(host.style, { position: 'absolute', left: `${x}px`, top: `${y}px`, pointerEvents: 'none' });
    row.appendChild(host);
    const pix = new PixelText(host, { cell: TITLE, glyph: 8, pad: 24, idleWarm: 0, ignite: 0.25, bitmap: true, steady: true });
    pix.heat = 0.5;
    pix.warm = 1; // it was already burning: no ice sweep
    pix.setText(text).then(() => pix.parts.forEach((p) => { p.x = p.hx; p.y = p.hy; })); // formed where it was
    this.live = { row, i: this.current, host, pix };
    this.paintRow(row, this.current);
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
      const key = `${i}|${i === this.current}|${i === this.active}|${width}|${this.top}|${this.items[i].title}|${this.playing}`;
      if (force || row._key !== key) this.drawRow(row, i, width, key);
    }
    this.syncLive();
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
    cv.width = Math.round(width * dpr);
    cv.height = Math.round(ROW * dpr);
    cv.style.width = `${width}px`;
    cv.style.height = `${ROW}px`;
    row._w = width;
    this.paintRow(row, i);
  }

  paintRow(row, i) {
    const cur = i === this.current;
    const cv = row.firstChild, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = row._w, h = ROW;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    // the name, centred; the loop you're on burns, with a small fire mark beside it (while it plays the name is
    // the kinetic pixels on top instead, see syncLive)
    const { text, x } = this.nameAt(i, w), y = Math.round((h - 7 * TITLE) / 2);
    const live = this.live && this.live.row === row && this.live.i === i;
    if (!live) drawText(g, text, x, y, TITLE, cur ? FIRE : ICE, cur ? 1 : 0.85, i * 13);
    if (cur) {
      for (let my = 0; my < 3; my++) for (let mx = 0; mx < 3; mx++) {
        if ((mx === 0 || mx === 2) && (my === 0 || my === 2)) continue;
        const c = MARK[(hash(mx, my + i) * MARK.length) | 0];
        g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        g.fillRect(x - 18 + mx * 3, h / 2 - 4 + my * 3, 2, 2);
      }
    }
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
    if (cv._text !== text) {
      cv._text = text;
      cv.width = Math.round(pw * dpr);
      cv.height = Math.round(ph * dpr);
      cv.style.width = `${pw}px`;
      cv.style.height = `${ph}px`;
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawText(g, text, 14, 10, cell, i === this.current ? FIRE : ICE, 1, i * 13);
    }
    const rr = this.root.getBoundingClientRect();
    cv.style.transform = `translateY(${Math.round(y - rr.top - ph / 2)}px)`;
    cv.classList.add('show');
  }

  hideBubble() { this.bubble.classList.remove('show'); }
}
