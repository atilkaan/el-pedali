// The violin as one Web Audio node: engine (js/keman-dsp.js) → body and room → out.
import { TABLE, PIZZ } from './keman-tablo.js';
import { impulse } from './pedals.js';

// Wooden body and small room: a direct sound plus a short, dense, decaying tail, different left and right. With vibrato every harmonic sweeps
// across its fine peaks, which gives the shimmer of a real violin; the broad tone colour is already in the measured table, so the tail is flat.
export function bodyIR(sr, tail = 0.5, seed = 7) {
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1, n = Math.floor(sr * 0.3), out = [];
  for (let c = 0; c < 2; c++) {
    const x = new Float32Array(n); let e = 0;
    for (const [hz, t60] of [[250, 0.34], [500, 0.3], [1000, 0.24], [2000, 0.18], [4000, 0.13], [8000, 0.09], [14000, 0.06]]) { // noise in octave bands, the high ones die sooner
      const w = 2 * Math.PI * Math.min(hz, sr * 0.44) / sr, al = Math.sin(w) / 2.8, a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      const g = 1 / Math.sqrt(hz) * Math.sqrt(0.24 / t60) * 30; for (let i = 0; i < n; i++) { const v = rnd(), y = b0 * (v - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; const t = i / sr; x[i] += y * g * Math.exp(-6.9 * t / t60) * Math.min(1, t / 0.0012); }
    }
    for (const v of x) e += v * v; const k = Math.sqrt(tail / e), d = Math.sqrt(1 - tail); for (let i = 0; i < n; i++) x[i] *= k; x[Math.floor(sr * 0.0003 * (c + 1))] += d; out.push(x);
  }
  return out;
}

const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
// The plucked notes sit in one file with silence between them. MP3 decoders add a different delay each, so every note is found by its attack.
export function cutNotes(pcm, sr, list = PIZZ) {
  return list.map(([m, loud, start, len, gain]) => {
    const a = Math.max(0, Math.floor((start - 0.06) * sr)), b = Math.min(pcm.length, Math.floor((start + 0.25) * sr)); let top = 0; for (let i = a; i < b; i++) top = Math.max(top, Math.abs(pcm[i]));
    let i = a; while (i < b && Math.abs(pcm[i]) < top * 0.12) i++; const at = Math.max(1, i - Math.floor(sr * 0.0015)); return { m, loud: !!loud, at, len: Math.min(pcm.length - at - 3, Math.floor(len * sr)), gain };
  });
}

// Two players share one hall and one way out: "solo" (melody) and "quartet" (chords), each with its own loudness and bow.
export class Strings {
  constructor(eng) { this.eng = eng; this.meter = { solo: 0, quartet: 0 }; this.node = {}; this.wait = []; this.viaFx = false; }
  get on() { return !!this.node.solo; }
  ready() { return this.p ??= this.build().catch(e => { this.p = null; throw e; }); }
  async build() {
    const ac = this.eng.ac, sr = ac.sampleRate, table = bytes(TABLE), url = new URL('./keman-dsp.js', import.meta.url).href; let work = true, dsp = null;
    try { await ac.audioWorklet.addModule(url); } catch { work = false; dsp = await import('./keman-dsp.js'); } // no worklet: the same engine on the page itself
    const out = this.out = ac.createGain(), hall = ac.createConvolver(), body = ac.createBuffer(2, Math.floor(sr * 0.3), sr); hall.buffer = impulse(ac, 2.2, 3); this.hall = ac.createGain(); this.hall.gain.value = 0; this.hall.connect(hall).connect(out);
    bodyIR(sr, 0.38).forEach((d, c) => body.copyToChannel(d, c));
    const make = name => {
      let node, send;
      if (work) { node = new AudioWorkletNode(ac, 'keman', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { table } }); node.port.onmessage = e => { this.meter[name] = e.data; }; send = m => node.port.postMessage(m); }
      else { const d = new dsp.Keman(sr, dsp.readTable(table)); node = ac.createScriptProcessor(1024, 0, 1); node.onaudioprocess = e => { d.render(e.outputBuffer.getChannelData(0)); this.meter[name] = d.meter; }; send = m => d.msg(m); }
      const box = ac.createConvolver(); box.normalize = false; box.buffer = body; node.connect(box); box.connect(out); box.connect(this.hall); this.node[name] = { node, send };
    };
    make('solo'); make('quartet'); this.route(this.viaFx); for (const [n, m] of this.wait) this.send(n, m); this.wait = [];
    this.loadPizz(ac).catch(() => {}); // until it is here (or offline without it) pizzicato is played by the string model
  }
  async loadPizz(ac) {
    const r = await fetch(new URL('../ses/keman-pizz.mp3', import.meta.url)); if (!r.ok) return; const buf = await ac.decodeAudioData(await r.arrayBuffer()), pcm = buf.getChannelData(0), notes = cutNotes(pcm, buf.sampleRate);
    for (const n of ['solo', 'quartet']) this.send(n, { bank: { pcm, sr: buf.sampleRate, notes } }); this.pizz = true;
  }
  send(name, m) { const n = this.node[name]; if (n) n.send(m); else this.wait.push([name, m]); }
  route(viaFx) { this.viaFx = viaFx; if (!this.out) return; this.out.disconnect(); this.out.connect(viaFx ? this.eng.chainIn : this.eng.master); }
  room(v) { this.hall?.gain.setTargetAtTime(v * 0.9, this.eng.ac.currentTime, 0.02); }
}
