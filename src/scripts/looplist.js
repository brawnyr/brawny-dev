// Every loop in one vertical list, newest first, opened from the orb. Built for a long list:
// - only the rows on screen exist, so 500 loops scroll as smoothly as 5
// - the rail on the right drags straight to anywhere, with a bubble saying where you'll land
// - it opens on the loop you're on
// Tap a row to play it. Tap the orb again, tap outside the list or press Esc to close.
// From the keyboard: up / down, page up / down, home / end, enter to play.

import { textShape } from './pixelfont.js';

const ROW = 60; // px per row: an easy target for a thumb
const BUFFER = 6; // rows kept drawn above and below the visible ones
const TITLE = 3, DATE = 2; // pixel cell sizes for the title and the date

// the same palettes as the kinetic pixels: the loop you're on burns, the rest are ice
const FIRE = [[255, 59, 31], [255, 106, 43], [255, 154, 60], [255, 200, 87]];
const ICE = [[120, 200, 255], [88, 168, 255], [176, 228, 255], [64, 140, 240]];
const BONE = [[185, 171, 142], [160, 148, 122], [205, 192, 164]];
const MARK = [[255, 200, 87], [255, 154, 60], [255, 106, 43]];
// the rail's thumb: a pill of fire pixels, hotter at the top
const THUMB_CELL = 3, THUMB_COLS = 5, THUMB_ROWS = 15;
const THUMB = [[176, 16, 26], [255, 59, 31], [255, 106, 43], [255, 154, 60], [255, 200, 87]];

const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// draw text in the bitmap pixel font; returns its width in px
function drawText(g, text, x, y, cell, palette, alpha, seed) {
  const { pts, cols } = textShape(text);
  const size = cell >= 3 ? cell - 1 : cell - 0.5;
  g.globalAlpha = alpha;
  for (const [px, py] of pts) {
    const c = palette[(hash(px + seed, py) * palette.length) | 0];
    g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
    g.fillRect(x + px * cell, y + py * cell, size, size);
  }
  g.globalAlpha = 1;
  return cols * cell;
}
const fits = (text, cell, room) => {
  const max = Math.max(1, Math.floor((room + cell) / (6 * cell)));
  return text.length <= max ? text : text.slice(0, Math.max(1, max - 1)) + '·';
};

export class LoopList {
  constructor({ onPick, onClose }) {
    this.onPick = onPick;
    this.onClose = onClose;
    this.items = [];
    this.current = -1; // the loop you're on (list index)
    this.active = -1; // keyboard highlight
    this.isOpen = false;
    this.rows = new Map(); // list index → row element, only for rows near the screen
    this.spare = [];

    const el = (tag, cls, parent) => { const e = document.createElement(tag); e.className = cls; parent?.appendChild(e); return e; };
    this.root = el('div', 'loops');
    this.root.hidden = true;
    this.panel = el('div', 'loops-panel', this.root);
    this.scroll = el('div', 'loops-scroll', this.panel);
    this.scroll.setAttribute('role', 'listbox');
    this.scroll.setAttribute('aria-label', 'All loops, newest first');
    this.scroll.tabIndex = 0;
    this.space = el('div', 'loops-space', this.scroll);
    this.rail = el('div', 'loops-rail', this.panel);
    this.rail.setAttribute('aria-hidden', 'true');
    this.thumb = el('div', 'loops-thumb', this.rail);
    this.bubble = el('canvas', 'loops-bubble', this.panel);
    document.body.appendChild(this.root);

    let queued = false;
    this.scroll.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; this.render(); });
    }, { passive: true });
    // a tap outside the list closes it
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.onClose(); });
    this.scroll.addEventListener('click', (e) => {
      const row = e.target.closest('.loop-row');
      if (row) this.onPick(+row.dataset.i);
    });
    this.scroll.addEventListener('keydown', (e) => this.key(e));
    addEventListener('resize', () => { if (this.isOpen) this.render(true); });
    this.wireRail();
  }

  setItems(items) {
    this.items = items; // [{ title, date }], newest first
    this.space.style.height = `${items.length * ROW}px`;
    // the panel is as tall as its loops, up to the room there is
    this.panel.style.height = `${items.length * ROW + 2}px`;
    if (this.isOpen) this.render(true);
  }

  setCurrent(i) {
    if (i === this.current) return;
    this.current = i;
    if (this.isOpen) this.render(true);
  }

  open() {
    this.isOpen = true;
    this.root.hidden = false;
    this.active = this.current;
    // open on the loop you're on, in the middle of the list
    const h = this.scroll.clientHeight;
    this.scroll.scrollTop = Math.max(0, this.current * ROW - (h - ROW) / 2);
    this.render(true);
    void this.root.offsetWidth; // lay it out closed first, so the open state animates in
    this.root.classList.add('open');
    this.scroll.focus({ preventScroll: true });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('open');
    this.hideBubble();
    setTimeout(() => { if (!this.isOpen) this.root.hidden = true; }, 180);
  }

  // ---- rows: only the ones near the screen exist ----
  render(force = false) {
    if (!this.isOpen) return;
    // the rail (and the room for it) only when the list is longer than the panel
    this.long = this.items.length * ROW > this.panel.clientHeight + 1;
    this.panel.classList.toggle('long', this.long);
    const n = this.items.length, h = this.scroll.clientHeight, top = this.scroll.scrollTop;
    const first = Math.max(0, Math.floor(top / ROW) - BUFFER);
    const last = Math.min(n - 1, Math.ceil((top + h) / ROW) + BUFFER);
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
      const key = `${i}|${i === this.current}|${i === this.active}|${width}|${this.items[i].title}`;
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
    row.style.transform = `translateY(${i * ROW}px)`;
    row.classList.toggle('current', cur);
    row.classList.toggle('active', i === this.active);
    row.setAttribute('aria-selected', String(cur));
    row.setAttribute('aria-label', item.date ? `${item.title}, ${item.date}` : item.title);

    const cv = row.firstChild, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = width, h = ROW;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = `${w}px`;
    cv.style.height = `${h}px`;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const left = 34, right = w - 18;
    // the loop you're on: a small orb-coloured mark beside it
    if (cur) {
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
        if ((x === 0 || x === 2) && (y === 0 || y === 2)) continue;
        const c = MARK[(hash(x, y + i) * MARK.length) | 0];
        g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        g.fillRect(14 + x * 3, 15 + y * 3, 2, 2);
      }
    }
    // the title, and the date it went up under it (side by side, the chunky letters run out
    // of room on a phone, same as in the player)
    const titleY = 7, dateY = titleY + 8 * TITLE + 5;
    drawText(g, fits(item.title, TITLE, right - left), left, titleY, TITLE, cur ? FIRE : ICE, cur ? 1 : 0.88, i * 13);
    if (item.date) drawText(g, fits(item.date, DATE, right - left), left, dateY, DATE, BONE, cur ? 0.85 : 0.55, i * 7);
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
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.onClose();
    }
  }

  reveal(i) {
    const top = i * ROW, h = this.scroll.clientHeight, st = this.scroll.scrollTop;
    if (top < st) this.scroll.scrollTop = top;
    else if (top + ROW > st + h) this.scroll.scrollTop = top + ROW - h;
  }

  // ---- the rail: grab it and drag straight to anywhere in the list ----
  railRange() {
    const railH = this.rail.clientHeight, thumbH = this.thumb.offsetHeight;
    return { railH, thumbH, travel: Math.max(1, railH - thumbH), max: Math.max(1, this.scroll.scrollHeight - this.scroll.clientHeight) };
  }

  placeThumb() {
    this.rail.classList.toggle('show', this.long);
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
      const mid = Math.min(this.items.length - 1, Math.max(0, Math.floor((f * max + this.scroll.clientHeight / 2) / ROW)));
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
    const cell = 3, text = fits(item.title, cell, 260), pw = (text.length * 6 - 1) * cell + 28, ph = 8 * cell + 20;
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
    const pr = this.panel.getBoundingClientRect();
    cv.style.transform = `translateY(${Math.round(y - pr.top - ph / 2)}px)`;
    cv.classList.add('show');
  }

  hideBubble() { this.bubble.classList.remove('show'); }
}
