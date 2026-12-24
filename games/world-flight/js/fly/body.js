// body.js — a rigid body that turns: moments of inertia with their cross terms, and the gyroscopic pull of a spinning
// engine shaft. Axes x ahead, y to starboard, z down; rates p (right wing down), q (nose up), r (nose right).
export class Body {
  constructor() { this.m = 1; this.H = 0; this.I = [1, 1, 1, 0, 0]; this.J = new Float64Array(9); this.w = [0, 0, 0]; }
  // xz and xy are the integrals of x z and x y over the mass
  set(m, xx, yy, zz, xz, xy, H) {
    this.m = m; this.H = H; const I = this.I, J = this.J;
    if (I[0] === xx && I[1] === yy && I[2] === zz && I[3] === xz && I[4] === xy) return;
    I[0] = xx; I[1] = yy; I[2] = zz; I[3] = xz; I[4] = xy;
    // inverse of [[xx, -xy, -xz], [-xy, yy, 0], [-xz, 0, zz]]
    const d = xx * yy * zz - xy * xy * zz - xz * xz * yy;
    J[0] = (yy * zz) / d; J[1] = (xy * zz) / d; J[2] = (xz * yy) / d;
    J[3] = J[1]; J[4] = (xx * zz - xz * xz) / d; J[5] = (xy * xz) / d;
    J[6] = J[2]; J[7] = J[5]; J[8] = (xx * yy - xy * xy) / d;
  }
  // moment left over once the body's own turning has taken its share: M - w x (I w + H)
  net(L, M, N, p, q, r, o) {
    const I = this.I, hx = I[0] * p - I[4] * q - I[3] * r + this.H, hy = I[1] * q - I[4] * p, hz = I[2] * r - I[3] * p;
    o[0] = L - (q * hz - r * hy); o[1] = M - (r * hx - p * hz); o[2] = N - (p * hy - q * hx);
    return o;
  }
  // the moment that would give the accelerations a, b, c at these rates
  need(a, b, c, p, q, r, o) {
    const I = this.I, hx = I[0] * p - I[4] * q - I[3] * r + this.H, hy = I[1] * q - I[4] * p, hz = I[2] * r - I[3] * p;
    o[0] = I[0] * a - I[4] * b - I[3] * c + (q * hz - r * hy); o[1] = I[1] * b - I[4] * a + (r * hx - p * hz); o[2] = I[2] * c - I[3] * a + (p * hy - q * hx);
    return o;
  }
  // rates after h seconds under this moment; the turning terms are taken at the middle of the step, so spinning fast adds no energy
  turn(f, L, M, N, h) {
    const w = this.w, J = this.J; let p = f.p, q = f.q, r = f.r;
    this.net(L, M, N, p, q, r, w);
    const k = h / 2, a = p + k * (J[0] * w[0] + J[1] * w[1] + J[2] * w[2]), b = q + k * (J[3] * w[0] + J[4] * w[1] + J[5] * w[2]), c = r + k * (J[6] * w[0] + J[7] * w[1] + J[8] * w[2]);
    this.net(L, M, N, a, b, c, w);
    f.p = p + h * (J[0] * w[0] + J[1] * w[1] + J[2] * w[2]); f.q = q + h * (J[3] * w[0] + J[4] * w[1] + J[5] * w[2]); f.r = r + h * (J[6] * w[0] + J[7] * w[1] + J[8] * w[2]);
  }
}
