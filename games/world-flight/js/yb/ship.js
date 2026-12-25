// ship.js: the Northrop YB-49 as the game flies it. The aircraft itself is the one of the inspection page (assets/inspect-yb49), packed for the game by
// tools/pack_yb49.mjs: source frame X aft, Y starboard, Z up, metres; `toBody` turns it into the game's (x right, y up, z aft, centre of gravity at 0).
import * as THREE from 'three';
import { Jet, grab, fetchBin } from '../fly/jet.js';
import { ShadowProxy } from '../fly/merge.js';
import { Rig } from './rig.js';
import { tables, materials, shadowMaterial, placeJoint } from './skin.js';

const VERSION = 4;
export const CG = [7.35, 0, .20], YB_PARK = 2.5;                 // degrees nose up on its wheels
export const YB_VIEW = { dist: 58, height: 12, min: 30, size: 3.6, span: 52.43, aft: 8.8, down: .24, field: 70 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), D = 180 / Math.PI, HANG = [.273, .248, .248];      // HANG: how far each leg comes out when nothing stands on it

export class YB49Jet extends Jet {
  constructor() {
    super(); this.toBody = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)).multiply(new THREE.Matrix4().makeTranslation(-CG[0], -CG[1], -CG[2]));
    this.uPipes = { value: new Float32Array(8) }; this.uCabin = { value: 0 };
    this.at = { gear: 1, slot: 1 };        // every control by its name in the file, as it is meant to stand
    this.men = [0, 1, 2].map((i) => ({ y: 0, p: 0, ty: 0, tp: -8, t: 1 + i })); this.time = 0; this.spun = new Float64Array(8); this.turnRate = 0; this.last = null;
  }
  // Commands come as for the others. Without a flight (hall, film) `surfaces`, `gear`, `engines`, `spin` and `wheel` say how things stand.
  pose(dt, o = {}) {
    const a = this.at, f = o.flight, S = o.surfaces || (f?.surfaces?.live ? f.surfaces : null), W = f?.wheels?.list, P = f?.plant?.id === 'yb49' ? f.plant : null;
    a.elevon_L = S?.elevonL || 0; a.elevon_R = S?.elevonR || 0; a.tip_L = S?.tipL || 0; a.tip_R = S?.tipR || 0; a.rudder_L = S?.rudL || 0; a.rudder_R = S?.rudR || 0; a.flap = S?.flap || 0; a.slot = S?.slot ?? (f ? 0 : 1);
    a.gear = f ? f.gear ?? 1 : o.gear ?? 1; ['N', 'L', 'R'].forEach((k, i) => { a['oleo_' + k] = W ? HANG[i] - (W[i]?.c ?? 0) : o.hang || 0; });
    a.steer = P ? clamp((P.air.steer || 0) * D, -60, 60) : 0; for (const [k, r] of [['L', .8255], ['R', .8255], ['N', .711]]) a['wheel_' + k] = ((a['wheel_' + k] || 0) - (o.wheel || 0) / r * D) % 360;
    const E = P ? P.engines : o.engines; for (let i = 0; i < 8; i++) { if (o.spin) a['spin' + i] = o.spin[i] * D % 360; else if (P) a['spin' + i] = E[i].angle * D; else if (E?.[i]) a['spin' + i] = this.spun[i] = (this.spun[i] + E[i].n * 7700 * 6 * dt) % 360; a['i_rpm_' + (i + 1)] = (E?.[i]?.n || 0) * 100; a['i_egt_' + (i + 1)] = E?.[i]?.egt ?? 15; }
    this.instruments(dt, o, f, P); if (this.aboard) this.crewAbout(dt, o); super.pose(dt, o);
  }
  /** what the two panels, the levers and the wheel in front of the pilots show */
  instruments(dt, o, f, P) {
    const a = this.at, A = P?.air; a.yoke_pitch = clamp(o.pitch || 0, -1, 1); a.yoke_roll = clamp(o.roll || 0, -1, 1); a.pedal_L = Math.max(0, -(o.yaw || 0)); a.pedal_R = Math.max(0, o.yaw || 0); a.lever_gear = (f ? f.gearDown ?? (f.gear > .5) : true) ? 1 : 0; a.lever_flap = P ? P.flaps : 0;
    for (let i = 0; i < 8; i++) a['throttle_' + (i + 1)] = P ? P.engines[i].lever : o.throttle || 0;
    if (this.last !== null && dt > 0 && A) { const h = ((A.heading - this.last + 540) % 360) - 180; this.turnRate += (clamp(h / dt, -8, 8) - this.turnRate) * (1 - Math.exp(-dt * 3)); } this.last = A ? A.heading : null;
    a.i_airspeed = A ? (A.eas ?? A.speed) * 2.23694 : 0; a.i_alt = A ? A.alt * 3.28084 : 2300; a.i_climb = A ? A.vs * 196.85 : 0; a.i_heading = A ? (A.heading + 360) % 360 : 225; a.i_roll = A ? A.bank * D : 0; a.i_pitch = A ? A.theta * D : 0; a.i_turn = A ? this.turnRate : 0; a.i_slip = A ? clamp(-A.beta * D * .6, -14, 14) : 0;
    a.i_fuel = P ? P.fuel : 17860; a.i_flap = a.flap; a.i_hyd = P ? P.hyd : 0; if (this.inside) { const d = new Date(); a.i_clock = d.getHours() % 12 + d.getMinutes() / 60 + d.getSeconds() / 3600; }
  }
  // They look about, lean into a turn and breathe (as on the inspection page).
  crewAbout(dt, o) {
    const a = this.at; this.time += dt; a.breath = .5 - .5 * Math.cos(this.time * 1.55); const k = 1 - Math.exp(-dt * 5);
    this.men.forEach((m, i) => { m.t -= dt; if (m.t < 0) { const far = Math.random() < .3; m.t = far ? 1.2 + Math.random() * 1.5 : 2 + Math.random() * 6; m.ty = (Math.random() - .5) * (far ? 90 : 24); m.tp = far ? Math.random() * 8 : -4 - Math.random() * 18; }
      const lean = i < 2 ? clamp(this.turnRate * 5 + (o.roll || 0) * 14, -30, 30) : 0; m.y += (clamp(m.ty + lean, -58, 58) - m.y) * k; m.p += (m.tp - m.p) * k; a['man' + (i + 1) + '_yaw'] = m.y; a['man' + (i + 1) + '_pitch'] = m.p; });
  }
  cockpit(on) { if (this.inside === on) return; super.cockpit(on); this.active?.apply(this.ctl); }
  board(on) { super.board(on); this.active?.apply(this.ctl); }
}

const BASE = './assets/yb49/', frame = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
async function unpack(lod, progress) {
  const at = BASE + 'yb49-' + lod, [J, buf] = await Promise.all([grab(at + '.json?v=' + VERSION).then((b) => JSON.parse(new TextDecoder().decode(b))), fetchBin(at + '.bin.gz?v=' + VERSION, (g, t) => progress(Math.min(1, g / (t || (lod === 'hi' ? 14e6 : 3e6))) * .8))]);
  const w = new Worker(new URL('./unpack.worker.js?v=wf40', import.meta.url)); try { return { J, d: await new Promise((ok, no) => { w.onmessage = ({ data }) => (data.error ? no(Error(data.error)) : ok(data)); w.onerror = (e) => no(Error(e.message || 'worker')); w.postMessage({ buf, J }, [buf]); }) }; } finally { w.terminate(); }
}
// The buffers go to the graphics card one stretch a frame, by way of a drawing nobody sees: all in the frame that first shows the aircraft would be a stop.
async function upload(gl, meshes) {
  const room = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), to = new THREE.WebGLRenderTarget(4, 4), mat = new THREE.MeshBasicMaterial(); cam.position.z = 1e5; cam.updateMatrixWorld();
  for (const o of meshes) { const g = o.geometry, r = { ...g.drawRange }, m = new THREE.Mesh(g, mat); m.frustumCulled = false; g.setDrawRange(0, 3); room.add(m); const was = gl.getRenderTarget(), auto = gl.shadowMap.autoUpdate, need = gl.shadowMap.needsUpdate; gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = false; gl.setRenderTarget(to); gl.render(room, cam); gl.setRenderTarget(was); gl.shadowMap.autoUpdate = auto; gl.shadowMap.needsUpdate = need; g.setDrawRange(r.start, r.count); room.remove(m); await frame(); }
  to.dispose(); mat.dispose();
}
export async function loadYB(jet, lod = 'lo', progress = () => {}) {
  const { J, d } = await unpack(lod, progress); progress(.9);
  const T = tables(d, J.joints.length, J.soft), rig = new Rig(J.joints, J.drives), of = materials(T, { uPipes: jet.uPipes, uCabin: jet.uCabin }), model = new THREE.Group(), groups = {}, mats = new Set(), all = []; model.name = 'yb49-' + lod; model.matrix.copy(jet.toBody); model.matrixAutoUpdate = false;
  const group = (g) => { if (!groups[g]) { groups[g] = new THREE.Group(); groups[g].name = g; groups[g].matrixAutoUpdate = false; model.add(groups[g]); } return groups[g]; }; for (const g of ['out', 'pit', 'men', 'head', 'parked']) group(g);
  const ball = (g, b) => { g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); };
  const attr = (a, n, norm) => new THREE.BufferAttribute(a, n, !!norm);
  let tris = 0; for (const c of d.chunks) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(c.pos, 3)); g.setAttribute('normal', attr(c.nor, 4, true)); g.setAttribute('aC', attr(c.col, 4, true)); g.setAttribute('aSh', attr(c.sh, 4, true)); g.setAttribute('aM', attr(c.mj, 2)); if (c.uv) g.setAttribute('uv', attr(c.uv, 2)); g.setIndex(attr(c.idx, 1)); ball(g, c.box);
    const mat = of(c.k, c.two), o = new THREE.Mesh(g, mat); mats.add(mat); o.name = c.g + '-' + c.k; o.receiveShadow = true; o.castShadow = false; o.layers.set(1); o.matrixAutoUpdate = false; if (c.k === 'glass') o.renderOrder = 5; group(c.g).add(o); all.push(o); tris += c.tris;
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', attr(d.shadow.pos, 3)); sg.setAttribute('aM', attr(d.shadow.mj, 2)); sg.setIndex(attr(d.shadow.idx, 1)); { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const c of d.chunks) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], c.box[k]); b[k + 3] = Math.max(b[k + 3], c.box[k + 3]); } ball(sg, b); }
  const cast = new ShadowProxy(sg); cast.customDepthMaterial = shadowMaterial(T); model.add(cast); for (const g of Object.values(groups)) g.layers.set(1); model.layers.set(1);

  const number = (n) => J.joints.findIndex((j) => j.n === n) + 1, wheel = (k, r) => { const p = new THREE.Group(), i = number('gear:wheel_' + k), at = J.joints[i - 1]?.at || [0, 0, 0]; p.position.set(...at); model.add(p); return { pivot: p, radius: r, joint: i, at }; }, parts = { wheel_L: wheel('L', .8255), wheel_R: wheel('R', .8255), wheel_N: wheel('N', .711) };
  const place = (i, m) => placeJoint(T, i, m), fans = Array.from({ length: 8 }, (_, i) => (J.drives.spin || []).filter(([j]) => J.joints[j - 1].n.startsWith('engine' + (i + 1) + ':')).map(([j]) => j));
  const men = new THREE.Group(); men.name = 'crew';      // (Jet shows and hides one `pilot`; who is aboard and whose head is in the way is settled in `apply`)
  // where the eye is, in the aircraft's own frame, as the last picture had it
  const eye = new THREE.Vector3(1.92, -.46, .96), inv = new THREE.Matrix4(), SEAT = [[2.05, -.46], [2.05, .46], [4.1, .52]], crewAt = [1, 2, 3].map((k) => number('crew' + k)), look = (r, s, c) => { if (jet.inside && c.isPerspectiveCamera) eye.setFromMatrixPosition(c.matrixWorld).applyMatrix4(inv.copy(model.matrixWorld).invert()); };
  for (const o of all) if (/^(men|pit)/.test(o.name)) o.onBeforeRender = look;
  const m = { model, materials: [...mats], parts, pilot: men, eye: jet.body(1.92, -.46, .96), tris, rig, tables: T, groups, limit: null,
    apply() {
      const A = jet.at, crew = jet.aboard; jet.uCabin.value = crew ? 1 : 0; for (const k in A) if (k.length === 5 && k.startsWith('spin')) for (const j of fans[+k[4]]) rig.turn(j, A[k]); else rig.set(k, A[k]);
      SEAT.forEach(([x, y], i) => rig.away(crewAt[i], jet.inside && jet.aboard && !(i === 0 && Math.hypot(eye.x - 1.92, eye.y + .46, eye.z - .96) < .2) && Math.hypot(eye.x - x, eye.y - y) < .5)); if (rig.solve(place)) T.uJT.value.needsUpdate = true;
      groups.men.visible = crew;
      // From another seat than the pilot's (the looks at the two panels) his head is there, and the man whose place the eye takes is not.
      const at = jet.inside && crew ? eye : null, own = at && Math.hypot(at.x - 1.92, at.y + .46, at.z - .96) < .2; groups.head.visible = crew && !own; groups.parked.visible = !crew; groups.pit.visible = jet.inside;
      for (const p of Object.values(parts)) { const M = rig.m[p.joint], [x, y, z] = p.at; p.pivot.position.set(M[0] * x + M[3] * y + M[6] * z + M[9], M[1] * x + M[4] * y + M[7] * z + M[10], M[2] * x + M[5] * y + M[8] * z + M[11]); }
    } };
  await frame(); if (lod === 'hi' && jet.gl) await upload(jet.gl, [...all, cast]); progress(1); return jet.addModel(model.name, m);
}
