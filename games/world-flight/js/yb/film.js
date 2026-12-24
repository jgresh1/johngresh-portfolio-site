// film.js — the YB-49's own script for the film (fly/film.js has the lamps, the doors, the music and the way to the globe): the lamps
// come on along 52 metres of wing, the nose, the slots the engines breathe through, a split rudder opening, the eight jets starting
// one after another, and the roll out. Nobody is aboard until it is about to go. It can be shown at any moment, so everything here,
// how far each engine has turned included, follows from the time alone.
import * as THREE from 'three';
import { D2R, seg, ease, mix, pace, timeline, move } from '../fly/film.js';

const T = timeline({ first: 8, edge: 6.6, marble: 5.6, glint: 5.2, dark: 6.2, nose: 4.3, slots: 4.2, rudder: 4.7, pipes: 7, vertigo: 4.8, doors: 9, fall: 5.2 });
const ORDER = [3, 2, 1, 0, 4, 5, 6, 7], EVERY = .58, UP = 3.4, IDLE = .40;           // the port four from the inner one outward, then the starboard four; seconds from one to the next, seconds to idle (the real one takes far longer: EST, for the film)
T.ignite = ORDER.map((_, i) => T.pipes + .5 + ORDER.indexOf(i) * EVERY); T.ignition = T.ignite[3]; T.roll = T.doors + 3.9;
// share of a rise from a to a + len done by t, and the time that amounts to so far
const rise = (t, a, len) => ease(seg(t, a, a + len)), sum = (t, a, len) => { const k = seg(t, a, a + len); return len * (k ** 3 - k ** 4 / 2) + Math.max(0, t - a - len); };
const PUSH = .24, HUM = 7700 / 60 * 2 * Math.PI;                                       // how much further they are turned up to roll; radians a second at full speed

// metres from the ground under its centre of gravity (x right, y up, z aft)
const SHOTS = {
  dark: move([[-30.5, 1.05, -4.6], [-26.4, 1.2, -13], [-17.8, 1.5, -19.2], [-9.4, 1.9, -20.6]], [[-14, 3.3, 1.6], [-9, 3.3, -.4], [-4.4, 3.3, -2.2], [-1.2, 3.3, -3.4]], 46, 41),
  nose: move([[-6.8, 4.9, -13.6], [-5.5, 5.5, -11.2], [-3.9, 5.75, -8.9]], [[.2, 3.5, -5.4], [-.1, 3.75, -5.1], [-.35, 3.95, -4.8]], 34, 27),
  slots: move([[17.6, 3.1, -8.4], [13.6, 3.2, -8.1], [9.3, 3.3, -7.4]], [[10.6, 3.12, -1.9], [9.6, 3.14, -2.5], [8.5, 3.16, -3.1]], 25, 21),
  rudder: move([[30.2, 4.3, 12.6], [28.3, 4.9, 14.2], [25.4, 5.2, 14.9]], [[22.6, 3.05, 7.6], [22.6, 3.05, 7.7], [22.2, 3.05, 7.7]], 33, 28),
  pipes: move([[-14.6, 2.75, 11.6], [-12.6, 2.8, 14.4], [-7.4, 3.2, 17.8], [-.8, 3.6, 19.6]], [[-9.3, 2.98, 5.6], [-8.1, 2.98, 5.7], [-3.6, 3, 5.8], [0, 3, 5.6]], 27, 50),
};
const CAPTION = { nose: ['NORTHROP  /  YB-49', 'The flying wing'], slots: ['LEADING EDGE', 'Air for eight engines'], rudder: ['SPLIT RUDDER', 'It opens, and drags that wing back'], pipes: ['ALLISON J35', 'Eight turbojets'], vertigo: ['YB-49  /  DEPARTURE', '52.4 metres from tip to tip'] };

const engines = Array.from({ length: 8 }, () => ({ n: 0, egt: 15, lit: false })), spin = new Float32Array(8), surfaces = { live: true, elevonL: 0, elevonR: 0, tipL: 0, tipR: 0, rudL: 0, rudR: 0, flap: 0, slot: 1 };
export const WING_FILM = {
  marks: T,
  cues(film, cross) { for (const at of T.ignite) cross(at, () => film.sound.hit('starter')); cross(T.rudder + .5, () => film.sound.hit('click')); },
  stage(film, { name, k, t, dt, st, d, dawn, noon }) {
    const H = film.hangar, cam = H.camera, P = film.planes.yb49, jet = P.jet, L = film._l, e = pace(k); let all = 0;
    for (let i = 0; i < 8; i++) {
      const a = T.ignite[i], E = engines[i]; E.n = IDLE * rise(t, a, UP) + PUSH * rise(t, T.roll - 1.2, 3); E.lit = t > a + .7; all += E.n / 8;
      E.egt = 15 + rise(t, a + .7, 1.1) * 640 - 235 * rise(t, a + 1.9, 2.2) + 60 * rise(t, T.roll - 1.2, 3);       // (it runs hot for a moment as it lights)
      spin[i] = HUM * (IDLE * sum(t, a, UP) + PUSH * sum(t, T.roll - 1.2, 3)) % (2 * Math.PI);
      jet.uPipes.value[i] = .55 * rise(t, a + .7, .8) - .33 * rise(t, a + 2, 2.4) + .2 * rise(t, T.roll - 1.2, 3);
    }
    // the crew tries the rudder and the elevon on that side
    const open = name === 'rudder' ? Math.min(ease(seg(k, .1, .42)), 1 - ease(seg(k, .72, .97))) : 0;
    surfaces.rudR = 60 * open; surfaces.elevonR = name === 'rudder' ? 16 * Math.sin(Math.PI * 2 * ease(seg(k, .2, .95))) : 0; surfaces.elevonL = -surfaces.elevonR;
    jet.uHeat.value = .1 * all; jet.uLamp.value = .9 * seg(t, T.pipes, T.pipes + .4);
    jet.pose(dt, { parked: t < T.vertigo ? 1 : 0, gear: 1, wheel: d - film.rolled, throttle: all, engines, spin, surfaces }); film.rolled = d;

    let fov;
    if (name === 'vertigo') {
      // the camera backs away to the doors while the lens closes: the wing holds still and the hall swells up behind it
      const dist = mix(20, 32.5, ease(k)), width = cam.aspect < 1 ? 25 : 45; cam.position.set(P.at.x + mix(2.2, .4, e), mix(1.3, 1.05, e), P.at.z - 3 - dist);
      L.set(P.at.x, P.gearH + .5, P.at.z - 3); fov = 2 * Math.atan(width / 2 / (dist * Math.max(cam.aspect, .45))) / D2R;
    } else if (name === 'doors') {
      cam.position.set(P.at.x + mix(-12.5, -1.5, e), mix(8.4, 4.4, e), P.at.z + mix(25.5, 24, e) - .62 * d); L.set(P.at.x, P.gearH - .2, P.at.z - d - 1); fov = mix(47, 41, e);
    } else {
      const S = SHOTS[name] || SHOTS.dark; S.pos.getPointAt(e, cam.position); S.look.getPointAt(e, L); cam.position.x += P.at.x; cam.position.z += P.at.z; L.x += P.at.x; L.z += P.at.z; fov = mix(S.lens, S.lens1, e);
    }
    cam.up.set(0, 1, 0); cam.lookAt(L); cam.userData.focus = cam.position.distanceTo(L);
    cam.fov = name === 'vertigo' ? Math.min(fov, 82) : 2 * Math.atan(Math.tan(.5 * D2R * fov) * Math.max(1, 1.5 / Math.max(cam.aspect, .5))) / D2R; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    st.shot = 'yb49-' + name; st.caption = CAPTION[name] || null; st.alpha = String(ease(seg(k, .04, .2)) * (1 - ease(seg(k, .78, .97))));
    const far = cam.position.distanceTo(jet.root.position); film.sound.update({ spool: all, jets: engines, where: 'hangar', dist: Math.max(4, far - 8), aft: (cam.position.z - jet.root.position.z) / Math.max(.1, far) });
  },
};
