// taxi.js — an airfield's lamps as they are seen from the air at night, and the blue ones along the taxiways.
//
// The runways' own lamps are painted on the runway (runway.js) and are too small to show from a few hundred metres;
// here each is a point of light as well: white along the edges, green towards whoever comes in to land, red at the end.
// Where the blue ones stand comes from the map's taxiway lines (land.worker.js), at airports whose runways the list calls lit.
// The map gives a line and no width, so how far out they stand is a guess (12 m), and so is one every 45 m. No yellow
// middle line is painted: the photograph has the real one, and the map's lies up to a metre or two beside it.
// Near ones are drawn as lamps; at night every one is also a point of light, seen from a few kilometres.
import * as THREE from 'three';
import { ATMO, patch } from '../atmo.js';
import { geoToWorld, tileLon, tileLat } from '../geo.js';
import { lampBody } from './runway.js';

const Z = 14, MAX = 2400, NEAR = 72, REACH = 260, _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4();
const GLASS = { vertPars: 'attribute float aGlass; varying float vGlass;', vert: 'vGlass = aGlass;', fragPars: 'varying float vGlass;', color: 'diffuseColor.rgb = mix( vec3( 0.62, 0.40, 0.03 ), vec3( 0.03, 0.09, 0.42 ), vGlass );', rough: 'roughnessFactor = mix( 0.55, 0.12, vGlass );', emissive: 'totalEmissiveRadiance += vec3( 0.03, 0.14, 1.0 ) * ( 7.0 * vGlass * uNight );' };

export class TaxiLamps {
  constructor(scene, terrain, land, airports) {
    this.terrain = terrain; this.land = land; this.airports = airports; this.n = 0; this.at = 0; this.looked = -1e9; this.set = -1e9; this.key = -1; this.nx = 1e9; this.nz = 1e9; this.moved = false;
    this.geo = new Float32Array(MAX * 2); this.own = new Float32Array(MAX); this.tint = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);     // own: a height that is known (the runway's lamps), else NaN; tint: which kind, and for those across the ends the way they face
    const g = this.dots = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('aTint', this.tint); g.setDrawRange(0, 0);
    const U = ATMO.uniforms, px = this.uPx = { value: 1 };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight, uHaze: U.uHaze, uPx: px },
      vertexShader: `uniform float uNight, uHaze, uPx; attribute vec3 aTint; varying vec3 vC;
        void main() {
          vec4 c = modelViewMatrix * vec4( position, 1.0 ); float d = length( c.xyz );
          // a lamp is far smaller than a dot of the picture: what does not fit is taken off its light instead
          float s = 90.0 / max( d, 1.0 ), k = aTint.x;
          vec3 on = k < 0.5 ? vec3( 0.03, 0.17, 1.0 ) : k < 1.5 ? vec3( 1.0, 0.86, 0.62 ) : dot( position.xz - cameraPosition.xz, aTint.yz ) > 0.0 ? vec3( 0.04, 1.0, 0.30 ) : vec3( 1.0, 0.05, 0.02 );
          float far = k < 0.5 ? 1.0 - smoothstep( 2600.0, 4800.0, d ) : 1.0 - smoothstep( 9000.0, 16000.0, d );
          vC = on * ( uNight * ( 0.55 + 0.45 * clamp( s, 0.0, 1.0 ) ) * exp( - uHaze * d ) * far );
          c.xyz *= 0.994 - min( 0.25 / d, 0.02 ); gl_Position = projectionMatrix * c; gl_PointSize = clamp( 3.2 + 6.0 * s, 3.2, 10.0 ) * uPx * ( k < 0.5 ? 1.0 : 1.35 );
        }`,
      fragmentShader: `varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot( p, p ); if ( r > 1.0 ) discard; gl_FragColor = vec4( vC * ( 1.3 * exp( - 2.6 * r ) ) + ( 0.6 * max( vC.r, max( vC.g, vC.b ) ) ) * exp( - 10.0 * r ), 1.0 ); }` }));
    this.points.frustumCulled = false; this.points.name = 'taxi-lights'; this.points.renderOrder = 20; this.points.visible = false; scene.add(this.points);
    this.body = new THREE.InstancedMesh(lampBody(), patch(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }), 'taxilamp', GLASS), NEAR);
    this.body.frustumCulled = false; this.body.receiveShadow = true; this.body.count = 0; this.body.visible = false; this.body.name = 'taxi-lamps'; scene.add(this.body);
  }
  rebase() { for (let i = 0; i < this.n; i++) this.seat(i); this.pos.needsUpdate = true; this.nx = 1e9; }
  seat(i) {
    const la = this.geo[i * 2], lo = this.geo[i * 2 + 1], o = this.own[i], h = o === o ? o : this.airports.flatten(la, lo, this.terrain.elevation(la, lo).elev), p = this.pos.array;
    geoToWorld(la, lo, h + 0.36, _v); const off = Math.abs(p[i * 3 + 1] - _v.y) > 0.03 || Math.abs(p[i * 3] - _v.x) > 0.03; p[i * 3] = _v.x; p[i * 3 + 1] = _v.y; p[i * 3 + 2] = _v.z; return off;
  }
  // Which lamps there are changes only when a square of the map comes or goes, or a runway is laid.
  gather() {
    this.n = 0; const lit = this.airports.all.filter((r) => r.hard && r.lit);
    const put = (r, s, d, kind) => {
      if (this.n >= MAX || r.joins.some((x) => { const u = x.u + x.a * s + x.b * d, w = x.v + x.c * s + x.d * d; return u > -x.p.pad && u < x.p.length + x.p.pad && Math.abs(w) < x.p.edge + 2; })) return;
      const [la, lo] = r.geo(s, d), i = this.n++, a = r.point(0, 0, _a), b = r.point(100, 0, _b), f = kind > 1 && s > 0 ? -0.01 : 0.01;
      this.geo[i * 2] = la; this.geo[i * 2 + 1] = lo; this.own[i] = r.elev(s, d); this.tint.setXYZ(i, kind, (b.x - a.x) * f, (b.z - a.z) * f); this.seat(i);
    };
    for (const r of lit) {
      const y = r.half * 30.7 / 30; for (let s = 60; s < r.length - 30; s += 60) for (const d of [-y, y]) put(r, s, d, 1);
      for (const s of [0, r.length]) for (let k = 0; k < 10; k++) put(r, s, (k / 4.5 - 1) * r.half * 0.95, 2);
    }
    if (lit.length) for (const t of this.land.tiles.values()) {
      if (!t.lamps || !t.lamps.length) continue;
      for (let i = 0; i < t.lamps.length && this.n < MAX; i += 2) {
        const la = tileLat(t.y + t.lamps[i + 1], Z), lo = tileLon(t.x + t.lamps[i], Z);
        if (!lit.some((r) => { const [s, d] = r.local(la, lo); return s > -1500 && s < r.length + 1500 && Math.abs(d) < 2500; }) || this.airports.at(la, lo) != null) continue;
        this.geo[this.n * 2] = la; this.geo[this.n * 2 + 1] = lo; this.own[this.n] = NaN; this.tint.setXYZ(this.n, 0, 0, 0); this.seat(this.n++);
      }
    }
    this.dots.setDrawRange(0, this.n); this.pos.needsUpdate = this.tint.needsUpdate = true; this.nx = 1e9;
  }
  update(camera, now, ratio) {
    const key = this.land.rev * 4096 + this.airports.rev;
    if (key !== this.key && now - this.looked > 700) { this.key = key; this.looked = now; this.gather(); }
    this.uPx.value = ratio; this.points.visible = this.n > 0 && ATMO.night > 0.02;
    if (!this.n) { this.body.visible = false; return; }
    // the ground under them sharpens as it loads: a few are set down again each frame
    let off = false; for (let k = 0; k < 4; k++) { this.at = (this.at + 1) % this.n; if (this.seat(this.at)) off = true; }
    if (off) { this.pos.needsUpdate = true; this.moved = true; }
    const p = camera.position, a = this.pos.array;
    if (Math.hypot(p.x - this.nx, p.z - this.nz) > 25 || (this.moved && now - this.set > 400)) {
      this.nx = p.x; this.nz = p.z; this.moved = false; this.set = now; let c = 0;
      for (let i = 0; i < this.n && c < NEAR; i++) { if (this.own[i] === this.own[i]) continue; const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2]; if (Math.abs(x - p.x) < REACH && Math.abs(z - p.z) < REACH && Math.abs(y - p.y) < REACH) this.body.setMatrixAt(c++, _m.makeTranslation(x, y - 0.36, z)); }
      this.body.count = c; this.body.visible = c > 0; this.body.instanceMatrix.needsUpdate = true;
    }
  }
}
