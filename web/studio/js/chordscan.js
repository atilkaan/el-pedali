// Finds the chords in a recording: beats → which notes sound in every beat (harmonics taken apart) → the likeliest chord sequence.
// Pure maths on mono samples at 11025 Hz; runs in a Web Worker so the page stays free. Nothing leaves the device.
export const RATE = 11025;
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function fftMaker(n) {
  const c = new Float64Array(n / 2), s = new Float64Array(n / 2), rev = new Uint32Array(n); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = -Math.sin(2 * Math.PI * i / n); }
  for (let i = 1, b = Math.log2(n); i < n; i++) rev[i] = rev[i >> 1] >> 1 | (i & 1) << (b - 1);
  return (re, im) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let h = 1, st = n >> 1; h < n; h <<= 1, st >>= 1) for (let i = 0; i < n; i += h << 1) for (let j = 0, k = 0; j < h; j++, k += st) { const a = i + j, b = a + h, x = re[b] * c[k] - im[b] * s[k], y = re[b] * s[k] + im[b] * c[k]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; }
  };
}
// magnitude spectra of frames of n samples every hop samples (two frames per transform)
function stft(x, n, hop, each) {
  const f = fftMaker(n), w = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)), re = new Float64Array(n), im = new Float64Array(n), F = Math.max(1, Math.ceil(x.length / hop)), A = new Float32Array(n / 2), B = new Float32Array(n / 2);
  for (let t = 0; t < F; t += 2) {
    const a = t * hop - n / 2, b = a + hop; for (let i = 0; i < n; i++) { re[i] = (x[a + i] || 0) * w[i]; im[i] = (x[b + i] || 0) * w[i]; } f(re, im);
    for (let k = 0; k < n / 2; k++) { const q = (n - k) % n, r1 = re[k] + re[q], i1 = im[k] - im[q], r2 = im[k] + im[q], i2 = re[q] - re[k]; A[k] = Math.sqrt(r1 * r1 + i1 * i1) / 2; B[k] = Math.sqrt(r2 * r2 + i2 * i2) / 2; }
    each(t, A); if (t + 1 < F) each(t + 1, B);
  }
  return F;
}
const mean = a => { let s = 0; for (const x of a) s += x; return a.length ? s / a.length : 0; };
// ---------- beats ----------
const H1 = 256;
function beats(x) {
  const n = 1024, bands = []; for (let f = 60; f < 5000; f *= 1.19) bands.push([Math.max(1, Math.round(f * n / RATE)), Math.max(2, Math.round(f * 1.19 * n / RATE))]);
  let prev = null; const on = []; stft(x, n, H1, (t, m) => { const l = bands.map(([a, b]) => { let s = 0; for (let k = a; k <= b && k < n / 2; k++) s += m[k]; return Math.log(1 + 20 * s / (b - a + 1)); }); let s = 0; if (prev) for (let i = 0; i < l.length; i++) s += Math.max(0, l[i] - prev[i]); on.push(s); prev = l; });
  const F = on.length, fps = RATE / H1, W = Math.round(fps * 0.4), e = new Float32Array(F); { let s = 0; for (let i = 0; i < Math.min(F, W); i++) s += on[i]; for (let i = 0; i < F; i++) { e[i] = Math.max(0, on[i] - s / Math.min(F, 2 * W)); s += (on[i + W] || 0) - (on[i - W] || 0); } } const sd = Math.sqrt(mean(e.map(v => v * v))) || 1; for (let i = 0; i < F; i++) e[i] /= sd;
  // tempo: the strongest repeat distance, preferring a normal walking pace
  const lo = Math.floor(fps * 60 / 190), hi = Math.ceil(fps * 60 / 48), ac = new Float32Array(2 * hi + 2); for (let l = lo; l < ac.length; l++) { let s = 0; for (let i = l; i < F; i++) s += e[i] * e[i - l]; ac[l] = s / Math.max(1, F - l); }
  const at = l => { const i = Math.floor(l); return i + 1 < ac.length ? ac[i] + (ac[i + 1] - ac[i]) * (l - i) : 0; }; let best = 0, per = fps * 0.5; for (let l = lo; l <= hi; l += 0.25) { const v = (at(l) + 0.5 * at(2 * l)) * Math.exp(-0.5 * (Math.log2(l / (fps * 60 / 104)) / 0.75) ** 2); if (v > best) { best = v; per = l; } }
  // the path of beats through the onsets that keeps this distance
  const sc = new Float32Array(F), from = new Int32Array(F).fill(-1); for (let i = 0; i < F; i++) { let b = 0, q = -1; for (let j = Math.max(0, Math.round(i - 1.6 * per)); j <= i - 0.6 * per; j++) { const v = sc[j] - 90 * Math.log((i - j) / per) ** 2; if (v > b || q < 0) { b = v; q = j; } } sc[i] = e[i] + (q >= 0 ? Math.max(0, b) : 0); if (q >= 0 && b > 0) from[i] = q; }
  let i = F - 1; for (let j = Math.max(0, F - Math.ceil(1.2 * per)); j < F; j++) if (sc[j] > sc[i]) i = j; const out = []; for (; i >= 0; i = from[i]) out.push(i); out.reverse(); if (!out.length) out.push(0);
  while (out[0] > per * 0.7) out.unshift(Math.max(0, out[0] - per)); while (out.at(-1) < F - per * 0.7) out.push(out.at(-1) + per); if (out[0] > 0) out[0] < per * 0.3 ? out[0] = 0 : out.unshift(0);
  const gaps = out.slice(1).map((v, k) => v - out[k]).sort((a, b) => a - b), g = mean(gaps.slice(Math.floor(gaps.length * 0.25), Math.ceil(gaps.length * 0.75))) || per; return { t: out.map(v => v * H1 / RATE), bpm: 60 * fps / g };
}
// ---------- notes ----------
const P0 = 28, P1 = 100, NP = P1 - P0; // E1 … D#7
let DICT = null, GRAM = null;
function dict() { // what one note leaves in the spectrum: itself and its overtones
  if (DICT) return; DICT = []; for (let p = 0; p < NP; p++) { const v = new Float32Array(NP); let a = 1; for (let h = 1; h <= 12; h++) { const q = p + 12 * Math.log2(h), i = Math.round(q); if (i < NP) v[i] += a; a *= 0.72; } let n = 0; for (const z of v) n += z * z; n = Math.sqrt(n); DICT.push(v.map(z => z / n)); }
  GRAM = DICT.map(a => Float32Array.from(DICT, b => { let s = 0; for (let i = 0; i < NP; i++) s += a[i] * b[i]; return s; }));
}
function notes(x, bt) {
  dict(); const n = 8192, hop = 1024, B = bt.length, spec = [], per = RATE / n, sin = new Float64Array(2), hist = [];
  stft(x, n, hop, (t, m) => { spec.push(m.slice(0, Math.ceil(3000 / per))); if (t % 4) return; for (let k = Math.ceil(110 / per); k < 1600 / per; k++) if (m[k] > m[k - 1] && m[k] >= m[k + 1]) { const a = Math.log(m[k - 1] + 1e-9), b = Math.log(m[k] + 1e-9), c = Math.log(m[k + 1] + 1e-9), d = (a - c) / (2 * (a - 2 * b + c) || 1), s = 12 * Math.log2((k + d) * per / 440), fr = (s - Math.round(s)) * 2 * Math.PI; hist.push([m[k], fr]); } });
  hist.sort((a, b) => b[0] - a[0]); for (const [w, fr] of hist.slice(0, Math.ceil(hist.length * 0.2))) { sin[0] += Math.sqrt(w) * Math.cos(fr); sin[1] += Math.sqrt(w) * Math.sin(fr); } const tune = Math.atan2(sin[1], sin[0]) / (2 * Math.PI);
  const win = Array.from({ length: NP }, (_, p) => { const f = 440 * 2 ** ((p + P0 - 69 + tune) / 12) / per, s = Math.max(0.8, f * 0.0595 * 0.3), a = Math.max(1, Math.ceil(f - 2 * s)), o = []; for (let k = a; k <= f + 2 * s; k++) o.push([k, Math.exp(-0.5 * ((k - f) / s) ** 2)]); return o; });
  const out = []; for (let b = 0; b < B; b++) {
    const a = bt[b] * RATE / hop, z = (bt[b + 1] ?? x.length / RATE) * RATE / hop, S = new Float32Array(NP); let w = 0; for (let t = Math.max(0, Math.round(a + (z - a) * 0.12)); t <= Math.min(spec.length - 1, Math.max(Math.round(a + (z - a) * 0.12), Math.round(z - (z - a) * 0.12))); t++) { const m = spec[t]; w++; for (let p = 0; p < NP; p++) { let s = 0; for (const [k, g] of win[p]) s = Math.max(s, (m[k] || 0) * g); S[p] += s; } }
    let e = 0; for (let p = 0; p < NP; p++) { S[p] /= w || 1; e += S[p]; }
    // what stands out of its surroundings, loud and soft notes closer together
    const R = new Float32Array(NP); for (let p = 0; p < NP; p++) { let s = 0, q = 0, c = 0; for (let i = Math.max(0, p - 9); i <= Math.min(NP - 1, p + 9); i++) { s += S[i]; q += S[i] * S[i]; c++; } s /= c; const d = Math.sqrt(Math.max(1e-12, q / c - s * s)); R[p] = S[p] > s * 0.9 ? (S[p] - s * 0.9) / (d ** 0.7 * (e / NP + 1e-9) ** 0.3 + 1e-9) : 0; }
    const H = new Float32Array(NP).fill(0.1), U = DICT.map(v => { let s = 0; for (let i = 0; i < NP; i++) s += v[i] * R[i]; return s; }); for (let it = 0; it < 25; it++) for (let p = 0; p < NP; p++) { if (H[p] < 1e-5) continue; let s = 1e-6; const G = GRAM[p]; for (let i = 0; i < NP; i++) s += G[i] * H[i]; H[p] *= U[p] / s; }
    const tr = new Float32Array(12), ba = new Float32Array(12); for (let p = 0; p < NP; p++) { const m = p + P0, h = Math.sqrt(H[p]); const wt = m < 45 ? 0 : m < 52 ? (m - 45) / 7 : m <= 76 ? 1 : m < 92 ? (92 - m) / 16 * 0.8 : 0, wb = m <= 47 ? 1 : m < 55 ? (55 - m) / 8 : 0; tr[m % 12] += h * wt; ba[m % 12] += h * wb; }
    out.push({ tr, ba, e });
  }
  return { f: out, tune };
}
// ---------- chords ----------
const unit = v => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; return v.map(x => x / n); }, MAJ = [0, 2, 4, 5, 7, 9, 11];
export function analyse(x) {
  const bt = beats(x), G = bt.t.slice(1, -1), per = G.length > 8 ? (G.at(-1) - G[0]) / (G.length - 1) : 60 / bt.bpm; if (bt.bpm < 84) bt.t = bt.t.flatMap((t, i, a) => i + 1 < a.length ? [t, (t + a[i + 1]) / 2] : [t]); // slow, or counted at half speed: chords may change between the beats
  const { f, tune } = notes(x, bt.t), B = f.length, top = [...f].map(b => b.e).sort((a, b) => a - b)[Math.floor(B * 0.6)] || 1e-9, EM = [];
  for (const b of f) { const t = unit(b.tr), l = unit(b.ba), m = mean(t), o = new Float32Array(25); for (let r = 0; r < 12; r++) for (let q = 0; q < 2; q++) { const a = t[r], c = t[(r + (q ? 3 : 4)) % 12], d = t[(r + 7) % 12], wrong = t[(r + (q ? 4 : 3)) % 12]; o[r * 2 + q] = (a + c * 1.1 + d * 0.9) / 1.73 - 0.35 * wrong - 0.5 * m + 0.45 * l[r] + 0.12 * l[(r + 7) % 12] + 0.06 * l[(r + (q ? 3 : 4)) % 12]; } o[24] = b.e < top * 0.04 ? 3 : 0.1; EM.push(o); }
  // likeliest sequence: a change costs, less where bars start, least for chords of the key
  const path = (pr, M, ph) => { const D = [], P = []; for (let b = 0; b < B; b++) { const d = new Float32Array(25), p = new Int8Array(25); let q = 0; if (b) for (let c = 1; c < 25; c++) if (D[b - 1][c] > D[b - 1][q]) q = c; const w = (b - ph + 400) % M, cost = M < 2 ? 0.62 : !w ? 0.4 : M === 4 && w === 2 ? 0.5 : 0.9; for (let c = 0; c < 25; c++) { let v = 0; if (b) { v = D[b - 1][c]; p[c] = c; if (D[b - 1][q] - cost > v) { v = D[b - 1][q] - cost; p[c] = q; } } d[c] = v + EM[b][c] + (pr ? pr[c] : 0); } D.push(d); P.push(p); } let c = 0; for (let i = 1; i < 25; i++) if (D[B - 1][i] > D[B - 1][c]) c = i; const o = new Array(B); for (let b = B - 1; b >= 0; b--) { o[b] = c; c = P[b][c]; } return { o, v: Math.max(...D[B - 1]) }; };
  const keyOf = o => { const h = new Float32Array(24); for (const c of o) if (c < 24) h[c]++; let best = null; for (let r = 0; r < 12; r++) for (let mi = 0; mi < 2; mi++) { const R = mi ? (r + 3) % 12 : r; let s = 0; for (let c = 0; c < 24; c++) { const deg = ((c >> 1) - R + 12) % 12, q = c & 1; s += h[c] * ([0, 5, 7].includes(deg) && !q || [2, 4, 9].includes(deg) && q ? 1 : mi && deg === 4 && !q ? 0.9 : mi && deg === 10 && !q ? 0.3 : 0); } s += h[r * 2 + mi] * 0.55; const f1 = o.find(c => c < 24), l1 = o.findLast(c => c < 24); if (f1 === r * 2 + mi) s += B * 0.03; if (l1 === r * 2 + mi) s += B * 0.06; if (!best || s > best.s) best = { s, r, mi, R }; } return best; };
  let o = path(null, 1, 0).o, K = keyOf(o); const prior = k => Float32Array.from({ length: 25 }, (_, c) => { if (c === 24) return 0; const deg = ((c >> 1) - k.R + 12) % 12, q = c & 1; return [0, 5, 7].includes(deg) && !q || [2, 4, 9].includes(deg) && q ? 0.1 : k.mi && deg === 4 && !q ? 0.09 : 0; });
  let M = 1, ph = 0, bv = -Infinity, pr = prior(K); for (const m of [1, 4, 3]) for (let p = 0; p < m; p++) { const r = path(pr, m, p); if (r.v > bv) { bv = r.v; M = m; ph = p; o = r.o; } } K = keyOf(o); o = path(prior(K), M, ph).o; // where the bars start: every 4 or 3 beats, or no pattern found
  const tl = []; for (let b = 0; b < B; b++) { if (b && o[b] === o[b - 1]) continue; let z = b; while (z < B && o[z] === o[b]) z++; if (o[b] === 24) continue; const r = o[b] >> 1, q = o[b] & 1; let sev = 0, ref = 0; for (let i = b; i < z; i++) { const t = f[i].tr; sev += t[(r + 10) % 12]; ref += (t[r] + t[(r + 7) % 12] + t[(r + (q ? 3 : 4)) % 12]) / 3; } const five = !q && r === (K.r + 7) % 12; const s = NAMES[r] + (q ? 'm' : '') + (five && sev > ref * 0.55 ? '7' : ''); if (tl.at(-1)?.[1] !== s) tl.push([Math.round(bt.t[b] * 100) / 100, s]); }
  return { tl, per, b0: Math.round((bt.t[ph] || 0) * 100) / 100, bpm: Math.round(bt.bpm), bar: [M, ph], key: NAMES[K.r] + (K.mi ? 'm' : ''), tune: Math.round(tune * 100), dur: x.length / RATE };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) onmessage = e => { let r = null; try { r = analyse(e.data.x); } catch {} postMessage({ id: e.data.id, r }); };
