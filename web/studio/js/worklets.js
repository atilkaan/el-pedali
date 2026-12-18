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

// Looper: record, play, overdub, undo (one layer), clear.
class Looper extends AudioWorkletProcessor {
  constructor() {
    super();
    this.max = Math.floor(sampleRate * 90); this.buf = new Float32Array(this.max);
    this.undo = null; this.len = 0; this.pos = 0; this.state = 'empty'; this.tick = 0;
    this.port.onmessage = e => this.cmd(e.data);
  }
  cmd(m) {
    if (m.cmd === 'rec') { this.buf.fill(0); this.len = 0; this.pos = 0; this.state = 'rec'; this.undo = null; }
    else if (m.cmd === 'endRec') {
      if (this.state !== 'rec') return;
      let L = this.pos;
      if (m.len) L = Math.max(1, Math.min(this.max, Math.round(m.len)));
      this.len = L; this.pos = 0; this.state = 'play';
    }
    else if (m.cmd === 'dub') { if (this.len) { this.undo = this.buf.slice(0, this.len); this.state = 'dub'; } }
    else if (m.cmd === 'play') { if (this.len) this.state = 'play'; }
    else if (m.cmd === 'stop') { if (this.len) { this.state = 'stopped'; this.pos = 0; } }
    else if (m.cmd === 'undo') { if (this.undo) { this.buf.set(this.undo); this.undo = null; if (this.state === 'dub') this.state = 'play'; } }
    else if (m.cmd === 'clear') { this.buf.fill(0); this.len = 0; this.pos = 0; this.state = 'empty'; this.undo = null; }
    this.report();
  }
  report() { this.port.postMessage({ state: this.state, pos: this.pos, len: this.len, sr: sampleRate, canUndo: !!this.undo }); }
  process(inputs, outputs) {
    const inp = inputs[0][0], out = outputs[0][0];
    if (!out) return true;
    for (let n = 0; n < out.length; n++) {
      const x = inp ? inp[n] : 0;
      if (this.state === 'rec') {
        if (this.pos < this.max) this.buf[this.pos++] = x;
        else { this.len = this.pos; this.pos = 0; this.state = 'play'; }
        out[n] = 0;
      } else if (this.state === 'play' || this.state === 'dub') {
        out[n] = this.buf[this.pos];
        if (this.state === 'dub') this.buf[this.pos] = Math.max(-1.5, Math.min(1.5, this.buf[this.pos] + x));
        this.pos = (this.pos + 1) % this.len;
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
