// Swiper: the one title in the player (the current loop). Swipe / drag it
// left or right to move through them, newest first: the word changes in place, its
// pixels re-forming into the next title the way the date does. Mouse wheel and the
// arrow keys work too. Tap it to play / pause.
//
// Nothing says "swipe": now and then the word's pixels stretch and peel toward the
// side where there's another title, then snap back. Once someone has swiped, that
// hint stops for good on that device.

import { PixelText } from './pixeltext.js';
import { tap } from './haptic.js';

const SWIPED = 'brawny.swiped';
const COMMIT = 28; // px of (damped) drag that counts as a swipe

export class Swiper {
  constructor(root, { onPick, onTap }) {
    this.root = root;
    this.btn = root.querySelector('.pick-title');
    this.host = this.btn.querySelector('span');
    // big pad: swiped / tugged pixels travel far, and must never hit the canvas edge
    // the bitmap pixel font at the recorder's big size: chunky pixels read better than fine ones
    this.title = new PixelText(this.host, { cell: 4, glyph: 8, pad: 170, bleed: true, idleWarm: 0, ignite: 0.25, bitmap: true });
    this.titles = [];
    this.index = 0;
    this.onPick = onPick;
    this.onTap = onTap;
    this.swiped = (() => { try { return !!localStorage.getItem(SWIPED); } catch { return false; } })();
    this.busyUntil = 0;

    // ---- drag / swipe ----
    let down = null, dragged = false, dx = 0;
    const place = (x, animate) => {
      this.host.style.transition = animate ? 'transform 0.35s cubic-bezier(0.3, 1.4, 0.5, 1)' : 'none';
      this.host.style.transform = x ? `translateX(${x}px)` : '';
    };
    this.btn.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      down = { x: e.clientX, y: e.clientY, id: e.pointerId };
      dragged = false;
      dx = 0;
    });
    window.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      const mx = e.clientX - down.x;
      if (!dragged && Math.abs(mx) > 6 && Math.abs(mx) > Math.abs(e.clientY - down.y)) {
        dragged = true;
        try { this.btn.setPointerCapture(e.pointerId); } catch {}
      }
      if (!dragged) return;
      // follows the finger; resists if there's nothing further that way
      dx = this.can(mx < 0 ? 1 : -1) ? mx * 0.75 : mx * 0.22;
      place(dx, false);
    });
    const end = (e) => {
      if (!down) return;
      // a quick flick can arrive with no moves in between: judge it by where it let go
      if (!dragged && e?.type === 'pointerup') {
        const mx = e.clientX - down.x;
        if (Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(e.clientY - down.y)) {
          dragged = true;
          dx = this.can(mx < 0 ? 1 : -1) ? mx * 0.75 : 0;
        }
      }
      down = null;
      if (!dragged) return;
      this.justDragged = true;
      setTimeout(() => (this.justDragged = false), 0);
      const step = dx < 0 ? 1 : -1;
      if (Math.abs(dx) > COMMIT && this.can(step)) {
        place(0, true); // slide back while the word re-forms
        this.go(step);
      } else {
        place(0, true); // spring back
      }
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    this.btn.addEventListener('click', () => { if (!this.justDragged && this.titles.length) this.onTap(this.index); });

    // mouse wheel / trackpad: one title per notch
    let acc = 0, last = 0;
    this.btn.addEventListener('wheel', (e) => {
      e.preventDefault();
      const now = performance.now();
      if (now - last > 250) acc = 0;
      acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(acc) < 40 || now - last < 220) return;
      last = now;
      this.step(acc > 0 ? 1 : -1);
      acc = 0;
    }, { passive: false });

    this.hint(1600);
  }

  // titles run newest first, left to right: step +1 = older (data index - 1)
  can(step) { return this.titles.length > 1 && this.index - step >= 0 && this.index - step < this.titles.length; }

  step(step) { if (this.can(step)) this.go(step); }

  go(step) {
    this.index -= step;
    tap(8); // a light tick for each title a swipe lands on
    this.title.setText(this.titles[this.index]);
    this.label();
    this.busyUntil = performance.now() + 2500;
    if (!this.swiped) {
      this.swiped = true;
      try { localStorage.setItem(SWIPED, '1'); } catch {}
    }
    this.onPick(this.index);
  }

  setItems(titles, index) {
    this.titles = titles;
    this.show(index);
    this.hint(1400);
  }

  show(index) {
    this.index = Math.max(0, Math.min(this.titles.length - 1, index));
    this.title.setText(this.titles[this.index] ?? '');
    this.label();
  }

  label() {
    const t = this.titles[this.index] ?? '';
    this.btn.disabled = !t;
    this.btn.setAttribute('aria-label', t);
    this.btn.setAttribute('aria-roledescription', 'swipe left or right for more');
  }

  // the pixel tug toward wherever there's another title
  hint(delay) {
    clearTimeout(this.hintTimer);
    if (this.swiped) return;
    this.hintTimer = setTimeout(() => {
      const r = this.can(1), l = this.can(-1);
      if ((r || l) && !document.hidden && performance.now() > this.busyUntil) {
        if (r) this.title.tug(1);
        if (l) this.title.tug(-1, r ? 0.7 : 1);
      }
      this.hint(4200 + Math.random() * 2600);
    }, delay);
  }

  heat(on) { this.title.heat = on ? 1 : 0; }
}
