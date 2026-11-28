// The technical jungle: vines grow in from both edges toward the center.
// Organic stems that sometimes snap into 45° circuit traces with solder pads,
// leaves, flowers, and data pulses running along the vines.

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

const COLORS = {
  stem: ['#4d5e26', '#5f6f2c', '#6f7a34', '#3f5a2a', '#5a4a2c'],
  stemBack: ['#2a3018', '#2f2a1a', '#262c17', '#33261a'],
  leaf: ['#5b6b2e', '#7a8a3a', '#3f5a2a', '#8f9a52', '#6b7f3a', '#9c8a3c', '#4f6b34'],
  leafBack: ['#2c3519', '#343a1d', '#2a2f1a', '#3a3420'],
  flowers: [
    { petal: '#f2c230', inner: '#e0a21e', core: '#6e2a10' }, // bright yellow
    { petal: '#f2c230', inner: '#e8b52a', core: '#3b1a0a' },
    { petal: '#9e1f1f', inner: '#6e1212', core: '#f2c230' }, // blood red
    { petal: '#7a1818', inner: '#4f0d0d', core: '#e9a23b' },
    { petal: '#6c2f73', inner: '#4a1d52', core: '#e9b949' }, // purple
    { petal: '#8a4b9a', inner: '#5e2a6a', core: '#f2c230' },
    { petal: '#c4572a', inner: '#8a3418', core: '#2a1608' }, // clay orange
  ],
  pad: '#c98a2b',
  trace: 'rgba(214, 150, 66, 0.85)',
  pulse: ['#f6d36b', '#ff9a4a', '#d07bd8', '#b8e07a'],
  spore: ['#f2c230', '#d9e07a', '#e9a23b', '#c58fd6', '#ecdfc4'],
};

export function startJungle(canvas) {
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, dpr = 1;
  let roots = [];
  let flat = [];
  let pulses = [];
  let spores = [];
  const t0 = performance.now();
  let lastPulse = 0, lastRegrow = 0;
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
    };
    let h = o.heading, circuit = 0, leafSide = Math.random() < 0.5 ? 1 : -1;
    const phase = rand(0, TAU);

    for (let i = 0; i < n; i++) {
      const t = i / n;
      const w = Math.max(0.8, o.width * Math.pow(1 - t, 0.75));
      v.pts.push({ x, y, w, h, c: circuit > 0 });

      if (i > 3) {
        if (circuit <= 0 && Math.random() < (depth ? 0.34 : 0.26)) {
          v.deco.push({
            i, type: 'leaf', side: leafSide,
            size: rand(7, 19) * (depth ? 1 : 1.1) * (1 - t * 0.35) * (gen ? 0.85 : 1),
            ratio: rand(0.28, 0.5),
            color: pick(depth ? COLORS.leaf : COLORS.leafBack),
            tilt: rand(0.6, 1.25), phase: rand(0, TAU),
          });
          leafSide *= -1;
        }
        if (depth && Math.random() < 0.008 + t * 0.018) {
          v.deco.push(makeFlower(i, rand(5, 9)));
        }
        if (gen < 2 && i > 8 && i < n - 12 && Math.random() < 0.028) {
          const bh = h + (Math.random() < 0.5 ? -1 : 1) * rand(0.55, 1.1);
          v.children.push(makeVine({
            x, y, heading: bh, side, depth, gen: gen + 1,
            length: (n - i) * step * rand(0.35, 0.7),
            width: w * 0.7,
            delay: o.delay + i / speed,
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
      if (depth && Math.random() < 0.55) v.deco.push(makeFlower(last, rand(8, 14)));
      else if (Math.random() < 0.5) v.deco.push({ i: last, type: 'pad', glow: 0 });
    }
    return v;
  }

  function makeFlower(i, size) {
    return {
      i, type: 'flower', size,
      petals: pick([5, 5, 6, 4, 7]),
      col: pick(COLORS.flowers),
      rot: rand(0, TAU), spin: rand(-0.06, 0.06),
      phase: rand(0, TAU), glow: 0,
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
    pulses = [];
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

    // copper overlay on circuit sections
    if (v.depth) {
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
        drawLeaf(ox, oy, x, y, a, d.size * g, d.ratio, d.color);
      } else if (d.type === 'pad') {
        baseXf(ox, oy);
        drawPad(x, y, d, v.depth);
      }
    }
    baseXf(ox, oy);

    for (const c of v.children) drawVine(c, t, ox, oy, alpha);

    // flowers on top
    ctx.globalAlpha = alpha;
    for (const d of v.deco) {
      if (d.type !== 'flower' || d.i >= prog) continue;
      const g = clamp((prog - d.i) / 22, 0, 1);
      drawFlower(P[2 * d.i], P[2 * d.i + 1], d, g, t);
    }
  }

  function drawLeaf(ox, oy, x, y, a, s, ratio, color) {
    if (s < 0.5) return;
    setXf(ox, oy, x, y, a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(s * 0.6, -s * ratio * 1.4, s * 1.7, 0);
    ctx.quadraticCurveTo(s * 0.6, s * ratio * 1.4, 0, 0);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.1, 0);
    ctx.lineTo(s * 1.45, 0);
    ctx.strokeStyle = 'rgba(18, 13, 9, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  function drawPad(x, y, d, depth) {
    const r = depth ? 3.4 : 2.6;
    if (d.glow > 0.02) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
      g.addColorStop(0, `rgba(246, 211, 107, ${0.6 * d.glow})`);
      g.addColorStop(1, 'rgba(246, 211, 107, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r * 5, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = depth ? COLORS.pad : '#5e4320';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#120d09';
    ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, TAU); ctx.fill();
  }

  function drawFlower(x, y, f, grow, t) {
    const s = f.size * grow * (reduce ? 1 : 1 + 0.06 * Math.sin(t * 1.4 + f.phase));
    if (s < 0.4) return;
    if (f.glow > 0.02) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, s * 4);
      g.addColorStop(0, hexA(f.col.petal, 0.55 * f.glow));
      g.addColorStop(1, hexA(f.col.petal, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, s * 4, 0, TAU); ctx.fill();
    }
    const rot = f.rot + (reduce ? 0 : t * f.spin);
    const step = TAU / f.petals;
    ctx.fillStyle = f.col.petal;
    for (let k = 0; k < f.petals; k++) {
      const a = rot + k * step;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * s * 0.72, y + Math.sin(a) * s * 0.72, s * 0.72, s * 0.38, a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = f.col.inner;
    for (let k = 0; k < f.petals; k++) {
      const a = rot + (k + 0.5) * step;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * s * 0.38, y + Math.sin(a) * s * 0.38, s * 0.4, s * 0.2, a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = f.col.core;
    ctx.beginPath(); ctx.arc(x, y, s * 0.3, 0, TAU); ctx.fill();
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

  // ---------- pulses (data running along the vines) ----------
  function spawnPulse() {
    const candidates = flat.filter((v) => v.depth && v.grown && v.alpha > 0.9 && v.pts.length > 20);
    if (!candidates.length) return;
    const v = pick(candidates);
    pulses.push({ v, pos: 0, speed: rand(28, 52), color: pick(COLORS.pulse) });
  }

  function drawPulses(dt, ox, oy) {
    baseXf(ox, oy);
    ctx.globalCompositeOperation = 'lighter';
    for (let k = pulses.length - 1; k >= 0; k--) {
      const p = pulses[k];
      const prev = p.pos;
      p.pos += p.speed * dt;
      const v = p.v;
      const last = v.pts.length - 1;
      for (const d of v.deco) {
        if (d.i > prev && d.i <= p.pos && (d.type === 'pad' || d.type === 'flower')) d.glow = 1;
      }
      if (p.pos >= last || !v.P) { pulses.splice(k, 1); continue; }
      const i = Math.floor(p.pos), f = p.pos - i;
      const x = v.P[2 * i] + (v.P[2 * i + 2] - v.P[2 * i]) * f;
      const y = v.P[2 * i + 1] + (v.P[2 * i + 3] - v.P[2 * i + 1]) * f;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 12);
      g.addColorStop(0, hexA(p.color, 0.9 * v.alpha));
      g.addColorStop(1, hexA(p.color, 0));
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 12, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function decayGlow(dt) {
    const k = Math.pow(0.12, dt);
    for (const v of flat) for (const d of v.deco) if (d.glow) d.glow *= k;
  }

  function drawSpores(t, dt) {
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
      pulses = pulses.filter((p) => flat.includes(p.v));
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

    // back layer moves less than front layer: depth as the jungle comes at you
    const bx = -mouse.nx * 5, by = -mouse.ny * 4;
    const fx = -mouse.nx * 16, fy = -mouse.ny * 10;
    for (const r of roots) if (!r.depth) drawVine(r, t, bx, by, 1);
    drawSpores(t, dt);
    for (const r of roots) if (r.depth) drawVine(r, t, fx, fy, 1);
    ctx.globalAlpha = 1;

    if (!reduce) {
      if (t - lastPulse > 0.32 && pulses.length < 22) { spawnPulse(); lastPulse = t; }
      drawPulses(dt, fx, fy);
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
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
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
