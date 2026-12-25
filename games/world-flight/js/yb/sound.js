// sound.js — the YB-49's eight jets, made on the spot like every other sound here: one bank of four on each side. A bank has the roar
// of its jets (low, and tearing overhead when they are flat out), the hiss of its intake, and the tones of four turning shafts and
// their blades, which never run at quite the same speed: the slow beat between them is what tells eight engines from one.
// PUBLISHED: 7700 rpm, eleven compressor stages. EST: levels. Set by measuring the finished sound beside the other four, at the same power and
// distance: about 1.2 times the SR-71, under the point where it would clip, and idling as loud as they do (nobody has listened while writing it).
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k;

// host: the game's Sound. What comes from here goes in at its engine bus, so distance, cockpit walls and the hall treat it as any engine.
export function eightJets(host) {
  const c = host.ctx, gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const noise = (rate, to) => { const s = c.createBufferSource(); s.buffer = host.noiseBuf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * 1.9); };
  const all = gain(0, host.eng), banks = [-1, 1].map((side) => {
    const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (pan.pan) pan.pan.value = side * .4; pan.connect(all);
    const b = { pan, roar: gain(0, pan), crack: gain(0, pan), hiss: gain(0, pan), tones: [] };
    b.low = filter('lowpass', 220, .5, b.roar); noise(.31 + side * .012, b.low);
    b.mid = filter('bandpass', 1050, .7, b.crack); noise(.83 + side * .03, b.mid);
    b.top = filter('bandpass', 3800, 1.1, b.hiss); noise(1.21 + side * .04, b.top);
    for (let e = 0; e < 4; e++) for (const [mul, level] of [[1, .5], [11, .3], [31, .17]]) {
      const o = c.createOscillator(), g = gain(0, pan); o.type = mul === 1 ? 'triangle' : 'sine'; o.connect(g); o.start(); b.tones.push({ o, g, e, mul, level });
    }
    return b;
  });
  // engines: eight of { n } (share of full speed, port outer first); rear 0..1: how far behind the jets the listener is; dop: pitch
  return (engines, rear = .5, dop = 1) => {
    const t = c.currentTime, to = (p, v, k = .09) => p.setTargetAtTime(v, t, k); to(all.gain, engines ? 1 : 0, .15); if (!engines) return;
    banks.forEach((b, i) => {
      let m = 0; for (let e = 0; e < 4; e++) m += engines[i * 4 + e].n / 4;
      const P = Math.pow(clamp((m - .3) / .7, 0, 1), 2.2);
      to(b.roar.gain, (.23 * clamp(m * 4, 0, 1) + .29 * P) * mix(.24, 1.3, rear)); to(b.low.frequency, mix(130, 620, P) * dop);
      to(b.crack.gain, P * P * mix(.01, .22, rear)); to(b.mid.frequency, (700 + 900 * P) * dop);
      to(b.hiss.gain, clamp(m * 4 - .2, 0, 1) * mix(.06, .085, rear) * (1 - .55 * P)); to(b.top.frequency, (1500 + 3600 * m) * dop);
      for (const q of b.tones) {
        const r = engines[i * 4 + q.e].n * (1 + (q.e - 1.5) * .0035 + i * .002);
        to(q.o.frequency, clamp(r * 128.3 * q.mul * dop, 8, 15000), .06); to(q.g.gain, clamp(r * 2.4 - .1, 0, 1) * q.level * .03 * .4 * (q.mul > 1 ? 1 - P * .45 : 1));
      }
    });
  };
}
