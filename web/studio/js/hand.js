// Hand tracking: per-hand control values (y, x, pinch, tilt, open) and gestures.
const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export const KINDS = { y: 'yükseklik', x: 'sağ-sol', pinch: 'çimdik', tilt: 'yatırma', open: 'el açıklığı' };
export const DEF_RANGES = { y: [0.2, 0.8], x: [0.2, 0.8], pinch: [0.15, 1.1], tilt: [-45, 45], open: [0.9, 2.0] };
export const HANDS = { A: 'Pedal eli', R: 'Sağ el', L: 'Sol el' };
export const SOURCES = Object.fromEntries(Object.keys(HANDS).flatMap(h => Object.keys(KINDS).map(k => [`${h}.${k}`, `${HANDS[h]} · ${KINDS[k]}`])));

const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export async function loadLandmarker(onInfo) {
  onInfo?.('El takip modeli yükleniyor… (ilk seferde ~10 MB)');
  // own copy first (works on any network / computer), the public CDN only as a fallback
  const local = new URL('../vendor/mediapipe/', import.meta.url).href;
  let mp, base, model;
  try { const r = await fetch(local + 'hand_landmarker.task', { method: 'HEAD' }).catch(() => null); if (r && !r.ok) throw 0; /* no answer = offline: the cached copy is used */ mp = await import(local + 'vision_bundle.mjs'); base = local + 'wasm'; model = local + 'hand_landmarker.task'; }
  catch { mp = await import(`${MP_BASE}/vision_bundle.mjs`); base = `${MP_BASE}/wasm`; model = MODEL_URL; }
  const { HandLandmarker, FilesetResolver } = mp, fs = await FilesetResolver.forVisionTasks(base);
  const o = delegate => ({ baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { return await HandLandmarker.createFromOptions(fs, o('GPU')); } catch { return await HandLandmarker.createFromOptions(fs, o('CPU')); }
}

// Raw features in screen space (as the player sees it: mirrored for the front camera).
export function features(lm, mirrored) {
  const size = d(lm[0], lm[9]) || 1e-6;
  const sx = p => mirrored ? 1 - p.x : p.x;
  const a = Math.atan2(sx(lm[9]) - sx(lm[0]), -(lm[9].y - lm[0].y)) * 180 / Math.PI;
  const ext = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([t, p]) => d(lm[t], lm[0]) > d(lm[p], lm[0]) * 1.12);
  const thumb = d(lm[4], lm[17]) > d(lm[3], lm[17]) * 1.05 && d(lm[4], lm[5]) > size * 0.45;
  const fingers = ext.filter(Boolean).length;
  return {
    y: 1 - lm[9].y, x: sx(lm[9]), pinch: d(lm[4], lm[8]) / size, tilt: a,
    open: ([8, 12, 16, 20].reduce((s, i) => s + d(lm[i], lm[0]), 0) / 4) / size,
    fingers, thumb, gesture: fingers === 0 ? 'fist' : fingers === 4 ? (thumb ? 'palm' : 'four') : String(fingers),
  };
}

// Tracks both hands, smooths values, runs calibration and gesture detection.
export class Hands {
  constructor() {
    this.ranges = structuredClone(DEF_RANGES); this.smooth = 0.6; this.swap = false;
    this.gestureHand = 'L'; this.raw = {}; this.val = {}; this.seen = { L: false, R: false, A: false }; this.lms = [];
    this.cal = null; this.g = { L: { cur: null, since: 0, fired: null }, R: { cur: null, since: 0, fired: null } };
    this.onGesture = null; // (hand, gesture) => void
  }
  update(res, mirrored, now) {
    const hands = [];
    (res.landmarks || []).forEach((lm, i) => {
      // MediaPipe labels assume a mirrored (selfie) image; our frames are not mirrored.
      let lab = res.handednesses?.[i]?.[0]?.categoryName === 'Left' ? 'R' : 'L';
      if (this.swap) lab = lab === 'R' ? 'L' : 'R';
      hands.push({ lab, lm, f: features(lm, mirrored) });
    });
    if (hands.length === 2 && hands[0].lab === hands[1].lab) { // both labelled the same: split by screen side
      hands.sort((a, b) => a.f.x - b.f.x); hands[0].lab = 'L'; hands[1].lab = 'R';
    }
    this.lms = hands;
    this.seen = { L: false, R: false, A: hands.length > 0 };
    const byLab = {}; hands.forEach(h => { byLab[h.lab] = h; this.seen[h.lab] = true; });
    // 'A' = pedal hand: the hand that is not giving gestures, else whichever is visible
    if (hands[0]) byLab.A = byLab[this.gestureHand === 'L' ? 'R' : 'L'] || hands[0];
    for (const [lab, h] of Object.entries(byLab)) {
      for (const k of Object.keys(KINDS)) {
        const raw = h.f[k], id = `${lab}.${k}`; this.raw[id] = raw;
        if (this.cal) { const c = this.cal.r[k]; c[0] = Math.min(c[0], raw); c[1] = Math.max(c[1], raw); }
        const [a, b] = this.ranges[k], t = Math.min(1, Math.max(0, (raw - a) / ((b - a) || 1e-6)));
        const v = this.val[id] ?? t; let nv = v * this.smooth + t * (1 - this.smooth); if (Math.abs(nv - t) < 0.002) nv = t;
        this.val[id] = nv;
      }
      if (lab !== 'A') this.gesture(lab, h.f.gesture, now);
    }
    for (const lab of ['L', 'R']) if (!byLab[lab]) this.g[lab].cur = null, this.g[lab].fired = null;
    if (this.cal && now > this.cal.until) this.endCal();
  }
  gesture(lab, gst, now) {
    const g = this.g[lab];
    if (g.cur !== gst) { g.cur = gst; g.since = now; if (gst === 'palm') g.fired = null; return; }
    const hold = gst === 'fist' ? 220 : gst === 'palm' ? 450 : (this.digitHold || 650);
    if (g.fired !== gst && now - g.since > hold) { g.fired = gst; this.onGesture?.(lab, gst); }
  }
  startCal(ms = 3000) {
    this.cal = { until: performance.now() + ms, r: Object.fromEntries(Object.keys(KINDS).map(k => [k, [Infinity, -Infinity]])) };
  }
  endCal() {
    for (const [k, [lo, hi]] of Object.entries(this.cal.r)) {
      if (hi - lo > (k === 'tilt' ? 10 : 0.08)) { const p = (hi - lo) * 0.05; this.ranges[k] = [lo + p, hi - p]; }
    }
    this.cal = null; this.onCal?.();
  }
  setEnd(kind, idx, lab = 'A') { const r = this.raw[`${lab}.${kind}`]; if (r == null) return false; this.ranges[kind][idx] = r; return true; }
}
