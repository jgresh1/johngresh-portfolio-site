// air.js — the air the aircraft flies in: how dense and warm it is, and how it moves. Runs in Node too.
//
// The International Standard Atmosphere (ISO 2533) to 32 km. Rough air is a Dryden gust field in the form of the US
// flying-qualities specification MIL-F-8785C: three components and a rolling one, noise shaped so that its swirls
// have the size and strength measured in real air (small and quick near the ground, hundreds of metres long above
// 600 m). The aircraft flies through it, so what is felt is a change of angle of attack or sideslip and the wing
// does the rest; nothing here pushes on the aircraft by itself.
const R = 287.053, GAM = 1.4, G0 = 9.80665;
// base height (m), temperature (K), lapse (K/m), pressure (Pa)
const LAYERS = [[0, 288.15, -0.0065, 101325], [11000, 216.65, 0, 22632.1], [20000, 216.65, 0.001, 5474.89], [32000, 228.65, 0.0028, 868.02]];
export function isa(h, out = {}) {
  h = h < -1000 ? -1000 : h > 40000 ? 40000 : h;
  let i = 0; while (i < 3 && h >= LAYERS[i + 1][0]) i++;
  const [h0, T0, L, p0] = LAYERS[i], T = T0 + L * (h - h0);
  out.T = T; out.p = L ? p0 * Math.pow(T / T0, -G0 / (L * R)) : p0 * Math.exp((-G0 * (h - h0)) / (R * T0));
  out.rho = out.p / (R * T); out.a = Math.sqrt(GAM * R * T);
  return out;
}

// The wind handed over is the wind at the aircraft's height as the weather model has it, which grows slowly with
// height and does not know how close the ground is. Friction slows the lowest air: a power law up to 130 m and, in
// the last ten metres, the logarithmic one for open country (a runway: roughness length 3 cm). Above that the
// extra dies away, so the two join without a kink.
export function shear(agl) {
  const h = agl < 0.4 ? 0.4 : agl;
  if (h < 10) return Math.log(h / 0.03 + 1) / Math.log(10 / 0.03 + 1);
  if (h < 130) return Math.pow(h / 10, 0.143);
  return 1 + 0.4427 * Math.max(0, 1 - (h - 130) / 1400);
}

const S3 = Math.sqrt(3), FT = 0.3048;
export class Gusts {
  constructor(seed = 1) { this.seed(seed); }
  seed(n) { this.k = (n * 2654435761) >>> 0 || 1; this.spare = null; this.calm(); }
  calm() { this.xu = this.v1 = this.v2 = this.w1 = this.w2 = this.xp = 0; this.u = this.v = this.w = this.p = this.q = this.r = 0; this.wt = this.vt = 0; }
  // a normal deviate (Marsaglia's polar method) from a 32-bit xorshift: the same flight gives the same gusts
  rnd() { let x = this.k; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; this.k = x >>> 0; return this.k / 4294967296; }
  normal() {
    if (this.spare !== null) { const s = this.spare; this.spare = null; return s; }
    let a, b, s; do { a = this.rnd() * 2 - 1; b = this.rnd() * 2 - 1; s = a * a + b * b; } while (s >= 1 || s === 0);
    const m = Math.sqrt((-2 * Math.log(s)) / s); this.spare = b * m; return a * m;
  }
  // h seconds on, at airspeed V (m/s), `agl` m up, wind (m/s) near the ground, `rough` 0 calm .. 1 storm, wing span b, tail arm lt.
  // u ahead, v to starboard, w down (m/s, the air's own movement, body axes); p, q, r the turning of the air as the wing and the tail meet it.
  step(h, V, agl, wind, rough, b, lt) {
    V = V < 8 ? 8 : V;
    const f = Math.min(Math.max(agl / FT, 10), 1000), g = 0.177 + 0.000823 * f;
    // size of the swirls: MIL-F-8785C below 1000 ft, 533 m above 2000 ft, straight between
    const lowL = f / Math.pow(g, 1.2), k = Math.min(Math.max((agl / FT - 1000) / 1000, 0), 1);
    const Lw = (Math.min(f, 1000) * (1 - k) + 1750 * k) * FT, Lu = (lowL * (1 - k) + 1750 * k) * FT;
    // strength: a tenth of the wind near the ground, and what the weather says of the air. `rough` of 1 is 2.7 m/s,
    // about "severe"; the everyday 0.1 is a light tremble of 0.25.
    const free = 2.7 * rough, near = Math.min(0.1 * wind, 3.2) * (0.35 + 0.65 * Math.min(rough * 2.5, 1));
    const lowK = 1 - Math.min(Math.max((agl - 150) / 450, 0), 1);
    const sw = Math.hypot(free * (1 - 0.35 * lowK), near * lowK), su = sw * (1 + (1 / Math.pow(g, 0.4) - 1) * lowK);
    if (sw < 1e-4) { if (this.u || this.w) this.calm(); return; }
    const n = (x, tau) => { const a = Math.exp(-h / tau); return a * x + Math.sqrt(1 - a * a) * this.normal(); };
    const tu = Lu / V, tv = Lu / V, tw = Lw / V;
    this.xu = n(this.xu, tu);
    // (1 + sqrt3 T s) / (1 + T s)^2 as two lags in line, scaled to unit variance
    const av = 1 - Math.exp(-h / tv), aw = 1 - Math.exp(-h / tw);
    this.v1 = n(this.v1, tv); this.v2 += (this.v1 - this.v2) * av;
    this.w1 = n(this.w1, tw); this.w2 += (this.w1 - this.w2) * aw;
    this.u = su * this.xu;
    this.v = su * (this.v2 + S3 * (this.v1 - this.v2)) * Math.SQRT1_2;
    this.w = sw * (this.w2 + S3 * (this.w1 - this.w2)) * Math.SQRT1_2;
    // rolling gust: swirls about the size of the wing
    this.xp = n(this.xp, (4 * b) / (Math.PI * V));
    this.p = this.xp * sw * Math.sqrt(0.987 / Lw) * Math.pow((Math.PI * Lw) / (4 * b), 1 / 6) / Math.sqrt(b);
    // the tail meets the same air a moment later
    const at = 1 - Math.exp(-h * V / Math.max(lt, 0.5));
    this.wt += (this.w - this.wt) * at; this.vt += (this.v - this.vt) * at;
  }
}
