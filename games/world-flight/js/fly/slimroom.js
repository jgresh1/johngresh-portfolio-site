// slimroom.js — the hangar, light enough for a phone.
//
// The hall is built material by material, each one a mesh as long as the hall: seventy draws and 230 000 triangles
// whichever way one looks. Here everything in it that stands still and is only painted becomes one mesh a finish
// (onepaint.js), without the triangles a phone's screen cannot show (thin.js), sorted by which box of the hall it stands in; each
// frame only the boxes in view are drawn. The hall is built and first shown as before; this takes over when it is ready.
import * as THREE from 'three';
import { ask } from './slim.js';
import { ShadowProxy } from './merge.js';
import { kind, onePaint, coatOf, paintable } from './onepaint.js';
import { inRuns, viewIn } from './runs.js';

const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), PLAIN = THREE.Object3D.prototype.onBeforeRender;

export class SlimRoom extends THREE.Object3D {
  constructor(hangar) { super(); this.name = 'slim room'; this.isLOD = true; this.autoUpdate = true; this.hangar = hangar; this.groups = []; this.ready = false; }

  // `made(meshes)`: builds their shaders before they are shown
  async make(made, err = 0.003) {
    const root = this.hangar.building, found = new Map(), parts = [], from = []; root.updateMatrixWorld(true); const home = _m.copy(root.matrixWorld).invert().clone();
    for (const o of root.children) {                                          // (what moves or can be hidden hangs one deeper: the door's leaves, the airfield outside)
      const g = o.geometry; if (!o.isMesh || !o.visible || o.isInstancedMesh || o.isShadowProxy || o.onBeforeRender !== PLAIN || Array.isArray(o.material) || o.renderOrder || !o.receiveShadow || o.material.map || o.material.transparent || !paintable(o.material)) continue;
      if (!(g?.attributes.position?.array instanceof Float32Array) || !(g.attributes.normal?.array instanceof Float32Array) || g.attributes.color) continue;
      const k = kind(o.material); if (!k) continue; if (!found.has(k)) found.set(k, []); found.get(k).push(o);
    }
    const kinds = [...found.values()].filter((l) => new Set(l.map((o) => o.material)).size > 1); if (!kinds.length) return;
    const shell = new Set(this.hangar.shell);
    kinds.forEach((l, group) => { for (const o of l) { const g = o.geometry.clone(); g.applyMatrix4(_m.multiplyMatrices(home, o.matrixWorld)); parts.push({ pos: g.attributes.position.array, normal: g.attributes.normal.array, index: g.index?.array || null, coat: coatOf(o.material), group, cast: shell.has(o) ? 1 : o.castShadow ? 0 : -1 }); from.push(o); } });
    const R = await ask(() => ({ parts, groups: kinds.length, casts: 2, err, cell: [9, 5, 9] }));
    const A = { position: new THREE.BufferAttribute(R.pos, 3), normal: new THREE.BufferAttribute(R.normal, 4, true), paint: new THREE.BufferAttribute(R.paint, 4, true), coat: new THREE.BufferAttribute(R.coat, 4, true) };
    this.sphere = new THREE.Sphere(new THREE.Vector3(), 400);
    R.groups.forEach((G, i) => {
      const mat = onePaint(kinds[i][0].material), g = new THREE.BufferGeometry(), mesh = new THREE.Mesh(g, mat); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new THREE.BufferAttribute(G.index, 1)); g.boundingSphere = this.sphere; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'hall ' + i;
      inRuns(mesh, (add) => { for (const c of G.cells) if (c.on) add(c.start, c.end - c.start); });
      G.mesh = mesh; for (const c of G.cells) { c.box = new THREE.Box3(new THREE.Vector3().fromArray(c.box), new THREE.Vector3().fromArray(c.box, 3)); c.on = true; } this.groups.push(G); this.add(mesh);
    });
    this.casters = R.shade.map((index) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', A.position); g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = this.sphere; const m = new ShadowProxy(g); m.matrixAutoUpdate = false; return m; });
    // (built where they will stand, but not yet among what is drawn)
    await made(this.groups.map((G) => G.mesh));
    root.add(this, ...this.casters); this.updateMatrixWorld(true);
    for (const o of from) { o.visible = false; o.castShadow = false; }
    // the walls stop the sun only while the doors are open (hangar.js, setBeam): their stand-in is told the same way
    this.casters[1].castShadow = !this.hangar.beam; this.hangar.shell = [...this.hangar.shell.filter((o) => !from.includes(o)), this.casters[1]];
    this.ready = true; await new Promise((r) => setTimeout(r, 500)); for (const o of from) o.geometry.dispose();
  }

  // three.js calls this for each camera about to draw the hall
  update(camera) {
    viewIn(_f, camera, this.matrixWorld);
    for (const G of this.groups) { let any = false; for (const c of G.cells) if ((c.on = _f.intersectsBox(c.box))) any = true; G.mesh.visible = any; }
  }
}
