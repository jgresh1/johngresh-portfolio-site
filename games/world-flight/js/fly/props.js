// props.js — the hangar's ground equipment, built to be looked at from a metre away: a towed ground power unit,
// an aircraft tow bar, wheel chocks, roller cabinets, extinguishers. Everything is geometry: edges are rounded,
// wheels have tyres, rims and nuts, louvres are slats, cable is cable. Paint is one shader with grime thrown up
// from the floor, dust lying on top and chips down to the primer. Dials and lettering are drawn once into a
// picture and stuck on. Soft dark patches on the floor stand in for the shadows the roof lamps would throw.
// Local frame of every piece: metres, y up, standing on y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const PI = Math.PI, H = PI / 2;

// a box with rounded edges (a unit cube's grid pushed out to a sphere at each corner, the middle of each face left flat)
// (The unit cube's grid is made once for each count of segments and copied: the hangar asks for hundreds of these,
// and building a cube and unpacking its index each time was a sixth of a second of a slow computer's start-up.)
const RBOX = new Map();
export function rbox(w, h, d, r = 0.012, seg = 1) {
  r = Math.max(Math.min(r, w / 2, h / 2, d / 2) - 1e-5, 1e-5);
  const n = seg * 2 + 1;
  let T = RBOX.get(n); if (!T) { const t = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed(); T = { p: t.attributes.position.array, uv: t.attributes.uv.array }; RBOX.set(n, T); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(T.p.slice(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(T.p.length), 3)); g.setAttribute('uv', new THREE.BufferAttribute(T.uv.slice(), 2));
  const P = g.attributes.position.array, N = g.attributes.normal.array, hs = 0.5 / n, bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r;
  for (let i = 0; i < P.length; i += 3) {
    const sx = Math.sign(P[i]), sy = Math.sign(P[i + 1]), sz = Math.sign(P[i + 2]);
    let nx = P[i] - sx * hs, ny = P[i + 1] - sy * hs, nz = P[i + 2] - sz * hs;
    if (Math.abs(nx) < 1e-9) nx = 0; if (Math.abs(ny) < 1e-9) ny = 0; if (Math.abs(nz) < 1e-9) nz = 0;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    P[i] = sx * bx + nx * r; P[i + 1] = sy * by + ny * r; P[i + 2] = sz * bz + nz * r;
    N[i] = nx; N[i + 1] = ny; N[i + 2] = nz;
  }
  return g;
}
const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// Pieces are gathered per material and merged at the end, so a whole cart is a handful of draws.
export class Kit {
  // coarse (phones and weak cards): small boxes keep sharp edges and round things have fewer sides
  constructor(coarse = false) { this.coarse = coarse; this.by = new Map(); this.base = new THREE.Matrix4(); this.marks = []; }
  // where the piece being built stands: floor position and turn about the upright
  at(x, z, ry = 0, y = 0) { this.base.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s); this.here = [x, z, ry]; return this; }
  raw(mat, geo, m) {
    let g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose();
    if (m) g.applyMatrix4(m);
    g.applyMatrix4(this.base);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!this.by.has(mat)) this.by.set(mat, []);
    this.by.get(mat).push(g); return this;
  }
  put(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.raw(mat, geo, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s)); }
  box(mat, w, h, d, x, y, z, r = 0.012, rx = 0, ry = 0, rz = 0, seg = 1) { return this.put(mat, this.coarse && Math.max(w, h, d) < 0.6 ? new THREE.BoxGeometry(w, h, d) : rbox(w, h, d, r, seg), x, y, z, rx, ry, rz); }
  sides(n) { return this.coarse ? Math.max(5, Math.round(n * 0.6)) : n; }
  // a cylinder along 'x', 'y' or 'z'
  cyl(mat, r, len, x, y, z, axis = 'y', seg = 18, r2 = r) { return this.put(mat, new THREE.CylinderGeometry(r2, r, len, this.sides(seg)), x, y, z, axis === 'z' ? H : 0, 0, axis === 'x' ? -H : 0); }
  // a round bar from one point to another
  rod(mat, a, b, r, seg = 10, r2 = r) {
    _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]); _d.subVectors(_b, _a); const len = _d.length();
    _q.setFromUnitVectors(UP, _d.divideScalar(len)); _m.compose(_p.addVectors(_a, _b).multiplyScalar(0.5), _q, _s);
    return this.raw(mat, new THREE.CylinderGeometry(r2, r, len, this.sides(seg)), _m);
  }
  // a hose or cable through points, with rounded ends
  tube(mat, pts, r, seg = 8) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
    this.raw(mat, new THREE.TubeGeometry(c, pts.length * 5, r, seg, false), null);
    for (const p of [pts[0], pts[pts.length - 1]]) this.put(mat, new THREE.SphereGeometry(r, seg, 6), p[0], p[1], p[2]);
    return this;
  }
  ring(mat, R, r, x, y, z, rx = 0, ry = 0, rz = 0) { return this.put(mat, new THREE.TorusGeometry(R, r, this.sides(8), this.sides(22)), x, y, z, rx, ry, rz); }
  // a flat picture: part [u0, v0, u1, v1] of the art, facing +z before it is turned
  plate(mat, w, h, uv, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.PlaneGeometry(w, h), U = g.attributes.uv.array;
    for (let i = 0; i < U.length; i += 2) { U[i] = uv[0] + U[i] * (uv[2] - uv[0]); U[i + 1] = uv[1] + U[i + 1] * (uv[3] - uv[1]); }
    return this.put(mat, g, x, y, z, rx, ry, rz);
  }
  // a wheel on an axle along 'z' (or 'x', or lying flat: 'y'): tyre with shoulders and two grooves, dished rim, hub and five nuts on each face
  wheel(M, R, w, x, y, z, axis = 'z') {
    const s = w / 2, rr = R * 0.60, rx = axis === 'z' ? H : 0, rz = axis === 'x' ? -H : 0;
    this.put(M.tyre, lathe([[rr, -s * 0.80], [R * 0.82, -s], [R * 0.94, -s * 0.96], [R * 0.99, -s * 0.72], [R, -s * 0.42], [R, -s * 0.17], [R * 0.972, -s * 0.13], [R * 0.972, -s * 0.07], [R, -s * 0.03],
      [R, s * 0.03], [R * 0.972, s * 0.07], [R * 0.972, s * 0.13], [R, s * 0.17], [R, s * 0.42], [R * 0.99, s * 0.72], [R * 0.94, s * 0.96], [R * 0.82, s], [rr, s * 0.80]]), x, y, z, rx, 0, rz);
    this.put(M.rim, lathe([[0.001, -s * 0.30], [rr * 0.34, -s * 0.30], [rr * 0.44, -s * 0.16], [rr * 0.82, -s * 0.16], [rr * 0.98, -s * 0.60], [rr * 1.06, -s * 0.82],
      [rr * 1.06, s * 0.82], [rr * 0.98, s * 0.60], [rr * 0.82, s * 0.16], [rr * 0.44, s * 0.16], [rr * 0.34, s * 0.30], [0.001, s * 0.30]], 24), x, y, z, rx, 0, rz);
    this.cyl(M.zinc, rr * 0.17, w * 0.46, x, y, z, axis, 14);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566 + 0.3, u = Math.cos(a) * rr * 0.27, v = Math.sin(a) * rr * 0.27;
      this.cyl(M.zinc, R * 0.034, w * 0.42, axis === 'x' ? x : x + u, axis === 'y' ? y : y + v, axis === 'z' ? z : axis === 'x' ? z + u : z + v, axis, 6);
    }
    return this;
  }
  // a soft dark patch on the floor under whatever stands at (x, z) in the piece's own frame
  mark(w, d, x = 0, z = 0, k = 1) { const [bx, bz, ry] = this.here, c = Math.cos(ry), s = Math.sin(ry); this.marks.push([w, d, bx + x * c + z * s, bz - x * s + z * c, ry, k]); return this; }
  into(group) {
    const out = [];
    for (const [mat, list] of this.by) {
      const m = new THREE.Mesh(mergeGeometries(list, false), mat);
      m.castShadow = !mat.userData.flat; m.receiveShadow = true; group.add(m); out.push(m);
      for (const g of list) g.dispose();
    }
    if (this.marks.length) {
      const quads = this.marks.map(([w, d, x, z, ry, k], i) => {
        const g = new THREE.PlaneGeometry(w, d).rotateX(-H).rotateY(ry).translate(x, 0.004 + (i % 7) * 0.0006, z).toNonIndexed();
        const col = new Float32Array(24); for (let v = 0; v < 6; v++) col[v * 4 + 3] = k;
        g.setAttribute('color', new THREE.BufferAttribute(col, 4)); return g;
      });
      const m = new THREE.Mesh(mergeGeometries(quads, false), new THREE.MeshBasicMaterial({ map: softPatch(), transparent: true, depthWrite: false, vertexColors: true, opacity: 0.78, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      m.renderOrder = 1; group.add(m); out.push(m);
    }
    return out;
  }
}

// a rounded rectangle of darkness, densest in the middle
function softPatch() {
  const n = 96, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const cx = cv.getContext('2d'), im = cx.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = Math.abs((i + 0.5) / n * 2 - 1), y = Math.abs((j + 0.5) / n * 2 - 1);
    const qx = Math.max(x - 0.42, 0), qy = Math.max(y - 0.42, 0), dist = Math.hypot(qx, qy) / 0.58;      // 0 inside the core, 1 at the edge
    const a = Math.max(1 - dist, 0); im.data[(j * n + i) * 4 + 3] = Math.round(255 * a * a * (3 - 2 * a));
  }
  cx.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ------------------------------------------------------------------ paint, rubber */
export const PAINT = {
  color: /* glsl */`
    float pT = apFbm( vWp.xz * 2.3 + vWp.y * 3.1 );
    float pLow = 1.0 - smoothstep( 0.04, 0.70, vWp.y );
    float pTop = smoothstep( 0.55, 0.95, vWn.y );
    float pGr = apNoise( vec2( vWp.x + vWp.z, vWp.y ) * 23.0 );
    // chips: specks a few millimetres across, gathered in patches (corners that get knocked), more of them low down
    float pChip = smoothstep( 0.74, 0.80, apNoise( vec2( vWp.x * 1.3 + vWp.z, vWp.y * 1.1 + vWp.z * 0.7 ) * 210.0 ) )
      * smoothstep( 0.50, 0.70, apFbm( vec2( vWp.x + vWp.z * 0.8, vWp.y * 1.3 - vWp.z * 0.5 ) * 5.0 ) ) * ( 0.35 + 0.65 * pLow );
    vec3 pBase = diffuseColor.rgb * ( 0.88 + 0.20 * pT );
    pBase = mix( pBase, pBase * 0.50 + vec3( 0.018, 0.016, 0.013 ), pLow * ( 0.28 + 0.36 * pGr ) );
    pBase = mix( pBase, vec3( 0.30, 0.29, 0.27 ), pTop * ( 0.08 + 0.16 * pT ) );
    pBase = mix( pBase, vec3( 0.06, 0.05, 0.045 ), pChip * 0.75 );
    diffuseColor.rgb = pBase;`,
  rough: /* glsl */`
    roughnessFactor = clamp( roughnessFactor - 0.10 * pT + 0.25 * pLow * pGr + 0.30 * pTop + 0.35 * pChip, 0.2, 0.96 );`,
};
const CARTON = {
  color: /* glsl */`
    // board: a slow change of tone, the flutes inside showing as faint upright lines, the fibre, and a few patches
    // rubbed darker. The fine parts fade out before they are smaller than a pixel, so nothing sparkles from across the floor.
    float cPx = length( fwidth( vWp ) ), cNear = 1.0 - smoothstep( 0.0012, 0.0050, cPx ), cMid = 1.0 - smoothstep( 0.003, 0.012, cPx );
    float cT = apFbm( vWp.xz * 7.0 + vWp.y * 5.0 );
    float cF = apNoise( vec2( ( vWp.x + vWp.z ) * 165.0, vWp.y * 2.5 ) ), cG = apNoise( vec2( vWp.x * 410.0 + vWp.z * 370.0, vWp.y * 390.0 ) );
    diffuseColor.rgb *= ( 0.91 + 0.14 * cT ) * ( 1.0 + 0.055 * cMid * ( cF - 0.5 ) ) * ( 1.0 + 0.09 * cNear * ( cG - 0.5 ) );
    diffuseColor.rgb *= 1.0 - 0.10 * smoothstep( 0.60, 0.88, apNoise( vec2( vWp.x * 9.0 + vWp.z * 11.0, vWp.y * 8.0 ) + 3.7 ) );`,
  rough: 'roughnessFactor = clamp( roughnessFactor + 0.08 * ( cT - 0.5 ), 0.6, 1.0 );',
};
const TYRE = {
  color: /* glsl */`
    float tD = apNoise( vWp.xz * 43.0 + vWp.y * 31.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.105, 0.10, 0.095 ), 0.22 * tD + 0.25 * ( 1.0 - smoothstep( 0.0, 0.10, vWp.y ) ) );`,
};

/* ------------------------------------------------------------------ pictures: dials, lettering, signs */
// One canvas, several parts. `uv` gives each part as [u0, v0, u1, v1].
function makeArt() {
  const W = 1024, Hh = 1280, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
  const c = cv.getContext('2d'), uv = {};
  let PW = 1e9;                                       // the width of the part being drawn: lettering is made to fit inside it
  const part = (name, x, y, w, h, draw) => { c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); PW = w; draw(w, h); PW = 1e9; c.restore(); uv[name] = [x / W, 1 - (y + h) / Hh, (x + w) / W, 1 - y / Hh]; };
  // A device without the narrow face draws the same words wider, and they ran off the plate's edge: so a line that
  // would not fit is set smaller until it does.
  const text = (s, x, y, px, col = '#e9e6dc', align = 'center', weight = '700') => {
    const f = (q) => `${weight} ${q}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; c.font = f(px);
    const room = align === 'center' ? 2 * Math.min(x, PW - x) - 10 : align === 'left' ? PW - x - 6 : x - 6, m = c.measureText(s).width;
    if (room > 0 && m > room) c.font = f(Math.max(6, Math.floor(px * room / m)));
    c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y);
  };
  const worn = (w, h, n, r) => { c.save(); c.globalCompositeOperation = 'destination-out'; let q = 7; for (let i = 0; i < n; i++) { q = (q * 16807) % 2147483647; const x = q % w; q = (q * 16807) % 2147483647; const y = q % h; q = (q * 16807) % 2147483647; c.globalAlpha = 0.25 + (q % 60) / 100; c.beginPath(); c.arc(x, y, 0.6 + (q % 100) / 100 * r, 0, 7); c.fill(); } c.restore(); };

  // the power unit's control panel
  part('panel', 0, 0, 512, 320, (w, h) => {
    c.fillStyle = '#17191b'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#34383b'; c.lineWidth = 6; c.strokeRect(7, 7, w - 14, h - 14);
    for (const [x, y] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) { c.fillStyle = '#6a6e70'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 3.5, y - 1.5); c.lineTo(x + 3.5, y + 1.5); c.stroke(); }
    const gauge = (x, y, r, label, unit, max, val, redFrom) => {
      c.fillStyle = '#0a0a0a'; c.beginPath(); c.arc(x, y, r + 7, 0, 7); c.fill();
      c.fillStyle = '#e6e2d4'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      const a0 = PI * 0.78, a1 = PI * 2.22, at = (v) => a0 + (a1 - a0) * (v / max);
      c.strokeStyle = '#b3251c'; c.lineWidth = 7; c.beginPath(); c.arc(x, y, r - 9, at(redFrom), a1); c.stroke();
      c.strokeStyle = '#141414';
      for (let i = 0; i <= 20; i++) { const a = at(max * i / 20), big = i % 5 === 0, r0 = r - (big ? 17 : 11); c.lineWidth = big ? 2.6 : 1.3; c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4)); c.stroke();
        if (big) text(String(Math.round(max * i / 20)), x + Math.cos(a) * (r - 27), y + Math.sin(a) * (r - 27), 12, '#141414'); }
      text(unit, x, y + r * 0.42, 13, '#141414'); const a = at(val);
      c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - Math.cos(a) * 10, y - Math.sin(a) * 10); c.lineTo(x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14)); c.stroke();
      c.fillStyle = '#111'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
      text(label, x, y + r + 22, 14, '#cfcabb');
    };
    gauge(96, 104, 62, 'VOLTS DC', 'V', 40, 28.4, 32); gauge(250, 104, 62, 'AMPERES', 'A x 10', 80, 6, 60);
    const lamp = (x, y, col, on, label) => { c.fillStyle = '#060606'; c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill(); const g = c.createRadialGradient(x - 3, y - 3, 1, x, y, 11); g.addColorStop(0, on ? '#ffffff' : '#555'); g.addColorStop(0.35, col); g.addColorStop(1, on ? col : '#111'); c.fillStyle = g; c.beginPath(); c.arc(x, y, 10, 0, 7); c.fill(); text(label, x + 24, y, 14, '#cfcabb', 'left'); };
    lamp(366, 58, '#2fbf52', true, 'OUTPUT ON'); lamp(366, 100, '#c98a12', false, 'OVER VOLTAGE'); lamp(366, 142, '#b3251c', false, 'FAULT');
    const btn = (x, y, col, label) => { c.fillStyle = '#060606'; c.fillRect(x - 27, y - 22, 54, 44); c.fillStyle = col; c.fillRect(x - 22, y - 17, 44, 34); c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x - 22, y - 17, 44, 9); text(label, x, y + 36, 13, '#cfcabb'); };
    btn(60, 236, '#1f7f38', 'START'); btn(132, 236, '#8f1d16', 'STOP'); btn(204, 236, '#2a2c2e', 'LAMP TEST');
    c.fillStyle = '#0a0f0b'; c.fillRect(262, 216, 110, 38); text('01843.2', 317, 236, 22, '#7fd08a', 'center', '400'); text('HOURS', 317, 272, 12, '#cfcabb');
    c.fillStyle = '#c9c4b2'; c.fillRect(392, 196, 104, 92); text('GROUND POWER', 444, 214, 13, '#161616'); text('28 V DC', 444, 238, 22, '#161616'); text('600 A CONT', 444, 262, 13, '#161616'); text('2000 A PEAK', 444, 278, 11, '#161616');
  });
  // black and yellow chevrons for the ends of things that get walked into
  part('chev', 0, 330, 1024, 64, (w, h) => { c.fillStyle = '#c79a12'; c.fillRect(0, 0, w, h); c.fillStyle = '#0e0e0e'; for (let x = -h; x < w + h; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 32, h); c.lineTo(x + 32 + h, 0); c.lineTo(x + h, 0); c.fill(); } worn(w, h, 260, 2.2); c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#3a3528'; c.fillRect(0, 0, w, h); });
  // lettering stencilled on the power unit's doors
  part('gpu', 512, 0, 512, 150, (w, h) => { text('GROUND POWER', w / 2, 48, 62, '#111111'); text('28 V DC  ·  KEEP DOORS SHUT', w / 2, 112, 30, '#111111'); worn(w, h, 420, 1.7); });
  part('unit', 512, 160, 250, 150, (w, h) => { text('GPU', w / 2, 46, 70, '#111111'); text('No. 3', w / 2, 112, 44, '#111111'); worn(w, h, 200, 1.7); });
  part('tow', 770, 160, 254, 60, (w, h) => { text('MAX 1800 kg  ·  5 km/h', w / 2, h / 2, 21, '#111111'); worn(w, h, 110, 1.4); });
  // the lit way-out sign, and three notices
  part('exit', 0, 410, 300, 130, (w, h) => { c.fillStyle = '#0c7a3a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#dff5e6'; c.lineWidth = 5; c.strokeRect(8, 8, w - 16, h - 16); text('EXIT', 122, h / 2 + 3, 82, '#f1fff4'); c.fillStyle = '#f1fff4'; c.beginPath(); c.moveTo(218, h / 2 - 24); c.lineTo(262, h / 2); c.lineTo(218, h / 2 + 24); c.fill(); });
  const notice = (name, x, band, head, lines, icon) => part(name, x, 550, 240, 320, (w, h) => {
    c.fillStyle = '#e9e6da'; c.fillRect(0, 0, w, h); c.fillStyle = band; c.fillRect(0, 0, w, 74); text(head, w / 2, 39, 38, '#f4f1e6'); icon(w / 2, 150);
    lines.forEach((s, i) => text(s, w / 2, 240 + i * 30, 24, '#191919')); c.strokeStyle = '#191919'; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
    c.globalAlpha = 0.10; c.fillStyle = '#3b2e12'; for (let i = 0; i < 26; i++) c.fillRect((i * 97) % w, (i * 61) % h, 30 + (i * 13) % 40, 2 + (i % 3)); c.globalAlpha = 1;
  });
  notice('fod', 0, '#b3251c', 'DANGER', ['LOOSE OBJECTS', 'WRECK ENGINES', 'Pick it up. Bin it.'], (x, y) => { c.strokeStyle = '#191919'; c.lineWidth = 7; c.beginPath(); c.moveTo(x - 46, y + 40); c.lineTo(x, y - 44); c.lineTo(x + 46, y + 40); c.closePath(); c.stroke(); text('!', x, y + 8, 66, '#191919'); });
  notice('ears', 250, '#1c57a8', 'NOTICE', ['EAR PROTECTION', 'when engines', 'are running'], (x, y) => { c.fillStyle = '#1c57a8'; c.beginPath(); c.arc(x, y, 50, 0, 7); c.fill(); c.strokeStyle = '#f4f1e6'; c.lineWidth = 8; c.beginPath(); c.arc(x, y - 2, 27, PI, 0); c.stroke(); c.fillStyle = '#f4f1e6'; c.fillRect(x - 38, y - 6, 16, 32); c.fillRect(x + 22, y - 6, 16, 32); });
  notice('smoke', 500, '#b3251c', 'NO SMOKING', ['NO NAKED LIGHTS', 'Fuel and oxygen', 'in this building'], (x, y) => { c.fillStyle = '#191919'; c.fillRect(x - 36, y - 5, 58, 12); c.fillStyle = '#8b8b8b'; c.fillRect(x + 22, y - 5, 14, 12); c.strokeStyle = '#b3251c'; c.lineWidth = 9; c.beginPath(); c.arc(x, y, 50, 0, 7); c.stroke(); c.beginPath(); c.moveTo(x - 35, y - 35); c.lineTo(x + 35, y + 35); c.stroke(); });
  part('fire', 750, 550, 150, 200, (w, h) => { c.fillStyle = '#b3251c'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4f1e6'; c.fillRect(56, 60, 38, 84); c.beginPath(); c.arc(75, 60, 19, PI, 0); c.fill(); c.fillRect(66, 28, 18, 16); c.fillRect(84, 30, 30, 7); text('FIRE POINT', w / 2, 172, 22, '#f4f1e6'); });
  // what is stuck and stencilled on the stores: a carrier's label, the two usual stickers, a tin's label, lettering
  part('ship', 310, 410, 220, 130, (w, h) => {
    c.fillStyle = '#efece2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1a1a1a'; c.lineWidth = 2; c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = '#1a1a1a'; c.fillRect(3, 3, w - 6, 20); text('PRIORITY  ·  AOG', w / 2, 14, 14, '#efece2');
    text('TO: HANGAR 3, STORES', 12, 40, 13, '#1a1a1a', 'left'); text('P/N 805-2291-04    QTY 2', 12, 58, 12, '#1a1a1a', 'left', '400'); text('HANDLE WITH CARE', 12, 75, 12, '#1a1a1a', 'left', '400');
    let q = 5; for (let x = 12; x < w - 14;) { q = (q * 16807) % 2147483647; const bw = 1 + (q % 4); c.fillRect(x, 88, bw, 32); x += bw + 1 + ((q >> 3) % 3); }
  });
  part('fragile', 540, 410, 200, 130, (w, h) => {
    c.fillStyle = '#b3251c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f4f1e6'; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, h - 12); text('FRAGILE', w / 2 + 22, 50, 40, '#f4f1e6'); text('HANDLE WITH CARE', w / 2 + 22, 92, 16, '#f4f1e6');
    c.strokeStyle = '#f4f1e6'; c.lineWidth = 4; c.beginPath(); c.moveTo(22, 32); c.lineTo(52, 32); c.lineTo(46, 62); c.lineTo(28, 62); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(37, 62); c.lineTo(37, 92); c.moveTo(24, 94); c.lineTo(50, 94); c.stroke();
  });
  part('up', 750, 410, 130, 130, (w, h) => {
    c.fillStyle = '#efece2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1a1a1a'; c.lineWidth = 4; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#1a1a1a';
    for (const x of [44, 86]) { c.beginPath(); c.moveTo(x, 18); c.lineTo(x + 20, 46); c.lineTo(x + 7, 46); c.lineTo(x + 7, 88); c.lineTo(x - 7, 88); c.lineTo(x - 7, 46); c.lineTo(x - 20, 46); c.closePath(); c.fill(); }
    c.fillRect(22, 94, 86, 6); text('THIS WAY UP', w / 2, 114, 15, '#1a1a1a');
  });
  part('haz', 890, 410, 130, 130, (w, h) => {
    c.fillStyle = '#efece2'; c.fillRect(0, 0, w, h); c.save(); c.translate(w / 2, h / 2); c.rotate(Math.PI / 4); c.fillStyle = '#c0261c'; c.fillRect(-42, -42, 84, 84); c.strokeStyle = '#1a1a1a'; c.lineWidth = 3; c.strokeRect(-42, -42, 84, 84); c.restore();
    text('FLAMMABLE', w / 2, h / 2 + 12, 13, '#f4f1e6'); text('3', w / 2, h / 2 + 34, 16, '#f4f1e6'); c.fillStyle = '#f4f1e6'; c.beginPath(); c.moveTo(w / 2, 34); c.quadraticCurveTo(w / 2 + 14, 52, w / 2, 62); c.quadraticCurveTo(w / 2 - 14, 52, w / 2, 34); c.fill();
  });
  part('tinA', 900, 550, 124, 100, (w, h) => { c.fillStyle = '#d8d4c6'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f4f8a'; c.fillRect(0, 0, w, 34); text('AERO', w / 2, 18, 22, '#f4f1e6'); text('ZINC CHROMATE', w / 2, 52, 13, '#1a1a1a'); text('PRIMER', w / 2, 70, 16, '#1a1a1a'); text('1 US GAL', w / 2, 88, 11, '#1a1a1a', 'center', '400'); });
  part('tinB', 900, 660, 124, 100, (w, h) => { c.fillStyle = '#e6c21c'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1a1a'; c.fillRect(0, 62, w, 38); text('TURBINE', w / 2, 20, 20, '#1a1a1a'); text('OIL', w / 2, 44, 22, '#1a1a1a'); text('MIL-L-23699', w / 2, 80, 13, '#e6c21c'); });
  part('stnA', 770, 230, 254, 40, (w, h) => { text('ENGINE SPARES', w / 2, h / 2 + 1, 30, '#e8e4d2'); worn(w, h, 90, 1.5); });
  part('stnB', 770, 275, 254, 42, (w, h) => { text('GROUND KIT 2 OF 4', w / 2, h / 2 + 1, 27, '#e8e4d2'); worn(w, h, 90, 1.5); });
  part('load', 750, 760, 150, 110, (w, h) => { c.fillStyle = '#e6c21c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1a1a1a'; c.lineWidth = 4; c.strokeRect(3, 3, w - 6, h - 6); text('MAX LOAD', w / 2, 26, 20, '#1a1a1a'); text('800 kg', w / 2, 60, 34, '#1a1a1a'); text('PER LEVEL, EVENLY SPREAD', w / 2, 92, 10, '#1a1a1a'); });
  // the bay's name: a painted board across the back wall, twenty years old
  part('bay', 0, 880, 1024, 144, (w, h) => {
    c.fillStyle = '#172330'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9d6ca'; c.lineWidth = 4; c.strokeRect(9, 9, w - 18, h - 18);
    text('HANGAR', 277, h / 2 + 5, 104, '#e4e1d6'); text('3', 563, h / 2 + 5, 128, '#e9a13b'); text('MAINTENANCE', 800, h / 2 - 20, 34, '#e4e1d6'); text('KEEP THE DOORS CLEAR', 800, h / 2 + 26, 24, '#e4e1d6');
    c.globalAlpha = 0.16; c.fillStyle = '#0a0f14'; let q = 11; for (let i = 0; i < 420; i++) { q = (q * 16807) % 2147483647; const x = q % w; q = (q * 16807) % 2147483647; const y = q % h; c.fillRect(x, y, 1 + (q % 3), 6 + (q % 40)); } c.globalAlpha = 1;
  });
  // more of the same kinds, so that a wall of stores does not say one thing twenty times
  [ 'WHEEL AND BRAKE', 'TIE-DOWN GEAR', 'PITOT COVERS', 'JACK PADS', 'CANOPY COVER', 'GROUND KIT 1 OF 4' ].forEach((t, i) =>
    part('stn' + 'CDEFGH'[i], 2 + (i % 3) * 341, 1030 + Math.floor(i / 3) * 62, 336, 54, (w, h) => { text(t, w / 2, h / 2 + 1, 40, '#e8e4d2'); worn(w, h, 150, 1.9); }));
  const ship = (name, x, head, band, lines, bars) => part(name, x, 1156, 220, 120, (w, h) => {
    c.fillStyle = '#efece2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1a1a1a'; c.lineWidth = 2; c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = band; c.fillRect(3, 3, w - 6, 20); text(head, w / 2, 14, 14, '#efece2');
    lines.forEach((t, i) => text(t, 12, 38 + i * 17, i ? 12 : 13, '#1a1a1a', 'left', i ? '400' : '700'));
    let q = bars; for (let bx = 12; bx < w - 70;) { q = (q * 16807) % 2147483647; const bw = 1 + (q % 4); c.fillStyle = '#1a1a1a'; c.fillRect(bx, 84, bw, 28); bx += bw + 1 + ((q >> 3) % 3); }
    c.strokeStyle = '#1a1a1a'; c.lineWidth = 2; c.strokeRect(w - 58, 80, 46, 34); text(String(bars % 90 + 10), w - 35, 98, 22, '#1a1a1a');
  });
  ship('ship2', 2, 'ROUTINE  ·  STOCK', '#1a1a1a', ['TO: HANGAR 3, STORES', 'P/N 805-0417-11    QTY 12', 'BATCH 26-0931'], 23);
  ship('ship3', 228, 'SERVICEABLE', '#1f6b3a', ['INSPECTED AND RELEASED', 'P/N 49B-3306-02    QTY 1', 'SHELF LIFE: SEE TAG'], 57);
  part('tinC', 456, 1156, 124, 100, (w, h) => { c.fillStyle = '#a3211a'; c.fillRect(0, 0, w, h); c.fillStyle = '#efece2'; c.fillRect(0, 36, w, 40); text('HYDRAULIC', w / 2, 14, 17, '#efece2'); text('FLUID', w / 2, 29, 13, '#efece2'); text('MIL-H-5606', w / 2, 56, 17, '#1a1a1a'); text('1 US GAL', w / 2, 88, 11, '#efece2', 'center', '400'); });
  part('tinD', 584, 1156, 124, 100, (w, h) => { c.fillStyle = '#2f3a36'; c.fillRect(0, 0, w, h); c.fillStyle = '#d9d2b8'; c.fillRect(8, 10, w - 16, 52); text('AIRCRAFT', w / 2, 26, 16, '#1a1a1a'); text('GREASE', w / 2, 46, 18, '#1a1a1a'); text('MIL-G-81322', w / 2, 80, 13, '#d9d2b8'); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { tex, uv };
}

/* ------------------------------------------------------------------ materials */
// `std(key, color, roughness, metalness, shaderParts)` is the hangar's own material maker
export function propMaterials(std) {
  const art = makeArt();
  const decal = (extra = {}) => { const m = std('plain', 0xffffff, 0.62, 0); m.map = art.tex; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.userData.flat = true; Object.assign(m, extra); return m; };
  const exit = decal(); exit.emissive = new THREE.Color(0xffffff); exit.emissiveMap = art.tex; exit.emissiveIntensity = 0.55; exit.defines = { ...exit.defines, HALL_OWN: '' }; exit.transparent = false; exit.depthWrite = true;
  return {
    art, decal: decal(), exit, label: decal({ side: THREE.DoubleSide }),
    yellow: std('paint', 0xb98708, 0.46, 0.0, PAINT), red: std('paint', 0x8a1712, 0.42, 0.0, PAINT), green: std('paint', 0x1f4a33, 0.44, 0.0, PAINT), white: std('paint', 0xb9b6aa, 0.5, 0.0, PAINT), blue: std('paint', 0x23415f, 0.45, 0.0, PAINT),
    frame: std('paint', 0x1b1d20, 0.55, 0.3, PAINT), slat: std('plain', 0x26292c, 0.5, 0.5), black: std('plain', 0x08090a, 0.75, 0.1),
    tyre: std('tyre', 0x0b0b0c, 0.9, 0, TYRE), rim: std('paint', 0x6d7073, 0.5, 0.4, PAINT), zinc: std('plain', 0x8f9396, 0.42, 0.85), steel: std('plain', 0x4a4e52, 0.48, 0.8),
    hose: std('plain', 0x0d0d0e, 0.62, 0), rope: std('plain', 0x8f8468, 0.95, 0), amber: (() => { const m = std('plain', 0xc8780a, 0.25, 0); m.emissive = new THREE.Color(0x6a2c00); m.emissiveIntensity = 0.35; m.defines = { ...m.defines, HALL_OWN: '' }; return m; })(),
    lens: std('plain', 0x7a0d0a, 0.2, 0.1), heat: std('plain', 0x2a2420, 0.7, 0.6),
    carton: std('carton', 0x8d6a40, 0.86, 0, CARTON), carton2: std('carton', 0x9c7c52, 0.86, 0, CARTON), tape: std('plain', 0xb89a62, 0.42, 0), tapeC: std('plain', 0xcfd3d2, 0.25, 0),
    toteGrey: std('plain', 0x50565c, 0.55, 0), toteBlue: std('plain', 0x1d3f6e, 0.5, 0), toteLid: std('plain', 0x23262a, 0.6, 0), binRed: std('plain', 0x8f1a14, 0.5, 0), binYel: std('plain', 0xb98708, 0.5, 0),
    orange: std('paint', 0xb4450c, 0.5, 0.1, PAINT), deck: std('carton', 0x7d6038, 0.8, 0, CARTON), tin: std('plain', 0x9a9d9f, 0.32, 0.9),
  };
}

/* ------------------------------------------------------------------ the pieces */
// A towed ground power unit: 28 volts for starting and for working on the aircraft with the engine stopped.
// Its length is along x, drawbar at +x, control panel on the end at -x.
export function powerCart(K, M) {
  const L = 2.0, Wd = 0.86, y0 = 0.44, hb = 0.90, top = y0 + hb, R = 0.19, ax = 0.64, tr = 0.50;
  K.mark(2.5, 1.45, 0, 0, 1).mark(1.0, 0.5, 1.75, 0, 0.5);
  // chassis: two rails and cross members, axles on brackets, four wheels, flat guards over them
  for (const z of [-0.33, 0.33]) K.box(M.frame, L + 0.12, 0.075, 0.07, 0, y0 - 0.045, z, 0.01);
  for (const x of [-0.9, -ax, 0, ax, 0.9]) K.box(M.frame, 0.07, 0.07, 0.72, x, y0 - 0.045, 0, 0.01);
  for (const x of [-ax, ax]) {
    K.cyl(M.steel, 0.024, tr * 2 + 0.02, x, R, 0, 'z', 12);
    for (const z of [-0.33, 0.33]) K.box(M.frame, 0.07, 0.20, 0.05, x, R + 0.09, z, 0.01);
    for (const z of [-tr, tr]) {
      K.wheel(M, R, 0.115, x, R, z);
      K.box(M.frame, 0.50, 0.022, 0.16, x, y0 - 0.005, z + Math.sign(z) * 0.005, 0.008);
      for (const sx of [-1, 1]) K.box(M.frame, 0.13, 0.022, 0.16, x + sx * 0.295, y0 - 0.045, z + Math.sign(z) * 0.005, 0.008, 0, 0, -sx * 0.75);
      K.rod(M.frame, [x, y0 - 0.02, z - Math.sign(z) * 0.06], [x, y0 - 0.02, Math.sign(z) * 0.36], 0.012, 6);
    }
  }
  // the canopy, its base rail and a lid with a lip
  K.box(M.yellow, L, hb, Wd, 0, y0 + hb / 2, 0, 0.04, 0, 0, 0, 2);
  K.box(M.frame, L + 0.03, 0.07, Wd + 0.03, 0, y0 + 0.02, 0, 0.012);
  K.box(M.yellow, L + 0.035, 0.03, Wd + 0.035, 0, top + 0.004, 0, 0.012);
  // two doors a side: a proud panel, louvres in the upper half, a paddle latch, two hinges; lettering on the near side
  for (const sz of [-1, 1]) {
    const zf = sz * (Wd / 2);
    for (const dx of [-0.49, 0.49]) {
      K.box(M.yellow, 0.90, 0.74, 0.02, dx, y0 + 0.46, zf + sz * 0.006, 0.008);
      K.box(M.black, 0.68, 0.27, 0.012, dx, y0 + 0.615, zf + sz * 0.014, 0.004);
      for (let i = 0; i < 8; i++) K.box(M.slat, 0.68, 0.007, 0.036, dx, y0 + 0.50 + i * 0.033, zf + sz * 0.026, 0.003, -sz * 0.75);
      K.box(M.yellow, 0.72, 0.022, 0.03, dx, y0 + 0.765, zf + sz * 0.026, 0.006).box(M.yellow, 0.72, 0.022, 0.03, dx, y0 + 0.468, zf + sz * 0.026, 0.006);
      K.box(M.zinc, 0.045, 0.11, 0.014, dx - Math.sign(dx) * 0.385, y0 + 0.30, zf + sz * 0.02, 0.005).box(M.black, 0.024, 0.06, 0.008, dx - Math.sign(dx) * 0.385, y0 + 0.30, zf + sz * 0.028, 0.003);
      for (const hy of [0.18, 0.74]) K.cyl(M.zinc, 0.011, 0.085, dx + Math.sign(dx) * 0.452, y0 + hy, zf + sz * 0.02, 'y', 8);
    }
    K.plate(M.decal, 0.70, 0.205, M.art.uv.gpu, -0.52 * sz, y0 + 0.27, zf + sz * 0.0185, 0, sz > 0 ? 0 : PI);
    K.plate(M.decal, 0.30, 0.18, M.art.uv.unit, 0.49 * sz, y0 + 0.27, zf + sz * 0.0185, 0, sz > 0 ? 0 : PI);
  }
  // the end at -x: control panel under a hood, an emergency stop, a striped bumper with two reflectors
  K.box(M.black, 0.02, 0.44, 0.68, -L / 2 - 0.004, y0 + 0.56, 0, 0.006);
  K.plate(M.decal, 0.62, 0.3875, M.art.uv.panel, -L / 2 - 0.0155, y0 + 0.56, 0, 0, -H);
  K.box(M.yellow, 0.13, 0.02, 0.74, -L / 2 - 0.055, y0 + 0.80, 0, 0.008, 0, 0, 0.16);
  for (const sz of [-1, 1]) K.box(M.yellow, 0.11, 0.42, 0.016, -L / 2 - 0.05, y0 + 0.59, sz * 0.362, 0.006);
  K.cyl(M.yellow, 0.045, 0.012, -L / 2 - 0.02, y0 + 0.20, 0.24, 'x', 18).cyl(M.red, 0.030, 0.035, -L / 2 - 0.04, y0 + 0.20, 0.24, 'x', 18).cyl(M.red, 0.036, 0.012, -L / 2 - 0.06, y0 + 0.20, 0.24, 'x', 18);
  K.box(M.frame, 0.06, 0.10, Wd + 0.16, -L / 2 - 0.07, y0 - 0.03, 0, 0.012);
  K.plate(M.decal, Wd + 0.12, 0.08, [M.art.uv.chev[0], M.art.uv.chev[1], M.art.uv.chev[0] + (M.art.uv.chev[2] - M.art.uv.chev[0]) * 0.766, M.art.uv.chev[3]], -L / 2 - 0.1015, y0 - 0.03, 0, 0, -H);
  for (const sz of [-1, 1]) K.cyl(M.lens, 0.032, 0.012, -L / 2 - 0.006, y0 + 0.13, sz * 0.36, 'x', 14).cyl(M.frame, 0.038, 0.008, -L / 2 - 0.003, y0 + 0.13, sz * 0.36, 'x', 14);
  // the end at +x: a grille for the radiator, the hitch, and the drawbar lying on its ring
  K.box(M.black, 0.02, 0.56, 0.62, L / 2 + 0.004, y0 + 0.52, 0, 0.006);
  for (let i = 0; i < 15; i++) K.box(M.slat, 0.018, 0.009, 0.62, L / 2 + 0.018, y0 + 0.27 + i * 0.036, 0, 0.003);
  for (const z of [-0.2, 0, 0.2]) K.box(M.slat, 0.02, 0.56, 0.012, L / 2 + 0.021, y0 + 0.52, z, 0.003);
  K.box(M.yellow, 0.05, 0.62, 0.035, L / 2 + 0.018, y0 + 0.52, 0.328, 0.008).box(M.yellow, 0.05, 0.62, 0.035, L / 2 + 0.018, y0 + 0.52, -0.328, 0.008).box(M.yellow, 0.05, 0.035, 0.69, L / 2 + 0.018, y0 + 0.815, 0, 0.008).box(M.yellow, 0.05, 0.035, 0.69, L / 2 + 0.018, y0 + 0.225, 0, 0.008);
  K.box(M.frame, 0.16, 0.11, 0.30, L / 2 + 0.06, y0 - 0.06, 0, 0.012);
  K.rod(M.yellow, [L / 2 + 0.10, y0 - 0.07, 0.13], [L / 2 + 1.22, 0.072, 0.02], 0.022).rod(M.yellow, [L / 2 + 0.10, y0 - 0.07, -0.13], [L / 2 + 1.22, 0.072, -0.02], 0.022);
  K.rod(M.yellow, [L / 2 + 0.62, 0.232, 0.079], [L / 2 + 0.62, 0.232, -0.079], 0.016, 8).box(M.yellow, 0.13, 0.045, 0.08, L / 2 + 1.25, 0.066, 0, 0.01, 0, 0, -0.2).box(M.frame, 0.055, 0.05, 0.055, L / 2 + 1.23, 0.025, 0, 0.008);
  K.ring(M.steel, 0.052, 0.014, L / 2 + 1.352, 0.052, 0, H, 0, 0).rod(M.black, [L / 2 + 0.36, 0.30, 0.10], [L / 2 + 0.36, 0.30, -0.10], 0.024, 10);
  K.plate(M.decal, 0.34, 0.08, M.art.uv.tow, L / 2 + 0.0025, y0 + 0.14, 0, 0, H);
  // on top: the exhaust with its rain flap, a lifting eye on its plate, the fuel filler, an amber beacon
  K.cyl(M.heat, 0.042, 0.30, 0.56, top + 0.16, 0.20, 'y', 16).cyl(M.heat, 0.060, 0.02, 0.56, top + 0.025, 0.20, 'y', 16).put(M.heat, new THREE.CylinderGeometry(0.052, 0.052, 0.008, 16), 0.585, top + 0.325, 0.20, 0, 0, -0.5);
  K.box(M.zinc, 0.14, 0.012, 0.14, 0, top + 0.024, 0, 0.004).ring(M.zinc, 0.05, 0.013, 0, top + 0.075, 0, 0, H);
  K.cyl(M.zinc, 0.042, 0.035, -0.62, top + 0.035, -0.24, 'y', 14).cyl(M.red, 0.048, 0.012, -0.62, top + 0.058, -0.24, 'y', 14);
  K.cyl(M.frame, 0.05, 0.03, -0.80, top + 0.034, 0.28, 'y', 16).put(M.amber, new THREE.SphereGeometry(0.046, 16, 10, 0, PI * 2, 0, H), -0.80, top + 0.069, 0.28).cyl(M.amber, 0.046, 0.04, -0.80, top + 0.049, 0.28, 'y', 16);
  // the output cable, hung in three loops on two hooks on the near side, its plug hanging down
  const zc = Wd / 2 + 0.088, xc = -0.02, yc = y0 + 0.60, loop = [];
  for (const hx of [-0.11, 0.11]) K.rod(M.zinc, [xc + hx, yc + 0.20, Wd / 2], [xc + hx, yc + 0.20, zc + 0.05], 0.009, 6).rod(M.zinc, [xc + hx, yc + 0.20, zc + 0.05], [xc + hx, yc + 0.25, zc + 0.065], 0.009, 6);
  for (let i = 0; i <= 62; i++) { const t = i / 62 * 3, a = H + t * PI * 2; loop.push([xc + Math.cos(a) * (0.165 + 0.012 * t), yc + 0.02 + Math.sin(a) * (0.20 + 0.007 * t) - 0.006 * t * (1 - Math.sin(a)), zc - 0.03 + 0.022 * t]); }
  loop.push([xc + 0.03, yc + 0.21, zc + 0.04], [xc + 0.12, yc + 0.17, zc + 0.045], [xc + 0.20, yc - 0.06, zc + 0.03], [xc + 0.215, yc - 0.33, zc + 0.012]);
  K.tube(M.hose, loop, 0.0145, 7);
  K.box(M.black, 0.062, 0.12, 0.085, xc + 0.215, yc - 0.40, zc + 0.01, 0.014).box(M.red, 0.066, 0.02, 0.089, xc + 0.215, yc - 0.352, zc + 0.01, 0.006);
  for (const dz of [-0.022, 0.0, 0.022]) K.cyl(M.zinc, 0.007, 0.03, xc + 0.215, yc - 0.47, zc + 0.01 + dz, 'y', 6);
  // parking brake
  K.rod(M.frame, [0.80, y0 - 0.02, -Wd / 2 - 0.035], [0.93, y0 + 0.33, -Wd / 2 - 0.045], 0.011, 6).rod(M.red, [0.915, y0 + 0.28, -Wd / 2 - 0.044], [0.945, y0 + 0.37, -Wd / 2 - 0.046], 0.016, 8);
  return K;
}

// A light-aircraft tow bar: tow ring and pull handle at -x (lying on the floor), the fork that takes the nose
// wheel's axle at +x, carried on two small wheels so one person can walk it about.
export function towBar(K, M) {
  const a = [-1.40, 0.031, 0], b = [1.24, 0.205, 0], at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0];
  K.mark(3.3, 0.34, 0, 0, 0.8).mark(0.5, 0.75, 1.1, 0, 0.9);
  K.rod(M.yellow, a, b, 0.027, 14);
  for (const t of [0.24, 0.50, 0.76]) K.rod(M.black, at(t - 0.022), at(t + 0.022), 0.0283, 14);
  // tow ring on a forged neck, and a skid plate it lies on
  K.rod(M.steel, [-1.47, 0.022, 0], [-1.38, 0.031, 0], 0.019, 10).ring(M.steel, 0.050, 0.0135, -1.515, 0.0145, 0, H, 0, 0);
  // pull handle: a bar through the tube with rubber grips
  K.rod(M.steel, [-1.13, 0.049, -0.19], [-1.13, 0.049, 0.19], 0.011, 8);
  for (const sz of [-1, 1]) K.rod(M.black, [-1.13, 0.049, sz * 0.095], [-1.13, 0.049, sz * 0.195], 0.0165, 10);
  // carriage: a welded saddle, an axle, two wheels
  K.box(M.yellow, 0.07, 0.11, 0.07, 1.02, 0.152, 0, 0.01).rod(M.steel, [1.02, 0.105, -0.27], [1.02, 0.105, 0.27], 0.012, 8);
  for (const sz of [-1, 1]) { K.wheel(M, 0.105, 0.055, 1.02, 0.105, sz * 0.245); K.rod(M.yellow, [1.02, 0.19, sz * 0.02], [1.02, 0.112, sz * 0.19], 0.012, 6); }
  // head: a sprung collar, the fork, and the two cups that go over the axle ends, one on a quick-release handle
  K.rod(M.zinc, at(0.955), at(0.995), 0.036, 14).rod(M.red, [1.24, 0.205, -0.17], [1.24, 0.205, 0.17], 0.021, 10);
  for (const sz of [-1, 1]) {
    K.rod(M.red, [1.24, 0.205, sz * 0.17], [1.56, 0.215, sz * 0.165], 0.019, 10).put(M.red, new THREE.SphereGeometry(0.021, 10, 8), 1.24, 0.205, sz * 0.17);
    K.cyl(M.zinc, 0.030, 0.05, 1.56, 0.215, sz * 0.142, 'z', 14).cyl(M.black, 0.022, 0.052, 1.56, 0.215, sz * 0.141, 'z', 12);
  }
  K.rod(M.zinc, [1.56, 0.215, 0.19], [1.56, 0.215, 0.26], 0.008, 6).rod(M.red, [1.56, 0.215, 0.26], [1.47, 0.25, 0.262], 0.011, 8);
  // the shear pin's flag
  K.rod(M.zinc, [1.10, 0.20, 0], [1.10, 0.262, 0], 0.006, 6).ring(M.zinc, 0.014, 0.0035, 1.10, 0.272, 0, 0, H);
  return K;
}

// a pair of wheel chocks joined by a rope
export function chocks(K, M, gap = 0.34) {
  const tri = () => { const s = new THREE.Shape(); s.moveTo(-0.105, 0.012); s.lineTo(0.105, 0.012); s.quadraticCurveTo(0.118, 0.014, 0.108, 0.03); s.lineTo(0.018, 0.142); s.quadraticCurveTo(0, 0.158, -0.018, 0.142); s.lineTo(-0.108, 0.03); s.quadraticCurveTo(-0.118, 0.014, -0.105, 0.012);
    return new THREE.ExtrudeGeometry(s, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, -0.13); };
  K.mark(0.5, gap + 0.6, 0, 0, 0.7);
  for (const sz of [-1, 1]) {
    K.put(M.yellow, tri(), 0, 0, sz * gap);
    K.box(M.black, 0.215, 0.014, 0.27, 0, 0.008, sz * gap, 0.004);
    for (const sx of [-1, 1]) for (const t of [0.3, 0.52, 0.74]) K.box(M.black, 0.012, 0.006, 0.24, sx * (0.108 - 0.09 * t), 0.03 + 0.112 * t, sz * gap, 0.002, 0, 0, sx * 0.9);
  }
  K.tube(M.rope, [[0.0, 0.058, gap - 0.125], [0.012, 0.03, gap - 0.165], [0.035, 0.0105, gap - 0.215], [0.07, 0.0095, gap - 0.30], [0.085, 0.0095, gap * 0.45], [0.04, 0.0095, 0.0], [-0.05, 0.0095, -gap * 0.45],
    [-0.065, 0.0095, -gap + 0.30], [-0.03, 0.0105, -gap + 0.215], [-0.01, 0.03, -gap + 0.165], [0.0, 0.058, -gap + 0.125]], 0.0065, 6);
  for (const sz of [-1, 1]) K.ring(M.zinc, 0.013, 0.004, 0, 0.058, sz * (gap - 0.128), 0, 0, 0);
  return K;
}

// a roller cabinet: drawers face +z; `rows` gives each drawer's height
export function cabinet(K, M, paint, { w = 1.12, d = 0.50, rows = [0.075, 0.075, 0.10, 0.10, 0.15, 0.20] } = {}) {
  const y0 = 0.15, h = rows.reduce((s, v) => s + v + 0.012, 0) + 0.05;
  K.mark(w + 0.45, d + 0.45, 0, 0, 0.95);
  K.box(paint, w, h, d, 0, y0 + h / 2, 0, 0.018, 0, 0, 0, 2).box(M.frame, w - 0.04, 0.05, d - 0.04, 0, y0 - 0.01, 0, 0.01);
  let y = y0 + h - 0.03;
  for (const r of rows) {
    y -= r / 2; K.box(paint, w - 0.06, r, 0.016, 0, y, d / 2 + 0.004, 0.006);
    K.box(M.zinc, w - 0.08, 0.016, 0.024, 0, y + r / 2 - 0.016, d / 2 + 0.018, 0.005).box(M.black, w - 0.09, 0.006, 0.02, 0, y + r / 2 - 0.028, d / 2 + 0.014, 0.002);
    y -= r / 2 + 0.012;
  }
  K.cyl(M.zinc, 0.016, 0.012, w / 2 - 0.07, y0 + h - 0.022, d / 2 + 0.014, 'z', 10);                        // the lock
  K.box(M.black, w - 0.03, 0.008, d - 0.03, 0, y0 + h + 0.003, 0, 0.003).box(paint, w + 0.004, 0.022, 0.016, 0, y0 + h + 0.008, -d / 2 + 0.008, 0.005);
  for (const sx of [-1, 1]) K.box(paint, 0.016, 0.022, d, sx * (w / 2 - 0.006), y0 + h + 0.008, 0, 0.005);
  K.rod(M.zinc, [w / 2 + 0.05, y0 + h - 0.16, -0.14], [w / 2 + 0.05, y0 + h - 0.16, 0.14], 0.011, 8);        // side handle
  for (const sz of [-1, 1]) K.rod(M.zinc, [w / 2, y0 + h - 0.16, sz * 0.14], [w / 2 + 0.05, y0 + h - 0.16, sz * 0.14], 0.011, 8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - 0.09), z = sz * (d / 2 - 0.08);
    K.box(M.zinc, 0.085, 0.008, 0.07, x, y0 - 0.039, z, 0.003).box(M.zinc, 0.05, 0.085, 0.006, x, y0 - 0.082, z - 0.024, 0.002).box(M.zinc, 0.05, 0.085, 0.006, x, y0 - 0.082, z + 0.024, 0.002);
    K.put(M.tyre, lathe([[0.02, -0.017], [0.046, -0.017], [0.052, -0.010], [0.052, 0.010], [0.046, 0.017], [0.02, 0.017]], 16), x, 0.052, z, H).cyl(M.zinc, 0.021, 0.036, x, 0.052, z, 'z', 10);
  }
  return K;
}

// a 9 kg extinguisher on its bracket, 1.05 m up a wall that faces +z at z = 0, with its sign above it
export function extinguisher(K, M) {
  const y = 1.05;
  K.box(M.frame, 0.20, 0.30, 0.012, 0, y + 0.02, 0.008, 0.003).box(M.frame, 0.15, 0.02, 0.10, 0, y - 0.275, 0.05, 0.004);
  K.cyl(M.red, 0.088, 0.46, 0, y - 0.035, 0.105, 'y', 22).put(M.red, new THREE.SphereGeometry(0.088, 22, 10, 0, PI * 2, 0, H), 0, y + 0.195, 0.105).cyl(M.frame, 0.092, 0.03, 0, y - 0.255, 0.105, 'y', 22);
  K.cyl(M.zinc, 0.022, 0.06, 0, y + 0.305, 0.105, 'y', 12).box(M.frame, 0.03, 0.02, 0.15, 0, y + 0.345, 0.125, 0.006, 0.25).box(M.frame, 0.03, 0.016, 0.13, 0, y + 0.318, 0.14, 0.005, -0.1);
  K.cyl(M.zinc, 0.017, 0.012, 0.03, y + 0.31, 0.115, 'x', 12).ring(M.zinc, 0.016, 0.0035, 0.0, y + 0.37, 0.07, 0, H);
  K.tube(M.hose, [[-0.02, y + 0.30, 0.105], [-0.085, y + 0.31, 0.11], [-0.118, y + 0.22, 0.115], [-0.118, y - 0.02, 0.115], [-0.112, y - 0.12, 0.12]], 0.0105, 6);
  K.cyl(M.black, 0.03, 0.15, -0.112, y - 0.19, 0.12, 'y', 12, 0.014);
  K.cyl(M.white, 0.0888, 0.13, 0, y - 0.02, 0.105, 'y', 22);
  K.plate(M.decal, 0.27, 0.36, M.art.uv.fire, 0, y + 0.72, 0.006);
  return K;
}

// two gas bottles chained to a hand trolley, handle at -z: oxygen (green) and nitrogen (grey with a white shoulder)
export function bottleTrolley(K, M) {
  K.mark(0.95, 0.85, 0, 0.02, 0.95);
  K.box(M.frame, 0.56, 0.014, 0.30, 0, 0.055, 0.07, 0.004).box(M.frame, 0.56, 0.05, 0.014, 0, 0.085, 0.215, 0.004);
  for (const sx of [-1, 1]) {
    K.rod(M.frame, [sx * 0.27, 0.05, -0.08], [sx * 0.27, 1.24, -0.12], 0.014, 8).rod(M.frame, [sx * 0.27, 1.24, -0.12], [sx * 0.25, 1.36, -0.22], 0.014, 8);
    K.wheel(M, 0.125, 0.045, sx * 0.325, 0.125, -0.10, 'x');
  }
  K.rod(M.zinc, [-0.36, 0.125, -0.10], [0.36, 0.125, -0.10], 0.011, 8).rod(M.black, [-0.25, 1.36, -0.22], [0.25, 1.36, -0.22], 0.017, 10);
  for (const y of [0.45, 0.95]) K.rod(M.frame, [-0.27, y, -0.095 - y * 0.034], [0.27, y, -0.095 - y * 0.034], 0.011, 8);
  [[-0.135, M.green, M.green], [0.135, M.rim, M.white]].forEach(([x, body, shoulder]) => {
    K.cyl(body, 0.115, 1.16, x, 0.062 + 0.58, 0.075, 'y', 24).put(shoulder, new THREE.SphereGeometry(0.115, 24, 10, 0, PI * 2, 0, H).scale(1, 1.05, 1), x, 1.222, 0.075);
    K.cyl(shoulder, 0.118, 0.03, x, 1.19, 0.075, 'y', 24).cyl(M.zinc, 0.03, 0.07, x, 1.37, 0.075, 'y', 12).cyl(M.frame, 0.052, 0.13, x, 1.44, 0.075, 'y', 14).put(M.frame, new THREE.SphereGeometry(0.052, 14, 8, 0, PI * 2, 0, H), x, 1.505, 0.075);
    K.cyl(M.frame, 0.119, 0.02, x, 0.075, 0.075, 'y', 24);
  });
  // the chain across them
  const ch = []; for (let i = 0; i <= 12; i++) { const t = i / 12, x = -0.27 + 0.54 * t; ch.push([x, 0.99 - 0.035 * Math.sin(t * PI), 0.075 + 0.122 * Math.sin(Math.min(Math.max((t - 0.04) / 0.92, 0), 1) * PI) ** 0.45]); }
  K.tube(M.zinc, ch, 0.006, 5);
  return K;
}

// spare main wheels stood in a cradle: `n` of them in a row along x
export function wheelRack(K, M, n = 4, R = 0.215, w = 0.14) {
  const len = n * (w + 0.035) + 0.12;
  K.mark(len + 0.4, R * 2 + 0.5, 0, 0, 0.95);
  for (const sz of [-1, 1]) {
    K.rod(M.blue, [-len / 2, 0.075, sz * R * 0.62], [len / 2, 0.075, sz * R * 0.62], 0.017, 10);
    for (const sx of [-1, 1]) K.rod(M.blue, [sx * len / 2, 0.075, sz * R * 0.62], [sx * len / 2, 0.012, sz * (R + 0.06)], 0.015, 8).box(M.black, 0.07, 0.014, 0.07, sx * len / 2, 0.007, sz * (R + 0.06), 0.004);
  }
  for (const sx of [-1, 1]) K.rod(M.blue, [sx * len / 2, 0.075, -R * 0.62], [sx * len / 2, 0.075, R * 0.62], 0.015, 8).rod(M.blue, [sx * len / 2, 0.075, 0], [sx * len / 2, R * 1.55, 0], 0.015, 8);
  K.rod(M.blue, [-len / 2, R * 1.55, 0], [len / 2, R * 1.55, 0], 0.013, 8);
  const y = 0.075 + Math.sqrt(Math.max((R + 0.017) ** 2 - (R * 0.62) ** 2, 0)) ;
  for (let i = 0; i < n; i++) K.wheel(M, R, w, -len / 2 + 0.06 + (w + 0.035) * (i + 0.5), y, 0, 'x');
  return K;
}

// a pallet with three crates and a carton on it
export function pallet(K, M, wood, card) {
  K.mark(1.6, 1.4, 0, 0, 1);
  for (const z of [-0.45, 0, 0.45]) K.box(wood, 1.2, 0.09, 0.09, 0, 0.068, z, 0.006);
  for (let i = 0; i < 7; i++) K.box(wood, 0.12, 0.02, 1.0, -0.54 + i * 0.18, 0.123, 0, 0.004);
  for (const x of [-0.54, 0, 0.54]) K.box(wood, 0.12, 0.02, 1.0, x, 0.012, 0, 0.004);
  const crate = (w, h, d, x, y, z, ry) => {
    K.box(wood, w, h, d, x, y + h / 2, z, 0.006, 0, ry);
    const c = Math.cos(ry), s = Math.sin(ry), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    for (const sz of [-1, 1]) for (const lx of [-w / 2 + 0.05, w / 2 - 0.05]) { const [px, pz] = at(lx, sz * (d / 2 + 0.008)); K.box(wood, 0.075, h + 0.012, 0.018, px, y + h / 2, pz, 0.004, 0, ry); }
    for (const sx of [-1, 1]) for (const ly of [0.05, h - 0.05]) { const [px, pz] = at(sx * (w / 2 + 0.008), 0); K.box(wood, 0.018, 0.075, d + 0.03, px, y + ly, pz, 0.004, 0, ry); }
    for (const lz of [-d / 2 + 0.05, d / 2 - 0.05]) { const [px, pz] = at(0, lz); K.box(wood, w + 0.02, 0.018, 0.075, px, y + h + 0.007, pz, 0.004, 0, ry); }
  };
  crate(0.62, 0.46, 0.50, -0.26, 0.134, -0.20, 0.04); crate(0.50, 0.36, 0.44, 0.33, 0.134, -0.22, -0.06); crate(0.86, 0.30, 0.40, 0.02, 0.134, 0.27, 0.02);
  K.box(card, 0.40, 0.26, 0.30, -0.24, 0.134 + 0.46 + 0.016 + 0.13, -0.20, 0.008, 0, 0.3).box(M.rope, 0.05, 0.002, 0.305, -0.24, 0.134 + 0.46 + 0.016 + 0.261, -0.20, 0.001, 0, 0.3);
  return K;
}

// a tripod jack: three legs, a hydraulic ram with a screwed extension and a domed pad, a pump handle
export function jack(K, M, top = 0.74) {
  K.mark(1.05, 1.05, 0, 0, 0.8);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.0944 + 0.5, c = Math.cos(a), s = Math.sin(a);
    K.rod(M.red, [c * 0.07, 0.50, s * 0.07], [c * 0.44, 0.03, s * 0.44], 0.019, 10).cyl(M.frame, 0.055, 0.014, c * 0.44, 0.012, s * 0.44, 'y', 14).rod(M.red, [c * 0.06, 0.20, s * 0.06], [c * 0.30, 0.21, s * 0.30], 0.012, 8);
    const a2 = a + 2.0944; K.rod(M.red, [c * 0.30, 0.21, s * 0.30], [Math.cos(a2) * 0.30, 0.21, Math.sin(a2) * 0.30], 0.010, 6);
  }
  K.cyl(M.red, 0.058, 0.44, 0, 0.36, 0, 'y', 18).cyl(M.frame, 0.066, 0.05, 0, 0.555, 0, 'y', 18).cyl(M.zinc, 0.036, top - 0.62, 0, 0.58 + (top - 0.62) / 2, 0, 'y', 16).cyl(M.zinc, 0.022, 0.09, 0, top - 0.005, 0, 'y', 12);
  K.put(M.frame, new THREE.SphereGeometry(0.034, 14, 8, 0, PI * 2, 0, H), 0, top + 0.04, 0).cyl(M.frame, 0.034, 0.02, 0, top + 0.03, 0, 'y', 14);
  K.box(M.frame, 0.07, 0.07, 0.09, 0.085, 0.20, 0, 0.008).rod(M.zinc, [0.11, 0.21, 0], [0.42, 0.52, 0], 0.011, 8).rod(M.black, [0.36, 0.46, 0], [0.43, 0.53, 0], 0.016, 10);
  return K;
}

/* ------------------------------------------------------------------ the stores */
const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// What stands on a shelf, built looking down -x (the aisle side); (x, y, z) is the middle of the foot of its front edge's
// span: x across the shelf's depth (0 = shelf's front edge towards the aisle is at -0.42), z along it.
function carton(K, M, w, h, d, x, y, z, seed) {
  const m = rnd(seed) > 0.5 ? M.carton : M.carton2, ry = (rnd(seed + 1) - 0.5) * 0.14, c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  K.box(m, d, h, w, x, y + h / 2, z, 0.006, 0, ry);
  // tape: along the top where the flaps meet, and down each end a hand's width
  const clear = rnd(seed + 2) > 0.6, T = clear ? M.tapeC : M.tape;
  K.box(T, 0.05, 0.0016, w + 0.002, x, y + h + 0.0006, z, 0.0005, 0, ry);
  for (const e of [-1, 1]) { const [px, pz] = at(0, e * (w / 2 + 0.0006)); K.box(T, 0.05, 0.085, 0.0014, px, y + h - 0.042, pz, 0.0005, 0, ry); }
  // the flaps' own joint across the top, each side of the tape
  K.box(M.black, d - 0.01, 0.0008, 0.003, x, y + h + 0.0004, z, 0.0003, 0, ry);
  // what is stuck on the face towards the aisle
  const face = -d / 2 - 0.0012, r = rnd(seed + 3);
  if (r > 0.25) { const lw = Math.min(0.17, w * 0.5), [px, pz] = at(face, (rnd(seed + 4) - 0.5) * (w - lw - 0.05)); K.plate(M.decal, lw, lw * 0.59, M.art.uv[['ship', 'ship2', 'ship3'][Math.floor(rnd(seed + 9) * 3)]], px, y + h * (0.52 + 0.2 * rnd(seed + 5)), pz, 0, ry - H + (rnd(seed + 10) - 0.5) * 0.06); }
  if (r > 0.62 && h > 0.26) { const which = rnd(seed + 6) > 0.5 ? 'fragile' : 'up', lw = which === 'up' ? 0.09 : 0.13, lh = which === 'up' ? 0.09 : 0.085, [px, pz] = at(face, (rnd(seed + 7) > 0.5 ? 1 : -1) * (w / 2 - lw / 2 - 0.03)); K.plate(M.decal, lw, lh, M.art.uv[which], px, y + 0.03 + lh / 2, pz, 0, ry - H + (rnd(seed + 8) - 0.5) * 0.1); }
}
function tote(K, M, w, h, d, x, y, z, seed) {
  const body = rnd(seed) > 0.5 ? M.toteGrey : M.toteBlue;
  K.box(body, d - 0.03, h - 0.03, w - 0.03, x, y + (h - 0.03) / 2, z, 0.02, 0, 0, 0, 2).box(body, d, 0.03, w, x, y + h - 0.045, z, 0.008);
  K.box(M.toteLid, d + 0.012, 0.028, w + 0.012, x, y + h - 0.014, z, 0.009);
  for (const e of [-1, 1]) K.box(M.toteLid, 0.05, 0.03, 0.13, x, y + h - 0.075, z + e * (w / 2 - 0.004), 0.008);                  // grips at the ends
  K.box(M.white, 0.004, 0.06, 0.11, x - d / 2 + 0.012, y + h * 0.5, z, 0.002);                                                    // card holder
  for (const e of [-0.28, 0.28]) K.box(M.toteLid, 0.006, h - 0.10, 0.014, x - d / 2 + 0.014, y + (h - 0.03) / 2, z + e * w, 0.002);   // ribs
}
const STN = ['stnA', 'stnC', 'stnB', 'stnD', 'stnE', 'stnF', 'stnG', 'stnH'];
let stnN = 0;
function crate(K, M, w, h, d, x, y, z, seed) {
  K.box(M.green, d, h, w, x, y + h / 2, z, 0.008, 0, 0, 0, 2);
  for (const e of [-1, 1]) K.box(M.green, d + 0.012, 0.035, 0.035, x, y + h - 0.05, z + e * (w / 2 - 0.05), 0.006).box(M.green, d + 0.012, 0.035, 0.035, x, y + 0.05, z + e * (w / 2 - 0.05), 0.006);
  K.box(M.black, d + 0.004, 0.004, w + 0.004, x, y + h * 0.72, z, 0.001);                                                          // the lid's joint
  for (const e of [-0.25, 0.25]) K.box(M.zinc, 0.012, 0.07, 0.035, x - d / 2 - 0.004, y + h * 0.72, z + e * w, 0.003).box(M.black, 0.008, 0.02, 0.02, x - d / 2 - 0.011, y + h * 0.72 - 0.02, z + e * w, 0.002);
  for (const e of [-1, 1]) K.tube(M.rope, [[x - 0.07, y + h * 0.5, z + e * (w / 2 + 0.004)], [x - 0.04, y + h * 0.5 - 0.05, z + e * (w / 2 + 0.03)], [x + 0.04, y + h * 0.5 - 0.05, z + e * (w / 2 + 0.03)], [x + 0.07, y + h * 0.5, z + e * (w / 2 + 0.004)]], 0.007, 6);
  K.plate(M.decal, Math.min(w * 0.7, 0.44), Math.min(w * 0.7, 0.44) * 0.16, M.art.uv[STN[(stnN++ * 5 + 2) % 8]], x - d / 2 - 0.0012, y + h * 0.36, z, 0, -H);
}
function tins(K, M, n, x, y, z, seed) {
  for (let i = 0; i < n; i++) {
    const r = 0.085, h = 0.19, zz = z + (i - (n - 1) / 2) * 0.185, xx = x + (rnd(seed + i) - 0.5) * 0.05, two = rnd(seed + i + 9) > 0.6;
    for (let k = 0; k < (two ? 2 : 1); k++) {
      const yy = y + k * (h + 0.004), kind = ['tinA', 'tinB', 'tinC', 'tinD'][Math.floor(rnd(seed + i * 7 + k * 3) * 4)];
      K.cyl(M.tin, r, h, xx, yy + h / 2, zz, 'y', 22).cyl(M.tin, r + 0.004, 0.008, xx, yy + h - 0.004, zz, 'y', 22).cyl(M.tin, r + 0.004, 0.008, xx, yy + 0.004, zz, 'y', 22).cyl(M.toteLid, r - 0.012, 0.004, xx, yy + h + 0.001, zz, 'y', 18);
      // the label, bent round the side that faces the aisle
      const g = new THREE.CylinderGeometry(r + 0.0012, r + 0.0012, h * 0.72, 14, 1, true, Math.PI + 0.5 * Math.PI - 1.15, 2.3), U = g.attributes.uv.array, uv = M.art.uv[kind];
      for (let j = 0; j < U.length; j += 2) { U[j] = uv[0] + U[j] * (uv[2] - uv[0]); U[j + 1] = uv[1] + U[j + 1] * (uv[3] - uv[1]); }
      K.put(M.label, g, xx, yy + h * 0.5, zz);
      K.rod(M.zinc, [xx - 0.02, yy + h + 0.004, zz - r + 0.006], [xx - 0.02, yy + h + 0.004, zz + r - 0.006], 0.0025, 5);           // the wire handle, lying on the lid
    }
  }
}
function bins(K, M, n, x, y, z, seed) {
  for (let i = 0; i < n; i++) {
    const w = 0.15, h = 0.13, d = 0.30, zz = z + (i - (n - 1) / 2) * 0.165, col = [M.binRed, M.binYel, M.toteBlue][Math.floor(rnd(seed + i) * 3)];
    K.box(col, d, h, w, x, y + h / 2, zz, 0.008).box(M.toteLid, d - 0.02, 0.006, w - 0.02, x - 0.01, y + h - 0.012, zz, 0.002);
    K.box(col, 0.02, 0.05, w, x - d / 2 - 0.006, y + 0.04, zz, 0.006, 0, 0, -0.5).box(M.white, 0.003, 0.03, 0.08, x - d / 2 - 0.018, y + 0.055, zz, 0.001, 0, 0, -0.5);
  }
}
// Pallet racking along a wall that is at +x of it, `bays` long from z0: blue frames, orange beams, board decks, loaded.
// Everything on it is turned towards the aisle (-x).
export function racking(K, M, x0, z0, bays = 3, bayLen = 2.9, levels = [0.14, 1.02, 1.90, 2.78]) {
  const D = 0.90, top = 3.25, len = bays * bayLen;
  stnN = 0;
  K.mark(D + 0.9, len + 0.8, x0, z0 + len / 2, 0.9);
  // frames: two uprights with a foot each, braced, one at every bay's end
  for (let b = 0; b <= bays; b++) {
    const z = z0 + b * bayLen;
    for (const e of [-1, 1]) { K.box(M.blue, 0.075, top, 0.055, x0 + e * (D / 2 - 0.04), top / 2, z, 0.008); K.box(M.frame, 0.13, 0.008, 0.11, x0 + e * (D / 2 - 0.04), 0.004, z, 0.002); }
    for (const y of [0.18, 1.2, 2.2, 3.1]) K.rod(M.blue, [x0 - D / 2 + 0.04, y, z], [x0 + D / 2 - 0.04, y, z], 0.012, 6);
    for (const [ya, yb] of [[0.18, 1.2], [1.2, 2.2], [2.2, 3.1]]) K.rod(M.blue, [x0 - D / 2 + 0.04, ya, z], [x0 + D / 2 - 0.04, yb, z], 0.011, 6);
    K.box(M.yellow, 0.14, 0.32, 0.14, x0 - D / 2 + 0.03, 0.16, z, 0.02);                                                           // the guard round the foot on the aisle side
  }
  // beams, decks and loads
  let seed = 11;
  for (let b = 0; b < bays; b++) {
    const zc = z0 + (b + 0.5) * bayLen, L = bayLen - 0.07;
    for (let k = 0; k < levels.length; k++) {
      const y = levels[k], yd = y + 0.055;
      if (k > 0) {
        for (const e of [-1, 1]) { K.box(M.orange, 0.05, 0.10, L, x0 + e * (D / 2 - 0.04), y, zc, 0.01); for (const s2 of [-1, 1]) K.box(M.orange, 0.012, 0.16, 0.05, x0 + e * (D / 2 - 0.04) - e * 0.03, y - 0.01, zc + s2 * (L / 2 - 0.02), 0.003); }
        for (let i = 0; i < 6; i++) K.box(M.deck, D - 0.10, 0.018, L / 6 - 0.012, x0, yd, zc - L / 2 + (i + 0.5) * L / 6, 0.003);
        if (k === 2) K.plate(M.decal, 0.15, 0.11, M.art.uv.load, x0 - D / 2 + 0.014, y, zc + (b - 1) * 0.3, 0, -H);
      }
      // the load: items laid along the shelf until it is full, each kind with its own gap
      const base = k === 0 ? 0.0 : yd + 0.009, room = (k + 1 < levels.length ? levels[k + 1] - 0.06 : top + 0.5) - base, xf = x0 - 0.06;
      let z = zc - L / 2 + 0.10;
      while (z < zc + L / 2 - 0.25) {
        const r = rnd(seed++), left = zc + L / 2 - 0.08 - z;
        if (r < 0.42) {
          const w = Math.min(0.34 + 0.34 * rnd(seed++), left), h = Math.min(0.24 + 0.34 * rnd(seed++), room - 0.05), d = 0.44 + 0.2 * rnd(seed++);
          if (w < 0.26) break;
          carton(K, M, w, h, d, xf, base, z + w / 2, seed); seed += 9;
          if (rnd(seed++) > 0.55 && h < room - 0.36 && w > 0.4) { const w2 = w * (0.6 + 0.3 * rnd(seed++)), h2 = Math.min(0.2 + 0.14 * rnd(seed++), room - h - 0.06); carton(K, M, w2, h2, d * 0.8, xf + 0.03, base + h + 0.002, z + w / 2 + (rnd(seed++) - 0.5) * (w - w2), seed); seed += 9; }
          z += w + 0.05 + 0.08 * rnd(seed++);
        } else if (r < 0.60) {
          const w = Math.min(0.58, left); if (w < 0.5) break;
          tote(K, M, w, 0.32, 0.40, xf, base, z + w / 2, seed++);
          if (room > 0.72 && rnd(seed++) > 0.4) tote(K, M, w, 0.32, 0.40, xf, base + 0.305, z + w / 2, seed++);
          z += w + 0.06;
        } else if (r < 0.76) {
          const w = Math.min(0.62 + 0.3 * rnd(seed++), left), h = Math.min(0.30 + 0.16 * rnd(seed++), room - 0.05); if (w < 0.5) break;
          crate(K, M, w, h, 0.46, xf, base, z + w / 2, seed++); z += w + 0.07;
        } else if (r < 0.90) {
          const n = Math.min(2 + Math.floor(rnd(seed++) * 3), Math.floor(left / 0.19)); if (n < 1) break;
          tins(K, M, n, xf - 0.16, base, z + n * 0.0925, seed); seed += 12; z += n * 0.185 + 0.07;
        } else {
          const n = Math.min(3 + Math.floor(rnd(seed++) * 3), Math.floor(left / 0.17)); if (n < 2) break;
          bins(K, M, n, xf - 0.10, base, z + n * 0.0825, seed); seed += 6; z += n * 0.165 + 0.07;
        }
      }
    }
  }
  return K;
}
