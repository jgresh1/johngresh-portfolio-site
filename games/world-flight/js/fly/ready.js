// ready.js: an aircraft that arrives while the page is running is made ready behind the picture, a little each frame:
// its shaders, then its points and triangles, then its pictures and the first drawing of each part. Shown without
// that, the frame in which it took over had to do all of it at once and stood for up to half a second.
import * as THREE from 'three';

// How many shaders the graphics driver is building at this moment. Each takes a processor core for a third of a second and
// more, on as many cores as it finds, and these builders run with a higher priority than the page: where they fill the
// machine, the page is not given its turn. So only a part of the cores is ever asked for, over all models together:
// `share` of them while nobody waits, the second number while somebody does (`hurry`). `first`: models whose shaders are
// for the place they stand in now; those for the other place wait for them.
export const SHADERS = { going: [], first: 0, share: [.28, .45], hurry: () => false };
export const room = () => {
  SHADERS.going = SHADERS.going.filter((g) => { try { return !!g.p.program && performance.now() - g.at < 9000 && !g.p.isReady(); } catch { return false; } });
  return SHADERS.going.length < Math.max(2, Math.floor((navigator.hardwareConcurrency || 4) * SHADERS.share[+SHADERS.hurry()]));
};
export function building(p) { if (p && !SHADERS.going.some((g) => g.p === p)) SHADERS.going.push({ p, at: performance.now() }); }

const OWN = 30;                                   // a layer nobody else uses: what is drawn here, and the lamps it is lit by
let small = null;                                 // the 4 x 4 pixels all this is drawn into: nobody ever sees them
const kit = (renderer) => small ||= {
  // The two kinds of picture an aircraft is drawn into: the hall's (light as it is) and the screen (finished colours). A
  // shader is made for one of them. three.js tells them apart by these two marks, so this one passes for the screen.
  hall: new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }),
  screen: Object.assign(new THREE.WebGLRenderTarget(4, 4, { colorSpace: renderer.outputColorSpace }), { isXRRenderTarget: true }),
  // (a lamp of a place not drawn yet has no shadow map: this one stands in for it, or the card refuses to draw)
  shade: (() => { const t = new THREE.WebGLRenderTarget(4, 4), d = t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; renderer.initRenderTarget(t); return t; })(),
  eye: new THREE.PerspectiveCamera(), scene: new THREE.Scene(),
  plain: new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = vec4( position * 0.0, 1.0 ); }', fragmentShader: 'void main(){ gl_FragColor = vec4( 0.0 ); }', depthTest: false, depthWrite: false }),
};
// one drawing into it, leaving everything of the page's own as it was
function quietly(renderer, target, job) {
  const S = renderer.shadowMap, was = [renderer.getRenderTarget(), renderer.autoClear, S.autoUpdate, S.needsUpdate];
  renderer.autoClear = false; S.autoUpdate = false; S.needsUpdate = false; renderer.setRenderTarget(target);
  try { job(); } finally { renderer.setRenderTarget(was[0]); renderer.autoClear = was[1]; S.autoUpdate = was[2]; S.needsUpdate = was[3]; }
}
const drawables = (m) => { const out = []; m.model.traverse((o) => { if ((o.isMesh || o.isLine || o.isPoints) && o.geometry && o.layers.mask) out.push(o); }); return out; };
const bytes = (g) => { let n = g.index?.array?.byteLength || 0; for (const k in g.attributes) n += (g.attributes[k].data || g.attributes[k]).array?.byteLength || 0; return n; };

// points and triangles, about a megabyte and a half a frame (one mesh at least), the shadow's stand-ins too
const sent = new WeakSet();
export async function sendShapes(renderer, m, next) {
  const K = kit(renderer), list = [...new Set(drawables(m).map((o) => o.geometry))].filter((g) => !sent.has(g) && g.attributes.position);
  if (!list.length) return;
  if (!K.built) { K.built = true; const q = new THREE.Mesh(new THREE.PlaneGeometry(), K.plain); K.scene.add(q); await Promise.race([renderer.compileAsync(K.scene, K.eye), new Promise((r) => setTimeout(r, 4000))]).catch(() => {}); K.scene.remove(q); }
  for (let i = 0; i < list.length;) {
    let n = 0; const lot = []; while (i < list.length && (!lot.length || lot.length < 12 && n + bytes(list[i]) < 1.5e6)) { n += bytes(list[i]); lot.push(list[i++]); }
    const held = lot.map((g) => [g, g.drawRange.start, g.drawRange.count]), meshes = lot.map((g) => { const q = new THREE.Mesh(g, K.plain); q.frustumCulled = false; g.setDrawRange(0, 3); return q; });
    K.scene.add(...meshes);
    try { quietly(renderer, K.hall, () => renderer.render(K.scene, K.eye)); for (const g of lot) sent.add(g); } catch (e) { console.warn('shapes', e); } finally { K.scene.remove(...meshes); for (const [g, a, b] of held) g.setDrawRange(a, b); }
    await next();
  }
}

// Every part once, with its own material, in the light of the place it will be shown in. `ask(o)` asks for its shader and
// gives it back: a part whose shader is not there yet waits at the end of the line (two parts of one material can need different ones).
export async function firstDrawings(renderer, m, P, ask, next) {
  const K = kit(renderer), line = drawables(m).filter((o) => !o.isShadowProxy), until = performance.now() + 20000, late = new Map();
  // (the world is drawn in two goes, far and near, and an aircraft in the second; the hall in one)
  const mask = (P.camera.layers.mask & 3) === 3 ? 3 : 2;
  while (line.length && performance.now() < until) {
    const t = performance.now(), had = renderer.info.memory.textures, bare = []; let n = 0;
    P.scene.traverseVisible((o) => { if (!o.isLight) return; if (o.layers.mask & mask) o.layers.enable(OWN); else o.layers.disable(OWN); if (o.castShadow && !o.isPointLight && o.shadow && !o.shadow.map) { o.shadow.map = K.shade; bare.push(o.shadow); } });
    while (line.length && n < 4 && performance.now() - t < 4 && renderer.info.memory.textures === had) {
      const o = line.shift(), many = Array.isArray(o.material), p = many ? null : ask(o);
      if (p && !p.isReady()) { const k = (late.get(o) || 0) + 1; late.set(o, k); line.push(o); if (k > 1) break; continue; }
      n++; one(renderer, K, m, P, o, many);
    }
    for (const s of bare) s.map = null;
    await next();
  }
}
function one(renderer, K, m, P, o, many) {
  const g = o.geometry, S = P.scene, seen = [], mats = many ? o.material : [o.material], env = mats.map((x) => x.envMap), keep = [g.drawRange.start, g.drawRange.count, o.frustumCulled, S.matrixWorldAutoUpdate, S.background];
  for (let a = o; a; a = a === m.model ? null : a.parent) if (!a.visible) { seen.push(a); a.visible = true; }
  const back = o.layers.mask; K.eye.layers.mask = 0; K.eye.layers.enable(OWN); o.layers.enable(OWN); o.frustumCulled = false; if (!many) g.setDrawRange(0, 3);
  S.matrixWorldAutoUpdate = false; S.background = null; mats.forEach((x) => { if ('envMap' in x) x.envMap = P.env; });
  // (only for this drawing it counts as standing there; nothing is moved)
  S.children.push(m.model);
  try { quietly(renderer, P.target ? K.hall : K.screen, () => renderer.render(S, K.eye)); } catch (e) { console.warn('first drawing', o.name, e); } finally {
    S.children.splice(S.children.lastIndexOf(m.model), 1); mats.forEach((x, i) => { x.envMap = env[i]; });
    [, , o.frustumCulled, S.matrixWorldAutoUpdate, S.background] = keep; if (!many) g.setDrawRange(keep[0], keep[1]);
    o.layers.mask = back; for (const a of seen) a.visible = false;
  }
}

// A model puts itself together in many small steps (`work`): a few thousandths of a second of them at a time, then a pause.
export async function inPieces(m, slice = 8) {
  let t = performance.now();
  for (const _ of m.work) if (performance.now() - t > slice) { await new Promise((r) => setTimeout(r, 12)); t = performance.now(); }
  return m;
}

// Aircraft that take over behind black join the picture some parts at a time. The first picture that has a part in it does what
// only that picture can (its lamps, its shadow, the floor's mirror): for a whole aircraft at once that was a stop of a tenth of a second.
export class Unveil {
  constructor(models) {
    this.rest = []; this.at = performance.now(); this.pictures = 0;
    for (const m of models) m.model.traverse((o) => { if ((o.isMesh || o.isLine || o.isPoints) && o.layers.mask) { this.rest.push([o, o.layers.mask]); o.layers.mask = 0; } });
    this.n = Math.max(2, Math.ceil(this.rest.length / 10));
  }
  // before each picture; more at a time while the pictures come quickly. False once everything is there.
  next() {
    const now = performance.now(), gap = now - this.at; this.at = now;
    if (!this.rest.length) return false;
    if (this.pictures++) this.n = gap < 24 ? Math.ceil(this.n * 1.5) : gap > 33 ? Math.max(1, this.n >> 1) : this.n;
    this.show(this.pictures > 40 ? this.rest.length : this.n); return true;
  }
  show(n = this.rest.length) { for (const [o, mask] of this.rest.splice(0, n)) if (!o.layers.mask) o.layers.mask = mask; }
}
