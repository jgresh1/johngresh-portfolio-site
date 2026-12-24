// aero.js — the Northrop YB-49 as numbers, and what the air does to it. Runs in Node too; no drawing in here.
//
// A flying wing with eight jets: no tail, no body, four small fins, and rudders at the wing tips that split open and drag
// that tip back. So the sum in ../fly/aero.js, made of a wing, a tail and a fin, does not fit it; it gets its own.
//
// PUBLISHED: sizes, weights, stability and control coefficients from NASA CR-181806 (which reprints Northrop's reports A-88 and
// A-119 of the 1940s); speeds and limits from the pilot's handbook AN 01-75FJA-1 (Feb 1949) and the Air Force's sheet of
// 20 Dec 1949; how the air near the ground takes drag off a wing, Wieselsberger's formula (NACA TM 77).
// FITTED: zero-lift drag, to the climbs and speeds on that sheet. EST: marked where it stands.
// (Collected with their page numbers in the notes of the YB-49 page, refs/06-flight.md and refs/09.)
//
// Axes: x ahead, y to starboard, z down, metres from the centre of gravity, which lies at 25.3 % of the mean chord.
import { EightJets } from './plant.js';
const D = Math.PI / 180, R = 180 / Math.PI;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const AREA = 371.6, SPAN = 52.43, CHORD = 7.988, MASS = 60586;

export const YB49 = {
  eight: true, mass: MASS, S: AREA, span: SPAN, gearH: 3.198, airStart: 130, dry: 42726,          // the weight the published climbs are for: 42,726 kg ready to fly with its crew, the rest fuel
  aStall: 20 * D, aMax: 17.3 * D, vStall: 44, flapV: 0.034, flapStall: 2.4 * D,        // vStall: PUBLISHED at this weight (42.5 m/s with the landing flaps: flapV is the share they take off); flapStall: how much sooner it lets go with them
  vMost: 168, mMost: 0.68, yMost: 13000,                         // just inside the PUBLISHED limits: 177 m/s at sea level, Mach 0.70; it climbs to 13,780 m
  thrust: 142320, CD0: 0.0112, k: 0.0539, lapse: 0.0006,         // (fx.js works out the top speed from these)
  pMax: 0.5, qMax: 0.24, rMax: 0.16, nMax: 2.6, nMin: 0.05,      // the sheet allows 2.0 g at 96,866 kg; at this weight the same load on the wing is 3.2. EST: a careful pilot's share of it
  qRef: 0.5 * 1.225 * 84 * 84, bankEasy: 48 * D, bankMost: 57 * D, easyKa: 3.6, easyLead: 0.6, pitchK: 0.75, yawK: 0.22, pathK: 1.0, rollK: 1.9,
  climb: [-6, 26, 0.97, 1.75],                                     // easy: the steepest path, degrees, from this at c times the stall speed to that at d times: it is heavy, and has little thrust for a zoom
  rotMax: 12.5, rotV: [45, 60], pullAt: 172, pullThin: 0.7,        // PUBLISHED: nose wheel up at 44.7 m/s, off at 51.4. Pulled a little later it goes in one movement
  pullUpS: 5,                                                    // the page says PULL UP this many seconds before the ground: from a steep fast dive it needs four and a half
  boost: 1.2,                                                    // easy flying: a fifth more thrust, or it is a long wait after every mistake
  engines: [-10.662, -9.658, -8.655, -7.652, 7.652, 8.655, 9.658, 10.662].map((y) => ({ y, z: -0.03, H: 12000 })),      // H: EST for the J35's rotor
  I: { xx: MASS * 9.27 ** 2, yy: MASS * 3.12 ** 2, zz: MASS * 9.74 ** 2, xz: 0 },          // PUBLISHED radii of gyration (the middle one inferred)
  travel: { up: 20, stop: 14, dn: 10, ail: 15, rud: 60, rate: 40 },          // elevons 20 up and 10 down as elevators and 15 more either way as ailerons, each rudder 60; rate EST
  feel: { ease: 0.7, pitch: 1900, roll: 9000, yaw: 2300 },                   // power driven, with bellows for feel: this is what the bellows let a hand do. EST
  wheels: { nose: [6.47, 0, 0.273, 3.484], main: [-0.65, 6.31, 0.248, 3.173], sit: 2.5, own: true, travel: 0.42, brake: 0.38, steer: 45, tail: 16, tailX: -6.12, tailZ: 1.57, tailY: 11.17,
    tip: [-8.82, 26.21, -0.41], nosePt: [7.28, 0, 0.2], belly: [[1.95, 0, 1.31], [-5.98, -26.21, -0.21], [-5.98, 26.21, -0.21]] },
  flap: { steps: 2, deg: 50, vMax: 71.5, time: 12 },                         // vMax PUBLISHED
  retract: { time: 14, extendSpeed: 92, below: 330, above: 390 },   // the real gear takes about a minute and may be put down below 78 m/s; here it is automatic, and must be down in time for a player who comes in fast
  hit: [[0, -0.2, -7.28], [0, -0.155, 7.13], [26.21, 0.41, 8.82], [-26.21, 0.41, 8.82], [11.17, 1.7, 6.1], [-11.17, 1.7, 6.1]],
};
export const jets = (ground, lever) => new EightJets(true, lever, !ground);

/* ---- forces and moments */
const table = (X, Y) => (x) => { const n = X.length; if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; let i = 1; while (X[i] < x) i++; return Y[i - 1] + ((Y[i] - Y[i - 1]) * (x - X[i - 1])) / (X[i] - X[i - 1]); };
// sideways, per radian, against the lift coefficient (the last point with the landing flaps down). It weathercocks only weakly,
// and hardly damps its own swing: a slow Dutch roll that takes a long time to die
const CL = [0, 0.2, 0.35, 0.53, 1.04, 1.5];
const CYb = table(CL, [-0.075, -0.08, -0.086, -0.11, -0.14, -0.15]), CNb = table(CL, [0.012, 0.013, 0.014, 0.0175, 0.035, 0.036]);
const CYr = table(CL, [0, 0, -0.002, -0.033, -0.13, -0.15]), CNr = table(CL, [-0.0075, -0.0075, -0.0075, -0.0070, -0.010, -0.011]);
const CLb = table([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.3], [-0.010, -0.015, -0.019, -0.025, -0.0315, -0.0405, -0.049, -0.054, -0.0545, -0.051, -0.042]);
const AILERON = 0.147;                                                       // per radian: PUBLISHED range 0.10 (reckoned) to 0.18; this is the tunnel's at full wheel
const SKEW = table(CL, [-0.059, -0.063, -0.069, -0.094, -0.206, -0.22]);     // adverse yaw as a share of that roll
const LIFT = 4.39, ZERO = 1.0 * D;                                           // lift per radian; angle of no lift, EST
const DE = 0.0129, DT = 0.0064, DF = 0.0086;                                 // lift per degree of elevon, tip flap, landing flap
const OUT = 0.21;                                                            // how far out the lift of one half of the wing acts, in spans

export class WingAir {
  constructor() {
    this.sep = [0, 0]; this.lop = 1;
    this.o = { X: 0, Y: 0, Z: 0, L: 0, M: 0, N: 0, CL: 0, CD: 0, lift: 0, drag: 0, stall: 0, stallL: 0, stallR: 0, buffet: 0, Lda: 1, Mde: 1, Ndr: 1, CLa: 1, clean: 1, wake: 0, alpha: 0, V: 0, Q: 0 };
  }
  reset() { this.sep.fill(0); }
  // the same call as Airframe.eval in ../fly/aero.js; s.plant is the aircraft's systems (the slots are theirs)
  eval(s, h = 0) {
    const o = this.o, P = s.plant, m = s.mach, slot = P ? P.slot : 1;
    const u = s.u - (s.gu || 0), v = s.v - (s.gv || 0), w = s.w - (s.gw || 0), p = s.p - (s.gp || 0), q = s.q, r = s.r;
    const V2 = u * u + v * v + w * w, V = Math.sqrt(V2) + 1e-6, Q = 0.5 * s.rho * V2, QS = Q * AREA;
    const al = Math.atan2(w, u), sb = clamp(v / V, -1, 1), ca = Math.cos(al), sa = Math.sin(al), b2 = SPAN / (2 * Math.max(V, 12));
    // the coefficients are given in axes that lie along the flow, not along the aircraft
    const ph = (p * ca + r * sa) * b2, rh = (r * ca - p * sa) * b2, qh = (q * CHORD) / (2 * Math.max(V, 12));
    // surfaces, degrees, trailing edge down +. The flaps on the tips go up as the landing flaps go down and carry their nose-down moment
    const blow = Math.min(1, YB49.flap.vMax ** 2 / Math.max(V2, 1)), df = 50 * s.flap * blow, dt = tipFlap(s), de = -s.de * R, da = s.da * R;
    let dR = 60 * s.brake + Math.max(s.dr, 0) * R, dL = 60 * s.brake + Math.max(-s.dr, 0) * R; const over = Math.max(dR, dL) - 60; if (over > 0) { dR -= over; dL -= over; } dL = Math.max(dL, 0); dR = Math.max(dR, 0);

    /* lift, in two halves: rolling, the one going down meets the air at a larger angle and lets go first */
    const M8 = Math.min(m, 0.8), slope = LIFT * (0.2 + 0.8 / Math.sqrt(1 - 0.846 * M8 * M8));
    const x = s.agl / SPAN, near = clamp((1 - 1.32 * x) / (1.05 + 7.4 * x)), a1 = slope * (1 + 0.16 * near);              // near: share of the drag of lift that the ground takes off (Wieselsberger); what it adds to the lift is EST
    let C = 0, lost = 0, tilt = 0, st = 0;
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1, a = al + side * 0.45 * p * b2, el = de - side * da, add = DE * de + DT * dt + DF * df;
      // PUBLISHED: 1.34 clean and 1.45 with flaps, in trim. An elevon that goes down on a wing about to let go makes it let go: there the stick works backwards
      const top = 1.462 + 0.02 * slot + 0.0040 * df + DT * dt + DE * Math.min(de, 4), at = ZERO + (top - DE * el - DT * dt - DF * df) / a1 - side * this.lop * 0.3 * D;
      const want = Math.max(1 / (1 + Math.exp(-((a - at) / D - 1.5) / 0.4)), 1 / (1 + Math.exp((a + 13 * D) / (0.6 * D))));
      if (h < 0) this.sep[j] = want; else if (h > 0) this.sep[j] += (want - this.sep[j]) * (1 - Math.exp((-h * V) / ((want > this.sep[j] ? 4 : 7) * CHORD)));
      const e = this.sep[j], lin = a1 * (a - ZERO) + add, soft = top - 0.06, full = lin > soft ? soft + (lin - soft) / (1 + (lin - soft) * 2.2) : lin, c = full * (1 - e) + 1.05 * Math.sin(2 * a) * e;
      C += 0.5 * c; tilt -= 0.5 * side * OUT * (c - lin); lost += 0.5 * side * e; st += 0.5 * e;
      if (j) o.stallR = e; else o.stallL = e;
    }
    if (h > 0) { if (st > 0.35) this._was = true; else if (st < 0.02 && this._was) { this._was = false; this.lop = -this.lop; } }        // which wing goes first is not the same every time

    /* drag */
    const Mcr = 0.670 - 0.063 * C - 0.063 * Math.max(C - 0.35, 0), k = Math.min(m / Mcr, 1.25), k2 = k ** 10, rise = 1 + 0.08 * k2 + 0.01 * k2 * k2 + 0.001 * k2 ** 5;
    const plate = 1.5 * sa * sa;
    const CD = (0.01119 - 0.001494 * C + 0.0539 * C * C * (1 - near) + 0.000058 * de * de) * rise + 0.019 * s.gear + 0.0014 * 50 * s.flap + 0.017 * (dL + dR) * D + 0.0025 * slot + st * plate + 0.14 * sb * sb;        // flaps EST

    /* pitch. The wing is only just stable (5 % of the chord), and less and less so slow: past this lift the nose wants up by itself */
    const from = 0.7 + 0.2 * slot, up = 0.083 * Math.max(0, Math.min(C, 1.45) - from) ** 2 * (1 - st), dip = h > 0 && P && !P.slotUp && slot > 0 ? -0.006 * 4 * slot * (1 - slot) : 0;        // PUBLISHED: as the slots shut the nose drops, and comes back. How much: EST
    const hold = 1 - 0.55 * st;
    const Cm = 0.013 - 0.050 * C - 0.0046 * de * hold - 0.0025 * dt - 0.0010 * df + 0.011 * s.gear - 1.56 * qh + up + dip - 0.005 * near * C
      - st * (0.05 * Math.sign(al) + 0.16 * sa * Math.abs(sa)) - 0.10 * Math.max(0, m - 0.70);                          // past the stall the nose drops; how hard, and what the ground does: EST

    /* sideways */
    const c = clamp(C, 0, 1.4), den = Math.sqrt(Math.max(0.3, 1 - m * m)) + 0.0012 * (Q / 47.88), gone = 1 - 0.6 * st, dr = (dR - dL) * D, foot = 0.007 * (1 + 0.6 * clamp((c - 0.6) / 0.5));
    const roll = AILERON * (1 - 0.5 * st), CY = CYb(c) * sb + (-0.0205 + 0.3205 * c) * ph + CYr(c) * rh;
    const Cl = CLb(c) * gone * sb - (0.391 / den) * ph + ((0.235 * c) / den) * rh + roll * da * D + tilt;
    const Cn = CNb(c) * gone * sb + (0.0009 - 0.0775 * c) * ph + CNr(c) * rh + AILERON * SKEW(c) * da * D + foot * dr + lost * plate * OUT;

    const uw = Math.hypot(u, w) + 1e-6, lift = QS * C, drag = QS * CD;
    o.X = (lift * w) / uw - (drag * u) / V; o.Z = (-lift * u) / uw - (drag * w) / V; o.Y = QS * CY - (drag * v) / V;
    o.L = QS * SPAN * (Cl * ca - Cn * sa); o.M = QS * CHORD * Cm; o.N = QS * SPAN * (Cn * ca + Cl * sa);
    o.lift = lift; o.drag = drag; o.CL = C; o.CD = CD; o.alpha = al; o.V = V; o.Q = Q; o.stall = st;
    o.Lda = QS * SPAN * roll * ca; o.Mde = QS * CHORD * 0.0046 * R * hold; o.Ndr = QS * SPAN * foot * ca; o.CLa = a1;
    // how fast it can roll with the rudders still holding the nose on its way: rolling swings the nose back, the more so the slower it is
    o.clean = (foot * 60 * D) / ((0.391 / den) * -SKEW(c) + 0.0775 * c + 0.005) / b2;
    // PUBLISHED: no shake warns of the stall. It shakes in it, with the rudders open, and past its Mach limit
    o.buffet = Math.min(1.4, 1.1 * smooth(0.15, 0.7, st) * Math.min(Q / 900, 1) + 0.2 * s.brake * Math.min(Q / 4300, 1.4) + 0.9 * smooth(0.70, 0.78, m));
    this.dL = dL; this.dR = dR; this.dt = dt;
    return o;
  }
}
// the trim flaps on the wing tips: three degrees up with the wheels down, and up with the landing flaps to balance them (EST: by how much)
export const tipFlap = (s) => -3 * s.gear - 20 * s.flap;

// where everything stands, for whoever draws it: degrees, trailing edge down +, the split rudders by how far each is open
export function ybShow(o, f) {
  const s = f.sf, w = f.flow, e = -s.de * R, a = s.da * R;
  o.elevonL = e + a; o.elevonR = e - a; o.tipL = o.tipR = clamp(tipFlap(f), -30, 7.5); o.rudL = w.dL || 0; o.rudR = w.dR || 0; o.slot = f.plant.slot;
}
// Little by little: the yaw damper Northrop fitted in 1949 opens the rudder against a swing, up to ten degrees. Off unless switched on.
export function ybDamp(f, law, h) {
  f.washed = (f.washed || 0) + (f.r - (f.washed || 0)) * (1 - Math.exp(-h / 3));
  if (f.plant.sw.damper && !f.wow) law.dr -= clamp(2.4 * (f.r - f.washed), -10 * D, 10 * D);
}
