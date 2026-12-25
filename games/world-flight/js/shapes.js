// shapes.js — every building of one map tile, made ready for the graphics card. Runs in the map worker
// (maps.worker.js), never on the page.
//
// The map gives an outline for each building and, for some, a height and a wall colour. It does not say what a
// building is. That is worked out here from what else the tile holds:
//
//   a marker inside the outline   church, mosque, school, hospital, hotel, car park, stadium, town hall, shop ...
//   the land it stands on          industrial, retail, commercial, residential, school grounds, airfield, stadium
//   its outline                    size, how long and thin, how round, whether it shares walls with its neighbours
//   its neighbourhood              how much of the ground round it is built on, and how tall what has been measured is
//   the streets                    which of its walls faces one
//
// Each kind then gets its own height where nobody measured one, its own roof, walls and windows, in the way people
// build in that part of the world (regions.js). solid.js makes the body from that, kit.js the small parts on it, and
// facade.js draws them.
//
// Three rules keep neighbouring squares agreeing. A building that lies across an edge is drawn whole by one square:
// the one that can see all of it (a tile reaches `M` units past its edge). One too large for that is cut at the edge, each
// square draws its part, and what it looks like is decided from the cut alone, so both parts come out the same.
// Everything drawn by lot is drawn from the building's place on the Earth, so it is the same on every visit.
import { ih, rnd, area2, inside, clipBox, axes, frameOf, inset, circle, boxRing, clamp, lerp, tidy, swell, fract } from './plan.js?v=wf40';
import { outset } from './ridges.js?v=wf40';
import { Out, skirt, emit, lathe, domeProf, walls, prism, deck, band, cone, spotIn, SURF, ROLE } from './solid.js?v=wf40';
import { region, draw, C, WALLS, ROOFS, COVER, MAT } from './regions.js?v=wf40';
import { trimmings, Bits } from './kit.js?v=wf40';
import { CITIES } from './places.js?v=wf40';
import { marksIn, within as markHas } from './landmarks.js?v=wf40';

const pick = (list, r) => list[Math.min(Math.floor(r * list.length), list.length - 1)];
// the colours the map itself gives for the commonest wall materials, and what each is
const MAPPED = { '#bd8161': 1, '#6a7880': 2, '#d3c2b0': 2, '#b4a995': 2, '#5a81a0': 3, '#b7b1a6': 4, '#d48741': 5, '#dadbdb': 0, '#9d8b75': 0, '#b3b0a9': 0 };
const NAMED = { white: '#f2f2f0', black: '#2a2a2c', grey: '#8e8e8e', gray: '#8e8e8e', red: '#a03a30', brown: '#7a5a44', yellow: '#d8c070', beige: '#d5c8ae', blue: '#4f6f9a', green: '#5a7a58', orange: '#c9803a', silver: '#c0c4c8', pink: '#d8a8a0', tan: '#c8ae8c', maroon: '#6e2a2a', cream: '#ece4cf' };
function mapColour(s) {
  if (!s) return null; s = String(s).toLowerCase().trim(); s = NAMED[s] || s;
  if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  if (!/^#[0-9a-f]{6}$/.test(s)) return null;
  // people tag "orange" for a brick wall: a mapped colour is pulled half way to its own grey, and nothing in the open
  // air is quite black or quite white
  const c = C(s), g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, m = MAPPED[s], q = [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), l = q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11;
  // what a tall building with no more than a colour is clad in: a dark one, or one with some blue or green in it, in glass; a
  // warm or a white one in stone, brick or panels; a plain grey one could be either
  const clad = l < 62 || Math.max(q[1], q[2]) - q[0] > 6 ? 1 : q[0] - q[2] > 13 || l > 178 ? -1 : 0, red = q[0] - q[1] > 26;
  return { clad, red, c: c.map((v) => clamp((g + (v - g) * (m === 1 || m === 5 ? 0.5 : 0.62)) * 0.86, 0.02, 0.66)), m };
}

/* ------------------------------------------------------------------ what the tile says about the ground and what is in the buildings */
// the land a building stands on (the surest first)
const LAND = { stadium: 1, hospital: 2, school: 3, college: 3, university: 3, kindergarten: 3, military: 5, railway: 6, bus_station: 6, garages: 8, industrial: 9, retail: 10, commercial: 11, residential: 12 };
const SHOPS = new Set(['restaurant', 'fast_food', 'cafe', 'bar', 'beer', 'shop', 'grocery', 'bakery', 'clothing_store', 'hairdresser', 'alcohol_shop', 'ice_cream', 'butcher', 'pharmacy', 'laundry', 'car', 'bicycle', 'music', 'post', 'dentist', 'doctors', 'veterinary', 'pub', 'beauty', 'convenience', 'books', 'furniture', 'hardware', 'jewelry', 'shoes', 'optician', 'florist', 'gift', 'toys', 'electronics', 'mobile_phone', 'supermarket', 'nightclub', 'biergarten', 'food_court']);
// a marker's class and subclass -> what a building holding it is (1 church, 2 mosque, 3 other place of worship,
// 4 hospital, 5 school, 6 stadium, 7 hotel, 8 car park, 9 public building, 10 castle, 11 station, 12 large shop,
// 13 filling station, 14 cinema or theatre, 15 sports hall; 20 it has shops in it, 21 offices, 22 rooms to live in)
function markerKind(c, s) {
  if (c === 'place_of_worship') return s === 'muslim' ? 2 : !s || s === 'christian' || s === 'place_of_worship' ? 1 : 3;
  if (c === 'hospital') return s === 'hospital' ? 4 : 20;
  if (c === 'school' || c === 'college') return s === 'dormitory' ? 22 : 5;
  if (c === 'stadium') return 6;
  if (c === 'lodging') return s === 'hotel' || s === 'motel' || s === 'hostel' || s === 'resort' ? 7 : 0;
  if (c === 'parking') return 8;
  if (c === 'town_hall' || c === 'museum' || c === 'library' || c === 'police' || c === 'fire_station' || c === 'courthouse') return 9;
  if (c === 'castle') return 10;
  if (c === 'railway') return s === 'station' || s === 'halt' ? 11 : 0;
  if (s === 'supermarket' || s === 'mall' || s === 'department_store' || s === 'wholesale' || s === 'doityourself') return 12;
  if (c === 'fuel') return 13;
  if (c === 'cinema' || c === 'theatre') return 14;
  if (c === 'sports_centre') return 15;
  if (c === 'post') return s === 'post_office' ? 20 : 0;
  if (c === 'office' || c === 'bank') return 21;
  return SHOPS.has(c) || SHOPS.has(s) ? 20 : 0;
}

export const KIND = { GEN: 0, HOUSE: 1, TERRACE: 2, SHED: 3, FLATS: 4, FLATS_TOWER: 5, OFFICE: 6, TOWER: 7, SHOP: 8, BIGBOX: 9, WAREHOUSE: 10, FACTORY: 11, TANK: 12, CARPARK: 13, CHURCH: 14, MOSQUE: 15, TEMPLE: 16, SCHOOL: 17, HOSPITAL: 18, HOTEL: 19, CIVIC: 20, STADIUM: 21, HANGAR: 22, TERMINAL: 23, BARN: 24, CASTLE: 25, CANOPY: 26, HALL: 27 };
const K = KIND;

function classify(it) {
  const hh = it.mapped ? Math.max(it.h, it.top || 0) - (it.top ? 0 : it.base) : 0, a = Math.max(it.a, it.wa || 0), F = it.F, lu = it.lu, r1 = rnd(it.seed, 1), has = (c) => (it.pm >> c) & 1;
  if (it.cut) {
    // cut by the tile's edge: only what both parts know
    if (it.base > 0.5 && !it.top) return hh >= 40 ? K.TOWER : K.OFFICE;
    if (hh >= 45) return lu === 12 || r1 < 0.1 ? K.FLATS_TOWER : K.TOWER;
    if (hh >= 13.5) return lu === 12 ? K.FLATS : lu === 9 ? K.FACTORY : K.OFFICE;
    return lu === 9 || lu === 6 ? K.WAREHOUSE : lu === 10 ? K.BIGBOX : lu === 3 ? K.SCHOOL : lu === 2 ? K.HOSPITAL : lu === 12 ? K.FLATS : K.GEN;
  }
  if (it.base > 0.5 && !it.top) return hh >= 40 ? K.TOWER : K.OFFICE;      // something that starts above the ground
  // the markers inside it. One inside a very large building says less about the whole of it: a hospital has a chapel,
  // an office block a car park under it.
  if (has(4) && a > 300) return K.HOSPITAL; if (has(6) && a > 2000) return K.STADIUM;
  if ((has(1) || has(2) || has(3)) && a > 30 && a < 7000 && !(has(5) && a > 2500) && !(lu === 2 && a > 1500)) { if (has(2) && a > 50) return K.MOSQUE; if (has(1) && a > 50) return K.CHURCH; if (has(3)) return K.TEMPLE; }
  if (has(9) && a > 8000) return K.CIVIC;                       // (a great museum has a school of its own in it)
  if (has(5) && a > 120) return K.SCHOOL; if (has(7) && a > 150) return K.HOTEL;
  if (has(8) && a > 500 && !it.shop && !it.off && !has(12)) return K.CARPARK; if ((has(9) || has(14)) && a > 100) return K.CIVIC;
  if (has(10)) return K.CASTLE; if (has(11) && a > 150) return K.TERMINAL;
  if (has(12)) { if (hh >= 14) { it.shop = true; return hh >= 45 ? K.TOWER : K.OFFICE; } return a > 1200 ? K.BIGBOX : K.SHOP; }      // (a department store many floors high is not a shed with a stripe)
  if (has(13) && a < 900 && hh < 9) return K.CANOPY; if (has(15) && a > 400) return K.HALL;
  if (it.air && a > 200) return a > 5000 && (F.fill < 0.8 || it.n > 8) ? K.TERMINAL : K.HANGAR;
  const slim = hh > 30 && hh > 2.2 * Math.sqrt(a);
  if (it.n >= 8 && it.compact > 0.9 && !slim && a < 8000 && (lu === 9 || a >= 28) && lu !== 1) return K.TANK;
  if (lu === 1 && a > 2500) return K.STADIUM; if (lu === 2 && a > 350) return K.HOSPITAL; if (lu === 3 && a > 150) return K.SCHOOL;
  if (hh >= 45) return lu !== 11 && !it.off && (lu === 12 || it.live || (!it.whole && F.W < 24 && F.L / F.W > 1.8 && r1 < 0.6) || r1 < 0.1) ? K.FLATS_TOWER : K.TOWER;
  if (hh >= 13.5) {
    if (lu === 9) return K.FACTORY; if (lu === 12 || it.live) return K.FLATS; if (lu === 10 || lu === 11 || it.off) return K.OFFICE;
    return ((F.W < 19 || it.party > 0.15) && r1 < 0.75) || r1 < 0.3 ? K.FLATS : K.OFFICE;
  }
  // (a narrow plot with two floors or more on it is a thin house, not a shed)
  if ((a < 30 || lu === 8) && hh < 5.6) return K.SHED;
  if (lu === 9) return a > 250 ? (a > 5000 && r1 < 0.3 ? K.FACTORY : K.WAREHOUSE) : a < 90 && hh < 6.5 ? K.SHED : K.GEN;
  if (lu === 10) return a > 1800 ? K.BIGBOX : K.SHOP;
  if (lu === 6 && a > 300) return K.WAREHOUSE;
  if (lu === 5) return a > 600 ? K.HALL : K.GEN;
  const dense = it.dens > 0.42, urban = it.dens > 0.24;
  if (a < 420) {
    if (lu === 11 && a > 150) return it.shop || r1 < 0.6 ? K.SHOP : K.OFFICE;
    if (dense && a > (it.made ? 28 : 60) && lu !== 9) return K.FLATS;              // the middle of a town: as tall as its neighbours
    if (it.party > 0.12 && urban) return K.TERRACE;
    if (it.shop && urban && lu !== 12) return K.SHOP;
    if (it.rural && a > 230 && F.L / F.W > 1.6) return K.BARN;
    return a < 45 && hh < 5.6 ? K.SHED : K.HOUSE;
  }
  if (a < 2500) {
    if (lu === 12) return K.FLATS; if (lu === 11) return K.OFFICE;
    if (dense) return K.FLATS; if (it.shop) return K.SHOP;
    if (it.rural && F.fill > 0.7) return K.BARN;
    if (F.L / F.W > 2.4 && F.W < 24) return r1 < 0.5 ? K.FLATS : K.SHOP;       // long and thin: flats, or a row of shops
    return a > 1200 && F.fill > 0.78 && !urban ? (r1 < 0.5 ? K.WAREHOUSE : K.BIGBOX) : K.GEN;
  }
  if (lu === 12) return K.FLATS; if (lu === 11) return K.OFFICE;
  if (F.fill > 0.72 && !dense) return it.shop || r1 < 0.45 ? K.BIGBOX : K.WAREHOUSE;
  return K.GEN;
}

/* ------------------------------------------------------------------ what each kind looks like */
export const WIN = { NONE: 0, PUNCHED: 1, RIBBON: 2, CURTAIN: 3, DECKS: 4, HOUSE: 5, TALL: 6, HIGH: 7, DOORS: 8, STRIPS: 9 };       // (doors: tall French windows on to a balcony or a rail; strips: piers from the ground to the top with dark panels between the windows of each floor and the next)
export const GND = { NONE: 0, SHOP: 1, LOBBY: 2, DOCKS: 3, DOOR: 4, BAND: 5, GARAGE: 6 };
export const PANE = { PLAIN: 0, TWO: 1, SASH: 2, GRID: 3, SLIDE: 4, TRANSOM: 5 };                                           // how the bars of a window run
export const FLAG = { SHUT: 1, BANDS: 2, PIERS: 4, RAIL: 8, ARCH: 16, BASE: 32, COPE: 64, SURR: 128 };                     // shutters, a course at each floor, piers between bays, a rail across the window, arched heads, a heavy ground floor, a coping, a painted surround
const BARREL = [[-1, 0], [-0.88, 0.32], [-0.68, 0.59], [-0.42, 0.83], [-0.15, 0.98], [0.15, 0.98], [0.42, 0.83], [0.68, 0.59], [0.88, 0.32], [1, 0]], MONO = [[-1, 0], [1, 1]];
const spans = (k) => { const p = []; for (let i = 0; i <= 2 * k; i++) p.push([-1 + i / k, i & 1]); return p; };                  // k ridges side by side
const teeth = (k) => { const p = [[-1, 0]]; for (let i = 0; i < k; i++) { const a = -1 + (2 * i) / k, b = -1 + (2 * (i + 1)) / k; p.push([a + (b - a) * 0.14, 1], [b, 0]); } return p; };      // a sawtooth: a steep glazed face, a long slope
const SEATS = ['#6f7780', '#5a6a80', '#75706a', '#6a6f64', '#7c6258', '#59605f'].map(C), DOME = ['#5f8f86', '#8a9a90', '#cfcac0', '#a9a79c', '#6f8794', '#c9b27a'].map(C), DOMES = { levant: ['#7d858a', '#8b9297', '#74807f', '#9a9c98'].map(C), desert: ['#b8a88a', '#c9bda2', '#a89a80', '#d2cbb9', '#6f8a78'].map(C), india: ['#d8d4c8', '#cfc4b0', '#6f9480', '#b9a890'].map(C), seasia: ['#6f9480', '#c2a45c', '#7d9aa6', '#cfcac0'].map(C) }, DOORC = ['#4a2f26', '#2c3a44', '#5b5f5c', '#3c4a3e', '#6d5a48', '#7a7a76', '#38302c', '#64322c'].map(C);
const AWN = ['#7a3a34', '#3e5a4c', '#39506a', '#8a7f6c', '#54504a', '#a08a5c'].map(C), PANEL = ['#3b3d3f', '#4a4339', '#5c5f60', '#2f3436', '#6a675f', '#3d4a4c'].map(C), DARKF = C('#3a3b3c'), WHITEF = C('#d8d6cf'), GREYF = C('#8f918f');

// Everything about one building that is not its outline: how tall, what roof, what walls. Draws come from the
// building's own number, so it is the same every time it is built; half of them are shared with the houses round it,
// because a street is mostly built by the same hands in the same years.
function dress(it, R) {
  const k = it.kind, s = it.seed, r = (i) => rnd(s, i), cut = it.cut, F = it.F, own = (i, p = 0.5) => (r(i + 200) < p ? ih(it.hood, i * 31 + 7) : r(i));
  const a = cut ? 1800 : it.a, W = cut ? 30 : F.W, L = cut ? 60 : F.L, dens = cut ? 0.3 : it.dens, holes = it.Hs.length > 0;
  const hh = it.mapped ? Math.max(it.h - it.base, 2.2) : 0, H = (guess) => (it.mapped ? hh : guess), hAll = it.top ? Math.max(it.top, hh) : hh, tallest = !it.top || it.h >= it.top - 0.5;
  const core = cut ? 0.3 : clamp(clamp(dens * 1.8, 0, 1) * 0.5 + clamp(it.tallNear / 70, 0, 1) * 0.3 + it.pull * 0.4, 0, 1);
  const range = (ab, t) => ab[0] + Math.floor(clamp(t, 0, 0.999) * (ab[1] - ab[0] + 1));
  const d = { wall: 3, fl: 3.2, win: WIN.PUNCHED, gnd: GND.NONE, frame: PANE.PLAIN, mat: MAT.STUCCO, col: null, roof: null, cover: COVER.GRAVEL, photo: 0, form: 'flat', rise: 0, F, lit: 0.12, warm: 0.3, bay: lerp(2.4, 3.4, r(22)), trim: null, accent: pick(DOORC, own(24, 0.3)), flags: 0,
    ww: 0.42, wh: 0.5, sill: 0.28, age: clamp(0.25 + 0.5 * r(26) + 0.25 * ih(it.hood, 5), 0, 1), canyon: 0, eave: R.eave, gable: 0.5, pitch: 25, riseMax: 7, flatCover: COVER.GRAVEL, deckC: null, par: 0, plant: 0, bal: 0, chim: 0, dorm: 0, ac: 0, tank: 0, sun: 0, dish: 0, awn: 0, cornice: 0, raw: 0, shaft: 0, porch: 0, crown: 0, crownD: 0, mast: 0, tiers: null, steeple: -1, dome: false, stack: 0, top: 0, one: false };
  const wallsOf = (list, i = 4) => { let q = draw(list, own(i, 0.6)); if (q[0] === MAT.WOOD && hh > 8) q = list[0];        // (nobody built five floors of boards)
    d.mat = q[0]; d.col = pick(q[1], own(i + 1, 0.25)); };
  const deckOf = () => { const q = draw(R.deck, own(21, 0.6)); d.cover = d.flatCover = q[0]; d.roof = pick(q[1], own(23, 0.2)); d.deckC = d.roof; };
  const pitchOf = (list = R.cover) => { const q = draw(list, own(6, 0.72)); d.cover = q[0]; d.roof = pick(q[1], own(8, 0.55)); };
  const flatTop = (par, plant) => { d.form = 'flat'; d.par = cut ? 0 : par; d.plant = cut ? 0 : plant; d.flags |= FLAG.COPE; };
  const ridge = (deg, gable, max = 7) => { d.form = 'ridge'; d.pitch = deg; d.gable = gable; d.riseMax = max; d.eave = R.eave * lerp(0.7, 1.2, own(27)); };
  const underRoof = (guess, lowest = 2.3) => (it.mapped ? Math.max(lowest, Math.min(hh, hh - clamp(Math.tan((d.pitch * Math.PI) / 180) * W * 0.5, 0, d.riseMax) * 0.75)) : guess);       // the map's height is to the ridge
  // the usual storeys of a building nobody measured, here: from its neighbours if they were, else from the place
  const storeys = (lo, hi, i = 2) => {
    if (it.nearN > 2 && r(i + 40) < 0.8) return clamp(Math.round((it.nearH * lerp(0.75, 1.2, r(i))) / 3.2), 1, 60);
    const t = 0.42 * swell(it.gx, it.gy, 520, 3) + 0.2 * swell(it.gx, it.gy, 2600, 4) + 0.2 * r(i) + 0.55 * it.pull - 0.06 + clamp(dens - 0.3, -0.1, 0.2) * 0.5;
    let n = lo + Math.floor(clamp(t, 0, 1.3) * (hi - lo + 1));
    // here and there, in the middle of a big city, one much taller
    if (it.pull > 0.25 && a > 260 && W > 11 && r(i + 41) < (0.05 + 0.12 * it.pull) * (1 - (R.old || 0))) return Math.round(n * lerp(1.7, 3.2, r(i + 42)));
    // (nobody builds high on a small plot, except where land is dearest)
    return Math.min(n, Math.max(lo, Math.round((R.slim ? 3.5 : 1.6) + Math.sqrt(a) * lerp(0.2, 0.34, r(i + 43)))));
  };
  const bricks = R.house.concat(R.town).some((q) => q[0] === MAT.BRICK);                                                       // (a tall building is of brick only where the others are)
  const tallBrick = R.town.find((q) => q[0] === MAT.BRICK)?.[1] || WALLS.brickUS;
  // (in an old town a hotel or an office is no taller than the houses by more than a floor or two)
  const among = (nf) => (R.old >= 0.5 && !(it.tallNear > 60) ? Math.min(nf, Math.max(3, it.nearN > 0.5 ? Math.round((it.nearH * 1.35) / 3.2) : R.urban[1])) : nf);
  d.trim = pick(R.trim, own(25)); deckOf(); d.frame = R.panes;
  // (the very tall are mostly of the last thirty years, and paler and bluer for it; the map does not give the year)
  const glassFront = () => { d.win = WIN.CURTAIN; d.mat = MAT.GLASS; d.col = pick(r(7) < clamp((hAll - 60) / 160, 0.25, 0.92) ? WALLS.glass : WALLS.glassOld, r(8)); d.bay = lerp(1.35, 1.7, r(22)); d.trim = r(28) < 0.42 ? GREYF : DARKF; d.flags &= FLAG.COPE; };
  const glassy = (h) => clamp(R.glass + (h > 160 ? 0.16 : 0) + (h > 240 ? 0.14 : 0) - (h < 80 ? 0.12 : 0), 0.08, 0.94);
  // piers and panels, for one that is not of glass
  const pierFront = () => { d.win = WIN.STRIPS; d.bay = lerp(1.7, 2.8, r(22)); d.ww = lerp(0.46, 0.62, r(33)); d.wh = lerp(0.5, 0.62, r(34)); d.sill = 0.2; d.accent = pick(PANEL, r(24)); d.flags = FLAG.COPE; };
  switch (k) {
    case K.HOUSE: case K.TERRACE: {
      const row = k === K.TERRACE, st = it.mapped ? 0 : row ? (dens > 0.4 ? range(R.urban, 0.3 * r(2) + 0.5 * swell(it.gx, it.gy, 900, 5)) : R.two > 0.35 ? 2 : 1) : a < 70 && R.flat < 0.5 ? 1 : own(2, 0.35) < R.two ? 2 : 1;
      d.win = WIN.HOUSE; d.fl = 2.8; d.bay = lerp(2.7, 3.5, own(3)); d.lit = 0.34; d.warm = 0.9; d.ww = lerp(0.36, 0.5, own(33)); d.wh = lerp(0.42, 0.5, own(34)); d.sill = 0.3;
      wallsOf(R.house); if (d.mat === MAT.BRICK || d.mat === MAT.STONE) d.flags |= FLAG.SURR;
      d.gnd = !cut && !row && a > 95 && r(35) < R.garage ? GND.GARAGE : GND.DOOR;
      if (own(36, 0.4) < R.shut) d.flags |= FLAG.SHUT;
      if (own(7, 0.75) < (row ? R.rowFlat ?? R.flat : R.flat) || cut) {
        flatTop(R.flat > 0.4 ? (r(9) < 0.6 ? 0.9 : 0.25) : 0.3, 0); d.tank = R.tank * (r(37) < 0.5 ? 1 : 0); d.sun = r(38) < R.sun ? 1 : 0; d.raw = r(39) < R.raw ? 1 : 0; d.shaft = r(45) < 0.35 * R.flat ? 1 : 0; d.bal = r(46) < R.bal * 0.5 ? 1 : 0;
        d.wall = H((it.mapped ? 1 : storeys(1, R.two > 0.5 ? 3 : 2)) * 2.9 + 0.25);
      } else {
        pitchOf(); ridge(lerp(R.pitch[0], R.pitch[1], own(8, 0.6)), row ? 0.5 : own(9, 0.55) < R.hip ? 0 : r(10) < 0.75 ? 1 : 0.5);
        d.chim = r(12) < R.chim ? 1 : 0; d.dorm = r(13) < R.dorm && W > 7 ? 1 : 0; d.sun = r(38) < 0.07 ? 2 : 0; d.porch = !row && r(47) < 0.4 ? 1 : 0;
        d.wall = underRoof(st * 2.75 + 0.35, 2.4);
      }
      d.dish = r(48) < R.dish ? 1 : 0; d.ac = r(49) < R.ac * 0.7 ? 1 : 0; d.cornice = R.flat > 0.4 ? 1 : 0;
      break;
    }
    case K.SHED:
      d.win = WIN.NONE; d.lit = 0; d.eave = 0.18; if (R.house[0][0] === MAT.SIDING || r(3) < 0.4) { d.mat = MAT.SIDING; d.col = pick(R.house[0][0] === MAT.SIDING ? R.house[0][1] : WALLS.barn, r(5)); } else if (r(3) < 0.75) wallsOf(R.house); else { d.mat = MAT.METAL; d.col = pick(WALLS.metal, r(5)); }
      if (!cut && it.n <= 6 && r(7) > R.flat) { pitchOf(r(9) < 0.3 ? [[COVER.IRON, ROOFS.iron, 1]] : R.cover); ridge(16, 1, 1.4); d.eave = 0.18; }
      d.wall = H(2.3 + r(2) * 0.8);
      break;
    case K.FLATS: {
      const nf = it.mapped ? 0 : dens > 0.42 || it.pull > 0.3 ? storeys(R.urban[0], R.urban[1]) : dens > 0.25 ? storeys(2, 5) : storeys(2, 4);
      const old = dens > 0.36 && a < 1400 && own(3, 0.7) < 0.72;
      d.fl = lerp(2.9, 3.3, own(29)); wallsOf(R.town); d.lit = 0.33; d.warm = 0.82; d.gnd = it.shop || (dens > 0.42 && own(14, 0.6) < 0.55) ? GND.SHOP : old ? GND.DOOR : GND.LOBBY;
      if (old) {            // a town block in the street line: tall windows in regular bays
        d.bay = lerp(2.3, 3.0, own(5)); d.win = own(15, 0.6) < R.mans * 0.9 ? WIN.DOORS : WIN.PUNCHED; d.ww = lerp(0.38, 0.46, own(33)); d.wh = d.win === WIN.DOORS ? 0.72 : lerp(0.54, 0.62, own(34)); d.sill = d.win === WIN.DOORS ? 0.08 : 0.24;
        if (own(16, 0.6) < 0.6) d.flags |= FLAG.BANDS; if (own(17, 0.5) < 0.6 || d.win === WIN.DOORS) d.flags |= FLAG.SURR; if (d.win === WIN.DOORS) d.flags |= FLAG.RAIL; if (own(36, 0.5) < R.shut) d.flags |= FLAG.SHUT; if (own(18, 0.6) < 0.4) d.flags |= FLAG.BASE;
        d.cornice = 1; d.bal = r(19) < R.bal * 0.6 ? 1 : 0;
      } else {
        d.bay = lerp(3.0, 4.0, own(5)); d.win = own(15, 0.5) < 0.2 ? WIN.RIBBON : WIN.PUNCHED; d.ww = lerp(0.46, 0.62, own(33)); d.wh = lerp(0.44, 0.52, own(34)); d.sill = 0.3; d.frame = PANE.SLIDE; if (own(16) < 0.35) d.flags |= FLAG.BANDS;
        d.bal = own(19, 0.6) < R.bal ? 2 : 0;
      }
      const pitchedTop = !cut && !holes && W > 6 && W < 26 && (R.flat < 0.5 ? own(10, 0.7) > 0.35 + R.flat : own(10) < 0.12);
      if (!cut && dens > 0.3 && own(9, 0.75) < R.mans && W > 7) { d.form = 'inset'; d.ins = lerp(1.3, 2.0, own(11)); d.rise = lerp(2.4, 3.4, own(12)); pitchOf(R.attic); d.deckC = pick(ROOFS.zinc, r(13)); d.flatCover = COVER.SEAM; d.dorm = 2; d.chim = r(14) < R.chim ? 3 : 0; d.wall = Math.max(4, H(nf * d.fl + 0.8) - (it.mapped ? d.rise : 0)); }
      else if (pitchedTop) { pitchOf(); ridge(lerp(R.pitch[0], R.pitch[1], own(8, 0.6)) * 0.92, 0.5, 6); d.eave *= 0.8; d.chim = r(12) < R.chim ? 2 : 0; d.dorm = r(13) < R.dorm ? 1 : 0; d.wall = underRoof(nf * d.fl + 0.6, 5); }
      else { flatTop(lerp(0.4, 1.0, own(30)), a > 500 ? 2 : 1); d.shaft = 1; d.wall = H(nf * d.fl + 0.8); d.raw = r(39) < R.raw * 0.5 ? 1 : 0; d.sun = r(38) < R.sun ? 1 : 0; }
      d.ac = r(49) < R.ac ? 1 : 0; d.tank = d.form === 'flat' ? R.tank * (r(37) < 0.7 ? 1 : 0) : 0; d.dish = r(48) < R.dish ? 2 : 0;
      break;
    }
    case K.FLATS_TOWER:
      d.fl = 3.05; d.win = own(15, 0.4) < 0.72 ? WIN.PUNCHED : WIN.RIBBON; if (r(3) < glassy(hh) * 0.45 && hh > 55) glassFront(); d.gnd = GND.LOBBY; if (d.mat !== MAT.GLASS) { const br = bricks ? 0.45 : 0.04; d.mat = r(4) < br ? MAT.BRICK : r(4) < br + (1 - br) * 0.6 ? MAT.CONCRETE : MAT.STUCCO; d.col = pick(d.mat === MAT.BRICK ? tallBrick : d.mat === MAT.CONCRETE ? WALLS.panel : WALLS.render, own(5, 0.6)); d.bay = lerp(3.2, 4.2, own(6)); } d.frame = PANE.SLIDE; d.ww = lerp(0.46, 0.64, own(33)); d.wh = 0.5; d.sill = 0.28;
      d.lit = 0.36; d.warm = 0.75; flatTop(1.0, 2); d.shaft = 1; d.bal = own(19, 0.6) < Math.max(R.bal, 0.5) ? 2 : 0; if (own(16) < 0.4 && d.mat !== MAT.GLASS) d.flags |= FLAG.BANDS; if (!cut && tallest && r(7) < 0.6) { d.crown = 2.6 + r(8) * 2.5; d.crownD = clamp(W * 0.22, 2.5, 8); }
      d.wall = H(60); d.ac = r(49) < R.ac * 0.8 ? 1 : 0;
      break;
    case K.OFFICE: {
      const nf = it.mapped ? 0 : among(Math.max(1, Math.round(core * 7 * (0.5 + r(2))))), q = own(9, 0.6) < R.old && hAll < 34 ? r(3) * 0.44 : r(3) + clamp((hAll - 20) / 80, 0, 0.25);
      d.fl = lerp(3.5, 4.0, r(29)); d.lit = r(4) > 0.85 ? 0.5 : lerp(0.06, 0.26, r(5)); d.warm = 0.25;
      if (q < 0.42) { wallsOf(R.town, 6); d.win = WIN.PUNCHED; d.ww = lerp(0.44, 0.6, own(33)); d.wh = lerp(0.48, 0.6, r(34)); d.sill = 0.26; if (r(16) < 0.5) d.flags |= FLAG.PIERS; if (r(17) < 0.3) d.flags |= FLAG.BANDS; if (r(18) < 0.35) d.flags |= FLAG.BASE; }
      else if (q < 0.5) { d.mat = r(7) < 0.5 ? MAT.STONE : MAT.CONCRETE; d.col = pick(d.mat === MAT.STONE ? WALLS.stone : WALLS.panel, r(8)); pierFront(); }
      else if (q < 0.94 - R.glass * 0.45) { d.win = WIN.RIBBON; d.mat = r(7) < (bricks ? 0.75 : 0.97) ? MAT.CONCRETE : MAT.BRICK; d.col = pick(d.mat === MAT.CONCRETE ? WALLS.panel : R.house[0][0] === MAT.BRICK ? R.house[0][1] : WALLS.brickNL, r(8)); d.wh = lerp(0.42, 0.56, r(34)); d.sill = 0.28; d.bay = lerp(1.6, 3.0, r(22)); d.trim = r(28) < 0.5 ? DARKF : GREYF; }
      else glassFront();
      d.gnd = it.shop ? GND.SHOP : H(nf * 3.8) > 7 ? GND.LOBBY : GND.NONE;
      flatTop(lerp(0.6, 1.2, r(30)), 2 + (a > 900 ? 2 : 0) + (a > 2500 ? 3 : 0)); d.shaft = 1; d.wall = H(nf * d.fl + 0.9); d.cornice = q < 0.42 && r(31) < 0.5 ? 1 : 0;
      break;
    }
    case K.TOWER: {
      const g = glassy(hAll), q = r(3) < g ? 0.3 : 0.6 + (0.4 * (r(3) - g)) / (1 - g); d.fl = 3.9; d.gnd = GND.LOBBY; d.lit = r(4) > 0.8 ? 0.5 : lerp(0.08, 0.3, r(5)); d.warm = 0.2;
      if (q < 0.6) glassFront();
      else if (q < 0.70) { d.mat = r(7) < 0.6 ? MAT.STONE : MAT.CONCRETE; d.col = pick(d.mat === MAT.STONE ? WALLS.stone : WALLS.panel, r(6)); pierFront(); }
      else if (q < 0.78) { d.win = WIN.RIBBON; d.mat = MAT.CONCRETE; d.col = pick(WALLS.panel, r(6)); d.bay = lerp(1.6, 3.0, r(22)); d.wh = lerp(0.46, 0.6, r(34)); d.sill = 0.26; d.trim = r(28) < 0.6 ? DARKF : GREYF; }
      else { d.win = WIN.PUNCHED; d.mat = r(7) < (bricks ? 0.55 : 0.95) ? MAT.STONE : MAT.BRICK; d.col = pick(d.mat === MAT.STONE ? WALLS.stone : tallBrick, r(6)); d.bay = lerp(1.8, 2.6, r(22)); d.ww = lerp(0.42, 0.56, r(33)); d.wh = lerp(0.5, 0.64, r(34)); d.sill = 0.2; if (r(16) < 0.75) d.flags |= FLAG.PIERS; d.flags |= FLAG.BASE; }
      flatTop(1.2, 2);
      if (!cut && tallest) { d.crown = 3 + r(8) * 0.05 * hh; d.crownD = clamp(W * 0.17, 2.5, 10); if (hh > 110 && r(9) < 0.3) d.mast = hh * lerp(0.1, 0.22, r(10)); }
      // an older masonry tower steps in as it rises; some glass ones do once
      if (!cut && !it.whole && !holes && W > 22 && hh > 55 && r(11) < (q >= 0.78 ? 0.75 : 0.3)) d.tiers = q >= 0.78 ? [[lerp(0.42, 0.6, r(12)), W * 0.1], [lerp(0.72, 0.86, r(13)), W * 0.2]] : [[lerp(0.6, 0.85, r(12)), W * 0.12]];
      d.wall = H(60);
      break;
    }
    case K.SHOP: {
      const nf = it.mapped ? 0 : dens > 0.42 ? Math.max(2, storeys(R.urban[0], R.urban[1]) - 1) : dens > 0.25 ? 1 + (r(2) < 0.6 ? 1 : 0) : 1;
      d.fl = 3.2; d.gnd = GND.SHOP; d.bay = lerp(2.8, 3.6, own(3)); d.lit = 0.12; d.warm = 0.7; wallsOf(R.town); d.ww = lerp(0.36, 0.5, own(33)); d.wh = 0.54; d.sill = 0.24; if (own(17) < 0.5) d.flags |= FLAG.SURR; if (own(16) < 0.3) d.flags |= FLAG.ARCH;
      d.awn = r(20) < 0.5 ? 1 : 0; d.accent = pick(AWN, r(24)); d.cornice = 1;
      if (!cut && !holes && W < 18 && dens > 0.2 && own(10, 0.6) > 0.5 + R.flat) { pitchOf(); ridge(lerp(R.pitch[0], R.pitch[1], own(8, 0.6)), 0.5); d.eave *= 0.6; d.chim = r(12) < R.chim ? 1 : 0; d.wall = underRoof(nf === 1 ? 4.2 : 4.5 + (nf - 1) * 3.1, 3.4); }
      else { flatTop(lerp(0.5, 1.1, own(30)), a > 350 ? 2 : 1); d.tank = R.tank * (r(37) < 0.4 ? 1 : 0); d.wall = H(nf === 1 ? 4.4 + r(6) * 1.2 : 4.9 + (nf - 1) * 3.2); }
      d.ac = r(49) < R.ac ? 1 : 0;
      break;
    }
    case K.BIGBOX:
      d.win = WIN.NONE; d.gnd = GND.BAND; d.mat = r(4) < 0.6 ? MAT.CONCRETE : MAT.STUCCO; d.col = pick(WALLS.render.concat(WALLS.panel), r(3)); d.bay = 6; d.lit = 0; d.one = true; d.accent = pick(AWN, r(24));
      flatTop(1.0, Math.min(4 + Math.floor(a / 500), 22)); d.photo = 0.5; d.cover = d.flatCover = COVER.MEMBRANE; d.roof = pick(ROOFS.membrane, r(23));
      d.wall = H(6.5 + Math.min(4, Math.sqrt(a) * 0.035) + r(4));
      break;
    case K.WAREHOUSE: case K.FACTORY: case K.HALL: {
      const fac = k === K.FACTORY, hall = k === K.HALL;
      d.win = fac || hall || r(3) < 0.4 ? WIN.HIGH : WIN.NONE; d.gnd = hall ? GND.NONE : GND.DOCKS; d.bay = lerp(5, 7, r(22)); d.lit = 0.03; d.one = true;
      if (fac && r(4) < (bricks ? 0.45 : 0.1)) { d.mat = MAT.BRICK; d.col = pick(WALLS.brickNL, r(5)); } else if (hall && r(4) < 0.5) { d.mat = MAT.CONCRETE; d.col = pick(WALLS.panel, r(5)); } else { d.mat = MAT.METAL; d.col = pick(WALLS.metal, own(5, 0.3)); }
      const old = R.tank && r(6) < 0.5; d.cover = old ? COVER.IRON : COVER.SEAM; d.roof = pick(old ? ROOFS.iron : ROOFS.seam, own(8, 0.3)); d.photo = 0.35;
      if (!cut && !holes && F.fill > 0.74 && W < 420 && W > 6) {
        d.form = 'strip';
        if (fac && r(7) < 0.55) { const n = clamp(Math.round(W / 9), 2, 14); d.prof = teeth(n); d.rise = lerp(2.0, 3.0, r(8)); }
        else if (hall && r(7) < 0.5) { d.prof = BARREL; d.rise = clamp(W * 0.12, 1.5, 7); }
        else { const n = Math.max(1, Math.round(W / 34)); d.prof = spans(n); d.rise = clamp(Math.tan((lerp(5, 9, r(8)) * Math.PI) / 180) * (W / n / 2), 0.6, 4.2); }
      } else { flatTop(0.4, a > 1500 ? 6 : 2); d.photo = 0.5; }
      d.wall = it.mapped ? Math.max(3.5, hh - d.rise) : (hall ? 8 + r(2) * 3 : fac ? 9 + r(2) * 5 : 6.5 + r(2) * 3) + Math.min(5, Math.sqrt(a) * 0.03) - d.rise;
      if (fac && !cut && r(9) < 0.55) d.stack = d.wall * 1.7 + 12;
      break;
    }
    case K.TANK: {
      const rad = Math.sqrt(a / Math.PI);
      d.win = WIN.NONE; d.mat = MAT.METAL; d.col = pick(WALLS.tank, own(3, 0.6)); d.lit = 0; d.one = true; d.roof = d.col.map((v) => v * 0.88); d.cover = COVER.SEAM; d.photo = 0;
      if (cut) d.form = 'flat'; else if (r(4) < 0.25 && rad < 14) { d.form = 'dome'; d.rise = rad * 0.5; } else { d.form = 'cone'; d.rise = Math.max(0.4, rad * 0.14); }
      d.wall = it.mapped ? Math.max(2.5, hh - d.rise) : rad < 4 ? 8 + r(2) * 10 : rad < 12 ? 7 + r(2) * 7 : 9 + r(2) * 8;
      break;
    }
    case K.CARPARK:
      d.fl = 3.0; d.win = WIN.DECKS; d.mat = MAT.CONCRETE; d.col = pick(WALLS.concrete, r(3)); d.bay = 8; d.lit = 0.95; d.warm = 0.6; flatTop(1.0, 0); d.shaft = 1; d.photo = 0.85; d.cover = d.flatCover = COVER.SLAB; d.roof = pick(ROOFS.slab, r(23));
      d.wall = H((3 + Math.floor(r(2) * 3 + core * 2)) * 3.0 + 1.1);
      break;
    case K.CHURCH: {
      const big = Math.sqrt(a), tall = it.mapped && hh > 2.2 * big, us = R.house[0][0] === MAT.SIDING;                 // a height that is the steeple's
      d.win = WIN.TALL; d.bay = lerp(3.2, 4.2, r(3)); d.lit = 0.05; d.warm = 0.9; d.one = true; d.flags |= FLAG.ARCH | FLAG.PIERS | FLAG.SURR; d.ww = 0.34; d.wh = 0.62; d.sill = 0.2; d.frame = PANE.GRID;
      if (us && a < 500 && r(4) < 0.45) { d.mat = MAT.SIDING; d.col = C('#dcdad3'); } else if (r(4) < (R.house[0][0] === MAT.BRICK || us ? 0.62 : 0.15)) { d.mat = MAT.BRICK; d.col = pick(us ? WALLS.brickUS : WALLS.brickUK, r(5)); } else if (R.town[0][0] === MAT.STUCCO && r(4) > 0.55) { d.mat = MAT.STUCCO; d.col = pick(WALLS.med, r(5)); } else { d.mat = MAT.STONE; d.col = pick(WALLS.stone, r(5)); }
      if (r(6) < 0.5) { d.cover = COVER.SLATE; d.roof = pick(ROOFS.slate, r(8)); } else pitchOf();
      const wh = clamp(big * 0.42, 4.5, 15) * (0.9 + 0.3 * r(2));
      if (!cut) { ridge(lerp(38, 50, r(7)), 1, 13); d.eave = 0.25; }
      d.wall = it.mapped && !tall ? Math.max(3.5, hh - Math.min(W * 0.5, 13) * 0.8) : wh;
      if (!cut && a > 110 && (tall || r(9) < 0.85)) d.steeple = tall ? hh : 0;         // 0: its height is made up
      break;
    }
    case K.MOSQUE:
      d.win = WIN.TALL; d.bay = 3.6; d.lit = 0.08; d.warm = 0.8; d.one = true; d.flags |= FLAG.ARCH | FLAG.SURR; d.ww = 0.36; d.wh = 0.55; d.sill = 0.22; d.frame = PANE.GRID; d.mat = r(3) < 0.6 ? MAT.STUCCO : MAT.STONE; d.col = pick(WALLS.white.concat(WALLS.sand, WALLS.stone), r(4)); flatTop(0.8, 0); d.cover = d.flatCover = COVER.SLAB; d.roof = pick(ROOFS.slab, r(23)); d.cornice = 1;
      d.wall = H(clamp(Math.sqrt(a) * 0.35, 5, 12)); d.dome = !cut && a > 60; d.domeC = pick(DOMES[R.like] || DOME, r(5));
      break;
    case K.TEMPLE:
      d.win = r(3) < 0.5 ? WIN.TALL : WIN.NONE; d.bay = 3.2; d.lit = 0.05; d.warm = 0.9; d.one = true; d.mat = r(4) < 0.5 ? MAT.STUCCO : MAT.WOOD; d.col = pick(d.mat === MAT.WOOD ? WALLS.barn : WALLS.med, r(5)); d.flags |= FLAG.PIERS; pitchOf();
      if (R.name === 'india') { flatTop(0.6, 0); d.dome = 'shikhara'; d.domeC = pick(WALLS.stone.concat(WALLS.white), r(6)); d.mat = MAT.STONE; d.col = d.domeC; d.wall = H(lerp(4, 8, r(2))); }
      else { if (!cut) { ridge(lerp(30, 38, r(7)), 0, 9); d.eave = lerp(1.0, 1.8, r(9)); } d.wall = underRoof(lerp(4, 7, r(2)), 3); d.lift = 1; }
      break;
    case K.SCHOOL: {
      const nf = (a > 2500 ? 1 + (r(2) < 0.5 ? 1 : 0) : 2 + (r(2) < 0.4 ? 1 : 0)) + (dens > 0.35 ? 1 : 0);
      d.fl = 3.7; d.win = r(3) < 0.55 ? WIN.RIBBON : WIN.PUNCHED; d.bay = 3; d.lit = 0.05; d.warm = 0.4; d.ww = 0.66; d.wh = 0.52; d.sill = 0.28; d.gnd = GND.LOBBY; d.frame = PANE.SLIDE;
      if (r(4) < 0.35 && R.house.some((q) => q[0] === MAT.BRICK)) { d.mat = MAT.BRICK; d.col = pick(R.house.find((q) => q[0] === MAT.BRICK)[1], r(5)); } else wallsOf(R.town, 4);
      if (!cut && !holes && W > 7 && W < 24 && own(7) > 0.35 + R.flat) { pitchOf(); ridge(lerp(R.pitch[0], R.pitch[1], r(8)) * 0.85, 0.5, 6); d.wall = underRoof(nf * 3.7 + 0.5, 3.4); }
      else { flatTop(0.6, 2 + (a > 2000 ? 5 : 0)); d.wall = H(nf * 3.7 + 0.8); d.photo = a > 2500 ? 0.4 : 0; }
      break;
    }
    case K.HOSPITAL:
      d.fl = 4.0; d.win = r(3) < 0.55 ? WIN.RIBBON : WIN.PUNCHED; d.bay = 3; d.gnd = GND.LOBBY; d.mat = r(4) < 0.5 ? MAT.STUCCO : MAT.CONCRETE; d.col = pick(WALLS.render.concat(WALLS.panel), r(5)); d.lit = 0.55; d.warm = 0.35; d.ww = 0.6; d.wh = 0.46; d.sill = 0.3; if (r(16) < 0.5) d.flags |= FLAG.BANDS;
      flatTop(1.0, Math.min(6 + Math.floor(a / 600), 24)); d.shaft = 2; d.heli = a > 1500 && r(20) < 0.3;
      d.wall = H((3 + Math.floor(r(2) * 3 + core * 3 + (a > 4000 ? 1 : 0))) * 4.0 + 1);
      break;
    case K.HOTEL:
      d.fl = 3.1; d.win = WIN.PUNCHED; d.bay = lerp(3.5, 4.0, r(3)); d.gnd = GND.LOBBY; d.lit = 0.45; d.warm = 0.85; d.ww = lerp(0.5, 0.66, r(33)); d.wh = 0.52; d.sill = 0.24; wallsOf(R.town); if (r(16) < 0.4) d.flags |= FLAG.BANDS; d.bal = r(19) < R.bal * 0.7 ? 2 : 0;
      flatTop(0.9, 4); d.shaft = 1; d.wall = H(among(3 + Math.floor(r(2) * 3 + core * 6)) * 3.1 + 1.0);
      break;
    case K.CIVIC:
      d.win = (it.pm >> 14) & 1 && !((it.pm >> 9) & 1) && hh < 18 ? WIN.NONE : WIN.TALL; d.bay = 3.4; d.lit = 0.1; d.warm = 0.7; d.mat = MAT.STONE; d.col = pick(WALLS.civic, r(3)); d.flags |= FLAG.PIERS | FLAG.SURR | FLAG.BASE; d.ww = 0.38; d.wh = 0.6; d.sill = 0.2; d.frame = PANE.GRID; d.cornice = 2; if (r(17) < 0.4) d.flags |= FLAG.ARCH;
      if (!cut && !holes && r(4) < 0.45 && W > 9) { d.cover = r(5) < 0.2 ? COVER.COPPER : COVER.SLATE; d.roof = r(5) < 0.2 ? C('#6f9484') : pick(ROOFS.slate, r(6)); ridge(28, 0, 6); d.wall = underRoof(9 + r(2) * 5 + core * 4, 4); }
      else { flatTop(1.0, a > 800 ? 4 : 1); d.wall = H(9 + r(2) * 5 + core * 4); }
      break;
    case K.STADIUM:
      d.win = WIN.DECKS; d.fl = 5; d.mat = MAT.CONCRETE; d.col = pick(WALLS.panel, r(3)); d.lit = 0.1; d.one = true; d.roof = pick(SEATS, r(4)); d.cover = COVER.SLAB; d.photo = 0;
      d.form = cut ? 'flat' : 'bowl'; d.wall = H(clamp(10 + Math.sqrt(a) * 0.1, 12, 42)); d.masts = !cut;
      break;
    case K.HANGAR:
      d.win = WIN.NONE; d.gnd = GND.DOCKS; d.bay = 12; d.mat = MAT.METAL; d.col = pick(WALLS.metal, r(3)); d.lit = 0.02; d.one = true; d.cover = COVER.SEAM; d.roof = pick(ROOFS.seam, r(4)); d.photo = 0.2;
      if (!cut && !holes && F.fill > 0.6 && W > 8) { d.form = 'strip'; d.prof = r(5) < 0.6 ? BARREL : spans(1); d.rise = Math.min(W * 0.16, 8); } else flatTop(0.3, 2);
      d.wall = it.mapped ? Math.max(4, hh - d.rise) : clamp(6 + W * 0.2, 7, 24);
      break;
    case K.TERMINAL:
      d.fl = 5; d.gnd = GND.LOBBY; d.bay = 2.4; if (r(3) < 0.7) glassFront(); else { d.win = WIN.RIBBON; d.mat = MAT.CONCRETE; d.col = pick(WALLS.panel, r(4)); } d.bay = 2.4; d.lit = 0.6; d.warm = 0.4; d.cover = COVER.SEAM; d.roof = pick(ROOFS.seam, r(5)); d.photo = 0.4;
      if (!cut && !holes && F.fill > 0.7 && L / W > 2 && W > 10) { d.form = 'strip'; d.prof = BARREL; d.rise = Math.min(4, W * 0.08); } else flatTop(0.8, 10);
      d.wall = it.mapped ? Math.max(5, hh - d.rise) : 12 + r(2) * 6 + (a > 20000 ? 6 : 0);
      break;
    case K.BARN:
      d.win = WIN.NONE; d.gnd = GND.DOCKS; d.bay = 5; d.mat = r(3) < 0.5 ? MAT.WOOD : MAT.METAL; d.col = pick(WALLS.barn, r(4)); d.lit = 0; d.one = true; if (r(5) < 0.6) { d.cover = COVER.SEAM; d.roof = pick(ROOFS.seam, r(8)); } else pitchOf();
      if (!cut) ridge(lerp(20, 36, r(7)), 1, 5.5);
      d.wall = underRoof(3.5 + r(2) * 2.5 + Math.min(2, W * 0.08), 2.6);
      break;
    case K.CASTLE:
      d.win = WIN.TALL; d.bay = 5; d.ww = 0.2; d.wh = 0.4; d.sill = 0.3; d.mat = MAT.STONE; d.col = pick(WALLS.stone, r(3)).map((v) => v * 0.82); d.lit = 0.02; flatTop(1.2, 0); d.crenel = 1; d.wall = H(9 + r(2) * 8); d.fl = d.wall / 2; d.age = 0.9;
      break;
    case K.CANOPY:
      d.win = WIN.NONE; d.mat = MAT.METAL; d.col = pick(AWN.concat(WALLS.white), r(3)); d.lit = 0; d.one = true; d.roof = C('#cfcfca'); d.cover = COVER.MEMBRANE; d.photo = 0; d.form = 'canopy'; d.wall = H(5.2 + r(2));
      break;
    default: {                          // a building nothing is known about: shops and offices, low
      let nf = 1 + Math.round(core * 4 * (0.5 + r(2))); if (dens > 0.42) nf = Math.max(nf, storeys(R.urban[0], R.urban[1]) - 1);
      d.fl = 3.4; wallsOf(R.town, 5); d.win = r(3) < 0.75 ? WIN.PUNCHED : WIN.RIBBON; d.gnd = it.shop || (dens > 0.3 && r(4) < 0.6) ? GND.SHOP : r(4) < 0.5 ? GND.LOBBY : GND.DOOR; d.lit = 0.12; d.warm = 0.5; d.ww = lerp(0.4, 0.56, own(33)); d.wh = 0.48; d.sill = 0.28;
      if (!cut && !holes && W < 18 && own(10, 0.6) > 0.55 + R.flat) { pitchOf(); ridge(lerp(R.pitch[0], R.pitch[1], own(8, 0.6)) * 0.9, 0.5, 6); d.chim = r(12) < R.chim * 0.6 ? 1 : 0; d.wall = underRoof(nf * 3.3 + 0.4, 3); }
      else { flatTop(lerp(0.4, 1.0, own(30)), a > 400 ? 3 + (a > 1500 ? 4 : 0) : 1); d.wall = H(nf * 3.4 + 0.8 + r(7)); d.photo = a > 1500 && !it.whole ? 0.45 : 0; }
      d.tank = d.form === 'flat' ? R.tank * (r(37) < 0.4 ? 1 : 0) : 0; d.ac = r(49) < R.ac * 0.6 ? 1 : 0;
    }
  }
  // Where the town blocks have steep attics the offices, shops, hotels and schools among them have too, and the public
  // buildings and palaces have high roofs of slate or zinc set back behind the edge.
  if (R.mans >= 0.5 && !cut && d.form === 'flat' && ATTIC.has(k) && d.win !== WIN.RIBBON && d.mat !== MAT.GLASS && d.wall > 8.5 && d.wall < 34 && W > 8 && !d.dome && !d.heli) {
    const big = k === K.CIVIC || it.rest || a > 3500;
    if (big ? r(9) < 0.9 : own(9, 0.75) < R.mans) {
      d.form = 'inset'; d.set = big ? 1.1 : 0; d.ins = big ? lerp(3.0, 4.4, own(11)) : lerp(1.3, 2.0, own(11)); d.rise = big ? lerp(4.6, 6.6, own(12)) : lerp(2.4, 3.4, own(12)); pitchOf(big && r(13) < 0.6 ? [[COVER.SLATE, ROOFS.slate, 1]] : R.attic); d.deckC = pick(ROOFS.zinc, r(14)); d.flatCover = COVER.SEAM;
      d.dorm = big ? 3 : 2; d.chim = r(14) < R.chim ? 3 : 0; d.plant = d.tank = d.par = d.crown = d.photo = 0; d.shaft = 0; d.cornice = big ? 2 : 1; if (it.mapped) d.wall = Math.max(6, d.wall - d.rise * (big ? 0.6 : 1));
    }
  }
  // (tall windows are a storey's, not the whole wall's: a palace has two or three rows of them)
  if (k === K.CIVIC) { const n = Math.max(1, Math.round(d.wall / 5.4)); d.fl = Math.max(d.wall / n, 3.2); if (n > 2) d.flags &= ~FLAG.ARCH; }
  // a part that starts above the ground has no ground floor of its own
  if (it.base > 0.5) { d.gnd = GND.NONE; d.awn = 0; }
  // one part of a building drawn in parts: the parts are its shape, so a flat top and little put on it
  if (it.whole && !it.rest) { if (d.form !== 'flat') { d.form = 'flat'; d.rise = d.set = 0; deckOf(); d.photo = 0; if (it.mapped) d.wall = hh; } d.tiers = null; if (!tallest) d.plant = Math.min(d.plant, 1); d.steeple = -1; d.dome = false; d.stack = 0; d.tank = 0; d.bal = 0; d.chim = 0; }
  if (it.sacred && !it.rest && (it.whole || it.mark)) sacred(it, d, r, R);
  // the map's own word on the walls
  // (a mosque or church with only a part or two given a colour keeps to one stone throughout)
  const mc = it.sacred && !it.hued ? null : mapColour(it.col);
  if (mc) {
    if (mc.m === MAT.GLASS) { if (d.win !== WIN.NONE) glassFront(); else d.col = mc.c.map((v) => v * 0.5); d.mat = MAT.GLASS; }          // (the map has one blue for all glass: which glass is drawn by lot)
    else if (mc.m !== undefined) { mc.c = pick(coloursOf(mc.m, R), r(8)); if (d.mat === MAT.GLASS && d.win === WIN.CURTAIN) { if (r(23) < 0.4 && mc.m !== MAT.BRICK) pierFront(); else { d.win = r(23) < 0.65 ? WIN.RIBBON : WIN.PUNCHED; d.bay = lerp(2.2, 3.2, r(22)); } } d.mat = mc.m; d.col = mc.c; }
    else {
      const tall = hAll >= 30 && (k === K.TOWER || k === K.FLATS_TOWER || k === K.OFFICE || k === K.HOTEL || k === K.FLATS);
      if (tall && mc.clad > 0 && d.win !== WIN.CURTAIN) glassFront(); else if (tall && mc.clad < 0 && d.win === WIN.CURTAIN) { d.mat = mc.red && bricks ? MAT.BRICK : r(7) < 0.6 ? MAT.STONE : MAT.CONCRETE; if (r(23) < 0.5) pierFront(); else { d.win = r(23) < 0.72 ? WIN.PUNCHED : WIN.RIBBON; d.bay = lerp(2.0, 3.0, r(22)); d.ww = lerp(0.44, 0.58, r(33)); d.wh = lerp(0.48, 0.6, r(34)); } }
      // (on glass the colour only tints what is drawn for it)
      if (d.mat === MAT.GLASS) { const l = (q) => Math.max(q[0] * 0.3 + q[1] * 0.55 + q[2] * 0.15, 0.01), a = l(d.col) / l(mc.c); d.col = d.col.map((v, i) => lerp(v, mc.c[i] * a, 0.6)); } else d.col = mc.c;
    }
  } else { const j = 0.76 + 0.24 * r(130), w = (r(131) - 0.5) * 0.05; d.col = [d.col[0] * j * (1 + w), d.col[1] * j, d.col[2] * j * (1 - w)]; }
  { const j = 0.86 + 0.24 * r(132); d.roof = d.roof.map((v) => v * j); }
  d.wall = clamp(d.wall, 1.9, 1000);
  // a big roof photographed from above leans away from a tall building's outline: those get a made-up deck
  if (d.form !== 'bowl') d.photo *= 1 - clamp((d.wall - 14) / 18, 0, 1) * (k === K.CARPARK ? 0.5 : 1);
  // whole storeys between the ground and the roof
  const gk = groundK(d.gnd), Hf = Math.max(d.wall, 2);
  if (d.win === WIN.TALL && d.one) d.fl = Hf / Math.max(1, Math.round(Hf / 7.5)); else if (d.one || d.win === WIN.NONE) d.fl = Hf; else if (k !== K.CIVIC && k !== K.CASTLE) { const n = gk === 1 ? Math.max(1, Math.round(Hf / d.fl)) : Math.max(0, Math.round(Hf / d.fl - gk)); d.fl = Hf / (n + (gk === 1 ? 0 : gk)); }
  d.fl = Math.min(d.fl, 25); d.more = tops;
  // the highest point (for how big it looks from far off)
  d.top = d.wall + (d.form === 'ridge' ? Math.min(Math.tan((d.pitch * Math.PI) / 180) * W * 0.5, d.riseMax) : d.rise) + d.crown + d.mast + (d.stack ? d.stack - d.wall : 0) + (d.steeple >= 0 ? (d.steeple || d.wall * 1.2 + 9) - d.wall : 0) + (d.dome ? d.wall * 1.4 + 6 : 0) + (d.cap ? d.cap.h : 0);
  return d;
}
const ATTIC = new Set([K.OFFICE, K.SHOP, K.HOTEL, K.SCHOOL, K.HOSPITAL, K.CIVIC, K.FLATS, K.GEN]);
// A part of a mosque, church or temple drawn in parts. A slender one is a minaret or a turret; a round one with
// nothing on top of it is a dome on its drum; the rest are stone walls with tall windows under a roof of lead.
function sacred(it, d, r, R) {
  const h = d.wall, a = it.a, rad = Math.sqrt(a / Math.PI), mosque = it.sacred === 2, F = it.F;
  d.mat = MAT.STONE; d.col = pick(mosque ? DOMES.desert.concat(WALLS.stone) : WALLS.stone, r(4)); d.win = WIN.TALL; d.one = true; d.gnd = GND.NONE; d.bay = 3.4; d.ww = 0.34; d.wh = 0.55; d.sill = 0.25; d.flags |= FLAG.ARCH | FLAG.SURR; d.plant = 0; d.par = Math.min(d.par, 0.5); d.lit = 0.06; d.warm = 0.9; d.cover = d.flatCover = COVER.SLAB; d.roof = pick(LEAD, r(8)); d.cap = null; d.crown = 0; d.mast = 0;
  if (a < 110 && it.compact > 0.6 && h + (it.under || 0) > 3.2 * Math.sqrt(a)) { d.win = WIN.NONE; d.cap = rad > 2.7 ? { kind: 'dome', rad, h: it.over ? 0 : rad * 1.05 } : { kind: 'spire', rad, h: it.over ? 0 : rad * (mosque ? 4.2 : 3.2), ring: mosque && it.under < 1 }; }
  else if (!mosque && it.base > 3 && !it.cut && it.load < 0.16 && F.fill > 0.9 && it.n <= 8 && F.W > 5 && F.W < 24 && h > F.W * 0.3 && h < F.W * 1.4) { d.form = 'ridge'; d.wall = 0.3; d.pitch = (Math.atan2(h - 0.3, F.W / 2) * 180) / Math.PI; d.gable = 1; d.riseMax = h; d.eave = 0.35; d.win = WIN.NONE; d.cover = COVER.SEAM; }
  else if ((!it.over || it.load < 0.16) && it.compact > 0.84 && it.n >= 7 && F.L < F.W * 1.4) { const rise = Math.min(h * 0.86, rad * 0.96); d.cap = { kind: 'dome', rad: rad * 0.99, h: rise, lit: it.over };                         // (lit: a lantern stands on it, so no knob)
     d.wall = Math.max(h - rise, 0.4); d.bay = 2.2; if (d.wall < 2.2) d.win = WIN.NONE; }
}
// A famous building: what its walls and roofs are (landmarks.js), whatever the draw said.
// (what stands with its heights given above the sea is told to city.js by a foot no building has. facade.js leaves what has
// this kind of ground floor out of the picture of the heights: a bridge, with air under it; fly/touch.js knows its blocks)
export const SEA = -5000; const OPEN = 15;
function faced(it, least) {
  const m = it.mark, d = it.d, hh = it.h - it.base; if (m.from && it.h < m.from) return;
  // (window kind 15 is none, but lit up from below at night, as brightly as the share of lit windows says; 14 is that on polished steel)
  if (it.own) { d.build = (o, q) => m.build(o, q, m, least); d.plain = true; d.top = m.h; d.wall = m.h; d.win = m.shiny ? 14 : m.flood ? 15 : WIN.NONE; d.gnd = m.sea ? OPEN : GND.NONE; d.lit = m.flood || 0; d.mat = m.mat ?? MAT.METAL; d.age = 0.1; d.photo = 0; d.cover = COVER.SLAB; return; }
  if (m.palace) { if (it.a < m.palace[0]) return; const n = Math.round((d.wall = m.palace[1]) / 5.6); d.fl = d.wall / n; d.mat = MAT.STONE; d.col = C(m.col); d.win = WIN.TALL; d.bay = 3.6; d.flags = FLAG.PIERS | FLAG.SURR | FLAG.BASE; d.form = 'inset'; d.set = 1.1; d.ins = 4; d.rise = m.palace[2]; d.cover = COVER.SLATE; d.roof = C('#5b6166'); d.deckC = C('#8a9196'); d.flatCover = COVER.SEAM; d.dorm = d.chim = 3; d.cornice = 2; d.plant = d.tank = d.par = d.photo = d.crown = 0; d.top = d.wall + d.rise; return; }
  if (m.sacred) { d.mat = MAT.STONE; d.col = C(m.col); d.roof = C(m.roof); if (m.cover !== undefined) d.cover = d.flatCover = m.cover; }
  if (m.low) { d.form = 'flat'; d.wall = Math.min(d.wall, m.low); d.flatCover = d.cover = COVER.STONE; d.roof = C(m.col); d.par = d.crown = d.plant = 0; d.tiers = null; d.more = null; d.photo = 0.4; }
  if (m.plain !== undefined) { d.mat = m.plain; d.col = C(m.col); d.gnd = GND.NONE; d.crown = d.mast = d.plant = d.tank = d.par = 0; d.cap = d.more = null; d.plain = true; if (it.base > 60 && it.a > 120 && hh > 4 && hh < 60) { d.win = WIN.RIBBON; d.fl = Math.max(hh / Math.round(hh / 4), 2); } else { d.win = WIN.NONE; d.fl = hh; } }
  if (m.stone && (hh > 12 || it.a > 300)) { d.mat = MAT.STONE; d.col = C(m.stone); d.win = WIN.PUNCHED; d.bay = m.bay || 2.7; d.ww = 0.5; d.wh = 0.55; d.flags |= FLAG.PIERS; if (m.strips) { d.win = WIN.STRIPS; d.accent = C(m.strips); d.bay = 2.5; d.ww = 0.52; d.wh = 0.52; d.sill = 0.24; d.flags = FLAG.COPE; d.crown = d.mast = d.tank = 0; } }
  if (m.bright && it.h > m.bright[0] && it.a < 40) { d.mat = MAT.METAL; d.col = d.roof = C(m.bright[1]); d.win = WIN.NONE; d.plant = d.crown = d.mast = d.tank = 0; }
  if (m.stone) it.seed = (Math.floor(it.seed * 36) + 0.8) / 37;                                   // (a draw without machine floors: facade.js)
  // a dome that the map counts into the height of the walls: [height of its top, its own height, radius, colour]
  if (m.dome && it.h === m.dome[0] && it.a > 300) { d.wall -= m.dome[1]; d.top = d.wall + m.dome[1]; d.fl = d.wall / Math.round(d.wall / 3.6); d.cap = { kind: 'dome', rad: m.dome[2], h: m.dome[1], lit: true }; d.crown = d.mast = d.plant = 0; d.tiers = null; d.roof = C(m.dome[3]); d.photo = 0; d.cover = d.flatCover = COVER.STONE; }
  if (m.glass) { d.win = it.a > 30 ? WIN.CURTAIN : WIN.NONE; d.mat = it.a > 30 ? MAT.GLASS : MAT.METAL; d.col = C(m.glass); d.bay = 1.5; d.trim = C('#b9bec2'); }
}
const LEAD = ['#7d858a', '#8b9297', '#747b80', '#83898a'].map(C);
// The map gives one and the same colour for every wall of a material: it says what the wall is made of, and the
// colour is drawn from those of that material hereabouts.
function coloursOf(m, R) {
  const own = R.house.concat(R.town).find((q) => q[0] === m); if (own) return own[1];
  return m === MAT.BRICK ? WALLS.brickNL : m === MAT.STONE ? WALLS.stone : m === MAT.METAL ? WALLS.metal : m === MAT.SIDING ? WALLS.barn : WALLS.render;
}
// The photograph also hints at what a roof is covered with: a red one is not slate, a nearly white one is not tile.
function recover(d, c, R) {
  const red = c[0] / Math.max(c[2], 1e-3), l = (c[0] + c[1] + c[2]) / 3;
  if (d.form === 'ridge' && d.cover !== COVER.IRON) {
    if (red > 2.1 && R.cover.some((q) => q[0] === COVER.PANTILE || q[0] === COVER.TILE)) d.cover = R.cover.find((q) => q[0] === COVER.PANTILE || q[0] === COVER.TILE)[0];
    else if (red < 1.35 && d.cover === COVER.PANTILE && R.name !== 'japan') d.cover = l > 0.26 ? COVER.SEAM : R.cover.some((q) => q[0] === COVER.IRON) ? COVER.IRON : COVER.SLATE;
    else if (l > 0.40 && d.cover === COVER.SHINGLE) d.cover = COVER.SEAM;
  } else if (d.form === 'flat' && l > 0.27 && d.cover === COVER.GRAVEL) d.cover = d.flatCover = COVER.MEMBRANE;
}
// how much taller than the others a ground floor is (facade.js works it out the same way)
export const groundK = (g) => (g === GND.SHOP ? 1.3 : g === GND.LOBBY ? 1.45 : 1);

// the plainest building there is: walls to its height and a flat top (what is built when the rest cannot be)
function plainDress(it) {
  const wall = it.mapped ? Math.max(it.h - it.base, 2.2) : 6;
  return { wall, fl: Math.min(wall, 3.2), win: WIN.PUNCHED, gnd: GND.NONE, frame: 0, mat: MAT.STUCCO, col: [0.45, 0.44, 0.42], roof: [0.3, 0.3, 0.3], trim: [0.5, 0.5, 0.5], accent: [0.2, 0.2, 0.2], cover: COVER.GRAVEL, flatCover: COVER.GRAVEL, photo: 0, form: 'flat', rise: 0, F: it.F, par: 0, plant: 0, lit: 0.1, warm: 0.4, bay: 3, ww: 0.42, wh: 0.5, sill: 0.28, age: 0.5, canyon: 0, flags: 0, eave: 0, top: wall, plain: true };
}

/* ------------------------------------------------------------------ what stands on a building and is seen from far off */
const at = (F, s, d) => [s * F.ax + d * F.bx, s * F.az + d * F.bz];
function tops(o, it, top, base) {
  const d = it.d, F = d.F, s = it.seed, spot = spotIn(it), S = SURF, tone = (c, r2, cov = COVER.SLAB) => (q) => { q.tone(0, c); q.tone(1, r2 || c.map((v) => v * 0.8)); q.cover(cov, 0); };
  if (d.crown > 0) {
    const Cn = inset(it.top2 || it.P, d.crownD);
    if (Cn) o.with(tone(d.mat === MAT.GLASS ? d.trim.map((v) => v * 0.55) : d.col, d.roof, d.flatCover), () => prism(o, Cn, top, top + d.crown, S.BLANK, S.FLAT)); else d.mast = 0;
  }
  if (d.mast > 0) { const [x, z] = at(F, F.sm, F.mid); if (spot(x, z)) o.with(tone([0.5, 0.5, 0.52]), () => lathe(o, x, z, [[0.7, top], [0.5, top + d.crown + d.mast * 0.6], [0.12, top + d.crown + d.mast]], 6)); }
  if (d.stack) {
    const [x, z] = at(F, lerp(F.s0, F.s1, 0.12 + 0.76 * rnd(s, 50)), lerp(F.d0, F.d1, 0.2 + 0.6 * rnd(s, 51))), w = lerp(1.0, 1.7, rnd(s, 54));
    if (spot(x, z, 2)) o.with(tone(rnd(s, 52) < 0.6 ? pick(WALLS.brickNL, rnd(s, 53)) : [0.55, 0.55, 0.54]), () => lathe(o, x, z, [[w * 1.35, top - 1], [w, base + d.stack], [w * 1.12, base + d.stack], [w * 1.12, base + d.stack + 0.6], [w * 0.8, base + d.stack + 0.6]], 12));
  }
  if (it.kind === K.CHURCH && d.steeple >= 0) {
    // a tower at one end of the nave, with a spire, a pyramid or an onion
    const tw = clamp(F.W * 0.36, 2.6, 7) / 2, end = rnd(s, 60) < 0.5 ? -1 : 1, east = it.R && (it.region === 'east');
    for (const e of [end, -end]) {
      const p = e < 0 ? F.s0 + tw + 0.15 : F.s1 - tw - 0.15, [x, z] = at(F, p, F.mid); if (!spot(x, z, tw * 0.9)) continue;
      const peak = base + (d.steeple || d.wall * 1.2 + 9 + rnd(s, 61) * 8), low = rnd(s, 63) < 0.3, spire = Math.min(tw * (low ? 1.3 : lerp(2.6, 5, rnd(s, 62))), (peak - top) * 0.6), sh = peak - spire, Rg = boxRing(F, p, F.mid, tw, tw), Ro = boxRing(F, p, F.mid, tw + 0.3, tw + 0.3);
      walls(o, Rg, base, sh, { surf: S.BLANK }); band(o, Ro, sh - 0.35, Rg, sh, S.SLOPE); walls(o, Ro, sh - 0.7, sh - 0.35, { surf: S.BLANK });
      o.with((q) => q.cover(d.cover, 0), () => { if (east) lathe(o, x, z, domeProf(tw * 0.9, sh, spire * 0.7, 6, 0.32), 14); else cone(o, Rg, sh, x, z, peak, S.SLOPE); });
      it.tower = { x, z, tw, sh, F }; break;
    }
  }
  if (d.cap) {
    const { kind, rad, h, ring, lit } = d.cap, lead = tone(d.roof);
    if (kind === 'dome') h && o.with(lead, () => { lathe(o, it.cx, it.cz, domeProf(rad, top, h, 9), 32); if (rad > 3 && !lit) lathe(o, it.cx, it.cz, [[rad * 0.03, top + h - 0.1], [rad * 0.045, top + h + rad * 0.1], [0.02, top + h + rad * 0.3]], 6); });
    else {
      if (h) o.with(lead, () => lathe(o, it.cx, it.cz, [[rad * 1.02, top], [0.04, top + h]], 14));
      // the galleries the call to prayer was made from
      if (ring) o.with(tone(d.col), () => { for (const t of d.wall > 40 ? [0.52, 0.7, 0.87] : [0.6, 0.85]) { const y = base + d.wall * t; lathe(o, it.cx, it.cz, [[rad * 0.98, y - rad * 1.3], [rad * 1.7, y], [rad * 1.7, y + 1.1], [rad * 1.55, y + 1.1], [rad * 1.55, y + 0.1], [rad * 0.9, y + 0.1]], 14); } });
    }
    return;
  }
  if (d.dome === 'shikhara') {
    // the curved tower over a Hindu temple's inner room
    const [x, z] = at(F, lerp(F.s0, F.s1, 0.7), F.mid), w = clamp(F.W * 0.26, 1.6, 7), hgt = w * 3.2; if (spot(x, z, w * 0.8)) o.with(tone(d.domeC), () => { lathe(o, x, z, [[w, top], [w * 0.97, top + hgt * 0.2], [w * 0.86, top + hgt * 0.45], [w * 0.66, top + hgt * 0.7], [w * 0.36, top + hgt * 0.9], [w * 0.42, top + hgt * 0.92], [w * 0.42, top + hgt * 0.97], [0.05, top + hgt * 1.12]], 8, S.SMOOTH, Math.PI / 8); });
  } else if (d.dome) {
    const rad = clamp(Math.min(F.W, F.L) * 0.32, 2.2, 14), [x, z] = at(F, F.sm, F.mid);
    if (spot(x, z, rad * 0.8)) {
      o.with(tone(d.col), () => lathe(o, x, z, [[rad * 1.02, top], [rad * 1.02, top + rad * 0.28 + 0.6], [rad, top + rad * 0.28 + 0.6]], 24));
      o.with(tone(d.domeC), () => { lathe(o, x, z, domeProf(rad, top + rad * 0.28 + 0.6, rad * 0.92, 7), 24); lathe(o, x, z, [[0.12, top + rad * 1.2 + 0.4], [0.12, top + rad * 1.2 + 1.6], [0.02, top + rad * 1.2 + 2.4]], 5); });
    }
    const mh = base + d.wall * 2.2 + 7, mr = lerp(0.8, 1.3, rnd(s, 70));
    for (let i = 0, put = 0; i < 4 && put < (it.a > 900 ? 2 : 1); i++) {
      const [u, v] = [[0, 0], [1, 1], [0, 1], [1, 0]][i], [mx, mz] = at(F, lerp(F.s0, F.s1, u ? 0.93 : 0.07), lerp(F.d0, F.d1, v ? 0.9 : 0.1)); if (!spot(mx, mz, mr)) continue;
      o.with(tone(d.col), () => lathe(o, mx, mz, [[mr * 1.15, base - 2], [mr, base + mh * 0.3], [mr * 0.92, mh * 0.8], [mr * 1.45, mh * 0.82], [mr * 1.45, mh * 0.85], [mr * 0.8, mh * 0.85], [mr * 0.78, mh]], 12));
      o.with(tone(d.domeC), () => lathe(o, mx, mz, [[mr * 0.95, mh], [0.05, mh + mr * 4.4]], 12)); put++;
    }
  }
}

// Where a tile's edge cuts an outline (r whole, c what is left inside the tile): a spot on the cut, and one number
// made from where on the Earth's grid that spot is. The tile on the other side works out the same two.
function cutOf(r, c, E, gx, gy) {
  for (const [cx, cy] of [[0, 0], [E, 0], [0, E], [E, E]]) if (inside(r, cx, cy)) return { key: ih(gx + cx, gy + cy), px: cx, py: cy };       // it covers a corner of the tile
  let onX = 0, onY = 0, sx = 0, sy = 0, lx = 0, ly = 0;
  for (let i = 0; i < c.length; i += 2) { if (c[i] === 0 || c[i] === E) { onX++; sy += c[i + 1]; lx = c[i]; } else if (c[i + 1] === 0 || c[i + 1] === E) { onY++; sx += c[i]; ly = c[i + 1]; } }
  if (onX >= onY && onX) { const py = Math.round(sy / onX / 16) * 16; return { key: ih(gx + lx, Math.round((gy + py) / 128) + 77777), px: lx, py }; }
  if (onY) { const px = Math.round(sx / onY / 16) * 16; return { key: ih(Math.round((gx + px) / 128) + 33333, gy + ly), px, py: ly }; }
  return null;
}
// Which square draws an outline with these limits: 'me', 'other', or 'cut' (it is too large for any one of them to
// see all of, so each draws its own part). Every square that holds a piece of it comes to the same answer.
export function whose(x0, y0, x1, y1, E, M = 64) {
  if (x0 >= 0 && y0 >= 0 && x1 <= E && y1 <= E) return 'me';
  if (x1 <= 0 || y1 <= 0 || x0 >= E || y0 >= E) return 'other';
  const S = M - 0.5, one = (a, b) => {                      // along one axis: does this square see all of it, does the neighbour, and which holds its middle
    if (a >= 0 && b <= E) return { me: true, he: false, mid: true };
    if (a < 0 && b > E) return { me: a > -S && b < E + S, he: false, mid: true };
    return a < 0 ? { me: a > -S, he: b < S, mid: (a + b) / 2 >= 0 } : { me: b < E + S, he: E - a < S, mid: (a + b) / 2 < E };
  };
  const X = one(x0, x1), Y = one(y0, y1);
  if (!(X.me || X.he) || !(Y.me || Y.he)) return 'cut';
  const mine = (q) => q.me && (!q.he || q.mid);
  return mine(X) && mine(Y) ? 'me' : 'other';
}
// Some buildings are mapped as a whole outline and parts of different heights, and the map means the parts to be
// drawn. Where they leave much of the outline bare (a palace of which only the pavilions have been drawn), the rest of
// it is put back, as high as the outline's own height says or its lower parts are.
function rests(whole, items, unit, E) {
  for (const w of whole) {
    const b = boxOf([w.outer]); let bare = area2(w.outer) / 2, hs = []; for (const h of w.holes) bare += area2(h) / 2; const full = bare; if (full * unit < 40) continue;
    for (const it of items) { if (it.base > 3) continue; const r = it.outer; let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; } x /= r.length / 2; y /= r.length / 2; if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1 || !inside(w.outer, x, y)) continue; bare -= area2(r) / 2; if (it.mapped) hs.push(it.h); }
    if (bare < full * 0.22) continue;
    // (an outline lower than most of its parts was measured by its storeys: the truth lies between)
    const tall = hs.filter((h) => h > 5.5).sort((p, q) => p - q), low = tall.length ? tall[Math.floor(tall.length * 0.4)] : 0, h = !w.mapped || (low && w.h > low) ? low : low ? (w.h + low) / 2 : w.h;
    items.push({ outer: w.outer.slice(), holes: w.holes.map((q) => q.slice()), h, base: 0, col: w.col, mapped: h > 0, made: 0, rest: true });
  }
}
const boxOf = (rings) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of rings) for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < y0) y0 = r[i + 1]; if (r[i + 1] > y1) y1 = r[i + 1]; } return { x0, y0, x1, y1 }; };

// The streets a wall can face, found quickly: every stretch of road, by the cells it runs through.
const ROADS = /^(primary|secondary|tertiary|trunk|minor|service|busway|raceway)$/, FOOT = /^(pedestrian|footway|path|living_street|residential|unclassified)$/;
class Streets {
  constructor(feats, E, M = 64) {
    const N = (this.N = 48), k = (this.k = N / (E + 2 * M)), S = []; this.M = M;
    for (const f of feats || []) {
      if (f.type !== 2 || f.props.brunnel === 'tunnel') continue;
      const c = f.props.class, w = ROADS.test(c) ? (c === 'service' ? 0.5 : 1) : c === 'path' && FOOT.test(f.props.subclass || '') ? 0.35 : 0; if (!w) continue;
      for (const r of f.rings) for (let i = 0; i + 3 < r.length; i += 2) { const dx = r[i + 2] - r[i], dy = r[i + 3] - r[i + 1], l2 = dx * dx + dy * dy; if (l2 > 1e-6) S.push(r[i], r[i + 1], dx, dy, w, 1 / l2); }
    }
    // which stretches touch each cell, one list after another
    const n = S.length / 6, C = (v) => clamp(Math.floor((v + M) * k), 0, N - 1), start = new Uint32Array(N * N + 1);
    const each = (f) => { for (let i = 0; i < n; i++) { const q = i * 6, x0 = C(Math.min(S[q], S[q] + S[q + 2])), x1 = C(Math.max(S[q], S[q] + S[q + 2])), y0 = C(Math.min(S[q + 1], S[q + 1] + S[q + 3])), y1 = C(Math.max(S[q + 1], S[q + 1] + S[q + 3])); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f(y * N + x, i); } };
    each((c) => { start[c + 1]++; }); for (let c = 0; c < N * N; c++) start[c + 1] += start[c];
    const fill = start.slice(), list = new Uint32Array(start[N * N]); each((c, i) => { list[fill[c]++] = i; });
    this.S = Float32Array.from(S); this.start = start; this.list = list;
  }
  // how plainly a wall with its middle at (x, y), facing (nx, ny), looks on to a street within `far` units: 0 not at all
  faces(x, y, nx, ny, far) {
    const { N, k, M, S, start, list } = this, C = (v) => clamp(Math.floor((v + M) * k), 0, N - 1), wx = far * Math.max(Math.abs(ny), 0.35), wy = far * Math.max(Math.abs(nx), 0.35), far2 = far * far; let best = 0;
    const x0 = C(Math.min(x, x + nx * far) - wx * 0.5), x1 = C(Math.max(x, x + nx * far) + wx * 0.5), y0 = C(Math.min(y, y + ny * far) - wy * 0.5), y1 = C(Math.max(y, y + ny * far) + wy * 0.5);
    for (let v = y0; v <= y1; v++) for (let u = x0; u <= x1; u++) for (let q = start[v * N + u], z = start[v * N + u + 1]; q < z; q++) {
      const i = list[q] * 6, ax = S[i] - x, ay = S[i + 1] - y, dx = S[i + 2], dy = S[i + 3]; let t = -(ax * dx + ay * dy) * S[i + 5]; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + dx * t, ey = ay + dy * t, e2 = ex * ex + ey * ey; if (e2 > far2) continue; const p = ex * nx + ey * ny; if (p <= 0) continue;
      const e = Math.sqrt(e2) || 1e-6, f = p / e; if (f < 0.45) continue; const s = S[i + 4] * f * (1 - 0.7 * (e / far)); if (s > best) best = s;
    }
    return best;
  }
}

// A square far away is made with fewer corners: those that move a wall by less than can be seen from there (tol, metres)
// are left out, and so are the small yards. Walls shared with a neighbour are left as they are.
function coarser(it, tol) {
  const P = it.P, n = P.length / 2, party = (i) => it.side[i] === ROLE.PARTY; it.Hs = it.Hs.filter((h) => -area2(h) / 2 > (tol * 9) ** 2);
  if (n < 5) return;
  const idx = []; for (let i = 0; i < n; i++) idx.push(i); const side = Array.from(it.side), cover = it.cover && it.cover.slice();
  for (;;) {
    const m = idx.length; if (m <= 4) break; let best = tol, at = -1;
    for (let q = 0; q < m; q++) {
      const i = idx[q], a = idx[(q + m - 1) % m], b = idx[(q + 1) % m]; if (party(a) || party(i)) continue;
      const dx = P[b * 2] - P[a * 2], dz = P[b * 2 + 1] - P[a * 2 + 1], l = Math.hypot(dx, dz) || 1, h = Math.abs((P[i * 2] - P[a * 2]) * dz - (P[i * 2 + 1] - P[a * 2 + 1]) * dx) / l; if (h < best) { best = h; at = q; }
    }
    if (at < 0) break; const i = idx[at], a = idx[(at + m - 1) % m]; if (side[i] !== ROLE.ANY && (side[a] === ROLE.SIDE || side[a] === ROLE.ANY)) side[a] = side[i]; idx.splice(at, 1);
  }
  if (idx.length === n) return;
  const Q = [], S = new Uint8Array(idx.length); idx.forEach((i, q) => { Q.push(P[i * 2], P[i * 2 + 1]); S[q] = side[i]; });
  if (area2(Q) < area2(P) * 0.6) return;                          // (it has folded over itself: leave it)
  it.P = Q; it.side = S; it.n = idx.length; if (cover) it.cover = idx.map((i) => cover[i]); it.mate = idx.map((i) => it.mate[i]);
}

// Where the ground under a building is asked for, besides its middle: its own corners furthest out (metres from the
// tile's middle). One cut by the tile's edge is asked about round a spot both tiles know.
function footing(it, x, z, reach, out) {
  if (reach < 5.5) return;
  if (it.cut || (it.whole && !it.whole.P)) { const q = reach * 0.7; out.push(x + q, z, x - q, z, x, z + q, x, z - q); return; }
  const P = it.whole ? it.whole.P : it.P, k = reach > 22 ? 8 : 4, seen = [];
  for (let a = 0; a < k; a++) {
    const c = Math.cos((a + 0.5) * (Math.PI * 2) / k), s = Math.sin((a + 0.5) * (Math.PI * 2) / k); let best = -1e9, at = 0;
    for (let i = 0; i < P.length; i += 2) { const v = P[i] * c + P[i + 1] * s; if (v > best) { best = v; at = i; } }
    if (!seen.includes(at)) { seen.push(at); out.push(P[at], P[at + 1]); }
  }
}

// The foot of the walls: a strip on the ground along every wall that stands free, dark at the wall and fading out
// (rim.js draws it). Four numbers a corner: x, z (4 cm), 0 at the wall or 1 at the outer edge, how dark.
function rims(list) {
  const at = [], idx = [], c = (v) => clamp(Math.round(v / 0.04), -32767, 32767);
  for (const it of list) {
    if (it.base > 0.5 || it.own || it.kind === K.CANOPY || it.d.form === 'bowl') continue;
    const P = it.P, n = P.length / 2, w = clamp(0.8 + it.d.wall * 0.32, 1.6, 5), on = (a, h) => Math.abs(Math.abs(a) - h) < 0.05;
    // (none where a neighbour stands against it, nor where the square's edge cuts it)
    const by = Array.from({ length: n }, (_, i) => { const j = (i + 1) % n; return it.side[i] === ROLE.PARTY || (it.cut && ((on(P[i * 2], it.hx) && on(P[j * 2], it.hx)) || (on(P[i * 2 + 1], it.hz) && on(P[j * 2 + 1], it.hz)))) ? 0 : w; });
    let Q = null; for (const k of [1, 0.5, 0.22]) if ((Q = outset(P, by.map((v) => v * k)))) break; if (!Q) continue;
    const dark = Math.round(lerp(18000, 32000, clamp(it.d.wall / 14, 0, 1)));
    for (let i = 0; i < n; i++) {
      if (!by[i]) continue; const j = (i + 1) % n, l = Math.hypot(P[j * 2] - P[i * 2], P[j * 2 + 1] - P[i * 2 + 1]); if (l < 0.3) continue; const m = Math.min(Math.ceil(l / 9), 40);
      for (let q = 0; q <= m; q++) {
        const t = q / m, v = at.length / 4; at.push(c(lerp(P[i * 2], P[j * 2], t)), c(lerp(P[i * 2 + 1], P[j * 2 + 1], t)), 0, dark, c(lerp(Q[i * 2], Q[j * 2], t)), c(lerp(Q[i * 2 + 1], Q[j * 2 + 1], t)), 1, dark);
        if (q) idx.push(v - 2, v - 1, v + 1, v - 2, v + 1, v);
      }
    }
  }
  return { rim: Int16Array.from(at), rimIndex: at.length / 4 < 65536 ? Uint16Array.from(idx) : Uint32Array.from(idx) };
}
// Where the filled-in buildings stand: a box round each, three metres wider, its corners in 4 cm. (The trees know the
// map's own outlines from the map; these are not in it. city.js draws them into the picture the trees read.)
function madeUp(list) {
  const o = []; for (const it of list) if (it.made) { const F = it.F, c = (v) => clamp(Math.round(v / 0.04), -32767, 32767); for (const [s, d] of [[F.s0 - 3, F.d0 - 3], [F.s1 + 3, F.d0 - 3], [F.s1 + 3, F.d1 + 3], [F.s0 - 3, F.d1 + 3]]) o.push(c(s * F.ax + d * F.bx), c(s * F.az + d * F.bz)); }
  return Int16Array.from(o);
}

/* ------------------------------------------------------------------ a tile's buildings */
// feats: { building, landuse, poi, aeroway, transportation } as lists of { type, props, rings }; extent: the tile's
// own grid (4096); width: the tile's size on the ground in metres, [east-west, north-south] (they differ a little);
// where: the tile's column and row (x, y) and its middle (lat, lon).
// least: 0 for everything; otherwise only buildings that look at least that big from the air (metres).
// kit: true for the small parts on the buildings (kit.js) in place of the buildings.
// tone(it): the colour of the roof in the photograph, or null (photo.js).
export function buildings(feats, extent, width, least, where = {}, { kit = false, tone = null, extra = null } = {}) {
  const wx = Array.isArray(width) ? width[0] : width, wz = Array.isArray(width) ? width[1] : width;
  const E = extent || 4096, kx = wx / E, kz = wz / E, hx = wx / 2, hz = wz / 2, M = 64, list0 = (feats.building || []).concat(extra || []);
  if (!list0.length) return null;
  const lat = where.lat ?? 40, lon = where.lon ?? 0, R = region(lat, lon), gx = (where.x ?? 0) * E, gy = (where.y ?? 0) * E;
  // the big cities round about: the nearer their middle, the taller what nobody measured
  const pulls = []; for (const c of CITIES) { const dz = (lat - c[1]) * 110574, dx = ((((c[2] - lon + 540) % 360) + 360) % 360 - 180) * 111320 * Math.cos((lat * Math.PI) / 180), r = 1800 + 900 * Math.sqrt(c[3]); if (Math.hypot(dx, dz) < r * 9) pulls.push({ x: dx, z: dz, r, w: clamp(0.45 + Math.log2(Math.max(c[3], 1)) * 0.11, 0.3, 1) }); }
  const pullAt = (x, z) => { let p = 0; for (const c of pulls) { const q = ((x - c.x) ** 2 + (z - c.z) ** 2) / (c.r * c.r); p = Math.max(p, c.w / (1 + q)); } return p; };
  // --- the outlines
  const items = [], whole = [];
  for (const f of list0) {
    if (f.type !== 3) continue;
    // (no building is over a kilometre tall, whatever the map says; one that starts above its own top starts at the ground)
    const p = f.props, hid = !!p.hide_3d, h = clamp(+p.render_height || 0, 0, 1000); let base = clamp(+p.render_min_height || 0, 0, 1000); if (base >= h - 0.5) base = 0;
    let cur = null;
    for (const r of f.rings) {
      if (r.length >= 4 && r[0] === r[r.length - 2] && r[1] === r[r.length - 1]) r.length -= 2;
      if (r.length < 6) continue;
      const a = area2(r);
      if (a > 0) { cur = { outer: r, holes: [], h, base, col: p.colour || null, mapped: !(h >= 4.99 && h <= 5.01 && base === 0) && h > 0, made: f.made || 0 }; (hid ? whole : items).push(cur); } else if (a < 0 && cur) cur.holes.push(r);
    }
  }
  // the famous few: one built whole takes the place of the map's blocks, the others are faced as they should be
  const marks = marksIn(where.x ?? -1, where.y ?? -1, wx, wz, E), midIn = (k, r) => { const b = boxOf([r]); return markHas(k, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2); };
  for (const k of marks) {
    const { build, over } = k.m; if (build || k.m.clear) for (const L of over ? [items] : [items, whole]) for (let i = L.length - 1; i >= 0; i--) if (!L[i].own && midIn(k, L[i].outer) && (!over || L[i].h > over)) L.splice(i, 1);
    if ((!build && !k.m.clear) || over) for (const it of items) if (!it.mark && !k.m.palace && midIn(k, it.outer)) it.mark = k.m;
    if (!build) continue;
    const s = k.m.size / kx, t = k.m.size / kz; if (k.mine) items.push({ outer: [k.u - s, k.v - t, k.u + s, k.v - t, k.u + s, k.v + t, k.u - s, k.v + t], holes: [], h: k.m.h, base: 0, col: null, mapped: true, made: 0, own: true, mark: k.m });
  }
  rests(whole, items, kx * kz, E);
  for (const k of marks) if (k.m.palace) for (const it of items) if (it.rest && midIn(k, it.outer) && area2(it.outer) / 2 * kx * kz > k.m.palace[0]) it.mark = k.m;
  const all = items.length, kept = [];
  for (const it of items) {
    const r = it.outer, n = r.length / 2; let { x0, y0, x1, y1 } = boxOf([r]);
    const w = it.made || it.own ? 'me' : whose(x0, y0, x1, y1, E, M); if (w === 'other') continue;
    if (w === 'cut') {
      const c = clipBox(r, E); if (c.length < 6 || area2(c) <= 0) continue;
      const cu = cutOf(r, c, E, gx, gy); it.cut = true; it.seed = cu ? cu.key : 0.5; it.px = cu ? cu.px : (x0 + x1) / 2; it.py = cu ? cu.py : (y0 + y1) / 2;
      it.outer = c; it.holes = it.holes.map((hl) => clipBox(hl, E)).filter((hl) => hl.length >= 6 && area2(hl) < 0);
    }
    let sx = 0, sy = 0; for (let i = 0; i < r.length; i += 2) { sx += r[i]; sy += r[i + 1]; }
    it.x0 = x0; it.y0 = y0; it.x1 = x1; it.y1 = y1; it.ux = sx / n; it.uy = sy / n; it.pm = 0;
    if (it.seed == null) it.seed = ih(Math.round(gx + it.ux), Math.round(gy + it.uy));
    kept.push(it);
  }
  if (!kept.length) return null;
  // --- each one's size and shape, in metres from the tile's middle
  for (const it of kept) {
    const r = it.outer; let P = new Array(r.length);
    for (let i = 0; i < r.length; i += 2) { P[i] = r[i] * kx - hx; P[i + 1] = r[i + 1] * kz - hz; }
    // (what is put back of a building drawn in parts stands a hand's breadth inside its outline, behind the parts)
    if (!it.cut) { P = tidy(P); if (it.rest) P = inset(P, 0.12) || P; } let per = 0, cx = 0, cz = 0; const n = P.length;
    for (let i = 0; i < n; i += 2) { cx += P[i]; cz += P[i + 1]; }
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) per += Math.hypot(P[i] - P[j], P[i + 1] - P[j + 1]);
    it.P = P; it.n = n / 2; it.cx = cx / it.n; it.cz = cz / it.n; it.hx = hx; it.hz = hz; it.region = R.name;
    it.Hs = it.holes.map((hl) => { const Q = new Array(hl.length); for (let i = 0; i < hl.length; i += 2) { Q[i] = hl[i] * kx - hx; Q[i + 1] = hl[i + 1] * kz - hz; } return Q; });
    let a = area2(P) / 2; for (const Q of it.Hs) a += area2(Q) / 2;
    it.a = Math.max(a, 0.5); it.compact = (4 * Math.PI * (area2(P) / 2)) / Math.max(per * per, 1e-6);
    it.F = frameOf(P); it.F.fill = clamp(area2(P) / 2 / (it.F.L * it.F.W), 0, 1);
    const mx = it.cut ? it.px : it.ux, my = it.cut ? it.py : it.uy; it.gx = gx + mx; it.gy = gy + my;
    it.hood = Math.floor((gx + mx) / 300) * 65537 + Math.floor((gy + my) / 300); it.pull = pullAt(mx * kx - hx, my * kz - hz);
  }
  // --- walls shared with a neighbour (the same two corners in both outlines), and who that is
  // (corners are numbered; two outlines that share one have the same number there)
  const corners = new Map(), owner = [], shared = [], edges = new Map();
  kept.forEach((it, i) => {
    const P = it.P, n = P.length / 2, id = (it.ids = new Uint32Array(n)); it.side = new Uint8Array(n); it.mate = new Array(n).fill(null);
    for (let j = 0; j < n; j++) { const q = (Math.round((P[j * 2] + hx) * 25) + 4096) * 262144 + Math.round((P[j * 2 + 1] + hz) * 25) + 4096; let c = corners.get(q); if (c === undefined) { corners.set(q, (c = owner.length)); owner.push(i); shared.push(false); } else if (owner[c] !== i) shared[c] = true; id[j] = c; }
  });
  for (const it of kept) {
    const id = it.ids, n = id.length;
    for (let i = 0; i < n; i++) { const a = id[i], b = id[(i + 1) % n]; if (!shared[a] || !shared[b]) continue; const k = Math.min(a, b) * 67108864 + Math.max(a, b), o = edges.get(k); if (o) { if (o.it !== it) { it.mate[i] = o.it; o.it.mate[o.i] = it; } } else edges.set(k, { it, i }); }
  }
  for (const it of kept) {
    const P = it.P, n = P.length / 2; let len = 0, per = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(P[j * 2] - P[i * 2], P[j * 2 + 1] - P[i * 2 + 1]); per += l; if (it.mate[i]) len += l; }
    it.party = len / Math.max(per, 1e-6);
  }
  // --- how built-up it is round about, and how tall what has been measured there is
  const GN = 16, cov = new Float32Array(GN * GN), tall = new Float32Array(GN * GN), hs = new Float32Array(GN * GN), hn = new Float32Array(GN * GN), cellOf = (it) => clamp(Math.floor((it.uy / E) * GN), 0, GN - 1) * GN + clamp(Math.floor((it.ux / E) * GN), 0, GN - 1);
  for (const it of kept) { const c = cellOf(it); cov[c] += it.a; if (it.mapped && !it.whole) { const h = it.h - it.base; tall[c] = Math.max(tall[c], h); if (it.a > 60 && h < 60) { hs[c] += h; hn[c]++; } } }
  const cellA = (wx / GN) * (wz / GN), dens = new Float32Array(GN * GN), tallN = new Float32Array(GN * GN), nearH = new Float32Array(GN * GN), nearN = new Float32Array(GN * GN);
  for (let y = 0; y < GN; y++) for (let x = 0; x < GN; x++) {
    let s = 0, w = 0, t = 0, h = 0, m = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= GN || Y >= GN) continue; const c = Y * GN + X, ww = u || v ? 0.6 : 1; s += Math.min(cov[c] / cellA, 1) * ww; w += ww; t = Math.max(t, tall[c] * (u || v ? 0.7 : 1)); h += hs[c] * ww; m += hn[c] * ww; }
    const c = y * GN + x; dens[c] = s / w; tallN[c] = t; nearN[c] = m; nearH[c] = m ? h / m : 0;
  }
  // --- the land each stands on
  const lands = [];
  for (const f of feats.landuse || []) { const c = LAND[f.props.class]; if (c && f.type === 3) lands.push({ c, rings: f.rings, ...boxOf(f.rings) }); }
  lands.sort((a, b) => a.c - b.c);
  const within = (L, x, y) => { if (x < L.x0 || x > L.x1 || y < L.y0 || y > L.y1) return false; let c = false; for (const r of L.rings) if (inside(r, x, y)) c = !c; return c; };
  const landAt = (x, y) => { for (const L of lands) if (within(L, x, y)) return L.c; return 0; };
  const fields = [];
  for (const f of feats.aeroway || []) if (f.type === 3 && /^(aerodrome|apron|heliport)$/.test(f.props.class || '')) fields.push({ rings: f.rings, ...boxOf(f.rings) });
  // --- the markers inside each (a building drawn as parts: a marker in its whole outline counts for every part)
  const CELL = 256, GW = Math.ceil((E + 2 * M) / CELL), grid = new Map();
  const cells = (x0, y0, x1, y1, f) => { for (let y = Math.max(Math.floor((y0 + M) / CELL), 0); y <= Math.min(Math.floor((y1 + M) / CELL), GW - 1); y++) for (let x = Math.max(Math.floor((x0 + M) / CELL), 0); x <= Math.min(Math.floor((x1 + M) / CELL), GW - 1); x++) f(y * GW + x); };
  kept.forEach((it) => { if (!it.cut) cells(it.x0, it.y0, it.x1, it.y1, (c) => { let g = grid.get(c); if (!g) grid.set(c, (g = [])); g.push(it); }); });
  for (const w of whole) {
    const r = w.outer, { x0, y0, x1, y1 } = boxOf([r]);
    w.x0 = x0; w.y0 = y0; w.x1 = x1; w.y1 = y1; w.pm = 0; w.hmax = 0; w.a = (area2(r) / 2) * kx * kz;
    // where all its parts stand, and their one number: from the cut where a tile's edge crosses it (so both tiles agree)
    const cu = whose(x0, y0, x1, y1, E, M) === 'cut' ? cutOf(r, clipBox(r, E), E, gx, gy) : null;
    if (cu) { w.seed = cu.key; w.px = cu.px; w.py = cu.py; w.reach = 0; }
    else {
      w.P = r.map((v, i) => (i & 1 ? v * kz - hz : v * kx - hx)); w.reach = Math.hypot((x1 - x0) * kx, (y1 - y0) * kz) / 2;
      w.px = (x0 + x1) / 2; w.py = (y0 + y1) / 2; w.seed = ih(Math.round(w.h * 8) + Math.round(w.base * 8) * 4099, Math.floor((gx + w.px) / 1024) * 65536 + Math.floor((gy + w.py) / 1024)); }
  }
  const note = (t, code) => { if (code >= 20) { if (code === 20) t.shop = true; else if (code === 21) t.off = true; else t.live = true; } else t.pm |= 1 << code; };
  for (const f of feats.poi || []) {
    if (f.type !== 1 || !f.rings.length) continue;
    const code = markerKind(f.props.class, f.props.subclass); if (!code) continue;
    const x = f.rings[0][0], y = f.rings[0][1], g = grid.get(Math.floor((y + M) / CELL) * GW + Math.floor((x + M) / CELL));
    if (g) for (const it of g) if (x >= it.x0 && x <= it.x1 && y >= it.y0 && y <= it.y1 && inside(it.outer, x, y) && !it.holes.some((h) => inside(h, x, y))) note(it, code);
    for (const w of whole) if (x >= w.x0 && x <= w.x1 && y >= w.y0 && y <= w.y1 && inside(w.outer, x, y)) note(w, code);
  }
  // --- which walls face the street, and which the back
  const roads = new Streets(feats.transportation, E), perM = 1 / kx;
  for (const it of kept) {
    const P = it.P, n = P.length / 2; let any = false, best = 0, bi = -1; const f = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (it.mate[i]) continue;
      const j = (i + 1) % n, dx = P[j * 2] - P[i * 2], dz = P[j * 2 + 1] - P[i * 2 + 1], l = Math.hypot(dx, dz); if (l < 1.5) continue;
      f[i] = roads.faces(((P[i * 2] + P[j * 2]) / 2 + hx) / kx, ((P[i * 2 + 1] + P[j * 2 + 1]) / 2 + hz) / kz, dz / l, -dx / l, 38 * perM); const s = f[i] * Math.min(l, 20); if (s > best) { best = s; bi = i; } if (f[i] > 0) any = true;
    }
    const big = it.a > 1500 || it.kindBig, fx = bi < 0 ? 0 : P[((bi + 1) % n) * 2 + 1] - P[bi * 2 + 1], fz = bi < 0 ? 0 : -(P[((bi + 1) % n) * 2] - P[bi * 2]), fl = Math.hypot(fx, fz) || 1; it.front = bi;
    for (let i = 0; i < n; i++) {
      if (it.mate[i]) { it.side[i] = ROLE.PARTY; continue; }
      if (!any) { it.side[i] = ROLE.ANY; continue; }
      const j = (i + 1) % n, dx = P[j * 2] - P[i * 2], dz = P[j * 2 + 1] - P[i * 2 + 1], l = Math.hypot(dx, dz) || 1, c = (dz * fx - dx * fz) / (l * fl);
      it.side[i] = i === bi || (f[i] > 0.25 && (big || c > 0.7 || f[i] > 0.5)) ? ROLE.FRONT : c < -0.6 ? ROLE.REAR : c > 0.7 ? ROLE.FRONT : ROLE.SIDE;
    }
  }
  // --- what each is, and how it is dressed
  for (const it of kept) {
    const c = cellOf(it); it.dens = dens[c]; it.tallNear = tallN[c]; it.nearH = nearH[c]; it.nearN = nearN[c]; it.c = c;
    const qx = it.cut ? it.px : it.ux, qy = it.cut ? it.py : it.uy;
    it.lu = landAt(qx, qy); it.air = fields.some((L) => within(L, qx, qy)); it.rural = it.dens < 0.02 && !it.lu;
    if (it.cut) { it.pm = 0; it.shop = it.off = it.live = false; }
    for (const w of whole) if (qx >= w.x0 && qx <= w.x1 && qy >= w.y0 && qy <= w.y1 && inside(w.outer, qx, qy)) { it.whole = w; if (it.mapped) w.hmax = Math.max(w.hmax, it.h); break; }
  }
  // the parts of mosques, churches and temples: what each stands on, and whether anything stands on it
  const holy = new Map(); for (const it of kept) { const w = it.cut ? null : it.mark?.sacred ? it.mark : it.whole && it.whole.pm & 14 && !(it.whole.pm & 0x430) && it.whole.a < 26000 ? it.whole : null; if (!w) continue; let l = holy.get(w); if (!l) holy.set(w, (l = [])); l.push(it); }
  for (const [w, l] of holy) { let hued = 0; for (const q of l) hued += q.col ? q.a : -q.a; hued = hued > 0 && w.pm & 2; for (const it of l) {
    it.hued = hued;
    it.sacred = w.sacred || (w.pm & 4) ? w.sacred || 2 : w.pm & 2 ? 1 : 3; it.over = false; it.under = it.load = 0;
    for (const q of l) if (q !== it) { if (q.base >= it.h - 0.6 && q.h > it.h + 0.5 && inside(it.outer, q.ux, q.uy)) { it.over = true; it.load = Math.max(it.load, q.a / it.a); } if (q.h <= it.base + 0.6 && q.base < it.base - 0.5 && inside(q.outer, it.ux, it.uy) && q.a < it.a * 3) it.under = Math.max(it.under, it.base); }
  } }
  let bad = 0; const mean = new Float32Array(GN * GN);
  for (const it of kept) {
    // a part of a building drawn in parts: dressed as the whole is, by the height of its tallest part
    const w = it.whole;
    if (w) { it.seed = w.seed; it.top = w.hmax; it.wa = w.a; if (!it.cut) { it.pm |= w.pm; it.shop ||= w.shop; it.off ||= w.off; it.live ||= w.live; } }
    try { it.kind = classify(it); it.d = dress(it, R); } catch (e) { it.kind = K.GEN; it.d = plainDress(it); bad++; if (buildings.loud) console.warn(e); }
    if (it.mark) faced(it, least);
    // how big it looks from the air, in metres (one cut by the tile's edge is large, and both parts must agree)
    if (it.front >= 0 && !it.cut && it.side[it.front] === ROLE.FRONT) { const P = it.P, i = it.front, j = (i + 1) % it.n, nb = Math.round(Math.hypot(P[j * 2] - P[i * 2], P[j * 2 + 1] - P[i * 2 + 1]) / it.d.bay), g = it.d.gnd === GND.GARAGE; it.side[i] = g && nb >= 3 ? ROLE.GARAGE : ROLE.MAIN; if (g && nb < 3) it.d.gnd = GND.DOOR; } else if (it.d.gnd === GND.GARAGE) it.d.gnd = GND.DOOR;
    it.reach = it.whole && !it.cut ? it.whole.reach : 0; if (!it.cut && !it.whole) for (let i = 0; i < it.P.length; i += 2) it.reach = Math.max(it.reach, Math.hypot(it.P[i] - it.cx, it.P[i + 1] - it.cz));
    it.score = Math.max(it.d.top * 1.15, it.cut ? 40 : Math.sqrt(it.a) * 0.9);
    mean[it.c] += it.a * Math.min(it.d.wall, 90);
  }
  // Kilometres off the slope of an attic is thinner than a dot of the picture: the walls go up most of the way in its
  // place. (In a town like Paris that is a third of all there is to hold.)
  if (least >= 13) for (const { d, mark } of kept) if (d.form === 'inset' && !d.set && !mark) { d.form = 'flat'; d.wall += d.rise * 0.6; d.roof = d.deckC || d.roof; d.cover = d.flatCover; d.chim = d.dorm = 0; }
  // how high the walls opposite stand, for the shade in the street; how high each neighbour goes where walls are shared
  for (const it of kept) {
    // (the parts of one building, and a tower among low houses, do not turn blank walls to what they stand against)
    for (let i = 0; i < it.n; i++) { const m = it.mate[i]; if (m && ((m.whole && m.whole === it.whole) || (it.d.wall > 28 && m.d.wall < it.d.wall * 0.85))) it.side[i] = ROLE.ANY; }
    const c = it.c; it.d.canyon = Math.min((mean[c] / Math.max(cov[c], 1)) * clamp(dens[c] * 2.4, 0, 1), 200);
    if (it.party > 0) it.cover = Array.from(it.mate, (m) => (m && !m.cut && m.score > it.score * 0.6 && m.base <= 0.5 && it.base <= 0.5 ? m.d.wall : -99));
  }
  if (tone) for (const it of kept) { if (it.score < least || it.mark) continue; const t = tone(it, kx, kz, hx, hz); if (t) { const d = it.d; if (d.cover === COVER.COPPER || d.form === 'bowl' || it.kind === K.CANOPY) continue; d.roof = t; if (d.form === 'inset') d.deckC = t; recover(d, t, R); } }
  const list = least > 0 ? kept.filter((it) => it.score >= least) : kept;
  if (!list.length) return null;
  list.sort((a, b) => b.score - a.score || a.seed - b.seed);
  for (const it of list) if (it.cut) it.reach = 0;
  // --- the triangles, the largest building first
  let guess = 0; for (const it of list) guess += it.n * 9 + 24;
  const o = new Out(guess), bits = kit ? new Bits(wx, wz) : null, count = list.length, ends = new Uint32Array(count), scores = new Float32Array(count), lines = new Uint32Array(count + 1), spot = new Float32Array(count * 3), feet = [], feetAt = new Uint32Array(count + 1), kinds = new Uint8Array(count);
  list.forEach((it, bi) => {
    const v0 = o.n, i0 = o.ni, s0 = o.ns, back = () => { o.n = v0; o.ni = i0; o.ns = s0; o.fresh = true; };
    if (least >= 6 && !it.cut) coarser(it, least * 0.05);
    try { emit(o, it); }
    catch (e) { back(); bad++; if (buildings.loud) console.warn(e); try { it.d = plainDress(it); it.d.canyon = 8; it.cover = null; emit(o, it); } catch (e2) { back(); } }
    if (bits && !it.cut && !it.d.plain && s0 < 65535) { bits.sid = s0; try { trimmings(bits, it, R); } catch (e) { bad++; if (buildings.loud) console.warn(e); } }
    let reach = 0, fx = it.cx, fz = it.cz; const w = it.whole;
    if (w || it.cut) { fx = ((w ? w.px : it.px) + 8) * kx - hx; fz = ((w ? w.py : it.py) + 8) * kz - hz; reach = w && !it.cut && w.P ? w.reach : 24; }        // (8 units in from the cut: not on the edge itself)
    else reach = it.reach;
    footing(it, fx, fz, reach, feet); feetAt[bi + 1] = feet.length / 2;
    ends[bi] = o.ni; scores[bi] = it.score; lines[bi] = s0; spot[bi * 3] = fx; spot[bi * 3 + 1] = fz; spot[bi * 3 + 2] = reach; kinds[bi] = it.kind;
  });
  lines[count] = o.ns;
  if (kit) return { ...bits.pack(), ...rims(list), count, bad };
  const n = o.n, T = o.table(), index = n < 65536 ? Uint16Array.from(o.idx.subarray(0, o.ni)) : o.idx.slice(0, o.ni);
  return { a: o.a.slice(0, n * 4), b: o.b.slice(0, n * 4), c: o.c.slice(0, n * 2), style: T.data, styleW: T.width, styleH: T.height, index, ends, scores, lines, spot, base: Float32Array.from(list, (it) => (it.own && it.mark.sea ? SEA : it.base > 0.5 ? it.base : 0)), deep: Float32Array.from(list, (it) => skirt(it.reach)), feet: Float32Array.from(feet), feetAt, kinds, made: madeUp(list), lo: o.lo, hi: o.hi, count, all, bad };
}
