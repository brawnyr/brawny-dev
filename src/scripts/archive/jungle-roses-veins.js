// The technical jungle: vines grow in from both edges toward the center.
// Organic stems that sometimes snap into 45° circuit traces with solder pads,
// thorns, blade leaves, hazy underworld roses, and blood / magic breathing in every stem.

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

// Underworld palette: near-black stems with thorns, dark blade leaves,
// roses in blood, black-red, violet and ghost-pale, with blood + magic in the veins.
const COLORS = {
  stem: ['#4a3324', '#3b4a26', '#4d2a26', '#36422a', '#523326'],
  stemBack: ['#251e16', '#212619', '#2b1a1c', '#1f2318'],
  leaf: ['#3f5528', '#4d6030', '#33441f', '#5a5230', '#425a2c', '#4e3428'],
  leafBack: ['#232c18', '#2a221a', '#1f2717', '#2e1f1e'],
  // roses as hues that drift over time: blood, crimson, magenta, violet, indigo, ghost
  roses: [
    { hue: 352, sat: 88 }, { hue: 350, sat: 92 }, { hue: 340, sat: 80 },
    { hue: 318, sat: 85 }, { hue: 285, sat: 80 }, { hue: 268, sat: 85 },
    { hue: 205, sat: 45 },
  ],
  thorn: '#120b09',
  thornTip: '#7a3a36',
  pad: '#5a0a14',
  trace: 'rgba(150, 70, 190, 0.55)',
  pulse: [[255, 42, 61], [255, 42, 61], [180, 92, 255], [180, 92, 255], [143, 216, 255]],
  spore: ['#ff2a3d', '#b45cff', '#ff6b4a', '#8fd8ff', '#e6c7ff'],
};

// glowing blood / magic inside the stems: off for now, plain stems (revisit later)
const VEINS = false;
// roses and floating specks: off for now, just stems (revisit later)
const ROSES = false;
const SPORES = false;
// what runs inside the stems: mostly blood, some violet magic
const VEIN_HUES = [352, 348, 340, 355, 285, 272];

export function startJungle(canvas) {
  // main layer: stems, thorns, leaves. bloom layer (blurred + screen-blended via CSS):
  // the roses and the blood/magic streaks, so they read soft, hazy and glowing.
  const mainCtx = canvas.getContext('2d');
  const bloom = document.createElement('canvas');
  bloom.className = 'bloom';
  canvas.after(bloom);
  const bloomCtx = bloom.getContext('2d');
  let ctx = mainCtx;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, dpr = 1;
  let roots = [];
  let flat = [];
  let spores = [];
  const t0 = performance.now();
  let lastRegrow = 0;
  const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, nx: 0, ny: 0, tnx: 0, tny: 0 };

  const now = () => (reduce ? 1e5 : (performance.now() - t0) / 1000);
  const reach = () => (W < 700 ? 0.22 : W < 1100 ? 0.3 : 0.35);

  // ---------- generation ----------
  function makeVine(o) {
    const { side, depth, gen } = o;
    let { x, y } = o;
    const inward = side === 'L' ? 0 : Math.PI;
    const step = depth ? 7 : 6;
    const speed = rand(26, 44); // points per second
    const maxIn = W * reach() * (depth ? rand(0.65, 1.05) : rand(0.6, 1.1));
    const n = Math.floor(o.length / step);
    const v = {
      side, depth, gen, speed, delay: o.delay,
      color: pick(depth ? COLORS.stem : COLORS.stemBack),
      pts: [], deco: [], children: [], alpha: 1, dying: 0,
      // what flows inside: branches mostly carry their parent's blood or magic
      hue: o.hue ?? pick(VEIN_HUES),
      light: rand(52, 62),
      ph: rand(0, TAU),
    };
    let h = o.heading, circuit = 0, leafSide = Math.random() < 0.5 ? 1 : -1;
    const phase = rand(0, TAU);

    for (let i = 0; i < n; i++) {
      const t = i / n;
      const w = Math.max(0.8, o.width * Math.pow(1 - t, 0.75));
      v.pts.push({ x, y, w, h, c: circuit > 0 });

      if (i > 3) {
        // thorns: short, sharp, angled back toward the root
        if (i % 3 === 0 && Math.random() < 0.55) {
          v.deco.push({ i, type: 'thorn', side: Math.random() < 0.5 ? 1 : -1, size: rand(2.4, 5) * (0.55 + w / 7) });
        }
        if (circuit <= 0 && Math.random() < (depth ? 0.3 : 0.24)) {
          v.deco.push({
            i, type: 'leaf', side: leafSide,
            size: rand(8, 20) * (depth ? 1 : 1.1) * (1 - t * 0.35) * (gen ? 0.85 : 1),
            ratio: rand(0.16, 0.3), // narrow blades
            color: pick(depth ? COLORS.leaf : COLORS.leafBack),
            vein: depth && Math.random() < 0.35,
            tilt: rand(0.5, 1.1), phase: rand(0, TAU),
          });
          leafSide *= -1;
        }
        if (depth && Math.random() < 0.005 + t * 0.012) {
          v.deco.push(makeFlower(i, rand(14, 22)));
        }
        if (gen < 2 && i > 8 && i < n - 12 && Math.random() < 0.028) {
          const bh = h + (Math.random() < 0.5 ? -1 : 1) * rand(0.55, 1.1);
          v.children.push(makeVine({
            x, y, heading: bh, side, depth, gen: gen + 1,
            length: (n - i) * step * rand(0.35, 0.7),
            width: w * 0.7,
            delay: o.delay + i / speed,
            hue: Math.random() < 0.8 ? v.hue : pick(VEIN_HUES),
          }));
        }
      }

      // steering
      if (circuit > 0) {
        circuit--;
        if (circuit === 0) v.deco.push({ i, type: 'pad', glow: 0 });
      } else {
        h += rand(-0.17, 0.17) + Math.sin(i * 0.13 + phase) * 0.05;
        if (i > 6 && Math.random() < 0.03) {
          // snap into a circuit trace on the 45° grid
          let rel = Math.round(angDiff(h, inward) / (Math.PI / 4)) * (Math.PI / 4);
          rel = clamp(rel, -Math.PI / 2, Math.PI / 2);
          h = inward + rel;
          circuit = rand(6, 18) | 0;
          v.deco.push({ i, type: 'pad', glow: 0 });
        }
        const dev = angDiff(h, inward);
        if (Math.abs(dev) > 1.2) h = inward + Math.sign(dev) * 1.2;
      }

      x += Math.cos(h) * step;
      y += Math.sin(h) * step;
      const inDist = side === 'L' ? x : W - x;
      if (inDist > maxIn || y < -60 || y > H + 60) break;
    }

    const last = v.pts.length - 1;
    if (last > 4) {
      if (depth && Math.random() < 0.55) v.deco.push(makeFlower(last, rand(20, 30)));
      else if (Math.random() < 0.5) v.deco.push({ i: last, type: 'pad', glow: 0 });
    }
    return v;
  }

  // an underworld rose: spiky sepals, pointed outer petals, cupped middle,
  // a tight spiral heart that beats with blood or magic
  function makeFlower(i, size) {
    const col = pick(COLORS.roses);
    return {
      i, type: 'flower', size, hue: col.hue + rand(-8, 8), sat: col.sat,
      petals: pick([5, 5, 6]),
      sepals: pick([5, 6, 7]),
      rot: rand(0, TAU), spin: rand(-0.04, 0.04),
      phase: rand(0, TAU),
      beat: rand(0.11, 0.17), // breaths per second
      glow: 0,
    };
  }

  function makeRoot(side, y, depth, delay) {
    const x = side === 'L' ? rand(-30, -4) : W + rand(4, 30);
    const inward = side === 'L' ? 0 : Math.PI;
    const toCenter = Math.atan2((H * 0.45 - y) * 0.5, W * 0.5 - x);
    let heading = toCenter + rand(-0.4, 0.4);
    const dev = angDiff(heading, inward);
    if (Math.abs(dev) > 1.0) heading = inward + Math.sign(dev) * 1.0;
    return makeVine({
      x, y, heading, side, depth, gen: 0,
      length: W * reach() * rand(1.1, 1.6),
      width: depth ? rand(3.6, 6.5) : rand(5, 9),
      delay,
    });
  }

  function flatten() {
    flat = [];
    const walk = (v) => { flat.push(v); v.children.forEach(walk); };
    roots.forEach(walk);
  }

  function build(grown) {
    roots = [];
    const t = now();
    for (const side of ['L', 'R']) {
      for (const depth of [0, 1]) {
        const count = clamp(Math.round(H / (depth ? 85 : 70)), 5, 16);
        for (let k = 0; k < count; k++) {
          const y = ((k + rand(0.1, 0.9)) / count) * H;
          const delay = grown ? t - 999 : t + rand(0, 1.6) + (depth ? 0.3 : 0);
          roots.push(makeRoot(side, y, depth, delay));
        }
      }
    }
    flatten();
    spores = Array.from({ length: Math.round(clamp(W * H / 26000, 20, 70)) }, makeSpore);
  }

  function makeSpore() {
    const left = Math.random() < 0.5;
    const span = W * reach() * 1.1;
    return {
      x: left ? rand(0, span) : W - rand(0, span),
      y: rand(0, H),
      vx: rand(-4, 4), vy: rand(-8, -2),
      r: rand(0.6, 2),
      color: pick(COLORS.spore),
      phase: rand(0, TAU), freq: rand(0.6, 2),
    };
  }

  // ---------- motion field ----------
  let sx = 0, sy = 0;
  function sway(x, y, t, side) {
    const inDist = side === 'L' ? x : W - x;
    const f = Math.pow(clamp(inDist / (W * reach()), 0, 1), 1.4);
    sx = (Math.sin(t * 0.55 + y * 0.008) * 9 + Math.sin(t * 1.3 + x * 0.02) * 2.5) * f;
    sy = Math.cos(t * 0.45 + x * 0.01) * 6 * f;
    // the whole jungle breathes: a slow inhale toward the center, exhale back out
    const breath = Math.sin(t * TAU * 0.11);
    sx += (side === 'L' ? 1 : -1) * breath * 5 * f;
    sy += ((y - H * 0.5) / H) * breath * 6 * f;
    const mx = x - mouse.x, my = y - mouse.y;
    const d2 = mx * mx + my * my;
    if (d2 < 25600) {
      const d = Math.sqrt(d2) || 1;
      const p = (1 - d / 160) ** 2 * 28 * (0.3 + f);
      sx += (mx / d) * p;
      sy += (my / d) * p;
    }
  }

  // ---------- drawing ----------
  function computePositions(v, t, n) {
    if (!v.P || v.P.length < v.pts.length * 2) v.P = new Float32Array(v.pts.length * 2);
    const P = v.P;
    const still = reduce;
    for (let i = 0; i < n; i++) {
      const p = v.pts[i];
      if (still) { P[2 * i] = p.x; P[2 * i + 1] = p.y; continue; }
      sway(p.x, p.y, t, v.side);
      P[2 * i] = p.x + sx;
      P[2 * i + 1] = p.y + sy;
    }
  }

  function setXf(ox, oy, x, y, a) {
    const c = Math.cos(a) * dpr, s = Math.sin(a) * dpr;
    ctx.setTransform(c, s, -s, c, (x + ox) * dpr, (y + oy) * dpr);
  }
  function baseXf(ox, oy) {
    ctx.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
  }

  function drawVine(v, t, ox, oy, parentAlpha) {
    const prog = (t - v.delay) * v.speed;
    if (prog <= 0) return;
    const total = v.pts.length;
    const whole = Math.min(total, Math.floor(prog) + 1);
    v.grown = prog >= total - 1;
    computePositions(v, t, Math.min(total, whole + 1));
    const P = v.P;
    const alpha = parentAlpha * v.alpha;
    if (alpha <= 0.01) return;

    // blood / magic always living inside the stem, on the hazy bloom layer
    if (VEINS) {
      ctx = bloomCtx;
      baseXf(ox, oy);
      drawVein(v, P, whole, t, alpha);
      ctx = mainCtx;
    }
    ctx.globalAlpha = alpha * (v.depth ? 1 : 0.75);
    baseXf(ox, oy);

    // stem — chunks of constant width for a taper
    ctx.strokeStyle = v.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const frac = prog - Math.floor(prog);
    for (let i = 0; i < whole - 1; i += 3) {
      const end = Math.min(i + 3, whole - 1);
      ctx.beginPath();
      ctx.moveTo(P[2 * i], P[2 * i + 1]);
      for (let k = i + 1; k <= end; k++) ctx.lineTo(P[2 * k], P[2 * k + 1]);
      if (end === whole - 1 && whole < total) {
        // smoothly growing tip
        const ax = P[2 * end], ay = P[2 * end + 1];
        ctx.lineTo(ax + (P[2 * end + 2] - ax) * frac, ay + (P[2 * end + 3] - ay) * frac);
      }
      ctx.lineWidth = v.pts[i].w;
      ctx.stroke();
    }

    // trace overlay on circuit sections (off with the other colors for now)
    if (VEINS && v.depth) {
      ctx.strokeStyle = COLORS.trace;
      ctx.lineWidth = 1;
      let open = false;
      ctx.beginPath();
      for (let i = 1; i < whole; i++) {
        if (v.pts[i].c && v.pts[i - 1].c) {
          if (!open) { ctx.moveTo(P[2 * i - 2], P[2 * i - 1]); open = true; }
          ctx.lineTo(P[2 * i], P[2 * i + 1]);
        } else open = false;
      }
      ctx.stroke();
    }

    // leaves + pads
    for (const d of v.deco) {
      if (d.type === 'flower' || d.i >= prog) continue;
      const x = P[2 * d.i], y = P[2 * d.i + 1];
      if (d.type === 'leaf') {
        const g = clamp((prog - d.i) / 14, 0, 1);
        const a = v.pts[d.i].h + d.side * d.tilt + (reduce ? 0 : Math.sin(t * 1.2 + d.phase) * 0.14);
        drawLeaf(ox, oy, x, y, a, d.size * g, d.ratio, d.color, d.vein);
      } else if (d.type === 'thorn') {
        baseXf(ox, oy);
        drawThorn(x, y, v.pts[d.i].h, d, v.pts[d.i].w);
      }
    }
    baseXf(ox, oy);

    for (const c of v.children) drawVine(c, t, ox, oy, alpha);

    // roses go on the hazy bloom layer
    if (!ROSES) return;
    ctx = bloomCtx;
    baseXf(ox, oy);
    ctx.globalAlpha = alpha;
    for (const d of v.deco) {
      if (d.type !== 'flower' || d.i >= prog) continue;
      const g = clamp((prog - d.i) / 22, 0, 1);
      drawFlower(P[2 * d.i], P[2 * d.i + 1], d, g, t);
    }
    ctx.globalAlpha = 1;
    ctx = mainCtx;
  }

  function drawLeaf(ox, oy, x, y, a, s, ratio, color, vein) {
    if (s < 0.5) return;
    setXf(ox, oy, x, y, a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(s * 0.5, -s * ratio * 1.6, s * 1.9, 0);
    ctx.quadraticCurveTo(s * 0.5, s * ratio * 1.6, 0, 0);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.1, 0);
    ctx.lineTo(s * 1.6, 0);
    ctx.strokeStyle = vein ? 'rgba(176, 22, 43, 0.65)' : 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // a thorn: dark, sharp, leaning back toward the root
  function drawThorn(x, y, h, d, stemW) {
    const a = h + d.side * (Math.PI / 2 + 0.5);
    const s = d.size;
    const bx = Math.cos(h) * s * 0.38, by = Math.sin(h) * s * 0.38;
    const nx = Math.cos(a), ny = Math.sin(a);
    const ox = nx * stemW * 0.4, oy = ny * stemW * 0.4;
    const tx = x + ox + nx * s * 1.5, ty = y + oy + ny * s * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + ox - bx, y + oy - by);
    ctx.quadraticCurveTo(x + ox + nx * s * 0.5, y + oy + ny * s * 0.5, tx, ty);
    ctx.lineTo(x + ox + bx, y + oy + by);
    ctx.closePath();
    ctx.fillStyle = COLORS.thorn;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + ox + nx * s * 0.9, y + oy + ny * s * 0.9);
    ctx.lineTo(tx, ty);
    ctx.strokeStyle = COLORS.thornTip;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }

  // the vein inside a stem: glows the whole length, throbs with one shared
  // heartbeat, brightness drifts slowly along it, hue wanders between blood and magic
  function drawVein(v, P, n, t, alpha) {
    if (n < 2) return;
    ctx.lineCap = 'butt'; // round caps overlap at joins and bead up into dots
    ctx.lineJoin = 'round';
    const base = alpha * (v.depth ? 0.34 : 0.16);
    for (let i = 0; i < n - 1; i += 3) {
      const end = Math.min(i + 3, n - 1);
      const flow = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(i * 0.1 - t * 0.7 + v.ph);
      const breath = reduce ? 0.4 : heartbeat(t, { beat: SHARED_BEAT.beat, phase: v.ph * 0.35 + i * 0.012 });
      const a = base * (0.45 + 0.25 * flow + 0.35 * breath);
      const hue = v.hue + 24 * Math.sin(i * 0.025 + t * 0.18 + v.ph);
      ctx.strokeStyle = `hsla(${hue | 0}, 95%, ${v.light}%, ${a.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.9, v.pts[i].w * 0.55);
      ctx.beginPath();
      ctx.moveTo(P[2 * i], P[2 * i + 1]);
      for (let k = i + 1; k <= end; k++) ctx.lineTo(P[2 * k], P[2 * k + 1]);
      ctx.stroke();
    }
  }

  // heartbeat: a "lub" and a softer "dub"
  const gauss = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  const SHARED_BEAT = { beat: 0.14, phase: 0 };
  // slow, smooth breathing (no flashing): eased sine, ~6-8s per breath
  function heartbeat(t, f) {
    if (reduce) return 0.4;
    const b = 0.5 + 0.5 * Math.sin(t * f.beat * TAU + f.phase);
    return b * b * (3 - 2 * b);
  }

  function petalPath(x, y, a, len, width, base) {
    const tx = x + Math.cos(a) * len, ty = y + Math.sin(a) * len;
    const bx = x + Math.cos(a) * base, by = y + Math.sin(a) * base;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(x + Math.cos(a - width) * len * 0.78, y + Math.sin(a - width) * len * 0.78, tx, ty);
    ctx.quadraticCurveTo(x + Math.cos(a + width) * len * 0.78, y + Math.sin(a + width) * len * 0.78, bx, by);
  }

  // a soft, hazy, psychedelic rose: translucent petal rings (no outlines) that
  // build up density, hues drifting over time, breathing open and closed, a glowing
  // heart that beats. Drawn on the blurred bloom layer so the edges melt.
  function drawFlower(x, y, f, grow, t) {
    const beat = heartbeat(t, f);
    const breathe = reduce ? 0 : Math.sin(t * 0.55 + f.phase) * 0.07;
    const s = f.size * grow * (1 + breathe + 0.04 * beat + 0.1 * f.glow);
    if (s < 0.5) return;
    const h = f.hue + (reduce ? 0 : Math.sin(t * 0.22 + f.phase) * 30);
    const sat = f.sat;
    const I = Math.min(1.3, 0.45 + 0.35 * beat + f.glow);
    const rot = f.rot + (reduce ? 0 : t * f.spin);
    const n = f.petals, step = TAU / n;

    // haze, split into two hues a hair apart for a psychedelic fringe
    ctx.globalCompositeOperation = 'lighter';
    for (const [dx, dh] of [[-1.2, 40], [1.2, -40]]) {
      const hz = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, s * 3);
      hz.addColorStop(0, `hsla(${h + dh}, ${sat}%, 55%, ${0.16 * I})`);
      hz.addColorStop(1, `hsla(${h + dh}, ${sat}%, 40%, 0)`);
      ctx.fillStyle = hz;
      ctx.beginPath(); ctx.arc(x + dx, y, s * 3, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';

    // faint spiky sepals
    ctx.fillStyle = `hsla(${h + 70}, 45%, 32%, 0.3)`;
    for (let k = 0; k < f.sepals; k++) {
      petalPath(x, y, rot + 0.3 + (k * TAU) / f.sepals, s * 1.65, 0.1, 0);
      ctx.fill();
    }

    // translucent petal rings; the inner one turns against the outer
    const rings = [
      { n, len: 1.22, w: 0.64, dh: 22, l: 36, a: 0.5, rot: rot },
      { n, len: 0.92, w: 0.74, dh: 0, l: 46, a: 0.55, rot: rot + step / 2 },
      { n: 4, len: 0.6, w: 0.85, dh: -22, l: 58, a: 0.6, rot: -rot * 1.4 + 0.4 },
    ];
    for (const r of rings) {
      ctx.fillStyle = `hsla(${h + r.dh}, ${sat}%, ${r.l}%, ${r.a})`;
      const st = TAU / r.n;
      for (let k = 0; k < r.n; k++) {
        petalPath(x, y, r.rot + k * st, s * r.len, r.w, 0);
        ctx.fill();
      }
    }

    // glowing, beating heart
    ctx.globalCompositeOperation = 'lighter';
    const heart = ctx.createRadialGradient(x, y, 0, x, y, s * 0.75);
    heart.addColorStop(0, `hsla(${h - 30}, 100%, 72%, ${Math.min(1, 0.7 * I)})`);
    heart.addColorStop(0.5, `hsla(${h - 10}, 100%, 55%, ${0.35 * I})`);
    heart.addColorStop(1, `hsla(${h}, 100%, 45%, 0)`);
    ctx.fillStyle = heart;
    ctx.beginPath(); ctx.arc(x, y, s * 0.75, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  const hexCache = new Map();
  function hexA(hex, a) {
    let rgb = hexCache.get(hex);
    if (!rgb) {
      const n = parseInt(hex.slice(1), 16);
      rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
      hexCache.set(hex, rgb);
    }
    return `rgba(${rgb}, ${a})`;
  }

  function decayGlow(dt) {
    const k = Math.pow(0.12, dt);
    for (const v of flat) for (const d of v.deco) if (d.glow) d.glow *= k;
  }

  function drawSpores(t, dt) {
    if (!SPORES) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const s of spores) {
      if (!reduce) {
        s.x += (s.vx + Math.sin(t * 0.7 + s.phase) * 6) * dt;
        s.y += s.vy * dt;
        if (s.y < -10) { Object.assign(s, makeSpore()); s.y = H + 10; }
      }
      const a = 0.15 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.freq + s.phase));
      ctx.globalAlpha = a;
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- lifecycle ----------
  function regrowOne(t) {
    const candidates = roots.filter((r) => !r.dying && r.grown);
    if (!candidates.length) return;
    const r = pick(candidates);
    r.dying = t;
  }

  function updateDying(t) {
    let changed = false;
    for (let k = 0; k < roots.length; k++) {
      const r = roots[k];
      if (!r.dying) continue;
      r.alpha = clamp(1 - (t - r.dying) / 4, 0, 1);
      if (r.alpha <= 0) {
        const y = clamp(r.pts[0].y + rand(-40, 40), 0, H);
        roots[k] = makeRoot(r.side, y, r.depth, t + rand(0, 1));
        changed = true;
      }
    }
    if (changed) {
      flatten();
    }
  }

  let lastT = now();
  function frame() {
    const t = now();
    const dt = Math.min(0.05, t - lastT);
    lastT = t;

    mouse.x += (mouse.tx - mouse.x) * 0.12;
    mouse.y += (mouse.ty - mouse.y) * 0.12;
    mouse.nx += (mouse.tnx - mouse.nx) * 0.05;
    mouse.ny += (mouse.tny - mouse.ny) * 0.05;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // tracers: the bloom layer fades instead of clearing, so anything that moves
    // leaves a soft creamy smear behind it
    bloomCtx.setTransform(1, 0, 0, 1, 0, 0);
    if (reduce) bloomCtx.clearRect(0, 0, bloom.width, bloom.height);
    else {
      bloomCtx.globalCompositeOperation = 'destination-out';
      bloomCtx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      bloomCtx.fillRect(0, 0, bloom.width, bloom.height);
      bloomCtx.globalCompositeOperation = 'source-over';
    }

    // back layer moves less than front layer: depth as the jungle comes at you
    const bx = -mouse.nx * 5, by = -mouse.ny * 4;
    const fx = -mouse.nx * 16, fy = -mouse.ny * 10;
    for (const r of roots) if (!r.depth) drawVine(r, t, bx, by, 1);
    drawSpores(t, dt);
    for (const r of roots) if (r.depth) drawVine(r, t, fx, fy, 1);
    ctx.globalAlpha = 1;

    if (!reduce) {
      decayGlow(dt);
      if (t - lastRegrow > 9) { regrowOne(t); lastRegrow = t; }
      updateDying(t);
      requestAnimationFrame(frame);
    }
  }

  function resize(grown) {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = bloom.width = Math.round(W * dpr);
    canvas.height = bloom.height = Math.round(H * dpr);
    build(grown);
    if (reduce) frame();
  }

  let resizeTimer = 0;
  let lastW = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      // mobile URL bars change height constantly; only rebuild on real changes
      if (Math.abs(canvas.clientWidth - lastW) < 2 && Math.abs(canvas.clientHeight - H) < 120) return;
      lastW = canvas.clientWidth;
      resize(true);
    }, 180);
  });

  window.addEventListener('pointermove', (e) => {
    mouse.tx = e.clientX;
    mouse.ty = e.clientY;
    mouse.tnx = (e.clientX / W) * 2 - 1;
    mouse.tny = (e.clientY / H) * 2 - 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => {
    mouse.tx = mouse.ty = -9999;
    mouse.tnx = mouse.tny = 0;
  });

  lastW = canvas.clientWidth;
  resize(false);
  if (!reduce) requestAnimationFrame(frame);
}
