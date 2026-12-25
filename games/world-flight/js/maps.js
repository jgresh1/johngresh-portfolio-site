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
    this.workers = Array.from({ length: workers }, () => { const w = new Worker(new URL('./maps.worker.js?v=wf40', import.meta.url), { type: 'module' }); w.onmessage = (e) => this.arrived(e.data); w.onerror = (e) => console.warn('map worker', e.message); return w; });
    this.held = new Map(); this.later = 0; mapReady();          // held: lost on the way, and when each is asked for again
  }

  // one tile, read for what `want` names ({ water, buildings, woods, names }); pri: larger goes first
  ask(z, x, y, want, opts = {}, pri = 0, cancelled = null) {          // (cancelled(): is it still needed when its turn comes?)
    return new Promise((resolve) => {
      const id = this.next++;
      this.queue.push({ id, z, x, y, want, opts, pri, resolve, cancelled, tries: 0 });
      this.pump();
    });
  }
  async pump() {
    if (!(await mapReady())) { this.later ||= setTimeout(() => { this.later = 0; this.pump(); }, 2000); return; }          // (no address yet, so no connection: what is asked for waits)
    while (this.busy < this.max && this.queue.length) {
      let bi = 0; for (let i = 1; i < this.queue.length; i++) if (this.queue[i].pri > this.queue[bi].pri) bi = i;
      const j = this.queue.splice(bi, 1)[0];
      if (j.cancelled?.()) { j.resolve(null); continue; }
      this.send(j);
    }
  }
  worker(j) { return this.workers[Math.abs(j.x * 31 + j.y * 17 + j.z) % this.workers.length]; }
  send(j) {
    this.busy++; this.jobs.set(j.id, j);
    this.worker(j).postMessage({ id: j.id, url: mapUrl(j.z, j.x, j.y), key: `${j.z}/${wrapX(j.x, j.z)}/${j.y}`, want: j.want, ...j.opts });
  }
  arrived(m) {
    const j = this.jobs.get(m.id); if (!j) return;
    this.jobs.delete(m.id); this.busy--;
    if (!m.ok) {
      // Lost on the way: asked for again, later each time, for as long as the place is not left; the first tile to come through
      // brings all of them back at once, and one of them goes ahead every five seconds to try. (Two more goes within two seconds was
      // all there was, then a minute and a half: after that the sea stood as dry land, and the nearest streets had no houses, until
      // the place was left.) One that cannot be read gets two more goes.
      if (++j.tries <= 2 || m.net) {
        const down = m.net === 1, first = down && ![...this.held.values()].some((w) => w.first);
        this.held.set(j, { down, first, timer: setTimeout(() => this.unhold(j), Math.min(600 * 2 ** Math.min(j.tries - 1, 9), first ? 5000 : 30000)) }); this.pump(); return;
      }
      this.stats.failed++; NET.fails++; console.warn('map tile', j.z, j.x, j.y, m.error); j.resolve(null);
    } else {
      if (m.fresh && this.held.size) for (const [h, w] of [...this.held]) if (w.down) this.unhold(h, false);
      if (m.fresh) { this.stats.tiles++; this.stats.bytes += m.bytes || 0; NET.map++; }
      if (m.names) this.keep(j.z, j.x, j.y, m.names);
      j.resolve(m);
    }
    this.pump();
  }
  unhold(j, go = true) { const w = this.held.get(j); if (!w) return; clearTimeout(w.timer); this.held.delete(j); this.queue.push(j); if (go) this.pump(); }
  // A place is left behind: the buildings still asked for there need not be made any more, and the next place does not wait
  // for them (an answer that comes all the same is not listened to). Its water outlines go to the end of the queue,
  // and out of it when the next place is left too.
  leave() {
    const drop = this.workers.map(() => []), give = (j) => j.resolve({ ok: true, empty: true });
    for (const j of [...this.held.keys()]) this.unhold(j, false);
    this.queue = this.queue.filter((j) => { if (j.want.buildings) give(j); return !j.want.buildings; }); this.queue = this.queue.filter((j) => { j.pri -= 200; if (j.left) j.resolve({ left: true }); return j.left ? false : (j.left = true); });
    for (const j of [...this.jobs.values()]) if (j.want.buildings) { drop[this.workers.indexOf(this.worker(j))].push(j.id); this.jobs.delete(j.id); this.busy--; give(j); }
    drop.forEach((ids, i) => { if (ids.length) this.workers[i].postMessage({ drop: ids }); }); this.pump();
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
  // (most: as many dots across are enough; `short` in the answer: there could be more. A phone keeps one value for a
  // square that is all sea, instead of a megabyte of it.)
  water = async (z, x, y, most = Infinity, gone = null) => {
    const full = Math.min(MASK[z] || 512, this.maskMax), size = Math.min(full, most), m = await this.ask(z, x, y, { water: true, names: z < 14 }, { size }, 100 - z, gone);
    if (m?.left) return null;                                  // never looked at
    if (!m || m.empty) return false;                           // nothing known: the coarser mask above stays
    if (m.water && this.maskMax <= 1024) { const a = new Uint32Array(m.water.buffer, m.water.byteOffset, m.water.byteLength >> 2), v = m.water[0], all = v * 0x1010101; let i = 0; while (i < a.length && a[i] === all) i++; if (i === a.length) return { mask: new Uint8Array(16).fill(v), size: 4 }; }
    return m.water ? { mask: m.water, size, short: size < full } : { mask: new Uint8Array(16), size: 4 };       // mapped, and dry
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
