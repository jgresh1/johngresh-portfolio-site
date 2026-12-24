// wheels.js — the undercarriage: a spring and a damper over each wheel, and a tyre that grips until it slides.
//
// A wheel pushes only where it touches, so weight moves forward under braking, one wheel can touch before the other, the
// aircraft bounces if it is dropped on, and the nose wheel turns it. A tyre is a short stiff brush: it bends sideways
// while it rolls, pushes back in proportion, and gives up at what the surface can hold. The same brush holds the
// aircraft still on its brakes, on a slope as well.
//
// The legs are made so that the aircraft at rest stands exactly at the height the models were drawn for (spec.gearH):
// each leg is longer than that by what its share of the weight presses it in. One that stands with its nose up (the YB-49)
// has legs of two lengths: the foot's depth below the centre of gravity is then given for each (the fourth number).
const G = 9.81, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const KAPPA = 40, SIGMA = 0.35;                         // brush stiffness (per metre, times the load) and the roll it takes to bend. EST: the usual size for small aircraft tyres
const MU = { paved: 0.72, ground: 0.42 }, ROLL = { paved: 0.02, ground: 0.055 }, BRAKE = 0.5;                                            // EST: dry tarmac; grass and earth

export class Wheels {
  constructor(spec) {
    const W = spec.wheels, m = spec.mass; this.spec = spec; this.W = W;
    const th0 = ((W.sit || 0) * Math.PI) / 180, foot = ([x, , , z = spec.gearH]) => x * Math.cos(th0) + z * Math.sin(th0), front = W.sit ? foot(W.nose) : W.nose[0], back = W.sit ? foot(W.main) : W.main[0];          // how far ahead of the centre of gravity they stand
    const span = front - back, fn = (m * G * -back) / span, fm = (m * G * front) / span / 2;
    const leg = ([x, y, sag, z = spec.gearH], F, nose) => { const k = F / sag; return { x, y, z: z + sag, under: 0, sag, k, m: F / G, nose, c: 0, dc: 0, N: 0, on: false, zs: 0, zl: 0, slip: 0, skid: 0, spin: 0 }; };
    this.list = [leg(W.nose, fn, true), leg([W.main[0], -W.main[1], W.main[2], W.main[3]], fm, false), leg(W.main, fm, false)];
    this.F = [0, 0, 0, 0, 0, 0]; this.load = 0; this.steer = 0; this.scrape = 0;
    // what of the airframe can meet the ground first: tail (for the angle it scrapes at), wing tips, nose, belly
    const tx = W.tailX, th = spec.gearH - Math.tan((W.tail * Math.PI) / 180) * (W.main[0] - tx);
    this.tail = [tx, 0, W.tailZ ?? th]; this.skids = W.tailY ? [[tx, -W.tailY, W.tailZ], [tx, W.tailY, W.tailZ]] : [this.tail];
    const [ax, ay, az] = W.tip;
    this.hard = [[ax, -ay, az, 0], [ax, ay, az, 0], [...W.nosePt, 0], ...(W.belly || []).map((p) => [...p, 0])];          // the fourth: how much higher or lower than under the middle the ground is there (a wide one: flight.js, sample)
    this.calm();
  }
  calm() { for (const w of this.list) { w.c = w.dc = w.N = w.zs = w.zl = w.slip = w.skid = 0; w.on = false; } this.load = 0; this.scrape = 0; }
  settle() { for (const w of this.list) { w.c = w.sag; w.N = w.k * w.sag; w.on = true; w.zs = w.zl = 0; } this.load = this.spec.mass * G; }

  // Forces and moments in body axes (x ahead, y starboard, z down) into this.F.
  // f: rates p q r and mass; n: the ground's upright in body axes; agl: height of the centre of gravity over it;
  // u v w: speed over the ground in body axes; brake [left, right] 0..1; steer (rad, + right); rough: whether off the paving, bump(i): bumps under wheel i (m)
  step(h, f, m, n, agl, u, v, w, brakeL, brakeR, steer, paved, bump) {
    const F = this.F, S = this.spec; F.fill(0); this.load = 0; this.worst = 0; this.met = 0; this.hit = ''; this.scrape = 0; this.tip = 0;
    const p = f.p, q = f.q, r = f.r, nx = n[0], ny = n[1], nz = n[2];
    if (agl > S.gearH + 4) { for (const w0 of this.list) { w0.on = false; w0.N = 0; w0.c = 0; w0.dc = 0; w0.zs = w0.zl = 0; w0.spin *= Math.exp(-h * 0.35); } return F; }
    const push = (x, y, z, fx, fy, fz) => { F[0] += fx; F[1] += fy; F[2] += fz; F[3] += y * fz - z * fy; F[4] += z * fx - x * fz; F[5] += x * fy - y * fx; };
    const mu = paved ? MU.paved : MU.ground, roll = paved ? ROLL.paved : ROLL.ground;
    if (f.gear > 0.98) for (const g of this.list) {
      const x = g.x, y = g.y, z = g.z;                                                         // the leg at full stretch
      const c = -(agl * n[3] + x * nx + y * ny + z * nz) + g.under + bump(g);
      const vx = u + q * z - r * y, vy = v + r * x - p * z, vz = w + p * y - q * x;
      if (c <= 0) { g.on = false; g.c = 0; g.N = 0; g.dc = 0; g.zs = g.zl = g.slip = g.skid = 0; g.spin *= Math.exp(-h * 0.35); continue; }
      const dc = -(vx * nx + vy * ny + vz * nz);                                               // closing, m/s
      if (!g.on) { g.on = true; if (dc > this.met) this.met = dc; } g.c = c; g.dc = dc;
      const over = c - this.W.travel * 0.7, d = 2 * Math.sqrt(g.k * g.m);
      let N = g.k * c + (over > 0 ? g.k * 5 * over + g.k * 60 * over * over : 0) + d * (dc > 0 ? 0.42 : 0.75) * dc; if (N < 0) N = 0;
      if (c > this.W.travel) this.worst = Math.max(this.worst, c / this.W.travel);
      g.N = N; this.load += N;
      // along and across the wheel, in the plane of the ground
      const st = g.nose ? steer : 0; let ax = Math.cos(st), ay = Math.sin(st), az = 0; const dn = ax * nx + ay * ny; ax -= dn * nx; ay -= dn * ny; az -= dn * nz;
      const l = 1 / Math.sqrt(ax * ax + ay * ay + az * az); ax *= l; ay *= l; az *= l;
      const sx = ay * nz - az * ny, sy = az * nx - ax * nz, sz = ax * ny - ay * nx;           // to the wheel's right
      const vl = vx * ax + vy * ay + vz * az, vs = vx * sx + vy * sy + vz * sz, av = Math.abs(vl), soft = 1.75 / (1 + av * 0.8);
      const B = roll + (g.nose ? 0 : (this.W.brake || BRAKE) * (g.y < 0 ? brakeL : brakeR)) * (paved ? 1 : 0.75);
      const lim = Math.min(B, mu) / KAPPA; g.zl = clamp(g.zl + vl * h, -lim, lim);
      const Fl = -N * clamp(KAPPA * g.zl + soft * vl, -Math.min(B, mu), Math.min(B, mu));
      const rest = Math.sqrt(Math.max(mu * mu - B * B, 0.04 * mu * mu)), top = rest / KAPPA;
      g.zs = clamp((g.zs + vs * h) / (1 + (av * h) / SIGMA), -top, top);
      const Fs = -N * clamp(KAPPA * g.zs + soft * vs, -rest, rest);
      g.slip = vs; g.skid = Math.abs(g.zs) / top; g.spin += (vl - g.spin) * (1 - Math.exp(-h * 18));
      push(x, y, z - g.c, N * nx + Fl * ax + Fs * sx, N * ny + Fl * ay + Fs * sy, N * nz + Fl * az + Fs * sz);
    } else for (const g of this.list) { g.on = false; g.N = g.c = g.zs = g.zl = 0; }
    // the tail skid, or the lower fins either side
    for (const [x, y, z] of this.skids) {
      const c = -(agl * n[3] + x * nx + y * ny + z * nz);
      if (c > 0) {
        const vx = u + q * z - r * y, vy = v + r * x - p * z, vz = w + p * y - q * x, dc = -(vx * nx + vy * ny + vz * nz), k = m * 90;
        const N = Math.max(0, k * c + m * 9 * dc), sp = Math.hypot(vx, vy) + 0.3;
        push(x, y, z, N * nx - (0.35 * N * vx) / sp, N * ny - (0.35 * N * vy) / sp, N * nz); this.scrape = Math.max(this.scrape, Math.min(1, N / (m * 3))); this.load += N;
        if (c > 0.35) this.hit = 'tail';
      }
    }
    // The tips of a very wide wing are the first thing down, at a bank of a few degrees with the nose up. Brushing the ground they are
    // pushed up again, and hold that side back; only where they dig in, or come down hard, is it a crash. (EST: how stiff.)
    if (S.eight) for (const P of this.hard) if (Math.abs(P[1]) > 20) {
      const [x, y, z] = P, c = P[3] - (agl * n[3] + x * nx + y * ny + z * nz); if (c <= 0) continue;
      const vx = u + q * z - r * y, vy = v + r * x - p * z, vz = w + p * y - q * x, dc = -(vx * nx + vy * ny + vz * nz), sp = Math.hypot(vx, vy) + 0.3;
      if (c > 0.7 || dc > 3.5) { this.hit = 'body'; return F; }
      const N = Math.max(0, m * (3 * c + 1.2 * dc)), fr = (0.3 * N) / sp; push(x, y, z, N * nx - fr * vx, N * ny - fr * vy, N * nz); this.scrape = Math.max(this.scrape, Math.min(1, 0.2 + N / m)); this.tip = Math.sign(y);
    }
    for (const P of this.hard) if (!(S.eight && Math.abs(P[1]) > 20) && agl * n[3] + P[0] * nx + P[1] * ny + P[2] * nz < P[3] - 0.02) { this.hit = 'body'; break; }
    return F;
  }
}
