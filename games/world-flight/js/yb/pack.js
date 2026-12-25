// pack.js — everything of the YB-49 that a visit can do without until the wing is wanted: fetched in one go, after the title is up.
export { YB49Jet, loadYB, YB_PARK } from './ship.js';
export { WING_FILM } from './film.js';
export { Soot } from './smoke.js';
export { eightJets } from './sound.js';

// The camera behind it: high enough to look down on the wing. From lower the 52 metres are only a line.
export const YB_VIEW = { dist: 50, height: 16, min: 28, size: 3.6, span: 52.43, aft: 8.8, most: 2.4, down: .24, field: 70 };

// K in the cockpit: where the crew looks, one after the other. Eyes in metres (x right, y up, z aft of the centre of gravity), yaw
// and pitch in degrees, wide: what has to fit across the picture, in degrees. The flight engineer sits with his back to the nose.
// `bright`: how far the eye opens for it by day, away from the sky and down into the dim cabin.
export const YB_LOOKS = [
  { name: 'Ahead' },
  { name: 'The pilots\u2019 instruments', at: [-.2, .72, -5.55], yaw: 0, pitch: -50, wide: 78, bright: 1.4 },
  { name: 'The flight engineer\u2019s eight engines', at: [.52, .22, -3.25], yaw: 180, pitch: -16.4, wide: 92, bright: 1.6 },
];
