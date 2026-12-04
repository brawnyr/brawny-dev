// The guitar as a solid thing in a space: a body with thickness and rounded edges, a neck with a
// round back, a headstock, hardware standing up off them, strings over the top. It's posed the way it
// sits in your lap (neck off to the left and climbing a little, the top tipped back toward you), and
// a camera you move freely looks at it: from the chair (a bird's eye view, the default), from the
// front, from behind, close in or far out. Modelled on the user's own guitar (photos 2026-12-03): a
// strat in green metal-flake paint, white pearl pickguard, two chrome-covered humbuckers, white strat
// knobs (volume, tone, tone), a 5-way blade, a chrome 2-point bridge, a football jack, a rosewood
// board with pearl blocks on a maple neck (skunk stripe down the back), six tuners in a row.
//
// Drawn on a coarse grid and blown up into square pixels. No gap between them: on a solid neck a gap
// reads as a black mesh, and it only showed on high-density (phone) screens anyway. The labels and
// fret numbers keep the site's gapped pixels. Its own renderer, made for this page only: it shares
// nothing with pixeltext.js / the jungle except the ticker (read-only) and the bitmap font.

import { glyph } from '../pixelfont.js';
import { reduceMotion } from '../ticker.js';

// ---- the guitar's own measurements (inches) ----
// u runs along the strings (nut 0 → saddles S), v across them (+ toward the low e, the edge on top
// when it's in your lap), w out of the top (the fretboard's surface is w = 0).
const S = 25.5;
export const fretU = (n) => S * (1 - 2 ** (-n / 12));
export const FRETS = 22;
const BOARD_END = fretU(FRETS) + 0.35;
const hw = (u) => 0.84 + 0.27 * Math.min(1, Math.max(0, u / BOARD_END)); // fretboard half width
const sw = (u) => 0.70 + 0.33 * Math.min(1, u / S);                        // string spread, half
export const stringV = (i, u) => sw(u) * (1 - (2 * i) / 5);               // 0 = low e .. 5 = high e
export function spotU(fret) { // where a finger goes: just behind the fret wire; open strings past the nut
  return fret === 0 ? -0.45 : fretU(fret - 1) * 0.36 + fretU(fret) * 0.64;
}
const STRING_W = 0.12;                  // strings sit this far over the board
const GAUGE = [0.046, 0.036, 0.026, 0.017, 0.013, 0.010]; // a set of 10s, inches: low e (wound) .. high e
const TOP = -0.5, BACK = -2.25;          // the body's top and back
const HEAD_TOP = -0.22, HEAD_BACK = -0.75;
const SPOT_R = 0.17;
const INLAYS = [[1, 21, 26], [3, 22, 22], [5, 24, 20], [7, 26, 17], [9, 27, 14], [12, 29, 10], [15, 31, 8], [17, 32, 6], [19, 32, 5], [21, 34, 4]];
const SIDE = [3, 5, 7, 9, 12, 15, 17, 19, 21];

// ---- small vector helpers ----
const deg = Math.PI / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---- posing it in the room: X right, Y up, Z forward (away from you, toward the audience) ----
// start with the neck pointing left (body on your right), the low e edge up, the top facing forward;
// then the neck climbs a little toward the headstock, the top tips back toward you, and the
// headstock swings a little forward
const ALPHA = 12 * deg, TAU = 48 * deg, BETA = 16 * deg;
const rx = (p, a) => [p[0], p[1] * Math.cos(a) + p[2] * Math.sin(a), -p[1] * Math.sin(a) + p[2] * Math.cos(a)];
const ry = (p, a) => [p[0] * Math.cos(a) - p[2] * Math.sin(a), p[1], p[0] * Math.sin(a) + p[2] * Math.cos(a)];
const pose = (p) => ry(rx(p, TAU), BETA);
const AX_U = pose([-Math.cos(ALPHA), -Math.sin(ALPHA), 0]); // toward the body: right and a bit down
const AX_V = pose([-Math.sin(ALPHA), Math.cos(ALPHA), 0]);  // toward the low e edge
const AX_W = pose([0, 0, 1]);                               // out of the top
const CENTER = [9.3, 0, -0.35]; // the middle of the neck
const toWorld = (u, v, w) => {
  const a = u - CENTER[0], b = v - CENTER[1], c = w - CENTER[2];
  return [a * AX_U[0] + b * AX_V[0] + c * AX_W[0], a * AX_U[1] + b * AX_V[1] + c * AX_W[1], a * AX_U[2] + b * AX_V[2] + c * AX_W[2]];
};
const dirWorld = (u, v, w) => norm([u * AX_U[0] + v * AX_V[0] + w * AX_W[0], u * AX_U[1] + v * AX_V[1] + w * AX_W[1], u * AX_U[2] + v * AX_V[2] + w * AX_W[2]]);
const toModel = (p) => [dot(p, AX_U) + CENTER[0], dot(p, AX_V) + CENTER[1], dot(p, AX_W) + CENTER[2]];

const LIGHT = norm([0.35, 0.85, 0.4]); // from above, a little to the right and in front

// ---- colours ----
const C = {
  body: [30, 112, 88], bodySide: [26, 100, 79], bodyBack: [28, 106, 84], sparkle: [214, 246, 230],
  guard: [228, 225, 215], pearlHi: [240, 238, 231], pearlLo: [217, 213, 203], guardLine: [52, 52, 50], guardEdge: [120, 118, 112], /* the bevelled edge shows the black ply */ pearlGlint: [255, 255, 250],
  board: [76, 44, 36], boardSide: [60, 36, 28], skunk: [104, 70, 48], maple: [206, 168, 112], head: [222, 190, 136],
  fret: [200, 194, 180], nut: [238, 232, 214], inlay: [234, 232, 222],
  chrome: [206, 208, 212], chromeSide: [150, 152, 158], chromeHi: [255, 255, 255], chromeLo: [78, 82, 90],
  pole: [64, 64, 68], screw: [200, 200, 196], slot: [34, 32, 30],
  knob: [236, 234, 224], knobDark: [206, 204, 194], knobTop: [248, 246, 238], skirt: [228, 226, 216], skirtTop: [240, 238, 228],
  wound: [118, 114, 106], plain: [138, 142, 150], // nickel-wound and plain steel: mid grey, the shine does the rest
};
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const EMBER = [255, 106, 43], GOLD = [255, 196, 90], ICE = [120, 196, 255], BONE = [236, 223, 196];
// answers: green = right, red = wrong (with a light tint of each for hot centres and sparks)
export const GREEN = [92, 222, 108], GREEN_HI = [196, 255, 176], RED = [244, 66, 54], RED_HI = [255, 156, 128];
// which right-answer effect: 'mirror' (the wrong animation turned inside out, in green: a nod
// instead of a head-shake, the neck lighting up instead of draining, the spot swelling, the ring
// bursting out, flecks springing up), 'classic' (the green ring and sparks it had first, the
// fallback) or 'trip' (pixel vortex + rainbow ripples through the wood)
const RIGHT_FX = 'mirror';
// a hue (degrees) at a lightness, as rgb: the trip's colours
const hue = (h, l = 0.6) => {
  h = (((h % 360) + 360) % 360) / 60;
  const c = 1 - Math.abs(2 * l - 1), x = c * (1 - Math.abs((h % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
};
// lit from above; metal also throws the light back at you when a face turns toward it
const shade = (c, n, toEye, metal) => {
  const d = dot(n, LIGHT);
  let k = 0.46 + 0.62 * Math.max(0, d) + 0.26 * Math.max(0, -d), s = 0;
  if (metal && toEye) s = Math.max(0, dot(n, norm(add(LIGHT, toEye)))) ** 18 * 150;
  return [Math.min(255, c[0] * k + s), Math.min(255, c[1] * k + s), Math.min(255, c[2] * k + s)];
};

// ---- outlines (u, v) ----
const smooth = (pts, steps = 4) => { // corner-cut a closed outline so it reads round
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], c = pts[(i + 2) % pts.length];
    const m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m2 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, q = 1 - t;
      out.push([q * q * m1[0] + 2 * q * t * b[0] + t * t * m2[0], q * q * m1[1] + 2 * q * t * b[1] + t * t * m2[1]]);
    }
  }
  return out;
};
const area = (pts) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const ccw = (pts) => (area(pts) > 0 ? pts : [...pts].reverse());
// pull a (ccw) outline in by d
const inset = (pts, d) => pts.map((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const n1 = norm([p[1] - a[1], -(p[0] - a[0]), 0]), n2 = norm([b[1] - p[1], -(b[0] - p[0]), 0]);
  const n = norm([n1[0] + n2[0], n1[1] + n2[1], 0]);
  return [p[0] - n[0] * d, p[1] - n[1] * d];
});

// a strat: double cutaway, the bass horn (low e side, +v) longer. The neck goes into the body between
// the horns at u = POCKET (about the 16th fret), so the board's last six frets sit over the body.
const POCKET = 15.8, PW = 1.12;
const BODY = ccw(smooth([
  [POCKET, PW], [POCKET, PW], [15.35, 1.5], [14.6, 2.1], [13.95, 2.85], [13.6, 3.6], [13.7, 4.35], [14.4, 4.95],
  [15.9, 5.3], [18.0, 5.6], [19.8, 5.72], [21.3, 5.4], [22.6, 5.0], [23.9, 5.1], [25.5, 5.75], [27.2, 6.25],
  [28.8, 6.25], [30.1, 5.6], [30.9, 4.3], [31.2, 2.4], [31.3, 0], [31.2, -2.4], [30.9, -4.3], [30.1, -5.65],
  [28.8, -6.35], [27.2, -6.35], [25.5, -5.9], [23.9, -5.2], [22.6, -5.05], [21.3, -5.3], [19.8, -5.55], [18.2, -5.4],
  [16.8, -5.05], [15.7, -4.7], [15.05, -4.25], [14.85, -3.6], [15.0, -2.8], [15.3, -2.1], [15.6, -1.5],
  [POCKET, -PW], [POCKET, -PW], [POCKET, 0],
]));
// the pearl pickguard: tight round the neck, up into the treble horn, a lobe back past the bridge
// for the last knob, cut straight across in front of the bridge
const GUARD = ccw(smooth([
  [16.05, PW], [16.05, PW], [15.95, 1.6], [15.55, 2.2], [15.5, 2.75], [16.0, 3.1], [17.0, 3.15], [18.6, 3.12],
  [20.6, 3.05], [22.6, 2.9], [23.9, 2.65], [24.55, 2.2], [24.85, 1.62], [24.85, 1.62], [24.85, -1.62], [24.85, -1.62],
  [25.6, -2.1], [26.6, -2.8], [27.6, -3.7], [28.3, -4.6], [28.4, -5.4], [27.9, -5.85], [27.0, -5.8], [25.8, -5.3],
  [24.4, -4.75], [23.0, -4.6], [21.8, -4.75], [20.2, -5.05], [18.6, -4.9], [17.2, -4.55], [16.1, -4.1],
  [15.55, -3.6], [15.45, -3.0], [15.6, -2.3], [15.85, -1.7], [16.05, -PW], [16.05, -PW],
]));
// strat headstock: keys along the bass edge, the big bulb on the treble side out by the tip
const HEAD = ccw(smooth([
  [0.15, 0.86], [-0.5, 0.95], [-1.0, 1.25], [-1.5, 1.38], [-6.3, 1.45], [-7.05, 1.35], [-7.4, 1.0], [-7.45, 0.3],
  [-7.2, -0.5], [-6.7, -1.25], [-6.0, -1.7], [-5.2, -1.75], [-4.5, -1.45], [-3.7, -0.9], [-2.6, -0.62],
  [-1.4, -0.7], [-0.5, -0.82], [0.15, -0.86],
], 3));
const POSTS = Array.from({ length: 6 }, (_, s) => [-1.45 - s * 0.94, 1.0 - s * 0.02]); // low e nearest the nut
const PICKUPS = [19.7, 23.7];                         // neck and bridge humbuckers (centres)
const KNOBS = [[23.2, -3.3], [25.0, -4.3], [27.05, -4.85]]; // volume, tone, tone
const SWITCH = { u: 22.25, v: -4.0, a: Math.atan2(-0.8, 1.1) }; // the 5-way's slot, angled
const JACK = { u: 29.0, v: -3.5, a: Math.atan2(-0.84, 0.54) };   // the football jack plate

// ---- the solid model, built once: faces with world points, an outward normal and a colour ----
function face(pts, outward, col, metal) { return { p: pts.map((q) => toWorld(...q)), n: dirWorld(...outward), col, metal }; }
// stand a (ccw) outline up between two heights; wTop/wBot can depend on u. alt: a second side colour,
// every other face (knurling)
function prism(outline, wTop, wBot, cTop, cSide, cBot, alt, metal) {
  const T = (u) => (typeof wTop === 'function' ? wTop(u) : wTop), B = (u) => (typeof wBot === 'function' ? wBot(u) : wBot);
  const out = [];
  if (cTop) out.push(face(outline.map(([u, v]) => [u, v, T(u)]), [0, 0, 1], cTop, metal));
  if (cBot) out.push(face(outline.map(([u, v]) => [u, v, B(u)]), [0, 0, -1], cBot, metal));
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    out.push(face([[a[0], a[1], T(a[0])], [b[0], b[1], T(b[0])], [b[0], b[1], B(b[0])], [a[0], a[1], B(a[0])]], [b[1] - a[1], -(b[0] - a[0]), 0], alt && i % 2 ? alt : cSide, metal));
  });
  return out;
}
function box(u0, u1, v0, v1, w0, w1, col, cTop = col, metal = false) {
  return prism(ccw([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]), w1, w0, cTop, col, col, null, metal);
}
const discPts = (u, v, r, n = 14) => Array.from({ length: n }, (_, i) => [u + r * Math.cos((i / n) * 2 * Math.PI), v + r * Math.sin((i / n) * 2 * Math.PI)]);
function cylinder(u, v, w0, w1, r, col, cTop, n = 10, alt = null, metal = false) {
  return prism(ccw(discPts(u, v, r, n)), w1, w0, cTop, col, col, alt, metal);
}
// a rectangle (or an oval, n > 4) turned by angle a: half length l along a, half width h across
const turned = (u, v, l, h, a, n = 4) => ccw((n === 4 ? [[-l, -h], [l, -h], [l, h], [-l, h]] : Array.from({ length: n }, (_, i) => [l * Math.cos((i / n) * 2 * Math.PI), h * Math.sin((i / n) * 2 * Math.PI)]))
  .map(([x, y]) => [u + x * Math.cos(a) - y * Math.sin(a), v + x * Math.sin(a) + y * Math.cos(a)]));
const roundRect = (u0, u1, v0, v1, r, n = 4) => {
  const c = [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 1], [u0 + r, v0 + r, 2], [u1 - r, v0 + r, 3]], out = [];
  for (const [cu, cv, q] of c) for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; out.push([cu + r * Math.cos(a), cv + r * Math.sin(a)]); }
  return out;
};
const flat = (pts, w, col, edge) => ({ p: pts.map(([u, v]) => toWorld(u, v, w)), col, edge });
const insideOf = (poly) => (u, v) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > v) !== (b[1] > v) && u < ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// the body: a slab with a 1/2" round on every edge (1/8" by the neck pocket). The arm contour is what
// it is on a real strat: a flat bevel sliced off the top across the bass side's lower bout, behind the
// bridge, leaving about 5/8" of wood at the edge. The belly cut is the same idea on the back, along the
// bass side's upper bout, fading out before the waist.
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ARM = (() => { // the bevel's start line, the way it falls, how deep it gets at the far corner
  const A = [24.4, 5.35], B = [31.25, 1.9], d = norm([B[0] - A[0], B[1] - A[1], 0]), n = [-d[1], d[0]];
  const f = (u, v) => (u - A[0]) * n[0] + (v - A[1]) * n[1];
  const max = Math.max(...BODY.map(([u, v]) => f(u, v)));
  return { f, depth: (u, v) => 1.05 * clamp01(f(u, v) / max), slope: 1.05 / max, n };
})();
const BELLY = (() => {
  const A = [13.6, 2.7], B = [24.0, 3.4], d = norm([B[0] - A[0], B[1] - A[1], 0]), n = [-d[1], d[0]];
  const f = (u, v) => (u - A[0]) * n[0] + (v - A[1]) * n[1];
  const fade = (u) => clamp01((24.6 - u) / 2.4);
  return { f, depth: (u, v) => Math.min(1.0, 0.42 * Math.max(0, f(u, v))) * fade(u) };
})();
// keep the part of a polygon where f >= 0 (or <= 0), cutting its edges where f crosses zero
function clipBy(poly, f, keep) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = keep * f(a[0], a[1]), fb = keep * f(b[0], b[1]);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push(a.map((x, k) => x + (b[k] - x) * t)); }
  }
  return out;
}
function bodySolid() {
  const pts = BODY;
  const Rs = pts.map(([u, v]) => (u < 16.6 && Math.abs(v) < 2.2 ? 0.14 : 0.45 - 0.25 * clamp01(ARM.depth(u, v)))); // tighter where the bevel already thins it
  const nrm = pts.map((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
    const n1 = norm([p[1] - a[1], -(p[0] - a[0]), 0]), n2 = norm([b[1] - p[1], -(b[0] - p[0]), 0]);
    return norm([n1[0] + n2[0], n1[1] + n2[1], 0]);
  });
  const ring = (d, w) => pts.map((p, i) => { const u = p[0] - nrm[i][0] * d(i), v = p[1] - nrm[i][1] * d(i); return [u, v, w(i, u, v)]; });
  const rings = [
    ...[0, 1, 2, 3].map((k) => { const a = (k / 3) * Math.PI / 2;
      return ring((i) => Rs[i] * (1 - Math.sin(a)), (i, u, v) => TOP - Rs[i] * (1 - Math.cos(a)) - ARM.depth(u, v)); }),
    ...[3, 2, 1, 0].map((k) => { const a = (k / 3) * Math.PI / 2;
      return ring((i) => Rs[i] * (1 - Math.sin(a)), (i, u, v) => BACK + Rs[i] * (1 - Math.cos(a)) + BELLY.depth(u, v)); }),
  ];
  const top = rings[0], back = rings[rings.length - 1], out = [];
  // the top: the flat part, and the bevel (one plane, so one face)
  out.push(face(clipBy(top, ARM.f, -1).map(([u, v]) => [u, v, TOP]), [0, 0, 1], C.body));
  const bevel = clipBy(top, ARM.f, 1).map(([u, v]) => [u, v, TOP - ARM.depth(u, v)]);
  if (bevel.length > 2) out.push(face(bevel, [ARM.slope * ARM.n[0], ARM.slope * ARM.n[1], 1], C.body));
  // the back: flat, and the belly cut in strips so its fade bends with it
  out.push(face(clipBy(back, BELLY.f, -1).map(([u, v]) => [u, v, BACK]), [0, 0, -1], C.bodyBack));
  const belly = clipBy(back, BELLY.f, 1);
  for (let s = 0; s < 6; s++) { // slice the belly region along u so each strip is near flat
    const u0 = 12 + s * 2.2, u1 = u0 + 2.2;
    const strip = clipBy(clipBy(belly, (u) => u - u0, 1), (u) => u1 - u, 1).map(([u, v]) => [u, v, BACK + BELLY.depth(u, v)]);
    if (strip.length < 3) continue;
    let n = [0, 0, 0];
    for (let i = 0; i < strip.length; i++) n = add(n, cross(strip[i], strip[(i + 1) % strip.length])); // newell
    if (n[2] > 0) n = mul(n, -1);
    out.push(face(strip, n, C.bodyBack));
  }
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r], B = rings[r + 1], upper = r < 3 ? 1 : r > 3 ? -1 : 0;
    A.forEach((a, i) => {
      const j = (i + 1) % A.length, b = A[j], c = B[j], d = B[i];
      let n = cross(sub(b, a), sub(d, a));
      if (Math.hypot(...n) < 1e-9) n = cross(sub(c, b), sub(d, b));
      const hint = [nrm[i][0], nrm[i][1], upper];
      if (dot(n, hint) < 0) n = mul(n, -1);
      out.push(face([a, b, c, d], n, upper === 0 ? C.bodySide : upper > 0 ? C.body : C.bodyBack));
    });
  }
  return { faces: out, top: clipBy(top, ARM.f, -1).map(([u, v]) => [u, v]) };
}
const BODY_SOLID = bodySolid();

// the neck: rosewood board on a maple neck with a round back (and the walnut skunk stripe down it);
// from the pocket on, the heel sits square in the body, down to the body's top
function neckSolid() {
  const N = 9, out = [];
  const round = (u) => {
    const h = hw(u), pts = [[h, 0], [h, -0.22]];
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI; pts.push([h * 0.97 * Math.cos(a), -0.3 - (0.52 + 0.05 * Math.min(1, u / 12.75)) * Math.sin(a)]); }
    pts.push([-h, -0.22], [-h, 0]);
    return pts;
  };
  const square = (u) => { const h = hw(u); return [[h, 0], [h, -0.22], [h, TOP], [-h, TOP], [-h, -0.22], [-h, 0]]; };
  const skin = (u0, u1, cs, skip, colour) => {
    const A = cs(u0), B = cs(u1);
    for (let i = 0; i < A.length; i++) {
      if (skip(i)) continue;
      const j = (i + 1) % A.length;
      const mid = [(A[i][0] + A[j][0]) / 2, (A[i][1] + A[j][1]) / 2];
      const isBoard = i === A.length - 1; // [-h,0] → [h,0]: the playing surface
      const f = face([[u0, A[i][0], A[i][1]], [u1, B[i][0], B[i][1]], [u1, B[j][0], B[j][1]], [u0, A[j][0], A[j][1]]],
        isBoard ? [0, 0, 1] : [0, mid[0], mid[1] + 0.4], colour(i, isBoard));
      out.push(f);
    }
    return [A, B];
  };
  const JOIN = POCKET + 0.1;
  const RN = round(0).length;
  const [A0] = skin(-0.05, JOIN, round, () => false, (i, b) => (b ? C.board : i === 0 || i === RN - 2 ? C.boardSide : i === 6 ? C.skunk : C.maple));
  out.push(face(A0.map(([v, w]) => [-0.05, v, w]), [-1, 0, 0], C.maple));
  const [, B1] = skin(JOIN, BOARD_END, round, () => false, (i, b) => (b ? C.board : i === 0 || i === RN - 2 ? C.boardSide : i === 6 ? C.skunk : C.maple));
  const h = B1[0][0];
  out.push(face([[BOARD_END, h, 0], [BOARD_END, h, -0.22], [BOARD_END, -h, -0.22], [BOARD_END, -h, 0]], [1, 0, 0], C.boardSide));
  out.push(face(B1.slice(1, -1).map(([v, w]) => [BOARD_END, v, w]), [1, 0, 0], C.maple));
  return out;
}

// a humbucker under a chrome cover: the cover stands up off the guard; on its top a band of light
// and a dark one (that's what makes it read as chrome), and the 3 + 3 pole screws, staggered
const GT = TOP + 0.1;                      // the pickguard's top (it's 0.1" thick)
const COVER_H = GT + 0.33;
function humbucker(cu) {
  return roundedBox(cu - 0.74, cu + 0.74, -1.37, 1.37, GT, COVER_H, 0.07, C.chromeSide, C.chrome, true);
}
function coverTop(cu) {
  const w = COVER_H + 0.004, cut = (pts) => pts.map(([a, b]) => [Math.min(cu + 0.64, Math.max(cu - 0.64, a)), Math.min(1.27, Math.max(-1.27, b))]);
  return [
    flat(cut([[cu - 0.74, 0.1], [cu - 0.74, 0.85], [cu + 0.74, 0.05], [cu + 0.74, -0.7]]), w, C.chromeHi),
    flat(cut([[cu - 0.74, -0.5], [cu - 0.74, -0.95], [cu + 0.74, -1.37], [cu + 0.74, -1.25]]), w, C.chromeLo),
    flat(cut([[cu - 0.74, 1.37], [cu - 0.74, 1.15], [cu + 0.74, 0.55], [cu + 0.74, 0.8]]), w, C.chromeLo),
    ...Array.from({ length: 6 }, (_, s) => flat(discPts(cu + (s < 3 ? -0.36 : 0.36), stringV(s, cu), 0.1, 8), w + 0.002, C.pole)),
  ];
}
// turn a profile round an upright axis at (u, v): prof is [r, w] from the bottom up (end at r = 0 for a
// closed top); col(k, i) colours segment k, facet i
function lathe(u, v, prof, n, col, metal = false) {
  const out = [], P = (r, w, i) => { const a = (i / n) * 2 * Math.PI; return [u + r * Math.cos(a), v + r * Math.sin(a), w]; };
  for (let k = 0; k < prof.length - 1; k++) {
    const [r0, w0] = prof[k], [r1, w1] = prof[k + 1], dr = r1 - r0, dw = w1 - w0, l = Math.hypot(dr, dw) || 1;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 2 * Math.PI, nr = dw / l, nw = -dr / l;
      const pts = r1 === 0 ? [P(r0, w0, i), P(r0, w0, i + 1), P(0, w1, 0)] : [P(r0, w0, i), P(r0, w0, i + 1), P(r1, w1, i + 1), P(r1, w1, i)];
      out.push(face(pts, [nr * Math.cos(a), nr * Math.sin(a), nw], col(k, i), metal));
    }
  }
  return out;
}
// a strat knob: a flared skirt (where the numbers are), then the fluted body tapering up to a rounded top
function knob(u, v) {
  const b = GT + 0.07;
  const prof = [[0.5, b], [0.5, b + 0.13], [0.47, b + 0.17], [0.43, b + 0.18], [0.335, b + 0.55], [0.3, b + 0.59], [0.2, b + 0.615], [0, b + 0.62]];
  return [
    ...cylinder(u, v, GT, b, 0.18, C.chromeSide, null, 8),                     // the pot shaft under it
    ...lathe(u, v, prof, 24, (k, i) => (k < 2 ? C.skirt : k === 2 ? C.skirtTop : k === 3 ? (i % 2 ? C.knobDark : C.knob) : C.knobTop)),
  ];
}
// a box with its top edges rounded over (radius r), like a pickup cover
function roundedBox(u0, u1, v0, v1, w0, w1, r, cSide, cTop, metal) {
  const steps = [[0, w0], [0, w1 - r], [r * (1 - Math.SQRT1_2), w1 - r * (1 - Math.SQRT1_2)], [r, w1]];
  const rings = steps.map(([d, w]) => roundRect(u0 + d, u1 - d, v0 + d, v1 - d, Math.max(0.02, 0.12 - d * 0.5), 3).map(([a, b]) => [a, b, w]));
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, out = [];
  for (let k = 0; k < rings.length - 1; k++) {
    const A = rings[k], B = rings[k + 1];
    A.forEach((a, i) => {
      const j = (i + 1) % A.length, bq = A[j], c = B[j], d = B[i];
      let n = cross(sub(bq, a), sub(d, a));
      if (dot(n, [a[0] - cu, a[1] - cv, k]) < 0) n = mul(n, -1);
      out.push(face([a, bq, c, d], n, k === rings.length - 2 ? cTop : cSide, metal));
    });
  }
  out.push(face(rings[rings.length - 1], [0, 0, 1], cTop, metal));
  return out;
}
// a round bar of n sides from point c along axis ax (model space), any angle; cap: the far end's colour
function tube(c, ax, r, len, n, col, cap, metal = true) {
  ax = norm(ax);
  const e1 = norm(Math.abs(ax[2]) > 0.95 ? cross(ax, [1, 0, 0]) : cross(ax, [0, 0, 1])), e2 = cross(ax, e1);
  const ring = (k) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return add(add(c, mul(ax, k)), add(mul(e1, r * Math.cos(a)), mul(e2, r * Math.sin(a)))); });
  const B = ring(0), T = ring(len), out = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = ((i + 0.5) / n) * 2 * Math.PI;
    out.push(face([B[i], B[j], T[j], T[i]], add(mul(e1, Math.cos(a)), mul(e2, Math.sin(a))), col, metal));
  }
  if (cap) out.push(face(T, ax, cap, metal));
  return out;
}
// the football jack, for real: a chrome plate screwed to the top, a cup dished down into the body
// (deepest at the tail end), and the socket coming up out of the cup at a slant, hex nut and all
function jack() {
  const { u, v, a } = JACK, dir = [Math.cos(a), Math.sin(a), 0], n = 22, out = [];
  const oval = (l, h, w, shift = 0) => turned(u + dir[0] * shift, v + dir[1] * shift, l, h, a, n).map(([x, y]) => [x, y, typeof w === 'function' ? w(x, y) : w]);
  const along = (x, y) => (x - u) * dir[0] + (y - v) * dir[1];
  const lip = TOP + 0.05;
  const O1 = oval(1.0, 0.53, lip), O2 = oval(0.74, 0.36, lip), Ob = oval(1.0, 0.53, TOP);
  const O3 = oval(0.46, 0.2, (x, y) => TOP - 0.42 - 0.14 * along(x, y), 0.12);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    out.push(face([O1[i], O1[j], O2[j], O2[i]], [0, 0, 1], C.chrome, true)); // the plate
    const o = sub(O1[i], [u, v, lip]);
    out.push(face([Ob[i], Ob[j], O1[j], O1[i]], [o[0], o[1], 0], C.chromeSide, true)); // its edge
    // the cup's wall faces in, toward the middle, and up
    const mid = mul(add(O2[i], O3[j]), 0.5);
    let nn = cross(sub(O2[j], O2[i]), sub(O3[i], O2[i]));
    if (dot(nn, add(sub([u, v, TOP - 0.2], mid), [0, 0, 0.5])) < 0) nn = mul(nn, -1);
    out.push(face([O2[i], O2[j], O3[j], O3[i]], nn, C.chromeLo, true));
  }
  out.push(face(O3, [dir[0] * 0.3, dir[1] * 0.3, 1], C.slot));
  // the socket: rises from the deep end of the cup, leaning back toward the shallow end
  const base = [u + dir[0] * 0.36, v + dir[1] * 0.36, TOP - 0.5], ax = [-dir[0] * Math.cos(36 * deg), -dir[1] * Math.cos(36 * deg), Math.sin(36 * deg)];
  out.push(...tube(base, ax, 0.24, 0.3, 6, C.chromeSide, C.chrome));                     // hex nut
  out.push(...tube(add(base, mul(norm(ax), 0.3)), ax, 0.16, 0.16, 10, C.chromeSide, C.chrome)); // barrel
  out.push(...tube(add(base, mul(norm(ax), 0.31)), ax, 0.08, 0.16, 8, C.slot, C.slot, false)); // the hole
  for (const s of [-0.75, 0.75]) out.push(...tube([u + dir[0] * s, v + dir[1] * s, lip], [0, 0, 1], 0.07, 0.025, 6, C.chromeSide, C.screw)); // screws
  return out;
}
const screw = (u, v, w, r = 0.07) => flat(discPts(u, v, r, 6), w, C.screw);
// screws round the guard's edge, evenly spaced
const GUARD_SCREWS = (() => {
  const path = inset(GUARD, 0.2), len = [];
  let L = 0;
  path.forEach((p, i) => { const q = path[(i + 1) % path.length]; len.push(L); L += Math.hypot(q[0] - p[0], q[1] - p[1]); });
  const out = [];
  for (let k = 0; k < 13; k++) {
    const at = ((k / 13) * L + 0.8) % L;
    let i = 0;
    while (i < path.length - 1 && len[i + 1] <= at) i++;
    const p = path[i], q = path[(i + 1) % path.length], t = (at - len[i]) / Math.max(1e-6, (len[i + 1] ?? L) - len[i]);
    const u = p[0] + (q[0] - p[0]) * t, v = p[1] + (q[1] - p[1]) * t;
    if (u > 24.3 && Math.abs(v) < 1.7) continue; // not on the cut by the bridge
    out.push([u, v]);
  }
  return out;
})();
// the pearl: crinkled patches of brighter and dimmer white, fixed in the plastic
const PEARL = (() => {
  const inG = insideOf(GUARD), out = [];
  seed = 11;
  while (out.length < 420) {
    const u = 15.4 + rnd() * 13.2, v = -6 + rnd() * 9.3, a = rnd() * Math.PI, l = 0.08 + rnd() * 0.2, h = 0.04 + rnd() * 0.09;
    const pts = turned(u, v, l, h, a).map(([x, y], i) => [x + (rnd() - 0.5) * 0.06 * i, y + (rnd() - 0.5) * 0.06]);
    if (pts.every(([x, y]) => inG(x, y))) out.push(flat(pts, GT + 0.001, rnd() < 0.55 ? C.pearlHi : C.pearlLo));
  }
  return out;
})();

const PEARL_BACK = (() => {
  const out = [];
  seed = 23;
  while (out.length < 90) {
    const u = 23.2 + rnd() * 4.3, v = -1.45 + rnd() * 2.9, a = rnd() * Math.PI;
    const pts = turned(u, v, 0.08 + rnd() * 0.2, 0.04 + rnd() * 0.09, a);
    if (pts.every(([x, y]) => x > 23.1 && x < 27.6 && Math.abs(y) < 1.52 && !(x > 26.55 && x < 27.25))) out.push(flat(pts, BACK - 0.011, rnd() < 0.55 ? C.pearlHi : C.pearlLo));
  }
  return out;
})();
const sw0 = [Math.cos(SWITCH.a), Math.sin(SWITCH.a)], lever = [SWITCH.u + sw0[0] * 0.42, SWITCH.v + sw0[1] * 0.42];
const MODEL = {
  body: {
    solid: BODY_SOLID.faces,
    host: [0, 0, TOP],
    decals: [
      flat(GUARD, GT, C.guard),
      ...PEARL,
      ...GUARD_SCREWS.map(([u, v]) => screw(u, v, GT + 0.003)),
      ...PICKUPS.flatMap((cu) => [-0.42, 0.42].flatMap((du) => [screw(cu + du, 1.6, GT + 0.003, 0.06), screw(cu + du, -1.6, GT + 0.003, 0.06)])),
      flat(turned(SWITCH.u, SWITCH.v, 0.62, 0.07, SWITCH.a), GT + 0.003, C.slot),
      screw(SWITCH.u - sw0[0] * 0.95, SWITCH.v - sw0[1] * 0.95, GT + 0.003), screw(SWITCH.u + sw0[0] * 0.95, SWITCH.v + sw0[1] * 0.95, GT + 0.003),
    ],
    raised: [
      ...PICKUPS.flatMap(humbucker),
      // the bridge: a chrome plate, six saddles (high where the string crosses, low behind), a back lip
      ...box(24.95, 26.6, -1.43, 1.43, TOP, TOP + 0.09, C.chromeSide, C.chrome, true),
      ...box(26.48, 26.6, -1.43, 1.43, TOP + 0.09, TOP + 0.4, C.chromeSide, C.chrome, true),
      ...Array.from({ length: 6 }, (_, s) => s).flatMap((s) => {
        const v = stringV(s, S);
        return [...box(25.32, 25.7, v - 0.2, v + 0.2, TOP + 0.09, STRING_W - 0.03, C.chromeSide, C.chrome, true),
          ...box(25.7, 26.2, v - 0.2, v + 0.2, TOP + 0.09, TOP + 0.33, C.chromeSide, C.chrome, true),
          ...tube([26.2, v, TOP + 0.2], [1, 0, 0], 0.04, 0.28, 5, C.chromeSide, null)]; // intonation screw
      }),
      ...[-1.11, 1.11].flatMap((v) => cylinder(25.08, v, TOP + 0.09, TOP + 0.2, 0.12, C.chromeSide, C.chrome, 8, null, true)),
      ...KNOBS.flatMap(([u, v]) => knob(u, v)),
      ...jack(),
      // the switch: a thin blade up out of the slot with a white tip
      ...prism(turned(lever[0], lever[1], 0.1, 0.03, SWITCH.a), GT + 0.4, GT, C.chrome, C.chromeSide, null, null, true),
      ...lathe(lever[0], lever[1], [[0.17, GT + 0.3], [0.17, GT + 0.36], [0.15, GT + 0.72], [0.12, GT + 0.86], [0, GT + 0.88]], 8, (k) => (k === 3 ? C.knobTop : C.knob)),
    ],
    over: PICKUPS.flatMap(coverTop),
    slab: prism(GUARD, GT, TOP, null, C.guardEdge, null),
    // strap buttons: the bass horn's tip and the middle of the tail, standing out of the edge
    edge: [...tube([13.62, 3.9, (TOP + BACK) / 2], [-1, 0.05, 0], 0.17, 0.32, 10, C.chromeSide, C.chrome),
      ...tube([31.28, 0, (TOP + BACK) / 2], [1, 0, 0], 0.17, 0.32, 10, C.chromeSide, C.chrome)],
    // round the back: the chrome neck plate and the pearl trem cover with its string holes
    under: [
      // neck plate: 2 x 2.5 chrome, four screws, sitting over the heel
      flat(roundRect(16.35, 18.4, -1.25, 1.25, 0.22), BACK - 0.01, C.chrome),
      flat(roundRect(16.55, 18.2, -1.05, 1.05, 0.12), BACK - 0.012, C.chromeHi),
      ...[[16.7, -0.98], [16.7, 0.98], [18.05, -0.98], [18.05, 0.98]].flatMap(([u, v]) => [flat(discPts(u, v, 0.12, 8), BACK - 0.014, C.chromeSide), flat(discPts(u, v, 0.05, 4), BACK - 0.016, C.chromeLo)]),
      // trem cover: pearl, rounded, six screws, the string holes in a slot
      flat(roundRect(23.0, 27.7, -1.62, 1.62, 0.2), BACK - 0.01, C.guard),
      ...PEARL_BACK,
      ...[[23.25, -1.4], [23.25, 1.4], [25.35, -1.42], [25.35, 1.42], [27.45, -1.4], [27.45, 1.4]].map(([u, v]) => screw(u, v, BACK - 0.014)),
      flat(roundRect(26.62, 27.18, -1.32, 1.32, 0.2), BACK - 0.014, C.slot),
      ...Array.from({ length: 6 }, (_, s) => flat(discPts(26.9, stringV(s, S) * 1.05, 0.12, 8), BACK - 0.016, C.chromeSide)),
    ],
  },
  neck: {
    solid: neckSolid(),
    host: [0, 0, 0],
    decals: [
      // pearl blocks: squarish down by the nut, long thin bars up by the body
      ...INLAYS.map(([n, across, along]) => {
        const m = (fretU(n - 1) + fretU(n)) / 2, a = across / 25.4 / 2, b = along / 25.4 / 2;
        return flat([[m - b, -a], [m + b, -a], [m + b, a], [m - b, a]], 0.005, C.inlay);
      }),
      ...Array.from({ length: FRETS }, (_, i) => {
        const u = fretU(i + 1), h = hw(u);
        return flat([[u - 0.05, -h], [u + 0.05, -h], [u + 0.05, h], [u - 0.05, h]], 0.03, C.fret);
      }),
    ],
    raised: box(-0.18, 0.02, -hw(0), hw(0), -0.22, STRING_W - 0.02, C.nut),
  },
  head: {
    solid: prism(HEAD, HEAD_TOP, HEAD_BACK, C.head, C.maple, C.maple),
    host: [-4, 0, HEAD_TOP],
    decals: POSTS.map(([u, v]) => flat(discPts(u, v, 0.21, 10), HEAD_TOP + 0.01, C.chromeSide)),
    raised: [
      ...POSTS.flatMap(([u, v]) => cylinder(u, v, HEAD_TOP, HEAD_TOP + 0.55, 0.12, C.chromeSide, C.chrome, 8, null, true)),
      ...cylinder(-3.8, -0.32, HEAD_TOP, HEAD_TOP + 0.2, 0.1, C.chromeSide, C.chrome, 8, null, true), // string tree
    ],
    // tuner keys stick out past the low e edge, behind the face
    keys: POSTS.flatMap(([u, v]) => [
      ...box(u - 0.33, u + 0.33, v - 0.3, v + 0.42, HEAD_BACK - 0.3, HEAD_BACK, C.chromeSide, C.chrome, true),
      ...tube([u, v + 0.42, HEAD_BACK - 0.15], [0, 1, 0], 0.05, 1.46 - v, 6, C.chromeSide, null),
      ...tube([u, 1.88, HEAD_BACK - 0.15], [0, 1, 0], 0.3, 0.15, 14, C.chromeSide, C.chrome),
    ]),
  },
};
// metal flake in the paint, and a few in the pearl: fixed points that twinkle
const SPARKS = (() => {
  const inTop = insideOf(inset(BODY_SOLID.top, 0.1)), inG = insideOf(GUARD), out = [];
  seed = 7;
  while (out.length < 320) {
    const u = 13.5 + rnd() * 18, v = -6.4 + rnd() * 12.8;
    if (!inTop(u, v) || Math.hypot((u - JACK.u) / 1.2, (v - JACK.v) / 1.2) < 1) continue;
    const g = inG(u, v);
    if (g && rnd() < 0.7) continue;
    out.push({ p: toWorld(u, v, g ? GT + 0.004 : TOP + 0.02), ph: rnd() * 6.28, sp: 0.6 + rnd() * 1.6, col: g ? C.pearlGlint : C.sparkle });
  }
  return out;
})();
const SPARKS_BACK = (() => {
  const inB = insideOf(inset(BODY_SOLID.top, 0.1)), out = [];
  seed = 31;
  while (out.length < 240) {
    const u = 13.5 + rnd() * 18, v = -6.4 + rnd() * 12.8;
    if (!inB(u, v) || (u > 16.2 && u < 18.6 && Math.abs(v) < 1.35) || (u > 22.9 && u < 27.8 && Math.abs(v) < 1.7)) continue;
    out.push({ p: toWorld(u, v, BACK - 0.02), ph: rnd() * 6.28, sp: 0.6 + rnd() * 1.6, col: C.sparkle });
  }
  return out;
})();

// where you start: in the chair, looking down at it in your lap, the whole guitar in view
export const CHAIR = { az: Math.PI, el: 80 * deg, zoom: 1, pan: [0, 0, 0] };
const EL = [-88 * deg, 88 * deg], ZOOM = [0.08, 2.5];

export class Neck {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lo = document.createElement('canvas');
    this.lx = this.lo.getContext('2d', { willReadFrequently: true });
    this.cell = 2;          // css px per scene pixel
    this.spot = null;       // { string, fret } being asked
    this.mood = 'ask';      // ask | right | wrong
    this.pluck = null;      // { string, fret, t }
    this.label = null;      // the kinetic text above the spot
    this.sparks = [];
    this.t = 0;
    this.view = structuredClone(CHAIR);
    this.viewTo = structuredClone(CHAIR);
    this.size();
  }

  size() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cellDev = Math.max(2, Math.round(this.cell * dpr));
    this.dpr = dpr;
    this.cols = Math.ceil((r.width * dpr) / this.cellDev);
    this.rows = Math.ceil((r.height * dpr) / this.cellDev);
    this.lo.width = this.cols; this.lo.height = this.rows;
    this.canvas.width = this.cols * this.cellDev;
    this.canvas.height = this.rows * this.cellDev;
    this.canvas.style.width = `${this.canvas.width / dpr}px`;
    this.canvas.style.height = `${this.canvas.height / dpr}px`;
    this.cssW = r.width; this.cssH = r.height;
    // a lens about like your eye's; then how far back to stand so the whole guitar fits across
    this.f = Math.max(this.cols, this.rows) * 0.95;
    const halfW = Math.atan(this.cols / 2 / this.f), halfH = Math.atan(this.rows / 2 / this.f);
    // the neck, end to end. On a phone held upright the view turns so the neck runs up the screen,
    // the headstock end at the top, the way it looks going away from you in your lap
    this.roll = 0;
    const tall = this.rows > this.cols;
    this.fit = (tall ? Math.max(10.6 / Math.tan(halfH), 3.2 / Math.tan(halfW)) : Math.max(10.6 / Math.tan(halfW), 4.2 / Math.tan(halfH))) * 1.04;
    if (tall) {
      const cam = this.camera(CHAIR), d = sub(toWorld(-0.8, 0, 0), toWorld(BOARD_END, 0, 0));
      this.roll = Math.atan2(dot(d, cam.Up), dot(d, cam.R)) - Math.PI / 2;
    }
  }

  aim() {} // the camera is yours: it doesn't move on its own

  // drag to turn it any way, two fingers (or right / shift drag) to slide it around, pinch or the
  // wheel to zoom, double-tap to go back to the chair. `onchange` hears where you ended up.
  controls(el, onchange) {
    const ptrs = new Map(), T = this.viewTo;
    let two = null, lastTap = 0, moved = false, panning = false, wasTwo = false, travel = 0;
    const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
    const done = () => onchange && onchange(structuredClone(T));
    const pan = (dx, dy) => { // screen px → slide the guitar under your finger
      const cam = this.camera(T), k = (cam.dist / this.f) / this.cell;
      T.pan = sub(T.pan, add(mul(cam.R, dx * k), mul(cam.Up, -dy * k)));
    };
    el.style.touchAction = 'none';
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) { moved = false; wasTwo = false; travel = 0; }
      panning = e.button === 2 || e.shiftKey;
      if (ptrs.size === 2) {
        wasTwo = true;
        const [a, b] = [...ptrs.values()];
        two = { d: Math.hypot(a.x - b.x, a.y - b.y), z: T.zoom, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      }
    });
    el.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      // a finger wobbles a few px on a tap; only call it a drag once it has really gone somewhere
      travel += Math.abs(dx) + Math.abs(dy);
      if (travel > (e.pointerType === 'mouse' ? 2 : 8)) moved = true;
      if (ptrs.size === 1) {
        // after a pinch, the finger left down doesn't start turning it: lift it first
        if (wasTwo) return;
        if (panning) pan(dx, dy);
        else {
          // on a phone the picture is rolled (neck up the screen), so turn the finger's move back
          // into the unrolled screen first: the guitar then follows your finger the way it does on PC
          const c = Math.cos(this.roll), s = Math.sin(this.roll);
          const rx = dx * c + dy * s, ry = dy * c - dx * s;
          T.az -= rx * 0.008; T.el = clamp(T.el + ry * 0.008, EL);
        }
      } else if (ptrs.size === 2 && two) {
        const [a, b] = [...ptrs.values()];
        T.zoom = clamp(two.z * (two.d / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))), ZOOM);
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        pan(cx - two.cx, cy - two.cy); two.cx = cx; two.cy = cy;
      }
    });
    const up = (e) => {
      if (!ptrs.delete(e.pointerId)) return;
      if (ptrs.size < 2) two = null;
      if (!moved && ptrs.size === 0) {
        const now = performance.now();
        if (now - lastTap < 320) { Object.assign(T, structuredClone(CHAIR)); lastTap = 0; } else lastTap = now;
      }
      if (ptrs.size === 0) done();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    let wheelT = 0;
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      T.zoom = clamp(T.zoom * Math.exp(e.deltaY * 0.0015), ZOOM);
      clearTimeout(wheelT); wheelT = setTimeout(done, 300);
    }, { passive: false });
  }

  setView(v) {
    if (!v || typeof v.az !== 'number') return;
    const ok = { az: v.az, el: Math.min(EL[1], Math.max(EL[0], v.el)), zoom: Math.min(ZOOM[1], Math.max(ZOOM[0], v.zoom)),
      pan: Array.isArray(v.pan) && v.pan.length === 3 ? v.pan.map(Number) : [0, 0, 0] };
    if ([ok.az, ok.el, ok.zoom, ...ok.pan].some((x) => !Number.isFinite(x))) return;
    this.view = structuredClone(ok); this.viewTo = structuredClone(ok);
  }

  camera(v = this.view) {
    const dist = this.fit * v.zoom;
    const dir = [Math.cos(v.el) * Math.sin(v.az), Math.sin(v.el), Math.cos(v.el) * Math.cos(v.az)];
    const T = v.pan, eye = add(T, mul(dir, dist));
    const F = mul(dir, -1);
    let R = norm(cross(F, [0, 1, 0])), Up = cross(R, F);
    if (this.roll) {
      const c = Math.cos(this.roll), s = Math.sin(this.roll);
      [R, Up] = [add(mul(R, c), mul(Up, s)), add(mul(R, -s), mul(Up, c))];
    }
    // a wrong answer shakes the neck side to side, like shaking your head
    const age = this.pluck ? this.t - this.pluck.t : 9;
    const no = this.mood === 'wrong' && age < 0.7 && !reduceMotion ? Math.sin(age * 30) * Math.exp(-age * 4.5) * this.cols * 0.014 : 0;
    // and a right one (the mirror) nods it, up and down, like nodding yes
    const yes = this.mood === 'right' && RIGHT_FX === 'mirror' && age < 0.7 && !reduceMotion ? Math.sin(age * 24) * Math.exp(-age * 5) * this.rows * 0.016 : 0;
    return { eye, F, R, Up, dist, cx: this.cols / 2 + no, cy: this.rows / 2 + yes, m: toModel(eye) };
  }

  proj(cam, q) {
    const p = sub(q, cam.eye), z = dot(p, cam.F);
    return [cam.cx + (this.f * dot(p, cam.R)) / z, cam.cy - (this.f * dot(p, cam.Up)) / z, z];
  }
  P(cam, u, v, w = 0) { return this.proj(cam, toWorld(u, v, w)); }

  // fill a world-space polygon, cut off where it passes behind your eyes (so you can zoom right in)
  fill(cam, pts, col, edge) {
    const NEAR = 0.4, cs = pts.map((q) => { const p = sub(q, cam.eye); return [dot(p, cam.R), dot(p, cam.Up), dot(p, cam.F)]; });
    let kept = cs;
    if (cs.some((p) => p[2] < NEAR)) {
      kept = [];
      for (let i = 0; i < cs.length; i++) {
        const a = cs[i], b = cs[(i + 1) % cs.length], ain = a[2] >= NEAR, bin = b[2] >= NEAR;
        if (ain) kept.push(a);
        if (ain !== bin) { const t = (NEAR - a[2]) / (b[2] - a[2]); kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]); }
      }
      if (kept.length < 3) return;
    }
    const ps = kept.map(([px, py, pz]) => [cam.cx + (this.f * px) / pz, cam.cy - (this.f * py) / pz]);
    const x = this.lx;
    x.beginPath();
    ps.forEach(([sx, sy], i) => (i ? x.lineTo(sx, sy) : x.moveTo(sx, sy)));
    x.closePath();
    if (col) { x.fillStyle = rgb(col); x.fill(); }
    if (edge) { x.strokeStyle = rgb(edge); x.lineWidth = 1; x.stroke(); }
  }

  // the faces of a solid you can see, far ones first, lit
  solid(cam, faces) {
    const vis = [];
    for (const f of faces) {
      if (dot(f.n, sub(cam.eye, f.p[0])) <= 0) continue;
      let z = 0;
      for (const q of f.p) z += dot(sub(q, cam.eye), cam.F);
      vis.push([z / f.p.length, f]);
    }
    vis.sort((a, b) => b[0] - a[0]);
    for (const [, f] of vis) this.fill(cam, f.p, shade(f.col, f.n, f.metal && norm(sub(cam.eye, f.p[0])), f.metal));
  }

  part(cam, name) {
    const g = MODEL[name];
    // tuners hang under the head: behind it when you look at the face, in front of it from below
    const keysFirst = g.keys && cam.m[2] > HEAD_TOP;
    if (keysFirst) this.solid(cam, g.keys);
    this.solid(cam, g.solid);
    if (g.keys && !keysFirst) this.solid(cam, g.keys);
    if (g.edge) this.solid(cam, g.edge);
    if (g.under && cam.m[2] < BACK) { // seen from the back
      for (const d of g.under) this.fill(cam, d.p, d.col, d.edge);
      this.glints(cam, SPARKS_BACK);
    }
    if (cam.m[2] > g.host[2]) { // the top is facing you: what's on it shows
      if (g.slab) this.solid(cam, g.slab);
      for (const d of g.decals) this.fill(cam, d.p, d.col, d.edge);
      if (name === 'body') this.glints(cam, SPARKS);
      this.solid(cam, g.raised);
      if (g.over) for (const d of g.over) this.fill(cam, d.p, d.col, d.edge); // on top of the hardware
    }
  }

  glints(cam, list) {
    const x = this.lx, t = this.t;
    for (const s of list) {
      const b = Math.sin(t * s.sp + s.ph);
      if (b < 0.55) continue;
      const [sx, sy, z] = this.proj(cam, s.p);
      if (z < 0.4) continue;
      x.fillStyle = rgb(s.col); x.fillRect(Math.floor(sx), Math.floor(sy), 1, 1);
    }
  }

  scene(cam, t) {
    const x = this.lx;
    x.clearRect(0, 0, this.cols, this.rows);
    x.lineCap = 'round'; x.lineJoin = 'round';
    // just the neck now (the body and headstock models are still defined above, unused)
    this.part(cam, 'neck');
    if (cam.m[2] > 0.05) { this.strings(cam, t); this.drawSpot(cam, t); }
  }

  line3(cam, a, b, col, width) {
    const p = this.P(cam, ...a), q = this.P(cam, ...b);
    if (p[2] < 0.4 || q[2] < 0.4) return;
    const x = this.lx;
    x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]);
    x.strokeStyle = rgb(col); x.lineWidth = width; x.stroke();
  }

  // strings: real gauges, so the low e is over four times the high e; they get thicker as you come
  // closer (drawn in pieces, each as wide as its gauge at that distance). A plucked one shakes.
  // They're steel: round wire throws the light back as a bright streak, at the place along the string
  // where it bounces straight at your eye, so the glint slides along as you turn the neck.
  strings(cam, t) {
    const pl = this.pluck, age = pl ? t - pl.t : 9, x = this.lx;
    // never thinner than a hair, and the floor keeps the order (low e still the fattest) zoomed out
    const width = (g, z) => Math.max((g * this.f) / z, 0.8 + g * 10);
    // one unbroken line through the points (a see-through stroke drawn in pieces darkens where they meet)
    const path = (pts, w) => {
      x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
      x.lineWidth = w; x.lineJoin = 'round'; x.stroke();
    };
    const stroke = (ws, g, col, shine) => {
      const pts = ws.map((q) => this.proj(cam, q));
      if (pts.some((p) => p[2] < 0.4)) return;
      // how the light sits at each point along the wire
      const T = norm(sub(ws[ws.length - 1], ws[0])), tl = dot(T, LIGHT);
      const k = 0.7 + 0.4 * Math.sqrt(Math.max(0, 1 - tl * tl));
      const at = ws.map((q) => {
        // a lit cylinder: the glint is where the halfway between light and eye is square to the wire,
        // and the room's light from behind you gives a softer one where the wire comes closest to your eye
        const eye = norm(sub(cam.eye, q)), H = norm(add(LIGHT, eye));
        const th = dot(T, H), across = 1 - th * th, te = dot(T, eye), room = 1 - te * te;
        // a long bright stretch (lights in a room are big) with a hot middle
        const glint = Math.max(across ** 12, 0.8 * room ** 16), hot = Math.max(across ** 80, 0.8 * room ** 100);
        const s = (0.75 * glint + 0.25 * hot + 0.12 * across ** 3) * 255 * shine;
        return { c: rgb([Math.min(255, col[0] * k + s), Math.min(255, col[1] * k + s), Math.min(255, col[2] * k + s)]), core: Math.min(1, (hot + glint * 0.5) * shine) };
      });
      const ws2 = pts.map((p, i) => (i ? width(g, (pts[i - 1][2] + p[2]) / 2) : width(g, p[2])));
      const mid = ws2[Math.floor(ws2.length / 2)];
      // a dark rim underneath, one line, so a string still reads where it crosses the white pearl
      x.strokeStyle = rgb([24, 16, 14], 0.55); path(pts, mid + 1.1);
      // then the steel, its shine blended smoothly from point to point; round ends so the pieces
      // overlap (it's solid, so that's harmless) and no rim peeks through the seams
      x.lineCap = 'round';
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        const gr = x.createLinearGradient(ax, ay, bx, by);
        gr.addColorStop(0, at[i - 1].c); gr.addColorStop(1, at[i].c);
        x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by);
        x.strokeStyle = gr; x.lineWidth = ws2[i]; x.stroke();
      }
      x.lineCap = 'butt';
      // fat enough to see across: a white-hot line down the middle of the glint
      if (mid > 1.6 && at.some((a) => a.core > 0.2)) {
        const gr = x.createLinearGradient(pts[0][0], pts[0][1], pts[pts.length - 1][0], pts[pts.length - 1][1]);
        at.forEach((a, i) => gr.addColorStop(i / (at.length - 1), rgb([255, 255, 255], a.core > 0.2 ? a.core : 0)));
        x.strokeStyle = gr; path(pts, mid * 0.4);
      }
    };
    // their shadows on the board, cast along the light: the strings stand up off the pearl
    const lm = [dot(LIGHT, AX_U), dot(LIGHT, AX_V), dot(LIGHT, AX_W)];
    if (lm[2] > 0.15) {
      const h = STRING_W - 0.035, du = (-lm[0] / lm[2]) * h, dv = (-lm[1] / lm[2]) * h;
      x.strokeStyle = rgb([16, 10, 8], 0.4);
      for (let s = 0; s < 6; s++) {
        const n = Math.ceil(BOARD_END * 2), ps = [];
        for (let k = 0; k <= n; k++) { const u = (BOARD_END * k) / n; ps.push(this.P(cam, u + du, stringV(s, u) + dv, 0.035)); }
        if (ps.some((p) => p[2] < 0.4)) continue;
        path(ps, width(GAUGE[s], ps[Math.floor(ps.length / 2)][2]) * 1.3);
      }
    }
    // the one you just answered lights up green (right) or red (wrong) for a moment
    const lit = pl && this.mood !== 'ask' && age < 0.9 ? 1 - age / 0.9 : 0;
    const litCol = this.mood === 'wrong' ? RED : RIGHT_FX === 'trip' ? hue(125 + 70 * Math.sin(age * 16), 0.6) : GREEN;
    for (let s = 0; s < 6; s++) {
      const wound = s < 3, g = GAUGE[s];
      let col = wound ? C.wound : C.plain, shine = wound ? 0.6 : 1;
      if (lit && pl.string === s) { col = col.map((c, i) => c + (litCol[i] - c) * lit); shine *= 1 - lit * 0.6; }
      const shake = pl && pl.string === s && age < 1.6;
      const from = shake ? fretU(pl.fret) : 0;
      const run = (a, b, n, wobble) => {
        const ws = [];
        for (let k = 0; k <= n; k++) {
          const u = a + ((b - a) * k) / n;
          let v = stringV(s, u);
          // right rings out; wrong is a dead, choked thud that dies at once
          if (wobble) v += (this.mood === 'wrong' ? 0.03 * Math.exp(-age * 14) * Math.sin(age * 30 + s) : 0.07 * Math.exp(-age * 2.6) * Math.sin(age * 70 + s)) * Math.sin((Math.PI * k) / n);
          ws.push(toWorld(u, v, STRING_W));
        }
        return ws;
      };
      stroke(run(-0.8, 0, 2), g, col, shine);
      if (shake && pl.fret > 0) stroke(run(0, from, Math.max(4, Math.ceil(from * 2))), g, col, shine);
      stroke(run(from, BOARD_END, shake ? 40 : Math.ceil((BOARD_END - from) * 2), shake), g, col, shine);
    }
  }

  // the spot being asked: a burning disc on the string, breathing, with a ring going out over the board
  drawSpot(cam, t) {
    if (!this.spot) return;
    const u = spotU(this.spot.fret), v = stringV(this.spot.string, u), w = STRING_W + 0.01;
    let base = this.mood === 'wrong' ? RED : this.mood === 'right' ? GREEN : EMBER;
    let core = this.mood === 'wrong' ? RED_HI : this.mood === 'right' ? GREEN_HI : GOLD;
    let r = SPOT_R * (1 + (this.mood === 'ask' ? 0.12 * Math.sin(t * 4) : 0.1));
    if (this.mood === 'right' && RIGHT_FX === 'trip' && this.pluck) {
      // the trip: the spot pulses and cycles colour with it
      const a = t - this.pluck.t;
      r = SPOT_R * (1.15 + 0.15 * Math.sin(a * 30));
      base = hue(125 + 70 * Math.sin(a * 16), 0.58); core = hue(125 + 70 * Math.sin(a * 16 + 2.5), 0.75);
    }
    if (this.mood === 'wrong' && this.pluck) {
      // wrong: the spot deflates and goes dull, like it lost its fire
      const k = Math.min(1, (t - this.pluck.t) / 0.35);
      r = SPOT_R * (1.1 - 0.45 * k);
      base = lerp(RED, [112, 28, 24], k); core = lerp(RED_HI, [140, 38, 32], k);
    }
    if (this.mood === 'right' && RIGHT_FX === 'mirror' && this.pluck) {
      // right (the mirror): the spot swells up and goes hot, springing a little past and settling
      const a = t - this.pluck.t, k = 1 - Math.exp(-a * 9) * Math.cos(a * 18);
      r = SPOT_R * (1.1 + 0.35 * k);
      base = lerp(GREEN, GREEN_HI, Math.min(1, k) * 0.35); core = lerp(GREEN_HI, [240, 255, 232], Math.min(1, k));
    }
    const disc = (rad, n = 16) => discPts(u, v, rad, n).map(([a, b]) => toWorld(a, b, w));
    if (this.mood === 'ask') {
      const ph = (t * 0.9) % 1;
      if (ph < 0.75) {
        this.lx.setLineDash([1, 1 + ph * 4]);
        this.fill(cam, disc(SPOT_R * (1.3 + ph * 1.8), 20), null, EMBER);
        this.lx.setLineDash([]);
      }
    }
    this.fill(cam, disc(r), base);
    this.fill(cam, disc(r * 0.45, 10), core);
    if (this.mood !== 'ask' && this.pluck) this.burst(cam, u, v, w, t - this.pluck.t, this.pluck.t);
  }

  // what an answer does, out on the board (so it turns with the neck):
  // right = a green ring bursts out and sparks jump off the spot and fall back;
  // wrong = the opposite, everything sinks: a dull ring closes in on the spot and a few dead flecks
  // drop off it onto the board (with the neck dimming and the head-shake, see frame / camera)
  burst(cam, u, v, w, age, seed) {
    const x = this.lx, rnd = (i) => { const q = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return q - Math.floor(q); };
    const ring = (rad, col, ph) => {
      x.setLineDash([1, 1 + ph * 5]);
      this.fill(cam, discPts(u, v, rad, 28).map(([a, b]) => toWorld(a, b, w)), null, col);
      x.setLineDash([]);
    };
    if (this.mood === 'right' && RIGHT_FX === 'trip') {
      // the trip: a teeming swarm of pixels spirals out of the spot like a vortex, every one cycling
      // colour (greens through cyan and gold, the odd magenta), inner ones spinning fastest.
      // (the rainbow ripples through the wood are in frame(), the colour-cycling string in strings())
      for (let i = 0; i < 96; i++) {
        const life = 0.55 + rnd(i) * 0.35;
        if (age > life) continue;
        const k = age / life, sp = 0.9 + rnd(i + 1) * 2.4, d = SPOT_R * 0.8 + age * sp * (1 - age * 0.45);
        const a = rnd(i + 2) * Math.PI * 2 + age * (7 / (1 + d * 2.5)) * (i % 2 ? 1 : -1) * 0.6 + age * 5;
        const h = i % 9 === 0 ? 300 + 40 * Math.sin(age * 20 + i) : 125 + 75 * Math.sin(rnd(i + 3) * 6.28 + age * 14);
        const lift = 0.03 * Math.sin(age * 25 + i);
        this.fill(cam, discPts(u + Math.cos(a) * d, v + Math.sin(a) * d, 0.028 + 0.025 * (1 - k), 5).map(([p, q]) => toWorld(p, q, w + lift)), hue(h, 0.55 + 0.2 * (1 - k)));
      }
    } else if (this.mood === 'right' && RIGHT_FX === 'mirror') {
      // the wrong one turned inside out: the ring bursts out of the spot, the dashes opening as it goes
      if (age < 0.4) { const k = age / 0.4; ring(SPOT_R * (1 + k * 2.4), lerp(GREEN_HI, GREEN, k), k); }
      // and bright flecks spring up off the spot, fast then slowing, instead of dropping
      for (let i = 0; i < 9; i++) {
        const life = 0.55 + rnd(i) * 0.3;
        if (age > life) continue;
        const k = age / life, a = (i / 9) * Math.PI * 2 + rnd(i + 20) * 0.8, d = SPOT_R * (0.9 + k * 1.6);
        const up = (1 - (1 - k) * (1 - k)) * (0.4 + rnd(i + 40) * 0.25);
        this.fill(cam, discPts(u + Math.cos(a) * d, v + Math.sin(a) * d, 0.035, 6).map(([p, q]) => toWorld(p, q, w + up)), lerp(GREEN_HI, GREEN, k));
      }
    } else if (this.mood === 'right') {
      // the classic (the fallback; RIGHT_FX = 'classic' brings it back)
      if (age < 0.5) ring(SPOT_R * (1.4 + age * 16), GREEN_HI, age / 0.5);
      if (age > 0.08 && age < 0.6) ring(SPOT_R * (1.2 + (age - 0.08) * 11), GREEN, (age - 0.08) / 0.52);
      for (let i = 0; i < 14; i++) {
        const life = 0.55 + rnd(i) * 0.35;
        if (age > life) continue;
        const a = (i / 14) * Math.PI * 2 + rnd(i + 20), d = SPOT_R + age * (1.6 + rnd(i + 40) * 1.8);
        const up = age * (3 + rnd(i + 60) * 3) - age * age * 9, k = age / life;
        if (w + up < 0.03) continue;
        const col = k < 0.4 ? GREEN_HI : GREEN, rad = 0.05 * (1 - k * 0.6);
        this.fill(cam, discPts(u + Math.cos(a) * d, v + Math.sin(a) * d, rad, 6).map(([p, q]) => toWorld(p, q, w + up)), col);
      }
    } else if (this.mood === 'wrong') {
      // the ring comes in from wide and closes on the spot, the dashes tightening as it shuts
      if (age < 0.4) { const k = age / 0.4; ring(SPOT_R * (3.4 - k * 2.4), lerp(RED, [120, 30, 26], k), 1 - k); }
      // dead flecks slide off the edge and drop onto the board, no bounce
      for (let i = 0; i < 7; i++) {
        const life = 0.6 + rnd(i) * 0.3;
        if (age > life) continue;
        const k = age / life, a = (i / 7) * Math.PI * 2 + rnd(i + 20) * 0.8, d = SPOT_R * (0.9 + k * 1.1);
        const drop = Math.min(w - 0.03, k * k * 0.5);
        this.fill(cam, discPts(u + Math.cos(a) * d, v + Math.sin(a) * d, 0.035, 6).map(([p, q]) => toWorld(p, q, w - drop)), lerp([150, 38, 30], [70, 40, 36], k));
      }
    }
  }

  // where the spot is on screen (scene pixels) and about how big
  spotAt(cam, s, n) {
    const u = spotU(n), v = stringV(s, u);
    const [x, y] = this.P(cam, u, v, STRING_W);
    const a = this.P(cam, u + SPOT_R, v, STRING_W), b = this.P(cam, u, v + SPOT_R, STRING_W);
    const r = Math.max(1.2, Math.hypot(a[0] - x, a[1] - y), Math.hypot(b[0] - x, b[1] - y));
    return { x, y, r, top: y - r };
  }

  setLabel(text, color) {
    const old = this.label;
    const { pts, cols } = shapeOf(text);
    const cells = pts.map(([px, py]) => {
      const hx = px - cols / 2, hy = py - 8;
      // each pixel flies up out of the spot to its place, in a quick ripple left to right
      return { hx, hy, x: 0, y: 4, vx: 0, vy: 0, delay: (px / cols) * 0.12 + Math.random() * 0.05 };
    });
    if (old) for (const c of old.cells) this.sparks.push({ x: c.x, y: c.y, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, life: 0.35, label: true, color: old.color });
    this.label = { text, color, cells, born: null };
  }

  frame(dt, t) {
    this.t = t;
    // ease toward where you're moving it
    const e = 1 - Math.exp(-dt / 0.06), V = this.view, T = this.viewTo;
    V.az += (T.az - V.az) * e; V.el += (T.el - V.el) * e; V.zoom += (T.zoom - V.zoom) * e;
    V.pan = add(V.pan, mul(sub(T.pan, V.pan), e));
    const cam = this.camera();
    this.scene(cam, t);

    // crisp it: every scene pixel is either there or not, with a faint living shimmer
    const img = this.lx.getImageData(0, 0, this.cols, this.rows);
    const d = img.data;
    // a wrong answer drains the neck: colour and light go out of it for a moment (the red stays)
    const wa = this.pluck ? t - this.pluck.t : 9;
    const swell = wa < 1 ? (wa < 0.12 ? wa / 0.12 : Math.max(0, 1 - (wa - 0.45) / 0.55)) : 0;
    const gloom = this.mood === 'wrong' ? swell : 0;
    // and a right one (the mirror) does the opposite: the neck lights up, colour and light pour in
    const glow = this.mood === 'right' && RIGHT_FX === 'mirror' ? swell : 0;
    // a right answer (the trip) sends rainbow ripples out through the wood from the spot: bands of
    // colour rolling outward, pixels flickering in them, all fading as it goes
    const sp = this.mood === 'right' && RIGHT_FX === 'trip' && wa < 0.85 && this.spot && cam.m[2] > 0.05 ? this.spotAt(cam, this.spot.string, this.spot.fret) : null;
    const tripFade = sp ? 1 - wa / 0.85 : 0, front = sp ? sp.r * (2 + wa * 30) : 0, tick = Math.floor(wa * 30);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const a = d[i + 3];
      if (a < 90) { d[i + 3] = 0; continue; }
      const k2 = 255 / a;
      const sh = 1 + 0.05 * Math.sin(t * 1.7 + ((p * 2654435761) >>> 0) % 628 / 100);
      let r = d[i] * k2 * sh, g = d[i + 1] * k2 * sh, b = d[i + 2] * k2 * sh;
      if (gloom && !(r > 100 && r > g * 1.8)) {
        const l = (r + g + b) / 3, m = 1 - 0.4 * gloom, s = 0.75 * gloom;
        r = (r + (l - r) * s) * m; g = (g + (l - g) * s) * m; b = (b + (l - b) * s) * m;
      }
      if (glow) {
        const l = (r + g + b) / 3, m = 1 + 0.3 * glow, s = 0.45 * glow;
        r = (r + (r - l) * s) * m; g = (g + (g - l) * s) * m * (1 + 0.06 * glow); b = (b + (b - l) * s) * m;
        r = Math.max(0, r); g = Math.max(0, g); b = Math.max(0, b);
      }
      if (sp) {
        const dx = (p % this.cols) - sp.x, dy = Math.floor(p / this.cols) - sp.y, dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < front) {
          const q = dist / sp.r, env = Math.exp(-(front - dist) / (sp.r * 8)) * tripFade;
          const band = Math.sin(q * 1.1 - wa * 16) > 0.15;
          const fl = (((p * 2654435761) >>> 0) ^ (tick * 40503)) % 7 === 0; // pixels flickering in the bands
          const amt = Math.min(0.85, env * (band ? 0.6 : 0.12) * (fl ? 1.7 : 1));
          if (amt > 0.03) {
            const c = hue(125 + 80 * Math.sin(q * 0.35 - wa * 9) + (fl ? 160 : 0), 0.58);
            r += (c[0] - r) * amt; g += (c[1] - g) * amt; b += (c[2] - b) * amt;
          }
        }
      }
      d[i] = Math.min(255, r); d[i + 1] = Math.min(255, g); d[i + 2] = Math.min(255, b);
      d[i + 3] = 255;
    }

    const spot = this.spot ? this.spotAt(cam, this.spot.string, this.spot.fret) : null;
    this.lx.putImageData(img, 0, 0);

    // blow it up into squares
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.lo, 0, 0, this.cols * this.cellDev, this.rows * this.cellDev);

    if (cam.m[2] > 0.05) this.drawNumbers(ctx, cam);
    // the label above the spot: chunky letters that pop out of the dot (only while you can see the board)
    const facing = cam.m[2] > 0.05;
    if (spot && facing) this.drawLabel(ctx, spot, dt);
    // the old label bursts apart when it changes; drawn around the spot, so it stays with the neck
    this.sparks = this.sparks.filter((s) => {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.life <= 0 || !spot || !facing) return false;
      this.square(ctx, spot, s.x, s.y, s.color, s.life / 0.35);
      return true;
    });
  }

  // fret numbers beside the neck on the low e side (where a guitar's side dots are), small and dim
  drawNumbers(ctx, cam) {
    const L = Math.round(2 * this.dpr), g = L >= 3 ? 1 : 0;
    for (const n of SIDE) {
      const u = (fretU(n - 1) + fretU(n)) / 2;
      const [x, y, z] = this.P(cam, u, hw(u) + 0.75, -0.3);
      if (z < 0.4) continue;
      const { pts, cols } = shapeOf(String(n));
      const ox = x * this.cellDev - (cols * L) / 2, oy = y * this.cellDev - 3.5 * L;
      if (ox < -40 || ox > this.canvas.width + 40) continue;
      ctx.fillStyle = rgb(this.spot && this.spot.fret === n && this.mood !== 'ask' ? (this.mood === 'wrong' ? RED : GREEN) : [126, 112, 92]);
      for (const [px, py] of pts) ctx.fillRect(Math.round(ox + px * L), Math.round(oy + py * L), L - g, L - g);
    }
  }

  // label pixels: chunky squares, laid out around an anchor above the spot
  square(ctx, spot, lx, ly, color, alpha = 1, rim = false) {
    const L = (this.cssW > 700 ? 4 : 3) * this.dpr;
    const ax = spot.x * this.cellDev, oy = spot.top * this.cellDev - 10 * this.dpr;
    ctx.fillStyle = rgb(color, Math.max(0, Math.min(1, alpha)));
    const g = L >= 3 ? 1 : 0, x = Math.round(ax + lx * L), y = Math.round(oy + ly * L);
    // rim: the cell grown by most of a cell all round, so neighbours join into one outline
    if (rim) { const b = Math.max(1, Math.round(L * 0.6)); ctx.fillRect(x - b, y - b, L + 2 * b, L + 2 * b); }
    else ctx.fillRect(x, y, L - g, L - g);
  }

  drawLabel(ctx, spot, dt) {
    const lab = this.label;
    if (!lab) return;
    if (lab.born === null) lab.born = this.t;
    const age = this.t - lab.born;
    const k = 260, c = 2 * Math.sqrt(k) * 0.62, lit = [];
    for (const p of lab.cells) {
      if (age < p.delay) continue;
      const ax = k * (p.hx - p.x) - c * p.vx, ay = k * (p.hy - p.y) - c * p.vy;
      p.vx += ax * dt; p.vy += ay * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const settle = Math.min(1, (age - p.delay) / 0.25);
      lit.push([p.x, p.y, settle < 1 ? lerp(BONE, lab.color, settle) : lab.color, settle * 1.5]);
    }
    // a dark pixel outline under the letters first, so gold still reads over maple, frets and pearl
    for (const [x, y, , a] of lit) this.square(ctx, spot, x, y, [18, 11, 9], a * 0.9, true);
    for (const [x, y, col, a] of lit) this.square(ctx, spot, x, y, col, a);
  }
}

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// a flat sign for the 5x7 font (the font has # for sharps but no ♭)
export const FLAT = ['#....', '#....', '#.##.', '##..#', '#..#.', '#.#..', '##...'];
// text → lit cells in the bitmap font, with ♯ and ♭
export function shapeOf(text) {
  const pts = []; let cx = 0;
  for (const ch of text) {
    const g = ch === '♯' ? glyph('#') : ch === '♭' ? FLAT : glyph(ch);
    if (g) g.forEach((row, y) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') pts.push([cx + i, y]); });
    cx += 6;
  }
  return { pts, cols: cx - 1, rows: 8 };
}
