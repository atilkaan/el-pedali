// "Karaoke" view: shows the lyrics (with chords) line by line, full screen, over the user's own audio file, a MIDI file or a YouTube recording.
// Files stay in this browser (songFiles); line times and own lyrics in localStorage, they travel in the song export file.
import { songRow, fold } from './setlists.js';
import { songFiles, songWords, songChords, matchSong } from './songfiles.js';
import { parseChart, transposeSym, preferFlats, detectKey } from './chart.js';
import { ytApi, ytId } from './original.js';
import { initFill } from './autofill.js';
import { parseMidi, renderMidi, midiChords } from './midifile.js';
import { findLyrics, readTags } from './lyrics.js';
import { KARAOKES } from './karaokes.js';
import { scan, naming, freeName } from './mdscan.js';
const KAR = new Map(KARAOKES.map(([t, ...i]) => [fold(t), i]));
const KEY = 'elpedali-kara'; // { key: { title?, artist?, text?, src?, yt?, tr?, mtr?, mute?, t / ty / tm: [seconds | null], off / offy / offm, lb?: [seconds | null], ld?, own? } }: t = own audio, y = YouTube, m = MIDI. t holds only the lines the user marked; lb = the line times of the original recording from the lyrics library (ld = its length), used as the pattern between the marks; own = keeps the user's own words; nw = no words found in the library; gone = taken off the song list by the user; net = the words came from the library and stay out of localStorage (songWords)
let K = {}; try { K = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
let onFail = () => {};
const lean = e => { if (!e.net || e.text == null || Object.values(TK).some(x => e[x]?.some(Number.isFinite))) return e; const { text, lb, ld, ...r } = e; return r; };
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(K).map(([k, e]) => [k, lean(e)])))); return true; } catch { onFail(); return false; } };
const keepNet = k => { const e = K[k]; if (e?.net) songWords.put(k, { text: e.text, lb: e.lb, ld: e.ld }).catch(() => { delete e.net; store(); }); };
const TK = { mp3: 't', yt: 'ty', mid: 'tm' }, OK = { mp3: 'off', yt: 'offy', mid: 'offm' }, LT = [...Object.values(TK), 'lb'];
export const karaData = {
  export: () => K,
  merge(j) {
    if (!j || typeof j !== 'object' || Array.isArray(j)) return;
    for (const [k, v] of Object.entries(j)) if (v && typeof v === 'object' && !K[k]) {
      const o = K[k] = {}; for (const x of ['title', 'artist', 'text']) if (typeof v[x] === 'string') o[x] = v[x]; for (const x of LT) if (Array.isArray(v[x])) o[x] = v[x].map(y => Number.isFinite(y) ? y : null);
      for (const x of [...Object.values(OK), 'tr', 'mtr', 'ld']) if (Number.isFinite(v[x])) o[x] = v[x]; if (TK[v.src]) o.src = v.src; if (v.yt && ytId(v.yt)) o.yt = ytId(v.yt); if (v.kv) o.kv = 1; if (v.own) o.own = 1; if (v.net && o.text != null) { o.net = 1; keepNet(k); } if (Array.isArray(v.mute)) o.mute = v.mute.filter(Number.isInteger);
    }
    store(); dispatchEvent(new Event('elpedali-lib'));
  },
};
const mmss = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const clean = l => l.replace(/\s+/g, ' ').trim(), isSung = l => /\p{L}{2}/u.test(l) && !/^\[|\|.*-{2}|^\(?\s*kapo/i.test(l);
// chord sheet → [{ text, chords: [{ col, sym }], pre: [chords played before the line] }] (.post = chords after the last line)
export function songLines(text, all) {
  const out = []; let pre = [];
  for (const r of parseChart(text || '').rows) {
    const raw = r.lyric || '', x = clean(raw); if (!x || !(all || isSung(x))) { if (r.chords.length) pre.push(...r.chords.map(c => c.sym)); continue; }
    out.push({ text: x, pre, chords: r.chords.map(c => ({ sym: c.sym, col: Math.min(x.length, raw.slice(0, c.col).replace(/\s+/g, ' ').trimStart().length + Math.max(0, c.col - raw.length)) })) }); pre = [];
  }
  out.post = pre; return out;
}
const withChords = l => l.some(x => x.chords.length || x.pre.length);
// words without chords take them from the song's chord sheet: every line is looked up in the sheet word by word, so repeated choruses and lines broken differently get theirs too. → share of lines found in .hit
export function borrow(l, sheet) {
  const W = [], F = x => fold(x).replace(/ /g, ''); for (const [n, y] of sheet.entries()) { const m = [...y.text.matchAll(/\S+/g)], first = W.length; for (const x of m) W.push({ w: F(x[0]), at: x.index, end: x.index + x[0].length, n, ch: [], first: false }); if (!m.length) continue; W[first].first = true; for (const c of y.chords) { let q = first; while (q + 1 < W.length && W[q + 1].at <= c.col) q++; if (c.col >= W[q].end && q + 1 < W.length) q++; W[q].ch.push({ sym: c.sym, off: Math.max(0, c.col - W[q].at) }); } }
  let next = 0, hit = 0;
  for (const x of l) {
    const m = [...x.text.matchAll(/\S+/g)], a = m.map(y => F(y[0])); let best = null; if (!a.length) continue;
    for (let p = 0; p + Math.min(a.length, 2) <= W.length; p++) { let c = 0; for (let q = 0; q < a.length && p + q < W.length; q++) if (a[q] === W[p + q].w) c++; const v = c / a.length + (p === next ? 0.15 : 0) + (W[p].first ? 0.05 : 0); if (c / a.length >= 0.55 && (!best || v > best.v)) best = { p, v }; }
    if (!best) continue; hit++; const { p } = best; x.chords = []; for (let q = 0; q < a.length && p + q < W.length; q++) for (const c of W[p + q].ch) x.chords.push({ sym: c.sym, col: Math.min(x.text.length, m[q].index + Math.min(c.off, m[q][0].length)) }); x.pre = p === next && W[p].first ? sheet[W[p].n].pre : []; next = p + a.length;
  }
  if (next >= W.length) l.post = sheet.post; l.hit = l.length ? hit / l.length : 0; return l;
}
const chartText = l => { const row = a => { let s = ''; for (const c of a) s = s.padEnd(s ? Math.max(c.col, s.length + 1) : c.col) + c.sym; return s; }, pre = p => p.length ? p.join('  ') + '\n\n' : ''; return l.map(x => pre(x.pre) + (x.chords.length ? row(x.chords) + '\n' : '') + x.text).join('\n') + (l.post?.length ? '\n\n' + l.post.join('  ') : ''); };
// "[01:23.45] text" lines, or null when the text has no time marks
export function parseLrc(s) {
  const out = []; let off = 0;
  for (const l of String(s).replace(/\r/g, '').split('\n')) {
    const o = l.match(/^\[offset:\s*([+-]?\d+)\]/i); if (o) { off = -o[1] / 1000; continue; }
    const m = [...l.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)]; if (!m.length) continue; const x = l.replace(/\[[^\]]*\]|<[^>]*>/g, '').trim(); if (x) for (const y of m) out.push([y[1] * 60 + +y[2].replace(':', '.'), x]);
  }
  return out.length ? out.sort((a, b) => a[0] - b[0]).map(([t, x]) => [Math.max(0, t + off), x]) : null;
}
const weight = l => (l.match(/[aeıioöuüâîû]/gi)?.length || 1) + 2;
// a time for every line: the marked ones as they are, the others follow the pattern (the same song's known line times), or without one the length of the words
export function lineTimes(lines, t, dur, pat) {
  if (lines.length && pat?.filter(Number.isFinite).length > 1) {
    const b = lineTimes(lines, pat, 0), m = b.map((_, i) => Number.isFinite(t?.[i]) ? i : -1).filter(i => i >= 0); if (!m.length) return b; const f = m[0], l = m.at(-1); let sl = 1, j = 0; if (b[l] - b[f] > 30) { const g = m.slice(1).map((q, i) => [b[q] - b[m[i]], (t[q] - t[m[i]]) / (b[q] - b[m[i]] || 1)]).sort((x, y) => x[1] - y[1]); let w = 0; for (const [d, v] of g) if ((w += d) >= (b[l] - b[f]) / 2) { sl = Math.min(1.25, Math.max(0.8, v)); break; } } // the most usual tempo between the marks: a longer interlude is a jump, not a tempo
    return b.map((x, i) => { if (i <= f) return Math.max(0, t[f] - (b[f] - x) * (i === f ? 0 : sl)); if (i >= l) return t[l] + (x - b[l]) * sl; while (m[j + 1] <= i) j++; const p = m[j], q = m[j + 1], w = b[q] - b[p]; return t[p] + (t[q] - t[p]) * (w > 0 ? (x - b[p]) / w : (i - p) / (q - p)); });
  }
  const n = lines.length, w = lines.map(weight), r = lines.map((_, i) => Number.isFinite(t?.[i]) ? t[i] : null), m = r.map((x, i) => x == null ? -1 : i).filter(i => i >= 0), sum = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += w[i]; return s; };
  if (!n) return r; if (!m.length) { const a = Math.min(15, dur * 0.08), p = (dur * 0.94 - a) / sum(0, n); let x = a; return w.map(v => { const y = x; x += v * p; return y; }); }
  const f = m[0], l = m.at(-1), pace = l > f ? Math.min(1, (r[l] - r[f]) / sum(f, l)) : 0.35;
  for (let i = f - 1; i >= 0; i--) r[i] = Math.max(0, r[i + 1] - w[i] * pace);
  for (let j = 0; j < m.length - 1; j++) for (let i = m[j] + 1; i < m[j + 1]; i++) r[i] = r[m[j]] + (r[m[j + 1]] - r[m[j]]) * sum(m[j], i) / sum(m[j], m[j + 1]);
  const p2 = l < n - 1 && dur ? Math.min(pace, (dur - r[l]) / sum(l, n)) : pace; for (let i = l + 1; i < n; i++) r[i] = r[i - 1] + w[i - 1] * p2;
  return r;
}

export function initKaraoke({ S, save, $, esc, toast, songs, lib, putAuto, dropAuto, busy: othersPlay, picked, ids, onPlay }) {
  onFail = () => toast('Kaydedilemedi'); S.kr = { vox: 0, size: 1, chords: true, ...S.kr };
  const au = new Audio(); let sel = null, src = 'mp3', url = '', playing = false, dragging = false, stage = false, sync = -1, lines = [], times = [], shown = -2, raf = 0, want = false, back = null, load = 0, mid = null, tl = [], fromMidi = false;
  // ---------- vocal down: what is equal left and right (mostly the voice) is cancelled, the bass is kept ----------
  let ac = null, dry, wet, mc, side, mono = false, quiet = 0;
  function graph() {
    if (ac) return; ac = new (window.AudioContext || window.webkitAudioContext)(); const src = ac.createMediaElementSource(au), g = v => { const x = ac.createGain(); x.gain.value = v; return x; }, sp = ac.createChannelSplitter(2), st = g(1), L = g(1), R = g(-1), l2 = g(0.5), r2 = g(0.5), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter();
    st.channelCount = 2; st.channelCountMode = 'explicit'; hp.type = 'highpass'; lp.type = 'lowpass'; hp.frequency.value = lp.frequency.value = 140; dry = g(1); wet = g(0); mc = ac.createAnalyser(); side = ac.createAnalyser(); mc.fftSize = side.fftSize = 2048;
    src.connect(dry).connect(ac.destination); src.connect(st).connect(sp); sp.connect(L, 0); sp.connect(R, 1); sp.connect(l2, 0); sp.connect(r2, 1); for (const x of [L, R]) { x.connect(hp); x.connect(side); } for (const x of [l2, r2]) { x.connect(lp); x.connect(mc); } hp.connect(wet); lp.connect(wet); wet.connect(ac.destination); vox();
  }
  function vox() { $('krVox').value = $('krVox2').value = S.kr.vox; if (!ac) return; const v = mono || src !== 'mp3' ? 1 : S.kr.vox / 100, t = ac.currentTime; dry.gain.setTargetAtTime(v, t, 0.04); wet.gain.setTargetAtTime((1 - v) * 1.1, t, 0.04); }
  vox();
  const rms = a => { const b = new Float32Array(a.fftSize); a.getFloatTimeDomainData(b); let s = 0; for (const x of b) s += x * x; return Math.sqrt(s / b.length); };
  function monoCheck() { // a one-channel recording would go silent: then the vocal is left as it is
    if (!ac || mono || !playing || src !== 'mp3') return; const m = rms(mc); if (m < 0.01) return; if (rms(side) > m * 0.02) { quiet = -1e9; return; }
    if (++quiet > 5) { mono = true; vox(); say('Bu dosya tek kanallı (mono) kaydedilmiş, vokal kısılamıyor. Stereo bir mp3 ile kısılır.'); }
  }
  // ---------- songs ----------
  const say = t => { $('krMsg').textContent = t; $('krMsg').hidden = !t; }, mk = k => 'mid:' + k;
  const all = () => { const m = new Map(songs().map(s => [s.k, s])); for (const [k, v] of Object.entries(K)) if (v.title && !m.has(k)) m.set(k, { k, title: v.title, artist: v.artist || '' }); return m; };
  const REC = new Map(); // chords found in the recordings: { tl: [[seconds, chord]], bpm, key, dur }
  const song = k => lib().find(s => fold(s.title) === k), own = k => { const s = song(k); return s && !s.auto ? s : null; }, ytIds = k => { const e = K[k]; if (e?.yt) return [e.yt]; const a = KAR.get(k); return !a || (e?.ty && !e.kv) ? ids(k) : [...a, ...ids(k)]; }; // karaoke recording first; times tapped on the original keep the original
  const has = (k, s) => s === 'mp3' ? songFiles.has(k) : s === 'mid' ? songFiles.has(mk(k)) : ytIds(k).length > 0;
  const srcOf = k => { const s = K[k]?.src; return s && has(k, s) ? s : ['mp3', 'mid', 'yt'].find(x => has(k, x)) || 'mp3'; };
  function linesOf(k) { const s = song(k), sheet = s ? songLines(s.text) : null; if (K[k]?.text == null) return sheet || Object.assign([], { post: [] }); const l = songLines(K[k].text, true); return sheet && !withChords(l) ? borrow(l, sheet) : l; }
  const ent = () => K[sel] ||= {}, marksOf = (k, s) => K[k]?.[TK[s]] || [], num = a => (a || []).filter(Number.isFinite).length;
  // no own times for this source: those of the other recording of the song are a better start than an estimate
  const other = s => s === 'mp3' ? 'yt' : s === 'yt' ? 'mp3' : null;
  function list() {
    const q = fold($('krSearch').value), f = s => has(s.k, 'mp3') || has(s.k, 'mid'), a = [...all().values()].filter(s => !q || fold(s.title + ' ' + s.artist).includes(q)).sort((x, y) => f(y) - f(x) || x.title.localeCompare(y.title, 'tr'));
    $('krCount').textContent = all().size + ' şarkı'; $('krNowT').textContent = all().get(sel)?.title || 'Şarkı seçilmedi';
    $('krList').innerHTML = a.map(s => { const o = srcOf(s.k), h = has(s.k, o), m = num(marksOf(s.k, o)); return songRow(esc, { ...s, attr: `data-k="${esc(s.k)}"`, lead: `<i>${!h ? '\ue00a' : o === 'mp3' ? '\ue00e' : o === 'mid' ? '\ue00f' : '\ue001'}</i>`, cur: s.k === sel, artist: !h ? 'kaynak ekle' : (m ? '\ue006 ' : '') + s.artist }); }).join('') || '<p class="small">Aramana uyan şarkı yok.</p>';
  }
  // timed lines that match the lines shown give them their times
  const midiTimes = () => alignTo(mid?.lyrics || []);
  function alignTo(ly) { const w = s => fold(s).split(' ').filter(Boolean), out = lines.map(() => null); let j = 0, n = 0; if (!ly.length) return out; lines.forEach((l, i) => { const a = w(l.text); for (let q = j; q < Math.min(ly.length, j + 4); q++) { const b = w(ly[q].text), c = a.filter(x => b.includes(x)).length; if (c / Math.max(a.length, b.length) >= 0.6) { out[i] = ly[q].t; j = q + 1; n++; break; } } }); return n >= lines.length / 2 ? out : lines.map(() => null); }
  function calc() {
    lines = sel ? linesOf(sel) : []; const e = K[sel] || {}, texts = lines.map(l => l.text), m = marksOf(sel, src), o = marksOf(sel, other(src)), q = src === 'mid' ? midiTimes() : []; let p = null, off = e[OK[src]] || 0, kind = '';
    if (num(q)) { p = q; kind = 'mid'; } else if (num(o) > 1 && num(o) >= lines.length / 2) { p = o; kind = 'other'; if (!num(m)) off += e[OK[other(src)]] || 0; } else if (num(e.lb || []) > 1) { p = e.lb; kind = 'net'; }
    if (src === 'mp3') tl = REC.get(sel)?.tl || []; const raw = lineTimes(texts, m, dur(), p).map(x => x + off); times = raw.map(x => Math.max(0, x)); times.raw = raw; times.kind = kind; times.m = m; shown = -2; syl(); fromMidi = false;
    if (tl.length && lines.length && (!withChords(lines) || song(sel)?.auto)) { // no chord sheet of the user: chords found in the notes or in the recording, placed by time
      fromMidi = true; let last = null, q = 0; lines.forEach((l, i) => { l.pre = []; l.chords = []; const a = times[i] - 0.3, z = i + 1 < lines.length ? times[i + 1] - 0.3 : 1e9; while (q < tl.length && tl[q][0] < a) { last = tl[q][1]; if (i || tl[q][0] >= 0) l.pre.push(last); q++; } if (l.pre.length && !whole) l.pre = l.pre.slice(-8); const was = last; while (q < tl.length && tl[q][0] < z && tl[q][0] <= endOf(i) + 0.3) { l.chords.push({ col: Math.round(posAt(i, tl[q][0])), sym: tl[q][1] }); last = tl[q++][1]; } if ((was || last) && !(l.chords[0]?.col < 3)) l.chords.unshift({ col: 0, sym: was || last }); }); lines.post = tl.slice(q).map(x => x[1]); if (!whole) lines.post = lines.post.slice(0, 8);
    } else if (tl.length && !lines.length) chordLines();
  }
  // no words at all: the chords themselves run, up to four in a line
  function chordLines() {
    fromMidi = true; for (let q = 0; q < tl.length;) { const a = tl[q][0], g = []; while (q < tl.length && g.length < 4 && (!g.length || tl[q][0] - a < 12)) g.push(tl[q++]); lines.push({ text: g.map(() => '\ue020').join(' '.repeat(7)), pre: [], chords: g.map((c, i) => ({ col: i * 8, sym: c[1] })), syl: g.map((c, i) => [i * 8, c[0]]), end: tl[q]?.[0] ?? (dur() || a + 8) }); }
    lines.only = true; times = lines.map(l => l.syl[0][1]); times.raw = times; times.kind = 'rec'; times.m = [];
  }
  // the chord sheet of any song from its words, line times and chords
  let whole = false, durOf = 0;
  function sheetOf(k, r) {
    const keep = [sel, src, lines, times, tl, mid, fromMidi, durOf]; let l, t; try { sel = k; src = has(k, 'mp3') ? 'mp3' : 'mid'; mid = null; tl = r.tl; durOf = r.dur; whole = true; calc(); l = lines; t = times; } finally { [sel, src, lines, times, tl, mid, fromMidi, durOf] = keep; whole = false; }
    const fl = preferFlats(r.key), nm = c => transposeSym(c, 0, fl), key = nm(r.key), rowOf = a => a.map(nm).join('  '), four = p => { const o = []; for (let i = 0; i < p.length; i += 4) o.push(rowOf(p.slice(i, i + 4))); return o.length ? o.join('\n') + '\n\n' : ''; }; let bpm = Math.max(50, Math.min(200, r.bpm || 100));
    if (l.only) { // two bars a row, every row opening with the chord that sounds there
      const R = 8 * (r.per || 60 / bpm), out = []; let q = 0, prev = ''; for (let a = r.b0 ?? r.tl[0][0]; a < r.dur - R / 4; a += R) { const g = []; while (q < r.tl.length && r.tl[q][0] < a + R - 0.1) g.push([Math.max(0, Math.round((r.tl[q][0] - a) / R * 8)) * 4, nm(r.tl[q++][1])]); if (prev && !(g[0]?.[0] < 4)) g.unshift([0, prev]); prev = g.at(-1)?.[1] || prev; let s = ''; for (const [c, x] of g) s = s.padEnd(s ? Math.max(c, s.length + 1) : c) + x; out.push(s); } return { text: out.join('\n'), key, bpm };
    }
    const d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b), m = (d[d.length >> 1] || 0) * bpm / 60; if (m > 12 && bpm >= 100) bpm = Math.round(bpm / 2); else if (m && m < 5 && bpm <= 90) bpm *= 2; // a line is about two bars
    const x = chartText(l.map(y => ({ ...y, pre: [], chords: y.chords.map(c => ({ ...c, sym: nm(c.sym) })) }))).split('\n'); let n = 0; const out = l.map(y => { const s = four(y.pre) + (y.chords.length ? x[n++] + '\n' : '') + x[n++]; return s; }); return { text: out.join('\n') + (l.post?.length ? '\n\n' + four(l.post).trimEnd() : ''), key, bpm };
  }
  const autoOf = k => { const r = REC.get(k), s = all().get(k); return r?.tl.length && s && !own(k) ? { title: s.title, artist: s.artist || '', ...sheetOf(k, r) } : null; };
  // the line times or words changed here: the sheet follows
  const resheet = () => { if (sel && song(sel)?.auto && sync < 0) { const a = autoOf(sel); if (a && a.text !== song(sel).text) putAuto([a]); } };
  function syl() { if (src !== 'mid' || !mid) return; const e = K[sel] || {}, d = e.offm || 0; let j = 0; lines.forEach((l, i) => { const q = mid.lyrics.findIndex((y, n) => n >= j && clean(y.text) === l.text); if (q < 0) return; j = q + 1; if (Math.abs(mid.lyrics[q].t + d - times[i]) < 0.6) l.syl = mid.lyrics[q].syl.map(([c, t]) => [c, t + d]); }); }
  const disp = c => { const s = song(sel), e = K[sel] || {}, n = (fromMidi || !s ? 0 : s.shift - s.capo) + (e.tr || 0) + (src === 'mid' ? e.mtr || 0 : 0), key = s?.key || lines.find(l => l.chords.length)?.chords[0].sym || 'C'; return transposeSym(c, n, s?.flats === 'b' || (s?.flats !== '#' && preferFlats(transposeSym(key, n)))); };
  const semi = v => v > 0 ? '+' + v : v < 0 ? '−' + -v : '0';
  let ytBox = false; // link and version settings of the YouTube recording; always open while the song has none
  function head() {
    const s = all().get(sel), e = K[sel] || {}, f = !!sel && has(sel, src), n = lines.length, m = num(marksOf(sel, src)), yt = src === 'yt';
    $('krTitle').textContent = s ? s.title : 'Şarkı seç'; $('krArtist').textContent = s?.artist || ''; $('krGo').disabled = !f || !n; $('krSync').disabled = !f || !n || !!lines.only; $('krPlay').disabled = !f || (yt && !n);
    $('krState').textContent = !s ? 'Listeden bir şarkı seç ya da mp3 / MIDI yükle.' : !f ? (yt ? 'Bu şarkının YouTube linki yok, aşağıya yapıştır.' : 'Bu şarkının dosyası yok.') : !n ? 'Sözleri yok: internetten bul ya da aşağıdaki kutuya yapıştır.' : lines.only ? 'Sözleri bulunamadı, kayıttan çıkarılan akorlar akar. Sözlerini aşağıdaki kutuya yapıştırabilirsin.' : m >= n ? '\ue006 Sözler müzikle eşlendi.' : m ? `\ue006 ${m} satırı sen işaretledin, kalanlar ${times.kind ? 'hazır zamanlara göre' : 'tahminle'} aralarına yerleşti.` : times.kind === 'mid' ? "\ue006 Zamanlar MIDI'deki sözlerden alındı." : times.kind === 'other' ? 'Zamanlar öbür kayıttan alındı. Kayıyorsa karaoke ekranında "Sözü yakala"ya dokun.' : times.kind === 'net' ? (dur() && Math.abs(dur() - (e.ld || 0)) <= 2.5 ? '\ue006 Hazır zamanlar bu kayda uyuyor.' : 'Hazır zamanlar bulundu. Kayıyorsa karaoke ekranında "Sözü yakala"ya dokun.') : 'Sözler henüz eşlenmedi, tahmini akar. Karaoke ekranında "Sözü yakala" ya da "Sözleri eşle" ile yerine oturt.';
    for (const b of $('krSrc').children) { const h = !!sel && has(sel, b.dataset.src); b.classList.toggle('sel', !!sel && b.dataset.src === src); b.classList.toggle('no', !h); b.textContent = (h ? '' : '\ue00a ') + { mp3: '\ue00e Mp3', mid: '\ue00f MIDI', yt: '\ue001 YouTube' }[b.dataset.src]; b.disabled = !sel; }
    $('krSync').textContent = m ? '\ue011 Eşlemeyi düzelt' : '\ue011 Sözleri eşle'; $('krFind').hidden = !s || (n > 0 && !lines.only && (m > 0 || !!times.kind)); $('krFind').textContent = n && !lines.only ? '\ue009 Hazır zamanları internetten bul' : '\ue009 Sözleri internetten bul'; $('krFind2').disabled = !s; $('krOwn').hidden = !(s && e.text != null && own(sel)); $('krFiles').hidden = !f || yt; $('krOne').textContent = src === 'mid' ? "MIDI'yi değiştir" : "Mp3'ü değiştir"; arm(false);
    $('krSeekBox').hidden = yt; $('krVoxL').hidden = $('krVox2L').hidden = src !== 'mp3'; $('krMid').hidden = src !== 'mid' || !mid; $('krYtB').hidden = !sel || !yt || !f; $('krYtBox').hidden = !sel || !yt || (f && !ytBox); $('krYtB').setAttribute('aria-expanded', ytBox); $('krMt').textContent = semi(e.mtr || 0); $('krTr').textContent = semi(e.tr || 0); $('krTrRow').hidden = !n; $('krTon').hidden = $('krCh').disabled = false; if (!withChords(lines)) $('krTon').hidden = $('krCh').disabled = true; $('krChT').textContent = withChords(lines) ? 'Akorları da göster' + (fromMidi && src === 'mp3' ? ' (kayıttan bulundu)' : '') : 'Bu şarkının akoru yok';
    if (yt && s) { const kr = KAR.has(sel), o = !e.yt && ytIds(sel)[0] !== KAR.get(sel)?.[0]; $('krYtNote').textContent = e.yt ? 'Kendi seçtiğin kayıt çalıyor.' : kr && !o ? 'Vokalsiz karaoke kaydı çalıyor.' : f ? 'Orijinal kayıt çalıyor (vokalli).' + (kr ? '' : ' Vokalsiz kaydı bulursan linkini yapıştır.') : 'Şarkının karaoke kaydını bul, linkini yapıştır.'; $('krYtReset').hidden = !(e.yt ? kr || ids(sel).length : kr && o); $('krYtReset').textContent = kr ? '\ue01f Karaoke kaydına dön' : 'Eskisine dön'; $('krYtAlt').hidden = !(kr && !o && !e.yt && ids(sel).length); $('krYtFind').href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${s.title} ${s.artist || ''} karaoke`); }
    if (mid) $('krChs').innerHTML = mid.chans.map(c => `<button data-c="${c.c}" aria-pressed="${!e.mute?.includes(c.c)}">${esc(c.track && c.track.toLowerCase() !== c.name.toLowerCase() ? c.name + ' · ' + c.track : c.name)}</button>`).join(''); $('krLyr').hidden = !(mid?.lyrics.length && src === 'mid' && e.text !== mid.lyrics.map(l => l.text).join('\n'));
    $('krText').value = sel && !lines.only ? chartText(fromMidi ? lines.map(l => ({ ...l, pre: [], chords: [] })) : lines) : ''; $('krText').disabled = !sel; offTxt(); $('krCh').checked = $('krChB').ariaPressed = S.kr.chords; rows();
  }
  const offTxt = () => { const v = K[sel]?.[OK[src]] || 0; $('krShV').textContent = (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',') + ' sn'; };
  function rows() { $('krLines').innerHTML = lines.map((l, i) => `<button data-i="${i}"><small>${Number.isFinite(times.m?.[i]) || times.kind ? '' : '~'}${mmss(times[i])}</small><span>${S.kr.chords && l.chords.length ? `<em>${esc(l.chords.map(c => disp(c.sym)).join('  '))}</em>` : ''}${esc(l.text)}</span></button>`).join(''); }
  async function choose(k) { found([]); if (!busy) $('krNet').hidden = true; sel = k; src = k ? srcOf(k) : 'mp3'; await open1(); }
  // gets the chosen source of the song ready
  async function open1(at = 0, go = false) {
    pause(); const id = ++load, k = sel; say(''); mono = false; quiet = 0; mid = null; tl = []; au.removeAttribute('src'); au.load(); if (url) URL.revokeObjectURL(url); url = ''; ySeek = 0; want = go; if (ac) vox(); calc(); head(); list(); time();
    if (k && has(k, src) && wants(k)) lyricsFor([k]); if (!k || src === 'yt' || !has(k, src)) return; let r = null; try { r = await songFiles.get(src === 'mid' ? mk(k) : k); } catch {} if (id !== load) return; if (!r?.blob) { say('Dosya okunamadı. Yeniden yükle.'); return; }
    let blob = r.blob; if (src === 'mid') {
      try { mid = parseMidi(await blob.arrayBuffer()); if (!mid.notes.length) throw 0; } catch { mid = null; if (id === load) say('Bu MIDI dosyası okunamadı.'); return; } if (id !== load) { return; }
      tl = midiChords(mid, K[k]?.mute); calc(); head(); const e = K[k] || {}, x = await renderMidi(mid, { mute: e.mute, shift: e.mtr || 0, quit: () => id !== load, onStep: p => { if (id === load) say(`MIDI hazırlanıyor… %${Math.round(p * 100)}`); } }); if (!x || id !== load) return; blob = x.blob; say(x.plain ? 'Çalgı sesleri indirilemedi, basit sesle çalıyor. İnternet varken şarkıyı yeniden seç.' : '');
    }
    url = au.src = URL.createObjectURL(blob); if (at) au.currentTime = at; if (want) start();
  }
  // ---------- YouTube (its window stays visible while it plays; closing the screen stops it) ----------
  let yt = null, ytReady = false, ytOn = '', ytSt = -1, tries = [], ySeek = 0, yb = 0, yp = 0;
  const ytUp = () => ytReady && !!ytOn && tries[0] === ytOn && ytOn === ytIds(sel)[ytIds(sel).length - tries.length];
  async function ytStart() {
    if (ytUp()) { yt.playVideo(); return; } const k = sel; tries = [...ytIds(k)]; $('krHint').textContent = 'YouTube açılıyor…'; try { await ytApi(); } catch { ytSay('YouTube açılamadı. İnternet bağlantını kontrol et.'); return; } if (sel !== k || !stage || src !== 'yt') return;
    if (yt) { if (ytReady) ytLoad(); return; }
    yt = new YT.Player('krPlayer', { width: '100%', height: '100%', videoId: tries[0], playerVars: { playsinline: 1, rel: 0, controls: 0, fs: 0, iv_load_policy: 3, origin: location.origin }, events: {
      onReady: () => { ytReady = true; if (src === 'yt' && tries.length) ytLoad(); },
      onStateChange: e => { ytSt = e.data; yb = -1; if (src !== 'yt') return; if (ytSt === 0) ytShow(false); if ((ytSt === 1 || ytSt === 3) && (!stage || $('krVid').hidden)) { yt.pauseVideo(); state(false); return; } if (ytSt === 1) { ytErr = ''; if (!times.d && dur()) { calc(); times.d = 1; paint(); refit(); } } state(ytSt === 1 || ytSt === 3); if (ytSt === 1) yt.setPlaybackRate?.(rate); },
      onError: () => { if (src !== 'yt') return; const bad = tries.shift(); if (tries.length) ytLoad(); else { ytOn = ''; state(false); ytSay(`Bu kayıt uygulama içinde açılmıyor (${bad}). Kapatıp başka bir link yapıştır.`); } } } });
  }
  // the KARAOKE card opens and closes the player. Open: the smallest size YouTube allows (200 x 200), nothing on top of it. Closed: the recording stops, the words get the room
  const ytShow = v => { $('krVid').hidden = !v; for (const c of ['vid', 'yt']) $('krStage').classList.toggle(c, v); const b = $('krLogo'), y = src === 'yt'; b.disabled = !y; if (y) b.setAttribute('aria-expanded', v); else b.removeAttribute('aria-expanded'); b.ariaLabel = !y ? 'KARAOKE' : v ? 'KARAOKE: YouTube videosunu kapat, kayıt durur' : 'KARAOKE: YouTube videosunu aç ve çal'; if (stage && us.length) { shown = -2; paint(); } };
  $('krLogo').onclick = () => { if ($('krVid').hidden) { start(); return; } const was = playing || want; if (ytUp()) ySeek = now(); pause(); state(false); ytShow(false); if (was) toast('Video kapandı, kayıt durdu'); };
  $('krYtB').onclick = () => { ytBox = !ytBox; head(); };
  let ytErr = ''; const ytSay = t => { ytErr = t; $('krHint').textContent = t; say(t); };
  function ytLoad() { ytErr = ''; ytOn = tries[0]; const v = { videoId: ytOn, startSeconds: ySeek }; if (want && stage) yt.loadVideoById(v); else yt.cueVideoById(v); }
  // ---------- playing ----------
  const dur = () => durOf ? durOf : src === 'yt' ? (ytUp() && yt.getDuration?.()) || 0 : isFinite(au.duration) ? au.duration : REC.get(sel)?.dur || 0;
  function now() { if (src !== 'yt') return au.currentTime || 0; if (!ytUp()) return ySeek; const c = yt.getCurrentTime?.() || 0, n = performance.now(); if (c !== yb) { yb = c; yp = n; } return ytSt === 1 ? c + Math.min(0.6, (n - yp) / 1000) : c; } // the player reports its time in steps
  function start() { if (src === 'yt') { want = true; onPlay?.(); if (!stage) open(true); ytShow(true); ytStart(); return; } want = true; if (!url) return; onPlay?.(); graph(); ac.resume?.(); au.play().catch(() => {}); }
  function pause() { want = false; au.pause(); if (yt && ytReady && (ytSt === 1 || ytSt === 3)) yt.pauseVideo(); }
  const toggle = () => playing ? pause() : start();
  const seek = t => { t = Math.max(0, Math.min(dur() || 1e9, t)); if (src === 'yt') { ySeek = t; if (ytUp()) yt.seekTo(t, true); } else if (url) au.currentTime = t; shown = -2; time(); };
  function state(p) { if (p === playing) return; playing = p; for (const b of [$('krPlay'), $('krSPlay'), $('krEPlay')]) { b.textContent = playing ? '\ue004 Durdur' : '\ue001 Çal'; b.classList.toggle('on', playing); } if (playing) loop(); }
  au.onplay = au.onpause = au.onended = () => { if (src === 'yt') return; state(!au.paused && !au.ended); };
  au.onloadedmetadata = () => { calc(); head(); time(); }; au.onerror = () => { if (url) say('Bu dosya çalınamadı. mp3, m4a, wav ya da MIDI dosyası dene.'); };
  function time() { const d = dur(), c = now(); for (const x of ['kr', 'krS']) { $(x + 'Now').textContent = mmss(c); $(x + 'Dur').textContent = mmss(d); if (!dragging) $(x + 'Seek').value = d ? c / d * 1000 : 0; } }
  function loop() { cancelAnimationFrame(raf); const f = () => { if (stage) paint(); if (playing) raf = requestAnimationFrame(f); }; f(); }
  setInterval(() => { if (playing) { time(); monoCheck(); if (!stage) { const i = at(now()); for (const b of $('krLines').children) b.classList.toggle('cur', +b.dataset.i === i); } } }, 250);
  const at = t => { let i = -1; while (i + 1 < times.length && times[i + 1] <= t) i++; return i; };
  const endOf = i => lines[i].end ?? Math.min(times[i + 1] ?? 1e9, lines[i].syl ? lines[i].syl.at(-1)[1] + 0.6 : times[i] + Math.max(1.2, weight(lines[i].text) * 0.42));
  // how many characters of line i are sung at time t
  function posAt(i, t) { const l = lines[i], n = l.text.length, z = endOf(i); if (!l.syl) return Math.max(0, Math.min(1, (t - times[i]) / (z - times[i]))) * n; const s = [...l.syl, [n, z]]; if (t <= s[0][1]) return 0; for (let j = 1; j < s.length; j++) if (t < s[j][1]) return s[j - 1][0] + (s[j][0] - s[j - 1][0]) * (t - s[j - 1][1]) / Math.max(0.01, s[j][1] - s[j - 1][1]); return n; }
  // ---------- full screen ----------
  // words of a line, each chord above the letter it belongs to
  function html(l) {
    if (!l) return ''; const x = l.text, ch = S.kr.chords ? l.chords.map(c => ({ col: Math.min(c.col, x.length), n: disp(c.sym) })) : [], tag = c => `<i class="ca" style="min-width:${Math.max(0, c.n.length * 0.33 + 0.25 - ((c.next ?? 99) - c.col) * 0.5).toFixed(2)}em"><b>${esc(c.n)}</b></i>`; ch.forEach((c, i) => { c.next = ch[i + 1]?.col; });
    let out = '', q = 0; for (const m of x.matchAll(/\S+/g)) { let p = m.index; const e = p + m[0].length; out += '<span class="wd">'; while (q < ch.length && ch[q].col < e) { const c = ch[q++]; if (c.col > p) { out += `<u data-a="${p}" data-b="${c.col}">${esc(x.slice(p, c.col))}</u>`; p = c.col; } out += tag(c); } out += `<u data-a="${p}" data-b="${e}">${esc(x.slice(p, e))}</u></span> `; }
    while (q < ch.length) out += tag(ch[q++]); return out;
  }
  let us = [];
  function paint() {
    const t = now(); if (sync >= 0) { edTick(t); return; } if (!lines.length) return; if (catching) { catTick(t); return; }
    let i = at(t), wait = false; if (i < 0 || (t > endOf(i) + 0.6 && (i + 1 >= lines.length || times[i + 1] - endOf(i) > 3))) { i++; wait = true; }
    if (shown !== i + (wait ? 0.5 : 0)) { shown = i + (wait ? 0.5 : 0); draw(i, wait); }
    const p = wait ? 0 : posAt(i, t); for (const [u, a, b] of us) { const v = Math.max(0, Math.min(1, (p - a) / (b - a))); if (u.v !== v) { u.v = v; u.style.setProperty('--p', (v * 100).toFixed(1) + '%'); } }
    const left = wait && i < lines.length ? times[i] - t : 9, pre = wait && S.kr.chords ? (i < lines.length ? lines[i].pre : lines.post) || [] : [], h = ytErr || (src !== 'yt' && !url ? ($('krMsg').hidden ? '' : $('krMsg').textContent) : !wait ? '' : left <= 4 ? '\ue003 '.repeat(Math.max(1, Math.ceil(left))).trim() : ''); $('krHint').textContent = h || (pre.length || !wait ? '' : '\ue020'); $('krPre').textContent = pre.length ? '\ue020 ' + pre.map(disp).join('   ') : '';
  }
  function draw(i, wait) {
    $('krPre').textContent = ''; $('krPrev').textContent = lines[i - 1]?.text || ''; $('krCur').innerHTML = html(lines[i]) || (i >= lines.length ? '\ue01f' : ''); $('krNext').innerHTML = html(lines[i + 1]); $('krNext2').textContent = lines[i + 2]?.text || ''; us = [...$('krCur').querySelectorAll('u')].map(u => [u, +u.dataset.a, +u.dataset.b]);
    const B = $('krBig'); for (const [e, l] of [['krCur', lines[i]], ['krNext', lines[i + 1]]]) $(e).classList.toggle('ch', !!(S.kr.chords && l?.chords.length)); let z = 1; B.style.setProperty('--fit', 1); while (z > 0.55 && B.scrollHeight > B.clientHeight + 1) B.style.setProperty('--fit', (z -= 0.08).toFixed(2)); B.classList.remove('in'); void B.offsetWidth; B.classList.add('in');
  }
  function open(on) { stage = on; $('krStage').hidden = !on; document.body.classList.toggle('kron', on); catchOff(); fixOff(); $('krStage').classList.remove('shon'); if (!on) { if (sync >= 0) endSync(); pause(); ySeek = 0; state(false); calc(); head(); list(); resheet(); back?.focus?.(); return; } back = document.activeElement; const s = all().get(sel); $('krSTitle').textContent = s.title; $('krSArt').textContent = s.artist || ''; $('krDock').hidden = false; ytShow(false); ytErr = ''; shown = -2; $('krCatB').hidden = !!lines.only; $('krStage').classList.toggle('only', !!lines.only); size(); mode(); paint(); $('krStage').focus({ preventScroll: true }); }
  const size = () => { $('krStage').style.setProperty('--krz', S.kr.size); if (stage) { shown = -2; paint(); } };
  function mode() { const y = sync >= 0; $('krEd').hidden = !y; $('krCatch').hidden = !catching; $('krBig').hidden = y || catching; $('krCtl').hidden = $('krChB').hidden = $('krSm').hidden = $('krLg').hidden = y; $('krStage').classList.toggle('sync', y); if (!y) $('krHint').textContent = ''; }
  // ---------- "Sözü yakala": while the song goes on, tap the line that is being sung and the words jump there ----------
  let catching = false, catCur = -1, fix = null, fixT = 0;
  function catTick(t) { const c = at(t); if (c === catCur) return; const L = $('krCatL').children; L[catCur]?.classList.remove('cur'); L[c]?.classList.add('cur'); catCur = c; }
  function catchOn() { if (!lines.length || lines.only) return; fixOff(); catching = true; catCur = -1; $('krCatL').innerHTML = lines.map((l, i) => `<button class="edl" data-i="${i}"><span>${esc(l.text)}</span></button>`).join(''); mode(); const L = $('krCatL'), r = L.children[Math.max(0, at(now()))]; L.scrollTop = r.offsetTop - (L.clientHeight - r.offsetHeight) / 2; catTick(now()); $('krCatB').textContent = '\ue005 Vazgeç'; if (!playing) start(); }
  function catchOff() { if (!catching) return; catching = false; $('krCatB').textContent = '\ue011 Sözü yakala'; mode(); shown = -2; if (stage) paint(); }
  function fixOff() { clearTimeout(fixT); fix = null; $('krFix').hidden = true; }
  function caught(i) {
    const e = ent(), t = e[TK[src]]; fix = { i, c: Math.min(i - 1, at(now() - 0.12)), x: now() - 0.12, off: e[OK[src]] || 0, t: t && [...t] }; catchOff(); applyFix(fix.c < 0 || (i < 4 && !num(t) && !fix.off) ? 'all' : 'rest'); $('krFixT').textContent = lines[i].text; for (const b of $('krFix').querySelectorAll('[data-h=all],[data-h=rest]')) b.hidden = fix.c < 0; $('krFix').hidden = false; clearTimeout(fixT); fixT = setTimeout(fixOff, 15000); try { navigator.vibrate?.(15); } catch {}
  }
  // all: the whole song moves (another intro). rest: only from this line on (another interlude, a verse left out); the lines already sung (up to c) stay where they are
  function applyFix(how) {
    const { i, c, x, off: o, t } = fix, e = ent(); if (t) e[TK[src]] = [...t]; else delete e[TK[src]]; e[OK[src]] = o; calc();
    if (how === 'all') { if (src === 'yt') pinYt(sel); e[OK[src]] = Math.round((o + x - times.raw[i]) * 100) / 100; }
    else if (how === 'rest') {
      if (src === 'yt') pinYt(sel); const a = lines.map((_, j) => j > c && j < i ? null : Number.isFinite(t?.[j]) ? t[j] : !times.kind || j === c ? times.raw[j] - o : null), d = x - times.raw[i]; a[i] = x - o; for (let j = 0; j < a.length; j++) { if (a[j] == null) continue; if (j > i) a[j] += d; if (j < i && a[j] > a[i] - 0.05) a[j] = null; else a[j] = Math.round(a[j] * 100) / 100; } e[TK[src]] = a;
    }
    for (const b of $('krFix').querySelectorAll('[data-h]')) b.classList.toggle('sel', b.dataset.h === how); store(); offTxt(); calc(); rows(); shown = -2; if (stage) paint();
  }
  $('krCatB').onclick = () => catching ? catchOff() : catchOn(); $('krCatL').onclick = e => { const b = e.target.closest('[data-i]'); if (b) caught(+b.dataset.i); };
  $('krFix').onclick = e => { const h = e.target.closest('[data-h]')?.dataset.h; if (!h || !fix) return; if (h === 'ok') return fixOff(); applyFix(h); if (h === 'undo') { fixOff(); toast('Geri alındı'); } };
  // ---------- line times: a list of the lines; a tap marks where one starts, the lines without a mark follow the marked ones ----------
  const STEPS = [-10, -5, -1, 1, 5, 10], stepTxt = d => String(Math.abs(d) / 10).replace('.', ',');
  const T = () => ent()[TK[src]] ||= [], off = () => ent()[OK[src]] || 0, sec = t => { const d = Math.round(Math.max(0, t) * 10); return `${Math.floor(d / 600)}:${String(Math.floor(d / 10) % 60).padStart(2, '0')},${d % 10}`; };
  const pinYt = k => { const a = KAR.get(k); if (a && ytIds(k)[0] === a[0]) (K[k] ||= {}).kv = 1; }; // the times belong to the karaoke recording
  let hist = [], edCur = -1, rate = 1, reP = 0, clrT = 0;
  function setRate(v) { rate = v; au.defaultPlaybackRate = au.playbackRate = v; if (ytReady) yt.setPlaybackRate?.(v); $('krRate').textContent = 'Hız ' + { 1: '1×', 0.75: '¾', 0.5: '½' }[v]; }
  function startSync(from) { if (src === 'yt') pinYt(sel); hist = []; T(); sync = Math.max(0, from); if (!stage) open(true); mode(); setRate(1); clrArm(false); edRows(); seek(from ? times[from] - 2 : 0); start(); }
  function edRows() {
    const a = marksOf(sel, src), n = num(a); edCur = -1; $('krEdList').innerHTML = lines.map((l, i) => `<div class="edr${i === sync ? ' sel' : ''}${Number.isFinite(a[i]) ? ' pin' : ''}" data-i="${i}"><button class="edl"><small>${sec(times[i])}</small><span>${esc(l.text)}</span></button><div class="edn">${STEPS.map(d => `<button data-d="${d}" aria-label="Bu satırı ${stepTxt(d)} saniye ${d < 0 ? 'erkene al' : 'geciktir'}">${d < 0 ? '−' : '+'}${stepTxt(d)}</button>`).join('')}</div></div>`).join('');
    $('krTapT').textContent = lines[sync]?.text || ''; $('krUndo').disabled = !hist.length; $('krEClr').disabled = !n; $('krAfter').checked = S.kr.after !== false; $('krEdN').textContent = n ? `${n} / ${lines.length} satır işaretli` : 'Henüz işaret yok'; const L = $('krEdList'), r = L.children[sync]; if (r) L.scrollTop = r.offsetTop - (L.clientHeight - r.offsetHeight) / 2; edTick(now());
  }
  function edTick(t) { $('krENow').textContent = sec(t); if (ytErr) $('krEdN').textContent = ytErr; const c = at(t); if (c === edCur) return; const L = $('krEdList').children; L[edCur]?.classList.remove('cur'); L[c]?.classList.add('cur'); edCur = c; }
  // line i starts at x. The marks after it move along (or stay, as chosen); marks that would now be out of order are dropped
  function mark(i, x, nudge) {
    const a = T(), o = off(), was = times[i] - o; hist.push([i, [...a]]); if (hist.length > 300) hist.shift(); for (let j = a.length; j < lines.length; j++) a[j] = null; x = Math.round(Math.max(0, x) * 100) / 100; const r = v => Math.round(Math.max(0, v) * 100) / 100, F = Number.isFinite;
    if (nudge && i && !F(a[i - 1])) a[i - 1] = r(times[i - 1] - o); if (S.kr.after !== false) { for (let j = i + 1; j < a.length; j++) if (F(a[j])) a[j] = r(a[j] + x - was); } else if (nudge && i + 1 < a.length && !F(a[i + 1])) a[i + 1] = r(times[i + 1] - o);
    a[i] = x; for (let j = 0; j < a.length; j++) if (F(a[j]) && (j < i ? a[j] > x - 0.05 : j > i && a[j] < x + 0.05)) a[j] = null; store(); calc();
  }
  function tap() {
    if (sync < 0) return; if (!playing) { start(); return; } if (src === 'yt' && ytSt !== 1) return; clearTimeout(reP); mark(sync, now() - 0.12 * rate - off()); try { navigator.vibrate?.(15); } catch {} if (sync < lines.length - 1) sync++; else toast('Son satır da işaretlendi'); edRows();
  }
  function nudge(d) { mark(sync, times[sync] - off() + d, true); edRows(); clearTimeout(reP); reP = setTimeout(() => { if (sync >= 0) { seek(times[sync] - 1.5); if (!playing) start(); } }, 500); } // then plays that place again
  function pickLine(i) { clearTimeout(reP); sync = Math.max(0, Math.min(lines.length - 1, i)); edRows(); seek(times[sync] - 2); if (!playing) start(); }
  function undo() { const h = hist.pop(); if (!h) return; clearTimeout(reP); ent()[TK[src]] = h[1]; store(); calc(); pickLine(h[0]); }
  function clrArm(on) { clearTimeout(clrT); clrT = on ? setTimeout(() => clrArm(false), 4000) : 0; $('krEClr').textContent = on ? 'Emin misin? Sil' : 'İşaretleri sil'; }
  function endSync() { clearTimeout(reP); sync = -1; setRate(1); if (!num(T())) delete ent()[TK[src]]; store(); calc(); mode(); rows(); if (stage) paint(); }
  // ---------- files ----------
  const isAudio = f => f.type.startsWith('audio/') && !isMid(f) || /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name), isMid = f => /midi?$/.test(f.type) || /\.(midi?|kar|rmi)$/i.test(f.name), bare = n => n.replace(/\.[a-z0-9]{2,4}$/i, '');
  // new words: a line that stays the same keeps its times
  function setText(k, text, net) { const old = linesOf(k).map(l => l.text), e = K[k] ||= {}; e.text = text; if (net) e.net = 1; else delete e.net; const nu = linesOf(k).map(l => l.text); for (const x of LT) if (e[x]) { let j = 0; const t = e[x]; e[x] = nu.map(l => { const i = old.findIndex((o, n) => n >= j && o === l); if (i < 0) return null; j = i + 1; return t[i] ?? null; }); if (!num(e[x])) delete e[x]; } store(); }
  function setTimed(k, r, s) { if (s === 'yt') pinYt(k); setText(k, r.map(x => x[1]).join('\n')); if (linesOf(k).length === r.length) K[k][TK[s]] = r.map(x => Math.round(x[0] * 100) / 100); K[k][OK[s]] = 0; store(); }
  async function add(fs, one) {
    const pool = [...all().values()], done = [], miss = [], by = new Map(), put = new Set(); let full = false; const snd = fs.filter(f => isAudio(f) || isMid(f));
    for (const f of snd) {
      const m = isMid(f); let k = one || matchSong(f.name, pool), p = null, tag = {}; if (!k && !m) { tag = await readTags(f); if (tag.title) k = matchSong(tag.title, pool); } if (m) { try { p = parseMidi(await f.arrayBuffer()); if (!p.notes.length) throw 0; } catch { miss.push(f.name + ' (okunamadı)'); continue; } }
      if (!k) { const q = bare(f.name).replace(/[([].*?[)\]]/g, ' ').replace(/^\s*\d{1,3}\s*[-._]+\s*/, '').replace(/_/g, ' ').split(/\s+[-–—]\s+/).map(x => x.trim()).filter(Boolean), title = tag.title || q.at(-1) || bare(f.name); k = fold(title); if (!k) { miss.push(f.name); continue; } if (!all().has(k)) { K[k] = { title, artist: tag.artist || (q.length > 1 ? q[0] : '') }; store(); } }
      if (!one && put.has(m ? mk(k) : k)) { const n = freeName(f, naming([f], artists()).get(f), x => all().has(x)); k = n.k; K[k] = { title: n.title, artist: n.artist }; }
      try { await songFiles.put(m ? mk(k) : k, f); newFile(k); put.add(m ? mk(k) : k); if (!done.includes(k)) done.push(k); by.set(bare(f.name), k); (K[k] ||= {}).src = m ? 'mid' : 'mp3'; store(); if (p?.lyrics.length && !linesOf(k).length) setTimed(k, p.lyrics.map(l => [l.t, l.text]), 'mid'); } catch { full = true; miss.push(f.name); }
    }
    for (const f of fs.filter(x => /\.(lrc|txt)$/i.test(x.name))) { const k = by.get(bare(f.name)) || one || matchSong(f.name, [...all().values()]), x = await f.text(), r = parseLrc(x); if (!k) { miss.push(f.name); continue; } if (r) setTimed(k, r, srcOf(k)); else setText(k, x); if (!done.includes(k)) done.push(k); }
    for (const f of fs) if (!snd.includes(f) && !/\.(lrc|txt)$/i.test(f.name)) miss.push(f.name);
    $('krSearch').value = ''; if (done.length) { picked(done[0]); choose(done[0]); lyricsFor(done).then(() => fill.start(done)); toast(done.length > 1 ? `${done.length} şarkı eklendi` : 'Şarkı eklendi'); dispatchEvent(new Event('elpedali-files')); } else list();
    if (miss.length) { const t = `${full ? 'Kaydedilemeyenler var (cihazda yer kalmamış olabilir). ' : ''}Eklenemeyen dosyalar: ${miss.join(', ')}`; if (done.length) toast(t); else say(t); }
  }
  // ---------- words and line times from the internet ----------
  let busy = 0; const tried = new Set(), secs = b => new Promise(ok => { const a = new Audio(), u = URL.createObjectURL(b), end = d => { URL.revokeObjectURL(u); ok(isFinite(d) ? d : 0); }; a.preload = 'metadata'; a.onloadedmetadata = () => end(a.duration); a.onerror = () => end(0); a.src = u; });
  const lenOf = async k => { if (srcOf(k) !== 'mp3' || !songFiles.has(k)) return 0; try { return await secs((await songFiles.get(k)).blob); } catch { return 0; } };
  // puts a found text on the song. By itself (auto) it never touches words the user typed or lines that carry marks: those only get the times as a pattern. → 'sync' | 'text' | ''
  function use(k, x, auto) {
    const r = x.synced && parseLrc(x.synced), l = linesOf(k), sh = own(k), e = K[k] ||= {}, base = b => { e.lb = b.map(v => v == null ? null : Math.round(v * 100) / 100); e.ld = x.dur || 0; store(); return 'sync'; };
    if (auto && l.length) {
      if (!r || r.length < 4) return ''; const marked = Object.values(TK).some(q => num(e[q])), full = sh && songLines(sh.text); if (e.text != null || marked || borrow(r.map(y => ({ text: y[1], chords: [], pre: [] })), full || []).hit < 0.4) { const keep = lines; lines = l; const t = alignTo(r.map(([a, b]) => ({ t: a, text: b }))); lines = keep; return num(t) ? base(t) : ''; }
    }
    const p = r ? r.map(y => y[1]).join('\n') : x.plain.split('\n').map(clean).filter(Boolean).join('\n'); if (!p) return ''; if (!auto) delete e.own; delete e.lb; delete e.ld; setText(k, p, !sh && !!e.title); const how = r && linesOf(k).length === r.length ? base(r.map(y => y[0])) : 'text'; keepNet(k); return how;
  }
  async function fetchFor(k) { const s = all().get(k); if (!s) return ''; const len = await lenOf(k), a = await findLyrics(s.title, s.artist, len), x = a.find(y => y.sure); if (!x && !linesOf(k).length) { (K[k] ||= {}).nw = 1; store(); } return x && wants(k, true) ? use(k, x, true) : ''; }
  // the YouTube recording has another length than the known times: is there a version with this length in the library?
  const refits = new Set();
  async function refit() { const k = sel, e = K[k], d = dur(); if (src !== 'yt' || !d || !num(e?.lb) || num(marksOf(k, 'yt')) || e.offy || Math.abs(d - (e.ld || 0)) <= 2.5 || refits.has(k + ytOn)) return; refits.add(k + ytOn); const s = all().get(k); let a; try { a = await findLyrics(s.title, s.artist, d); } catch { return; } const x = a.find(y => y.sure && y.near && y.synced); if (x && k === sel && src === 'yt' && !num(marksOf(k, 'yt')) && !K[k].offy && use(k, x, true) === 'sync') fresh(k); }
  const fresh = k => { if (k !== sel || sync >= 0) return; calc(); head(); list(); if (stage) paint(); resheet(); };
  // a song without words, or without line times of any kind, asks the library once
  const wants = (k, again) => (again || !tried.has(k)) && !K[k]?.own && (!linesOf(k).length || (!num(marksOf(k, srcOf(k))) && !num(K[k]?.lb)));
  async function lyricsFor(ks) { // one by one; a song opened meanwhile does not wait for its turn
    const q = ks.filter(k => wants(k)), many = q.length > 1; if (!q.length) return; busy++; let n = 0, bad = 0; const miss = []; $('krNet').hidden = false;
    for (const [i, k] of q.entries()) { if (!wants(k)) continue; tried.add(k); $('krNet').textContent = `\ue009 Sözler aranıyor… ${many ? `${i + 1}/${q.length}` : ''}`; try { if (await fetchFor(k)) { n++; fresh(k); } else if (!linesOf(k).length) miss.push(all().get(k)?.title); bad = 0; } catch { tried.delete(k); if (++bad > 2) break; } }
    busy--; $('krNet').textContent = bad ? (linesOf(sel).length ? '' : '\ue009 Söz arşivine ulaşılamadı. İnternet varken "internetten bul" düğmesine bas.') : [n && many ? `\ue009 ${n} şarkının sözleri ve zamanları internetten alındı.` : '', miss.length > 8 ? `${miss.length} şarkının sözü bulunamadı, sözleri kendin yapıştırabilirsin.` : miss.length ? `Sözü bulunamayan: ${miss.join(', ')}.` : ''].filter(Boolean).join(' '); $('krNet').hidden = !$('krNet').textContent; list();
  }
  // ---------- chords and words for every song that has none ----------
  const newFile = k => { if (REC.delete(k)) songChords.del(k).catch(() => {}); };
  const fill = initFill({ S, save, $, esc, toast, REC, songFiles, songChords, putAuto, autoOf, busy: () => playing || othersPlay(),
    title: k => all().get(k)?.title || '', kind: k => has(k, 'mp3') ? 'mp3' : has(k, 'mid') ? 'mid' : '', key: (k, s) => s === 'mid' ? mk(k) : k, midi: async b => { const m = parseMidi(await b.arrayBuffer()), l = midiChords(m); return { tl: l, bpm: Math.round(60 / ((m.beats[8] - m.beats[0]) / 8 || 0.6)), key: detectKey(l.map(x => x[1])), dur: m.dur }; },
    // a song the user wrote chords for is complete; without a recording only the words can be found
    todo: () => [...all().values()].filter(({ k, title }) => { if (own(k) || K[k]?.gone || fold(title) !== k) return false; const r = REC.get(k); return has(k, 'mp3') || has(k, 'mid') ? !r || (r.tl.length > 0 && !song(k)) : !linesOf(k).length && !K[k]?.nw; }).map(s => s.k),
    words: async k => { if (linesOf(k).length && !wants(k, true)) return true; if (K[k]?.nw || tried.has(k)) return linesOf(k).length > 0; tried.add(k); let r; try { r = await fetchFor(k); } catch (x) { tried.delete(k); throw x; } if (r) fresh(k); return linesOf(k).length > 0; },
    after: ks => { if (ks.includes(sel) && sync < 0 && !stage) { calc(); head(); } list(); } });
  addEventListener('elpedali-gone', e => { (K[e.detail] ||= {}).gone = 1; store(); });
  let res = [];
  function found(a) { res = a; $('krRes').hidden = !a.length; $('krRes').innerHTML = a.length ? '<p class="small">Doğru olana dokun:</p>' + a.map((x, i) => `<button data-i="${i}"><b>${esc(x.title)}</b><span>${esc(x.artist)}</span><small>${mmss(x.dur)}${x.synced ? ' · zamanlı' : ''}${x.near ? ' · süresi tutuyor' : ''}</small></button>`).join('') : ''; }
  async function search() {
    const k = sel, s = all().get(k); if (!s) return; found([]); $('krNet').hidden = false; $('krNet').textContent = '\ue009 Sözler aranıyor…'; $('krNet').scrollIntoView({ block: 'nearest' });
    try { const a = await findLyrics(s.title, s.artist, await lenOf(k)); if (k !== sel) return; found(a); $('krNet').textContent = a.length ? '' : `"${s.title}" için söz bulunamadı. Sözleri aşağıdaki kutuya yapıştırabilirsin.`; $('krNet').hidden = !!a.length; } catch { if (k === sel) $('krNet').textContent = '\ue009 Söz arşivine ulaşılamadı. İnternet bağlantını kontrol et.'; }
  }
  $('krOwn').onclick = () => { const e = ent(), old = linesOf(sel).map(l => l.text); delete e.text; delete e.net; e.own = 1; const nu = linesOf(sel).map(l => l.text); for (const x of LT) if (e[x]) { let j = 0; const t = e[x]; e[x] = nu.map(l => { const i = old.findIndex((o, n) => n >= j && fold(o) === fold(l)); if (i < 0) return null; j = i + 1; return t[i] ?? null; }); if (!num(e[x])) delete e[x]; } store(); tried.add(sel); calc(); head(); list(); toast('Kendi sözlerine dönüldü'); };
  $('krFind').onclick = $('krFind2').onclick = search;
  $('krRes').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const r = use(sel, res[+b.dataset.i]); found([]); calc(); head(); list(); resheet(); $('krNet').hidden = true; toast(r === 'sync' ? 'Sözler hazır zamanlarıyla alındı' : r ? 'Sözler alındı' : 'Bu kayıtta söz yok'); };
  let one = false, delT = 0; function arm(on) { clearTimeout(delT); delT = on ? setTimeout(() => arm(false), 4000) : 0; $('krDel').textContent = solo(sel) ? (on ? 'Emin misin? Sil' : 'Şarkıyı sil') : on ? 'Emin misin? Kaldır' : 'Dosyayı kaldır'; }
  // a song that is only here, with one file: without the file nothing of it is left
  const solo = k => !!K[k]?.title && (!songs().some(s => s.k === k) || !!song(k)?.auto) && !(has(k, 'mp3') && has(k, 'mid')) && !has(k, 'yt');
  const pick = o => { one = o; $('krFile').multiple = !o; $('krFile').click(); }; $('krAdd').onclick = () => pick(false); $('krOne').onclick = () => pick(true);
  $('krFile').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) add(fs, one && sel); };
  $('krDel').onclick = async () => { if (!delT) return arm(true); arm(false); const one1 = solo(sel); try { await songFiles.del(src === 'mid' ? mk(sel) : sel); } catch { toast('Kaldırılamadı'); return; } REC.delete(sel); songChords.del(sel).catch(() => {}); if (one1) { delete K[sel]; store(); songWords.del(sel).catch(() => {}); dropAuto(sel); } fill.show(); await choose(one1 ? null : sel); dispatchEvent(new Event('elpedali-files')); toast(one1 ? 'Şarkı silindi' : 'Dosya kaldırıldı'); };
  // ---------- a whole folder of backing tracks: the files of listed songs go to them, every other file becomes a song here ----------
  const artists = () => { const o = new Set(); for (const s of all().values()) { const a = fold(s.artist || ''); if (a.length > 2 && !/^(turku|anonim)/.test(a)) o.add(a); } return o; }, gb = b => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB').replace('.', ',');
  let R = null, plays = [], pv = null, pvB = null, adding = 0; const pvStop = () => { if (pv) { pv.pause(); URL.revokeObjectURL(pv.src); pv = null; } if (pvB) pvB.textContent = '\ue001'; pvB = null; }, scanOff = () => { pvStop(); R = null; plays = []; $('krScanL').innerHTML = ''; $('krScan').hidden = true; };
  $('krDir').hidden = !('webkitdirectory' in $('krDirIn')); $('krDir').onclick = () => { if (!adding) $('krDirIn').click(); };
  $('krDirIn').onchange = async e => {
    const fs = [...e.target.files]; e.target.value = ''; if (!fs.length || adding) return; pause(); scanOff(); let have = new Set(), free = Infinity; try { have = await songFiles.sigs(); const q = await navigator.storage?.estimate?.(); if (q?.quota) free = q.quota - q.usage; } catch {}
    const ls = new Set(songs().map(s => s.k)), used = new Set(ls), r = R = scan(fs, songs().filter(s => !songFiles.has(s.k)), have, artists()), own = []; const busyK = k => used.has(k) || songFiles.has(k) || songFiles.has(mk(k));
    for (const f of r.own) { const n = r.names.get(f); if (n.weak && !isMid(f)) { const t = await readTags(f); if (t.title) { n.title = t.title; n.artist = t.artist || ''; } } const x = freeName(f, n, busyK); used.add(x.k); own.push({ f, ...x }); } r.used = busyK; r.usedK = used; r.own = own.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
    const n = r.sure.length + r.ask.length + own.length, skip = [r.had && `${r.had} dosya zaten ekli`, r.dup && `${r.dup} dosya klasörde iki kez var`, r.other && `${r.other} dosya tarayıcıda çalmayan türde (wma gibi)`].filter(Boolean);
    $('krScanT').textContent = `${n ? `${n} yeni şarkı dosyası buldum (${gb(r.bytes)}). Hepsi eklenecek.` : 'Eklenecek yeni şarkı dosyası yok.'}${skip.length ? ` Atladıklarım: ${skip.join(', ')}.` : ''}${n && r.bytes > free ? ` Tarayıcı ${gb(free)} boş yer bildiriyor, hepsi sığmayabilir.` : ''}`;
    const row = (h, c) => { const i = plays.push(h) - 1, t = `<span><b>${esc(h.title)}</b><small>${esc(h.artist || '')}</small><em>${esc(h.f.name)}</em></span>`; return `<div class="mdr">${c == null ? `<div>${t}</div>` : `<label><input type="checkbox" data-i="${i}"${c ? ' checked' : ''}>${t}</label>`}<button data-p="${i}" aria-label="Dosyayı dinle">\ue001</button></div>`; };
    const part = (t, note, l, c, open) => l.length ? `<details${open ? ' open' : ''}><summary>${t} <b>${l.length}</b></summary>${note ? `<p class="small">${note}</p>` : ''}${l.map(h => row(h, c)).join('')}</details>` : '';
    $('krScanL').innerHTML = part('Emin olamadıklarım', 'Bu dosya listendeki bu şarkıysa işaretle. İşaretlemezsen kendi adıyla ayrı şarkı olarak eklenir.', r.ask, false, true) + part('Listendeki şarkılar', 'Yanlış eşleşenin işaretini kaldır, kendi adıyla ayrı şarkı olarak eklenir.', r.sure, true) + part('Listende olmayan şarkılar', '', own, null);
    $('krScan').hidden = false; $('krScanX').hidden = false; $('krScanOk').hidden = !n; $('krScanOk').textContent = `Hepsini ekle (${n})`; $('krScan').scrollIntoView({ block: 'nearest' });
  };
  $('krScanL').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; const same = b === pvB; pvStop(); if (same) return; pause(); pv = new Audio(URL.createObjectURL(plays[+b.dataset.p].f)); pvB = b; b.textContent = '\ue004'; pv.onended = pvStop; pv.play().catch(() => { pvStop(); toast('Bu dosya tarayıcıda çalmıyor'); }); };
  $('krScanX').onclick = () => { if (!adding) scanOff(); };
  $('krScanOk').onclick = async () => {
    if (adding) { adding = 2; return; } if (!R) return; pvStop(); const r = R, on = new Set([...$('krScanL').querySelectorAll('input:checked')].map(x => plays[+x.dataset.i])), l = [];
    for (const h of [...r.sure, ...r.ask]) if (on.has(h)) l.push({ f: h.f, k: h.k }); for (const h of [...r.sure, ...r.ask]) if (!on.has(h)) { const x = freeName(h.f, r.names.get(h.f), r.used); r.usedK.add(x.k); l.push({ f: h.f, ...x }); } l.push(...r.own);
    adding = 1; $('krScanL').innerHTML = ''; $('krScanX').hidden = true; $('krScanOk').textContent = 'Durdur'; const done = [], miss = []; let full = false, bad = 0, ok = 0;
    for (const [i, h] of l.entries()) {
      if (adding > 1) break; $('krScanT').textContent = `Ekleniyor… ${i + 1} / ${l.length}. Bu sayfayı kapatma.`; const m = isMid(h.f); let p = null; if (m) try { p = parseMidi(await h.f.arrayBuffer()); if (!p.notes.length) throw 0; } catch { miss.push(h.f.name); continue; }
      // read first: a file that is not on this computer would be stored empty
      try { await h.f.slice(0, 64).arrayBuffer(); await songFiles.put(m ? mk(h.k) : h.k, h.f); newFile(h.k); bad = 0; ok++; } catch (x) { if (x?.name === 'QuotaExceededError') { full = true; break; } miss.push(h.f.name); if (++bad > 4) break; continue; }
      const e = K[h.k] ||= {}; if (h.title && !e.title) { e.title = h.title; e.artist = h.artist || ''; } e.src = has(h.k, 'mp3') ? 'mp3' : 'mid'; if (!done.includes(h.k)) done.push(h.k); if (p?.lyrics.length && !linesOf(h.k).length) setTimed(h.k, p.lyrics.map(y => [y.t, y.text]), 'mid'); if (i % 25 === 24) store();
    }
    store(); const left = l.length - ok - miss.length, cut = adding > 1; adding = 0; scanOff(); $('krSearch').value = ''; if (done.length) { picked(done[0]); await choose(done[0]); lyricsFor(done.filter(own)); fill.start(done); dispatchEvent(new Event('elpedali-files')); $('krListBox').open = true; list(); toast(`${done.length} şarkı eklendi`); } else list();
    say([full ? `Tarayıcının ayırdığı yer doldu: ${done.length} şarkı eklendi, ${left} dosya kaldı.` : (cut || bad > 4) && left > 0 ? `${done.length} şarkı eklendi, ${left} dosya kaldı. Aynı klasörü yeniden seçersen kaldığı yerden sürer.` : '', miss.length ? `Okunamayan ${miss.length} dosya: ${miss.slice(0, 8).join(', ')}${miss.length > 8 ? '…' : ''}. Dosyalar iCloud'daysa önce bilgisayara indir.` : ''].filter(Boolean).join(' '));
  };
  // ---------- controls ----------
  $('krSrc').onclick = e => { const s = e.target.dataset.src; if (!s || !sel) return; if (s !== 'yt' && !has(sel, s)) { pick(true); return; } if (s === src) return; src = s; if (has(sel, s)) { ent().src = s; store(); } open1(); if (s === 'yt' && !has(sel, s)) $('krYtIn').focus(); };
  $('krYtSave').onclick = () => { const id = ytId($('krYtIn').value); if (!sel || !id) { toast('Geçerli bir YouTube linki yapıştır'); return; } const e = ent(); if (id !== ytIds(sel)[0]) { delete e.ty; delete e.offy; delete e.kv; } e.yt = id; e.src = 'yt'; store(); $('krYtIn').value = ''; open1(); toast('Link kaydedildi'); }; $('krYtIn').onkeydown = e => { if (e.key === 'Enter') $('krYtSave').click(); };
  const useYt = id => { const e = ent(); delete e.ty; delete e.offy; delete e.kv; if (id) e.yt = id; else delete e.yt; store(); open1(); }; $('krYtReset').onclick = () => useYt(null); $('krYtAlt').onclick = () => useYt(ids(sel)[0]);
  let reT = 0; const again = () => { store(); head(); clearTimeout(reT); reT = setTimeout(() => { if (src === 'mid') open1(now(), playing); }, 350); };
  $('krChs').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const c = +b.dataset.c, x = ent(); x.mute = x.mute?.includes(c) ? x.mute.filter(y => y !== c) : [...(x.mute || []), c]; again(); };
  const step = (k, d) => { const e = ent(); e[k] = Math.max(-11, Math.min(11, (e[k] || 0) + d)); if (k === 'mtr') again(); else { store(); head(); } }; $('krMtDn').onclick = () => step('mtr', -1); $('krMtUp').onclick = () => step('mtr', 1); $('krTrDn').onclick = () => step('tr', -1); $('krTrUp').onclick = () => step('tr', 1);
  $('krLyr').onclick = () => { setTimed(sel, mid.lyrics.map(l => [l.t, l.text]), 'mid'); calc(); head(); toast("MIDI'deki sözler alındı"); };
  const chords = v => { S.kr.chords = v; save(); $('krCh').checked = v; $('krChB').ariaPressed = v; rows(); if (stage) { shown = -2; paint(); } }; $('krCh').onchange = e => chords(e.target.checked); $('krChB').onclick = () => chords(!S.kr.chords);
  $('krPlay').onclick = $('krSPlay').onclick = toggle; $('krGo').onclick = () => { if (!playing) seek(0); open(true); start(); }; $('krSync').onclick = () => startSync(0); $('krX').onclick = () => open(false);
  $('krTap').onpointerdown = e => { e.preventDefault(); tap(); }; $('krTap').onclick = e => { if (!e.detail) tap(); }; $('krUndo').onclick = undo; $('krEPlay').onclick = toggle; $('krEBack').onclick = () => { seek(now() - 3); if (!playing) start(); }; $('krRate').onclick = () => setRate({ 1: 0.75, 0.75: 0.5, 0.5: 1 }[rate]); $('krAfter').onchange = e => { S.kr.after = e.target.checked; save(); };
  $('krEClr').onclick = () => { if (!clrT) return clrArm(true); clrArm(false); hist.push([sync, [...T()]]); ent()[TK[src]] = []; store(); calc(); sync = 0; edRows(); seek(0); if (!playing) start(); };
  $('krEdList').onclick = e => { const r = e.target.closest('.edr'); if (!r) return; const d = e.target.closest('[data-d]'); if (d) nudge(+d.dataset.d / 10); else pickLine(+r.dataset.i); }; $('krDone').onclick = () => { endSync(); toast('Kaydedildi'); };
  $('krVox').oninput = $('krVox2').oninput = e => { S.kr.vox = +e.target.value; vox(); save(); }; $('krSm').onclick = () => { S.kr.size = Math.max(0.6, S.kr.size - 0.1); size(); save(); }; $('krLg').onclick = () => { S.kr.size = Math.min(1.8, S.kr.size + 0.1); size(); save(); };
  for (const x of ['krSeek', 'krSSeek']) { $(x).oninput = () => { dragging = true; }; $(x).onchange = e => { dragging = false; seek(e.target.value / 1000 * dur()); if (stage) paint(); }; }
  const setOff = v => { if (!sel) return; if (src === 'yt') pinYt(sel); ent()[OK[src]] = Math.max(-600, Math.min(600, Math.round(v * 10) / 10)); store(); offTxt(); calc(); rows(); if (stage) paint(); };
  // fine shift on the karaoke screen while the song goes on: saved at every step; holding the button keeps going
  const shift = d => { fixOff(); setOff((K[sel]?.[OK[src]] || 0) + d); }; $('krShV').onclick = () => setOff(0); $('krShT').onclick = () => { $('krStage').classList.toggle('shon'); size(); };
  for (const b of $('krShift').querySelectorAll('[data-s]')) { let t = 0; const d = b.dataset.s / 10, stop = () => { clearTimeout(t); t = 0; }; b.onpointerdown = e => { if (e.button) return; stop(); shift(d); const go = () => { shift(d); t = setTimeout(go, Math.abs(d) < 0.5 ? 110 : 300); }; t = setTimeout(go, 450); }; b.onpointerup = b.onpointerleave = b.onpointercancel = stop; b.onclick = e => { if (!e.detail) shift(d); }; b.oncontextmenu = e => e.preventDefault(); }
  $('krText').onchange = () => { if (!sel) return; const v = $('krText').value, r = parseLrc(v); if (r) setTimed(sel, r, src); else setText(sel, v); calc(); head(); list(); resheet(); toast('Sözler kaydedildi'); };
  let pickI = -1; $('krLines').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; pickI = +b.dataset.i; for (const x of $('krLines').children) x.classList.toggle('pick', x === b); $('krFrom').hidden = false; $('krFrom').textContent = `\ue011 Eşlemeyi ${pickI + 1}. satırdan düzelt`; if (has(sel, src) && (url || src === 'yt')) { seek(times[pickI]); start(); } };
  $('krFrom').onclick = () => { if (pickI >= 0 && pickI < lines.length && has(sel, src)) startSync(pickI); };
  $('krList').onclick = e => { const b = e.target.closest('button[data-k]'); if (!b) return; pickI = -1; $('krFrom').hidden = true; $('krListBox').open = false; $('krSearch').value = ''; picked(b.dataset.k); choose(b.dataset.k); $('krCard').scrollIntoView({ block: 'nearest' }); }; $('krSearch').oninput = list;
  let on = false; function vis() { const v = $('t-kara').classList.contains('sel'); if (v === on) return; on = v; if (!v) { pause(); resheet(); return; } const k = S.songKey; if (k && k !== sel && all().has(k)) choose(k); else { calc(); head(); list(); } }
  new MutationObserver(vis).observe($('t-kara'), { attributes: true, attributeFilter: ['class'] }); Promise.all([songFiles.init(), songChords.all().then(a => { for (const [k, r] of a) if (Array.isArray(r?.tl)) REC.set(k, r); }).catch(() => {}), songWords.all().then(a => { for (const [k, w] of a) if (K[k]?.net && K[k].text == null) Object.assign(K[k], w); }).catch(() => {})]).then(() => { on = false; vis(); fill.ready(); }); addEventListener('resize', () => { if (stage) { shown = -2; paint(); } });
  addEventListener('elpedali-panic', pause); for (const n of ['elpedali-lib', 'elpedali-lists']) addEventListener(n, () => { if (on) list(); });
  addEventListener('keydown', e => {
    if (S.tab !== 'kara' || e.target.matches?.('textarea,input:not([type=range]):not([type=checkbox]),select')) return;
    if (stage && sync < 0 && /^Arrow(Left|Right)$/.test(e.key) && e.target.type !== 'range') { e.preventDefault(); shift((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 0.1)); return; }
    if (sync >= 0 && /^Arrow/.test(e.key)) { e.preventDefault(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') pickLine(sync + (e.key === 'ArrowUp' ? -1 : 1)); else nudge((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 0.1)); return; }
    if (e.key === 'Escape' && stage) { if (catching) catchOff(); else open(false); e.stopImmediatePropagation(); return; } if (e.code !== 'Space') return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (sync >= 0) tap(); else toggle();
  }, true);
  // for the video recorder: the song's sound, straight from the player
  let tapD = null; const recTap = () => { graph(); ac.resume?.(); if (!tapD) { tapD = ac.createMediaStreamDestination(); dry.connect(tapD); wet.connect(tapD); } return tapD.stream; };
  return { pause, tap: recTap, get now() { return playing ? { title: all().get(sel)?.title || '', yt: src === 'yt' } : null; } };
}
