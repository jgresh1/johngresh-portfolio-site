// law.js — from the pilot's hands to the control surfaces.
//
//   easy   left / right sets a bank and the turn is held level; the nose stays where it is left; the wing cannot be
//          stalled. Nothing is given for free: the law works out how fast the nose and the wings should be turning, asks
//          the air what moment the surfaces are making now, and moves them until the aircraft turns that fast. When
//          the surfaces run out of travel or out of air, so does the aircraft.
//   real   the stick and the pedals move the surfaces, as far as an arm can hold them against the air. The trim follows
//          slowly, as a pilot's thumb does, so hands off it goes back to level flight at the speed it has (flight.js, around).
import { ybDamp } from '../yb/aero.js';
const G = 9.81, D2R = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const turn = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const M = [0, 0, 0];

export class Law {
  constructor(f) { this.f = f; this.de = this.da = this.dr = this.steer = 0; this.reset(); }
  reset() { this.g0 = this.l0 = this.want = this.level = null; this.lean = 0; this.track = null; this.held = this.quiet = this.run = this.gr = this.go = 0; this.lever = 1; this.keeps = -0.05; this.rot = this.fresh = this.sit = this.landed = false; this.side = this.nod = this.from = this.since = this.after = this.left = 0; this.f.washed = this.f.r; }

  // how much of its travel a surface has under the pilot's hand at this dynamic pressure
  reach(q, Q) { return q > Q ? Q / q : 1; }

  // Turn at p, q, r: the change of moment that needs, over what each surface makes per radian here.
  rates(p, q, r, gp, gq, gr, axes = 7) {
    const f = this.f, o = f.o, B = f.body, T = f.spec.travel, s = f.sf;
    B.need(clamp((p - f.p) * gp, -14, 14), clamp((q - f.q) * gq, -7, 7), clamp((r - f.r) * gr, -5, 5), f.p, f.q, f.r, M);
    const Lm = f.mom[0], Mm = f.mom[1], Nm = f.mom[2], up = T.up * D2R, dn = T.dn * D2R, ail = T.ail * D2R, rud = T.rud * D2R;
    if (axes & 1) this.da = clamp(s.da + (M[0] - Lm) / Math.max(o.Lda, 1), -ail, ail);
    if (axes & 2) this.de = clamp(s.de + (M[1] - Mm) / Math.max(o.Mde, 1), -dn, up);
    if (axes & 4) this.dr = clamp(s.dr + (M[2] - Nm) / Math.max(o.Ndr, 1), -rud, rud);
  }

  /* ---- easy */
  easy(h) {
    const f = this.f, S = f.spec, I = f.input, o = f.o, V = f.Vs, u = f._u, r = f._r, sr = S.blackbird, wing = S.eight, big = sr || wing;      // big: heavy, and slow to answer
    const bank = Math.atan2(-r.y, u.y), theta = Math.asin(clamp(f._f.y, -1, 1)), pull = clamp(I.pitch + f.trimKnob * 0.108, -1, 1);
    if (f.wow) return this.easyRoll(h, bank, theta, pull);
    this.track = null; this.landed = true;
    const v0 = S.vStall * Math.sqrt((f.body.m / S.mass) * (1.225 / f.air.rho)) * (1 - (S.flapV ?? 0.13) * f.flap), Vs = Math.max(V, 0.6 * v0), auth = f.auth, W = f.body.m * G;
    // left / right asks for a bank; pulling as well asks for a steeper one, so "turn + up" is a tight turn. Never steeper
    // than the wing can carry level at this speed: a slow turn is a gentle one, and does not eat the height. (It may eat the climb.)
    const slope = Math.max(o.Q, 60) * S.S * o.CLa, most = S.aMax - (sr ? 3 * D2R * smooth(0.5, 0.8, f.mach) : wing ? 4 * D2R * smooth(0.5, 0.68, f.mach) : 0) - (f.flap ? 0.8 * (S.aero?.flap?.stall || S.flapStall || 0) * f.flap : 0);      // never past the stall
    // The AD-1's turned wing pulls to the left all the time: in a left turn that is down, and the wing has to carry it as well. A left
    // turn with the left pedal down can take all of its ailerons; then less bank is asked for, so that they hold it.
    const pulls = (o.Y / W) * Math.sin(bank), run = f.sweep > 0.02 ? clamp(Math.abs(this.da) / (0.4 * S.travel.ail * D2R) - 1.5, 0, 1) : 0; this.run += (run - this.run) * (1 - Math.exp(-h * 3));
    const can = Math.acos(clamp(((1 + Math.max(0, pulls)) * (1 + this.run) * W) / Math.max((0.94 + 0.5 * smooth(0.01, 0.14, f.vs / Math.max(V, 1))) * ((this.l0 ?? 0) + slope * most), W), 0.2, 0.96));
    // Just above the ground a turn is a shallow one: a late press before touching down must not put a wing tip on the runway.
    // And never so steep that the load the law may ask for (below, and in sr/aero.js) does not hold it: up is up in a turn as well.
    // (The YB-49's tips are 26 m out: as much bank as leaves them two metres over the ground. Coming in to a runway it banks less for the
    // same stick: it answers seconds late, and whoever steers by what they see turns it from one side of the line to the other.)
    const lim = Math.min(S.bankEasy + 15 * D2R * Math.max(pull, 0), can, sr ? 57 * D2R : S.bankMost || 76 * D2R, wing ? Math.asin(clamp((f.agl - S.gearH + 1.4) / (S.span / 2), 0.05, 0.96)) : (11 + 70 * smooth(1, 15, f.agl - S.gearH)) * D2R) * (1 - 0.65 * Math.max(pull, 0) * (1 - smooth(1.12, 1.4, V / v0))) * (wing && f.approach?.on ? 0.6 : 1);      // slow and pulled, the wing is needed to stay up
    // The AD-1's turned wing pulls to the left. Level flight with the ball in the middle is flown right wing low.
    this.lean += (clamp(Math.asin(clamp(-f.sideload, -0.2, 0.2)), -0.16, 0.16) * (f.sweep > 0.02 ? 1 : 0) - this.lean) * (1 - Math.exp(-h * 1.2));
    // Half of that is kept in a turn: then left and right turn as fast as each other, and climb alike with a pull.
    // Coming in to a runway (approach.js), a turn that has been begun towards it is finished: with the key let go it goes on, gently, until the
    // aircraft is heading for the middle, a few degrees at most. Never the other way, never without a press, and not for one that flies level far out: it may only be passing by.
    let on = 0; const A = f.approach?.on ? f.approach : null;
    if (Math.abs(I.roll) > 0.03) { this.side = Math.sign(I.roll); this.since = 0; }
    else if (this.side) {
      const now = Math.atan2(f.vel.x, -f.vel.z); if (!this.since) this.left = now; this.since += h;
      const e = A && (f.gammaT < -0.015 || A.s > -1500) && this.since < 5 && !I.yaw ? Math.min(turn(A.track - now) * this.side, 0.09 - turn(now - this.left) * this.side) : 0;
      if (e <= 0.002) this.side = 0; else on = this.side * Math.min(Math.atan((V * e) / ((big ? 3.2 : 1.7) * G)), 0.21, lim);
    }
    const err = I.roll * lim + on + this.lean * (1 - 0.5 * Math.abs(I.roll)) - bank;
    // rolls towards the bank asked for and eases into it: quick while far off, no overshoot arriving
    // (The YB-49 no faster than its weak rudders can keep the nose with it, or nearly: that is seen as a slip.)
    const pm = wing ? Math.min(S.pMax, 0.8 * o.clean) : S.pMax;
    let pc = wing ? clamp(err * Math.min(S.rollK, 1.2 + 2 * pm) - f.p * 0.35, -pm, pm) : clamp(err * (S.rollK || 4.2) - f.p * 0.35, -pm, pm) * Math.max(auth, 0.25);
    // The stick bends the flight path up or down at a rate; let go and the path it has reached is held, through turns
    // and speed changes. Work out the load on the wing that path needs, the angle of attack that gives that load, and
    // steer the nose to that angle.
    const va = f._va, gamma = V > 6 ? Math.asin(clamp(va.y / V, -1, 1)) : theta, cb = Math.cos(bank), sb = Math.sin(bank);
    // The first moment of a press asks for half, holding on for all of it: a tap is a small correction, and the elevator, which
    // can only move so fast, can still take it back when the key is let go.
    this.held = Math.abs(pull) > 0.03 ? (this.held * pull > 0 ? this.held : 0) + Math.sign(pull) * h : 0;
    const ask = (0.5 + 0.5 * (sr ? smooth(0.3, 2, Math.abs(this.held)) : smooth(0.1, wing ? 0.9 : 0.5, Math.abs(this.held)))) * pull * (big ? Math.min(sr ? 0.14 : 0.15, ((pull > 0 ? 1.42 : 1.05) * G) / Vs) : pull > 0 ? 0.34 : 0.30) * (0.25 + 0.75 * cb * cb);     // rad/s; steeply banked, a pull goes into the turn, not a climb
    let top = sr ? (-6 + 33 * smooth(77, 144, V)) * D2R : wing ? (S.climb[0] + (S.climb[1] - S.climb[0]) * smooth(S.climb[2] * v0, S.climb[3] * v0, V)) * D2R : Math.min(42, -10 + 52 * smooth(0.97 * v0, 1.62 * v0, V)) * D2R;                // too slow to climb: the path is lowered for you
    // Landing with little or no power, a pull levels it off and does not lift it: it would go up, lose its speed there and drop.
    // Fast and low it does go up, and so it does while the lever is on its way up: that is a go-around, and the climb is wanted now.
    this.go = I.throttle > this.lever + 1e-6 ? 1 : this.go * Math.exp(-h / 1.5);
    const low = f.agl - S.gearH, fast = V / v0 / (sr ? 1.25 : 1), geared = (f.gear > 0.98 ? 1 : 0) * (1 - this.go), land = geared * (1 - smooth(0.3, 0.45, I.throttle)) * (1 - smooth(30, 60, low)) * (1 - smooth(1.9, 2.3, fast));
    // The glide without power keeps some speed in hand, and the last of the height is taken gently: what is in hand goes into that.
    // keeps: the path (rad) on which it would hold its speed with the power and the drag it has now. Where that is a glide or better no speed
    // has to be won back, and S works as always. The heavy ones are never sent down faster than the height left can stop.
    this.keeps += (f.gx * Math.cos(o.alpha) - f.gz * Math.sin(o.alpha) - this.keeps) * (1 - Math.exp(-h / 0.7));
    const glide = Math.max((wing ? -7 * (1 - smooth(1.1, 1.35, fast)) : -14 * (1 - smooth(1.15, 1.5, fast))) * D2R, S.retract ? -(4 + 0.1 * Math.max(low, 0)) / Vs : -1), spare = geared * (1 - smooth(0.15, 0.3, I.throttle)) * (1 - smooth(-4.5 * D2R, -2.5 * D2R, this.keeps)) * (1 - smooth(250, 400, low));
    if (spare > 0) top += (Math.min(top, glide + 0.8 * smooth(1.5, 1.9, fast)) - top) * spare;
    if (land > 0) top += (Math.max(glide, -(0.6 + (big ? 0.2 : 0.25) * Math.max(low, 0)) / Vs) - top) * land;
    if (this.g0 === null) this.g0 = gamma;
    const gRate = clamp((gamma - this.g0) / h, -0.6, 0.6); this.g0 = gamma; this.gr += (gRate - this.gr) * (1 - Math.exp(-h * 25));
    // What the stick asks for is added up, so that every press, however short, leaves the path further the way it was pressed.
    // (The path itself cannot be taken for the target when the key goes up: a tap is over before it has begun to bend, and the
    // elevator's own lift even bends it the other way first.) Never less than where the path will coast to by itself.
    // And never far ahead of the path, the less so the longer S is held: near its slowest the wing cannot follow, and the nose would go on
    // up for seconds after the key is let go. (With the lever on its way up as well it is a go-around: then all the climb there is. And
    // near the ground S held a moment too short should still have ended the descent.)
    const had = f.gammaT;
    if (Math.abs(pull) > 0.03) { const to = gamma + this.gr * S.easyLead, on = f.gammaT + ask * h, far = (big ? 0.05 : 0.09) * (1 - 0.72 * (1 - this.go) * smooth(0.25, 1.05, this.held) * smooth(30, 80, low)); f.gammaT = pull > 0 ? Math.max(to, Math.min(on, gamma + far)) : Math.min(to, Math.max(on, gamma - far)); }
    // Coming in to a runway, a press that takes the path past the one that leads there, or nearly to it, leaves it on that one.
    if (Math.abs(pull) > 0.03) { if (!this.nod || this.nod * pull < 0) this.from = had; this.nod = Math.sign(pull); this.after = 0; }
    else if (this.nod) {
      const e = A && A.path !== null && this.after < 3 ? A.path - f.gammaT : 1; this.after += h;
      if (Math.abs(e) > 0.03 || (A.path - this.from) * this.nod <= 0) this.nod = 0; else f.gammaT += clamp(e, -0.03 * h, 0.03 * h);
    }
    // The heavy ones need long to pull out: near the ground W takes them down only as steeply as they can still be caught from.
    let deep = 1; if (big && pull < 0) { const floor = -(wing ? 3 + 0.1 * Math.max(low, 0) : 4 + 0.12 * Math.max(low, 0)) / Vs; f.gammaT = Math.max(f.gammaT, Math.min(had, floor)); deep = clamp((gamma - floor) / ((wing ? 5 : 3) * D2R), 0, 1); }
    // (Nor the light ones, coming in to a runway: W held for the last ten metres sets them down hard, but whole.)
    else if (A && pull < 0) { const floor = -(1.8 + 0.2 * Math.max(low, 0)) / Vs; f.gammaT = Math.max(f.gammaT, Math.min(had, floor)); deep = clamp((gamma - floor) / (3 * D2R), 0, 1); }
    // Power off, wheels down, slow, just above the ground and no key held: it settles, sinking slower the lower it is. Held level it
    // would float along (after a bounce, say) until it is too slow to fly and then drop. Any key, or the lever going up, ends that
    // at once, and it flies on level. (Over a runway it has come in to it settles sooner, and steering does not hold it up: it floated on for half a kilometre and more.) Not over water. With a little power on, only a descent that is there already is made gentler.
    // (The quicker settling is for the last ten metres, where it floated: from higher up the heavy ones could not be caught from it.)
    const lw = Math.max(low, 0), slow = 0.5 + 0.2 * lw, down = -(A && A.s > 0 ? Math.min(0.8 + 0.32 * lw, Math.max(3.4, slow)) : slow) / Vs, still = I.throttle <= this.lever && Math.abs(pull) + (A && A.s > 0 ? 0 : Math.abs(I.roll) + Math.abs(I.yaw)) < 0.03; this.lever = I.throttle;
    this.quiet = still ? this.quiet + h : 0;
    // (Nor on the grass in front of a runway it is coming in to: that lasts as long as its speed does.)
    if (this.quiet > 0.2 && land > 0.5 && !f._g.water) {
      if (f.gammaT > down && I.throttle < 0.12 && A && A.s < 0) { this.sit = false; this.level = 0; }        // (and power up from there still brings it back to level)
      else if (f.gammaT > down && I.throttle < 0.12) { f.gammaT = Math.max(f.gammaT - (0.02 + 0.003 * low) * h, down); this.sit = true; }
      else f.gammaT = this.sit && I.throttle < 0.12 ? down : Math.max(f.gammaT, -(big ? 1.2 + 0.18 * low : 2 + 0.25 * low) / Vs);                 // coming down on a path of the player's own: only so fast that it is not wrecked
    }
    else if (this.sit) { this.sit = false; f.gammaT = Math.max(f.gammaT, 0); }
    if (pull > 0.03 && land > 0.5) f.gammaT = Math.max(f.gammaT, -(1 + 0.25 * Math.max(low, 0)) / Vs);
    // Too slow at the top of a climb, the path is lowered for the player. With speed in hand again it comes back up, to level at
    // most: nobody asked for a dive into the ground. (With S still down as well: then above all.)
    // On the way down to a landing it stays down; power up from there is a go-around, and brings it back.
    if (pull < -0.03) this.want = this.level = null;
    else if (this.quiet > 0.2 && land > 0.5) { this.level = this.want ?? this.level; this.want = null; }
    else if (f.gammaT > top || (pull > 0.03 && f.gammaT < had)) this.want = Math.max(this.want ?? -1, Math.min(had, 0));      // (or it sinks although S is held)
    if (this.level !== null && I.throttle > 0.45) { this.want = Math.max(this.want ?? -1, this.level); this.level = null; }
    if (this.want !== null) f.gammaT = Math.max(f.gammaT, Math.min(this.want, glide));
    f.gammaT = clamp(f.gammaT, -40 * D2R, top);
    let gdot = clamp(ask * (pull > 0 ? 1 - Math.max(land, spare) * (1 - clamp((top - gamma) / (4 * D2R), 0, 1)) : deep) + (f.gammaT - gamma) * (S.pathK || 1.6), -0.5, 0.5);
    if ((gamma > top && gdot > 0) || (gamma < -40 * D2R && gdot < 0)) gdot = (clamp(gamma, -40 * D2R, top) - gamma) * 1.6;
    const nCmd = clamp((Math.cos(gamma) + (Vs * gdot) / G + pulls) / Math.max(cb, 0.22), big ? S.nMin : 0.3 - 0.9 * Math.max(-pull, 0), big ? S.nMax : 4.6);      // light in the seat only if the stick is pushed
    // The lift there would be at no angle of attack moves with the flaps, the trim and the ground. It is followed slowly: the
    // elevator's own lift, down while it raises the nose, would otherwise chase its tail.
    const now = o.alpha, l0 = o.lift - slope * now; this.l0 = this.l0 === null ? l0 : this.l0 + (l0 - this.l0) * (1 - Math.exp(-h * 3));
    const aCmd = clamp((nCmd * W - this.l0) / slope, -9 * D2R, most);
    const qUp = Math.min(S.qMax * auth, ((S.nMax - 1) * G) / Vs), qDn = Math.min(S.qMax * auth, ((1 - S.nMin) * G) / Vs);
    // The nose has to turn as fast as the path does, and faster while the angle is still to be made; looked at a tenth of a second
    // ahead, about what the elevator needs to follow. (The SR-71's gains allow for its slow elevons already.)
    const bend = (slope * now + this.l0) / (f.body.m * Vs) - (G / Vs) * Math.cos(gamma) * cb;
    let qc = clamp(bend + (aCmd - now - (sr ? 0 : 0.1) * (f.q - bend)) * S.easyKa * (0.45 + 0.55 * Math.min(auth, 1)), -qDn, qUp);
    // just off the runway, or about to touch it: no steeper than keeps the tail clear
    if (f.agl < S.gearH + 3) { const P = f.wheels.tail, arm = -P[0]; qc = Math.min(qc, (f.slopeP + 0.9 * (f.agl - P[2]) / arm - theta - (big ? 0.35 : 0.05) * f.q) * 3 + Math.max(f.vs, 0) / arm); }
    // the ball in the middle, or the nose as far to the side as the pedals ask
    let rc = (G / Vs) * sb * Math.cos(theta) + (o.Y / (f.body.m * Vs)) + pc * Math.tan(clamp(now, -0.1, 0.35)) + 1.9 * (S.yawK || 1) * (f.beta + I.yaw * (sr ? 0.05 : wing ? 0.1 : 0.14)) * Math.max(auth, 0.3);
    if (f.plant && !sr && f.plant.twin) { pc += f.plant.rollTrim * 0.09 * auth; rc += f.plant.yawTrim * 0.05 * auth; }
    if (sr) [pc, qc, rc] = f.sas.steer(f, pc, qc, rc, now, bank, theta, auth);
    this.rates(pc, qc, rc, 9 * auth + 1, (9 * auth + 2.5) * (S.pitchK || 1), (4.5 * auth + 0.6) * (S.yawK || 1));
    this.steer = 0;
  }

  // easy, on its wheels: the pedals and left / right both steer, the wings are kept level, a pull lifts the nose to a safe angle and holds it there
  easyRoll(h, bank, theta, pull) {
    const f = this.f, S = f.spec, I = f.input, T = S.travel, W = S.wheels, V = f.Vg, base = W.nose[0] - W.main[0], hdg = Math.atan2(f._f.x, -f._f.z);
    const steer = clamp(I.yaw + I.roll, -1, 1), Vk = Math.max(V, 0.5), back = f.vel.dot(f._f) < -0.3 ? -1 : 1;      // rolling backwards a nose wheel turns the aircraft the other way
    let rt;
    if (Math.abs(steer) > 0.02 || V < 1) { this.track = V < 1 ? null : hdg; rt = steer * Math.min(0.62 * Math.min(V / 5, 1), (0.30 * G) / Vk); }
    else { if (this.track === null) this.track = this.landed && f.approach?.dir != null ? f.approach.dir : hdg; let e = this.track - hdg; e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI; rt = clamp(e * 0.9, -0.12, 0.12); }
    if (f.plant?.twin && Math.abs(f.plant.toeDifference) > 0.02) this.track = null;
    this.landed = false;             // (down on a runway and nobody steering, it rolls along that; steered, it keeps the way it was left)
    this.steer = clamp(Math.atan((rt * base) / Vk) + (rt - f.r) * 0.25 * Math.min(1, 12 / Vk), -W.steer * D2R, W.steer * D2R) * back;
    // A pull at flying speed with the power up means "take off": the nose goes on up when the key is let go, until it flies.
    // Pushing, braking or taking the power off calls it off. A pull still held from the landing is not a new one.
    // (By the speed through the air, as the hint on the page says it.)
    const off = f.pullSpeed(); if (pull < 0.05 || f.Vs < off - 4) this.fresh = true;
    this.rot = f.Vs > off && I.throttle > 0.45 && I.brake < 0.1 && pull > -0.05 && (this.rot || (this.fresh && pull > 0.2));
    if (this.rot) pull = 1;
    const up = pull > 0.05, rest = f.slopeP + f.sit(), qc = up ? clamp((rest + pull * (S.rotMax * D2R - f.sit()) - theta - (S.blackbird || S.eight ? 0.6 : 0) * f.q) * 1.7, -0.06, S.eight ? 0.09 : 0.16) : clamp((rest - theta) * 2.2, -0.10, 0.10);
    this.rates(clamp(-bank * 3, -0.4, 0.4), qc, rt, 5, up ? 6 : 4, 3);
    if (!up && f.wheels.list[0].on) this.de = 0;
    // both main wheels down: they hold the wings level, and the ailerons only lean against a wind that lifts one
    if (f.wheels.list[1].on && f.wheels.list[2].on) this.da = clamp(-bank * 4 - f.p * 1.5, -T.ail * D2R, T.ail * D2R);
    if (V < 12) { const k = V / 12; this.de = this.de * k + (pull * T.up * D2R) * (1 - k); this.da = this.da * k + I.roll * T.ail * D2R * (1 - k); this.dr = this.dr * k + steer * T.rud * D2R * (1 - k); }
  }

  /* ---- real */
  real(h) {
    const f = this.f, S = f.spec, I = f.input, T = S.travel, Q = f.o.Q, F = S.feel, t = f.trim, W = S.wheels;
    const up = T.up * D2R, dn = T.dn * D2R, ail = T.ail * D2R, rud = T.rud * D2R;
    // Full stick back is a stop just past the stall. And a pull is eased as the nose starts to swing, as a hand does that feels it coming.
    const swing = f.q * (1 - smooth(0.2, 0.55, f.stall));
    const back = I.pitch > 0 ? Math.min(up * this.reach(Q, F.pitch), Math.max(((S.blackbird || S.eight) && f.wow ? T.up : T.stop) * D2R - t.de, 0.05)) : dn * this.reach(Q, F.pitch);
    // The SR-71 needs nearly all of its elevons to lift the nose off the runway. For the take-off half a stick asks for most of
    // them, or it would run seven kilometres, and they ease off as the nose comes up, before the tail would touch. (EST)
    // The YB-49 gives no sign before it stalls, and its nose goes on up by itself: a hand on its first take-off stops it at twelve degrees. (EST)
    const off = (S.blackbird || S.eight) && I.pitch > 0 ? (f.onGround ? +(f.t - f._dn > 20) : 1 - (S.eight ? smooth(5, 9, f.t - f._up) : smooth(0, 5, f.t - f._up))) : 0, pitch = I.pitch + off * (Math.min(1, 1.6 * I.pitch) - I.pitch);
    const give = off ? Math.max(pitch * back - off * 4 * Math.max(0, Math.asin(clamp(f._f.y, -1, 1)) - f.slopeP - (S.eight ? 12 : 9) * D2R), 0) : pitch * back;
    this.de = t.de + give + f.trimKnob * 0.12 * up - Math.abs(pitch) * F.ease * clamp(I.pitch > 0 ? Math.max(swing, 0) : Math.min(swing, 0), -0.5, 0.5);
    // On the wheels the feet ease off as the turn tightens, before the aircraft leans over its outer wheel. (EST: a third of a g.)
    const turn = (x) => (f.wow ? clamp(1 - (Math.sign(x) * f.r * f.Vg) / (0.30 * G), 0, 1) : 1);
    // The AD-1 rolls when it is pulled with its wing turned, as the real one did [NASA]. The hand on the stick takes most of it out. (EST: 0.7.)
    // (f.carried is the load the trim is already set for.) On the wheels the hand gives way as the wing it is pushing down goes down,
    // or the narrow AD-1 is over on its wing tip within a second.
    const lay = f.wow ? clamp(1.6 - (Math.sign(I.roll) * Math.atan2(-f._r.y, f._u.y)) / (3 * D2R), 0, 1) : 1;
    this.da = t.da + I.roll * lay * ail * this.reach(Q, F.roll) + (f.wow ? 0 : 0.7 * f.daG * clamp(f.n - f.carried, -1.5, 3)); this.dr = t.dr + I.yaw * turn(I.yaw) * rud * this.reach(Q, F.yaw);
    // Turning the wheel of the YB-49 swings its nose the other way, a third of a right angle if nobody minds it. The feet go with the
    // wheel, as every pilot of a large wing learns, and take out about half; the pedals add to that. (EST)
    if (S.eight && !f.wow) this.dr += I.roll * ail * this.reach(Q, F.roll) * (1 + 2.2 * clamp(f.o.CL, 0, 1.2)) * (1 - Math.abs(I.yaw));
    if (f.plant?.twin && !S.blackbird) { this.da += f.plant.rollTrim * 0.16 * ail; this.dr += f.plant.yawTrim * 0.2 * rud; }
    if (S.blackbird) f.sas.damp(f, this, h); else if (S.eight) ybDamp(f, this, h);
    this.de = clamp(this.de, -dn, up); this.da = clamp(this.da, -ail, ail); this.dr = clamp(this.dr, -rud, rud);
    const base = W.nose[0] - W.main[0], V = Math.max(f.Vg, 1);
    // On the ground the feet steer. A thumb on the glass has no pedals, so there left / right does it. With the pedals left
    // alone the feet hold the way it was going, lightly: enough for a breeze from the side, not for a strong wind.
    const feet = clamp(I.yaw + (f.wow && I.thumb ? I.roll : 0), -1, 1), most = Math.min(W.steer * D2R, Math.atan((0.32 * G * base) / (V * V)));
    this.steer = 0; this.g0 = null;
    if (f.wow) {
      const hdg = Math.atan2(f._f.x, -f._f.z); this.steer = feet * most;
      if (I.thumb) this.dr = clamp(t.dr + feet * turn(feet) * rud * this.reach(Q, F.yaw), -rud, rud);
      if (Math.abs(feet) > 0.02 || f.Vg < 1 || (f.plant?.twin && Math.abs(f.plant.toeDifference) > 0.02)) this.track = null;
      else {
        if (this.track === null) this.track = f.Vg > 8 ? Math.atan2(f.vel.x, -f.vel.z) : hdg;
        let e = this.track - hdg; e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI; const push = clamp(e * 9 - f.r * 2.4, -0.5, 0.5);
        this.steer = push * most * (f.vel.dot(f._f) < -0.3 ? -1 : 1); this.dr = clamp(this.dr + push * rud, -rud, rud);
      }
    } else this.track = null;
  }
}
