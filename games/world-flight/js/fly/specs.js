// specs.js — the aircraft as numbers. Runs in Node too; no drawing in here.
//
// Every figure is marked: PUBLISHED (with where it is from), FITTED (chosen so that the whole model gives a published
// result, named beside it) or EST (my estimate, from geometry and the usual textbook methods; not test data).
// Sources: [NASA] Sim & Curry, "Flight-Determined Aerodynamic Derivatives of the AD-1 Oblique-Wing Research Airplane",
// NASA TP-2223 (table 2 and the figures). [FAdeA] Productos Aeronáuticos, pp. 44-45. [WK] the aircraft's encyclopaedia
// pages (dimensions and performance as published there). The SR-71's are in ../sr/aero.js, the YB-49's in ../yb/aero.js.
//
// Axes: x ahead, y to starboard, z up here (metres from the centre of gravity); aero.js turns z over.
//
// What the fields of `aero` mean
//   a slope of the lift curve (per rad), a0 angle of zero lift, k drag due to lift, stall angle from zero lift at which a
//   piece of wing lets go, soft how gradually, hyst how much lower it takes hold again, tau what a radian of control
//   surface is worth in radians of incidence, eps downwash at the tail per unit of lift coefficient.
const D2R = Math.PI / 180;
export { SR71 } from '../sr/aero.js';
export { YB49 } from '../yb/aero.js';

// Payen Pa 49B: a tailless delta, 5.16 m across, one Turbomeca Palas. PUBLISHED [WK]: span 5.16, length 5.10, empty
// 457 kg, loaded 650, 1.5 kN, 500 km/h flat out, 5.8 m/s first climb, leading edge swept 55 degrees, elevators inboard and
// ailerons outboard, the rudder split into an air brake. The wing area is printed there as "11,250"; read as 11.25 m2.
export const SPEC = {
  mass: 640, S: 11.25, span: 5.16, gearH: 1.16, dry: 532,        // dry: empty and a pilot
  aStall: 23 * D2R, aMax: 17.5 * D2R, vStall: 31, vMost: 139, yMost: 8500,     // aMax: as far as easy flying will pull; vStall (m/s): what its speeds are measured in; vMost: the most it takes over with from a faster aircraft, here its PUBLISHED top speed; yMost (m): as high as it takes over, here its PUBLISHED ceiling
  thrust: 1569, CD0: 0.0092, k: 0.28, lapse: 0.0013,             // (fx.js works out the top speed from these)
  pMax: 2.3, qMax: 1.05, rMax: 0.45, nMax: 6.5, nMin: -2.5,
  qRef: 0.5 * 1.225 * 62 * 62, bankEasy: 62 * D2R, easyKa: 5, easyLead: 0.17, rotMax: 13, rotV: [26, 38],
  pullAt: 130, pullThin: 1.6,                                     // km/h, see pullSpeed in flight.js. pullThin EST: with less it hops and comes down again from high airfields
  // easy flying gives the engine what the game always did, so that a climb over the towers does not take all day
  boost: 1.31,
  engines: [{ y: 0, z: 0, H: 210 }],                              // H: spin of the shaft, kg m2/s, clockwise from behind. EST
  I: { xx: 330, yy: 740, zz: 980, xz: 18 },                       // EST from the masses of the wing, engine, pilot and fuel
  travel: { up: 20, stop: 16.8, dn: 16, ail: 17, rud: 22, rate: 110 },        // degrees and degrees a second. EST (the joints of the model)
  feel: { ease: 0.35, pitch: 4000, roll: 3600, yaw: 2200 },                   // dynamic pressure (Pa) above which the pilot's arm no longer gives full travel. EST
  wheels: { nose: [2.27, 0, 0.055], main: [-0.23, 1.005, 0.06], travel: 0.22, steer: 28, tail: 16.5, tailX: -2.3, tip: [-1.0, 2.55, 0.1], nosePt: [2.9, 0, -0.35] },
  aero: {
    cbar: 2.55, AR: 2.37, tan2: 0.4, qRef: 2400,
    wing: { a: 2.6, a0: 0, sweep: 38 * D2R, k: 0.28, CDp: 0.0050, x: -0.21, z: 0.0, Cm0: 0.014, CLflat: 0.95, CD90: 1.25, kv: 1.0,
      hyst: 0.05, soft: 0.030, stallNeg: 21 * D2R, cpShift: 0.7, tauA: 0.36, xa: -1.0, ground: 0.12, dihedral: 0.01,
      elevon: { tau: 0.42, x: -1.15 },
      inner: { w: 0.58, eta: 0.25, dx: 0.40, stall: 26.5 * D2R }, outer: { w: 0.42, eta: 0.65, dx: -0.552, stall: 23.5 * D2R } },
    fin: { S: 1.55, x: -1.75, z: 0.95, a: 2.3, tau: 0.42, stall: 24 * D2R, shade: 0.45, from: 0.3 },
    body: { CD0: 0.0038, CDb: 0.35, CN: 0.25, CY: 0.14, Cma: 0.09, Cnb: -0.028, Cmq: -0.9, Clp: -0.03, Cnr: -0.05 },
    brakeCD: 0.05,
  },
};

// NASA AD-1: a straight-winged little jet whose wing turns on a pivot, right tip forward, by up to 60 degrees.
// PUBLISHED [NASA]: span 9.80 m, area 93 sq ft, mean chord 0.88 m, tail 2.40 m2, fin 1.30 m2, 6450 N empty, 9540 N loaded,
// two engines of 979 N, elevator 25 up and 15 down, ailerons and rudder 25 either way, 6 g; nose wheel off at 60 kt,
// flying at 85 kt, best climb 110 kt at 300 m a minute, touching down at 80 kt, slowest level flight about 62 kt straight and
// 75 kt turned, best lift to drag 13 straight and 7 turned, the tail touches the runway at 7.5 degrees.
export const AD1 = {
  mass: 940, S: 8.64, span: 9.8, gearH: 0.50, dry: 748,
  aStall: 15 * D2R, aMax: 10.5 * D2R, vStall: 33, vMost: 90, yMost: 10000,                        // vMost: the PUBLISHED limit [NASA], 175 kt; yMost: EST, as high as this one holds its height
  thrust: 1958, CD0: 0.0335, k: 0.043, lapse: 0.0013, sweepCD: -0.002, sweepK: 0.105,
  pMax: 1.9, qMax: 0.95, rMax: 0.42, nMax: 5.5, nMin: -2.0,
  qRef: 0.5 * 1.225 * 58 * 58, bankEasy: 60 * D2R, easyKa: 5, easyLead: 0.17,
  sweepV: [68, 112],                                              // speeds (m/s) between which the wing turns by itself
  rotMax: 6.4, rotV: [28, 40], pullAt: 150, pullThin: 0.8,
  boost: 1.63,                                                    // keeps the game's thrust for its weight now that it weighs what it did
  engines: [{ y: -0.66, z: 0.0, H: 45 }, { y: 0.66, z: 0.0, H: 45 }],                       // H: EST
  I: { xx: 227, wing: 693, yy: 3230, zz: 4150, xz: 60 },          // FITTED to [NASA]: about the long axis 920 straight and 400 turned, 340 between the axes at 45 degrees; yaw and xz terms EST
  travel: { up: 25, stop: 16.5, dn: 15, ail: 25, rud: 25, rate: 90 },
  feel: { ease: 0.6, pitch: 1150, roll: 2300, yaw: 1800 },                   // [NASA] says light like a glider's below 100 kt; the numbers are EST
  wheels: { nose: [3.79, 0, 0.045], main: [-0.28, 0.47, 0.05], travel: 0.17, steer: 25, tail: 7.5, tailX: -4.6, tip: [-0.5, 4.75, -0.42], nosePt: [5.4, 0, -0.2] },
  // Flaps (the real AD-1 had none: asked for here). Two notches, 15 and 30 degrees; 2.6 s to travel. They come down at any
  // speed: over 230 km/h (vMax) the air takes the extra lift off them, so they do not throw the nose up, and all of their
  // drag is left, which slows the aircraft to where they work.
  flap: { steps: 2, deg: 30, vMax: 64, time: 2.6 },
  aero: {
    cbar: 0.88, AR: 11.1, tan2: 0, qRef: 2060,
    wing: { a: 4.95, a0: -4 * D2R, sweep: 0, k: 0.0425, CDp: 0.0095, x: 0.10, z: 0.43, Cm0: -0.045, CLflat: 0.95, CD90: 1.4,
      hyst: 0.055, soft: 0.022, stallNeg: 11 * D2R, cpShift: 1, tauA: 0.136, xa: -0.42, ground: 0.07, dihedral: 0,
      // turned: PUBLISHED slope and zero-lift angle [NASA]; drag FITTED to the lift-to-drag of 7; bend FITTED to the change of
      // moment at 2.1 g; x (how far the lift moves ahead) FITTED to the pitching moment, and the shift to one side to the rolling
      // moment, measured with the wing turned; the side force is what simple sweep theory gives, times 0.6 to agree with the measured one
      oblique: { max: 60 * D2R, a: 2.75, a0: -1 * D2R, k: 0.150, W: 9540, bend: 0.0155, qMax: 3300, piv: 0.195, x: 0.40, side: 0.6, tip: 2.2 * D2R, stall: 5.0 * D2R },
      inner: { w: 0.58, eta: 0.28, stall: 19.2 * D2R, twist: 0.6 * D2R }, outer: { w: 0.42, eta: 0.72, stall: 20.2 * D2R, twist: -0.9 * D2R } },
    tail: { S: 2.40, x: -4.60, z: 0.10, a: 2.35, tau: 0.46, i: -1.0 * D2R, eps: 0.070, epsFlap: 0, stall: 19 * D2R, wake: 0.35, wakeW: 0.45 },
    fin: { S: 1.30, x: -4.35, z: 0.72, a: 1.9, tau: 0.25, stall: 20 * D2R, shade: 0.55 },
    body: { CD0: 0.0215, CDb: 0.55, CN: 0.35, CY: 0.22, Cma: 0.95, Cnb: -0.047, Cmq: -1.5, Clp: -0.03, Cnr: -0.012 },
    flap: { CL: 0.44, CD: 0.042, Cm: 0.12, vMax: 64, stall: 1.5 * D2R },
    brakeCD: 0.05,
  },
  hit: [[0, -0.3, -6.2], [0, 1.5, 4.5], [4.7, 0.4, 0.55], [-4.7, 0.4, 0.55]],
};

// FMA I.Ae. 33 Pulqui II: swept wing at the shoulder, tailplane on top of the fin. PUBLISHED: 25.1 m2, 10.6 m, 5550 kg
// loaded, Nene of 22.2 kN [FAdeA]; 1080 km/h at 6000 m, 25.5 m/s climb, 15 000 m [WK]. Reported by those who flew it [WK]:
// sideways instability above 700 km/h, tips that let go before the roots and drop a wing without warning, and a stall at
// high angles that the tail, blanked by the wing, cannot get it out of. Here it wallows for a long time after a kick
// (a lightly damped Dutch roll, least damped fast and high) but does not run away. No stall speed and no runway lengths are
// published; what the tests print for them is the model's own.
export const PULQUI = {
  mass: 5550, S: 25.1, span: 10.6, gearH: 1.68, airStart: 152,
  aStall: 17.5 * D2R, aMax: 13.5 * D2R, vStall: 56, vMost: 280, yMost: 15000,                       // vMost: EST; yMost: PUBLISHED ceiling
  thrust: 22230, CD0: 0.0148, k: 0.083, lapse: 0.00055,
  pMax: 2.22, qMax: .93, rMax: .38, nMax: 7.4, nMin: -3.0,
  qRef: .5 * 1.225 * 106 * 106, bankEasy: 67 * D2R, easyKa: 4.5, easyLead: .17,
  rotMax: 11, rotV: [41, 61], pullAt: 218,
  boost: 1,
  engines: [{ y: 0, z: 0, H: 9500 }],                             // H: EST, a double-sided impeller of 0.7 m at 12 300 rpm
  I: { xx: 8200, yy: 24000, zz: 31000, xz: 500 },                 // EST from other swept fighters of its weight and length
  travel: { up: 22, stop: 17, dn: 14, ail: 20, rud: 24, rate: 95 },         // EST (the joints of the model)
  feel: { ease: 0.55, pitch: 11000, roll: 9500, yaw: 5200 },                   // EST
  wheels: { nose: [3.78, 0, 0.09], main: [-0.18, 1.217, 0.10], travel: 0.30, steer: 30, tail: 14, tailX: -4.6, tip: [-2.74, 5.2, -0.2], nosePt: [5.4, 0, -0.25], belly: [[2, 0, -0.62], [-2.5, 0, -0.62]] },
  flap: { steps: 2, deg: 40, vMax: 91, time: 3.0 },
  retract: { time: 3.7, extendSpeed: 96 },
  aero: {
    cbar: 2.5, AR: 4.48, tan2: 0.55, qRef: 6880,
    wing: { a: 3.45, a0: -0.6 * D2R, sweep: 38 * D2R, k: 0.088, CDp: 0.0058, x: 0.12, z: 0.35, Cm0: -0.010, CLflat: 1.0, CD90: 1.3,
      hyst: 0.06, soft: 0.022, stallNeg: 13 * D2R, cpShift: 1, tauA: 0.24, xa: -0.95, ground: 0.09, dihedral: 0,
      inner: { w: 0.58, eta: 0.25, dx: 0.747, stall: 21 * D2R, twist: 0.5 * D2R }, outer: { w: 0.42, eta: 0.65, dx: -1.03, stall: 18.2 * D2R, twist: -0.7 * D2R } },
    tail: { S: 4.1, x: -5.35, z: 1.70, a: 3.1, tau: 0.46, i: -0.8 * D2R, eps: 0.082, epsFlap: 0.02, stall: 20 * D2R, wake: 0.86, wakeW: 0.62, roll: 0.05 },
    fin: { S: 3.7, x: -4.45, z: 1.25, a: 2.4, tau: 0.30, stall: 21 * D2R, shade: 0.6 },
    body: { CD0: 0.0078, CDb: 0.6, CN: 0.4, CY: 0.18, Cma: 0.30, Cnb: -0.075, Cmq: -1.0, Clp: -0.02, Cnr: 0 },
    flap: { CL: 0.50, CD: 0.049, Cm: 0.21, vMax: 91, stall: 2.0 * D2R },
    wave: { M: 0.905, CD: 0.030 }, gearCD: 0.021, gearZ: 0.4, brakeCD: 0.059,
  },
  hit: [[0, .1, -5.56], [0, 1.76, 5.87], [0, .06, 4.24], [5.27, .19, 2.74], [-5.27, .19, 2.74]],
};
