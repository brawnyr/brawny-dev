// The player bar.
// Songs: <audio>, keeps going through the songs, and hooks into the Media Session API
//        so lock-screen, Bluetooth and car controls + track info work.
// Loops: Web Audio buffer with loop=true, so they repeat sample-accurately with no gap.
// Title and time are kinetic fire/ice pixels; progress is a tube filling with blood.
// Everything plays ~1.5 dB down so hot masters don't clip after resampling.

import { PixelText, ICONS } from './pixeltext.js';
import { BloodBar } from './bloodbar.js';
import { VolumeBar } from './volumebar.js';
import { Carousel } from './carousel.js';

const STORE = 'brawny.player';
const VOL_STORE = 'brawny.volume';
const HEADROOM = 0.84; // ≈ -1.5 dB
const FADE_IN = 0.03, FADE_OUT = 0.04; // seconds: tiny fades so start/stop never pop
const fmt = (s) => {
  if (!isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

export function startPlayer(root) {
  const items = JSON.parse(root.dataset.tracks || '[]');
  const videos = JSON.parse(root.dataset.videos || '[]');
  const $ = (sel) => root.querySelector(sel);
  const btnPlay = $('.play'), btnPrev = $('.prev'), btnNext = $('.next');
  const timeHost = $('.time');
  const titleSr = $('.now-sr'), timeSr = timeHost.querySelector('.sr');
  const bar = $('.bar');
  const hasMS = 'mediaSession' in navigator;

  const blood = new BloodBar($('.blood'));
  const timePix = new PixelText(timeHost, { cell: 1.5, glyph: 13, pad: 16, weight: 700, idleWarm: 0 });

  // the carousel of titles: loops on the loops screen, videos on the videos screen
  let mode = location.hash === '#videos' ? 'videos' : 'loops';
  let videoIndex = 0;
  const carousel = new Carousel($('.carousel'), {
    onPick: (i) => {
      if (mode === 'videos') { videoIndex = i; carousel.show(i); return; }
      if (items[i] && items[i] !== cur) select(items[i], isPlaying()); // keep playing if it was
    },
    onTap: (i) => {
      if (mode === 'videos') { if (videos[i]) document.dispatchEvent(new CustomEvent('brawny:open-video', { detail: videos[i] })); return; }
      toggle();
    },
  });
  const fillCarousel = () =>
    mode === 'videos'
      ? carousel.setItems(videos.map((v) => v.title), videoIndex)
      : carousel.setItems(items.map((t) => t.title), Math.max(0, items.indexOf(cur)));
  const heatCarousel = () => carousel.setHeat(items.indexOf(cur), mode === 'loops' && isPlaying());

  // pixel buttons: the play button is a ring of pixels around a triangle that
  // re-forms into pause bars; prev / next are small pixel glyphs
  const RING = 31, ring = ICONS.ring(RING, 15);
  const inRing = (pts, dx = 0) => [...ring.ring, ...pts.map(([x, y]) => [x + ring.offset + dx, y + ring.offset])];
  const playPix = new PixelText($('.play .icon'), { cell: 2, glyph: RING, pad: 18, repel: 0.5, embers: 0.5, idleWarm: 0 });
  const prevPix = new PixelText($('.prev .icon'), { cell: 1.5, glyph: 13, pad: 14, repel: 0.6, embers: 0.4, idleWarm: 0 });
  const nextPix = new PixelText($('.next .icon'), { cell: 1.5, glyph: 13, pad: 14, repel: 0.6, embers: 0.4, idleWarm: 0 });
  const showPlayIcon = (on) =>
    on ? playPix.setShape('pause', inRing(ICONS.pause()), RING, RING)
       : playPix.setShape('play', inRing(ICONS.play(), 1), RING, RING);
  showPlayIcon(false);
  prevPix.setShape('prev', ICONS.prev(), 13, 13);
  nextPix.setShape('next', ICONS.next(), 13, 13);

  if (!items.length) {
    [btnPlay, btnPrev, btnNext].forEach((b) => (b.disabled = true));
    return;
  }

  // volume (remembered between visits); everything plays at HEADROOM * volume
  let volume = (() => { const v = parseFloat(localStorage.getItem(VOL_STORE)); return isFinite(v) ? v : 0.8; })();
  const level = () => HEADROOM * volume;

  const audio = new Audio();
  audio.preload = 'metadata';
  audio.volume = level();

  // web audio for loops
  let ctx = null, out = null, src = null, srcGain = null, loopT0 = 0, loopOff = 0, loopOn = false, raf = 0;
  const buffers = new Map();
  const getCtx = () => {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain();
      out.gain.value = level();
      out.connect(ctx.destination);
    }
    return ctx;
  };
  const getBuffer = (item) => {
    if (!buffers.has(item.src)) {
      buffers.set(item.src, fetch(item.src).then((r) => r.arrayBuffer()).then((b) => getCtx().decodeAudioData(b)));
    }
    return buffers.get(item.src);
  };

  let cur = items[0];
  const queue = () => items.filter((t) => t.kind === cur.kind);
  const isLoop = () => cur.kind === 'loop';
  const isPlaying = () => (isLoop() ? loopOn : !audio.paused);

  function save() {
    const t = isLoop() ? (loopOn ? ctx.currentTime - loopT0 : loopOff) : audio.currentTime;
    try { localStorage.setItem(STORE, JSON.stringify({ id: cur.id, t })); } catch {}
  }

  function setPlaying(on) {
    root.classList.toggle('playing', on);
    btnPlay.setAttribute('aria-label', on ? 'Pause' : 'Play');
    if (hasMS) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
    blood.setPlaying(on);
    showPlayIcon(on);
    playPix.heat = on ? 0.6 : 0;
    prevPix.heat = nextPix.heat = timePix.heat = on ? 0.5 : 0;
    // one global mode for the whole page: ice when idle, fire while playing
    document.dispatchEvent(new CustomEvent('brawny:playing', { detail: { on, item: cur } }));
    heatCarousel();
  }

  let scrubbing = false; // true while the time bar is being dragged
  let lastTime = '';
  function showProgress(pos, dur, force = false) {
    if (scrubbing && !force) return; // the drag owns the bar right now
    blood.setProgress(dur ? pos / dur : 0);
    const label = `${fmt(pos)} / ${fmt(dur)}`;
    if (label !== lastTime) {
      lastTime = label;
      timePix.setText(label);
      timeSr.textContent = label;
    }
  }

  function select(item, autoplay, startAt = 0) {
    stopAll();
    cur = item;
    if (mode === 'loops') carousel.show(items.indexOf(item));
    titleSr.textContent = item.title;
    if (hasMS) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.title,
        artist: 'Brawny',
        album: 'brawny.dev',
        artwork: [{ src: item.cover || '/favicon.svg', sizes: '512x512' }],
      });
    }
    if (isLoop()) {
      loopOff = startAt;
      showProgress(0, 0);
    } else {
      audio.src = item.src;
      if (startAt) audio.addEventListener('loadedmetadata', () => (audio.currentTime = startAt), { once: true });
      showProgress(0, 0);
    }
    if (autoplay) play();
    save();
  }

  async function play() {
    if (!isLoop()) { audio.volume = 0; return fadeSong(true); }
    const item = cur;
    const c = getCtx();
    if (c.state === 'suspended') await c.resume();
    const buf = await getBuffer(item);
    if (loopOn || cur !== item) return; // already started, or user moved on while loading
    // the waveform doesn't start at zero, so starting cold pops: fade in over 30 ms
    const now = c.currentTime;
    srcGain = c.createGain();
    srcGain.gain.setValueAtTime(0, now);
    srcGain.gain.linearRampToValueAtTime(1, now + FADE_IN);
    srcGain.connect(out);
    src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(srcGain);
    const off = loopOff % buf.duration;
    src.start(now, off);
    loopT0 = now - off;
    loopOn = true;
    setPlaying(true);
    const step = () => {
      if (!loopOn) return;
      showProgress((c.currentTime - loopT0) % buf.duration, buf.duration);
      raf = requestAnimationFrame(step);
    };
    step();
  }

  function pause() {
    if (!isLoop()) return fadeSong(false);
    if (!loopOn) return;
    const now = ctx.currentTime;
    loopOff = now - loopT0;
    cancelAnimationFrame(raf);
    // fade out over 40 ms, then stop: no pop
    const s = src, g = srcGain;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0, now + FADE_OUT);
    s.stop(now + FADE_OUT + 0.01);
    s.onended = () => { s.disconnect(); g.disconnect(); };
    src = srcGain = null;
    loopOn = false;
    setPlaying(false);
    save();
  }

  // songs: ease the <audio> volume in/out the same way
  let songFade = 0;
  function fadeSong(on) {
    cancelAnimationFrame(songFade);
    const from = audio.volume, to = on ? level() : 0, t0 = performance.now(), ms = on ? 30 : 45;
    if (on) audio.play().catch(() => {});
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      audio.volume = from + (to - from) * k;
      if (k < 1) songFade = requestAnimationFrame(tick);
      else if (!on) audio.pause();
    };
    songFade = requestAnimationFrame(tick);
  }

  function stopAll() {
    if (loopOn) pause();
    if (!audio.paused) fadeSong(false);
  }

  new VolumeBar($('.volume'), volume, (v) => {
    volume = v;
    try { localStorage.setItem(VOL_STORE, String(v)); } catch {}
    if (out) out.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
    if (!audio.paused) audio.volume = level();
  });

  // switching screens swaps the carousel's list; the pixels re-form into the new titles
  document.addEventListener('brawny:screen', (e) => {
    mode = e.detail.screen;
    fillCarousel();
    heatCarousel();
  });

  // the video screen asks the music to step aside when a video is opened
  document.addEventListener('brawny:pause', () => { if (isPlaying()) pause(); });

  const toggle = () => (isPlaying() ? pause() : play());
  const step = (d) => { const q = queue(); select(q[(q.indexOf(cur) + d + q.length) % q.length], true); };
  const next = () => step(1);
  const prev = () => (!isLoop() && audio.currentTime > 3 ? (audio.currentTime = 0) : step(-1));

  btnPlay.addEventListener('click', toggle);
  btnNext.addEventListener('click', next);
  btnPrev.addEventListener('click', prev);
  // left / right arrow keys move through the carousel
  window.addEventListener('keydown', (e) => {
    if (/input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') carousel.step(-1);
    if (e.key === 'ArrowRight') carousel.step(1);
  });

  audio.addEventListener('play', () => setPlaying(true));
  audio.addEventListener('pause', () => { setPlaying(false); save(); });
  audio.addEventListener('ended', next); // songs: keep going, wrap to the first

  let lastSave = 0;
  audio.addEventListener('timeupdate', () => {
    const d = audio.duration;
    showProgress(audio.currentTime, d);
    if (hasMS && d && isFinite(d)) {
      try { navigator.mediaSession.setPositionState({ duration: d, position: audio.currentTime, playbackRate: 1 }); } catch {}
    }
    if (Date.now() - lastSave > 5000) { save(); lastSave = Date.now(); }
  });

  // time bar: drag (or tap) to scrub. While dragging, the blood and the timer follow
  // the pointer; the actual seek happens on release so loops don't stutter mid-drag.
  let scrubFrac = 0;
  const fracAt = (e) => {
    const r = bar.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };
  const durationNow = async () => (isLoop() ? (await getBuffer(cur)).duration : audio.duration || 0);
  async function preview(f) {
    scrubFrac = f;
    const d = await durationNow();
    if (scrubbing && d) showProgress(f * d, d, true);
  }
  async function seekTo(f) {
    if (!isLoop()) {
      if (audio.duration) audio.currentTime = f * audio.duration;
      return;
    }
    const buf = await getBuffer(cur);
    const wasOn = loopOn;
    if (wasOn) pause();
    loopOff = f * buf.duration;
    if (wasOn) play();
    else showProgress(loopOff, buf.duration, true);
  }
  bar.addEventListener('pointerdown', (e) => {
    scrubbing = true;
    try { bar.setPointerCapture(e.pointerId); } catch {} // keep dragging even off the bar
    blood.setScrub(true);
    preview(fracAt(e));
  });
  bar.addEventListener('pointermove', (e) => { if (scrubbing) preview(fracAt(e)); });
  const endScrub = (e, commit) => {
    if (!scrubbing) return;
    scrubbing = false;
    blood.setScrub(false);
    if (commit) seekTo(e ? fracAt(e) : scrubFrac);
  };
  bar.addEventListener('pointerup', (e) => endScrub(e, true));
  bar.addEventListener('pointercancel', () => endScrub(null, true));

  if (hasMS) {
    const handlers = {
      play, pause, nexttrack: next, previoustrack: prev,
      seekto: (d) => { if (!isLoop()) audio.currentTime = d.seekTime; },
      seekbackward: (d) => { if (!isLoop()) audio.currentTime = Math.max(0, audio.currentTime - (d.seekOffset || 10)); },
      seekforward: (d) => { if (!isLoop()) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + (d.seekOffset || 10)); },
    };
    for (const [k, fn] of Object.entries(handlers)) {
      try { navigator.mediaSession.setActionHandler(k, fn); } catch {}
    }
  }

  // space bar = play/pause (unless typing or on a button)
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || /input|textarea|select|button/i.test(e.target.tagName)) return;
    e.preventDefault();
    toggle();
  });

  const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { return null; } })();
  const resume = saved && items.find((t) => t.id === saved.id);
  select(resume || items[0], false, resume ? saved.t || 0 : 0);
  fillCarousel();
}
