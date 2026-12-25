// flight.js — how the aircraft flies. No drawing in here, so it also runs in Node (tools/fly/run.mjs, tools/test-physics.mjs).
//
// A rigid body of six degrees of freedom. What moves it is worked out 240 times a second or oftener:
//   aero.js    the air on the wing, the tail, the fin and the body; the SR-71's from flight-test tables (../sr/aero.js), the
//              tailless YB-49's from Northrop's reports (../yb/aero.js)
//   air.js     how dense and warm the air is, the wind near the ground, and gusts to fly through
//   wheels.js  legs, tyres, brakes and steering
//   body.js    moments of inertia and the pull of the engine's spinning shaft
//   law.js     what the pilot's hands do to the control surfaces, in easy and in real flying
//   specs.js   the aircraft as numbers, with where each one is from
// Nothing sets a rate of roll or an angle by hand: surfaces make moments, moments turn the aircraft.
//
// Body frame of the model: -Z forward, +Y up, +X starboard. World: x east, y up, z south (geo.js). The forces are worked
// out in the axes of flight mechanics (x ahead, y starboard, z down).
import { Vector3, Quaternion } from '../../vendor/three.module.js';

import { PulquiSystems } from './systems.js';
import { JetPlant } from '../lab/plant.js';
import { blackbird, srAir, BlackbirdAir, srSas, srInertia } from '../sr/aero.js';
import { WingAir, jets, ybShow } from '../yb/aero.js';
import { ybAir, fullThrust } from '../yb/plant.js';
import { SPEC, AD1, PULQUI, SR71, YB49 } from './specs.js';
import { isa, shear, Gusts } from './air.js';
import { Airframe } from './aero.js';
import { Body } from './body.js';
import { Wheels } from './wheels.js';
import { Law } from './law.js';
export { SPEC, AD1, PULQUI, SR71, YB49 };

const G = 9.81, D2R = Math.PI / 180, STEP = 1 / 240;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Thrust falls as the aircraft runs after its own jet and comes back as the intake rams air in. EST: the usual curve of a
// small engine with little compression, and of the Nene. (The small ones also lose thrust with height nearly as the air thins;
// their plant takes off a little less than that, and the rest is taken off here.)
const RAM = { small: (M) => 1 - 0.62 * M + 0.45 * M * M, nene: (M) => 1 - 0.42 * M + 0.26 * M * M };

// nose, tail and both wing tips (body frame, metres from the centre of gravity): what is tried against the roofs
const HIT = [[0, -0.1, -3.0], [0, 0.6, 2.2], [2.5, -0.15, 1.2], [-2.5, -0.15, 1.2]];

export class Flight {
  // world: { ground(x, z) -> { y, water, paved }, roof(x, y, z) -> height of the highest thing at (x, z), or -Infinity if unknown };
  // paved: false where the wheels run on grass or earth (left out: smooth)
  constructor(world, spec = SPEC) {
    this.world = world; this.spec = spec;
    this.pos = new Vector3(); this.vel = new Vector3(); this.quat = new Quaternion();
    this.p = 0; this.q = 0; this.r = 0;              // roll right, pitch up, yaw right (rad/s)
    this.spool = 0.6;                                // engine, 0..1
    this.input = { roll: 0, pitch: 0, yaw: 0, throttle: 0.6, brake: 0 };
    this.assist = 'easy';
    this.autoTrim = true;                            // real flying: the trim follows the speed
    this.gammaT = 0;                                 // easy mode: the climb angle being held
    this.onGround = false; this.crashed = false;
    this.events = [];                                // 'liftoff' | 'touchdown' | 'tailstrike' | 'stall' | 'crash:<what>', read and cleared by the page
    this.t = 0;
    // read-outs
    this.V = 0; this.alpha = 0; this.beta = 0; this.n = 1; this.stall = 0; this.agl = 0; this.thrust = 0;
    this.heading = 0; this.pitch = 0; this.bank = 0; this.vs = 0; this.auth = 0; this.buffet = 0;
    this.rumble = 0;                                 // the shake of rolling over rough ground, or of the tail on the runway, 0..1
    this.gx = 0; this.gy = 0; this.gz = 1;           // what the pilot's body feels, in g: pushed ahead, to starboard, up out of the seat's floor (1 at rest)
    // where the control surfaces are, in degrees, trailing edge down positive (rudder: nose right positive), and as shares of
    // their travel the way the stick would ask for them; live: true while the physics is moving them
    this.surfaces = { ailL: 0, ailR: 0, elevL: 0, elevR: 0, rud: 0, flap: 0, brake: 0, ail: 0, elev: 0, yaw: 0, live: false };
    this._f = new Vector3(); this._u = new Vector3(); this._r = new Vector3(); this._a = new Vector3();
    this._dq = new Quaternion(); this._w = new Vector3(); this._pt = new Vector3();
    // the weather (weather.js sets these every frame): the air's own movement over the ground (m/s), and how rough it is (0 calm .. 1 a storm)
    this.wind = new Vector3(); this.rough = 0; this._va = new Vector3();
    this._lip = this._lv = 0; this._up = this._dn = -9; this._hop = false;      // a step in the ground being smoothed out; when it last left the ground, and came down; a bounce after landing
    this.sweep = 0;                                  // a wing that turns: 0 straight .. 1 fully turned
    this.flap = 0; this.flapSet = 0;                 // flaps: how far down they are (0..1), and the notch asked for (0..steps)
    this.gear = 1; this.gearMode = 'auto'; this.gearDown = true; this.fuelUsed = 0;
    this.systems = null; this.mach=0;this.holdState=null;
    this.equip(spec, false, this.spool);
    this.slope = 0;                                  // the ground under the wheels: metres up per metre along
    // the workings
    this.air = isa(0); this.gusts = new Gusts(7); this.body = new Body(); this.sas = srSas;
    this.sf = { de: 0, da: 0, dr: 0 }; this.trim = { de: 0, da: 0, dr: 0, alpha: 0 }; this.mom = [0, 0, 0]; this._I = {};
    this._s = { u: 0, v: 0, w: 0, p: 0, q: 0, r: 0, rho: 1.2, mach: 0, agl: 1e4, de: 0, da: 0, dr: 0, flap: 0, brake: 0, gear: 0, sweep: 0, gu: 0, gv: 0, gw: 0, gp: 0, gwt: 0, gvt: 0, plant: null };
    this._s2 = { ...this._s }; this._n = [0, 0, -1, 1]; this._g = { x: 0, z: 0, y: 0, gx: 0, gz: 0, water: false, paved: true };
    this.hang = this._tt = this._rise = 0; this.fit(spec);
    this.law = new Law(this);
  }

  // engines and what they drive: the Pulqui's sit in this.systems, everybody else's in this.plant
  equip(spec, ground, lever) {
    const pulqui = spec.retract && !spec.blackbird && !spec.eight;
    this.plant = spec.blackbird ? blackbird(ground, lever) : spec.eight ? jets(ground, lever) : pulqui ? null : new JetPlant(spec.sweepV ? 'ad1' : 'katy', true, lever);
    if (!pulqui) this.systems = null; else if (this.systems) this.systems.reset(this); else this.systems = new PulquiSystems(this);
  }

  // the parts that belong to one aircraft
  fit(spec) {
    const make = () => (spec.blackbird ? new BlackbirdAir() : spec.eight ? new WingAir() : new Airframe(spec));
    this.flow = make(); this.probe = make(); this.o = this.flow.o; this.wheels = new Wheels(spec);
    this.sf.de = this.sf.da = this.sf.dr = 0; this.trim.de = this.trim.da = this.trim.dr = 0; this.daG = 0; this.carried = 1; this._sw = this.sweep; this._fl = this.flap; this.Vs = this.Vg = 0; this.sideload = 0; this.wow = this.onGround; this.off = 9; this.trimKnob = 0;
    this.inertia();
  }

  // Another aircraft takes over where this one is, the same way up, climbing or sinking as before, at the same speed as far as it
  // can fly at that; if not, at the nearest it flies on from. It starts in trim, whatever the other one was doing. Above the height
  // it can hold (the SR-71 flies three times as high as the others) there is no such speed, and it starts at that height.
  setSpec(spec) {
    if (spec === this.spec) return;
    let V = this.V, path = 0, bank = 0, yaw = 0; const fly = !this.onGround && !this.crashed;
    if (fly) {
      if (this.pos.y > spec.yMost) { this.pos.y = spec.yMost; isa(this.pos.y, this.air); }
      const slow = 1.4 * spec.vStall, thin = Math.sqrt(1.225 / this.air.rho); this.axes(); this.read(); const va = this._va, f = this._f, was = Math.asin(clamp(va.y / Math.max(this.V, 1), -1, 1));
      V = Math.min(Math.max(V, spec.airStart || slow, slow * thin), spec.vMost ? Math.min(spec.vMost * thin, (spec.mMost || 0.85) * this.air.a) : Infinity);
      path = Math.asin(clamp(va.y / V, -1, 1)); if (Math.abs(path) > Math.abs(was)) path = was;
      // just above the ground there has to be room for longer legs, and time to look around
      const y = this.world.ground(this.pos.x, this.pos.z).y + spec.gearH; this.pos.y = Math.max(this.pos.y, y + 3); this.agl = this.pos.y - y + spec.gearH; path = Math.max(path, (-0.2 * (this.pos.y - y - 3)) / V);
      bank = clamp(Math.atan2(-this._r.y, this._u.y), -1, 1) * smooth(2, 12, this.pos.y - y); yaw = this.V > 5 ? Math.atan2(-va.x, -va.z) : Math.atan2(-f.x, -f.z);
    }
    this.spec = spec; this.resetGear(this.onGround || this.agl < 10 && V < 90);
    if (this.onGround) this.pos.y = this.world.ground(this.pos.x, this.pos.z).y + spec.gearH;
    this.sweep = spec.sweepV ? smooth(spec.sweepV[0], spec.sweepV[1], V) : 0;
    if(this.plant)this.plant.skew=this.plant.skewTarget=this.sweep;
    this.flap = 0; this.flapSet = 0;
    this.fit(spec); this.law.reset(); this._end = null;
    this._lip = this._lv = 0; if (this.onGround) { this.wheels.settle(); this.agl = spec.gearH; this.stand(Math.atan2(-this._f.x, -this._f.z)); this.p = this.q = this.r = this.washed = 0; this.law.reset(); this.axes(); this.read(); }
    else if (fly) {
      if (spec.eight) ybAir(this, 0, V, true);
      this.stall = 0; this.p = this.q = this.r = this.washed = 0; this.pose(yaw, path, bank, V); this.vel.addScaledVector(this.wind, this.windShare()); this.gammaT = path;
      this.axes(); this.read();
    }
  }

  // Easy or real flying. Easy feels less of the wind (windShare), so the speed over the ground takes up the difference and the air
  // meets the aircraft as it did.
  setAssist(mode) {
    if (mode === this.assist) return;
    const was = this.windShare(); this.assist = mode;
    if (!this.onGround) this.vel.addScaledVector(this.wind, this.windShare() - was);
    this.read(); this.law.reset(); this.gammaT = Math.asin(clamp(this._va.y / Math.max(this.V, 1), -1, 1));
  }

  // The airspeed (m/s) to pull at for the take-off. pullAt is that at sea level and full weight: a light aircraft wants less, and
  // thin air more, in real flying the more so (pullThin) the less power there is to spare.
  pullSpeed() { const S = this.spec; return (S.pullAt / 3.6) * Math.pow(1.225 / this.air.rho, (this.assist === 'real' && S.pullThin) || 0.5) * Math.sqrt(this.body.m / S.mass); }

  // how far up the nose points when it stands on its wheels (rad): the others stand level
  sit() { return (this.spec.wheels.sit || 0) * D2R; }

  // Is it time to pull? At that speed; or, on a runway too short for it, just before the end (left: metres of it still ahead). In easy
  // the law sees to it that a pull made too slow does no harm, so there it is said earlier.
  pullNow(left = Infinity) { const V = this.V, at = this.pullSpeed(); return this.onGround && (V > at || (this.input.throttle > 0.45 && V > 0.6 * at && left < (this.assist === 'real' ? 1 : 3.5) * this.Vg)); }

  resetGear(ground) {
    this.gearMode = 'auto';
    this.gearDown = this.gearAuto = !this.spec.retract || !!ground;
    this.gear = +this.gearDown;
    this.fuelUsed = 0;
    this.mach=0;this.holdState=null;
    this.equip(this.spec, ground, this.input.throttle);
  }

  // Auto is the default for keyboard, controller and touch. The pilot can
  // select the opposite position, then hand it back to automatic control.
  cycleGear() {
    if (!this.spec.retract) return 'fixed';
    if (this.onGround) return 'locked';
    this.gearMode = this.gearMode === 'auto' ? (this.gearDown ? 'up' : 'down') : 'auto';
    return this.gearMode;
  }

  // Flaps one notch down (+1), one up (-1), or the next one round (0: down to full, then up). Says what happened:
  // 'none' (this aircraft has none), or the notch now asked for.
  notch(dir) {
    const F = this.spec.flap; if (!F) return 'none';
    if (dir === 0) dir = this.flapSet >= F.steps ? -F.steps : 1;
    this.flapSet = clamp(this.flapSet + dir, 0, F.steps);
    return this.flapSet;
  }

  // heading in degrees clockwise from north; pitch: the climb angle; speed through the air in m/s.
  // In the air the aircraft starts in trim: nose above the path by the angle the wing needs, surfaces where they balance it.
  place({ x, y, z, heading = 0, pitch = 0, roll = 0, speed = 90, throttle = 0.6, ground = false, track = false }) {
    this.pos.set(x, y, z);
    this.spool = throttle; this.input.throttle = throttle;
    this.onGround = ground; if(!track)this.resetGear(ground); this.crashed = false; this.events.length = 0; this.gammaT = ground ? 0 : pitch * D2R;
    this.p = this.q = this.r = 0; this.V = speed; this.flap = 0; this.flapSet = 0; this.stall = 0; this.buffet = 0; this.rumble = 0; this.gx = this.gy = 0; this.gz = this.n = 1;
    this.sweep = this.spec.sweepV ? smooth(this.spec.sweepV[0], this.spec.sweepV[1], speed) : 0;
    if(this.plant)this.plant.skew=this.plant.skewTarget=this.sweep;
    this.flow.reset(); this.probe.reset(); this.carried = 1; this._tt = 0; this.gusts.calm(); this.wheels.calm(); this.law.reset(); this.sideload = 0; this.wow = ground; this.off = ground ? 0 : 9; this._end = null; this._lip = this._lv = 0; this._up = this._dn = -9; this._hop = false; this.Vg = ground ? speed : 0;
    this.sf.de = this.sf.da = this.sf.dr = 0;
    isa(Math.max(y, 0), this.air); this.inertia();
    if (ground) {
      this.sample(); this.pos.y = this._g.y + this.spec.gearH; this._end = this.agl = this.spec.gearH; this.wheels.settle();          // (_end: ground that moves before the first step is felt as such too)
      const G0 = this._g; this.stand(-heading * D2R, pitch * D2R, roll * D2R); this.axes();
      this.vel.set(this._f.x, 0, this._f.z).normalize().multiplyScalar(speed); this.vel.y = speed * (G0.gx * this._f.x + G0.gz * this._f.z);
      if (this.spec.eight) ybAir(this, 0, speed, true);
      if (!track) this.balance(1.4 * this.spec.vStall * Math.sqrt(1.225 / this.air.rho), 1, true); this._sw = this.sweep; this._fl = this.flap;
    } else {
      if (!track && this.spec.blackbird) { this.read(); this.V = speed; srAir(this, 0, speed, true); }
      if (!track && this.spec.eight) ybAir(this, 0, speed, true);
      this.agl = y - this.world.ground(x, z).y;      // the wind depends on it
      this.pose(-heading * D2R, pitch * D2R, roll * D2R, speed);
      this.vel.addScaledVector(this.wind, this.windShare());
    }
    this.axes(); this.read(); this.show(false); this.legs(9);
    if (this.systems) {
      this.systems.gyroHeading=this.heading;
      this.systems.gyroBank=this.bank;
      this.systems.gyroPitch=this.pitch;
    }
  }

  // on its wheels, along the slope of the ground under it
  stand(yaw, pitch = 0, roll = 0) {
    const G0 = this._g, fx = -Math.sin(yaw), fz = -Math.cos(yaw), up = Math.atan(G0.gx * fx + G0.gz * fz), side = Math.atan(-G0.gx * fz + G0.gz * fx);
    this.tilt(yaw, pitch + up, roll - side, this.sit());
  }

  tilt(yaw, path, bank, nose) {
    const Q = this._dq, w = this._w;
    this.quat.setFromAxisAngle(this._a.set(0, 1, 0), yaw).multiply(Q.setFromAxisAngle(w.set(1, 0, 0), path));
    if (bank) this.quat.multiply(Q.setFromAxisAngle(w.set(0, 0, -1), bank));                 // positive = right wing down
    if (nose) this.quat.multiply(Q.setFromAxisAngle(w.set(1, 0, 0), nose));
  }

  // trimmed flight along a path (rad, + up) at a bank and an airspeed; sets attitude, velocity through the air and surfaces
  pose(yaw, path, bank, speed) {
    this.inertia();
    this.balance(speed, clamp(Math.cos(path) / Math.max(Math.cos(bank), 0.4), 0.3, 2.5));
    const t = this.trim; this.tilt(yaw, path, bank, t.alpha);
    this.sf.de = t.de; this.sf.da = t.da; this.sf.dr = t.dr; this.alpha = t.alpha; this.beta = 0;
    this.vel.set(-Math.sin(yaw) * Math.cos(path), Math.sin(path), -Math.cos(yaw) * Math.cos(path)).multiplyScalar(speed);
    const a = this._s; Object.assign(a, this._s2); this.flow.eval(a, -1); this._sw = this.sweep; this._fl = this.flap;
    if (this.spec.blackbird) { this.plant.air.alpha = t.alpha; this.plant.air.theta = path + t.alpha; }
  }

  // The angle of attack and the surfaces that carry `load` times the weight at this airspeed, into this.trim.
  balance(V, load, keep = false, most = this.spec.aMax + 0.02) {
    const S = this.spec, t = this.trim, s = this._s2, T = S.travel, B = this.body, W = B.m * G;
    s.plant = this.plant; if (V < 0.5 * S.vStall) { t.alpha = 0; t.de = t.da = t.dr = 0; return t; }
    s.p = s.q = s.r = s.v = 0; s.rho = this.air.rho; s.mach = V / this.air.a; s.agl = keep ? S.gearH + 3 : 1e4; s.flap = this.flap; s.gear = this.gear; s.sweep = this.sweep; s.brake = 0;
    const F = this.push(s.mach, V);
    let a = clamp(t.alpha, -0.05, most), de = t.de, da = t.da, dr = t.dr;
    for (let i = 0; i < 9; i++) {
      s.u = V * Math.cos(a); s.w = V * Math.sin(a); s.de = de; s.da = da; s.dr = dr;
      const o = this.probe.eval(s, -1);
      a = clamp(a + (load * W - o.lift - F * Math.sin(a)) / (o.Q * S.S * o.CLa * 1.08 + F), -0.12, most);
      de = clamp(de - o.M / Math.max(o.Mde, 1), -T.dn * D2R, T.up * D2R); da = clamp(da - o.L / Math.max(o.Lda, 1), -T.ail * D2R, T.ail * D2R); dr = clamp(dr - o.N / Math.max(o.Ndr, 1), -T.rud * D2R, T.rud * D2R);
    }
    t.alpha = a; t.de = de; t.da = da; t.dr = dr;
    s.u = V * Math.cos(a); s.w = V * Math.sin(a); s.de = de; s.da = da; s.dr = dr;
    return t;
  }

  // easy flying feels half the wind
  windShare() { return (this.assist === 'easy' ? 0.5 : 1) * shear(this.agl); }

  // the thrust of all engines (N); sideways ones make a turning moment, kept in this.twist
  push(mach, V) {
    const S = this.spec, E = S.engines, P = this.plant; let T = 0; this.twist = 0;
    const k = S.blackbird || S.eight ? 1 : P ? RAM.small(Math.min(mach, 0.9)) * Math.pow(this.air.rho / 1.225, 0.2) : RAM.nene(Math.min(mach, 1.1)), b = this.assist === 'easy' ? S.boost : 1, full = S.eight ? fullThrust(Math.max(this.pos.y, 0), V) : 0;
    for (let i = 0; i < E.length; i++) {
      const F = (full ? P.pull(i, full, V) : P ? P.engines[i].thrust : S.thrust * this.spool * (this.systems?.core ?? 1) * Math.pow(this.air.rho / 1.225, 0.7) * Math.min(1, this.air.rho / 0.3639)) * k * b;      // above 11 km, where it gets no colder, thrust falls as fast as the air thins
      T += F; this.twist -= E[i].y * F;
    }
    return T;
  }

  inertia() {
    const S = this.spec, B = this.body, I = S.I, o = this._I, P = this.plant;
    const m = S.blackbird || S.eight ? S.dry + P.fuel : P ? S.dry + 0.8 * P.fuel : S.mass - this.fuelUsed;
    let H = 0; for (let i = 0; i < S.engines.length; i++) H += S.engines[i].H * (P ? P.engines[i].n : (this.systems?.rpm ?? 0) / 12300);
    if (I.sr) { srInertia(m, o); B.set(m, o.xx, o.yy, o.zz, o.xz, 0, H); }
    else if (I.wing) { const a = this.sweep * S.aero.wing.oblique.max, c = Math.cos(a), n = Math.sin(a); B.set(m, I.xx + I.wing * c * c, I.yy + I.wing * n * n, I.zz, I.xz, I.wing * n * c, H); }
    else { const k = m / S.mass; B.set(m, I.xx * k, I.yy * k, I.zz * k, I.xz, 0, H); }
  }

  axes() {
    this._f.set(0, 0, -1).applyQuaternion(this.quat); this._u.set(0, 1, 0).applyQuaternion(this.quat); this._r.set(1, 0, 0).applyQuaternion(this.quat);
  }

  read() {
    const f = this._f, u = this._u, r = this._r;
    this.heading = ((Math.atan2(f.x, -f.z) / D2R) % 360 + 360) % 360;
    this.pitch = Math.asin(clamp(f.y, -1, 1));
    this.bank = Math.atan2(-r.y, u.y);
    this.V = this._va.copy(this.vel).addScaledVector(this.wind, -this.windShare()).length(); this.vs = this.vel.y;      // speed through the air, without the gusts
  }

  show(live) {
    const o = this.surfaces, s = this.sf, T = this.spec.travel;
    o.ailL = s.da / D2R; o.ailR = -o.ailL; o.elevL = o.elevR = -s.de / D2R; o.rud = s.dr / D2R; o.flap = this.flap * (this.spec.flap?.deg || 0); o.brake = this.systems?.brake ?? this.plant.brake;
    o.ail = o.ailL / T.ail; o.elev = s.de / D2R / (s.de > 0 ? T.up : T.dn); o.yaw = o.rud / T.rud; o.live = live; if (this.spec.eight) ybShow(o, this);
  }

  step(dt) {
    if (this.crashed || dt <= 0) return;
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n;
    const { x: wx, z: wz, y: wy } = this._g; this.sample(dt);
    // Deep in a hill, and not by flying into it: the hill came up round the aircraft, with heights that arrived late. The wheels would throw it out, four hundred kilometres high.
    // (Flown into a sheer wall it is just as deep, between two frames: that ends there.)
    if (!this.onGround && this.agl < -40) { if (!(this.world.late?.() || this.world.ground(wx, wz).y > wy + 20)) return this.crash('ground'); this.pos.y = this._g.y + 150; this.sample(dt); }
    for (let i = 0; i < n && !this.crashed; i++) {
      // gauges, engines and actuators need no more than 120 a second
      if (i % 2 === 0) { const two = i + 1 < n ? 2 * h : h; this.equipment(two, this.agl, this.V); this.around(two); }
      this.sub(h);
    }
    this._end = this.agl;
    this.read(); this.show(true); this.legs(dt);
  }

  // How much lower to draw the aircraft than it is, m, into this.hang. The models' legs do not move, and near lift-off or just
  // before touching down the real ones hang out: drawn so, the tyres stay on the runway for as long as they roll on it. Astride the
  // middle of a runway the main wheels stand where it has fallen away a little. At a touchdown it goes back gently, so that the
  // body sinks onto its legs in one movement.
  legs(dt) {
    if (this.spec.wheels.own) { this.hang = 0; return; }        // its legs move: whoever draws it presses them in as far as they are
    const l = this.wheels.list, [, side, sag] = this.spec.wheels.main, free = this.agl - this.spec.gearH - sag; let want = 0;
    if (this.gear >= 0.98 && free < 2) {
      if (this._g.paved) { const p = this.pos, r = this._r, y = (k) => this.world.ground(p.x + r.x * k, p.z + r.z * k).y; want = clamp(y(0) - (y(side) + y(-side)) / 2, 0, 0.04); }
      want = (want + Math.max(0, sag - (l[1].c + l[2].c) / 2)) * (1 - smooth(0.1, 2, free));
    }
    this.hang += (want - this.hang) * (1 - Math.exp(-dt * (want < this.hang ? 6 : 25)));
  }

  // The ground under the aircraft, once a frame: its height, which way it slopes, and what it is.
  sample(dt = 0) {
    const p = this.pos, G0 = this._g, gx0 = G0.gx, gz0 = G0.gz, g = this.world.ground(p.x, p.z), y = g.y, near = p.y - y < 40;
    G0.x = p.x; G0.z = p.z; G0.water = !!g.water; G0.paved = g.paved !== false; G0.gx = G0.gz = 0;
    // The slope is looked for on both sides, and the gentler one counts; none where one goes up and the other down. So the
    // edge of a runway, which stands a hand's breadth or two above the grass, is a step and not a slope. On the runway itself,
    // which falls away a little to either side for the rain, it is the mean of the two: level across the middle, true along it.
    if (near) {
      const W = this.world, s = (n, o) => { const a = n.y - y, b = y - o.y; return clamp((G0.paved && n.paved && o.paved && Math.abs(a - b) < 0.12 ? (a + b) / 2 : a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b) / 2, -0.35, 0.35); };
      G0.gx = s(W.ground(p.x + 2, p.z), W.ground(p.x - 2, p.z)); G0.gz = s(W.ground(p.x, p.z + 2), W.ground(p.x, p.z - 2));
    }
    if (this.onGround && this._end !== null) {
      // Finer ground can arrive while the aircraft stands on it. It is carried along then, not thrown; where the ground really falls away it flies on.
      // A step is taken in a third of a second: the ground the wheels feel starts where it was and eases to where it is.
      const d = p.y - y - this._lip - this._end, slow = d < 0 ? 1 : 1 - smooth(1, 1.35, this.V / this.spec.vStall);
      if (d < 0.7 + 0.02 * this.Vg) this._lip += d * slow;
      const w = 9, e = Math.exp(-w * dt), was = this._lip, c = this._lv + w * was; this._lip = (was + c * dt) * e; this._lv = (this._lv - w * c * dt) * e; if (Math.abs(this._lip) + Math.abs(this._lv) < 1e-5) this._lip = this._lv = 0; p.y -= was - this._lip;
      // The height map is flat pieces with sharp edges between them, which real ground is not. Rolling over an edge the legs
      // feel as much of it as a rise in real ground would give them; the rest the whole aircraft is carried through.
      const ex = G0.gx - gx0, ez = G0.gz - gz0, turn = Math.hypot(ex, ez), dv = ex * this.vel.x + ez * this.vel.z;
      if (dt > 0 && turn > 1e-5) {
        const k = (1 - Math.min(1, (6 * dt) / Math.abs(dv), (0.5 * dt) / turn)) * (dv > 0 ? 1 : 1 - smooth(1, 1.35, this.V / this.spec.vStall));
        this.vel.y += dv * k; this.quat.premultiply(this._dq.setFromUnitVectors(this._a.set(-gx0, 1, -gz0).normalize(), this._w.set(-gx0 - ex * k, 1, -gz0 - ez * k).normalize())).normalize();
      }
    }
    if (!this.onGround) this._lip = this._lv = 0;
    G0.y = y + this._lip; this.agl = p.y - G0.y;
    if (this.spec.wheels.own && near) this.wide(dt, y);
  }
  // A wing of 52 m and wheels 12 m apart do not stand on the ground there is under the middle: each leg, and each wing tip, has
  // its own. How much higher or lower it is than the smooth plane the rest reckons with; taken gently while it rolls.
  wide(dt, y) {
    const G0 = this._g, p = this.pos, f = this._f, r = this._r, W = this.world, k = this.onGround && dt > 0 ? 1 - Math.exp(-dt * 9) : 1;
    const over = (x, s) => { const dx = f.x * x + r.x * s, dz = f.z * x + r.z * s; return W.ground(p.x + dx, p.z + dz).y - y - G0.gx * dx - G0.gz * dz; };
    for (const w of this.wheels.list) w.under += (clamp(over(w.x, w.y), -0.45, 0.45) - w.under) * k;
    if (p.y - y < 28) for (const h of this.wheels.hard) if (Math.abs(h[1]) > 4) h[3] = over(h[0], h[1]);
  }
  height() { const G0 = this._g, p = this.pos; return p.y - G0.y - G0.gx * (p.x - G0.x) - G0.gz * (p.z - G0.z); }
  // how far wheel w stands above the smooth ground: nothing on a runway, lumps of a few centimetres on grass and earth
  bump(w) {
    if (this._g.paved) return 0;
    const f = this._f, r = this._r, x = this.pos.x + f.x * w.x + r.x * w.y, z = this.pos.z + f.z * w.x + r.z * w.y;
    return 0.011 * (Math.sin(x * 1.31 + z * 0.4) + Math.sin(z * 1.73 - x * 0.7) + 0.7 * Math.sin(x * 3.1 + z * 2.3));
  }

  // what changes slowly: the air at this height, the mass, the trim
  around(h) {
    isa(Math.max(this.pos.y, 0), this.air); this.inertia();
    this.trimKnob = this.systems?.switches.trim || this.plant?.trim || 0;
    const t = this.trim, s = this.sf, ground = this.onGround;
    if (this.assist === 'easy') { this._sw = this.sweep; this._fl = this.flap; if (!ground) { const k = 1 - Math.exp(-h * 2); t.de += (s.de - t.de) * k; t.da += (s.da - t.da) * k; t.dr += (s.dr - t.dr) * k; } }
    else if (this.autoTrim && (this._tt += h) > 0.1) { this.thumb(this._tt, ground); this._tt = 0; }
    // nose, tail and both wing tips against the roofs
    const S = this.spec;
    for (const [bx, by, bz] of S.hit || HIT) {
      const pt = this._pt.set(bx, by, bz).applyQuaternion(this.quat).add(this.pos), top = this.world.roof(pt.x, pt.y, pt.z);
      if (pt.y < top - 0.6) { this.crash('building'); break; }
    }
    // the whole of it against bridges and trees (touch.js)
    const met = this.crashed ? null : this.world.solid?.(this, S.hit || HIT); if (met) this.crash(met);
  }

  // Real flying: the thumb on the trim, ten times a second.
  thumb(h, ground) {
    const t = this.trim, I = this.input, S = this.spec, b = this.bank, far = Math.abs(b), free = Math.abs(I.pitch) + Math.abs(I.roll) + Math.abs(I.yaw) < 0.05;
    if (this.stall > 0.25 || (far > 1.35 && !free)) return;
    const V = ground ? 1.4 * S.vStall * Math.sqrt(1.225 / this.air.rho) : this.V, sw = this.sweep, fl = this.flap;
    let de = t.de, da = t.da, dr = t.dr;
    // What a turning wing or moving flaps do to the trim is taken out as they move. Left to the slow part below, the AD-1's
    // wing, which straightens as the aircraft slows and turns as it gains speed, throws it up and down until it hits the ground.
    if (Math.abs(sw - this._sw) > 1e-5 || Math.abs(fl - this._fl) > 1e-5) {
      this.sweep = this._sw; this.flap = this._fl; this.balance(V, 1, ground); de -= t.de; da -= t.da; dr -= t.dr;
      this.sweep = sw; this.flap = fl; this.balance(V, 1, ground); de += t.de; da += t.da; dr += t.dr;
      this._sw = sw; this._fl = fl;
    }
    // back on its wheels the trim goes back to where a take-off wants it, or the next one starts with the nose-up trim of the landing
    if (ground) { const k = 1 - Math.exp(-h / 2); this.balance(V, 1, true); t.de = de + (t.de - de) * k; t.da = da + (t.da - da) * k; t.dr = dr + (t.dr - dr) * k; this.carried = 1; return; }
    // what a pull of one g more does to the roll trim (a turned wing bends, and unevenly)
    this.daG = 0; if (sw > 0.02) { this.balance(V, 1.6); this.daG = t.da; this.balance(V, 1); this.daG = (this.daG - t.da) / 0.6; }
    // The rest follows the speed slowly. With the stick and pedals let go it also carries what a turn weighs, rolls out of the
    // turn at a few degrees a second (quicker out of a very steep one) and leans back to a level path, or, low down with the power
    // up, to a gentle climb. With too little power for that it goes down at a safe speed.
    const k = 1 - Math.exp(-h / (free ? 1 : 2.6)), va = this._va;
    const slow = V / (S.vStall * Math.sqrt((this.body.m / S.mass) * (1.225 / this.air.rho)) * (1 - (S.flapV ?? 0.13) * fl)), near = 1 - smooth(40, 200, this.agl), path = Math.asin(clamp(va.y / Math.max(V, 1), -1, 1)) - (I.throttle > 0.75 ? 0.07 * near * smooth(1.2, 1.7, slow) : 0);
    const load = !free ? 1 : far > 1.35 ? 0.5 : clamp(1 / Math.cos(b), 1, 1.5) - clamp((path > 0 ? 0.6 : 2) * path, -0.5 * smooth(1.2 - 0.1 * near, 1.5 - 0.2 * near, slow), 0.2);
    this.balance(V, load, false, free ? (0.75 + 0.2 * near) * S.aMax : undefined);
    if (free) {
      const s = this._s2, T = S.travel, turn = (G / Math.max(V, 20)) * Math.tan(clamp(b, -1, 1));
      s.p = -Math.sign(b) * (Math.min(0.15 * far, 0.07) + 0.3 * Math.max(far - 0.9, 0)); s.q = turn * Math.sin(b); s.r = turn * Math.cos(b); const o = this.probe.eval(s, -1); s.p = s.q = s.r = 0;
      t.de = clamp(t.de - o.M / Math.max(o.Mde, 1), -T.dn * D2R, T.up * D2R); t.da = clamp(t.da - o.L / Math.max(o.Lda, 1), -T.ail * D2R, T.ail * D2R); t.dr = clamp(t.dr - o.N / Math.max(o.Ndr, 1), -T.rud * D2R, T.rud * D2R);
    }
    t.de = de + (t.de - de) * k; t.da = da + (t.da - da) * k; t.dr = dr + (t.dr - dr) * k; this.carried += (load - this.carried) * k;
  }

  // The cockpit can run the same actuators and engine with the airframe
  // held in place. Ordinary flight calls this once per physics substep.
  equipment(h, agl=this.agl, V=this.V) {
    const S=this.spec, F=S.flap, I=this.input;
    let rate=1;
    if (S.retract) {
      // Keep the automatic schedule running in the background. Coming back
      // from manual selection between the two thresholds restores its last
      // command, even on a low pass or a slow initial climb.
      if (this.onGround) { this.gearAuto = true; this.gearMode = 'auto'; }
      else if (agl < (S.retract.below || 205) && V < S.retract.extendSpeed && (this.vel.y < -0.2 || this.flapSet > 0)) this.gearAuto = true;
      // coming down low with the power off is a landing, also a fast one; and a bob on the way down does not take the wheels up again
      else if (agl < 120 && I.throttle < 0.28 && this.vel.y < -0.2 && V < 1.35 * S.retract.extendSpeed) this.gearAuto = true;
      else if (agl > 12 && (agl > (S.retract.above || 240) || ((V > 1.115 * S.retract.extendSpeed || this._rise > (I.throttle > 0.6 ? 0 : 2.5)) && (I.throttle > 0.28 || agl > 120)))) this.gearAuto = false;
      this._rise = this.vel.y > .7 && this.flapSet === 0 ? this._rise + h : 0;          // how long it has been climbing
      this.gearDown = this.gearMode === 'auto' ? this.gearAuto : this.gearMode === 'down';
      const moving=Math.abs(+this.gearDown-this.gear)>.001 || (F&&Math.abs(this.flapSet/F.steps-this.flap)>.001);
      if(S.blackbird)rate=srAir(this,h,V);
      else if(S.eight)rate=ybAir(this,h,V);
      else{
        this.systems.step(h,this,moving);
        rate=this.systems.authority;
      }
      this.gear=clamp(this.gear+(this.gearDown?h:-h)*rate/S.retract.time,0,1);
      if(this.plant)this.plant.gear=this.gear;
    } else {
      const m=this.plant, a=m.air;
      a.alt=this.pos.y; a.speed=V; a.g=this.n; a.heading=this.heading; a.vs=this.vs;
      a.ground=this.onGround;
      a.alpha=this.alpha; a.beta=this.beta; a.roll=I.roll; a.pitch=I.pitch; a.yaw=I.yaw;a.brake=I.brake;a.steer=this.law.steer;
      if(Math.abs(I.throttle-m.lever)>1e-6)m.throttle(I.throttle);
      if(S.sweepV&&m.autoSkew)m.skewTarget=smooth(S.sweepV[0],S.sweepV[1],V);
      m.step(h); this.sweep=m.skew; this.spool=m.power; this.fuelUsed=.8*m.used;
      if(!m.powered)rate=0;
    }
    if(F) this.flap+=clamp(this.flapSet/F.steps-this.flap,-h*rate/F.time,h*rate/F.time);
    else this.flap=0;
    if(this.plant)this.plant.flaps=this.flap;
  }

  sub(h) {
    const S = this.spec, I = this.input, pos = this.pos, vel = this.vel, s = this._s, B = this.body, easy = this.assist === 'easy';
    this.t += h;
    this.axes();
    const f = this._f, u = this._u, r = this._r, agl = this.agl;

    /* ---- the air that meets it: its own speed over the ground, less the wind, less the gust */
    const share = this.windShare(), va = this._va.copy(vel).addScaledVector(this.wind, -share), V = va.length(), g = this.gusts, air = this.air;
    s.u = va.dot(f); s.v = va.dot(r); s.w = -va.dot(u); s.p = this.p; s.q = this.q; s.r = this.r;
    g.step(h, V, agl, this.wind.length() * share, this.rough * (easy ? 0.6 : 1), S.span, -(S.aero?.tail?.x ?? S.aero?.fin.x ?? -8));
    const gk = this.onGround ? smooth(4, 30, V) : 1;
    s.gu = g.u * gk; s.gv = g.v * gk; s.gw = g.w * gk; s.gp = g.p * gk; s.gwt = g.wt * gk; s.gvt = g.vt * gk;
    s.rho = air.rho; s.mach = V / air.a; s.agl = agl; s.flap = this.flap; s.gear = this.gear; s.sweep = this.sweep; s.brake = this.systems?.brake ?? this.plant.brake; s.plant = this.plant;
    s.de = this.sf.de; s.da = this.sf.da; s.dr = this.sf.dr;
    const o = this.flow.eval(s, h), T = this.push(s.mach, V);
    this.mach = s.mach; this.Vs = V; this.auth = clamp(Math.pow((0.5 * air.rho * V * V) / S.qRef, 0.6), 0, 1.12);
    this.beta = V > 2 ? Math.asin(clamp(s.v / V, -1, 1)) : 0;

    /* ---- the wheels */
    const vf = vel.dot(f), vr = vel.dot(r), vd = -vel.dot(u), n = this._n, G0 = this._g, nl = 1 / Math.sqrt(1 + G0.gx * G0.gx + G0.gz * G0.gz);
    this.Vg = Math.hypot(vel.x, vel.z);
    n[0] = (f.y - G0.gx * f.x - G0.gz * f.z) * nl; n[1] = (r.y - G0.gx * r.x - G0.gz * r.z) * nl; n[2] = -(u.y - G0.gx * u.x - G0.gz * u.z) * nl; n[3] = nl;
    this.slope = this.Vg > 0.5 ? (G0.gx * vel.x + G0.gz * vel.z) / this.Vg : 0; this.slopeP = Math.atan(G0.gx * f.x + G0.gz * f.z);
    let bl, br;
    if (this.systems) bl = br = Math.max(I.brake, this.systems.switches.brake);
    else if (S.blackbird || S.eight) bl = br = this.plant.wheelBrake;
    else { bl = this.plant.wheels[0].pressure; br = this.plant.wheels[1].pressure; }
    if (this.onGround && I.throttle < 0.02 && this.Vg < 0.5) bl = br = 1;          // left standing it stays where it is, on a slope as well: the brakes are set
    const w = this.wheels, F = w.step(h, this, B.m, n, agl, vf, vr, vd, bl, br, S.blackbird && this.plant?.sw?.nws === false ? 0 : this.law.steer, G0.paved, this._bump ??= (x) => this.bump(x));

    /* ---- all of it together */
    const X = o.X + T + F[0], Y = o.Y + F[1], Z = o.Z + F[2], M = this.mom;
    M[0] = o.L + F[3]; M[1] = o.M + F[4]; M[2] = o.N + F[5] + this.twist;
    // The drawn wheels of the Katy and the Pulqui stand so little behind the centre of gravity that, slow and tipped back, they
    // would sit down on the tail and stay there. Too slow for the elevator to do it, the nose is let down for them.
    if (w.load > 0 && !w.list[0].on && this.gear > 0.98) { const W = S.wheels, short = 1.1 * Math.tan(W.tail * D2R) * S.gearH + W.main[0]; if (short > 0) M[1] -= B.m * G * short * (1 - smooth(0.3, 0.6, V / S.vStall)); }
    const mg = B.m * G, soft = 1 - Math.exp(-h * 14);
    this.sideload += (o.Y / mg - this.sideload) * (1 - Math.exp(-h * 3));
    this.n += (-Z / mg - this.n) * (1 - Math.exp(-h * 40));
    this.gx += (X / mg - this.gx) * soft; this.gy += (Y / mg - this.gy) * soft; this.gz += (-Z / mg - this.gz) * soft;

    /* ---- the pilot, and the surfaces on their way to where they are asked to be */
    const law = this.law, sf = this.sf, k = 1 - Math.exp(-h * 32), rate = S.travel.rate * D2R * h * (S.blackbird ? clamp(this.plant.surfaces / 2250, 0, 1) : S.eight ? this.plant.hyd : 1);
    if (easy) law.easy(h); else law.real(h);
    sf.de += clamp((law.de - sf.de) * k, -rate, rate); sf.da += clamp((law.da - sf.da) * k, -rate, rate); sf.dr += clamp((law.dr - sf.dr) * k, -rate, rate);

    /* ---- move */
    const im = 1 / B.m, vy0 = vel.y, vx0 = vel.x, vz0 = vel.z, touching = w.load > 0;
    vel.addScaledVector(f, X * im * h).addScaledVector(r, Y * im * h).addScaledVector(u, -Z * im * h); vel.y -= G * h;
    if (touching) pos.addScaledVector(vel, h); else { pos.x += 0.5 * h * (vx0 + vel.x); pos.y += 0.5 * h * (vy0 + vel.y); pos.z += 0.5 * h * (vz0 + vel.z); }
    B.turn(this, M[0], M[1], M[2], h);
    const wv = this._w.set(this.q, -this.r, -this.p), wl = wv.length();
    if (wl > 1e-9) this.quat.multiply(this._dq.setFromAxisAngle(wv.multiplyScalar(1 / wl), wl * h)).normalize();
    this.agl = this.height();

    /* ---- read-outs that are wanted between frames */
    const was = this.stall; this.alpha = V > 2 ? o.alpha : 0; this.thrust = T; this.stall = V > 5 ? Math.max(o.stallL, o.stallR) : 0;
    if (this.stall > 0.5 && was <= 0.5 && !this.onGround) this.events.push('stall');
    this.buffet = this.onGround ? 0.25 * s.brake * Math.min(o.Q / S.qRef, 1.5) : o.buffet;
    const rough = touching ? (G0.paved ? 0.02 : 0.35) * Math.min(this.Vg / 30, 1) + w.scrape * 0.5 : 0; this.rumble += (rough - this.rumble) * (1 - Math.exp(-h * 12));

    this.ground(h, touching);
  }

  // Touching, leaving, and hitting the ground.
  ground(h, touching) {
    const S = this.spec, w = this.wheels, G0 = this._g, agl = this.agl;
    this.wow = touching; this.off = touching ? 0 : this.off + h;
    if (G0.water && (touching || agl <= S.gearH * (this.gear > 0.98 ? 1 : 0.5))) return this.crash('water');       // wheels do not roll on water
    if (w.hit || agl < 0.3 * S.gearH) return this.crash('ground');
    if (touching) {
      const th = Math.asin(clamp(this._f.y, -1, 1)) - this.slopeP, bank = Math.atan2(-this._r.y, this._u.y);
      // a wheel or the tail that brushes the runway in the first second after it has left is part of the take-off, not a landing
      const first = !this.onGround && this.t - this._up > 1;
      // As before: dropped on at more than 4.2 m/s, a wing down by 14 degrees, or on its nose, it is wrecked. A leg pressed far past its stop folds.
      // (Only from the air: rolling over a bank in the ground is a jolt, not a landing.)
      if (w.worst > 1.9 || (first && (w.met >= 4.2 || Math.abs(bank) >= 14 * D2R || th < -6 * D2R || (th < -3 * D2R && w.met > (this.assist === 'easy' ? 3 : 1.8)) || th > 17 * D2R))) return this.crash('ground');
      if (first) { if (!this._hop) this.events.push('touchdown'); this._dn = this.t; } this._hop = false; this.onGround = true;
      if (w.scrape > 0.05 && !this._scrape) this.events.push('tailstrike'); this._scrape = w.scrape > 0;
    } else if (this.onGround && (agl > S.gearH + 1.2 || (this.off > 0.22 && agl > S.gearH + 0.1))) {
      this.onGround = false; this.gammaT = Math.asin(clamp(this._va.y / Math.max(this.Vs, 1), -1, 1));
      if (this.law.rot) this.gammaT = Math.max(this.gammaT, 4 * D2R);      // easy: told to take off, it climbs away
      this.law.reset(); if (this.t - this._dn < 3) { this._hop = true; if (this.input.throttle < 0.3) this.gammaT = Math.min(this.gammaT, -0.01); } else { if (this.input.throttle > 0.45) this.law.want = 0; if (this.t - this._up > 2) this.events.push('liftoff'); this._up = this.t; }      // off the end of a short runway it may sink at first: level again as soon as it has the speed
    } else if (this._hop && this.off > 1.2) { this._hop = false; this.events.push('liftoff'); }      // a bounce is part of the landing, until it is clearly flying again
  }

  crash(what) { this.crashed = true; this.events.push('crash:' + what); }
}
