// The title in the player: the current loop's name in chunky pixels. Tap it to play / pause.
// Loops change with the arrows, the arrow keys or the list from the orb; the title re-forms
// into the new name in place, the way the date does.

import { PixelText } from './pixeltext.js';

export class LoopTitle {
  constructor(button, { onTap }) {
    this.btn = button;
    this.text = '';
    this.pix = new PixelText(button.querySelector('span'), { cell: 4, glyph: 8, pad: 80, bleed: true, idleWarm: 0, ignite: 0.25, bitmap: true });
    button.addEventListener('click', () => { if (this.text) onTap(); });
  }

  show(text) {
    this.text = text || '';
    this.pix.setText(this.text);
    this.btn.disabled = !this.text;
    this.btn.setAttribute('aria-label', this.text ? `${this.text}: play or pause` : '');
  }

  heat(on) { this.pix.heat = on ? 1 : 0; }
}
