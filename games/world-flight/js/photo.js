// photo.js — what the aerial photograph says about a building: the colour of its roof. Runs in the map worker.
//
// A roof is given one colour from the photograph (the middle of what is seen inside its outline), not the photograph
// itself: seen from the side at thirty metres the picture is a smear with a neighbour's tree and yesterday's shadows
// in it. The colour is right, the tiles on it are drawn sharp.
let cv = null, cx = null;
const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; LIN[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }

// the photograph under a square of the map: urls, row by row, n to a row. null if hardly any of it came.
export async function gather(urls, n, ms = 6000, share = 0.5) {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), ms);
  const got = await Promise.all(urls.map(async (u) => { if (!u) return null; try { const r = await fetch(u, { mode: 'cors', signal: stop.signal }); if (!r.ok) return null; const b = await r.blob(); return b.size < 2600 ? null : await createImageBitmap(b); } catch { return null; } }));
  clearTimeout(late); if (got.filter(Boolean).length < urls.length * share) { got.forEach((b) => b?.close()); return null; }
  const S = 256, W = n * S; if (!cv || cv.width !== W) { cv = new OffscreenCanvas(W, W); cx = cv.getContext('2d', { willReadFrequently: true }); }
  cx.clearRect(0, 0, W, W); got.forEach((b, i) => { if (b) { cx.drawImage(b, (i % n) * S, Math.floor(i / n) * S, S, S); b.close(); } });
  return { d: cx.getImageData(0, 0, W, W).data, W };
}

// for shapes.js: a building -> the colour of its roof in the photograph, or null where that cannot be told
export function toner(photo, inside) {
  const { d, W } = photo, L = [];
  return (it, kx, kz, hx, hz) => {
    // a tall building leans away from its outline in the photograph: what lies inside the outline is not its roof
    if (it.d.wall > 34 || it.whole) return null;
    const F = it.F, P = it.P, px = (2 * hx) / W, n = Math.min(Math.max(Math.ceil(F.L / px / 1.3), 3), 12), m = Math.min(Math.max(Math.ceil(F.W / px / 1.3), 3), 12); L.length = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const s = F.s0 + (F.L * (i + 0.5)) / n, t = F.d0 + (F.W * (j + 0.5)) / m, x = s * F.ax + t * F.bx, z = s * F.az + t * F.bz; if (!inside(P, x, z)) continue;
      const X = Math.floor((x + hx) / px), Y = Math.floor((z + hz) / ((2 * hz) / W)); if (X < 0 || Y < 0 || X >= W || Y >= W) continue; const q = (Y * W + X) * 4; if (!d[q + 3]) continue;
      const r = d[q], g = d[q + 1], b = d[q + 2]; if (g > r + 5 && g > b + 5) continue;            // a tree over it
      L.push([r + g + b, r, g, b]);
    }
    if (L.length < 4) return null; L.sort((p, q) => p[0] - q[0]);
    // the shaded side and the brightest glints left out
    const a = Math.floor(L.length * 0.2), e = Math.max(Math.ceil(L.length * 0.75), a + 1); let r = 0, g = 0, b = 0; for (let i = a; i < e; i++) { r += LIN[L[i][1]]; g += LIN[L[i][2]]; b += LIN[L[i][3]]; } r /= e - a; g /= e - a; b /= e - a;
    if (r + g + b < 0.05) return null;                                                             // all in shade
    // photographs from the air are a little blue, and they are of roofs in full sun: the game's own sun does that again
    r *= 1.03; b *= 0.95; const l = (r + g + b) / 3, k = Math.min(Math.max(l * 0.74, 0.045), 0.44) / l;
    // what lies in shade is lit by the blue sky alone, and a dark photograph exaggerates it: the darker, the less of its colour is believed
    const s = Math.min(Math.max((l - 0.03) / 0.16, 0.25), 1) * (r < Math.max(g, b) ? 0.6 : 0.9); r = l + (r - l) * s; g = l + (g - l) * s; b = l + (b - l) * s; return [r * k, g * k, b * k];
  };
}
