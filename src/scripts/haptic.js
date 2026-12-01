// A small tap you feel on a phone: play / pause, the arrows, a swipe to the next title.
// Android vibrates; iPhones have no vibration API for web pages, so it does nothing there,
// and nothing on a computer either.

const can = typeof navigator !== 'undefined' && 'vibrate' in navigator
  && matchMedia('(pointer: coarse)').matches;

export function tap(ms = 10) {
  if (!can) return;
  try { navigator.vibrate(ms); } catch {}
}

// holding a finger down anywhere shouldn't pop the long-press menu (and its buzz)
if (can) {
  let touch = false;
  addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; }, { passive: true });
  addEventListener('contextmenu', (e) => { if (touch) e.preventDefault(); });
}
