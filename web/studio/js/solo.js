// Solo mode: chord-aware expressive synth you play by sliding a hand (or finger / mouse) along a strip.
import { bank } from './bank.js';
import { impulse } from './pedals.js';
import { STRINGS, stringNote } from './yayli.js';
import { tone, warm, bass, TONE_NAMES } from './tones.js';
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

// how many boxes the user's own pattern has at each speed: one bar, or half a bar where a bar would be too many
export const ARP_CELLS = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 12, 6: 16 };

// Tempo-synced arpeggiator that schedules short notes ahead of time on the Web Audio clock, with a bass, an echo and a reverb of its own.
export class Arpeggiator {
  constructor(ac, dest) {
    this.ac = ac; this.out = ac.createGain(); this.out.gain.value = 0.5; this.out.connect(dest); this.sum = ac.createGain(); this.sum.connect(this.out); this.mix = ac.createGain(); this.mix.connect(this.sum);
    this.timer = null; this.i = 0; this.lastT = -1; this.t0 = 0; this.cfg = {}; this.bright = 0.6; this.fx = null;
    this.getNotes = () => []; this.getClock = () => null; this.getMod = () => ({ bright: 0.6, gain: 1, up: 0, fast: false }); this.onStep = null;
  }
  get running() { return !!this.timer; }
  start() { if (this.timer) return; this.i = 0; this.key = this.bk = null; this.lastT = -1; this.t0 = this.ac.currentTime; this.timer = setInterval(() => this.tick(), 25); }
  stop() { clearInterval(this.timer); this.timer = null; this.cut?.(this.ac.currentTime + 0.02); this.cut = null; }
  reset() { this.i = 0; }
  // silence at once, echoes included
  hush() { const g = this.sum.gain, t = this.ac.currentTime; this.stop(); g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.02); g.setValueAtTime(0, t + 0.3); g.linearRampToValueAtTime(1, t + 0.32); const x = this.fx; this.fx = null; setTimeout(() => { if (x) { this.mix.disconnect(x.ds); this.mix.disconnect(x.rs); x.w.disconnect(); x.fb.disconnect(); } }, 60); }
  tick() {
    const c = this.cfg, clk = this.getClock(); if (!clk) return; const ac = this.ac, now = ac.currentTime, rt = (ARP_RATES[c.arpRate] || ARP_RATES[4])[1], step = 60 / clk.bpm * rt, two = rt >= 0.25, g = two ? step / 2 : step; this.level(c, clk.bpm);
    const phase = ((clk.anchor % g) + g) % g; let k = Math.ceil((Math.max(now, this.lastT + g * 0.5) - phase) / g - 1e-6);
    for (let q = 0; q < 24; q++, k++) {
      const t = phase + k * g; if (t > now + 0.2) break;
      if (t <= this.lastT + g * 0.5 || t < now - 0.12) continue; this.lastT = t;
      const j = Math.round((t - clk.anchor) / g), sub = two && j % 2 !== 0, idx = two ? Math.floor(j / 2) : j, m = this.getMod(t); if (sub && !m.fast) continue; // the steps between are played only at double speed
      this.fire(t + (idx % 2 !== 0 && !m.fast ? step * c.arpSwing * 0.4 : 0), m.fast && two ? g : step, t, idx, sub, m, Math.round(4 / rt), 240 / clk.bpm);
    }
    if (TONE_NAMES[c.arpSound] && this.ready !== c.arpSound + c.base + c.arpOct) { const lo = 12 * (c.base + 1) - 3; if (!warm(ac, c.arpSound, lo, lo + 12 * c.arpOct + 15)) this.ready = c.arpSound + c.base + c.arpOct; } // one more string per tick, before it is needed
  }
  fire(t, step, at, idx, sub, m, perBar, bar) {
    const notes = this.getNotes(at), c = this.cfg, n = notes.length; if (!n) return; if (notes.key !== this.key) { this.key = notes.key; this.i = 0; }
    const cell = ((idx % perBar) + perBar) % perBar, now = this.ac.currentTime;
    if (notes.bass != null && !sub && (cell === 0 || notes.key !== this.bk)) { this.bk = notes.key; const v = Math.max(c.arpBass || 0, m.drop ? 0.8 : 0); if (v > 0) { const w = Math.max(at, now); this.cut?.(w); this.cut = this.low(notes.bass, w, bar * 0.97, v); } }
    const st = c.arpOwn && c.arpSteps ? c.arpSteps[cell % (ARP_CELLS[c.arpRate] || 16)] : null; if (st === '0') return;
    const i = this.i++; let k;
    switch (c.arpPat) {
      case 'down': k = n - 1 - (i % n); break;
      case 'updown': { const cyc = n > 1 ? 2 * n - 2 : 1, p = i % cyc; k = p < n ? p : cyc - p; break; }
      case 'random': k = Math.floor(Math.random() * n); break;
      case 'alberti': k = Math.min(n - 1, [0, 2, 1, 2][i % 4]); break;
      default: k = i % n;
    }
    this.bright = m.bright; this.note(notes[k] + m.up, Math.max(t, now), Math.max(0.03, step * c.arpGate), (st ? (st === '2' ? 1.2 : 0.62) : i % n === 0 ? 1 : 0.8) * m.gain);
    this.onStep?.(notes[k]);
  }
  low(m, when, dur, vel) { return bass(this.ac, this.sum, m, when, dur, vel); }
  note(m, when, dur, vel) {
    const ac = this.ac, snd = this.cfg.arpSound, f0 = hz(m); if (TONE_NAMES[snd]) return tone(ac, this.mix, snd, m, when, dur, vel, this.bright);
    const g = ac.createGain(), f = ac.createBiquadFilter(), clean = () => { try { g.disconnect(); f.disconnect(); } catch {} };
    if (snd?.startsWith('u:')) { // a sound of the user's own bank: struck short, whatever it does as a pad
      f.type = 'lowpass'; f.frequency.value = Math.min(18000, 700 * Math.pow(30, this.bright) + f0); g.gain.value = 1.5; if (bank.note(ac, g, snd.slice(2), m, when, dur, vel, 1, { att: 0.004, rel: 0.25 })) { g.connect(f).connect(this.mix); setTimeout(clean, (when - ac.currentTime + dur + 1.2) * 1000); return; }
    }
    if (snd === STRINGS && stringNote(ac, this.mix, m, when, dur, 1.15 * vel, { rel: 0.22, bright: this.bright, quick: true })) return;
    const d = SOUNDS[snd === STRINGS ? 'strings' : snd] || SOUNDS.pluck; f.type = 'lowpass'; f.Q.value = d.q; const [a, b] = d.cut, top = Math.min(16000, a * Math.pow(b / a, this.bright) * (1 + f0 / 1500));
    f.frequency.setValueAtTime(top, when); f.frequency.exponentialRampToValueAtTime(Math.max(200, top * 0.3), when + dur + d.rel);
    const att = Math.min(d.att, dur * 0.4), end = when + dur;
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.6 * vel, when + att); g.gain.setValueAtTime(0.6 * vel, end); g.gain.setTargetAtTime(0, end, d.rel / 3);
    g.connect(f).connect(this.mix);
    const oscs = d.osc.map(([type, ratio, det, lv]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.frequency.value = f0 * ratio; o.detune.value = det; og.gain.value = lv; o.connect(og).connect(g); o.start(when); o.stop(end + d.rel + 0.1); return o; });
    oscs[0].onended = clean;
  }
  // loudness, echo (dotted eighths of the tempo) and reverb follow the settings
  level(c, bpm) {
    const ac = this.ac, T = (p, v) => p.setTargetAtTime(v, ac.currentTime, 0.03), lv = (c.arpLevel ?? 0.7) * 0.7, dly = c.arpDly || 0, vb = c.arpVerb || 0;
    if (lv !== this.lv) { this.lv = lv; T(this.out.gain, lv); }
    if (!this.fx) {
      if (!dly && !vb) return; const ds = ac.createGain(), rs = ac.createGain(), d = ac.createDelay(2), fb = ac.createGain(), lp = ac.createBiquadFilter(), hp = ac.createBiquadFilter(), w = ac.createGain(); ds.gain.value = rs.gain.value = fb.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 3200; hp.type = 'highpass'; hp.frequency.value = 220;
      this.mix.connect(ds); ds.connect(d); d.connect(lp).connect(hp); hp.connect(fb).connect(d); hp.connect(w); this.mix.connect(rs); w.connect(this.sum); this.fx = { ds, rs, d, fb, w, k: '' };
    }
    const x = this.fx, k = [dly, vb, bpm].join(); if (x.k === k) return; x.k = k; if (vb && !x.cv) { x.cv = ac.createConvolver(); x.cv.buffer = impulse(ac, 2.4, 3); x.rs.connect(x.cv).connect(x.w); }
    T(x.ds.gain, dly * 0.75); T(x.fb.gain, dly ? 0.25 + dly * 0.35 : 0); T(x.rs.gain, vb * 1.1); T(x.d.delayTime, Math.min(1.9, 45 / bpm));
  }
  // the sweep of noise that grows until t1; returns what stops it early
  riser(t1) {
    const ac = this.ac, t = ac.currentTime, len = Math.max(0.3, t1 - t), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    s.buffer = b; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(7500, t + len); g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(0.22, t + len); g.gain.setTargetAtTime(0, t + len, 0.015);
    s.connect(f).connect(g).connect(this.sum); s.start(t); s.stop(t + len + 0.2); s.onended = () => { try { g.disconnect(); } catch {} };
    return () => { const n = ac.currentTime; if (n >= t1) return; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, 0.03); s.stop(n + 0.25); };
  }
}
