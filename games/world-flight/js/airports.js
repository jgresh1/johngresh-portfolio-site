// airports.js — the world's airports, and the runways laid at the ones the aircraft is near.
//
// The list is OurAirports' (public domain), cut down by tools/build_airports.py to the 13,000 airports that have at
// least one runway with both ends surveyed: those can be laid exactly over the runway in the photograph. It is one
// file, fetched once behind the title. Runways are built when the aircraft comes within a few kilometres of an
// airport (or is put on one), the ground is pressed level under them, and they are taken away again far behind.
import * as THREE from 'three';
import { Runway, runwayWarm } from './fly/runway.js';
import { linkGrades, gradedTerrain } from './fly/grading.js';

const D2R = Math.PI / 180;
const km = (lat0, lon0, lat1, lon1) => { let dl = lon1 - lon0; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360; return Math.hypot((lat1 - lat0) * 110.574, dl * 111.32 * Math.cos(lat0 * D2R)); };
const SIZES = ['airfield', 'airport', 'major airport'];

export class Airports {
  constructor() {
    this.list = []; this.grid = new Map(); this.ready = false; this.failed = false;
    this.active = new Map();                    // ident -> { a, runways: [Runway] }
    this.group = new THREE.Group(); this.group.name = 'runways'; this.group.matrixAutoUpdate = false;
    this.all = [];                              // every runway laid just now
    this.rev = 0; this.at0 = { lat: 1e9, lon: 1e9 };
    this.loaded = null;
  }

  // (after the ground's materials are made: the runway's follow them)
  warm() { this.group.add(runwayWarm()); }

  load(url = new URL('../data/airports.json', import.meta.url).href) {
    return (this.loaded ??= fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((j) => {
      for (const r of j.airports) {
        const a = { id: r[0], iata: r[1], name: r[2], town: r[3], cc: r[4], lat: r[5], lon: r[6], elev: r[7], size: r[8], rw: r[9], kind: SIZES[r[8]] };
        a.longest = 0; for (const q of a.rw) a.longest = Math.max(a.longest, km(q[2], q[3], q[4], q[5]) * 1000);
        this.list.push(a);
        const k = Math.floor(a.lat) + '_' + Math.floor(a.lon); let cell = this.grid.get(k); if (!cell) this.grid.set(k, (cell = [])); cell.push(a);
      }
      this.ready = true; return this;
    }).catch((e) => { console.warn('airports', e.message || e); this.failed = true; return this; }));
  }

  // airports within `maxKm` of a place, nearest first: [{ a, d (km) }]
  near(lat, lon, maxKm = 50, minSize = 0) {
    const out = [], dLat = Math.ceil(maxKm / 110.5), dLon = Math.min(Math.ceil(maxKm / (111.3 * Math.max(Math.cos(lat * D2R), 0.05))), 180);
    for (let y = Math.floor(lat) - dLat; y <= Math.floor(lat) + dLat; y++) for (let x = Math.floor(lon) - dLon; x <= Math.floor(lon) + dLon; x++) {
      const cell = this.grid.get(y + '_' + (((x + 180) % 360 + 360) % 360 - 180)); if (!cell) continue;
      for (const a of cell) { if (a.size < minSize) continue; const d = km(lat, lon, a.lat, a.lon); if (d <= maxKm) out.push({ a, d }); }
    }
    return out.sort((p, q) => p.d - q.d);
  }
  byId(id) { id = (id || '').toUpperCase(); return this.list.find((a) => a.id === id || (a.iata && a.iata === id)) || null; }
  // airports whose code, name or town begins with or holds the words typed, best first
  search(text, max = 8) {
    const t = text.trim().toLowerCase(); if (t.length < 2) return [];
    const out = [];
    for (const a of this.list) {
      const id = a.id.toLowerCase(), ia = a.iata.toLowerCase(), nm = a.name.toLowerCase(), tw = a.town.toLowerCase();
      let s = 0;
      if (ia === t || id === t) s = 100; else if (tw === t) s = 60; else if (tw.startsWith(t)) s = 45; else if (nm.startsWith(t)) s = 40; else if (id.startsWith(t) && t.length >= 3) s = 30; else if (nm.includes(t) || tw.includes(t)) s = 15;
      if (s) out.push({ a, s: s + a.size * 12 + Math.min(a.longest / 400, 10) });
    }
    return out.sort((p, q) => q.s - p.s).slice(0, max).map((o) => o.a);
  }

  // the runways of one airport, built: elevAt(lat, lon) gives the ground where the list has no height for an end
  lay(a, elevAt) {
    let rec = this.active.get(a.id); if (rec) return rec;
    rec = { a, runways: [] };
    for (const q of a.rw) {
      const e0 = q[8] ?? a.elev ?? elevAt?.(q[2], q[3]) ?? 0, e1 = q[9] ?? a.elev ?? elevAt?.(q[4], q[5]) ?? 0;
      const r = new Runway({ a: [q[2], q[3]], b: [q[4], q[5]], width: q[6], names: [q[0], q[1]], elev: [e0, e1], hard: q[7] === 0, lit: !!q[10], airport: a.iata || a.id, defer: true });
      rec.runways.push(r);
    }
    // (an airport whose height is not in the list takes it from the ground, which may not be known yet: see settle)
    rec.e = rec.runways.flatMap((r) => [r.e0, r.e1]); rec.guess = a.elev == null && a.rw.some((q) => q[8] == null && !this.known(q[2], q[3], elevAt) || q[9] == null && !this.known(q[4], q[5], elevAt));
    rec.runways=linkGrades(rec.runways);
    for(const r of rec.runways) if(r.hard){r.build();this.group.add(r.mesh);}
    this.active.set(a.id, rec); this.all = [...this.active.values()].flatMap((x) => x.runways); this.rev++;
    return rec;
  }
  known(lat, lon, elevAt) { return !!elevAt && (!this.sure || this.sure(lat, lon)); }          // sure(lat, lon): are the heights there real ones, and fine enough? (app.js)
  // Those laid before the ground under them was known are laid again, once, when it is. Returns their airports: the ground there needs building again.
  settle(elevAt) {
    const out = [];
    for (const [id, rec] of [...this.active]) {
      const a = rec.a; if (!rec.guess || a.rw.some((q) => q[8] == null && !this.known(q[2], q[3], elevAt) || q[9] == null && !this.known(q[4], q[5], elevAt))) continue;
      const e = a.rw.flatMap((q) => [q[8] ?? elevAt(q[2], q[3]), q[9] ?? elevAt(q[4], q[5])]); rec.guess = false; if (e.every((v, i) => Math.abs(v - rec.e[i]) < 4)) continue;
      this.lift(id); this.lay(a, elevAt).keep = rec.keep; out.push(a);
    }
    return out;
  }
  lift(id) {
    const rec = this.active.get(id); if (!rec) return;
    for (const r of rec.runways) r.dispose();
    this.active.delete(id); this.all = [...this.active.values()].flatMap((x) => x.runways); this.rev++;
  }

  // Now and then, with the aircraft's place. Returns the airports whose runways were just laid (their ground needs building again).
  update(lat, lon, elevAt, inKm = 11, outKm = 19) {
    if (!this.ready) return [];
    if (km(lat, lon, this.at0.lat, this.at0.lon) < 0.6) return [];
    this.at0.lat = lat; this.at0.lon = lon;
    const laid = [];
    for (const { a } of this.near(lat, lon, inKm + 4)) if (!this.active.has(a.id) && km(lat, lon, a.lat, a.lon) < inKm + a.longest / 2000) { this.lay(a, elevAt); laid.push(a); }
    for (const [id, rec] of this.active) if (km(lat, lon, rec.a.lat, rec.a.lon) > outKm + rec.a.longest / 2000 && !rec.keep) this.lift(id);
    return laid;
  }

  // Only used when there is no height tile, even at the coarsest level.
  // The same smooth height field serves the mesh, scenery and collision tests.
  // Cache nearby surveys in quarter-degree cells, but evaluate weights at the
  // vertex. The extra 28 km covers corners and runway length, so cell edges never form steps.
  _surveys = new Map();
  estimate = (lat,lon) => {
    if (!this.ready) return 0;
    if (lon >= 180) lon -= 360; else if (lon < -180) lon += 360;
    const i=Math.floor(lat*4), j=Math.floor(lon*4), cell=i*1440+j;
    let list=this._surveys.get(cell);
    if (!list) {
      list=[];
      for (const {a} of this.near((i+.5)/4,(j+.5)/4,78)) {
        // Interpolate along the surveyed centreline, including sloping
        // strips. Airport elevation alone can be tens of metres higher
        // than the threshold, leaving the runway in a deep trench.
        const sx=111.32*Math.cos(a.lat*D2R);
        for (const q of a.rw) {
          const z=q[8] ?? a.elev ?? q[9];
          if (!Number.isFinite(z)) continue;
          let dl=q[5]-q[3]; if (dl>180) dl-=360; else if (dl< -180) dl+=360;
          const dx=dl*sx, dy=(q[4]-q[2])*110.574;
          list.push({y:q[2],x:q[3],z,sx,dx,dy,dz:(q[9]??a.elev??z)-z,k:1/Math.max(1e-5,dx*dx+dy*dy)});
        }
      }
      if (this._surveys.size>=1024) this._surveys.delete(this._surveys.keys().next().value);
      this._surveys.set(cell,list);
    }
    let h=0, sum=0, nearest=2500;
    for (const a of list) {
      let dx=lon-a.x; if(dx>180) dx-=360; else if(dx< -180) dx+=360;
      const x=dx*a.sx,y=(lat-a.y)*110.574;
      const t=Math.min(1,Math.max(0,(x*a.dx+y*a.dy)*a.k));
      const u=x-t*a.dx,v=y-t*a.dy,r=u*u+v*v;
      if (r>=2500) continue;
      const k=(2500-r)/(.0064+r), w=k*k;
      sum+=w;h+=w*(a.z+t*a.dz);nearest=Math.min(nearest,r);
    }
    if (!sum) return 0;
    const t=Math.max(0,(nearest-625)/1875);
    return (h/sum)*(1-t*t*(3-2*t));
  };

  // the ground model is pressed level under every runway laid
  flatten = (lat,lon,h) => gradedTerrain(this.all,lat,lon,h);
  // the surface height where a place is on a runway, else null
  at(lat, lon) { let best = null; for (const r of this.all) { const e = r.at(lat, lon); if (e != null && (best == null || e > best)) best = e; } return best; }
  // metres of runway still ahead of an aircraft on one that points this way (degrees), or Infinity
  ahead(lat, lon, heading) { for (const r of this.all) if (r.at(lat, lon) != null) { const c = Math.cos(((heading - r.heading) * Math.PI) / 180), [s] = r.local(lat, lon); if (Math.abs(c) > 0.9) return c > 0 ? r.length - s : s; } return Infinity; }
  rebase() { for (const r of this.all) r.place(); }

  // the runway to take off from at an airport: its longest hard one (else its longest), from the end that faces most into the wind
  pick(a, windFrom = null, elevAt = null) {
    const rec = this.lay(a, elevAt); rec.keep = true;
    let best = rec.runways[0]; for (const r of rec.runways) if ((r.hard ? 1e6 : 0) + r.length > (best.hard ? 1e6 : 0) + best.length) best = r;
    // Which end. Downhill, where the runway has a real slope (Lukla, Courchevel). Else towards the lower ground, where
    // one end faces a mountain (Innsbruck, Paro). Else into the wind. Else from the end it is listed from.
    let far = false, why = 'as listed';
    const slope = (best.e1 - best.e0) / best.length;
    const ahead = (fromB) => { let worst = -1e9; if (!elevAt) return 0; for (const d of [1200, 2500, 4500, 7500]) { const [la, lo] = fromB ? best.geo(-d, 0) : best.geo(best.length + d, 0); worst = Math.max(worst, (elevAt(la, lo) - (fromB ? best.e0 : best.e1)) / d); } return worst; };
    const r0 = ahead(false), r1 = ahead(true);
    if (Math.abs(slope) > 0.012) { far = slope > 0; why = 'downhill'; }
    else if (Math.abs(r0 - r1) > 0.018) { far = r1 < r0; why = 'towards the lower ground'; }
    else if (windFrom != null) { far = Math.abs(((best.heading - windFrom + 540) % 360) - 180) > 90; why = 'into the wind'; }
    return { runway: best, far, why };
  }
}
