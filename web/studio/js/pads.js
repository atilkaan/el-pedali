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
  async trigger(i) {
    const p = this.getPads()[i], ac = this.eng.ac; if (!p?.fileId || !ac) return;
    const buf = await loadBuffer(ac, p.fileId);
    const grid = p.quant && p.quant !== 'off' ? this.player.nextGrid(p.quant) : null;
    const when = grid ?? ac.currentTime + 0.005;
    if (p.mode === 'loop') {
      if (this.act[i]) { this.stopPad(i, when); return; }
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(this.gain(i)); s.start(when);
      this.act[i] = s; this.onChange?.();
    } else {
      const s = ac.createBufferSource(); s.buffer = buf; s.connect(this.gain(i)); s.start(when);
    }
    this.hit[i] = performance.now(); this.onChange?.();
  }
  stopPad(i, when) { const s = this.act[i]; if (!s) return; try { s.stop(when); } catch {} this.act[i] = null; this.onChange?.(); }
  setVol(i, v) { if (this.gains[i]) this.gains[i].gain.setTargetAtTime(v, this.eng.ac.currentTime, 0.02); }
  panic() {
    this.act.forEach((s, i) => { if (s) try { s.stop(); } catch {} this.act[i] = null; });
    this.gains.forEach(g => g?.disconnect()); this.gains = []; this.onChange?.();
  }
}
