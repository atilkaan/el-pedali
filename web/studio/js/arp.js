// The arpeggiator's chords: the user's own loop (how many chords, which ones, all of them as "Caz" or "Triad") or the chords of the song,
// how long each lasts, loops kept under a name, the sound settings (each song has its own), hand control, the build-up ("Yükselt"),
// which chord sounds at which moment, and the strip that brings all of it to the stage screen.
import { parseChord, parseProg, noteSet, SOUND_NAMES, ARP_RATES, ARP_PATTERNS, ARP_CELLS } from './solo.js';
import { TONE_NAMES, pitchOf } from './tones.js';
import { STRINGS, STRINGS_NAME, loadStrings } from './yayli.js';
import { bank, midiLabel } from './bank.js';
import { splitChord, transposeSym, detectKey, pcOf } from './chart.js';
import { jazzChord } from './jazz.js';
import { tastyTriad, plainTriad, triadKinds } from './triads.js';

const MAX = 16, ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const LOOKS = { '': ['Normal', b => b], j: ['Caz', jazzChord], r: ['Lezzetli triad', tastyTriad], p: ['Sade triad', plainTriad] };
const BASIC = ['', 'm', '7', 'm7', 'maj7', '6', 'm6', 'sus2', 'sus4', 'add9', '5', 'dim', 'aug'], JAZZ = ['maj9', 'm9', '9', '13', '7b9', '7#9', '7sus4', 'm11', 'm7b5', 'dim7', 'mmaj7'];
const LENS = [[0.5, '½ ölçü'], [1, '1 ölçü'], [2, '2 ölçü'], [3, '3 ölçü'], [4, '4 ölçü'], [8, '8 ölçü']], lenOk = v => typeof v === 'number' && v >= 0.5 && v <= 16 && v * 2 === Math.round(v * 2);
// the sound settings: general ones, those of a song, those of a kept loop
const RANGE = { arpLevel: [0, 1.5, 0.7], arpGate: [0.1, 1, 0.6], arpSwing: [0, 1, 0], arpBass: [0, 1, 0], arpDly: [0, 1, 0], arpVerb: [0, 1, 0] }, KEYS = ['arpPat', 'arpRate', 'arpOct', 'arpSound', 'arpOwn', 'arpSteps', ...Object.keys(RANGE)], STEPS = '2011201120112011';
export function cleanArps(a) {
  const r = {}; if (!a || typeof a !== 'object') return r; if (Object.hasOwn(ARP_PATTERNS, a.arpPat)) r.arpPat = a.arpPat; if (Object.hasOwn(ARP_RATES, a.arpRate)) r.arpRate = String(a.arpRate); if ([1, 2, 3].includes(+a.arpOct)) r.arpOct = +a.arpOct;
  if (typeof a.arpSound === 'string' && (a.arpSound === STRINGS || Object.hasOwn(SOUND_NAMES, a.arpSound) || Object.hasOwn(TONE_NAMES, a.arpSound) || /^u:[\w-]{1,40}$/.test(a.arpSound))) r.arpSound = a.arpSound; if (a.arpOwn != null) r.arpOwn = !!a.arpOwn; if (/^[012]{16}$/.test(a.arpSteps)) r.arpSteps = a.arpSteps;
  for (const [k, [lo, hi]] of Object.entries(RANGE)) if (Number.isFinite(a[k])) r[k] = Math.max(lo, Math.min(hi, a[k])); return r;
}
const ok = n => typeof n === 'string' && !!splitChord(n) && !!parseChord(n), mod = (a, n) => ((a % n) + n) % n, split = s => (s || '').split(/[\s,|]+/).filter(Boolean);

// api: { page() the Şarkı tab, changed() the chords shown on the Solo screen are others, tap(i, chord) a card was touched, hand() height 0..1 of the highest hand in the picture or null, riser(until) the sweep of noise }
export function initArp({ S, save, eng, $, esc, toast, api }) {
  const o = S.solo, onStage = () => S.tab === 'chart' && !!api.page()?.stage;
  const clean = l => (Array.isArray(l) ? l : []).filter(x => ok(x?.b)).slice(0, MAX).map(x => ({ b: x.b, ...(ok(x.v) ? { v: x.v } : {}), ...(lenOk(x.n) ? { n: x.n } : {}) }));
  o.loop = clean(o.loop); if (!o.loop.length) o.loop = clean(split(o.prog).map(b => ({ b }))); if (!o.loop.length) o.loop = ['Am', 'F', 'C', 'G'].map(b => ({ b }));
  if (!LOOKS[o.look]) o.look = ''; if (o.from !== 'own') o.from = 'song'; if (!(o.bars > 0)) o.bars = 2;
  { const c = cleanArps(o); for (const [k, r] of Object.entries(RANGE)) o[k] = c[k] ?? r[2]; o.arpSteps = c.arpSteps || STEPS; o.arpOwn = !!o.arpOwn; if (![1, 2, 4].includes(o.riseBars)) o.riseBars = 2; if (!['', 'b', 'f', 'bf'].includes(o.arpCtl)) o.arpCtl = ''; }
  o.arp = false; // sound never starts by itself with the page: left on, the button said "Arpeji durdur" over silence and the first tap only switched it off
  o.loops = (Array.isArray(o.loops) ? o.loops : []).filter(p => p?.name && clean(p.loop).length);
  let was = false, stash = [], bad = 0, open = false, loopOn = false, homes = [], drawn = '';

  // ---------- sound settings ----------
  const mySong = () => o.from === 'song' && S.tab === 'chart' ? api.page()?.song : null; let mm = [null, null];
  const cfg = () => { const a = mySong()?.arps; if (!a) return o; if (mm[0] !== a) mm = [a, Object.assign(Object.create(o), cleanArps(a))]; return mm[1]; };
  const snap = () => { const c = cfg(); return Object.fromEntries(KEYS.map(k => [k, c[k]])); };
  // on the stage, with the song's chords, a change is kept with that song; keep = false while a slider is still moving
  function put(k, v, keep = true) { const s = onStage() ? mySong() : null; if (s) { s.arps = { ...snap(), [k]: v }; if (keep) api.page().keep(); } else { o[k] = v; save(); } if (keep) draw(); }

  // ---------- which chords ----------
  const keyOf = () => detectKey(o.loop.map(x => x.b)), named = (x, key) => { if (x.v) return x.v; const n = LOOKS[o.look][1](x.b, key); return ok(n) ? n : x.b; };
  const own = () => { const k = keyOf(); return o.loop.map(x => named(x, k)); };
  const song = () => o.from === 'song' && !!o.song?.prog;                       // the chords of the open song are used
  const names = () => song() && !onStage() ? split(o.song.prog).filter(ok) : own();
  let memo = ['', []]; const chords = () => { const s = names().join(' '); if (memo[0] !== s) memo = [s, parseProg(s)]; return memo[1]; };
  const mineSet = () => { if (o.from !== 'song') o.ownSet = { set: o.set, key: o.key }; };
  function source(v) {
    if (v === o.from) return; const was = running(); mineSet(); o.from = v; const s = v === 'song' ? o.song : o.ownSet; if (s) { o.set = s.set; o.key = s.key; $('soSet').value = s.set; $('soKey').value = s.key; }
    loopOn = false; if (onStage() && was) turn(true); done();
  }
  // an edit while the song's chords are shown makes them the user's own loop; the song stays as it is, and a loop made before can be brought back
  function take() {
    if (onStage()) return; if (!song()) { if (o.from === 'song') { o.from = 'own'; o.ownSet = { set: o.set, key: o.key }; } return; } if (o.mine) o.old = shape();
    o.loop = clean(names().map(b => ({ b }))); o.look = ''; stash = []; source('own'); toast('Kendi dizin oldu, şarkının akorları değişmedi');
  }
  const done = () => { bad = bad && $('soProg').value ? bad : 0; save(); api.changed(); draw(); };
  const edit = f => { take(); bad = 0; f(); o.mine = 1; done(); };
  function count(n) {
    n = Math.max(1, Math.min(MAX, n)); edit(() => { while (o.loop.length > n) stash.push(o.loop.pop()); while (o.loop.length < n) o.loop.push(stash.pop() || { ...(o.loop[o.loop.length - 4] || o.loop[0]) }); }); // a new one repeats the chord four places before, as loops do
    if (li >= n) pick(0); $('soChords').lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const shape = () => ({ loop: o.loop, look: o.look, bars: o.bars }), wear = p => { o.loop = clean(p.loop); o.look = LOOKS[p.look] ? p.look : ''; if (lenOk(p.bars)) o.bars = p.bars; stash = []; };
  function setLen(i, v) { edit(() => { if (v === o.bars) delete o.loop[i].n; else o.loop[i].n = v; o.auto = true; }); }
  function setRoot(i, pc) { edit(() => { const x = o.loop[i], c = splitChord(x.b), d = mod(pc - pcOf(c.root), 12), fl = /b/.test(ROOTS[pc]), t = s => transposeSym(s, d, fl); x.b = t(x.b); if (x.v) x.v = t(x.v); }); }
  function setKind(i, n) { edit(() => { const x = o.loop[i]; if (o.look || n.includes('/')) x.v = n; else { x.b = n; delete x.v; } }); }

  // ---------- which chord at which moment ----------
  // the place in the loop is counted in bars: bars since beat 1 of the clock + base. "start": before this bar the first chord counts (count-in, loop change)
  let t0 = 0, base = 0, off = 0, start = -Infinity, li = 0, kind = '', sig = '', last = null, bpm0 = 0, queue = null;
  const now = () => eng.ac?.currentTime ?? 0, follow = () => o.from === 'song' && S.tab === 'chart' && !!api.page()?.playing; // the song itself says which chord it is
  function clock() {
    const s = api.page()?.clock(); if (s && follow()) return { k: 's', ...s };
    if (eng.drums?.running) return { k: 'd', anchor: eng.drums.origin, bpm: eng.bpm }; if (s) return { k: 's', ...s };
    if (bpm0 && bpm0 !== eng.bpm) t0 = now() - (now() - t0) * bpm0 / eng.bpm; bpm0 = eng.bpm; return { k: 'a', anchor: t0, bpm: eng.bpm };
  }
  const barAt = (t, c) => (t - c.anchor) * c.bpm / 240, lens = n => song() && !onStage() ? Array(n).fill(o.bars) : o.loop.map(x => x.n || o.bars), cum = (ls, i) => ls.slice(0, i).reduce((a, b) => a + b, 0);
  const find = (ls, pos) => { let p = mod(pos + 1e-4, cum(ls)); for (let i = 0; i < ls.length; i++) { if (p < ls[i]) return i; p -= ls[i]; } return 0; };
  // another number of chords, other lengths or a new tempo never make it jump; another clock starts the chord at the bar it is in, and when drums or the song start it starts over with them
  function at(t) {
    let ls = lens(chords().length), n = ls.length; if (!n) return 0; const c = clock(), T = now(), b = barAt(T, c), s = ls.join() + o.auto, jump = !last || c.k !== kind || Math.abs(b - last.b - (T - last.t) * c.bpm / 240) > 0.1;
    if (jump || s !== sig) {
      if (jump && queue) queue.bar = Math.ceil(b - 1e-3);
      if (jump && o.auto && (c.k === 'a' ? c.anchor > T : c.k !== kind && c.anchor > T - 0.15)) { li = 0; base = start = 0; }
      else { li = Math.min(li, n - 1); base = cum(ls, li) + (jump || !/true$/.test(sig) ? -Math.floor(b + 1e-4) : mod(off + b - last.b, ls[li]) - b); start = -Infinity; }
      sig = s; kind = c.k;
    }
    last = { t: T, b };
    if (queue && was && barAt(t, c) >= queue.bar - 1e-3) { const q = queue; queue = null; load(q.i); ls = lens(chords().length); n = ls.length; li = 0; base = -q.bar; start = q.bar; sig = ls.join() + o.auto; }
    if (!o.auto || n < 2) return li = Math.min(li, n - 1);
    li = b < start ? 0 : find(ls, b + base); off = b < start ? 0 : mod(b + base - cum(ls, li), cum(ls)); const B = barAt(t, c); return B < start ? 0 : find(ls, B + base);
  }
  function pick(i) { at(now()); const ls = lens(chords().length), g = Math.min(1, ls[i] || 1); li = i; base = cum(ls, i) - Math.floor(barAt(now(), clock()) / g + 1e-4) * g; start = -Infinity; }
  function notes(t, hand) {
    if (o.arpSrc === 'hand') return hand(); const f = follow(), i = f ? 0 : at(t), ch = f ? api.page().chordAt(t) : chords()[i], c = cfg(); if (!ch) return [];
    const lo = 12 * (o.base + 1), top = lo + 12 * c.arpOct, out = noteSet(ch, 'chord', o.base, c.arpOct).filter(n => n < top - 0.01);
    if (ch.bass != null && out.length && !ch.iv.some(v => (ch.root + v) % 12 === ch.bass)) { const b = out[0] - mod(out[0] - ch.bass, 12); if (b < out[0]) out.unshift(b); } // C/A: without its A it would only be C
    out.key = ch.name + (f ? '' : ':' + i); out.bass = 36 + mod(ch.bass ?? ch.root, 12); return out;
  }

  // ---------- hand control and the build-up ----------
  let lift = 0, twice = false, seen = false, rise = null;
  const ctl = () => o.arpCtl && o.arpSrc !== 'hand' ? o.arpCtl : '';
  function handFrame() { const h = ctl() ? api.hand() : null; seen = h != null; lift += ((seen ? Math.max(0, Math.min(1, (h - 0.42) / 0.4)) : 0) - lift) * 0.2; twice = lift > (twice ? 0.42 : 0.58); }
  // how a note at time t is played: brightness, loudness, an octave up, double speed; handY = height of the hand that plays the arpeggio itself
  function mods(t, handY) {
    const h = ctl(), m = { bright: handY ?? (h.includes('b') ? 0.3 + 0.7 * lift : 0.6), gain: 1, up: 0, fast: h.includes('f') && twice, drop: false }; if (!rise) return m;
    const p = (t - rise.t0) / (rise.t1 - rise.t0); if (p < 1 - 1e-4) { const q = Math.max(0, p); m.bright += (1 - m.bright) * q; m.gain = 1 + 0.35 * q; m.fast ||= p >= 0.5; m.up = p >= 0.75 ? 12 : 0; } else if (!rise.done) { rise.done = true; m.drop = true; }
    return m;
  }
  const calm = () => { if (!rise) return; rise.stop?.(); rise = null; riseShow(); };
  function riseGo() {
    if (rise) return calm(); if (!was) return toast(onStage() && o.from === 'song' ? 'Önce arpeji aç, sonra şarkıyı başlat' : 'Önce arpeji çal');
    const c = clock(), T = now(), t1 = c.anchor + Math.ceil(barAt(T, c) + o.riseBars - 0.5) * 240 / c.bpm; rise = { t0: T, t1, bar: 240 / c.bpm, k: c.k, stop: api.riser(t1) }; riseShow(); // ends on a bar line
  }
  function riseShow() {
    const T = now(), on = !!rise && T < rise.t1, tx = on ? '\ue005 ' + Math.ceil((rise.t1 - T) / rise.bar - 0.02) : '\ue015', p = on ? Math.round((T - rise.t0) / (rise.t1 - rise.t0) * 100) : 0;
    for (const id of ['soRise', 'stRise', 'stRiseT']) { const b = $(id); if (b.firstElementChild.textContent !== tx) { b.firstElementChild.textContent = tx; b.classList.toggle('on', on); b.setAttribute('aria-label', on ? 'Yükselişi durdur' : 'Yükselt: arpej ölçü başına kadar açılıp yükselir'); } if (b.style.getPropertyValue('--p') !== p + '%') b.style.setProperty('--p', p + '%'); }
  }

  // ---------- on / off ----------
  const isOn = () => onStage() ? (o.from === 'song' ? !!api.page().song?.arp : loopOn) : o.arp;
  function wanted() {
    if (S.tab === 'solo') return o.arp;
    if (onStage()) return isOn() && (o.arpSrc === 'hand' || o.from !== 'song' || api.page().playing);
    return o.arp && o.arpBg && o.arpSrc === 'chord';
  }
  const running = () => was;
  function turn(v) {
    if (onStage()) { if (o.from === 'song') { const s = api.page().song; if (s && v && !s.arps) s.arps = snap(); api.page().setArp(v); if (v && o.arpSrc !== 'hand' && !api.page().playing) toast('\ue00f Arpej hazır: \ue001 Başlat’a basınca şarkıyla çalar'); } else loopOn = v; } else { o.arp = v; save(); }
    if (v && !o.auto && !o.autoSet && !(onStage() && o.from === 'song')) { o.auto = true; $('soAuto').checked = true; save(); }  // chords that never move are no backing; the box says so and can be unticked
    draw();
  }
  function frame() {
    const w = wanted(); if (w && !was) { t0 = now() + 0.06; bpm0 = 0; last = null; if (o.auto) li = 0; } if (w !== was) { was = w; if (!w) { calm(); if (queue) { const q = queue; queue = null; load(q.i); } } draw(); }
    handFrame(); if (eng.ac) at(now()); mark(); status(); if (rise) { if (now() > rise.t1 + 0.3 || clock().k !== rise.k) calm(); else riseShow(); } if (w) stepShow(); else if (lit != null) { $('arpCells').children[lit]?.classList.remove('now'); lit = null; } if (o.arpCtl) handShow(); return w;
  }

  // ---------- the cards ----------
  $('loopLook').innerHTML = Object.entries(LOOKS).map(([k, [n]]) => `<option value="${esc(k)}">${n}</option>`).join('');
  $('loopN').innerHTML = Array.from({ length: MAX }, (_, i) => `<option>${i + 1}</option>`).join('');
  const opt = (v, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`;
  function kinds(b, cur, key) {
    const c = splitChord(b), one = c.root + c.rest, basic = BASIC.map(q => c.root + q), jz = [...new Set([jazzChord(one, key), ...JAZZ.map(q => c.root + q)])].filter(n => ok(n) && !basic.includes(n)), tr = triadKinds(one, key).filter(n => n.includes('/') && ok(n));
    return ([...basic, ...jz, ...tr].includes(cur) ? '' : opt(cur, cur)) + [['Temel', basic], ['Caz', jz], ['Triad (altta aynı bas)', tr]].map(([l, a]) => `<optgroup label="${l}">${a.map(n => opt(n, cur)).join('')}</optgroup>`).join('');
  }
  // written anew only when the chords change: an open menu must stay open while the loop moves on
  function cards() {
    const l = names(), mine = onStage() || !song(), key = mine ? keyOf() : detectKey(l), ls = lens(l.length), k0 = l.join(' ') + '|' + key + mine + ls + o.loop.map(x => x.b).join(' '); if (k0 === drawn) return; drawn = k0;
    const f = document.activeElement?.closest?.('.lc'), back = f && [f.dataset.i, document.activeElement.className];
    $('soChords').innerHTML = l.map((n, i) => { const b = mine ? o.loop[i].b : n, r = splitChord(b).root, pc = pcOf(r); return `<div class="lc" data-i="${i}"><button data-c="${i}" aria-label="${i + 1}. akor ${esc(n)}"><small>${i + 1}</small><span${n.length > 5 ? ' class="xl"' : ''}>${esc(n)}</span></button><select class="lr" aria-label="${i + 1}. akorun kökü">${ROOTS.map((x, k) => `<option value="${k}"${k === pc ? ' selected' : ''}>${k === pc ? esc(r) : x}</option>`).join('')}</select><select class="lk" aria-label="${i + 1}. akorun türü: temel, caz, triad">${kinds(b, n, key)}</select><select class="ln" aria-label="${i + 1}. akorun süresi">${(LENS.some(([v]) => v === ls[i]) ? LENS : [...LENS, [ls[i], ls[i] + ' ölçü']]).map(([v, x]) => `<option value="${v}"${v === ls[i] ? ' selected' : ''}>${x}</option>`).join('')}</select></div>`; }).join('') || '<p class="small">Akor yok. Örnek: Am F C G</p>';
    if (back) $('soChords').querySelector(`[data-i="${back[0]}"] .${back[1].split(' ')[0] || 'x'}`)?.focus({ preventScroll: true });
  }
  let marked = null; function mark(force) { const i = S.tab === 'solo' ? o.cur : li; if (i === marked && !force) return; marked = i; [...$('soChords').children].forEach((e, k) => e.classList.toggle('sel', k === i)); if (open && was) { const e = $('soChords').children[i], b = $('soChords'); if (e && b.scrollWidth > b.clientWidth) b.scrollTo({ left: e.offsetLeft - b.offsetLeft - 60, behavior: 'smooth' }); } }
  // why it is on and yet nothing is heard; empty when it should sound
  function quiet() {
    const c = cfg(), hand = o.arpSrc === 'hand'; if (!was || !eng.ac) return '';
    if (eng.muted) return '\ue040 Ses kapalı, çalınca duyulmaz'; if (eng.ac.state !== 'running') return 'Ses uykuda: ekrana bir kez dokun'; if (!(c.arpLevel > 0)) return 'Arpejin ses düzeyi 0: “Ses düzeyi”ni aç';
    if (c.arpOwn && !/[12]/.test(String(c.arpSteps).slice(0, ARP_CELLS[c.arpRate] || 16))) return 'Desendeki kutuların hepsi boş: birine dokun';
    return hand && !api.handOn() ? '\ue010 Notaları elin çalar: elini kameraya göster. Akorlar kendi çalsın istersen “Notalar nereden” → “Akorun sesleri”' : '';
  }
  function status() {
    const s = o.from === 'song', p = api.page(), q = quiet(); if ($('soArpS').textContent !== q) $('soArpS').textContent = q; if (!open) return;
    const t = !isOn() ? '' : q ? q : o.arpSrc === 'hand' ? 'Elini gezdir' : s ? (p.playing ? 'Şarkıyla çalıyor' : '\ue001 Başlat’a basınca şarkıyla çalar') : queue ? 'Ölçü başında geçecek' : 'Çalıyor'; if ($('stArpS').textContent !== t) $('stArpS').textContent = t;
  }
  const val = (id, v) => { if ($(id).value !== String(v)) $(id).value = v; };
  function draw() {
    cards(); mark(true); const st = onStage(), s = o.from === 'song', on = isOn(), l = names();
    $('loopSrc').querySelectorAll('button').forEach(b => { const x = (b.dataset.f === 'song') === (st ? s : song()); b.classList.toggle('sel', x); b.setAttribute('aria-pressed', x); }); $('loopSrc').hidden = !st && !o.song?.prog;
    $('loopBox').classList.toggle('follow', st && s); val('loopN', Math.min(MAX, l.length)); $('loopMinus').disabled = l.length < 2; $('loopPlus').disabled = l.length >= MAX; val('loopLook', song() && !st ? '' : o.look); $('loopOld').hidden = !o.old || (st && s);
    $('soAuto').checked = !!o.auto; if (document.activeElement !== $('soBars')) val('soBars', o.bars);
    if (document.activeElement !== $('soProg') && !bad) $('soProg').value = l.join(' ');
    $('soArpB').textContent = o.arp ? '\ue002 Arpeji durdur' : '\ue001 Arpeji çal'; $('soArpB').classList.toggle('on', o.arp);
    $('stArpP').textContent = on ? (s ? '\ue002 Kapat' : '\ue002 Durdur') : (matchMedia('(max-width:480px),(max-height:500px)').matches ? '\ue001 Çal' : s ? '\ue001 Şarkıyla çal' : '\ue001 Dizimi çal'); $('stArpP').classList.toggle('on', on); $('stArpC').checked = !!S.chart?.comp;
    controls(); chips(); $('stRise').hidden = o.arpSrc === 'hand'; $('stRiseT').hidden = !(st && was && !open && o.arpSrc !== 'hand'); riseShow();
    const h = $('stArpT'); h.classList.toggle('on', st && on); h.setAttribute('aria-expanded', open); h.setAttribute('aria-label', open ? 'Arpej şeridini kapat' : `Arpej${st && on ? ' açık' : ''}: ayarlarını aç`); status();
  }
  $('soChords').addEventListener('change', e => { const i = +e.target.closest('.lc').dataset.i, v = e.target.value; if (e.target.matches('.lr')) setRoot(i, +v); else if (e.target.matches('.ln')) setLen(i, +v); else setKind(i, v); });
  $('soChords').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { pick(+b.dataset.c); api.tap(+b.dataset.c, chords()[+b.dataset.c]); mark(true); } });
  $('loopSrc').onclick = e => { const b = e.target.closest('button'); if (b) source(b.dataset.f); };
  // the boxes for changing the chords stay away until they are wanted: the chord buttons get the room
  $('loopEd').onclick = () => { const v = $('loopBox').classList.toggle('led'); $('loopEd').setAttribute('aria-pressed', v); $('loopEd').classList.toggle('sel', v); $('loopEd').textContent = v ? 'Düzenlemeyi bitir' : 'Akorları düzenle'; };
  $('loopMinus').onclick = () => count(names().length - 1); $('loopPlus').onclick = () => count(names().length + 1); $('loopN').onchange = e => count(+e.target.value);
  $('loopLook').onchange = e => { const v = e.target.value; edit(() => { o.look = v; for (const x of o.loop) delete x.v; }); };
  $('loopOld').onclick = () => { const n = shape(); wear(o.old); o.old = n; if (o.from === 'song') source('own'); else done(); };
  $('soProg').onchange = e => { const t = split(e.target.value), l = clean(t.map(b => ({ b }))); if (!l.length) { bad = t.length; done(); return; } edit(() => { o.loop = l; o.look = ''; stash = []; }); bad = t.filter(x => !ok(x)).length; if (t.length - bad > MAX) toast(`En çok ${MAX} akor olur`); done(); };
  $('soAuto').onchange = e => { o.auto = e.target.checked; o.autoSet = 1; save(); }; // the length for all chords; those with their own take it too
  $('soBars').onchange = e => { o.bars = Math.max(1, Math.min(16, Math.round(+e.target.value) || 1)); if (!song() || onStage()) for (const x of o.loop) delete x.n; done(); };
  $('soArpB').onclick = () => turn(!o.arp); for (const id of ['soRise', 'stRise', 'stRiseT']) $(id).onclick = riseGo;

  // ---------- loops kept under a name ----------
  const pack = () => ({ ...shape(), loop: clean(o.loop), auto: !!o.auto, set: Object.fromEntries(KEYS.map(k => [k, o[k]])) }), same = p => JSON.stringify([clean(p.loop), p.look, p.bars, p.auto, p.set]) === JSON.stringify(Object.values(pack()));
  let asking = false, gone = null;
  function load(i) {
    const p = o.loops[i]; if (!p) return; const cur = o.loops.find(x => x.name === o.loopName); if (o.mine && !(cur && same(cur))) o.old = shape();
    wear(p); o.auto = !!p.auto; Object.assign(o, cleanArps(p.set)); o.loopName = p.name; o.mine = 1; bad = 0; if (o.from !== 'own') source('own'); else done();
  }
  function chips() {
    const st = onStage(), h = o.loops.map((p, i) => { const on = p.name === o.loopName && !(song() && !st); return `<button data-i="${i}" class="${on ? 'sel' : ''}${queue?.i === i ? ' wait' : ''}" aria-pressed="${on}">${esc(p.name)}${on && !same(p) ? ' •' : ''}</button>`; }).join('') + '<button class="lsv" aria-expanded="' + asking + '">\ue02d Dizimi kaydet</button>' + (gone ? '<button class="lsu">\ue00b Silineni geri al</button>' : '');
    if ($('loopSaved')._h !== h) $('loopSaved').innerHTML = $('loopSaved')._h = h; $('loopForm').hidden = !asking; $('loopDel').hidden = !o.loops.some(p => p.name === $('loopName').value.trim());
  }
  const ask = v => { asking = v; if (v) { gone = null; $('loopName').value = o.loops.some(p => p.name === o.loopName) ? o.loopName : names().slice(0, 4).join(' '); } draw(); if (v && !matchMedia('(pointer: coarse)').matches) $('loopName').select(); };
  $('loopSaved').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.matches('.lsv')) return ask(!asking); if (b.matches('.lsu')) { o.loops.splice(gone[0], 0, gone[1]); gone = null; save(); return draw(); }
    const i = +b.dataset.i; asking = false; if (was && !song()) { queue = queue?.i === i ? null : { i, bar: Math.ceil(barAt(now() + 0.21, clock()) - 1e-3) }; draw(); } else load(i); // while it plays, the change waits for the bar line
  };
  $('loopName').oninput = () => chips(); $('loopName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('loopSave').click(); } };
  $('loopSave').onclick = () => {
    const name = $('loopName').value.trim().slice(0, 30); if (!name) return toast('Diziye bir isim yaz'); if (song() && !onStage()) take(); const p = { name, ...pack() }, i = o.loops.findIndex(x => x.name === name);
    if (i >= 0) o.loops[i] = p; else o.loops.push(p); o.loopName = name; asking = false; save(); draw(); toast(i >= 0 ? `“${name}” güncellendi` : `“${name}” kaydedildi`);
  };
  $('loopNo').onclick = () => ask(false); $('loopDel').onclick = () => { const i = o.loops.findIndex(x => x.name === $('loopName').value.trim()); if (i < 0) return; gone = [i, o.loops.splice(i, 1)[0]]; queue = null; asking = false; save(); draw(); };

  // ---------- sound controls ----------
  const optS = l => Object.entries(l).map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('');
  $('soArpPat').innerHTML = optS(ARP_PATTERNS); $('soArpRate').innerHTML = optS(Object.fromEntries(Object.entries(ARP_RATES).map(([k, v]) => [k, v[0]])));
  $('arpRoot').innerHTML = Array.from({ length: 73 }, (_, i) => `<option value="${24 + i}">${midiLabel(24 + i)}</option>`).join('');
  const fillSound = () => { $('soArpSound').innerHTML = `<optgroup label="Çalgılar">${optS({ [STRINGS]: STRINGS_NAME, ...TONE_NAMES })}</optgroup><optgroup label="Synth">${optS(SOUND_NAMES)}</optgroup>` + (bank.sounds.length ? `<optgroup label="Kendi seslerim">${optS(Object.fromEntries(bank.sounds.map(x => ['u:' + x.id, x.name])))}</optgroup>` : ''); controls(); };
  const mySound = () => bank.sounds.find(x => 'u:' + x.id === cfg().arpSound), IDS = { soArpPat: 'arpPat', soArpRate: 'arpRate', soArpOct: 'arpOct', soArpSound: 'arpSound', soArpLevel: 'arpLevel', soArpGate: 'arpGate', soArpSwing: 'arpSwing', soArpBass: 'arpBass', soArpDly: 'arpDly', soArpVerb: 'arpVerb' };
  for (const [id, k] of Object.entries(IDS)) { const e = $(id), v = () => e.type === 'range' || k === 'arpOct' ? +e.value : e.value; if (e.type === 'range') e.oninput = () => put(k, v(), false); e.onchange = () => { put(k, v()); if (v() === STRINGS) loadStrings(eng.ac).catch(() => toast('\ue026 Keman sesi yüklenemedi, internete bağlanıp yeniden dene')); }; }
  function controls() {
    const c = cfg(), st = onStage() && o.from === 'song' ? api.page().song : null, u = mySound(); for (const [id, k] of Object.entries(IDS)) val(id, k === 'arpSound' && c[k] !== STRINGS && !SOUND_NAMES[c[k]] && !TONE_NAMES[c[k]] && !u ? 'pluck' : c[k]);
    $('arpFor').hidden = !st; if (st) $('arpFor').textContent = `Bu ses ayarları “${st.title}” şarkısına özel, onunla saklanır.`; $('arpOwn').checked = !!c.arpOwn; $('arpCells').hidden = $('arpCellsT').hidden = !c.arpOwn;
    const n = ARP_CELLS[c.arpRate] || 16, per = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 8 }[c.arpRate] || 4, h = Array.from({ length: n }, (_, i) => { const s = c.arpSteps[i]; return `<button data-i="${i}" class="s${s}${i % per === 0 ? ' b' : ''}" aria-label="${i + 1}. kutu: ${['sus', 'çal', 'vurgulu'][s]}"><i></i></button>`; }).join('');
    if ($('arpCells')._h !== h) { const f = document.activeElement?.closest?.('#arpCells button')?.dataset.i; $('arpCells').innerHTML = $('arpCells')._h = h; $('arpCells').dataset.n = n; lit = null; if (f) $('arpCells').children[f]?.focus({ preventScroll: true }); }
    $('arpRootL').hidden = !u; if (u) val('arpRoot', u.root); $('soRiseN').value = o.riseBars; $('arpCtl').value = o.arpCtl; $('arpCtl').closest('label').hidden = o.arpSrc === 'hand'; handShow();
  }
  // a box goes round: played, accented, silent
  $('arpCells').onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i, s = cfg().arpSteps; put('arpSteps', s.slice(0, i) + { 1: 2, 2: 0, 0: 1 }[s[i]] + s.slice(i + 1)); };
  $('arpOwn').onchange = e => put('arpOwn', e.target.checked);
  let lit = null; function stepShow() { const c = cfg(); if (!c.arpOwn || !$('arpCells').offsetParent) return; const k = clock(), n = +$('arpCells').dataset.n, i = mod(Math.floor((now() - k.anchor) * k.bpm / 60 / (ARP_RATES[c.arpRate] || ARP_RATES[4])[1] + 0.02), n); if (i === lit) return; $('arpCells').children[lit]?.classList.remove('now'); $('arpCells').children[lit = i]?.classList.add('now'); }
  function handShow() { const t = !ctl() ? '' : !seen ? 'El görünmüyor. Kamera açık olmalı.' : `Elin %${Math.round(lift * 100)} yukarıda${o.arpCtl.includes('f') && twice ? ' · 2 kat hız' : ''}`; if ($('arpHandS').textContent !== t) $('arpHandS').textContent = t; }
  $('arpCtl').onchange = e => { o.arpCtl = e.target.value; save(); handShow(); }; $('soRiseN').onchange = e => { o.riseBars = +e.target.value; save(); };
  $('arpRoot').onchange = e => { const u = mySound(); if (u) { u.root = +e.target.value; u.rootSet = true; u.cents = 0; bank.save(); } };
  $('arpUp').onclick = () => $('arpFile').click();
  $('arpFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      toast('Ses hazırlanıyor…'); await eng.wake(); const [id] = await bank.addSounds([f], { loop: false, att: 0.01, rel: 0.3 }), u = bank.sounds.find(x => x.id === id), b = bank.bufs.get(id)?.buf; if (!b) { await bank.removeSound(id); return toast('Bu dosya ses olarak açılamadı'); }
      const q = u.rootSet ? null : pitchOf(b); if (q && q.root >= 24 && q.root <= 96) { Object.assign(u, q); bank.save(); } put('arpSound', 'u:' + id); toast(u.rootSet || q ? `Ses eklendi, notası ${midiLabel(u.root)}` : 'Ses eklendi. Notası anlaşılamadı, “Sesin notası”ndan seç');
    } catch (er) { toast('Yüklenemedi: ' + er.message); }
  };
  $('bkBox').addEventListener('bankchange', fillSound); fillSound();

  // ---------- the strip on the stage: the same boxes, moved there while it is open ----------
  function show(v) {
    if (v === open) return; open = v; $('stArp').hidden = !v; $('liveStage').classList.toggle('arpo', v);
    if (v) { for (const id of ['loopBox', 'arpSet', 'arpEcho']) { const n = $(id), h = document.createComment(id); n.before(h); homes.push([h, n]); $('stArpIn').append(n); } } else { for (const [h, n] of homes) { h.after(n); h.remove(); } homes = []; }
    drawn = ''; asking = false; draw(); api.page().arpShown(v);
  }
  $('stArpT').onclick = () => show(!open); $('stArpX').onclick = () => show(false); $('stArpP').onclick = () => turn(!isOn());
  $('stArpC').onchange = () => $('chComp').click();
  draw();
  return {
    get open() { return open; }, show, draw, frame, clock, notes, mods, cfg, riseGo, names, chords, song, pick, get at() { return li; }, get bad() { return bad; }, get on() { return was; }, get ctl() { return was && !!ctl(); }, flip() { turn(!isOn()); return isOn(); },
    stage(v) { if (!v) { show(false); loopOn = false; } drawn = ''; draw(); },
    off() { o.arp = false; loopOn = false; queue = null; calm(); draw(); },
    songSet(prog, set, key) { o.song = { prog, set, key }; if (o.from === 'song') { o.set = set; o.key = key; } drawn = ''; },
  };
}
