// plant.js — what works inside the YB-49 while it flies: eight Allison J35 jets, four tanks, two generators, the boost that
// moves the surfaces, the doors of the wing slots, the wheel brakes. No drawing in here; runs in Node too.
//
// PUBLISHED: thrust of one engine against height and speed, NACA RM E8F09 (figure 22); by how much more of it there is high up,
// fitted to the climbs in the Air Force's own sheet of 20 Dec 1949 (Standard Aircraft Characteristics, YB-49); 7700 rpm; fuel
// 14,542 US gallons in four tanks, each for two engines; generators on engines 4 and 5 only; nothing useful below half speed,
// where the boost pumps fade as well; the handbook's half minute from idle to full by hand.
// EST: how quickly the engines answer here (about five times as quick as by hand in the real one, or a go-around would be over
// before they came up), temperatures between the published ends, oil, electrical load.
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const norm = (x, a, b) => clamp((x - a) / (b - a));
const lag = (x, to, h, time) => to + (x - to) * Math.exp(-h / time);
const to = (x, goal, step) => x + clamp(goal - x, -step, step);
const table = (X, Y) => (x) => { const n = X.length; if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; let i = 1; while (X[i] < x) i++; return Y[i - 1] + ((Y[i] - Y[i - 1]) * (x - X[i - 1])) / (X[i] - X[i - 1]); };

export const RPM = 7700, FULL = 17790;                                   // N at rest at sea level
// kN by height (m) and true airspeed (m/s); the sea-level row is the rating
const HIGH = [0, 1524, 3048, 6096, 9144, 12192, 13716], FAST = [0, 89, 165, 230, 268];
const KN = [[17.8, 16.7, 16.6, 17.2, 17.8], [15.7, 14.8, 14.7, 15.1, 15.7], [13.3, 12.7, 12.6, 13.0, 13.6], [9.6, 8.9, 9.2, 9.5, 10.2], [6.6, 6.2, 6.4, 6.7, 7.2], [4.5, 3.95, 4.3, 4.8, 5.35], [3.6, 3.2, 3.45, 3.8, 4.2]].map((r) => table(FAST, r));
export function fullThrust(h, V) {
  if (h > 13000) return fullThrust(13000, V) * Math.exp(-(h - 13000) / 6342);           // it gets no colder up there: thrust falls with the pressure
  h = Math.max(h, 0); let i = 1; while (i < HIGH.length - 1 && HIGH[i] < h) i++;
  const t = (h - HIGH[i - 1]) / (HIGH[i] - HIGH[i - 1]);
  return 1000 * (1 + (0.2 * Math.min(h, 12192)) / 12192) * (KN[i - 1](V) * (1 - t) + KN[i](V) * t);
}
// share of full thrust against share of full speed [the same NACA report], and the other way round for the lever: a lever that
// asks for speed would do next to nothing over its first half
const N = [0, 0.2, 0.40, 0.50, 0.72, 0.82, 0.91, 0.95, 0.985, 1], T = [-0.04, -0.02, 0.035, 0.055, 0.20, 0.43, 0.70, 0.82, 0.94, 1];
const byRpm = table(N, T), rpmFor = table(T, N);
const IDLE = { ground: 0.40, air: 0.50 };                                // in the air the lever's stop is where the pumps still work, as the handbook wants it
const TANK = 11048, OIL = 37.9;                                          // kg, litres

const engine = (i, lit, n) => ({ i, lever: 0, n, rpm: n * RPM, power: 0, share: 0, thrust: 0, egt: 15, flow: 0, oil: OIL, oilT: lit ? 70 : 15, oilP: 0, lit, start: 0, smoke: 0, angle: (i * 2.4) % 6.28, phase: lit ? 'Running' : 'Off', trip: '' });

export class EightJets {
  constructor(live = false, lever = 0, air = false) {
    this.id = 'yb49'; this.twin = false; this.capacity = 4 * TANK;
    this.air = { speed: 0, alt: 0, mach: 0, eas: 0, heading: 0, bank: 0, theta: 0, alpha: 0, beta: 0, vs: 0, g: 1, ground: !air, groundSpeed: 0, roll: 0, pitch: 0, yaw: 0, brake: 0, steer: 0 };
    this.reset(live, lever);
  }
  // 17,860 kg in the tanks make the 60,586 kg the published climbs and speeds are for
  reset(live = false, lever = 0) {
    this.lever = clamp(lever); this.tanks = [4465, 4465, 4465, 4465]; this.used = 0; this.elapsed = 0;
    this.sw = { master: live, nav: live, lamps: live, brake: false, damper: false };
    this.engines = Array.from({ length: 8 }, (_, i) => engine(i, live, live ? this.goal(this.lever) : 0));
    this.hyd = +live; this.volt = live ? 28 : 0; this.amps = 0; this.charge = 1; this.gens = [live, live];
    this.slot = 1; this.slotUp = true; this.gear = 1; this.flaps = 0; this.brake = 0; this.wheelBrake = 0; this.wheelSpeed = 0; this.wheelAngle = 0;
    this.trim = this.rollTrim = this.yawTrim = this.toeDifference = 0; this.skew = this.skewTarget = 0;
    for (const e of this.engines) { e.lever = this.lever; e.share = e.lit ? byRpm(e.n) : 0; e.egt = this.heat(e, 0); }
    this.sum();
  }
  get fuel() { const t = this.tanks; return t[0] + t[1] + t[2] + t[3]; }
  get powered() { return this.volt > 17; }
  get active() { let n = 0; for (const e of this.engines) n += +e.lit; return n; }
  get lit() { return this.active > 0; }
  get status() {
    const out = this.engines.filter((e) => !e.lit && !e.start);
    if (this.engines.some((e) => e.start)) return 'Starting';
    if (out.length === 8) return this.fuel < 1 ? 'Out of fuel' : 'Engines off';
    if (out.length) return out.length === 1 ? 'Engine ' + (out[0].i + 1) + ' off' : 'Engines ' + out.map((e) => e.i + 1).join(' ') + ' off';
    return this.fuel < 1500 ? 'Fuel low' : '';
  }
  enabled() { return true; }
  switch(k) { if (Object.hasOwn(this.sw, k)) this.sw[k] = !this.sw[k]; }
  setFuel(share) { this.tanks.fill(TANK * clamp(share)); }
  goal(lever) { const idle = this.air.ground ? IDLE.ground : IDLE.air, low = byRpm(idle); return Math.max(idle, rpmFor(low + (1 - low) * lever)); }
  throttle(x, i = -1) {
    if (i < 0) for (const e of this.engines) e.lever = clamp(x); else this.engines[i].lever = clamp(x);
    let s = 0; for (const e of this.engines) s += e.lever; this.lever = s / 8;
  }
  start(i) { const e = this.engines[i]; if (e.lit || e.start) return ''; if (this.tanks[i >> 1] <= 0) return 'Tank empty'; this.sw.master = true; e.start = 0.001; e.trip = ''; return ''; }
  stop(i, why = '') { const e = this.engines[i]; e.lit = false; e.start = 0; e.trip = why; }
  // newtons from one engine at this height and speed; one that is out holds back a little, more the faster it is flown
  pull(i, full, V) { const e = this.engines[i]; return e.lit ? full * e.share : -0.15 * FULL * clamp(V / 224, 0, 1.6); }
  heat(e, rush) { return e.lit ? 420 + 170 * norm(e.n, 0.40, 1) ** 1.5 + 60 * rush : 15; }          // deg C: 538 to 593 at full speed and 649 for a moment are PUBLISHED

  step(dt) { while (dt > 0.05001) { this.tick(0.05); dt -= 0.05; } if (dt > 0) this.tick(dt); }
  tick(h) {
    const a = this.air, s = this.sw; this.elapsed += h;
    let top = 0;
    for (const e of this.engines) {
      const tank = e.i >> 1;
      if (e.lit && this.tanks[tank] <= 0) this.stop(e.i, 'Tank empty');
      if (e.start) { e.start += h; if (e.n > 0.12) e.lit = true; if (e.n > 0.3) e.start = 0; else if (e.start > 40) this.stop(e.i, 'No light'); }
      // slow to gather speed from idle, quick once it is up
      const goal = e.lit && !e.start ? this.goal(e.lever) : e.start ? 0.34 : clamp(a.speed / 600, 0, 0.3), n = e.n, up = e.start ? 0.05 : n < 0.55 ? 0.075 : n < 0.75 ? 0.11 : 0.17;
      e.n = clamp(n + clamp((goal - n) * 1.8, e.lit ? -0.17 : -0.05, up) * h, 0, 1.02); const rush = clamp((goal - e.n) * 4, 0, 1);
      e.rpm = e.n * RPM; e.angle = (e.angle + e.rpm * 0.10472 * h) % 6.283185;
      e.share = e.lit ? byRpm(e.n) : 0; e.power = e.lit ? norm(e.share, 0.03, 1) : 0;
      e.egt = lag(e.egt, this.heat(e, rush), h, e.lit ? 1.4 : 25); e.smoke = lag(e.smoke, e.lit ? 0.12 + 0.6 * e.power + 0.28 * rush : 0, h, 0.5);
      e.oilP = lag(e.oilP, 3.1 * norm(e.n, 0.05, 0.6), h, 0.6); e.oilT = lag(e.oilT, e.lit ? 62 + 38 * e.n : 15, h, e.lit ? 60 : 300);
      e.flow = e.lit ? (0.12 + 0.88 * Math.max(e.share, 0) ** 1.05) * 0.554 * (fullThrust(a.alt, a.speed) / 16900) : 0;       // kg/s; 0.554 at full thrust at sea level PUBLISHED
      const q = Math.min(this.tanks[tank], e.flow * h); this.tanks[tank] -= q; this.used += q;
      e.phase = e.start ? 'Starting' : e.lit ? (e.power < 0.06 ? 'Idle' : 'Running') : e.n > 0.02 ? 'Windmilling' : 'Off';
      if (e.n > top) top = e.n;
    }
    // the boost: a pump on every engine; without them an electric drive moves the elevons, slowly
    this.hyd = lag(this.hyd, Math.max(norm(top, 0.2, 0.38), 0.3 * +(this.charge > 0)), h, 0.8);
    for (let i = 0; i < 2; i++) this.gens[i] = this.engines[3 + i].n > 0.34 && this.engines[3 + i].lit;
    const on = +this.gens[0] + +this.gens[1], load = s.master ? 38 + 22 * +s.nav + 9 * +s.lamps + 60 * Math.abs((this._g ?? this.gear) - this.gear) / Math.max(h, 1e-6) : 0; this._g = this.gear;
    this.charge = clamp(this.charge + ((on ? 0.004 : -load / 90000) * h)); this.volt = !s.master ? 0 : on ? 28 : this.charge > 0 ? 22 + 3 * this.charge : 0; this.amps = on ? load : -load;
    // the doors of the slots near the wing tips: open when slow and on the ground, by themselves
    if (a.ground || a.eas < 80) this.slotUp = true; else if (a.eas > 86) this.slotUp = false;
    this.slot = to(this.slot, +this.slotUp, (h * this.hyd) / 2.5);
    // both split rudders open together are the air brake, 60 degrees in a second
    this.brake = to(this.brake, a.brake, h * 1.2 * this.hyd); this.wheelBrake = to(this.wheelBrake, Math.max(a.brake, +s.brake), h * 4);
    if (a.ground) this.wheelSpeed = a.groundSpeed; else this.wheelSpeed = lag(this.wheelSpeed, 0, h, 5); this.wheelAngle = (this.wheelAngle + (this.wheelSpeed / 0.8255) * h) % 6.283185;
    this.sum();
  }
  sum() {
    const full = fullThrust(this.air.alt, this.air.speed); let p = 0, f = 0;
    for (const e of this.engines) { e.power = e.lit ? norm(e.share, 0.03, 1) : 0; e.thrust = this.pull(e.i, full, this.air.speed); p += e.power; f += e.thrust; }
    this.power = p / 8; this.thrust = f;
  }
}

// what the flight tells its systems, and the systems a stretch of time further on. `fresh`: put where they would have settled.
// Gives back how well the boost moves things, 0..1.
export function ybAir(f, h, V, fresh = false) {
  const p = f.plant, a = p.air, I = f.input;
  a.speed = V; a.alt = Math.max(0, f.pos.y); a.mach = V / f.air.a; a.eas = V * Math.sqrt(f.air.rho / 1.225); a.heading = f.heading; a.bank = f.bank; a.theta = f.pitch; a.alpha = f.alpha; a.beta = f.beta; a.vs = f.vs; a.g = f.n;
  a.ground = f.onGround; a.groundSpeed = f.Vg; a.roll = I.roll; a.pitch = I.pitch; a.yaw = I.yaw; a.brake = I.brake; a.steer = f.law?.steer || 0; p.gear = f.gear;
  if (Math.abs(I.throttle - p.lever) > 1e-6) p.throttle(I.throttle);
  if (fresh) { p.slotUp = a.ground || a.eas < 83; p.slot = +p.slotUp; for (const e of p.engines) if (e.lit) { e.n = p.goal(e.lever); e.share = byRpm(e.n); } p.sum(); }
  else p.step(h);
  f.spool = p.power; f.fuelUsed = p.used; f.mach = a.mach;
  return p.hyd;
}
