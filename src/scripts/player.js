// The player bar.
// Songs: <audio>, keeps going through the songs, and hooks into the Media Session API
//        so lock-screen, Bluetooth and car controls + track info work.
// Loops: Web Audio buffer with loop=true, so they repeat sample-accurately with no gap. A loop
//        starts as soon as its first seconds have downloaded (loopstream.js): the first time
//        through plays piece by piece as it comes in, then the whole buffer loops.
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
import { LoopStream } from './loopstream.js';

const VOL_STORE = 'brawny.volume';
const HEADROOM = 0.84; // ≈ -1.5 dB
const FADE_IN = 0.03, FADE_OUT = 0.04; // seconds: tiny fades so start/stop never pop
const LOOP_RATE = 44100; // the MAKEBETTERMACHINE prints at this rate: at the context's own rate a loop can stream
const LEAD = 0.05;       // seconds between scheduling a piece of a streaming loop and it playing
const PIECE = 1;         // seconds of a streaming loop per piece
const FIRST = 2;         // seconds that have to be in before a streaming loop starts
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
  const upPix = new PixelText($('.uploaded'), { cell: 3, glyph: 8, pad: 24, idleWarm: 0, ignite: 0.25, steady: true });
  let upText = '';
  function fitUploaded() {
    const room = bar.clientWidth;
    const day = upText.replace(/ \S+$/, '');
    const wide = (t) => textShape(t).cols;
    let cell = 3, text = upText;
    if (wide(upText) * 3 <= room) cell = 3;
    else if (wide(upText) * 2 <= room) cell = 2;
    else if (wide(day) * 2 <= room) { cell = 2; text = day; }
    else text = '';
    if (cell !== upPix.cell) { upPix.cell = cell; upPix.key = null; }
    upPix.setText(text);
  }
  new ResizeObserver(fitUploaded).observe(bar);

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
  let ctx = null, out = null, srcs = [], srcGain = null, loopT0 = 0, loopOff = 0, loopOn = false, raf = 0;
  let unstream = null; // stops a streaming loop being fed more pieces
  const buffers = new Map();
  // The loop on screen starts downloading in the background as soon as it's shown, so play has
  // less (or nothing) to wait for.
  const streams = new Map();
  const streamFor = (item) => {
    let s = streams.get(item.src);
    if (!s) {
      s = new LoopStream(item.src);
      s.finished.catch(() => { if (streams.get(item.src) === s) streams.delete(item.src); }); // tried again next time
      streams.set(item.src, s);
    }
    return s;
  };
  const saveData = !!navigator.connection?.saveData;
  const prefetch = (item) => {
    if (item.kind !== 'loop' || saveData || buffers.has(item.src)) return;
    const go = () => streamFor(item);
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
  };
  // fresh = the play press. A phone can leave the audio stuck or silent (the screen locking, another
  // app playing, Bluetooth or the car taking the audio) and it doesn't always come back, so every
  // press from stopped gets a new one: nothing stale can keep it quiet. The loops' buffers aren't
  // tied to a context, so nothing has to load again
  const getCtx = (fresh = false) => {
    if (ctx && fresh && (!loopOn || ctx.state !== 'running')) {
      if (loopOn) pause();
      ctx.onstatechange = null;
      try { ctx.close(); } catch {}
      ctx = null;
    }
    if (!ctx) {
      // On an iPhone, web audio plays as media, like a music app: the silent switch doesn't mute it
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      const AC = window.AudioContext || window.webkitAudioContext;
      try { ctx = new AC({ sampleRate: LOOP_RATE }); } catch { ctx = new AC(); }
      out = ctx.createGain();
      out.gain.value = level();
      out.connect(ctx.destination);
      // cut off mid-play (a call, the car, another app): show it paused, so play starts it again
      const mine = ctx;
      ctx.onstatechange = () => { if (ctx === mine && mine.state !== 'running' && loopOn) pause(); };
    }
    return ctx;
  };
  const WAKE_MS = 2000; // how long play waits for the audio to start before giving up on this press
  // the whole loop, once it's all in
  const getBuffer = (item) => {
    if (!buffers.has(item.src)) {
      const s = streamFor(item);
      // a file that can't stream is decoded by a throwaway context, so a play press swapping the
      // real one never cuts a decode off
      const p = s.finished.then(() => s.buffer || new OfflineAudioContext(2, 1, LOOP_RATE).decodeAudioData(s.raw));
      p.catch(() => buffers.delete(item.src));
      buffers.set(item.src, p);
    }
    return buffers.get(item.src);
  };
  // how long the loop is, as soon as its header is in
  const loopSeconds = async (item) => {
    const s = streamFor(item);
    return (await s.header) ? s.seconds : (await getBuffer(item)).duration;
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
    // a loop can take a moment to download: pressing pause (or picking another loop) meanwhile
    // cancels this play, so it doesn't start up after you've stopped it
    if (loopOn) return;
    const c = getCtx(true); // before the ask: swapping a stuck one pauses, which cancels asks
    const ask = ++playAsk;
    loading = true;
    const s = streamFor(item);
    // resume has to be asked for right here in the press; it's waited on below, but not forever
    const waking = c.state === 'running' ? null : c.resume().catch(() => {});
    let streaming;
    try {
      if (waking) await Promise.race([waking, new Promise((r) => setTimeout(r, WAKE_MS))]);
      if (c.state !== 'running') throw new Error('audio would not start');
      streaming = (await s.header) && !s.done && s.rate === c.sampleRate;
    } catch {
      if (ask === playAsk) loading = false;
      return;
    }
    if (ask !== playAsk) return; // cancelled while loading
    if (streaming) {
      loading = false;
      if (loopOn || cur !== item) return;
      return playStreaming(c, s);
    }
    let buf;
    try {
      buf = await getBuffer(item);
    } catch {
      if (ask === playAsk) loading = false;
      return;
    }
    if (ask !== playAsk) return; // cancelled while loading
    loading = false;
    if (loopOn || cur !== item) return; // already started, or user moved on while loading
    const now = c.currentTime;
    fadeInAt(c, now);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(srcGain);
    const off = loopOff % buf.duration;
    src.start(now, off);
    srcs = [src];
    loopT0 = now - off;
    started(c, buf.duration);
  }

  // the waveform doesn't start at zero, so starting cold pops: fade in over 30 ms
  function fadeInAt(c, at) {
    srcGain = c.createGain();
    srcGain.gain.setValueAtTime(0, at);
    srcGain.gain.linearRampToValueAtTime(1, at + FADE_IN);
    srcGain.connect(out);
  }

  function started(c, dur) {
    loopOn = true;
    setPlaying(true);
    const step = () => {
      if (!loopOn) return;
      showProgress(c.currentTime >= loopT0 ? (c.currentTime - loopT0) % dur : loopOff % dur, dur);
      raf = requestAnimationFrame(step);
    };
    step();
  }

  // A loop still downloading: what's in plays a piece at a time, each piece starting on the exact
  // frame the last one ends, and once the whole loop is in, the whole buffer takes over at the end
  // of this time through and loops with no gap. If the download falls behind, it waits for more
  // and carries on from there.
  function playStreaming(c, s) {
    const rate = s.rate, dur = s.seconds;
    let at = Math.floor((loopOff % dur) * rate); // the next frame to schedule
    let next = null;                              // when it plays, in frames of context time
    const playing = srcs = [];
    srcGain = null;
    const feed = () => {
      const now = Math.ceil(c.currentTime * rate);
      for (;;) {
        if (at >= s.frames) {
          if (!s.done) return;
          if (next < now) { const late = now + Math.round(LEAD * rate) - next; next += late; loopT0 += late / rate; }
          const whole = c.createBufferSource();
          whole.buffer = s.buffer;
          whole.loop = true;
          whole.connect(srcGain);
          whole.start(next / rate, 0);
          playing.push(whole);
          unstream?.();
          unstream = null;
          buffers.set(s.src, Promise.resolve(s.buffer));
          return;
        }
        const n = Math.min(Math.round(PIECE * rate), s.frames - at);
        if (s.have - at < (next === null ? Math.min(Math.round(FIRST * rate), s.frames - at) : n)) return;
        const lead = Math.round(LEAD * rate);
        if (next === null) {
          next = now + lead;
          fadeInAt(c, next / rate);
          loopT0 = (next - at) / rate;
        } else if (next < now) {
          // ran dry: a gap, and the clock moves with it
          const late = now + lead - next;
          next += late;
          loopT0 += late / rate;
        }
        const piece = c.createBuffer(s.channels, n, rate);
        for (let ch = 0; ch < s.channels; ch++) piece.copyToChannel(s.chans[ch].subarray(at, at + n), ch);
        const src = c.createBufferSource();
        src.buffer = piece;
        src.connect(srcGain);
        src.start(next / rate);
        src.onended = () => { const i = playing.indexOf(src); if (i >= 0) playing.splice(i, 1); src.disconnect(); };
        playing.push(src);
        next += n;
        at += n;
      }
    };
    loopT0 = Infinity; // nothing playing yet: the time shows where it will start
    unstream = s.on(feed);
    started(c, dur);
    feed();
  }

  function pause() {
    if (!isLoop()) return fadeSong(false);
    playAsk++; // a play still loading won't start
    loading = false;
    if (!loopOn) return;
    unstream?.();
    unstream = null;
    const now = ctx.currentTime;
    if (now >= loopT0) loopOff = now - loopT0; // a streaming loop that hadn't started stays where it was
    cancelAnimationFrame(raf);
    // fade out over 40 ms, then stop: no pop
    const g = srcGain;
    if (g) {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + FADE_OUT);
    }
    for (const s of srcs) {
      try { s.stop(now + FADE_OUT + 0.01); } catch {}
      s.onended = () => s.disconnect();
    }
    if (g) setTimeout(() => g.disconnect(), (FADE_OUT + 0.1) * 1000);
    srcs = [];
    srcGain = null;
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
  const durationNow = async () => (isLoop() ? loopSeconds(cur) : audio.duration || 0);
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
    const dur = await loopSeconds(cur);
    const wasOn = loopOn;
    if (wasOn) pause();
    loopOff = f * dur;
    if (wasOn) play();
    else showProgress(loopOff, dur, true);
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
