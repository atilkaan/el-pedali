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

class Bank {
  constructor() {
    let m = {}; try { m = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
    this.sounds = m.sounds || [];            // {id,name,root,loop,pitch,att,rel,gain}
    this.pack = m.pack || null;              // {name, roles:{role:[fileId]}}
    this.drumOn = !!m.drumOn;
    this.bufs = new Map(); this.kit = new Map(); this.rr = {}; this.onChange = null; this.ac = null; this.drums = null;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ sounds: this.sounds, pack: this.pack, drumOn: this.drumOn })); } catch {} this.onChange?.(); }
  attach(ac, drums) { this.ac = ac; this.drums = drums; if (drums) drums.bank = this; this.loadAll(); }
  async loadAll() {
    const ac = this.ac; if (!ac) return;
    for (const s of this.sounds) if (!this.bufs.has(s.id)) { try { this.bufs.set(s.id, await loadBuffer(ac, s.id)); } catch {} }
    this.kit = new Map();
    for (const [role, ids] of Object.entries(this.pack?.roles || {})) { const arr = []; for (const id of ids) { try { arr.push(await loadBuffer(ac, id)); } catch {} } if (arr.length) this.kit.set(role, arr); }
    this.onChange?.();
  }
  // ---- sounds
  async addSounds(files) {
    let n = 0;
    for (const f of files) {
      const id = 'snd-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name = f.name.replace(/\.[a-z0-9]+$/i, '');
      await putFile(id, f, f.name); this.sounds.push({ id, name, root: guessRoot(f.name), loop: true, pitch: true, att: 0.08, rel: 0.5, gain: 1 }); n++;
    }
    this.save(); await this.loadAll(); return n;
  }
  async removeSound(id) { this.sounds = this.sounds.filter(s => s.id !== id); this.bufs.delete(id); await delFile(id); this.save(); }
  // one pitched note of a user sound; null when it is not ready (caller falls back to the built-in synth)
  note(ac, out, id, m, when, dur, vel, gain = 1) {
    const s = this.sounds.find(x => x.id === id), buf = this.bufs.get(id); if (!s || !buf) { this.ac ||= ac; this.loadAll(); return null; }
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = buf; src.loop = !!s.loop; src.playbackRate.value = s.pitch ? Math.pow(2, (m - s.root) / 12) : 1;
    const peak = 0.45 * vel * gain * (s.gain ?? 1), att = Math.max(0.004, s.att), rel = Math.max(0.03, s.rel);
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
  const row = s => `<div class="bkrow" data-id="${s.id}"><b>${esc(s.name)}</b><label>Kök nota <select class="bkRoot">${Array.from({ length: 73 }, (_, i) => 24 + i).map(m => `<option value="${m}"${m === s.root ? ' selected' : ''}>${midiLabel(m)}</option>`).join('')}</select></label><label class="check"><input type="checkbox" class="bkLoop"${s.loop ? ' checked' : ''}> Döngü</label><label class="check"><input type="checkbox" class="bkPitch"${s.pitch ? ' checked' : ''}> Akora göre perdele</label><label>Giriş <input type="range" class="bkAtt" min="0.005" max="1" step="0.005" value="${s.att}"></label><label>Çıkış <input type="range" class="bkRel" min="0.03" max="2" step="0.01" value="${s.rel}"></label><button class="bkTest">▶ Dene</button><button class="bkDel" aria-label="Sil">🗑</button></div>`;
  function paint() {
    $('bkList').innerHTML = bank.sounds.map(row).join('') || '<p class="small">Henüz ses yok. "Ses yükle" ile bir pad/ses dosyası ekle (wav, mp3, m4a, ogg).</p>';
    const kit = bank.pack; $('bkKit').innerHTML = kit ? `<p class="small"><b>${esc(kit.name)}</b>: ` + Object.keys(ROLES).map(r => { const n = kit.roles[r]?.length || 0; return `<span class="bkpill${n ? ' on' : ''}" title="${USED.has(r) ? 'şu an kullanılıyor' : 'saklı; ritimlerde henüz çalınmıyor'}">${ROLES[r]}${n ? ' ×' + n : ''}</span>`; }).join(' ') + '</p>' : '<p class="small">Henüz davul paketi yok.</p>';
    $('bkDrumOn').checked = bank.drumOn; $('bkDrumOn').disabled = !kit; $('bkClear').hidden = !kit;
  }
  bank.onChange = () => { paint(); root.dispatchEvent(new CustomEvent('bankchange')); };
  paint();
  $('bkAdd').onclick = () => $('bkFile').click();
  $('bkFile').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; try { const n = await bank.addSounds(fs); toast(`${n} ses eklendi`); } catch (er) { toast('Yüklenemedi: ' + er.message); } };
  $('bkList').addEventListener('change', e => {
    const r = e.target.closest('.bkrow'); if (!r) return; const s = bank.sounds.find(x => x.id === r.dataset.id); if (!s) return;
    if (e.target.matches('.bkRoot')) s.root = +e.target.value; else if (e.target.matches('.bkLoop')) s.loop = e.target.checked; else if (e.target.matches('.bkPitch')) s.pitch = e.target.checked; else if (e.target.matches('.bkAtt')) s.att = +e.target.value; else if (e.target.matches('.bkRel')) s.rel = +e.target.value; bank.save();
  });
  $('bkList').addEventListener('click', async e => {
    const r = e.target.closest('.bkrow'); if (!r) return; const id = r.dataset.id;
    if (e.target.closest('.bkDel')) { if (confirm('Bu ses silinsin mi?')) await bank.removeSound(id); }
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
