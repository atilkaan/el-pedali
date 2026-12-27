// The arpeggiator's chords: the user's own loop (how many chords, which ones, all of them as "Caz" or "Triad") or the chords of the song,
// which chord sounds at which moment, and the strip that brings all of it to the stage screen.
import { parseChord, parseProg, noteSet } from './solo.js';
import { splitChord, transposeSym, detectKey, pcOf } from './chart.js';
import { jazzChord } from './jazz.js';
import { tastyTriad, plainTriad, triadKinds } from './triads.js';

const MAX = 16, ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const LOOKS = { '': ['Normal', b => b], j: ['🎷 Caz', jazzChord], r: ['△ Lezzetli triad', tastyTriad], p: ['△ Sade triad', plainTriad] };
const BASIC = ['', 'm', '7', 'm7', 'maj7', '6', 'm6', 'sus2', 'sus4', 'add9', '5', 'dim', 'aug'], JAZZ = ['maj9', 'm9', '9', '13', '7b9', '7#9', '7sus4', 'm11', 'm7b5', 'dim7', 'mmaj7'];
const ok = n => typeof n === 'string' && !!splitChord(n) && !!parseChord(n), mod = (a, n) => ((a % n) + n) % n, split = s => (s || '').split(/[\s,|]+/).filter(Boolean);

// api: { page() the Şarkı tab, changed() the chords shown on the Solo screen are others, tap(i, chord) a card was touched }
export function initArp({ S, save, eng, $, esc, toast, api }) {
  const o = S.solo, onStage = () => S.tab === 'chart' && !!api.page()?.stage;
  const clean = l => (Array.isArray(l) ? l : []).filter(x => ok(x?.b)).slice(0, MAX).map(x => ({ b: x.b, ...(ok(x.v) ? { v: x.v } : {}) }));
  o.loop = clean(o.loop); if (!o.loop.length) o.loop = clean(split(o.prog).map(b => ({ b }))); if (!o.loop.length) o.loop = ['Am', 'F', 'C', 'G'].map(b => ({ b }));
  if (!LOOKS[o.look]) o.look = ''; if (o.from !== 'own') o.from = 'song'; if (!(o.bars > 0)) o.bars = 2;
  let stash = [], bad = 0, open = false, loopOn = false, homes = [], drawn = '';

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
    if (onStage()) return; if (!song()) { if (o.from === 'song') { o.from = 'own'; o.ownSet = { set: o.set, key: o.key }; } return; } if (o.mine) o.old = { loop: o.loop, look: o.look };
    o.loop = clean(names().map(b => ({ b }))); o.look = ''; stash = []; source('own'); toast('Kendi dizin oldu, şarkının akorları değişmedi');
  }
  const done = () => { bad = bad && $('soProg').value ? bad : 0; save(); api.changed(); draw(); };
  const edit = f => { take(); bad = 0; f(); o.mine = 1; done(); };
  function count(n) {
    n = Math.max(1, Math.min(MAX, n)); edit(() => { while (o.loop.length > n) stash.push(o.loop.pop()); while (o.loop.length < n) o.loop.push(stash.pop() || { ...(o.loop[o.loop.length - 4] || o.loop[0]) }); }); // a new one repeats the chord four places before, as loops do
    if (li >= n) pick(0); $('soChords').lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function setRoot(i, pc) { edit(() => { const x = o.loop[i], c = splitChord(x.b), d = mod(pc - pcOf(c.root), 12), fl = /b/.test(ROOTS[pc]), t = s => transposeSym(s, d, fl); x.b = t(x.b); if (x.v) x.v = t(x.v); }); }
  function setKind(i, n) { edit(() => { const x = o.loop[i]; if (o.look || n.includes('/')) x.v = n; else { x.b = n; delete x.v; } }); }

  // ---------- which chord at which moment ----------
  let t0 = 0, i0 = 0, b0 = 0, li = 0, ck = '', kind = '', bpm0 = 0, an0 = 0;
  const now = () => eng.ac?.currentTime ?? 0, follow = () => o.from === 'song' && S.tab === 'chart' && !!api.page()?.playing; // the song itself says which chord it is
  function clock() {
    const s = api.page()?.clock(); if (s && follow()) return { k: 's', ...s };
    if (eng.drums?.running) return { k: 'd', anchor: eng.drums.origin, bpm: eng.bpm }; if (s) return { k: 's', ...s };
    if (bpm0 && bpm0 !== eng.bpm) t0 = now() - (now() - t0) * bpm0 / eng.bpm; bpm0 = eng.bpm; return { k: 'a', anchor: t0, bpm: eng.bpm };
  }
  const block = (t, c) => Math.floor((t - c.anchor) / (240 / c.bpm * o.bars) + 1e-4), raw = (t, c, n) => o.auto && n > 1 ? mod(i0 + block(t, c) - b0, n) : Math.max(0, Math.min(i0, n - 1));
  // place in the loop at time t; a new tempo, another clock or more chords never make it jump, and when drums or the song start it starts over with them
  function at(t) {
    const c = clock(), n = chords().length, k = [c.k, c.bpm, o.bars, o.auto, n].join();
    if (k !== ck || Math.abs(c.anchor - an0) > 0.01) { an0 = c.anchor; if (c.k !== kind && c.k !== 'a' && o.auto && c.anchor > now() - 0.15) { i0 = 0; b0 = 0; } else { i0 = Math.min(li, Math.max(0, n - 1)); b0 = block(now(), c); } ck = k; kind = c.k; }
    li = raw(now(), c, n); return raw(t, c, n);
  }
  function pick(i) { at(now()); i0 = li = i; b0 = block(now(), clock()); }
  const chordAt = t => follow() ? api.page().chordAt(t) : chords()[at(t)];
  function notes(t, hand) {
    if (o.arpSrc === 'hand') return hand();
    const ch = chordAt(t); if (!ch) return []; const lo = 12 * (o.base + 1), top = lo + 12 * o.arpOct, out = noteSet(ch, 'chord', o.base, o.arpOct).filter(n => n < top - 0.01);
    if (ch.bass != null && out.length && !ch.iv.some(v => (ch.root + v) % 12 === ch.bass)) { const b = out[0] - mod(out[0] - ch.bass, 12); if (b < out[0]) out.unshift(b); } // C/A: without its A it would only be C
    out.key = ch.name + (follow() ? '' : at(t)); return out;
  }

  // ---------- on / off ----------
  const isOn = () => onStage() ? (o.from === 'song' ? !!api.page().song?.arp : loopOn) : o.arp;
  function wanted() {
    if (S.tab === 'solo') return o.arp;
    if (onStage()) return isOn() && (o.arpSrc === 'hand' || o.from !== 'song' || api.page().playing);
    return o.arp && o.arpBg && o.arpSrc === 'chord';
  }
  let was = false; const running = () => was;
  function turn(v) {
    if (onStage()) { if (o.from === 'song') api.page().setArp(v); else loopOn = v; } else { o.arp = v; save(); }
    if (v && !o.auto && !o.autoSet && !(onStage() && o.from === 'song')) { o.auto = true; $('soAuto').checked = true; save(); }  // chords that never move are no backing; the box says so and can be unticked
    draw();
  }
  function frame() {
    const w = wanted(); if (w && !was) { t0 = now(); bpm0 = 0; ck = ''; if (o.auto) li = 0; } if (w !== was) { was = w; draw(); }
    if (eng.ac) at(now()); mark(); if (open) status(); return w;
  }

  // ---------- the cards ----------
  $('loopLook').innerHTML = Object.entries(LOOKS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('');
  $('loopN').innerHTML = Array.from({ length: MAX }, (_, i) => `<option>${i + 1}</option>`).join('');
  const opt = (v, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`;
  function kinds(b, cur, key) {
    const c = splitChord(b), one = c.root + c.rest, basic = BASIC.map(q => c.root + q), jz = [...new Set([jazzChord(one, key), ...JAZZ.map(q => c.root + q)])].filter(n => ok(n) && !basic.includes(n)), tr = triadKinds(one, key).filter(n => n.includes('/') && ok(n));
    return ([...basic, ...jz, ...tr].includes(cur) ? '' : opt(cur, cur)) + [['Temel', basic], ['Caz', jz], ['Triad (altta aynı bas)', tr]].map(([l, a]) => `<optgroup label="${l}">${a.map(n => opt(n, cur)).join('')}</optgroup>`).join('');
  }
  // written anew only when the chords change: an open menu must stay open while the loop moves on
  function cards() {
    const l = names(), mine = onStage() || !song(), key = mine ? keyOf() : detectKey(l), sig = l.join(' ') + '|' + key + mine + o.loop.map(x => x.b).join(' '); if (sig === drawn) return; drawn = sig;
    const f = document.activeElement?.closest?.('.lc'), back = f && [f.dataset.i, document.activeElement.className];
    $('soChords').innerHTML = l.map((n, i) => { const b = mine ? o.loop[i].b : n, r = splitChord(b).root, pc = pcOf(r); return `<div class="lc" data-i="${i}"><button data-c="${i}" aria-label="${i + 1}. akor ${esc(n)}"><small>${i + 1}</small><span${n.length > 5 ? ' class="xl"' : ''}>${esc(n)}</span></button><select class="lr" aria-label="${i + 1}. akorun kökü">${ROOTS.map((x, k) => `<option value="${k}"${k === pc ? ' selected' : ''}>${k === pc ? esc(r) : x}</option>`).join('')}</select><select class="lk" aria-label="${i + 1}. akorun türü: temel, caz, triad">${kinds(b, n, key)}</select></div>`; }).join('') || '<p class="small">Akor yok. Örnek: Am F C G</p>';
    if (back) $('soChords').querySelector(`[data-i="${back[0]}"] .${back[1].split(' ')[0] || 'x'}`)?.focus({ preventScroll: true });
  }
  let marked = null; function mark(force) { const i = S.tab === 'solo' ? o.cur : li; if (i === marked && !force) return; marked = i; [...$('soChords').children].forEach((e, k) => e.classList.toggle('sel', k === i)); if (open && was) { const e = $('soChords').children[i], b = $('soChords'); if (e && b.scrollWidth > b.clientWidth) b.scrollTo({ left: e.offsetLeft - b.offsetLeft - 60, behavior: 'smooth' }); } }
  function status() {
    const s = o.from === 'song', p = api.page(), t = !isOn() ? '' : o.arpSrc === 'hand' ? 'Elini gezdir' : s ? (p.playing ? 'Şarkıyla çalıyor' : '▶ Başlat’a basınca şarkıyla çalar') : 'Çalıyor'; if ($('stArpS').textContent !== t) $('stArpS').textContent = t;
  }
  const val = (id, v) => { if ($(id).value !== String(v)) $(id).value = v; };
  function draw() {
    cards(); mark(true); const st = onStage(), s = o.from === 'song', on = isOn(), l = names();
    $('loopSrc').querySelectorAll('button').forEach(b => { const x = (b.dataset.f === 'song') === (st ? s : song()); b.classList.toggle('sel', x); b.setAttribute('aria-pressed', x); }); $('loopSrc').hidden = !st && !o.song?.prog;
    $('loopBox').classList.toggle('follow', st && s); val('loopN', Math.min(MAX, l.length)); $('loopMinus').disabled = l.length < 2; $('loopPlus').disabled = l.length >= MAX; val('loopLook', song() && !st ? '' : o.look); $('loopOld').hidden = !o.old || (st && s);
    if (document.activeElement !== $('soProg') && !bad) $('soProg').value = l.join(' ');
    $('soArpB').textContent = o.arp ? '■ Arpeji durdur' : '▶ Arpeji çal'; $('soArpB').classList.toggle('on', o.arp);
    $('stArpP').textContent = on ? (s ? '■ Kapat' : '■ Durdur') : (s ? '▶ Şarkıyla çal' : '▶ Dizimi çal'); $('stArpP').classList.toggle('on', on); $('stArpC').checked = !!S.chart?.comp;
    const h = $('stArpT'); h.classList.toggle('on', st && on); h.setAttribute('aria-expanded', open); h.setAttribute('aria-label', open ? 'Arpej şeridini kapat' : `Arpej${st && on ? ' açık' : ''}: ayarlarını aç`); if (open) status();
  }
  $('soChords').addEventListener('change', e => { const i = +e.target.closest('.lc').dataset.i, v = e.target.value; if (e.target.matches('.lr')) setRoot(i, +v); else setKind(i, v); });
  $('soChords').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { pick(+b.dataset.c); api.tap(+b.dataset.c, chords()[+b.dataset.c]); mark(true); } });
  $('loopSrc').onclick = e => { const b = e.target.closest('button'); if (b) source(b.dataset.f); };
  $('loopMinus').onclick = () => count(names().length - 1); $('loopPlus').onclick = () => count(names().length + 1); $('loopN').onchange = e => count(+e.target.value);
  $('loopLook').onchange = e => { const v = e.target.value; edit(() => { o.look = v; for (const x of o.loop) delete x.v; }); };
  $('loopOld').onclick = () => { const n = { loop: o.loop, look: o.look }; o.loop = clean(o.old.loop); o.look = LOOKS[o.old.look] ? o.old.look : ''; o.old = n; stash = []; if (o.from === 'song') source('own'); else done(); };
  $('soProg').onchange = e => { const t = split(e.target.value), l = clean(t.map(b => ({ b }))); if (!l.length) { bad = t.length; done(); return; } edit(() => { o.loop = l; o.look = ''; stash = []; }); bad = t.filter(x => !ok(x)).length; if (t.length - bad > MAX) toast(`En çok ${MAX} akor olur`); done(); };
  $('soAuto').addEventListener('change', () => { o.autoSet = 1; save(); });
  $('soArpB').onclick = () => turn(!o.arp);

  // ---------- the strip on the stage: the same boxes, moved there while it is open ----------
  function show(v) {
    if (v === open) return; open = v; $('stArp').hidden = !v; $('liveStage').classList.toggle('arpo', v);
    if (v) { for (const id of ['loopBox', 'arpSet']) { const n = $(id), h = document.createComment(id); n.before(h); homes.push([h, n]); $('stArpIn').append(n); } } else { for (const [h, n] of homes) { h.after(n); h.remove(); } homes = []; }
    drawn = ''; draw(); api.page().arpShown(v);
  }
  $('stArpT').onclick = () => show(!open); $('stArpX').onclick = () => show(false); $('stArpP').onclick = () => turn(!isOn());
  $('stArpC').onchange = () => $('chComp').click();
  draw();
  return {
    get open() { return open; }, show, draw, frame, clock, notes, names, chords, song, pick, get at() { return li; }, get bad() { return bad; }, get on() { return was; },
    stage(v) { if (!v) { show(false); loopOn = false; } drawn = ''; draw(); },
    off() { o.arp = false; loopOn = false; draw(); },
    songSet(prog, set, key) { o.song = { prog, set, key }; if (o.from === 'song') { o.set = set; o.key = key; } drawn = ''; },
  };
}
