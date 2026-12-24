// thin.worker.js — thin.js off the page's own thread: a job in, its shorter lists of triangles out
//
// The same visitor's phone need not work the same thing out twice: what comes out is kept in the browser's own store,
// under a number made from everything that went in and the mark of this build. A changed model has another number, so
// nothing old is ever used.
import { lighter, thinRoom } from './thin.js?v=wf31';

const NAME = 'world-flight-thin', MOST = 600;
const store = new Promise((yes) => {
  try {
    const q = indexedDB.open(NAME, 1); q.onupgradeneeded = () => q.result.createObjectStore('lists'); q.onsuccess = () => yes(q.result); q.onerror = q.onblocked = () => yes(null); setTimeout(() => yes(null), 1500);
  } catch { yes(null); }
});
const wait = (q) => new Promise((yes) => { q.onsuccess = () => yes(q.result); q.onerror = () => yes(undefined); });
// two sums of 32 bits each over every array of the job
function number(job) {
  let a = 0x811C9DC5, b = 0x9E3779B9; const add = (v) => { a = Math.imul(a ^ v, 0x01000193); b = Math.imul(b + v | 0, 0x85EBCA6B); b ^= b >>> 13; };
  const text = JSON.stringify(job, (k, v) => { if (!ArrayBuffer.isView(v)) return v; const n = v.byteLength >> 2, w = v.byteOffset % 4 ? new Uint32Array(v.slice().buffer, 0, n) : new Uint32Array(v.buffer, v.byteOffset, n); for (let i = 0; i < n; i++) add(w[i]); return v.constructor.name + v.length; });
  for (let i = 0; i < text.length; i++) add(text.charCodeAt(i)); return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36) + '-' + text.length;
}

self.onmessage = async ({ data: { id, job } }) => {
  try {
    const db = await store, key = db && new URL(import.meta.url).search + number(job); let out = null, from = 'made';
    if (db) try { out = await wait(db.transaction('lists').objectStore('lists').get(key)); if (out) from = 'kept'; } catch { out = null; }
    if (!out) {
      out = job.groups ? thinRoom(job) : lighter(job);
      if (db) try { const s = db.transaction('lists', 'readwrite').objectStore('lists'); if (await wait(s.count()) > MOST) s.clear(); s.put(out, key).onerror = (e) => { e.preventDefault(); e.stopPropagation(); }; } catch { /* no room: it is worked out again next time */ }
    }
    self.postMessage({ id, out, from }, job.groups ? [out.pos, out.normal, out.paint, out.coat, ...out.shade, ...out.groups.map((g) => g.index)].map((a) => a.buffer) : [...out.lists.flat(), ...out.places.flat()].map((a) => a.buffer));
  } catch (e) { self.postMessage({ id, error: String(e && e.message || e) }); }
};
