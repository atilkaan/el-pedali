// Web MIDI: sending to a pedalboard or a DAW, and playing from a MIDI keyboard (Chrome/Edge on a computer, Chrome on Android; Safari has no MIDI).
export class Midi {
  constructor() { this.access = null; this.out = null; this.last = {}; this.onChange = null; this.onIn = null; this.onPorts = null; this.send = false; }
  get supported() { return !!navigator.requestMIDIAccess; }
  // the permission is asked once for both ways; an output is only taken by open(), so a keyboard that is plugged in for playing is never sent anything
  async ask() { return this.asked ??= navigator.requestMIDIAccess().then(a => { this.access = a; a.onstatechange = () => { if (this.send) this.pick(this.out?.id); this.hook(); this.onChange?.(); this.onPorts?.(); }; }, e => { this.asked = null; throw e; }); }
  async open(preferId) { await this.ask(); this.send = true; this.pick(preferId); }
  async listen(fn) { this.onIn = fn; await this.ask(); this.hook(); }
  inputs() { return this.access ? [...this.access.inputs.values()].filter(i => i.state !== 'disconnected') : []; }
  hook() { if (this.onIn) for (const i of this.inputs()) i.onmidimessage = e => this.onIn(e.data); }
  outputs() { return this.access ? [...this.access.outputs.values()] : []; }
  pick(id) { const o = this.outputs(); this.out = o.find(x => x.id === id) || o[0] || null; this.last = {}; return this.out; }
  cc(ch, cc, v) {
    if (!this.out) return; const key = ch * 128 + cc; v = Math.max(0, Math.min(127, Math.round(v)));
    if (this.last[key] === v) return; this.last[key] = v;
    try { this.out.send([0xB0 | (ch - 1), cc, v]); } catch {}
  }
  raw(b) { try { this.out?.send(b); } catch {} }
  pc(ch, n) { try { this.out?.send([0xC0 | (ch - 1), n]); } catch {} }
}
