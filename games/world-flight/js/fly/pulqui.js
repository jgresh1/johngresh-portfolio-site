// FMA I.Ae. 33 Pulqui II • the airframe, cockpit and Rolls-Royce Nene II exported
// from the interactive reconstruction. Geometry stays in metres, +X aft, +Y right, +Z up.
// Camera shots, chase flight and cross sections all use this same articulated aircraft.
import * as THREE from 'three';
import { ATMO, patch } from '../atmo.js';
import { navigationLenses } from './lighting.js?v=pu36';
import { Jet, fetchBin, clearMaterial, NOISE } from './jet.js';
import { neneFlowSpeed, rotorOptics } from './nene.js?v=pu46';
import { poseAviator } from './pulqui-crew.js?v=pu46';
import { ShadowProxy } from './merge.js';

export const PULQUI_VIEW = { dist: 18.35, height: 3.84, min: 9.5, size: 1.98, trackingShot: true };
export const PULQUI_VERSION = 3;
const D = Math.PI / 180, TAU = Math.PI * 2;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const body = new THREE.Matrix4().makeBasis(Z, X, Y);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const v = (a) => new THREE.Vector3().fromArray(a);
const one = (a) => ({ value: a });

function unpack(bytes, offset, length, ArrayType) {
  const out = new ArrayType(length);
  const bytesPer = out.BYTES_PER_ELEMENT;
  let value = 0;
  for (let i = 0; i < length; ++i) {
    let delta = bytes[offset + i];
    if (bytesPer > 1) delta |= bytes[offset + i + length] << 8;
    if (bytesPer > 2) delta |= (bytes[offset + i + 2 * length] << 16) | (bytes[offset + i + 3 * length] << 24);
    out[i] = value = (value + delta) | 0;
  }
  return out;
}

function vectors(bytes, info, n) {
  const size = info.length, result = new Float32Array(n * size);
  for (let a = 0; a < size; ++a) {
    const [offset, start, scale] = info[a], src = unpack(bytes, offset, n, Uint16Array);
    for (let i = 0; i < n; ++i) result[i * size + a] = start + src[i] * scale;
  }
  return result;
}

function geometry(g, bytes, palette) {
  const geo = new THREE.BufferGeometry(), n = g.n;
  const attr = (name, a, k, normalize = false) => geo.setAttribute(name, new THREE.BufferAttribute(a, k, normalize));
  attr('position', vectors(bytes, g.pos, n), 3);
  const normal = new Int8Array(n * 3);
  g.nrm.forEach((offset, j) => {
    const s = unpack(bytes, offset, n, Int8Array);
    for (let i = 0; i < n; ++i) normal[i * 3 + j] = s[i];
  });
  attr('normal', normal, 3, true);
  if (g.uv) attr('uv', vectors(bytes, g.uv, n), 2);
  const data = new Uint8Array(n * 4), paint = new Uint8Array(n * 3);
  const mid = g.mat == null ? null : unpack(bytes, g.mat, n, Uint16Array);
  const tone = g.tone == null ? null : unpack(bytes, g.tone, n, Uint8Array);
  for (let i = 0; i < n; ++i) {
    const p = palette[mid ? mid[i] : g.m];
    paint[i*3] = p[0]; paint[i*3+1] = p[1]; paint[i*3+2] = p[2];
    if(tone){
      const gain=Math.sqrt(tone[i]/176);
      for(let j=0;j<3;j++)paint[i*3+j]=Math.min(255,Math.round(p[j]*gain));
    }
    data[i*4] = p[3]; data[i*4+1] = p[4]; data[i*4+2] = p[5]; data[i*4+3] = p[6];
  }
  attr('color', paint, 3, true);
  attr('finish', data, 4, true);
  if (g.clip) attr('sectionDistance', vectors(bytes, [g.clip], n), 1);
  geo.setIndex(new THREE.BufferAttribute(unpack(bytes, g.idx, g.t * 3, n > 65535 ? Uint32Array : Uint16Array), 1));
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  return geo;
}

async function texture(bytes, rec) {
  const blob = new Blob([bytes.subarray(rec.start, rec.start + rec.length)], { type: 'image/webp' });
  let source = null, bitmap = false;
  // HTMLImageElement also works in browsers that cannot flip a WebP in createImageBitmap.
  if (globalThis.createImageBitmap) {
    try { source = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); bitmap = true; }
    catch { /* image decode below */ }
  }
  if (!source) {
    const url = URL.createObjectURL(blob);
    try { source = new Image(); source.src = url; await source.decode(); }
    finally { URL.revokeObjectURL(url); }
  }
  const t = new THREE.Texture(source);
  t.flipY = !bitmap; t.name = 'Pulqui / ' + rec.name; t.colorSpace = THREE.SRGBColorSpace;
  if (rec.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.fromArray(rec.repeat); }
  t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

const finishShader = (cut, fine, running) => ({
  vertPars: `attribute vec4 finish; varying vec4 pFinish; varying vec3 pLocal;
    ${cut ? 'attribute float sectionDistance; varying float pSection;' : ''}`,
  vert: `pLocal = position;
    #ifdef USE_INSTANCING
      pLocal=(instanceMatrix*vec4(position,1.)).xyz;
    #endif
    pFinish = finish; ${cut ? 'pSection = sectionDistance;' : ''}`,
  fragPars: `${fine ? NOISE : ''}
    varying vec4 pFinish; varying vec3 pLocal;
    ${cut ? 'varying float pSection;' : ''}
    uniform vec3 puExposure;
    ${running ? rotorOptics : ''}
    uniform float puCut, puPower, puDial, puGear, puPulse, puHeat, puSoak;
    uniform vec4 puLight, puWarn, puState;
    uniform float puCabin, puMotor, puDuct, puSweep, puLayer, puOpen, puBay;`,
  color: `
    ${cut ? 'if (puCut>.5 && pSection>0.) discard;' : ''}
    float cutGap = vWp.z + 4.60 - puSweep;
    bool cutting = puSweep < 8.0 && abs(puLayer)>.5;
    if (cutting && cutGap * puLayer < 0.) discard;
    // Vertex palette is stored in square-root space for dark enamel and rubber.
    diffuseColor.rgb *= vColor.rgb;
    diffuseColor.a *= pFinish.a;
    float pMark = floor(255.*pFinish.b+.5);
    ${running ? `
    if (puExposure.z<=155.) discard;
    float warm=float(pMark>75.5);
    float cover=smoothstep(155.,1285.,puExposure.z)*(.996-.212*exp(-puExposure.z/1700.));
    diffuseColor.a=min(.998,cover*(1.+.021*warm));
    diffuseColor.rgb*=exposeWheel(vec3(pLocal.x,pLocal.z,-pLocal.y),puExposure,warm);
    ` : ''}
    float pNoise = 0.;
    ${fine ? `
      float broad = kfbm(pLocal * 3.9) - .5;
      float patina = kfbm(pLocal * 95.) - .5;
      pNoise = (broad + .37*patina) * (.24 + .52*pFinish.g + .57*puMotor);
      if(puMotor>.5){
        float footprint=length(fwidth(pLocal));
        float visible=1.-smoothstep(.00061,.0043,footprint);
        float grain=(kvn(pLocal*691.)-.5)*visible;
        float roll=(kvn(pLocal*vec3(1481.,20.,28.))-.5)*visible;
        pNoise+=.47*grain+.391*roll;
        if(pMark==83.||pMark==81.||pMark==82.){
          float oxide=sin(39.*pLocal.x+1.21*patina+.36*grain+2.3*broad);
          diffuseColor.rgb*=mix(vec3(1.08,.89,.694),vec3(.801,.864,1.134),smoothstep(-.26,.958,oxide));
          diffuseColor.rgb*=1.+.163*patina+.158*grain;
        }
      }
      // Close views show woven fibres on the harness and small pebbles
      // in the gloves and leather seat. Fade when the weave is subpixel.
      if (pMark==79. || pMark==80.) {
        float fibre=1.-smoothstep(.00028,.002,length(fwidth(pLocal)));
        float grain=kfbm(pLocal*465.)-.5;
        pNoise+=grain*.61;
        if (pMark==79.) {
          vec2 uv=vec2(pLocal.x-pLocal.y,pLocal.z+.31*pLocal.y);
          pNoise+=fibre*.17*sin(uv.x*5110.)*sin(uv.y*4130.);
        }
      }
      if (pMark==77.) pNoise*=.1;
      diffuseColor.rgb *= clamp(1.+pNoise*.24,.78,1.17);
    ` : ''}
    // Occlusion under the cockpit coaming and the helmet brow.
    if (puCabin>.5) {
      if (pMark==78.) diffuseColor.rgb*=vec3(.62,.68,.77);
      if (pMark==79.) diffuseColor.rgb*=vec3(.43,.49,.52);
      if (pMark==80.) diffuseColor.rgb*=vec3(.5,.5,.54);
      if (pMark==77.) diffuseColor.rgb*=.68;
    }
    if (!gl_FrontFacing && puMotor<.5 && abs(puDuct)<.5) {
      #ifdef USE_MAP
        if (puCabin < .5) diffuseColor.rgb = vec3(.155,.166,.131);
      #endif
      diffuseColor.rgb *= vec3(.60,.61,.56);
    }
    #ifdef USE_MAP
      if (puDuct>.5) {
        // These openings expose the recessed sleeves and their backplates
        // on the exported model. pLocal is in metres with Z up.
        if (pLocal.x < -5.026) {
          vec2 a = pLocal.zy - vec2(.375,0.);
          vec2 b = pLocal.zy - vec2(.036,0.);
          vec2 c = pLocal.zy - vec2(-.167,0.);
          if (dot(a,a)<.000576 || dot(b,b)<.000961 || dot(c,c)<.00015625) discard;
        }
        diffuseColor.rgb = mix(vec3(.855,.84,.791), diffuseColor.rgb, smoothstep(-4.97,-4.51,pLocal.x));
      }
    #endif
    // The bifurcated inlet has a painted aluminium splitter. Light at the
    // lip reaches its face, then falls away down the two curving channels.
    if (puDuct>.5 && puOpen<.5) {
      float depth = max(0.,pLocal.x+5.31);
      diffuseColor.rgb *= .095+.87/(1.+5.8*depth*depth);
    }
    if (puDuct<-.5 && puOpen<.5) diffuseColor.rgb *= .27+.58*exp(-max(0.,4.25-pLocal.x)*3.1);
  `,
  rough: 'roughnessFactor = clamp(pFinish.r + pNoise*.155, .09, .995);',
  metal: 'metalnessFactor = pFinish.g;',
  normal: fine ? `
    // Micro-etching at the rim of rivets, seams and printed 1950s markings.
    vec3 pa = dFdx(vViewPosition), pb = dFdy(vViewPosition);
    vec3 pu = cross(pb, normal), pv = cross(normal, pa);
    float pd = dot(pa, pu);
    float heightP = pNoise * .000038;
    #ifdef USE_MAP
      heightP += dot(diffuseColor.rgb, vec3(.20,.68,.12)) * .00018;
    #endif
    vec3 deltaP = sign(pd) * (dFdx(heightP) * pu + dFdy(heightP) * pv);
    normal = normalize(normal + deltaP / max(abs(pd), 1e-10));
  ` : '',
  emissive: `
    if (puDuct>.5 && puOpen<.5) {
      float viewToLip = (1.-smoothstep(.11,.32,abs(pLocal.y))) * (1.-smoothstep(.34,.94,pLocal.x+5.31));
      float bounce = (.075+.212*viewToLip) * (1.-.9*uNight);
      totalEmissiveRadiance += diffuseColor.rgb * bounce * vec3(.87,.943,1.);
    }
    if (puDuct<-.5 && puOpen<.5) {
      totalEmissiveRadiance += diffuseColor.rgb * (.15-.12*uNight);
      // Only the deep end of the pipe sees incandescent turbine hardware.
      float distanceToWheel=max(0.,pLocal.x-.73);
      totalEmissiveRadiance += vec3(1.,.245,.053) * (.39*puSoak) * exp(-1.385*distanceToWheel);
    }
    // Soft light reflected from the apron reaches the down-facing walls
    // of the gear bays, with the deeper ribs and hoses still in shade.
    if (puBay>.01)
      totalEmissiveRadiance += diffuseColor.rgb * puBay * (.12+.084*max(0.,-vWn.y)) * (1.-.92*uNight);
    if (cutting) totalEmissiveRadiance += vec3(1.4,.62,.135) * (1.-smoothstep(.003,.034,abs(cutGap)));
    // The flame is recessed behind the perforations. Its uneven light
    // travels down each can. Heat stain on the cone decays with EGT.
    if (pMark==70. && puHeat>0.) {
      float phase = puExposure.y;
      float around = dot(pLocal.yz,vec2(18.3,32.44));
      float core = sin(37.*pLocal.x + around - phase + .91*sin(around));
      float gas = cos(55.*pLocal.x - 2.*phase + sin(pLocal.y*65.+phase) + core);
      float flicker = .878+.124*core+.106*gas;
      totalEmissiveRadiance += vec3(1.,.206+.132*flicker,.026+.035*core*core) * puHeat*flicker;
    }
    if (pMark==81.) {
      float cone = pLocal.x/.809;
      float fade = smoothstep(1.16,1.478,cone);
      totalEmissiveRadiance += vec3(.094,.036,.013) * puSoak * (1.-.79*fade);
    }
    if (pMark==82.||pMark==76.)
      totalEmissiveRadiance += vec3(.189,.052,.014) * puSoak * (.9+.11*cos(46.*length(pLocal.yz)));
    if (pMark==83.) totalEmissiveRadiance += vec3(.048,.012,.002) * puSoak;
    if (pMark==71.) totalEmissiveRadiance += vec3(1.,.87,.65) * puGear * puPower * puLight.y * 3.;
    if (pMark==72.) totalEmissiveRadiance += vec3(1.,.05,.011) * puPulse;
    if (pMark==73.) totalEmissiveRadiance += diffuseColor.rgb * puPower * puLight.x * 4.;
    if (pMark==74.) totalEmissiveRadiance += diffuseColor.rgb * puDial * vec3(1.,.79,.57);
    if (pMark>0. && pMark<15.) {
      float on = pMark<3.5 ? max(puGear,puLight.w) :
        pMark==4. ? puWarn.x : pMark==5. ? puWarn.y : pMark==6. ? puWarn.z :
        pMark==7. ? puWarn.w : pMark==8. ? puState.x : pMark==9. ? puState.y :
        pMark==10. ? puLight.y : pMark==11. ? puState.z : puLight.z;
      vec3 tint = pMark==4. ? vec3(1.,.029,.01) :
        ((puLight.w>.5 && pMark<3.5) || pMark==5. || pMark==6. || pMark==8.) ?
        vec3(1.,.46,.036) : vec3(.06,1.,.35);
      totalEmissiveRadiance += puPower * max(puState.w,on) * tint * 1.32;
    }
    totalEmissiveRadiance += diffuseColor.rgb * puLight.z * puPower * puCabin * vec3(.61,.465,.28);
    // Reflected night sky on the airframe and spill from the beacon dome.
    if (uNight>.01 && puCabin<.5 && puMotor<.5 && puDuct==0. && puSweep>8.) {
      float upSky=.54+.46*max(0.,vWn.y);
      totalEmissiveRadiance += diffuseColor.rgb * uNight * (.043*upSky);
      vec3 lampDelta=pLocal-vec3(-.28,0.,.957);
      totalEmissiveRadiance += vec3(.18,.002,.001)*puPulse*uNight*exp(-9.*dot(lampDelta,lampDelta));
    }
    totalEmissiveRadiance += diffuseColor.rgb * (.047*puCabin + .075*puMotor + .24*puOpen*abs(puDuct));
    ${cut ? 'if(puCut>.5) totalEmissiveRadiance += vec3(1.,.34,.072)*(1.-smoothstep(.001,.004,abs(pSection)));' : ''}
  `,
});

// A proxy shares its GPU attributes with the visible surface. Its draw range
// is independent, so the ground shadow does not require copying the shell.
function shadow(mesh) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', mesh.geometry.attributes.position);
  g.setIndex(mesh.geometry.index); g.boundingSphere = mesh.geometry.boundingSphere;
  const proxy = new ShadowProxy(g);
  mesh.add(proxy);
  return proxy;
}

// The intake and open main bay both have sight lines into the Nene. Put
// their surfaces at the front of the index buffer once, so assembled and
// cutaway views can share the same geometry without drawing the full core
// in flight. Coordinates are in the body frame. Keep moving shafts intact.
function exposedEngine(geo, moving) {
  const index = geo.index.array, xyz = geo.attributes.position.array;
  if (moving) return { inlet: index.length, bay: index.length };
  const exposed = new Uint8Array(xyz.length / 3);
  for (let v = 0, i = 0; i < xyz.length; v++, i+=3)
    exposed[v] = xyz[i] < -.87 ? 2 : xyz[i+2] < -.22 && Math.abs(xyz[i+1]) < .48 ? 1 : 0;
  const zone = new Uint8Array(index.length / 3);
  let inlet = 0, bay = 0;
  for (let t = 0, i = 0; i < index.length; t++, i+=3) {
    const k = zone[t] = Math.max(exposed[index[i]], exposed[index[i+1]], exposed[index[i+2]]);
    if (k === 2) inlet += 3;
    if (k) bay += 3;
  }
  const order = [bay, inlet, 0], src = index.slice();
  for (let t = 0, i = 0; i < src.length; t++, i+=3) {
    const k = zone[t], j = order[k]; order[k] += 3;
    index[j] = src[i]; index[j+1] = src[i+1]; index[j+2] = src[i+2];
  }
  return { inlet, bay };
}

class PulquiModel {
  constructor(man, bytes, maps, jet) {
    this.lod = man.level; this.man = man; this.jet = jet;
    this.model = new THREE.Group(); this.model.name = 'pulqui-' + this.lod;
    this.toBody = body.clone(); this.model.matrix.copy(body); this.model.matrixAutoUpdate = false;
    this.eye = new THREE.Vector3(-2.655, 0, 1.122).applyMatrix4(body);
    this.tris = 0; this.parts = {}; this.materials = []; this.glass = [];
    this.batches = []; this.joints = []; this.gear = -1; this.mode = '';
    this.u = { puExposure: one(new THREE.Vector3()), puCut: one(0), puSweep: one(12), puOpen: one(0), puPower: one(0), puDial: one(0), puGear: one(1), puPulse: one(0), puHeat: one(0), puSoak: one(0),
      puLight: one(new THREE.Vector4()), puWarn: one(new THREE.Vector4()), puState: one(new THREE.Vector4()) };
    this.tmp = new THREE.Quaternion(); this.tmp2 = new THREE.Quaternion();
    // Keep the seat, stick, pedals and throttle in the aircraft's original
    // coordinates. The crew has a single basis change, then 13 local joints.
    this.crewRig = {};
    this.pilot = new THREE.Group(); this.pilot.name = 'Test pilot';
    this.pilot.rotation.x = Math.PI/2;
    this.model.add(this.pilot);
    for (const r of man.rig) {
      const pivot = new THREE.Group(); pivot.name = r.name;
      pivot.position.fromArray(r.pose); pivot.quaternion.fromArray(r.pose, 3); pivot.scale.fromArray(r.pose, 7);
      const p = { ...r, pivot, at: pivot.position.clone(), q: pivot.quaternion.clone(), axis: r.axis && v(r.axis) };
      this.parts[r.name] = p; this.joints.push(p);
      if (r.kind === 'crew') {
        pivot.position.set(0,0,0); pivot.rotation.set(0,0,0); pivot.scale.setScalar(1);
        this.crewRig[r.key] = pivot; this.pilot.add(pivot);
      } else this.model.add(pivot);
    }
    const palette = man.materials.map(({ rgb, p }) => [...rgb.map(x => Math.round(255 * Math.sqrt(clamp(x)))), Math.round(255*p[0]), Math.round(255*p[1]), p[2], Math.round(255*p[3])]);
    const cache = new Map();
    for (const g of man.groups) {
      const { kind, tex, clear, alpha } = g, clip = !!g.clip;
      const inside = kind === 'cabin' || kind === 'instruments' || kind === 'crew' || kind === 'emptyBelts';
      const helmet = kind === 'crew' && this.joints[g.anchor]?.key === 'head';
      const running=kind==='rotorBlur';
      const metal = kind === 'engine' || kind === 'exhaust' || running;
      const paint = !clear && (kind === 'wing' || kind === 'skin' || (kind === 'outer' && tex >= 0));
      const fine = !running && this.lod === 'hi' && (paint || metal || inside || kind === 'gear' || kind === 'ribs');
      const duct = kind === 'intake' ? 1 : kind === 'duct' ? -1 : 0;
      const bay = kind === 'well' ? 1 : kind === 'gear' ? .57 : 0;
      const layer = (g.bits & 3) === 1 ? 1 : (g.bits & 3) === 2 ? -1 : 0;
      const key = [tex, clear, alpha, clip, paint, inside, metal, fine, duct, layer, bay, running, helmet].join('/');
      let m = cache.get(key);
      if (!m) {
        if (clear && !inside) {
          m = clearMaterial('jet-pulqui-canopy', new THREE.Vector2(.085, .56), 0x122429);
          m.userData.envK = .78; m.forceSinglePass = true;
        } else {
          const opt = { side: THREE.DoubleSide, color: 0xffffff, vertexColors: true,
            map: maps[tex] || null, roughness: .32, metalness: .22, transparent: clear || running, depthWrite: !clear,
            alphaTest: alpha, forceSinglePass: true };
          m = (paint || helmet) && fine ? new THREE.MeshPhysicalMaterial({ ...opt, clearcoat: helmet ? .32 : .68, clearcoatRoughness: helmet ? .101 : .148 }) : new THREE.MeshStandardMaterial(opt);
          patch(m, 'jet-pulqui-' + Number(clip) + Number(fine) + Number(running), finishShader(clip, fine, running),
            { ...this.u, puCabin: one(+inside), puMotor: one(+metal), puDuct: one(duct), puLayer: one(layer), puBay: one(bay) });
          m.userData.envK = duct > 0 ? .47 : duct < 0 ? .16 : helmet ? 1.2 : inside ? .51 : metal ? 1.19 : 1;
        }
        cache.set(key, m); this.materials.push(m);
      }
      const geo = geometry(g, bytes, palette);
      const mesh = g.copies ? new THREE.InstancedMesh(geo,m,g.copies.length) : new THREE.Mesh(geo, m);
      if(g.copies){
        const mx=new THREE.Matrix4();
        g.copies.forEach((pose,j)=>mesh.setMatrixAt(j,mx.fromArray(pose)));
        mesh.computeBoundingSphere();
      }
      const r = this.joints[g.anchor];
      mesh.name = 'Pulqui:' + kind; mesh.receiveShadow = !clear && !inside; mesh.castShadow = false;
      if (running) mesh.renderOrder=3;
      if (clear) { this.glass.push(mesh); mesh.renderOrder = inside ? 17 : 20; }
      (r?.pivot || this.model).add(mesh);
      if (!g.copies && !running && !clear && !inside && !['lines','well','duct','intake'].includes(kind)) shadow(mesh);
      if (r?.key === 'attitude' && geo.attributes.uv) {
        this.horizon = geo.attributes.uv; this.horizonBase = this.horizon.array.slice();
      }
      const exposed = kind === 'engine' && (g.bits & 2) && !g.copies ? exposedEngine(geo, !!r) : null;
      if (exposed) {
        // The upper chase view cannot see through either opening. Recheck
        // per camera because the floor reflection sees the belly too.
        const eye = new THREE.Vector3();
        mesh.onBeforeRender = (_renderer, _scene, camera) => {
          let count = Infinity;
          if (this.mode === 'whole') {
            eye.setFromMatrixPosition(camera.matrixWorld);
            this.model.worldToLocal(eye);
            count = this.gear > .002 && eye.z < -.42 ? exposed.bay :
              eye.x < -1.1 && Math.hypot(eye.y, eye.z) < 1.1 + .26 * -eye.x ? exposed.inlet : 0;
          }
          geo.setDrawRange(0, count);
        };
      }
      this.batches.push({ g, mesh, r, exposed }); this.tris += g.t*(g.copies?.length||1);
    }
    this.head = this.crewRig.head;
    poseAviator(THREE, this.crewRig, 0, 0, .24, 0, 0, 0);
    this.lenses=navigationLenses(this.u,ATMO.uniforms.uNight);
    this.lenses.visible=false;
    this.model.add(this.lenses);
    this.model.traverse(o => { if (!o.isShadowProxy) o.layers.set(1); });
    this.select('whole', false, 1);
  }

  // Only the necessary parts participate in each pass. Geometry and joint state
  // survive a cut or a return to the runway, including in the light build.
  select(mode, inside, gear, close = false) {
    const mask = ({ whole: 1, reveal: 3, cutaway: 2, engine: 4, section: 8 })[mode] || 1;
    const key = mode + '/' + inside + '/' + (gear > .002) + '/' + close + '/' + this.jet.aboard;
    if (this.lastSelect === key) return;
    this.lastSelect = key; this.mode = mode; this.u.puCut.value = +(mask === 8);
    let rendered = 0;
    for (const {g, mesh, r, exposed} of this.batches) {
      const k = g.kind;
      let show = (g.bits & mask) !== 0;
      let count = g.t*(g.copies?.length||1);
      if (exposed) {
        if (mask === 1) {
          count = (gear > .002 ? exposed.bay : exposed.inlet) / 3;
          show = !inside && count > 0;
        }
        mesh.geometry.setDrawRange(0, count * 3);
        for (const child of mesh.children) if (child.isShadowProxy) child.visible = mask !== 1;
      }
      if (mask === 1) {
        if (inside && ['well','exhaust','rotorBlur','duct','intake','gear'].includes(k)) show = false;
        // Dashboard shell, bezels and faces stay with the cockpit in every
        // exterior shot. Only the tiny separate handles and needles vary.
        if (k === 'instruments' && r && !(inside || close)) show = false;
        if (gear <= .002 && (k === 'well' || r?.stow)) show = false;
      }
      if (k === 'emptyBelts' && this.jet.aboard) show = false;
      if (k === 'crew' && (inside || !this.jet.aboard)) show = false;
      mesh.visible = show;
      if (show) rendered += count;
    }
    this.drawn = rendered;
  }

  setGear(extension, distance) {
    const { gear } = this.man, x = clamp(extension);
    if (x === this.gear && distance === this.distance) return;
    this.gear = x; this.distance = distance;
    let n = 1;
    while (n < gear.length-1 && gear[n] < x) ++n;
    const t = (x - gear[n-1]) / (gear[n]-gear[n-1]);
    for (const a of this.joints) if (a.kind === 'gear') {
      const p = a.pivot, u = a.keys[n-1], w = a.keys[n];
      p.position.set(u[0]+t*(w[0]-u[0]),u[1]+t*(w[1]-u[1]),u[2]+t*(w[2]-u[2]));
      p.quaternion.fromArray(u,3).slerp(this.tmp.fromArray(w,3),t);
      if (a.radius) p.rotateY((distance / a.radius) % TAU);
    }
  }

  apply(c) {
    const f = c.flight, on = c.power ?? (c.parked > .98 ? 0 : 1), gear = c.gear ?? 1;
    const spool = c.spool ?? f?.spool ?? c.thr, rotor = c.rotor || 0;
    const opening = c.exhibit === 'cutaway' && c.reveal < .9998;
    this.u.puOpen.value = +(c.exhibit === 'cutaway');
    this.u.puSweep.value = opening ? -5.95 + 12.4*c.reveal : 12;
    this.select(opening ? 'reveal' : c.exhibit || 'whole', this.jet.inside, gear, c.close || false);
    this.setGear(gear, c.rolled);
    if (this.pilot.visible && !this.jet.inside) poseAviator(THREE, this.crewRig, c.ail, c.elev, c.thr, c.rud, clamp(-c.look-.29*c.rud,-1,1), .23*c.elev);
    const s = this.u, sys = f?.systems, sw = sys?.switches;
    const bus = sys ? +sys.bus : on;
    this.lenses.visible=!!(sys && bus && !this.jet.inside && c.exhibit==='whole');
    s.puPower.value = bus;
    s.puExposure.value.set(rotor,c.glintAngle||0,c.shaftRPM||0);
    s.puDial.value = bus * (sw ? sw.panel*sw.dimmer*1.4 : 1) * (.34 + this.jet.uLamp.value * .35);
    const n1=clamp(c.shaftRPM/12300);
    const burning=sys ? +sys.burning : clamp((c.shaftRPM-1050)/1150);
    s.puHeat.value = burning*(.47+4.3*Math.pow(n1,1.92));
    s.puSoak.value = sys ? clamp((sys.egt-205)/469)**1.58 : burning*(.145+.855*n1*n1);
    s.puPulse.value = bus * (sw?.beacon ?? 1) * ((c.age || 0) % 1.08 < .094 ? 4.4 : 0);
    s.puGear.value = +(gear > .985);
    s.puLight.value.set(sw?.nav ?? 1, sw?.landing ?? 1, sw?.flood ?? 0, +(gear>.015 && gear<.985));
    s.puWarn.value.set(Number(sys ? !sys.generated : false), Number(sys ? !sys.feed||sys.main<95 : false), +(sys?.pressure<60), +(sys?.feed ?? on));
    s.puState.value.set(+(sys?.transferring ?? 0), +(sys?.burning ?? on), +(s.puPulse.value>0), sw?.test ?? 0);
    const alt = Math.max(0, f?.pos.y || 0), bank = sys?.gyroBank ?? (f?.bank || 0), pitch = sys?.gyroPitch ?? (f?.pitch || 0);
    const read = { speed: (f?.V || 0)*3.6, climb: f?.vs || 0,
      fuel: Math.max(0,1150-(c.fuelUsed || 0)), oil: (2.4+spool*3.91)*on,
      rpm: (2500+9800*spool)*on, egt: 18+(340+320*spool)*on, pressure: 136*on,
      volt: 28*on, amps: 11*on, alt: alt%1000 };
    if (sys) {
      read.fuel=sys.indicatedFuel; read.rpm=sys.rpm; read.egt=sys.indicatedTemp;
      read.pressure=sys.pressure; read.volt=sys.volt; read.amps=sys.amps;
    }
    this.readings=read;
    const ctl = { pitch:c.elev, yaw:c.rud, roll:c.ail, flap:c.flap, brake:c.brake || 0,
      gear, throttle:c.thr, landing:+(gear>.92), transfer:0, tank:0, flood:0, canopy:c.canopy || 0 };
    const column = this.tmp, q2 = this.tmp2;
    for (const r of this.joints) {
      const a = r.pivot;
      if (r.kind === 'gear' || r.kind === 'crew') continue;
      if (r.kind === 'rotor') { a.quaternion.copy(r.q).multiply(column.setFromAxisAngle(X, rotor)); continue; }
      if (r.kind === 'carriage') {
        const samples = this.man.gear, u=clamp(ctl.canopy);
        let i=1; while(i<samples.length-1 && samples[i]<u) ++i;
        const t=(u-samples[i-1])/(samples[i]-samples[i-1]), b=r.keys[i-1], d=r.keys[i];
        const at=j=>b[j]+t*(d[j]-b[j]);
        a.position.set(at(0),at(1),at(2)); a.scale.set(at(7),at(8),at(9));
        a.quaternion.fromArray(b,3).slerp(column.fromArray(d,3),t);
        continue;
      }
      if (r.kind === 'hood') { a.position.copy(r.at); a.position.x += ctl.canopy*.946; a.position.z += ctl.canopy*.08+.019*(1-(1-ctl.canopy)**7); continue; }
      if (r.kind === 'dial') {
        const angle = r.key === 'alt10' ? -TAU*(alt/10000%1) : r.key === 'heading' ? (sys?.gyroHeading ?? (f?.heading || 0))*D :
          r.key === 'attitude' ? bank : -D*(r.start+r.sweep*clamp((read[r.key] || 0)/r.max+r.zero));
        a.quaternion.copy(r.q).multiply(column.setFromAxisAngle(r.axis,angle));
      } else if (r.kind === 'control') {
        const val = r.key==='brake' ? c.brake : r.key==='flap' && f ? f.flapSet/f.spec.flap.steps :
          r.key==='gear' && f ? +f.gearDown : sw?.[r.key] ?? ctl[r.key] ?? on;
        a.quaternion.copy(r.q);
        switch (r.motion) {
          case 'column': a.quaternion.multiply(column.setFromAxisAngle(X,-c.ail*.153)).multiply(q2.setFromAxisAngle(Y,c.elev*.185)); break;
          case 'pedal': a.position.x = r.at.x + (r.key === 'portPedal' ? 1 : -1)*c.rud*.053; break;
          case 'quadrant': a.rotateX(.551-1.114*c.thr); break;
          case 'lever': a.rotateX((val-.5)*1.27); break;
          case 'toggle': a.rotateX((.5-val)*.986); break;
          case 'push': a.position.x = r.at.x - (sw?.test || 0)*.006; break;
          case 'rotary': a.rotateY(sw ? (.5-(r.key==='trim'?.5+sw.trim*.5:sw.dimmer))*D*270 : (r.key==='trim'?0:.282)); break;
        }
      } else a.quaternion.copy(r.q).multiply(column.setFromAxisAngle(r.axis, r.gain*(ctl[r.kind] || 0)));
    }
    if (this.horizon && this.jet.inside && this.prevPitch !== pitch) {
      this.prevPitch = pitch;
      const delta = clamp(pitch*.38,-.236,.236) * (this.lod === 'hi' ? .135 : .134);
      for (let i = 1; i < this.horizonBase.length; i += 2) this.horizon.array[i] = this.horizonBase[i] + delta;
      this.horizon.needsUpdate = true;
    }
  }
}

export class PulquiJet extends Jet {
  pose(dt, options = {}) {
    const f = options.flight, c = this.ctl;
    c.flight = f || null;
    c.age = options.shotTime ?? ((c.age || 0) + dt);
    c.spool = options.spool ?? f?.spool ?? options.throttle ?? 0;
    c.exhibit = options.exhibit || 'whole'; c.reveal = options.reveal ?? 1; c.close = options.close || false;
    c.power = options.power ?? f?.systems?.core ?? (f ? 1 : 0);
    c.gear = options.gear ?? f?.gear ?? 1;
    c.canopy = options.canopy ?? f?.systems?.canopy ?? 0;
    c.fuelUsed = f?.fuelUsed || 0;
    c.brake = options.brake ?? f?.systems?.brake ?? f?.input.brake ?? 0;
    const rpm=clamp(f?.systems?.rpm ?? (2500+9800*c.spool)*c.power,0,12300);
    const mean=.5*((c.shaftRPM ?? rpm)+rpm);
    c.rotor=options.rotor ?? ((c.rotor||0)+dt*TAU*mean/60)%TAU;
    c.jetTravel = options.jetTravel ?? ((c.jetTravel||0)+dt*.5*(neneFlowSpeed(c.shaftRPM??rpm)+neneFlowSpeed(rpm)))%4096;
    c.shaftRPM=rpm;
    c.glintAngle=options.glintAngle ?? ((c.glintAngle||0)+dt*(3+36*rpm/12300)*clamp(rpm/1260))%TAU;
    if (f?.systems?.switches.trim) {
      options = { ...options, pitch:clamp((options.pitch||0)+f.systems.switches.trim*.108,-1,1) };
    }
    super.pose(dt, options);
  }
  board(on) {
    if (this.aboard === on) return;
    super.board(on);
    this.active?.apply(this.ctl);
  }
  cockpit(on) {
    if (this.inside === on) return;
    super.cockpit(on);
    this.active?.apply(this.ctl);
  }
}
export async function loadPulqui(jet, level = 'hi', onProgress, base = './assets/pulqui/') {
  const key = 'pulqui-' + level;
  if (jet.has(key)) return key;
  const buf = await fetchBin(base + key + '.bin.gz?v=' + PULQUI_VERSION, onProgress);
  const count = new DataView(buf).getUint32(0,true);
  const man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,count)));
  if (man.format !== 2 || man.level !== level) throw Error('Unexpected Pulqui export');
  const src = new Uint8Array(buf,4+count);
  const maps = await Promise.all(man.textures.map(m => texture(src,m)));
  jet.addModel(key, new PulquiModel(man,src,maps,jet));
  return key;
}
