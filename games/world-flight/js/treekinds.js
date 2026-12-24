// treekinds.js — the shapes of the trees: ten kinds, each built from a few hundred four-cornered pieces (leafy twigs
// and strips of bark), and the picture of twigs they are covered with. All of it is drawn here, nothing is loaded.
import * as THREE from 'three';

export const KIND = { oak: 0, beech: 1, spruce: 2, pine: 3, poplar: 4, palm: 5, acacia: 6, shrub: 7, bareOak: 8, bareBeech: 9 };      // (the last two: the first two without their leaves)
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
  { h: 15.5, r: 6.6, low: 0.10, leaf: [0.112, 0.094, 0.076] },
  { h: 20.0, r: 5.5, low: 0.12, leaf: [0.110, 0.095, 0.080] },
];

export const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// One tree as pieces. Each corner carries: place, how much the wind moves it, normal, how open to the sky it is, place in the twig picture, tint, and whether it is bark.
export const FLOATS = 12;
// fine: 2 for one seen from close to, 1 a little way off, 0 far off
export function buildTree(which, quads, fine) {
  const none = which >= KIND.bareOak, kind = none ? which - KIND.bareOak : which, out = new Float32Array(quads * 4 * FLOATS), R = rng(1000 + kind * 77 + (fine ? 0 : 5)), S = SPEC[kind]; let q = 0;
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
  // (v0 to v1: the stretch of the picture used, from the stalk's end; hung: the picture has a top and a bottom and is not turned over)
  const twig = (c, up, face, w, h, cell, n, ao, tint, v0 = 0, v1 = 1, hung = false) => {
    if (q >= quads) return;
    const y = up.clone().normalize(), x = y.clone().cross(face).normalize(); if (!(x.lengthSq() > 0.5)) x.set(1, 0, 0);
    const cu = (cell % 4) * 0.25, cv = Math.floor(cell / 4) * 0.25, e = 0.004, wind = 0.012 * c.y + 0.02, flip = R() < 0.5 && !hung;
    for (let k = 0; k < 4; k++) {
      const sx = (k & 1) - 0.5, sy = (k >> 1) - 0.5, p = c.clone().addScaledVector(x, sx * w).addScaledVector(y, sy * h), nn = n.clone().addScaledVector(x, sx * 0.55).addScaledVector(y, sy * 0.35).normalize();
      corner(k, p, wind * (0.7 + 0.6 * (k >> 1)), nn, ao, cu + e + ((flip ? 1 - (k & 1) : k & 1)) * (0.25 - 2 * e), cv + e + (k >> 1 ? v1 : v0) * (0.25 - 2 * e), tint, 0);
    }
    q++;
  };
  const dir = () => { const z = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - z * z); return V(s * Math.cos(a), z, s * Math.sin(a)); };
  const H = S.h, r = S.r;
  if (kind === KIND.oak || kind === KIND.beech || kind === KIND.poplar || kind === KIND.shrub) {
    const shrub = kind === KIND.shrub, pop = kind === KIND.poplar, sides = fine ? 6 : 3, y0 = H * S.low, mid = (H + y0) / 2, hy = (H - y0) / 2;
    if (!shrub) { limb(V(0, -0.6, 0), V(0.1, y0 + hy * 0.3, 0), 0.028 * H * (pop ? 0.7 : 1), 0.018 * H * (pop ? 0.7 : 1), sides); limb(V(0.1, y0 + hy * 0.3, 0), V(0, mid + hy * 0.45, 0.1), 0.018 * H * (pop ? 0.7 : 1), 0.005 * H, sides); }
    // the crown is a heap of rounded masses, each a branch's own leaves
    const nC = shrub ? 6 : pop ? 9 : fine ? 17 : 11, C = [];
    for (let i = 0; i < nC; i++) {
      const t = (i + 0.5) / nC, y = pop ? y0 + (H - y0) * (0.08 + 0.84 * t) : y0 + (H - y0) * (0.09 + 0.74 * Math.pow(t, 0.85)), a = i * 2.39996 + R() * 0.7;
      const e = Math.sqrt(Math.max(1 - ((y - mid) / (hy * 1.25)) ** 2, 0.05)), d = pop ? r * 0.18 : r * e * (0.30 + 0.32 * R()), rr = pop ? r * (0.55 + 0.35 * Math.sin(Math.PI * Math.min(t + 0.12, 1))) : r * (shrub ? 0.55 : 0.42 + 0.14 * R());
      C.push({ c: V(Math.cos(a) * d, y, Math.sin(a) * d), r: rr });
    }
    if (!pop) C.push({ c: V(0, H - r * 0.42, 0), r: r * 0.42 });
    // (without leaves the whole frame is seen: a branch to every mass, and from its end others outward and up)
    if (none) for (const b of C) {
      const from = V(0, Math.min(y0 + hy * (0.05 + 0.5 * R()), b.c.y - 0.4), 0), bend = from.clone().lerp(b.c, 0.55).add(V(0, -0.05 * H * R(), 0)); if (fine) { limb(from, bend, 0.0085 * H, 0.0058 * H, 4, 0.5); limb(bend, b.c, 0.0058 * H, 0.0034 * H, 3, 0.6); } else limb(from, b.c, 0.0085 * H, 0.0036 * H, 3, 0.55);
      for (let j = 0; j < (fine ? 4 : 1); j++) { const d = dir().add(b.c.clone().sub(V(0, mid, 0)).multiplyScalar(0.8 / r)).add(V(0, 0.55, 0)).normalize(); limb(b.c, b.c.clone().addScaledVector(d, b.r * (0.75 + 0.35 * R())), 0.0034 * H, 0.0010 * H, fine ? 3 : 2, 0.75); }
    }
    else if (!shrub && !pop) for (const b of C.slice(0, fine ? 8 : 4)) limb(V(0, y0 + hy * (0.1 + 0.4 * R()), 0), b.c, 0.009 * H, 0.003 * H, fine ? 4 : 3, 0.35);
    const n = quads - q, cells = none ? [13, 14] : kind === KIND.beech ? [1, 11] : shrub ? [3, 2] : pop ? [2, 3] : [0, 12];
    const total = C.reduce((s, b) => s + b.r * b.r, 0), size = [3.5, 2.15, 1.60][fine] * (none ? 1.25 : shrub ? 0.42 : pop ? 0.66 : 1);
    for (const b of C) for (let i = Math.round(n * b.r * b.r / total), miss = 0; i > 0 && q < quads; i--) {
      let d = dir(); if (d.y < -0.35) d.y *= -0.6; d.normalize();
      const c = b.c.clone().addScaledVector(d.clone().multiply(V(1, pop ? 1.7 : 0.82, 1)), b.r * (0.62 + 0.38 * R())), out_ = c.clone().sub(V(0, mid - hy * 0.25, 0)).divide(V(r, hy, r)), rad = Math.min(out_.length(), 1);
      // (what lies well inside a neighbouring mass is never seen: it is put elsewhere, and only near the join is it left, in the dark)
      let deep = 0; for (const o of C) if (o !== b) deep = Math.max(deep, 1 - c.distanceTo(o.c) / o.r); if (deep > (none ? 0.6 : 0.32) && miss++ < 400) { i++; continue; }
      if (c.y < y0 * 0.8) c.y = y0 * 0.8 + R() * 0.5;
      const face = d.clone().addScaledVector(dir(), 0.75).normalize(), nn = d.clone().multiplyScalar(0.80).addScaledVector(out_.normalize(), 0.32).addScaledVector(face, 0.35).add(V(0, 0.15, 0)).normalize();
      const under = (c.y - y0) / (H - y0), ao = THREE.MathUtils.clamp((0.30 + 0.70 * rad * rad) * (0.50 + 0.55 * under) * (0.46 + 0.54 * THREE.MathUtils.smoothstep(d.y, -0.45, 0.75)) * (1 - 1.5 * Math.max(deep, 0)), 0.10, 1);
      if (none) { twig(c, d.clone().addScaledVector(dir(), 0.55).add(V(0, 0.35, 0)), dir(), size * (0.8 + 0.45 * R()), size * (0.85 + 0.5 * R()), cells[R() < 0.5 ? 0 : 1], nn, 0.45 + 0.55 * rad * (0.5 + 0.5 * under), 0.80 + 0.40 * R()); continue; }
      twig(c, dir().add(V(0, 0.6, 0)), face, size * (0.8 + 0.45 * R()), size * (0.8 + 0.45 * R()), cells[R() < 0.6 ? 0 : 1], nn, ao, 0.84 + 0.32 * R());
    }
  } else if (kind === KIND.spruce) {
    limb(V(0, -0.6, 0), V(0, H * 0.5, 0), 0.24, 0.13, fine ? 6 : 3); limb(V(0, H * 0.5, 0), V(0, H * 0.97, 0), 0.11, 0.015, fine ? 4 : 3);
    // Boughs all the way up, longest at the foot. Each leaves the trunk level or a little upward, sinks in the middle and
    // lifts again at its tip, and from it the side twigs hang like a fringe: that fringe is what a spruce looks like from the side.
    for (let i = 0; i < 2; i++) twig(V(0, H * 0.972, 0), V(0, 1, 0), i ? V(1, 0, 0.2) : V(0.2, 0, 1), H * 0.026, H * 0.056, 4, V(0.3, 0.9, 0.2).normalize(), 0.95, 1);
    const each = fine ? 4 : 2, n = Math.floor((quads - q) / each);
    for (let i = 0; i < n; i++) {
      const t = Math.pow((i + 0.5) / n, 1.12), y = Math.max(H * (S.low + 0.03 + (0.955 - S.low) * t) + (R() - 0.5) * 0.4, 1.3), a = i * 2.39996 + R() * 0.5, o = V(Math.cos(a), 0, Math.sin(a)), side = V(-o.z, 0, o.x);
      const len = (r * Math.pow(1 - t, 0.82) * (0.60 + 0.54 * R()) + 0.42 * (1 - 0.72 * t * t * t)) * 1.08, e1 = -0.42 + 0.95 * t * t + (R() - 0.5) * 0.22, e2 = e1 - 0.10 + 0.45 * t, tint = 0.78 + 0.40 * R(), deep = 0.30 + 0.45 * t, wide = Math.max(len * 0.50, 0.50);
      const d1 = o.clone().multiplyScalar(Math.cos(e1)).add(V(0, Math.sin(e1), 0)), d2 = o.clone().multiplyScalar(Math.cos(e2)).add(V(0, Math.sin(e2), 0)), p0 = V(0, y, 0), p1 = p0.clone().addScaledVector(d1, len * 0.55), p2 = p1.clone().addScaledVector(d2, len * 0.45), nn = o.clone().multiplyScalar(0.55).add(V(0, 0.75, 0)).normalize(), nd = o.clone().multiplyScalar(0.95).add(V(0, 0.12, 0)).normalize(), tip = R() < 0.5 ? 0.12 : -0.12;
      if (fine) {
        const lay = V(0, 1, 0).addScaledVector(side, (R() - 0.5) * 1.1);
        twig(p0.clone().lerp(p1, 0.5), d1, lay, wide * 1.9, len * 0.57, 4, nn, THREE.MathUtils.clamp(deep * 0.75, 0.12, 1), tint, 0, 0.55);
        twig(p1.clone().lerp(p2, 0.5), d2, lay, wide * 1.9, len * 0.47, 4, nn, THREE.MathUtils.clamp(deep + 0.32, 0.12, 1), tint * 1.06, 0.55, 1);
        const drop = Math.min(0.30 + 0.30 * len * (1 - 0.6 * t), 1.25);
        twig(p0.clone().lerp(p1, 0.62).addScaledVector(V(0, -1, 0), drop * 0.46), d1, side, drop, len * 0.55, 6, nd, THREE.MathUtils.clamp(deep * 0.62, 0.10, 1), tint * 0.92, 0, 0.55, true);
        twig(p1.clone().lerp(p2, 0.5).addScaledVector(V(0, -1, 0), drop * 0.46).addScaledVector(side, tip), d2, side, drop, len * 0.46, 6, nd, THREE.MathUtils.clamp(deep + 0.18, 0.12, 1), tint, 0.55, 1, true);
      } else {
        const d = p2.clone().sub(p0), L = d.length(), mid = p0.clone().lerp(p2, 0.5); d.normalize();
        twig(mid, d, V(0, 1, 0).addScaledVector(side, (R() - 0.5) * 0.9), Math.max(L * 1.05, 0.7), L, 4, nn, THREE.MathUtils.clamp(deep + 0.22, 0.12, 1), tint);
        const drop = Math.min(0.5 + 0.45 * L * (1 - 0.6 * t), 1.9); twig(mid.addScaledVector(V(0, -1, 0), drop * 0.42), d, side, drop, L, 6, nd, THREE.MathUtils.clamp(deep + 0.05, 0.12, 1), tint * 0.95, 0, 1, true);
      }
    }
  } else if (kind === KIND.pine) {
    limb(V(0, -0.6, 0), V(0.15, H * 0.55, 0.1), 0.30, 0.19, fine ? 6 : 3); limb(V(0.15, H * 0.55, 0.1), V(0, H * 0.94, 0), 0.19, 0.04, fine ? 5 : 3);
    const nC = fine ? 21 : 13, C = [];
    for (let i = 0; i < nC; i++) { const t = (i + 0.5) / nC, y = H * (S.low + (0.95 - S.low) * t), a = i * 2.39996 + R() * 0.6, d = r * (0.70 - 0.56 * t) * (0.5 + 0.6 * R()); C.push({ c: V(Math.cos(a) * d, y, Math.sin(a) * d), r: r * (0.50 - 0.16 * t) }); }
    for (const b of C.slice(0, fine ? 14 : 5)) limb(V(0.1, b.c.y - 1.1, 0.05), b.c, 0.07, 0.03, 3, 0.35);
    const n = quads - q, size = [2.4, 1.5, 1.15][fine];
    for (let i = 0; i < n; i++) {
      const b = C[i % C.length], d = dir(); d.y = Math.abs(d.y) * 0.9 - 0.12; d.normalize();
      const c = b.c.clone().addScaledVector(d.clone().multiply(V(1, 0.72, 1)), b.r * (0.4 + 0.7 * R())), ao = THREE.MathUtils.clamp(0.42 + 0.35 * d.y + 0.3 * (c.y / H - S.low), 0.15, 1);
      twig(c, d.clone().add(V(0, 0.7, 0)), dir(), size * (0.8 + 0.4 * R()), size * (0.8 + 0.4 * R()), R() < 0.5 ? 5 : 7, d.clone().multiplyScalar(0.7).add(V(0, 0.5, 0)).normalize(), ao, 0.84 + 0.32 * R());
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
    const n = quads - q, size = [2.6, 1.6, 1.2][fine];
    for (let i = 0; i < n; i++) { const b = C[i % C.length], d = dir(), c = b.c.clone().addScaledVector(d.clone().multiply(V(1, 0.24, 1)), b.r * (0.4 + 0.7 * R())); twig(c, dir().add(V(0, 0.2, 0)), V(0, 1, 0).addScaledVector(dir(), 0.7), size * (0.8 + 0.4 * R()), size * (0.8 + 0.4 * R()), 3, d.clone().multiplyScalar(0.45).add(V(0, 0.75, 0)).normalize(), 0.5 + 0.45 * Math.max(d.y, 0) + 0.1 * R(), 0.85 + 0.3 * R()); }
  }
  // pieces not needed lie folded up at one point
  for (; q < quads; q++) for (let k = 0; k < 4; k++) corner(k, V(0, 0.5, 0), 0, V(0, 1, 0), 0.5, 0.9, 0.9, 1, 1);
  return out;
}

// Reading the twigs' picture: x how light, y how much leaf there is (0.42 and over is leaf). Seen small, the dots between
// the leaves are mixed in: the light is divided by the share of leaf to get the leaf's own back, and the share is set so
// that about as much of a twig is leaf as there is close to: more, and it turns into a flat patch; less, and trees go thin.
export const TWIG_GLSL = /* glsl */`
vec2 tTwigAt( sampler2D t, vec2 u ) {
  vec4 w = texture2D( t, u ); vec2 x = u * vec2( textureSize( t, 0 ) ); float lod = max( 0.5 * log2( max( dot( dFdx( x ), dFdx( x ) ), dot( dFdy( x ), dFdy( x ) ) ) ), 0.0 );
  return vec2( min( w.r / max( w.a, 0.06 ), 1.0 ), w.a * ( 1.0 - 0.14 * min( lod, 1.0 ) + 0.10 * clamp( lod - 1.5, 0.0, 4.0 ) ) );
}`;

// The twigs: sixteen little pictures, grey where the leaf is lit or shaded, clear between the leaves.
// 0, 1, 11, 12 broad leaves · 2, 3 small leaves · 4 a spruce bough from above · 6 the same bough's hanging twigs from the side · 5, 7 pine shoots · 8, 9, 10 a palm frond from stalk to tip · 13, 14 a branch without leaves · 15 bark
// Each is a branch with side shoots and theirs, and air between them at every size: that way it stays a branch, and does
// not turn into a flat patch, when it is seen from so far that single leaves are lost.
export function twigPicture(size = 1024) {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size }), c = cv.getContext('2d', { willReadFrequently: true }), T = size / 4;
  const R = rng(42), g = (v) => { v = Math.round(THREE.MathUtils.clamp(v, 0, 255)); return `rgb(${v},${v},${v})`; };
  const cell = (i, draw) => { c.save(); c.beginPath(); c.rect((i % 4) * T, Math.floor(i / 4) * T, T, T); c.clip(); c.translate((i % 4) * T, Math.floor(i / 4) * T); c.scale(T, T); draw(); c.restore(); };
  const leaf = (x, y, a, l, w, v) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.45, -w, l, 0); c.quadraticCurveTo(l * 0.45, w, 0, 0); c.fillStyle = g(v); c.fill(); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.45, w, l, 0); c.lineTo(0, 0); c.fillStyle = g(v * 0.82); c.fill(); c.restore(); };
  const stem = (x0, y0, x1, y1, w, v) => { c.strokeStyle = g(v); c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  // Leaves grow on shoots, shoots on side branches, those on a stalk that comes in from the edge. What is drawn later lies in front and is lighter.
  const spray = (branches, shoots, per, l, w, open) => () => {
    const S = [], a0 = Math.PI / 2 + (R() - 0.5) * 0.3, ex = 0.5 + Math.cos(a0) * 0.62, ey = Math.sin(a0) * 0.62;
    stem(0.5, 0, ex, ey, 0.011, 58);
    for (let b = 0; b <= branches; b++) {
      const t = 0.10 + 0.90 * (b / branches), x = 0.5 + (ex - 0.5) * t, y = ey * t, a = b === branches ? a0 : a0 + (b & 1 ? 1 : -1) * (1.18 - 0.45 * t + (R() - 0.5) * 0.35), L = (0.24 + 0.24 * Math.sin(Math.PI * Math.min(0.25 + 0.6 * t, 1))) * (0.8 + 0.35 * R()), bx = x + Math.cos(a) * L, by = y + Math.sin(a) * L;
      stem(x, y, bx, by, 0.007, 62);
      for (let s = 0; s < shoots; s++) { const u = (s + 0.7) / shoots, k = a + (s & 1 ? 1 : -1) * (0.95 - 0.5 * u) * (0.7 + 0.6 * R()); if (R() < open) continue; S.push([x + (bx - x) * u, y + (by - y) * u, s === shoots - 1 ? a : k, 0.075 + 0.05 * R()]); }
    }
    S.sort(() => R() - 0.5).forEach(([x, y, a, L], s) => {
      const tone = 78 + 92 * (s / S.length); stem(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.004, 70);
      for (let i = 0; i < per; i++) { const t = (i + 0.4) / per, b = a + (i === per - 1 ? 0 : (i & 1 ? 1 : -1) * (1.05 - 0.45 * t)) + (R() - 0.5) * 0.7, px = x + Math.cos(a) * t * L, py = y + Math.sin(a) * t * L, k = l * (0.72 + 0.5 * R()), qx = px + Math.cos(b) * k, qy = py + Math.sin(b) * k; if (Math.min(qx, qy, px, py) > 0.012 && Math.max(qx, qy, px, py) < 0.988) leaf(px, py, b, k, w * (0.8 + 0.4 * R()), tone + 50 * R() + 22 * t); }
    });
  };
  cell(0, spray(11, 8, 7, 0.062, 0.022, 0.12)); cell(12, spray(9, 9, 7, 0.060, 0.021, 0.18)); cell(1, spray(13, 8, 8, 0.054, 0.018, 0.12)); cell(11, spray(11, 9, 8, 0.052, 0.018, 0.16));
  cell(2, spray(13, 10, 8, 0.042, 0.015, 0.14)); cell(3, spray(14, 11, 9, 0.034, 0.012, 0.16));
  const needles = (x0, y0, x1, y1, n, l, lo, hi, wd = 0.006, spread = 0.75) => { const a0 = Math.atan2(y1 - y0, x1 - x0); for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, a = a0 + (i & 1 ? spread : -spread) + (R() - 0.5) * 0.4; stem(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, wd, lo + (hi - lo) * R()); } };
  // spruce, from above: side twigs both ways, shorter to the tip, uneven, each a narrow brush of needles with a gap to the next
  cell(4, () => {
    for (let k = 0; k < 17; k++) for (const s of [-1, 1]) { const t = (k + 0.5 * R()) / 17, y = 0.02 + 0.90 * t, L = (0.40 * Math.pow(1 - t, 0.62) + 0.05) * (0.62 + 0.5 * R()), x1 = 0.5 + s * L, y1 = Math.min(y + L * (0.55 + 0.35 * R()), 0.985); stem(0.5, y, x1, y1, 0.006, 58); needles(0.5 + s * 0.02, y + 0.01, x1, y1, Math.round(16 + 150 * L), 0.030, 78, 205, 0.0065); if (L > 0.2) for (let j = 1; j < 4; j++) { const u = 0.25 + 0.2 * j, px = 0.5 + s * L * u, py = y + (y1 - y) * u, z = 0.06 + 0.05 * R(); needles(px, py, px + s * z * 0.35, Math.min(py + z, 0.985), 16, 0.026, 90, 215, 0.0065); } }
    stem(0.5, 0, 0.5, 0.94, 0.012, 58); needles(0.5, 0.03, 0.5, 0.97, 130, 0.045, 85, 215, 0.0065);
  });
  // spruce, from the side: the bough runs up the left edge, its twigs hang to the right, long and short by turns
  cell(6, () => {
    for (let k = 0; k < 34; k++) { const y = 0.012 + 0.95 * (k + 0.6 * R()) / 34, L = (0.30 + 0.64 * Math.pow(R(), 0.8)) * (1 - 0.45 * y), y1 = Math.min(y + (0.10 + 0.10 * R()) * L, 0.985); stem(0.0, y, L, y1, 0.005, 55); needles(0.0, y, L, y1, Math.round(110 * L) + 8, 0.022, 62, 185, 0.0065, 0.6); }
    needles(0.01, 0.01, 0.03, 0.98, 130, 0.055, 85, 210);
  });
  const pine = (tufts, seed) => () => { for (let k = 0; k < tufts; k++) { const a = k * 2.39996 + seed, d = 0.37 * Math.sqrt((k + 0.4) / tufts), x = 0.5 + Math.cos(a) * d, y = 0.5 + Math.sin(a) * d, up = a + (R() - 0.5) * 0.8, dark = 66 + 62 * (k / tufts); stem(0.5, 0.5, x, y, 0.008, 60); for (let i = 0; i < 74; i++) { const t = i / 74, b = up + (R() - 0.5) * 2.6, l = 0.050 + 0.050 * R(), px = x + Math.cos(up) * 0.13 * (t - 0.6), py = y + Math.sin(up) * 0.13 * (t - 0.6); stem(px, py, px + Math.cos(b) * l, py + Math.sin(b) * l, 0.0058, dark + 85 * R()); } } };
  cell(5, pine(19, 0.2)); cell(7, pine(23, 1.4));
  for (let s = 0; s < 3; s++) cell(8 + s, () => { const w = (t) => 0.44 * Math.sin(Math.PI * Math.min(0.14 + (s + t) / 3 * 0.86, 1)) + 0.03; for (let i = 0; i < 44; i++) { const y = i / 44; for (const q of [-1, 1]) { const l = w(y); c.strokeStyle = g(95 + 110 * R()); c.lineWidth = 0.017; c.beginPath(); c.moveTo(0.5, y); c.quadraticCurveTo(0.5 + q * l * 0.6, y + 0.05, 0.5 + q * l, y + 0.13 + 0.05 * R()); c.stroke(); } } c.strokeStyle = g(120); c.lineWidth = 0.03 - 0.008 * s; c.beginPath(); c.moveTo(0.5, 0); c.lineTo(0.5, 1); c.stroke(); });
  // a branch in winter: forks upon forks, down to twigs as thin as the picture can hold
  const winter = (seed) => () => { const fork = (x, y, a, l, w, n) => { const steps = 3; let px = x, py = y; for (let i = 0; i < steps; i++) { a += (R() - 0.5) * 0.35; const qx = px + Math.cos(a) * l / steps, qy = py + Math.sin(a) * l / steps; if (Math.min(qx, qy) < 0.01 || Math.max(qx, qy) > 0.99) return; stem(px, py, qx, qy, Math.max(w * (1 - 0.2 * i), 0.0072), 92 + 70 * R() + 14 * (4 - n)); if (n) for (const s of [-1, 1]) if (R() < 0.86) fork(qx, qy, a + s * (0.45 + 0.45 * R()), l * (0.50 + 0.22 * R()), w * 0.55, n - 1); px = qx; py = qy; } }; for (let i = 0; i < seed; i++) R(); fork(0.5, 0.005, Math.PI / 2, 0.62, 0.024, 3); fork(0.5, 0.10, Math.PI / 2 + 0.75, 0.42, 0.016, 2); fork(0.5, 0.16, Math.PI / 2 - 0.75, 0.42, 0.016, 2); };
  cell(13, winter(3)); cell(14, winter(11));
  // bark: plates and furrows, all the way across
  cell(15, () => { c.fillStyle = g(120); c.fillRect(0, 0, 1, 1); for (let i = 0; i < 420; i++) { const x = R(), y = R(); c.fillStyle = g(60 + 120 * R()); c.globalAlpha = 0.55; c.beginPath(); c.ellipse(x, y, 0.010 + 0.014 * R(), 0.03 + 0.07 * R(), 0, 0, 6.283); c.fill(); } c.globalAlpha = 1; });
  return cv;
}
