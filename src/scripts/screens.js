// Screens: a pixel nav at the very top ( ‹ loops › ) slides the page sideways between
// screens. Arrow keys and horizontal swipes work too. Switching fires `brawny:screen`,
// which turns every pixel green on the video screen. Video titles open a YouTube embed
// (privacy-enhanced youtube-nocookie) and ask the music to pause.

import { PixelText, ICONS } from './pixeltext.js';

const KODE = '"Kode Mono Variable", monospace';

export function startScreens(nav, root) {
  const screens = JSON.parse(nav.dataset.screens);
  const n = screens.length;
  const track = root.querySelector('.screens-track');
  const sections = [...root.querySelectorAll('.screen')];

  const label = new PixelText(nav.querySelector('.nav-label'), {
    cell: 1.5, glyph: 22, weight: 600, pad: 40, idleWarm: 0, family: KODE, tight: true,
  });
  const prevIcon = new PixelText(nav.querySelector('.nav-prev .icon'), { cell: 1.5, glyph: 11, pad: 14, repel: 0.6, embers: 0.4, idleWarm: 0 });
  const nextIcon = new PixelText(nav.querySelector('.nav-next .icon'), { cell: 1.5, glyph: 11, pad: 14, repel: 0.6, embers: 0.4, idleWarm: 0 });
  prevIcon.setShape('left', ICONS.left(), 10, 11);
  nextIcon.setShape('right', ICONS.right(), 10, 11);

  // ---- videos ----
  const frame = root.querySelector('.video-frame');
  const videoButtons = [...root.querySelectorAll('.video-item')];
  for (const b of videoButtons) {
    const host = b.querySelector('[data-pix]');
    new PixelText(host, { cell: 1.5, glyph: 34, weight: 600, pad: 56, idleWarm: 0, family: KODE, tight: true })
      .setText(host.dataset.pix);
    b.addEventListener('click', () => openVideo(b));
  }
  function openVideo(b) {
    const id = b.dataset.video;
    videoButtons.forEach((v) => v.setAttribute('aria-current', String(v === b)));
    document.dispatchEvent(new CustomEvent('brawny:pause'));
    frame.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1`;
    iframe.title = b.getAttribute('aria-label') || 'video';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    frame.appendChild(iframe);
    frame.hidden = false;
    frame.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function closeVideo() {
    frame.innerHTML = '';
    frame.hidden = true;
    videoButtons.forEach((v) => v.setAttribute('aria-current', 'false'));
  }

  // ---- switching ----
  let cur = -1;
  function show(i) {
    const next = ((i % n) + n) % n;
    if (next === cur) return;
    if (cur >= 0 && screens[cur].key === 'videos') closeVideo(); // don't leave a video playing off screen
    cur = next;
    const key = screens[cur].key;
    label.setText(screens[cur].label);
    track.style.transform = `translateX(${-cur * 100}%)`;
    sections.forEach((s, k) => {
      s.toggleAttribute('inert', k !== cur);
      s.setAttribute('aria-hidden', String(k !== cur));
    });
    history.replaceState(null, '', cur === 0 ? location.pathname : `#${key}`);
    document.dispatchEvent(new CustomEvent('brawny:screen', { detail: { screen: key } }));
  }

  nav.querySelector('.nav-prev').addEventListener('click', () => show(cur - 1));
  nav.querySelector('.nav-next').addEventListener('click', () => show(cur + 1));
  window.addEventListener('keydown', (e) => {
    if (/input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') show(cur - 1);
    if (e.key === 'ArrowRight') show(cur + 1);
  });

  // horizontal swipe on touch screens
  let sw = null;
  root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') sw = { x: e.clientX, y: e.clientY }; });
  root.addEventListener('pointerup', (e) => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    sw = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) show(cur + (dx < 0 ? 1 : -1));
  });

  // start on the screen named in the link (brawny.dev/#videos), else the first
  const start = screens.findIndex((s) => `#${s.key}` === location.hash);
  track.style.transition = 'none';
  show(start > 0 ? start : 0);
  requestAnimationFrame(() => requestAnimationFrame(() => (track.style.transition = '')));
}
