// what's this note? A spot lights up on the neck; tap the note. Notes you miss come back sooner.

import { subscribe, reduceMotion } from '../ticker.js';
import { PixelText, ICONS } from '../pixeltext.js';
import { tap } from '../haptic.js';
import { Neck, shapeOf, FRETS, GREEN, RED, BONE } from './neck.js';

const SHARP = ['c', 'c♯', 'd', 'd♯', 'e', 'f', 'f♯', 'g', 'g♯', 'a', 'a♯', 'b'];
const FLATN = ['', 'd♭', '', 'e♭', '', '', 'g♭', '', 'a♭', '', 'b♭', ''];
const OPEN = [40, 45, 50, 55, 59, 64]; // e a d g b e, low to high (midi)
const name = (pc) => (FLATN[pc] ? `${SHARP[pc]}/${FLATN[pc]}` : SHARP[pc]);
const DIM = [185, 171, 142];

// ---- little static pixel labels for the keys and options (3px cells, the bitmap font) ----
function paint(canvas, shapes, cell, color) {
  // shapes: one per line, centred
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cols = Math.max(...shapes.map((s) => s.cols)), rows = shapes.length * 8 + (shapes.length - 1) * 3;
  const L = Math.round(cell * dpr), g = L >= 3 ? 1 : 0;
  canvas.width = cols * L; canvas.height = rows * L;
  canvas.style.width = `${(cols * L) / dpr}px`; canvas.style.height = `${(rows * L) / dpr}px`;
  const x = canvas.getContext('2d');
  x.clearRect(0, 0, canvas.width, canvas.height);
  x.fillStyle = `rgb(${color[0]},${color[1]},${color[2]})`;
  shapes.forEach((s, li) => {
    const ox = Math.floor((cols - s.cols) / 2), oy = li * 11;
    for (const [px, py] of s.pts) x.fillRect((ox + px) * L, (oy + py) * L, L - g, L - g);
  });
}
const icon = (rows) => ({ pts: rows.flatMap((r, y) => [...r].map((c, x) => (c === '#' ? [x, y] : null)).filter(Boolean)), cols: rows[0].length, rows: rows.length });
const SPEAKER_ON = icon(['...#.....', '..##..#..', '####...#.', '####.#.#.', '####...#.', '..##..#..', '...#.....']);
const SPEAKER_OFF = icon(['...#.....', '..##.....', '####.#.#.', '####..#..', '####.#.#.', '..##.....', '...#.....']);

// ---- the answer sound: not the note itself, just right or wrong ----
// right = a bright little fifth going up (G → D, with a shimmer); wrong = a sour "bwomp" sagging down
let ac = null;
function chime(right) {
  try {
    ac ||= new AudioContext();
    if (ac.state === 'suspended') ac.resume();
    const t0 = ac.currentTime + 0.01, out = ac.createGain();
    out.gain.value = 0.2; out.connect(ac.destination);
    const note = (hz, at, dur, type, peak, to = out) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(to); o.start(at); o.stop(at + dur + 0.02);
    };
    if (right) {
      note(784, t0, 0.16, 'triangle', 0.9);
      note(1175, t0 + 0.08, 0.38, 'triangle', 1);
      note(2349, t0 + 0.08, 0.22, 'sine', 0.18);
    } else {
      // two notes a hair apart (so they sour against each other) sagging down an octave, getting muffled
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t0); lp.frequency.exponentialRampToValueAtTime(220, t0 + 0.45);
      lp.connect(out);
      for (const [hz, peak] of [[196, 0.6], [185, 0.5]]) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(hz, t0); o.frequency.exponentialRampToValueAtTime(hz / 2, t0 + 0.42);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.48);
        o.connect(g).connect(lp); o.start(t0); o.stop(t0 + 0.5);
      }
    }
  } catch { /* no audio: fine */ }
}

// ---- the page ----
export function startNotes(root) {
  const $ = (s) => root.querySelector(s);
  const KEY = 'brawny-notes';
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  store.range ||= 12; store.sound ??= true; store.w ||= {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };

  const neck = new Neck($('#neck'));
  subscribe(neck);
  // drag / pinch / wheel to move around the guitar; where you leave it is kept
  neck.setView(store.view);
  neck.controls($('.view'), (v) => { store.view = v; save(); });
  addEventListener('resize', () => { neck.size(); neck.aim(cur.fret, store.range); });

  // home arrow: the same kinetic arrows as the player's
  const homePix = new PixelText($('.home .icon'), { cell: 3, glyph: 11, pad: 16, repel: 0.6, embers: 0.4, idleWarm: 0, ignite: 0.25, alive: 1 });
  homePix.setShape('left', ICONS.left(), 10, 11);
  $('.home').addEventListener('click', () => tap(10));

  // keys: naturals along the bottom, sharps / flats between them above, like a keyboard
  const keys = [];
  for (let pc = 0; pc < 12; pc++) {
    const b = document.createElement('button');
    b.className = FLATN[pc] ? 'key black' : 'key';
    b.dataset.pc = pc;
    b.style.gridColumn = `${[1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13][pc]} / span 2`;
    b.setAttribute('aria-label', FLATN[pc] ? `${SHARP[pc][0]} sharp or ${FLATN[pc][0]} flat` : SHARP[pc]);
    const c = document.createElement('canvas'); b.append(c);
    b.lines = FLATN[pc] ? [shapeOf(SHARP[pc]), shapeOf(FLATN[pc])] : [shapeOf(SHARP[pc])];
    b.cellSize = FLATN[pc] ? 3 : 4;
    b.state = '';
    keys[pc] = b;
    (FLATN[pc] ? $('.sharps') : $('.naturals')).append(b);
    b.addEventListener('click', () => answer(pc));
    b.addEventListener('pointerenter', () => { b.hover = true; paintKey(b); });
    b.addEventListener('pointerleave', () => { b.hover = false; paintKey(b); });
  }
  function paintKey(b) {
    // green = right (or the right answer, shown when you missed), red = the wrong one you hit
    const col = b.state === 'right' || b.state === 'answer' ? GREEN : b.state === 'wrong' ? RED : b.hover ? BONE : DIM;
    paint(b.firstChild, b.lines, b.cellSize, col);
    b.classList.toggle('lit', b.state === 'right' || b.state === 'answer');
    b.classList.toggle('wrong', b.state === 'wrong');
  }
  keys.forEach(paintKey);

  // options: the frets asked (0-12 or the whole neck) and the sound
  const rangeBtn = $('.range'), soundBtn = $('.sound');
  const paintOpts = () => {
    paint(rangeBtn.firstChild, [shapeOf(`0-${store.range}`)], 3, BONE);
    rangeBtn.setAttribute('aria-label', `Frets 0 to ${store.range}`);
    paint(soundBtn.firstChild, [store.sound ? SPEAKER_ON : SPEAKER_OFF], 3, store.sound ? BONE : DIM);
    soundBtn.setAttribute('aria-label', store.sound ? 'Sound on' : 'Sound off');
  };
  paintOpts();
  rangeBtn.addEventListener('click', () => { store.range = store.range === 12 ? FRETS : 12; save(); paintOpts(); if (!busy) ask(); });
  soundBtn.addEventListener('click', () => { store.sound = !store.sound; save(); paintOpts(); });

  // ---- asking ----
  let cur = { string: 0, fret: 0 }, busy = false, last = '';
  const id = (s, f) => `${s}-${f}`;
  function pick() {
    const all = [];
    let total = 0;
    for (let s = 0; s < 6; s++) for (let f = 0; f <= store.range; f++) {
      if (id(s, f) === last) continue;
      const w = store.w[id(s, f)] ?? 1;
      all.push([s, f, w]); total += w;
    }
    let r = Math.random() * total;
    for (const [s, f, w] of all) if ((r -= w) <= 0) return { string: s, fret: f };
    return { string: all[0][0], fret: all[0][1] };
  }
  function ask() {
    cur = pick();
    last = id(cur.string, cur.fret);
    neck.spot = cur; neck.mood = 'ask';
    neck.aim(cur.fret, store.range);
    neck.setLabel('?', BONE);
    keys.forEach((b) => { b.state = ''; paintKey(b); });
    $('#say').textContent = `string ${6 - cur.string}, fret ${cur.fret}`;
    busy = false;
  }
  function answer(pc) {
    if (busy) return;
    busy = true;
    const truth = (OPEN[cur.string] + cur.fret) % 12;
    const right = pc === truth, k = id(cur.string, cur.fret);
    const w = store.w[k] ?? 1;
    store.w[k] = right ? Math.max(1, w * 0.6) : Math.min(9, w + 3);
    if (store.w[k] === 1) delete store.w[k];
    save();
    keys[pc].state = right ? 'right' : 'wrong'; paintKey(keys[pc]);
    if (!right) { keys[truth].state = 'answer'; paintKey(keys[truth]); }
    neck.mood = right ? 'right' : 'wrong';
    neck.setLabel(name(truth), right ? GREEN : RED);
    neck.pluck = { string: cur.string, fret: cur.fret, t: neck.t };
    if (store.sound) chime(right);
    $('#say').textContent = right ? `yes, ${name(truth)}` : `no, it's ${name(truth)}`;
    setTimeout(ask, right ? (reduceMotion ? 700 : 950) : 1900);
  }

  // a computer keyboard works too: a–g, shift for the sharp
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const i = 'cdefgab'.indexOf(e.key.toLowerCase());
    if (i < 0) return;
    const pc = [0, 2, 4, 5, 7, 9, 11][i] + (e.shiftKey ? 1 : 0);
    if (FLATN[pc % 12] || !e.shiftKey) answer(pc % 12);
  });

  ask();
}
