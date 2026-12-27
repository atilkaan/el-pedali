// Synthesised drum machine with a lookahead scheduler.
// Patterns: steps per beat (4 = 16ths, 3 = triplets), 4 beats per bar.
const x = s => [...s].map(c => c === 'x' ? 1 : c === 'o' ? 0.55 : c === 'q' ? 0.3 : 0);
export const PATTERNS = {
  rock:   { name: 'Rock',      spb: 4, k: x('x.......x.x.....'), s: x('....x.......x...'), h: x('x.x.x.x.x.x.x.x.') },
  funk:   { name: 'Funk',      spb: 4, k: x('x..x..x...x..x..'), s: x('....x..o.o..x..o'), h: x('xoxoxoxoxoxoxoxo') },
  blues:  { name: 'Shuffle',   spb: 3, k: x('x.....x.....'),     s: x('...x.....x..'),     h: x('x.ox.ox.ox.o') },
  half:   { name: 'Yarım tempo', spb: 4, k: x('x.........x.....'), s: x('........x.......'), h: x('x.x.x.x.x.x.x.x.') },
  disco:  { name: 'Dans',      spb: 4, k: x('x...x...x...x...'), s: x('....x.......x...'), h: x('..x...x...x...x.') },
  swing:  { name: 'Caz',       spb: 3, k: x('q..q..q..q..'),     s: x('.....q.....q'),     h: x('...x.....x..'), r: x('x..x.ox..x.o') },
  click:  { name: 'Metronom',  spb: 1, c: [1, 0.5, 0.5, 0.5] },
};

export class Drums {
  constructor(ac, dest) {
    this.ac = ac; this.out = ac.createGain(); this.out.gain.value = 0.7; this.out.connect(dest);
    this.bpm = 100; this.pattern = 'rock'; this.running = false; this.onBeat = null;
    const len = ac.sampleRate; this.noise = ac.createBuffer(1, len, ac.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  // a pattern chosen while playing starts on the next beat, so that the bar stays in place
  get pattern() { return this.want || this.cur; }
  set pattern(p) { if (this.running && PATTERNS[this.cur]) this.want = p; else { this.cur = p; this.want = null; } }
  get origin() { return this.next - this.step * 60 / this.bpm / PATTERNS[this.cur].spb; } // when beat 1 of bar 1 was (or would have been at this tempo)
  set volume(v) { this.out.gain.value = v; }
  start(at) {
    if (this.running) return;
    if (this.want) { this.cur = this.want; this.want = null; } this.running = true; this.step = 0; this.next = at != null ? Math.max(at, this.ac.currentTime + 0.02) : this.ac.currentTime + 0.08; this.startTime = this.next;
    this.timer = setInterval(() => this.tick(), 25);
  }
  stop() { this.running = false; clearInterval(this.timer); }
  tick() {
    const ahead = this.ac.currentTime + 0.12;
    while (this.next < ahead) {
      let p = PATTERNS[this.cur]; if (this.want && this.step % p.spb === 0) { const beat = this.step / p.spb; this.cur = this.want; this.want = null; p = PATTERNS[this.cur]; this.step = beat * p.spb; }
      const steps = p.spb * 4, i = this.step % steps, t = this.next;
      if (this.step === 0 && !p.c) this.bank?.hit('crash', t, 0.9);
      if (p.c) this.click(t, p.c[i]);
      else { if (p.k[i]) this.kick(t, p.k[i]); if (p.s[i]) this.snare(t, p.s[i]); if (p.h[i]) this.hat(t, p.h[i]); if (p.r?.[i]) this.ride(t, p.r[i]); }
      if (i % p.spb === 0) { const beat = i / p.spb; setTimeout(() => this.onBeat?.(beat), Math.max(0, (t - this.ac.currentTime) * 1000)); }
      this.next += 60 / this.bpm / p.spb; this.step++;
    }
  }
  env(t, peak, dur) { const g = this.ac.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(this.out); return g; }
  kick(t, v) {
    if (this.bank?.hit('kick', t, v)) return;
    const o = this.ac.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(this.env(t, v, 0.4)); o.start(t); o.stop(t + 0.45);
  }
  snare(t, v) {
    if (v < 0.9 && this.bank?.hit('rim', t, v)) return; if (this.bank?.hit('snare', t, v)) return;
    const n = this.ac.createBufferSource(); n.buffer = this.noise; const f = this.ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1200;
    n.connect(f).connect(this.env(t, v * 0.6, 0.18)); n.start(t, Math.random() * 0.5); n.stop(t + 0.2);
    const o = this.ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    o.connect(this.env(t, v * 0.5, 0.1)); o.start(t); o.stop(t + 0.12);
  }
  hat(t, v) {
    if (v < 0.9 && this.bank?.hit('openhat', t, 0.8)) return; if (this.bank?.hit('hihat', t, v)) return;
    const n = this.ac.createBufferSource(); n.buffer = this.noise; const f = this.ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
    n.connect(f).connect(this.env(t, v * 0.22, 0.05)); n.start(t, Math.random() * 0.5); n.stop(t + 0.06);
  }
  // ride cymbal: a short metal ping over a soft hiss
  ride(t, v) {
    const n = this.ac.createBufferSource(); n.buffer = this.noise; const f = this.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 8200; f.Q.value = 0.8;
    n.connect(f).connect(this.env(t, v * 0.2, 0.32)); n.start(t, Math.random() * 0.5); n.stop(t + 0.34);
    for (const hz of [3140, 4270, 5930]) { const o = this.ac.createOscillator(); o.type = 'triangle'; o.frequency.value = hz; o.connect(this.env(t, v * 0.035, 0.22)); o.start(t); o.stop(t + 0.24); }
  }
  click(t, v) {
    const o = this.ac.createOscillator(); o.frequency.value = v > 0.9 ? 1600 : 1000;
    o.connect(this.env(t, v * 0.5, 0.04)); o.start(t); o.stop(t + 0.05);
  }
}
