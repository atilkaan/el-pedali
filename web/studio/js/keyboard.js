// Havada klavye: şeffaf klavye kamera görüntüsünün üstünde. Parmak ucu tuşa inince nota çalar (çok sesli),
// tuşların üstündeki WHAMMY bandında yana kaydırma = slide, dikey = perde eğme. Sol el: OKTAV / PITCH slider'ları.
// Tüm mantık "görsel piksel" uzayında (ekranda gördüğün yön); draw() kameradan bu uzaya çevirir.
import { SOUNDS, SOUND_NAMES, SCALES, KEY_NAMES, midiName } from './solo.js';

const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const WHITE = [0, 2, 4, 5, 7, 9, 11], BLACK_AFTER = new Set([0, 1, 3, 4, 5]); // black key sits after white i%7 in this set
const TIPS = [4, 8, 12, 16, 20];

class Voice {
  constructor(ac, dest, def, midi, vel) {
    this.ac = ac; this.def = def; this.m = midi; const t = ac.currentTime;
    this.g = ac.createGain(); this.g.gain.value = 0; this.f = ac.createBiquadFilter(); this.f.type = 'lowpass'; this.f.Q.value = def.q;
    const [a, b] = def.cut; this.f.frequency.value = Math.min(16000, a * Math.pow(b / a, 0.4 + 0.5 * vel) * (1 + hz(midi) / 2000));
    this.g.connect(this.f).connect(dest);
    this.oscs = def.osc.map(([type, ratio, det, lv]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.detune.value = det; og.gain.value = lv; o.frequency.value = hz(midi) * ratio; o.connect(og).connect(this.g); o.start(t); return { o, ratio }; });
    this.g.gain.setTargetAtTime(0.32 * (0.4 + 0.6 * vel), t, Math.max(0.004, def.att));
  }
  setPitch(m, glide = 0.02) { if (Math.abs(m - this.m) < 0.005) return; this.m = m; const t = this.ac.currentTime; for (const { o, ratio } of this.oscs) o.frequency.setTargetAtTime(hz(m) * ratio, t, glide); }
  release(fast = false) {
    const t = this.ac.currentTime, tc = fast ? 0.01 : Math.max(0.03, this.def.rel / 3); this.g.gain.cancelScheduledValues(t); this.g.gain.setTargetAtTime(0, t, tc);
    setTimeout(() => { this.oscs.forEach(x => { try { x.o.stop(); } catch {} }); try { this.g.disconnect(); this.f.disconnect(); } catch {} }, tc * 1000 * 6 + 80);
  }
}

export function initKeyboard({ S, save, eng, hands, $, toast }) {
  S.kb = { oct: 0, pitch: 0, sound: 'lead', level: 0.7, bend: 4, dir: -1, height: 0.26, opacity: 0.35, lock: 'off', key: 0, viaFx: true, ...S.kb };
  const WN = 15; let out = null, voices = 0; const held = new Map(), lastSeen = new Map(), lastZone = new Map(), prevY = new Map(), grab = {}, pinchOn = {};
  let L = null, flash = {}, lastT = performance.now();

  const base = () => 48 + 12 * S.kb.oct + S.kb.pitch;
  function layout(w, h, dpr) {
    const kbX0 = Math.max(w * 0.13, 16 * dpr + 2 * Math.max(34 * dpr, w * 0.045) + 16 * dpr), kbX1 = w * 0.975, kbH = h * S.kb.height, kbTop = h - 14 * dpr - kbH, bandH = h * 0.095, ww = (kbX1 - kbX0) / WN;
    const sw = Math.max(34 * dpr, w * 0.045), sl = [0, 1].map(i => ({ x: 8 * dpr + i * (sw + 8 * dpr), w: sw, y0: h * 0.2, y1: h * 0.72 }));
    L = { w, h, dpr, kbX0, kbX1, kbH, kbTop, bandTop: kbTop - bandH, bandH, ww, sl, bkH: kbH * 0.62, bkW: ww * 0.6 };
    return L;
  }
  const whiteMidi = i => base() + 12 * Math.floor(i / 7) + WHITE[i % 7];
  const blackList = () => { const a = []; for (let i = 0; i < WN - 1; i++) if (BLACK_AFTER.has(i % 7)) a.push({ i, midi: whiteMidi(i) + 1, x: L.kbX0 + (i + 1) * L.ww }); return a; };
  function snap(m) {
    if (S.kb.lock === 'off' || !SCALES[S.kb.lock]) return m;
    const iv = SCALES[S.kb.lock].iv.map(v => (v + S.kb.key) % 12); let best = m, d = 99;
    for (let k = -1; k <= 1; k++) for (const p of iv) { const c = Math.floor(m / 12) * 12 + 12 * k + p; if (Math.abs(c - m) < d) { d = Math.abs(c - m); best = c; } }
    return best;
  }
  function keyAt(x, y) {
    if (x < L.kbX0 || x > L.kbX1) return null;
    if (y < L.kbTop + L.bkH) for (const b of blackList()) if (Math.abs(x - b.x) < L.bkW / 2) return b.midi;
    const i = Math.min(WN - 1, Math.floor((x - L.kbX0) / L.ww)); return whiteMidi(i);
  }
  // fractional pitch under x (white-key centres, linear in between) — used for slides
  function pitchAtX(x) {
    const f = Math.max(0, Math.min(WN - 1, (x - L.kbX0) / L.ww - 0.5)), i = Math.floor(f), j = Math.min(WN - 1, i + 1); return whiteMidi(i) + (whiteMidi(j) - whiteMidi(i)) * (f - i);
  }
  function noteOn(id, x, y, vel) {
    const m0 = keyAt(x, y); if (m0 == null || voices >= 10) return; const m = snap(m0);
    const v = new Voice(eng.ac, out, SOUNDS[S.kb.sound] || SOUNDS.lead, m, vel); voices++;
    held.set(id, { v, m0: m, x0: x, px0: pitchAtX(x), zone: 'key' }); flash[m % 120] = performance.now();
  }
  function noteOff(id, fast) { const s = held.get(id); if (!s) return; s.v.release(fast); held.delete(id); voices--; }
  // tips: [{ id, x, y }] in visual px (x to the right on screen, y down)
  function processTips(tips, now = performance.now()) {
    if (!L || !out) return; const dt = Math.max(0.001, (now - lastT) / 1000); lastT = now;
    for (const t of tips) {
      lastSeen.set(t.id, now); const zone = t.y >= L.kbTop ? 'key' : t.y >= L.bandTop ? 'band' : 'air', pz = lastZone.get(t.id), py = prevY.get(t.id);
      const s = held.get(t.id);
      if (!s) { if (zone === 'key' && pz && pz !== 'key') noteOn(t.id, t.x, t.y, Math.max(0.35, Math.min(1, 0.35 + ((t.y - (py ?? t.y)) / dt / L.h) * 0.3))); }
      else if (zone === 'air') noteOff(t.id);
      else if (zone === 'band') {
        const f = Math.max(0, Math.min(1, (L.kbTop - t.y) / L.bandH)), slide = pitchAtX(t.x) - s.px0;
        s.v.setPitch(s.m0 + slide + S.kb.dir * S.kb.bend * f, 0.025); s.zone = 'band';
      } else if (s.zone === 'band') { s.v.setPitch(s.m0, 0.06); s.zone = 'key'; }
      lastZone.set(t.id, zone); prevY.set(t.id, t.y);
    }
    for (const [id, ts] of lastSeen) if (now - ts > (S.kb.lostMs || 350)) { noteOff(id); lastSeen.delete(id); lastZone.delete(id); prevY.delete(id); }
  }
  function sliders(pts, now) { // pts: {L:{x,y,pinch}} left hand pinch grabs OKTAV/PITCH
    const p = pts.L; if (!p) { grab.id = null; pinchOn.L = false; return; }
    if (!pinchOn.L && p.pinch < 0.35) { pinchOn.L = true; grab.id = L.sl.findIndex(s => p.x > s.x - s.w * 0.6 && p.x < s.x + s.w * 1.6 && p.y > s.y0 - L.h * 0.05 && p.y < s.y1 + L.h * 0.05); if (grab.id < 0) grab.id = null; }
    else if (pinchOn.L && p.pinch > 0.55) { pinchOn.L = false; grab.id = null; }
    if (grab.id == null) return; const s = L.sl[grab.id], f = Math.max(0, Math.min(1, 1 - (p.y - s.y0) / (s.y1 - s.y0)));
    if (grab.id === 0) S.kb.oct = Math.round(-3 + 6 * f); else S.kb.pitch = Math.round(-12 + 24 * f);
    syncUi(); save();
  }
  function syncUi() { $('kbOct').value = S.kb.oct; $('kbPitch').value = S.kb.pitch; $('kbOctV').textContent = (S.kb.oct > 0 ? '+' : '') + S.kb.oct; $('kbPitchV').textContent = (S.kb.pitch > 0 ? '+' : '') + S.kb.pitch; }

  // ---------- drawing (camera overlay) ----------
  function draw(c, P, w, h, dpr, flip) {
    if (S.tab !== 'kb') { if (held.size) panic(); return; }
    layout(w, h, dpr); const now = performance.now();
    const vx = x => flip ? w - x : x, rx = (x, rw) => flip ? w - x - rw : x; // visual → canvas
    const label = (t, x, y, col) => { c.save(); c.translate(vx(x), y); if (flip) c.scale(-1, 1); c.textAlign = 'center'; c.fillStyle = col; c.fillText(t, 0, 0); c.restore(); };
    const R = (x, y, rw, rh) => c.fillRect(rx(x, rw), y, rw, rh), Sx = (x, y, rw, rh) => c.strokeRect(rx(x, rw), y, rw, rh);
    const litNow = m => held.size && [...held.values()].some(s => Math.round(s.m0) === m) || now - (flash[m % 120] || 0) < 120;
    const op = S.kb.opacity;
    // gather tips (visual px)
    const tips = [], pts = {};
    for (const hd of hands.lms) {
      const pt = P({ x: (hd.lm[4].x + hd.lm[8].x) / 2, y: (hd.lm[4].y + hd.lm[8].y) / 2 }); pts[hd.lab] = { x: vx(pt[0]), y: pt[1], pinch: hd.f.pinch };
      TIPS.forEach(ti => { const q = P(hd.lm[ti]); tips.push({ id: hd.lab + ti, x: vx(q[0]), y: q[1] }); });
    }
    sliders(pts, now);
    const playing = tips.filter(t => !(pinchOn.L && t.id[0] === 'L')); // grabbing hand does not play
    processTips(playing, now);
    // whammy band
    c.fillStyle = '#5be37d18'; R(L.kbX0, L.bandTop, L.kbX1 - L.kbX0, L.bandH); c.strokeStyle = '#5be37dcc'; c.lineWidth = 2 * dpr; c.setLineDash([8 * dpr, 6 * dpr]); Sx(L.kbX0, L.bandTop, L.kbX1 - L.kbX0, L.bandH); c.setLineDash([]);
    c.font = `700 ${12 * dpr}px "IBM Plex Sans",sans-serif`; label('WHAMMY  ↔ slide   ↕ eğ', (L.kbX0 + L.kbX1) / 2, L.bandTop + 15 * dpr, '#5be37d');
    // white keys
    for (let i = 0; i < WN; i++) {
      const m = whiteMidi(i), on = litNow(m), x = L.kbX0 + i * L.ww;
      c.fillStyle = on ? '#ff6b1acc' : `rgba(255,255,255,${op})`; R(x + 1, L.kbTop, L.ww - 2, L.kbH); c.strokeStyle = '#fffa'; c.lineWidth = dpr; Sx(x + 1, L.kbTop, L.ww - 2, L.kbH);
      c.font = `600 ${11 * dpr}px "IBM Plex Sans",sans-serif`; label(midiName(m), x + L.ww / 2, L.kbTop + L.kbH - 8 * dpr, '#fff');
    }
    for (const b of blackList()) { c.fillStyle = litNow(b.midi) ? '#ff6b1aee' : 'rgba(0,0,0,0.62)'; R(b.x - L.bkW / 2, L.kbTop, L.bkW, L.bkH); }
    // sliders
    c.font = `700 ${10 * dpr}px "IBM Plex Sans",sans-serif`;
    [['OKTAV', (S.kb.oct + 3) / 6, (S.kb.oct > 0 ? '+' : '') + S.kb.oct], ['PITCH', (S.kb.pitch + 12) / 24, (S.kb.pitch > 0 ? '+' : '') + S.kb.pitch]].forEach(([nm, f, val], i) => {
      const s = L.sl[i]; c.fillStyle = '#000a'; R(s.x, s.y0, s.w, s.y1 - s.y0); c.strokeStyle = grab.id === i ? '#5be37d' : '#fff7'; c.lineWidth = 2 * dpr; Sx(s.x, s.y0, s.w, s.y1 - s.y0);
      c.fillStyle = grab.id === i ? '#5be37d99' : '#ff6b1a88'; const fy = s.y1 - f * (s.y1 - s.y0); R(s.x, fy, s.w, s.y1 - fy);
      c.fillStyle = '#fff'; R(s.x - 2 * dpr, fy - 2 * dpr, s.w + 4 * dpr, 4 * dpr);
      label(nm, s.x + s.w / 2, s.y0 - 8 * dpr, '#fff'); c.font = `900 ${20 * dpr}px "Big Shoulders Display",sans-serif`; label(val, s.x + s.w / 2, fy - 8 * dpr, '#fff'); c.font = `700 ${10 * dpr}px "IBM Plex Sans",sans-serif`;
    });
    // fingertips
    for (const t of tips) { const h2 = held.has(t.id); c.fillStyle = h2 ? '#5be37d' : '#ffffffcc'; c.beginPath(); c.arc(vx(t.x), t.y, (h2 ? 9 : 6) * dpr, 0, 7); c.fill(); }
  }
  // ---------- audio / keyboard fallback ----------
  function start() { out = eng.ac.createGain(); out.gain.value = S.kb.level; route(); }
  function route() { if (!out) return; out.disconnect(); out.connect(S.kb.viaFx ? eng.chainIn : eng.master); }
  function panic() { for (const id of [...held.keys()]) noteOff(id, true); lastSeen.clear(); lastZone.clear(); }
  const PIANO = 'awsedftgyhujkolp;'; const pk = {};
  addEventListener('keydown', e => {
    if (S.tab !== 'kb' || !out || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,select,textarea')) return;
    const i = PIANO.indexOf(e.key.toLowerCase()); if (i < 0) return; const m = snap(base() + i); if (pk[i] || voices >= 10) return;
    pk[i] = new Voice(eng.ac, out, SOUNDS[S.kb.sound] || SOUNDS.lead, m, 0.8); voices++; flash[m % 120] = performance.now();
  });
  addEventListener('keyup', e => { const i = PIANO.indexOf(e.key.toLowerCase()); if (i >= 0 && pk[i]) { pk[i].release(); pk[i] = null; voices--; } });
  // ---------- UI ----------
  $('kbSound').innerHTML = Object.entries(SOUND_NAMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  $('kbLock').innerHTML = '<option value="off">Kapalı (tüm notalar)</option>' + Object.entries(SCALES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
  $('kbKey').innerHTML = KEY_NAMES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
  const bindK = (id, key, conv = v => v, after) => { const el = $(id); if (el.type === 'checkbox') el.checked = S.kb[key]; else el.value = S.kb[key]; el.oninput = el.onchange = () => { S.kb[key] = conv(el.type === 'checkbox' ? el.checked : el.value); save(); after?.(); syncUi(); }; };
  bindK('kbSound', 'sound'); bindK('kbLevel', 'level', Number, () => { if (out) out.gain.value = S.kb.level; }); bindK('kbOct', 'oct', Number); bindK('kbPitch', 'pitch', Number);
  bindK('kbBend', 'bend', Number); bindK('kbDir', 'dir', Number); bindK('kbHeight', 'height', Number); bindK('kbOpacity', 'opacity', Number);
  bindK('kbLock', 'lock'); bindK('kbKey', 'key', Number); bindK('kbFx', 'viaFx', v => v, route); syncUi();
  return { dbg: () => ({ z: [...lastZone], s: [...lastSeen].map(([k, v]) => [k, Math.round(performance.now() - v)]), voices }), start, draw, panic, processTips, layout, sliders, get held() { return held; }, get voices() { return voices; }, get L() { return L; }, keyAt, pitchAtX, snap, base };
}
