// "Keman": four bowed strings (cello, viola, two violins) as ready recordings, so a chord costs the device next to nothing. ses/yayli.mp3 was rendered
// once with the violin engine of v109, whose tone was measured on VS Chamber Orchestra: Community Edition (public domain, CC0 1.0). Loaded only when chosen.
export const STRINGS = 'keman', STRINGS_NAME = '🎻 Keman (yaylı dörtlü)';
// [midi, start in the file, length of the part that repeats exactly, where that part begins], in seconds
const NOTES = [[38, 0.0, 2.317042, 1.0], [42, 3.557, 1.966729, 0.75], [46, 6.5138, 2.286604, 0.88], [50, 9.9204, 2.321271, 1.0], [54, 13.4816, 2.314354, 0.62], [58, 16.656, 1.976687, 0.62], [62, 19.4927, 2.313938, 1.0], [66, 23.0466, 2.131, 1.0], [70, 26.4176, 2.128125, 1.0], [74, 29.7858, 2.314062, 0.88], [78, 33.2198, 2.314479, 0.88], [82, 36.6543, 2.328396, 0.62], [86, 39.8427, 2.153188, 0.62], [90, 42.8559, 1.979979, 0.62], [94, 45.6959, 2.307417, 0.88]];
const mod = (a, n) => ((a % n) + n) % n;
const ONSET = 0.0069; // when the first note passes 0.02 in the file itself
const SKIP = 0.09, LIFT = 0.6;
let buf = null, shift = 0, wait = null;
export const stringsReady = () => !!buf;
export function loadStrings(ac) {
  return wait ??= (async () => {
    const r = await fetch(new URL('../ses/yayli.mp3', import.meta.url)); if (!r.ok) throw new Error('ses/yayli.mp3 ' + r.status); const data = await r.arrayBuffer();
    let b; try { b = await new OfflineAudioContext(2, 1, 32000).decodeAudioData(data.slice(0)); } catch { b = await ac.decodeAudioData(data); } // at 32 kHz it takes a third less memory
    const x = b.getChannelData(0); let i = 0; while (i < x.length && Math.abs(x[i]) < 0.02) i++; shift = Math.max(0, Math.min(0.045, i / b.sampleRate - ONSET)); buf = b; // some mp3 decoders put a short silence in front
  })().catch(e => { wait = null; throw e; });
}
// the same handle as the other sounds: dur = null → sounds until stop(t). Returns null while the recordings are still on their way
export function stringNote(ac, out, m, when, dur, vel, { rel = 0.3, bright = null, quick = false } = {}) {
  if (!buf) { loadStrings(ac).catch(() => {}); return null; }
  let n = NOTES[0]; for (const q of NOTES) if (Math.abs(q[0] - m) < Math.abs(n[0] - m)) n = q;
  const s = ac.createBufferSource(), g = ac.createGain(), f = bright == null ? null : ac.createBiquadFilter(), at = n[1] + shift, q = quick && dur < 0.35 ? 1 - dur / 0.35 : 0; s.buffer = buf; vel *= 1 + q * LIFT; // a fast note would be over before the bow has caught the string: begin it a little later in the recording, and louder
  s.playbackRate.value = Math.pow(2, (m - n[0]) / 12); s.loop = true; s.loopStart = at + n[3] + 0.07; s.loopEnd = s.loopStart + n[2];
  if (q) { g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vel, when + 0.008); } else g.gain.setValueAtTime(vel, when); s.connect(g); if (f) { f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = Math.min(15000, 700 * Math.pow(22, bright) + 440 * Math.pow(2, (m - 69) / 12)); g.connect(f).connect(out); } else g.connect(out); s.start(when, at + q * SKIP);
  let ended = false; const end = (t, tc) => { ended = true; g.gain.setTargetAtTime(0, t, tc); s.stop(t + tc * 7); s.onended = () => { g.disconnect(); f?.disconnect(); }; };
  if (dur != null) end(when + dur, rel / 3);
  return { m, stop(t, fast = false) { if (!ended) end(Math.max(t, ac.currentTime), fast ? 0.012 : rel / 3); } };
}
// Four players for one chord: cello on the bass note, viola and two violins above it, each going to the nearest free note of the chord
const RANGE = [[38, 49], [53, 66], [59, 73], [65, 80]], ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
export function voices(ch, last = null) {
  const iv = ch.iv, tones = (iv.length < 2 ? [0, 0, 0] : iv.length === 2 ? [iv[1], 0, iv[1]] : iv.length === 3 ? [iv[1], iv[2], 0] : iv.length === 4 ? iv.slice(1) : [iv[1], iv[3], iv[4]]).map(i => mod(ch.root + i, 12)), goal = last || [43, 57, 64, 72];
  const near = (pc, [lo, hi], to) => { let best = lo + mod(pc - lo, 12); for (let n = best; n <= hi; n += 12) if (Math.abs(n - to) < Math.abs(best - to)) best = n; return best; }; let best = null;
  for (const o of ORDERS) {
    const v = o.map((t, i) => near(tones[t], RANGE[i + 1], goal[i + 1])); let cost = v.reduce((s, n, i) => s + Math.abs(n - goal[i + 1]), 0); if (v[0] >= v[1]) cost += 9 + v[0] - v[1]; if (v[1] >= v[2]) cost += 9 + v[1] - v[2];
    if (!best || cost < best.cost) best = { cost, v };
  }
  return [near(ch.bass ?? ch.root, RANGE[0], goal[0]), ...best.v];
}
