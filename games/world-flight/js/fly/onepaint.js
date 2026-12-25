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

// Numbers of their own that some paints are given when they are made and never again after. Between paints that run the
// same shader they are often all that differs, so for parts that have a row in a table (slim.js) they go there, eight to
// a row; the last is how strongly the part mirrors its surroundings.
const FIXED = ['puCabin', 'puMotor', 'puDuct', 'puLayer', 'puBay', 'puDoor', 'puRaised', 'srStyle'], WHOLE = (k) => k !== 'puBay';
const LIKE = /^sk(Sheet|Pitch|Where|Lean)$/;                 // (never changed either, and alike for every sheet of one drawing: compared by what they say)
const fixed = (sh) => FIXED.filter((k) => sh.uniforms[k]);
export function traits(mat) { const u = mat.isMeshStandardMaterial ? source(mat).uniforms : {}, out = new Float32Array(8); fixed({ uniforms: u }).forEach((k, i) => { out[i] = u[k].value; }); out[7] = mat.userData.envK ?? 1; return out; }

// what a material's own code makes of the stock shader
export function source(mat) {
  const lib = THREE.ShaderLib[mat.isMeshStandardMaterial ? 'physical' : mat.isMeshLambertMaterial ? 'lambert' : mat.isMeshPhongMaterial ? 'phong' : 'basic'];
  const sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }; mat.onBeforeCompile(sh); return sh;
}

// Everything about a material except its paint, as text: two that say the same can be one. null: it cannot be one of many.
// table: the parts have one, so what goes there makes no difference.
export function kind(mat, table = false) {
  if (!mat.isMeshStandardMaterial || mat.roughnessMap || mat.metalnessMap) return null;
  let sh; try { sh = source(mat); } catch (e) { return null; }
  const f = sh.fragmentShader; if (!f.includes(BASE) || !f.includes(ROUGH) || !f.includes(METAL)) return null;
  // (what they read while drawing has to be the very same box, not one that happens to hold the same number now)
  const reads = Object.entries(sh.uniforms).map(([k, u]) => k + (table && FIXED.includes(k) ? '' : table && LIKE.test(k) ? u.value.toArray().join() : u && u.value && u.value.isTexture ? 't' + id(u.value) : u ? id(u) : 0)).join();
  const own = []; for (const k in mat) { if (FREE.has(k) || typeof mat[k] === 'function') continue; own.push(k + '=' + say(mat[k])); }
  return mat.customProgramCacheKey() + '|' + reads + '|' + own.join() + '|' + (table ? '' : mat.userData.envK ?? 1);
}

// `first` as a material that takes its paint from the corners
export function onePaint(first, table = null) {
  const m = new first.constructor().copy(first), key = first.customProgramCacheKey(); m.userData = { ...first.userData }; m.name = (first.name || 'paint') + ' (one paint)'; m.color.setRGB(1, 1, 1); m.envMap = first.envMap;
  if (table) { m.envMapIntensity /= first.userData.envK ?? 1; m.userData.envK = 1; }
  m.customProgramCacheKey = () => key + (table ? '-1t' : '-1p');
  m.onBeforeCompile = function (sh, r) {
    first.onBeforeCompile.call(first, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 paint, coat; varying vec3 vPaint; varying vec2 vCoat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = paint.rgb * paint.rgb; vCoat = coat.xy;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaint; varying vec2 vCoat;').replace(BASE, 'vec4 diffuseColor = vec4( vPaint, opacity );').replace(ROUGH, 'float roughnessFactor = vCoat.x;').replace(METAL, 'float metalnessFactor = vCoat.y;');
    if (!table) return;
    const own = fixed(sh), at = (i, a, b) => (i < 4 ? a : b) + '.' + 'xyzw'[i % 4], less = (s) => s.replace(/uniform\s+float\s+([^;]+);/g, (all, l) => { const keep = l.split(',').map((x) => x.trim()).filter((x) => !own.includes(x)); return keep.length ? 'uniform float ' + keep.join(', ') + ';' : ''; });
    sh.uniforms.ownTable = { value: table };
    sh.vertexShader = own.map((k, i) => `#define ${k} ${at(i, 'ownRow( 0 )', 'ownRow( 1 )')}\n`).join('') + less(sh.vertexShader).replace('#include <common>', '#include <common>\nuniform highp sampler2D ownTable; varying vec4 vOwnA, vOwnB; vec4 ownRow( const in int x ) { return texelFetch( ownTable, ivec2( x, int( skinIndex.x + .5 ) ), 0 ); }').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwnA = ownRow( 0 ); vOwnB = ownRow( 1 );');
    // (whole numbers are made whole again: on its way across a triangle one can lose its last digit, and patterns are made from them)
    sh.fragmentShader = own.map((k, i) => `#define ${k} ${WHOLE(k) ? `floor( ${at(i, 'vOwnA', 'vOwnB')} + .5 )` : at(i, 'vOwnA', 'vOwnB')}\n`).join('') + less(sh.fragmentShader).replace('#include <common>', '#include <common>\nvarying vec4 vOwnA, vOwnB;').replace('#include <envmap_common_pars_fragment>', '#include <envmap_common_pars_fragment>\n#define envMapIntensity ( envMapIntensity * vOwnB.w )');
  };
  return m;
}

// the paint of one material as the eight bytes a corner carries: colour (its root, for the dark ones' sake), roughness, metalness
const b = (x) => Math.round(255 * Math.min(1, Math.max(0, x)));
export const coatOf = (m) => [b(Math.sqrt(m.color.r)), b(Math.sqrt(m.color.g)), b(Math.sqrt(m.color.b)), 255, b(m.roughness), b(m.metalness), 0, 0];
export const paintable = (m) => !!m.color && Math.max(m.color.r, m.color.g, m.color.b) <= 1;
