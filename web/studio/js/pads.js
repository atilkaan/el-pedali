// Sample pads: one-shots and loops, optionally locked to the song's beat grid.
import { loadBuffer } from './store.js';

export class PadBank {
  constructor(eng, player, getPads) {
    this.eng = eng; this.player = player; this.getPads = getPads;
    this.gains = []; this.act = []; this.hit = []; this.onChange = null;
  }
  gain(i) {
    const p = this.getPads()[i], ac = this.eng.ac;
    let g = this.gains[i];
    if (!g) g = this.gains[i] = ac.createGain();
    g.disconnect(); g.connect(p.fx ? this.eng.chainIn : this.eng.master); g.gain.value = p.vol ?? 1;
    return g;
  }
  static MULT = { off: 0, '16': 0.25, '8': 0.5, beat: 1, bar: 4, '2bar': 8, '4bar': 16 };
  get bpm() { return this.eng.drums?.running ? this.eng.drums.bpm : this.eng.bpm || 100; }
  // ctx time of the next grid line (quantised to `mult` beats), from the song, the drum machine or a free metronome
  grid(mult) {
    const ac = this.eng.ac, now = ac.currentTime, pl = this.player;
    if (pl?.playing && pl.song) {
      if (mult === 1 || mult === 4) return pl.nextGrid(mult === 4 ? 'bar' : 'beat');
      const u = pl.barDur / pl.beats * mult, p = pl.pos(), rel = (p - pl.song.offset) / u;
      let w = now + (pl.song.offset + Math.ceil(rel - 1e-6) * u - p); if (w < now + 0.03) w += u; return w;
    }
    const d = this.eng.drums, u = 60 / this.bpm * mult;
    if (!this.t0) this.t0 = now;
    const t0 = d?.running ? d.startTime : this.t0, k = Math.ceil((now + 0.03 - t0) / u - 1e-6);
    return t0 + k * u;
  }
  loopLen(p, buf) { return p.loopBeats > 0 ? p.loopBeats * 60 / this.bpm : buf.duration; }
  async trigger(i) {
    const p = this.getPads()[i], ac = this.eng.ac; if (!p?.fileId || !ac) return;
    const buf = await loadBuffer(ac, p.fileId), mult = PadBank.MULT[p.quant] ?? (p.quant === 'bar' ? 4 : p.quant === 'beat' ? 1 : 0);
    const when = mult ? this.grid(mult) : ac.currentTime + 0.005;
    this.info = this.info || [];
    if (p.mode === 'loop') {
      if (this.act[i]) { this.stopPad(i, when); return; }
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(this.gain(i));
      let len = buf.duration;
      if (p.loopBeats > 0) {
        len = this.loopLen(p, buf);
        if (p.fit) { s.playbackRate.value = buf.duration / len; } else { s.loopEnd = Math.min(buf.duration, len); len = s.loopEnd; }
      }
      s.start(when); this.act[i] = s; this.info[i] = { t0: when, len };
      this.onChange?.();
    } else {
      const s = ac.createBufferSource(); s.buffer = buf; s.connect(this.gain(i)); s.start(when); this.info[i] = { t0: when, len: buf.duration, shot: true };
    }
    this.hit[i] = performance.now(); this.onChange?.();
  }
  // 0..1 position inside the loop, or -1 while waiting for the grid / not playing
  phase(i) { const f = this.info?.[i]; if (!f || !this.eng.ac) return -1; const t = this.eng.ac.currentTime - f.t0; if (t < 0) return -1; if (f.shot) return t < f.len ? t / f.len : -1; return this.act[i] ? (t % f.len) / f.len : -1; }
  waiting(i) { const f = this.info?.[i]; return !!f && this.eng.ac.currentTime < f.t0; }
  stopPad(i, when) { const s = this.act[i]; if (!s) return; try { s.stop(when); } catch {} this.act[i] = null; this.onChange?.(); }
  setVol(i, v) { if (this.gains[i]) this.gains[i].gain.setTargetAtTime(v, this.eng.ac.currentTime, 0.02); }
  panic() {
    this.act.forEach((s, i) => { if (s) try { s.stop(); } catch {} this.act[i] = null; });
    this.gains.forEach(g => g?.disconnect()); this.gains = []; this.onChange?.();
  }
}
