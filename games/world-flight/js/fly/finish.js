// finish.js — the noise the aircraft's surfaces are worked out from, and the switch for the close-range ones.
//
// How each surface looks is in skin.js (fittings, cockpit, glass, light) and paint.js (the painted skins of the AD-1 and the Katy).
// Every layer of noise fades out before it is finer than a pixel (qsee), so nothing shimmers from further off.
// `kH` is the surface's height in metres; BUMP bends the light by it (Mikkelsen's surface gradient).

// app.js turns this off for phones and the low tier before the aircraft are loaded: they get the plain materials.
export const FINE = { on: true, size: 1024 };       // size: how large the detail pictures of skin.js are drawn
// Building shaders and drawing those pictures goes on for many seconds behind whatever is on screen, and each piece can
// hold a picture up. FINE.quiet: nothing new is begun before this time (performance.now), set by app.js as the globe
// opens and for as long as someone is turning it.
export const calm = async () => { while (performance.now() < (FINE.quiet || 0)) await new Promise((r) => setTimeout(r, 80)); };

export const NOISE = /* glsl */`
float kh3(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float kvn(vec3 x){ vec3 i = floor(x), u = fract(x); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(kh3(i), kh3(i + vec3(1,0,0)), u.x), mix(kh3(i + vec3(0,1,0)), kh3(i + vec3(1,1,0)), u.x), u.y),
             mix(mix(kh3(i + vec3(0,0,1)), kh3(i + vec3(1,0,1)), u.x), mix(kh3(i + vec3(0,1,1)), kh3(i + vec3(1,1,1)), u.x), u.y), u.z); }
float kfbm(vec3 p){ return 0.5 * kvn(p) + 0.3 * kvn(p * 2.1 + 7.0) + 0.2 * kvn(p * 4.3 + 3.0); }
float kaa(float e, float x){ float w = fwidth(x) * 0.75 + 1e-6; return smoothstep(e - w, e + w, x); }
float kmapr(float x, float a, float b){ return clamp((x - a) / (b - a), 0.0, 1.0); }
// the skin's structure. What is finer than a pixel is faded out, not left to shimmer: rivets within a few metres, joints further.
float kpx(vec3 p){ return length(fwidth(p)); }
float knear(vec3 p){ return 1.0 - smoothstep(0.0020, 0.0070, kpx(p)); }
float kmid(vec3 p){ return 1.0 - smoothstep(0.012, 0.06, kpx(p)); }
// a row of rivets (u along the row, v across it, metres): where each one and its shadow are; and a sheet joint
float krow(float u, float v, float pitch){ return 1.0 - smoothstep(0.0021, 0.0031, length(vec2((fract(u / pitch) - 0.5) * pitch, v))); }
float kline(float v, float w){ return 1.0 - smoothstep(0.5 * w, w, abs(v)); }
// the head of the nearest rivet in that row as a low dome: 1 at its centre, 0 from its rim (2.6 mm out) onwards
float kdom(float u, float v, float pitch){ vec2 q = vec2((fract(u / pitch) - 0.5) * pitch, v); return clamp(1.0 - dot(q, q) / 6.76e-6, 0.0, 1.0); }
// how much of a detail L metres across can be drawn here: all of it while a pixel is a fifth of it, none once a pixel is 0.6 of it
float qsee(vec3 p, float L){ return 1.0 - smoothstep(0.2 * L, 0.6 * L, kpx(p)); }
// 1 along the lines where a noise crosses its middle: cracks, wrinkles, creases
float qridge(vec3 p){ return 1.0 - abs(2.0 * kvn(p) - 1.0); }
// hairlines running along a (b and c are across it; unit vectors), n of them to the metre
float qhair(vec3 p, vec3 a, vec3 b, vec3 c, float n){ return smoothstep(0.86, 0.96, kvn(vec3(dot(p, a) * 18.0, dot(p, b) * n, dot(p, c) * n))); }
`;

export const BUMP = /* glsl */`{
      vec3 sPx = dFdx( - vViewPosition ), sPy = dFdy( - vViewPosition ); float sHx = dFdx( kH ), sHy = dFdy( kH );
      vec3 sR1 = cross( sPy, normal ), sR2 = cross( normal, sPx ); float sDet = dot( sPx, sR1 );
      normal = normalize( abs( sDet ) * normal - sign( sDet ) * ( sHx * sR1 + sHy * sR2 ) ); }`;
