// Song player: several stems played in sync, jump between sections on the bar grid.
import { loadBuffer } from './store.js';

export class SongPlayer {
  constructor(eng) {
    this.eng = eng; this.song = null; this.stems = []; this.live = new Set();
    this.playing = false; this.t0 = 0; this.pos0 = 0; this.next = null; this.queued = null;
    this.loopSec = false; this.duration = 0; this.bus = null; this.onChange = null;
  }
  init() { const ac = this.eng.ac; this.bus = ac.createGain(); this.bus.connect(this.eng.master); }

  async load(song, onProgress) {
    this.stop(true); this.song = song;
    this.stems.forEach(s => s.gain.disconnect()); this.stems = []; this.duration = 0;
    const ac = this.eng.ac;
    for (const [i, st] of song.stems.entries()) {
      onProgress?.(i, song.stems.length, st.name);
      const buf = await loadBuffer(ac, st.fileId);
      this.duration = Math.max(this.duration, buf.duration);
      const gain = ac.createGain(); gain.connect(this.bus); this.stems.push({ buf, gain });
    }
    this.applyMix(true);
  }
  applyMix(now = false) {
    const ac = this.eng.ac, any = this.song?.stems.some(s => s.solo);
    this.song?.stems.forEach((s, i) => {
      const g = (s.mute || (any && !s.solo)) ? 0 : s.vol;
      const p = this.stems[i]?.gain.gain; if (!p) return;
      if (now) p.value = g; else p.setTargetAtTime(g, ac.currentTime, 0.02);
    });
  }

  get bpm() { return this.song?.bpm || 120; }
  get beats() { return this.song?.beats || 4; }
  get barDur() { return this.beats * 60 / this.bpm; }
  toSec(bar) { return (this.song?.offset || 0) + (bar - 1) * this.barDur; }
  barAt(sec) { return (sec - (this.song?.offset || 0)) / this.barDur + 1; }
  sections() { return [...(this.song?.sections || [])].sort((a, b) => a.bar - b.bar); }
  sectionAt(sec) {
    const s = this.sections(); let idx = -1;
    s.forEach((x, i) => { if (this.toSec(x.bar) <= sec + 0.02) idx = i; });
    return idx;
  }
  sectionEnd(i) { const s = this.sections(); return s[i + 1] ? this.toSec(s[i + 1].bar) : this.duration; }

  pos() {
    if (!this.playing) return this.pos0;
    const now = this.eng.ac.currentTime;
    if (this.next && now >= this.next.when) { this.t0 = this.next.when; this.pos0 = this.next.sec; this.next = null; this.queued = null; }
    return Math.max(0, this.pos0 + (now - this.t0));
  }

  playFrom(sec, when) {
    const ac = this.eng.ac, now = ac.currentTime; when ??= now + 0.04;
    const was = this.playing; this.pos();
    this.live.forEach(s => { try { s.stop(when); } catch {} });
    const start = Math.max(0, sec);
    for (const st of this.stems) {
      if (start >= st.buf.duration) continue;
      const s = ac.createBufferSource(); s.buffer = st.buf; s.connect(st.gain); s.start(when, start);
      this.live.add(s); s.onended = () => this.live.delete(s);
    }
    this.playing = true;
    if (!was || when <= now + 0.06) { this.t0 = when; this.pos0 = start; this.next = null; this.queued = null; }
    else this.next = { when, sec: start };
    this.onChange?.();
  }
  stop(reset = false) {
    const p = this.playing ? this.pos() : this.pos0;
    this.live.forEach(s => { try { s.stop(); } catch {} }); this.live.clear();
    this.playing = false; this.next = null; this.queued = null; this.pos0 = reset ? 0 : p;
    this.onChange?.();
  }
  toggle() { if (this.playing) this.stop(); else this.playFrom(this.pos0); }

  // ctx time of the next beat/bar line (null when the song is not running)
  nextGrid(unit) {
    if (!this.playing || !this.song) return null;
    const ac = this.eng.ac, p = this.pos(), u = unit === 'bar' ? this.barDur : this.barDur / this.beats;
    const rel = (p - this.song.offset) / u, tSec = this.song.offset + Math.ceil(rel - 1e-6) * u;
    let when = ac.currentTime + (tSec - p); if (when < ac.currentTime + 0.03) when += u;
    return when;
  }
  jump(i, quant = 'bar') {
    const s = this.sections()[i]; if (!s) return;
    const sec = this.toSec(s.bar);
    if (!this.playing || quant === 'now') return this.playFrom(sec);
    const when = this.nextGrid('bar');
    this.queued = { i, when }; this.playFrom(sec, when);
  }
  step(d, quant) { const s = this.sections(); const cur = this.queued?.i ?? this.sectionAt(this.pos()); this.jump(Math.max(0, Math.min(s.length - 1, cur + d)), quant); }

  tick() {
    if (!this.playing || !this.song) return;
    const ac = this.eng.ac, p = this.pos();
    if (this.loopSec && !this.next) {
      const i = this.sectionAt(p); if (i >= 0) {
        const rem = this.sectionEnd(i) - p;
        if (rem < 0.25 && rem > -0.05) this.playFrom(this.toSec(this.sections()[i].bar), ac.currentTime + Math.max(0, rem));
      }
    }
    if (p > this.duration + 0.2 && !this.next) this.stop(true);
  }
}

// Rough tempo + first-beat estimate from onset energy (the user can correct it).
export function detectTempo(buf) {
  const sr = buf.sampleRate, hop = 512, ch = buf.getChannelData(0), n = Math.floor(Math.min(ch.length, sr * 90) / hop);
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < hop; j++) { const v = ch[i * hop + j]; s += v * v; } env[i] = Math.sqrt(s / hop); }
  const flux = new Float32Array(n); for (let i = 1; i < n; i++) flux[i] = Math.max(0, env[i] - env[i - 1]);
  const rate = sr / hop; let best = -1, bpm = 120;
  for (let b = 70; b <= 180; b += 0.5) {
    let s = 0, c = 0;
    for (let k = 1; k <= 4; k++) { const L = Math.round(rate * 60 / b * k); for (let i = L; i < n; i++) { s += flux[i] * flux[i - L]; c++; } }
    s /= c || 1; if (s > best) { best = s; bpm = b; }
  }
  let mx = 0; for (const v of flux) mx = Math.max(mx, v);
  let first = 0; for (let i = 1; i < n; i++) if (flux[i] > 0.35 * mx) { first = i; break; }
  return { bpm, offset: Math.max(0, first * hop / sr) };
}
