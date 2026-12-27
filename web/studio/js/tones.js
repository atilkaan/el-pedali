// Struck and plucked sounds for the arpeggio, computed in the browser (no files): piano, nylon guitar, bell, and the bass under them.
export const TONE_NAMES = { piano: 'Piyano', nylon: 'Naylon gitar', bell: 'Çan' };
const hz = m => 440 * Math.pow(2, (m - 69) / 12), REL = { piano: 0.09, nylon: 0.11, bell: 0.2 };
// the same "random" pluck every time, so equal notes sound equal
const rnd = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
// adds one sine that dies away by 60 dB in t60 seconds
function ring(d, sr, f, amp, t60) {
  if (f > sr * 0.45) return; const w = 2 * Math.PI * f / sr, r = Math.pow(10, -3 / (t60 * sr)), c = 2 * r * Math.cos(w), r2 = r * r; let y2 = -amp * Math.sin(2 * w) / r2, y1 = -amp * Math.sin(w) / r;
  for (let i = 0, n = Math.min(d.length, Math.round(sr * t60 * 1.3)); i < n; i++) { const y = c * y1 - r2 * y2; d[i] += y; y2 = y1; y1 = y; }
}
const MAKE = {
  piano(sr, m) {
    const f0 = hz(m), d = new Float32Array(Math.round(sr * 1.5)), B = 0.0002 * Math.pow(2, (m - 60) / 9), T = 5.2 * Math.pow(2, -(m - 48) / 18), r = rnd(m + 7);
    for (let n = 1; n <= 22; n++) {
      const f = n * f0 * Math.sqrt(1 + B * n * n), a = (Math.abs(Math.sin(Math.PI * n * 0.117)) + 0.05) / Math.pow(n, 0.75) * Math.exp(-f / 3600), t = T / (1 + 0.22 * (n - 1)); // struck at about 1/8 of the string; high partials are weaker and die first
      if (a < 0.004) break; ring(d, sr, f, a * (n > 5 ? 1 : 0.72), t * 0.45); if (n < 6) ring(d, sr, f * 1.0004, a * 0.28, t * 1.6);
    }
    let lp = 0; for (let i = 0, n = Math.round(sr * 0.02); i < n; i++) { lp += 0.12 * (r() - lp); d[i] += lp * 0.35 * (1 - i / n) ** 2; } // the hammer's thud
    return d;
  },
  nylon(sr, m) { // a plucked string: a short noise runs round a delay line and is softened a little on every round
    const f0 = hz(m), N = sr / f0, S = Math.max(0.1, Math.min(0.42, 0.42 - (m - 62) * 0.012)), d = new Float32Array(Math.round(sr * 1.5)), L = Math.floor(N - S - 0.3), fr = N - S - L, C = (1 - fr) / (1 + fr), rho = Math.pow(10, -3 / (f0 * 3.2 * Math.pow(2, -(m - 48) / 26))), r = rnd(m + 3);
    let x = Float32Array.from({ length: L }, r); for (let k = 0; k < 3; k++) { let p = x[L - 1]; for (let i = 0; i < L; i++) x[i] = p += Math.min(0.9, 0.3 + f0 / 1800) * (x[i] - p); }
    const pick = Math.max(1, Math.round(L * 0.21)), e = x.map((v, i) => v - x[(i - pick + L) % L]), mean = e.reduce((a, b) => a + b, 0) / L; x = e.map(v => v - mean);
    let p1 = 0, ax = 0, ay = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0; const body = (f, q) => { const w = 2 * Math.PI * f / sr, R = Math.exp(-w / (2 * q)); return [2 * R * Math.cos(w), R * R, 1 - R]; }, [g1, h1, k1] = body(112, 5), [g2, h2, k2] = body(218, 6);
    for (let i = 0, j = 0; i < d.length; i++) {
      const v = x[j], s = rho * ((1 - S) * v + S * p1), y = C * s + ax - C * ay; p1 = v; ax = s; ay = y; x[j] = y; j = (j + 1) % L; // softening, then the fraction of a sample that keeps it in tune
      const u = k1 * v + g1 * b1 - h1 * b2, w = k2 * v + g2 * c1 - h2 * c2; b2 = b1; b1 = u; c2 = c1; c1 = w; d[i] = v + 0.5 * u + 0.4 * w;
    }
    return d;
  },
  bell(sr, m) {
    const f = hz(m), d = new Float32Array(Math.round(sr * 1.6)), t = Math.pow(2, -(m - 60) / 30);
    for (const [k, a, s] of [[1, 1, 2.4], [2, 0.16, 1.6], [2.756, 0.42, 0.9], [5.404, 0.2, 0.4], [8.933, 0.08, 0.2]]) ring(d, sr, f * k, a, s * t);
    return d;
  },
};
const cache = new Map();
// one computed string per three semitones; the notes between are played a little faster or slower
function sample(ac, name, m) {
  const z = Math.round(m / 3) * 3, key = name + z + ':' + ac.sampleRate; let b = cache.get(key);
  if (!b) {
    const sr = ac.sampleRate, d = MAKE[name](sr, z), n = Math.min(d.length, Math.round(sr * 0.25)); let e = 0, pk = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; for (const v of d) pk = Math.max(pk, Math.abs(v));
    const g = Math.min(0.24 / Math.sqrt(e / n || 1), 0.98 / (pk || 1)), fade = Math.round(sr * 0.05), up = Math.round(sr * 0.0015); for (let i = 0; i < d.length; i++) d[i] *= g * Math.min(1, i / up, (d.length - i) / fade);
    b = ac.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); cache.set(key, b);
  }
  return [b, Math.pow(2, (m - z) / 12)];
}
// computes one string that is still missing between two notes; false when all are ready
export function warm(ac, name, lo, hi) { for (let z = Math.round(lo / 3) * 3; z <= hi; z += 3) if (!cache.has(name + z + ':' + ac.sampleRate)) { sample(ac, name, z); return true; } return false; }
// bright 0..1 opens the filter
export function tone(ac, out, name, m, when, dur, vel, bright) {
  const [buf, rate] = sample(ac, name, m), s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(), end = when + dur, rel = REL[name]; s.buffer = buf; s.playbackRate.value = rate;
  f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = Math.min(16000, 500 * Math.pow(28, bright) + hz(m));
  g.gain.setValueAtTime(vel, when); g.gain.setValueAtTime(vel, end); g.gain.setTargetAtTime(0, end, rel); s.connect(g).connect(f).connect(out); s.start(when); s.stop(end + rel * 7); s.onended = () => { try { g.disconnect(); f.disconnect(); } catch {} };
}
// one low note: the root is there on big speakers, its overtones on small ones
export function bass(ac, out, m, when, dur, vel) {
  const g = ac.createGain(), f = ac.createBiquadFilter(), f0 = hz(m), os = [['sine', 1, 0.75], ['triangle', 1, 0.5], ['sawtooth', 1, 0.3], ['sine', 2, 0.3]].map(([type, k, a]) => { const x = ac.createOscillator(), l = ac.createGain(); x.type = type; x.frequency.value = f0 * k; l.gain.value = a; x.connect(l).connect(g); x.start(when); return x; });
  f.type = 'lowpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(1100, when); f.frequency.setTargetAtTime(420, when, 0.18); g.connect(f).connect(out);
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.38 * vel, when + 0.008); g.gain.setTargetAtTime(0.2 * vel, when + 0.01, 0.35);
  let end = when + dur; g.gain.setTargetAtTime(0, end, 0.05); os.forEach(x => x.stop(end + 0.4)); os[0].onended = () => { try { g.disconnect(); f.disconnect(); } catch {} };
  return t => { if (t >= end) return; end = t; g.gain.setTargetAtTime(0, t, 0.03); os.forEach(x => x.stop(t + 0.25)); }; // the next one cuts it
}
// the note of a recorded sound: { root (midi), cents } or null. Compares the sound with itself, shifted (after its first moment)
export function pitchOf(buf) {
  const x = buf.getChannelData(0), k = Math.max(1, Math.round(buf.sampleRate / 16000)), sr = buf.sampleRate / k; let pk = 0, at = 0; for (let i = 0; i < x.length; i += 8) if (Math.abs(x[i]) > pk) { pk = Math.abs(x[i]); at = i; } if (pk < 0.003) return null;
  const from = Math.min(at + Math.round(buf.sampleRate * 0.05), Math.max(0, x.length - k * 2400)), W = 1024, M = Math.floor(sr / 45), n = Math.min(W + M + 2, Math.floor((x.length - from) / k)); if (n < 700) return null;
  const d = new Float32Array(n); for (let i = 0, lp = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[from + i * k + j] || 0; d[i] = lp += 0.35 * (s / k - lp); }
  const lagMax = Math.min(M, n - 300), v = new Float32Array(lagMax + 1); for (let l = 5; l <= lagMax; l++) { let a = 0, b = 0; for (let i = 0, w = Math.min(W, n - l); i < w; i++) { a += d[i] * d[i + l]; b += d[i] * d[i] + d[i + l] * d[i + l]; } v[l] = b ? 2 * a / b : 0; }
  let best = 0, l = 5; while (l < lagMax && v[l] > 0) l++; for (let i = l; i < lagMax; i++) best = Math.max(best, v[i]); if (best < 0.6) return null; // no clear pitch
  for (let i = l + 1; i < lagMax; i++) if (v[i] > best * 0.88 && v[i] >= v[i - 1] && v[i] >= v[i + 1]) { const q = (v[i - 1] - v[i + 1]) / (2 * (v[i - 1] - 2 * v[i] + v[i + 1]) || 1), m = 69 + 12 * Math.log2(sr / (i + q) / 440), root = Math.round(m); return { root, cents: -Math.round((m - root) * 100) }; }
  return null;
}
