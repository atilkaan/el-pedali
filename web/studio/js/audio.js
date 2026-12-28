import { bank } from './bank.js';
// Audio engine: input → pedal chain → (monitor, looper) → master → speakers + recorder.
import { PEDALS } from './pedals.js';
import { loadWorklets } from './worklets.js';
import { Drums } from './drums.js';

export class Engine {
  constructor() { this.ac = null; this.muted = false; this.slots = []; this.bpm = 100; this.src = null; this.onLoop = null; }

  async start(latencyHint = 'interactive') {
    const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint });
    const sb = ac.createBufferSource(); sb.buffer = ac.createBuffer(1, 1, 22050); sb.connect(ac.destination); sb.start(); // unlock on mobile
    await ac.resume();
    await loadWorklets(ac);
    this.inGain = ac.createGain();
    this.tunerTap = ac.createAnalyser(); this.tunerTap.fftSize = 4096; this.inGain.connect(this.tunerTap);
    this.chainIn = ac.createGain(); this.inGain.connect(this.chainIn);
    this.fxOut = ac.createGain();
    this.monitor = ac.createGain();
    this.master = ac.createGain();
    this.limiter = ac.createDynamicsCompressor(); this.limiter.threshold.value = -3; this.limiter.ratio.value = 12; this.limiter.attack.value = 0.003; this.limiter.release.value = 0.1;
    this.fxOut.connect(this.monitor).connect(this.master);
    this.muteNode = ac.createGain(); this.muteNode.gain.value = this.muted ? 0 : 1;
    this.master.connect(this.limiter).connect(this.muteNode).connect(ac.destination);
    this.recDest = ac.createMediaStreamDestination(); // what goes into a video: the mix, the instrument when it is kept off the speaker, songs played outside this engine (recTap)
    this.recMix = ac.createDynamicsCompressor(); for (const k of ['threshold', 'ratio', 'attack', 'release']) this.recMix[k].value = this.limiter[k].value; this.recMix.connect(this.recDest); this.limiter.connect(this.recMix);
    this.recFx = ac.createGain(); this.recFx.gain.value = 0; this.fxOut.connect(this.recFx).connect(this.recMix); this.recAn = ac.createAnalyser(); this.recAn.fftSize = 1024; this.recMix.connect(this.recAn);
    this.looper = new AudioWorkletNode(ac, 'looper', { numberOfOutputs: 1, outputChannelCount: [1] });
    this.loopGain = ac.createGain(); this.fxOut.connect(this.looper); this.looper.connect(this.loopGain).connect(this.master);
    this.looper.port.onmessage = e => { this.loopState = e.data; this.onLoop?.(e.data); };
    this.drums = new Drums(ac, this.master); bank.attach(ac, this.drums);
    this.drums.bpm = this.bpm;
    this.chainIn.connect(this.fxOut);
  }

  // Global speaker mute (recorder tap stays before it). Works before start() too.
  setMute(m) { this.muted = !!m; if (this.muteNode) this.muteNode.gain.setTargetAtTime(this.muted ? 0 : 1, this.ac.currentTime, 0.008); }

  setMonitor(on) { if (!this.monitor) return; this.monitor.gain.value = on ? 1 : 0; this.recFx.gain.value = on ? 0 : 1; }
  recTap(stream) { const n = this.ac.createMediaStreamSource(stream); n.connect(this.recMix); return () => n.disconnect(); }
  recLevel() { if (!this.recAn) return 0; const b = this.recBuf ||= new Float32Array(1024); this.recAn.getFloatTimeDomainData(b); let s = 0; for (const x of b) s += x * x; return Math.sqrt(s / b.length); }

  latencyMs() {
    if (!this.ac) return null;
    const inLat = this.src?.stream?.getAudioTracks()[0]?.getSettings?.().latency || 0;
    return Math.round(((this.ac.baseLatency || 0) + (this.ac.outputLatency || 0) + inLat) * 1000);
  }

  async setSource(kind, deviceId) {
    if (!this.ac) return;
    if (this.src) { this.src.stop?.(); this.src.node.disconnect(); this.src.stream?.getTracks().forEach(t => t.stop()); this.src = null; }
    if (kind === 'test') this.src = testGuitar(this.ac);
    else if (kind === 'mic') {
      const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, latency: 0 };
      if (deviceId) audio.deviceId = { exact: deviceId };
      const stream = await navigator.mediaDevices.getUserMedia({ audio });
      this.src = { node: this.ac.createMediaStreamSource(stream), stream };
    }
    this.src?.node.connect(this.inGain);
  }

  // chain: [{id, type, on, params:{}}]
  build(chain) {
    const ac = this.ac; if (!ac) return;
    const keep = new Map(this.slots.map(s => [s.id, s]));
    this.chainIn.disconnect(); this.slots.forEach(s => s.out.disconnect());
    this.slots = chain.map(c => {
      let s = keep.get(c.id);
      if (!s || s.type !== c.type) s = this.makeSlot(c);
      keep.delete(c.id);
      return s;
    });
    keep.forEach(s => { clearTimeout(s.rest); s.in.disconnect(); s.out.disconnect(); });
    let prev = this.chainIn;
    for (const s of this.slots) { prev.connect(s.in); prev = s.out; }
    prev.connect(this.fxOut);
    chain.forEach((c, i) => { this.setOn(i, c.on); for (const [k, v] of Object.entries(c.params)) this.slots[i].fx.set(k, v); });
  }
  makeSlot(c) {
    const ac = this.ac, def = PEDALS[c.type], fx = def.make(ac, this);
    const inp = ac.createGain(), out = ac.createGain(), dry = ac.createGain(), wet = ac.createGain();
    inp.connect(dry).connect(out); fx.o.connect(wet).connect(out);
    for (const [k, p] of Object.entries(def.params)) fx.set(k, c.params[k] ?? p.def);
    return { id: c.id, type: c.type, in: inp, out, dry, wet, fx, fed: false };
  }
  setOn(i, on) {
    const s = this.slots[i]; if (!s) return; const t = this.ac.currentTime;
    // a pedal that is off gets no sound to work on: a reverb alone costs the device as much as five other pedals
    clearTimeout(s.rest); if (on && !s.fed) { s.in.connect(s.fx.i); s.fed = true; } else if (!on && s.fed) s.rest = setTimeout(() => { s.in.disconnect(s.fx.i); s.fed = false; }, 300);
    s.wet.gain.setTargetAtTime(on ? 1 : 0, t, 0.01); s.dry.gain.setTargetAtTime(on ? 0 : 1, t, 0.01);
  }
  setParam(i, k, v) { this.slots[i]?.fx.set(k, v); }
  setTempo(bpm) { this.bpm = bpm; if (this.drums) this.drums.bpm = bpm; this.slots.forEach(s => s.fx.tempo?.()); }

  // looper
  loop(cmd, extra = {}) { this.looper?.port.postMessage({ cmd, ...extra }); }
  loopStep() {
    const st = this.loopState?.state || 'empty';
    if (st === 'empty' || st === 'stopped' && !this.loopState.len) this.loopRec();
    else if (st === 'rec') this.loopEnd();
    else if (st === 'play') this.loop('dub');
    else if (st === 'dub') this.loop('play');
    else if (st === 'stopped') this.loop('play');
  }
  loopRec() { this.recStart = this.ac.currentTime; this.loop('rec'); }
  loopEnd() {
    let len;
    if (this.drums?.running) {
      const sec = this.ac.currentTime - this.recStart, beat = 60 / this.bpm;
      len = Math.max(1, Math.round(sec / beat)) * beat * this.ac.sampleRate;
    }
    this.loop('endRec', { len });
  }
}

function testGuitar(ac) {
  const out = ac.createGain();
  const chords = [[82.4, 123.5, 164.8, 196, 246.9, 329.6], [130.8, 164.8, 196, 261.6, 329.6], [98, 123.5, 146.8, 196, 246.9, 392], [146.8, 220, 293.7, 370]];
  let step = 0, stop = false;
  const pluck = (f, t) => {
    const len = Math.floor(ac.sampleRate * 1.6), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0);
    const N = Math.round(ac.sampleRate / f), ring = new Float32Array(N).map(() => Math.random() * 2 - 1);
    for (let i = 0, p = 0; i < len; i++, p = (p + 1) % N) { const n = (p + 1) % N; ch[i] = ring[p]; ring[p] = 0.996 * 0.5 * (ring[p] + ring[n]); }
    const s = ac.createBufferSource(); s.buffer = buf; const g = ac.createGain(); g.gain.value = 0.22; s.connect(g).connect(out); s.start(t);
  };
  const sched = () => { if (stop) return; const t = ac.currentTime + 0.05, c = chords[step++ % 4]; c.forEach((f, i) => pluck(f, t + i * 0.018)); c.slice().reverse().forEach((f, i) => pluck(f, t + 0.9 + i * 0.012)); setTimeout(sched, 1800); };
  sched();
  return { node: out, stop: () => { stop = true; } };
}
