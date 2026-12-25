// A phone's title waits for the chosen aircraft alone. The others come while START already works, and this is how they join
// it: an aircraft never jumps into a picture somebody is looking at.
import * as THREE from '../../vendor/three.module.js';

const _s = new THREE.Sphere(), _f = new THREE.Frustum(), _m = new THREE.Matrix4();

const HOLD = 20000;                   // ms: a still picture may stand this long and no longer, whatever the line does
// (on a very slow line, or where data is saved, the others come when they are asked for)
export const thrifty = () => { const line = navigator.connection; return !!line?.saveData || /2g/.test(line?.effectiveType || ''); };

export class Late {
  // planes: PLANES of app.js; stage: what the aircraft stand on; stands(P): does this one stand in the hall now
  constructor({ hangar, stage, planes, stands, canvas }) { Object.assign(this, { hangar, stage, planes, stands, canvas }); this.out = new Set(); this.brings = this.coming = !thrifty(); this.until = 0;       // brings: settled here once, for the browser changes its mind about the line while the page loads
    this.veil = null; this.rush = false; }

  // Their files, as soon as the line has nothing better to do.
  fetch() { if (this.brings) for (const file of window.laterLot || []) fetch(file, { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {}); }

  enter(P) { if (this.stands(P) && !this.rush) { P.jet.root.visible = false; this.out.add(P); } }

  // The still picture the page opens with shows this aircraft and those behind it, so it stays until they are there. Nothing
  // needs drawing meanwhile, and whoever builds them need not leave room for it (rush).
  holds(mode, plane) { const now = performance.now(); this.until ||= now + HOLD; if (now > this.until) this.coming = false; return (this.rush = this.coming && mode === 'title' && plane === 'pulqui'); }

  // the film goes to another picture: whoever has come meanwhile is in that one
  cut() { for (const P of this.out) P.jet.root.visible = true; this.out.clear(); }

  seen(P) {
    const c = this.hangar.camera; _s.center.set(P.at.x, 1.5, P.at.z); _s.radius = Math.max(P.wide, -2 * P.nose) * .55;
    return _f.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)).intersectsSphere(_s);
  }

  // after each picture; live: the hall is what is on the screen
  look(mode, plane, live) {
    if (this.veil && mode !== 'title') this.lift();
    let now = false;
    for (const P of this.out) {
      const root = P.jet.root;
      if (root.visible || root.parent !== this.stage || !this.stands(P)) { this.out.delete(P); if (root.parent !== this.stage) root.visible = true; continue; }
      if (!live || mode !== 'title' && mode !== 'film' || !this.seen(P)) { root.visible = true; this.out.delete(P); } else if (mode === 'title' && (!this.coming || P === this.planes[plane])) now = true;
    }
    if (now && !this.veil) { this.drop(); for (const P of this.out) P.jet.root.visible = true; this.out.clear(); }
  }

  // The picture as it is now lies over the hall and fades: whatever has changed under it comes in softly.
  drop() {
    const from = this.canvas, v = this.veil = document.createElement('canvas'); v.width = from.width; v.height = from.height; v.getContext('2d').drawImage(from, 0, 0);
    v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .8s'; from.after(v);
    setTimeout(() => { v.style.opacity = 0; }, 120); setTimeout(() => { if (this.veil === v) this.lift(); }, 1000);
  }
  lift() { this.veil.remove(); this.veil.width = 0; this.veil = null; }
}
