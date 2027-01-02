// Ses bankası: kullanıcının kendi sesleri (altyapı/pad) ve davul paketi. Dosyalar sadece bu cihazın tarayıcısında (IndexedDB) durur.
import { putFile, getFile, delFile, loadBuffer } from './store.js';

const KEY = 'elpedali-bank';
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const midiLabel = m => NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
export const ROLES = { kick: 'Kick', snare: 'Snare', hihat: 'Hi-hat (kapalı)', openhat: 'Hi-hat (açık)', rim: 'Rim / side stick', clap: 'Clap', crash: 'Crash', ride: 'Ride', tom_low: 'Tom (alçak)', tom_mid: 'Tom (orta)', tom_high: 'Tom (tiz)' };
// which roles the built-in grooves play today (others are stored for later)
export const USED = new Set(['kick', 'snare', 'hihat', 'openhat', 'rim', 'crash']);

// "kick_02.wav", "Snare 1.mp3", "HH open.wav" … → role
export function drumRole(file) {
  const n = file.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[-_.\s]+/g, ' ').trim();
  if (/\b(open|oh|openhat|ohat|hho)\b/.test(n) && /(hat|hh|oh|open)/.test(n)) return 'openhat';
  if (/(hihat|hi hat|hat|hh|closed|chat)/.test(n)) return 'hihat';
  if (/(kick|\bbd\b|bassdrum|bass drum|\bkd\b)/.test(n)) return 'kick';
  if (/(rim|side ?stick|stick)/.test(n)) return 'rim';
  if (/(snare|\bsd\b|snr)/.test(n)) return 'snare';
  if (/(clap|\bcp\b)/.test(n)) return 'clap';
  if (/crash/.test(n)) return 'crash';
  if (/ride/.test(n)) return 'ride';
  if (/(tom|floor)/.test(n)) return /(low|floor|lo\b)/.test(n) ? 'tom_low' : /(high|hi\b|tiz)/.test(n) ? 'tom_high' : 'tom_mid';
  return null;
}
// pitch guess from names like "Pad_C3.wav", "warm A#2"
function guessRoot(name) { const m = /(?:^|[\s_\-.])([A-G])([#b]?)(-?\d)(?:[\s_\-.]|$)/.exec(name.replace(/\.[a-z0-9]+$/i, '')); if (!m) return 60; return Math.max(24, Math.min(96, 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0))); }

// minimal .zip reader (stored / deflate) so a whole pack can be loaded in one file
async function unzip(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), td = new TextDecoder();
  let e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('zip okunamadı');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = [];
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = td.decode(buf.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
    if (name.endsWith('/') || name.includes('__MACOSX') || /(^|\/)\./.test(name)) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = buf.subarray(start, start + cs);
    let data = raw; if (method === 8) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); else if (method !== 0) continue;
    out.push({ name: name.split('/').pop(), blob: new Blob([data]) });
  }
  return out;
}


// ---- pad mode: find the steadiest stretch of a sound and bake a seamless (cross-faded) loop so it can sustain forever
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
// returns {a,b,F (seconds), root (midi)} — loop = [a,b], F = cross-fade length, the cross-fade reads the F seconds before a
export function findLoop(buf) {
  const sr = buf.sampleRate, ch0 = buf.getChannelData(0), ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0, dec = Math.max(1, Math.round(sr / 11025)), rate = sr / dec;
  const N = 2048, hop = N, nb = 36, frames = Math.floor(buf.length / dec / hop) - 1, fdur = hop / rate;
  const feats = [], chroma = [], rms = [], re = new Float64Array(N), im = new Float64Array(N), win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)), sum = new Float64Array(N / 2);
  for (let f = 0; f < frames; f++) {
    let e = 0; for (let i = 0; i < N; i++) { let v = 0; for (let d = 0; d < dec; d++) { const k = (f * hop + i) * dec + d; v += (ch0[k] + ch1[k]) / 2; } v /= dec; re[i] = v * win[i]; im[i] = 0; e += v * v; }
    rms.push(Math.sqrt(e / N)); fft(re, im);
    const bands = new Float64Array(nb), ch = new Float64Array(12);
    for (let k = 1; k < N / 2; k++) {
      const fr = k * rate / N, mag = Math.hypot(re[k], im[k]); sum[k] += mag; if (fr < 55 || fr > 3500) continue; const mag2 = mag * mag;
      bands[Math.min(nb - 1, Math.floor(Math.log2(fr / 55) / Math.log2(3500 / 55) * nb))] += mag;
      if (fr < 1800) ch[((Math.round(69 + 12 * Math.log2(fr / 440)) % 12) + 12) % 12] += mag2;
    }
    feats.push(bands.map(b => Math.log1p(b * 50))); chroma.push(ch);
  }
  const med = [...rms].sort((a, b) => a - b)[Math.floor(rms.length * 0.6)] || 1e-4, ok = rms.map(r => r > med * 0.3);
  const total = buf.duration, F = Math.max(0.12, Math.min(1.5, total * 0.2)), segSec = Math.min(8, Math.max(total * 0.6, F * 3)), nf = Math.max(4, Math.min(frames - 1, Math.round(segSec / fdur)));
  let best = null; const dist = (p, q) => { let d = 0; for (let i = 0; i < nb; i++) d += (p[i] - q[i]) ** 2; return Math.sqrt(d); };
  for (let s = Math.floor(frames * 0.03); s + nf <= frames; s += 2) {
    let bad = false; for (let t = s; t < s + nf; t++) if (!ok[t]) { bad = true; break; } if (bad) continue;
    const mean = new Float64Array(nb), cm = new Float64Array(12); let flux = 0, r0 = 0;
    for (let t = s; t < s + nf; t++) { for (let i = 0; i < nb; i++) mean[i] += feats[t][i] / nf; for (let i = 0; i < 12; i++) cm[i] += chroma[t][i]; if (t > s) flux += dist(feats[t], feats[t - 1]); r0 += rms[t] / nf; }
    let drift = 0, rv = 0; for (let t = s; t < s + nf; t++) { drift += dist(feats[t], mean) / nf; rv += (rms[t] / r0 - 1) ** 2 / nf; }
    const cs = cm.reduce((a, b) => a + b, 0) || 1, peak = Math.max(...cm) / cs, score = flux / nf + 1.5 * drift + 4 * Math.sqrt(rv) + 2 * (1 - peak);
    if (!best || score < best.score) best = { score, s, cm };
  }
  if (!best) best = { s: 0, cm: new Float64Array(12), score: 0 };
  const t0 = best.s * fdur, t1 = Math.min(total, t0 + nf * fdur), a = Math.min(t1 - F * 2, t0 + F), b = t1;
  // root: strongest low pitch in the chosen stretch
  let pk = 0, pm = 60, poly = 1; { const f0 = best.s, mean = new Float64Array(N / 2); for (let f = f0; f < Math.min(frames, f0 + nf); f++) { for (let i = 0; i < N; i++) { let v = 0; for (let d = 0; d < dec; d++) v += ch0[(f * hop + i) * dec + d]; re[i] = v / dec * win[i]; im[i] = 0; } fft(re, im); for (let k = 1; k < N / 2; k++) mean[k] += Math.hypot(re[k], im[k]); }
    const cs = best.cm.reduce((a, b) => a + b, 0) || 1, pc = best.cm.indexOf(Math.max(...best.cm)); poly = [...best.cm].filter(v => v / cs >= 0.12).length;
    for (let k = 1; k < N / 2; k++) { const fr = k * rate / N, md = Math.round(69 + 12 * Math.log2(fr / 440)); if (fr > 60 && fr < 700 && ((md % 12) + 12) % 12 === pc && mean[k] > pk) { pk = mean[k]; pm = md; } } }
  return { v: 2, a: Math.max(F, a), b, F, root: Math.max(24, Math.min(96, pm)), poly };
}
// cross-faded loop buffer: out = x[a-F .. b]; its last F seconds fade into x[a-F .. a], so wrapping from the end to loopStart (= F) is seamless
export function bakeLoop(ac, buf, seg) {
  const sr = buf.sampleRate, A = Math.round(seg.a * sr), B = Math.min(buf.length, Math.round(seg.b * sr)), F = Math.min(Math.round(seg.F * sr), A, Math.floor((B - A) / 2)), start = A - F, len = B - start;
  const out = ac.createBuffer(buf.numberOfChannels, len, sr);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const x = buf.getChannelData(c), y = out.getChannelData(c); y.set(x.subarray(start, B));
    for (let i = 0; i < F; i++) { const th = (i + 0.5) / F * Math.PI / 2; y[len - F + i] = x[B - F + i] * Math.cos(th) + x[A - F + i] * Math.sin(th); }
  }
  return { buf: out, loopStart: F / sr, loopEnd: len / sr };
}

class Bank {
  constructor() {
    let m = {}; try { m = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
    this.sounds = m.sounds || [];            // {id,name,root,loop,pitch,att,rel,gain}
    this.pack = m.pack || null;              // {name, roles:{role:[fileId]}}
    this.drumOn = !!m.drumOn;
    this.bufs = new Map(); this.kit = new Map(); this.rr = {}; this.onChange = null; this.ac = null; this.drums = null;
  }
  save(quiet) { try { localStorage.setItem(KEY, JSON.stringify({ sounds: this.sounds, pack: this.pack, drumOn: this.drumOn })); } catch {} if (!quiet) this.onChange?.(); }
  attach(ac, drums) { this.ac = ac; this.drums = drums; if (drums) drums.bank = this; this.loadAll(); }
  async loadAll() {
    const ac = this.ac; if (!ac) return;
    for (const s of this.sounds) if (!this.bufs.has(s.id)) {
      try {
        const raw = await loadBuffer(ac, s.id);
        if (s.loop && s.auto !== false) { if (!s.seg || s.seg.v !== 2) { s.seg = findLoop(raw); if (!s.rootSet) s.root = s.seg.root; if (s.mode == null || s.modeAuto !== false) { s.mode = s.seg.poly >= 3 ? 'root' : 'notes'; s.modeAuto = true; } this.save(true); } this.bufs.set(s.id, { ...bakeLoop(ac, raw, s.seg), baked: true }); }
        else this.bufs.set(s.id, { buf: raw, loopStart: 0, loopEnd: 0 });
      } catch {}
    }
    this.kit = new Map();
    for (const [role, ids] of Object.entries(this.pack?.roles || {})) { const arr = []; for (const id of ids) { try { arr.push(await loadBuffer(ac, id)); } catch {} } if (arr.length) this.kit.set(role, arr); }
    this.onChange?.();
  }
  // ---- sounds
  async addSounds(files, more = {}) {
    const ids = [];
    for (const f of files) {
      const id = 'snd-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name = f.name.replace(/\.[a-z0-9]+$/i, '');
      await putFile(id, f, f.name); this.sounds.push({ id, name, root: guessRoot(f.name), rootSet: /(?:^|[\s_\-.])[A-G][#b]?-?\d(?:[\s_\-.]|\.|$)/.test(f.name), loop: true, auto: true, pitch: true, att: 0.35, rel: 0.7, gain: 1, ...more }); ids.push(id);
    }
    this.save(); const p = this.loadAll(); this.lastAdded = ids; await p; return ids;
  }
  async removeSound(id) { this.sounds = this.sounds.filter(s => s.id !== id); this.bufs.delete(id); await delFile(id); this.save(); }
  // one pitched note of a user sound; null when it is not ready (caller falls back to the built-in synth)
  note(ac, out, id, m, when, dur, vel, gain = 1, env = null) { // env: { att, rel } instead of the sound's own
    const s = this.sounds.find(x => x.id === id), buf = this.bufs.get(id); if (!s || !buf) { this.ac ||= ac; this.loadAll(); return null; }
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = buf.buf; src.loop = !!s.loop; if (s.loop && buf.loopEnd) { src.loopStart = buf.loopStart; src.loopEnd = buf.loopEnd; } src.playbackRate.value = s.pitch ? Math.pow(2, (m - s.root) / 12 + (s.cents || 0) / 1200) : 1;
    const peak = 0.45 * vel * gain * (s.gain ?? 1), att = Math.max(0.004, env?.att ?? s.att), rel = Math.max(0.03, env?.rel ?? s.rel);
    g.gain.setValueAtTime(0, when); g.gain.setTargetAtTime(peak, when, att / 3); src.connect(g).connect(out); src.start(when);
    let ended = false; const kill = end => { try { src.stop(end); } catch {} src.onended = () => { try { g.disconnect(); } catch {} }; };
    const stop = (t, fast = false) => { if (ended) return; ended = true; const tc = fast ? 0.01 : rel / 3, tt = Math.max(t, ac.currentTime); g.gain.cancelScheduledValues(tt); g.gain.setValueAtTime(g.gain.value, tt); g.gain.setTargetAtTime(0, tt, tc); kill(tt + tc * 6 + 0.05); };
    if (dur != null) { ended = true; const tEnd = when + dur; g.gain.setTargetAtTime(0, tEnd, rel / 3); kill(tEnd + rel * 2 + 0.05); }
    return { stop };
  }
  preview(id) { const ac = this.ac; if (!ac) return false; const h = this.note(ac, this.drums?.out?.context ? ac.destination : ac.destination, id, 60, ac.currentTime + 0.02, 1.4, 1); return !!h; }
  // ---- drums
  async setPack(files, name) {
    const roles = {}, unknown = [];
    for (const f of files) { const r = drumRole(f.name); if (!r) { unknown.push(f.name); continue; } (roles[r] ||= []).push(f); }
    for (const ids of Object.values(this.pack?.roles || {})) for (const id of ids) await delFile(id);
    const meta = {}; let c = 0;
    for (const [r, list] of Object.entries(roles)) { list.sort((a, b) => a.name.localeCompare(b.name)); meta[r] = []; for (const f of list) { const id = `dk-${r}-${c++}`; await putFile(id, f.blob || f, f.name); meta[r].push(id); buffersDrop(id); } }
    this.pack = c ? { name: name || 'Davul paketim', roles: meta } : null; if (c) this.drumOn = true; this.save(); await this.loadAll(); return { count: c, unknown };
  }
  async clearPack() { for (const ids of Object.values(this.pack?.roles || {})) for (const id of ids) await delFile(id); this.pack = null; this.drumOn = false; this.kit = new Map(); this.save(); }
  // play a kit hit; false → caller uses the built-in synth voice
  hit(role, t, v) {
    if (!this.drumOn) return false; const arr = this.kit.get(role); if (!arr?.length || !this.ac) return false;
    const i = (this.rr[role] = ((this.rr[role] ?? -1) + 1) % arr.length), src = this.ac.createBufferSource(), g = this.ac.createGain();
    src.buffer = arr[i]; g.gain.value = Math.min(1.2, v * 0.95); src.connect(g).connect(this.drums.out); src.start(t); src.onended = () => { try { g.disconnect(); } catch {} }; return true;
  }
}
import { buffers } from './store.js';
const buffersDrop = id => buffers.delete(id);
export const bank = new Bank();

// ---- UI
export function initBankUI({ eng, $, toast, esc }) {
  const root = $('bkBox'); if (!root) return;
  const row = s => `<div class="bkrow" data-id="${esc(s.id)}"><b>${esc(s.name)}</b><label>Kök nota <select class="bkRoot">${Array.from({ length: 73 }, (_, i) => 24 + i).map(m => `<option value="${m}"${m === s.root ? ' selected' : ''}>${midiLabel(m)}</option>`).join('')}</select></label><label class="check" title="Sesin en durağan yerini bulur, dikişsiz döngüye alır: tuş basılı kaldığı sürece kesilmeden çalar"><input type="checkbox" class="bkLoop"${s.loop ? ' checked' : ''}> Sürekli (pad)</label><button class="bkRe" title="Döngü yerini yeniden bul">\ue041 Döngüyü yeniden bul</button>${s.seg ? `<small class="bkseg">döngü ${(+s.seg.a).toFixed(1)}–${(+s.seg.b).toFixed(1)} sn</small>` : ''}<label class="check"><input type="checkbox" class="bkPitch"${s.pitch ? ' checked' : ''}> Akora göre perdele</label><label>Çalma <select class="bkMode"><option value="notes"${s.mode !== 'root' ? ' selected' : ''}>Her akor notasını çal</option><option value="root"${s.mode === 'root' ? ' selected' : ''}>Sadece kök notayı çal (akor/doku sesi)</option></select></label><label>İnce ayar <input type="range" class="bkCents" min="-100" max="100" step="1" value="${+s.cents || 0}"><small>${s.cents || 0} cent</small></label><button class="bkRef" title="Kök notanın saf tonunu çalar; sesle karşılaştırıp kök notayı ayarla">\ue042 Kök notayı dinle</button><label>Giriş <input type="range" class="bkAtt" min="0.005" max="1" step="0.005" value="${+s.att || 0}"></label><label>Çıkış <input type="range" class="bkRel" min="0.03" max="2" step="0.01" value="${+s.rel || 0}"></label><button class="bkTest">\ue001 Dene</button><button class="bkDel" aria-label="Sil">\ue025</button></div>`;
  function paint() {
    $('bkList').innerHTML = bank.sounds.map(row).join('') || '<p class="small">Henüz ses yok. "Ses yükle" ile bir pad/ses dosyası ekle (wav, mp3, m4a, ogg).</p>';
    const kit = bank.pack; $('bkKit').innerHTML = kit ? `<p class="small"><b>${esc(kit.name)}</b>: ` + Object.keys(ROLES).map(r => { const n = kit.roles[r]?.length || 0; return `<span class="bkpill${n ? ' on' : ''}" title="${USED.has(r) ? 'şu an kullanılıyor' : 'saklı; ritimlerde henüz çalınmıyor'}">${ROLES[r]}${n ? ' ×' + n : ''}</span>`; }).join(' ') + '</p>' : '<p class="small">Henüz davul paketi yok.</p>';
    $('bkDrumOn').checked = bank.drumOn; $('bkDrumOn').disabled = !kit; $('bkClear').hidden = !kit;
  }
  bank.onChange = () => { paint(); root.dispatchEvent(new CustomEvent('bankchange')); };
  paint();
  $('bkAdd').onclick = () => $('bkFile').click();
  $('bkFile').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; try { const ids = await bank.addSounds(fs); root.dispatchEvent(new CustomEvent('soundadded', { detail: ids[ids.length - 1] })); toast(`${ids.length} ses eklendi`); } catch (er) { toast('Yüklenemedi: ' + er.message); } };
  $('bkList').addEventListener('change', e => {
    const r = e.target.closest('.bkrow'); if (!r) return; const s = bank.sounds.find(x => x.id === r.dataset.id); if (!s) return;
    if (e.target.matches('.bkRoot')) { s.root = +e.target.value; s.rootSet = true; } else if (e.target.matches('.bkMode')) { s.mode = e.target.value; s.modeAuto = false; } else if (e.target.matches('.bkCents')) { s.cents = +e.target.value; e.target.nextElementSibling.textContent = s.cents + ' cent'; } else if (e.target.matches('.bkLoop')) { s.loop = e.target.checked; bank.bufs.delete(s.id); bank.save(); bank.loadAll(); return; } else if (e.target.matches('.bkPitch')) s.pitch = e.target.checked; else if (e.target.matches('.bkAtt')) s.att = +e.target.value; else if (e.target.matches('.bkRel')) s.rel = +e.target.value; bank.save();
  });
  $('bkList').addEventListener('click', async e => {
    const r = e.target.closest('.bkrow'); if (!r) return; const id = r.dataset.id;
    if (e.target.closest('.bkRe')) { const s = bank.sounds.find(x => x.id === id); s.seg = null; bank.bufs.delete(id); bank.loadAll(); toast('Döngü yeniden aranıyor…'); }
    else if (e.target.closest('.bkDel')) { if (confirm('Bu ses silinsin mi?')) await bank.removeSound(id); }
    else if (e.target.closest('.bkRef')) { if (!eng.ac) { toast('Ses için önce Başlat'); return; } const s = bank.sounds.find(x => x.id === id), ac = eng.ac, o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + 0.02; o.frequency.value = 440 * Math.pow(2, (s.root - 69) / 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.05); g.gain.setTargetAtTime(0, t + 1.3, 0.1); o.connect(g).connect(eng.master); o.start(t); o.stop(t + 2); }
    else if (e.target.closest('.bkTest')) { if (!eng.ac) { toast('Ses için önce Başlat'); return; } bank.ac ||= eng.ac; const s = bank.sounds.find(x => x.id === id); await bank.loadAll(); const out = eng.master; bank.note(eng.ac, out, id, s.root, eng.ac.currentTime + 0.02, 1.6, 1); }
  });
  $('bkDrumAdd').onclick = () => $('bkDrumFile').click();
  $('bkDrumFile').onchange = async e => {
    const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return;
    try {
      let files = [], name = '';
      for (const f of fs) { if (/\.zip$/i.test(f.name)) { name = f.name.replace(/\.zip$/i, ''); files.push(...await unzip(f)); } else files.push(f); }
      const { count, unknown } = await bank.setPack(files, name);
      toast(count ? `Davul paketi yüklendi: ${count} ses` + (unknown.length ? ` (${unknown.length} dosya tanınmadı)` : '') : 'Dosya adlarından davul sesi tanınmadı: aşağıdaki isimlendirmeye bak');
      if (unknown.length) $('bkUnknown').textContent = 'Tanınmayan dosyalar: ' + unknown.slice(0, 12).join(', ') + (unknown.length > 12 ? ' …' : ''); else $('bkUnknown').textContent = '';
    } catch (er) { toast('Paket okunamadı: ' + er.message); }
  };
  $('bkDrumOn').onchange = e => { bank.drumOn = e.target.checked; bank.save(); };
  $('bkClear').onclick = async () => { if (confirm('Davul paketi silinsin mi?')) await bank.clearPack(); };
}
