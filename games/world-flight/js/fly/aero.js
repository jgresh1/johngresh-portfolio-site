// aero.js — what the air does to the aircraft: every force and turning moment, from the flow each part of it meets.
// No drawing and no scripts in here. Body axes as in flight mechanics: x ahead, y to starboard, z down, origin at the
// centre of gravity; u v w the velocity through the air along them, p q r the rates about them.
//
// The wing is worked out as four pieces, an inner and an outer one on each side. Each has its own velocity (the
// aircraft's, plus what rolling, pitching and yawing add at that place, less the gust there), so its own angle of
// attack, and its own state of separation. Roll damping, adverse yaw, the roll that comes with sideslip on a swept
// wing, a wing that drops at the stall and a spin that feeds itself all follow from that. The tailplane flies in the
// wing's downwash, late by the time the air takes to get there, and in the wing's wake when it is in the way of it.
// Simple sweep theory: a piece only feels the flow square to its span, which is what turns the lift of the AD-1's
// oblique wing sideways.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Airframe {
  constructor(spec) {
    const A = spec.aero; this.A = A; this.S = spec.S; this.b = spec.span; this.c = A.cbar;
    this.n = 4;
    this.sep = new Float64Array(5);               // how far the flow has let go: the four pieces, then the tailplane (0 none .. 1 all)
    this.eps = 0; this.a0 = 0;                    // downwash at the tail (rad); the angle of attack one step ago
    // side, share of the wing's area, distance out (m)
    const W = A.wing, h = spec.span / 2;
    this.P = [[-1, W.outer], [-1, W.inner], [1, W.inner], [1, W.outer]].map(([side, K], i) => ({
      side, w: K.w / 2, y: K.eta * h, dx: K.dx || 0, out: K === W.outer, stall: K.stall, twist: K.twist || 0,
      cosG: Math.cos(W.dihedral || 0), sinG: Math.sin(W.dihedral || 0), i,
    }));
    this.o = { X: 0, Y: 0, Z: 0, L: 0, M: 0, N: 0, CL: 0, CD: 0, lift: 0, drag: 0, stall: 0, stallL: 0, stallR: 0, buffet: 0, Lda: 1, Mde: 1, Ndr: 1, CLa: 1, wake: 0 };
  }
  reset() { this.sep.fill(0); this.eps = 0; this.a0 = 0; }

  // s: { u v w p q r rho mach agl de da dr flap brake gear sweep, gu gv gw gp gwt gvt } in m/s, rad, rad/s; the gusts as air.js gives them.
  // Deflections: de + nose up, da + right wing down, dr + nose right (rad). h: seconds since the last call; 0 changes nothing;
  // negative puts the slow parts of the flow (separation, downwash) where they would settle.
  eval(s, h = 0) {
    const A = this.A, W = A.wing, o = this.o, S = this.S, b = this.b, c = this.c, sep = this.sep, rho = s.rho, M = s.mach;
    const gu = s.gu || 0, gv = s.gv || 0, gw = s.gw || 0, gp = s.gp || 0;
    const u0 = s.u - gu, v0 = s.v - gv, w0 = s.w - gw, p = s.p, q = s.q, r = s.r;
    const V2 = u0 * u0 + v0 * v0 + w0 * w0, V = Math.sqrt(V2) + 1e-6, Q = 0.5 * rho * V2;
    const alpha = Math.atan2(w0, u0), sa = w0 / V;
    let X = 0, Y = 0, Z = 0, L = 0, Mo = 0, N = 0, Lda = 0, Mde = 0, CLw = 0, CDw = 0, sL = 0, sR = 0;

    /* ---- the wing */
    // how far the wing is turned (the AD-1): its slope, sweep and drag are given for both ends of the travel
    const sw = s.sweep || 0, ob = W.oblique, Lam = ob ? ob.max * sw : W.sweep, cL = Math.cos(Lam), sL0 = Math.sin(Lam);
    const a00 = ob ? W.a + (ob.a - W.a) * smooth(0, 1, sw) : W.a, kI = ob ? W.k + (ob.k - W.k) * smooth(0.4, 1, sw) : W.k,
      zero = ob ? W.a0 + (ob.a0 - W.a0) * sw : W.a0, side0 = ob ? 1 + (ob.side - 1) * Math.min(sw * 3, 1) : 1;
    // compressibility: the slope grows towards Mach 1 by the usual finite-wing rule, then falls away; the centre of lift moves back; controls lose their grip
    const AR = A.AR, t2 = A.tan2, fM = (2 + Math.sqrt(4 + AR * AR * (1 + t2))) / (2 + Math.sqrt(4 + AR * AR * Math.max(1 - Math.min(M, 0.96) ** 2 + t2, 0.05))) * (1 - 0.22 * smooth(0.94, 1.15, M));
    const a = a00 * fM, aft = 0.11 * c * smooth(0.88, 1.04, M), grip = 1 - 0.55 * smooth(0.86, 1.02, M);
    // close to the ground the downwash is held up: less drag for the lift, a little more lift, less downwash at the tail
    const hb = Math.max(s.agl + W.z, 0.05) * 16 / b, ge = hb > 60 ? 1 : (hb * hb) / (1 + hb * hb), gl = 1 + (W.ground ?? 0.09) * (1 - ge);
    const F = A.flap, fl = F ? s.flap * Math.min(1, (F.vMax * F.vMax) / Math.max(V2, 1)) : 0;
    const wave = A.wave ? A.wave.CD * smooth(A.wave.M, 1.06, M) ** 1.5 : 0;
    const da = s.da, de = s.de, tauA = W.tauA * grip * (ob ? cL : 1), elev = W.elevon;
    // The AD-1's wing bends: loaded with more than the aircraft's weight, the forward tip twists up and the trailing one down.
    // Much faster than the real one was allowed to go (175 knots, 5000 Pa) that would run away with it; from there on the wing is as stiff as it needs to be.
    const bend = ob ? ob.bend * sL0 * clamp(o.lift / ob.W - 1, -2.5, 5) * Math.min(1, ob.qMax / (Q + 1)) : 0, px = ob ? ob.piv * (cL - 1) + ob.x * sw : 0, py = ob ? -0.5 * ob.piv * Math.sin(3 * Lam) : 0;
    for (let i = 0; i < 4; i++) {
      const P = this.P[i], side = P.side, x = (ob ? side * P.y * sL0 + px : P.dx) + W.x - aft, y = side * P.y * (ob ? cL : 1) + py, z = -W.z;
      const u = u0 + q * z - r * y, v = v0 + r * x - p * z, w = w0 + p * y - q * x - gp * y;
      const cy = ob ? -sL0 : side * sL0;
      const uc = u * cL + v * cy, un = w * P.cosG + side * v * P.sinG;
      const Vn2 = uc * uc + un * un, Vn = Math.sqrt(Vn2) + 1e-6, qe = 0.5 * rho * ((uc * uc) / (cL * cL) + un * un), Sp = P.w * S;
      const ae = Math.atan2(un * cL, uc), al = ae - zero + P.twist + side * bend * (P.out ? 1 : 0.5);
      // where the flow lets go, with memory: it holds on past the angle at which it will come back, and needs time either way
      const dTrim = P.out ? side * -da : elev ? -de : 0;                                    // this piece's trailing edge, down positive
      const lim = al >= 0 ? P.stall + (ob ? (ob.stall + (P.out ? side * ob.tip : 0)) * sL0 : 0) - (P.out ? 0 : F ? F.stall * fl : 0) - 0.3 * Math.max(W.tauA * dTrim, 0) : W.stallNeg;
      const want = 1 / (1 + Math.exp(-(Math.abs(al) - lim + W.hyst * (h < 0 ? 0 : sep[i] - 0.5)) / W.soft));
      if (h < 0) sep[i] = want; else if (h > 0) sep[i] += (want - sep[i]) * (1 - Math.exp(-h * V / ((want > sep[i] ? 6 : 9) * c)));
      const st = sep[i], on = 1 - st, sn = Math.sin(al), cs = Math.cos(al);
      // attached lift (with the leading-edge vortex of a slender wing, kv), then the flat-plate lift of a separated wing
      let C = (a * gl * sn * cs * cs + (W.kv || 0) * Math.abs(sn) * sn * cs) * on + W.CLflat * Math.sin(2 * ae) * st;
      if (F && !P.out) C += (F.CL * fl / (2 * P.w)) * (1 - 0.6 * st);
      const Cind = C;
      // what the trailing edge adds acts well behind the rest of the lift
      const hold = 1 - 0.72 * st, dC = P.out ? a * tauA * dTrim * hold : elev ? a * elev.tau * grip * dTrim * hold : 0;
      const Cd = W.CDp + wave * 0.5 + kI * ge * (Cind + dC) * (Cind + dC) * on + W.CD90 * Math.sin(ae) ** 2 * st + 0.018 * Math.abs(da) * (P.out ? 1 : 0);
      const L1 = qe * Sp * C, L2 = qe * Sp * dC, D = qe * Sp * Cd;
      const lx = (un * cL) / Vn, ly = (un * cy * side0 - uc * side * P.sinG) / Vn, lz = (-uc * P.cosG) / Vn;
      const Vl = Math.sqrt(u * u + v * v + w * w) + 1e-6;
      const fx = (L1 + L2) * lx - (D * u) / Vl, fy = (L1 + L2) * ly - (D * v) / Vl, fz = (L1 + L2) * lz - (D * w) / Vl;
      X += fx; Y += fy; Z += fz;
      L += y * fz - z * fy; Mo += z * fx - x * fz; N += x * fy - y * fx;
      const lever = P.out ? W.xa : elev ? elev.x : 0;
      Mo -= lever * L2 * lz;                                                                // (lever is negative: behind)
      Mo += qe * Sp * c * (W.Cm0 * on - (F && !P.out ? F.Cm * fl / (2 * P.w) : 0)) - st * 0.16 * c * W.cpShift * qe * Sp * C * Math.abs(cs);
      if (P.out) Lda += qe * Sp * a * tauA * hold * P.y * (ob ? cL : 1); else if (elev) Mde += qe * Sp * a * elev.tau * grip * hold * -elev.x;
      CLw += P.w * C; CDw += P.w * Cd;
      if (side < 0) sL += st * 0.5; else sR += st * 0.5;
    }

    /* ---- the tailplane */
    const stall = Math.max(sL, sR), stAll = 0.5 * (sL + sR), T = A.tail;
    o.wake = 0;
    if (T) {
      const eWant = T.eps * CLw * (0.35 + 0.65 * ge) * (1 - 0.35 * stAll) + (F ? (T.epsFlap || 0) * fl : 0);
      if (h < 0) this.eps = eWant; else if (h > 0) this.eps += (eWant - this.eps) * (1 - Math.exp(-h * V / -T.x));
      const x = T.x, z = -T.z, gwt = s.gwt === undefined ? gw : s.gwt;
      const u = s.u - gu + q * z, w = s.w - gwt - q * x - this.eps * Math.max(u, 0), v = v0 + r * x - p * z;
      // the wing's wake: where it passes the tail, and how deep the air in it has slowed
      const back = W.x - x, above = back * Math.tan(clamp(alpha - this.eps, -1.2, 1.2)), gap = (T.z - W.z - above) / ((T.wakeW || 0.3) * (0.5 + stAll) * c);
      const dead = clamp((T.wake ?? 0.35) * smooth(0.1, 0.8, stAll) * Math.exp(-gap * gap), 0, 0.92); o.wake = dead;
      const qt = 0.5 * rho * (u * u + w * w) * (1 - dead), ae = Math.atan2(w, u) + T.i, at = T.a * Math.min(fM, 1.25);
      const want = 1 / (1 + Math.exp(-(Math.abs(ae + 0.35 * T.tau * -de) - T.stall) / 0.035));
      if (h < 0) sep[4] = want; else if (h > 0) sep[4] += (want - sep[4]) * (1 - Math.exp(-h * V / (6 * c)));
      const st = sep[4], sn = Math.sin(ae), cs = Math.cos(ae), hold = 1 - 0.7 * st;
      const C = at * sn * cs * cs * (1 - st) + 0.9 * Math.sin(2 * ae) * st - at * T.tau * grip * de * hold;
      const Cd = 0.007 + 0.14 * C * C * (1 - st) + 1.1 * sn * sn * st, Vt = Math.hypot(u, w) + 1e-6;
      const Lf = qt * T.S * C, D = qt * T.S * Cd, fx = (Lf * w - D * u) / Vt, fz = (-Lf * u - D * w) / Vt;
      X += fx; Z += fz; Mo += z * fx - x * fz; L += -(T.roll || 0) * qt * T.S * b * (v / V);                                 // the fin's sideforce presses on a T-tail
      Mde += qt * T.S * at * T.tau * grip * hold * -x;
    }

    /* ---- the fin and the rudder */
    const Fi = A.fin, shade = 1 - Fi.shade * smooth(Fi.from ?? 0.2, 0.75, Math.abs(alpha));
    let Ndr = 0;
    {
      const x = Fi.x, z = -Fi.z, gvt = s.gvt === undefined ? gv : s.gvt;
      const u = u0 - r * 0 + q * z, v = s.v - gvt + r * x - p * z, be = Math.atan2(v, Math.abs(u) + 1e-6), V2f = u * u + v * v;
      const st = smooth(Fi.stall - 0.08, Fi.stall + 0.14, Math.abs(be)), af = Fi.a * Math.min(fM, 1.25);
      const C = af * Math.sin(be) * (1 - st) + 0.9 * Math.sin(2 * be) * st + af * Fi.tau * grip * s.dr * (1 - 0.6 * st);
      const qf = 0.5 * rho * V2f * shade, fy = -qf * Fi.S * C, fx = -qf * Fi.S * 0.12 * C * C;
      Y += fy; X += fx; L += -z * fy; N += x * fy; Mo += z * fx;
      Ndr = qf * Fi.S * af * Fi.tau * grip * (1 - 0.6 * st) * -x;
    }

    /* ---- the body, and what hangs out of it */
    const B = A.body, sb = v0 / V, cb = u0 / V;
    {
      const CD = B.CD0 + wave + (A.gearCD || 0) * s.gear + (A.brakeCD || 0) * s.brake + (F ? F.CD * s.flap : 0) + B.CDb * sb * sb, D = Q * S * CD;
      X -= D * cb; Y -= D * sb + Q * S * B.CY * sb; Z -= D * sa + Q * S * B.CN * sa * Math.abs(sa);
      Mo += Q * S * c * B.Cma * sa * Math.abs(cb) - Q * S * (A.gearCD || 0) * s.gear * (A.gearZ || 0);
      N += Q * S * b * B.Cnb * sb * Math.abs(cb);
      const d = 0.25 * rho * V * S;                                                          // damping the pieces above do not carry
      Mo += d * c * c * B.Cmq * q; L += d * b * b * B.Clp * p; N += d * b * b * B.Cnr * r;
      CDw += CD;
    }

    /* ---- read-outs */
    o.X = X; o.Y = Y; o.Z = Z; o.L = L; o.M = Mo; o.N = N;
    o.lift = (X * w0 - Z * u0) / (Math.hypot(u0, w0) + 1e-6); o.drag = -(X * u0 + Y * v0 + Z * w0) / V;
    o.CL = CLw; o.CD = CDw; o.stall = stAll; o.stallL = sL; o.stallR = sR; o.alpha = alpha; o.V = V; o.Q = Q;
    o.Lda = Lda; o.Mde = Mde; o.Ndr = Ndr; o.CLa = a;
    // a wing letting go shakes the aircraft, as do an open air brake and, on a fast one, shock waves on the wing
    o.buffet = Math.min(1.2 * smooth(0.04, 0.6, stall) * Math.min(Q / 900, 1) + 0.25 * s.brake * Math.min(Q / (A.qRef || 2400), 1.5) + (A.wave ? 0.35 * smooth(A.wave.M + 0.01, 1, M) * (1 - smooth(1.0, 1.1, M)) : 0), 1.6);
    return o;
  }
}
