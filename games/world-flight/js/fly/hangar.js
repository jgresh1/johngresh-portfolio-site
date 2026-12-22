// hangar.js — where the film starts: a steel hangar with the aircraft on the centre line, nose to the doors.
// Nothing here is painted on. The lamps are four banks that switch on one after another; the daylight is one
// low sun outside that the walls and the sliding doors really block, so the stripe of light that crosses the
// floor and climbs the nose when the doors part is cast by the doors themselves.
// Local frame: metres, y up, the aircraft's centre of gravity above the origin, nose towards -z (the doors).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, ATMO } from '../atmo.js';
import { fieldSky, airfield } from './airfield.js?v=pu33';
import { FloorReflection, fitOut, glazing } from './hall.js?v=blackbird61';
import { Kit, propMaterials, powerCart, towBar, chocks, cabinet, extinguisher, bottleTrolley, wheelRack, pallet, jack, racking } from './props.js?v=pu33';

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
    float aa=max(.012,min(fwidth(aq.x)+fwidth(aq.y),.53));
    float runup=abs(abs(aq.x)-14.);
    float wash=1.-smoothstep(.051-aa*.27,.085+aa*.37,runup);
    float white=(1.-step(-40.,aq.y))*step(-49.,aq.y)*wash;
    float light=1.-smoothstep(.07,.127+aa*.09,abs(aq.y+39.75));
    white=max(white,light*(1.-step(17.,abs(aq.x)))*step(3.,abs(aq.x)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.89,.84),white*.77);
    aLine=max(aLine,(1.-smoothstep(.066,.1+aa*.35,abs(abs(aq.x)-.24)))*step(-59.,aq.y)*step(aq.y,-53.));
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.66, 0.41, 0.04 ), aLine * .84 );
    float rwy=abs(aq.y+104.);
    vec3 grass=mix(vec3(.084,.114,.047),vec3(.48,.36,.13),apFbm(aq*.084+3.1));
    grass*=.67+.36*apNoise(aq*vec2(.1,.57))+.36*apNoise(aq*7.31);
    diffuseColor.rgb=mix(diffuseColor.rgb,grass,1.-smoothstep(-75.-aa,-75.+aa,aq.y));
    float stripe=step(.5,fract(aq.x*.043))*step(rwy,.43)+step(abs(rwy-8.3),.18);
    vec3 tarmac=vec3(.142,.141,.14)*(.74+.4*apNoise(aq*.5));
    diffuseColor.rgb=mix(diffuseColor.rgb,tarmac+stripe*.58,1.-smoothstep(9.4-aa,9.4+aa,rwy));
    diffuseColor.rgb*=1.-.34*smoothstep(.56,.85,apFbm(aq*.26+6.2));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.37,.35),smoothstep(100.,460.,-aq.y)*.55);`,
};

export class Hangar {
  constructor(renderer, tier) {
    this.renderer = renderer;
    const scene = this.scene = new THREE.Scene();
    this.exposure = 1.60;                  // set for the lamp-lit inside; the film stops the lens down when the doors open
    const M = {
      wall: std('ribs', 0x596169, 0.62, 0.35, RIBS), roof: std('ribs', 0x3d4349, 0.7, 0.3, RIBS),
      steel: std('steel', 0x2b3035, 0.55, 0.6), concrete: std('conc', 0x6d6b66, 0.9, 0, CONC), floor: std('floor', 0x4d4c49, .37), apron: std('apron', 0x77756f, 0.92, 0, APRON),
      door: std('ribs', 0x4a535b, 0.55, 0.45, RIBS), red: std('red', 0x7c1410, 0.45, 0.1), yellow: std('yel', 0xa47a0c, 0.5), dark: std('dark', 0x101214, 0.6, 0.2),
      wood: std('wood', 0x5a4128, 0.75), alu: std('alu', 0x9a9d9f, 0.4, 0.9), rubber: std('rub', 0x0c0c0d, 0.85),
      grey: std('grey', 0x7d8387, 0.5, 0.3), card: std('card', 0x8a6f4c, 0.85), orange: std('orange', 0xb8480c, 0.55), green: std('green', 0x24402c, 0.5, 0.2), cream: std('cream', 0xb9b39d, 0.6),
      // daylight seen through the roof lights, the wall windows and the panes in the doors: before sunrise outside, so dim and blue
      pane: glazing(),
    };
    for (const k of ['wall', 'roof', 'door']) M[k].side = THREE.DoubleSide;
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
      for (const sx of [-1, 1]) { B.box(M.steel, 0.42, H - 1.4, 0.34, sx * (W / 2 - 0.5), (H - 1.4) / 2, z); B.box(M.steel, 0.6, 0.06, 0.5, sx * (W / 2 - 0.5), 0.03, z); }
      B.box(M.steel, W - 0.6, 0.22, 0.26, 0, H - 0.25, z).box(M.steel, W - 0.6, 0.2, 0.24, 0, H - 2.0, z);
      for (let x = -W / 2 + 1.5, i = 0; x <= W / 2 - 1.4; x += 3, i++) {
        B.box(M.steel, 0.1, 1.6, 0.1, x, H - 1.12, z);
        if (x + 3 <= W / 2 - 1.4) B.add(M.steel, new THREE.BoxGeometry(3.42, 0.09, 0.09), x + 1.5, H - 1.12, z, 0, 0, (i % 2 ? 1 : -1) * 0.49);
      }
    }
    for (let x = -W / 2 + 3; x <= W / 2 - 3; x += 4) B.box(M.steel, 0.12, 0.16, ZB - ZF - 1, x, H - 0.06, (ZB + ZF) / 2);
    // door track and lintel beam
    B.box(M.steel, W, 0.4, 0.9, 0, DOOR_H + 0.25, ZF + 0.3).box(M.steel, W, 0.05, 0.12, 0, 0.025, ZF + 0.22).box(M.steel, W, 0.05, 0.12, 0, 0.025, ZF + 0.52);
    // lamp housings (the bright faces are separate, one material per bank)
    for (const z of ROWS) for (let x = -30; x <= 30; x += 7.5) { B.cyl(M.dark, 0.36, 0.34, x, H - 2.4, z).cyl(M.steel, 0.03, 0.6, x, H - 1.95, z, 0, 0, 8); B.cyl(M.alu, 0.40, 0.05, x, H - 2.58, z); }
    // things a hangar has: bench with a vice, tool chest on castors, drums, steps, a tow bar, extinguishers
    B.box(M.wood, 5.2, 0.08, 0.9, -W / 2 + 1.2, 0.92, 6, Math.PI / 2).box(M.steel, 0.08, 0.9, 0.08, -W / 2 + 0.9, 0.45, 3.6).box(M.steel, 0.08, 0.9, 0.08, -W / 2 + 0.9, 0.45, 8.4)
      .box(M.steel, 0.08, 0.9, 0.08, -W / 2 + 1.55, 0.45, 3.6).box(M.steel, 0.08, 0.9, 0.08, -W / 2 + 1.55, 0.45, 8.4).box(M.steel, 0.22, 0.2, 0.3, -W / 2 + 1.2, 1.06, 4.4);
    for (const [x, z] of [[W / 2 - 1.4, 12], [W / 2 - 1.5, 13.1], [W / 2 - 2.4, 12.4]]) B.cyl(x > W / 2 - 2 ? M.dark : M.yellow, 0.29, 0.88, x, 0.44, z);
    B.box(M.alu, 0.05, 2.3, 0.07, 34.2, 1.1, 7.6).box(M.alu, 0.05, 2.3, 0.07, 34.8, 1.1, 7.6).box(M.alu, 0.05, 2.3, 0.07, 34.2, 1.1, 8.7).box(M.alu, 0.05, 2.3, 0.07, 34.8, 1.1, 8.7).box(M.alu, 0.7, 0.04, 0.5, 34.5, 2.26, 8.15);
    for (let i = 1; i <= 6; i++) B.box(M.alu, 0.56, 0.03, 0.14, 34.5, i * 0.32, 7.62 + (6 - i) * 0.0);
    // roof lights between the trusses and a band of windows high in each side wall, in steel frames
    for (let z = ZF + 5; z <= ZB - 4; z += 6) for (const x of [-31.5, -22.5, -13.5, -4.5, 4.5, 13.5, 22.5, 31.5]) {
      B.add(M.pane, new THREE.PlaneGeometry(1.5, 4.2), x, H - 0.02, z, 0, Math.PI / 2);
      B.box(M.steel, 1.62, 0.05, 0.06, x, H - 0.03, z - 2.1).box(M.steel, 1.62, 0.05, 0.06, x, H - 0.03, z + 2.1).box(M.steel, 0.06, 0.05, 4.2, x - 0.78, H - 0.03, z).box(M.steel, 0.06, 0.05, 4.2, x + 0.78, H - 0.03, z);
    }
    for (const sx of [-1, 1]) for (let z = ZF + 5; z <= ZB - 4; z += 6) {
      B.add(M.pane, new THREE.PlaneGeometry(4.6, 2.7), sx * (W / 2 - 0.02), H - 3.4, z, -sx * Math.PI / 2);
      for (const dz of [-2.3, -0.77, 0.77, 2.3]) B.box(M.steel, 0.06, 2.78, 0.06, sx * (W / 2 - 0.04), H - 3.4, z + dz);
      B.box(M.steel, 0.06, 0.06, 4.66, sx * (W / 2 - 0.04), H - 2.02, z).box(M.steel,.06, .06,4.66,sx*(W/2-.04),H-4.77,z).box(M.steel,.068,.06,4.66,sx*(W/2-.04),H-3.51,z);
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
    // an oil drum on a dolly, a row of cones
    B.cyl(M.dark, 0.29, 0.88, -18.44, 0.56, 9.4).box(M.steel, 0.7, 0.05, 0.7, -18.44, 0.1, 9.4);
    for (let i = 0; i < 5; i++) { B.add(M.orange, new THREE.ConeGeometry(0.13, 0.5, 14), -23.2, 0.27, -19 + i * 1.2); B.box(M.orange, 0.3, 0.03, 0.3, -23.2, 0.015, -19 + i * 1.2); }
    this.airfield=airfield(set,new Bag(),M);
    fitOut(B,M,W,H,ZF,ZB,std);
    B.into(set);
    // Ground equipment (props.js): the power unit and the tow bar stand where the title's camera finds them, so they
    // are built to be looked at closely; the rest lines the back wall.
    const P = this.props = propMaterials(std), K = new Kit(), PI = Math.PI;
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
    // lamps: a bright face per fitting and one spot per bank
    this.banks = ROWS.map((z) => {
      const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
      const faces = [];
      for (let x = -30; x <= 30; x += 7.5) faces.push(new THREE.CircleGeometry(0.33, 24).rotateX(Math.PI / 2).translate(x, H - 2.61, z));
      const mesh = new THREE.Mesh(mergeGeometries(faces, false), mat); set.add(mesh);
      const spot = new THREE.SpotLight(0xfff3df, 0, 60, 1.15, 0.9, 1.6);
      spot.position.set(0, H - 2.7, z); spot.target.position.set(0, 0, z * 0.55); scene.add(spot, spot.target);
      return { mat, spot, on: 0 };
    });
    // sky through the doors, the sun, and a little light bounced around inside
    this.sky = fieldSky(); scene.add(this.sky);
    const sun = this.sun = new THREE.DirectionalLight(0xfff0dd, 10);
    const L = this.sunDir = new THREE.Vector3(0.012, -0.235, 0.972).normalize();        // the way the light travels: in through the doors, 13.5 degrees above the floor
    sun.target.position.set(0, 2, -2); sun.position.copy(sun.target.position).addScaledVector(L, -120);
    sun.castShadow = true; const sz = tier.jetShadow >= 2048 ? 4096 : 2048; sun.shadow.mapSize.set(sz, sz);
    Object.assign(sun.shadow.camera, { left: -37, right: 37, top: 24, bottom: -17, near: 40, far: 193 }); sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.2;
    scene.add(sun, sun.target);
    // Raking light from the side stands picks up the AD-1's long spine
    // and the Katy's canopy without adding another sun-shadow pass.
    this.fillLights=[[-14.7,8.9,3.6,0xd2e6ff],[14.9,9.1,.8,0xffe4bf],[25.3,11.7,-8.7,0xc0ddff],[29.8,9.4,4.7,0xffe6c9]].map(([x,y,z,col])=>{
      const lamp=new THREE.PointLight(col,0,17,1.7);
      lamp.position.set(x,y,z);scene.add(lamp);return lamp;
    });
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

  showEngine(flag) {
    if (flag === this.exhibit) return;
    this.exhibit = flag; this.sweep.visible = flag;
    this.building.visible = this.sky.visible = !flag;
    this.sun.intensity = flag ? 1.84 : 10;
    this.sun.color.setHex(flag ? 0xe3efff : 0xfff0dd);
    this.hemi.color.setHex(flag ? 0xdbeaff : 0xdfe6ee);
    this.setLamps(this.lamps);
  }

  // n: how many banks are on (may be fractional while one warms up)
  setLamps(n) {
    this.banks.forEach((b, i) => {
      const k = THREE.MathUtils.clamp(n - i, 0, 1), w = k * k * (3 - 2 * k);
      b.on = w; b.mat.color.setRGB(4.6 * w, 4.4 * w, 4.0 * w); b.spot.intensity = 30 * w;
    });
    const tot = this.banks.reduce((s, b) => s + b.on, 0);
    this.fillLights.forEach((l,i)=>{l.intensity=this.exhibit?0:[27,32,225,252][i]*this.banks[1].on;});
    this.hemi.intensity = .029 + .032 * tot + .10 * this.open;
    this.wash[0].intensity = 46 * Math.min(this.banks[0].on + this.banks[1].on, 2) / 2; this.wash[1].intensity = 30 * Math.min(this.banks[2].on + this.banks[3].on, 2) / 2;
    if (this.exhibit) {
      this.hemi.intensity = .55;
      this.banks[2].spot.intensity = 58;
    }
    this.lamps = n;
  }

  // 0 shut .. 1 fully open
  setDoor(k) {
    this.open = k;
    this.airfield.field.visible = k > .001;
    this.airfield.beacon.material.color.setRGB(4.3+17.*Math.pow(Math.max(0,Math.cos(performance.now()*.0046)),18),.24,.04);
    const e = k * k * (3 - 2 * k);
    for (const l of this.leaves) l.g.position.x = l.x0 + (l.x1 - l.x0) * e;
    this.blob.material.opacity = 0.8 * (1 - 0.85 * e);                 // with the doors open the sun draws the real shadow
    this.setLamps(this.lamps ?? 0);
  }

  // reflections: the room as it is lit right now, without the aircraft in it
  refreshEnv(jetRoot, force = false) {
    const key = Math.round((this.lamps || 0) * 4) + '|' + Math.round(this.open * 24) + '|' + Math.round(ATMO.hour * 4);
    if (this.exhibit && this.env) return this.env.texture;
    if (!force && key === this.envKey) return this.env?.texture;
    this.envKey = key;
    const vis = jetRoot?.visible; if (jetRoot) jetRoot.visible = false; this.blob.visible = false;
    const rt = this.pmrem.fromScene(this.scene, 0.012, 0.2, 2500, { position: new THREE.Vector3(0, 1.5, -1) });
    if (jetRoot) jetRoot.visible = vis; this.blob.visible = true;
    this.env?.dispose(); this.env = rt; this.scene.environment = rt.texture;
    return rt.texture;
  }

  dispose() { this.reflection.tex.dispose(); this.env?.dispose(); this.pmrem.dispose(); this.scene.traverse((o) => { o.geometry?.dispose?.(); }); }
}
