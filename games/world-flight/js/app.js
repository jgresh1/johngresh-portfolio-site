// app.js — World Flight: the title, the opening film, the globe a place is picked from, and then flying there.
//
// The flying itself is Tokyo Flight's (the same aircraft, flight model, controls, clouds, weather, sky and sound,
// in js/fly and beside this file). What is new is where the world comes from. There the ground, the buildings and
// the runway were Japan's surveys of Tokyo; here they are built for whatever place is picked, from sources that
// cover the Earth (net.js): photographs and heights for the ground (terrain.js), OpenStreetMap for water and
// buildings (maps.js), OurAirports for runways (airports.js). The scene's origin is put under that place, and
// moved along with the aircraft as it flies (`rebase` below), so a flight can go on for as long as the fuel of
// the imagination lasts.
import * as THREE from 'three';
import { ATMO, setTime, relight, drawAir, installCascades, SunShadows, makeSky, makeEnvironment } from './atmo.js';
import { Terrain, GroundBake } from './terrain.js';
import { Land } from './land.js';
import { Trees, climate } from './trees.js';
import { makeGround, dryness } from './ground.js';
import { Waves } from './water.js';
import { Clouds } from './clouds.js';
import { Weather, CONDITIONS, MENU, localNow } from './weather.js';
import { Precip, Bolt } from './precip.js';
import { Maps } from './maps.js';
import { OsmCity } from './city.js';
import { Ahead } from './ahead.js';
import { levelled } from './landmarks.js';
import { Airports } from './airports.js';
import { TaxiLamps } from './fly/taxi.js';
import { Globe, subsolar } from './globe.js';
import { Picker } from './picker.js';
import { setOrigin, moveOrigin, worldToGeo, geoToWorld, destination } from './geo.js';
import { NET, SRC, creditsHtml, creditsText } from './net.js';
import { TIERS, ORDER, graphicsDevice, pickTier, Governor, Pace, cleanEdges } from './fly/perf.js';
import { Slim } from './fly/slim.js';
import { SlimRoom } from './fly/slimroom.js';
import { Jet, loadJet, addLod, GEAR_H, prebuild as buildShaders } from './fly/jet.js';
import { SHADERS, Unveil } from './fly/ready.js';
import { Rest, leanShadow } from './fly/rest.js';
import { Late } from './fly/late.js';
import { PulquiJet, loadPulqui, PULQUI_VIEW } from './fly/pulqui.js';
import { BlackbirdJet, loadSR, SR_VIEW } from './sr/ship.js';
import { Blackbird, sonic } from './sr/systems.js';
import { blackbirdURL } from './sr/entry.js';
import { Flight, SPEC, AD1, PULQUI, SR71, YB49 } from './fly/flight.js';
import { JetPlant } from './lab/plant.js';
import { loadAD1, AD1_VIEW } from './fly/ad1.js';
import { FINE } from './fly/finish.js';
import { Effects, heatOf, topSpeed } from './fly/fx.js';
import { Rig } from './fly/chase.js';
import { directBeam } from './fly/lighting.js';
import { FlightDeck } from './fly/deck.js';
import { Input, padNav } from './fly/input.js';
import { Sound } from './fly/sound.js';
import { Hangar } from './fly/hangar.js';
import { Optics } from './fly/optics.js';
import { Film, T as FILM } from './fly/film.js';
import { Arrival } from './fly/arrive.js';
import { Approach } from './fly/approach.js';
import { Roofs } from './fly/roofs.js';
import { Touch } from './fly/touch.js';
import { MiniMap } from './fly/minimap.js';

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp, D2R = Math.PI / 180;
const store = { get(k, d) { try { return localStorage.getItem('world.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('world.' + k, v); } catch { /* private window */ } } };
const hop = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
const REBASE = 12000;                                     // metres from the origin at which it is moved under the aircraft
// what each level of detail is given of the things only this game has: buildings (how far out they are drawn, `bFar`,
// how small one may look before it is left out, `bpx`, whether their walls have depth and rooms and small parts,
// `bFine`, how far out those parts are drawn, `bKit`, and how fine the pictures of the wall materials are, `bSkin`),
// and the globe's cloud and light pictures
const WORLD = {
  phone: { bFar: 4200, bMB: 100, bpx: 8, bFine: false, bKit: 0, bSkin: 128, bCells: 6, maxZ: 17, around: 1500, aroundK: 4, demZ: 13, cloudZ: 2, nightZ: 2, jobs: 4 },
  low: { bFar: 6200, bMB: 140, bpx: 6, bFine: false, bKit: 0, bSkin: 256, maxZ: 18, around: 2500, aroundK: 4, demZ: 13, cloudZ: 3, nightZ: 3, jobs: 5 },
  mid: { bFar: 9000, bSky: 40000, bMB: 180, bpx: 4.2, bFine: true, bKit: 420, bSkin: 512, maxZ: 19, around: 4000, aroundK: 2, demZ: 13, cloudZ: 3, nightZ: 3, jobs: 8 },
  high: { bFar: 14000, bSky: 46000, bMB: 280, bpx: 3, bFine: true, bKit: 750, bSkin: 512, maxZ: 20, around: 6000, aroundK: 2, aniso: 16, demZ: 13, cloudZ: 4, nightZ: 4, jobs: 10 },
};

if (window.__boot) window.__boot.mark = '&v=wf40'.slice(3);          // (the version this program is; the page compares it with its own: index.html)
async function boot() {
  const GFX = graphicsDevice(), tierName = pickTier(Q, GFX), tier = TIERS[tierName], W = WORLD[tierName];
  // the close-range surface finishes of the aircraft (finish.js): not on phones or the low tier, which get the plain materials
  FINE.on = Q.has('fine') ? Q.get('fine') !== '0' : !(tierName === 'phone' || tierName === 'low'); FINE.size = tierName === 'high' ? 1024 : 512;
  const touch = Q.get('touch')==='1' || matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
  document.body.classList.toggle('touch', touch);
  const app = $('app'), view = $('view');
  const fitApp = () => { document.documentElement.style.setProperty('--app-h', (window.visualViewport?.height || innerHeight) + 'px'); };
  fitApp(); addEventListener('resize', fitApp); window.visualViewport?.addEventListener('resize', fitApp);

  const clean = Q.has('aa') ? Q.get('aa') !== '0' : cleanEdges(tierName, GFX.raw), renderer = new THREE.WebGLRenderer({ antialias: clean, powerPreference: 'high-performance' });
  // The order things are drawn in is three.js's own (by material, then nearest first; see-through things furthest
  // first), but its sorters answer with a difference of two distances, and the browser's engine makes a throwaway
  // object of each such answer: 7 MB a second at 160 frames a second. These answer -1 or 1 and make nothing.
  renderer.setOpaqueSort((a, b) => (a.groupOrder !== b.groupOrder ? (a.groupOrder < b.groupOrder ? -1 : 1) : a.renderOrder !== b.renderOrder ? (a.renderOrder < b.renderOrder ? -1 : 1)
    : a.material.id !== b.material.id ? (a.material.id < b.material.id ? -1 : 1) : a.materialVariant !== b.materialVariant ? (a.materialVariant < b.materialVariant ? -1 : 1) : a.z !== b.z ? (a.z < b.z ? -1 : 1) : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  renderer.setTransparentSort((a, b) => (a.groupOrder !== b.groupOrder ? (a.groupOrder < b.groupOrder ? -1 : 1) : a.renderOrder !== b.renderOrder ? (a.renderOrder < b.renderOrder ? -1 : 1)
    : a.z !== b.z ? (a.z > b.z ? -1 : 1) : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  view.appendChild(renderer.domElement);
  const cv = renderer.domElement;
  if (GFX.software) {
    const w = $('warn');
    w.innerHTML = '<b>This window is drawing without a graphics card</b>, so it will be slow and plain. Open this address in Chrome, Edge, Firefox or Safari.';
    w.style.display = 'block'; w.onclick = () => { w.style.display = 'none'; };
  }
  const note = (s) => { $('note').textContent = s; };
  const BOOT = window.__boot || (window.__boot = {});      // the page's own watchdog reads this (index.html)
  const load = (f) => { $('start').style.setProperty('--load', Math.min(1, f).toFixed(3)); };
  BOOT.stage = 'aircraft'; note('Loading the aircraft'); load(0.1);
  const credits = () => { for (const id of ['credit', 'gCredit', 'mCredit']) { $(id).innerHTML = creditsHtml(); $(id).title = creditsText(); } };
  credits();

  /* ---------------------------------------------------------------- the hangar and the four aircraft: enough for the title */
  installCascades();
  let timeMode = Q.has('t') ? 'set' : store.get('time', 'live');
  const hourTag = Number(Q.get('t') ?? store.get('hour', 9.5));
  setTime(Number.isFinite(hourTag) ? clamp(hourTag, 0, 24) : 9.5, localNow(0).day);
  const hangar = new Hangar(renderer, tier); if (tierName === 'phone') leanShadow(hangar.sun, true);
  // Every device photographs the hangar through the lens (one set of shaders for the room, its reflections and the
  // floor's mirror); phones and weak cards take its plain way.
  const plainLens = Q.get('lens') === '0' || tierName === 'phone' || tierName === 'low';
  const optics = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? new Optics(renderer, { high: 4, mid: 2, low: 4, phone: clean ? 4 : 0 }[tierName] ?? 2, plainLens) : null;
  // Three compiles an entire subtree, including hidden models. Limit the
  // first two passes to the objects that contribute to the reflection map
  // and the title respectively. The target scene supplies the real lights.
  const prepareRoom = async (target, contents = null) => {
    const sc = hangar.scene, cam = hangar.camera, previous = renderer.getRenderTarget();
    const batch = new THREE.Group();
    batch.traverse = contents || (visit => sc.traverseVisible(o => {
      if (o.material && o.layers.test(cam.layers)) visit(o);
    }));
    let pending;
    try {
      try {
        renderer.setRenderTarget(target);
        pending = renderer.compileAsync(batch, cam, sc);
      } finally { renderer.setRenderTarget(previous); }
      await pending;
    } catch (e) { console.warn('precompile', e); }
  };
  // Load and decompress the aircraft while the driver builds the empty room.
  const roomProbe = new THREE.WebGLRenderTarget(8, 8, {type: THREE.HalfFloatType});
  const roomReady = prepareRoom(roomProbe).finally(() => roomProbe.dispose());
  const sound = new Sound();
  const flyLod = Q.get('jet') || tier.jet, filmLod = Q.get('jet') || tier.jetFilm || tier.jet;
  let mode = 'title', stageLod = filmLod;                                   // what stands in the hangar: the film's models, unless the card cannot draw them smoothly (stageWatch)
  // Every device starts with the small models, so the title is up as soon as those are here. The
  // close-up model for the chosen aircraft arrives behind the title.
  // The YB-49 is 52 m across and stands in the hall by itself, so there are two lots: the four that stand together, and
  // the wing. The title waits for the lot that holds the aircraft it opens with. The other comes quietly afterwards (bringLot).
  // (A phone waits for the chosen one alone, and the others join it one at a time: single.)
  const FOUR = ['pulqui', 'ad1', 'katy', 'sr71'], single = tierName === 'phone' && !Q.has('allfour'), lotOf = (name) => (single || name === 'yb49' ? [name] : FOUR), got = {};
  const adHolder = new Jet(), puHolder = new PulquiJet(), srHolder = new BlackbirdJet(); let katyHolder = new Jet(), ybHolder = new Jet(), YB = {};
  const part = (g, t, most) => Math.min(g / (t || most), 1);
  const loadLo = {
    pulqui: (tell) => loadPulqui(puHolder, 'lo', (g, t) => tell(part(g, t, 1.87e6))),
    ad1: (tell) => loadAD1(adHolder, 'lo', (g, t) => tell(part(g, t, 1.88e6))),
    katy: (tell, hold) => loadJet('lo', undefined, (g, t) => tell(part(g, t, 1.55e6)), hold).then((j) => { katyHolder = j; }),
    sr71: (tell) => loadSR(srHolder, 'lo', tell),
    yb49: async (tell, hold) => { YB = await import('./yb/pack.js'); const j = new YB.YB49Jet(); j.hold = !!hold; j.gl = renderer; j.bare = 1; await Promise.all([YB.loadYB(j, 'lo', tell), hangar.light.wing()]); ybHolder = j; },
  };
  const lotShare = (names) => names.reduce((s, n) => s + (got[n] || 0), 0) / names.length;
  // (nobody waiting: one after another; `here` hears of each as soon as it is unpacked)
  const loadLot = async (names, tell, hold, here) => {
    const jobs = []; for (const n of names) { const job = loadLo[n]((f) => { got[n] = f; tell(lotShare(names)); }, hold).then(() => { here?.(n); }); jobs.push(job); if (hold && !wanted && !afterwards) await job; } return Promise.all(jobs);
  };
  const tellFirst = (f) => { load(0.1 + 0.68 * f); note('Loading the aircraft ' + Math.round(Math.min(f, 1) * 100) + '%'); };
  let opening = lotOf(BOOT.choice || Q.get('plane') || store.get('aircraft3', 'pulqui'));
  try { await loadLot(opening, tellFirst); }
  catch (e) { if (opening[0] !== 'yb49') throw e; console.warn('YB-49', e); await loadLot(opening = lotOf('pulqui'), tellFirst); }
  BOOT.stage = 'scene'; note('Setting the scene'); load(0.8);
  srHolder.close = tier.jet === 'hi';
  srHolder.gl = renderer; srHolder.ahead = (m) => buildShaders(renderer, m, () => [{ env: envRT?.texture, camera, scene }]);   // the light model's cabin, made in the first seconds of a flight (sr/ship.js)
  // the full models, when they come, wait for their shaders (jet.js, addModel), and so does a whole lot that comes after the title
  const holdBack = (names, on = FINE.on) => { for (const n of names) ({ sr71: srHolder, pulqui: puHolder, ad1: adHolder, katy: katyHolder, yb49: ybHolder })[n].hold = on; };
  holdBack(opening);
  // Reuse the sculpted gloves from the other airframe for the full model.
  const lendGloves = () => { if (katyHolder.hands) { puHolder.hands = katyHolder.hands; puHolder._pilot = null; } };
  lendGloves();
  const PLANES = {
    sr71: { name: 'Lockheed SR-71A', line: 'SR-71A · Twin J58 engines. Reheat above 80% power. Gear is automatic.', spec: SR71, view: SR_VIEW, jet: srHolder, key:l=>'sr71-'+l, at:new THREE.Vector3(23.8,0,-.3), gearH:SR71.gearH, nose:-20.1, wide:16.94, blob:null },
    pulqui: { name: 'FMA Pulqui II', line: 'Pulqui II · Swept wing, Nene II turbojet. Gear is automatic.', spec: PULQUI, view: PULQUI_VIEW, jet: puHolder, key: l => 'pulqui-' + l, at: new THREE.Vector3(0, 0, -4.6), gearH: PULQUI.gearH, nose: -5.585, wide: 10.6, blob: null },
    ad1: { name: 'NASA AD-1', line: 'NASA AD-1. Its wing turns as it gains speed.', spec: AD1, view: AD1_VIEW, jet: adHolder, key: (l) => 'ad1-' + l, at: new THREE.Vector3(-9.92, 0, 8.48), gearH: AD1.gearH, nose: -6.3, wide: 9.8, blob: null },
    katy: { name: 'Payen Katy', line: 'Payen Katy.', spec: SPEC, view: { dist: 11.5, height: 2.5, min: 6.5, size: 1, down: .239, field: 75 }, jet: katyHolder, key: (l) => l, at: new THREE.Vector3(10.91, 0, 5.05), gearH: GEAR_H, nose: -3.3, wide: 5.4, blob: null },
    // (alone: nothing else stands in the hall with it; tilt: it parks two and a half degrees nose up)
    yb49: { name: 'Northrop YB-49', line: 'YB-49 · Flying wing, eight J35 jets. Gear is automatic.', spec: YB49, view: YB.YB_VIEW || { dist: 58, height: 12, min: 30, size: 3.6, down: .17, field: 62 }, jet: ybHolder, key: (l) => 'yb49-' + l, at: new THREE.Vector3(0, 0, 1), gearH: YB49.gearH, nose: -7.28, wide: 52.43, blob: null, alone: true, tilt: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), YB49.wheels.sit * D2R) },
  };
  // what the wing brings besides itself: how it is seen, its part of the film, its engines' voice and their smoke
  const wingHere = () => {
    if (!YB.YB_VIEW) return; PLANES.yb49.view = YB.YB_VIEW;
    film.scripts.yb49 = YB.WING_FILM; sound.voices.yb49 = YB.eightJets; fx.soot ||= new YB.Soot(fx);
  };
  const fleet = Object.values(PLANES);
  for (const P of fleet) P.top = topSpeed(P.spec);
  // Feature the Pulqui on the first visit to this edition. A choice made here or
  // on the globe is remembered. Existing plane-specific links always take priority.
  const choice = BOOT.choice || Q.get('plane') || store.get('aircraft3', 'pulqui');
  let plane = Object.hasOwn(PLANES, choice) && opening.includes(choice) ? choice : opening[0];
  sound.aircraft=plane;
  let jet = PLANES[plane].jet;                              // the one being flown
  // (a full model only where it has been made ready: in the hall, in the world, or both; the light one stands in until then)
  const useLod = (name, lod) => { const P = PLANES[name], ready = P.jet.models[P.key(lod)]?.places; if (lod === 'hi' && ready && !ready.has(onStage() ? hangar.scene : scene)) lod = 'lo'; return P.jet.use(P.key(lod)) || P.jet.use(P.key('lo')); };
  const SW = { asked: false, built: false, drawn: 0 };          // the film's warm-up of the hangar (warmStage)
  let startedDone; const started = new Promise((r) => { startedDone = r; });      // the start-up's own shader building is over
  const onStage = () => stage.parent === hangar.scene && adHolder.root.parent === stage;
  // Only the selected aircraft and the close-ups in its film need full
  // geometry. Hold one request per aircraft across rapid selection changes.
  let requestFine = () => {};
  // (the wing's full model is 13 MB: a computer that flies the light models does not load that for the hangar alone)
  const lightOnly = (name) => name === 'yb49' && flyLod === 'lo';
  const isHere = (name) => !!PLANES[name].jet.active, stands = (P) => !P.alone === !PLANES[plane].alone;
  const featured = name => name === plane;
  const stageModels = (film = false) => {
    for (const name of Object.keys(PLANES)) {
      const lod=featured(name,film) ? stageLod : 'lo';
      if(lod==='hi' && !STAGE.turning) requestFine(name);          // (not in the middle of a change: `changing` asks for it when the picture is back)
      useLod(name,lod);
    }
  };
  // A held model's shaders are built before it is shown (jet.js, prebuild): for where it stands now first, then the other place.
  const prebuild = (m, there) => buildShaders(renderer, m, () => {
    const S = { env: hangar.env?.texture, camera: hangar.camera, scene: hangar.scene, target: optics ? optics.rt : null }, W = { env: envRT?.texture, camera, scene };
    return late ? [onStage() ? S : W] : onStage() ? [S, W] : [W, S];          // (a flight asks for its own again: on a phone that is soon enough)
  }, there, late?.rush);
  // The lot the title did not wait for: its files, then its shaders, and only then can one of it be chosen.
  const lots = new Map();
  const breath = () => new Promise((r) => setTimeout(r, 12));          // (a picture in between: two pieces of work are never one stop)
  const bringLot = (name) => {
    const names = lotOf(name), key = names[0]; if (names.every(isHere)) return Promise.resolve();
    if (!lots.has(key)) lots.set(key, started.then(async () => {
      if (name !== 'yb49') holdBack(names, true); if (late) puHolder.rush = srHolder.rush = late.rush;
      const ready = async (n) => {
        await breath();
        const P = PLANES[n], was = P.jet, now = { katy: katyHolder, yb49: ybHolder }[n];
        if (now && now !== was) { P.jet = now; was.root.removeFromParent(); if (jet === was) { jet = now; rig.jet = now; } }
        if (n === 'yb49') { wingHere(); if (plane === n) rig.fit(P.view); }
        P.jet.setEnv(onStage() ? hangar.env.texture : envRT.texture, onStage() ? 1 : 1.15);
        const m = P.jet.models[P.key('lo')]; await fx.fitSoon(m); slim(P); await prebuild(m);
      };
      // Two at a time get their shaders while the next is unpacked. (The Katy first: the Pulqui's pilot wears the gloves that come with it.)
      const line = [Promise.resolve(), Promise.resolve()]; let turn = 0;
      await loadLot(names === FOUR ? ['katy', 'pulqui', 'ad1', 'sr71'] : names, (f) => sayComing(f), true, (n) => { if (n === 'katy') lendGloves(); const k = turn++ % 2; line[k] = line[k].then(() => ready(n)); line[k].catch(() => {}); });
      await Promise.all(line);
      for (const n of names) { const P = PLANES[n]; P.jet.release(P.key('lo')); P.jet.use(P.key('lo')); if (onStage()) { place(P); late?.enter(P); } }
      holdBack(names); fx.warm(camera);
      thinOut(names.map((n) => PLANES[n].jet.models[PLANES[n].key('lo')].slim).filter(Boolean)).catch((e) => console.warn('slim', e.message || e));
    }).catch((e) => { lots.delete(key); throw e; }));
    return lots.get(key);
  };
  if (filmLod !== 'lo' || flyLod !== 'lo') {
    // (declared before the full models are asked for: they can arrive while the start-up below is still waiting on shaders)
    // The full models carry the close-range finishes (finish.js): shaders the light models do not use. They are built
    // off the main thread, once the start-up's own building is done, and only then is the model shown: shown at once,
    // the title stopped while they were built.
    const bringIn = (name) => {
      const P = PLANES[name], m = P.jet.models[P.key('hi')];
      const show = () => { P.jet.release(P.key('hi')); if (onStage() ? stageLod === 'hi' && featured(name,mode==='film') : plane === name && flyLod === 'hi') useLod(name, 'hi'); SW.asked = false; };
      const built = m && m.held ? started.then(breath).then(() => fx.fitSoon(m)).then(() => prebuild(m, show)) : Promise.resolve();
      return built.then(() => { show(); m?.warm?.(renderer); });
    };
    const pending=new Map();
    const fetchModel={
      sr71:()=>loadSR(srHolder,'hi'),
      pulqui:()=>loadPulqui(puHolder,'hi'),
      ad1:()=>loadAD1(adHolder,'hi'),
      katy:()=>addLod(katyHolder,'hi'),
      yb49:()=>YB.loadYB(ybHolder,'hi')
    };
    requestFine=name=>{
      if(!isHere(name) || lightOnly(name))return;
      if(pending.has(name))return pending.get(name);
      const job=fetchModel[name]().then(()=>bringIn(name)).catch(e=>{
        pending.delete(name);
        console.warn('full model',name,e.message||e);
      });
      pending.set(name,job);
      return job;
    };
    // Keep fine mesh decoding off the critical path to the first frame.
    started.then(() => requestFine(plane));
  }
  // The other lot comes by itself while the visitor is still choosing, beside the full model of the chosen one. A phone only
  // fetches their files, so that they are at hand: what they unpack to would take memory from the aircraft in use.
  // Someone who saves data, or whose line is slow, gets them when they ask.
  const quietly = async () => {
    const line = navigator.connection, other = opening[0] !== 'yb49' ? 'yb49' : FOUR[0], spare = () => new Promise((r) => (late?.rush ? r() : window.requestIdleCallback ? requestIdleCallback(r, { timeout: 4000 }) : setTimeout(r, 300)));
    if (late ? !late.brings : line?.saveData || /2g|3g/.test(line?.effectiveType || '')) return;
    while (document.hidden || inspection.open || mode !== 'title' && mode !== 'globe') await new Promise((r) => setTimeout(r, 2000));
    await spare(); if (lots.size && !late) return;
    const get = (file) => fetch(file, { priority: 'low' }).then((q) => q.arrayBuffer()).catch(() => {});
    // (a computer: all on their way at once, unpacked one after another)
    if (tierName !== 'phone') { for (const file of window.otherLot || []) if (/\/assets\//.test(file)) get(file); bringLot(other).catch((e) => console.warn(other, e)); return; }
    const files = async () => { for (const file of window.otherLot || []) await get(file); };
    if (other !== 'yb49') await files();
    if (late) {
      for (const n of FOUR) { while (document.hidden || inspection.open || mode !== 'title' || PLANES[plane].alone) await new Promise((r) => setTimeout(r, 1000)); await bringLot(n).catch((e) => console.warn(n, e)); await spare(); }
      late.coming = false;
    }
    if (other === 'yb49') await files();
  };
  started.then(async () => { const full = requestFine(plane); if (tierName === 'phone') await full; if (!late) await new Promise((r) => setTimeout(r, tierName === 'phone' ? 1500 : 400)); quietly(); });
  const stage = new THREE.Group(); hangar.scene.add(stage);
  const late = single ? new Late({ hangar, stage, planes: PLANES, stands, canvas: renderer.domElement }) : null; late?.fetch();
  const place = (P) => {
    stage.add(P.jet.root); P.jet.board(false); P.jet.cockpit(false);
    P.jet.root.position.set(P.at.x, P.gearH, P.at.z); if (P.tilt) P.jet.root.quaternion.copy(P.tilt); else P.jet.root.quaternion.identity(); P.jet.root.visible = stands(P);
    P.jet.pose(0, { parked: 1, gear: 1 });
  };
  const park = () => fleet.forEach(place);
  const stageEnv = (force) => {
    const e = hangar.refreshEnv(stage, force);
    for (const P of fleet) P.jet.setEnv(e, 1);
  };
  park(); hangar.morning();
  await Promise.race([Promise.all([roomReady, hangar.light.ready]), new Promise(r => setTimeout(r, 9000))]);
  hangar.relight(); stageEnv(true);

  /* ---------------------------------------------------------------- the world */
  const scene = new THREE.Scene();
  scene.environmentIntensity = 0.45;
  const camera = new THREE.PerspectiveCamera(55, 1, 1, 200000);
  const sky = makeSky(); scene.add(sky);
  const shadows = new SunShadows(scene, { radii: tier.cascades, sizes: tier.csize, near: { size: tier.jetShadow, radius: 7 } }); if (tierName === 'phone') { leanShadow(shadows.near); shadows.half = true; }
  const fill = new THREE.HemisphereLight(0x8ea4cc, 0x4c4238, 0); scene.add(fill);         // the night's soft light: the sky's from above, the lit ground's from below
  const bounce = new THREE.HemisphereLight(0xece9e2, 0xa89f90, 1); scene.add(bounce);
  for (const l of [...shadows.all, fill, bounce]) l.layers.enable(1);
  // The air round the aircraft (fx.js): heat behind the pipes, vapour over the wings, smoke from the tyres. It is lit
  // by what lights the aircraft, and told how damp the air is: damper under cloud, near its base and in rain.
  const fx = new Effects({ renderer, haze: FINE.on }), fxV = new THREE.Vector3();
  for (const P of Object.values(PLANES)) for (const m of Object.values(P.jet.models)) fx.fitTo(m);          // (the models here already: their vapour is built with them)
  // A phone draws each aircraft as a few welded meshes, and no more of it than its screen can show (slim.js). The YB-49
  // is made of a few meshes as it is.
  const slims = [], lighten = tierName === 'phone' && Q.get('slim') !== '0', slim = (P) => { const m = P.jet.models[P.key('lo')]; if (lighten && m && !P.alone && !m.slim) slims.push(new Slim(m, renderer)); };
  [PLANES[plane], ...fleet].forEach(slim);
  // (the first of them, then the hall, the others, and last what is inside them all)
  const thinOut = async (list, room) => { await Promise.all([...list.slice(0, 1).map((s) => s.thin()), room?.(), ...list.slice(1).map((s) => s.thin())]); for (const s of list) await s.thin(true); };
  if (lighten) hangar.reflection.eye.dull = 2;
  if (lighten) started.then(() => thinOut(slims.slice(), () => new SlimRoom(hangar).make((meshes) => prepareRoom(optics ? optics.rt : null, (visit) => meshes.forEach(visit))))).catch((e) => console.warn('slim', e.message || e));
  const fxStep = (dt, more) => {
    const L = shadows.all[0], N = weather.now || {}; let r = 0, g = 0, b = 0;
    if (L) { r += L.color.r * L.intensity; g += L.color.g * L.intensity; b += L.color.b * L.intensity; }
    for (const [H, k] of [[bounce, 1], [fill, 1]]) { r += H.color.r * H.intensity * k; g += H.color.g * H.intensity * k; b += H.color.b * H.intensity * k; }
    // The sky lights it as well (it is what still lights the aircraft when the sun is low: most of this at dusk,
    // little at midday), and after dark the aircraft's own lamps reach it.
    const sz = ATMO.uniforms.uZenith.value, sh = ATMO.uniforms.uHorizon.value, sk = 0.45 * (1 - 0.8 * ATMO.sunLight), lamp = 0.015 * ATMO.night;
    fx.setLight(r / Math.PI + sk * (0.6 * sz.r + 0.35 * sh.r) + lamp, g / Math.PI + sk * (0.6 * sz.g + 0.35 * sh.g) + lamp, b / Math.PI + sk * (0.6 * sz.b + 0.35 * sh.b) + lamp * 1.08, fxV.copy(ATMO.sunDir).transformDirection(camera.matrixWorldInverse));
    const humid = clamp(0.3 + 0.4 * (N.low || 0) + (N.rain > 0 || N.snow > 0 ? 0.25 : 0) + 0.3 * (1 - clamp(((N.lowBase ?? 3000) - (flight.agl || 0)) / 1500, 0, 1)), 0.3, 1);
    fx.update(dt, { jet, camera, wind: flight.wind, humid, night: ATMO.night, top: PLANES[plane].top, gMax: flight.spec.nMax, ...more });
  };
  let envRT = null, envDue = 0, exposure = 1;
  const applyLight = () => {
    fill.intensity = 0.30 * ATMO.night;
    bounce.intensity = 0.34 * Math.min(ATMO.clear.all, 1.6) * weather.ambient + 0.0675 * ATMO.night;         // a little of the sun and sky's light from everywhere: what comes off the things around
    scene.environmentIntensity = 0.9 - 0.45 * Math.min(ATMO.night, THREE.MathUtils.clamp((-3 - ATMO.sunEl) / 6, 0, 1));
    exposure = (1.0 + 0.45 * ATMO.night) * weather.exposure;
  };
  // What the sky map is made from, rounded: it is drawn again only when this has changed (the sky's colours by a
  // few parts in a hundred, the light by a couple of degrees, the cloud overhead by a tenth).
  const rq = (v, k = 40) => Math.round(Math.sqrt(Math.max(v, 0)) * k);
  const skySig = () => { const A = ATMO.uniforms, z = A.uZenith.value, h = A.uHorizon.value, c = A.uSunCol.value, d = ATMO.sunDir, e = A.uEnvCloud.value, L = ATMO.sunLight;
    return [Math.round(THREE.MathUtils.smoothstep(A.uCamAlt.value,5100,24800)*6),rq(z.r), rq(z.g), rq(z.b), rq(h.r), rq(h.g), rq(h.b), rq(c.r * L, 30), rq(c.b * L, 30), Math.round(d.x * 25), Math.round(d.y * 25), Math.round(d.z * 25), Math.round(ATMO.night * 20), Math.round(e.x * 8), Math.round(e.y * 6), Math.round(e.z * 5)].join(); };
  let envSig = '', envAt = 0;
  // `soft`: the clock creeping on in a flight (every 12 s). The shadow maps and the sky map are then left alone
  // until the light has moved enough to show; before, all of them were drawn again every 12 s.
  const applyTime = (soft = false) => {
    shadows.sync(soft); applyLight(); for (const P of Object.values(PLANES)) P.jet.uLamp.value = 0.5 + 1.2 * ATMO.night;
    if (!soft) envDue = performance.now() + 120; else if (!envDue && skySig() !== envSig) envDue = Math.max(performance.now() + 300, envAt + 4000);
  };
  const clouds = new Clouds(renderer, tierName);
  const weather = new Weather(clouds, { changed: () => { applyLight(); if (!envDue && skySig() !== envSig) envDue = Math.max(performance.now() + 1500, envAt + 4000); }, report: () => wxUI() });
  let wxUI = () => {};
  { const w = Q.get('wx') || store.get('wx', 'live'); weather.choose(w === 'live' || CONDITIONS[w] ? w : 'live', true); }
  renderer.domElement.addEventListener('webglcontextrestored', () => { envDue = 1; });
  const airLight = tierName === 'phone' || tierName === 'low';
  const refreshEnv = () => { drawAir(renderer, airLight); envRT = makeEnvironment(renderer, sky, envRT, tierName === 'phone'); scene.environment = envRT.texture; envDue = 0; envSig = skySig(); envAt = performance.now(); if (jet.root.parent === scene) jet.setEnv(envRT.texture, 1.15); };

  // (a city is made in the map workers: with cores to spare a third one has it standing sooner)
  const maps = new Maps({ workers: /^(high|mid)$/.test(tierName) && navigator.hardwareConcurrency >= 8 ? 3 : 2 }); maps.maskMax = tierName === 'phone' ? 1024 : 2048;
  const airports = new Airports(); if (single && !Q.has('apt')) started.then(() => airports.load()); else airports.load();
  // Standing trees, the grain of the ground close to and a real sea: the two heavier tiers (trees.js, ground.js, water.js), and the picture of what the map says of the ground that they read.
  const rich = tierName === 'high' || tierName === 'mid', woods = tierName !== 'phone' && Q.get('trees') !== '0';          // (the light tier has the far pictures of trees only)
  const terrain = new Terrain(renderer, rich && Q.get('ground') !== '0' ? makeGround(renderer) : null), waves = rich ? new Waves(renderer, tierName === 'high' ? 512 : 256) : null;
  terrain.errPx = tier.terrPx; terrain.maxZ = Math.min(+Q.get('z') || W.maxZ, 20); terrain.demZ = W.demZ; terrain.maxActive = Math.round(tier.terrActive * 1.6); terrain.aniso = W.aniso || tier.aniso;
  terrain.around = W.around; terrain.aroundK = W.aroundK; terrain.maskDot = tierName === 'phone' ? .003 : 0;
  const bare = (la, lo) => terrain.elevation(la, lo).elev; airports.sure = (la, lo) => { const e = terrain.elevation(la, lo); return e.z >= 10 && !e.lent; };
  terrain.water = maps.water; const ground = (lat, lon, h) => levelled(lat, lon, airports.flatten(lat, lon, h)); terrain.flatten = ground; terrain.estimate = airports.estimate;
  scene.add(terrain.group); scene.add(airports.group); airports.warm();
  const bake = new GroundBake(renderer, terrain, tier.bake, woods ? [1024, tierName === 'high' ? 2048 : 1024] : null, tierName === 'phone');
  const land = rich || woods ? new Land(renderer, rich ? { res: 2048, jobs: 3 } : { res: 1024, jobs: 1 }) : null, trees = woods ? new Trees(renderer, scene, terrain, land, tierName) : null, taxi = rich ? new TaxiLamps(scene, terrain, land, airports) : null;
  let perFrame = tier.tilesPerFrame, cityRev = 0;
  const cityChanged = () => { shadows.invalidate(); roofs.changed = true; cityRev++; };
  const city = new OsmCity({ maps, camera, renderer, px: W.bpx, far: W.bFar, full: W.bFine, kit: W.bKit, skin: W.bSkin, aniso: tier.aniso, shadows: tier.cascades.length > 0, fill: Q.get('fill') !== '0', sky: W.bSky || 0, most: W.bMB, jobs: W.jobs, cells: W.bCells, perFrame: () => perFrame, onChange: cityChanged }); city.start();
  const groundGeo = (lat, lon) => { const e = terrain.elevation(lat, lon); return { elev: airports.at(lat, lon) ?? levelled(lat, lon, e.elev), z: e.lent ? Math.min(e.z, 6) : e.z, shore: e.shore }; };          // (houses on heights that were lost on the way are stood anew when those come: city.js, reseat)
  city.groundAt = groundGeo; if (land) { land.scene.add(city.madeUp); city.onMade = () => { land.dirty = true; }; }          // (no tree stands in a building that was filled in)
  if (Q.get('buildings') !== '0') scene.add(city.group);
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), g1 = {};
  const groundY = (x, z) => terrain.heightAt(x, z);
  const roofs = new Roofs(renderer, scene, city, terrain), ahead = city.ahead = new Ahead(renderer), bump = new Touch({ renderer, city, trees, airports });
  const world = {
    // a runway's own surface where there is one; elsewhere the ground model, shaped as the drawn ground is
    ground(x, z) {
      const g = worldToGeo(v1.set(x, 0, z), g1), on = airports.at(g.lat, g.lon);
      if (on != null) return { y: geoToWorld(g.lat, g.lon, on, v2).y, water: false, paved: true };
      const e = terrain.elevation(g.lat, g.lon);
      return { y: geoToWorld(g.lat, g.lon, ground(g.lat, g.lon, e.elev), v2).y, water: e.water, paved: false };
    },
    roof(x, y, z) { return roofs.top(x, z); },
    late: () => terrain.owed.size > 0,          // some of its heights are still lost
    solid(f, points) { return bump.hit(f, points); },
  };

  /* ---------------------------------------------------------------- flying */
  const flight = new Flight(world, PLANES[plane].spec);
  // The inspection studio stays in its own document. Only the shared
  // instrument movements are required in flight. Defer them until the
  // player flies a legacy aircraft, leaving the title and Pulqui load alone.
  const fitting=new WeakSet();
  function instruments(){
    const m=jet.active,plant=flight.plant;
    if(!m||!plant||plant.id==='sr71'||plane==='yb49')return;        // (these two work their own)
    jet.uLamp.value=plant.powered&&plant.sw.nav&&plant.enabled('nav')?.5+1.2*ATMO.night:0;
    if(m.livePanel){m.livePanel.update(plant);return}
    fitPanel(m,plant.twin,plant);
  }
  // Its parts need shaders of their own: they stay out of the picture until those are there (ready.js), or the first
  // moment of a flight stood still for half a second. Begun on the way down already (goTo), so that nobody sees it.
  async function curtain(m){
    const root=m.livePanel?.root,mats=new Set();if(!root||m.slim)return;          // (slim.js welds the instruments into its own meshes and readies those itself)
    root.visible=false;root.traverse(o=>{if(o.isMesh)mats.add(o.material)});
    await Promise.race([buildShaders(renderer,{model:root,materials:[...mats],places:new Set()},()=>[{env:envRT.texture,camera,scene}]),new Promise(r=>setTimeout(r,9000))]).catch(()=>{});
    root.visible=true;
  }
  function fitPanel(m,twin,plant){
    if(!m||m.held||m.livePanel||fitting.has(m))return;
    fitting.add(m);
    // (slim.js throws its welded meshes away for this and makes new ones: not while their shaders are still being built)
    const building=()=>m.slim&&m.materials.some(x=>[...(renderer.properties.get(x).programs?.values()||[])].some(p=>p.program&&!p.isReady()));
    const settled=async()=>{for(let i=0;i<80&&building();i++)await new Promise(r=>setTimeout(r,100))};
    const fitted=import('./lab/panel.js').then(async({livePanel})=>{
      if(!m.model)return;
      if(m.lod==='lo'){
        try{
          const {engraving}=await import('./lab/engraving.js');
          await engraving(m,twin);
        }catch(e){console.warn('Using standard instrument labels',e)}
      }
      await settled();
      livePanel(m,twin,true).update(plant);
      m.slim?.again().catch((e)=>console.warn('slim',e.message||e));
    }).catch(err=>console.warn('Cockpit movements unavailable',err));
    fitted.then(()=>curtain(m));
  }
  flight.assist = store.get('assist', 'easy') === 'real' ? 'real' : 'easy';
  const approach = flight.approach = new Approach(airports, flight);
  const rig = new Rig(camera, flight, jet, world); rig.fit(PLANES[plane].view);
  const precip = new Precip(scene, tier.drops);
  const bolt = new Bolt(scene);
  weather.onStrike = (F) => { if (F.ground) { const g = world.ground(F.pos.x, F.pos.z).y; bolt.strike(F.pos.x, g + Math.max(weather.now.lowBase, 300), F.pos.z, g); } else bolt.geo.instanceCount = 0; };
  weather.onThunder = (d) => sound.thunder(d);
  const camPrev = new THREE.Vector3(), camVel = new THREE.Vector3(); let camHad = false;
  const input = new Input(cv, $('touch'), { touch });
  input.invert = store.get('invert', '0') === '1';
  input.response = ['gentle', 'normal', 'sharp'].includes(store.get('response', 'normal')) ? store.get('response', 'normal') : 'normal';
  input.mouseFly = !touch && store.get('mouse', '0') === '1';
  const arrival = new Arrival({ jet: () => jet, view: () => PLANES[plane].view, flight, rig, sound, world, camera });

  // 'title' | 'film' | 'globe' | 'dive' (the place is loading) | 'arrive' | 'fly'
  let paused = false, units = store.get('units', 'm'), hintAt = 0, crashT = 0, clock = 0, flown = false;
  const applyDetail = () => {
    city.detail = gov.detail; city.reach = W.bFar * gov.reach; city.kitReach = W.bKit * gov.reach; terrain.maskNear = Math.min(city.reach, 9000);
    terrain.errPx = tier.terrPx * gov.detail;
    shadows.setOn(gov.sun, gov.near);
  };
  const gov = new Governor(tier, tierName, () => { resize(); applyDetail(); });
  if (Q.has('nogov')) { gov.enabled = false; gov.res = gov.geo = 0; gov.trail.length = 0; }
  applyDetail();
  const glc = renderer.getContext(), px1 = new Uint8Array(4);
  // How long the graphics card takes to finish what a frame sent it, for the governor, without waiting for it: a
  // marker is put after the frame's last command and looked for again every few milliseconds until the card has
  // passed it. (It used to read a pixel back, which stops the page until the card is done: 25 ms a time on a card
  // drawing 140 frames a second. That was a hitch at every look, and the governor took it for the card's own time.)
  let probe = null; const probeCh = new MessageChannel();
  const gpuDone = () => {
    if (probe || typeof glc.fenceSync !== 'function') return null;
    const sync = glc.fenceSync(glc.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!sync) return null;
    glc.flush();
    const t0 = performance.now();
    probe = new Promise((res) => {
      // (looked for between the page's other tasks, which is every fraction of a millisecond, for the first 40 ms:
      // a timer cannot come back sooner than 4 ms, and to the nearest 4 ms a fast card looked like a slow one)
      const look = () => {
        const dt = performance.now() - t0, done = glc.isContextLost() || glc.getSyncParameter(sync, glc.SYNC_STATUS) === glc.SIGNALED;
        if (done || dt > 500) { glc.deleteSync(sync); probe = null; res(dt); } else if (dt < 40) probeCh.port2.postMessage(0); else setTimeout(look, 4);
      };
      probeCh.port1.onmessage = look; probeCh.port2.postMessage(0);
    });
    return probe;
  };

  const globe = new Globe(renderer, { clouds: W.cloudZ, nightZ: W.nightZ, grade: ORDER.indexOf(tierName) });
  const rest = tierName === 'phone' && !Q.has('norest') ? new Rest({ hangar, globe, planes: PLANES, terrain, city, shadows, bake }) : null;
  // The photographs changed source (net.js): Esri stopped answering and the free mosaic stands in, or Esri is back. The
  // credit line names the one in use and the globe asks again for what it did not get; when Esri is back the ground
  // also asks again for what the stand-in gave it (lost tiles it asks again for by itself, and so does the map).
  window.addEventListener('photosource', () => { credits(); globe.restart(); if (SRC.photo === 'esri') terrain.refreshPhotos(); });
  const STAGE = { k: 1, lite: false, env: null, hold: 0, t: 0, n: 0, slow: 0, last: 0, strikes: 0 };          // the hangar's own allowances for a slow card (drawStage, stageWatch)
  const size = new THREE.Vector2();
  const resize = () => {
    const w = view.clientWidth || innerWidth || 1280, h = view.clientHeight || innerHeight || 720;
    const cap = Q.has('dpr') ? +Q.get('dpr') : Math.min(tier.dpr, Math.sqrt((clean && tier.clean || tier.pixels) / (w * h)));
    // (what the governor learnt in flight says little about the hangar, which has a watcher of its own: a strong card draws it at full size)
    const k = mode === 'fly' || mode === 'arrive' ? gov.scale : mode === 'title' || mode === 'film' ? STAGE.k * (tierName === 'high' ? 1 : Math.sqrt(gov.scale)) : Math.sqrt(gov.scale);
    renderer.setPixelRatio(Math.max(0.5, Math.min(devicePixelRatio || 1, cap) * k));
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(size); clouds.setSize(size.x, size.y);
    camera.aspect = w / h; hangar.camera.aspect = w / h; hangar.camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(view); resize();
  applyTime(); refreshEnv();

  /* ---------------------------------------------------------------- drawing */
  const iris = { v: 1, t: 0 };
  let camAlt = 0, drawN = 0; const upAt = new THREE.Vector3(0, 1, 0);
  // part: at a new place the ground (1), the houses (2) and the rest (3) are drawn for the first time each by itself (diving)
  function drawWorld(nearJet, expo, part = 0) {
    directBeam(flight, jet, ATMO.night);
    const cp = camera.position, gy = groundY(cp.x, cp.z), alt = Math.max(cp.y - gy, 1);
    const horizon = Math.sqrt(2 * 6371000 * Math.max(cp.y, 2)) + 40000;
    camera.near = clamp(alt * 0.02, 1.2, 14); camera.far = Math.max(90000, horizon * 1.4);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    renderer.getSize(size);
    terrain.update(camera, size.y);
    city.eyeHeight = Math.max(alt, 240);
    if (gov.every < 2 || drawN++ % gov.every === 0) city.update();
    bake.update(camera, gy);
    land?.update(camera, airports);
    if (rich) { taxi.update(camera, performance.now(), renderer.getPixelRatio()); waves.update(clock, flight.wind); }
    if (trees) { trees.prepare(); trees.update(camera, gy, clock, flight.wind, shadows.scale); }
    shadows.follow(jet.root.position, Math.max(-PLANES[plane].nose, PLANES[plane].wide * .5) * 1.15, flight.agl || 0, jet.root); shadows.update(camera, gy);
    ATMO.uniforms.uTime.value = clock;
    camAlt = cp.y + (cp.x * cp.x + cp.z * cp.z) * 7.848e-8;
    const prev=ATMO.uniforms.uCamAlt.value;
    ATMO.uniforms.uCamAlt.value = camAlt;
    if(Math.abs(camAlt-prev)>4200&&Math.max(camAlt,prev)>5100)envDue=1;
    if (relight(camAlt)) { shadows.tint(); applyLight(); if (!envDue && skySig() !== envSig) envDue = Math.max(performance.now() + 300, envAt + 4000); }
    drawAir(renderer, airLight);
    if (envDue && performance.now() > envDue) refreshEnv();
    clouds.render(camera, camAlt, upAt.set(cp.x, cp.y + 6371000, cp.z).normalize());
    // a camera closes a little when the sun is in the picture, and opens again when it is not: in about half a second, as they do
    { const e = camera.matrixWorld.elements, d = ATMO.uniforms.uSunDir.value, a = Math.acos(clamp(-(e[8] * d.x + e[9] * d.y + e[10] * d.z), -1, 1));
      const want = 1 / (1 + 0.6 * Math.exp(-((a / 0.65) ** 2)) * Math.min(ATMO.sunLight, 1) * (1 - ATMO.uniforms.uGrey.value)), t = performance.now(), k = 1 - Math.exp(-Math.min(t - iris.t, 100) / 350);
      iris.v += (want - iris.v) * (t - iris.t > 1500 ? 1 : k); iris.t = t; expo *= iris.v; }
    renderer.toneMappingExposure = expo; ATMO.uniforms.uToe.value = 0.75 * Math.max(1 - ATMO.night, THREE.MathUtils.smoothstep(ATMO.eye, 4000, 14000));
    camera.layers.set(0);
    const hid = part ? [part !== 1 && terrain.group, part !== 2 && city.group, part !== 3 && trees?.group].filter((g) => g && g.visible) : []; for (const g of hid) g.visible = false;
    renderer.render(scene, camera); for (const g of hid) g.visible = true;
    if (jet.root.parent === scene && jet.root.visible && (!part || part === 3)) {
      renderer.autoClear = false; renderer.clearDepth();
      camera.layers.set(1); camera.near = nearJet; camera.far = 1500; camera.updateProjectionMatrix();
      scene.matrixWorldAutoUpdate = tierName !== 'phone';           // (everything has its place from a moment ago)
      renderer.render(scene, camera); scene.matrixWorldAutoUpdate = true;
      fx.draw(renderer, camera);
      if (plane==='pulqui') fx.drawNene(renderer,camera,jet,ATMO.night);
      camera.layers.set(0); renderer.autoClear = true;
    }
  }
  // the ground and buildings for a view are asked for without drawing anything (while the globe is on screen), and what has come is given to the card
  function loadWorld(lots = 8) {          // (lots: milliseconds for houses; few while the film is on screen)
    camera.near = 1.2; camera.far = 160000; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); renderer.getSize(size);
    terrain.update(camera, size.y); city.eyeHeight = 240; city.lots = lots; city.update(); city.lots = 0; ahead.group(terrain.group, performance.now() + lots / 2);
  }
  function falling(dt, near) {
    const cp = camera.position, far = camPrev.distanceTo(cp) >= 300;
    if (camHad && dt > 0 && !far) camVel.copy(cp).sub(camPrev).multiplyScalar(1 / dt); else if (!camHad || far) camVel.set(0, 0, 0);
    camPrev.copy(cp); camHad = true;
    precip.update(dt, camera, camVel, weather, groundY(cp.x, cp.z), near, clock);
    renderer.getDrawingBufferSize(size); bolt.set(weather.flash.amp, size.x, size.y);
    sound.weather({ rain: precip.level.rain, snow: precip.level.snow, hail: precip.level.hail, speed: camVel.length(), gust: weather.now.gust, cockpit: rig.mode === 'cockpit' });
  }
  // The hangar is the heaviest picture in the game for a graphics card: three aircraft and the room.
  // Most objects do not move at the title. There the shadow
  // is redrawn a few times a second, not every frame (`still`), and at once after the room's reflections were
  // redrawn, which is done with the aircraft hidden and would leave the shadow without them.
  // Send the interior to the GPU in a small hidden pass. Only do this
  // once per model and leave the currently presented parts untouched.
  const interiorReady=new WeakMap(), primed=new WeakSet(), primeAt=new WeakMap();
  function primeInterior(){
    const m=puHolder.active;
    if(!m || primed.has(m) || m.mode!=='whole' || !onStage() || film?.t>FILM.pivot && mode==='film') return;
    if (!interiorReady.has(m)) {
      const target = optics?.rt || hangar.reflection.tex;
      interiorReady.set(m, false);
      prepareRoom(target, visit => {
        for (const {mesh,g} of m.batches) if (g.bits & 14) visit(m.slim ? m.slim.of(mesh) : mesh);
        hangar.airfield.field.traverse(visit);
      }).then(() => interiorReady.set(m, true));
      return;
    }
    if (!interiorReady.get(m)) return;
    // (a sixth of it in each picture)
    const part = primeAt.get(m) || 0; primeAt.set(m, part + 1); if (part === 5) primed.add(m);
    const was=m.batches.map(({mesh})=>mesh.visible), prev=renderer.getRenderTarget();
    const target=new THREE.WebGLRenderTarget(40,24,{type:THREE.HalfFloatType});
    const shadow=renderer.shadowMap.autoUpdate,real=hangar.airfield.field.visible;
    const c=hangar.camera.clone();
    c.clearViewOffset();c.position.set(-12,4,0); c.lookAt(0,1.7,-4.6);c.fov=59;c.updateProjectionMatrix();
    try{
      m.batches.forEach(({mesh,g},i)=>{mesh.visible=!!(g.bits&14)&&i%6===part;});
      hangar.airfield.field.visible=part===0;
      renderer.shadowMap.autoUpdate=false;renderer.setRenderTarget(target);
      renderer.render(hangar.scene,c);
    }finally{
      renderer.setRenderTarget(prev); target.dispose();
      m.batches.forEach(({mesh},i)=>{mesh.visible=was[i];});
      renderer.shadowMap.autoUpdate=shadow; hangar.airfield.field.visible=real;
    }
  }
  // still: the title. There the whole aircraft is in focus (span: from its middle to its farthest end) and only what lies well behind it softens
  // (indoors the sun has the colour the hangar gives it, not the one it had below the last flight: put back afterwards, as flying works it out only when the height changes)
  const sunLow = new THREE.Vector4();
  function drawStage(expo, still) { const u = ATMO.uniforms.uSunLow.value; sunLow.copy(u); u.set(1, 1, 1, 0); try { stagePicture(expo, still); } finally { u.copy(sunLow); } }
  function stagePicture(expo, still = false) {
    const span = Math.max(-PLANES[plane].nose, PLANES[plane].wide * .5) * 1.15;
    ATMO.uniforms.uCloudOn.value = 0; ATMO.uniforms.uShadeOn.value = 0; ATMO.uniforms.uToe.value = 0;        // no weather indoors
    hangar.track(PLANES); stageEnv(false);
    hangar.reflection.draw(hangar,still,!STAGE.lite && STAGE.k >= .75 && (expo>.005 || STAGE.veil));
    if (still && hangar.env === STAGE.env && STAGE.hold-- > 0) renderer.shadowMap.autoUpdate = false; else { STAGE.env = hangar.env; STAGE.hold = 30; }
    renderer.toneMappingExposure = expo;
    if (optics) optics.draw(hangar, { plain: STAGE.lite || STAGE.k < .99, keep: still ? [1e3, span, .06] : null });
    else renderer.render(hangar.scene, hangar.camera);
    if (plane==='pulqui' && !still && expo>.008 && hangar.camera.position.z>jet.root.position.z+3.5) {
      const depth=optics ? optics.rt.depthTexture : null;
      fx.drawNene(renderer,hangar.camera,jet,.08,depth);
    }
    renderer.shadowMap.autoUpdate = true;
  }
  // A card that cannot draw the hangar smoothly (most frames over 36 ms, under about 28 a second, for two seconds on
  // end; four seconds before the first step) gets a smaller picture and then the light models in place of the full
  // ones (those at the title only: never swapped in the middle of a film shot). A card that can draw
  // it keeps everything. Not counted: the first seconds, and the time the full models are still coming in, which is
  // the page settling and not the card. Nothing is kept between visits.
  const stageSettled = () => Object.keys(PLANES).every(name=>{
    if(!featured(name,mode==='film')||lightOnly(name))return true;
    const P=PLANES[name], m=P.jet.models[P.key('hi')];return m&&!m.held;
  });
  function stageWatch(inFilm = false) {
    const S = STAGE, now = performance.now();
    if (!BOOT.live || now - BOOT.live < 2500 || (stageLod === 'hi' && now - BOOT.live < 20000 && !stageSettled()) || now - S.last > 1000) { S.t = now; S.n = S.slow = 0; S.last = now; return; }
    S.n++; if (now - S.last > 36) S.slow++; S.last = now;
    if (now - S.t < 2000) return;
    const bad = S.slow > 0.7 * S.n, rate = S.n / (now - S.t) * 1000; S.t = now; S.n = S.slow = 0;
    if (!bad) { S.strikes = 0; return; }
    if (++S.strikes < 2 && S.k === 1) return;
    // in order: three quarters of the picture size, the light models, half the picture size (two steps at once under 15 frames a second)
    const step = () => {
      if (S.k === 1) { S.k = 0.75; resize(); }
      else if (!inFilm && !S.lite && stageLod !== 'lo') { S.lite = true; stageLod = 'lo'; stageModels(); stageEnv(true); }
      else if (S.k > 0.5) { S.k = 0.5; resize(); }
    };
    step(); if (rate < 15) step();
  }
  // The full models arrive behind the title. The film opens on the Earth, so there is time: their shaders are built
  // then (off the main thread), and in the dark between the Earth and the hangar they are drawn once into a corner
  // that the black covers, which puts them on the graphics card. The cut into the hangar then costs nothing.
  function warmStage() {
    if (film.t > FILM.dark || !film.playing) return;
    if (!SW.asked && film.t > 0.02) {
      SW.asked = true; SW.built = false; SW.drawn = 0;
      stageModels(true); stageEnv(true);
      hangar.camera.position.set(-2.6, 1.2, -22.6); hangar.camera.lookAt(0, 1, 0.4); hangar.camera.fov = 44; hangar.camera.updateProjectionMatrix(); hangar.camera.updateMatrixWorld();
      if (optics) renderer.setRenderTarget(optics.rt);       // built for the picture they are drawn into
      renderer.compileAsync(hangar.scene, hangar.camera).catch((e) => console.warn('precompile', e)).then(() => { SW.built = true; });
      renderer.setRenderTarget(null);
    }
    if (SW.built && SW.drawn < 2 && film.t > FILM.dark - 0.42) {
      renderer.setViewport(0, 0, 96, 54); renderer.setScissor(0, 0, 96, 54); renderer.setScissorTest(true);
      hangar.setLamps(4); drawStage(1e-4);
      renderer.setScissorTest(false); renderer.getSize(size); renderer.setViewport(0, 0, size.x, size.y); SW.drawn++;
    }
  }
  const toStage = () => { if (!onStage()) { park(); stageModels(); fx.clear(); stageEnv(true); resize(); } };
  const toWorld = () => { if (flyLod === 'hi') requestFine(plane); if (jet.root.parent !== scene) { for (const P of Object.values(PLANES)) P.jet.root.parent?.remove(P.jet.root); scene.add(jet.root); jet.board(true); useLod(plane, flyLod); jet.setEnv(envRT.texture, 1.15); resize(); } };
  // the globe as a place is picked from it: as the camera sees it, with moonlight on the night side. How far the clouds
  // give way and the city lights fade as the view comes in is the globe's own business (globe.js, render).
  const PICK = { cloud: 1, night: 0.9, dim: 0.6, find: 1, stars: 0.8, air: 1, glint: 1, flare: 0.7 };
  const pickLook = { ...PICK };
  function drawGlobe(expo = 1) { renderer.getSize(size); globe.render(size.x, size.y, pickLook, expo); }

  /* ---------------------------------------------------------------- read-outs */
  const tape = $('tape'), PX = 3.6;
  for (let d = -360; d <= 720; d += 10) {
    const i = document.createElement('i'); i.style.left = d * PX + 'px'; if (d % 30 === 0) i.className = 'big'; tape.appendChild(i);
    if (d % 30 === 0) { const b = document.createElement('b'); const a = ((d % 360) + 360) % 360; b.textContent = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] ?? String(a / 10).padStart(2, '0'); b.style.left = d * PX + 'px'; tape.appendChild(b); }
  }
  const wxEl = $('wx'); let wxAt = 0;
  const el = { spd: $('spd'), alt: $('alt'), vs: $('vs'), pwr: $('pwr').firstChild, got: $('pwr').lastChild, ctl: $('ctl').firstChild, pwrT: $('pwrT'), pwrK: $('pwrK'), where: $('where'), alert: $('alert'), hint: $('hint'), spdU: $('spdU'), altU: $('altU') };
  let hudAt = 0, pwrDev = '', whereText = '';
  const hint = (html, secs = 6) => { el.hint.innerHTML = html; el.hint.classList.add('on'); hintAt = performance.now() + secs * 1000; };
  const mini = new MiniMap({ root: $('mini'), canvas: $('miniCv'), view: store.get('mapzoom', 'area'), on: store.get('map', '1') !== '0',
    out: { dist: $('msDist'), distU: $('msDistU'), time: $('msTime'), top: $('msTop'), topU: $('msTopU'), high: $('msHigh'), highU: $('msHighU') } });
  $('mini').classList.toggle('plain', tierName === 'phone' || tierName === 'low');
  const mapNext = () => { if (mode !== 'fly' || paused || !mini.on) return; hint('Map: ' + mini.next(), 1.6); store.set('mapzoom', mini.view); };
  $('mini').onclick = mapNext;
  function hud(now) {
    tape.style.transform = `translateX(${(-flight.heading * PX).toFixed(1)}px)`;
    el.ctl.style.transform = `translate(${(input.roll * 18).toFixed(1)}px, ${(input.pitch * 18).toFixed(1)}px)`;
    el.got.style.transform = `scaleX(${flight.spool.toFixed(3)})`;
    if (hintAt && now > hintAt) { el.hint.classList.remove('on'); hintAt = 0; }
    mini.draw(now, flight, ATMO.night, units); landing(now);
    if (now - hudAt < 110) return; hudAt = now;
    const imp = units === 'ft';
    el.spd.textContent = Math.round((flight.onGround && flight.Vg < 0.3 ? 0 : flight.V) * (imp ? 1.94384 : 3.6)); el.spdU.textContent = imp ? 'kt' : 'km/h';
    const top = world.roof(flight.pos.x, 0, flight.pos.z), g = flight.pos.y - flight.agl, over = Math.max(flight.pos.y - Math.max(g, Number.isFinite(top) ? top : g), 0);
    el.alt.textContent = Math.round((flight.onGround ? 0 : flight.agl - flight.spec.gearH) * (imp ? 3.28084 : 1)); el.altU.textContent = imp ? 'ft' : 'm';
    const vs = flight.vs;
    el.vs.textContent = flight.onGround ? 'on the ground' : Math.abs(vs) < 0.6 ? 'level' : `${vs > 0 ? 'climbing' : 'sinking'} ${imp ? Math.round(Math.abs(vs) * 196.85) + ' ft/min' : Math.abs(vs).toFixed(0) + ' m/s'}`;
    if (input.device !== pwrDev) { pwrDev = input.device; el.pwrK.innerHTML = by('<kbd>RT</kbd>more power<i></i><kbd>LT</kbd>less', '', '<kbd>R</kbd>more power<i></i><kbd>F</kbd>less'); }
    el.pwr.style.transform = `scaleX(${input.throttle.toFixed(3)})`; el.pwrT.textContent = `Power ${Math.round(input.throttle * 100)}%` + (flight.spec.sweepV ? ` · wing ${Math.round(flight.sweep * 60)}°` : '') + (flight.spec.flap && (flight.flap > 0.01 || flight.flapSet) ? ` · flaps ${Math.round(flight.flap * flight.spec.flap.deg)}°` : '') + (flight.spec.retract && (flight.gear > .001 || flight.gearMode !== 'auto') ? ' · gear ' + (flight.gear > .998 ? 'down' : flight.gear < .002 ? 'up' : Math.round(100*flight.gear) + '%') : '') + (input.brake ? ' · brake' : '');
    if(flight.plant?.id==='sr71'){
      const p=flight.plant,lit=p.engines.filter(e=>e.ab>.21).length;
      el.pwrT.textContent='M '+p.air.mach.toFixed(2)+' · '+el.pwrT.textContent+(lit?' · AB ×'+lit:'')+(p.chute>.1?' · chute':'');
    }
    if (flight.spec.retract && input.gearBtn) {
      const label=flight.gearMode==='auto'?'GEAR':flight.gearMode==='down'?'DOWN':'UP';
      if(input.gearBtn.textContent!==label)input.gearBtn.textContent=label;
      input.gearBtn.classList.toggle('manual',flight.gearMode!=='auto');
    }
    el.where.textContent = whereText;
    $('bDeck').hidden = rig.mode !== 'cockpit';
    if(flight.plant?.status && mode==='fly')
      el.where.textContent=flight.plant.status+(plane==='yb49'?'':touch?' · Menu › Cockpit controls':' · K for cockpit controls');
    if(flight.systems && mode==='fly'){
      const s=flight.systems;
      if (!s.burning || s.pressure<34 || s.main<95)
        el.where.textContent = (!s.burning ? (s.starter?'Starting':'Engine off') : s.pressure<34?'Hydraulic pressure low':'Main fuel low') +
          (touch ? ' · Menu › Cockpit controls' : ' · K for cockpit controls');
    }
    if (now - wxAt > 1500) { wxAt = now; wxEl.innerHTML = (weather.mode === 'live' ? '<b>LIVE</b>' : '') + weather.line(units); }
    const stall = flight.stall > 0.3 && !flight.onGround, low = !flight.onGround && over < Math.max(45, -(flight.spec.pullUpS || 0) * vs) && vs < -4;      // (a heavy one needs the word earlier: so many seconds before the ground)
    el.alert.textContent = stall ? 'STALL' : 'PULL UP'; el.alert.classList.toggle('on', stall || low);
  }
  // Coming in to a runway in easy flying: a ring on the ground where the path ends, and what to do next in a few words.
  const ringEl = $('ring'), lineEl = $('line'); let lineAt = 0, lineWas = '';
  function landing(now) {
    const A = approach, on = A.on && mode === 'fly', ring = on && A.ring && v1.copy(A.hit).applyMatrix4(camera.matrixWorldInverse).z < -1 && Math.abs(v1.applyMatrix4(camera.projectionMatrix).x) < 0.97 && Math.abs(v1.y) < 0.97;
    if (ring) { renderer.getSize(size); ringEl.style.transform = `translate(${((v1.x * 0.5 + 0.5) * size.x).toFixed(1)}px, ${((0.5 - v1.y * 0.5) * size.y).toFixed(1)}px)`; }
    ringEl.classList.toggle('on', ring); ringEl.classList.toggle('good', A.good);
    if (now - lineAt < 200) return; lineAt = now;
    const say = [];
    if (on) {
      if (A.power) say.push(A.power > 0 ? 'more power' + by(' (RT)', '', ' (R)') : (A.power < -1 ? 'power off' : 'less power') + by(' (LT)', '', ' (F)'));
      if (A.turn) say.push((Math.abs(A.turn) > 1 ? 'turn ' : 'a little ') + (A.turn > 0 ? 'right' : 'left'));
      if (A.pull && say.length < 2 && !(A.pull > 0 && A.power > 0)) say.push(A.pull > 0 ? 'not so low' : 'a little lower');
    }
    const text = on ? `Runway <b>${A.name}</b>${A.s < -50 ? ' · ' + km(-A.s) : ''} · ${say.length ? '<i>' + say.join(', ') + '</i>' : A.short && A.s < -400 ? 'short for this aircraft' : 'on line'}` : '';
    if (text !== lineWas) { lineWas = text; if (text) lineEl.innerHTML = text; lineEl.classList.toggle('on', !!text); }
  }
  const setHud = (k) => { app.style.setProperty('--hud', k.toFixed(3)); $('top').classList.toggle('off', k < 0.5); $('mini').classList.toggle('off', k < 0.5); };
  const setBars = (k) => { app.style.setProperty('--bars', k.toFixed(3)); };

  /* ---------------------------------------------------------------- where the aircraft is: names, runways, the sun */
  const TOWNS = new Set(['city', 'town', 'village']), HOODS = new Set(['city', 'town', 'village', 'suburb', 'hamlet', 'quarter', 'neighbourhood', 'island']);
  const here = { lat: 0, lon: 0, elev: 0 }; let hereAt = 0, sunAt = 0, spotsRev = -1, spotsAt = { lat: 1e9, lon: 0 }, liftWant = 0;
  const km = (m) => (m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(m < 20000 ? 1 : 0) + ' km');
  function whereNow(now, force = false) {
    if (!force && now - hereAt < 900) return; hereAt = now;
    worldToGeo(flight.pos, here);
    ATMO.lat = here.lat; ATMO.lon = here.lon; dryness(here.lat, here.lon); if (trees && flight.pos.y > 7000) climate(here.lat, here.lon);      // (other kinds of tree only while none can be seen)
    // the sun: where it really is there now (again every few seconds), or wherever the clock in the menu was put
    if (now - sunAt > 12000 || force) { sunAt = now; if (timeMode === 'live') { const t = localNow(here.lon); setTime(t.hour, t.day); } else setTime(ATMO.hour); applyTime(!force); showHour(); }
    // the weather sits on the ground here, not on the sea: the mean height of the ground some kilometres round
    { let sum = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const e = terrain.elevation(here.lat + j * 0.05, here.lon + i * 0.07); if (e.z >= 0) { sum += Math.max(e.elev, 0); n++; } } if (n) { liftWant = sum / n; if (force) weather.lift = liftWant; } }
    // runways are laid as their airport comes near, and the ground is built again level under them
    const carry = terrain.onHeights(), late = mode !== 'fly' ? [] : airports.settle(bare);          // (a runway laid again at its real height takes an aircraft standing on it along)
    if (late.length) carry?.();
    for (const a of [...late, ...airports.update(here.lat, here.lon, bare)]) terrain.rebuildNear(a.lat, a.lon, a.longest / 2 + 500);
    // the line under the compass: the nearest airfield if it is close, else the nearest named place
    const ap = airports.ready ? airports.near(here.lat, here.lon, 9)[0] : null, pl = maps.nearest(here.lat, here.lon, HOODS, 40);
    whereText = ap && (!pl || ap.d * 1000 < 2500) ? `${ap.a.iata || ap.a.id} ${ap.a.name} · ${km(ap.d * 1000)}` : pl ? `${pl.n} · ${km(pl.d)}` : `${Math.abs(here.lat).toFixed(2)}° ${here.lat >= 0 ? 'N' : 'S'}  ${Math.abs(here.lon).toFixed(2)}° ${here.lon >= 0 ? 'E' : 'W'}`;
    if (terrain.elevation(here.lat, here.lon).estimated) whereText = 'Estimated terrain · ' + whereText;
    // the map's names: towns and airfields round here, the largest first
    if (maps.namesRev !== spotsRev || Math.hypot(here.lat - spotsAt.lat, here.lon - spotsAt.lon) > 0.25) {
      spotsRev = maps.namesRev; spotsAt.lat = here.lat; spotsAt.lon = here.lon;
      const list = [...maps.names.values()].filter((p) => TOWNS.has(p.k) && Math.abs(p.lat - here.lat) < 1.2 && Math.abs(p.lon - here.lon) < 1.8).sort((a, b) => a.r - b.r).slice(0, 60).map((p) => ({ name: p.n, lat: p.lat, lon: p.lon }));
      if (airports.ready) for (const { a } of airports.near(here.lat, here.lon, 90, 1).slice(0, 12)) list.push({ name: a.iata || a.id, lat: a.lat, lon: a.lon });
      mini.setSpots(list);
    }
  }
  // The origin is moved under the aircraft. Everything that was placed is carried across exactly: the same turn of
  // a fraction of a degree and the same slide for the aircraft and the cameras, and each tile and runway put back
  // by working its own place out again.
  const _M = new THREE.Matrix4(), _q = new THREE.Quaternion(), _old = new THREE.Vector3();
  function rebase() {
    const g = worldToGeo(flight.pos, g1), M = moveOrigin(g.lat, g.lon, _M);
    _q.setFromRotationMatrix(M); _old.copy(flight.pos);
    flight.pos.applyMatrix4(M); flight.vel.applyQuaternion(_q); flight.quat.premultiply(_q);
    camera.position.applyMatrix4(M); camera.quaternion.premultiply(_q); rig.q.premultiply(_q); rig.spot.applyMatrix4(M);
    jet.root.position.copy(flight.pos); jet.root.quaternion.copy(flight.quat);
    terrain.rebase(); city.rebase(); airports.rebase(); land?.rebase(M); trees?.rebase(M); taxi?.rebase(); bake.reset(M); roofs.map = null; roofs.at = -1e9;
    const dx = flight.pos.x - _old.x, dz = flight.pos.z - _old.z, S = ATMO.uniforms.uShift.value;
    for (const k of ['uGroundA', 'uGroundB']) { const v = ATMO.uniforms[k].value; v.x += dx; v.y += dz; }          // the pictures of the ground still show where we were until they are redrawn, later in this frame
    weather.rebase(dx, dz); clouds.rebase(M); fx.rebase(M); camPrev.x += dx; camPrev.z += dz; mini.rebase(flight.pos);
    S.x -= dx; S.y -= dz; if (Math.abs(S.x) > 65536) S.x -= Math.sign(S.x) * 131072; if (Math.abs(S.y) > 65536) S.y -= Math.sign(S.y) * 131072;
    shadows.invalidate(); stats.rebases++;
  }
  const stats = { rebases: 0 };

  /* ---------------------------------------------------------------- flying, crashing, starting again */
  const by = (pad, thumb, keys) => (input.device === 'pad' ? pad : input.device === 'touch' || (touch && input.device !== 'keys') ? thumb : keys);
  const pullAt = () => Math.round(flight.pullSpeed() * 3.6);         // km/h
  const POWER = () => by(`Hold <b>RT</b> for power (<b>LT</b> takes it off). Pull the stick back at <b>${pullAt()} km/h</b>. ${flight.assist === 'real' ? 'The <b>bumpers</b> steer' : 'The stick steers'}, <b>A</b> brakes.`, `Push the <b>right lever</b> up to roll. Pull back on the left thumb at <b>${pullAt()} km/h</b>.`, `Hold <b>R</b> for power (<b>F</b> takes it off). Pull back (<b>S</b>) at <b>${pullAt()} km/h</b>. <b>${flight.assist === 'real' ? 'Q E' : 'A D'}</b> steer, <b>Space</b> brakes.`);
  const FLYING = () => by('<b>Left stick</b> flies · <b>RT</b> more power, <b>LT</b> less · <b>A</b> brake · <b>Y</b> view · <b>right stick</b> looks', '<b>Left thumb</b> flies · <b>right lever</b> is power · drag to look', '<b>A D</b> bank · <b>S</b> nose up, <b>W</b> down · <b>R</b> more power, <b>F</b> less · <b>C</b> view'+' · <b>K</b> cockpit controls'+' · drag to look');
  let rolled = true, pullSaid = 0;
  let flightAt = 0;          // when the stick was last handed over (the governor leaves the first seconds alone)
  function beginFlight() {
    flightAt = performance.now();
    mode = 'fly'; flown = true; toWorld(); optics?.release(); document.body.classList.add('flying'); document.body.classList.remove('film');
    input.enabled = true; input.throttle = flight.input.throttle;
    setHud(1); setBars(0); $('skip').style.display = 'none'; $('warn').style.display = 'none';
    perFrame = tier.tilesPerFrame;
    rig.look.yaw = 0; rig.look.pitch = 0; rig.dist = PLANES[plane].view.dist;
    const dark = ATMO.night > 0.8 && timeMode === 'live' ? ' It is night here now: <b>Menu</b>, Time of day, for daylight.' : '';
    if (flight.onGround) { rolled = false; hint(POWER() + dark, 14); } else hint(FLYING() + dark, dark ? 13 : 9);
    input.ui = null; titleNav.close(); whereNow(performance.now(), true); resize();
  }
  function events(now) {
    for (const e of flight.events) {
      if (e === 'touchdown') { const at = worldToGeo(flight.pos, g1); fx.touchdown(Math.hypot(flight.vel.x, flight.vel.z), airports.at(at.lat, at.lon) != null); sound.hit('touch'); input.buzz(0.7, 110); mini.mark('touchdown'); hint('Down. <b>Brake</b> to stop, or power up and go again.', 5); }
      else if (e === 'liftoff') hint(flight.assist === 'real' ? by('Airborne. Ease the stick home: it climbs on by itself.', 'Airborne. Ease off: it climbs on by itself.', 'Airborne. Let go of <b>S</b>: it climbs on by itself.') : by('Airborne. <b>RT</b> is more power, <b>LT</b> less.', 'Airborne.', 'Airborne. <b>R</b> is more power, <b>F</b> less.'), 6);
      else if (e.startsWith('crash')) { sound.hit('crash'); input.buzz(1, 280); mini.mark('crash'); crashT = now; $('fade').classList.add('on'); }
    }
    flight.events.length = 0;
    // said once, and again if it is still rolling with the power up and nobody pulls
    const left = flight.onGround && worldToGeo(flight.pos, g1) ? airports.ahead(g1.lat, g1.lon, flight.heading) : Infinity;
    if (flight.pullNow(left) && (!rolled || (now > pullSaid + 6000 && input.throttle > 0.45 && input.pitch < 0.1 && !input.brake))) {
      rolled = true; pullSaid = now; const till = flight.assist === 'real' ? ' until it flies, then let go' : ''; hint(by(`<b>Pull the stick back</b> now${till}.`, `<b>Pull back</b> now${till}.`, `<b>Pull back</b> now (S)${till}.`), 4);
    }
    if (flight.crashed && now - crashT > 1300) { aloft(260, 190); $('fade').classList.remove('on'); hint('Back in the air.', 3); }
  }
  // back in the air where it is: `back` metres behind, `up` metres over whatever is highest there, pointing the same way
  function aloft(back = 0, up = 500) {
    const h = flight.heading * D2R, x = flight.pos.x - Math.sin(h) * back, z = flight.pos.z + Math.cos(h) * back;
    let top = Math.max(world.ground(x, z).y, Number.isFinite(roofs.top(x, z)) ? roofs.top(x, z) : -1e9, back ? flight.pos.y : -1e9);
    for (let d = 300; d <= 3600; d += 300) top = Math.max(top, world.ground(x + Math.sin(h) * d, z - Math.cos(h) * d).y);       // and clear of the hill ahead
    for (const N of bump.near) top = Math.max(top, N.B.high);          // and of a bridge close by, which the picture of the roofs leaves out
    flight.place({ x, y: top + up, z, heading: flight.heading, speed: flight.spec.airStart ?? 90, throttle: 0.66 });
    input.throttle = 0.66; rig.snap(); roofs.map = null; roofs.at = -1e9; $('fade').classList.remove('on');
  }

  // Heights that were lost on the way have come after all (terrain.js, give), and what was a plain is a mountainside: the
  // aircraft keeps its height over the ground, up to 250 m of it, or it would find itself inside.
  terrain.onHeights = () => {
    if (arrival.playing) return () => arrival.raise();
    if (!(mode === 'fly' || mode === 'deck' || mode === 'globe' && flown) || flight.crashed) return null;
    const p = flight.pos, was = world.ground(p.x, p.z).y;
    return () => {
      const y = world.ground(p.x, p.z).y, want = flight.onGround ? y + p.y - was : Math.max(p.y, y + Math.min(Math.max(p.y - was, Math.min(20, y - was)), 250)), d = want - p.y;      // (in the air it is only lifted where the ground itself came up)
      if (Math.abs(d) > 0.5) { p.y = want; if (jet) jet.root.position.y += d; if (mode !== 'globe') camera.position.y += d; rig.spot.y += d; rig.snap(); roofs.map = null; roofs.at = -1e9; }
    };
  };

  /* ---------------------------------------------------------------- which aircraft */
  const chips = () => {
    const picked = wanted || plane; BOOT.preview(picked);
    for (const b of $('gPlanes').querySelectorAll('.chip[data-p]')) {
      b.classList.toggle('on', b.dataset.p === picked);
      b.setAttribute('aria-pressed', String(b.dataset.p === picked));
    }
    $('mDeck').hidden = false;
    $('bDeck').title = 'Operate the '+PLANES[plane].name+' cockpit (K)';
    $('filmSubject').textContent=plane==='sr71'?'SR-71A':plane==='pulqui'?'Pulqui II':plane==='ad1'?'AD-1':plane==='yb49'?'YB-49':'Katy';
  };
  const planeUI = () => { $('planes').querySelectorAll('.opt').forEach((b) => b.classList.toggle('on', b.dataset.p === plane)); chips(); input.flapBtn?.classList.toggle('none', !PLANES[plane].spec.flap); input.gearBtn?.classList.toggle('none', !PLANES[plane].spec.retract); };
  // An aircraft that has not come yet can be chosen all the same. At the title and in a flight the present one stays in the
  // picture until it is ready, and the line under the buttons counts; whatever is started meanwhile waits for it. On the
  // globe no aircraft is to be seen, so there it is chosen at once and only the way down waits (diving).
  let wanted = '', afterwards = null, lastHere = plane, change = null;
  SHADERS.hurry = () => !!wanted || !!afterwards || mode === 'dive';
  const sayComing = (f = lotShare(lotOf(wanted || plane))) => {
    const s = 'The ' + PLANES[wanted || plane].name + ' is on its way: ' + Math.round(100 * Math.min(f, 1)) + '%';
    if (afterwards || mode === 'dive' && !jet.active) { $('diveNote').textContent = s; $('dive').style.setProperty('--k', f.toFixed(3)); }
    if (wanted && mode === 'title') note(s);
  };
  const restingNote = () => note(touch ? 'Turn sideways for a wider view.' : 'Enter to start  ·  C to change camera  ·  Esc for controls');
  const forget = () => { if (wanted && mode === 'title') restingNote(); wanted = ''; if (afterwards) $('dive').classList.remove('on'); afterwards = null; };
  function want(name) {
    wanted = name; if (mode !== 'fly') chips(); else hint('The ' + PLANES[name].name + ' is on its way.', 4);
    sayComing();
    bringLot(name).then(() => { if (wanted !== name) return; const go = afterwards; forget(); setPlane(name); if (go) { finishChange(); go(); } }, (e) => {
      BOOT.refetch?.(name);
      console.warn(name, e); if (wanted !== name) return; const go = afterwards; forget(); chips(); if (mode === 'title') note('The ' + PLANES[name].name + ' did not arrive. Choose it again to try once more.'); else if (mode === 'fly') hint('The ' + PLANES[name].name + ' did not arrive.', 4); if (go) go();
    });
  }
  // `go` now, or as soon as the chosen aircraft is here
  function onceHere(go) {
    finishChange(); const name = wanted || (isHere(plane) ? '' : plane); if (!name) return true;
    const asked = !!afterwards; afterwards = go; soundOn(); $('diveName').textContent = PLANES[name].name; $('dive').classList.add('on'); $('title').classList.add('off'); sayComing();
    if (!wanted && !asked) { const then = () => { const f = afterwards; forget(); if (f) f(); }; bringLot(name).then(then, then); }
    return false;
  }
  // The wing and the other four take turns in the hall: a sixth of a second to black, the change behind it, and back.
  function changing(dt) {
    if (!change) return 1;
    change.t += dt;
    if (!change.done) { if (change.t < .16) return 1 - change.t / .16; change.done = true; change.n = 0; showPlane(change.name); change.veil = new Unveil(fleet.filter((P) => P.jet.active && !P.jet.active.slim && stands(P)).map((P) => P.jet.active)); return 0; }
    if (STAGE.veil = !!change.veil?.next()) { STAGE.hold = 0; hangar.reflection.last.set(1e4, 0, 0); return 1e-3; }          // (its first pictures go to the graphics card behind the black, a few parts more in each)
    if (change.n++ < 2) { change.t = 0; return 1e-3; }
    const k = Math.min(change.t / .34, 1); if (k >= 1) { change = null; turned(); } return k * k * (3 - 2 * k);
  }
  const turned = () => { if (STAGE.turning) { STAGE.turning = false; if (stageLod === 'hi') requestFine(plane); } };
  const finishChange = () => { const c = change; change = null; STAGE.veil = false; c?.veil?.show(); if (c && !c.done) showPlane(c.name); turned(); };
  function setPlane(name) {
    if (!Object.hasOwn(PLANES, name)) return plane;
    if (name === plane && !(change && !change.done)) { if (wanted) { forget(); chips(); } return plane; }
    if (!isHere(name) && (mode !== 'globe' || jet.root.parent === scene)) { if (wanted !== name) want(name); return plane; }
    forget(); store.set('aircraft3', name);
    if (mode === 'title' && !PLANES[name].alone !== !PLANES[plane].alone) {
      BOOT.preview(name); if (change && !change.done) change.name = name; else { change?.veil?.show(); change = { name, t: 0, done: false, n: 0 }; STAGE.turning = true; }
      return plane;
    }
    change?.veil?.show(); change = null; STAGE.veil = STAGE.turning = false; return showPlane(name);
  }
  function showPlane(name) {
    if (name === plane) { chips(); return plane; }
    const P = PLANES[name], was = jet, inWorld = jet.root.parent === scene, turn = !P.alone !== !PLANES[plane].alone;
    plane = name; sound.aircraft=name; jet = P.jet; store.set('aircraft3', name); if (isHere(name)) lastHere = name;
    if(mode==='title'){ stageModels(); STAGE.hold=0; if (turn) { for (const Q of fleet) Q.jet.root.visible = stands(Q); firstTitleFrame = true; } }
    else if(!isHere(name)) bringLot(name).then(() => { if (plane !== name) return; lastHere = name; if (flyLod==='hi'||stageLod==='hi') requestFine(name); }, (e) => { console.warn(name, e); if (plane === name && !isHere(name)) setPlane(lastHere); });
    else if(flyLod==='hi'||(mode==='globe' && stageLod==='hi')) requestFine(name);
    flight.setSpec(P.spec); rig.jet = jet; rig.fit(P.view);
    if (inWorld) {
      scene.remove(was.root); scene.add(jet.root); jet.root.visible = true; jet.board(true); useLod(name, flyLod); jet.setEnv(envRT.texture, 1.15);
      jet.root.position.copy(flight.pos); jet.root.quaternion.copy(flight.quat); jet.pose(0, { parked: 0, flight, sweep: flight.sweep, throttle: flight.input.throttle, flap: flight.flap }); jet.uLamp.value = 0.5 + 1.2 * ATMO.night;
      if (mode === 'fly') rig.update(0);
    }
    jet.cockpit(rig.mode === 'cockpit'); planeUI();
    if (mode === 'fly' && !paused) hint(P.line, 5);
    return plane;
  }
  if (BOOT.choice && BOOT.choice !== plane) setPlane(BOOT.choice);
  document.querySelectorAll('.chip[data-p]').forEach((b) => { b.onclick = () => setPlane(b.dataset.p); });

  /* ---------------------------------------------------------------- picking a place, and going there */
  const picker = new Picker({ globe, airports, maps, canvas: cv, touch, units: () => units, go: (dest) => $('gCinema').checked ? startFilm(dest) : goTo(dest), back: () => closeGlobe(), isOpen: () => mode === 'globe' });
  let dive = null, lastDeparture = null;
  const skyPrograms=new WeakSet();
  let loadingSky=false;
  async function warmFlightModels(){
    if(loadingSky||!envRT)return;
    loadingSky=true;
    try{
      for(const P of [PLANES[plane],...fleet]){
        if(mode==='title')break;
        // High-detail models already request both environments on decode.
        // The low models previously compiled all three aircraft in one
        // frame just before the arrival fade, including unused cutaways.
        const m=P.jet.models[P.key('lo')];
        if(!m||skyPrograms.has(m))continue;
        await buildShaders(renderer,m,()=>[{env:envRT.texture,camera,scene}]);
        skyPrograms.add(m);
      }
    }catch(e){console.warn('Aircraft flight shader warm-up',e)}
    finally{loadingSky=false}
  }
  // Flight time is local solar time at the destination. Use that same
  // instant for the globe and the descent, including midnight presets.
  function lightGlobe(lon) {
    const now = new Date();
    if (timeMode === 'set') now.setTime(now.getTime() + (ATMO.hour - localNow(lon).hour) * 3600000);
    globe.setSun(now);
  }
  function openGlobe(first = false) {
    $('fade').classList.remove('on');           // a crash may just have blacked the picture out
    if (mode === 'fly') { setPaused(false); const g = worldToGeo(flight.pos, g1); globe.jumpTo(g.lat, g.lon, 1.6); globe.flyTo(g.lat, g.lon, 0.35); }
    finishChange(); mode = 'globe'; input.enabled = false; setHud(0); setBars(0); sound.suspend(false); sound.still();
    if (wanted && jet.root.parent !== scene) { const name = wanted; note(''); wanted = ''; setPlane(name); }
    document.body.classList.remove('flying', 'film'); $('skip').style.display = 'none'; $('title').style.display = 'none';
    if (late) late.rush = false;
    if (shown < 2) { shown = 2; $('poster').style.display = 'none'; document.body.classList.add('live'); BOOT.live = performance.now(); }       // opened before the hangar was ever drawn: its still picture must not stand behind the globe
    lightGlobe(flown && !first ? here.lon : home().zone ?? home().lon); picker.open(flown && !first);
    $('gCinema').checked = !flown && !reducedMotion.matches && Q.get('film') !== '0';
    $('gHangar').hidden = flown && !first;
    resize();
    sound.music?.(0.55, 0.8);
  }
  function closeGlobe() { if (!flown) { backToHangar(); return; } picker.close(); mode = 'fly'; document.body.classList.add('flying'); input.enabled = true; setHud(1); resize(); }
  // Put the world under a place: the origin moves there, what was built for the last place is let go, and the sun
  // and the weather are asked for again.
  function setPlace(lat, lon) {
    ahead.keepShaders(); setOrigin(lat, lon);
    terrain.rebase(); terrain.rootAt = ''; terrain.setRoots(lat, lon);
    city.clear(); for (const id of [...airports.active.keys()]) airports.lift(id); airports.at0.lat = 1e9;
    bake.reset(); roofs.map = null; roofs.at = -1e9; ATMO.uniforms.uShift.value.set(0, 0); camHad = false;
    land?.clear(); if (trees) { trees.clear(); climate(lat, lon); } dryness(lat, lon);
    weather.pos.lat = lat; weather.pos.lon = lon; weather.mapC.set(0, 0); weather.data = null; weather.nextTry = 0; weather._since = 9;
    ATMO.lat = lat; ATMO.lon = lon; sunAt = 0;
    if (timeMode === 'live') { const t = localNow(lon); setTime(t.hour, t.day); } else setTime(ATMO.hour);
    applyTime(); showHour(); mini.reset(lat, lon); spotsRev = -1; shadows.invalidate();
  }
  // dest: { name, lat, lon, airport (lined up on its runway) | alt, hdg (in the air) }
  function goTo(dest) {
    if (wanted && !onceHere(() => goTo(dest))) return;
    lastDeparture = dest; FINE.quiet = 0;
    picker.close(); soundOn(); $('title').style.display = 'none'; hangar.camera.clearViewOffset();
    if (mode === 'fly') setPaused(false);
    mode = 'dive'; input.enabled = false; setHud(0); document.body.classList.remove('flying'); sound.still();
    dive = { dest, t: 0, peak: 1, stage: 'load', at: null };
    warmFlightModels();
    if (plane === 'ad1' || plane === 'katy') { const J = jet.models, K = PLANES[plane].key, hi = flyLod === 'hi' && J[K('hi')]; if (hi) fitPanel(hi, plane === 'ad1', flight.plant); if (!hi || !hi.places?.has(scene)) fitPanel(J[K('lo')], plane === 'ad1', flight.plant); }
    $('diveName').textContent = dest.name || 'Somewhere on Earth'; $('diveNote').textContent = 'Building the ground'; $('dive').classList.add('on'); $('dive').style.setProperty('--k', '0.04');
    lightGlobe(dest.lon); globe.flyTo(dest.lat, dest.lon, 0.0018); globe.spin = 0;
    if (warmedFor !== dest) setPlace(dest.lat, dest.lon);
    warmedFor = null;
    // where the first view will be from, near enough for its ground to be asked for: 700 m up, looking along the way it will fly
    const hdg = (dest.hdg ?? 0) * D2R;
    camera.position.set(-Math.sin(hdg) * 900, 1400, Math.cos(hdg) * 900); camera.up.set(0, 1, 0); camera.lookAt(Math.sin(hdg) * 2500, 0, -Math.cos(hdg) * 2500); camera.fov = 45; camera.updateMatrixWorld();
    if (dest.airport) { const rec = airports.lay(dest.airport, null); rec.keep = true; }
    resize();
  }
  function diving(dt) {
    const d = dive; d.t += dt;
    const left = terrain.stats.loading + Math.min(city.pending, 12) * 0.5; d.peak = Math.max(d.peak, left);
    $('dive').style.setProperty('--k', clamp(Math.max(d.t / 14, 1 - left / d.peak), 0.04, 1).toFixed(3));
    if (d.stage === 'load') {
      const D = d.dest, zHere = terrain.elevation(D.lat, D.lon).z;
      // The way in is settled as soon as it can be: in the air at once; on a runway once the ground round the
      // airport is known well enough to say which end to start from. From then on the ground is asked for from
      // where the first picture will really be taken (and that place is put right as better heights arrive).
      if (d.at && D.airport && airports.active.get(D.airport.id)?.guess) { for (const a of airports.settle(bare)) terrain.rebuildNear(a.lat, a.lon, a.longest / 2 + 500); if (!airports.active.get(D.airport.id)?.guess) d.at = d.begun = null; }          // (its ground has become known on the way: chosen and laid again)
      if (!d.at) {
        if (!D.airport) { const hdg = D.hdg ?? 0, [la, lo] = destination(D.lat, D.lon, (hdg + 180) % 360, 1500); d.at = { kind: 'air', lat: la, lon: lo, heading: hdg, alt: D.alt ?? 480, asl:D.asl, speed:D.speed, throttle:D.throttle }; }       // a little back from the place, so it is ahead and below
        else if (zHere >= 10 || d.t > 6) {
          if (airports.active.get(D.airport.id)?.guess) airports.lift(D.airport.id);          // (laid before its ground was known: pick lays it again)
          const windFrom = weather.data ? weather.now.windDir : null, p = airports.pick(D.airport, windFrom, (la, lo) => terrain.elevation(la, lo).elev);
          terrain.rebuildNear(D.airport.lat, D.airport.lon, D.airport.longest / 2 + 500); terrain.redoSome(60);          // (the runway's own ground at once: nothing is on screen to hitch)
          d.at = { kind: 'runway', runway: p.runway, far: p.far };
        }
      }
      if (d.at && (d.t - (d.begun ?? -9) > 0.35)) { d.begun = d.t; arrival.begin(d.at); }
      if (d.at) arrival.firstView(camera);
      loadWorld(); groundY(camera.position.x, camera.position.z); land?.update(camera, airports); trees?.prepare();
      const ground = zHere >= 13 && terrain.lastZoom >= 13 && terrain.stats.blurred === 0, most = city.pending <= 3 || d.t > 5;
      if (!jet.active && d.t > 2.2) sayComing();
      if (d.at && jet.active && d.t > 2.2 && ((ground && most) || d.t > 11)) {
        toWorld(); jet.root.visible = true;
        arrival.begin(d.at); arrival.firstView(camera); whereNow(performance.now(), true);
        d.stage = 'settle'; d.t2 = 0; $('diveNote').textContent = 'Nearly there';
      }
    } else if (d.stage === 'settle') {
      // the first view's own tiles, and the shaders for what is new, before the picture is shown
      d.t2 += dt; arrival.firstView(camera); loadWorld();
      if (!d.compiling) { d.compiling = true; camera.layers.set(0); Promise.all([renderer.compileAsync(scene, camera), city.readyDepths(roofs.rt)]).catch((e) => console.warn('precompile', e)).then(() => { d.compiled = true; }); }
      groundY(camera.position.x, camera.position.z); land?.update(camera, airports);
      if (d.compiled && d.t2 > 0.6 && (terrain.stats.near === 0 && !(trees && land.late) || d.t2 > 2.5)) { d.stage = 'fade'; d.t3 = 0; $('fade').classList.add('on'); }
    } else if (d.stage === 'fade') {
      d.t3 += dt;
      if (d.t3 > 0.3) {
        // Four draws of the world behind the black: the ground (and the clouds, if they could not be made ready sooner),
        // the houses, then trees, aircraft and rain, and last all of it. Whatever is drawn for the first time takes far
        // longer than it does later, and all at once it stopped the page. None of that is left for the first frames seen.
        const n = d.drawn = (d.drawn || 0) + 1; if (n === 2 || n === 3) shadows.keys.fill(''); else if (n === 4) shadows.turn.fill(true);        // (each part into the shadow maps too; then the maps whole again, one a frame)
        clouds.prime(); arrival.at(0, 0); falling(0, 0.7); drawWorld(0.3, 0.0001, n < 4 ? n : 0);
        jet.light(renderer, ATMO, flight);          // (after the draw: it copies the picture of this place's ground, which the draw has just made)
        if (n === 3) { roofs.update(flight.pos, flight.vel, performance.now()); bump.look(flight.pos); }          // (the bridges' pieces are worked out once a visit, 40 ms) (the height of the roofs has two shaders of its own)
        if (n < 4 || (n < 9 && roofs.busy)) return;               // (their picture is read back while it is still dark: the reading waits for the card)
        mode = 'arrive'; setBars(1); $('dive').classList.remove('on'); document.body.classList.add('film'); $('skip').style.display = Q.has('test') ? 'none' : 'block';
        input.ui = { accept: () => arrival.skip(), back: () => arrival.skip(), start: () => arrival.skip() };
        setTimeout(() => $('fade').classList.remove('on'), 60); dive = null; globe.rest(); resize();
        return;
      } else { loadWorld(); bake.update(camera, groundY(camera.position.x, camera.position.z), true); }            // (the ground's two copies are drawn while the picture goes dark)
    }
    globe.update(dt); drawGlobe(1);
  }

  /* ---------------------------------------------------------------- menu */
  const menu = $('menu');
  const setPaused = (on) => {
    if (mode !== 'fly') return;
    paused = on; menu.classList.toggle('on', on); sound.suspend(on); if (on) $('fade').classList.remove('on');
    input.ui = on ? menuUI : null; if (on && input.device === 'pad') menuNav.open($('mResume')); else menuNav.close();
    if (on) { gfxUI(); wxUI(); const ap = airports.ready ? airports.near(here.lat, here.lon, 250)[0] : null;
      $('mRunway').textContent = ap ? `Take off from ${ap.a.name} (${km(ap.d * 1000)})` : 'No runway near here'; $('mRunway').disabled = !ap; $('mRunway')._a = ap?.a;
      $('mWhere').textContent = `${whereText}. ${Math.abs(here.lat).toFixed(3)}° ${here.lat >= 0 ? 'N' : 'S'}, ${Math.abs(here.lon).toFixed(3)}° ${here.lon >= 0 ? 'E' : 'W'}. Ground ${Math.round(flight.pos.y - flight.agl)} m above the sea.`; }
  };
  const menuNav = padNav($('card')), titleNav = padNav($('title'));
  const menuUI = { move: (dx, dy) => menuNav.move(dx, dy), accept: () => menuNav.accept(), back: () => setPaused(false), start: () => setPaused(false) };
  // Operate the actual model in a held frame. Keep the flight rig's view
  // and aim intact so the pilot returns to precisely the same part of the sky.
  const deck = new FlightDeck({ flight, jet:puHolder, camera, input, sound, navigation:padNav, leave:closeDeck });
  function openDeck() {
    if(mode!=='fly'||flight.crashed||$('inspection').open)return;
    if(paused)setPaused(false);
    if(plane==='yb49'){hint(rig.lookIn(YB.YB_LOOKS)+' · '+by('<b>Menu</b>, Cockpit controls, for the next','tap <b>PANEL</b> for the next','<b>K</b> for the next'),2.4);return}
    if(plane!=='pulqui'){openInspection(true);return}
    mode='deck'; input.enabled=false; input.keys.clear(); flight.input.brake=0;
    setHud(0); document.body.classList.add('in-deck');
    document.body.classList.remove('flying');
    deck.open(); resize();
  }
  function closeDeck() {
    if(mode!=='deck')return;
    deck.close();mode='fly';input.enabled=true;input.keys.clear();
    jet.cockpit(rig.mode==='cockpit');
    document.body.classList.remove('in-deck');document.body.classList.add('flying');
    camera.up.set(0,1,0); resize();rig.update(0);
    setHud(1);
    if(!flight.systems.burning)hint('Engine off. Open <b>Cockpit controls</b> to restart or reset systems.',5);
    else if(flight.onGround && flight.vel.length()<2)hint(POWER(),9);
  }
  $('bDeck').onclick=$('mDeck').onclick=openDeck;
  addEventListener('keydown',e=>{
    if(e.code!=='KeyK'||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLInputElement)return;
    if($('inspection').open){$('inspection').close();return}
    if(mode==='deck')closeDeck();else openDeck();
  });
  $('bMenu').onclick = () => setPaused(true); $('mResume').onclick = () => setPaused(false);
  menu.addEventListener('pointerdown', (e) => { if (e.target === menu) setPaused(false); });
  $('bView').onclick = () => { if (mode === 'fly') hint('View: ' + rig.next(), 1.6); };
  const mark = (box, fn) => box.querySelectorAll('.opt').forEach((b) => b.classList.toggle('on', fn(b)));
  $('mGlobe').onclick = () => openGlobe();
  $('mRunway').onclick = () => { const a = $('mRunway')._a; if (a) goTo({ name: a.name, lat: a.lat, lon: a.lon, airport: a }); };
  $('mAir').onclick = () => { aloft(0, 600); setPaused(false); hint('Back in the air.', 3); };
  const hour = $('hour'), showHour = () => { const h = ATMO.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 60); $('hourOut').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; hour.value = h; $('hNow').classList.toggle('on', timeMode === 'live'); };
  const setHour = (h) => { timeMode = 'set'; store.set('time', 'set'); setTime(h); applyTime(); showHour(); store.set('hour', h); };
  hour.addEventListener('input', () => setHour(+hour.value));
  menu.querySelectorAll('[data-h]').forEach((b) => { b.onclick = () => setHour(+b.dataset.h); });
  $('hNow').onclick = () => { timeMode = 'live'; store.set('time', 'live'); sunAt = 0; whereNow(performance.now(), true); };
  { const add = (k, name) => { const b = document.createElement('button'); b.className = 'opt'; b.dataset.w = k; b.textContent = name; b.onclick = () => { weather.choose(k); store.set('wx', k); wxUI(); wxAt = 0; }; $('wxOpts').appendChild(b); };
    add('live', 'Live: as it is there now'); for (const k of MENU) add(k, CONDITIONS[k].name); }
  wxUI = () => { mark($('wxOpts'), (b) => b.dataset.w === (weather.mode === 'live' ? 'live' : weather.key)); $('wxSrc').textContent = (weather.mode === 'live' ? weather.line(units) + '. ' : '') + weather.source(); };
  const assistUI = () => mark($('assist'), (b) => b.dataset.a === flight.assist);
  $('assist').querySelectorAll('.opt').forEach((b) => { b.onclick = () => { flight.setAssist(b.dataset.a); store.set('assist', flight.assist); assistUI(); }; });
  const respUI = () => mark($('resp'), (b) => b.dataset.r === input.response);
  $('resp').querySelectorAll('.opt').forEach((b) => { b.onclick = () => { input.response = b.dataset.r; store.set('response', input.response); respUI(); }; });
  const padUI = () => {
    const b = $('mPad');
    b.textContent = !input.padAllowed ? 'Controller: off' : input.padActive ? 'Controller: in use' : input.padCount ? 'Controller: press a button on it to use it' : 'Controller: none found';
    b.classList.toggle('on', input.padActive);
    $('keys').innerHTML = keysText() + (input.padCount || input.padActive ? PADKEYS : '');
  };
  $('mPad').onclick = () => { input.allowPad(!input.padAllowed); padUI(); };
  const PADKEYS = '<br>Controller: left stick flies · right stick looks · <kbd>RT</kbd> more power, <kbd>LT</kbd> less · <kbd>LB</kbd> <kbd>RB</kbd> rudder · <kbd>A</kbd> brakes · <kbd>B</kbd> landing gear (Pulqui, SR-71A and YB-49) · <kbd>Y</kbd> view · <kbd>X</kbd> look ahead · <kbd>Back</kbd> map · cross up and down moves the camera, right and left is flaps down and up · <kbd>Start</kbd> menu. In the menu the cross moves, <kbd>A</kbd> presses, <kbd>B</kbd> goes back.';
  let toldPad = false;
  input.on.pads = (n) => {
    padUI();
    if (!n || input.padActive || !input.padAllowed || toldPad) return;
    toldPad = true;
    if (mode === 'fly' && !paused) hint('Controller found. Press <b>A</b> on it to fly with it.', 7);
    else if (mode === 'title') note('Controller found. Press A on it to use it.');
  };
  input.on.padOn = () => {
    padUI();
    if (mode === 'title') { note('Controller on. A starts.'); titleNav.open($('start')); }
    else if (mode === 'fly' && !paused) hint(flight.onGround && flight.V < 20 ? POWER() : FLYING(), 9);
    else if (paused) menuNav.open($('mResume'));
  };
  input.on.device = (d) => { if (d !== 'pad') { menuNav.close(); titleNav.close(); } else if (paused) menuNav.open(menuNav.at || $('mResume')); else if (mode === 'title') titleNav.open(titleNav.at || $('start')); };
  const mouseUI = () => { $('mMouse').textContent = input.mouseFly ? 'Mouse flies (hold a button to look)' : 'Mouse looks around'; $('mMouse').classList.toggle('on', input.mouseFly); $('mMouse').style.display = touch ? 'none' : ''; };
  $('mMouse').onclick = () => { input.mouseFly = !input.mouseFly; store.set('mouse', input.mouseFly ? '1' : '0'); mouseUI(); };
  const invertUI = () => { $('mInvert').textContent = input.invert ? 'Up = nose up' : 'Up = nose down (like a stick)'; };
  $('mInvert').onclick = () => { input.invert = !input.invert; store.set('invert', input.invert ? '1' : '0'); invertUI(); };
  const unitsUI = () => { $('mUnits').textContent = units === 'ft' ? 'knots · feet' : 'km/h · metres'; };
  $('mUnits').onclick = () => { units = units === 'ft' ? 'm' : 'ft'; store.set('units', units); unitsUI(); };
  const fpsCan = tierName === 'high' && !touch, fpsEl = $('fpsN');
  let fpsOn = fpsCan && store.get('fps', '1') !== '0';
  const fpsUI = () => { $('fps').classList.toggle('on', fpsOn); const b = $('mFps'); b.style.display = fpsCan ? '' : 'none'; b.textContent = fpsOn ? 'Frame rate shown' : 'Frame rate hidden'; b.classList.toggle('on', fpsOn); };
  $('mFps').onclick = () => { fpsOn = !fpsOn; store.set('fps', fpsOn ? '1' : '0'); fpsUI(); };
  const mapUI = () => { $('mMap').textContent = mini.on ? 'Map on' : 'Map off'; };
  $('mMap').onclick = () => { mini.setOn(!mini.on); store.set('map', mini.on ? '1' : '0'); mapUI(); }; mapUI();
  const soundUI = () => { $('mSound').textContent = sound.muted ? 'Sound off' : 'Sound on'; };
  $('mSound').onclick = () => { sound.mute(!sound.muted); soundUI(); };
  const musicUI = () => { $('mMusic').textContent = sound.musicOn ? 'Music on' : 'Music off'; };
  $('mMusic').onclick = () => { sound.setMusic(!sound.musicOn); musicUI(); }; musicUI();
  for (const [k, t] of Object.entries(TIERS)) { const b = document.createElement('button'); b.className = 'opt' + (k === tierName ? ' on' : ''); b.textContent = t.label; b.onclick = () => { if (k === tierName) return; store.set('tier', k); const u = new URL(location.href); u.searchParams.delete('q'); location.href = u.href; }; $('tiers').appendChild(b); }
  const gfxUI = () => { $('gfx').textContent = `Drawing with: ${GFX.name}. ` + (gov.steps ? `Detail is eased ${gov.steps} of ${gov.most} steps to keep the frames coming; it comes back when there is room.` : 'Detail is eased automatically if frames run slow.') + ` ${city.stats.buildings.toLocaleString()} buildings and ${terrain.stats.tiles} squares of ground are drawn just now.`; };
  gfxUI();
  let toldSlow = false;
  const tooMuch = () => {
    if (toldSlow) return; toldSlow = true;
    const i = ORDER.indexOf(tierName); if (i <= 0) return;
    const lighter = ORDER[i - 1]; store.set('easier', lighter);
    hint(`Running slowly here. <b>Menu</b>, then <b>${TIERS[lighter].label}</b> under Detail, will be smoother.`, 12);
  };
  const keysText = () => (touch ? 'Left thumb: fly (it works wherever the thumb lands). Right lever: power. FLAPS (Pulqui, AD-1 and YB-49): a notch down each tap, then up. GEAR switches between manual and automatic operation on the Pulqui, SR-71A and YB-49. Turn and pull together for a tight turn. Drag anywhere else to look, pinch to move the camera in or out, double tap to look ahead again. Tap the map to show more or less of the trip.'
    : '<kbd>A</kbd> <kbd>D</kbd> bank · <kbd>S</kbd> nose up · <kbd>W</kbd> nose down · <kbd>Q</kbd> <kbd>E</kbd> rudder · <kbd>R</kbd> more power, <kbd>F</kbd> less (also <kbd>+</kbd> <kbd>−</kbd> or Page Up and Page Down) · <kbd>Space</kbd> brakes · <kbd>X</kbd> flaps down a notch, <kbd>Z</kbd> up (Pulqui, AD-1 and YB-49) · <kbd>L</kbd> gear override / auto (Pulqui, SR-71A and YB-49) · <kbd>C</kbd> view · <kbd>K</kbd> cockpit controls · <kbd>V</kbd> look ahead · <kbd>M</kbd> map · <kbd>G</kbd> the globe · drag to look, wheel to move the camera. A tap on a key is a small correction; holding it is the full stick. Turn and pull together for a tight turn. A controller works too, once a button on it is pressed.');
  $('planes').querySelectorAll('.opt').forEach((b) => { b.onclick = () => setPlane(b.dataset.p); });
  $('mFilm').onclick = () => startFilm(lastDeparture, true);
  assistUI(); invertUI(); unitsUI(); soundUI(); respUI(); mouseUI(); showHour(); padUI(); fpsUI(); planeUI();
  input.on.pause = () => { if (mode === 'deck') closeDeck(); else if (mode === 'film') film.skip(); else if (mode === 'arrive') arrival.skip(); else if (mode === 'globe') closeGlobe(); else setPaused(!paused); };
  input.on.view = () => { if (mode === 'fly' && !paused) hint('View: ' + rig.next(), 1.6); };
  input.on.map = mapNext;
  // flaps: a notch down, a notch up, or (the touch button) the next one round
  input.on.gear = () => {
    if (mode !== 'fly' || paused) return;
    const gear = flight.cycleGear(); hudAt=0;
    if(flight.spec.retract)sound.hit('click');
    const undo = by('B','GEAR','L');
    hint(({ up:'Gear up · '+undo+' restores automatic control', down:'Gear down · '+undo+' restores automatic control', auto:'Gear automatic', locked:'Gear locked down on the ground', fixed:'Fixed landing gear' })[gear], 3);
  };
  input.on.flap = (dir) => {
    if (mode !== 'fly' || paused) return;
    const F = flight.spec.flap, r = flight.notch(dir), sp = (v) => (units === 'ft' ? Math.round(v * 1.94384) + ' kt' : Math.round(v * 3.6 / 10) * 10 + ' km/h');
    if(r!=='none')sound.hit('click');
    if (r === 'none') hint(`The ${PLANES[plane].name} has no flaps.`, 3);
    else hint(r === 0 ? 'Flaps up.' : `Flaps <b>${Math.round(r / F.steps * F.deg)}°</b>${flight.V > F.vMax && !flight.onGround ? `. Over ${sp(F.vMax)} they only slow you down.` : r === F.steps ? ': all of it. Slower, steeper, more drag.' : '.'}`, flight.V > F.vMax ? 4.5 : 3);
  };
  input.on.recentre = () => rig.recentre();
  input.on.look = (dx, dy) => { if (mode === 'fly' && !paused) rig.drag(dx, dy); };
  input.on.zoom = (k) => { if (mode === 'fly' && !paused && rig.mode === 'chase') rig.zoom(k); };
  addEventListener('keydown', (e) => { if (e.code === 'KeyG' && mode === 'fly' && !paused && !e.repeat) openGlobe(); });
  // Nothing is heard from a page nobody sees (a phone in the pocket, a tab behind). Some phones wake a sound only within a tap, so the next tap tries again.
  const hush = () => document.hidden || paused || (inspection.open && mode === 'fly');
  document.addEventListener('visibilitychange', () => {
    if (Q.has('test')) return;
    if (document.hidden && mode === 'fly') setPaused(true);
    sound.suspend(hush());
  });
  addEventListener('pointerdown', () => { if (sound.ctx && sound.ctx.state !== 'running' && !hush()) sound.suspend(false); }, true);

  /* ---------------------------------------------------------------- title and film */
  const startBtn = $('start');
  const inspection = $('inspection'), booth = inspection.querySelector('iframe');
  const bench = {sr71:BOOT.studio?.plant||new Blackbird(),ad1:new JetPlant('ad1'),katy:new JetPlant('katy')};
  const inspectURL = (airborne,view='cutaway') => (plane==='sr71'?blackbirdURL(Q,airborne,view):plane==='pulqui'?'./assets/pulqui/Pulqui-II.html?view='+view+'&setting=hangar&v=wf40':
    './assets/inspect/index.html?plane='+plane+'&view='+(airborne?'cockpit':view)+'&v=wf40'+(Q.has('test')?'&test=1':'')+
    (!airborne&&plane==='ad1'&&view==='cutaway'&&['pivot','fairing'].includes(Q.get('focus'))?'&focus='+Q.get('focus'):''))+
    (tierName==='phone'||tierName==='low'||GFX.software?'&quality=lite':'');
  const previewed=new Set();
  function prepareInspection(){
    if ((wanted || plane) === 'yb49') return;
    if (previewed.has(plane) || inspection.open || navigator.connection?.saveData) return;
    previewed.add(plane);
    const previewHint = document.createElement('link');
    previewHint.rel = 'prefetch'; previewHint.as = 'document'; previewHint.href = inspectURL(false);
    document.head.append(previewHint);
  }
  $('inspectPu').addEventListener('pointerenter',prepareInspection);
  $('inspectPu').addEventListener('focus',prepareInspection);
  $('inspectPu').onclick = () => {if(mode==='title') openInspection(false)};
  // The YB-49 has a viewer of its own, with every part of it. It loads its files only when it is opened.
  function inspectWing() {
    inspection.setAttribute('aria-label', 'Northrop YB-49 interactive inspection'); inspection.querySelector('span').textContent = 'WORLD FLIGHT   /   NORTHROP YB-49';
    $('closeInspection').textContent = '←  Back to hangar'; booth.title = 'Walk round the Northrop YB-49 and look into it';
    booth.simSession = null; inspection.showModal(); booth.src = './assets/inspect-yb49/index.html?v=wf40'; $('closeInspection').focus();
  }
  function openInspection(airborne, view='cutaway'){
    if(inspection.open)return;
    if(!airborne)finishChange();
    if((wanted||plane)==='yb49'){if(!airborne)inspectWing();return}
    if(wanted&&!onceHere(()=>{$('title').classList.remove('off');openInspection(airborne,view)}))return;
    const name=PLANES[plane].name;
    if(airborne){
      input.enabled=false;input.keys.clear();flight.input.brake=0;sound.suspend(true);
      // held, the surfaces, the nose wheel and the wheels follow the cockpit's own levers again; flying on sets these anew
      if(flight.plant){flight.plant.surf=null;flight.plant.air.steer=flight.plant.air.groundSpeed=undefined}
    }
    inspection.setAttribute('aria-label',name+' interactive inspection');
    inspection.querySelector('span').textContent='WORLD FLIGHT   /   '+name.toUpperCase()+(airborne?'   ·   FLIGHT HELD':'');
    $('closeInspection').textContent=airborne?'←  Resume flight':'←  Back to hangar';
    booth.title='Explore the '+name+' and operate its cockpit';
    const session={
      plane,header:true,flight:airborne?flight:null,plant:airborne?flight.plant:bench[plane],launch:false,
      close(){if(booth.simSession===session)inspection.close()},
      fly(){session.launch=!airborne;session.close()}
    };
    booth.simSession=session;
    inspection.showModal();
    booth.src = inspectURL(airborne,view);
    $('closeInspection').focus();
  }
  $('closeInspection').onclick = () => inspection.close();
  inspection.addEventListener('close', () => {
    const session=booth.simSession;
    booth.simSession=null;booth.removeAttribute('src');
    if(session?.flight){
      input.throttle=flight.input.throttle=flight.plant.lever;
      input.enabled=true;input.keys.clear();sound.suspend(false);
      cv.focus({preventScroll:true});last=performance.now();
    }else if(session?.launch)toGlobe(true);
    else $('inspectPu').focus({preventScroll:true});
  });
  const departures = {
    sr71:{name:'Edwards, California',lat:34.91078,lon:-117.88639,hdg:58,alt:2200},
    pulqui:{name:'Córdoba, Argentina',lat:-31.4119,lon:-64.1856,hdg:272,alt:680},
    ad1:{name:'Edwards, California',lat:34.91078,lon:-117.88639,hdg:58,alt:525},
    yb49:{name:'Edwards, California (then Muroc)',lat:34.91078,lon:-117.88639,hdg:58,alt:900},
    katy:{name:'Melun-Villaroche, France',lat:48.6047,lon:2.67112,hdg:283,alt:495}
  };
  const cruise = {...departures.sr71, name:'Mojave Desert · Mach 3', alt:24384, asl:true, speed:3*sonic(24384),throttle:.953};
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let premiere = null, warmedFor = null, nextWarm = 0;
  const warmedCamera = new THREE.Vector3();
  // Budget a few terrain requests during each shot. The world uses its own
  // camera. It can stream while the player is watching the engine turn.
  function warmLocation() {
    if (!premiere || film.t < FILM.dark+.55 || performance.now() < nextWarm) return;
    nextWarm = performance.now() + 115;
    if (warmedFor !== premiere) {
      setPlace(premiere.lat, premiere.lon);
      if (premiere.airport) airports.lay(premiere.airport, null).keep = true;
      warmedFor = premiere;
    }
    const runway = premiere.airport && airports.active.get(premiere.airport.id)?.runways[0];
    const heading=(premiere.hdg ?? runway?.heading ?? 0)*D2R, dx=Math.sin(heading), dz=-Math.cos(heading);
    const y=Math.max(0,groundY(0,0))+(premiere.alt ?? (runway ? 260 : 480));
    camera.position.set(-dx*1610,y+55,-dz*1610);
    camera.up.set(0,1,0); camera.lookAt(warmedCamera.set(dx*1400,y-380,dz*1400));
    camera.fov=50; loadWorld(2);
  }
  const caption = $('filmCaption');
  function captionFilm(s) {
    if (s?.caption) {
      if (caption.dataset.shot !== s.shot) {
        caption.dataset.shot = s.shot; caption.firstElementChild.textContent = s.caption[0]; caption.lastElementChild.textContent = s.caption[1];
      }
      caption.style.opacity = s.alpha;
    } else caption.style.opacity = 0;
  }
  setHud(0);
  // the view the film comes down to: the part of the world the visitor's own clock says they are in
  // The globe opens on the visitor's own part of the world, by the clock of their computer, with the sun where it is at that
  // hour. At night it is turned towards the day, by 50 degrees at most: home stays in view, its lights on, with the
  // edge of the day beside it, where straight over home there would be a dark disc.
  function home() {
    if (premiere) return { lat: premiere.lat, lon: premiere.lon, dist: 1.8, dim: PICK.dim, cloud: PICK.cloud };
    const lon = clamp(-new Date().getTimezoneOffset() / 4, -170, 170), sun = subsolar(new Date(Date.now() + (timeMode === 'set' ? (ATMO.hour - localNow(lon).hour) * 3600000 : 0))), off = ((sun.lon - lon + 540) % 360) - 180;
    const turn = Math.sign(off) * clamp(Math.abs(off) - 62, 0, 50); return { lat: 24, lon: ((lon + turn + 540) % 360) - 180, zone: lon, dist: 3.35, dim: PICK.dim, cloud: PICK.cloud };
  }
  const film = new Film({ hangar, globe, planes: PLANES, sound, hero: () => plane, home }); film.late = late;
  wingHere();
  // Request only the chosen set of internals, after Start. The regular
  // hangar and the cutaway share one WebGL context and one lens target.
  let screening=null;
  function leaveStudio(){
    screening?.abort();
    screening=null;
    film.reel?.dispose();
    film.reel=null;
  }
  // Board the pilot and open the hangar only on cue, but request those
  // programs while the cutaway is on screen. Reflections and the main
  // camera must see the same output formats used by drawStage.
  async function prepareDeparture(P,signal){
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const booked=new WeakSet();
    async function prime(root,select=()=>true){
      if(!root||booked.has(root)||signal.aborted)return;
      booked.add(root);
      const seen=new Set(),surfaces=[];
      root.traverse(o=>{
        if(!o.isMesh||!select(o))return;
        const k=o.material.uuid+(o.isInstancedMesh?'-batch':'');
        if(!seen.has(k)){surfaces.push(o);seen.add(k)}
      });
      const targets=[optics?optics.rt:null];
      for(const target of targets)for(let i=0;i<surfaces.length&&!signal.aborted;i+=3){
        const slice=surfaces.slice(i,i+3);
        await prepareRoom(target,visit=>slice.forEach(o=>visit(o)));
        await next();
      }
    }
    if(P===PLANES.katy)await prime(P.jet.active.model,o=>o.name==='Inner face');
    while(!signal.aborted&&!film.reel?.ready&&film.t<film.marks.pivot)await next();
    if(signal.aborted)return;
    await prime(P.jet.active.pilot);
    await prime(hangar.airfield.field);
    // A newly decoded fine aircraft can replace the initial mesh while
    // the stand-alone engine is on screen.
    if(!signal.aborted)await prime(P.jet.active.pilot);
  }
  function prepareStudio(){
    leaveStudio();
    if(plane==='pulqui'||plane==='yb49')return;
    const id=plane, session=screening=new AbortController(),{signal}=session;
    // A decoded high-detail model may still be waiting for the hangar's
    // lighting shaders. The insert uses its source buffers independently.
    const P=PLANES[id];
    const source=()=>stageLod==='hi'&&P.jet.models[P.key('hi')]||P.jet.active;
    prepareDeparture(P,signal).catch(e=>{if(!signal.aborted)console.warn('Rollout warm-up',e)});
    import('./lab/cinema.js').then(async({screen})=>{
      if(signal.aborted)return;
      const reel=await screen({id,renderer,source,hangar,marks:film.marks,signal,
        optics:optics&&!STAGE.lite?optics:null,
        lite:GFX.software||tierName==='phone'||tierName==='low'||STAGE.lite,software:GFX.software,most:tierName==='phone'?220:Infinity});
      if(signal.aborted)reel?.dispose();
      else film.reel=reel;
    }).catch(e=>{if(!signal.aborted)console.warn('Aircraft close-ups unavailable',e)});
  }
  function present(s){
    if(s.studio&&film.reel?.ready){
      try{film.reel.draw(s.exposure);return}
      catch(err){
        console.warn('Continuing with the exterior camera',err);
        leaveStudio();film.at(film.t,0);
      }
    }
    if(s.stage)drawStage(s.exposure);
    else { renderer.getSize(size);globe.render(size.x,size.y,s.look,s.exposure) }
  }
  function backToHangar() {
    const late = wanted || (isHere(plane) ? '' : plane); forget(); if (!isHere(plane)) showPlane(lastHere);
    leaveStudio();
    if (mode === 'fly') setPaused(false);
    mode = 'title'; flown = false; input.enabled = false; input.keys.clear();
    premiere = null; warmedFor = null; captionFilm(null);
    globe.rest(); picker.close(); setHud(0); setBars(0); hangar.showEngine(false);
    hangar.morning();
    stageModels(); park(); fx.clear(); stageEnv(true); resize();
    document.body.classList.remove('film','flying'); $('title').style.display = '';
    $('title').classList.remove('off'); $('skip').style.display = 'none';
    $('warn').style.display = 'none'; $('fade').classList.remove('on');
    firstTitleFrame = true; titleP.splice(0,3,...TITLE[plane].pos); titleL.splice(0,3,...TITLE[plane].look);
    sound.still();sound.music?.(0,.2);
    input.ui=titleInput; if (input.device === 'pad') titleNav.open(startBtn);
    chips(); if (late) want(late); startBtn.focus({preventScroll:true});
  }
  $('gHangar').onclick = $('mHangar').onclick = backToHangar;
  // The first sound a browser makes starts a service of its own, and `new AudioContext` waits for it: a second or more, in
  // which nothing moves. So the service is woken while the hangar stands idle (asking for the list of sound devices does it;
  // the answer is not used), and a click that comes before it is up does not wait: the sound joins a moment later.
  let heard = false, hearing = null;
  const hear = () => hearing ||= Promise.resolve(navigator.mediaDevices?.enumerateDevices?.()).catch(() => {}).then(() => new Promise((r) => setTimeout(r, 1200))).then(() => { heard = true; });       // (it answers a little before it is quite awake)
  // (only where the browser is of Chrome's family, which lets sound begin after a click: Safari wants it begun within the click)
  const soundOn = () => { if (heard || sound.ctx || !navigator.userAgentData) sound.unlock(); else hear().then(() => sound.unlock()); };
  function leaveTitle() {
    soundOn();
    if (touch && !Q.has('test')) {
      try { const p = app.requestFullscreen?.({ navigationUI: 'hide' }); p?.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch { /* not allowed here */ }
      try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { /* not supported */ }
    }
    $('title').classList.add('off'); setTimeout(() => { if (mode !== 'title') $('title').style.display = 'none'; }, 400);
    hangar.camera.clearViewOffset(); titleNav.close();
  }
  function finishFilm() {
    leaveStudio();sound.stopDoor();
    const dest = premiere; premiere = null;
    captionFilm(null); document.body.classList.remove('film');
    $('skip').style.display = 'none'; setBars(0); input.ui = null;
    hangar.showEngine(false);
    Object.assign(pickLook, PICK);
    if (dest) { globe.jumpTo(dest.lat, dest.lon, 1.8); goTo(dest); }
    else toGlobe(true);
  }
  // Resolve a direct link before the film so its last shot is already
  // centred on the flight, and load the ground while the engine is on view.
  function linkedPlace() {
    if (Q.get('apt')) {
      const a = airports.byId(Q.get('apt'));
      if (a) return { name: a.name, lat: a.lat, lon: a.lon, airport: a };
    }
    if(plane==='sr71' && Q.get('profile')==='cruise' && !Q.has('lat'))return cruise;
    if (!Q.has('lat') || !Q.has('lon')) return null;
    const lat = +Q.get('lat'), lon = +Q.get('lon');
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) return null;
    return { name: Q.get('name') || '', lat, lon, alt: +Q.get('alt') || 480, hdg: +Q.get('hdg') || 0 };
  }
  function startFilm(dest, requested = !!dest) {
    if (inspection.open || !onceHere(() => startFilm(dest, requested))) return;
    premiere = dest || linkedPlace() || (!Q.has('apt') && !Q.has('lat') ? departures[plane] : null);
    if (mode === 'fly') setPaused(false);
    leaveTitle(); picker.close();
    input.enabled = false; setHud(0); document.body.classList.remove('flying'); document.body.classList.add('film');
    lightGlobe(home().zone ?? home().lon);
    // Respect motion preferences on entry. A checked film option or Replay
    // is an explicit request to watch, even after arriving via a direct link.
    if (!requested && (Q.get('film') === '0' || (reducedMotion.matches && !Q.has('film')))) { finishFilm(); return; }
    toStage(); stageModels(true); mode = 'film'; film.start(); prepareStudio(); setBars(1); $('skip').style.display = 'block'; resize();
    input.ui = { accept: () => film.skip(), back: () => film.skip(), start: () => film.skip() };
  }
  function toGlobe(useLink = false) {
    if (inspection.open) return;
    FINE.quiet = performance.now() + 4000;       // (the aircraft's shaders wait while the globe opens: finish.js)
    leaveTitle();
    const H = home(); globe.jumpTo(H.lat, H.lon, H.dist); Object.assign(pickLook, PICK);
    openGlobe(true);
    if (!useLink) return;
    // a link straight to a place: ?apt=LOWI, or ?lat=..&lon=.. (&alt= metres over the ground, &hdg= degrees)
    const direct = () => {
      if (mode !== 'globe') return;
      const place = linkedPlace();
      if (place) goTo(place);
    };
    if (Q.get('apt')) airports.load().then(direct); else direct();
  }
  for (const e of ['pointermove', 'pointerdown', 'wheel', 'keydown']) addEventListener(e, () => { if (mode === 'globe') FINE.quiet = Math.max(FINE.quiet || 0, performance.now() + 1500); }, { passive: true, capture: true });
  const titleInput = input.ui = { move: (dx, dy) => titleNav.move(dx, dy), accept: () => { if (titleNav.at) titleNav.accept(); else if (!startBtn.disabled) startFilm(); }, start: () => { if (!startBtn.disabled) startFilm(); }, alt: () => toGlobe() };
  startBtn.onclick = () => { if (!startBtn.disabled) startFilm(); };
  $('start2').onclick = () => toGlobe();
  // (as Start flight does: a change of aircraft still going on is brought to its end first, and one still on its way is waited for)
  const startCruise = () => {
    if (mode !== 'title') return;
    finishChange(); if ((wanted || plane) !== 'sr71' || !onceHere(() => { $('title').classList.remove('off'); startCruise(); })) return;
    leaveTitle(); premiere = cruise; finishFilm();
  };
  $('srCruise').onclick = startCruise;
  $('skip').onclick = () => { if (mode === 'film') film.skip(); else if (mode === 'arrive') arrival.skip(); };
  addEventListener('keydown', (e) => { if (mode === 'title' && !inspection.open && !e.target.closest?.('button, input, a') && (e.code === 'Enter' || e.code === 'Space') && !startBtn.disabled) startFilm(); });
  note('Lighting the hangar'); load(.9);

  /* ---------------------------------------------------------------- frame */
  let raf = 0, last = performance.now(), frames = 0, fpsAt = last, fps = 0;
  // where the title's camera stands and looks for each aircraft (hangar metres); it travels from one to the other when the choice changes
  const TITLE = {
    sr71: { pos: [5.81,8.72,-32.54], look: [23.12,2.32,-6.31] },
    pulqui: { pos: [-2.83, 3.89, -20.64], look: [0, 1.49, -4.14] },
    ad1: { pos: [-21.7, 2.98, -4.31], look: [-9.73, 1.04, 8.68] },
    katy: { pos: [6.55, 2.45, -5.6], look: [10.75, 1.22, 5.25] },          // from the side the morning sun is on
    // low by the doors and off to one side, so that the near wing comes over the visitor and the far one runs away to the wall
    yb49: { pos: [-17.5, 1.75, -26.5], look: [-7.8, 3.4, 0], fov: 43.5, tall: { pos: [-30.5, 1.5, -1.5], look: [-6, 3.6, .2], fov: 60 } },
  };
  const titleP = [...TITLE[plane].pos], titleL = [...TITLE[plane].look];
  let firstTitleFrame = true;
  function step(dt, now) {
    clock += dt;
    const flying = mode === 'fly' || mode === 'arrive';
    if (flying) { weather.lift += (liftWant - weather.lift) * (1 - Math.exp(-dt / 20)); const cp = camera.position; weather.update(paused ? 0 : dt, camera, cp.y + (cp.x * cp.x + cp.z * cp.z) * 7.848e-8, flight.pos); flight.wind.copy(weather.wind); flight.rough = weather.bump; }
    input.update(dt);
    if (!flying) clouds.idle();          // the clouds' noise and first draw, done while no flight is on screen
    if (mode === 'title') {
      if (frames % 24 === 0) { const H = home(); lightGlobe(H.zone ?? H.lon); globe.jumpTo(H.lat, H.lon, H.dist); globe.camera.aspect = cv.clientWidth / Math.max(cv.clientHeight, 1); globe.aim(); globe.refine(0, pickLook, false); }       // the globe as it opens, ready before it is asked for
      globe.warm(drawGlobe);
      // a slow drift around the hangar, favouring the one that is picked
      const TV = hangar.camera.aspect < .9 && TITLE[plane].tall || TITLE[plane], kk = firstTitleFrame || reducedMotion.matches ? 1 : 1-Math.exp(-dt*2.65), c = hangar.camera;
      const pu = plane === 'pulqui', sr = plane === 'sr71', yb = plane === 'yb49', narrow = c.aspect < 1.17;
      const drift = reducedMotion.matches ? 0 : .5 - .5*Math.cos(clock*.144);
      const slide = pu ? (narrow ? .66+.34*drift : drift) : sr ? .64*drift : yb ? .5*drift : 0;
      const x = TV.pos[0] - slide*9.15, y = TV.pos[1] - slide*.84, z = TV.pos[2] + slide*3.45;
      const targets = [x, y, z];
      for (let i = 0; i < 3; i++) { titleP[i] += (targets[i] - titleP[i])*kk; titleL[i] += (TV.look[i] - titleL[i])*kk; }
      c.position.set(...titleP); c.up.set(0,1,0); c.lookAt(v1.set(...titleL));
      c.userData.focus=c.position.distanceTo(v1);
      const f = pu ? 34.4 - slide*5.4 : sr ? 33.5+slide*2.1 : TV.fov || 30;
      const targetFov = THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(f*.5*D2R)*Math.max(1,TV === TITLE.yb49.tall ? 1 : (pu ? 1.69+.123*slide : 1.54)/Math.max(c.aspect,.34))));
      c.fov += (targetFov - c.fov) * kk; firstTitleFrame = false;
      c.updateProjectionMatrix();
      renderer.getSize(size);
      c.setViewOffset(size.x,size.y,(narrow ? 0 : pu ? -.01-.072*slide : yb ? 0 : -.071)*size.x,(narrow ? .19 : .153)*size.y,size.x,size.y);
      const lit = changing(dt);
      for (const P of fleet) if (P.jet.root.visible) P.jet.pose(dt, { parked: 1 });
      drawStage(hangar.exposure * lit, true); stageWatch();
      if (frames>8 && plane==='pulqui' && !change) primeInterior();
    } else if (mode === 'film') {
      renderer.getSize(size);
      if (frames % 10 === 0) film.ahead(film.t < FILM.dark ? film.t + 4.5 : film.marks.fall + 1.2, size.y);       // the next shot's ground, before it is wanted
      const s = film.update(dt);
      warmStage(); warmLocation();
      if(premiere && film.t>=film.marks.pivot && !skyPrograms.has(jet.models[PLANES[plane].key('lo')]))warmFlightModels();
      if(plane==='pulqui' && film.t>FILM.dark+.43 && film.t<FILM.helmet) primeInterior();
      setBars(s.bars);
      present(s); if (s.stage) stageWatch(true);
      captionFilm(s);
      if (s.done) finishFilm();
    } else if (mode === 'globe') {
      globe.update(dt); drawGlobe(1); renderer.getSize(size); picker.update(dt, size.x, size.y); sound.music(0.55, 0.8);
    } else if (mode === 'dive') {
      diving(dt);
    } else if (mode === 'deck') {
      deck.update(document.hidden&&!Q.has('test')?0:dt);
      drawWorld(.016, exposure);
    } else if (mode === 'arrive') {
      const s = arrival.update(dt); jet.light(renderer, ATMO, flight);
      setBars(s.bars); setHud(s.hud);
      fxStep(dt, { spool: flight.onGround ? 0.3 : 0.66, g: 1 });
      falling(dt, 0.7); drawWorld(s.near ?? 0.3, exposure * s.exposure); hud(now); whereNow(now);
      if (s.done) beginFlight();
    } else {
      if (!paused) {
        const I = flight.input; I.roll = input.roll; I.pitch = input.pitch; I.yaw = input.yaw; I.throttle = input.throttle; I.brake = input.brake; I.thumb = input.device === 'touch';
        const wasOn = flight.onGround, x0 = flight.pos.x, z0 = flight.pos.z;
        const oldGear=flight.gear;
        approach.update(dt); flight.step(dt);
        if(flight.spec.retract && ((oldGear>.001 && flight.gear<=.001) || (oldGear<.999 && flight.gear>=.999)))sound.hit('lock');
        if (!flight.onGround && !flight.crashed) flight.pos.y -= ((flight.pos.x * flight.vel.x + flight.pos.z * flight.vel.z) / 6371000) * dt;       // the Earth curving away under a level path
        if (flight.pos.x * flight.pos.x + flight.pos.z * flight.pos.z > REBASE * REBASE) rebase();
        mini.track(flight, dt);
        jet.root.position.copy(flight.pos); jet.root.quaternion.copy(flight.quat); jet.root.position.y -= flight.hang;
        jet.pose(dt, { flight, roll: input.roll, pitch: input.pitch, yaw: input.yaw, throttle: input.throttle, parked: 0, look: clamp(flight.bank * 0.9, -0.8, 0.8), sweep: flight.sweep, flap: flight.flap,
          wheel: flight.onGround || wasOn ? Math.hypot(flight.pos.x - x0, flight.pos.z - z0) : 0 });
        jet.light(renderer, ATMO, flight);
        jet.uHeat.value = heatOf(flight.spool);
        if(flight.plant)instruments();
        events(now);
        fxStep(dt, { plant:flight.plant, spool: flight.spool, g: flight.n, speed: flight.V, onGround: flight.onGround, brake: flight.systems?.brake ?? Math.max(input.brake,+(flight.plant?.sw.brake||false)), pitch: flight.pitch, floor: flight.pos.y - flight.agl });
        if (flight.buffet > 0.12) input.buzz(Math.min(0.2 + flight.buffet * 0.6, 0.8), 70);
        rig.update(dt);
        roofs.update(flight.pos, flight.vel, now); bump.update(flight, now);
        const d = camera.position.distanceTo(flight.pos);
        sound.update({ spool: (0.3 + 0.7 * flight.spool)*(flight.systems?.core ?? (flight.plant?.active ? 1 : 0)), speed: flight.V, where: rig.mode, dist: d, closing: rig.mode === 'flyby' ? (rig._d0 - d) / Math.max(dt, 1e-3) : 0, buffet: flight.buffet, ground: flight.onGround,
          aft:rig.mode==='cockpit' ? -.79 : v1.copy(camera.position).sub(flight.pos).normalize().dot(v2.set(0,0,1).applyQuaternion(jet.root.quaternion)),
          rpm:flight.spec.blackbird?Math.max(...flight.plant.engines.map(e=>e.rpm)):0,
          moving:flight.gear>.001 && flight.gear<.999 ? 1 : 0, jets:flight.spec.eight?flight.plant.engines:null });
        rig._d0 = d;
        sound.music(0.3, 0.5);
        whereNow(now);
      }
      falling(paused ? 0 : dt, rig.mode === 'cockpit' ? 1.5 : 0.7);
      drawWorld(rig.near, exposure * (1 + ((rig.gain || 1) - 1) * (1 - ATMO.night))); hud(now);
    }
    frames++;
    if (now - fpsAt > 1000) { fps = (frames * 1000) / (now - fpsAt); frames = 0; fpsAt = now; if (fpsOn) fpsEl.textContent = Math.round(fps); }
  }
  let shown = 0;
  const pace = new Pace(tierName === 'phone' && !Q.has('nopace'));
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (inspection.open) { last = now; return; }
    const flying = mode === 'fly' || mode === 'arrive';
    if (!pace.due(now, flying && paused ? 50 : (flying ? gov.half : pace.slow) ? 33.4 : 16.7)) return;
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (shown === 1 && late?.holds(change ? '' : mode, plane)) { input.update(dt); return; }          // (a controller can start the flight from the still picture too)
    const t0 = performance.now();
    step(dt, now); rest?.look(mode === 'title' && onStage() ? 'hall' : mode === 'fly' && !onStage() ? 'world' : '', plane, now);
    if (shown < 2 && ++shown === 2) { document.body.classList.add('live'); BOOT.live = performance.now(); }
    late?.look(mode, plane, !!BOOT.live);
    if (!flying) pace.watch(dt, performance.now() - t0);
    if ((mode === 'fly' && !paused) || mode === 'arrive') { gov.frame(dt, performance.now() - t0, gpuDone, mode === 'arrive' || now - flightAt < 4000); if (gov.exhausted) tooMuch(); }
  }
  // The lens renders into a linear HDR target. Building an additional set
  // of direct-to-screen programs here can double the first visit's wait.
  renderer.getDrawingBufferSize(size);
  const titlePasses = [prepareRoom(optics ? optics.rt : null)];
  await Promise.race([Promise.all(titlePasses), new Promise(r => setTimeout(r, 12000))]);
  // The first frame can now be drawn. The globe and exhaust are prepared
  // behind the title, and the first cloud pass stays behind the arrival fade.
  startBtn.disabled = $('start2').disabled = $('inspectPu').disabled = $('srCruise').disabled = false;
  startBtn.classList.add('ready'); chips();
  BOOT.done = true; load(1);
  restingNote();
  last = fpsAt = performance.now();
  raf = requestAnimationFrame(frame);
  // Let the title draw before building any optional views. Separate tasks
  // leave room to click Inspect, change aircraft or skip the film.
  requestAnimationFrame(() => {
    startedDone(); optics?.lens.warm();
    const target=Q.get('inspect');
    if (BOOT.studio?.launch) {
      if(plane!=='sr71')setPlane('sr71');
      toGlobe(true);
    } else if(!BOOT.studio&&mode==='title'&&['cutaway','cockpit','engine','exterior'].includes(target))openInspection(false,target);
    const idle = window.requestIdleCallback ? cb => requestIdleCallback(cb,{timeout:1600}) : cb => setTimeout(cb,50);
    idle(() => {
      if (inspection.open || mode!=='title') return;
      globe.prepare(); picker.ready();
      hear();
      idle(() => { if (mode==='title' && !inspection.open) fx.warm(camera); });
    });
  });

  /* ---------------------------------------------------------------- console / test handle */
  window.__fly = {
    THREE, renderer, scene, camera, land, trees, hangar, optics, globe, picker, film, arrival, flight, deck, rig, fx, input, sound, pace, terrain, city, maps, airports, roofs, bump, ahead, shadows, gov, tier, tierName, GFX, NET, SRC, ATMO, get FILM(){return film.marks}, world, weather, clouds, precip, mini, stats, PLANES,
    get jet() { return jet; }, get mode() { return mode; }, get fps() { return fps; }, get plane() { return plane; }, get dive() { return dive; }, get stage() { return STAGE; }, get stageLod() { return stageLod; }, get here() { return here; },
    setPlane, goTo, openGlobe, toGlobe, startFilm, setHour, aloft, rebase, setPaused,
    TITLE,
    // Set the title camera directly for the two boot posters.
    titleAt(t = 0) {
      cancelAnimationFrame(raf); if(mode!=='title')return;
      clock=t; firstTitleFrame=true; step(0,performance.now());
    },
    // put the aircraft anywhere near the origin: latitude, longitude, metres above sea level, heading
    goto({ lat, lon, alt = 1500, heading = 0, pitch = 0, bank = 0, speed = 100, look = [0, 0], view = 'chase' }) {
      const w = geoToWorld(lat, lon, alt);
      flight.place({ x: w.x, y: w.y, z: w.z, heading, pitch, roll: bank, speed, throttle: 0.7 });
      input.throttle = 0.7; if (rig.mode !== view) rig.set(view);
      rig.snap(); rig.look.yaw = look[0] * D2R; rig.look.pitch = look[1] * D2R; roofs.map = null; roofs.at = -1e9;
      jet.root.position.copy(flight.pos); jet.root.quaternion.copy(flight.quat);
      return true;
    },
    // draw one moment of the film
    filmAt(t) { cancelAnimationFrame(raf); $('title').style.display = 'none'; hangar.camera.clearViewOffset(); toStage(); mode = 'film'; film.playing = false; if (!film.S.lengthSq()) film.frame(); film.t = t; const s = film.at(t, 0); captionFilm(s); setBars(s.bars); present(s); return { shot: s.shot, stage: s.stage, exposure: +s.exposure.toFixed(2) }; },
    // look at something in the hangar from anywhere (for checking the set and its equipment close up)
    stageAt(pos, look, fov = 30, lamps = 4) { cancelAnimationFrame(raf); $('title').style.display = 'none'; const c = hangar.camera; c.clearViewOffset(); toStage(); c.position.set(pos[0], pos[1], pos[2]); c.up.set(0, 1, 0); c.lookAt(look[0], look[1], look[2]); c.userData.focus=c.position.distanceTo(v1.set(...look)); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); hangar.setLamps(lamps); drawStage(hangar.exposure); return true; },
    run(n = 1, dt = 1 / 60) { cancelAnimationFrame(raf); for (let i = 0; i < n; i++) step(dt, performance.now()); return { mode, V: flight.V, agl: flight.agl, crashed: flight.crashed }; },
    resume() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); },
    async settle(maxMs = 30000, quiet = 1500) {
      const t0 = performance.now(); let calm = t0, idle = 0;
      while (performance.now() - t0 < maxMs && idle < quiet) {
        if (terrain.stats.loading > 0 || city.loading || maps.busy || maps.queue.length) calm = performance.now();
        idle = performance.now() - calm;
        for (let k = 0; k < 6; k++) await hop(); await new Promise((r) => setTimeout(r, 30));
      }
      return { ms: Math.round(performance.now() - t0), done: idle >= quiet, ground: terrain.stats.tiles, masks: terrain.stats.masks, squares: city.stats.tiles, buildings: city.stats.buildings, photo: NET.photo, height: NET.height, map: NET.map, fails: NET.fails };
    },
    async shot(name = 'shot') {
      const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
      return (await fetch(`/__shot/${name}.jpg`, { method: 'POST', body: blob })).json();
    },
  };
}

boot().catch((e) => {
  console.error(e);
  const f = document.getElementById('fail');
  f.style.display = 'flex'; f.textContent = 'Could not start: ' + (e.message || e) + '. ';
  if (window.__boot) window.__boot.failed = true;
  const b = document.createElement('button'); b.textContent = 'Load again'; b.className = 'again'; b.onclick = window.__boot?.again || (() => location.reload()); f.appendChild(b);
});
