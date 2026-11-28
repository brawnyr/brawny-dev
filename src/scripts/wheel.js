// The loop wheel: titles sit around a 3D drum just above the player. Spin it with the
// mouse wheel / trackpad (anywhere on the page), drag or swipe it, or use the arrow
// keys; it snaps to the nearest title. Tap a side title to bring it to the front;
// tap the front title to play / pause it. Follows the player when the track changes.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function startWheel(root) {
  const items = [...root.querySelectorAll('.wheel-item')];
  if (!items.length) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const last = items.length - 1;
  const STEP = 0.5; // radians between titles on the drum

  let pos = 0, target = 0, snapTimer = 0;
  const radius = () => Math.min(420, root.clientWidth * 0.55);
  const spacing = () => radius() * Math.sin(STEP); // px between neighbours at the front

  // a little give past either end, then it springs back
  const soft = (v) => (v < 0 ? v * 0.25 : v > last ? last + (v - last) * 0.25 : v);
  const settle = (delay = 140) => {
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => { target = clamp(Math.round(target), 0, last); }, delay);
  };
  const nudge = (d) => { target = soft(clamp(target + d, -0.6, last + 0.6)); settle(); };
  const goTo = (i) => { clearTimeout(snapTimer); target = clamp(i, 0, last); };

  // mouse wheel / trackpad: one notch ≈ one title
  window.addEventListener('wheel', (e) => {
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    nudge(d / (e.deltaMode === 1 ? 3 : 110));
  }, { passive: false });

  // drag / swipe
  let drag = null, dragged = false;
  root.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, from: target, id: e.pointerId };
    dragged = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) dragged = true;
    if (dragged) { clearTimeout(snapTimer); target = soft(drag.from - dx / spacing()); }
  });
  window.addEventListener('pointerup', () => { if (drag) { drag = null; settle(0); } });

  // clicks: a drag isn't a click; a side title comes to the front instead of playing
  root.addEventListener('click', (e) => {
    const li = e.target.closest('.wheel-item');
    if (!li) return;
    const i = items.indexOf(li);
    if (dragged || i !== Math.round(target)) {
      e.stopPropagation();
      e.preventDefault();
      if (!dragged) goTo(i);
    }
    dragged = false;
  }, true);

  window.addEventListener('keydown', (e) => {
    if (/input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') goTo(Math.round(target) - 1);
    if (e.key === 'ArrowRight') goTo(Math.round(target) + 1);
  });

  // follow the player (next / prev / resume)
  document.addEventListener('brawny:select', (e) => {
    const i = items.findIndex((li) => li.querySelector(`[data-track-id="${e.detail.id}"]`));
    if (i >= 0) goTo(i);
  });

  // keep the wheel itself on whole pixels (CSS centering can land on .5px and blur it)
  function place() {
    const w = Math.round(Math.min(760, window.innerWidth * 0.94));
    root.style.width = `${w}px`;
    root.style.left = `${Math.round((window.innerWidth - w) / 2)}px`;
  }
  place();
  window.addEventListener('resize', place);

  let lastT = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    pos = reduce ? target : pos + (target - pos) * (1 - Math.exp(-dt / 0.11));
    if (Math.abs(target - pos) < 0.002) pos = target;
    const R = radius();
    const cx = Math.round(root.clientWidth / 2), cy = Math.round(root.clientHeight / 2);
    items.forEach((li, i) => {
      const d = i - pos;
      const ad = Math.abs(d);
      if (ad > 2.4) { li.style.visibility = 'hidden'; return; }
      li.style.visibility = '';
      // top-left corner that centers the title, on whole pixels
      const ox = cx - Math.round(li.offsetWidth / 2), oy = cy - Math.round(li.offsetHeight / 2);
      if (ad === 0) {
        // settled at the front: a plain flat placement, no 3D resampling = crisp pixels
        li.style.transform = `translate(${ox}px, ${oy}px)`;
      } else {
        const a = d * STEP;
        const x = Math.sin(a) * R, z = (Math.cos(a) - 1) * R;
        li.style.transform = `translate(${ox}px, ${oy}px) translate3d(${x.toFixed(1)}px, 0, ${z.toFixed(1)}px) rotateY(${(-a).toFixed(3)}rad)`;
      }
      li.style.opacity = clamp(1 - ad * 0.42, 0, 1).toFixed(3);
      li.style.zIndex = String(100 - Math.round(ad * 10));
      li.classList.toggle('front', ad < 0.5);
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
