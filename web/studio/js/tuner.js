// Pitch detection by normalised autocorrelation (good enough for single guitar notes).
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const buf = new Float32Array(4096);

export function detect(analyser, sr) {
  const n = analyser.fftSize; analyser.getFloatTimeDomainData(buf);
  let rms = 0; for (let i = 0; i < n; i++) rms += buf[i] * buf[i]; rms = Math.sqrt(rms / n);
  if (rms < 0.008) return null;
  const minLag = Math.floor(sr / 1200), maxLag = Math.min(n >> 1, Math.floor(sr / 60));
  let best = -1, bestLag = -1; const c = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let s = 0, e1 = 0, e2 = 0;
    for (let i = 0; i < n - lag; i++) { s += buf[i] * buf[i + lag]; e1 += buf[i] * buf[i]; e2 += buf[i + lag] * buf[i + lag]; }
    c[lag] = s / Math.sqrt(e1 * e2 || 1);
  }
  // first strong peak, to avoid octave errors
  const top = Math.max(...c.subarray(minLag, maxLag + 1));
  for (let lag = minLag + 1; lag <= maxLag; lag++) {
    if (c[lag] > 0.9 * top && c[lag] >= c[lag - 1] && c[lag] >= c[lag + 1]) { bestLag = lag; best = c[lag]; break; }
  }
  if (bestLag < 0 || best < 0.75) return null;
  const a = c[bestLag - 1], b = c[bestLag], d = c[bestLag + 1], shift = (a - d) / (2 * (a - 2 * b + d) || 1);
  const freq = sr / (bestLag + shift);
  const midi = 69 + 12 * Math.log2(freq / 440), near = Math.round(midi);
  return { freq, note: NAMES[(near % 12 + 12) % 12], octave: Math.floor(near / 12) - 1, cents: Math.round((midi - near) * 100) };
}
