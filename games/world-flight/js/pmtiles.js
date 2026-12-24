// pmtiles.js — reads single map tiles out of one very large file on a web server (the PMTiles format, version 3), by
// asking for just the bytes of each. Such a file starts with a short header, then lists of where every tile lies; a
// list can point to further lists. Tiles are numbered along a Hilbert curve, so neighbours lie close together in the
// file. Format: github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md
//
// Not in use: nothing imports it. It was written to read a fuller set of building outlines than the map has, and the
// one public file of them (Overture Maps) is offered for looking at the data only, not to run a game from. It is kept
// for a file of one's own on one's own server.

const gunzip = async (buf) => new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const unpack = (buf, how) => { if (how === 2) return gunzip(buf); if (how === 1 || how === 0) return Promise.resolve(new Uint8Array(buf)); throw new Error('pmtiles: packed in a way a page cannot read (' + how + ')'); };

// the number of tile z/x/y along the curve, all levels above it counted first
export function tileId(z, x, y) {
  let id = (4 ** z - 1) / 3;
  for (let s = 2 ** (z - 1); s >= 1; s /= 2) {
    const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0;
    id += s * s * ((3 * rx) ^ ry);
    if (!ry) { if (rx) { x = s - 1 - (x & (s - 1)); y = s - 1 - (y & (s - 1)); } else { x &= s - 1; y &= s - 1; } const t = x; x = y; y = t; } else { x &= s - 1; y &= s - 1; }
  }
  return id;
}

function readList(u8) {
  let p = 0; const vi = () => { let v = 0, m = 1, c; do { c = u8[p++]; v += (c & 127) * m; m *= 128; } while (c >= 128); return v; };
  const n = vi(), L = { id: new Float64Array(n), run: new Uint32Array(n), len: new Uint32Array(n), at: new Float64Array(n), n };
  let last = 0; for (let i = 0; i < n; i++) L.id[i] = last += vi();
  for (let i = 0; i < n; i++) L.run[i] = vi();
  for (let i = 0; i < n; i++) L.len[i] = vi();
  for (let i = 0; i < n; i++) { const v = vi(); L.at[i] = v === 0 && i > 0 ? L.at[i - 1] + L.len[i - 1] : v - 1; }
  return L;
}
function find(L, id) {
  let lo = 0, hi = L.n - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (L.id[m] === id) return m; if (L.id[m] < id) lo = m + 1; else hi = m - 1; }
  return hi >= 0 && (L.run[hi] === 0 || id - L.id[hi] < L.run[hi]) ? hi : -1;
}

export class PMTiles {
  constructor(url) { this.url = url; this.head = null; this.lists = new Map(); this.asked = 0; this.bytes = 0; }
  async range(at, len) {
    const r = await fetch(this.url, { headers: { Range: `bytes=${at}-${at + len - 1}` }, mode: 'cors' });
    if (r.status !== 206) throw new Error('pmtiles: HTTP ' + r.status);        // (a whole-file answer would be the entire Earth)
    const b = await r.arrayBuffer(); this.asked++; this.bytes += b.byteLength; return b;
  }
  open() {
    return (this.head ??= this.range(0, 16384).then(async (buf) => {
      const d = new DataView(buf), u = (o) => Number(d.getBigUint64(o, true));
      if (d.getUint32(0, true) !== 0x544d5021 && String.fromCharCode(...new Uint8Array(buf, 0, 7)) !== 'PMTiles') throw new Error('pmtiles: not such a file');
      if (d.getUint8(7) !== 3) throw new Error('pmtiles: version ' + d.getUint8(7));
      const H = { root: u(8), rootLen: u(16), meta: u(24), metaLen: u(32), leaf: u(40), data: u(56), lists: d.getUint8(97), tiles: d.getUint8(98), type: d.getUint8(99), minZ: d.getUint8(100), maxZ: d.getUint8(101) };
      H.top = readList(await unpack(buf.slice(H.root, H.root + H.rootLen), H.lists));
      return H;
    }).catch((e) => { this.head = null; throw e; }));
  }
  list(at, len, how) {
    const k = at; let p = this.lists.get(k);
    if (p) { this.lists.delete(k); this.lists.set(k, p); return p; }                  // (most lately used last)
    p = this.range(at, len).then((b) => unpack(b, how)).then(readList); p.catch(() => this.lists.delete(k));
    this.lists.set(k, p); if (this.lists.size > 24) this.lists.delete(this.lists.keys().next().value);
    return p;
  }
  // the tile's bytes, unpacked; null where the file has none
  async tile(z, x, y) {
    const H = await this.open(); if (z < H.minZ || z > H.maxZ) return null;
    const id = tileId(z, x, y); let L = H.top;
    for (let depth = 0; depth < 4; depth++) {
      const i = find(L, id); if (i < 0) return null;
      if (L.run[i] > 0) { const b = await this.range(H.data + L.at[i], L.len[i]); return unpack(b, H.tiles); }
      L = await this.list(H.leaf + L.at[i], L.len[i], H.lists);
    }
    return null;
  }
  async about() { const H = await this.open(); return JSON.parse(new TextDecoder().decode(await unpack(await this.range(H.meta, H.metaLen), H.lists))); }
}
