// rest.js: what a phone lets go of. A phone's browser ends a page that holds too much, and its graphics card has no memory
// of its own: what lies there counts as the page's. In flight nobody sees the hangar, the aircraft that stand in it, or
// the globe, and in the hangar nobody sees the world outside. So a few seconds after the view has gone from one to the
// other, the card's copy of the one left behind is dropped. The page keeps what it was made from, and three.js sends it
// again by itself when it is next drawn.
import * as THREE from 'three';

const WAIT = 6000;                    // ms: not in the middle of the change, which has enough to do
// can three.js send it again? (some arrays are given up once they are on the card; what the card drew itself is only there)
const again = (t) => { if (!t?.isTexture || t.isRenderTargetTexture || t.isDepthTexture || t.isExternalTexture) return false; const d = t.source?.data; return !!d && (d.data !== undefined ? !!d.data : d.width > 0); };
const whole = (g) => { for (const a of [g.index, ...Object.values(g.attributes)]) if (a && !(a.isInterleavedBufferAttribute ? a.data.array : a.array)) return false; return true; };

export class Rest {
  constructor({ hangar, globe, planes, terrain, city, shadows, bake }) { Object.assign(this, { hangar, globe, planes, terrain, city, shadows, bake }); this.where = ''; this.since = 0; this.done = true; }

  // every frame. place: 'hall', 'world' or '' (neither for sure: nothing is let go); name: the aircraft in use
  look(place, name, now) {
    if (place === 'world') this.been = true; else if (place === 'hall' && !this.been) return;          // (before the first flight the world outside is being made ready)
    if (place !== this.where || name !== this.name) { this.where = place; this.name = name; this.since = now; this.done = !place; return; }
    if (this.done || now - this.since < WAIT) return; this.done = true;
    if (place === 'world') this.leaveHall(name); else this.leaveWorld();
  }

  // the card's copy of everything under `root`, but for the pictures in `keep`
  drop(root, keep) {
    root.traverse((o) => {
      if (o.geometry?.isBufferGeometry && whole(o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose();
      for (const m of [].concat(o.material || [])) for (const k in m) if (again(m[k]) && !keep.has(m[k])) m[k].dispose();
    });
  }
  pictures(root) { const all = new Set(); root.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture) all.add(m[k]); }); return all; }

  leaveHall(name) {
    const H = this.hangar, keep = this.pictures(this.planes[name].jet.root); this.drop(H.scene, keep);
    for (const k in this.planes) {
      if (k === name) continue; const J = this.planes[k].jet; this.drop(J.root, keep);
      for (const m of Object.values(J.models)) for (const s of m.slim ? [m.slim, ...m.slim.more] : []) { for (const G of s.groups) for (const g of G.geo) g?.dispose(); s.cast?.geometry.dispose(); s.table.dispose(); s.ownTable.dispose(); }       // (all of a mesh's lists at once: they share their corners)
    }
    const s = H.sun.shadow; if (s.map) { s.map.depthTexture?.dispose(); s.map.dispose(); s.map = null; s.needsUpdate = true; }
    // (Not the light baked for the hall, H.light.U.src and wide: their pictures are given up once they are sent, and the way back mixes them anew.)
    H.reflection.tex.dispose(); H.reflection.last.set(1e4, 0, 0); H.env.dispose(); H.envKey = '';
    H.pmrem._pingPongRenderTarget?.dispose();
    this.globe.sleep();
  }

  leaveWorld() {
    this.been = false;
    this.terrain.clear(); this.city.clear();
    for (const o of this.city.old.splice(0)) o.dispose(); for (const o of this.terrain.old.splice(0)) this.terrain.scrap(o);          // (all at once: nobody sweeps while the world is not drawn, and a phone needs the room now)
    for (const l of this.shadows.all) { const s = l.shadow; if (s.map) { s.map.depthTexture?.dispose(); s.map.dispose(); s.map = null; s.needsUpdate = true; } }
    for (const L of this.bake.levels) L.rt.dispose(); this.bake.reset();
  }
}

// A shadow map as three.js would make it, but the picture beside the depth, which nobody looks at, takes one byte a dot
// instead of four. rough: half as fine in depth, for a light that reaches no farther than a hall.
export function leanShadow(light, rough = false) {
  const { x, y } = light.shadow.mapSize, rt = light.shadow.map = new THREE.WebGLRenderTarget(x, y, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const d = rt.depthTexture = new THREE.DepthTexture(x, y, rough ? THREE.UnsignedShortType : THREE.UnsignedIntType); d.name = light.name + '.shadowMap'; d.format = THREE.DepthFormat;
  d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; light.shadow.camera.updateProjectionMatrix();
}
