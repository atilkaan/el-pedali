// The touch surface without its screen: finger position → zones → curve and range → targets (violin, pedals, MIDI). No DOM and no sound here.
// kind: cc = continuous value, pb = pitch (middle is 0), at = aftertouch, key = on while the finger is there (a key switch in SWAM)
export const TARGETS = {
  none: { n: 'Boş' },
  expr: { n: 'Nüans', kind: 'cc', cc: 11 }, bend: { n: 'Perde kaydırma', kind: 'pb' }, vib: { n: 'Vibrato', kind: 'cc', cc: 1 }, press: { n: 'Yay basıncı', kind: 'cc', cc: 20 },
  pos: { n: 'Yay konumu', kind: 'cc', cc: 21 }, bright: { n: 'Parlaklık', kind: 'cc', cc: 74 }, room: { n: 'Salon (reverb)', kind: 'cc', cc: 91 },
  harm: { n: 'Flajöle', kind: 'key', key: 6, vel: 40 }, legno: { n: 'Col legno', kind: 'key', key: 0, vel: 120, back: 10 }, pizz: { n: 'Pizzicato', kind: 'key', key: 0, vel: 64, back: 10 }, trem: { n: 'Tremolo', kind: 'key', key: 8, vel: 40 },
};
export const MOVES = ['none', 'expr', 'bend', 'vib', 'press', 'pos', 'bright', 'room'], SWITCHES = ['none', 'harm', 'legno', 'pizz', 'trem'];
export const CURVES = { lin: 'Düz', soft: 'Yumuşak S', hard: 'Sert S', log: 'Hızlı başlar', exp: 'Yavaş başlar', gate: 'Aç / kapa' };
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const isFx = t => t.startsWith('fx:'), fxOf = t => { const [, type, param] = t.split(':'); return { type, param }; };

// v and k are 0..1; k = strength of the curve (for "gate": the threshold)
export function curve(c, k, v) {
  v = clamp(v);
  if (c === 'gate') return v >= k ? 1 : 0;
  if (c === 'log') return Math.pow(v, 1 / (1 + 3 * k));
  if (c === 'exp') return Math.pow(v, 1 + 3 * k);
  if (c === 'soft' || c === 'hard') { const g = c === 'soft' ? 1 + 1.2 * k : 1.8 + 3 * k, a = Math.pow(v, g), b = Math.pow(1 - v, g); return a / (a + b); }
  return v;
}

// d target, c curve, k strength, lo/hi range, ret what happens when the finger leaves, sp seconds to get there, rel the point touched first counts as the middle
const axis = (d = 'none', o = {}) => ({ d, c: 'lin', k: 0.5, lo: 0, hi: 1, ret: 'stay', sp: 0.12, rel: false, ...o });
const zone = (o = {}) => ({ on: false, x: 0, y: 0, w: 1, h: 1, T: 'none', X: axis(), Y: axis(), Z: axis('none', { ret: 'min' }), ...o });
const pitch = o => axis('bend', { ret: 'mid', rel: true, c: 'soft', k: 0.2, sp: 0.06, ...o });
// y runs from the bottom (0) to the top (1)
export const LAYOUTS = {
  reel: { n: 'Perde + nüans', d: 'Sağa sola perde, yukarı aşağı ses yüksekliği. Üst şerit flajöle, ikinci parmak col legno.', z: [zone({ on: true, X: pitch(), Y: axis('expr') }), zone(), zone(), zone({ on: true, y: 0.8, h: 0.2, T: 'harm' })], P: { d: 'legno', by: 'second' } },
  easy: { n: 'Nüans + vibrato', d: 'Yukarı aşağı ses yüksekliği, sağa doğru vibrato artar. Perde hiç oynamaz.', z: [zone({ on: true, X: axis('vib', { c: 'exp', k: 0.3 }), Y: axis('expr') }), zone(), zone(), zone()], P: { d: 'trem', by: 'second' } },
  taksim: { n: 'Taksim', d: 'Dar perde aralığı. Sol şerit pizzicato, sağ şerit tremolo, üst şerit flajöle.', z: [zone({ on: true, X: pitch({ k: 0 }), Y: axis('expr', { c: 'exp', k: 0.25, lo: 0.05 }) }), zone({ on: true, w: 0.14, h: 0.8, T: 'pizz' }), zone({ on: true, x: 0.86, w: 0.14, h: 0.8, T: 'trem' }), zone({ on: true, y: 0.8, h: 0.2, T: 'harm' })], P: { d: 'legno', by: 'second' } },
  tone: { n: 'Tını', d: 'Sağa sola yay konumu (camsı, yumuşak), yukarı aşağı ses yüksekliği.', z: [zone({ on: true, X: axis('pos'), Y: axis('expr') }), zone(), zone(), zone()], P: { d: 'pizz', by: 'second' } },
  wah: { n: 'Wah + delay', d: 'Sağa sola wah, yukarı aşağı delay. Parmağın kalkınca delay kapanır.', fx: 1, z: [zone({ on: true, X: axis('fx:wah:pos'), Y: axis('fx:delay:mix', { ret: 'min', sp: 0.25, c: 'exp', k: 0.2, hi: 0.8 }) }), zone(), zone(), zone()], P: { d: 'none', by: 'second' } },
  vol: { n: 'Volume', d: 'Yukarı aşağı gitarın sesi. Parmağın kalkınca olduğu yerde kalır.', fx: 1, z: [zone({ on: true, Y: axis('fx:volume:vol') }), zone(), zone(), zone()], P: { d: 'none', by: 'second' } },
  mix: { n: 'Keman + wah', d: 'Sol yarı kemanın sesi ve perdesi, sağ yarı gitarın wah pedalı.', fx: 1, z: [zone({ on: true, w: 0.5, X: pitch(), Y: axis('expr') }), zone({ on: true, x: 0.5, w: 0.5, Y: axis('fx:wah:pos') }), zone(), zone()], P: { d: 'none', by: 'second' } },
};
export const copy = o => JSON.parse(JSON.stringify(o));
export const layout = k => ({ k, z: copy(LAYOUTS[k].z), P: { ...LAYOUTS[k].P } });
const AX = ['X', 'Y', 'Z'], fine = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
// a saved layout that is broken or from another version is replaced as a whole
export const sound = l => !!l && Array.isArray(l.z) && l.z.length === 4 && !!l.P && SWITCHES.includes(l.P.d) && l.z.every(z => z && 'xywh'.split('').every(k => fine(z[k], 0, 1)) && SWITCHES.includes(z.T) && AX.every(a => z[a] && typeof z[a].d === 'string' && (MOVES.includes(z[a].d) || isFx(z[a].d)) && CURVES[z[a].c] && fine(z[a].k, 0, 1) && fine(z[a].lo, 0, 1) && fine(z[a].hi, 0, 1) && fine(z[a].sp, 0, 5)));

export class Surface {
  constructor(l) { this.f = new Map(); this.v = { expr: 0.55, bend: 0.5 }; this.sw = {}; this.held = {}; this.key = false; this.set(l); }
  set(l) { this.l = l; this.f.forEach(f => { f.at = {}; }); this.away = {}; }
  // area: how much of the finger lies on the glass, 0..1, or null where the device does not tell
  put(id, x, y, area = null) { let f = this.f.get(id); if (!f) this.f.set(id, f = { at: {}, i: this.n = (this.n || 0) + 1 }); f.x = clamp(x); f.y = clamp(y); f.z = area; return f; }
  lift(id) { this.f.delete(id); }
  clear() { this.f.clear(); }
  inside(z, f) { return f.x >= z.x && f.x <= z.x + z.w && f.y >= z.y && f.y <= z.y + z.h; }
  value(a, raw) {
    if (a.d !== 'bend') return a.lo + (a.hi - a.lo) * curve(a.c, a.k, raw);
    const c = (raw - 0.5) * 2, dead = 0.03, m = Math.max(0, (Math.abs(c) - dead) / (1 - dead)); return 0.5 + Math.sign(c) * curve(a.c, a.k, m) / 2 * a.hi;
  }
  step(dt, skip) { // skip: a target the caller plays itself (one finger plays the notes: no pitch from the zones)
    const fs = [...this.f.values()].sort((a, b) => a.i - b.i), sw = {}, used = {}, back = {};
    this.l.z.forEach((z, n) => {
      if (!z.on) return; const f = fs.find(q => this.inside(z, q)); fs.forEach(q => { if (!this.inside(z, q)) delete q.at[n]; });
      if (f) { f.at[n] ||= [f.x, f.y]; if (z.T !== 'none') sw[z.T] = true; }
      for (const e of AX) {
        const a = z[e]; if (a.d === 'none' || a.d === skip) continue; const id = n + e;
        if (f && !(e === 'Z' && f.z == null)) {
          const i = e === 'X' ? 0 : 1, len = e === 'X' ? z.w : z.h, p = e === 'X' ? f.x : f.y, raw = e === 'Z' ? f.z : a.rel ? 0.5 + (p - f.at[n][i]) / (len * 0.7) : (p - (e === 'X' ? z.x : z.y)) / len;
          used[a.d] = this.value(a, clamp(raw)); this.away[id] = true;
        } else if (this.away[id] && a.ret !== 'stay') back[a.d] = [a.ret === 'mid' ? 0.5 : a.ret === 'max' ? a.hi : a.lo, a.sp, id];
      }
    });
    Object.assign(this.v, used); this.used = used;
    for (const [d, [goal, sp, id]] of Object.entries(back)) if (!(d in used)) { const c = this.v[d] ?? goal, y = goal + (c - goal) * Math.exp(-dt / Math.max(0.005, sp)); this.v[d] = Math.abs(y - goal) < 0.002 ? goal : y; if (this.v[d] === goal) this.away[id] = false; }
    const P = this.l.P; this.pressed = this.key || (P.by === 'second' ? fs.length > 1 : P.by === 'area' ? fs.some(f => f.z > 0.6) : false); if (this.pressed && P.d !== 'none') sw[P.d] = true;
    this.sw = sw; return this;
  }
  // values nothing drives any more go back to the sound settings
  tidy() { const k = new Set(this.l.z.filter(z => z.on).flatMap(z => AX.map(a => z[a].d))); for (const d of Object.keys(this.v)) if (!k.has(d)) { if (d === 'bend') this.v.bend = 0.5; else if (d !== 'expr') delete this.v[d]; } }
  targets() { return [...new Set(this.l.z.filter(z => z.on).flatMap(z => AX.map(a => z[a].d)).filter(d => d !== 'none'))]; }
}

// Turns changed values into MIDI bytes. o: { ch 1..16, oct: octave of the key switches }
export class MidiOut {
  constructor() { this.last = {}; }
  bytes(v, sw, o) {
    const out = [], c = o.ch - 1, put = (k, val, ...b) => { if (this.last[k] !== val) { this.last[k] = val; out.push(...b); } };
    for (const [d, x] of Object.entries(v)) { const t = TARGETS[d]; if (t?.kind === 'pb') { const n = Math.min(16383, Math.round(x * 16384)); put(d, n, [0xE0 | c, n & 127, n >> 7]); } else if (t?.kind === 'cc') { const n = Math.round(clamp(x) * 127); put(d, n, [0xB0 | c, t.cc, n]); } }
    for (const d of SWITCHES) {
      const t = TARGETS[d], on = !!sw[d]; if (d === 'none' || (this.last['s' + d] === undefined && !on)) continue; const n = 12 * (o.oct + 1) + t.key;
      // the Play Mode key (C) latches: letting go sends a quiet C, which means "bow" again
      put('s' + d, on, ...(on ? [[0x90 | c, n, t.vel], ...(t.back ? [[0x80 | c, n, 0]] : [])] : t.back ? [[0x90 | c, n, t.back], [0x80 | c, n, 0]] : [[0x80 | c, n, 0]]));
    }
    return out;
  }
}
// One message of a keyboard: { on, vel } | { off } | { cc, v } | { bend: -1..1 } | { stop } | null
export function readMidi([s, a, b = 0]) {
  const t = s & 0xF0; if (s >= 0xF0) return null;
  if (t === 0x90 && b) return { on: a, vel: b / 127 }; if (t === 0x80 || t === 0x90) return { off: a };
  if (t === 0xE0) { const n = (b << 7 | a) - 8192; return { bend: n < 0 ? n / 8192 : n / 8191 }; }
  if (t === 0xB0) return a === 120 || a === 123 ? { stop: true } : { cc: a, v: b / 127 }; return null;
}

// Four string players for one chord: cello on the bass note, viola and two violins above it, each going to the nearest free chord note.
export const DESK = [2, 1, 0, 0]; // cello, viola, violin, violin
const RANGE = [[38, 49], [53, 66], [59, 73], [65, 80]], mod = (a, n) => ((a % n) + n) % n;
export function voices(ch, last = null) {
  const iv = ch.iv, tones = (iv.length === 2 ? [iv[1], 0, iv[1]] : iv.length === 3 ? [iv[1], iv[2], 0] : iv.length === 4 ? iv.slice(1) : [iv[1], iv[3], iv[4]]).map(i => mod(ch.root + i, 12)), out = [];
  const near = (pc, [lo, hi], to) => { let best = null; for (let n = lo + mod(pc - lo, 12); n <= hi; n += 12) if (best == null || Math.abs(n - to) < Math.abs(best - to)) best = n; return best ?? lo + mod(pc - lo, 12); };
  const goal = last || [43, 57, 64, 72]; out[0] = near(ch.bass ?? ch.root, RANGE[0], goal[0]); let best = null;
  for (const [a, b, c] of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const v = [near(tones[a], RANGE[1], goal[1]), near(tones[b], RANGE[2], goal[2]), near(tones[c], RANGE[3], goal[3])]; let cost = v.reduce((s, n, i) => s + Math.abs(n - goal[i + 1]), 0); if (v[0] >= v[1]) cost += 9 + v[0] - v[1]; if (v[1] >= v[2]) cost += 9 + v[1] - v[2];
    if (!best || cost < best.cost) best = { cost, v };
  }
  return [out[0], ...best.v];
}
