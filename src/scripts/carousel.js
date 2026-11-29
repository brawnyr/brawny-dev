// Carousel: the row of kinetic pixel titles inside the player. The chosen title sits
// at the left, bright; the rest trail off to the right, dim. Drag / swipe / mouse wheel
// to move through them, tap a dim one to choose it, tap the chosen one to play / pause.
// Changing the list (loops ↔ videos) reuses the same pixels, so one word re-forms into
// the next instead of popping.

import { PixelText } from './pixeltext.js';

const KODE = '"Kode Mono Variable", monospace';

export class Carousel {
  constructor(root, { onPick, onTap }) {
    this.root = root;
    this.track = root.querySelector('.carousel-track');
    this.items = []; // { btn, pix }
    this.count = 0;
    this.index = 0;
    this.drag = 0; // live drag offset in px
    this.onPick = onPick;
    this.onTap = onTap;
    this.ro = 'ResizeObserver' in window ? new ResizeObserver(() => this.layout()) : null;

    // drag / swipe
    let down = null, dragged = false;
    root.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      down = { x: e.clientX, id: e.pointerId };
      dragged = false;
    });
    root.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x;
      if (!dragged && Math.abs(dx) > 6) {
        dragged = true;
        this.track.classList.add('dragging');
        try { root.setPointerCapture(e.pointerId); } catch {}
      }
      if (dragged) { this.drag = dx; this.layout(); }
    });
    const end = (e) => {
      if (!down) return;
      down = null;
      if (!dragged) return;
      this.justDragged = true;
      setTimeout(() => (this.justDragged = false), 0);
      this.track.classList.remove('dragging');
      const dx = this.drag;
      this.drag = 0;
      // land on whichever title is nearest the left edge; a quick flick moves at least one
      let i = this.nearest(this.left(this.index) - dx);
      if (i === this.index && Math.abs(dx) > 30) i += dx < 0 ? 1 : -1;
      i = Math.max(0, Math.min(this.count - 1, i));
      if (i !== this.index) this.onPick(i);
      else this.layout();
    };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);

    // mouse wheel / trackpad: one title per notch
    let acc = 0, last = 0;
    root.addEventListener('wheel', (e) => {
      e.preventDefault();
      const now = performance.now();
      if (now - last > 250) acc = 0;
      acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(acc) < 40 || now - last < 160) return;
      last = now;
      this.step(acc > 0 ? 1 : -1);
      acc = 0;
    }, { passive: false });
  }

  add() {
    const i = this.items.length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'carousel-item';
    const host = document.createElement('span');
    btn.appendChild(host);
    this.track.appendChild(btn);
    const pix = new PixelText(host, { cell: 1.5, glyph: 18, weight: 600, pad: 30, bleed: true, idleWarm: 0, family: KODE });
    btn.addEventListener('click', () => {
      if (this.justDragged || i >= this.count) return;
      if (i === this.index) this.onTap(i);
      else this.onPick(i);
    });
    this.ro?.observe(host);
    this.items.push({ btn, pix });
  }

  // new list of titles; extra pixel words scatter into the new ones
  setItems(titles, index = 0) {
    while (this.items.length < titles.length) this.add();
    this.count = titles.length;
    this.items.forEach((it, i) => {
      const t = titles[i] ?? '';
      it.pix.setText(t).then(() => this.layout());
      it.btn.classList.toggle('empty', i >= titles.length);
      it.btn.tabIndex = i < titles.length ? 0 : -1;
      it.btn.setAttribute('aria-hidden', String(i >= titles.length));
      if (i < titles.length) it.btn.setAttribute('aria-label', t);
    });
    this.show(index);
  }

  show(i) {
    this.index = Math.max(0, Math.min(Math.max(0, this.count - 1), i));
    this.items.forEach((it, k) => it.btn.setAttribute('aria-current', String(k === this.index && k < this.count)));
    this.layout();
  }

  step(d) {
    const i = Math.max(0, Math.min(this.count - 1, this.index + d));
    if (i !== this.index) this.onPick(i);
  }

  left(i) { return this.items[i]?.btn.offsetLeft ?? 0; }

  nearest(x) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < this.count; i++) {
      const d = Math.abs(this.left(i) - x);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  layout() {
    this.track.style.transform = `translateX(${-this.left(this.index) + this.drag}px)`;
    this.items.forEach((it, i) => {
      const d = i - this.index;
      // chosen = bright; ones after it fade out to the right; ones before it are gone
      it.btn.style.opacity = i >= this.count ? '1' : d === 0 ? '1' : d > 0 ? String(Math.max(0, 0.38 - (d - 1) * 0.1)) : '0';
    });
  }

  setHeat(i, on) {
    this.items.forEach((it, k) => (it.pix.heat = on && k === i ? 1 : 0));
  }
}
