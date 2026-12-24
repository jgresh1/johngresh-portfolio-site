// maps.js — what the game takes from OpenStreetMap, anywhere: water outlines for the ground, every building as a
// block, and the names of places. The tiles are read and turned into arrays off the main thread (maps.worker.js).
//
//   Maps      asks for tiles, a few at a time, nearest first; keeps the names it has seen
// (The buildings themselves are kept and drawn by city.js.)
import { tileLon, tileLat, wrapX } from './geo.js';
import { mapReady, mapUrl, NET } from './net.js';

const MASK = { 7: 1024, 10: 2048, 14: 512 };       // dots across a water mask at each level it is drawn at

export class Maps {
  constructor({ workers = 2 } = {}) {
    this.jobs = new Map(); this.queue = []; this.busy = 0; this.next = 1; this.max = 14;
    this.names = new Map();                    // 'name|lat|lon' -> { n, lat, lon, k (kind), r (rank), c (code) }
    this.namesRev = 0; this.stats = { tiles: 0, bytes: 0, failed: 0 }; this.maskMax = 2048;
    this.workers = Array.from({ length: workers }, () => { const w = new Worker(new URL('./maps.worker.js?v=wf31', import.meta.url), { type: 'module' }); w.onmessage = (e) => this.arrived(e.data); w.onerror = (e) => console.warn('map worker', e.message); return w; });
    this.ready = mapReady();
  }

  // one tile, read for what `want` names ({ water, buildings, woods, names }); pri: larger goes first
  ask(z, x, y, want, opts = {}, pri = 0) {
    return new Promise((resolve) => {
      const id = this.next++;
      this.queue.push({ id, z, x, y, want, opts, pri, resolve, tries: 0 });
      this.pump();
    });
  }
  async pump() {
    if (!(await this.ready)) { for (const j of this.queue.splice(0)) j.resolve(null); return; }
    while (this.busy < this.max && this.queue.length) {
      let bi = 0; for (let i = 1; i < this.queue.length; i++) if (this.queue[i].pri > this.queue[bi].pri) bi = i;
      const j = this.queue.splice(bi, 1)[0];
      if (j.cancelled?.()) { j.resolve(null); continue; }
      this.send(j);
    }
  }
  send(j) {
    this.busy++; this.jobs.set(j.id, j);
    this.workers[Math.abs(j.x * 31 + j.y * 17 + j.z) % this.workers.length].postMessage({ id: j.id, url: mapUrl(j.z, j.x, j.y), key: `${j.z}/${wrapX(j.x, j.z)}/${j.y}`, want: j.want, ...j.opts });
  }
  arrived(m) {
    const j = this.jobs.get(m.id); if (!j) return;
    this.jobs.delete(m.id); this.busy--;
    if (!m.ok) {
      // a dropped connection gets two more goes, then the tile is done without
      if (++j.tries <= 2) { setTimeout(() => { this.send(j); }, 600 * j.tries); return; }
      this.stats.failed++; NET.fails++; console.warn('map tile', j.z, j.x, j.y, m.error); j.resolve(null);
    } else {
      if (m.fresh) { this.stats.tiles++; this.stats.bytes += m.bytes || 0; NET.map++; }
      if (m.names) this.keep(j.z, j.x, j.y, m.names);
      j.resolve(m);
    }
    this.pump();
  }
  keep(z, x, y, list) {
    for (const n of list) {
      const lat = tileLat(y + n.y, z), lon = tileLon(wrapX(x, z) + n.x, z);
      if (n.x < 0 || n.x >= 1 || n.y < 0 || n.y >= 1) continue;                // the tile's margin belongs to its neighbour
      const k = `${n.n}|${lat.toFixed(2)}|${lon.toFixed(2)}`, had = this.names.get(k);
      if (!had || n.r < had.r) this.names.set(k, { n: n.n, lat, lon, k: n.k, r: n.r, c: n.c, z });
    }
    this.namesRev++;
  }

  // the water outlines over a ground tile, as terrain.js asks for them
  water = async (z, x, y) => {
    const size = Math.min(MASK[z] || 512, this.maskMax), m = await this.ask(z, x, y, { water: true, names: z < 14 }, { size }, 100 - z);
    if (!m || m.empty) return null;                            // nothing known: the coarser mask above stays
    return m.water ? { mask: m.water, size } : { mask: new Uint8Array(16), size: 4 };       // mapped, and dry
  };

  // the nearest named place of the kinds wanted; kinds: a Set of classes ('city', 'town', 'village', 'suburb', 'airfield' ...)
  nearest(lat, lon, kinds, maxKm = 60) {
    let best = null, bd = maxKm * 1000; const c = Math.cos(lat * Math.PI / 180);
    for (const p of this.names.values()) {
      if (kinds && !kinds.has(p.k)) continue;
      const d = Math.hypot((p.lat - lat) * 110574, (p.lon - lon) * 111320 * c);
      if (d < bd) { bd = d; best = p; }
    }
    return best ? { ...best, d: bd } : null;
  }
}
