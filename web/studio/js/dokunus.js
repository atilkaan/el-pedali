// The Dokunuş screen: a touch surface that shapes a violin, plays the chords of the song on four strings or moves the pedals; notes come from the
// screen keys, a MIDI keyboard, the song or the finger itself. The mouth can play the chords while both hands are on the guitar.
import { PEDALS } from './pedals.js';
import { Strings } from './keman.js';
import { noteSet, midiName, SCALES, SCALE_GROUPS, accName } from './solo.js';
import { TARGETS, MOVES, SWITCHES, CURVES, LAYOUTS, DESK, Surface, MidiOut, layout, sound, isFx, fxOf, clamp, readMidi, voices } from './touch.js';

const SOUND = { inst: 0, vib: 0.22, vibRate: 5.6, press: 0.5, pos: 0.35, bright: 0.5, noise: 0.3, ring: 0.6, room: 0.3, level: 0.8, slide: 0.07, bend: 2, sord: 0, trem: 0, harm: 2, la: 440 };
const RANGES = { vib: [0, 1], vibRate: [3, 8], press: [0, 1], pos: [0, 1], bright: [0, 1], noise: [0, 1], ring: [0, 1], room: [0, 1], level: [0, 1], slide: [0, 0.5], bend: [0.5, 12], la: [430, 450], inst: [0, 2], sord: [0, 1], trem: [0, 2], harm: [2, 3] };
const COL = ['#fff6e6', '#6fd0ff', '#b8e62e', '#ff9ccd'], SNAP = new Set(['wah', 'whammy', 'filter', 'talk']); // these pedals are only open while the finger is there
const num = (n, k = 2) => n.toFixed(k).replace('.', ','), pct = v => '%' + Math.round(v * 100);

export function initTouch({ S, save, eng, $, esc, toast, midi, mouth, fx, cam, page, arp }) {
  const T = S.touch = { bank: 'A', src: 'keys', oct: 4, poly: 'mono', set: 'penta', fx: false, auto: true, out: false, own: true, snap: true, mouth: false, thr: 0.15, midiIn: false, swamOct: 0, ...(S.touch || {}) };
  for (const [k, d] of [['A', 'reel'], ['B', 'wah']]) if (!sound(T[k])) T[k] = layout(d); if (!['keys', 'chord', 'scale'].includes(T.src)) T.src = 'keys'; if (T.bank !== 'B') T.bank = 'A'; if (!(T.oct >= 2 && T.oct <= 6)) T.oct = 4;
  T.snd = { ...SOUND, ...T.snd }; for (const [k, [a, b]] of Object.entries(RANGES)) if (!(T.snd[k] >= a && T.snd[k] <= b)) T.snd[k] = SOUND[k]; if (!SCALES[T.set] && !['chord', 'penta', 'scale'].includes(T.set)) T.set = 'penta'; if (!(T.thr >= 0.03 && T.thr <= 0.6)) T.thr = 0.15;
  const cur = () => T[T.bank], surf = new Surface(cur()), str = new Strings(eng), out = new MidiOut(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let full = false, val = {}, by = {}, wheel = 0, ready = false, opening = null; const here = () => S.tab === 'dokun';

  // ---------- sound ----------
  const running = () => eng.ac?.state === 'running';
  const open = () => opening ??= (async () => { await eng.wake(); if (!running()) await eng.ac.resume(); str.route(T.fx); await str.ready(); ready = true; sent = { solo: {}, quartet: {} }; str.room(T.snd.room); $('dkWake').hidden = true; })().catch(e => { opening = null; toast('Ses açılamadı'); throw e; });
  let sent = { solo: {}, quartet: {} };
  const push = (who, y) => { const d = {}, s = sent[who]; let any = false; for (const k in y) if (s[k] !== y[k]) { d[k] = s[k] = y[k]; any = true; } if (any) str.send(who, { set: d }); };
  const own = () => T.own || !(T.out && midi.out);

  // ---------- melody: screen keys, MIDI keyboard, one finger ----------
  const on = [null, null, null, null]; let down = [], hold = false, sus = false, auto = null; // on: what the four voices play · down: keys held now, oldest first · auto: { t, vel } the touch of the key gives the loudness
  const send = (n, v) => { if (T.out && midi.out) midi.raw([(v ? 0x90 : 0x80) | (S.midi.ch - 1), n, Math.round(v * 127)]); };
  function start(i, n, vel) { const old = on[i]; if (old === n) quit(i); const tied = on[i] != null; on[i] = n; if (own()) str.send('solo', { on: [n, vel, tied ? T.snd.slide : 0, i, tied] }); send(n, Math.max(0.01, vel)); if (tied) send(old, 0); }
  function quit(i) { if (on[i] == null) return; send(on[i], 0); on[i] = null; str.send('solo', { off: i }); }
  const hush = () => { down = []; on.forEach((_, i) => quit(i)); lit(); };
  function press(n, vel = 0.7) {
    if (hold && on.includes(n) && !down.length) { quit(on.indexOf(n)); return lit(); } down = down.filter(x => x !== n); down.push(n);
    if (T.auto && surf.used?.expr == null && !(by.expr === 'm' && performance.now() - ccT < 4000)) auto = { t: performance.now(), vel }; else auto = null;
    if (T.poly === 'mono') start(0, n, vel); else { let i = on.indexOf(n); if (i < 0) i = on.indexOf(null); if (i < 0) i = on.findIndex(x => !down.includes(x)); if (i < 0) i = age.indexOf(Math.min(...age)); age[i] = performance.now(); on[i] === n || quit(i); start(i, n, vel); } lit();
  }
  const age = [0, 0, 0, 0];
  function release(n) { if (!down.includes(n)) return; down = down.filter(x => x !== n); settle(); }
  function settle() { // which notes still have a reason to sound
    if (hold || sus) return lit(); if (T.poly === 'mono') { const k = down.at(-1); if (k == null) quit(0); else if (on[0] !== k) start(0, k, 0.5); for (const i of [1, 2, 3]) quit(i); } else on.forEach((n, i) => { if (n != null && !down.includes(n)) quit(i); }); lit();
  }
  let ccT = 0; const CC = Object.fromEntries(MOVES.filter(k => TARGETS[k].cc).map(k => [TARGETS[k].cc, k])); CC[2] = 'expr'; let asked = 0;
  function heard(bytes) {
    const m = readMidi(bytes); if (!m) return;
    if (m.on != null) { if (!ready) { if (running()) open().catch(() => {}); else if (performance.now() - asked > 4000) { asked = performance.now(); toast('Ekrana bir kez dokun, ses açılsın'); } } press(m.on, m.vel); }
    else if (m.off != null) release(m.off); else if (m.stop) { sus = false; hush(); } else if (m.bend != null) wheel = m.bend;
    else if (m.cc === 64) { sus = m.v >= 0.5; if (!sus) settle(); } else if (CC[m.cc]) { const k = CC[m.cc]; val[k] = m.v; by[k] = 'm'; ccT = performance.now(); if (k === 'expr') auto = null; }
  }

  // ---------- chords: the song that plays, or the loop of the Solo screen ----------
  let quart = null, last = null, armed = true, mGate = false, mExpr = 0;
  const chordNow = () => { const p = page(); if (p?.playing) return p.chordAt(eng.ac.currentTime + 0.01); return here() ? arp().chords()[arp().at] || null : null; };
  function chord(ch) {
    const k = ch ? ch.name : null; if (k === quart) return; const was = quart; quart = k;
    if (!ch) { str.send('quartet', { off: 'all' }); return; } const v = voices(ch, last); v.forEach((n, i) => { if (was && last?.[i] === n && !surf.sw.pizz && !surf.sw.legno) return; str.send('quartet', { on: [n, 0.45, was ? 0.05 : 0, i, !!was, DESK[i]] }); }); last = v;
  }

  // ---------- one finger on a scale ----------
  let lane = -1, tones = []; const scaleNotes = () => { const c = arp().chords(), ch = (ready && chordNow()) || c[arp().at] || c[0]; return ch ? noteSet(ch, T.set, T.oct - [0, 0, 1][T.snd.inst], 2) : []; };
  function scale(f) {
    const n = tones.length; if (!f || !n) { if (lane >= 0) { lane = -1; hush(); } return; }
    const x = f.x * n, i = clamp(Math.floor(x), 0, n - 1); if (lane >= 0 && lane < n && Math.abs(x - lane - 0.5) < 0.62 && on[0] === tones[lane]) return; // a finger on the edge does not flicker between two notes
    const note = tones[i]; if (on[0] === note) { lane = i; return; } lane = i; down = [note]; start(0, note, 0.6); lit();
  }

  // ---------- every picture ----------
  let lastT = 0, moved = 0, gap = 0.016, held = new Set();
  const plays = f => cur().z.some(z => z.on && surf.inside(z, f) && (z.T !== 'none' || ['X', 'Y', 'Z'].some(a => z[a].d !== 'none' && !isFx(z[a].d))));
  function frame(now) {
    const dt = clamp((now - lastT) / 1000, 0.001, 0.1); lastT = now; gap += (dt - gap) * 0.1; const see = here(); if (!see && (surf.f.size || lane >= 0 || hold)) leave();
    if (!ready) { if ((see || T.mouth) && running()) open().catch(() => {}); if (see) draw(now); return; }
    surf.step(dt, T.src === 'scale' ? 'bend' : null); const u = surf.used;
    for (const d in surf.v) if (d in u) { val[d] = surf.v[d]; by[d] = 'f'; } else if (by[d] === 'f') val[d] = surf.v[d]; if (u.expr != null) auto = null;
    // pedals
    const now1 = new Set(); for (const d in surf.v) if (isFx(d)) { const { type, param } = fxOf(d); if (d in u) { now1.add(type); if (!held.has(type)) { held.add(type); if (SNAP.has(type) && T.snap) fx.hold(type, true); else fx.open(type); } } if (d in u || by[d] === 'f') fx.move(type, param, surf.v[d]); }
    for (const t of held) if (!now1.has(t)) { held.delete(t); if (SNAP.has(t) && T.snap) fx.hold(t, false); }
    // who plays
    const f = [...surf.f.values()].sort((a, b) => a.i - b.i).find(plays); if (T.src === 'scale' && see) { tones = scaleNotes(); scale(f); }
    const m = T.mouth && cam.on() ? mouth.val['M.open'] || 0 : 0; if (m < T.thr * 0.7) armed = true; mGate = armed && T.mouth && (see || !!page()?.playing) && m > (mGate ? T.thr * 0.7 : T.thr); mExpr = mGate ? 0.18 + 0.82 * clamp((m - T.thr * 0.7) / 0.6) : 0;
    const touch = T.src === 'chord' && see && !!f, ch = touch || mGate ? chordNow() : null; chord(ch);
    // values
    const s = T.snd, sw = surf.sw, g = k => val[k] ?? s[k], b = ((surf.v.bend ?? 0.5) - 0.5) * 2 * (T.src === 'scale' ? 0 : 1);
    let e = val.expr ?? 0.55; if (auto) { const a = (now - auto.t) / 1000; e = (0.4 + 0.42 * auto.vel) * (a < 0.45 ? 0.8 + 0.2 * a / 0.45 : 1 - 0.1 * clamp((a - 0.45) / 2)); }
    const y = { vib: g('vib'), press: g('press'), pos: g('pos'), bright: g('bright'), noise: s.noise, ring: s.ring, vibRate: s.vibRate, sord: s.sord, la: s.la, harm: sw.harm ? s.harm : 0, trem: sw.trem ? 2 : s.trem, mode: sw.legno ? 2 : sw.pizz ? 1 : 0, lag: clamp(Math.round(gap * 900) / 1000, 0.012, 0.035) };
    push('solo', { ...y, inst: s.inst, expr: e, bend: (b + wheel) * s.bend, level: s.level * (T.poly === 'mono' ? 1 : 0.45) }); // room for four voices at once
    push('quartet', { ...y, expr: Math.max(touch ? val.expr ?? 0.55 : 0, mExpr), bend: touch ? b * s.bend : 0, level: s.level * 0.32 });
    if (roomSent !== g('room')) str.room(roomSent = g('room'));
    if (T.out && midi.out) for (const q of out.bytes({ expr: e, bend: clamp(0.5 + (b + wheel) / 2), vib: g('vib'), press: g('press'), pos: g('pos'), bright: g('bright') }, sw, { ch: S.midi.ch, oct: T.swamOct })) midi.raw(q);
    if (see) { if (now - moved > 200) { moved = now; status(); } draw(now); }
  }
  let roomSent = null;
  function leave() { surf.clear(); lane = -1; if (hold) { hold = false; mark(); } fingers.clear(); if (on.some(x => x != null) || down.length) hush(); }
  addEventListener('elpedali-panic', () => { surf.clear(); fingers.clear(); lane = -1; hold = sus = false; armed = mGate = false; hush(); if (quart) { quart = null; str.send('quartet', { off: 'all' }); } mark(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { sus = false; leave(); hush(); } });

  // ---------- surface: fingers ----------
  const cv = $('dkPad'), c = cv.getContext('2d'), wood = document.createElement('canvas'), trails = new Map(); let W = 0, H = 0, D = 1, area = null;
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; };
  const size = e => { const g = Math.max(e.width || 0, e.height || 0); if (e.pointerType === 'pen') return e.pressure; if (e.pointerType !== 'touch' || g <= 2) return null; area = g; return clamp((g - 14) / 46); };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); if (!ready) return; try { cv.setPointerCapture(e.pointerId); } catch {} surf.put(e.pointerId, ...at(e), size(e)); });
  cv.addEventListener('pointermove', e => { if (surf.f.has(e.pointerId)) surf.put(e.pointerId, ...at(e), size(e)); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, e => surf.lift(e.pointerId));
  cv.addEventListener('contextmenu', e => e.preventDefault()); $('dkWake').onclick = () => open().catch(() => {}); // a browser opens the sound on a finished tap only, so the first tap is this button

  // ---------- keys on the screen ----------
  const WH = [0, 2, 4, 5, 7, 9, 11], BL = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]]; let octs = 1;
  function keys() {
    octs = $('dkKeys').clientWidth >= 640 ? 2 : 1; const k = 12 * (T.oct + 1 - [0, 1, 2][T.snd.inst]), w = 100 / (7 * octs + 1); let h = '';
    for (let o = 0; o <= octs; o++) for (const [i, d] of WH.entries()) if (o < octs || !i) h += `<button class="w" data-n="${k + 12 * o + d}" style="left:${(7 * o + i) * w}%;width:${w}%">${midiName(k + 12 * o + d)}</button>`;
    for (let o = 0; o < octs; o++) for (const [d, i] of BL) h += `<button class="b" data-n="${k + 12 * o + d}" aria-label="${midiName(k + 12 * o + d)}" style="left:${(7 * o + i + 1) * w - w * 0.31}%;width:${w * 0.62}%"></button>`;
    $('dkKeys').innerHTML = h; lit();
  }
  const lit = () => { for (const b of $('dkKeys').children) b.classList.toggle('on', on.includes(+b.dataset.n)); };
  const fingers = new Map(), under = e => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#dkKeys button'); if (!b) return null; const r = b.getBoundingClientRect(); return [+b.dataset.n, 0.4 + 0.55 * clamp((e.clientY - r.top) / r.height)]; }; // lower on the key = harder
  const box = $('dkKeys');
  box.addEventListener('pointerdown', e => { e.preventDefault(); if (!ready) return; const k = under(e); if (!k) return; try { box.setPointerCapture(e.pointerId); } catch {} fingers.set(e.pointerId, k[0]); press(...k); });
  box.addEventListener('pointermove', e => { const o = fingers.get(e.pointerId); if (o == null) return; const k = under(e); if (!k || k[0] === o) return; fingers.set(e.pointerId, k[0]); press(...k); release(o); });
  for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, e => { if (!ready) return open().catch(() => {}); const n = fingers.get(e.pointerId); if (n == null) return; fingers.delete(e.pointerId); release(n); });
  box.addEventListener('click', e => { if (e.detail === 0 && e.target.dataset.n) { const n = +e.target.dataset.n; open().then(() => { press(n); setTimeout(() => release(n), 500); }, () => {}); } }); // Enter on a focused key
  const typed = {}, LET = 'awsedftgyhujk';
  addEventListener('keydown', e => {
    if (!here() || e.target.matches?.('input:not([type=range]),select,textarea') || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return; if (e.key === 'Shift') { surf.key = true; return; }
    const i = LET.indexOf(e.key.toLowerCase()); if (i < 0 || e.repeat || !e.key) return; const n = 12 * (T.oct + 1 - [0, 1, 2][T.snd.inst]) + i; typed[e.code] = n; open().then(() => { if (typed[e.code] === n) press(n); }, () => {});
  });
  addEventListener('keyup', e => { if (e.key === 'Shift') surf.key = false; if (typed[e.code] != null) { release(typed[e.code]); delete typed[e.code]; } });
  addEventListener('blur', () => { surf.key = false; });

  // ---------- drawing ----------
  const pure = () => { const t = surf.targets(); return t.length > 0 && t.every(isFx); };
  const nameOf = d => { if (!isFx(d)) return TARGETS[d].n; const { type, param } = fxOf(d), p = PEDALS[type]; return p ? p.name + (param === p.expr ? '' : ' · ' + p.params[param]?.l) : '?'; };
  function paint() { // the board under the fingers: a violin top, or a pedal when nothing but pedals is moved
    D = Math.min(2, devicePixelRatio || 1); W = Math.round(cv.clientWidth * D); H = Math.round(cv.clientHeight * D); if (!W || !H) return; cv.width = wood.width = W; cv.height = wood.height = H; const g = wood.getContext('2d'), u = Math.min(H / 400, W / 640);
    if (pure()) {
      const col = PEDALS[fxOf(surf.targets()[0]).type]?.color || '#ff6b1a', z = g.createLinearGradient(0, 0, 0, H); z.addColorStop(0, '#2b2622'); z.addColorStop(1, '#161210'); g.fillStyle = z; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#ffffff0a' : '#00000030'; g.fillRect(0, i / 26 * H, W, H / 52); } g.fillStyle = col; g.fillRect(0, 0, W, 6 * D); g.fillRect(0, H - 6 * D, W, 6 * D); return;
    }
    const z = g.createRadialGradient(W * .5, H * .5, H * .15, W * .5, H * .5, Math.max(W, H) * .62); z.addColorStop(0, '#e08a2c'); z.addColorStop(.55, '#b4541a'); z.addColorStop(1, '#5a1f0c'); g.fillStyle = z; g.fillRect(0, 0, W, H);
    let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let y = 0; y < H; y += (3 + rnd() * 5) * u) { g.strokeStyle = `rgba(60,18,4,${.06 + rnd() * .13})`; g.lineWidth = (.6 + rnd() * 1.3) * u; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * .3, y + (rnd() - .5) * 7 * u, W * .7, y + (rnd() - .5) * 7 * u, W, y + (rnd() - .5) * 4 * u); g.stroke(); }
    const kx = W * .66;
    for (const s of [-1, 1]) { g.save(); g.translate(kx, H * .5 + s * H * .33); g.scale(u * 1.05, u * s * 1.05); const f = new Path2D('M-88 -14C-74 -30 -48 -22 -30 -8C-4 10 26 22 50 10C62 4 66 -8 58 -16'); g.lineCap = 'round'; g.strokeStyle = 'rgba(255,190,110,.35)'; g.lineWidth = 15; g.stroke(f); g.strokeStyle = '#1a0803'; g.lineWidth = 10; g.stroke(f); g.fillStyle = '#1a0803'; for (const [x, y, q] of [[-88, -10, 10], [56, -14, 11]]) { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); } g.restore(); }
    g.fillStyle = 'rgba(40,10,2,.45)'; g.fillRect(0, H * .345 + 8 * u, W * .3, H * .33); const eb = g.createLinearGradient(0, H * .33, 0, H * .67); eb.addColorStop(0, '#2c211c'); eb.addColorStop(.35, '#17110e'); eb.addColorStop(1, '#0c0807'); g.fillStyle = eb; g.beginPath(); g.roundRect(-20, H * .335, W * .3 + 20, H * .33, [0, 10 * u, 10 * u, 0]); g.fill();
    g.fillStyle = 'rgba(40,10,2,.45)'; g.fillRect(kx + 4 * u, H * .335, 16 * u, H * .35); g.fillStyle = '#e9c48c'; g.beginPath(); g.roundRect(kx - 6 * u, H * .325, 13 * u, H * .35, 5 * u); g.fill(); g.fillStyle = '#c4935a'; g.fillRect(kx + 3 * u, H * .335, 4 * u, H * .33);
  }
  const STR = [.39, .463, .537, .61]; let shake = 0;
  function tag(t, x, y, col, w = Infinity, up = 0) { c.font = `600 ${13 * D}px "IBM Plex Sans",sans-serif`; const g = c.measureText(t).width + 14 * D; if (g > w) return false; c.fillStyle = 'rgba(20,8,2,.78)'; c.beginPath(); c.roundRect(x, y, g, 22 * D, 5 * D); c.fill(); c.fillStyle = col; c.textBaseline = 'top'; c.fillText(t, x + 7 * D, y + 4 * D + up); return true; }
  function draw(t) {
    if (!W || !cv.clientWidth) return; const u = Math.min(H / 400, W / 640), fxOnly = pure(); c.drawImage(wood, 0, 0);
    if (!fxOnly) {
      const lvl = T.src === 'chord' || quart ? str.meter.quartet : str.meter.solo, kx = W * .66; shake += (Math.min(1, lvl * 8) - shake) * .3; const act = quart ? [0, 1, 2, 3] : on.filter(n => n != null).map(n => clamp(Math.floor((82 - [0, 7, 19][T.snd.inst] - n) / 7), 0, 3));
      STR.forEach((y, i) => { const a = act.includes(i), b = a ? shake * 7 * u : 0; c.strokeStyle = 'rgba(30,8,0,.4)'; c.lineWidth = 2 * u; c.beginPath(); c.moveTo(0, H * y + 5 * u); c.lineTo(W, H * y + 5 * u); c.stroke(); c.strokeStyle = a ? '#fff' : '#e7dccb'; c.lineWidth = (1.4 + i * .55) * u; c.beginPath(); c.moveTo(0, H * y); if (b && !calm) { c.quadraticCurveTo(kx / 2, H * y + b * Math.sin(t / 22 + i) * 2, kx, H * y); } c.lineTo(W, H * y); c.stroke(); });
      if (T.src === 'scale') { if (!ready) tones = scaleNotes(); const n = tones.length; c.textAlign = 'center'; c.textBaseline = 'bottom'; tones.forEach((m, i) => { const x = i / n * W, w = W / n; if (i === lane) { c.fillStyle = 'rgba(255,240,200,.35)'; c.fillRect(x, 0, w, H); } c.fillStyle = 'rgba(20,8,2,.5)'; c.fillRect(x, 0, D, H); c.font = `800 ${Math.min(17 * D, w * .62)}px "IBM Plex Sans",sans-serif`; c.fillStyle = 'rgba(20,8,2,.75)'; c.fillRect(x + D, H - 25 * D, w - D, 25 * D); c.fillStyle = i === lane ? '#5be37d' : '#fff'; c.fillText(accName(m)[0], x + w / 2, H - 4 * D); }); c.textAlign = 'left'; }
    }
    const foot = T.src === 'scale' && !fxOnly ? 28 * D : 0; let row = {};
    cur().z.forEach((z, n) => {
      if (!z.on) return; const x = z.x * W, y = (1 - z.y - z.h) * H, w = z.w * W, h = z.h * H, inn = [...surf.f.values()].some(f => surf.inside(z, f)), i = 2 * D + n * 1.5 * D, xs = z.X.d !== 'none' && !(T.src === 'scale' && z.X.d === 'bend') ? '↔ ' + nameOf(z.X.d) : T.src === 'scale' && z.X.d === 'bend' ? '↔ Nota' : '';
      if (z.T !== 'none' && inn) { c.fillStyle = 'rgba(255,240,200,.3)'; c.fillRect(x, y, w, h); } c.strokeStyle = COL[n]; c.globalAlpha = inn ? 1 : .75; c.lineWidth = (inn ? 3 : 1.5) * D; c.strokeRect(x + i, y + i, w - 2 * i, h - 2 * i); c.globalAlpha = 1;
      const l = [z.T !== 'none' && nameOf(z.T), xs, z.Y.d !== 'none' && '↕ ' + nameOf(z.Y.d), z.Z.d !== 'none' && '◉ ' + nameOf(z.Z.d)].filter(Boolean); if (!l.length) return; const s = l.join('   '), by1 = z.h > .5 ? y + h - 30 * D - foot : y + 8 * D, k = Math.round(by1 + x / W);
      row[k] = (row[k] || 0) + 1; if (tag(s, x + 8 * D, by1 - (row[k] - 1) * 26 * D, COL[n], w - 10 * D)) return;
      if (w > 90 * D) { l.forEach((q, j) => tag(q, x + 8 * D, by1 - (l.length - 1 - j) * 25 * D * (z.h > .5 ? 1 : -1), COL[n])); return; } // narrow strip: the words stand up
      c.save(); const g = c.measureText(s).width + 14 * D; c.translate(x + w / 2 - 11 * D, y + h / 2 + g / 2); c.rotate(-Math.PI / 2); tag(s, 0, 0, COL[n]); c.restore();
    });
    if (fxOnly) surf.targets().forEach((d, i, a) => { const { type } = fxOf(d), v = surf.v[d], bw = Math.min(W * .34, 170 * D), x = W / 2 + (i - (a.length - 1) / 2) * (bw + 20 * D) - bw / 2, y = H * .5; c.fillStyle = '#000a'; c.fillRect(x, y, bw, 12 * D); c.fillStyle = PEDALS[type]?.color || '#fff'; if (v != null) c.fillRect(x, y, bw * v, 12 * D); c.font = `900 ${26 * D}px "Big Shoulders Display",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillText(nameOf(d) + (fx.at(type) < 0 ? ' yok' : v == null ? '' : ' ' + Math.round(v * 100)), x + bw / 2, y - 6 * D); c.textAlign = 'left'; });
    for (const [id, f] of surf.f) { let z = trails.get(id); if (!z) trails.set(id, z = []); z.push([f.x * W, (1 - f.y) * H, t]); }
    c.lineCap = c.lineJoin = 'round'; for (const [id, z] of trails) { while (z.length && t - z[0][2] > 650) z.shift(); if (!z.length) { trails.delete(id); continue; } for (let i = 1; i < z.length; i++) { const y = 1 - (t - z[i][2]) / 650; c.strokeStyle = `rgba(255,236,170,${y * .28})`; c.lineWidth = 20 * u * y + 4; c.beginPath(); c.moveTo(z[i - 1][0], z[i - 1][1]); c.lineTo(z[i][0], z[i][1]); c.stroke(); c.strokeStyle = `rgba(255,250,232,${y})`; c.lineWidth = 6 * u * y + 1; c.stroke(); } }
    for (const f of surf.f.values()) { const x = f.x * W, y = (1 - f.y) * H, r = Math.max(18 * D, (26 + (f.z ?? .3) * 26) * u); c.fillStyle = 'rgba(255,248,225,.35)'; c.strokeStyle = '#fff'; c.lineWidth = 3 * D; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); if (surf.pressed) { c.lineWidth = 2 * D; c.beginPath(); c.arc(x, y, r * 1.5, 0, 7); c.stroke(); } }
    const say = !ready ? '' : quart ? quart : T.src === 'chord' && !fxOnly ? (chordTxt ? 'Parmağını koy: ' + chordTxt : 'Önce şarkıyı başlat ya da akor seç') : !surf.f.size && !on.some(x => x != null) ? (T.src === 'keys' && !fxOnly ? 'Tuşa bas, burada parmağını gezdir' : 'Parmağını burada gezdir') : '';
    if (say) { c.font = `800 ${Math.round((quart ? 44 : 22) * D)}px "Big Shoulders Display",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const g = Math.min(W * .94, c.measureText(say).width + 28 * D), h = (quart ? 58 : 36) * D, y = H * .27; c.fillStyle = 'rgba(20,8,2,.82)'; c.beginPath(); c.roundRect(W / 2 - g / 2, y - h / 2, g, h, 8 * D); c.fill(); c.fillStyle = quart ? '#ffd23f' : '#fff'; c.fillText(say, W / 2, y + D, W * .92); c.textAlign = 'left'; }
  }
  new ResizeObserver(() => { if (cv.clientWidth) { paint(); const o = $('dkKeys').clientWidth >= 640 ? 2 : 1; if (o !== octs) keys(); draw(performance.now()); } }).observe(cv);

  // ---------- buttons under the surface ----------
  const SRC = { keys: ['🎹', 'Tuşlar'], chord: ['🎼', 'Şarkının akoru'], scale: ['☝', 'Tek parmak'] }; let chordTxt = '', chipSig = '';
  const HINT = { keys: 'Notayı tuşlardan ya da MIDI klavyeden bas, öbür elinin parmağıyla yüzeyde şekil ver.', chord: 'Parmağın yüzeye değdiği sürece dört yaylı o anki akoru çalar, kalkınca susar.', scale: 'Tek parmakla çal: sağa sola nota, yukarı aşağı ses yüksekliği. Notalar akora ve gama uyar.' };
  function mark() {
    $('dkSrc').innerHTML = Object.entries(SRC).map(([k, [i, n]]) => `<button data-s="${k}" class="${k === T.src ? 'sel' : ''}" aria-pressed="${k === T.src}"><i>${i} </i>${n}</button>`).join('');
    for (const k of ['A', 'B']) { const b = $('dkBank' + k), n = LAYOUTS[T[k].k]?.n || 'Kendi düzenim'; b.innerHTML = `<b>${k}</b><small>${esc(n)}</small>`; b.classList.toggle('sel', T.bank === k); b.setAttribute('aria-pressed', T.bank === k); }
    $('dkHold').classList.toggle('on', hold); $('dkHold').setAttribute('aria-pressed', hold); $('dkHint').textContent = pure() ? 'Yüzey şimdi gitarının pedallarını oynatıyor. Kemana dönmek için öbür bankaya dokun.' : HINT[T.src];
    $('dkPlay').dataset.src = T.src; $('dkScaleL').hidden = T.src !== 'scale'; $('dkOct').textContent = 'Oktav ' + (T.oct - [0, 1, 2][T.snd.inst]);
  }
  function chips() { // the chords of the loop as buttons; while the song plays it leads
    const p = page(), song = !!p?.playing, l = arp().chords(), i = song ? -1 : arp().at, ch = ready ? chordNow() : null, sig = [song, l.map(x => x.name).join(), i, ch?.name].join('|'); chordTxt = ch?.name || (song ? '' : l[i]?.name || ''); if (sig === chipSig) return; chipSig = sig;
    $('dkChips').innerHTML = song ? `<span class="dkl">Şarkı: <b>${esc(chordTxt || '…')}</b></span>` : l.map((x, k) => `<button data-i="${k}" class="${k === i ? 'sel' : ''}">${esc(x.name)}</button>`).join('') || '<span class="dkl">Akor yok</span>'; const b = $('dkSong'); b.textContent = song ? '■ Şarkıyı durdur' : '▶ Şarkıyı başlat'; b.classList.toggle('warn', song); b.classList.toggle('go', !song);
  }
  function status() { if (T.src === 'chord') chips(); if (!full) { mouthSay(); const a = $('dkArea'); if (a) a.textContent = area ? `Son dokunuş ${Math.round(area)} piksel` : 'Bu cihaz henüz alan bilgisi vermedi'; } }
  $('dkSrc').onclick = e => { const k = e.target.closest('[data-s]')?.dataset.s; if (!k) return; T.src = k; lane = -1; hold = false; hush(); save(); chipSig = ''; mark(); chips(); draw(performance.now()); };
  $('dkChips').onclick = e => { const i = e.target.dataset.i; if (i != null) { arp().pick(+i); chipSig = ''; chips(); } };
  $('dkSong').onclick = () => { const p = page(); if (p.playing) p.panic(); else open().then(() => { if (!p.start()) toast('Önce Şarkı ekranından bir şarkı seç'); }, () => {}); };
  $('dkHold').onclick = () => { hold = !hold; if (!hold) settle(); mark(); };
  const octave = d => { T.oct = clamp(T.oct + d, 3, 6); hush(); save(); mark(); keys(); draw(performance.now()); }; $('dkOctD').onclick = () => octave(-1); $('dkOctU').onclick = () => octave(1);
  for (const k of ['A', 'B']) $('dkBank' + k).onclick = () => { T.bank = k; save(); swap(); };
  function swap() { surf.set(cur()); surf.tidy(); for (const k in by) if (by[k] === 'f' && !(k in surf.v)) { delete val[k]; delete by[k]; } out.last = {}; mark(); lays(); zones(); paint(); draw(performance.now()); }
  function big(v) { if (full === v) return; full = v; surf.clear(); (v ? $('dkStage') : $('dkHome')).appendChild($('dkPlay')); $('dkStage').hidden = !v; $('dkPlay').classList.toggle('full', v); keys(); chipSig = ''; chips(); }
  $('dkBig').onclick = () => { big(true); if (running()) open().catch(() => {}); }; $('dkX').onclick = () => big(false); $('dkStop').onclick = () => $('btnStop').click();
  $('dkSet').innerHTML = `<optgroup label="Akora göre">${[['chord', 'Sadece akor sesleri'], ['penta', 'Otomatik pentatonik'], ['scale', 'Otomatik gam (7 nota)']].map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</optgroup>` + SCALE_GROUPS.map(([g, l]) => `<optgroup label="${g}">${l.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</optgroup>`).join('');
  $('dkSet').value = T.set; $('dkSet').onchange = e => { T.set = e.target.value; lane = -1; hush(); save(); draw(performance.now()); };

  // ---------- what the finger moves ----------
  const opt = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(n)}</option>`).join('');
  function lays() {
    $('dkLays').innerHTML = [['Keman', 0], ['Pedallar', 1]].map(([t, f]) => `<h4>${t}</h4><div class="dkl2">${Object.entries(LAYOUTS).filter(([, l]) => !!l.fx === !!f).map(([k, l]) => `<button data-l="${k}" class="${cur().k === k ? 'sel' : ''}" aria-pressed="${cur().k === k}"><b>${l.n}</b><small>${l.d}</small></button>`).join('')}</div>`).join(''); need();
  }
  function need() { // pedals the layout moves that are missing or closed
    const ts = [...new Set(surf.targets().filter(isFx).map(d => fxOf(d).type))], miss = ts.filter(t => fx.at(t) < 0);
    $('dkNeed').innerHTML = miss.map(t => `<p><span><b>${PEDALS[t].name}</b> pedal zincirinde yok.</span><button data-add="${t}">+ ${PEDALS[t].name} ekle</button></p>`).join('') + (ts.some(t => SNAP.has(t)) ? `<label class="check"><input type="checkbox" id="dkSnap" ${T.snap ? 'checked' : ''}> ${esc(ts.filter(t => SNAP.has(t)).map(t => PEDALS[t].name).join(', '))} yalnız parmağım değerken açık olsun</label>` : '');
  }
  $('dkNeed').onclick = e => { const t = e.target.dataset.add; if (!t) return; fx.add(t); need(); draw(performance.now()); toast(PEDALS[t].name + ' eklendi'); }; $('dkNeed').onchange = e => { if (e.target.id === 'dkSnap') { T.snap = e.target.checked; save(); } };
  $('dkLays').onclick = e => { const k = e.target.closest('[data-l]')?.dataset.l; if (!k) return; T[T.bank] = layout(k); save(); swap(); };

  // ---------- four zones ----------
  let zi = 0; const slide = (id, n, v, a, b, st, f) => `<label for="${id}"><span>${n}<b id="${id}_">${f(v)}</b></span><input type="range" id="${id}" min="${a}" max="${b}" step="${st}" value="${v}"></label>`, pick = (id, n, l, v) => `<label for="${id}">${n}<select id="${id}">${opt(l, v)}</select></label>`;
  const targets = v => `<optgroup label="Keman">${opt(MOVES.map(k => [k, TARGETS[k].n]), v)}</optgroup>` + S.chain.map(q => q.type).concat(isFx(v) && fx.at(fxOf(v).type) < 0 ? [fxOf(v).type] : []).filter((t, i, a) => PEDALS[t] && a.indexOf(t) === i).map(t => `<optgroup label="${PEDALS[t].name} pedalı">${opt(Object.entries(PEDALS[t].params).filter(([, p]) => !p.opts).map(([k, p]) => [`fx:${t}:${k}`, `${PEDALS[t].name}: ${p.l}`]), v)}</optgroup>`).join('');
  function zones() {
    const l = cur(), z = l.z[zi]; $('dkZoneS').textContent = `Banka ${T.bank}, ${l.z.filter(q => q.on).length} bölge açık`;
    $('dkZone').innerHTML = `<div class="dkseg">${l.z.map((q, i) => `<button data-z="${i}" class="${i === zi ? 'sel' : ''}" aria-pressed="${i === zi}" style="--z:${COL[i]}">${i + 1}<small>${q.on ? 'açık' : 'kapalı'}</small></button>`).join('')}</div><label class="check"><input type="checkbox" id="zon" ${z.on ? 'checked' : ''}> Bu bölge açık</label>`
      + `<div class="grid2">${[['x', 'Soldan'], ['w', 'Genişlik'], ['y', 'Alttan'], ['h', 'Yükseklik']].map(([k, n]) => slide('z' + k, n, z[k], k === 'w' || k === 'h' ? .05 : 0, 1, .01, pct)).join('')}</div>${pick('zT', 'Parmak içindeyken açılsın', SWITCHES.map(k => [k, TARGETS[k].n]), z.T)}`
      + ['X', 'Y', 'Z'].map(e => { const a = z[e], id = 'a' + e; return `<div class="dkax"><label for="${id}d">${{ X: 'Sağa sola', Y: 'Yukarı aşağı', Z: 'Parmağın kapladığı alan' }[e]}<select id="${id}d">${targets(a.d)}</select></label>${e === 'Z' ? '<small id="dkArea"></small>' : ''}${a.d === 'none' ? '' : `<div class="grid2">${pick(id + 'c', 'Eğri', Object.entries(CURVES), a.c)}${a.c === 'lin' ? '' : slide(id + 'k', a.c === 'gate' ? 'Eşik' : 'Eğrinin gücü', a.k, .01, 1, .01, pct)}${a.d === 'bend' ? '' : slide(id + 'lo', 'En az', a.lo, 0, 1, .01, pct)}${slide(id + 'hi', a.d === 'bend' ? 'Kaydırma miktarı' : 'En çok', a.hi, 0, 1, .01, pct)}${pick(id + 'ret', 'Parmak kalkınca', [['stay', 'Olduğu yerde kalsın'], ['mid', 'Ortaya dönsün'], ['min', 'En aza insin'], ['max', 'En çoğa çıksın']], a.ret)}${a.ret === 'stay' ? '' : slide(id + 'sp', 'Dönüş süresi', a.sp, .01, 1.5, .01, v => num(v) + ' sn')}</div>${e === 'Z' ? '' : `<label class="check"><input type="checkbox" id="${id}rel" ${a.rel ? 'checked' : ''}> Dokunduğum yer orta sayılsın</label>`}`}</div>`; }).join('')
      + `<div class="dkax grid2">${pick('pd', 'Basınca', SWITCHES.map(k => [k, TARGETS[k].n]), l.P.d)}${pick('pby', 'Basma nasıl algılansın', [['second', 'İkinci parmak'], ['area', 'Parmağı yaymak'], ['off', 'Yalnız Shift tuşu']], l.P.by)}</div>`;
  }
  $('dkZone').onclick = e => { const i = e.target.closest('[data-z]')?.dataset.z; if (i != null) { zi = +i; zones(); } };
  $('dkZone').addEventListener('input', e => {
    const l = cur(), z = l.z[zi], id = e.target.id, v = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value; let again = false; l.k = '';
    if (id === 'zon') { z.on = v; again = true; } else if (id === 'zT') z.T = v; else if (id === 'pd') l.P.d = v; else if (id === 'pby') l.P.by = v;
    else if (/^z[xywh]$/.test(id)) { z[id[1]] = v; if (id[1] === 'x') z.w = Math.max(.05, Math.min(z.w, 1 - v)); if (id[1] === 'y') z.h = Math.max(.05, Math.min(z.h, 1 - v)); if (id[1] === 'w') z.x = Math.min(z.x, 1 - v); if (id[1] === 'h') z.y = Math.min(z.y, 1 - v); for (const k of 'xywh') { $('z' + k).value = z[k]; $('z' + k + '_').textContent = pct(z[k]); } }
    else { const a = z[id[1]], k = id.slice(2); a[k] = v; if (k === 'd') { if (v === 'bend') { a.ret = 'mid'; a.rel = true; a.hi = 1; } again = true; } if (k === 'c' || k === 'ret') again = true; const o = $(id + '_'); if (o) o.textContent = k === 'sp' ? num(v) + ' sn' : pct(v); }
    surf.away = {}; surf.tidy(); save(); mark(); lays(); if (again) { zones(); $(id)?.focus(); } paint(); draw(performance.now());
  });

  // ---------- violin settings ----------
  const MAIN = [['vib', 'Kendi vibratosu', 0, 1, .01], ['bright', 'Parlaklık', 0, 1, .01], ['room', 'Salon (reverb)', 0, 1, .01], ['level', 'Ses düzeyi', 0, 1, .01]], MORE = [['press', 'Yay basıncı', 0, 1, .01], ['pos', 'Yay konumu (camsı ↔ yumuşak)', 0, 1, .01], ['noise', 'Yay hışırtısı', 0, 1, .01], ['vibRate', 'Vibrato hızı', 3, 8, .1], ['slide', 'Notalar arası kayma', 0, .5, .01], ['ring', 'Bitişte çınlama', 0, 1, .01], ['bend', 'Perde aralığı', .5, 12, .5], ['la', 'La sesi', 430, 450, 1]];
  const show = (k, v) => k === 'vibRate' ? num(v, 1) + ' Hz' : k === 'slide' ? Math.round(v * 1000) + ' ms' : k === 'bend' ? '±' + num(v, 1) + ' yarım ses' : k === 'la' ? v + ' Hz' : pct(v);
  function sounds() {
    const s = T.snd, sl = l => `<div class="grid2">${l.map(([k, n, a, b, st]) => slide('s_' + k, n, s[k], a, b, st, v => show(k, v))).join('')}</div>`;
    $('dkSnd').innerHTML = `<div class="grid2">${pick('s_inst', 'Çalgı', [[0, 'Keman'], [1, 'Viyola'], [2, 'Çello']], s.inst)}${pick('s_sord', 'Sürdin', [[0, 'Kapalı'], [1, 'Açık']], s.sord)}</div>${sl(MAIN)}<label class="check"><input type="checkbox" id="dkFx" ${T.fx ? 'checked' : ''}> Kemanı da pedallardan geçir</label>`; $('dkSnd2').innerHTML = `<div class="grid2">${pick('s_trem', 'Tremolo', [[0, 'Kapalı'], [1, 'Yavaş'], [2, 'Hızlı']], s.trem)}${pick('s_harm', 'Flajöle', [[2, 'Bir oktav tiz'], [3, 'Oktav ve beşli tiz']], s.harm)}</div>${sl(MORE)}<button id="dkReset" class="btn">↶ İlk ses ayarlarına dön</button>`;
  }
  const sndIn = e => { if (e.target.id === 'dkFx') { T.fx = e.target.checked; str.route(T.fx); save(); return; } const k = e.target.id.slice(2); if (!(k in T.snd)) return; T.snd[k] = +e.target.value; const o = $(e.target.id + '_'); if (o) o.textContent = show(k, T.snd[k]); if (by[k] === 'm') { delete by[k]; delete val[k]; } if (k === 'inst') { hush(); keys(); mark(); draw(performance.now()); } save(); };
  $('dkSnd').addEventListener('input', sndIn); $('dkSnd2').addEventListener('input', sndIn); $('dkSnd2').addEventListener('click', e => { if (e.target.id === 'dkReset') { T.snd = { ...SOUND }; save(); sounds(); keys(); mark(); toast('Ses ayarları sıfırlandı'); } });

  // ---------- mouth ----------
  const mb = $('dkMouth'); mb.checked = T.mouth; $('dkThr').value = T.thr;
  mb.onchange = () => { T.mouth = mb.checked; armed = false; save(); mouthSay(); if (T.mouth && !cam.on()) cam.open(); if (T.mouth && running()) open().catch(() => {}); };
  $('dkThr').oninput = e => { T.thr = +e.target.value; save(); };
  function mouthSay() {
    const m = mouth.val['M.open'] || 0, t = !T.mouth ? 'Kapalı' : !cam.on() ? 'Kamera kapalı. Üstteki AÇ düğmesine dokun.' : mouth.state !== 'ok' ? 'Ağız takibi yükleniyor…' : !mouth.seen ? 'Yüzün görünmüyor. Kameraya bak, ışığı önden al.' : mGate && quart ? 'Çalıyor: ' + quart : mGate ? 'Ağzın açık, çalacak akor yok. Şarkıyı başlat.' : 'Hazır. Ağzını aç.'; if ($('dkMouthS').textContent !== t) $('dkMouthS').textContent = t; $('dkMouthB').style.setProperty('--v', T.mouth && cam.on() ? clamp(m) : 0); $('dkMouthB').style.setProperty('--t', T.thr);
  }

  // ---------- MIDI keyboard and SWAM ----------
  function ports() {
    const l = midi.inputs(), b = $('dkMidi'), live = !!midi.onIn && !!midi.access; b.textContent = live ? (l.length ? '🎹 Bağlı: ' + l.map(i => i.name).join(', ') : '🎹 Klavye bekleniyor') : '🎹 MIDI klavyeyi bağla'; b.classList.toggle('on', live && l.length > 0);
    $('dkMidiS').innerHTML = !midi.supported ? 'Bu tarayıcı MIDI vermiyor (iPad ve iPhone’da Safari böyle). iPad’de ücretsiz <a href="https://apps.apple.com/us/app/id6757226617" target="_blank" rel="noopener">MIDIWeb Browser</a> uygulamasından bu sayfayı aç.' : live && !l.length ? 'Klavyeni USB ile tak, kendiliğinden bağlanır.' : live ? 'Mod tekerleği vibrato, pitch tekerleği perde, sustain pedalı notayı tutar, CC11 pedalı ses yüksekliği. Klavye bütün ekranlarda çalar.' : 'Android’de USB-C çevirici (OTG) ve Chrome ile, bilgisayarda Chrome ya da Edge ile çalışır.'; b.disabled = !midi.supported;
    const o = midi.outputs(); $('dkOut').innerHTML = o.length ? opt(o.map(x => [x.id, x.name]), midi.out?.id) : '<option value="">Çıkış yok</option>'; $('dkSend').checked = T.out; $('dkSwam').hidden = !T.out;
  }
  midi.onPorts = () => { hush(); ports(); };
  const connect = async quiet => { try { await midi.listen(heard); T.midiIn = true; save(); } catch { if (!quiet) toast('MIDI izni verilmedi'); } ports(); };
  $('dkMidi').onclick = () => { open().catch(() => {}); connect(); };
  if (T.midiIn && midi.supported) navigator.permissions?.query({ name: 'midi' }).then(p => { if (p.state === 'granted') connect(true); }, () => {}); // allowed before: the keyboard is there again without asking
  $('dkPoly').value = T.poly; $('dkPoly').onchange = e => { hush(); T.poly = e.target.value; save(); }; $('dkAuto').checked = T.auto; $('dkAuto').onchange = e => { T.auto = e.target.checked; auto = null; save(); };
  $('dkSend').onchange = async e => { T.out = e.target.checked; hush(); save(); if (T.out) try { if (!midi.supported) throw 0; await midi.open(S.midi.out); out.last = {}; } catch { T.out = false; save(); toast(midi.supported ? 'MIDI izni verilmedi' : 'Bu tarayıcıda MIDI yok'); } ports(); };
  $('dkOut').onchange = e => { hush(); midi.pick(e.target.value); S.midi.out = e.target.value; out.last = {}; save(); }; $('dkOwn').checked = !T.own; $('dkOwn').onchange = e => { hush(); T.own = !e.target.checked; save(); };
  $('dkSwamO').innerHTML = opt([-1, 0, 1, 2].map(o => [o, 'C' + o]), T.swamOct); $('dkSwamO').onchange = e => { T.swamOct = +e.target.value; out.last = {}; save(); };

  mark(); keys(); lays(); zones(); sounds(); ports(); chips(); mouthSay();
  new MutationObserver(() => { if (!here()) return; if (!ready && running()) open().catch(() => {}); need(); zones(); chipSig = ''; chips(); mouthSay(); draw(performance.now()); }).observe($('t-dokun'), { attributes: true, attributeFilter: ['class'] });
  return { frame, get wants() { return T.mouth; }, drives: (type, param) => surf.used?.[`fx:${type}:${param}`] != null, dbg: { T, surf, str, on, val, get quart() { return quart; }, get ready() { return ready; }, heard, get sent() { return sent; } } };
}
