// globe.js — the Earth from space. Two jobs: the film's shots of the whole planet, and the place where a flight is
// picked (drag it, zoom in, click anywhere).
//
// It is meant to look like a photograph taken from orbit, from the whole disc down to where the flight's own ground
// takes over, and to be the real thing as far as open pictures allow:
//   ground       NASA's Blue Marble (the Earth's true colours, the sea as it looks from above) down to 600 m a dot, then
//                Esri World Imagery, the photographs the flight's ground is made of
//   relief       the flight's own height tiles, lit by the sun where it stands (mid and high detail only)
//   clouds       NASA's VIIRS picture of the whole Earth from two days ago (GIBS, public domain): the white in it, with
//                height, shade and a finer grain worked out from it
//   night side   NASA's Black Marble city lights, a little moonlight, the green line of the night air
//   air, sea     worked out from their physics (orbit/air.js, orbit/earth.js)
//   the sun      where it really is at this minute, and the moon and the brightest stars with it (orbit/sky.js)
// The Earth has radius 1 and does not turn; the camera goes round it. North is +y, longitude 0 faces +z.
//
// Everything is drawn in one pass over the screen (orbit/earth.js) from pictures kept on the graphics card
// (orbit/tiles.js). This file holds the camera, says which pictures the view needs, and how the camera is exposed.
import * as THREE from 'three';
import { photoFetch, isBlank, photoMax, heightUrl, NET } from './net.js';
import { TileSet, Line, STATE } from './orbit/tiles.js';
import { earthMaterial, plainMaterial, landPainter, GRAIN } from './orbit/earth.js';
import { cloudPainter } from './orbit/cloud.js';
import { Sky } from './orbit/sky.js';

const D2R = Math.PI / 180, clamp = THREE.MathUtils.clamp;
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/';
const BLUE = 8;                                            // the sharpest level of NASA's Blue Marble
const mercY = (lat) => (1 - Math.asinh(Math.tan(clamp(lat, -1.4844, 1.4844))) / Math.PI) / 2;
export const dirOf = (lat, lon, out = new THREE.Vector3()) => { const p = lat * D2R, l = lon * D2R; return out.set(Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)); };
export const geoOf = (v) => ({ lat: Math.asin(clamp(v.y / v.length(), -1, 1)) / D2R, lon: Math.atan2(v.x, v.z) / D2R });

// where the sun is overhead at a moment (declination and the equation of time to a tenth of a degree)
export function subsolar(date = new Date()) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0), day = (date.getTime() - start) / 86400000;
  const B = (2 * Math.PI * (day - 81)) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const decl = 23.44 * Math.sin((2 * Math.PI * (284 + day)) / 365);
  const h = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  return { lat: decl, lon: ((-15 * (h - 12 + eot / 60) + 540) % 360) - 180 };
}

const DUSK = 0.42;                                         // how strong that light is on the night side seen from close: land at about two fifths of its brightness by day
const R2 = 1 / (2 * Math.PI);
// how the picture's levels are chosen: the same sum as in the shader (orbit/earth.js, L0 and part)
const upTo = (L) => { const z = Math.floor(L); return L - z > 0.3 ? z + 1 : z; };

export class Globe {
  // clouds: the sharpest level of cloud with the whole Earth in view; nightZ: how far the lights go when close; grade: 0 for a
  // phone to 3; layers: how many squares of each picture the card holds
  constructor(renderer, { clouds = 3, nightZ = 3, grade = 2, stars = [900, 1600, 2600, 3600][grade] } = {}) {
    this.renderer = renderer; this.grade = grade;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x000000);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.01, 200);
    this.sun = new THREE.Vector3(1, 0, 0); this.moonlight = new THREE.Vector3(-1, 0, 0); this.at = null;
    this.tick = 0; this.stats = { tiles: 0, got: 0, failed: 0 }; this.day = this.cloudDay(); this.zWant = 2; this.zBias = 0;
    this.cloudWhole = clouds; this.cloudMax = [6, 7, 9, 9][grade]; this.nightMax = [6, 7, 8, 8][grade];
    // the pictures. A queue for each server; the ground as far as level 8 is NASA's, past that Esri's
    const nasa = this.nasa = new Line(grade ? 12 : 8), esri = this.esri = new Line(grade ? 10 : 6), high = this.high = new Line(6), S = this.set = new TileSet(renderer, 4);
    const L = [[112, 48, 40, 0], [176, 64, 56, 0], [256, 112, 80, 96], [384, 208, 144, 176]][grade];
    this.dayTiles = S.add({ max: 17, layers: L[0], keep: 2, line: (z) => (z <= BLUE ? nasa : esri), fetch: (z, x, y) => this.ground(z, x, y) });
    this.cloudTiles = S.add({ max: 9, layers: L[1], keep: 2, colour: false, line: () => nasa, paint: cloudPainter(renderer, [0, 4, 6, 8][grade]), fetch: (z, x, y) => this.clouds(z, x, y) });
    this.nightTiles = S.add({ max: 8, layers: L[2], keep: 0, line: () => nasa, fetch: (z, x, y) => this.gibs(`VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`) });
    this.landTiles = L[3] ? S.add({ max: 12, layers: L[3], keep: -1, colour: false, line: () => high, paint: landPainter(renderer), fetch: (z, x, y) => this.image(heightUrl(z, x, y)) }) : null;
    this.makePoles();
    this.mat = earthMaterial(S, { day: this.dayTiles, cloud: this.cloudTiles, lights: this.nightTiles, land: this.landTiles, pole: this.poles },
      [{ steps: 6, relief: false, cloudFine: false, cloudShade: 0 }, { steps: 7, relief: false, cloudFine: false, cloudShade: 1 }, { steps: 9, cloudShade: 2 }, { steps: 11, cloudShade: 3 }][grade]);
    this.u = this.mat.uniforms;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.earth = new THREE.Mesh(g, this.mat); this.earth.frustumCulled = false; this.earth.renderOrder = 0; this.earth.visible = false; this.scene.add(this.earth);
    this.plain = new THREE.Mesh(g, plainMaterial(this.mat)); this.plain.frustumCulled = false; this.plain.renderOrder = -1; this.scene.add(this.plain); this.earthAt = 0;
    this.sky = new Sky(this.scene, stars);
    // the view when a place is being picked: the point under the middle of the screen, and how far out the camera is
    this.view = { lat: 20, lon: 0, dist: 3.4 }; this.want = { lat: 20, lon: 0, dist: 3.4 }; this.vel = { lat: 0, lon: 0 };
    this.set.hold = true;                                   // until the clouds' painter is built (prepare)
    this.held = false; this.idle = 0; this.spin = 1;        // it turns slowly of itself until it is touched
    this.pick = null; this.film = false; this.eyeN = null;  // how far the camera has opened up for the night (null: not looked yet)
    this._v = new THREE.Vector3(); this._w = new THREE.Vector3(); this._ray = new THREE.Raycaster(); this._s = new THREE.Sphere(new THREE.Vector3(), 1); this._size = new THREE.Vector2();
    this.belief = null; this.boxes = Array.from({ length: 18 }, () => new Float64Array(4)); this.last = performance.now();
    this.setSun(new Date());
    // the whole Earth in one small square of each picture first, so that it is there on the slowest line; then sharper
    for (const [p, z] of [[this.dayTiles, 0], [this.cloudTiles, 0], [this.nightTiles, 0], [this.dayTiles, 1], [this.dayTiles, 2], [this.cloudTiles, 2]]) for (let y = 0; y < 2 ** z; y++) for (let x = 0; x < 2 ** z; x++) { const t = p.tile(z, x, y); if (t.s === STATE.WAIT) p.ask(t, 3000 - z * 100); }
  }
  // The full shader is made ready behind the plain one (on the driver's own threads, so nothing stops), then fades in.
  prepare() {
    if (this.making) return this.making;
    const r = this.renderer, c = this.camera, S = this.scene, old = r.getRenderTarget(), on = () => this.todo.push(() => this.corner(this.earth), () => { this.earth.visible = true; this.earthAt = performance.now(); });
    // (the small ones first: a globe opened early is drawn with them)
    const first = S.children.filter((o) => o !== this.earth).map((o) => r.compileAsync(o, c, S));
    for (const p of this.set.pyramids) if (p.paint) { r.setRenderTarget(p.target, 0); for (const s of p.paint.stages) first.push(r.compileAsync(s, p.paint.camera)); }
    r.setRenderTarget(old);
    return this.making = Promise.all(first).catch(() => {}).then(() => { this.smallAt = performance.now(); this.set.hold = false; this.firsts(); return r.compileAsync(this.earth, c, S); }).then(on, (e) => { console.warn('globe', e); on(); });
  }
  // While the hangar is on screen, what the first picture of the globe needs is made ready, a little in each frame: the
  // squares that have arrived, the table, the textures, and at last a draw a few dots wide in a corner (which the hangar
  // is then drawn over): a card does part of the work only when a thing is first used.
  warm(draw) {
    const t0 = performance.now(), ms = clamp((t0 - (this.warmAt || t0)) * 0.1, 2, 25); this.warmAt = t0;       // (a slow machine shows few pictures a second: more is done in each)
    if (!this.begin(ms)) return;
    const r = this.renderer, S = this.set, stage = this.earthAt ? 2 : 1;
    while (S.news) { S.settle(2); if (performance.now() - t0 > ms) return; }
    if (S.pyramids.some((p) => p.dirty)) { S.frame(this.u0, this.v0, this.deep, (z) => this.box(z)); S.flush(); return; }
    const n = this.scene.children.length + stage * 100; if (this.warmed === n) return; this.warmed = n;
    const v = r.getViewport(new THREE.Vector4()), s = r.getScissor(new THREE.Vector4()), on = r.getScissorTest(); r.setViewport(0, 0, 16, 9); r.setScissor(0, 0, 16, 9); r.setScissorTest(true);
    try { draw(); } finally { r.setViewport(v); r.setScissor(s); r.setScissorTest(on); }
  }
  // A card finishes a shader only when it first draws with it, and a texture when it is first used. All of that asked for
  // in one picture holds the page still until the last is done: up to three seconds on a busy machine. So the small ones are
  // a list, done one by one, in the hangar or, if the globe is opened before that, behind its waiting ring (picker.js); and
  // the next is begun only when the card is through with the last (`fence`), which can be asked without waiting.
  firsts() {
    const r = this.renderer, tiny = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), pics = new Set(), list = this.todo = [];
    for (const p of this.set.pyramids) if (p.paint) for (const s of p.paint.stages) list.push(() => { const old = r.getRenderTarget(); r.setRenderTarget(tiny); r.render(s, p.paint.camera); r.setRenderTarget(old); return true; }); else list.push(() => { r.initTexture(p.tex); return true; });
    this.scene.traverse((o) => { for (const u of Object.values(o.material?.uniforms || {})) if (u.value?.isTexture && !u.value.isRenderTargetTexture && u.value !== this.set.table) pics.add(u.value); });
    for (const t of pics) list.push(() => { r.initTexture(t); });
    for (const o of this.scene.children) if (o !== this.earth) list.push(() => this.corner(o));
    list.push(() => { this.begun = performance.now(); tiny.dispose(); });
  }
  // the next of them, for so many milliseconds; true once the globe can be drawn
  begin(ms) {
    const r = this.renderer, gl = r.getContext(), until = performance.now() + ms;
    while (this.todo?.length) {
      if (this.fence) { if (gl.getSyncParameter(this.fence, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - this.fenceAt < 1500) break; gl.deleteSync(this.fence); this.fence = null; }
      if (this.todo.shift()()) { this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); this.fenceAt = performance.now(); break; }
      if (performance.now() > until) break;
    }
    return !!this.begun;
  }
  // one thing alone, drawn a few dots wide in a corner that is drawn over afterwards
  corner(o) {
    const r = this.renderer, kids = this.scene.children, was = kids.map((k) => k.visible), v = r.getViewport(new THREE.Vector4()), s = r.getScissor(new THREE.Vector4()), on = r.getScissorTest();
    for (const k of kids) k.visible = k === o; r.setViewport(0, 0, 16, 9); r.setScissor(0, 0, 16, 9); r.setScissorTest(true);
    try { r.render(this.scene, this.camera); } finally { kids.forEach((k, i) => { k.visible = was[i]; }); r.setViewport(v); r.setScissor(s); r.setScissorTest(on); }
    return true;
  }
  // is there a picture worth showing? (the coarse squares are here, or have kept us waiting long enough)
  get shown() { return this._shown ||= !!this.begun && (this.have(2) === 1 || performance.now() - this.begun > 6000); }
  // (the tiles of the ground, for the tests)
  get tiles() { return this.dayTiles.tiles; }

  setSun(date) {
    const s = subsolar(date); this.at = s; dirOf(s.lat, s.lon, this.sun); this.sky.set(date, this.sun);
    // The night's light. The real moon is down half the time and new half the month, and then the night side is a black
    // disc that nothing can be picked from: as in the flight, a film's moon, nearly full, stands high over the night.
    dirOf(-s.lat * 0.4 + 14, s.lon + 180 - 24, this.moonlight);
    // how far down the sea ice comes, by the time of year (from about 72 to 81 degrees north; guessed within that)
    const day = (date.getTime() / 86400000 + 4) % 365.25, c = Math.cos(2 * Math.PI * (day - 75) / 365.25);
    this.u.uFlare.value.z = Math.sin((77 - 4.5 * c) * D2R); this.u.uFlare.value.w = Math.sin((69 + 4 * c) * D2R);
    return s;
  }
  // two days back, by the clock in Greenwich: the last whole day NASA has finished
  cloudDay() { const d = new Date(Date.now() - 2 * 86400000); return d.toISOString().slice(0, 10); }

  /* ---------------------------------------------------------------- the pictures */
  async bitmap(b) { NET.bytes += b.size; return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => undefined); }
  // an image as a square of dots; null: the server has none there; undefined: it did not answer (asked again)
  async image(url) { const r = await fetch(url, { mode: 'cors' }); if (r.status === 404 || r.status === 400) return null; return r.ok ? this.bitmap(await r.blob()) : undefined; }
  gibs(path) { return this.image(GIBS + path); }
  async ground(z, x, y) {
    if (z <= BLUE && !this.noBlue) {
      let b; try { b = await this.gibs(`BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`); } catch { /* below */ }
      if (b) { this.blueGot = true; NET.photo++; this.stats.got++; return b; }
      // NASA does not answer: after a few refusals the ground comes from the flight's photographs at every level
      if ((this.blueLost = (this.blueLost || 0) + 1) > 6 && !this.blueGot) this.noBlue = true; else return undefined;
    }
    if (z > photoMax()) return null;
    const r = await photoFetch(z, x, y, { mode: 'cors' }); if (!r.ok) return r.status === 404 ? null : undefined;
    const b = await r.blob(); if (isBlank(b.size)) return null;
    NET.photo++; this.stats.got++; return this.bitmap(b);
  }
  async clouds(z, x, y) {
    const b = await this.gibs(`VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${this.day}/GoogleMapsCompatible_Level9/${z}/${y}/${x}.jpg`);
    if (b) this.cloudFrom ??= performance.now();
    if (b && (z === 0 || z === 2)) {                        // the coarse ones are also read here, for seen()
      const S = 512, q = S / 2 ** z; if (!this.map) { const cv = document.createElement('canvas'); cv.width = cv.height = S; this.map = cv.getContext('2d', { willReadFrequently: true }); this.mapHas = new Set(); }
      if (z === 0) { if (!this.mapHas.size) this.map.drawImage(b, 0, 0, S, S); } else { this.map.drawImage(b, x * q, y * q, q, q); this.mapHas.add(y * 4 + x); }
      clearTimeout(this.seenT); this.seenT = setTimeout(() => this.seen(), z === 0 ? 0 : this.mapHas.size === 16 ? 30 : 2500);
    }
    return b;
  }
  // The two caps past the map's edge (beyond 85 degrees): NASA's Blue Marble and the same day's clouds on a polar map,
  // where the pole is the middle of the picture. The shader fades them in over the squares between 82 and 84 degrees; both
  // are the same pictures as the squares', so they need no matching.
  makePoles() {
    const P = this.grade ? 1024 : 512, HALF = 1000000, A = 6378137, E = 0.0818191908426, t = this.poles = new THREE.DataArrayTexture(null, P, P, 4);
    t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.source.dataReady = false; t.needsUpdate = true;
    const K = (p) => { const q = p * D2R, s = E * Math.sin(q); return (A * Math.cos(q)) / Math.sqrt(1 - s * s) / (Math.tan(Math.PI / 4 - q / 2) / Math.pow((1 - s) / (1 + s), E / 2)) * Math.pow((1 + E) / (1 - E), E / 2) / HALF; };
    this.poleK = [K(70), K(71)]; this.caps = [{ s: 1, day: false, cloud: false }, { s: -1, day: false, cloud: false }]; this.poleIn = [];
    const get = (i, layer, day) => {
      const s = i ? 3031 : 3413, url = `https://gibs.earthdata.nasa.gov/wms/epsg${s}/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${layer}&CRS=EPSG:${s}&BBOX=${-HALF},${-HALF},${HALF},${HALF}&WIDTH=${P}&HEIGHT=${P}&FORMAT=image/jpeg${day ? '&TIME=' + this.day : ''}`;
      const go = async (n) => { let b; try { b = await this.image(url); } catch { /* again below */ } if (b) this.poleIn.push([b, day ? 2 + i : i, this.caps[i], day ? 'cloud' : 'day']); else if (b === undefined && n < 3) setTimeout(() => this.nasa.add(200, () => go(n + 1)), 1500 * (n + 1)); };
      this.nasa.add(1500 - (day ? 20 : 0), () => go(0));
    };
    for (const i of [0, 1]) { get(i, 'BlueMarble_NextGeneration', false); get(i, 'VIIRS_NOAA20_CorrectedReflectance_TrueColor', true); }
  }
  // What the cloud picture is worth, place by place: a map of the whole Earth (square, the squares' own projection, 256
  // across), made from its coarse squares as they arrive.
  // Red: how far to believe it. Where the satellite passed in the dark it has nothing (in December everything north of
  // about 57 degrees, in June south of about 54, now and then a lost pass anywhere), and the picture stops there in
  // straight cuts, one for each pass, with a flat grey veil of low sun just before them. Each square is marked
  // photograph or not (a few dark specks are not a gap; a black patch is), the gaps grown by two squares, then softened:
  // the clouds come in from nothing near the cut to all of them about ten degrees inside it (a narrower fade still read
  // as a line, the veil ending). This is for lost passes only: the polar night's own edge would still read as a line of
  // latitude, and is gone over cloud by cloud (ends, edges; orbit/earth.js, onward). Alpha: the same with the polar night
  // in it, for the plain Earth and for which squares are wanted.
  // The picture's day begins and ends at the date line, so clouds a day apart meet there in a straight cut from pole to
  // pole: within about six degrees of it they pass over into the borrowed ones too.
  // Blue: borrow from the same latitude, not from across the equator. Near one pole the other lies in the dark, and has none.
  // Green: the sun's own glint on the sea, a smooth grey streak down the middle of every pass over the tropics, which would
  // pass for thin cloud. The passes lie 25.4 degrees apart, one round of the satellite; laid over each other, the streak
  // is in all of them and the clouds are not, so a low quarter of the fourteen is the streak alone.
  // It is a tenth of a second's work in all, so it is done in pieces with room for a picture between them.
  async seen() {
    const id = this.seenN = (this.seenN || 0) + 1, rest = () => new Promise((r) => setTimeout(r, 4)), S = 512, N = 256, d = this.map.getImageData(0, 0, S, S).data;
    // a pass over the map, east-west round the Earth and north-south to the edge: the mean of 2r+1 squares, or with `most` the largest
    const sep = (a, r, most) => {
      const line = (get, put) => {
        if (most) { for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++) s = Math.max(s, get(i + k)); put(i, s); } return; }
        let s = 0; for (let k = -r; k <= r; k++) s += get(k); for (let i = 0; i < N; i++) { put(i, s / (2 * r + 1)); s += get(i + r + 1) - get(i - r); }
      };
      const b = new Float32Array(N * N), c = new Float32Array(N * N);
      for (let y = 0; y < N; y++) line((x) => a[y * N + ((x + N) & (N - 1))], (x, v) => { b[y * N + x] = v; });
      for (let x = 0; x < N; x++) line((y) => b[(y < 0 ? 0 : y >= N ? N - 1 : y) * N + x], (y, v) => { c[y * N + x] = v; });
      return c;
    };
    const black = new Float32Array(N * N), least = new Float32Array(S * S), lin = this._lin || (this._lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = (y * S + x) * 4, q = (y >> 1) * N + (x >> 1), m = Math.min(d[a], d[a + 1], d[a + 2]); if (d[a + 3] < 250 || Math.max(d[a], d[a + 1], d[a + 2]) < 7) black[q] += 0.25; least[y * S + x] = lin[m]; }
    await rest(); let gap = sep(black, 1, 0);
    for (let i = 0; i < N * N; i++) gap[i] = gap[i] > 0.3 ? 1 : 0;
    const ends = this.ends(gap, N), hole = gap.slice(); for (let x = 0; x < N; x++) { for (let y = 0; y < ends[0][x] + 2; y++) hole[y * N + x] = 0; for (let y = 0; y < ends[1][x] + 2; y++) hole[(N - 1 - y) * N + x] = 0; }
    const worth = (a) => { a = sep(a, 2, 1).map((v) => 1 - v); return sep(sep(sep(a, 4, 0), 4, 0), 4, 0).map((v) => soft((v - 0.5) / 0.495)); };
    const soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, sure = worth(gap); await rest(); const whole = worth(hole); await rest();
    let g = new Float32Array(N * N); const P = 25.36 / 360 * S, B = 36, rows = [-6, -4, -2, 0, 2, 4, 6], v = new Float32Array(98), G = new Float32Array(B), y0 = mercY(this.at.lat * D2R) * S;
    for (let y = 0; y < N; y++) {                           // (only round where the sun stands overhead)
      const near = 1 - THREE.MathUtils.smoothstep(Math.abs(y * 2 - y0), 44, 66); if (near <= 0) continue; if (y % 12 === 0) await rest();
      for (let p = 0; p < B; p++) { let m = 0; for (const r of rows) { const Y = clamp(y * 2 + r, 0, S - 1); for (let k = 0; k < 14; k++) v[m++] = least[Y * S + (Math.round(p + k * P + r * 0.33) + S) % S]; } v.sort(); G[p] = v[Math.floor(v.length * 0.3)]; }
      const base = Float32Array.from(G).sort()[9]; for (let x = 0; x < N; x++) { const c = (x * 2 + 0.5) % P, i = Math.floor(c), f = c - i; g[y * N + x] = near * 1.6 * Math.max(0, G[i % B] * (1 - f) + G[(i + 1) % B] * f - base); }
    }
    await rest(); g = sep(g, 1, 0);
    const px = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      const x = i % N, y = (i - x) / N, far = (x + Math.round(0.31 * N)) % N, over = sure[clamp(Math.round(N - 1 - y + (y * 2 < N ? -0.085 : 0.085) * N), 0, N - 1) * N + far], same = over < 0.5 && sure[y * N + far] > over;
      const src = same ? sure[y * N + far] : over, line = (1 - soft(Math.min(x, N - 1 - x) / 4)) * soft(Math.min(Math.abs(over - 0.5), src - 0.5) * 2.5);
      px[i * 4] = Math.round(whole[i] * (1 - line) * 255); px[i * 4 + 2] = same ? 255 : 0; px[i * 4 + 1] = Math.round(clamp(g[i] / 0.35, 0, 1) * 255); px[i * 4 + 3] = Math.round(sure[i] * (1 - line) * 255);
    }
    await rest(); const rim = this.edges(ends, least, N, S); if (id !== this.seenN) return;       // (a newer picture is being judged)
    this.belief = px; this.rim = rim; this.judged ??= performance.now();
    const re = this.u.tEdge.value; for (let i = 0; i < N * 4; i++) re.image.data[i] = THREE.DataUtils.toHalfFloat(this.rim[i]); re.needsUpdate = true;
    const tex = new THREE.DataTexture(px, N, N);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const old = this.u.tSeen.value; this.u.tSeen.value = tex; old.dispose();
  }
  // The clouds wait until it is known where their picture ends (seen), or its straight edge shows for the first seconds;
  // then they come up softly. If it cannot be found out, they come all the same after a while.
  cloudsIn() { const t = performance.now(), from = this.judged ?? (this.cloudFrom ? this.cloudFrom + 7000 : Infinity); return THREE.MathUtils.smoothstep(t - from, 0, 1500); }
  // How many rows of each column the satellite left dark at the top of the map and at the bottom: the polar night. Where
  // a column has far more than those round it, the rest is a lost pass.
  ends(gap, N) {
    return [true, false].map((north) => {
      const row = new Float32Array(N), v = new Float32Array(41); for (let x = 0; x < N; x++) { let i = 0; while (i < 128 && gap[(north ? i : N - 1 - i) * N + x]) i++; row[x] = i; }
      return row.map((r, x) => { for (let k = -20; k <= 20; k++) v[k + 20] = row[(x + k + N) & (N - 1)]; return Math.min(r, v.sort()[30] + 4); });
    });
  }
  // Where the picture ends towards each pole, column by column: the last row that is all to be believed (north: the first
  // number, south: the third), and which way the cloud runs there (second and fourth: how far to lean, orbit/earth.js,
  // onward). The row is taken over the neighbours' worst and then evened out, so it never lies outside the picture; and it
  // winds in and out by some four degrees, or the eye finds the line the picture is folded over.
  edges(ends, least, N, S) {
    const out = new Float32Array(N * 4), at = (a, x) => a[(x + N) & (N - 1)];
    const even = (a, r) => { const b = new Float32Array(N); let s = 0; for (let k = -r; k <= r; k++) s += at(a, k); for (let i = 0; i < N; i++) { b[i] = s / (2 * r + 1); s += at(a, i + r + 1) - at(a, i - r); } return b; };
    for (const north of [true, false]) {
      const row = ends[north ? 0 : 1], far = new Float32Array(N), xx = new Float32Array(N), xy = new Float32Array(N), yy = new Float32Array(N);
      for (let x = 0; x < N; x++) { let m = -2; for (let k = -5; k <= 5; k++) m = Math.max(m, at(row, x + k)); far[x] = m; }
      const wave = (x) => { const p = x / N * 2 * Math.PI, o = north ? 0 : 1.7; return 1 + 0.6 * Math.sin(3 * p + 1 + o) + 0.4 * Math.sin(7 * p + 4 - o); };       // (gently: a steep wave combs the clouds out into hair)
      const e = even(far, 5).map((v, x) => v < 1 ? -9 : v + 3.5 + 1.8 * wave(x)), pick = (y, x) => Math.sqrt(least[clamp(y, 0, S - 1) * S + ((x + S) & (S - 1))]);
      for (let x = 0; x < N; x++) for (let j = 1; j < 30; j++) for (const h of [0, 1]) {       // (how the light and dark lie just inside: the usual tensor of the slopes)
        const Y = north ? Math.round(e[x] * 2) + j : S - 1 - Math.round(e[x] * 2) - j, X = x * 2 + h, gx = pick(Y, X + 2) - pick(Y, X - 2), gy = pick(Y + 2, X) - pick(Y - 2, X); xx[x] += gx * gx; xy[x] += gx * gy; yy[x] += gy * gy;
      }
      const a = even(even(xx, 9), 9), b = even(even(xy, 9), 9), c = even(even(yy, 9), 9), lean = new Float32Array(N);
      for (let x = 0; x < N; x++) {
        const d = a[x] - c[x], r = Math.hypot(d, 2 * b[x]), f = 0.5 * Math.atan2(2 * b[x], d), sure1 = r / (a[x] + c[x] + 1e-6);
        lean[x] = clamp(-Math.tan(f), -0.9, 0.9) * THREE.MathUtils.smoothstep(sure1, 0.05, 0.35) * THREE.MathUtils.smoothstep(Math.abs(Math.cos(f)), 0.15, 0.5);
      }
      const l = even(even(lean, 14), 14);
      for (let x = 0; x < N; x++) { const o = x * 4 + (north ? 0 : 2); out[o] = north ? (e[x] + 0.5) / N : 1 - (e[x] + 0.5) / N; out[o + 1] = (north ? 2 : -2) * l[x]; }
    }
    return out;
  }
  // The photographs changed source (net.js): every square that got none is asked for again as it is seen.
  restart() { for (const t of this.dayTiles.tiles.values()) if (t.s === STATE.EMPTY) { t.s = STATE.WAIT; t.tries = 0; if (t.keep) this.dayTiles.ask(t, 2000); } }
  get ready() { return this.have(2) === 1; }
  // how much of level z has arrived (0..1)
  have(z) { let n = 0, all = 0; for (const t of this.dayTiles.tiles.values()) if (t.z === z && t.keep) { all++; if (t.s === STATE.READY || t.s === STATE.EMPTY) n++; } return all ? n / all : 0; }

  // Which squares the view needs. A net of lines of sight is laid over the picture; where one meets the ground, the level
  // whose dots match the screen's there is wanted, and the coarser ones above it to stand in until it comes.
  refine(h, look = {}, put = true) {                      // put: the squares that have arrived go on the card now (else warm() sees to them)
    const S = this.set, c = this.camera, e = c.matrixWorld.elements, P = c.position, d = P.length(), c0 = (d - 1) * (d + 1), aspect = c.aspect; S.tick = ++this.tick; S.now = performance.now() / 1000;
    const H = Math.max(this.renderer.getDrawingBufferSize(this._size).y, 200), tan = Math.tan(c.fov * D2R / 2), pix = this.pix = 2 * tan / H, W = H * aspect, nx = clamp(Math.ceil(W / 150), 8, 30), ny = clamp(Math.ceil(H / 150), 6, 20);
    const lon0 = Math.atan2(P.x, P.z), u0 = this.u0 = lon0 * R2 + 0.5, v0 = this.v0 = mercY(Math.asin(clamp(P.y / d, -1, 1)));
    for (const b of this.boxes) { b[0] = b[1] = 1e9; b[2] = b[3] = -1e9; }
    const cloudCap = Math.min(this.cloudMax, d > 1.9 && c.fov > 12 ? this.cloudWhole + 1 : 9), wantCloud = (look.cloud ?? 1) > 0.02 && this.thinOut(d) < 0.95, wantNight = (look.night ?? 1) > 0.02;
    let sunlit = 0, hits = 0, top = 0, high = 0;
    const at = (x, y, z, t, w) => {                         // a point of the ground (x, y, z), t away
      const slant = Math.log2(1 / Math.max(w, 1e-3)), clat = Math.sqrt(Math.max(1 - y * y, 1e-6)), L = clamp(-Math.log2(pix * t * R2 / Math.max(clat, 0.02) * 256) - 0.3 - 0.55 * slant - this.zBias, 0, Math.min(17, photoMax()));
      let u = Math.atan2(x, z) * R2 + 0.5; u -= Math.round(u - u0); const v = mercY(Math.asin(clamp(y, -1, 1))), mu = x * this.sun.x + y * this.sun.y + z * this.sun.z;
      const zc = upTo(L), n = 2 ** zc, b = this.boxes[zc]; if (u * n < b[0]) b[0] = u * n; if (v * n < b[1]) b[1] = v * n; if (u * n > b[2]) b[2] = u * n; if (v * n > b[3]) b[3] = v * n; if (L > top) top = L;
      const ask = (p, l) => { const m = upTo(l), k = 2 ** m, tx = ((Math.floor(u * k) % k) + k) % k, ty = Math.floor(v * k); if (ty >= 0 && ty < k) p.mark(m, tx, ty, 900 - m * 30 - t * 20); };
      ask(this.dayTiles, L); if (L > BLUE) ask(this.dayTiles, BLUE);
      if (wantCloud) {
        const m = this.rim ? (Math.floor(u * 256) & 255) * 4 : -1, off = m < 0 ? 0 : v < 0.5 ? this.rim[m] - v : v - this.rim[m + 2];       // (how far past the picture's end: it is folded back there)
        if (off > 0) { const l = upTo(Math.min(L, cloudCap)), k = 2 ** l, tx = Math.floor((u + this.rim[m + (v < 0.5 ? 1 : 3)] * off) * k), ty = Math.floor((v < 0.5 ? v + 2 * off : v - 2 * off) * k); if (off < 0.09) this.cloudTiles.mark(l, ((tx % k) + k) % k, clamp(ty, 0, k - 1), 800 - l * 30); }
        else ask(this.cloudTiles, Math.min(L, cloudCap));
        if (this.belief) {                                  // (where the picture is missing, the squares it is borrowed from: orbit/earth.js, borrowed)
          const q = (clamp(Math.floor(v * 256), 0, 255) * 256 + (Math.floor(u * 256) & 255)) * 4; if (this.belief[q + 3] < 250) { const l = upTo(Math.min(L, cloudCap)), k = 2 ** l, tx = Math.floor((u + 0.31) * k), ty = Math.floor((this.belief[q + 2] ? v : 1 - v + (v < 0.5 ? -0.085 : 0.085)) * k); if (ty >= 0 && ty < k) this.cloudTiles.mark(l, ((tx % k) + k) % k, ty, 800 - l * 30); }
        }
      }
      if (wantNight && mu < 0.03) ask(this.nightTiles, Math.min(L, this.nightMax));
      if (this.landTiles && L > 3.5) ask(this.landTiles, clamp(L - 0.8, 0, 11));
      return mu;
    };
    const cast = (sx, sy) => {
      const rx = -e[8] + e[0] * sx + e[4] * sy, ry = -e[9] + e[1] * sx + e[5] * sy, rz = -e[10] + e[2] * sx + e[6] * sy, l = Math.sqrt(rx * rx + ry * ry + rz * rz), b = (P.x * rx + P.y * ry + P.z * rz) / l, q = b * b - c0;
      if (b >= 0 || q < 0) return null; const w = Math.sqrt(q), t = c0 / (w - b); return at(P.x + rx / l * t, P.y + ry / l * t, P.z + rz / l * t, t, w);
    };
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const mu = cast((i / nx * 2 - 1) * 1.04 * tan * aspect, (j / ny * 2 - 1) * 1.04 * tan); if (mu !== null) { hits++; sunlit += clamp((mu + 0.04) / 0.2, 0, 1); high += Math.max(mu, 0); } }
    { const b = c0 > 0 ? Math.sqrt(c0) : 0, r = b / d, f = 1 / d;          // round the limb
      const a = this._v.copy(P).multiplyScalar(1 / d), p = this._w.set(-a.z, 0, a.x); if (p.lengthSq() < 1e-6) p.set(1, 0, 0); p.normalize(); const qx = a.y * p.z - a.z * p.y, qy = a.z * p.x - a.x * p.z, qz = a.x * p.y - a.y * p.x;
      for (let i = 0; i < 72; i++) {
        const k = i / 72 * 2 * Math.PI, C = Math.cos(k) * r * 0.998, D = Math.sin(k) * r * 0.998, x = a.x * f + p.x * C + qx * D, y = a.y * f + p.y * C + qy * D, z = a.z * f + p.z * C + qz * D;
        const vx = x - P.x, vy = y - P.y, vz = z - P.z, s = -(vx * e[8] + vy * e[9] + vz * e[10]); if (s <= 0 || Math.abs(vx * e[0] + vy * e[1] + vz * e[2]) > s * tan * aspect * 1.05 || Math.abs(vx * e[4] + vy * e[5] + vz * e[6]) > s * tan * 1.05) continue;
        at(x, y, z, b, 0.06);
      } }
    this.sunlit = hits ? sunlit / hits : 1; this.sunUp = hits ? high / hits : 1; this.zWant = Math.round(top); this.deep = upTo(top) + 1; this.stats.tiles = this.dayTiles.tiles.size;
    if (this.tick % 300 === 0) for (const p of S.pyramids) p.trim();
    // more squares wanted than there is room for: a little softer until it fits
    const full = S.pyramids.some((p) => p.full === this.tick); if (full) this.zBias = Math.min(this.zBias + 0.1, 1.2); else if (this.zBias > 0 && this.dayTiles.free.length > this.dayTiles.layers * 0.25) this.zBias = Math.max(0, this.zBias - 0.02);
    let k = S.news && put ? [3, 4, 6, 10][this.grade] : 0; if (k) S.settle(k);
    while (this.poleIn.length && k-- > 0) { const [b, layer, cap, what] = this.poleIn.shift(); S.put(b, this.poles, layer); b.close?.(); cap[what] = true; }
  }
  // the squares a level's window has to hold: those of that level and of every sharper one
  box(z) {
    let r = null;
    for (let k = z; k < 18; k++) { const b = this.boxes[k]; if (b[2] < b[0]) continue; const f = 2 ** (z - k); r = r ? [Math.min(r[0], b[0] * f), Math.min(r[1], b[1] * f), Math.max(r[2], b[2] * f), Math.max(r[3], b[3] * f)] : [b[0] * f, b[1] * f, b[2] * f, b[3] * f]; }
    return r;
  }
  // the clouds give way as the camera comes down among them: thin ones first, all of them by 250 km
  thinOut(d) { const km = (d - 1) * 6371; return 1 - clamp(Math.log(km / 250) / Math.log(3200 / 250), 0, 1); }
  // the flight is on screen: what was still on order for the globe is dropped (it is asked for again when the globe comes back)
  // nobody looks at it, and the card needs the room (rest.js)
  sleep() { this.rest(); for (const p of this.set.pyramids) p.sleep(); }
  rest() { for (const l of [this.nasa, this.esri, this.high]) l.clear(); }
  // true when nothing more is on its way for the view as it stands
  get settled() { return ![this.nasa, this.esri, this.high].some((l) => l.busy || l.jobs.length) && !this.set.news; }
  get loading() { return this.nasa.busy + this.esri.busy + this.high.busy; }

  /* ---------------------------------------------------------------- the camera */
  // the point of the Earth in the middle of the picture (null if the middle is sky)
  centre(out) { return this.hit(0, 0, out); }
  // the point of the Earth under a place on the screen, x and y from -1 to 1
  hit(nx, ny, out = new THREE.Vector3()) {
    this._ray.setFromCamera({ x: nx, y: ny }, this.camera);
    return this._ray.ray.intersectSphere(this._s, out);
  }
  // free camera, for the film: where it is, what it looks at, which way is up, the lens
  pose(pos, look, up, fov) {
    const c = this.camera; c.position.copy(pos); c.up.copy(up); c.lookAt(look); c.fov = fov * Math.max(1, 1.25 / Math.max(c.aspect, 0.4)); this.fit();
  }
  fit() {
    const c = this.camera, d = c.position.length();
    c.near = Math.max((d - 1) * 0.25, 2e-5); c.far = d + 110; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  // the picking camera: straight down on (lat, lon) from `dist` Earth radii, north up; close in it tips forward a little
  aim() {
    const v = this.view, c = this.camera, p = dirOf(v.lat, v.lon, this._v);
    c.position.copy(p).multiplyScalar(v.dist); c.up.set(0, 1, 0); c.lookAt(0, 0, 0);
    c.fov = 30 * Math.max(1, 1.25 / Math.max(c.aspect, 0.4)); this.fit();
  }
  // every frame while a place is being picked
  update(dt) {
    const v = this.view, w = this.want;
    if (!this.held) {
      // let go of, it carries on and slows; left alone at a distance, it turns slowly of itself
      w.lon += this.vel.lon * dt; w.lat += this.vel.lat * dt;
      const f = Math.exp(-dt / 0.55); this.vel.lon *= f; this.vel.lat *= f;
      this.idle += dt;
      if (this.spin > 0 && !this.pick) w.lon += dt * 2.2 * this.spin * clamp((w.dist - 1.6) / 1.2, 0, 1);
    }
    // past the top or bottom it gives a little and comes back
    if (!this.held) { if (w.lat > 84) w.lat += (84 - w.lat) * Math.min(1, dt * 9); if (w.lat < -84) w.lat += (-84 - w.lat) * Math.min(1, dt * 9); }
    w.dist = clamp(w.dist, 1.0008, 5.2);
    const e = 1 - Math.exp(-dt / 0.09), ez = 1 - Math.exp(-dt / 0.14);
    let dl = w.lon - v.lon; dl -= Math.round(dl / 360) * 360;
    v.lon += dl * e; v.lat += (w.lat - v.lat) * e; v.dist *= Math.pow(w.dist / v.dist, ez);
    w.lon = v.lon + dl * (1 - e); v.lat = clamp(v.lat, -89, 89);
    this.aim();
  }
  // a drag of (dx, dy) screen pixels turns it under the hand
  drag(dx, dy, h, dt) {
    const v = this.want, k = (2 * Math.tan(this.camera.fov * D2R / 2) * (this.view.dist - 1)) / h / D2R;
    const dLon = -dx * k / Math.max(Math.cos(this.view.lat * D2R), 0.12), over = Math.max(Math.abs(v.lat) - 84, 0), dLat = dy * k / (1 + over * 0.6);
    v.lon += dLon; v.lat = clamp(v.lat + dLat, -89.5, 89.5);
    if (dt > 0) { const a = Math.min(1, dt / 0.06); this.vel.lon += (dLon / dt - this.vel.lon) * a; this.vel.lat += (dLat / dt - this.vel.lat) * a; }
    this.idle = 0; this.spin = 0;
  }
  // in or out by a factor, towards the place under the pointer
  zoom(f, nx = 0, ny = 0) {
    const w = this.want, d0 = w.dist, d1 = clamp(1 + (d0 - 1) * f, 1.0008, 5.2);
    const p = this.hit(nx, ny, this._w);
    if (p && f < 1) { const g = geoOf(p), k = 1 - (d1 - 1) / (d0 - 1); let dl = g.lon - w.lon; dl -= Math.round(dl / 360) * 360; w.lon += dl * k * 0.9; w.lat += (g.lat - w.lat) * k * 0.9; }
    w.dist = d1; this.spin = 0; this.idle = 0;
  }
  // travel to a place (the search, the list of ideas): alt in Earth radii above the ground
  flyTo(lat, lon, alt = 0.02) { this.want.lat = lat; this.want.lon = lon; this.want.dist = 1 + alt; this.vel.lon = this.vel.lat = 0; this.spin = 0; }
  jumpTo(lat, lon, dist) { Object.assign(this.view, { lat, lon, dist }); Object.assign(this.want, { lat, lon, dist }); this.vel.lon = this.vel.lat = 0; }
  // where a place on the Earth is on the screen, in pixels; null if it is round the back
  screen(lat, lon, w, h, out = {}) {
    const p = dirOf(lat, lon, this._v), c = this.camera.position;
    if (p.dot(c) < 1.0) return null;                                          // below the horizon from here
    p.project(this.camera); if (p.z > 1 || Math.abs(p.x) > 1.15 || Math.abs(p.y) > 1.15) return null;
    out.x = (p.x * 0.5 + 0.5) * w; out.y = (-p.y * 0.5 + 0.5) * h; return out;
  }
  get altKm() { return (this.view.dist - 1) * 6371; }

  /* ---------------------------------------------------------------- drawing */
  // look: { cloud, night, dim, find, stars, air, glint, flare } each 0..1 (dim = how much moonlight lies on the night side;
  // find = how far the night side is lit up for a camera that comes in close, so that a place can be found on it)
  render(w, h, look = {}, exposure = 1) {
    const r = this.renderer, c = this.camera, U = this.u, P = c.position, s = this.sun;
    if (c.aspect !== w / h) { c.aspect = w / h; c.updateProjectionMatrix(); }
    r.toneMappingExposure = exposure; this.prepare(); const go = this.begin(12); this.refine(h, look, go);
    if (!go) { r.clear(); return 0; }
    const now = performance.now(), dt = Math.min((now - this.last) / 1000, 0.2); this.last = now;
    const d = P.length(), alt = d - 1, sl = P.y / d, cl = Math.sqrt(Math.max(1 - sl * sl, 1e-12)), sn = cl > 1e-5 ? P.x / d / cl : 0, cs = cl > 1e-5 ? P.z / d / cl : 1, tan = Math.tan(c.fov * D2R / 2), e = c.matrixWorld.elements;
    // east, north and up under the camera
    const E = [cs, 0, -sn], N = [-sl * sn, cl, -sl * cs], Q = [cl * sn, sl, cl * cs], to = (v, x, y, z, k) => v.set((x * E[0] + z * E[2]) * k, (x * N[0] + y * N[1] + z * N[2]) * k, (x * Q[0] + y * Q[1] + z * Q[2]) * k);
    U.uWorld.value.set(E[0], N[0], Q[0], E[1], N[1], Q[1], E[2], N[2], Q[2]); U.uLat.value.set(sl, cl);
    to(U.uF.value, -e[8], -e[9], -e[10], 1); to(U.uR.value, e[0], e[1], e[2], tan * c.aspect); to(U.uU.value, e[4], e[5], e[6], tan);
    to(U.uSun.value, s.x, s.y, s.z, 1); to(U.uMoon.value, this.moonlight.x, this.moonlight.y, this.moonlight.z, 1);
    this.set.frame(this.u0, this.v0, this.deep, (z) => this.box(z)); this.set.flush();
    GRAIN.forEach(([f, a], i) => { const C = Math.cos(a) * f, D = Math.sin(a) * f, x = this.u0 * C - this.v0 * D, y = this.u0 * D + this.v0 * C; U.uGrain.value[i].set(x - Math.floor(x), y - Math.floor(y), C, D); });
    U.uPole.value.set(this.poleK[0], this.poleK[1]);
    // The camera sets itself by how much of what it sees is in sunlight, as a camera does: over the day side the stars and
    // most of the lights are lost; over the night it opens up until they show.
    const aim = 1 - THREE.MathUtils.smoothstep(this.sunlit, 0.03, 0.42); this.eyeN = this.eyeN === null || this.film ? aim : this.eyeN + (aim - this.eyeN) * (1 - Math.exp(-dt / 0.5));
    U.uEye.value.set(alt, alt * (2 + alt), this.pix, this.eyeN);
    const n = this.eyeN, near = 1 - clamp(Math.log(alt * 6371 / 120) / Math.log(2500 / 120), 0, 1), night = look.night ?? 1, dim = look.dim ?? 0;
    // (close in, with a low sun over all that is in view, it opens up too: a town at dusk must still be found)
    const open = Math.pow(clamp(0.62 / Math.max(this.sunUp, 0.05), 1, 6), 0.62 * near); this.openN = this.openN === undefined || this.film ? open : this.openN + (open - this.openN) * (1 - Math.exp(-dt / 0.5));
    // From 2,500 km down to 600 the night side is lit up until a place can be found on it. That light takes the place of the
    // moon's own, which stands high over one half of the night and low over the other; and the lights of the towns come
    // down with it, or a large city is one flat patch that hides its own coast.
    const lift = (look.find ?? 0) * (1 - THREE.MathUtils.smoothstep(Math.log(alt * 6371), Math.log(900), Math.log(3300)));
    U.uGain.value.set((1.27 + 0.38 * n) * this.openN, night * (0.35 + 1.15 * n) * (1 - 0.75 * Math.max(near, lift)), 1, 0.05 * n * (look.air ?? 1));
    U.uMoonCol.value.set(0.62, 0.80, 1.12).multiplyScalar((0.03 + 0.16 * dim) * (0.35 + 0.65 * n) * (1 + 2.6 * near * near) * Math.max(1 - lift, 0)); U.uDusk.value.set(0.70 * DUSK * lift, 0.90 * DUSK * lift, 1.32 * DUSK * lift, lift);
    const thin = this.thinOut(d); U.uCloud.value.set((look.cloud ?? 1) * this.cloudsIn() * (1 - THREE.MathUtils.smoothstep(thin, 0.80, 0.97)), 0.62 * thin * thin, Math.min(this.cloudMax, d > 1.9 && c.fov > 12 ? this.cloudWhole + 1 : 9), 6 / 6371);
    U.uDetail.value.set(BLUE, this.nightMax, 11, 2.2 * (look.glint ?? 1)); U.uFold.value = 0.5 - this.v0;
    // the sun: how much of it the Earth leaves clear
    const along = P.dot(s), b = this._v.copy(P).addScaledVector(s, -along).length(), seen = along > 0 ? 1 : THREE.MathUtils.smoothstep(b, 1.0, 1.012);
    U.uFlare.value.x = seen; U.uFlare.value.y = (look.flare ?? 1) * 0.9;
    // (with the sun itself in the picture no camera shows a star)
    const facing = -(e[8] * s.x + e[9] * s.y + e[10] * s.z), inView = seen * THREE.MathUtils.smoothstep(facing, Math.cos(Math.atan(tan * Math.hypot(1, c.aspect)) * 1.25), Math.cos(Math.atan(tan) * 0.9));
    this.sky.look(c, (look.stars ?? 0.6) * (0.03 + 1.3 * n * n) * (1 - 0.93 * inView), Math.max(1, this._size.y / 1000), 1.1 + n);
    if (this.plain.visible && this.earthAt) { U.uIn.value = clamp((now - this.earthAt) / 500, 0.02, 1); this.plain.visible = U.uIn.value < 1; }
    r.render(this.scene, c);
    return seen;
  }
}
