// onepaint.js — many materials that differ in nothing but their paint, drawn as one.
//
// Half the materials of the hall and of the aircraft run the same shader with another colour, roughness or metalness.
// For the graphics card those three can just as well be written on the corners; then everything of that kind is one
// draw instead of forty. (slim.js and slimroom.js use this, on phones.)
import * as THREE from 'three';

const ids = new WeakMap(); let last = 0; const id = (o) => { if (!ids.has(o)) ids.set(o, ++last); return ids.get(o); };
const FREE = new Set(['uuid', 'id', 'name', 'color', 'roughness', 'metalness', 'version', 'userData', 'envMap', 'envMapIntensity', '_listeners', 'onBeforeCompile', 'customProgramCacheKey', 'needsUpdate']);
const say = (v) => v === null || typeof v !== 'object' ? String(v) : v.isColor ? v.getHexString() : v.isTexture || v.uuid ? v.uuid : v.isVector2 || v.isEuler ? v.toArray().join() : Array.isArray(v) ? v.map(say).join() : JSON.stringify(v);
const BASE = 'vec4 diffuseColor = vec4( diffuse, opacity );', ROUGH = '#include <roughnessmap_fragment>', METAL = '#include <metalnessmap_fragment>';

// what a material's own code makes of the stock shader
export function source(mat) {
  const lib = THREE.ShaderLib[mat.isMeshStandardMaterial ? 'physical' : mat.isMeshLambertMaterial ? 'lambert' : mat.isMeshPhongMaterial ? 'phong' : 'basic'];
  const sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }; mat.onBeforeCompile(sh); return sh;
}

// Everything about a material except its paint, as text: two that say the same can be one. null: it cannot be one of many.
export function kind(mat) {
  if (!mat.isMeshStandardMaterial || mat.roughnessMap || mat.metalnessMap) return null;
  let sh; try { sh = source(mat); } catch (e) { return null; }
  const f = sh.fragmentShader; if (!f.includes(BASE) || !f.includes(ROUGH) || !f.includes(METAL)) return null;
  // (what they read while drawing has to be the very same box, not one that happens to hold the same number now)
  const reads = Object.entries(sh.uniforms).map(([k, u]) => k + (u && u.value && u.value.isTexture ? 't' + id(u.value) : u ? id(u) : 0)).join();
  const own = []; for (const k in mat) { if (FREE.has(k) || typeof mat[k] === 'function') continue; own.push(k + '=' + say(mat[k])); }
  return mat.customProgramCacheKey() + '|' + reads + '|' + own.join() + '|' + (mat.userData.envK ?? 1);
}

// `first` as a material that takes its paint from the corners
export function onePaint(first) {
  const m = new first.constructor().copy(first), key = first.customProgramCacheKey(); m.userData = { ...first.userData }; m.name = (first.name || 'paint') + ' (one paint)'; m.color.setRGB(1, 1, 1); m.envMap = first.envMap;
  m.customProgramCacheKey = () => key + '-1p';
  m.onBeforeCompile = function (sh, r) {
    first.onBeforeCompile.call(first, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 paint, coat; varying vec3 vPaint; varying vec2 vCoat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = paint.rgb * paint.rgb; vCoat = coat.xy;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaint; varying vec2 vCoat;').replace(BASE, 'vec4 diffuseColor = vec4( vPaint, opacity );').replace(ROUGH, 'float roughnessFactor = vCoat.x;').replace(METAL, 'float metalnessFactor = vCoat.y;');
  };
  return m;
}

// the paint of one material as the eight bytes a corner carries: colour (its root, for the dark ones' sake), roughness, metalness
const b = (x) => Math.round(255 * Math.min(1, Math.max(0, x)));
export const coatOf = (m) => [b(Math.sqrt(m.color.r)), b(Math.sqrt(m.color.g)), b(Math.sqrt(m.color.b)), 255, b(m.roughness), b(m.metalness), 0, 0];
export const paintable = (m) => !!m.color && Math.max(m.color.r, m.color.g, m.color.b) <= 1;
