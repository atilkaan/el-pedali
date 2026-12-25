// Akor eşlikçisi: şarkı sayfasındaki akorları tempoya kilitli çalar (pad / her ölçü / her vuruş).
import { SOUNDS } from './solo.js';
import { bank } from './bank.js';
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// chord → MIDI notes: bass (root or slash bass) around octave 2, chord tones around octave 3
export function voicing(ch, bass = true) {
  // chord tones E3..D#4 (audible on laptop / phone speakers), bass E2..D#3
  const r = 52 + ((ch.root - 4 + 12) % 12), up = ch.iv.map(v => r + v);
  const out = { up, bass: null };
  if (bass) { const b = ch.bass ?? ch.root; out.bass = 40 + ((b - 4 + 12) % 12); }
  return out;
}

// rhythm patterns: one char per 8th note.  D = down strum, U = up strum (top strings), B = bass, 1 = bass note, 2-5 = chord tones, - = rest (previous sound rings)
export const PATS = { folk: 'D-DU-UDU', rock: 'DDDDDDDD', pop: 'D--U-UD-', reggae: '-U-U-U-U', arp: '12343432' };
const STAB = [0, 3, 10, 14];   // jazz: where the short chords fall in two bars (8ths)
const patOf = cfg => cfg.jazz ? 'jazz' : cfg.style === 'custom' ? (cfg.pat || 'D-DU-UDU') : PATS[cfg.style] || null;

export class Comp {
  constructor(ac, dest) {
    this.ac = ac; this.out = ac.createGain(); this.out.gain.value = 0.7; this.out.connect(dest);
    this.cfg = { sound: 'strings', style: 'pad', bass: true }; this.timer = null; this.held = []; this.curKey = null; this.t0 = 0; this.lastBeat = -1;
    this.getChord = () => null; this.getBpm = () => 100; this.onChord = null;
  }
  get running() { return !!this.timer; }
  start(t0) { if (this.timer) return; this.t0 = t0 != null ? Math.max(t0, this.ac.currentTime + 0.02) : this.ac.currentTime + 0.05; this.lastBeat = -1; this.curKey = null; this.timer = setInterval(() => this.tick(), 25); this.tick(); }
  stop() { clearInterval(this.timer); this.timer = null; this.releaseAll(this.ac.currentTime, true); this.curKey = null; }
  tick() {
    const now = this.ac.currentTime, pat = patOf(this.cfg), beat = 60 / this.getBpm() / (pat ? 2 : 1);
    let k = Math.max(this.lastBeat + 1, Math.ceil((now - this.t0) / beat - 1e-6));
    // chord changes that fall between beats (the chord sits at a lyric column): switch exactly there, not on the next beat
    const LA = 0.1, tt = now + LA;
    if (tt >= this.t0 && this.curKey !== null) {
      const x = (tt - this.t0) / beat;
      if (Math.abs(x - Math.round(x)) * beat > 0.08) {
        const ch = this.getChord(LA);
        if (ch && ch.key !== this.curKey) {
          const st = this.cfg.style; this.releaseAll(tt); this.curKey = ch.key;
          this.hold(ch, tt, pat ? beat * 3 : st === 'pad' ? null : st === 'bar' ? beat * (4 - (x % 4)) * 0.96 : beat * (1 - (x % 1)) * 0.92); this.onChord?.(ch);
        }
      }
    }
    let missed = -1, did = false;
    for (; ; k++) { const t = this.t0 + k * beat; if (t > now + 0.2) break; if (t < now - 0.15) { this.lastBeat = k; missed = k; continue; } this.beat(k, Math.max(t, now), beat); this.lastBeat = k; did = true; }
    // the page stalled (camera / tracking work on the main thread): don't drop the chord change, play the latest missed beat late
    if (missed >= 0 && !did) this.beat(missed, now + 0.01, beat, true);
  }
  beat(k, t, beat, late = false) {
    const ch = this.getChord(t - this.ac.currentTime); if (!ch) return; const st = this.cfg.style, key = ch.key, pat = patOf(this.cfg);
    if (pat) { this.pattern(pat, k, t, beat, ch); if (key !== this.curKey) { this.curKey = key; this.onChord?.(ch); } return; }
    if (st === 'pad') { if (key !== this.curKey) { this.releaseAll(t); this.curKey = key; this.hold(ch, t); this.onChord?.(ch); } }
    else if (st === 'bar') { if (late && k % 4 !== 0) { if (key !== this.curKey) { this.releaseAll(t); this.hold(ch, t, beat * (4 - k % 4) * 0.96); this.curKey = key; this.onChord?.(ch); } } else if (k % 4 === 0) { this.releaseAll(t); this.hold(ch, t, beat * 3.85); this.curKey = key; this.onChord?.(ch); } }
    else { this.releaseAll(t); this.hold(ch, t, beat * 0.92); if (key !== this.curKey) { this.curKey = key; this.onChord?.(ch); } }
  }
  // one 8th-note step of a rhythm pattern
  pattern(pat, k, t, u, ch) {
    if (this.cfg.jazz) return this.jazz(k, t, u, ch);
    const tok = pat[k % pat.length]; if (tok === '-') return;
    let gap = 1; for (let j = 1; j <= pat.length; j++) { if (pat[(k + j) % pat.length] !== '-') break; gap++; }
    const v = this.vc(ch.chord), ring = Math.max(0.12, u * gap * 0.95), up = v.up, strum = 0.012;
    const hit = (notes, dur, vel, gain, dir) => { const arr = dir < 0 ? [...notes].reverse() : notes; arr.forEach((m, i) => this.held.push(this.note(m, t + i * strum, dur, vel, gain * (v.g ?? 1)))); };
    if (tok === 'D') { this.releaseAll(t); if (v.bass != null && k % 4 === 0) this.held.push(this.note(v.bass, t, ring, 0.9, 0.5)); hit(up, ring, 0.8, 1, 1); }
    else if (tok === 'd') { this.releaseAll(t); hit(up.slice(-3), ring, 0.6, 1, 1); }
    else if (tok === 'U') { hit(up.slice(-3), Math.min(ring, u * 1.8), 0.55, 0.9, -1); }
    else if (tok === 'B') { this.releaseAll(t); if (v.bass != null) this.held.push(this.note(v.bass, t, ring * 2, 0.9, 0.55)); }
    else if (/[1-5]/.test(tok)) { const n = +tok; const m = n === 1 ? (v.bass ?? up[0]) : up[(n - 2) % up.length]; this.held.push(this.note(m, t, u * 4, 0.7, n === 1 ? 0.6 : 1)); }
  }
  // jazz: a bass that walks in quarters towards the next chord, short chords between, the offbeats late (swing)
  jazz(k, t, u, ch) {
    const c = ch.chord, dt = t - this.ac.currentTime, v = this.vc(c); if (k % 8 === 0) this.held = this.held.slice(-12);
    if (k % 2 === 0 && this.cfg.bass && v.bass != null) {
      const nx = this.getChord(dt + 2 * u), fresh = ch.key !== this.walkKey, low = pc => 40 + ((pc - 4) % 12 + 12) % 12, root = c.bass ?? c.root; this.walkN = fresh ? 0 : (this.walkN || 0) + 1; this.walkKey = ch.key;
      const go = nx && nx.key !== ch.key ? low(nx.chord.bass ?? nx.chord.root) : null, tone = i => low(c.root + (c.iv[i % c.iv.length] % 12));
      const m = !this.walkN ? low(root) : go != null ? go + (go > (this.walkM ?? 45) ? -1 : 1) : [low(root), tone(1), tone(2), tone(3)][this.walkN % 4]; this.walkM = m; this.held.push(this.note(m, t, u * 1.85, 0.9, 0.62));
    }
    if (STAB.includes(k % 16)) { const at = t + (k % 2 ? u / 3 : 0); v.up.forEach((m, i) => this.held.push(this.note(m, at + i * 0.006, u * (k % 4 ? 0.9 : 1.6), 0.72, v.g ?? 1))); }
  }
  // chord/texture samples play one voice (the chord root); single-note samples play every chord tone
  vc(chord) {
    const v = voicing(chord, this.cfg.bass), sn = this.cfg.sound?.startsWith('u:') ? bank.sounds.find(x => 'u:' + x.id === this.cfg.sound) : null;
    if (sn?.mode === 'root') return { up: [v.up[0]], bass: null };
    // a guitar shape was chosen for this chord: exactly its strings; the lowest one is the bass when it is the bass note of the chord
    if (chord.notes) { const n = chord.notes, low = n[0] < 52 && n[0] % 12 === (chord.bass ?? chord.root); return { up: low ? n.slice(1) : n, bass: low ? n[0] : v.bass, own: low, g: Math.min(1, Math.sqrt(4 / n.length)) }; }
    // jazz voicing: no root (the bass has it), all tones inside one octave, so the hand hardly moves from chord to chord
    if (this.cfg.jazz && chord.iv.length > 3) v.up = chord.iv.map(x => x % 12).filter(x => x && !(x === 7 && chord.iv.length > 4)).map(x => 54 + ((chord.root + x - 54) % 12 + 12) % 12).sort((a, b) => a - b);
    return v;
  }
  hold(ch, t, dur = null) {
    const v = this.vc(ch.chord), strum = this.cfg.style === 'pad' ? 0.014 : 0.008;
    if (v.bass != null) this.held.push(this.note(v.bass, t, dur, 0.9, 0.5));
    v.up.forEach((m, i) => this.held.push(this.note(m, t + i * strum, dur === null ? null : Math.max(0.05, dur - i * strum), 0.8, v.g ?? 1)));
  }
  releaseAll(t, fast = false) { for (const h of this.held) h.stop(t, fast); this.held = []; }
  // one note: starts at `when`; dur=null → held until handle.stop(t)
  note(m, when, dur, vel, gain = 1) {
    if (this.cfg.sound?.startsWith('u:')) { const h = bank.note(this.ac, this.out, this.cfg.sound.slice(2), m, when, dur, vel, gain); if (h) return h; }
    const ac = this.ac, def = SOUNDS[this.cfg.sound] || SOUNDS.strings, g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = def.q;
    const [a, b] = def.cut; f.frequency.value = Math.min(9000, a * Math.pow(b / a, 0.35) * (1 + hz(m) / 2500)); g.gain.value = 0; g.connect(f).connect(this.out);
    const peak = 0.2 * vel * gain, att = Math.max(0.006, Math.min(def.att, 0.06)), rel = Math.max(0.04, def.rel / 3), oscs = [];
    g.gain.setValueAtTime(0, when); g.gain.setTargetAtTime(peak, when, att);
    for (const [type, ratio, det, lv] of def.osc) { const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.detune.value = det; og.gain.value = lv; o.frequency.value = hz(m) * ratio; o.connect(og).connect(g); o.start(when); oscs.push(o); }
    let ended = false;
    const stop = (t, fast = false) => {
      if (ended) return; ended = true; const tc = fast ? 0.01 : rel, tt = Math.max(t, ac.currentTime);
      g.gain.cancelScheduledValues(tt); g.gain.setValueAtTime(g.gain.value, tt); g.gain.setTargetAtTime(0, tt, tc);
      const end = tt + tc * 6 + 0.05; oscs.forEach(o => { try { o.stop(end); } catch {} }); oscs[0].onended = () => { try { g.disconnect(); f.disconnect(); } catch {} };
    };
    if (dur != null) { // timed note: schedule the release now
      ended = true; const tEnd = when + dur; g.gain.setTargetAtTime(0, tEnd, rel); const end = tEnd + rel * 6 + 0.05;
      oscs.forEach(o => { try { o.stop(end); } catch {} }); oscs[0].onended = () => { try { g.disconnect(); f.disconnect(); } catch {} };
    }
    return { stop };
  }
}
