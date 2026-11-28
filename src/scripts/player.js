// The player bar. Built so the site works like a music app:
// big buttons, keeps playing through the whole library, picks up where you left off,
// and hooks into the Media Session API so lock-screen, Bluetooth and car controls
// (play / pause / next / previous / seek) and the car display's track info all work.

const STORE = 'brawny.player';
const fmt = (s) => {
  if (!isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

export function startPlayer(root) {
  const tracks = JSON.parse(root.dataset.tracks || '[]');
  const $ = (sel) => root.querySelector(sel);
  const btnPlay = $('.play'), btnPrev = $('.prev'), btnNext = $('.next');
  const title = $('.now-title'), sub = $('.now-sub');
  const bar = $('.bar'), fill = $('.bar-fill'), time = $('.time');
  const listButtons = [...document.querySelectorAll('[data-track-index]')];

  if (!tracks.length) {
    [btnPlay, btnPrev, btnNext].forEach((b) => (b.disabled = true));
    title.textContent = 'Nothing on the deck yet';
    sub.textContent = 'first tracks are still growing';
    time.textContent = '';
    return;
  }

  const audio = new Audio();
  audio.preload = 'metadata';
  let idx = 0;

  const saved = (() => {
    try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { return null; }
  })();
  if (saved) {
    const i = tracks.findIndex((t) => t.id === saved.id);
    if (i >= 0) idx = i;
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ id: tracks[idx].id, t: audio.currentTime }));
    } catch {}
  }

  function load(i, autoplay, startAt = 0) {
    idx = (i + tracks.length) % tracks.length;
    const tr = tracks[idx];
    audio.src = tr.src;
    if (startAt) audio.addEventListener('loadedmetadata', () => (audio.currentTime = startAt), { once: true });
    title.textContent = tr.title;
    sub.textContent = [tr.artist || 'Brawny', tr.album].filter(Boolean).join(' · ');
    listButtons.forEach((b) => b.setAttribute('aria-current', String(+b.dataset.trackIndex === idx)));
    setMeta(tr);
    if (autoplay) audio.play().catch(() => {});
    save();
  }

  function setMeta(tr) {
    if (!('mediaSession' in navigator)) return;
    const art = tr.cover || '/favicon.svg';
    navigator.mediaSession.metadata = new MediaMetadata({
      title: tr.title,
      artist: tr.artist || 'Brawny',
      album: tr.album || 'brawny.dev',
      artwork: [{ src: art, sizes: '512x512' }],
    });
  }

  const toggle = () => (audio.paused ? audio.play().catch(() => {}) : audio.pause());
  const next = () => load(idx + 1, true);
  const prev = () => (audio.currentTime > 3 ? (audio.currentTime = 0) : load(idx - 1, true));

  btnPlay.addEventListener('click', toggle);
  btnNext.addEventListener('click', next);
  btnPrev.addEventListener('click', prev);
  listButtons.forEach((b) =>
    b.addEventListener('click', () => {
      const i = +b.dataset.trackIndex;
      if (i === idx && audio.src) toggle();
      else load(i, true);
    })
  );

  audio.addEventListener('play', () => {
    root.classList.add('playing');
    btnPlay.setAttribute('aria-label', 'Pause');
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
  });
  audio.addEventListener('pause', () => {
    root.classList.remove('playing');
    btnPlay.setAttribute('aria-label', 'Play');
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
    save();
  });
  audio.addEventListener('ended', next); // keep the library playing, loops back to the top

  let lastSave = 0;
  audio.addEventListener('timeupdate', () => {
    const d = audio.duration;
    fill.style.width = d ? `${(audio.currentTime / d) * 100}%` : '0%';
    time.textContent = `${fmt(audio.currentTime)} / ${fmt(d)}`;
    if ('mediaSession' in navigator && d && isFinite(d)) {
      try {
        navigator.mediaSession.setPositionState({ duration: d, position: audio.currentTime, playbackRate: audio.playbackRate });
      } catch {}
    }
    if (Date.now() - lastSave > 5000) { save(); lastSave = Date.now(); }
  });

  bar.addEventListener('click', (e) => {
    const r = bar.getBoundingClientRect();
    if (audio.duration) audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
  });

  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    const handlers = {
      play: () => audio.play(),
      pause: () => audio.pause(),
      nexttrack: next,
      previoustrack: prev,
      seekto: (d) => { audio.currentTime = d.seekTime; },
      seekbackward: (d) => { audio.currentTime = Math.max(0, audio.currentTime - (d.seekOffset || 10)); },
      seekforward: (d) => { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + (d.seekOffset || 10)); },
    };
    for (const [k, fn] of Object.entries(handlers)) {
      try { ms.setActionHandler(k, fn); } catch {}
    }
  }

  // space bar = play/pause (unless typing somewhere)
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || /input|textarea|select|button/i.test(e.target.tagName)) return;
    e.preventDefault();
    toggle();
  });

  load(idx, false, saved?.t || 0);
}
