// Mode selector in the player, just left of volume and time ( ‹ loops › ), in neutral
// rainbow pixels that don't follow the fire / ice / green mode. Switching fires `brawny:screen`:
// the player swaps its carousel to that list, and every pixel turns green on videos.
// Videos play as a privacy-enhanced YouTube embed in the middle of the page.

import { PixelText, ICONS } from './pixeltext.js';

const KODE = '"Kode Mono Variable", monospace';

export function startModes(el, frame) {
  const modes = JSON.parse(el.dataset.modes);
  const n = modes.length;

  const label = new PixelText(el.querySelector('.mode-label'), {
    cell: 1.5, glyph: 12, weight: 600, pad: 26, family: KODE, rainbow: true,
  });
  const prevIcon = new PixelText(el.querySelector('.mode-prev .icon'), { cell: 1.5, glyph: 11, pad: 14, repel: 0.6, embers: 0.4, rainbow: true });
  const nextIcon = new PixelText(el.querySelector('.mode-next .icon'), { cell: 1.5, glyph: 11, pad: 14, repel: 0.6, embers: 0.4, rainbow: true });
  prevIcon.setShape('left', ICONS.left(), 10, 11);
  nextIcon.setShape('right', ICONS.right(), 10, 11);

  // ---- video embed ----
  function openVideo({ youtube, title }) {
    document.dispatchEvent(new CustomEvent('brawny:pause'));
    frame.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtube)}?autoplay=1&rel=0&modestbranding=1`;
    iframe.title = title || 'video';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    frame.appendChild(iframe);
    frame.hidden = false;
  }
  function closeVideo() {
    frame.innerHTML = '';
    frame.hidden = true;
  }
  document.addEventListener('brawny:open-video', (e) => openVideo(e.detail));

  // ---- switching ----
  let cur = -1;
  function show(i) {
    const next = ((i % n) + n) % n;
    if (next === cur) return;
    if (cur >= 0 && modes[cur].key === 'videos') closeVideo(); // don't leave a video playing
    cur = next;
    const key = modes[cur].key;
    label.setText(modes[cur].label);
    el.setAttribute('aria-label', `showing ${key}`);
    history.replaceState(null, '', cur === 0 ? location.pathname : `#${key}`);
    document.dispatchEvent(new CustomEvent('brawny:screen', { detail: { screen: key } }));
  }

  el.querySelector('.mode-prev').addEventListener('click', () => show(cur - 1));
  el.querySelector('.mode-next').addEventListener('click', () => show(cur + 1));

  // start on the mode named in the link (brawny.dev/#videos), else the first
  const start = modes.findIndex((m) => `#${m.key}` === location.hash);
  show(start > 0 ? start : 0);
}
