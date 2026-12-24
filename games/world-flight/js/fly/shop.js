// shop.js — the hangar's fittings, built like the ground equipment in props.js: a high-bay lamp, the workbench with its
// vice and tools, oil drums, a wheeled work platform, distribution boards, hose reels, notice boards, cones.
// Local frame of every piece: metres, y up. Pieces on a wall have the wall at z = 0 and face +z.
import * as THREE from 'three';

const PI = Math.PI, H = PI / 2;
const turned = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// y is the mouth of the reflector; the bright face is not here (hangar.js, one material a bank)
export function highBay(K, M, x, y, z, up) {
  K.put(M.shade, turned([[0.095, 0.40], [0.13, 0.385], [0.22, 0.31], [0.31, 0.19], [0.375, 0.05], [0.392, 0], [0.400, 0], [0.400, 0.012], [0.383, 0.055], [0.318, 0.20], [0.228, 0.322], [0.135, 0.40], [0.095, 0.415]], K.sides(28)), x, y, z);
  K.cyl(M.frame, 0.105, 0.30, x, y + 0.55, z, 'y', 18).cyl(M.zinc, 0.112, 0.016, x, y + 0.41, z, 'y', 18).cyl(M.zinc, 0.112, 0.016, x, y + 0.70, z, 'y', 18);
  for (let i = 0; i < 6; i++) { const a = i * PI / 3; K.box(M.frame, 0.012, 0.26, 0.03, x + Math.cos(a) * 0.112, y + 0.55, z + Math.sin(a) * 0.112, 0.002, 0, -a + H); }
  K.box(M.frame, 0.16, 0.12, 0.12, x + 0.15, y + 0.60, z, 0.01).ring(M.zinc, 0.032, 0.008, x, y + 0.745, z).rod(M.zinc, [x, y + 0.77, z], [x, up, z], 0.008, 6);
  K.tube(M.hose, [[x + 0.20, y + 0.66, z], [x + 0.24, y + 0.78, z + 0.02], [x + 0.12, up - 0.05, z + 0.03]], 0.009, 5);
  return K;
}

// 5.2 m along x, working side +z
export function workbench(K, M) {
  const L = 5.2, D = 0.82, y = 0.90;
  K.mark(L + 0.5, D + 0.5, 0, 0, 0.7);
  for (let i = 0; i < 5; i++) K.box(M.bench, L, 0.055, D / 5 - 0.004, 0, y - 0.028, -D / 2 + (i + 0.5) * D / 5, 0.005);
  K.box(M.frame2, L - 0.1, 0.07, 0.05, 0, y - 0.092, D / 2 - 0.08, 0.006).box(M.frame2, L - 0.1, 0.07, 0.05, 0, y - 0.092, -D / 2 + 0.05, 0.006).box(M.bench, L - 0.12, 0.028, D - 0.16, 0, 0.24, -0.02, 0.004);
  for (const x of [-L / 2 + 0.08, -L / 6, L / 6, L / 2 - 0.08]) for (const z of [-D / 2 + 0.05, D / 2 - 0.08]) K.box(M.frame2, 0.06, y - 0.06, 0.06, x, (y - 0.06) / 2, z, 0.006).box(M.frame2, 0.12, 0.008, 0.12, x, 0.005, z, 0.002);
  // a bank of drawers at one end
  for (let i = 0; i < 4; i++) K.box(M.blue, 0.62, 0.135, 0.03, 1.72, y - 0.175 - i * 0.145, D / 2 - 0.07, 0.006).box(M.zinc, 0.22, 0.014, 0.022, 1.72, y - 0.15 - i * 0.145, D / 2 - 0.045, 0.004);
  K.box(M.blue, 0.66, 0.60, D - 0.2, 1.72, y - 0.39, -0.02, 0.008);
  // the vice: base, body, sliding jaw, screw and bar
  const vx = -1.7, vz = D / 2 - 0.13;
  K.cyl(M.blue, 0.085, 0.03, vx, y + 0.015, vz, 'y', 20).box(M.blue, 0.10, 0.09, 0.17, vx, y + 0.075, vz, 0.02, 0, 0, 0, 2).box(M.blue, 0.16, 0.075, 0.055, vx, y + 0.135, vz - 0.03, 0.012).box(M.steel, 0.155, 0.028, 0.014, vx, y + 0.158, vz + 0.004, 0.003);
  K.box(M.blue, 0.075, 0.055, 0.22, vx, y + 0.075, vz + 0.13, 0.012).box(M.blue, 0.16, 0.085, 0.045, vx, y + 0.128, vz + 0.075, 0.012).box(M.steel, 0.155, 0.028, 0.014, vx, y + 0.158, vz + 0.046, 0.003);
  K.cyl(M.zinc, 0.014, 0.30, vx, y + 0.075, vz + 0.21, 'z', 12).rod(M.zinc, [vx - 0.11, y + 0.045, vz + 0.345], [vx + 0.10, y + 0.105, vz + 0.345], 0.007, 8);
  for (const s of [-1, 1]) K.put(M.zinc, new THREE.SphereGeometry(0.012, 10, 8), vx + s * 0.105, y + 0.075 + s * 0.03, vz + 0.345);
  // the board on the wall with what hangs on it
  K.box(M.pegs, L - 0.3, 0.92, 0.018, 0, y + 0.86, -D / 2 - 0.02, 0.004); const zb = -D / 2 - 0.002; let r = 5; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let x = -L / 2 + 0.42; x < L / 2 - 0.35; x += 0.115 + rnd() * 0.06) {
    const k = rnd(), top = y + 1.12 + (rnd() > 0.5 ? 0.08 : -0.02), len = 0.16 + 0.20 * rnd();
    K.rod(M.zinc, [x, top + 0.012, zb], [x, top + 0.012, zb + 0.03], 0.003, 5);
    if (k < 0.42) { K.box(M.tool, 0.020, len, 0.007, x, top - len / 2, zb + 0.014, 0.003).ring(M.tool, 0.017, 0.006, x, top, zb + 0.014).cyl(M.tool, 0.022, 0.009, x, top - len, zb + 0.014, 'z', 14); }        // spanners
    else if (k < 0.70) { K.cyl(rnd() > 0.5 ? M.red : M.yellow, 0.016, 0.10, x, top - 0.03, zb + 0.022, 'y', 10).cyl(M.zinc, 0.004, len, x, top - 0.08 - len / 2, zb + 0.022, 'y', 8); }                                     // screwdrivers
    else if (k < 0.84) { K.rod(M.bench, [x, top - 0.02, zb + 0.025], [x, top - 0.30, zb + 0.025], 0.013, 8).cyl(M.tool, 0.019, 0.10, x, top, zb + 0.025, 'x', 12); }                                                  // hammers
    else { K.tube(M.hose, Array.from({ length: 15 }, (_, i) => [x + Math.cos(i * 0.9) * 0.055, top - 0.075 + Math.sin(i * 0.9) * 0.065, zb + 0.012 + i * 0.0016]), 0.005, 5); x += 0.06; }                                    // a coil of lead
  }
  // on the bench: a red tool box with its lid up, tins, a rag, a tray, an angled lamp
  K.box(M.red, 0.46, 0.16, 0.20, 0.35, y + 0.08, -0.05, 0.008).box(M.red, 0.46, 0.02, 0.20, 0.35, y + 0.25, -0.145, 0.006, -1.2).rod(M.zinc, [0.17, y + 0.17, 0.02], [0.53, y + 0.17, 0.02], 0.007, 8);
  for (const [x, z, h] of [[-0.55, -0.22, 0.19], [-0.34, -0.25, 0.19], [-0.46, -0.05, 0.13]]) K.cyl(M.tin, 0.075, h, x, y + h / 2, z, 'y', 22).cyl(M.white, 0.0765, h * 0.62, x, y + h * 0.48, z, 'y', 22).cyl(M.tin, 0.079, 0.007, x, y + h - 0.003, z, 'y', 22);
  K.box(M.tin, 0.40, 0.012, 0.28, 1.15, y + 0.007, 0.08, 0.003); for (const s of [-1, 1]) K.box(M.tin, 0.40, 0.035, 0.006, 1.15, y + 0.02, 0.08 + s * 0.14, 0.002).box(M.tin, 0.006, 0.035, 0.28, 1.15 + s * 0.2, y + 0.02, 0.08, 0.002);
  for (let i = 0; i < 7; i++) K.cyl(M.zinc, 0.012 + 0.006 * rnd(), 0.02, 1.02 + rnd() * 0.26, y + 0.022, rnd() * 0.18, 'y', 6);
  K.box(M.rag, 0.24, 0.03, 0.18, -1.05, y + 0.012, 0.02, 0.014, 0.05, 0.4, 0.04, 2).box(M.rag, 0.16, 0.035, 0.12, -1.02, y + 0.03, 0.03, 0.016, 0, 0.9, 0.12, 2);
  K.cyl(M.frame, 0.075, 0.02, 2.2, y + 0.01, -0.2, 'y', 20).rod(M.frame, [2.2, y + 0.02, -0.2], [2.12, y + 0.36, -0.24], 0.009, 8).rod(M.frame, [2.12, y + 0.36, -0.24], [1.92, y + 0.56, -0.06], 0.009, 8).put(M.frame, turned([[0.02, 0.10], [0.045, 0.09], [0.075, 0.0], [0.072, 0.0], [0.04, 0.082]], 20), 1.90, y + 0.49, -0.04, 0.35, 0, 0.3);
  return K;
}

// a 200 litre drum, standing
export function drum(K, M, x, z, paint, y = 0) {
  K.mark(0.85, 0.85, x, z, 0.7);
  K.put(paint, turned([[0.001, 0.012], [0.272, 0.012], [0.284, 0.0], [0.292, 0.004], [0.288, 0.018], [0.286, 0.27], [0.296, 0.283], [0.298, 0.294], [0.296, 0.305], [0.286, 0.318], [0.286, 0.57], [0.296, 0.583], [0.298, 0.594], [0.296, 0.605], [0.286, 0.618], [0.286, 0.862], [0.292, 0.876], [0.284, 0.880], [0.274, 0.866], [0.001, 0.866]], 40), x, y, z);
  K.cyl(M.zinc, 0.034, 0.014, x + 0.19, y + 0.872, z, 'y', 14).cyl(M.zinc, 0.018, 0.012, x - 0.20, y + 0.872, z + 0.02, 'y', 12).cyl(M.white, 0.2872, 0.16, x, y + 0.44, z, 'y', 40);
  return K;
}

// a wheeled work platform, 1.9 m to the deck; the steps climb towards -z
export function platform(K, M) {
  const w = 0.72, top = 1.90, run = 1.25;
  K.mark(1.3, 2.7, 0, -0.1, 0.6);
  for (const s of [-1, 1]) {
    const x = s * w / 2;
    K.rod(M.yellow, [x, 0.10, run], [x, top, -0.10], 0.021, 10).rod(M.yellow, [x, 0.12, -0.95], [x, top, -0.85], 0.021, 10).rod(M.yellow, [x, top, -0.10], [x, top, -0.85], 0.021, 10).rod(M.yellow, [x, 0.16, run], [x, 0.16, -0.95], 0.021, 10);
    K.rod(M.yellow, [x, 0.16, 0.25], [x, top - 0.02, -0.80], 0.014, 8).rod(M.yellow, [x, 0.16, -0.95], [x, 1.30, 0.32], 0.014, 8);
    K.rod(M.yellow, [x, 0.98, 1.08], [x, top + 0.95, -0.08], 0.017, 10).rod(M.yellow, [x, top + 0.95, -0.08], [x, top + 0.95, -0.85], 0.017, 10).rod(M.yellow, [x, 0.98, 1.08], [x, 0.40, 1.02], 0.017, 10).rod(M.yellow, [x, top, -0.10], [x, top + 0.95, -0.08], 0.017, 10).rod(M.yellow, [x, top, -0.85], [x, top + 0.95, -0.85], 0.017, 10).rod(M.yellow, [x, top + 0.48, -0.09], [x, top + 0.48, -0.85], 0.014, 8);
    for (const z of [run - 0.02, -0.95]) K.wheel(M, 0.075, 0.035, x + s * 0.045, 0.076, z, 'x');
  }
  for (const y of [top + 0.95, top + 0.48]) K.rod(M.yellow, [-w / 2, y, -0.85], [w / 2, y, -0.85], 0.017, 10);
  for (const z of [run, -0.95]) K.rod(M.yellow, [-w / 2, 0.16, z], [w / 2, 0.16, z], 0.019, 10);
  for (let i = 0; i < 7; i++) { const k = (i + 1) / 8, y = 0.10 + (top - 0.10) * k, z = run + (-0.10 - run) * k; K.box(M.tread, w - 0.05, 0.028, 0.20, 0, y, z - 0.02, 0.004).box(M.black, w - 0.06, 0.006, 0.03, 0, y + 0.016, z + 0.07, 0.002); }
  K.box(M.tread, w + 0.02, 0.03, 0.80, 0, top + 0.012, -0.475, 0.004).box(M.yellow, w + 0.03, 0.10, 0.012, 0, top + 0.07, -0.87, 0.003); for (const s of [-1, 1]) K.box(M.yellow, 0.012, 0.10, 0.76, s * (w / 2 + 0.01), top + 0.07, -0.48, 0.003);
  return K;
}

export function board(K, M) {                              // electrical distribution board, its middle 1.6 m up
  const y = 1.62;
  K.box(M.enclosure, 0.74, 0.98, 0.20, 0, y, 0.10, 0.012, 0, 0, 0, 2).box(M.enclosure, 0.70, 0.94, 0.012, 0, y, 0.205, 0.006).box(M.black, 0.022, 0.08, 0.02, 0.305, y + 0.02, 0.218, 0.004);
  K.box(M.black, 0.40, 0.13, 0.006, -0.02, y + 0.31, 0.213, 0.002); for (let i = 0; i < 9; i++) K.box(M.white, 0.026, 0.055, 0.008, -0.18 + i * 0.04, y + 0.31, 0.217, 0.002);
  for (let i = 0; i < 6; i++) K.box(M.black, 0.30, 0.006, 0.006, 0, y - 0.40 + i * 0.018, 0.212, 0.001);
  K.plate(M.decal, 0.15, 0.15, M.art.uv.haz, -0.02, y + 0.02, 0.2125).box(M.red, 0.075, 0.075, 0.03, 0.20, y - 0.20, 0.22, 0.006).cyl(M.black, 0.018, 0.03, 0.20, y - 0.20, 0.245, 'z', 14);
  for (const x of [-0.22, -0.08, 0.10]) { K.rod(M.zinc, [x, y + 0.49, 0.07], [x, 3.30, 0.07], 0.0165, 10).cyl(M.zinc, 0.024, 0.03, x, y + 0.505, 0.07, 'y', 10); for (const h of [2.5, 3.05]) K.box(M.zinc, 0.06, 0.018, 0.03, x, h, 0.05, 0.003); }
  return K;
}

export function hoseReel(K, M) {                          // fire hose, its axle 1.35 m up
  const y = 1.35;
  K.box(M.frame, 0.20, 0.42, 0.03, 0, y, 0.015, 0.004).rod(M.zinc, [0, y, 0], [0, y, 0.33], 0.024, 12);
  for (const z of [0.09, 0.29]) { K.put(M.red, turned([[0.05, -0.006], [0.30, -0.006], [0.315, 0], [0.30, 0.006], [0.05, 0.006]], 40), 0, y, z, H).ring(M.red, 0.312, 0.010, 0, y, z); for (let i = 0; i < 5; i++) { const a = i * 1.2566; K.rod(M.red, [Math.cos(a) * 0.06, y + Math.sin(a) * 0.06, z + (z > 0.2 ? 0.01 : -0.01)], [Math.cos(a) * 0.30, y + Math.sin(a) * 0.30, z + (z > 0.2 ? 0.01 : -0.01)], 0.008, 6); } }
  const turns = []; for (let i = 0; i <= 130; i++) { const a = i / 130 * PI * 2 * 7, r = 0.262; turns.push([Math.cos(a) * r, y + Math.sin(a) * r, 0.108 + (i / 130) * 0.164]); }
  turns.push([0.27, y - 0.10, 0.27], [0.285, y - 0.38, 0.24], [0.24, y - 0.58, 0.16]); K.tube(M.hose, turns, 0.0125, 6).cyl(M.zinc, 0.016, 0.16, 0.235, y - 0.66, 0.15, 'y', 12, 0.022);
  K.rod(M.pipe, [-0.30, 0, 0.06], [-0.30, y, 0.06], 0.021, 10).rod(M.pipe, [-0.30, y, 0.06], [0, y, 0.06], 0.021, 10).cyl(M.zinc, 0.032, 0.06, -0.30, 0.95, 0.06, 'y', 12).ring(M.red, 0.045, 0.007, -0.30, 0.95, 0.125);
  K.plate(M.decal, 0.27, 0.36, M.art.uv.fire, 0, 2.05, 0.008);
  return K;
}

export function notices(K, M) {                            // cork board, 1.0 x 0.7, middle 1.75 m up
  K.box(M.bench, 1.04, 0.74, 0.022, 0, 1.75, 0.011, 0.004).box(M.cork, 0.98, 0.68, 0.006, 0, 1.75, 0.022, 0.001);
  [[-0.32, 1.86, 0.21, 0.28, 0.02], [-0.08, 1.88, 0.21, 0.28, -0.03], [0.18, 1.84, 0.21, 0.297, 0.01], [0.39, 1.92, 0.12, 0.17, 0.05], [-0.30, 1.56, 0.297, 0.21, -0.02], [0.05, 1.55, 0.15, 0.21, 0.04], [0.34, 1.62, 0.21, 0.28, -0.015]].forEach(([x, y, w, h, a], i) => { K.box(i === 3 ? M.binYel : M.paper, w, h, 0.0012, x, y, 0.0262 + (i % 3) * 0.0006, 0.0004, 0, 0, a).cyl(i % 2 ? M.red : M.blue, 0.006, 0.008, x, y + h / 2 - 0.015, 0.03, 'z', 8); if (i !== 3) for (let k = 0; k < 7; k++) K.box(M.ink, w * (k ? 0.78 - 0.18 * ((k * 7 + i) % 3) / 2 : 0.5), k ? 0.0035 : 0.009, 0.0006, x - (k ? 0.02 : 0.04), y + h * 0.33 - k * h * 0.095, 0.0277 + (i % 3) * 0.0006, 0.0002, 0, 0, a); });
  return K;
}

export function cone(K, M, x, z, a) {
  const c = Math.cos(a) * 0.004;
  K.mark(0.4, 0.4, x, z, 0.6).box(M.black, 0.30, 0.022, 0.30, x, 0.011, z, 0.008, 0, a).put(M.cone, turned([[0.115, 0.022], [0.108, 0.035], [0.030, 0.485], [0.022, 0.50], [0.012, 0.50], [0.012, 0.47]], 26), x, 0, z).put(M.band, turned([[0.0885, 0.155], [0.0665, 0.28]], 26), x + c, 0, z);
  return K;
}
