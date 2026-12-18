// Vertical 9:16 video recorder: draws camera + overlay on a canvas and records it with the audio mix.
export class Recorder {
  constructor() {
    this.cvs = document.createElement('canvas'); this.cvs.width = 720; this.cvs.height = 1280;
    this.ctx = this.cvs.getContext('2d'); this.rec = null; this.chunks = []; this.t0 = 0;
  }
  get on() { return !!this.rec; }
  mime() {
    const c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    return c.find(m => window.MediaRecorder?.isTypeSupported?.(m)) || '';
  }
  start(audioStream) {
    const vs = this.cvs.captureStream(30);
    const tracks = [...vs.getVideoTracks(), ...(audioStream?.getAudioTracks() || [])];
    const mimeType = this.mime();
    this.rec = new MediaRecorder(new MediaStream(tracks), { mimeType, videoBitsPerSecond: 6e6, audioBitsPerSecond: 192e3 });
    this.chunks = []; this.rec.ondataavailable = e => e.data.size && this.chunks.push(e.data);
    this.rec.start(500); this.t0 = performance.now();
  }
  stop() {
    return new Promise(res => {
      const r = this.rec; if (!r) return res(null);
      r.onstop = () => { const type = r.mimeType || 'video/webm'; res(new Blob(this.chunks, { type })); };
      r.stop(); this.rec = null;
    });
  }
  // draw one frame: video cover-cropped to 9:16, then the overlay callback
  frame(video, mirrored, overlay) {
    const { ctx, cvs } = this, W = cvs.width, H = cvs.height;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const vw = video.videoWidth || 640, vh = video.videoHeight || 480, sc = Math.max(W / vw, H / vh);
    const dw = vw * sc, dh = vh * sc, ox = (W - dw) / 2, oy = (H - dh) / 2;
    ctx.save(); if (mirrored) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, ox, oy, dw, dh); ctx.restore();
    overlay(ctx, W, H, p => [mirrored ? W - (ox + p.x * dw) : ox + p.x * dw, oy + p.y * dh]);
  }
  get seconds() { return this.rec ? (performance.now() - this.t0) / 1000 : 0; }
}
