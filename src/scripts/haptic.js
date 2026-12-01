// A small tap you feel on a phone: play / pause and the arrows.
// Android vibrates; iPhones have no vibration API for web pages, so it does nothing there,
// and nothing on a computer either.

const can = typeof navigator !== 'undefined' && 'vibrate' in navigator
  && matchMedia('(pointer: coarse)').matches;

export function tap(ms = 10) {
  if (!can) return;
  try { navigator.vibrate(ms); } catch {}
}

// holding a finger down anywhere shouldn't select text, start a drag or pop the long-press
// menu: phones buzz and draw blue selection handles when they do. Only the player's own
// buttons give a tap.
let touch = false;
addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; }, { capture: true, passive: true });
for (const type of ['contextmenu', 'selectstart', 'dragstart']) {
  addEventListener(type, (e) => { if (touch) e.preventDefault(); }, { capture: true });
}
