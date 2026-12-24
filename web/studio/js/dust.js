// Star dust behind the moving hands. Only while a recording runs: over the camera picture on the screen and in the video itself.
// A slow phone gets fewer stars, so the hand tracking keeps its pace.
const MAX = 240, FEW = 110, COLS = { R: ['#ffd98a', '#fff3d6', '#ff9d4d'], L: ['#bfe0ff', '#ffffff', '#7fb8ff'] };
// where the dust falls from: the cursor in the palm and the finger tips. [landmark, amount]
const FROM = [[9, 1], [8, 0.8], [12, 0.4], [4, 0.4], [20, 0.3]];
const sprites = {};
function sprite(col) {
  return sprites[col] ||= (() => {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 64;
    let g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, col); g.addColorStop(0.16, col + 'b0'); g.addColorStop(0.5, col + '22'); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 2.6 : 25, a = i * Math.PI / 4; x.lineTo(32 + r * Math.cos(a), 32 + r * Math.sin(a)); } x.fill(); return c;
  })();
}
const rnd = (a, b) => a + Math.random() * (b - a);
export class Dust {
  constructor() { this.p = []; this.at = {}; this.gap = 30; this.last = 0; }
  clear() { this.p.length = 0; this.at = {}; }
  // hands: [{ lab, lm }], positions 0..1 of the camera picture; ratio = its width / height. The faster the hand, the more dust along its way
  emit(hands, now, ratio) {
    const seen = {}, gap = now - this.last; this.last = now; if (gap < 500) this.gap += (gap - this.gap) * 0.05; const max = this.gap > 45 ? FEW : MAX;
    for (const h of hands) for (const [i, amount] of FROM) {
      const k = h.lab + i, q = h.lm[i], o = this.at[k], old = o && now - o.t < 250 ? o : { x: q.x, y: q.y }, dx = q.x - old.x, dy = q.y - old.y, way = Math.hypot(dx * ratio, dy);
      seen[k] = { x: q.x, y: q.y, t: now }; if (way > 0.5) continue; // another hand took this place
      let n = way * 90 * amount + (i === 9 ? 0.35 : 0.08); n = Math.min(12, Math.floor(n) + (Math.random() < n % 1 ? 1 : 0));
      while (n-- > 0) { const f = Math.random(), a = rnd(0, 7), v = rnd(0.005, 0.05), cs = COLS[h.lab] || COLS.R; this.p.push({ t: now - f * 30, x: old.x + dx * f + rnd(-0.008, 0.008) / ratio, y: old.y + dy * f + rnd(-0.008, 0.008), vx: (Math.cos(a) * v) / ratio - dx * 0.4, vy: Math.sin(a) * v - dy * 0.4, life: rnd(700, 1700), size: rnd(0.35, 1) * (Math.random() < 0.15 ? 1.9 : 1), ph: rnd(0, 7), col: cs[Math.floor(Math.random() * cs.length)] }); }
    }
    this.at = seen; this.p = this.p.filter(s => now - s.t < s.life); if (this.p.length > max) this.p.splice(0, this.p.length - max);
  }
  draw(c, P, h, now) {
    if (!this.p.length) return; c.save(); c.globalCompositeOperation = 'lighter';
    for (const s of this.p) {
      const age = now - s.t, u = age / s.life; if (u < 0 || u >= 1) continue; const t = age / 1000, [x, y] = P({ x: s.x + s.vx * t, y: s.y + s.vy * t + 0.045 * t * t });
      const r = h * 0.03 * s.size * (1 - u * 0.65), a = (1 - u) * (0.55 + 0.45 * Math.sin(s.ph + age / 70)); if (a < 0.02) continue;
      c.globalAlpha = a; c.drawImage(sprite(s.col), x - r, y - r, r * 2, r * 2);
    }
    c.restore();
  }
}
