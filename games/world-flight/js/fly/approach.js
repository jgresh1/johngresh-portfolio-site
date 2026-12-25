// approach.js — which runway the aircraft is coming in to, and how it lies to it. Easy flying only.
//
// The picture alone does not say where an aircraft comes down: the nose stands several degrees above the path, and the view behind it
// looks part of the way to the nose, so what is in the middle of the screen is further off than the place it will reach. Real flying
// has lights and instruments for this. Here it is a ring on the ground where the path ends, and one line of words (app.js draws them).
//
// The easy law (law.js) reads `track` and `path` too, and only finishes a correction the player has begun: a turn towards the runway is
// ended on the line, five degrees at most, and never turned back. While no key has been pressed the way in is what it was without this; only
// the settling in the last metres is another over a runway (sooner) and in front of one (not at all).
import * as THREE from 'three';

const R2D = 180 / Math.PI, G = 9.81, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), turn = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
const FAR = 7000;

export class Approach {
  constructor(airports, flight) {
    this.airports = airports; this.f = flight; this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.hit = new THREE.Vector3(); this.q = {};
    this.clear();
  }
  // on: coming in to land. track, path: the direction over the ground and the slope (rad) that lead to the runway from here. ring: `hit` is a place on the ground
  clear() { this.r = null; this.far = false; this.on = this.ring = this.good = false; this.track = this.path = this.dir = null; this.s = this.d = this.h = 0; this.wait = 0; this.said = {}; this.turn = this.pull = this.power = this.lever = this.hush = 0; this.over = this.short = this.rolled = false; this.fall = null; this.side = 0; }

  // how the aircraft lies to one end of a runway: s metres in from the end (less than nothing: still in front of it), d to the right of the middle, h over it
  lie(r, far, o) {
    const p = this.f.pos, v = this.f.vel, a = r.point(far ? r.length : 0, 0, this.a), b = r.point(far ? 0 : r.length, 0, this.b), ux = (b.x - a.x) / r.length, uz = (b.z - a.z) / r.length, x = p.x - a.x, z = p.z - a.z;
    o.s = x * ux + z * uz; o.d = z * ux - x * uz; o.dir = Math.atan2(ux, -uz);
    o.h = p.y - this.f.spec.gearH - (a.y + (b.y - a.y) * clamp(o.s / r.length, 0, 1)); o.off = turn(Math.atan2(v.x, -v.z) - o.dir); o.rise = b.y - a.y;
    o.aim = clamp(0.1 * r.length, 60, 300); o.left = o.aim - o.s;                 // where to come down: early on a short one
    return o;
  }
  fits(o, L, k) { return o.s > -FAR * k && o.s < 0.7 * L && Math.abs(o.off) < 0.5 * k && Math.abs(o.d) < (60 + 0.32 * Math.max(-o.s, 0)) * k && o.h > -5 && o.h < (60 + 0.13 * Math.max(o.left, 0)) * k; }

  pick() {
    const o = this.q, was = this.r; let best = null, far = false, cost = 1e9;
    for (const r of this.airports.all) for (let i = 0; i < 2; i++) {
      const mine = r === was && this.far === !!i; if (!this.fits(this.lie(r, !!i, o), r.length, mine ? 1.4 : 1)) continue;
      // the one it is pointed at; the one it has already, unless another fits much better
      const c = (Math.abs(o.d + Math.tan(o.off) * Math.max(-o.s, 0)) + 0.5 * Math.abs(o.d) + 20 + (r.hard ? 0 : 300)) * (mine ? 0.4 : 1);
      if (c < cost) { cost = c; best = r; far = !!i; }
    }
    if (best !== was || far !== this.far) { this.r = best; this.far = far; this.said = {}; }
  }

  get name() { return this.r ? this.r.names[this.far ? 1 : 0] : ''; }

  update(dt) {
    const f = this.f; if (f.assist !== 'easy' || f.crashed) { if (this.r) this.clear(); return; }
    // (Just off the ground, taking off or after a bounce, it is not coming in to anything.)
    if (f.onGround || (this.rolled && f.agl - f.spec.gearH < 40)) { this.rolled = true; this.on = this.ring = false; this.track = this.path = this.fall = null; if (this.dir !== null) { const o = this.lie(this.r, this.far, this.q); if (Math.abs(o.d) > this.r.edge || Math.abs(o.off) > 0.14) this.dir = null; } return; }
    this.rolled = false;
    if ((this.wait -= dt) <= 0) { this.wait = 0.3; this.pick(); }
    this.dir = null; const r = this.r; if (!r) { this.on = this.ring = false; this.track = this.path = null; return; }
    const o = this.lie(r, this.far, this.q); if (!this.fits(o, r.length, 1.6)) { this.clear(); return; }       // put somewhere else
    const S = f.spec, V = Math.max(f.Vg, 1), vs = f.vel.y, I = f.input;
    const v0 = S.vStall * Math.sqrt((f.body.m / S.mass) * (1.225 / f.air.rho)), ref = (S.blackbird ? 1.55 : 1.4) * v0;
    this.s = o.s; this.d = o.d; this.h = o.h; if (o.s > 0 && o.h < 25 && Math.abs(o.d) < r.edge && Math.abs(o.off) < 0.14) this.dir = o.dir;      // about to touch down on it: the way to roll
    // wheels down, slow enough, and not climbing away
    this.on = f.gear > 0.5 && f.V < (this.on ? 2.3 : 2.1) * v0 && I.throttle < 0.8 && vs < (this.on ? 4 : 1) && o.s < 0.7 * r.length;
    if (!this.on) { this.ring = false; this.track = this.path = null; this.said = {}; this.fall = null; return; }
    // towards the middle of the runway well before its end, so that it is lined up when it gets there
    this.track = o.dir + Math.atan2(-o.d, Math.max(0.6 * o.left, 6 * V)); const slope = -Math.atan2(o.h, Math.max(o.left, 1)); this.path = o.left > 5 * V && o.h > 12 ? slope : null;
    // the place where the path meets the ground (out in front of it if it hardly comes down at all)
    // (steadied over a quarter of a second: in rough air it would dance)
    const k = this.fall === null ? 1 : 1 - Math.exp(-dt / 0.25); this.fall = (this.fall ?? 0) + (-vs / V - (this.fall ?? 0)) * k; this.side += (o.off - this.side) * k;
    const down = this.fall, side = this.side; this.ring = o.h > 9 && down > 0.004 && o.h > 3 * down * V; const go = this.ring ? Math.min(o.h / down, 9000) : 0;      // (gone for the last three seconds: that is the time to level off, not to aim)
    const sh = o.s + go * Math.cos(side), dh = o.d + go * Math.sin(side); this.sh = sh; this.dh = dh;
    if (this.ring) r.point(this.far ? r.length - sh : sh, this.far ? -dh : dh, this.hit);
    this.good = this.ring && sh > 0 && sh < Math.max(0.3 * r.length, 2 * o.aim) && Math.abs(dh) < r.half;
    // EST: room to level off and settle in, and to stop. 900 m and 8 m/s2 (twice the braking) are what landings in easy flying come to with the heavier three.
    this.short = r.length < o.aim + 900 + (ref * ref) / 8;
    // words: what to do next. Each stays until the matter is well settled, so that they do not flicker.
    const w = this.said, yes = (k, x, on, off) => (w[k] = w[k] ? x > off : x > on), e = turn(this.track - Math.atan2(f.vel.x, -f.vel.z)) * R2D, over = o.s > -0.5 * V && o.h < 25;
    this.turn = yes('right', e, 1.5, 0.5) ? 1 : yes('left', -e, 1.5, 0.5) ? -1 : 0; if (this.turn && yes('much', Math.abs(e), 5, 3.5)) this.turn *= 2;
    // can it get there? the path it holds its speed on with the power it has, and what speed there is in hand
    // (only part of that speed is counted: an engine that has been let run down takes seconds to come back)
    const reach = (f.law.keeps + clamp((f.V * f.V - ref * ref) / (2 * G * Math.max(o.left, 300)), -0.1, 0.07)) * R2D, need = slope * R2D, quick = yes('quick', f.V / ref, 1.4, 1.3);
    const want = over ? (I.throttle > 0.04 ? -2 : 0) : quick ? (I.throttle > 0.05 ? -1 : 0) : yes('more', need - reach, 0.8, 0.1) || (yes('slow', 0.95 - f.V / ref, 0.04, -0.03) && I.throttle < 0.5) ? 1 : I.throttle > 0.05 && f.V > 1.1 * ref && yes('less', reach - need, 3.5, 2) ? -1 : 0;
    // An engine answers seconds after the lever: a step in the lever, then quiet until it can be seen what that did.
    if ((this.hush -= dt) > 0 && want !== -2) this.power = 0;
    else { if (want !== this.power) this.lever = I.throttle; this.power = want; if (Math.abs(want) === 1 && (I.throttle - this.lever) * want > 0.12) { this.hush = 2.5; this.power = 0; } }
    const p = Math.atan2(vs, V) * R2D; this.pull = over ? 0 : yes('up', need - p, 1.1, 0.3) ? 1 : yes('down', p - need, 1.3, 0.4) && o.left > 5 * V ? -1 : 0;
    this.over = over;
  }
}
