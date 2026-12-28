// The violin of the Dokunuş screen; runs inside an AudioWorklet (and in Node for the tests).
// Bowed sound: harmonics and bow noise are played from a table measured on real solo violin recordings (js/keman-tablo.js), per semitone
// and for soft and loud playing, so pitch, loudness, vibrato and bow move freely, with no loops and no samples to stretch.
// Pizzicato: the recordings themselves. Col legno (no free recording exists): a string model, bow stick against string.
const SEMI0 = 55, SEMIS = 46, KN = 48, NB = 13, BLOCK = 64, TAU = 2 * Math.PI;
const SHIFT = [0, 5, 13]; // violin, viola, cello: the body is this many semitones bigger
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), dbA = d => Math.exp(d * 0.1151292546);

export function readTable(bytes) {
  const n = 2 * SEMIS * KN, T = new Float32Array(n), N = new Float32Array(2 * SEMIS * NB);
  for (let i = 0; i < n; i++) T[i] = bytes[i] / 255 * 96 - 84; for (let i = 0; i < N.length; i++) N[i] = bytes[n + i] / 255 * 96 - 110;
  return { T, N };
}

class Biquad {
  constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  set(b0, b1, b2, a0, a1, a2) { this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0; return this; }
  peak(sr, f, q, db) { const A = Math.pow(10, db / 40), w = TAU * f / sr, al = Math.sin(w) / (2 * q), c = Math.cos(w); return this.set(1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A); }
  low(sr, f, q = 0.707) { const w = TAU * Math.min(f, sr * 0.45) / sr, al = Math.sin(w) / (2 * q), c = Math.cos(w); return this.set((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al); }
  high(sr, f, q = 0.707) { const w = TAU * f / sr, al = Math.sin(w) / (2 * q), c = Math.cos(w); return this.set((1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al); }
  band(sr, f, q) { const w = TAU * Math.min(f, sr * 0.45) / sr, al = Math.sin(w) / (2 * q); return this.set(al, 0, -al, 1 + al, -2 * Math.cos(w), 1 - al); }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}

// ---------- bowed note, from the measured table ----------
class Bow {
  constructor(sr, i) {
    this.sr = sr; this.on = false; this.env = 0; this.m = 69; this.mt = 69; this.ph = Math.random(); this.vel = 0.7; this.age = 1e9; this.dip = 0; this.det = [0, 1.6, -2, 2.7][i] / 100; // cents: four players are never equally in tune
    this.a = new Float64Array(KN); this.b = new Float64Array(KN); this.sh = new Float64Array(KN); this.th = new Float64Array(KN).map((_, k) => (Math.sin(k * 12.9898 + 4.1) * 43758.5453 % 1) * 0.9);
    this.nb = new Float64Array(NB); this.nt = new Float64Array(NB); this.drift = this.jit = this.flut = 0; this.tr = 0; this.trOn = false; this.vibIn = 0; this.shift = null;
  }
  start(m, vel, slide, legato) {
    const tied = this.on && legato; this.mt = m; this.vel = vel; this.on = true;
    if (!tied) { this.m = m; this.age = 0; this.vibIn = 0; } else { this.dip = 1; this.age = Math.max(this.age, 0.05); }
    this.gl = tied ? 1 - Math.exp(-BLOCK / (this.sr * Math.max(0.012, slide / 3))) : 1;
  }
  stop() { this.on = false; }
  get idle() { return !this.on && this.env < 0.0004; }
  // one control step: where every harmonic has to be 64 samples later
  aim(p, tab, dt) {
    const sr = this.sr, e = p.expr, r = () => Math.random() * 2 - 1; this.m += (this.mt - this.m) * this.gl; this.age += dt;
    this.drift += -this.drift * dt * 1.5 + r() * 0.0095 * Math.sqrt(dt * 60); this.jit += (r() * 0.05 - this.jit) * 0.12; this.flut += -this.flut * dt * 9 + r() * 1.6 * Math.sqrt(dt * 9);
    this.vibIn += (1 - this.vibIn) * dt * 5;
    const harm = p.harm > 1 ? (p.harm > 2 ? 19.02 : 12) : 0, m = this.m + p.bend + p.vibNow * this.vibIn + this.det + this.drift + this.jit * (0.6 + p.noise) + harm + (p.la - 440) * 0.0393; this.f = 440 * Math.pow(2, (m - 69) / 12);
    // attack: a hard accent speaks in about 15 ms, a soft one in about 150 ms; the upper harmonics a little earlier, as on the recordings
    const tau = this.trOn ? 0.012 : 0.007 + 0.075 * Math.pow(1 - this.vel, 1.6) * (1.3 - 0.8 * e); let goal = this.on ? 1 : 0;
    if (p.trem && this.on) { this.tr += dt * (p.trem === 2 ? 13 : 8.5) * (1 + 0.12 * r()); if (this.tr >= 1) { this.tr -= 1; this.age = 0; this.trOn = true; } if (this.tr > 0.84) goal = 0.25; } else this.trOn = false;
    const rel = 0.022 + 0.2 * p.ring * p.ring; this.env += (goal - this.env) * (goal > this.env ? 1 - Math.exp(-dt / tau) : 1 - Math.exp(-dt / (p.trem && this.on ? 0.012 : rel)));
    this.dip *= Math.exp(-dt / 0.03);
    // loudness: table row between "soft" and "loud", a little beyond both at the ends
    const d = clamp((e - 0.3) / 0.55, -0.5, 1.25), lvl = e < 0.002 ? 0 : dbA(-27 * Math.pow(1 - e, 1.25) + this.flut * (0.5 + 0.5 * p.noise) - this.dip * 3.5) * Math.min(1, e / 0.04) * this.env;
    const shift = this.shift ?? p.shift, g = clamp(m + shift - SEMI0, 0, SEMIS - 1.001), gi = g | 0, gf = g - gi, T = tab.T, pI = gi * KN, fI = (SEMIS + gi) * KN, K = Math.min(KN, Math.floor(Math.min(16000, sr * 0.45) / this.f)); this.K = Math.max(this.K || 0, K);
    const tilt = (0.35 - p.pos) * 7 + (p.press - 0.5) * 5 + (p.bright - 0.5) * 9, node = 1 / (0.06 + p.pos * 0.17), sc = Math.pow(2, shift / 12), wall = p.trem ? 1 : 1 - Math.exp(-this.age / 0.02); let k = 0;
    const sj = Math.exp(-dt * 24), sk = Math.sqrt(1 - sj * sj) * 3.9 * (0.6 + p.noise); // every harmonic wavers by about 2 dB on its own
    for (; k < K; k++) {
      const a = T[pI + k], b = T[pI + KN + k], c = T[fI + k], q = T[fI + KN + k], lo = a + (b - a) * gf, hi = c + (q - c) * gf, oct = Math.log2(this.f * (k + 1) * sc / 1100);
      this.sh[k] = this.sh[k] * sj + r() * sk;
      let L = lo + (hi - lo) * d + this.sh[k] + tilt * clamp(oct, -1.2, 2.6);
      if (p.pos !== 0.35) { const z = (k + 1 - node) / 0.8; L -= 7 * Math.exp(-z * z) * Math.min(1, Math.abs(p.pos - 0.35) * 5); }
      if (p.sord) L -= oct > -0.6 ? Math.min(13, 3 + 5.5 * (oct + 0.6)) : 2;
      if (harm) L -= 3 + 5 * Math.min(6, k);
      if (!this.on) L -= (1 - this.env) * k * 1.1; // the ringing string loses its top first
      this.b[k] = dbA(L) * lvl * (wall + (1 - wall) * Math.min(1, 0.55 + k * 0.05));
    }
    for (; k < KN; k++) this.b[k] = 0;
    // bow noise: its own share of the table; more of it with a light, fast bow, near the bridge, in flageolets and while the string starts
    const scratch = this.on ? Math.exp(-this.age / 0.03) * (0.3 + this.vel) : 0, nd = 6 * (p.noise - 0.3) / 0.7 + Math.max(0, 0.35 - p.pos) * 16 + Math.max(0, 0.45 - p.press) * 12 + (harm ? 7 : 0) + 11 * scratch, N = tab.N, pn = gi * NB, fn = (SEMIS + gi) * NB;
    for (let j = 0; j < NB; j++) { const lo = N[pn + j] + (N[pn + NB + j] - N[pn + j]) * gf, hi = N[fn + j] + (N[fn + NB + j] - N[fn + j]) * gf; this.nt[j] = dbA(lo + (hi - lo) * clamp(d, 0, 1) + nd - (p.sord && j > 4 ? 6 : 0)) * lvl * (1 + scratch); }
  }
  add(out, noise, n) {
    const K = this.K, dph = this.f / this.sr, w0 = TAU * dph, base = TAU * this.ph; let top = 0;
    for (let k = 0; k < K; k++) {
      const a0 = this.a[k], a1 = this.b[k]; if (a0 < 1e-7 && a1 < 1e-7) { this.a[k] = a1; continue; } top = k + 1;
      const h = k + 1, c = Math.cos(w0 * h), s = Math.sin(w0 * h), q = base * h + this.th[k], da = (a1 - a0) / n; let x = Math.sin(q), y = Math.cos(q), g = a0;
      for (let i = 0; i < n; i++) { out[i] += g * x; g += da; const t = x * c + y * s; y = y * c - x * s; x = t; }
      this.a[k] = a1;
    }
    this.K = top;
    for (let j = 0; j < NB; j++) { // the noise comes in puffs, once per slip of the string
      const a0 = this.nb[j], a1 = this.nt[j], da = (a1 - a0) / n, b = noise[j]; if (a0 + a1 < 1e-9) continue; let g = a0, q = this.ph;
      for (let i = 0; i < n; i++) { out[i] += g * b[i] * (1.5 - q); g += da; q += dph; if (q >= 1) q -= 1; } this.nb[j] = a1;
    }
    this.ph = (this.ph + dph * n) % 1;
  }
}

// ---------- string model, used for col legno ----------
class Line {
  constructor(n = 4096) { this.b = new Float32Array(n); this.m = n - 1; this.w = 0; }
  push(x) { this.b[this.w = (this.w + 1) & this.m] = x; }
  read(d) { const i = Math.floor(d) - 1, f = d - i, b = this.b, m = this.m, p = this.w - i, a = b[p & m], c = b[(p - 1) & m], e = b[(p - 2) & m], g = b[(p - 3) & m], f1 = f - 1, f2 = f - 2, f3 = f - 3; return -a * f1 * f2 * f3 / 6 + c * f * f2 * f3 / 2 - e * f * f1 * f3 / 2 + g * f * f1 * f2 / 6; }
}
class Stick {
  constructor(sr) { this.sr = sr; this.neck = new Line(); this.bridge = new Line(); this.lp = 0; this.life = 0; this.pull = 0; this.on = false; this.m = 69; this.nz = 0; }
  start(m, vel) { this.m = m; this.vel = vel; this.pull = 1; this.on = true; this.life = 0.01; }
  stop() { this.on = false; }
  get idle() { return this.pull <= 0 && this.life < 0.00002; }
  run(f, p) {
    const sr = this.sr; f = Math.min(f, sr / 9); const pole = 0.5, w = TAU * f / sr, fd = Math.atan2(pole * Math.sin(w), 1 - pole * Math.cos(w)) / w, total = Math.max(6, sr / f - fd - 1.92), db = Math.max(2, total * 0.135), dn = Math.max(2, total - db);
    this.lp = 0.5 * this.bridge.read(db) + 0.5 * this.lp; let loss = Math.pow(0.955, Math.min(1, 300 / f)); if (!this.on) loss *= 0.96; const br = -this.lp * loss, nr = -this.neck.read(dn); let nv = 0;
    if (this.pull > 0) { this.pull -= 1 / (sr * 0.0012); nv = (Math.random() * 2 - 1) * 0.42 * (0.35 + this.vel * 0.65) * (0.45 + 0.55 * p.expr); }
    this.neck.push(br + nv); this.bridge.push(nr + nv); this.life += (Math.abs(this.lp) - this.life) * 0.0005; return this.lp;
  }
}

// ---------- plucked note: a recording, moved to the note (most are within two semitones, the highest ones up to four) ----------
class Pluck {
  constructor(sr) { this.sr = sr; this.s = null; this.on = false; this.g = 0; }
  start(m, vel, bank) { let best = null; for (const s of bank.notes) { if (s.loud !== vel > 0.55 && bank.notes.some(q => q.m === s.m && q.loud !== s.loud)) continue; if (!best || Math.abs(s.m - m) < Math.abs(best.m - m)) best = s; } this.s = best; this.i = 0; this.m = m; this.vel = vel; this.on = true; this.g = 1; }
  stop() { this.on = false; }
  get idle() { return !this.s; }
  run(m, bank) {
    const s = this.s, x = bank.pcm, i = Math.floor(this.i), f = this.i - i; if (i + 2 >= s.len || this.g < 0.0005) { this.s = null; return 0; }
    this.i += Math.pow(2, (m - s.m) / 12) * bank.sr / this.sr; if (!this.on) this.g *= 1 - 7 / this.sr;
    const o = s.at + i, a = x[o - 1] || 0, b = x[o], c = x[o + 1], d = x[o + 2] || 0; return (b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))) * this.g * s.gain;
  }
}

export class Keman {
  constructor(sr, tab) {
    this.sr = sr; this.tab = tab; this.bow = Array.from({ length: 4 }, (_, i) => new Bow(sr, i)); this.stick = this.bow.map(() => new Stick(sr)); this.pluck = this.bow.map(() => new Pluck(sr)); this.held = [null, null, null, null]; this.bank = null;
    this.t = { expr: 0.55, press: 0.5, pos: 0.35, vib: 0, vibRate: 5.6, bend: 0, bright: 0.5, noise: 0.3, ring: 0.5, level: 0.8 }; this.p = { ...this.t, mode: 0, harm: 0, trem: 0, sord: 0, inst: 0, la: 440, shift: 0, vibNow: 0, lag: 0.014 };
    this.bands = Array.from({ length: NB }, (_, j) => { const f = 250 * Math.pow(2, j / 2), b = new Biquad(); if (f < sr * 0.44) b.band(sr, f, 2.9); else b.b0 = 0; return { b, o: new Float32Array(BLOCK) }; }); this.ng = Math.sqrt(0.32 * sr); // table values are power per Hz; half-octave bands
    this.nz = this.bands.map(b => b.o); this.vph = 0; this.left = 0; this.buf = new Float32Array(BLOCK); this.tmp = new Float32Array(BLOCK); this.meter = 0; this.eq = [new Biquad().high(sr, 170), new Biquad().peak(sr, 1050, 2, 3), new Biquad().peak(sr, 2600, 1, 5), new Biquad().low(sr, 7000, 0.6)];
  }
  // {set:{…}} · {on:[midi, velocity 0..1, slide seconds, voice, legato, instrument of this voice]} · {off: voice | 'all'} · {bank:{pcm, sr, notes}}
  msg(m) {
    const p = this.p;
    if (m.bank) this.bank = m.bank;
    if (m.set) for (const [k, x] of Object.entries(m.set)) {
      if (k === 'mode') { if (x !== p.mode) { p.mode = x; this.held.forEach((h, i) => { if (h) this.go(i, h[0], h[1], 0, false); }); } }
      else if (k === 'inst') { p.inst = x; p.shift = SHIFT[x] || 0; } else if (k in this.t) this.t[k] = x; else if (k in p) p[k] = x;
    }
    if (m.on) { const [n, vel, slide, i = 0, leg, inst] = m.on; this.bow[i].shift = inst == null ? null : SHIFT[inst]; this.go(i, n, vel, slide, leg ?? slide > 0); this.held[i] = [n, vel]; }
    if (m.off != null) (m.off === 'all' ? [0, 1, 2, 3] : [m.off]).forEach(i => { this.held[i] = null; this.bow[i].stop(); this.stick[i].stop(); this.pluck[i].stop(); });
  }
  go(i, n, vel, slide, legato) {
    const mode = this.p.mode === 1 && !this.bank ? 2 : this.p.mode;
    if (mode !== 0) this.bow[i].stop(); if (mode === 0) { this.stick[i].stop(); this.pluck[i].stop(); this.bow[i].start(n, vel, slide, legato); } else if (mode === 1) this.pluck[i].start(n, vel, this.bank); else this.stick[i].start(n, vel);
  }
  step() {
    const p = this.p, t = this.t, dt = BLOCK / this.sr, k = 1 - Math.exp(-dt / p.lag), kb = 1 - Math.exp(-dt / (p.lag * 0.45)), o = this.buf; o.fill(0);
    for (const q in t) p[q] += (t[q] - p[q]) * (q === 'bend' ? kb : k);
    this.vph += TAU * dt * p.vibRate * (1 + 0.05 * Math.sin(this.vph * 0.137)); p.vibNow = Math.sin(this.vph) * p.vib * 0.36 * (1 + 0.12 * Math.sin(this.vph * 0.31)); // full = ±36 cents
    let any = false; for (const v of this.bow) if (!v.idle) any = true;
    if (any) {
      for (const b of this.bands) { const f = b.b, x = b.o, g = this.ng * 3.4641; for (let i = 0; i < BLOCK; i++) x[i] = f.run(Math.random() - 0.5) * g; }
      for (const v of this.bow) if (!v.idle) { v.aim(p, this.tab, dt); v.add(o, this.nz, BLOCK); } else if (v.K) { v.a.fill(0); v.nb.fill(0); v.K = 0; }
    }
    const mv = p.bend + p.vibNow * 0.6 + (p.harm > 1 ? (p.harm > 2 ? 19.02 : 12) : 0) + (p.la - 440) * 0.0393, loud = dbA(-20 * Math.pow(1 - p.expr, 1.3)) * Math.min(1, p.expr / 0.04);
    for (const v of this.pluck) if (!v.idle) for (let i = 0; i < BLOCK && v.s; i++) o[i] += v.run(v.m + mv, this.bank) * loud * 4.4;
    if (this.stick.some(v => !v.idle)) { const x = this.tmp.fill(0); for (const v of this.stick) if (!v.idle) { const f = 440 * Math.pow(2, (v.m + mv - 69) / 12); for (let i = 0; i < BLOCK; i++) x[i] += v.run(f, p) * 7.5; } for (let i = 0; i < BLOCK; i++) { let y = x[i]; for (const q of this.eq) y = q.run(y); o[i] += y; } }
    const g = p.level * 0.42; for (let i = 0; i < BLOCK; i++) { const x = o[i] * g; o[i] = x > 0.7 ? 0.7 + 0.29 * Math.tanh((x - 0.7) / 0.29) : x < -0.7 ? -0.7 + 0.29 * Math.tanh((x + 0.7) / 0.29) : x; this.meter += (Math.abs(o[i]) - this.meter) * 0.001; }
  }
  render(out) { for (let n = 0; n < out.length;) { if (!this.left) { this.step(); this.left = BLOCK; } const c = Math.min(this.left, out.length - n), s = BLOCK - this.left; for (let i = 0; i < c; i++) out[n + i] = this.buf[s + i]; n += c; this.left -= c; } }
}

if (typeof registerProcessor === 'function') registerProcessor('keman', class extends AudioWorkletProcessor {
  constructor(o) { super(); this.d = new Keman(sampleRate, readTable(new Uint8Array(o.processorOptions.table))); this.n = 0; this.port.onmessage = e => this.d.msg(e.data); }
  process(_, outs) { const o = outs[0]; this.d.render(o[0]); for (let c = 1; c < o.length; c++) o[c].set(o[0]); if (++this.n % 16 === 0) this.port.postMessage(this.d.meter); return true; }
});
