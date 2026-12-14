// The player bar.
// Songs: <audio>, keeps going through the songs, and hooks into the Media Session API
//        so lock-screen, Bluetooth and car controls + track info work.
// Loops: Web Audio buffer with loop=true, so they repeat sample-accurately with no gap.
// The loops are listed in the middle of the screen (looplist.js); the time is kinetic
// fire / ice pixels and progress is a tube filling with blood.
// Everything plays ~1.5 dB down so hot masters don't clip after resampling.

import { PixelText, ICONS } from './pixeltext.js';
import { textShape } from './pixelfont.js';
import { BloodBar } from './bloodbar.js';
import { VolumeBar } from './volumebar.js';
import { LoopList } from './looplist.js';
import { tap } from './haptic.js';
import { blast } from './theme.js';

const VOL_STORE = 'brawny.volume';
const HEADROOM = 0.84; // ≈ -1.5 dB
const FADE_IN = 0.03, FADE_OUT = 0.04; // seconds: tiny fades so start/stop never pop
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// when it went up: "nov 29 9:28pm", with the year once it isn't this year
const when = (iso) => {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  const h = d.getHours() % 12 || 12, m = String(d.getMinutes()).padStart(2, '0');
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${year} ${h}:${m}${d.getHours() < 12 ? 'am' : 'pm'}`;
};
const fmt = (s) => {
  if (!isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

export function startPlayer(root) {
  const items = JSON.parse(root.dataset.tracks || '[]');
  const $ = (sel) => root.querySelector(sel);
  const btnPlay = $('.play'), btnPrev = $('.prev'), btnNext = $('.next');
  const timeHost = $('.time');
  const titleSr = $('.now-sr'), timeSr = timeHost.querySelector('.sr');
  const bar = $('.bar');
  const hasMS = 'mediaSession' in navigator;

  const blood = new BloodBar($('.blood'));
  // the time in the chunky bitmap pixel font, same size as the recorder's labels
  const timePix = new PixelText(timeHost, { cell: 3, glyph: 8, pad: 24, idleWarm: 0, ignite: 0.25, steady: true });
  // when the loop you're on went up, under the scrubber in the same pixel font. It's sized to the
  // room the scrubber has, so it never runs into the volume or time: 3px pixels when the whole
  // "uploaded dec 4 6:19am" fits, 2px when it's narrower, then just the day, then nothing
  const barEl = $('.bar');
  const upPix = new PixelText($('.uploaded'), { cell: 3, glyph: 8, pad: 24, idleWarm: 0, ignite: 0.25, steady: true });
  let upText = '';
  function fitUploaded() {
    const room = barEl.clientWidth;
    const day = upText.replace(/ \S+$/, '');
    const wide = (t) => textShape(t).cols;
    let cell = 3, text = upText;
    if (!upText) text = '';
    else if (wide(upText) * 3 <= room) cell = 3;
    else if (wide(upText) * 2 <= room) cell = 2;
    else if (wide(day) * 2 <= room) { cell = 2; text = day; }
    else text = '';
    if (cell !== upPix.cell) { upPix.cell = cell; upPix.key = null; }
    upPix.setText(text);
  }
  new ResizeObserver(fitUploaded).observe(barEl);

  // every loop in the middle of the screen, newest first: scroll and tap one to select it,
  // then press play to hear it (like the arrows)
  const toList = (item) => items.length - 1 - items.indexOf(item); // list runs newest first
  const list = new LoopList(document.getElementById('loops'), {
    onPick: (li) => {
      const item = items[items.length - 1 - li];
      if (item && item !== cur) select(item, false);
    },
  });
  list.setItems(items.slice().reverse().map((t) => ({ title: t.title })));

  // pixel buttons: the play button is a ring of pixels around a triangle that
  // re-forms into pause bars; prev / next are small pixel glyphs
  const RING = 31, ring = ICONS.ring(RING, 15);
  const inRing = (pts, dx = 0) => [...ring.ring, ...pts.map(([x, y]) => [x + ring.offset + dx, y + ring.offset])];
  const playPix = new PixelText($('.play .icon'), { cell: 2, glyph: RING, pad: 18, repel: 0.5, embers: 0.5, idleWarm: 0, ignite: 0.25, alive: 1 });
  const prevPix = new PixelText($('.prev .icon'), { cell: 2, glyph: 13, pad: 16, repel: 0.6, embers: 0.4, idleWarm: 0, ignite: 0.25, alive: 1 });
  const nextPix = new PixelText($('.next .icon'), { cell: 2, glyph: 13, pad: 16, repel: 0.6, embers: 0.4, idleWarm: 0, ignite: 0.25, alive: 1 });
  // they catch fire (and freeze) as the play button's blast passes them, like the jungle
  [playPix, prevPix, nextPix, timePix, upPix].forEach((p) => blast.shapes.add(p));
  PixelText.sweepAt = (s, x, y, p, warm) => {
    if (blast.p >= 1) return warm;
    const from = s._from ?? warm, goal = s.heat > 0 ? 1 : s.idleWarm;
    return from + (goal - from) * blast.flip(x, y, p.ph / (2 * Math.PI));
  };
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
  // A loop's WAV is a couple of MB: on a phone, downloading it only when play is pressed meant
  // seconds of nothing. So the loop on screen is fetched in the background as soon as it's shown,
  // and play only has to decode it (decoding stays on press, in the real audio context, as before).
  const bytes = new Map();
  const fetchBytes = (src) => {
    if (!bytes.has(src)) {
      const p = fetch(src).then((r) => { if (!r.ok) throw new Error(`${src}: ${r.status}`); return r.arrayBuffer(); });
      p.catch(() => bytes.delete(src)); // a failed download is tried again next time
      bytes.set(src, p);
    }
    return bytes.get(src);
  };
  const saveData = !!navigator.connection?.saveData;
  const prefetch = (item) => {
    if (item.kind !== 'loop' || saveData || buffers.has(item.src)) return;
    const go = () => fetchBytes(item.src).catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
  };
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
      const p = fetchBytes(item.src).then((b) => { bytes.delete(item.src); return getCtx().decodeAudioData(b); });
      p.catch(() => buffers.delete(item.src));
      buffers.set(item.src, p);
    }
    return buffers.get(item.src);
  };

  let cur = items[0];
  let playAsk = 0, loading = false; // the latest play press, and whether its loop is still loading
  const queue = () => items.filter((t) => t.kind === cur.kind);
  const isLoop = () => cur.kind === 'loop';
  const isPlaying = () => (isLoop() ? loopOn : !audio.paused);

  function setPlaying(on) {
    root.classList.toggle('playing', on);
    btnPlay.setAttribute('aria-label', on ? 'Pause' : 'Play');
    if (hasMS) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
    blood.setPlaying(on);
    showPlayIcon(on);
    playPix.heat = on ? 0.6 : 0;
    prevPix.heat = nextPix.heat = timePix.heat = upPix.heat = on ? 0.5 : 0;
    // one global mode for the whole page: ice when idle, fire while playing
    document.dispatchEvent(new CustomEvent('brawny:playing', { detail: { on, item: cur } }));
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
    list.setCurrent(toList(item));
    // the date shows under the scrubber; screen readers hear it with the title
    const added = when(item.added);
    upText = added ? `uploaded ${added}` : '';
    fitUploaded();
    titleSr.textContent = added ? `${item.title}, added ${added}` : item.title;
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
      prefetch(item);
    } else {
      audio.src = item.src;
      if (startAt) audio.addEventListener('loadedmetadata', () => (audio.currentTime = startAt), { once: true });
      showProgress(0, 0);
    }
    if (autoplay) play();
  }

  async function play() {
    if (!isLoop()) { audio.volume = 0; return fadeSong(true); }
    const item = cur;
    // a loop can take a moment to download and decode: pressing pause (or picking another
    // loop) meanwhile cancels this play, so it doesn't start up after you've stopped it
    const ask = ++playAsk;
    loading = true;
    const c = getCtx();
    let buf;
    try {
      if (c.state === 'suspended') await c.resume();
      buf = await getBuffer(item);
    } catch {
      if (ask === playAsk) loading = false;
      return;
    }
    if (ask !== playAsk) return; // cancelled while loading
    loading = false;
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
    playAsk++; // a play still loading won't start
    loading = false;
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

  // a press while a loop is still loading counts as pause, the same as once it's playing
  const toggle = () => (isPlaying() || (isLoop() && loading) ? pause() : play());
  // prev / next: a loop just gets picked (press play to hear it); songs keep playing through
  const step = (d) => {
    const q = queue(), to = q[(q.indexOf(cur) + d + q.length) % q.length];
    select(to, to.kind !== 'loop');
  };
  const next = () => step(1);
  const prev = () => (!isLoop() && audio.currentTime > 3 ? (audio.currentTime = 0) : step(-1));

  // a small tap under the finger on phones: firm for play / pause, lighter for the arrows
  btnPlay.addEventListener('click', () => { tap(15); toggle(); });
  btnNext.addEventListener('click', () => { tap(10); next(); });
  btnPrev.addEventListener('click', () => { tap(10); prev(); });
  audio.addEventListener('play', () => setPlaying(true));
  audio.addEventListener('pause', () => setPlaying(false));
  audio.addEventListener('ended', next); // songs: keep going, wrap to the first

  audio.addEventListener('timeupdate', () => {
    const d = audio.duration;
    showProgress(audio.currentTime, d);
    if (hasMS && d && isFinite(d)) {
      try { navigator.mediaSession.setPositionState({ duration: d, position: audio.currentTime, playbackRate: 1 }); } catch {}
    }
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

  // left / right arrow keys: same as the arrow buttons
  window.addEventListener('keydown', (e) => {
    if (/input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') prev();
    if (e.key === 'ArrowRight') next();
  });

  // space bar = play/pause (unless typing or on a button)
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || /input|textarea|select|button/i.test(e.target.tagName)) return;
    e.preventDefault();
    toggle();
  });

  // start on the newest loop (the last one added to tracks.ts)
  select(items[items.length - 1], false);
}
