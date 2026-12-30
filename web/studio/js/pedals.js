// Pedal definitions. Each pedal builds Web Audio nodes and exposes set(param, value).
// Params: l = label, min/max/def, log = exponential slider, opts = choice list, u = unit.

const lfo = (ac, rate, depth) => {
  const o = ac.createOscillator(); o.frequency.value = rate;
  const g = ac.createGain(); g.gain.value = depth; o.connect(g); o.start();
  return { o, g };
};
const T = (p, v, ac) => p.setTargetAtTime(v, ac.currentTime, 0.015);
const wetDry = (ac, inp, wetNode, out) => {
  const dry = ac.createGain(), wet = ac.createGain();
  inp.connect(dry).connect(out); wetNode.connect(wet).connect(out);
  return { dry, wet, mix(v) { T(dry.gain, Math.cos(v * Math.PI / 2), ac); T(wet.gain, Math.sin(v * Math.PI / 2), ac); } };
};
export function impulse(ac, seconds, decay) {
  const len = Math.floor(ac.sampleRate * seconds), b = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  return b;
}
const driveCurve = (() => { const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * 3) / Math.tanh(3); } return c; })();

// mouth shape -> the four resonances of a voice (Hz)
export function formants(open, lips) {
  const lo = 700 + 350 * open, hi = 2300 - 800 * open;
  return [270 * Math.pow(780 / 270, open), lo * Math.pow(hi / lo, lips), 2400 + 450 * lips, 3500];
}
export const VOWELS = { A: [1, 0.45], E: [0.5, 0.85], İ: [0.15, 1], O: [0.5, 0.1], U: [0.12, 0] };
export const vowel = (open, lips) => open < 0.06 ? '·' : Object.entries(VOWELS).map(([n, [a, b]]) => [Math.hypot((open - a) * 1.1, lips - b), n]).sort((x, y) => x[0] - y[0])[0][1];

export const PEDALS = {
  wah: {
    name: 'Wah', color: '#ef6a5e', expr: 'pos',
    params: { pos: { l: 'Konum', min: 0, max: 1, def: 0.5 }, q: { l: 'Rezonans', min: 1, max: 12, def: 5 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'bandpass'; g.gain.value = 3.2; i.connect(f).connect(g).connect(o);
      return { i, o, set(k, v) { if (k === 'pos') T(f.frequency, 380 * Math.pow(2400 / 380, v), ac); if (k === 'q') { T(f.Q, v, ac); T(g.gain, 0.9 + v * 0.45, ac); } } };
    },
  },
  whammy: {
    name: 'Whammy', color: '#e8336b', expr: 'pos',
    params: {
      pos: { l: 'Konum', min: 0, max: 1, def: 0 },
      interval: { l: 'Aralık', opts: [['12', '+1 oktav'], ['-12', '−1 oktav'], ['7', '+5li'], ['24', '+2 oktav'], ['-24', '−2 oktav'], ['2', '+1 ton (bend)']], def: '12' },
      mix: { l: 'Karışım', min: 0, max: 1, def: 1 },
    },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), ps = new AudioWorkletNode(ac, 'pitch-shifter');
      i.connect(ps); const wd = wetDry(ac, i, ps, o);
      let pos = 0, iv = 12, sem = ps.parameters.get('semitones');
      const upd = () => sem.setValueAtTime(pos * iv, ac.currentTime);
      return { i, o, set(k, v) { if (k === 'pos') { pos = v; upd(); } if (k === 'interval') { iv = +v; upd(); } if (k === 'mix') wd.mix(v); } };
    },
  },
  // Talk box: the guitar goes through the resonances of a mouth. open = how far the jaw is open (first formant), lips = round (o, u) to spread (e, i) (second formant).
  // Closing the mouth closes the sound too. src / pair: what the camera moves on its own when this pedal is added.
  talk: {
    name: 'Talk Box', color: '#b8e62e', expr: 'open', src: 'M.open', pair: ['M.wide', 'lips'],
    params: { open: { l: 'Ağız (kapalı ↔ açık)', min: 0, max: 1, def: 0.7 }, lips: { l: 'Dudak (o ↔ i)', min: 0, max: 1, def: 0.45 }, growl: { l: 'Dolgunluk', min: 0, max: 1, def: 0.5 }, mix: { l: 'Karışım', min: 0, max: 1, def: 1 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), pre = ac.createGain(), ws = ac.createWaveShaper(), env = ac.createGain();
      ws.curve = driveCurve; ws.oversample = '4x'; const post = ac.createGain(); i.connect(pre).connect(ws);
      const form = [[5, 1.5], [9, 1.7], [9, 0.9], [8, 0.5]].map(([q, lv]) => { const f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.Q.value = q; g.gain.value = lv; ws.connect(f).connect(g).connect(env); return f; });
      env.connect(post); const wd = wetDry(ac, i, post, o), G = (p, v) => p.setTargetAtTime(v, ac.currentTime, 0.022); let op = 0.7, li = 0.45;
      const upd = () => { const f = formants(op, li); form.forEach((x, k) => G(x.frequency, f[k])); G(env.gain, 0.05 + 0.95 * Math.min(1, op / 0.22)); };
      return { i, o, set(k, v) { if (k === 'open') { op = v; upd(); } if (k === 'lips') { li = v; upd(); } if (k === 'growl') { G(pre.gain, 1 + v * v * 30); G(post.gain, 1.5 / (1 + v * 3.4)); } if (k === 'mix') wd.mix(v); } };
    },
  },
  drive: {
    name: 'Drive', color: '#f2c230', expr: 'drive',
    params: { drive: { l: 'Gain', min: 0, max: 1, def: 0.45 }, tone: { l: 'Ton', min: 0, max: 1, def: 0.55 }, level: { l: 'Seviye', min: 0, max: 1, def: 0.6 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), pre = ac.createGain(), hp = ac.createBiquadFilter(), ws = ac.createWaveShaper(), lp = ac.createBiquadFilter(), post = ac.createGain();
      hp.type = 'highpass'; hp.frequency.value = 90; ws.curve = driveCurve; ws.oversample = '4x'; lp.type = 'lowpass';
      i.connect(hp).connect(pre).connect(ws).connect(lp).connect(post).connect(o);
      let drive = 0.45, level = 0.6;
      const upd = () => { T(pre.gain, 1 + drive * drive * 80, ac); T(post.gain, level * 1.4 / (1 + drive * 2.5), ac); };
      return { i, o, set(k, v) { if (k === 'drive') { drive = v; upd(); } if (k === 'level') { level = v; upd(); } if (k === 'tone') T(lp.frequency, 900 * Math.pow(10000 / 900, v), ac); } };
    },
  },
  chorus: {
    name: 'Chorus', color: '#3ec1d3', expr: 'depth',
    params: { rate: { l: 'Hız', min: 0.1, max: 6, def: 0.8, u: 'Hz', log: 1 }, depth: { l: 'Derinlik', min: 0, max: 1, def: 0.5 }, mix: { l: 'Karışım', min: 0, max: 1, def: 0.5 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), d = ac.createDelay(0.1); d.delayTime.value = 0.018;
      const m = lfo(ac, 0.8, 0.004); m.g.connect(d.delayTime); i.connect(d); const wd = wetDry(ac, i, d, o);
      return { i, o, set(k, v) { if (k === 'rate') T(m.o.frequency, v, ac); if (k === 'depth') T(m.g.gain, v * 0.008, ac); if (k === 'mix') wd.mix(v); } };
    },
  },
  flanger: {
    name: 'Flanger', color: '#8a7cff', expr: 'depth',
    params: { rate: { l: 'Hız', min: 0.05, max: 4, def: 0.25, u: 'Hz', log: 1 }, depth: { l: 'Derinlik', min: 0, max: 1, def: 0.6 }, fb: { l: 'Geri besleme', min: 0, max: 0.92, def: 0.6 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), d = ac.createDelay(0.05), fb = ac.createGain(); d.delayTime.value = 0.004;
      const m = lfo(ac, 0.25, 0.002); m.g.connect(d.delayTime); i.connect(d); d.connect(fb).connect(d);
      const wd = wetDry(ac, i, d, o); wd.mix(0.5);
      return { i, o, set(k, v) { if (k === 'rate') T(m.o.frequency, v, ac); if (k === 'depth') T(m.g.gain, v * 0.0035, ac); if (k === 'fb') T(fb.gain, v, ac); } };
    },
  },
  phaser: {
    name: 'Phaser', color: '#6fc3ae', expr: 'rate',
    params: { rate: { l: 'Hız', min: 0.05, max: 8, def: 0.5, u: 'Hz', log: 1 }, depth: { l: 'Derinlik', min: 0, max: 1, def: 0.7 }, fb: { l: 'Geri besleme', min: 0, max: 0.85, def: 0.4 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), fb = ac.createGain(), m = lfo(ac, 0.5, 500);
      const st = [0, 1, 2, 3].map(() => { const f = ac.createBiquadFilter(); f.type = 'allpass'; f.frequency.value = 800; f.Q.value = 0.7; m.g.connect(f.frequency); return f; });
      const sum = ac.createGain(); i.connect(sum); sum.connect(st[0]); st.reduce((a, b) => (a.connect(b), b)); st[3].connect(fb).connect(sum);
      const wd = wetDry(ac, i, st[3], o); wd.mix(0.5);
      return { i, o, set(k, v) { if (k === 'rate') T(m.o.frequency, v, ac); if (k === 'depth') T(m.g.gain, v * 700, ac); if (k === 'fb') T(fb.gain, v, ac); } };
    },
  },
  tremolo: {
    name: 'Tremolo', color: '#ff9fd0', expr: 'rate',
    params: { rate: { l: 'Hız', min: 0.5, max: 14, def: 5, u: 'Hz', log: 1 }, depth: { l: 'Derinlik', min: 0, max: 1, def: 0.7 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), g = ac.createGain(), m = lfo(ac, 5, 0.35);
      i.connect(g).connect(o); g.gain.value = 0.65; m.g.connect(g.gain);
      return { i, o, set(k, v) { if (k === 'rate') T(m.o.frequency, v, ac); if (k === 'depth') { T(g.gain, 1 - v / 2, ac); T(m.g.gain, v / 2, ac); } } };
    },
  },
  filter: {
    name: 'Filtre', color: '#ffd27a', expr: 'cut',
    params: { cut: { l: 'Frekans', min: 0, max: 1, def: 0.6 }, q: { l: 'Rezonans', min: 0.5, max: 15, def: 3 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; i.connect(f).connect(o);
      return { i, o, set(k, v) { if (k === 'cut') T(f.frequency, 160 * Math.pow(14000 / 160, v), ac); if (k === 'q') T(f.Q, v, ac); } };
    },
  },
  volume: {
    name: 'Volume', color: '#cfc6bb', expr: 'vol',
    params: { vol: { l: 'Seviye', min: 0, max: 1, def: 1 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(); i.connect(o);
      return { i, o, set(k, v) { if (k === 'vol') T(i.gain, v * v, ac); } };
    },
  },
  delay: {
    name: 'Delay', color: '#4f9dff', expr: 'mix',
    params: {
      time: { l: 'Süre', min: 40, max: 1200, def: 360, u: 'ms', log: 1 },
      sync: { l: 'Tempo', opts: [['off', 'Serbest'], ['1', '1/4'], ['0.75', '1/8 noktalı'], ['0.5', '1/8'], ['0.333', '1/8 triole'], ['0.25', '1/16']], def: 'off' },
      fb: { l: 'Tekrar', min: 0, max: 0.9, def: 0.4 },
      mix: { l: 'Karışım', min: 0, max: 1, def: 0.35 },
    },
    make(ac, eng) {
      const i = ac.createGain(), o = ac.createGain(), d = ac.createDelay(2.5), fb = ac.createGain(), tone = ac.createBiquadFilter(), wet = ac.createGain();
      tone.type = 'lowpass'; tone.frequency.value = 5000;
      i.connect(o); i.connect(d); d.connect(tone).connect(fb).connect(d); tone.connect(wet).connect(o);
      let time = 360, sync = 'off';
      const upd = () => T(d.delayTime, sync === 'off' ? time / 1000 : Math.min(2.4, (60 / eng.bpm) * +sync), ac);
      return { i, o, tempo: upd, set(k, v) { if (k === 'time') { time = v; upd(); } if (k === 'sync') { sync = v; upd(); } if (k === 'fb') T(fb.gain, v, ac); if (k === 'mix') T(wet.gain, v * 0.9, ac); } };
    },
  },
  reverb: {
    name: 'Reverb', color: '#b9e6ff', expr: 'mix',
    params: { size: { l: 'Oda', opts: [['1.2', 'Oda'], ['2.5', 'Salon'], ['5', 'Katedral'], ['9', 'Uzay']], def: '2.5' }, mix: { l: 'Karışım', min: 0, max: 1, def: 0.3 } },
    make(ac) {
      const i = ac.createGain(), o = ac.createGain(), cv = ac.createConvolver(), pre = ac.createDelay(0.1); pre.delayTime.value = 0.02;
      cv.buffer = impulse(ac, 2.5, 3); i.connect(pre).connect(cv); const wd = wetDry(ac, i, cv, o);
      return { i, o, set(k, v) { if (k === 'size') cv.buffer = impulse(ac, +v, 3); if (k === 'mix') wd.mix(v * 0.85); } };
    },
  },
};

// map 0..1 to a param's range
export function scale(p, v) {
  if (p.opts) return p.opts[Math.min(p.opts.length - 1, Math.floor(v * p.opts.length))][0];
  return p.log ? p.min * Math.pow(p.max / p.min, v) : p.min + (p.max - p.min) * v;
}
export function unscale(p, x) {
  if (p.opts) return 0;
  return p.log ? Math.log(x / p.min) / Math.log(p.max / p.min) : (x - p.min) / (p.max - p.min);
}
