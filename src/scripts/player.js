// The player bar.
// Songs: <audio>, keeps going through the songs, and hooks into the Media Session API
//        so lock-screen, Bluetooth and car controls + track info work.
// Loops: Web Audio buffer with loop=true, so they repeat sample-accurately with no gap.
// Title and time are kinetic fire/ice pixels; progress is a tube filling with blood.
// Everything plays ~1.5 dB down so hot masters don't clip after resampling.

import { PixelText, ICONS } from './pixeltext.js';
import { BloodBar } from './bloodbar.js';
import { VolumeBar } from './volumebar.js';
import { LoopTitle } from './title.js';
import { Orb } from './orb.js';
import { LoopList } from './looplist.js';
import { tap } from './haptic.js';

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
  const timePix = new PixelText(timeHost, { cell: 3, glyph: 8, pad: 24, idleWarm: 0, ignite: 0.25, bitmap: true, steady: true });

  // the title: the current loop; tap it to play / pause
  const title = new LoopTitle($('.pick-title'), { onTap: () => { tap(15); toggle(); } });
  const heatPicker = () => title.heat(isPlaying());

  // the orb is the play button: ice while paused, fire while playing (it follows the
  // brawny:playing event itself). Hold it for the list of every loop, newest first;
  // picking one plays it and the list goes away.
  const orb = new Orb(btnPlay);
  const toList = (item) => items.length - 1 - items.indexOf(item); // list runs newest first
  const list = new LoopList({
    onPick: (li) => {
      const item = items[items.length - 1 - li];
      closeList();
      if (!item) return;
      if (item !== cur) select(item, true);
      else if (!isPlaying()) play();
    },
    onClose: () => closeList(),
  });
  list.setItems(items.slice().reverse().map((t) => ({ title: t.title })));
  function openList() {
    list.setCurrent(toList(cur));
    list.open();
    orb.setOpen(true);
    orb.learned();
    btnPlay.setAttribute('aria-expanded', 'true');
  }
  function closeList() {
    if (!list.isOpen) return;
    list.close();
    orb.setOpen(false);
    btnPlay.setAttribute('aria-expanded', 'false');
    if (document.activeElement && list.root.contains(document.activeElement)) btnPlay.focus({ preventScroll: true });
  }

  // prev / next: small pixel glyphs either side of the orb
  const prevPix = new PixelText($('.prev .icon'), { cell: 2, glyph: 13, pad: 16, repel: 0.6, embers: 0.4, idleWarm: 0, ignite: 0.25 });
  const nextPix = new PixelText($('.next .icon'), { cell: 2, glyph: 13, pad: 16, repel: 0.6, embers: 0.4, idleWarm: 0, ignite: 0.25 });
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
  const queue = () => items.filter((t) => t.kind === cur.kind);
  const isLoop = () => cur.kind === 'loop';
  const isPlaying = () => (isLoop() ? loopOn : !audio.paused);

  function setPlaying(on) {
    root.classList.toggle('playing', on);
    btnPlay.setAttribute('aria-label', on ? 'Pause' : 'Play');
    if (hasMS) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
    blood.setPlaying(on);
    prevPix.heat = nextPix.heat = timePix.heat = on ? 0.5 : 0;
    // one global mode for the whole page: ice when idle, fire while playing
    document.dispatchEvent(new CustomEvent('brawny:playing', { detail: { on, item: cur } }));
    heatPicker();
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
    title.show(item.title);
    list.setCurrent(toList(item));
    // the date isn't shown any more; screen readers still hear it
    const added = when(item.added);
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

  const toggle = () => (isPlaying() ? pause() : play());
  // prev / next: a loop just gets picked (press play to hear it); songs keep playing through
  const step = (d) => {
    const q = queue(), to = q[(q.indexOf(cur) + d + q.length) % q.length];
    select(to, to.kind !== 'loop');
  };
  const next = () => step(1);
  const prev = () => (!isLoop() && audio.currentTime > 3 ? (audio.currentTime = 0) : step(-1));

  // the orb: a tap plays / pauses; a hold (it charges while held) brings up every loop.
  // A small tap under the finger on phones: firm for play / pause, lighter for the arrows,
  // and one when the list pops up.
  const HOLD = 380; // ms
  let holdTimer = 0, held = false, down = null;
  const cancelHold = () => { clearTimeout(holdTimer); orb.setCharge(false); down = null; };
  btnPlay.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    held = false;
    down = { x: e.clientX, y: e.clientY };
    orb.setCharge(true);
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      held = true;
      orb.setCharge(false);
      tap(22);
      if (list.isOpen) closeList(); else openList();
    }, HOLD);
  });
  // sliding the finger off it means it wasn't a hold
  btnPlay.addEventListener('pointermove', (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 14) cancelHold();
  });
  btnPlay.addEventListener('pointerup', cancelHold);
  btnPlay.addEventListener('pointercancel', cancelHold);
  btnPlay.addEventListener('pointerleave', cancelHold);
  btnPlay.addEventListener('click', () => {
    if (held) { held = false; return; } // the hold already did its thing
    tap(15);
    toggle();
  });
  // on a computer, right-click opens it too; from the keyboard, arrow up
  btnPlay.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!held && !list.isOpen) openList();
  });
  btnPlay.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && !list.isOpen) { e.preventDefault(); e.stopPropagation(); openList(); }
  });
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
