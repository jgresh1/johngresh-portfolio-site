// land.worker.js — what grows and lies on the ground, read from the OpenStreetMap vector tiles off the page's own thread.
//
// A zoom-14 square comes back as one small picture with four values a dot (trees.js and the ground's shader read it):
//   r   woods: how thickly trees stand there (255 a forest, less in parks, gardens and scrub)
//   g   what the ground is: 0 not known, 40 grass, 80 field, 120 rock or scree, 160 sand, 200 ice, 240 wetland
//   b   where no tree may stand: water, roads, railways, buildings, runways and their edges
//   a   hard paving: taxiways and aprons (255), roads (128)
// and, apart from it, where the lamps along the taxiways stand (fly/taxi.js), as a list of points.

class Pbf {
  constructor(buf) { this.b = buf; this.p = 0; this.end = buf.length; }
  varint() { const b = this.b; let v = 0, s = 1, c; do { c = b[this.p++]; v += (c & 127) * s; s *= 128; } while (c >= 128); return v; }
  skip(t) { if (t === 0) { while (this.b[this.p++] >= 128); } else if (t === 2) this.p += this.varint(); else if (t === 5) this.p += 4; else if (t === 1) this.p += 8; else throw new Error('pbf: wire type ' + t); }
}
const TD = new TextDecoder(), zig = (n) => (n >>> 1) ^ -(n & 1);
function readTile(u8, wanted) {
  const p = new Pbf(u8), layers = {};
  while (p.p < p.end) {
    const tag = p.varint(), t = tag & 7;
    if (tag >> 3 === 3 && t === 2) { const len = p.varint(), end = p.p + len, L = readLayer(p, end, wanted); if (L) layers[L.name] = L; p.p = end; } else p.skip(t);
  }
  return layers;
}
function readLayer(p, end, wanted) {
  const L = { name: '', extent: 4096, keys: [], values: [], feats: [] }, start = p.p;
  while (p.p < end) { const tag = p.varint(), t = tag & 7; if (tag >> 3 === 1 && t === 2) { const n = p.varint(); L.name = TD.decode(p.b.subarray(p.p, p.p + n)); p.p += n; break; } else p.skip(t); }
  if (!wanted.has(L.name)) return null;
  p.p = start;
  while (p.p < end) {
    const tag = p.varint(), f = tag >> 3, t = tag & 7;
    if (t !== 2) { if (f === 5 && t === 0) L.extent = p.varint(); else p.skip(t); continue; }
    const n = p.varint(), e = p.p + n;
    if (f === 2) L.feats.push([p.p, e]); else if (f === 3) L.keys.push(TD.decode(p.b.subarray(p.p, e))); else if (f === 4) L.values.push(value(p, e));
    p.p = e;
  }
  return L;
}
function value(p, end) {
  let v = null; const dv = new DataView(p.b.buffer, p.b.byteOffset);
  while (p.p < end) {
    const tag = p.varint(), f = tag >> 3, t = tag & 7;
    if (f === 1 && t === 2) { const n = p.varint(); v = TD.decode(p.b.subarray(p.p, p.p + n)); p.p += n; }
    else if (f === 2 && t === 5) { v = dv.getFloat32(p.p, true); p.p += 4; } else if (f === 3 && t === 1) { v = dv.getFloat64(p.p, true); p.p += 8; }
    else if ((f === 4 || f === 5) && t === 0) v = p.varint(); else if (f === 6 && t === 0) v = zig(p.varint()); else if (f === 7 && t === 0) v = p.varint() !== 0; else p.skip(t);
  }
  return v;
}
function feature(p, L, span) {
  const f = { type: 0, props: {}, rings: [] }; let at = -1, gEnd = -1;
  p.p = span[0];
  while (p.p < span[1]) {
    const tag = p.varint(), id = tag >> 3, t = tag & 7;
    if (id === 3 && t === 0) f.type = p.varint();
    else if (id === 2 && t === 2) { const n = p.varint(), e = p.p + n; while (p.p < e) { const k = p.varint(), v = p.varint(); f.props[L.keys[k]] = L.values[v]; } }
    else if (id === 4 && t === 2) { const n = p.varint(); at = p.p; gEnd = p.p + n; p.p = gEnd; } else p.skip(t);
  }
  if (at < 0) return f;
  p.p = at; let x = 0, y = 0, ring = null;
  while (p.p < gEnd) {
    const cmd = p.varint(), id = cmd & 7; let n = cmd >> 3;
    if (id === 1) while (n-- > 0) { x += zig(p.varint()); y += zig(p.varint()); ring = [x, y]; f.rings.push(ring); }
    else if (id === 2) while (n-- > 0) { x += zig(p.varint()); y += zig(p.varint()); ring.push(x, y); }
  }
  return f;
}

async function tile(url) {
  const res = await fetch(url, { mode: 'cors' });
  if (res.status === 204 || res.status === 404) return null;
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = await res.arrayBuffer(); let u8 = new Uint8Array(buf);
  if (u8[0] === 0x1f && u8[1] === 0x8b) u8 = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return u8;
}

let cv = null, cx = null, S = 0;
const clear = () => { cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.fillStyle = '#000'; cx.fillRect(0, 0, S, S); };
function area(f) { cx.beginPath(); for (const r of f.rings) { if (r.length < 6) continue; cx.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) cx.lineTo(r[i], r[i + 1]); cx.closePath(); } cx.fill('evenodd'); }
function line(f, w) { cx.lineWidth = w; cx.beginPath(); for (const r of f.rings) { cx.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) cx.lineTo(r[i], r[i + 1]); } cx.stroke(); }
const grab = (out, ch) => { const d = cx.getImageData(0, 0, S, S).data; for (let i = 0, p = 0; p < d.length; p += 4, i += 4) out[i + ch] = d[p]; };
const gray = (v) => `rgb(${v},${v},${v})`;

// how wide each kind of road is kept clear of trees, side to side (metres); the map gives a class, not a width
const ROAD = { motorway: 26, trunk: 20, primary: 14, secondary: 12, tertiary: 10, minor: 8, service: 6, track: 4, path: 2.5, rail: 9, transit: 7, pier: 4, ferry: 0, aerialway: 0 };
// how thickly the woods stand in each class of land
const WOOD = { wood: 255, forest: 255 };
const GROUND = { grass: 40, farmland: 80, rock: 120, sand: 160, ice: 200, wetland: 240, wood: 40 }, GROUND_SUB = { scrub: 100, shrubbery: 100, heath: 60, fell: 60, tundra: 60 };

// A lamp every 45 m along both sides of a taxiway, 12 m from its middle line (the map gives no width: a guess), and
// none where that is on an apron, a runway or another taxiway. In shares of the square, x and y by turns.
function taxiLamps(aero, m, ext) {
  const segs = [], pads = [], out = [], T = 10.5 * m, side = 12 * m, step = 45 * m;
  for (const f of aero) {
    const c = f.props.class;
    if (f.type === 3) { if (c !== 'taxiway' && c !== 'aerodrome') pads.push(f); continue; }
    if (f.type === 2 && (c === 'taxiway' || c === 'runway')) for (const r of f.rings) for (let i = 2; i < r.length; i += 2) segs.push([r[i - 2], r[i - 1], r[i] - r[i - 2], r[i + 1] - r[i - 1], c === 'runway' ? 34 * m : T]);
  }
  const taken = (x, y) => {
    if (x < 0 || y < 0 || x >= ext || y >= ext) return true;          // (the next square has it)
    for (const [ax, ay, dx, dy, w] of segs) { const L = dx * dx + dy * dy, t = L ? Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / L, 0), 1) : 0; if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < w) return true; }
    for (const f of pads) { let on = false; for (const r of f.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > y) !== (r[j + 1] > y) && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; if (on) return true; }
    for (let i = 0; i < out.length; i += 2) if (Math.hypot(out[i] * ext - x, out[i + 1] * ext - y) < 14 * m) return true;
    return false;
  };
  for (const f of aero) if (f.type === 2 && f.props.class === 'taxiway') for (const r of f.rings) {
    let left = step / 2;
    for (let i = 2; i < r.length; i += 2) {
      const dx = r[i] - r[i - 2], dy = r[i + 1] - r[i - 1], L = Math.hypot(dx, dy); if (!L) continue;
      for (; left < L; left += step) for (const s of [-side, side]) { const x = r[i - 2] + dx * left / L - dy / L * s, y = r[i - 1] + dy * left / L + dx / L * s; if (!taken(x, y)) out.push(x / ext, y / ext); }
      left -= L;
    }
  }
  return Float32Array.from(out);
}

self.onmessage = async (e) => {
  const { id, url, size, metres } = e.data;                         // metres: how wide the square is on the ground
  try {
    const u8 = await tile(url);
    if (!u8) { self.postMessage({ id, ok: true, empty: true }); return; }
    const layers = readTile(u8, new Set(['landcover', 'landuse', 'park', 'water', 'waterway', 'building', 'aeroway', 'transportation'])), p = new Pbf(u8);
    if (S !== size) { S = size; cv = new OffscreenCanvas(S, S); cx = cv.getContext('2d', { willReadFrequently: true }); }
    const out = new Uint8Array(S * S * 4), all = {};
    for (const n in layers) all[n] = layers[n].feats.map((s) => feature(p, layers[n], s));
    const ext = 4096, k = S / ext, m = ext / metres;                   // m: map units a metre
    const scale = () => cx.setTransform(k, 0, 0, k, 0, 0);
    /* woods */
    clear(); scale();
    for (const f of all.landuse || []) if (f.type === 3 && f.props.class === 'cemetery') { cx.fillStyle = gray(60); area(f); }
    for (const f of all.landcover || []) if (f.type === 3) {
      const c = f.props.class, s = f.props.subclass, v = WOOD[c] ?? (s === 'scrub' ? 110 : s === 'orchard' ? 140 : s === 'park' || s === 'garden' ? 70 : s === 'heath' ? 30 : s === 'wetland' || s === 'swamp' ? 60 : s === 'golf_course' ? 45 : -1);
      if (v >= 0) { cx.fillStyle = gray(v); area(f); }
    }
    grab(out, 0);
    /* the ground itself */
    clear(); scale();
    for (const f of all.landcover || []) if (f.type === 3) { const v = GROUND_SUB[f.props.subclass] ?? GROUND[f.props.class]; if (v) { cx.fillStyle = gray(v); area(f); } }
    grab(out, 1);
    /* no trees here */
    clear(); scale(); cx.fillStyle = cx.strokeStyle = '#fff'; cx.lineCap = cx.lineJoin = 'round';
    for (const f of all.water || []) if (f.type === 3) { area(f); line(f, 5 * m); }
    for (const f of all.waterway || []) if (f.type === 2) line(f, (f.props.class === 'river' ? 14 : 4) * m);
    for (const f of all.building || []) if (f.type === 3) { area(f); line(f, 6 * m); }
    for (const f of all.transportation || []) { if (f.type === 2) { if (f.props.brunnel === 'tunnel') continue; const w = ROAD[f.props.class] ?? 7; if (w) line(f, w * m); } else if (f.type === 3) area(f); }
    for (const f of all.aeroway || []) { if (f.type === 3) { area(f); line(f, 40 * m); } else if (f.type === 2) line(f, (f.props.class === 'runway' ? 190 : 60) * m); }
    grab(out, 2);
    /* paving */
    clear(); scale(); cx.lineCap = 'butt'; cx.lineJoin = 'round';
    cx.strokeStyle = cx.fillStyle = gray(128);
    for (const f of all.transportation || []) if (f.type === 2 && f.props.brunnel !== 'tunnel' && !['path', 'track', 'rail', 'transit', 'ferry', 'aerialway', 'pier'].includes(f.props.class)) line(f, Math.max((ROAD[f.props.class] ?? 6) * 0.62, 4) * m);
    cx.strokeStyle = cx.fillStyle = '#fff';
    for (const f of all.aeroway || []) { const c = f.props.class; if (f.type === 3 && (c === 'apron' || c === 'taxiway' || c === 'helipad')) area(f); else if (f.type === 2 && c === 'taxiway') line(f, 18 * m); }
    grab(out, 3);
    const lamps = taxiLamps(all.aeroway || [], m, ext);
    const kinds = {}; for (const f of all.landcover || []) { const q = f.props.class + '/' + f.props.subclass; kinds[q] = (kinds[q] || 0) + 1; }
    self.postMessage({ id, ok: true, land: out, size: S, lamps, kinds }, [out.buffer, lamps.buffer]);
  } catch (err) { self.postMessage({ id, ok: false, error: String(err.message || err) }); }
};
