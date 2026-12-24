// hangar.js — where the film starts: a steel hangar with the aircraft on the centre line, nose to the doors.
// The light in the room was worked out ahead by following it from surface to surface (roomlight.js): four banks of
// lamps that switch on one after another, the day through the roof sheets and windows, and what the open doors let in.
// At the title it is a clear morning: a low sun from port comes in by the wall windows and a few clear roof sheets and
// lays patches across the floor and the aircraft (roomlight.js, BEAM). In the film the sun stands at the doors.
// That sun is drawn live too: the walls and the sliding doors really block it, so the stripe of light that
// crosses the floor and climbs the nose when the doors part is cast by the doors themselves.
// Local frame: metres, y up, the aircraft's centre of gravity above the origin, nose towards -z (the doors).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, ATMO } from '../atmo.js';
import { fieldSky, airfield } from './airfield.js';
import { FloorReflection, fitOut } from './hall.js';
import { RoomLight, BEAM, MORNING } from './roomlight.js';
import { RIBS, LEAF, PLAIN, CONC, APRON, glazing, officeGlass } from './surfaces.js';
import { highBay, workbench, drum, platform, board, hoseReel, notices, cone } from './shop.js';
import { Kit, propMaterials, powerCart, towBar, chocks, cabinet, extinguisher, bottleTrolley, wheelRack, pallet, jack, racking } from './props.js';

const W = 80, ZF = -38, ZB = 32, H = 15.2, DOOR_W = 68, DOOR_H = 10.4;        // inside width, front and back walls, eaves, door opening
const ROWS = [17, 5, -5, -17];                                                 // lamp banks, back to front

class Bag {                                       // boxes and cylinders gathered per material, merged at the end
  constructor() { this.by = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    geo.rotateX(rx); geo.rotateZ(rz); geo.rotateY(ry); geo.translate(x, y, z);
    if (!this.by.has(mat)) this.by.set(mat, []);
    this.by.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
    return this;
  }
  box(mat, w, h, d, x, y, z, ry = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, ry); }
  cyl(mat, r, h, x, y, z, rx = 0, rz = 0, seg = 20) { return this.add(mat, new THREE.CylinderGeometry(r, r, h, seg), x, y, z, 0, rx, rz); }
  into(group, { cast = true, receive = true } = {}) {
    const out = [];
    for (const [mat, list] of this.by) {
      const m = new THREE.Mesh(mergeGeometries(list, false), mat);
      m.castShadow = cast; m.receiveShadow = receive; group.add(m); out.push(m);
      for (const g of list) g.dispose();
    }
    return out;
  }
}

const std = (key, color, rough, metal = 0, parts = PLAIN) => patch(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }), 'hg-' + (parts === PLAIN || !Object.keys(parts).length ? 'plain' : key), Object.keys(parts).length ? parts : PLAIN);
const PI = Math.PI;
const LAMP = 32, STRIP = 9, LENS = 0.37, MOUTH = H - 2.6;                       // how bright the lamps' faces are, how wide, how high they hang
const DAY = 1.15, LOW = 0.45, SUN = 8;                               // at the title: the day through the panes, the lamps, the sun
const WARM = [1, 0.89, 0.72];                                                  // the lamps' colour against the day's

export class Hangar {
  constructor(renderer, tier) {
    this.renderer = renderer;
    const scene = this.scene = new THREE.Scene();
    this.beam = 0;                         // the morning sun at the windows (morning())
    this.light = new RoomLight(renderer, scene, tier.jetShadow < 2048); this.day = 1; this.dayGlow = { value: 1 }; this.lit = { value: 1 };
    const M = {
      wall: std('ribs', 0xb9bbb5, 0.55, 0, RIBS), roof: std('ribs', 0xc4c5c0, 0.6, 0, RIBS),
      steel: std('steel', 0x99a0a1, 0.5), concrete: std('conc', 0x9c9890, 0.88, 0, CONC), floor: std('floor', 0x7d7c78, .44), apron: std('apron', 0x77756f, 0.92, 0, APRON),
      door: std('leaf', 0x8b979c, 0.5, 0, LEAF), red: std('red', 0x7c1410, 0.45), yellow: std('yel', 0xb9860f, 0.5), dark: std('dark', 0x24282b, 0.6),
      wood: std('wood', 0x8d6f4b, 0.72), alu: std('alu', 0xa6a9ab, 0.38, 0.9), grey: std('grey', 0x8e9599, 0.5), card: std('card', 0x9c8058, 0.85),
      // the day seen through the roof sheets and the windows, and the office behind its own
      pane: glazing(this.dayGlow, this.cap = { value: 1e3 }, this.paneTint = { value: new THREE.Color(1, 1, 1) }), office: officeGlass(this.lit),
    };
    for (const k of ['wall', 'roof', 'door']) M[k].side = THREE.DoubleSide;
    M.wall.userData.bake = { kind: 0, albedo: [0.40, 0.42, 0.42] }; M.floor.userData.bake = { kind: 0, albedo: [0.185, 0.18, 0.17] };       // as painted and worn, not the bare colour
    const set = this.building = new THREE.Group(); scene.add(set);
    this.exhibit = false;
    // A studio sweep, rendered behind the bare Nene only. Its lighting still
    // uses the hangar probe so the brushed alloy has things to reflect.
    const backdrop = this.sweep = new THREE.Mesh(new THREE.PlaneGeometry(2,2),
      new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 f; void main(){ f=uv; gl_Position=vec4(position.xy,.99999,1.); }',
        fragmentShader: `varying vec2 f;
        void main() {
          vec2 q=f-vec2(.53,.62);
          float falloff=exp(-4.0*dot(q,q));
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          vec3 col=mix(vec3(.0013,.0032,.0053),vec3(.056,.083,.111),falloff);
          col+=vec3(.008,.012,.016)*exp(-25.*pow(f.y-.38,2.));
          gl_FragColor=vec4(col+grain*.00066,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`, depthWrite:false,depthTest:false }));
    backdrop.renderOrder=-5000; backdrop.frustumCulled=false; backdrop.visible=false; scene.add(backdrop);
    const B = new Bag();
    // floor inside, apron outside
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, ZB - ZF).rotateX(-Math.PI / 2).translate(0, 0, (ZB + ZF) / 2), M.floor); fl.receiveShadow = true; set.add(fl); this.reflection = new FloorReflection(renderer,fl,tier);
    const ap = new THREE.Mesh(new THREE.PlaneGeometry(900, 700).rotateX(-Math.PI / 2).translate(0, -0.02, ZF - 350), M.apron); ap.receiveShadow = true; set.add(ap); this.apron=ap;
    // shell: side walls, back wall, the front wall round the door opening, roof. Thick enough to stop the sun.
    B.box(M.wall, 0.3, H, ZB - ZF, -W / 2 - 0.15, H / 2, (ZB + ZF) / 2).box(M.wall, 0.3, H, ZB - ZF, W / 2 + 0.15, H / 2, (ZB + ZF) / 2);
    B.box(M.wall, W + 0.6, H, 0.3, 0, H / 2, ZB + 0.15);
    const side = (W - DOOR_W) / 2;
    B.box(M.wall, side + 0.3, H, 0.3, -(DOOR_W / 2 + side / 2 + 0.15), H / 2, ZF - 0.15).box(M.wall, side + 0.3, H, 0.3, DOOR_W / 2 + side / 2 + 0.15, H / 2, ZF - 0.15);
    B.box(M.wall, DOOR_W, H - DOOR_H, 0.3, 0, DOOR_H + (H - DOOR_H) / 2, ZF - 0.15);
    B.box(M.roof, W + 0.6, 0.25, ZB - ZF + 0.6, 0, H + 0.12, (ZB + ZF) / 2);
    B.box(M.concrete, 0.5, 1.1, ZB - ZF, -W / 2 + 0.25, 0.55, (ZB + ZF) / 2).box(M.concrete, 0.5, 1.1, ZB - ZF, W / 2 - 0.25, 0.55, (ZB + ZF) / 2).box(M.concrete, W, 1.1, 0.5, 0, 0.55, ZB - 0.25);
    // frames every 6 m: columns, a truss across (top and bottom chords, posts, diagonals), purlins along
    for (let z = ZF + 2; z <= ZB - 1; z += 6) {
      for (const sx of [-1, 1]) { B.box(M.steel, 0.42, H - 1.4, 0.03, sx * (W / 2 - 0.5), (H - 1.4) / 2, z); B.box(M.steel, 0.6, 0.06, 0.5, sx * (W / 2 - 0.5), 0.03, z); }
      B.box(M.steel, W - 0.6, 0.22, 0.26, 0, H - 0.25, z).box(M.steel, W - 0.6, 0.2, 0.24, 0, H - 2.0, z);
      for (let x = -W / 2 + 1.5, i = 0; x <= W / 2 - 1.4; x += 3, i++) {
        B.box(M.steel, 0.1, 1.6, 0.1, x, H - 1.12, z);
        if (x + 3 <= W / 2 - 1.4) B.add(M.steel, new THREE.BoxGeometry(3.42, 0.09, 0.09), x + 1.5, H - 1.12, z, 0, 0, (i % 2 ? 1 : -1) * 0.49);
      }
    }
    for (let x = -W / 2 + 3; x <= W / 2 - 3; x += 4) B.box(M.steel, 0.12, 0.16, ZB - ZF - 1, x, H - 0.06, (ZB + ZF) / 2);
    // door track and lintel beam
    B.box(M.steel, W, 0.4, 0.9, 0, DOOR_H + 0.25, ZF + 0.3).box(M.steel, W, 0.05, 0.12, 0, 0.025, ZF + 0.22).box(M.steel, W, 0.05, 0.12, 0, 0.025, ZF + 0.52);
    // roof lights between the trusses and a band of windows high in each side wall, in steel frames
    for (let z = ZF + 5; z <= ZB - 4; z += 6) for (const x of [-31.5, -22.5, -13.5, -4.5, 4.5, 13.5, 22.5, 31.5]) {
      const w = BEAM.sheet.x * 2;
      B.add(M.pane, new THREE.PlaneGeometry(w, 4.2), x, H - 0.02, z, 0, Math.PI / 2);
      B.box(M.steel, w + 0.12, 0.05, 0.06, x, H - 0.03, z - 2.1).box(M.steel, w + 0.12, 0.05, 0.06, x, H - 0.03, z + 2.1).box(M.steel, 0.06, 0.05, 4.2, x - w / 2 - 0.03, H - 0.03, z).box(M.steel, 0.06, 0.05, 4.2, x + w / 2 + 0.03, H - 0.03, z);
    }
    for (const sx of [-1, 1]) for (let z = ZF + 5; z <= ZB - 4; z += 6) {
      B.add(M.pane, new THREE.PlaneGeometry(4.6, 3.6), sx * (W / 2 - 0.02), 12.25, z, -sx * Math.PI / 2);
      for (const dz of [-2.3, -1.93, -0.965, 0, 0.965, 1.93, 2.3]) B.box(M.steel, 0.09, 3.68, 0.075, sx * (W / 2 - 0.05), 12.25, z + dz);
      for (const y of [10.42, 11.65, 12.85, 14.08]) B.box(M.steel, 0.07, 0.07, 4.66, sx * (W / 2 - 0.05), y, z);
    }
    // services on the walls: two runs of conduit, drops to distribution boards, hose reels by the doors, cable tray under the trusses
    for (const sx of [-1, 1]) {
      const xw = sx * (W / 2 - 0.07);
      B.box(M.grey, 0.045, 0.045, ZB - ZF - 2, xw, 3.3, (ZB + ZF) / 2).box(M.grey, 0.045, 0.045, ZB - ZF - 2, xw, 3.42, (ZB + ZF) / 2);
      B.box(M.grey, 0.5, 0.06, ZB - ZF - 3, sx * (W / 2 - 1.6), H - 2.25, (ZB + ZF) / 2);                // (its shadow lies across the window patches)
    }
    this.airfield=airfield(set,new Bag(),M);
    const strips = fitOut(B,M,W,H,ZF,ZB,std);
    B.into(set);
    // Ground equipment (props.js): the power unit and the tow bar stand where the title's camera finds them, so they
    // are built to be looked at closely; the rest lines the back wall.
    const P = this.props = propMaterials(std), K = new Kit(tier.jetShadow < 2048);
    powerCart(K.at(34.62, 3.5, -0.55), P);
    towBar(K.at(35.12, -4.8, 1.3 + PI), P);
    chocks(K.at(34.8, -6.8, .85), P); chocks(K.at(W / 2 - 1.5, 16.5, 1.2), P, 0.2);
    cabinet(K.at(-15.0, 13.2, PI / 2 + 0.3), P, P.red);
    cabinet(K.at(-16.4, 15.6, PI / 2 - 0.2), P, P.green, { w: 0.74, rows: [0.06, 0.06, 0.075, 0.10, 0.10, 0.15, 0.20] });
    for (const sx of [-1, 1]) extinguisher(K.at(sx * (W / 2 - 0.71), -10, -sx * PI / 2), P);
    bottleTrolley(K.at(-18.3, 19.9, PI - 0.35), P);
    wheelRack(K.at(-12.2, 20.6, 0.04), P);
    pallet(K.at(-1.6, 20.0, 0.07), P, M.wood, M.card);
    jack(K.at(2.6, 20.4, 0.3), P); jack(K.at(4.1, 20.7, 1.4), P, 0.82);
    // the stores along the starboard wall: three bays of pallet racking, loaded
    racking(K.at(0, 0, 0), P, W / 2 - 1.15, -6, 3);
    // The shell's own detail. Rails along the walls between the columns; the back wall gets columns of its own with
    // wind bracing in the end bays, a way out with a lit sign over it, notices beside it, and the bay's name on a
    // painted board across the middle.
    K.at(0, 0, 0);
    const mid = (ZB + ZF) / 2, zw = ZB - 0.006;
    for (const y of [2.5, 4.7, 6.9]) for (const sx of [-1, 1]) K.box(M.steel, 0.10, 0.16, ZB - ZF - 0.4, sx * (W / 2 - 0.05), y, mid, 0.012);
    for (const y of [2.5, 4.7, 6.9, 9.1, 11.2]) K.box(M.steel, W - 0.4, 0.16, 0.10, 0, y, ZB - 0.05, 0.012);
    for (const x of [-15, -9, -3, 3, 9, 15]) K.box(M.steel, 0.34, H - 0.5, 0.40, x, (H - 0.5) / 2, ZB - 0.2, 0.014).box(M.steel, 0.5, 0.05, 0.56, x, 1.125, ZB - 0.26, 0.01);
    for (const x0 of [-15, 9]) {
      K.rod(M.steel, [x0 + 0.17, 1.3, ZB - 0.13], [x0 + 5.83, 6.8, ZB - 0.13], 0.022, 8).rod(M.steel, [x0 + 5.83, 1.3, ZB - 0.17], [x0 + 0.17, 6.8, ZB - 0.17], 0.022, 8);
      K.box(M.steel, 0.34, 0.34, 0.03, x0 + 3, 4.05, ZB - 0.15, 0.008, 0, 0, 0.78);
    }
    // the way out: a frame through the plinth, a painted steel door with a kick plate, a push bar and a wired pane
    const dx = -6;
    K.box(M.steel, 1.34, 2.30, 0.60, dx, 1.15, ZB - 0.30, 0.012).box(M.dark, 1.10, 2.14, 0.04, dx, 1.07, ZB - 0.605, 0.004);
    K.box(P.blue, 1.02, 2.06, 0.05, dx, 1.05, ZB - 0.615, 0.008).box(P.zinc, 1.02, 0.26, 0.012, dx, 0.16, ZB - 0.645, 0.004);
    K.rod(P.zinc, [dx - 0.42, 1.04, ZB - 0.69], [dx + 0.42, 1.04, ZB - 0.69], 0.014, 10);
    for (const sx of [-1, 1]) K.box(P.zinc, 0.05, 0.07, 0.06, dx + sx * 0.44, 1.04, ZB - 0.665, 0.008);
    K.box(M.dark, 0.26, 0.66, 0.014, dx + 0.26, 1.62, ZB - 0.643, 0.004).put(M.pane, new THREE.PlaneGeometry(0.20, 0.60), dx + 0.26, 1.62, ZB - 0.652, 0, PI);
    K.box(P.zinc, 0.34, 0.05, 0.06, dx - 0.3, 2.04, ZB - 0.66, 0.006).rod(P.zinc, [dx - 0.16, 2.04, ZB - 0.67], [dx + 0.18, 2.10, ZB - 0.63], 0.008, 6);
    K.box(M.dark, 0.72, 0.34, 0.10, dx, 2.56, ZB - 0.36 - 0.29, 0.01).plate(P.exit, 0.64, 0.277, P.art.uv.exit, dx, 2.56, ZB - 0.703, 0, PI);
    K.box(M.concrete, 1.5, 0.05, 0.5, dx, 0.025, ZB - 0.85, 0.008);
    // notices on the wall beside it, each on a backing sheet
    [[dx - 2.2, 'fod'], [dx - 1.55, 'ears'], [dx + 1.6, 'smoke']].forEach(([x, k]) => { K.box(M.grey, 0.56, 0.74, 0.012, x, 1.86, zw - 0.006, 0.004).plate(P.decal, 0.52, 0.693, P.art.uv[k], x, 1.86, zw - 0.0135, 0, PI); });
    // the bay's name
    K.box(M.steel, 12.3, 1.86, 0.05, 0, 5.8, ZB - 0.43, 0.01).plate(P.decal, 12.0, 1.6875, P.art.uv.bay, 0, 5.8, ZB - 0.457, 0, PI);
    // lamps, the bench, drums, the work platform, and what hangs on the walls (shop.js)
    Object.assign(P, { shade: std('shade', 0xa9adae, 0.42, 0.55), bench: M.wood, frame2: M.steel, pegs: M.grey, tool: std('tool', 0xa3a7aa, 0.3, 0.9), rag: std('rag', 0x5b6b7c, 0.95), tread: std('tread', 0x9a9d9e, 0.45, 0.6), enclosure: std('enc', 0xb0b4b2, 0.5),
      pipe: std('pipe', 0x8e231a, 0.45), cork: std('cork', 0x8a6a46, 0.95), paper: std('paper', 0xd8d6cc, 0.8), ink: std('ink', 0x2a2c30, 0.8), cone: std('cone', 0xc6450c, 0.6), band: std('band', 0xc9ccca, 0.35) });
    P.shade.side = P.cone.side = P.band.side = THREE.DoubleSide;
    for (const z of ROWS) for (let x = -30; x <= 30; x += 7.5) highBay(K, P, x, MOUTH, z, H - 0.1);
    workbench(K.at(-W / 2 + 1.28, 6, PI / 2), P);
    K.at(0, 0, 0); drum(K, P, W / 2 - 1.4, 12, P.black); drum(K, P, W / 2 - 1.5, 13.1, P.blue); drum(K, P, W / 2 - 2.35, 12.45, P.yellow); drum(K, P, -18.44, 9.4, P.blue, 0.13);
    K.box(M.steel, 0.66, 0.035, 0.66, -18.44, 0.112, 9.4, 0.008); for (const a of [-0.27, 0.27]) for (const b of [-0.27, 0.27]) K.wheel(P, 0.045, 0.03, -18.44 + a, 0.046, 9.4 + b);
    platform(K.at(34.4, 8.6, 0.35), P);
    for (const sx of [-1, 1]) { for (const z of [-15.5, -3.5, 8.5]) { board(K.at(sx * W / 2, z + 0.6, -sx * PI / 2), P); if (sx < 0 || z < -10) notices(K.at(sx * W / 2, z + 2.0, -sx * PI / 2), P); } hoseReel(K.at(sx * W / 2, -20.5, -sx * PI / 2), P); }
    K.at(0, 0, 0); for (let i = 0; i < 5; i++) cone(K, P, -23.2 + (i % 2) * 0.05, -19 + i * 1.2, i * 0.7);
    K.into(set);
    // door leaves: two each side, on two tracks, sliding out past the wall
    this.leaves = [];
    const lw = DOOR_W / 4;
    for (const [sx, k, track] of [[-1, 0, 0], [-1, 1, 1], [1, 0, 0], [1, 1, 1]]) {
      const g = new THREE.Group(), lb = new Bag();
      lb.box(M.door, lw + 0.12, DOOR_H + 0.1, 0.16, 0, DOOR_H / 2, 0);
      lb.box(M.steel, lw + 0.16, 0.22, 0.24, 0, 0.11, 0).box(M.steel, lw + 0.16, 0.22, 0.24, 0, DOOR_H - 0.05, 0).box(M.steel, 0.2, DOOR_H, 0.24, -lw / 2, DOOR_H / 2, 0).box(M.steel, 0.2, DOOR_H, 0.24, lw / 2, DOOR_H / 2, 0).box(M.steel, lw, 0.14, 0.22, 0, DOOR_H * 0.5, 0);
      for (let i = -2; i <= 2; i++) lb.box(M.pane, 0.86, 0.6, 0.2, i * 1.22, DOOR_H * 0.66, 0).box(M.steel, 0.96, 0.05, 0.22, i * 1.22, DOOR_H * 0.66 - 0.33, 0).box(M.steel, 0.96, 0.05, 0.22, i * 1.22, DOOR_H * 0.66 + 0.33, 0);
      for(let edge of [-1,1]){
        const post=edge*(lw*.5-.16);
        lb.box(M.steel,.32,DOOR_H,.09,post,DOOR_H*.5,.103);
        for(let j=0;j<16;j++)lb.add(j%2?M.yellow:M.dark,new THREE.BoxGeometry(.27,.149,.032),post,.26+.153*j,.168,0,0,.365*edge);
        for(let j=0;j<7;j++)lb.box(M.alu,.1,.038,.042,post,2.92+j, .169);
      }
      lb.box(M.yellow,lw-.54,.078,.04,0,.86,.129);
      lb.box(M.alu,lw-.68,.04,.05,0,2.65,.14);
      lb.into(g);
      const x0 = sx * (lw * 0.5 + k * lw), x1 = sx * (DOOR_W / 2 + lw * 0.5 + 0.2 + (1 - k) * 0.25);
      g.position.set(x0, 0, ZF + 0.22 + track * 0.3); set.add(g);
      this.leaves.push({ g, x0, x1 });
    }
    // the lamps' bright faces, a material for each bank; the strip lights at the back go on with the first
    this.banks = ROWS.map((z, i) => {
      const mat = new THREE.MeshBasicMaterial({ color: 0x000000 }), faces = [];
      for (let x = -30; x <= 30; x += 7.5) faces.push(new THREE.CircleGeometry(LENS, 28).rotateX(PI / 2).translate(x, MOUTH + 0.02, z));
      set.add(new THREE.Mesh(mergeGeometries(faces, false), mat));
      return { mat, on: 0 };
    });
    // the same lamps as the light was worked out with (tools/bake_hall.mjs reads this)
    this.emitters = ROWS.flatMap((z, set_) => Array.from({ length: 9 }, (_, i) => ({ set: set_, p: [-30 + i * 7.5, MOUTH + 0.01, z], u: [LENS, 0, 0], v: [0, 0, LENS], L: LAMP })));
    for (const s of strips.list) this.emitters.push({ set: 0, p: s.p, u: s.u, v: s.v, L: -STRIP });
    this.strips = strips.mat;
    // sky through the doors, the sun, and a little light bounced around inside
    this.sky = fieldSky(); scene.add(this.sky);
    const sun = this.sun = new THREE.DirectionalLight(0xfff0dd, 10);
    this.sunDir = new THREE.Vector3(0.012, -0.235, 0.972).normalize();        // the way the light travels: in through the doors, 13.5 degrees above the floor
    this.beamDir = new THREE.Vector3(...BEAM.dir);
    sun.target.position.set(0, 2, -2); sun.position.copy(sun.target.position).addScaledVector(this.sunDir, -120);
    sun.castShadow = true; const sz = tier.jetShadow >= 2048 ? 4096 : 2048; sun.shadow.mapSize.set(sz, sz);
    Object.assign(sun.shadow.camera, { left: -37, right: 37, top: 24, bottom: -17, near: 40, far: 193 }); sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.needsUpdate = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.2;
    scene.add(sun, sun.target);
    // the shell, its steelwork and its panes stop the sun at the doors; the morning sun's way past them is worked out in roomlight.js
    this.shell = []; set.traverse((o) => { if (o.isMesh && o.castShadow && [M.wall, M.roof, M.steel, M.pane].includes(o.material)) this.shell.push(o); });
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 3000);
    this.camera.layers.enable(1);                    // the canopy glass is on the aircraft's own layer
    // An empty reflection to begin with: a material is built once, with one, instead of first without and then again.
    this.probe = tier.jetShadow >= 2048 && tier.pixels > 4e6 ? 512 : 256;
    this.pmrem = new THREE.PMREMGenerator(renderer); this.env = this.pmrem.fromScene(new THREE.Scene(), 0, 0.2, 10, { size: this.probe }); this.envKey = ''; scene.environment = this.env.texture;
    this.open = 0; this.lamps = 0; this.setDoor(0);
  }

  // the share each lamp bank and the day have in the light at the title (the aircraft's own shadows were worked out for it)
  titleMix() { return [LOW, LOW, LOW, LOW, DAY]; }

  // How far the lens is open: for the inside by lamplight, and less on a morning with sun in the hall. (The film stops it down when the doors open.)
  get exposure() { return this.beam ? 3.7 : 7.2; }

  // the hall as the title shows it: doors shut, the day well up, sun at the windows, the lamps still on but outshone
  morning() { this.setBeam(1); this.day = DAY; this.setDoor(0); this.setLamps(4, LOW); }

  // k: the morning sun at the windows, 0 or 1. It is the same light as the one at the doors, set up for the other way in.
  setBeam(k) {
    if (k === this.beam) return; this.beam = k;
    const s = this.sun, c = s.shadow.camera; s.position.copy(s.target.position).addScaledVector(k ? this.beamDir : this.sunDir, -120); s.color.setHex(k ? 0xffd3a1 : 0xfff0dd);
    Object.assign(c, k ? { left: -39, right: 39, top: 26, bottom: -26, near: 60, far: 185 } : { left: -37, right: 37, top: 24, bottom: -17, near: 40, far: 193 }); c.updateProjectionMatrix();
    this.paneTint.value.setRGB(...(k ? MORNING : [1, 1, 1])); for (const o of this.shell) o.castShadow = !k; s.shadow.needsUpdate = true;
  }

  showEngine(flag) {
    if (flag === this.exhibit) return;
    this.exhibit = flag; this.sweep.visible = flag;
    this.building.visible = this.sky.visible = !flag;
    this.sun.color.setHex(flag ? 0xe3efff : 0xfff0dd);
    this.setLamps(this.lamps);
  }

  // where the aircraft stand now: each brings its own shade on the floor and under its wings along
  track(planes) {
    let key = this.light.key + this.gap + this.env.texture.uuid;                // everything that changes the picture besides the camera (lens.js)
    let turned = false; for (const id in planes) { const r = planes[id].jet.root, p = r.position, on = r.visible && !!r.parent; turned = this.light.stand(id, p.x, p.z, on && !this.exhibit) || turned; key += `|${p.x},${p.y},${p.z},${r.rotation.x},${on},${planes[id].jet.active?.lod}`; }       // (no parent: it has come, but its shaders are still being built)
    if (turned) { this.relight(); key = key.replace(/^[^|]*/, this.light.key + this.gap + this.env.texture.uuid); }
    if (this.beam && key !== this.stageKey) this.sun.shadow.needsUpdate = this.renderer.shadowMap.needsUpdate = true;       // what stands in the sun has changed
    this.stageKey = key;
  }

  // n: how many banks are on (may be fractional while one warms up), low: how far they are turned up
  setLamps(n, low = 1) {
    this.lamps = n;
    this.banks.forEach((b, i) => {
      const k = THREE.MathUtils.clamp(n - i, 0, 1); b.on = k * k * (3 - 2 * k) * low;
      b.mat.color.setRGB(WARM[0], WARM[1], WARM[2]).multiplyScalar(LAMP * b.on);
    });
    this.strips.color.setRGB(1, 0.93, 0.82).multiplyScalar(STRIP * this.banks[0].on); this.lit.value = this.banks[0].on;
    this.relight();
  }

  // how light it is outside the windows: 1 is a bright morning
  setDay(k) { if (k !== this.day) { this.day = k; this.relight(); } }

  // 0 shut .. 1 fully open
  setDoor(k) {
    this.open = k;
    this.airfield.field.visible = k > .001;
    this.airfield.beacon.material.color.setRGB(4.3+17.*Math.pow(Math.max(0,Math.cos(performance.now()*.0046)),18),.24,.04);
    const e = this.gap = k * k * (3 - 2 * k);
    for (const l of this.leaves) l.g.position.x = l.x0 + (l.x1 - l.x0) * e;
    this.setLamps(this.lamps ?? 0, this.beam ? LOW : 1);
  }

  relight() {
    const wide = 34.45 * (this.gap || 0) / 17, sat = THREE.MathUtils.clamp;            // half the opening, in halves of a door
    this.dayGlow.value = this.day;
    // with the doors shut no sun comes in, and its shadow map need not be drawn again
    this.sun.intensity = this.exhibit ? 1.84 : this.gap > 0 ? 10 : this.beam ? SUN : 0;
    this.sun.shadow.autoUpdate = this.exhibit || this.gap > 0;
    this.light.mix([...this.banks.map((b) => b.on), this.day, sat(wide, 0, 1), sat(wide - 1, 0, 1), this.beam && !this.exhibit ? SUN : 0], this.exhibit, this.exposure);
  }

  // reflections: the room as it is lit right now, without the aircraft in it
  refreshEnv(jetRoot, force = false) {
    const key = Math.round((this.lamps || 0) * 4) + '|' + Math.round(this.open * 24) + '|' + Math.round(Math.log2(this.day + 0.05) * 4) + '|' + this.light.key.length + '|' + this.beam;
    if (this.exhibit && this.envKey) return this.env.texture;
    if (!force && key === this.envKey) return this.env.texture;
    this.envKey = key;
    const vis = jetRoot?.visible, shine = this.reflection.U.hgReflect.value; if (jetRoot) jetRoot.visible = false; this.reflection.U.hgReflect.value = 0;
    const rt = this.pmrem.fromScene(this.scene, 0.006, 0.2, 2500, { size: this.open > 0 || this.lamps % 1 || !this.beam && this.day !== 1 ? 256 : this.probe, position: new THREE.Vector3(0, 1.5, -1) });
    if (jetRoot) jetRoot.visible = vis; this.reflection.U.hgReflect.value = shine;
    this.env.dispose(); this.env = rt; this.scene.environment = rt.texture;
    return rt.texture;
  }

  dispose() { this.reflection.tex.dispose(); this.light.dispose(); this.env.dispose(); this.pmrem.dispose(); this.scene.traverse((o) => { o.geometry?.dispose?.(); }); }
}
