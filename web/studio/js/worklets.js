// AudioWorklet processors, loaded from a Blob URL so the app stays plain static files.

const CODE = String.raw`
// Delay-line pitch shifter: two read taps sweep through a short window and crossfade.
class PitchShifter extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'semitones', defaultValue: 0, minValue: -24, maxValue: 24, automationRate: 'k-rate' }]; }
  constructor() {
    super();
    this.W = 2048; this.size = 8192; this.buf = new Float32Array(this.size);
    this.w = 0; this.d = 0;
  }
  read(delay) {
    let p = this.w - delay; while (p < 0) p += this.size;
    const i = Math.floor(p), f = p - i, a = this.buf[i % this.size], b = this.buf[(i + 1) % this.size];
    return a + (b - a) * f;
  }
  process(inputs, outputs, params) {
    const inp = inputs[0][0], out = outputs[0][0];
    if (!out) return true;
    const r = Math.pow(2, params.semitones[0] / 12), W = this.W, step = 1 - r;
    for (let n = 0; n < out.length; n++) {
      this.buf[this.w] = inp ? inp[n] : 0;
      this.d += step; if (this.d >= W) this.d -= W; if (this.d < 0) this.d += W;
      const d1 = this.d, d2 = (this.d + W / 2) % W;
      const g1 = Math.sin(Math.PI * d1 / W), g2 = Math.sin(Math.PI * d2 / W);
      out[n] = this.read(d1 + 2) * g1 * g1 + this.read(d2 + 2) * g2 * g2;
      this.w = (this.w + 1) % this.size;
    }
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out);
    return true;
  }
}
registerProcessor('pitch-shifter', PitchShifter);

// Looper with layers: the first take sets the loop length; every overdub is its own layer
// (own volume / mute / delete). Up to 8 layers.
class Looper extends AudioWorkletProcessor {
  constructor() {
    super();
    this.max = Math.floor(sampleRate * 90); this.maxLayers = 8;
    this.layers = []; this.cur = null; this.peak = 0; this.len = 0; this.pos = 0; this.state = 'empty'; this.tick = 0;
    this.port.onmessage = e => this.cmd(e.data);
  }
  finishDub() { if (this.cur && this.peak > 1e-4) this.layers.push({ buf: this.cur, vol: 1, mute: false }); this.cur = null; }
  reset() { this.layers = []; this.cur = null; this.len = 0; this.pos = 0; this.state = 'empty'; }
  cmd(m) {
    const c = m.cmd;
    if (c === 'rec') { this.reset(); this.cur = new Float32Array(this.max); this.peak = 0; this.state = 'rec'; }
    else if (c === 'endRec') {
      if (this.state !== 'rec') return;
      let L = this.pos; if (m.len) L = Math.max(1, Math.min(this.max, Math.round(m.len)));
      this.layers = [{ buf: this.cur.slice(0, L), vol: 1, mute: false }]; this.cur = null; this.len = L; this.pos = 0; this.state = 'play';
    }
    else if (c === 'dub') { if (this.len && this.state === 'play' && this.layers.length < this.maxLayers) { this.cur = new Float32Array(this.len); this.peak = 0; this.state = 'dub'; } }
    else if (c === 'play') { if (this.state === 'dub') { this.finishDub(); this.state = 'play'; } else if (this.len) this.state = 'play'; }
    else if (c === 'stop') { if (this.state === 'dub') this.finishDub(); if (this.len) { this.state = 'stopped'; this.pos = 0; } }
    else if (c === 'undo') {
      if (this.state === 'dub') { this.cur = null; this.state = 'play'; }
      else if (this.layers.length) { this.layers.pop(); if (!this.layers.length) this.reset(); }
    }
    else if (c === 'del') { if (this.layers[m.i]) { this.layers.splice(m.i, 1); if (!this.layers.length && this.state !== 'dub') this.reset(); } }
    else if (c === 'mute') { const l = this.layers[m.i]; if (l) l.mute = !l.mute; }
    else if (c === 'vol') { const l = this.layers[m.i]; if (l) l.vol = Math.max(0, Math.min(1.5, m.v)); }
    else if (c === 'clear') this.reset();
    this.report();
  }
  report() { this.port.postMessage({ state: this.state, pos: this.pos, len: this.len, sr: sampleRate, canUndo: this.layers.length > 0 || this.state === 'dub', layers: this.layers.map(l => ({ vol: l.vol, mute: l.mute })) }); }
  process(inputs, outputs) {
    const inp = inputs[0][0], out = outputs[0][0];
    if (!out) return true;
    for (let n = 0; n < out.length; n++) {
      const x = inp ? inp[n] : 0;
      if (this.state === 'rec') {
        if (this.pos < this.max) { this.cur[this.pos++] = x; }
        else { this.layers = [{ buf: this.cur.slice(0, this.pos), vol: 1, mute: false }]; this.cur = null; this.len = this.pos; this.pos = 0; this.state = 'play'; }
        out[n] = 0;
      } else if (this.state === 'play' || this.state === 'dub') {
        let y = 0; const p = this.pos;
        for (const l of this.layers) if (!l.mute) y += l.buf[p] * l.vol;
        if (this.state === 'dub') { y += this.cur[p]; const v = this.cur[p] + x; this.cur[p] = v > 1.5 ? 1.5 : v < -1.5 ? -1.5 : v; const ax = x < 0 ? -x : x; if (ax > this.peak) this.peak = ax; }
        out[n] = y; this.pos = (p + 1) % this.len;
      } else out[n] = 0;
    }
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out);
    if (++this.tick % 12 === 0) this.report();
    return true;
  }
}
registerProcessor('looper', Looper);
`;

let url = null;
export async function loadWorklets(ac) {
  url ??= URL.createObjectURL(new Blob([CODE], { type: 'application/javascript' }));
  await ac.audioWorklet.addModule(url);
}
