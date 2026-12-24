// rig.js: the joints of the YB-49. Every point of the aircraft says which joint it hangs on; here is worked out where each joint stands.
//
// A joint slides along or turns about its axis, or is a fixed place (the eight engines are one engine in eight places). `drives` says, for each
// control by name, which joints follow it and how: a list of [value of the control, value of the joint], straight lines in between.
// Places are 12 numbers: three columns of directions, then where it is. No three.js here: the tools that make the model use it too.
export class Rig {
  constructor(list, drives) {
    const n = list.length + 1; this.list = list; this.drives = drives; this.v = new Float64Array(n); this.m = Array.from({ length: n }, () => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])); this.l = Array.from({ length: n }, () => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]));
    this.moved = new Uint8Array(n).fill(1); this.at = {}; this.stale = true; this.under = Array.from({ length: n }, () => []);
    list.forEach((j, i) => { this.under[j.up].push(i + 1); if (j.kind === 'place') this.l[i + 1].set(j.m); });
  }
  rest() { for (let i = 1; i < this.v.length; i++) if (this.v[i]) this.turn(i, 0); this.at = {}; }
  /** one joint, in degrees or metres */
  turn(i, v) {
    if (this.v[i] === v) return; this.v[i] = v; const j = this.list[i - 1], l = this.l[i], [x, y, z] = j.axis; this.moved[i] = 1; this.stale = true;
    if (j.kind === 'slide') { l[9] = x * v; l[10] = y * v; l[11] = z * v; return; }
    const a = v * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), t = 1 - c, [p, q, r] = j.at;
    l[0] = t * x * x + c; l[1] = t * x * y + s * z; l[2] = t * x * z - s * y; l[3] = t * x * y - s * z; l[4] = t * y * y + c; l[5] = t * y * z + s * x; l[6] = t * x * z + s * y; l[7] = t * y * z - s * x; l[8] = t * z * z + c;
    l[9] = p - (l[0] * p + l[3] * q + l[6] * r); l[10] = q - (l[1] * p + l[4] * q + l[7] * r); l[11] = r - (l[2] * p + l[5] * q + l[8] * r);
  }
  /** takes away what hangs on a joint (it shrinks to nothing), or gives it back */
  away(i, yes) { const l = this.l[i], k = yes ? 0 : 1; if (l[0] === k) return; l[0] = l[4] = l[8] = k; this.moved[i] = 1; this.stale = true; }
  /** a control by name. Says whether anything moved. */
  set(name, v) {
    if (this.at[name] === v) return false; this.at[name] = v; const D = this.drives[name]; if (!D) return false;
    for (let k = 0; k < D.length; k++) { const T = D[k][1], n = T.length; let y; if (v <= T[0][0]) y = T[0][1]; else if (v >= T[n - 1][0]) y = T[n - 1][1]; else { let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T[m][0] <= v) a = m; else b = m; } y = T[a][1] + (T[b][1] - T[a][1]) * (v - T[a][0]) / (T[b][0] - T[a][0]); } this.turn(D[k][0], y); }
    return true;
  }
  // joints come after the one they hang on, so one walk through the list is enough. to: called with the number of each joint whose place is new
  solve(to) {
    if (!this.stale) return 0; this.stale = false; let n = 0; const M = this.m, L = this.l, mv = this.moved;
    for (let i = 1; i < M.length; i++) { const up = this.list[i - 1].up; if (!mv[i] && !mv[up]) continue; if (up && mv[up]) mv[i] = 1; const a = M[up], b = L[i], o = M[i]; n++;
      for (let c = 0; c < 4; c++) { const x = b[c * 3], y = b[c * 3 + 1], z = b[c * 3 + 2]; o[c * 3] = a[0] * x + a[3] * y + a[6] * z; o[c * 3 + 1] = a[1] * x + a[4] * y + a[7] * z; o[c * 3 + 2] = a[2] * x + a[5] * y + a[8] * z; } o[9] += a[9]; o[10] += a[10]; o[11] += a[11]; if (to) to(i, o); }
    mv.fill(0); return n;
  }
}
