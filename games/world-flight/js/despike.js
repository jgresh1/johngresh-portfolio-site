// despike.js — takes false peaks and pits out of a square of ground heights.
//
// The heights were measured from space. Beside high buildings and long bridges the measurement goes wrong for single
// dots, which then stand hundreds of metres up or down: in the harbours of Tokyo, Sydney, Hong Kong and New York they
// show as glassy pyramids in the water. Only low, fairly level ground is put right, and only where the heights jump as no
// slope does from one dot to the next, so rocks, islets and hills stay as they are.
//
// h: the heights of the square, S x S, in metres, put right in place. m: metres from dot to dot. Gives how many it changed.
export function despike(h, S, m = 30, again = 3) {
  const jump = 2.3 * m, was = [], ring = new Float32Array(16); let n = 0;
  const at = (x, y) => h[(y < 0 ? 0 : y >= S ? S - 1 : y) * S + (x < 0 ? 0 : x >= S ? S - 1 : x)];
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    // (higher than what lies to both sides of it, or lower: a slope never gets further than this line)
    const v = h[i], l = v - at(x - 5, y), r = v - at(x + 5, y); if (!(l > 30 && r > 30) && !(l < -30 && r < -30)) continue; const u = v - at(x, y - 5), d = v - at(x, y + 5); if (!(u > 30 && d > 30) && !(u < -30 && d < -30)) continue;
    let k = 0; for (const r of [4, 6]) for (const [a, b] of WAYS) ring[k++] = at(x + a * r, y + b * r);
    ring.sort(); const mid = (ring[7] + ring[8]) / 2, rough = ring[12] - ring[3]; if (mid > 90 || mid < -30 || rough > 60 || Math.abs(v - mid) < Math.max(30, rough * 2.2)) continue;
    let sharp = false; for (let b = -2; b <= 2 && !sharp; b++) for (let a = -2; a <= 2; a++) { const c = at(x + a, y + b); if (Math.abs(c - at(x + a + 1, y + b)) > jump || Math.abs(c - at(x + a, y + b + 1)) > jump) { sharp = true; break; } }
    if (sharp) was.push(i, mid);
  }
  for (; n < was.length; n += 2) h[was[n]] = was[n + 1];
  // (behind the highest of them there are often lower ones)
  return n / 2 + (n && again ? despike(h, S, m, again - 1) : 0);
}
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
