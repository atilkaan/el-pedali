// Standard MIDI files (.mid / .kar): reads notes, instruments and timed lyrics, and renders them to a WAV with real instrument samples
// (FluidR3_GM, CC BY 3.0, github.com/gleitz/midi-js-soundfonts). Drums are synthesised; without internet a simple tone replaces the samples.
const SF = ['https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/', 'https://raw.githubusercontent.com/gleitz/midi-js-soundfonts/gh-pages/FluidR3_GM/'], SR = 32000;
const GM = 'acoustic_grand_piano bright_acoustic_piano electric_grand_piano honkytonk_piano electric_piano_1 electric_piano_2 harpsichord clavinet celesta glockenspiel music_box vibraphone marimba xylophone tubular_bells dulcimer drawbar_organ percussive_organ rock_organ church_organ reed_organ accordion harmonica tango_accordion acoustic_guitar_nylon acoustic_guitar_steel electric_guitar_jazz electric_guitar_clean electric_guitar_muted overdriven_guitar distortion_guitar guitar_harmonics acoustic_bass electric_bass_finger electric_bass_pick fretless_bass slap_bass_1 slap_bass_2 synth_bass_1 synth_bass_2 violin viola cello contrabass tremolo_strings pizzicato_strings orchestral_harp timpani string_ensemble_1 string_ensemble_2 synth_strings_1 synth_strings_2 choir_aahs voice_oohs synth_choir orchestra_hit trumpet trombone tuba muted_trumpet french_horn brass_section synth_brass_1 synth_brass_2 soprano_sax alto_sax tenor_sax baritone_sax oboe english_horn bassoon clarinet piccolo flute recorder pan_flute blown_bottle shakuhachi whistle ocarina lead_1_square lead_2_sawtooth lead_3_calliope lead_4_chiff lead_5_charang lead_6_voice lead_7_fifths lead_8_bass__lead pad_1_new_age pad_2_warm pad_3_polysynth pad_4_choir pad_5_bowed pad_6_metallic pad_7_halo pad_8_sweep fx_1_rain fx_2_soundtrack fx_3_crystal fx_4_atmosphere fx_5_brightness fx_6_goblins fx_7_echoes fx_8_scifi sitar banjo shamisen koto kalimba bagpipe fiddle shanai tinkle_bell agogo steel_drums woodblock taiko_drum melodic_tom synth_drum reverse_cymbal guitar_fret_noise breath_noise seashore bird_tweet telephone_ring helicopter applause gunshot'.split(' ');
const FAMILY = ['Piyano', 'Çan', 'Org', 'Gitar', 'Bas', 'Yaylı', 'Yaylılar / koro', 'Bakır', 'Saksofon / klarnet', 'Flüt', 'Lead', 'Pad', 'Efekt', 'Etnik', 'Vurmalı', 'Efekt'];
const sustained = p => (p >= 16 && p < 24) || (p >= 40 && p < 45) || (p >= 48 && p < 55) || (p >= 56 && p < 104) || p === 109 || p === 110 || p === 111;

export function parseMidi(buf) {
  const v = new DataView(buf), str = (o, n) => String.fromCharCode(...new Uint8Array(buf, o, n)); let o = 0;
  if (str(0, 4) === 'RIFF') while (o < buf.byteLength - 4 && str(o, 4) !== 'MThd') o++; // .rmi wrapper
  if (buf.byteLength < o + 14 || str(o, 4) !== 'MThd') throw new Error('not midi');
  const nt = v.getUint16(o + 10), div = v.getUint16(o + 12); o += 8 + v.getUint32(o + 4); const ev = [], names = []; let seq = 0;
  for (let t = 0; t < nt && o + 8 <= buf.byteLength; t++) {
    const id = str(o, 4), end = Math.min(buf.byteLength, o + 8 + v.getUint32(o + 4)); o += 8; if (id !== 'MTrk') { o = end; t--; continue; }
    let tick = 0, run = 0; const vl = () => { let x = 0, b; do { b = v.getUint8(o++); x = x * 128 + (b & 127); } while (b & 128 && o < end); return x; };
    while (o < end) {
      tick += vl(); if (o >= end) break; let s = v.getUint8(o); if (s & 128) { o++; if (s < 0xf0) run = s; } else s = run;
      if (s === 0xff) { const ty = v.getUint8(o++), n = vl(), d = new Uint8Array(buf, o, Math.max(0, Math.min(n, end - o))); o += n; if (ty === 0x51 && n === 3) ev.push({ tick, seq: seq++, k: 'tempo', us: d[0] << 16 | d[1] << 8 | d[2] }); else if (ty === 1 || ty === 5) ev.push({ tick, seq: seq++, k: 'text', ty, d, tr: t }); else if (ty === 3) names[t] = d; else if (ty === 0x2f) break; }
      else if (s === 0xf0 || s === 0xf7) o += vl();
      else { const c = s & 15, h = s >> 4, a = v.getUint8(o++), b = h === 12 || h === 13 ? 0 : v.getUint8(o++); ev.push({ tick, seq: seq++, k: h === 9 && b ? 'on' : h === 8 || h === 9 ? 'off' : h === 11 ? 'cc' : h === 12 ? 'prog' : h === 14 ? 'bend' : '', c, a, b, tr: t }); }
    }
    o = end;
  }
  ev.sort((a, b) => a.tick - b.tick || a.seq - b.seq);
  const smpte = div & 0x8000, C = Array.from({ length: 16 }, () => ({ p: 0, vol: 100, ex: 127, pan: 64, sus: false, range: 2, rpn: -1, on: new Map(), held: [], bends: [[0, 0]] })), notes = [], texts = [], beats = [];
  let us = 500000, last = 0, now = 0; const sec = n => smpte ? n / ((256 - (div >> 8)) * (div & 255)) : n * us / 1e6 / div, tempos = [[0, 0, us]];
  const stop = (n, t) => { n.d = Math.max(0.03, t - n.t); };
  for (const e of ev) {
    now += sec(e.tick - last); last = e.tick; const c = C[e.c];
    if (e.k === 'tempo') { us = e.us || 500000; tempos.push([e.tick, now, us]); }
    else if (e.k === 'text') texts.push({ t: now, ty: e.ty, d: e.d, tr: e.tr });
    else if (e.k === 'on') { const old = c.on.get(e.a); if (old) stop(old, now); const n = { t: now, d: 0, n: e.a, v: e.b / 127, c: e.c, p: c.p, g: (c.vol / 127) ** 2 * (c.ex / 127) ** 2, pan: c.pan, tr: e.tr }; notes.push(n); c.on.set(e.a, n); }
    else if (e.k === 'off') { const n = c.on.get(e.a); if (n) { c.on.delete(e.a); if (c.sus) c.held.push(n); else stop(n, now); } }
    else if (e.k === 'prog') c.p = e.a; else if (e.k === 'bend') c.bends.push([now, ((e.b << 7 | e.a) - 8192) / 8192 * c.range]);
    else if (e.k === 'cc') { if (e.a === 7) c.vol = e.b; else if (e.a === 11) c.ex = e.b; else if (e.a === 10) c.pan = e.b; else if (e.a === 64) { c.sus = e.b >= 64; if (!c.sus) { for (const n of c.held) stop(n, now); c.held = []; } } else if (e.a === 101) c.rpn = e.b << 7; else if (e.a === 100) c.rpn = (c.rpn & ~127) | e.b; else if (e.a === 6 && c.rpn === 0) c.range = e.b; }
  }
  for (const c of C) for (const n of [...c.on.values(), ...c.held]) stop(n, now);
  const dur = Math.max(0, ...notes.map(n => n.t + n.d)) + 1.5; // beats for the chord finder
  if (!smpte) for (let i = 0, tk = 0; ; tk += div) { while (tempos[i + 1] && tempos[i + 1][0] <= tk) i++; const t = tempos[i][1] + (tk - tempos[i][0]) * tempos[i][2] / 1e6 / div; if (t > dur || beats.length > 20000) break; beats.push(t); }
  // text: UTF-8, else Turkish Windows encoding
  const all = new Uint8Array(texts.reduce((n, x) => n + x.d.length, 0)); { let i = 0; for (const x of texts) { all.set(x.d, i); i += x.d.length; } } let dec = new TextDecoder('utf-8', { fatal: true }); try { dec.decode(all); } catch { dec = new TextDecoder('windows-1254'); }
  const used = new Map(); for (const n of notes) { const k = n.c; if (!used.has(k)) used.set(k, { c: k, p: n.p, tr: n.tr, n: 0 }); used.get(k).n++; }
  const chans = [...used.values()].sort((a, b) => a.c - b.c).map(x => ({ ...x, name: x.c === 9 ? 'Davul' : FAMILY[x.p >> 3], track: names[x.tr] ? dec.decode(names[x.tr]).replace(/[\0-\x1f]/g, '').trim().slice(0, 24) : '' }));
  return { notes, dur, beats, chans, bends: C.map(c => c.bends), lyrics: lyricLines(texts.map(x => ({ t: x.t, ty: x.ty, tr: x.tr, s: dec.decode(x.d) }))) };
}
// syllables → [{ text, t, syl: [[character position, seconds]] }]
function lyricLines(tx) {
  const by = new Map(); for (const x of tx) { if (/^@/.test(x.s) || !x.s) continue; const k = x.ty + ':' + x.tr; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const good = l => l.length >= 8 && new Set(l.map(x => Math.round(x.t * 5))).size >= 6, sets = [...by.entries()].filter(([, l]) => good(l)).sort((a, b) => (b[0][0] === '5') - (a[0][0] === '5') || b[1].length - a[1].length); if (!sets.length) return [];
  const l = sets[0][1], marked = l.some(x => /[\\/\r\n]/.test(x.s)), out = []; let cur = null, prev = 0; const end = () => { if (cur) { const lead = cur.text.length - cur.text.trimStart().length; cur.syl = cur.syl.map(([c, t]) => [Math.max(0, c - lead), t]); cur.text = cur.text.trim().replace(/\s+/g, ' '); if (cur.text) out.push(cur); } cur = null; };
  for (const x of l) {
    let s = x.s; if (/^[\\/\r\n]/.test(s) || (!marked && cur && (x.t - prev > 1.2 || (cur.text.length > 34 && / $|^ /.test(cur.text.slice(-1) + s[0]))))) end(); const brk = /[\r\n]$/.test(s); s = s.replace(/[\\/\r\n]/g, ''); prev = x.t;
    if (s) { cur ||= { text: '', t: x.t, syl: [] }; if (cur.text.endsWith('-') && !s.startsWith(' ')) cur.text = cur.text.slice(0, -1); if (cur.text.endsWith(' ')) s = s.trimStart(); cur.syl.push([cur.text.length + (s.length - s.trimStart().length), x.t]); cur.text += s; }
    if (brk) end();
  }
  end(); return out;
}
// chords heard in the notes, one guess per two beats: [[seconds, symbol]]
export function midiChords(m, mute = []) {
  const N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], T = [['', [0, 4, 7]], ['m', [0, 3, 7]], ['7', [0, 4, 7, 10]], ['m7', [0, 3, 7, 10]]], out = [], ns = m.notes.filter(n => n.c !== 9 && n.p < 96 && !mute.includes(n.c)); let last = '';
  for (let b = 0; b < m.beats.length; b += 2) {
    const a = m.beats[b], z = m.beats[b + 2] ?? m.dur, w = new Float64Array(12); let bass = null;
    for (const n of ns) { if (n.t >= z) break; const x = Math.min(z, n.t + n.d) - Math.max(a, n.t); if (x <= 0.05) continue; w[n.n % 12] += Math.min(x, 1) * (0.3 + n.v * n.g) * (n.n > 76 ? 0.4 : 1); if (n.t < a + (z - a) * 0.3 && (bass == null || n.n < bass)) bass = n.n; }
    const sum = w.reduce((x, y) => x + y, 0); if (sum < 0.15) continue; let best = null; for (let r = 0; r < 12; r++) for (const [q, iv] of T) { const inn = iv.map(i => w[(r + i) % 12]), s = inn.reduce((x, y) => x + y, 0) / sum - (inn[0] ? 0 : 0.3) - (inn[1] > sum * 0.03 ? 0 : 0.25) - (iv.length > 3 ? (inn[3] > sum * 0.12 ? 0.05 : 0.3) : 0) + (bass != null && bass % 12 === r ? 0.18 : 0); if (!best || s > best.s) best = { s, y: N[r] + q }; }
    if (best.s > 0.6 && best.y !== last) { out.push([a, best.y]); last = best.y; }
  }
  return out;
}

// ---------- sound ----------
const NN = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], cache = new Map(), grid = n => Math.max(24, Math.min(105, Math.round(n / 4) * 4 + 1));
async function sample(p, r) {
  const key = p + ':' + r; if (cache.has(key)) return cache.get(key);
  const job = (async () => { for (const base of SF) try { const c = new AbortController(), to = setTimeout(() => c.abort(), 9000), x = await fetch(`${base}${GM[p]}-mp3/${NN[r % 12]}${Math.floor(r / 12) - 1}.mp3`, { signal: c.signal }); if (!x.ok) { clearTimeout(to); continue; } const b = await x.arrayBuffer(); clearTimeout(to); const a = (await new OfflineAudioContext(1, 1, SR).decodeAudioData(b)); return prep(a.getChannelData(0), sustained(p)); } catch {} return null; })();
  cache.set(key, job); const s = await job; if (!s) cache.delete(key); return s;
}
// sustained instruments get a loop with a cross-faded seam
function prep(d, sus) {
  let s = 0; while (s < d.length && Math.abs(d[s]) < 0.002) s++; let e = d.length; while (e > s && Math.abs(d[e - 1]) < 0.001) e--; const x = d.slice(Math.max(0, s - 32), e); if (!sus || x.length < SR * 0.8) return { x, a: 0, b: 0 };
  const b = Math.floor(x.length * 0.7), a = Math.floor(x.length * 0.3), f = Math.floor((b - a) * 0.35); for (let i = 0; i < f; i++) { const k = i / f; x[b - f + i] = x[b - f + i] * Math.cos(k * Math.PI / 2) + x[a - f + i] * Math.sin(k * Math.PI / 2); } return { x, a, b };
}
function tone(r, sus) { const f = 440 * 2 ** ((r - 69) / 12), n = Math.floor(SR * 2.5), x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR, w = 2 * Math.PI * f * t; x[i] = 0.22 * (Math.sin(w) + 0.4 * Math.sin(2 * w) + 0.2 * Math.sin(3 * w)) * Math.min(1, t * 200) * (sus ? 1 : Math.exp(-t * 2.2)); } return prep(x, sus); }
const DR = {}; // drum sounds, made once
function drum(n) {
  const k = n <= 36 ? 'kick' : n === 37 ? 'rim' : n === 38 || n === 40 ? 'snare' : n === 39 ? 'clap' : n === 42 || n === 44 ? 'hat' : n === 46 ? 'open' : [49, 52, 55, 57].includes(n) ? 'crash' : [51, 53, 59].includes(n) ? 'ride' : [41, 43, 45, 47, 48, 50].includes(n) ? 'tom' + n : n >= 60 && n <= 66 ? 'skin' + n : n === 54 ? 'tamb' : [69, 70, 82].includes(n) ? 'shaker' : n >= 75 && n <= 77 ? 'wood' : n === 56 ? 'bell' : 'perc';
  if (DR[k]) return DR[k]; const mk = (len, f) => { const x = new Float32Array(Math.floor(SR * len)); for (let i = 0; i < x.length; i++) x[i] = f(i / SR, i); return x; }, rnd = () => Math.random() * 2 - 1; let p = 0, p2 = 0; const hp = z => { const y = z - p; p = z; return y; }, hh = z => { const y = hp(z), q = y - p2; p2 = y; return q; }, sw = (a, b, c) => t => 2 * Math.PI * (b * t + (a - b) / c * (1 - Math.exp(-c * t)));
  const tom = (f, d) => { const ph = sw(f * 1.5, f, 22); return mk(d * 2.5, t => Math.sin(ph(t)) * Math.exp(-t / d * 2) * 0.8 + rnd() * 0.05 * Math.exp(-t * 60)); };
  const ph = sw(170, 48, 32), x = k === 'kick' ? mk(0.45, t => Math.sin(ph(t)) * Math.exp(-t * 9) + rnd() * 0.12 * Math.exp(-t * 180)) : k === 'snare' ? mk(0.32, t => hp(rnd()) * 0.42 * Math.exp(-t * 17) + (Math.sin(2 * Math.PI * 190 * t) + 0.6 * Math.sin(2 * Math.PI * 330 * t)) * 0.38 * Math.exp(-t * 26)) : k === 'rim' || k === 'wood' ? mk(0.08, t => Math.sin(2 * Math.PI * (k === 'rim' ? 1700 : 900) * t) * 0.6 * Math.exp(-t * 70)) : k === 'clap' ? mk(0.25, t => hp(rnd()) * 0.5 * (t < 0.03 ? Math.exp(-(t % 0.01) * 250) : Math.exp(-(t - 0.03) * 22))) : k === 'hat' ? mk(0.07, t => hh(rnd()) * 0.16 * Math.exp(-t * 65)) : k === 'open' ? mk(0.45, t => hh(rnd()) * 0.15 * Math.exp(-t * 9)) : k === 'crash' ? mk(1.8, t => hh(rnd()) * 0.17 * Math.exp(-t * 2.6)) : k === 'ride' ? mk(0.9, t => (hh(rnd()) * 0.05 + 0.05 * Math.sin(2 * Math.PI * 5200 * t) + 0.04 * Math.sin(2 * Math.PI * 3470 * t)) * Math.exp(-t * 5)) : k === 'tamb' || k === 'shaker' || k === 'perc' ? mk(0.12, t => hh(rnd()) * 0.12 * Math.min(1, t * 150) * Math.exp(-t * 30)) : k === 'bell' ? mk(0.3, t => (Math.sin(2 * Math.PI * 562 * t) + Math.sin(2 * Math.PI * 845 * t)) * 0.2 * Math.exp(-t * 14)) : k.startsWith('tom') ? tom(65 + (n - 41) * 11, 0.45) : tom(150 + (66 - n) * 28, 0.16);
  return DR[k] = x;
}
// the whole song as a stereo WAV; quit() stops it early. → { blob, plain: true when some instruments fell back to the simple tone }
export async function renderMidi(m, { mute = [], shift = 0, onStep, quit = () => false } = {}) {
  const ns = m.notes.filter(n => !mute.includes(n.c) && !(n.c !== 9 && n.p >= 120)), L = new Float32Array(Math.ceil(m.dur * SR)), R = new Float32Array(L.length), need = new Map(); let plain = false;
  for (const n of ns) if (n.c !== 9) { const r = grid(n.n + shift); need.set(n.p + ':' + r, [n.p, r]); }
  const list = [...need.entries()], got = new Map(); let i = 0, done = 0, bad = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (i < list.length && !quit()) { const [k, [p, r]] = list[i++]; let s = bad > 5 && !done ? null : await sample(p, r); if (s) done++; else { bad++; plain = true; s = tone(r, sustained(p)); } got.set(k, s); onStep?.(got.size / list.length * 0.7); } }));
  if (quit()) return null; let tick = performance.now();
  for (let q = 0; q < ns.length; q++) {
    if (performance.now() - tick > 40) { onStep?.(0.7 + q / ns.length * 0.3); await new Promise(r => setTimeout(r)); if (quit()) return null; tick = performance.now(); }
    const n = ns[q], s0 = Math.floor(n.t * SR), pan = (n.pan - 64) / 64 * 0.8, g = n.v ** 1.6 * n.g, gl = g * Math.cos((pan + 1) * Math.PI / 4) * 1.3, gr = g * Math.sin((pan + 1) * Math.PI / 4) * 1.3;
    if (n.c === 9) { const x = drum(n.n), e = Math.min(x.length, L.length - s0); for (let j = 0; j < e; j++) { L[s0 + j] += x[j] * gl; R[s0 + j] += x[j] * gr; } continue; }
    const nn = n.n + shift, r = grid(nn), { x, a, b } = got.get(n.p + ':' + r), rel = Math.floor(SR * (n.p < 8 ? 0.22 : n.p >= 48 && n.p < 56 || n.p >= 88 ? 0.3 : 0.12)), hold = Math.floor(n.d * SR), len = Math.min(hold + rel, L.length - s0), bends = m.bends[n.c], base = 2 ** ((nn - r) / 12); let pos = 0, bi = 0, step = base;
    while (bends[bi + 1] && bends[bi + 1][0] <= n.t) bi++; step = base * 2 ** (bends[bi][1] / 12);
    for (let j = 0; j < len; j++) {
      if (!(j & 63) && bends[bi + 1]) { const t = n.t + j / SR; while (bends[bi + 1] && bends[bi + 1][0] <= t) bi++; step = base * 2 ** (bends[bi][1] / 12); }
      if (b && pos >= b) pos -= b - a; const f = pos | 0; if (f + 1 >= x.length) break; const y = (x[f] + (x[f + 1] - x[f]) * (pos - f)) * (j < hold ? 1 : 1 - (j - hold) / rel); L[s0 + j] += y * gl; R[s0 + j] += y * gr; pos += step;
    }
  }
  let pk = 0; for (let j = 0; j < L.length; j++) { const y = Math.max(Math.abs(L[j]), Math.abs(R[j])); if (y > pk) pk = y; } const k = pk ? Math.min(4, 1.25 / pk) : 1, sat = y => { y *= k; return Math.abs(y) < 0.6 ? y : Math.sign(y) * (0.6 + 0.38 * Math.tanh((Math.abs(y) - 0.6) / 0.38)); };
  const h = new DataView(new ArrayBuffer(44)), w = (o, s) => { for (let j = 0; j < s.length; j++) h.setUint8(o + j, s.charCodeAt(j)); }, pcm = new Int16Array(L.length * 2); for (let j = 0; j < L.length; j++) { pcm[2 * j] = sat(L[j]) * 32767; pcm[2 * j + 1] = sat(R[j]) * 32767; }
  w(0, 'RIFF'); h.setUint32(4, 36 + pcm.byteLength, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 2, true); h.setUint32(24, SR, true); h.setUint32(28, SR * 4, true); h.setUint16(32, 4, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, pcm.byteLength, true);
  return { blob: new Blob([h.buffer, pcm.buffer], { type: 'audio/wav' }), plain };
}
