// One shared animation loop for every small canvas on the page.
const subs = new Set();
let raf = 0, last = 0;

function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  const t = now / 1000;
  for (const s of subs) s.frame(dt, t);
  raf = requestAnimationFrame(loop);
}

export function subscribe(s) {
  subs.add(s);
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
}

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
