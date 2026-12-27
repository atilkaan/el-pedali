// Solo mode: chord-aware expressive synth you play by sliding a hand (or finger / mouse) along a strip.
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midiName = n => {
  const r = Math.round(n), d = n - r, mark = Math.abs(d) > 0.2 ? (d < 0 ? '↓' : '↑') : '';
  return NAMES[(r % 12 + 12) % 12] + (Math.floor(r / 12) - 1) + mark;
};
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

const TYPES = {
  '': [0, 4, 7], maj: [0, 4, 7], m: [0, 3, 7], min: [0, 3, 7], '-': [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], M7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10], min7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], sus: [0, 5, 7], dim: [0, 3, 6], dim7: [0, 3, 6, 9], aug: [0, 4, 8], '+': [0, 4, 8],
  5: [0, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], add9: [0, 4, 7, 14], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14], m7b5: [0, 3, 6, 10],
  madd9: [0, 3, 7, 14], m11: [0, 3, 7, 10, 14, 17], 11: [0, 4, 7, 10, 14, 17], 13: [0, 4, 7, 10, 14, 21], '7sus4': [0, 5, 7, 10], '7sus': [0, 5, 7, 10], '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15],
  mmaj7: [0, 3, 7, 11], aug7: [0, 4, 8, 10], '7+': [0, 4, 8, 10], add11: [0, 4, 7, 17], '6/9': [0, 4, 7, 9, 14], m7b9: [0, 3, 7, 10, 13], dim9: [0, 3, 6, 9, 14], maj7sus2: [0, 2, 7, 11], sus24: [0, 2, 5, 7],
};
export function parseChord(text) {
  const m = /^([A-Ga-g])([#b♯♭]?)([^/]*?)(?:\/([A-Ga-g])([#b♯♭]?))?$/.exec(text.trim()); if (!m) return null;
  let root = LETTER[m[1].toUpperCase()];
  if (m[2] === '#' || m[2] === '♯') root++; if (m[2] === 'b' || m[2] === '♭') root--;
  const iv = TYPES[m[3].trim()]; if (!iv) return null;
  let bass = null; if (m[4]) { bass = LETTER[m[4].toUpperCase()]; if (m[5] === '#' || m[5] === '♯') bass++; if (m[5] === 'b' || m[5] === '♭') bass--; bass = (bass + 12) % 12; }
  return { name: text.trim(), root: (root + 12) % 12, bass, iv, minor: iv.includes(3) && !iv.includes(4), dom: iv.includes(10) && iv.includes(4) };
}
export const parseProg = s => s.split(/[\s,|]+/).map(x => x && parseChord(x)).filter(Boolean);

// Scales and modes: intervals in semitones from the root (quarter tones allowed for makams).
export const SCALE_GROUPS = [
  ['Majör modları', [
    ['ionian', 'Majör (İyon)', [0, 2, 4, 5, 7, 9, 11]], ['dorian', 'Dorian', [0, 2, 3, 5, 7, 9, 10]], ['phrygian', 'Frigyen (Kürdi)', [0, 1, 3, 5, 7, 8, 10]],
    ['lydian', 'Lidyen', [0, 2, 4, 6, 7, 9, 11]], ['mixolydian', 'Miksolidyen', [0, 2, 4, 5, 7, 9, 10]], ['aeolian', 'Doğal minör (Eolyan, Buselik)', [0, 2, 3, 5, 7, 8, 10]], ['locrian', 'Lokriyen', [0, 1, 3, 5, 6, 8, 10]]]],
  ['Melodik minör modları', [
    ['melmin', 'Melodik minör', [0, 2, 3, 5, 7, 9, 11]], ['dorianb2', 'Dorian ♭2', [0, 1, 3, 5, 7, 9, 10]], ['lydaug', 'Lidyen artık (♯5)', [0, 2, 4, 6, 8, 9, 11]],
    ['lyddom', 'Lidyen dominant', [0, 2, 4, 6, 7, 9, 10]], ['mixb6', 'Miksolidyen ♭6', [0, 2, 4, 5, 7, 8, 10]], ['locnat2', 'Lokriyen ♮2', [0, 2, 3, 5, 6, 8, 10]], ['altered', 'Altered (süper lokriyen)', [0, 1, 3, 4, 6, 8, 10]]]],
  ['Armonik minör modları', [
    ['harmin', 'Armonik minör (Nihavend)', [0, 2, 3, 5, 7, 8, 11]], ['locnat6', 'Lokriyen ♮6', [0, 1, 3, 5, 6, 9, 10]], ['ionaug', 'İyon ♯5', [0, 2, 4, 5, 8, 9, 11]],
    ['dorsharp4', 'Dorian ♯4 (Romen)', [0, 2, 3, 6, 7, 9, 10]], ['phrydom', 'Frigyen dominant (Hicaz, İspanyol)', [0, 1, 4, 5, 7, 8, 10]], ['lydsharp2', 'Lidyen ♯2', [0, 3, 4, 6, 7, 9, 11]], ['ultraloc', 'Ultra lokriyen', [0, 1, 3, 4, 6, 8, 9]]]],
  ['Diğer 7 notalı gamlar', [
    ['harmaj', 'Armonik majör', [0, 2, 4, 5, 7, 8, 11]], ['dblharm', 'Çifte armonik (Hicazkâr, Bizans)', [0, 1, 4, 5, 7, 8, 11]], ['hungmin', 'Macar minör', [0, 2, 3, 6, 7, 8, 11]],
    ['hungmaj', 'Macar majör', [0, 3, 4, 6, 7, 9, 10]], ['neomin', 'Napoliten minör', [0, 1, 3, 5, 7, 8, 11]], ['neomaj', 'Napoliten majör', [0, 1, 3, 5, 7, 9, 11]],
    ['persian', 'Fars', [0, 1, 4, 5, 6, 8, 11]], ['enigmatic', 'Enigmatic', [0, 1, 4, 6, 8, 10, 11]], ['lydmin', 'Lidyen minör', [0, 2, 4, 6, 7, 8, 10]],
    ['bebopdom', 'Bebop dominant (8 nota)', [0, 2, 4, 5, 7, 9, 10, 11]], ['bebopmaj', 'Bebop majör (8 nota)', [0, 2, 4, 5, 7, 8, 9, 11]]]],
  ['Pentatonik ve blues', [
    ['majpenta', 'Majör pentatonik', [0, 2, 4, 7, 9]], ['minpenta', 'Minör pentatonik', [0, 3, 5, 7, 10]], ['blues', 'Blues (minör)', [0, 3, 5, 6, 7, 10]],
    ['majblues', 'Majör blues', [0, 2, 3, 4, 7, 9]], ['egypt', 'Mısır (süspansiyon)', [0, 2, 5, 7, 10]], ['mangong', 'Man Gong', [0, 3, 5, 8, 10]]]],
  ['Simetrik', [
    ['whole', 'Bütün ton', [0, 2, 4, 6, 8, 10]], ['dimwh', 'Diminished (tam-yarım)', [0, 2, 3, 5, 6, 8, 9, 11]], ['dimhw', 'Diminished (yarım-tam)', [0, 1, 3, 4, 6, 7, 9, 10]],
    ['augscale', 'Augmented', [0, 3, 4, 7, 8, 11]], ['prometheus', 'Prometheus', [0, 2, 4, 6, 9, 10]], ['chromatic', 'Kromatik (12 nota)', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]]],
  ['Dünya', [
    ['hirajoshi', 'Hirajoshi (Japon)', [0, 2, 3, 7, 8]], ['insen', 'In-sen (Japon)', [0, 1, 5, 7, 10]], ['iwato', 'Iwato', [0, 1, 5, 6, 10]], ['yo', 'Yo', [0, 2, 5, 7, 9]],
    ['kumoi', 'Kumoi', [0, 2, 3, 7, 9]], ['pelog', 'Pelog (Bali)', [0, 1, 3, 7, 8]], ['ritusen', 'Ritusen', [0, 2, 5, 7, 9]]]],
  ['Makamlar (çeyrek sesli, yaklaşık)', [
    ['rast', 'Rast', [0, 2, 3.5, 5, 7, 9, 10.5]], ['ussak', 'Uşşak', [0, 1.5, 3, 5, 7, 8.5, 10]], ['huseyni', 'Hüseyni', [0, 1.5, 3, 5, 7, 9, 10]],
    ['segah', 'Segâh', [0, 1.5, 3.5, 5, 7, 8.5, 10.5]], ['saba', 'Saba', [0, 1.5, 3, 4, 7, 8, 10]]]],
];
export const SCALES = Object.fromEntries(SCALE_GROUPS.flatMap(([, items]) => items.map(([k, n, iv]) => [k, { name: n, iv }])));
export const KEY_NAMES = NAMES;

// All playable MIDI notes (floats allowed) over `octs` octaves starting at octave `baseOct`.
// kind: 'chord' | 'penta' | 'scale' (both follow the chord's quality) | any SCALES key.
// key: 'chord' = build on the chord's root, or a pitch class 0-11 for a fixed key.
export function scaleRoot(chord, key) { return key === 'chord' || key == null ? chord.root : +key; }
export function noteSet(chord, kind, baseOct, octs, key = 'chord') {
  const root = scaleRoot(chord, key); let pcs;
  if (kind === 'chord') pcs = chord.iv.map(i => (chord.root + i) % 12);
  else if (kind === 'penta') pcs = (chord.minor ? [0, 3, 5, 7, 10] : chord.dom ? [0, 2, 4, 7, 10] : [0, 2, 4, 7, 9]).map(i => root + i);
  else if (kind === 'scale') pcs = (chord.minor ? [0, 2, 3, 5, 7, 8, 10] : chord.dom ? [0, 2, 4, 5, 7, 9, 10] : [0, 2, 4, 5, 7, 9, 11]).map(i => root + i);
  else pcs = (SCALES[kind] || SCALES.ionian).iv.map(i => root + i);
  pcs = pcs.map(p => ((p % 12) + 12) % 12);
  const lo = 12 * (baseOct + 1), hi = lo + 12 * octs, out = [];
  for (let o = 0; o <= octs; o++) for (const pc of pcs) { const n = lo + 12 * o + pc; if (n <= hi + 1e-6) out.push(n); }
  out.sort((a, b) => a - b);
  return out.filter((n, i) => i === 0 || n - out[i - 1] > 0.01);
}
// Notes that are not on the lines, placed between them like the black keys of a piano: [{ n, pos }], pos in line units (2.5 = halfway between lines 2 and 3).
// Where several notes fit between two lines, only the sharps / flats among them are taken.
export function accidentals(notes) {
  const out = [], black = n => [1, 3, 6, 8, 10].includes(((n % 12) + 12) % 12);
  for (let i = 0; i < notes.length - 1; i++) {
    let c = []; for (let n = Math.ceil(notes[i] + 0.6); n <= notes[i + 1] - 0.6; n++) c.push(n);
    if (c.length > 1 && c.some(black)) c = c.filter(black);
    c.forEach((n, k) => out.push({ n, pos: i + (k + 1) / (c.length + 1) }));
  }
  return out;
}
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
export const accName = n => { const k = ((Math.round(n) % 12) + 12) % 12, s = NAMES[k].replace('#', '♯'); return s === FLATS[k] ? [s] : [s, FLATS[k]]; };
export const isTone = (n, chord) => chord.iv.some(v => (chord.root + v) % 12 === ((Math.round(n) % 12) + 12) % 12);
export const isRoot = (n, rootPc) => { const d = (((n - rootPc) % 12) + 12) % 12; return d < 0.2 || d > 11.8; };

export const SOUNDS = {
  lead: { osc: [['sawtooth', 1, -7, 0.5], ['square', 1, 7, 0.32], ['sawtooth', 2, 0, 0.12]], att: 0.012, rel: 0.12, q: 5, cut: [500, 7000] },
  strings: { osc: [['sawtooth', 1, -14, 0.34], ['sawtooth', 1, 0, 0.34], ['sawtooth', 1, 14, 0.34]], att: 0.09, rel: 0.45, q: 1, cut: [400, 5000] },
  pluck: { osc: [['sawtooth', 1, -5, 0.5], ['triangle', 2, 5, 0.25], ['square', 1, 6, 0.15]], att: 0.004, rel: 0.2, q: 3, cut: [600, 6500] },
  organ: { osc: [['sine', 1, 0, 0.5], ['sine', 2, 0, 0.35], ['sine', 3, 0, 0.2], ['sine', 4, 0, 0.12]], att: 0.01, rel: 0.06, q: 0.7, cut: [1500, 9000] },
};
export const SOUND_NAMES = { lead: 'Lead (testere)', strings: 'Yaylılar', organ: 'Org', pluck: 'Pluck (kısa)' };

export class SoloSynth {
  constructor(ac) {
    this.ac = ac; this.out = ac.createGain(); this.out.gain.value = 0.7;
    this.padOut = ac.createGain(); this.padOut.gain.value = 1; this.padOut.connect(this.out);
    this.amp = ac.createGain(); this.amp.gain.value = 0; this.filter = ac.createBiquadFilter(); this.filter.type = 'lowpass';
    this.amp.connect(this.filter).connect(this.out);
    this.lfo = ac.createOscillator(); this.lfo.frequency.value = 5.5; this.vib = ac.createGain(); this.vib.gain.value = 0; this.lfo.connect(this.vib); this.lfo.start();
    this.oscs = []; this.sound = 'lead'; this.build('lead'); this.gate = false; this.midi = 60; this.chord = null;
  }
  build(name) {
    this.oscs.forEach(o => { try { o.o.stop(); } catch {} o.o.disconnect(); o.g.disconnect(); });
    this.sound = name; const d = SOUNDS[name]; this.oscs = [];
    for (const [type, ratio, det, lv] of d.osc) {
      const o = this.ac.createOscillator(), g = this.ac.createGain(); o.type = type; o.detune.value = det; g.gain.value = lv;
      this.vib.connect(o.detune); o.frequency.value = hz(this.midi ?? 60) * ratio; o.connect(g).connect(this.amp); o.start(); this.oscs.push({ o, g, ratio });
    }
    this.filter.Q.value = d.q;
  }
  // midi may be fractional; bright 0..1 opens the filter; vib 0..1 adds vibrato; gate opens the note
  update(midi, bright, vib, gate, sustain = true, articulate = false) {
    const t = this.ac.currentTime, d = SOUNDS[this.sound];
    this.midi = midi; const f = hz(midi);
    for (const { o, ratio } of this.oscs) o.frequency.setTargetAtTime(f * ratio, t, this.glide ?? 0.03);
    const [a, b] = d.cut; this.filter.frequency.setTargetAtTime(Math.min(16000, (a * Math.pow(b / a, bright)) * (1 + f / 2000)), t, 0.03);
    this.vib.gain.setTargetAtTime(vib * 45, t, 0.05);
    // articulate: while held, every new note gets its own attack (fast runs: no slide, each note struck clean)
    const nn = Math.round(midi);
    if (articulate && gate && this.gate && this.lastN != null && nn !== this.lastN) {
      const g = this.amp.gain; g.cancelScheduledValues(t); g.setValueAtTime(0.25, t); g.setTargetAtTime(0.9, t, 0.005);
      if (!sustain) g.setTargetAtTime(0, t + 0.03, this.decay || 0.14);
    }
    this.lastN = gate ? nn : null;
    // sustain=false: note decays by itself while held (pluck) and is cut at once on release
    if (gate !== this.gate || (gate && sustain !== this.sus)) {
      this.gate = gate; this.sus = sustain; const g = this.amp.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
      if (!gate) g.setTargetAtTime(0, t, sustain ? d.rel : 0.012);
      else if (sustain) g.setTargetAtTime(0.9, t, d.att);
      else { g.setTargetAtTime(0.9, t, Math.min(d.att, 0.006)); g.setTargetAtTime(0, t + 0.03, this.decay || 0.14); }
    }
  }
  silence() { this.gate = false; this.amp.gain.setTargetAtTime(0, this.ac.currentTime, 0.02); this.chordOff(true); }

  chordOn(chord, oct = 3, viaVoice = false) {
    this.chordOff();
    if (viaVoice && this.chordVoice) { const hs = this.chordVoice(chord); if (hs) { this.chord = { custom: hs }; return; } } const ac = this.ac, g = ac.createGain(), f = ac.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 1500;
    g.connect(f).connect(this.padOut); const oscs = [];
    for (const iv of chord.iv) {
      const m = 12 * (oct + 1) + chord.root + iv;
      for (const dt of [-8, 8]) { const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt; og.gain.value = 0.4 / chord.iv.length; o.connect(og).connect(g); o.start(); oscs.push(o); }
    }
    g.gain.setTargetAtTime(0.3, ac.currentTime, 0.12); this.chord = { g, oscs };
  }
  chordOff(now = false) {
    const c = this.chord; if (!c) return; this.chord = null; const t = this.ac.currentTime;
    if (c.custom) { for (const h of c.custom) h.stop(t, now); return; }
    c.g.gain.setTargetAtTime(0, t, now ? 0.02 : 0.2);
    setTimeout(() => { c.oscs.forEach(o => { try { o.stop(); } catch {} }); c.g.disconnect(); }, now ? 200 : 1400);
  }
}

export const ARP_RATES = { 1: ['1/4', 1], 2: ['1/8', 0.5], 3: ['1/8 triole', 1 / 3], 4: ['1/16', 0.25], 5: ['1/16 triole', 1 / 6], 6: ['1/32', 0.125] };
export const ARP_PATTERNS = { up: 'Yukarı', down: 'Aşağı', updown: 'Yukarı-aşağı', random: 'Rastgele', alberti: 'Alberti (alt-üst-orta-üst)' };

// Tempo-synced arpeggiator that schedules short notes ahead of time on the Web Audio clock.
export class Arpeggiator {
  constructor(ac, dest) {
    this.ac = ac; this.out = ac.createGain(); this.out.gain.value = 0.7; this.out.connect(dest);
    this.timer = null; this.i = 0; this.lastT = -1; this.t0 = 0; this.cfg = {}; this.bright = 0.6;
    this.getNotes = () => []; this.getClock = () => null; this.onStep = null;
  }
  get running() { return !!this.timer; }
  start() { if (this.timer) return; this.i = 0; this.lastT = -1; this.t0 = this.ac.currentTime; this.timer = setInterval(() => this.tick(), 25); }
  stop() { clearInterval(this.timer); this.timer = null; }
  reset() { this.i = 0; }
  tick() {
    const c = this.cfg, clk = this.getClock(); if (!clk) return;
    const ac = this.ac, now = ac.currentTime, step = 60 / clk.bpm * ARP_RATES[c.arpRate][1];
    const phase = ((clk.anchor % step) + step) % step;
    let k = Math.ceil((Math.max(now, this.lastT + step * 0.5) - phase) / step - 1e-6);
    for (let g = 0; g < 12; g++, k++) {
      const t = phase + k * step; if (t > now + 0.2) break;
      if (t <= this.lastT + step * 0.5 || t < now - 0.12) continue;
      this.lastT = t;
      const idx = Math.round((t - clk.anchor) / step), odd = ((idx % 2) + 2) % 2 === 1;
      this.fire(t + (odd ? step * c.arpSwing * 0.4 : 0), step, t);
    }
  }
  fire(t, step, at) {
    const notes = this.getNotes(at), c = this.cfg, n = notes.length; if (!n) return; if (notes.key !== this.key) { this.key = notes.key; this.i = 0; }
    const i = this.i++; let k;
    switch (c.arpPat) {
      case 'down': k = n - 1 - (i % n); break;
      case 'updown': { const cyc = n > 1 ? 2 * n - 2 : 1, p = i % cyc; k = p < n ? p : cyc - p; break; }
      case 'random': k = Math.floor(Math.random() * n); break;
      case 'alberti': k = Math.min(n - 1, [0, 2, 1, 2][i % 4]); break;
      default: k = i % n;
    }
    this.note(notes[k], Math.max(t, this.ac.currentTime), Math.max(0.03, step * c.arpGate), i % n === 0 ? 1 : 0.8);
    this.onStep?.(notes[k]);
  }
  note(m, when, dur, vel) {
    const ac = this.ac, d = SOUNDS[this.cfg.arpSound] || SOUNDS.pluck, f0 = hz(m), g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = d.q; const [a, b] = d.cut, top = Math.min(16000, a * Math.pow(b / a, this.bright) * (1 + f0 / 1500));
    f.frequency.setValueAtTime(top, when); f.frequency.exponentialRampToValueAtTime(Math.max(200, top * 0.3), when + dur + d.rel);
    const att = Math.min(d.att, dur * 0.4), end = when + dur;
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.6 * vel, when + att); g.gain.setValueAtTime(0.6 * vel, end); g.gain.setTargetAtTime(0, end, d.rel / 3);
    g.connect(f).connect(this.out);
    const oscs = d.osc.map(([type, ratio, det, lv]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.frequency.value = f0 * ratio; o.detune.value = det; og.gain.value = lv; o.connect(og).connect(g); o.start(when); o.stop(end + d.rel + 0.1); return o; });
    oscs[0].onended = () => { try { g.disconnect(); f.disconnect(); } catch {} };
  }
}
