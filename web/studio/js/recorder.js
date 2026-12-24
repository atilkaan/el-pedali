// Video recorder: draws camera + overlay on a canvas and records it with the audio mix.
export const SHAPES = { dik: [720, 1280], yatay: [1280, 720] };
// H.264 level 4.0 fits 720p; AAC first because Instagram and WhatsApp expect it
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D0028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export class Recorder {
  constructor() { this.cvs = document.createElement('canvas'); this.ctx = this.cvs.getContext('2d', { alpha: false }); this.rec = null; this.t0 = 0; this.last = 0; this.bad = new Set(); this.thumb = ''; }
  get on() { return !!this.rec; }
  get seconds() { return this.rec ? (performance.now() - this.t0) / 1000 : 0; }
  // Returns a promise of { blob, sec, thumb, type, failed } that settles when the recording ends, for whatever reason
  start(audio, shape = 'dik') {
    if (!window.MediaRecorder || !this.cvs.captureStream) throw new Error('unsupported');
    [this.cvs.width, this.cvs.height] = SHAPES[shape] || SHAPES.dik; this.ctx.fillStyle = '#000'; this.ctx.fillRect(0, 0, this.cvs.width, this.cvs.height);
    const vs = this.cvs.captureStream(30), stream = new MediaStream([...vs.getVideoTracks(), ...(audio?.getAudioTracks() || [])]), chunks = []; let r = null, type = '', error = null;
    for (const mimeType of TYPES) {
      if (this.bad.has(mimeType) || !MediaRecorder.isTypeSupported(mimeType)) continue;
      try { r = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6e6, audioBitsPerSecond: 192e3 }); type = mimeType; break; } catch {}
    }
    const free = () => vs.getTracks().forEach(t => t.stop()); if (!r) { free(); throw new Error('unsupported'); }
    r.ondataavailable = e => { if (e.data.size) chunks.push(e.data); }; r.onerror = e => { error = e.error || e; };
    const end = new Promise(ok => { r.onstop = () => {
      const sec = this.rec === r ? this.seconds : this.sec, blob = new Blob(chunks, { type: (r.mimeType || type || 'video/webm') }); if (this.rec === r) this.rec = null; free();
      const failed = !blob.size; if (failed || error) this.bad.add(type); ok({ blob, sec, thumb: this.thumb || this.shot(), type: blob.type, failed });
    }; });
    try { r.start(1000); } catch (e) { free(); throw e; }
    this.rec = r; this.t0 = performance.now(); this.last = 0; this.thumb = ''; return end;
  }
  stop() { const r = this.rec; if (!r) return; this.sec = this.seconds; this.rec = null; try { r.stop(); } catch {} }
  shot() { const { cvs } = this, k = 640 / Math.max(cvs.width, cvs.height), c = document.createElement('canvas'); c.width = cvs.width * k; c.height = cvs.height * k; c.getContext('2d').drawImage(cvs, 0, 0, c.width, c.height); try { return c.toDataURL('image/jpeg', 0.7); } catch { return ''; } }
  // one frame (30 a second, whatever the screen does): video cover-cropped to the shape, then the overlay callback
  frame(now, video, mirrored, overlay) {
    if (now - this.last < 30) return; this.last = now;
    const { ctx, cvs } = this, W = cvs.width, H = cvs.height;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const vw = video.videoWidth || 640, vh = video.videoHeight || 480, sc = Math.max(W / vw, H / vh);
    const dw = vw * sc, dh = vh * sc, ox = (W - dw) / 2, oy = (H - dh) / 2;
    if (video.readyState >= 2) { ctx.save(); if (mirrored) { ctx.translate(W, 0); ctx.scale(-1, 1); } ctx.drawImage(video, ox, oy, dw, dh); ctx.restore(); }
    overlay?.(ctx, W, H, p => [mirrored ? W - (ox + p.x * dw) : ox + p.x * dw, oy + p.y * dh]);
    if (!this.thumb && this.seconds > 1.5) this.thumb = this.shot();
  }
}
