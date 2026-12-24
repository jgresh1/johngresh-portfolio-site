// treekinds.js — the shapes of the trees: eight kinds, each built from a few hundred four-cornered pieces (leafy twigs
// and strips of bark), and the picture of twigs they are covered with. All of it is drawn here, nothing is loaded.
import * as THREE from 'three';

export const KIND = { oak: 0, beech: 1, spruce: 2, pine: 3, poplar: 4, palm: 5, acacia: 6, shrub: 7 };
// height, crown radius (metres, full grown), how far up the lowest leaves are (share of the height), colour of the leaf in good light
export const SPEC = [
  { h: 15.5, r: 6.6, low: 0.10, leaf: [0.066, 0.092, 0.026] },
  { h: 20.0, r: 5.5, low: 0.12, leaf: [0.072, 0.105, 0.030] },
  { h: 23.0, r: 3.9, low: 0.03, leaf: [0.030, 0.052, 0.026] },
  { h: 19.5, r: 4.2, low: 0.33, leaf: [0.048, 0.070, 0.032] },
  { h: 17.0, r: 1.9, low: 0.06, leaf: [0.052, 0.074, 0.026] },
  { h: 12.0, r: 3.4, low: 0.70, leaf: [0.074, 0.098, 0.034] },
  { h: 7.5, r: 5.2, low: 0.55, leaf: [0.085, 0.098, 0.040] },
  { h: 2.6, r: 1.9, low: 0.02, leaf: [0.075, 0.088, 0.038] },
];

export const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// One tree as pieces. Each corner carries: place, how much the wind moves it, normal, how open to the sky it is, place in the twig picture, tint, and whether it is bark.
export const FLOATS = 12;
export function buildTree(kind, quads, fine) {
  const out = new Float32Array(quads * 4 * FLOATS), R = rng(1000 + kind * 77 + (fine ? 0 : 5)), S = SPEC[kind]; let q = 0;
  const corner = (k, p, w, n, ao, u, v, tint, bark) => { const o = (q * 4 + k) * FLOATS; out[o] = p.x; out[o + 1] = p.y; out[o + 2] = p.z; out[o + 3] = w; out[o + 4] = n.x; out[o + 5] = n.y; out[o + 6] = n.z; out[o + 7] = ao; out[o + 8] = u; out[o + 9] = v; out[o + 10] = tint; out[o + 11] = bark; };
  // a strip of bark round a limb from a to b
  const limb = (a, b, ra, rb, sides, ao = 0.5) => {
    const d = b.clone().sub(a).normalize(), x = V(0, 0, 1).cross(d); if (x.lengthSq() < 0.01) x.set(1, 0, 0).cross(d); x.normalize(); const y = d.clone().cross(x), len = a.distanceTo(b);
    for (let i = 0; i < sides && q < quads; i++, q++) {
      const at = (j) => { const t = (j / sides) * Math.PI * 2; return x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); }, n0 = at(i), n1 = at(i + 1);
      const u0 = 0.752 + 0.24 * (i / sides), u1 = 0.752 + 0.24 * ((i + 1) / sides), v1 = Math.min(len / 6, 1) * 0.24;
      const w = (p) => 0.004 * p.y;
      corner(0, a.clone().addScaledVector(n0, ra), w(a), n0, ao, u0, 0.752, 1, 1); corner(1, a.clone().addScaledVector(n1, ra), w(a), n1, ao, u1, 0.752, 1, 1);
      corner(2, b.clone().addScaledVector(n0, rb), w(b), n0, ao, u0, 0.752 + v1, 1, 1); corner(3, b.clone().addScaledVector(n1, rb), w(b), n1, ao, u1, 0.752 + v1, 1, 1);
    }
  };
  // a twig: a flat piece through c, up along `up`, facing `face`; n: the way its leaves are taken to face as a mass
  const twig = (c, up, face, w, h, cell, n, ao, tint) => {
    if (q >= quads) return;
    const y = up.clone().normalize(), x = y.clone().cross(face).normalize(); if (!(x.lengthSq() > 0.5)) x.set(1, 0, 0);
    const cu = (cell % 4) * 0.25, cv = Math.floor(cell / 4) * 0.25, e = 0.004, wind = 0.012 * c.y + 0.02, flip = R() < 0.5;
    for (let k = 0; k < 4; k++) {
      const sx = (k & 1) - 0.5, sy = (k >> 1) - 0.5, p = c.clone().addScaledVector(x, sx * w).addScaledVector(y, sy * h), nn = n.clone().addScaledVector(x, sx * 0.55).addScaledVector(y, sy * 0.35).normalize();
      corner(k, p, wind * (0.7 + 0.6 * (k >> 1)), nn, ao, cu + e + ((flip ? 1 - (k & 1) : k & 1)) * (0.25 - 2 * e), cv + e + (k >> 1) * (0.25 - 2 * e), tint, 0);
    }
    q++;
  };
  const dir = () => { const z = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - z * z); return V(s * Math.cos(a), z, s * Math.sin(a)); };
  const H = S.h, r = S.r;
  if (kind === KIND.oak || kind === KIND.beech || kind === KIND.poplar || kind === KIND.shrub) {
    const shrub = kind === KIND.shrub, pop = kind === KIND.poplar, sides = fine ? 6 : 3, y0 = H * S.low, mid = (H + y0) / 2, hy = (H - y0) / 2;
    if (!shrub) { limb(V(0, -0.6, 0), V(0.1, y0 + hy * 0.3, 0), 0.028 * H * (pop ? 0.7 : 1), 0.018 * H * (pop ? 0.7 : 1), sides); limb(V(0.1, y0 + hy * 0.3, 0), V(0, mid + hy * 0.45, 0.1), 0.018 * H * (pop ? 0.7 : 1), 0.005 * H, sides); }
    // the crown is a heap of rounded masses, each a branch's own leaves
    const nC = shrub ? 6 : pop ? 9 : fine ? 15 : 11, C = [];
    for (let i = 0; i < nC; i++) {
      const t = (i + 0.5) / nC, y = pop ? y0 + (H - y0) * (0.08 + 0.84 * t) : y0 + (H - y0) * (0.09 + 0.74 * Math.pow(t, 0.85)), a = i * 2.39996 + R() * 0.7;
      const e = Math.sqrt(Math.max(1 - ((y - mid) / (hy * 1.25)) ** 2, 0.05)), d = pop ? r * 0.18 : r * e * (0.30 + 0.32 * R()), rr = pop ? r * (0.55 + 0.35 * Math.sin(Math.PI * Math.min(t + 0.12, 1))) : r * (shrub ? 0.55 : 0.42 + 0.14 * R());
      C.push({ c: V(Math.cos(a) * d, y, Math.sin(a) * d), r: rr });
    }
    if (!pop) C.push({ c: V(0, H - r * 0.42, 0), r: r * 0.42 });
    if (!shrub && !pop) for (const b of C.slice(0, fine ? 8 : 4)) limb(V(0, y0 + hy * (0.1 + 0.4 * R()), 0), b.c, 0.009 * H, 0.003 * H, fine ? 4 : 3, 0.35);
    const n = quads - q, cells = kind === KIND.beech ? [1, 2] : shrub ? [3, 2] : pop ? [2, 3] : [0, 1];
    const total = C.reduce((s, b) => s + b.r * b.r, 0), size = (fine ? 1.9 : 3.3) * (shrub ? 0.42 : pop ? 0.66 : 1);
    for (const b of C) for (let i = Math.round(n * b.r * b.r / total); i > 0 && q < quads; i--) {
      let d = dir(); if (d.y < -0.35) d.y *= -0.6; d.normalize();
      const c = b.c.clone().addScaledVector(d.clone().multiply(V(1, pop ? 1.7 : 0.82, 1)), b.r * (0.62 + 0.38 * R())), out_ = c.clone().sub(V(0, mid - hy * 0.25, 0)).divide(V(r, hy, r)), rad = Math.min(out_.length(), 1);
      if (c.y < y0 * 0.8) c.y = y0 * 0.8 + R() * 0.5;
      const nn = d.clone().multiplyScalar(0.75).addScaledVector(out_.normalize(), 0.45).add(V(0, 0.18, 0)).normalize(), face = d.clone().addScaledVector(dir(), 0.75).normalize();
      const under = (c.y - y0) / (H - y0), ao = THREE.MathUtils.clamp((0.25 + 0.75 * rad * rad) * (0.45 + 0.6 * under) * (0.72 + 0.28 * Math.max(d.y, 0)), 0.12, 1);
      twig(c, dir().add(V(0, 0.6, 0)), face, size * (0.8 + 0.45 * R()), size * (0.8 + 0.45 * R()), cells[R() < 0.6 ? 0 : 1], nn, ao, 0.86 + 0.28 * R());
    }
  } else if (kind === KIND.spruce) {
    limb(V(0, -0.6, 0), V(0, H * 0.5, 0), 0.24, 0.13, fine ? 6 : 3); limb(V(0, H * 0.5, 0), V(0, H * 0.97, 0), 0.13, 0.02, fine ? 4 : 3);
    // boughs all the way up, longest at the foot; they droop low down and rise near the top, and hang in no strict rings
    const n = quads - q;
    for (let i = 0; i < n; i++) {
      const t = Math.pow((i + 0.5) / n, 1.32), y = H * (S.low + (0.985 - S.low) * t) + (R() - 0.5) * 0.5, a = i * 2.39996 + R() * 0.5, o = V(Math.cos(a), 0, Math.sin(a));
      const len = (r * Math.pow(1 - t, 0.80) * (0.72 + 0.42 * R()) + 0.35) * 1.05, inner = R() < 0.3, droop = 0.62 - 1.0 * t + (R() - 0.5) * 0.35, up = o.clone().add(V(0, -droop, 0)).normalize(), L = inner ? len * 0.62 : len;
      const c = V(0, y, 0).addScaledVector(up, L * 0.5), ao = THREE.MathUtils.clamp((inner ? 0.18 : 0.42 + 0.35 * R()) + 0.42 * t, 0.12, 1);
      twig(c, up, V(0, 1, 0).addScaledVector(o, 0.55).addScaledVector(dir(), 0.7), Math.max(L * (fine ? 0.62 : 1.0), 0.6), L, 4, o.clone().multiplyScalar(0.8).add(V(0, 0.5, 0)).normalize(), ao, 0.80 + 0.36 * R());
    }
  } else if (kind === KIND.pine) {
    limb(V(0, -0.6, 0), V(0.15, H * 0.55, 0.1), 0.30, 0.19, fine ? 6 : 3); limb(V(0.15, H * 0.55, 0.1), V(0, H * 0.94, 0), 0.19, 0.04, fine ? 5 : 3);
    const nC = fine ? 19 : 13, C = [];
    for (let i = 0; i < nC; i++) { const t = (i + 0.5) / nC, y = H * (S.low + (0.95 - S.low) * t), a = i * 2.39996 + R() * 0.6, d = r * (0.70 - 0.56 * t) * (0.5 + 0.6 * R()); C.push({ c: V(Math.cos(a) * d, y, Math.sin(a) * d), r: r * (0.50 - 0.16 * t) }); }
    for (const b of C.slice(0, fine ? 14 : 5)) limb(V(0.1, b.c.y - 1.1, 0.05), b.c, 0.07, 0.03, 3, 0.35);
    const n = quads - q, size = fine ? 1.35 : 2.3;
    for (let i = 0; i < n; i++) {
      const b = C[i % C.length], d = dir(); d.y = Math.abs(d.y) * 0.9 - 0.12; d.normalize();
      const c = b.c.clone().addScaledVector(d.clone().multiply(V(1, 0.72, 1)), b.r * (0.4 + 0.7 * R())), ao = THREE.MathUtils.clamp(0.42 + 0.35 * d.y + 0.3 * (c.y / H - S.low), 0.15, 1);
      twig(c, d.clone().add(V(0, 0.7, 0)), dir(), size * (0.8 + 0.4 * R()), size * (0.8 + 0.4 * R()), 5, d.clone().multiplyScalar(0.7).add(V(0, 0.5, 0)).normalize(), ao, 0.84 + 0.32 * R());
    }
  } else if (kind === KIND.palm) {
    let a = V(0, -0.5, 0); const lean = V(0.9 * R(), 0, 0.9 * R());
    for (let i = 1; i <= 4; i++) { const t = i / 4, b = V(lean.x * t * t, H * 0.86 * t, lean.z * t * t); limb(a, b, 0.21 - 0.05 * (t - 0.25), 0.19 - 0.05 * t, fine ? 6 : 3); a = b; }
    // each frond in three lengths, arching over
    const f = Math.floor((quads - q) / 3); 
    for (let i = 0; i < f; i++) {
      const az = i * 2.39996, rise = 1.05 - 1.75 * (i / f), o = V(Math.cos(az), 0, Math.sin(az)); let p = a.clone(), up = rise; const L = r * 0.40;
      for (let s = 0; s < 3; s++) { const d = o.clone().multiplyScalar(Math.cos(up)).add(V(0, Math.sin(up), 0)); twig(p.clone().addScaledVector(d, L / 2), d, V(0, 1, 0).addScaledVector(o, 0.2 + 0.4 * (R() - 0.5)), 1.5 * (s === 2 ? 0.75 : 1), L * 1.06, 8 + s, V(0, 0.8, 0).addScaledVector(o, 0.5).normalize(), 0.45 + 0.5 * (1 - i / f), 0.85 + 0.3 * R()); p.addScaledVector(d, L); up -= 0.42 + 0.12 * R(); }
    }
  } else {
    // acacia: limbs that fork low and a flat roof of small leaves
    limb(V(0, -0.5, 0), V(0.1, H * 0.34, 0), 0.20, 0.14, fine ? 6 : 3);
    const nC = fine ? 11 : 8, C = [];
    for (let i = 0; i < nC; i++) { const a = i * 2.39996, d = r * Math.sqrt((i + 0.4) / nC) * 0.78; C.push({ c: V(Math.cos(a) * d, H * (0.88 - 0.10 * (d / r) ** 2 + 0.05 * R()), Math.sin(a) * d), r: r * 0.36 }); }
    for (const b of C) limb(V(0.1, H * 0.34, 0), b.c.clone().add(V(0, -0.35, 0)), 0.08, 0.03, 3, 0.4);
    const n = quads - q, size = fine ? 1.5 : 2.5;
    for (let i = 0; i < n; i++) { const b = C[i % C.length], d = dir(), c = b.c.clone().addScaledVector(d.clone().multiply(V(1, 0.24, 1)), b.r * (0.4 + 0.7 * R())); twig(c, dir().add(V(0, 0.2, 0)), V(0, 1, 0).addScaledVector(dir(), 0.7), size * (0.8 + 0.4 * R()), size * (0.8 + 0.4 * R()), 3, d.clone().multiplyScalar(0.45).add(V(0, 0.75, 0)).normalize(), 0.5 + 0.45 * Math.max(d.y, 0) + 0.1 * R(), 0.85 + 0.3 * R()); }
  }
  // pieces not needed lie folded up at one point
  for (; q < quads; q++) for (let k = 0; k < 4; k++) corner(k, V(0, 0.5, 0), 0, V(0, 1, 0), 0.5, 0.9, 0.9, 1, 1);
  return out;
}

// The twigs: sixteen little pictures, grey where the leaf is lit or shaded, clear between the leaves.
// 0, 1 broad leaves · 2, 3 small leaves · 4 a spruce bough · 5 a tuft of pine needles · 8, 9, 10 a palm frond from stalk to tip · 15 bark
export function twigPicture(size = 1024) {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size }), c = cv.getContext('2d', { willReadFrequently: true }), T = size / 4;
  const R = rng(42), g = (v) => { v = Math.round(THREE.MathUtils.clamp(v, 0, 255)); return `rgb(${v},${v},${v})`; };
  const cell = (i, draw) => { c.save(); c.beginPath(); c.rect((i % 4) * T, Math.floor(i / 4) * T, T, T); c.clip(); c.translate((i % 4) * T, Math.floor(i / 4) * T); c.scale(T, T); draw(); c.restore(); };
  const leaf = (x, y, a, l, w, v) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.45, -w, l, 0); c.quadraticCurveTo(l * 0.45, w, 0, 0); c.fillStyle = g(v); c.fill(); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.45, w, l, 0); c.lineTo(0, 0); c.fillStyle = g(v * 0.84); c.fill(); c.restore(); };
  // broad leaves grow on side shoots, each with its own fan of leaves; the shoots at the back are darker, those in front lighter
  const spray = (shoots, per, l, w, seed) => () => {
    const S = []; for (let s = 0; s < shoots; s++) { const a = s * 2.39996 + seed, d = 0.40 * Math.sqrt((s + 0.3) / shoots) * (0.85 + 0.3 * R()); S.push([0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, a + (R() - 0.5) * 1.6]); }
    for (const [x, y] of S) { c.strokeStyle = g(62); c.lineWidth = 0.006; c.beginPath(); c.moveTo(0.5, 0.5); c.quadraticCurveTo((0.5 + x) / 2 + (R() - 0.5) * 0.1, (0.5 + y) / 2 + (R() - 0.5) * 0.1, x, y); c.stroke(); }
    S.sort(() => R() - 0.5).forEach(([x, y, a], s) => { const tone = 84 + 96 * (s / shoots); for (let i = 0; i < per; i++) { const t = i / per, b = a + (i & 1 ? 1 : -1) * (1.1 - 0.7 * t) + (R() - 0.5) * 0.9, px = x + Math.cos(a) * (t - 0.6) * l * 2.2, py = y + Math.sin(a) * (t - 0.6) * l * 2.2, k = l * (0.75 + 0.5 * R()); if (Math.hypot(px + Math.cos(b) * k - 0.5, py + Math.sin(b) * k - 0.5) < 0.485) leaf(px, py, b, k, w * (0.8 + 0.4 * R()), tone + 46 * R() + 24 * t); } });
  };
  cell(0, spray(46, 11, 0.062, 0.021, 0.3)); cell(1, spray(52, 11, 0.056, 0.020, 1.1)); cell(2, spray(70, 11, 0.046, 0.015, 2.0)); cell(3, spray(84, 12, 0.036, 0.012, 0.9));
  // spruce: a bough seen from above, side twigs both ways and needles on all of them
  cell(4, () => {
    const needles = (x0, y0, x1, y1, n, l) => { for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, a = Math.atan2(y1 - y0, x1 - x0) + (i & 1 ? 0.75 : -0.75) + (R() - 0.5) * 0.35; c.strokeStyle = g(95 + 130 * R()); c.lineWidth = 0.0085; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } };
    for (let k = 0; k < 13; k++) { const t = k / 12, y = 0.03 + 0.86 * t, L = 0.44 * Math.pow(1 - t, 0.75) + 0.05; for (const s of [-1, 1]) { const x1 = 0.5 + s * L, y1 = Math.min(y + L * 0.62, 0.97); c.strokeStyle = g(60); c.lineWidth = 0.008; c.beginPath(); c.moveTo(0.5, y); c.lineTo(x1, y1); c.stroke(); needles(0.5, y, x1, y1, Math.round(16 + 90 * L), 0.036); } }
    c.strokeStyle = g(60); c.lineWidth = 0.014; c.beginPath(); c.moveTo(0.5, 0); c.lineTo(0.5, 0.93); c.stroke(); needles(0.5, 0.04, 0.5, 0.96, 80, 0.045);
  });
  cell(5, () => { for (let k = 0; k < 15; k++) { const x = 0.5 + (R() - 0.5) * 0.52, y = 0.5 + (R() - 0.5) * 0.52; for (let i = 0; i < 46; i++) { const a = R() * 6.283, l = 0.11 + 0.08 * R(); c.strokeStyle = g(80 + 9 * k + 50 * R()); c.lineWidth = 0.007; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } } });
  for (let s = 0; s < 3; s++) cell(8 + s, () => { const w = (t) => 0.44 * Math.sin(Math.PI * Math.min(0.14 + (s + t) / 3 * 0.86, 1)) + 0.03; for (let i = 0; i < 44; i++) { const y = i / 44; for (const q of [-1, 1]) { const l = w(y); c.strokeStyle = g(95 + 110 * R()); c.lineWidth = 0.017; c.beginPath(); c.moveTo(0.5, y); c.quadraticCurveTo(0.5 + q * l * 0.6, y + 0.05, 0.5 + q * l, y + 0.13 + 0.05 * R()); c.stroke(); } } c.strokeStyle = g(120); c.lineWidth = 0.03 - 0.008 * s; c.beginPath(); c.moveTo(0.5, 0); c.lineTo(0.5, 1); c.stroke(); });
  // bark: plates and furrows, all the way across
  cell(15, () => { c.fillStyle = g(120); c.fillRect(0, 0, 1, 1); for (let i = 0; i < 420; i++) { const x = R(), y = R(); c.fillStyle = g(60 + 120 * R()); c.globalAlpha = 0.55; c.beginPath(); c.ellipse(x, y, 0.010 + 0.014 * R(), 0.03 + 0.07 * R(), 0, 0, 6.283); c.fill(); } c.globalAlpha = 1; });
  return cv;
}
