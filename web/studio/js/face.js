// Mouth tracking (MediaPipe Face Landmarker): how open the mouth is and how round or spread the lips are, 0..1 each. Loaded only when a pedal is played with the mouth.
import { vowel } from './pedals.js';
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0', MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
export const FACE_SOURCES = { 'M.open': 'Ağız · açma', 'M.wide': 'Ağız · dudak (o ↔ i)' };
const OUT = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];

async function loadFace() {
  const local = new URL('../vendor/mediapipe/', import.meta.url).href; let mp, base, model;
  try { const r = await fetch(local + 'face_landmarker.task', { method: 'HEAD' }).catch(() => null); if (r && !r.ok) throw 0; /* no answer = offline: the cached copy is used */ mp = await import(local + 'vision_bundle.mjs'); base = local + 'wasm'; model = local + 'face_landmarker.task'; }
  catch { mp = await import(`${CDN}/vision_bundle.mjs`); base = `${CDN}/wasm`; model = MODEL; }
  const { FaceLandmarker, FilesetResolver } = mp, fs = await FilesetResolver.forVisionTasks(base);
  const o = delegate => ({ baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', numFaces: 1 });
  try { return await FaceLandmarker.createFromOptions(fs, o('GPU')); } catch { return await FaceLandmarker.createFromOptions(fs, o('CPU')); }
}

export class Mouth {
  constructor() { this.val = {}; this.raw = {}; this.lm = null; this.seen = false; this.rest = 0; this.state = ''; this.det = null; this.lost = 0; }
  // state: '' | 'load' | 'ok' | 'err'
  load() { return this.p ??= (async () => { this.state = 'load'; try { this.det = await loadFace(); this.state = 'ok'; } catch (e) { this.state = 'err'; this.p = null; throw e; } })(); }
  detect(video, now) { let r = null; try { r = this.det.detectForVideo(video, now); } catch { return; } this.update(r.faceLandmarks?.[0], video.videoWidth || 640, video.videoHeight || 480, now); }
  update(lm, w, h, now = 0) {
    this.lm = lm || null; this.seen = !!lm; if (!lm) { this.lost ||= now; if (now - this.lost > 700 && this.val['M.open'] != null) this.val['M.open'] *= 0.8; return; } this.lost = 0; // face gone: the mouth closes after a moment
    // sizes are measured against the distance between the eyes, so moving closer or turning the head does not play the pedal
    const d = (a, b) => Math.hypot((lm[a].x - lm[b].x) * w, (lm[a].y - lm[b].y) * h, ((lm[a].z || 0) - (lm[b].z || 0)) * w), eyes = d(33, 263) || 1;
    const gap = d(13, 14) / eyes, wid = d(61, 291) / eyes; this.raw = { gap, wid };
    // the resting width of these lips is learnt while the mouth is nearly closed
    if (!this.rest) this.rest = Math.min(0.64, Math.max(0.46, wid)); else if (gap < 0.04) this.rest = Math.min(0.64, Math.max(0.46, this.rest + (wid - this.rest) * 0.01));
    const c = v => Math.min(1, Math.max(0, v)), t = { 'M.open': c((gap - 0.02) / 0.24), 'M.wide': c(0.45 + (wid - this.rest) / (wid > this.rest ? 0.22 : 0.3)) };
    for (const k in t) { const v = this.val[k] ?? t[k]; this.val[k] = v + (t[k] - v) * 0.65; }
  }
  vowel() { return vowel(this.val['M.open'] || 0, this.val['M.wide'] ?? 0.45); }
  // the lips and the vowel they make, over the camera picture
  draw(c, P, s, flip) {
    const lm = this.lm; if (!lm) return; c.save(); c.lineJoin = 'round';
    for (const [ix, col, lw] of [[OUT, '#ff7eb6', 3], [IN, '#fff', 2]]) { c.beginPath(); ix.forEach((i, k) => { const [x, y] = P(lm[i]); k ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.lineWidth = lw * s; c.strokeStyle = col; c.stroke(); }
    const [x, y] = P(lm[291]), [x2] = P(lm[61]), v = this.vowel(); if (v !== '·') { c.translate(Math.max(x, x2) + (flip ? 0 : 1) * 20 * s, y); if (flip) c.scale(-1, 1); c.font = `900 ${44 * s}px "Big Shoulders Display",Impact,sans-serif`; c.textAlign = flip ? 'right' : 'left'; c.textBaseline = 'middle'; c.lineWidth = 6 * s; c.strokeStyle = '#000b'; c.strokeText(v, 0, 0); c.fillStyle = '#ff7eb6'; c.fillText(v, 0, 0); }
    c.restore();
  }
}
