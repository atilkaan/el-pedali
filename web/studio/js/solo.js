// Solo mode: chord-aware expressive synth you play by sliding a hand (or finger / mouse) along a strip.
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midiName = n => NAMES[(n % 12 + 12) % 12] + (Math.floor(n / 12) - 1);
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

const TYPES = {
  '': [0, 4, 7], maj: [0, 4, 7], m: [0, 3, 7], min: [0, 3, 7], '-': [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], M7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10], min7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], sus: [0, 5, 7], dim: [0, 3, 6], dim7: [0, 3, 6, 9], aug: [0, 4, 8], '+': [0, 4, 8],
  5: [0, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], add9: [0, 4, 7, 14], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14], m7b5: [0, 3, 6, 10],
};
export function parseChord(text) {
  const m = /^([A-Ga-g])([#b♯♭]?)([^/]*)(?:\/.*)?$/.exec(text.trim()); if (!m) return null;
  let root = LETTER[m[1].toUpperCase()];
  if (m[2] === '#' || m[2] === '♯') root++; if (m[2] === 'b' || m[2] === '♭') root--;
  const iv = TYPES[m[3].trim()]; if (!iv) return null;
  return { name: text.trim(), root: (root + 12) % 12, iv, minor: iv.includes(3) && !iv.includes(4), dom: iv.includes(10) && iv.includes(4) };
}
export const parseProg = s => s.split(/[\s,|]+/).map(x => x && parseChord(x)).filter(Boolean);

// All playable MIDI notes for a chord, over `octs` octaves starting at octave `baseOct`.
export function noteSet(chord, kind, baseOct, octs) {
  const pcs = new Set(chord.iv.map(i => (chord.root + i) % 12));
  const add = ivs => ivs.forEach(i => pcs.add((chord.root + i) % 12));
  if (kind === 'penta') add(chord.minor ? [0, 3, 5, 7, 10] : chord.dom ? [0, 2, 4, 7, 10] : [0, 2, 4, 7, 9]);
  if (kind === 'scale') add(chord.minor ? [0, 2, 3, 5, 7, 8, 10] : chord.dom ? [0, 2, 4, 5, 7, 9, 10] : [0, 2, 4, 5, 7, 9, 11]);
  const lo = 12 * (baseOct + 1), out = [];
  for (let n = lo; n <= lo + 12 * octs; n++) if (pcs.has(n % 12)) out.push(n);
  return out;
}

const SOUNDS = {
  lead: { osc: [['sawtooth', 1, -7, 0.5], ['square', 1, 7, 0.32], ['sawtooth', 2, 0, 0.12]], att: 0.012, rel: 0.12, q: 5, cut: [500, 7000] },
  strings: { osc: [['sawtooth', 1, -14, 0.34], ['sawtooth', 1, 0, 0.34], ['sawtooth', 1, 14, 0.34]], att: 0.09, rel: 0.45, q: 1, cut: [400, 5000] },
  organ: { osc: [['sine', 1, 0, 0.5], ['sine', 2, 0, 0.35], ['sine', 3, 0, 0.2], ['sine', 4, 0, 0.12]], att: 0.01, rel: 0.06, q: 0.7, cut: [1500, 9000] },
};
export const SOUND_NAMES = { lead: 'Lead (testere)', strings: 'Yaylılar', organ: 'Org' };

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
  update(midi, bright, vib, gate) {
    const t = this.ac.currentTime, d = SOUNDS[this.sound];
    this.midi = midi; const f = hz(midi);
    for (const { o, ratio } of this.oscs) o.frequency.setTargetAtTime(f * ratio, t, this.glide ?? 0.03);
    const [a, b] = d.cut; this.filter.frequency.setTargetAtTime(Math.min(16000, (a * Math.pow(b / a, bright)) * (1 + f / 2000)), t, 0.03);
    this.vib.gain.setTargetAtTime(vib * 45, t, 0.05);
    if (gate !== this.gate) { this.gate = gate; this.amp.gain.setTargetAtTime(gate ? 0.9 : 0, t, gate ? d.att : d.rel); }
  }
  silence() { this.gate = false; this.amp.gain.setTargetAtTime(0, this.ac.currentTime, 0.02); this.chordOff(true); }

  chordOn(chord, oct = 3) {
    this.chordOff(); const ac = this.ac, g = ac.createGain(), f = ac.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 1500;
    g.connect(f).connect(this.padOut); const oscs = [];
    for (const iv of chord.iv) {
      const m = 12 * (oct + 1) + chord.root + iv;
      for (const dt of [-8, 8]) { const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt; og.gain.value = 0.4 / chord.iv.length; o.connect(og).connect(g); o.start(); oscs.push(o); }
    }
    g.gain.setTargetAtTime(0.3, ac.currentTime, 0.12); this.chord = { g, oscs };
  }
  chordOff(now = false) {
    const c = this.chord; if (!c) return; this.chord = null; const t = this.ac.currentTime;
    c.g.gain.setTargetAtTime(0, t, now ? 0.02 : 0.2);
    setTimeout(() => { c.oscs.forEach(o => { try { o.stop(); } catch {} }); c.g.disconnect(); }, now ? 200 : 1400);
  }
}
