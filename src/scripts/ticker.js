// One shared animation loop for every small canvas on the page.
// It runs at most about 60 times a second, the rate the pixels were made for: everything moves by
// elapsed time, so on a 120-165 Hz screen they look the same, minus 2-3x the work. A subscriber that
// sets `idle` (all its pixels at rest: nothing moving, fading or warming up) is redrawn 30 times a
// second; all that's left moving then is the slow flicker, about once a second, so it doesn't show.
export const MIN_GAP = 1000 / 60 - 4; // ms; a little under 60 fps so a 60 Hz screen never skips a frame
const IDLE = 1 / 30;
const subs = new Set();
let raf = 0, lastRun = 0;

function loop(now) {
  raf = requestAnimationFrame(loop);
  if (now - lastRun < MIN_GAP) return;
  lastRun = now;
  const t = now / 1000;
  for (const s of subs) {
    const last = s._t || t - 0.016;
    if (s.idle && t - last < IDLE) continue;
    s._t = t;
    s.frame(Math.min(0.05, Math.max(0.001, t - last)), t);
  }
}

export function subscribe(s) {
  subs.add(s);
  s._t = performance.now() / 1000;
  if (!raf) raf = requestAnimationFrame(loop);
}

export function unsubscribe(s) { subs.delete(s); }

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Size a canvas to its CSS box at device pixel ratio. Returns the context scaled to CSS px.
export function fit(canvas, ctx) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h };
}
