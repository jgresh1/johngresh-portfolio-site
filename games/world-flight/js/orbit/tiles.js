// tiles.js — the pictures the Earth from space is drawn from (globe.js), kept on the graphics card so that one pass
// over the screen can read any of them at any place.
//
// Four kinds of picture, each a pyramid of squares in the usual web map: the ground, the clouds, the city lights and
// the lie of the land. Each pyramid is one stack of 256 x 256 layers. A small table (tIndex) says, for a window of
// 32 x 32 squares at every level, which layer holds that square, or, if it has not arrived, which coarser one stands
// in for it. The shader looks the square up, so there are no pieces of globe to meet edge to edge: no seams, no two
// levels fighting for the same dots, and a finer picture is let in over a third of a second instead of popping.
import * as THREE from 'three';

export const LEVELS = 18, WIN = 32;                        // levels 0 to 17; squares across a level's window
const BASE = Array.from({ length: LEVELS + 1 }, (_, z) => (4 ** z - 1) / 3);
export const keyOf = (z, x, y) => BASE[z] + y * 2 ** z + x;

const WAIT = 0, LOADING = 1, READY = 2, EMPTY = 3;
export const STATE = { WAIT, LOADING, READY, EMPTY };
const FADE = 0.35;                                         // seconds a finer picture takes to come in

// A queue for each server: the browser would hold more, but NASA's turns some away when many arrive together, and what
// is not wanted any more should not be in front of what is.
export class Line {
  constructor(most) { this.most = most; this.busy = 0; this.jobs = []; this.off = false; }
  add(pri, run, still, drop) { this.jobs.push({ pri, run, still, drop }); this.pump(); }
  // let go of the squares not yet begun
  clear() { this.jobs = this.jobs.filter((j) => { if (j.drop) j.drop(); return !j.drop; }); }
  pump() {
    if (this.off) return;
    while (this.busy < this.most && this.jobs.length) {
      let b = 0; for (let i = 1; i < this.jobs.length; i++) if (this.jobs[i].pri > this.jobs[b].pri) b = i;
      const j = this.jobs[b]; this.jobs[b] = this.jobs[this.jobs.length - 1]; this.jobs.pop();
      if (j.still && !j.still()) continue;
      this.busy++; Promise.resolve().then(j.run).catch(() => {}).finally(() => { this.busy--; this.pump(); });
    }
  }
}

export class Pyramid {
  // fetch(z, x, y): the square as an ImageBitmap; null when there is none and never will be; undefined when it did not come
  constructor(set, slot, { max, layers, fetch, line, colour = true, paint = null, keep = 1 }) {
    Object.assign(this, { set, slot, max, fetch, line, paint, keepZ: keep });
    this.tiles = new Map(); this.dirty = true; this.failed = 0; this.got = 0; this.here = [];
    const cap = Math.min(layers, set.maxLayers); this.layers = cap; this.free = Array.from({ length: cap }, (_, i) => cap - 1 - i);
    if (paint) {
      this.target = new THREE.WebGLArrayRenderTarget(256, 256, cap, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
      this.tex = this.target.texture;
    } else {
      this.tex = new THREE.DataArrayTexture(null, 256, 256, cap);
      this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; this.tex.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      this.tex.source.dataReady = false; this.tex.needsUpdate = true;           // (the room is set aside; the squares are put in one by one)
    }
    this.uniform = { value: this.tex };
  }
  tile(z, x, y) {
    const k = keyOf(z, x, y); let t = this.tiles.get(k);
    if (!t) { t = { k, z, x, y, s: WAIT, layer: -1, born: 0, used: -1, bmp: null, tries: 0, keep: z <= this.keepZ }; this.tiles.set(k, t); }
    return t;
  }
  // wanted for the view being worked out: this square and everything above it
  mark(z, x, y, pri) {
    const tick = this.set.tick;
    for (let l = z; l >= 0; l--, x >>= 1, y >>= 1) {
      const t = this.tile(l, x, y); if (t.used === tick) return;
      t.used = tick;
      if (t.s === WAIT) this.ask(t, pri + (z - l) * 40 + (l < 3 ? 400 : 0));
    }
  }
  ask(t, pri) {
    t.s = LOADING;
    // (a square asked for a while ago that no view has wanted since is let go before it costs anything)
    const still = () => { if (t.keep || this.set.tick - t.used < 90) return true; t.s = WAIT; return false; };
    this.line(t.z).add(pri, async () => {
      let b; try { b = await this.fetch(t.z, t.x, t.y); } catch { b = undefined; }
      if (b) { t.bmp = b; this.here.push(t); this.got++; this.set.news = true; return; }
      if (b === null) { t.s = EMPTY; return; }
      if (++t.tries < 4) { setTimeout(() => { t.s = WAIT; if (t.keep || this.set.tick - t.used < 240) this.ask(t, pri + 60); }, 700 * t.tries); return; }
      this.failed++; t.s = EMPTY;
    }, still, () => { t.s = WAIT; });
  }
  room() {
    if (this.free.length) return this.free.pop();
    let old = null; for (const t of this.tiles.values()) if (t.s === READY && !t.keep && (!old || t.used < old.used)) old = t;
    if (!old || old.used >= this.set.tick - 1) return -1;                        // everything on the card is on screen
    old.s = WAIT; const l = old.layer; old.layer = -1; this.tiles.delete(old.k); this.dirty = true;
    return l;
  }
  // put a few of the squares that have arrived on the card
  settle(n) {
    if (this.paint && this.set.hold) return n;                                   // (its painter is still being built)
    const most = n;
    while (n > 0 && this.here.length) {
      let b = 0; for (let i = 1; i < this.here.length; i++) if (this.here[i].z < this.here[b].z) b = i;
      const t = this.here[b]; this.here[b] = this.here[this.here.length - 1]; this.here.pop();
      const l = this.room();
      if (l < 0) { t.bmp.close?.(); t.bmp = null; t.s = WAIT; this.full = this.set.tick; continue; }
      if (this.paint) this.paint(t, this.target, l, this); else this.set.put(t.bmp, this.tex, l);
      t.bmp.close?.(); t.bmp = null; t.layer = l; t.s = READY; t.born = this.set.now; this.dirty = true; n--;
    }
    this.more = this.paint?.finish ? this.paint.finish(this.target, this, most) : false;
    return n;
  }
  trim() { if (this.tiles.size > 3000) for (const t of this.tiles.values()) if (t.s !== READY && t.s !== LOADING && !t.keep && t.used < this.set.tick - 600) this.tiles.delete(t.k); }
  // the table for this pyramid, as deep as the view goes (an entry: the layer, the level it is of, how far it has come in)
  index() {
    const { cells, wins, top } = this.set, now = this.set.now, W2 = WIN * WIN, from = this.slot * LEVELS, by = this.byZ || (this.byZ = Array.from({ length: LEVELS }, () => [])), deep = Math.min(top, this.max);
    for (const a of by) a.length = 0;
    let fading = false;
    for (const t of this.tiles.values()) if (t.s === READY) by[t.z].push(t);
    for (let z = 0; z <= deep; z++) {
      const o = (from + z) * W2, w = wins[z], n = 2 ** z, wide = Math.min(WIN, n);
      if (z === 0) cells.fill(0, o, o + W2);
      else {                                               // first what the level above has there, then this level's own over it
        const p = (from + z - 1) * W2, v = wins[z - 1], round = z <= 6 ? 2 ** (z - 1) - 1 : -1;
        for (let j = 0; j < wide; j++) {
          const b = ((w.y + j) >> 1) - v.y, q = o + j * WIN; if (b < 0 || b >= WIN) { cells.fill(0, q, q + wide); continue; }
          for (let i = 0; i < wide; i++) { const a = (((w.x + i) >> 1) - v.x) & round; cells[q + i] = a >= 0 && a < WIN ? cells[p + b * WIN + a] : 0; }
        }
      }
      for (const t of by[z]) {
        const a = (((t.x - w.x) % n) + n) % n, b = t.y - w.y; if (a >= WIN || b < 0 || b >= WIN) continue;
        const f = t.keep && z === 0 ? 1 : Math.min(1, (now - t.born) / FADE); if (f < 1) fading = true;
        cells[o + b * WIN + a] = t.layer | (z << 11) | (Math.round(f * 255) << 16) | (1 << 24);
      }
      this.set.table.addLayerUpdate(from + z);
    }
    this.dirty = fading; this.set.table.needsUpdate = true;
  }
  get idle() { return !this.here.length; }
  // let go of every square and of the room for them on the card; what the next view wants is asked for again (the
  // browser has it cached)
  sleep() {
    for (const t of this.tiles.values()) { if (t.s === READY || t.bmp) t.s = WAIT; t.bmp?.close?.(); t.bmp = null; t.layer = -1; t.tries = 0; }
    this.here.length = 0; for (const [k, t] of this.tiles) if (t.s === WAIT && !t.keep) this.tiles.delete(k);
    this.free = Array.from({ length: this.layers }, (_, i) => this.layers - 1 - i); this.dirty = true;
    if (this.paint) this.target.dispose(); else { this.tex.dispose(); this.tex.needsUpdate = true; }
  }
}

export class TileSet {
  constructor(renderer, slots) {
    this.renderer = renderer; this.tick = 0; this.now = 0; this.pyramids = []; this.wins = Array.from({ length: LEVELS }, () => ({ x: 0, y: 0 }));
    this.maxLayers = renderer.capabilities.isWebGL2 === false ? 256 : renderer.getContext().getParameter(renderer.getContext().MAX_ARRAY_TEXTURE_LAYERS);
    this.data = new Uint8Array(WIN * WIN * 4 * LEVELS * slots); this.cells = new Uint32Array(this.data.buffer); this.top = 2;
    this.table = new THREE.DataArrayTexture(this.data, WIN, WIN, LEVELS * slots);
    this.table.format = THREE.RGBAIntegerFormat; this.table.type = THREE.UnsignedByteType; this.table.magFilter = this.table.minFilter = THREE.NearestFilter; this.table.needsUpdate = true;
    this.uniforms = { tIndex: { value: this.table }, uWin: { value: Array.from({ length: LEVELS }, () => new THREE.Vector4()) } };
    this._src = new THREE.Texture(); this._at = new THREE.Vector3(); this.news = false;
  }
  add(o) { const p = new Pyramid(this, this.pyramids.length, o); this.pyramids.push(p); return p; }
  put(bmp, dst, layer) { this._src.image = bmp; this.renderer.copyTextureToTexture(this._src, dst, null, this._at.set(0, 0, layer)); this._src.image = null; }
  settle(n) { for (const p of this.pyramids) n = p.settle(n); this.news = this.pyramids.some((p) => p.here.length || p.more); }
  // Put the windows round what the view shows. at: the place under the camera on the whole map (0..1 each way);
  // box(z): the squares the view needs at a level, [x0, y0, x1, y1] counted from that place's own column, or null.
  // top: the deepest level the view asks for.
  frame(u, v, top, box) {
    top = Math.min(LEVELS - 1, Math.max(top, 5)); if (top > this.top) for (const p of this.pyramids) p.dirty = true; this.top = top;
    for (let z = 0; z < LEVELS; z++) {
      const n = 2 ** z, w = this.wins[z], U = this.uniforms.uWin.value[z]; let bx = 0, by = 0;
      if (z > 5) {
        const b = box(z), cx = b ? (b[0] + b[2]) / 2 : u * n, cy = b ? (b[1] + b[3]) / 2 : v * n;
        // (moved only when what is needed comes near the edge: the table need not be made again for every step)
        bx = w.x; by = w.y; const lo = 3, hi = WIN - 4, x0 = b ? b[0] : cx, x1 = b ? b[2] : cx, y0 = b ? b[1] : cy, y1 = b ? b[3] : cy;
        if (x0 - bx < lo || x1 - bx > hi) bx = Math.floor(cx) - WIN / 2;
        if (y0 - by < lo || y1 - by > hi) by = Math.floor(cy) - WIN / 2;
      }
      if (bx !== w.x || by !== w.y) { w.x = bx; w.y = by; for (const p of this.pyramids) p.dirty = true; }
      U.set(u * n - bx, v * n - by, bx, by);
    }
  }
  flush() { for (const p of this.pyramids) if (p.dirty) p.index(); }
}

// The same in the shader. `dm`: how far the point is from the place under the camera on the whole map (the Earth's girth = 1).
export const TILES_GLSL = /* glsl */`
precision highp usampler2DArray; precision highp sampler2DArray;
uniform highp usampler2DArray tIndex; uniform vec4 uWin[ ${LEVELS} ];
struct Spot { vec3 at; vec3 up; float in1; float ok; vec3 by; float lean, share, size; };
// the square a point lies in at a level: where it is on the stack (at), the same in the next coarser picture while the
// finer one is still coming in (up, in1)
void spotRaw( int slot, int z, vec2 dm, out vec3 at, out float f, out float ok, out int rz ) {
  vec2 T = uWin[ z ].xy + dm * exp2( float( z ) ), fl = floor( T ); ivec2 c = ivec2( fl );
  if ( z <= 5 ) c.x = c.x & ( ( 1 << z ) - 1 );
  uvec4 e = ( c.x < 0 || c.y < 0 || c.x >= ${WIN} || c.y >= ${WIN} ) ? uvec4( 0u ) : texelFetch( tIndex, ivec3( c, slot * ${LEVELS} + z ), 0 );
  rz = int( e.g >> 3u ); int d = z - rz; ivec2 a = c + ivec2( uWin[ z ].zw );
  at = vec3( ( vec2( a & ( ( 1 << d ) - 1 ) ) + ( T - fl ) ) / float( 1 << d ), float( e.r + ( ( e.g & 7u ) << 8u ) ) );
  f = float( e.b ) / 255.0; ok = float( e.a );
}
Spot spotAt( int slot, int z, vec2 dm ) {
  Spot s; int rz; spotRaw( slot, z, dm, s.at, s.in1, s.ok, rz );
  if ( s.ok < 0.5 && z > 5 ) spotRaw( slot, 5, dm, s.at, s.in1, s.ok, rz );
  s.up = s.at; s.lean = 9.0; s.share = 0.0;
  if ( s.in1 < 1.0 && rz > 0 ) { float f, ok; int r2; spotRaw( slot, rz - 1, dm, s.up, f, ok, r2 ); if ( ok < 0.5 ) s.up = s.at; }
  s.size = exp2( - float( rz ) - 8.0 ); return s;
}
// The card blends a square's dots with each other but not with the next square's, which leaves a step at every edge, and
// the step flickers as the globe turns. Close to an edge, (by) is the place just across it and (lean) how many dots off
// it is. Only for what is seen as itself: every use of this makes the shader slower to build.
Spot spotEdge( int slot, int z, vec2 dm ) {
  Spot s = spotAt( slot, z, dm ); vec2 e = s.at.xy * 256.0, o = min( e, 256.0 - e ); float n = min( o.x, o.y );
  if ( n < 1.5 && s.ok > 0.5 ) {
    vec2 way = o.x < o.y ? vec2( e.x < 128.0 ? -1.0 : 1.0, 0.0 ) : vec2( 0.0, e.y < 128.0 ? -1.0 : 1.0 ); float f, ok; int r2;
    spotRaw( slot, z, dm + way * ( n + 0.02 ) * s.size, s.by, f, ok, r2 ); s.lean = n; s.share = f * ok;
  }
  return s;
}
vec4 look( sampler2DArray t, Spot s ) {
  vec4 c = textureLod( t, s.at, 0.0 ); if ( s.lean < 0.5 && s.share > 0.0 ) c = mix( c, textureLod( t, s.by, 0.0 ), ( 0.5 - s.lean ) * s.share );
  if ( s.in1 < 1.0 ) c = mix( textureLod( t, s.up, 0.0 ), c, s.in1 );
  return c * s.ok;
}
// a picture enlarged past its own dots: four reads that draw a smooth curve through them, so no squares show
vec4 soft( sampler2DArray t, vec3 at ) {
  vec2 p = at.xy * 256.0 - 0.5, i = floor( p ), f = p - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w3 = f * f * f / 6.0, w1 = ( 4.0 - 6.0 * f * f + 3.0 * f * f * f ) / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3, u = ( i - 0.5 + w1 / a ) / 256.0, v = ( i + 1.5 + w3 / b ) / 256.0;
  return ( textureLod( t, vec3( u, at.z ), 0.0 ) * a.x + textureLod( t, vec3( v.x, u.y, at.z ), 0.0 ) * b.x ) * a.y
       + ( textureLod( t, vec3( u.x, v.y, at.z ), 0.0 ) * a.x + textureLod( t, vec3( v, at.z ), 0.0 ) * b.x ) * b.y;
}
vec4 lookSoft( sampler2DArray t, Spot s ) {
  vec4 c = soft( t, s.at ); if ( s.lean < 1.5 && s.share > 0.0 ) c = mix( c, soft( t, s.by ), ( 0.5 - s.lean / 3.0 ) * s.share );
  if ( s.in1 < 1.0 ) c = mix( soft( t, s.up ), c, s.in1 ); return c * s.ok;
}
`;
