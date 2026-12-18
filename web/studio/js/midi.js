// Web MIDI output (Chrome/Edge desktop and Chrome on Android).
export class Midi {
  constructor() { this.access = null; this.out = null; this.last = {}; this.onChange = null; }
  get supported() { return !!navigator.requestMIDIAccess; }
  async open(preferId) {
    this.access = await navigator.requestMIDIAccess();
    this.access.onstatechange = () => { this.pick(this.out?.id); this.onChange?.(); };
    this.pick(preferId);
  }
  outputs() { return this.access ? [...this.access.outputs.values()] : []; }
  pick(id) { const o = this.outputs(); this.out = o.find(x => x.id === id) || o[0] || null; this.last = {}; return this.out; }
  cc(ch, cc, v) {
    if (!this.out) return; const key = ch * 128 + cc; v = Math.max(0, Math.min(127, Math.round(v)));
    if (this.last[key] === v) return; this.last[key] = v;
    try { this.out.send([0xB0 | (ch - 1), cc, v]); } catch {}
  }
  pc(ch, n) { try { this.out?.send([0xC0 | (ch - 1), n]); } catch {} }
}
