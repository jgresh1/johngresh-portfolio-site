// maps.worker.js — reads OpenStreetMap vector tiles (OpenFreeMap, the OpenMapTiles layout) off the main thread and
// hands back what the game draws from them:
//
//   water      the tile's sea, lakes and rivers drawn into a small mask (sea 255, inland water 128)
//   buildings  every footprint as walls and a roof, by what kind of building it is, largest first (shapes.js does that);
//              or, asked for apart, the small parts on them (kit.js)
//   woods      where the map says trees stand, as a mask the page plants from
//   names      towns, suburbs and airfields in the tile
//
// A vector tile is a protocol-buffer file: layers of features, each a list of drawing commands in whole numbers on
// a 4096-wide grid. Nothing here touches the page, so a tile arriving cannot hold up a frame.

import { buildings } from './shapes.js?v=wf40';
import { gather, toner } from './photo.js?v=wf40';
import { inside } from './plan.js?v=wf40';
import { fill, sparse, lonely } from './fill.js?v=wf40';
import { region } from './regions.js?v=wf40';

/* ------------------------------------------------------------------ protocol buffers, just enough */
class Pbf {
  constructor(buf) { this.b = buf; this.p = 0; this.end = buf.length; }
  varint() {
    const b = this.b; let v = 0, s = 1, c;
    do { c = b[this.p++]; v += (c & 127) * s; s *= 128; } while (c >= 128);
    return v;
  }
  skip(type) {
    if (type === 0) { while (this.b[this.p++] >= 128); } else if (type === 2) this.p += this.varint(); else if (type === 5) this.p += 4; else if (type === 1) this.p += 8; else throw new Error('pbf: wire type ' + type);
  }
}
const TD = new TextDecoder();
const zig = (n) => (n >>> 1) ^ -(n & 1);

function readTile(u8, wanted) {
  const p = new Pbf(u8), layers = {};
  while (p.p < p.end) {
    const tag = p.varint(), f = tag >> 3, t = tag & 7;
    if (f === 3 && t === 2) {
      const len = p.varint(), end = p.p + len, L = readLayer(p, end, wanted);
      if (L) layers[L.name] = L;
      p.p = end;
    } else p.skip(t);
  }
  return layers;
}
function readLayer(p, end, wanted) {
  const L = { name: '', extent: 4096, keys: [], values: [], feats: [] }, start = p.p;
  // the name first: a layer nobody wants is not read at all
  while (p.p < end) {
    const tag = p.varint(), f = tag >> 3, t = tag & 7;
    if (f === 1 && t === 2) { const n = p.varint(); L.name = TD.decode(p.b.subarray(p.p, p.p + n)); p.p += n; break; } else p.skip(t);
  }
  if (!wanted.has(L.name)) return null;
  p.p = start;
  while (p.p < end) {
    const tag = p.varint(), f = tag >> 3, t = tag & 7;
    if (t !== 2) { if (f === 5 && t === 0) L.extent = p.varint(); else p.skip(t); continue; }
    const n = p.varint(), e = p.p + n;
    if (f === 2) L.feats.push([p.p, e]);
    else if (f === 3) L.keys.push(TD.decode(p.b.subarray(p.p, e)));
    else if (f === 4) L.values.push(readValue(p, e));
    p.p = e;
  }
  return L;
}
function readValue(p, end) {
  let v = null;
  const dv = new DataView(p.b.buffer, p.b.byteOffset);
  while (p.p < end) {
    const tag = p.varint(), f = tag >> 3, t = tag & 7;
    if (f === 1 && t === 2) { const n = p.varint(); v = TD.decode(p.b.subarray(p.p, p.p + n)); p.p += n; }
    else if (f === 2 && t === 5) { v = dv.getFloat32(p.p, true); p.p += 4; }
    else if (f === 3 && t === 1) { v = dv.getFloat64(p.p, true); p.p += 8; }
    else if ((f === 4 || f === 5) && t === 0) v = p.varint();
    else if (f === 6 && t === 0) v = zig(p.varint());
    else if (f === 7 && t === 0) v = p.varint() !== 0;
    else p.skip(t);
  }
  return v;
}
// one feature: its kind (1 point, 2 line, 3 area), its properties, and its rings as flat [x, y, x, y, ...] lists
function readFeature(p, L, span, withProps = true) {
  const f = { type: 0, props: {}, rings: [] };
  let geomAt = -1, geomEnd = -1;
  p.p = span[0];
  while (p.p < span[1]) {
    const tag = p.varint(), id = tag >> 3, t = tag & 7;
    if (id === 3 && t === 0) f.type = p.varint();
    else if (id === 2 && t === 2) { const n = p.varint(), e = p.p + n; while (p.p < e) { const k = p.varint(), v = p.varint(); if (withProps) f.props[L.keys[k]] = L.values[v]; } }
    else if (id === 4 && t === 2) { const n = p.varint(); geomAt = p.p; geomEnd = p.p + n; p.p = geomEnd; }
    else p.skip(t);
  }
  if (geomAt < 0) return f;
  p.p = geomAt;
  let x = 0, y = 0, ring = null;
  while (p.p < geomEnd) {
    const cmd = p.varint(), id = cmd & 7; let n = cmd >> 3;
    if (id === 1) { while (n-- > 0) { x += zig(p.varint()); y += zig(p.varint()); ring = [x, y]; f.rings.push(ring); } }
    else if (id === 2) { while (n-- > 0) { x += zig(p.varint()); y += zig(p.varint()); ring.push(x, y); } }
    else if (id === 7) { /* close: the ring ends where it began */ }
  }
  return f;
}
// twice the signed area of a ring; outer rings come out positive (the tile's y runs downwards)
function area2(r) { let a = 0; for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a; }

/* ------------------------------------------------------------------ fetching */
const cache = new Map();                    // 'z/x/y' -> bytes of the tile (a few dozen kept, for a second asking)
const KEEP = 32;
const coming = new Map();                   // 'z/x/y' -> the fetch still on its way
let fresh = false;                          // was the last tile handed out fetched just now (not taken from the store)
function tileBytes(url, key) {
  if (cache.has(key)) { const v = cache.get(key); cache.delete(key); cache.set(key, v); fresh = false; return Promise.resolve(v); }
  if (coming.has(key)) return coming.get(key).then((v) => { fresh = false; return v; });
  const p = fetchTile(url, key).finally(() => coming.delete(key));
  coming.set(key, p);
  return p.then((v) => { fresh = true; return v; });
}
async function fetchTile(url, key) {
  const lost = (e) => { throw Object.assign(e, { net: 1 }); }, res = await fetch(url, { mode: 'cors' }).catch(lost);          // (net 1: no connection, 2: the server is busy; see arrived in maps.js)
  if (res.status === 204 || res.status === 404) return null;                  // nothing there (open sea)
  if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { net: res.status >= 500 || res.status === 429 ? 2 : 0 });
  let buf = await res.arrayBuffer().catch(lost);
  let u8 = new Uint8Array(buf);
  if (u8[0] === 0x1f && u8[1] === 0x8b) u8 = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  cache.set(key, u8); if (cache.size > KEEP) cache.delete(cache.keys().next().value);
  return u8;
}

/* ------------------------------------------------------------------ water and woods: masks */
let cvs = null, ctx = null;
function canvas(size) {
  if (!cvs || cvs.width !== size) { cvs = new OffscreenCanvas(size, size); ctx = cvs.getContext('2d', { willReadFrequently: true }); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, size, size);
  return ctx;
}
function fillFeature(c, f) {
  c.beginPath();
  for (const r of f.rings) { if (r.length < 6) continue; c.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) c.lineTo(r[i], r[i + 1]); c.closePath(); }
  c.fill('evenodd');
}
function red(c, size) {
  const d = c.getImageData(0, 0, size, size).data, m = new Uint8Array(size * size);
  let any = 0; for (let i = 0, p = 0; i < m.length; i++, p += 4) { m[i] = d[p]; any |= d[p]; }
  return any ? m : null;
}
function waterMask(layers, size, u8) {
  const L = layers.water; if (!L || !L.feats.length) return null;
  const c = canvas(size), k = size / L.extent, p = new Pbf(u8);
  c.setTransform(k, 0, 0, k, 0, 0); c.globalCompositeOperation = 'lighten';
  const feats = L.feats.map((s) => readFeature(p, L, s)).filter((f) => f.type === 3);
  // inland water first, the sea over it
  c.fillStyle = 'rgb(128,128,128)'; for (const f of feats) if (f.props.class !== 'ocean') fillFeature(c, f);
  c.fillStyle = 'rgb(255,255,255)'; for (const f of feats) if (f.props.class === 'ocean') fillFeature(c, f);
  return red(c, size);
}
function woodMask(layers, size, u8) {
  const L = layers.landcover; if (!L || !L.feats.length) return null;
  const c = canvas(size), k = size / L.extent, p = new Pbf(u8);
  c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#fff';
  let n = 0;
  for (const s of L.feats) { const f = readFeature(p, L, s); if (f.type === 3 && f.props.class === 'wood') { fillFeature(c, f); n++; } }
  // buildings, water and roads are not woods, whatever the outline says
  c.fillStyle = '#000';
  for (const name of ['water', 'building', 'aeroway']) { const B = layers[name]; if (B) for (const s of B.feats) { const f = readFeature(p, B, s, false); if (f.type === 3) fillFeature(c, f); } }
  return n ? red(c, size) : null;
}

/* ------------------------------------------------------------------ names */
function names(layers, u8) {
  const out = [], p = new Pbf(u8);
  for (const [name, kind] of [['place', 0], ['aerodrome_label', 1]]) {
    const L = layers[name]; if (!L) continue;
    for (const s of L.feats) {
      const f = readFeature(p, L, s); if (f.type !== 1 || !f.rings.length) continue;
      const n = f.props['name:latin'] || f.props['name:en'] || f.props.name; if (!n) continue;
      out.push({ n, x: f.rings[0][0] / L.extent, y: f.rings[0][1] / L.extent, k: kind ? 'airfield' : f.props.class || '', r: f.props.rank ?? 99, c: kind ? f.props.icao || f.props.iata || '' : '' });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
const BUILT = ['building', 'landuse', 'poi', 'aeroway', 'transportation'];          // the layers buildings are made from
const BARE = ['water', 'waterway', 'landcover', 'place'];                               // and what else fill.js looks at
const MADE = new Map();                                                              // what fill.js made of a square, kept for when it is asked for again (the nearest few dozen)
async function made(key, feats, extent, width, geo, plan, view, least) {
  if (MADE.has(key)) return MADE.get(key);
  const wx = Array.isArray(width) ? width[0] : width, wz = Array.isArray(width) ? width[1] : width, R = region(geo.lat, geo.lon), lone = lonely(R, geo.lat, geo.lon), need = sparse(feats, extent, wx, lone && least < 7); if (!need) return null;
  const p = plan.n === view?.W / 256 ? view : await gather(plan.urls, plan.n, 9000, 1); if (!p) return null;         // (no photograph, no guess)
  const list = fill(feats, extent, wx, wz, p, geo, R, 4, lone, need === 2); MADE.set(key, list); if (MADE.size > 60) MADE.delete(MADE.keys().next().value);
  return list;
}
// Squares of buildings are made one at a time, with a breath before each: word that their place has been left behind (`drop`,
// maps.js) gets in between, and those still waiting are not made. (Ten of them kept the next town waiting for seconds.)
const left = new Set(); let gate = Promise.resolve();
self.onmessage = async (e) => {
  if (e.data.drop) { for (const id of e.data.drop) left.add(id); return; }
  const { id, url, key, want, size = 512, width = 2000, least = 0, kit = false, geo = null, photo = null } = e.data;
  try {
    const u8 = await tileBytes(url, key), wasFresh = fresh, view = photo && u8 ? await gather(photo.urls, photo.n) : null;
    if (want.buildings) {
      const before = gate; let open; gate = new Promise((r) => { open = r; }); await before; await new Promise((r) => setTimeout(r)); queueMicrotask(open);        // (the next one's turn comes when this one is made, or waits for the network)
      if (left.delete(id)) return;
    }
    const out = { id, ok: true, empty: !u8, fresh: wasFresh }, move = [];
    if (u8) {
      const need = new Set();
      if (want.water) need.add('water');
      if (want.buildings) for (const n of photo?.plan ? BUILT.concat(BARE) : BUILT) need.add(n);
      if (want.woods) { need.add('landcover'); need.add('water'); need.add('building'); need.add('aeroway'); }
      if (want.names) { need.add('place'); need.add('aerodrome_label'); }
      const layers = readTile(u8, need);
      out.bytes = u8.length;
      if (want.water) { out.water = waterMask(layers, size, u8); if (out.water) move.push(out.water.buffer); }
      if (want.woods) { out.woods = woodMask(layers, want.woods, u8); if (out.woods) move.push(out.woods.buffer); }
      if (want.names) out.names = names(layers, u8);
      if (want.buildings && (layers.building || photo?.plan)) {
        // the outlines, and what else in the tile says what each building is: the land it stands on, the markers in it
        const p = new Pbf(u8), feats = {};
        for (const n of BUILT.concat(BARE)) { const L = layers[n]; if (L && need.has(n)) feats[n] = L.feats.map((s) => readFeature(p, L, s)); }
        const extent = (layers.building || layers.transportation || layers.landuse)?.extent || 4096, extra = photo?.plan ? await made(key, feats, extent, width, geo, photo.plan, view, least) : null;
        const b = buildings(feats, extent, width, least, geo || {}, { kit, tone: view && toner(view, inside), extra });
        if (b && b.bad) console.warn('buildings', key, b.bad, 'could not be shaped and were built plain');
        if (b) { out[kit ? 'kit' : 'buildings'] = b; for (const v of Object.values(b)) if (ArrayBuffer.isView(v)) move.push(v.buffer); }
      }
    }
    self.postMessage(out, move);
  } catch (err) { if (!err?.net) cache.delete(key); self.postMessage({ id, ok: false, net: err?.net || 0, error: String(err?.message || err) }); }
};
