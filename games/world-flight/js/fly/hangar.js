// hangar.js — where the film starts: a steel hangar with the aircraft on the centre line, nose to the doors.
// Nothing here is painted on. The lamps are four banks that switch on one after another; the daylight is one
// low sun outside that the walls and the sliding doors really block, so the stripe of light that crosses the
// floor and climbs the nose when the doors part is cast by the doors themselves.
// Local frame: metres, y up, the aircraft's centre of gravity above the origin, nose towards -z (the doors).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, makeSky, ATMO } from '../atmo.js';
import { Kit, propMaterials, powerCart, towBar, chocks, cabinet, extinguisher, bottleTrolley, wheelRack, pallet, jack } from './props.js';

const W = 42, ZF = -24, ZB = 22, H = 12.4, DOOR_W = 27, DOOR_H = 9.2;        // inside width, front and back walls, eaves, door opening
const ROWS = [14, 5, -4, -13];                                                 // lamp banks, back to front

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

const std = (key, color, rough, metal = 0, parts = {}) => patch(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }), 'hg-' + (Object.keys(parts).length ? key : 'plain'), parts);

// ribbed steel sheet: the ribs run up the walls and along the roof
const RIBS = {
  normal: /* glsl */`
    float hgU = abs( vWn.x ) > 0.6 ? vWp.z : vWp.x;
    float hgS = sin( hgU * 31.4 );
    vec3 hgT = abs( vWn.x ) > 0.6 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
    normal = normalize( normal + ( viewMatrix * vec4( hgT * hgS * 0.55, 0.0 ) ).xyz );`,
  color: /* glsl */`
    diffuseColor.rgb *= 0.86 + 0.14 * apNoise( vWp.xz * 0.9 + vWp.y * 1.3 ) - 0.10 * smoothstep( 0.6, 1.0, sin( ( abs( vWn.x ) > 0.6 ? vWp.z : vWp.x ) * 31.4 + 1.57 ) );
    diffuseColor.rgb *= 0.80 + 0.20 * smoothstep( 0.0, 2.5, vWp.y );`,
};
// power-floated concrete: bays cast one at a time, a worn sealer that is glossier in some places than others,
// a yellow lead-out line and the dark of years of tyres along it
const FLOOR = {
  color: /* glsl */`
    vec2 fq = vWp.xz;
    vec2 fb = abs( fract( fq / 6.0 ) - 0.5 ) * 6.0;
    float fJoint = 1.0 - smoothstep( 0.012, 0.03, 3.0 - max( fb.x, fb.y ) );
    float fBay = apHash( floor( fq / 6.0 ) );
    float fStain = apFbm( fq * 0.33 + 9.0 );
    vec3 fCol = vec3( 0.30, 0.295, 0.285 ) * ( 0.88 + 0.12 * fBay ) * ( 0.86 + 0.24 * fStain ) * ( 0.94 + 0.12 * apNoise( fq * 14.0 ) );
    float fTyre = exp( - pow( ( abs( fq.x ) - 1.0 ) / 0.45, 2.0 ) ) * ( 0.25 + 0.75 * apFbm( fq * vec2( 3.0, 0.4 ) ) );
    fCol *= 1.0 - 0.34 * fTyre;
    float fLine = ( 1.0 - smoothstep( 0.065, 0.08, abs( fq.x ) ) ) * ( 0.55 + 0.45 * step( 0.38, apFbm( fq * 2.2 ) ) );
    fCol = mix( fCol, vec3( 0.62, 0.47, 0.06 ), fLine * 0.85 );
    // paint, worn where it is walked and driven on: the parking box round the aircraft, a hatched keep-clear strip
    // inside the doors, a green walkway down the port wall with white edges
    float fWear = 0.45 + 0.55 * step( 0.36, apFbm( fq * 1.7 + 4.0 ) );
    vec2 fP = abs( fq - vec2( 0.0, -0.4 ) ) - vec2( 4.9, 5.4 );
    float fBox = 1.0 - smoothstep( 0.05, 0.065, abs( max( fP.x, fP.y ) ) );
    fCol = mix( fCol, vec3( 0.62, 0.47, 0.06 ), fBox * 0.8 * fWear );
    float fKeep = step( -23.3, fq.y ) * step( fq.y, -21.9 ) * step( abs( fq.x ), 13.4 );
    float fHatch = step( 0.5, fract( ( fq.x + fq.y ) * 0.55 ) );
    fCol = mix( fCol, mix( vec3( 0.62, 0.47, 0.06 ), vec3( 0.05 ), fHatch ), fKeep * 0.75 * fWear );
    float fWalk = step( -19.6, fq.x ) * step( fq.x, -18.0 ) * step( -20.5, fq.y ) * step( fq.y, 20.0 );
    fCol = mix( fCol, vec3( 0.10, 0.22, 0.13 ), fWalk * 0.8 * ( 0.6 + 0.4 * fWear ) );
    fCol = mix( fCol, vec3( 0.62, 0.62, 0.58 ), fWalk * ( 1.0 - step( 0.06, min( abs( fq.x + 19.6 ), abs( fq.x + 18.0 ) ) ) ) * fWear );
    fCol *= 1.0 - 0.55 * fJoint;
    diffuseColor.rgb = fCol;`,
  rough: /* glsl */`
    roughnessFactor = clamp( 0.34 + 0.30 * smoothstep( 0.35, 0.7, fStain ) + 0.25 * fTyre + 0.4 * fJoint + 0.08 * apNoise( fq * 5.0 ) + 0.2 * max( fWalk, fKeep ), 0.2, 0.95 );`,
};
// cast concrete along the foot of the walls: a joint every three metres, mottled, dirty at the floor, streaked from the top
const CONC = {
  color: /* glsl */`
    float cU = abs( vWn.x ) > 0.5 ? vWp.z : vWp.x;
    float cJ = 1.0 - smoothstep( 0.008, 0.022, abs( fract( cU / 3.0 + 0.5 ) - 0.5 ) * 3.0 );
    diffuseColor.rgb *= ( 0.80 + 0.28 * apFbm( vec2( cU, vWp.y ) * 0.9 ) ) * ( 0.94 + 0.12 * apNoise( vec2( cU, vWp.y ) * 17.0 ) );
    diffuseColor.rgb *= 1.0 - 0.32 * ( 1.0 - smoothstep( 0.0, 0.30, vWp.y ) );
    diffuseColor.rgb *= 1.0 - 0.20 * smoothstep( 0.50, 0.85, apFbm( vec2( cU * 2.4, vWp.y * 0.3 ) ) ) * smoothstep( 0.15, 1.1, vWp.y );
    diffuseColor.rgb *= 1.0 - 0.5 * cJ * step( abs( vWn.y ), 0.5 );`,
};
const APRON = {
  color: /* glsl */`
    vec2 aq = vWp.xz; vec2 ab = abs( fract( aq / 7.5 ) - 0.5 ) * 7.5;
    float aJoint = 1.0 - smoothstep( 0.02, 0.06, 3.75 - max( ab.x, ab.y ) );
    diffuseColor.rgb = vec3( 0.47, 0.46, 0.44 ) * ( 0.85 + 0.2 * apFbm( aq * 0.21 ) ) * ( 0.94 + 0.12 * apNoise( aq * 9.0 ) ) * ( 1.0 - 0.5 * aJoint );
    diffuseColor.rgb *= 1.0 - 0.22 * exp( - pow( ( abs( aq.x ) - 1.0 ) / 0.5, 2.0 ) ) * apFbm( aq * vec2( 3.0, 0.3 ) );
    float aLine = 1.0 - smoothstep( 0.07, 0.09, abs( aq.x ) );
    aLine = max( aLine, ( 1.0 - smoothstep( 0.07, 0.09, abs( aq.y + 62.0 ) ) ) * step( abs( aq.x ), 140.0 ) );                 // the taxi lane it joins
    aLine = max( aLine, ( 1.0 - smoothstep( 0.10, 0.12, abs( abs( aq.x ) - 22.0 ) ) ) * step( -44.0, aq.y ) * step( 0.5, fract( aq.y / 3.0 ) ) );   // stand limits, broken
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.66, 0.50, 0.07 ), aLine * 0.8 );`,
};

export class Hangar {
  constructor(renderer, tier) {
    this.renderer = renderer;
    const scene = this.scene = new THREE.Scene();
    this.exposure = 2.2;                  // set for the lamp-lit inside; the film stops the lens down when the doors open
    const M = {
      wall: std('ribs', 0x596169, 0.62, 0.35, RIBS), roof: std('ribs', 0x3d4349, 0.7, 0.3, RIBS),
      steel: std('steel', 0x2b3035, 0.55, 0.6), concrete: std('conc', 0x6d6b66, 0.9, 0, CONC), floor: std('floor', 0x4d4c49, 0.4, 0, FLOOR), apron: std('apron', 0x77756f, 0.92, 0, APRON),
      door: std('ribs', 0x4a535b, 0.55, 0.45, RIBS), red: std('red', 0x7c1410, 0.45, 0.1), yellow: std('yel', 0xa47a0c, 0.5), dark: std('dark', 0x101214, 0.6, 0.2),
      wood: std('wood', 0x5a4128, 0.75), alu: std('alu', 0x9a9d9f, 0.4, 0.9), rubber: std('rub', 0x0c0c0d, 0.85), far: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.52, 0.60, 0.70) }),
      far2: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.69, 0.78) }), trees: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.30, 0.40, 0.42) }),
      grey: std('grey', 0x7d8387, 0.5, 0.3), card: std('card', 0x8a6f4c, 0.85), orange: std('orange', 0xb8480c, 0.55), green: std('green', 0x24402c, 0.5, 0.2), cream: std('cream', 0xb9b39d, 0.6),
      // daylight seen through the roof lights, the wall windows and the panes in the doors: before sunrise outside, so dim and blue
      pane: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.055, 0.085, 0.14) }),
    };
    for (const k of ['wall', 'roof', 'door']) M[k].side = THREE.DoubleSide;
    const set = new THREE.Group(); scene.add(set);
    const B = new Bag();
    // floor inside, apron outside
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, ZB - ZF).rotateX(-Math.PI / 2).translate(0, 0, (ZB + ZF) / 2), M.floor); fl.receiveShadow = true; set.add(fl);
    const ap = new THREE.Mesh(new THREE.PlaneGeometry(900, 700).rotateX(-Math.PI / 2).translate(0, -0.02, ZF - 350), M.apron); ap.receiveShadow = true; set.add(ap);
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
      for (const sx of [-1, 1]) { B.box(M.steel, 0.42, H - 1.4, 0.34, sx * (W / 2 - 0.5), (H - 1.4) / 2, z); B.box(M.steel, 0.6, 0.06, 0.5, sx * (W / 2 - 0.5), 0.03, z); }
      B.box(M.steel, W - 0.6, 0.22, 0.26, 0, H - 0.25, z).box(M.steel, W - 0.6, 0.2, 0.24, 0, H - 2.0, z);
      for (let x = -W / 2 + 1.5, i = 0; x <= W / 2 - 1.4; x += 3, i++) {
        B.box(M.steel, 0.1, 1.6, 0.1, x, H - 1.12, z);
        if (x + 3 <= W / 2 - 1.4) B.add(M.steel, new THREE.BoxGeometry(3.42, 0.09, 0.09), x + 1.5, H - 1.12, z, 0, 0, (i % 2 ? 1 : -1) * 0.49);
      }
    }
    for (let x = -W / 2 + 3; x <= W / 2 - 3; x += 4) B.box(M.steel, 0.12, 0.16, ZB - ZF - 1, x, H - 0.06, (ZB + ZF) / 2);
    // door track and lintel beam
    B.box(M.steel, DOOR_W + 16, 0.4, 0.9, 0, DOOR_H + 0.25, ZF + 0.3).box(M.steel, W, 0.05, 0.12, 0, 0.025, ZF + 0.22).box(M.steel, W, 0.05, 0.12, 0, 0.025, ZF + 0.52);
    // lamp housings (the bright faces are separate, one material per bank)
    for (const z of ROWS) for (let x = -15; x <= 15; x += 7.5) { B.cyl(M.dark, 0.36, 0.34, x, H - 2.4, z).cyl(M.steel, 0.03, 0.6, x, H - 1.95, z, 0, 0, 8); B.cyl(M.alu, 0.40, 0.05, x, H - 2.58, z); }
    // things a hangar has: bench with a vice, tool chest on castors, drums, steps, a tow bar, extinguishers
    B.box(M.wood, 5.2, 0.08, 0.9, -W / 2 + 1.2, 0.92, 6, Math.PI / 2).box(M.steel, 0.08, 0.9, 0.08, -W / 2 + 0.9, 0.45, 3.6).box(M.steel, 0.08, 0.9, 0.08, -W / 2 + 0.9, 0.45, 8.4)
      .box(M.steel, 0.08, 0.9, 0.08, -W / 2 + 1.55, 0.45, 3.6).box(M.steel, 0.08, 0.9, 0.08, -W / 2 + 1.55, 0.45, 8.4).box(M.steel, 0.22, 0.2, 0.3, -W / 2 + 1.2, 1.06, 4.4);
    for (const [x, z] of [[W / 2 - 1.4, 12], [W / 2 - 1.5, 13.1], [W / 2 - 2.4, 12.4]]) B.cyl(x > W / 2 - 2 ? M.dark : M.yellow, 0.29, 0.88, x, 0.44, z);
    B.box(M.alu, 0.05, 2.3, 0.07, 12, 1.1, 7.6).box(M.alu, 0.05, 2.3, 0.07, 12.6, 1.1, 7.6).box(M.alu, 0.05, 2.3, 0.07, 12, 1.1, 8.7).box(M.alu, 0.05, 2.3, 0.07, 12.6, 1.1, 8.7).box(M.alu, 0.7, 0.04, 0.5, 12.3, 2.26, 8.15);
    for (let i = 1; i <= 6; i++) B.box(M.alu, 0.56, 0.03, 0.14, 12.3, i * 0.32, 7.62 + (6 - i) * 0.0);
    // roof lights between the trusses and a band of windows high in each side wall, in steel frames
    for (let z = ZF + 5; z <= ZB - 4; z += 6) for (const x of [-13.5, -4.5, 4.5, 13.5]) {
      B.add(M.pane, new THREE.PlaneGeometry(1.5, 4.2), x, H - 0.02, z, 0, Math.PI / 2);
      B.box(M.steel, 1.62, 0.05, 0.06, x, H - 0.03, z - 2.1).box(M.steel, 1.62, 0.05, 0.06, x, H - 0.03, z + 2.1).box(M.steel, 0.06, 0.05, 4.2, x - 0.78, H - 0.03, z).box(M.steel, 0.06, 0.05, 4.2, x + 0.78, H - 0.03, z);
    }
    for (const sx of [-1, 1]) for (let z = ZF + 5; z <= ZB - 4; z += 6) {
      B.add(M.pane, new THREE.PlaneGeometry(4.6, 1.5), sx * (W / 2 - 0.02), H - 3.4, z, -sx * Math.PI / 2);
      for (const dz of [-2.3, -0.77, 0.77, 2.3]) B.box(M.steel, 0.06, 1.56, 0.06, sx * (W / 2 - 0.04), H - 3.4, z + dz);
      B.box(M.steel, 0.06, 0.06, 4.66, sx * (W / 2 - 0.04), H - 2.65, z).box(M.steel, 0.06, 0.06, 4.66, sx * (W / 2 - 0.04), H - 4.15, z);
    }
    // services on the walls: two runs of conduit, drops to distribution boards, hose reels by the doors, cable tray under the trusses
    for (const sx of [-1, 1]) {
      const xw = sx * (W / 2 - 0.07);
      B.box(M.grey, 0.045, 0.045, ZB - ZF - 2, xw, 3.3, (ZB + ZF) / 2).box(M.grey, 0.045, 0.045, ZB - ZF - 2, xw, 3.42, (ZB + ZF) / 2);
      for (const z of [-15.5, -3.5, 8.5]) {
        B.box(M.grey, 0.16, 0.95, 0.72, sx * (W / 2 - 0.1), 1.75, z).box(M.dark, 0.17, 0.12, 0.3, sx * (W / 2 - 0.1), 1.95, z).box(M.grey, 0.045, 1.1, 0.045, xw, 2.76, z - 0.2).box(M.grey, 0.045, 1.1, 0.045, xw, 2.76, z + 0.2);
        B.box(M.cream, 0.03, 0.42, 0.62, sx * (W / 2 - 0.03), 2.75, z + 1.6);                            // notice board
      }
      B.cyl(M.red, 0.34, 0.14, sx * (W / 2 - 0.14), 1.35, -20.5, 0, Math.PI / 2, 22).cyl(M.dark, 0.1, 0.16, sx * (W / 2 - 0.14), 1.35, -20.5, 0, Math.PI / 2, 12).box(M.red, 0.05, 0.5, 0.42, sx * (W / 2 - 0.05), 2.05, -20.5);
      B.box(M.grey, 0.5, 0.06, ZB - ZF - 3, sx * (W / 2 - 1.6), H - 2.25, (ZB + ZF) / 2);
    }
    // racking down the starboard wall: three bays of uprights and shelves, loaded with crates and tins
    for (let b = 0; b < 3; b++) {
      const z0 = -6 + b * 2.9, x0 = W / 2 - 1.15;
      for (const dz of [0, 2.7]) for (const dx of [-0.4, 0.4]) B.box(M.steel, 0.06, 3.0, 0.06, x0 + dx, 1.5, z0 + dz);
      for (let k = 0; k < 4; k++) {
        B.box(M.steel, 0.9, 0.04, 2.76, x0, 0.25 + k * 0.85, z0 + 1.35);
        for (let i = 0; i < 4; i++) {
          const r = Math.abs(Math.sin((b * 17 + k * 7 + i * 3) * 12.9898) * 43758.5453) % 1, w = 0.38 + 0.22 * r, h = 0.26 + 0.34 * ((r * 7) % 1);
          if (r > 0.18) B.box(r > 0.72 ? M.grey : r > 0.5 ? M.green : M.card, 0.6, h, w, x0, 0.27 + k * 0.85 + h / 2, z0 + 0.35 + i * 0.66, (r - 0.5) * 0.12);
        }
      }
    }
    // an oil drum on a dolly, a row of cones
    B.cyl(M.dark, 0.29, 0.88, -13.2, 0.56, 9.4).box(M.steel, 0.7, 0.05, 0.7, -13.2, 0.1, 9.4);
    for (let i = 0; i < 5; i++) { B.add(M.orange, new THREE.ConeGeometry(0.13, 0.5, 14), -15.5, 0.27, -19 + i * 1.2); B.box(M.orange, 0.3, 0.03, 0.3, -15.5, 0.015, -19 + i * 1.2); }
    // outside: floodlight masts along the apron, a line of trees beyond the taxi lane
    for (const x of [-95, -35, 35, 95]) { B.cyl(M.steel, 0.22, 22, x, 11, -120, 0, 0, 10).box(M.steel, 3.2, 0.5, 0.5, x, 22.2, -120); }
    for (let i = 0, x = -700; x < 700; i++) { const w = 26 + 50 * (Math.abs(Math.sin(i * 7.31) * 9173.1) % 1), h = 7 + 6 * (Math.abs(Math.sin(i * 3.17) * 5113.7) % 1); B.box(M.trees, w, h, 12, x + w / 2, h / 2 - 1, -1050); x += w * 0.8; }
    for (let i = 0, x = -900; x < 900; i++) { const w = 60 + 120 * (Math.abs(Math.sin(i * 5.77) * 7919.3) % 1), h = 14 + 30 * (Math.abs(Math.sin(i * 9.13) * 3331.7) % 1); B.box(M.far2, w, h, 40, x + w / 2, h / 2, -1700); x += w + 30 + 160 * (Math.abs(Math.sin(i * 2.9) * 4421.3) % 1); }
    // far across the airfield: a low line of hangars and sheds, pale with distance
    for (let i = 0, x = -620; x < 620; i++) {
      const w = 40 + 70 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1), h = 9 + 13 * Math.abs(Math.sin(i * 78.233) * 12543.123 % 1);
      B.box(M.far, w, h, 40, x + w / 2, h / 2, -760 - 60 * Math.abs(Math.sin(i * 3.7)));
      x += w + 6 + 60 * Math.abs(Math.sin(i * 5.1) * 9871.3 % 1);
    }
    B.into(set);
    // Ground equipment (props.js): the power unit and the tow bar stand where the title's camera finds them, so they
    // are built to be looked at closely; the rest lines the back wall.
    const P = this.props = propMaterials(std), K = new Kit(), PI = Math.PI;
    powerCart(K.at(8.4, 4.6, -0.5), P);
    towBar(K.at(9.2, -6.5, 0.5 + PI), P);
    chocks(K.at(10.9, -9.3, 0.5), P); chocks(K.at(W / 2 - 1.5, 16.5, 1.2), P, 0.2);
    cabinet(K.at(-15.0, 13.2, PI / 2 + 0.3), P, P.red);
    cabinet(K.at(-16.4, 15.6, PI / 2 - 0.2), P, P.green, { w: 0.74, rows: [0.06, 0.06, 0.075, 0.10, 0.10, 0.15, 0.20] });
    for (const sx of [-1, 1]) extinguisher(K.at(sx * (W / 2 - 0.71), -10, -sx * PI / 2), P);
    bottleTrolley(K.at(-18.3, 19.9, PI - 0.35), P);
    wheelRack(K.at(-12.2, 20.6, 0.04), P);
    pallet(K.at(-1.6, 20.0, 0.07), P, M.wood, M.card);
    jack(K.at(2.6, 20.4, 0.3), P); jack(K.at(4.1, 20.7, 1.4), P, 0.82);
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
    K.into(set);
    // door leaves: two each side, on two tracks, sliding out past the wall
    this.leaves = [];
    const lw = DOOR_W / 4;
    for (const [sx, k, track] of [[-1, 0, 0], [-1, 1, 1], [1, 0, 0], [1, 1, 1]]) {
      const g = new THREE.Group(), lb = new Bag();
      lb.box(M.door, lw + 0.12, DOOR_H + 0.1, 0.16, 0, DOOR_H / 2, 0);
      lb.box(M.steel, lw + 0.16, 0.22, 0.24, 0, 0.11, 0).box(M.steel, lw + 0.16, 0.22, 0.24, 0, DOOR_H - 0.05, 0).box(M.steel, 0.2, DOOR_H, 0.24, -lw / 2, DOOR_H / 2, 0).box(M.steel, 0.2, DOOR_H, 0.24, lw / 2, DOOR_H / 2, 0).box(M.steel, lw, 0.14, 0.22, 0, DOOR_H * 0.5, 0);
      for (let i = -2; i <= 2; i++) lb.box(M.pane, 0.86, 0.6, 0.2, i * 1.22, DOOR_H * 0.66, 0).box(M.steel, 0.96, 0.05, 0.22, i * 1.22, DOOR_H * 0.66 - 0.33, 0).box(M.steel, 0.96, 0.05, 0.22, i * 1.22, DOOR_H * 0.66 + 0.33, 0);
      lb.into(g);
      const x0 = sx * (lw * 0.5 + k * lw), x1 = sx * (DOOR_W / 2 + lw * 0.5 + 0.2 + (1 - k) * 0.25);
      g.position.set(x0, 0, ZF + 0.22 + track * 0.3); set.add(g);
      this.leaves.push({ g, x0, x1 });
    }
    // lamps: a bright face per fitting and one spot per bank
    this.banks = ROWS.map((z) => {
      const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
      const faces = [];
      for (let x = -15; x <= 15; x += 7.5) faces.push(new THREE.CircleGeometry(0.33, 24).rotateX(Math.PI / 2).translate(x, H - 2.61, z));
      const mesh = new THREE.Mesh(mergeGeometries(faces, false), mat); set.add(mesh);
      const spot = new THREE.SpotLight(0xfff5e8, 0, 60, 1.15, 0.9, 1.6);
      spot.position.set(0, H - 2.7, z); spot.target.position.set(0, 0, z * 0.55); scene.add(spot, spot.target);
      return { mat, spot, on: 0 };
    });
    // sky through the doors, the sun, and a little light bounced around inside
    this.sky = makeSky(); scene.add(this.sky);
    const sun = this.sun = new THREE.DirectionalLight(0xfff0dd, 10);
    const L = this.sunDir = new THREE.Vector3(0.012, -0.235, 0.972).normalize();        // the way the light travels: in through the doors, 13.5 degrees above the floor
    sun.target.position.set(0, 2, -2); sun.position.copy(sun.target.position).addScaledVector(L, -120);
    sun.castShadow = true; const sz = tier.jetShadow >= 2048 ? 4096 : 2048; sun.shadow.mapSize.set(sz, sz);
    Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 15, bottom: -12, near: 40, far: 190 }); sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.2;
    scene.add(sun, sun.target);
    this.hemi = new THREE.HemisphereLight(0xdfe6ee, 0x55504a, 0.02); scene.add(this.hemi);
    // what the lamps spill on the walls: the banks are aimed at the floor, and without this the back wall was a black hole
    this.wash = [[0, H - 3.2, 15.5], [0, H - 3.2, -6]].map((p) => { const l = new THREE.PointLight(0xfff0dc, 0, 0, 1.6); l.position.set(p[0], p[1], p[2]); scene.add(l); return l; });
    // the dark under the aircraft where the lamps cannot reach
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cx = cv.getContext('2d');
    const blob = (x, y, rx, ry, a) => { cx.save(); cx.translate(x, y); cx.scale(rx, ry); const gr = cx.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = gr; cx.beginPath(); cx.arc(0, 0, 1, 0, 7); cx.fill(); cx.restore(); };
    blob(128, 118, 26, 104, 0.75); blob(128, 168, 92, 46, 0.6); blob(128, 150, 60, 60, 0.4); blob(128, 40, 12, 26, 0.5);
    const tex = new THREE.CanvasTexture(cv);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 7.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, depthWrite: false, color: 0x000000 }));
    this.blob.position.set(0, 0.012, 0.4); scene.add(this.blob);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 3000);
    this.camera.layers.enable(1);                    // the canopy glass is on the aircraft's own layer
    this.pmrem = new THREE.PMREMGenerator(renderer); this.env = null; this.envAt = -1; this.envKey = '';
    this.open = 0; this.lamps = 0; this.setDoor(0);
  }

  // n: how many banks are on (may be fractional while one warms up)
  setLamps(n) {
    this.banks.forEach((b, i) => {
      const k = THREE.MathUtils.clamp(n - i, 0, 1), w = k * k * (3 - 2 * k);
      b.on = w; b.mat.color.setRGB(4.6 * w, 4.4 * w, 4.0 * w); b.spot.intensity = 24 * w;
    });
    const tot = this.banks.reduce((s, b) => s + b.on, 0);
    this.hemi.intensity = 0.012 + 0.022 * tot + 0.10 * this.open;
    this.wash[0].intensity = 46 * Math.min(this.banks[0].on + this.banks[1].on, 2) / 2; this.wash[1].intensity = 30 * Math.min(this.banks[2].on + this.banks[3].on, 2) / 2;
    this.lamps = n;
  }

  // 0 shut .. 1 fully open
  setDoor(k) {
    this.open = k;
    const e = k * k * (3 - 2 * k);
    for (const l of this.leaves) l.g.position.x = l.x0 + (l.x1 - l.x0) * e;
    this.blob.material.opacity = 0.8 * (1 - 0.85 * e);                 // with the doors open the sun draws the real shadow
    this.setLamps(this.lamps ?? 0);
  }

  // reflections: the room as it is lit right now, without the aircraft in it
  refreshEnv(jetRoot, force = false) {
    const key = Math.round((this.lamps || 0) * 4) + '|' + Math.round(this.open * 24) + '|' + Math.round(ATMO.hour * 4);
    if (!force && key === this.envKey) return this.env?.texture;
    this.envKey = key;
    const vis = jetRoot?.visible; if (jetRoot) jetRoot.visible = false; this.blob.visible = false;
    const rt = this.pmrem.fromScene(this.scene, 0.012, 0.2, 2500, { position: new THREE.Vector3(0, 1.5, -1) });
    if (jetRoot) jetRoot.visible = vis; this.blob.visible = true;
    this.env?.dispose(); this.env = rt; this.scene.environment = rt.texture;
    return rt.texture;
  }

  dispose() { this.env?.dispose(); this.pmrem.dispose(); this.scene.traverse((o) => { o.geometry?.dispose?.(); }); }
}
