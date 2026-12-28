import { PEDALS, scale, unscale } from './pedals.js';
import { Engine } from './audio.js';
import { PATTERNS } from './drums.js';
import { detect } from './tuner.js';
import { Hands, loadLandmarker, SOURCES as HAND_SOURCES, KINDS, DEF_RANGES } from './hand.js';
import { Mouth, FACE_SOURCES } from './face.js';
import { Midi } from './midi.js';
import { Recorder, SHAPES } from './recorder.js';
import { Dust } from './dust.js';
import { initTakes } from './takes.js';
import { initPerform } from './perform.js';
import { initTouch } from './dokunus.js';
import { initHowto } from './howto.js';
import { initGestures } from './gestures.js';
import { VERSION } from './version.js';
import { initArrange } from './arrange.js';

const $ = id => document.getElementById(id);
// Always run the newest version: refresh every app file past the browser's HTTP cache, drop old service workers/caches, reload.
const FILES = ['index.html', 'style.css', 'sw.js', 'js/app.js', 'js/audio.js', 'js/chart.js', 'js/sheetweb.js', 'js/chordscan.js', 'js/autofill.js', 'js/chorddiag.js', 'js/comp.js', 'js/drums.js', 'js/dust.js', 'js/face.js', 'js/gestures.js', 'js/hand.js', 'js/howto.js', 'js/midi.js', 'js/original.js', 'js/karaoke.js', 'js/midifile.js', 'js/lyrics.js', 'js/karaokes.js', 'js/mdscan.js', 'js/arrange.js', 'js/songfiles.js', 'js/setlists.js', 'js/originals.js', 'js/bank.js', 'js/pads.js', 'js/pedals.js', 'js/perform.js', 'js/recorder.js', 'js/takes.js', 'js/solo.js', 'js/songpage.js', 'js/stagesolo.js', 'js/tab.js', 'js/tabedit.js', 'js/jazz.js', 'js/triads.js', 'js/arp.js', 'js/tones.js', 'js/solos.js', 'js/store.js', 'js/tuner.js', 'js/version.js', 'js/worklets.js', 'js/touch.js', 'js/dokunus.js', 'js/keman.js', 'js/keman-dsp.js', 'js/keman-tablo.js', 'ses/keman-pizz.mp3'];
async function hardRefresh() {
  try { await Promise.all(FILES.map(f => fetch(f, { cache: 'reload' }).catch(() => {}))); } catch {}
  try { for (const r of await navigator.serviceWorker?.getRegistrations() || []) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); } catch {}
  location.reload();
}
document.querySelectorAll('.verTag').forEach(t => { t.textContent = VERSION;
  fetch('js/version.js', { cache: 'no-store' }).then(r => r.text()).then(s => { const v = /'(v\d+)'/.exec(s)?.[1]; if (v && v !== VERSION) {
    t.textContent = `${VERSION} → ${v} ⟳`; t.classList.add('old'); t.title = 'Yeni sürüm var, güncellemek için dokun'; t.onclick = hardRefresh;
    if (!sessionStorage.getItem('elp-auto-' + v)) { sessionStorage.setItem('elp-auto-' + v, '1'); hardRefresh(); } // once per version, at startup
  } }).catch(() => {}); });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let uid = Date.now();
const nid = () => 'p' + (uid++).toString(36);

// ---------- state ----------
const pedal = (type, on, params = {}, src = 'none', param) => {
  const def = PEDALS[type], p = Object.fromEntries(Object.entries(def.params).map(([k, d]) => [k, params[k] ?? d.def]));
  return { id: nid(), type, on, params: p, expr: { src, param: param || def.expr, inv: false } };
};
const PRESETS = () => [
  { name: 'Temiz', chain: [pedal('wah', false, {}, 'A.y'), pedal('chorus', true, { mix: 0.4 }), pedal('delay', true, { mix: 0.25 }), pedal('reverb', true, { mix: 0.35 })] },
  { name: 'Crunch', chain: [pedal('wah', true, {}, 'A.y'), pedal('drive', true, { drive: 0.45 }), pedal('delay', false), pedal('reverb', true, { mix: 0.2 })] },
  { name: 'Lead', chain: [pedal('whammy', false, {}, 'A.y'), pedal('drive', true, { drive: 0.8, tone: 0.6 }), pedal('delay', true, { mix: 0.35, sync: '0.75' }, 'A.x', 'mix'), pedal('reverb', true, { mix: 0.35 })] },
];
const DEF = () => {
  const presets = PRESETS();
  return {
    presets, preset: 1, chain: structuredClone(presets[1].chain), bypass: false,
    gHand: 'L', foot: 'all', smooth: 0.6, swap: false, ranges: structuredClone(DEF_RANGES), facing: 'user',
    src: 'off', device: '', inGain: 1, master: 0.9, monitor: true, latMode: 'interactive', loopVol: 1,
    bpm: 100, pattern: 'rock', drVol: 0.7, tab: 'pedals',
    midi: { out: '', ch: 1, map: [{ src: 'A.y', cc: 11 }, { src: 'A.x', cc: 1 }] },
  };
};
let S = DEF();
try { const saved = JSON.parse(localStorage.getItem('elpedali-studio') || 'null'); if (saved) S = { ...S, ...saved, midi: { ...S.midi, ...saved.midi } }; } catch {}
S.chain = S.chain.filter(c => PEDALS[c.type]);
if (S.src === 'test') S.src = 'off'; // the demo guitar never starts on its own
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('elpedali-studio', JSON.stringify(S)); } catch {} }, 300); };

const eng = new Engine(), hands = new Hands(), midi = new Midi(), rec = new Recorder(), dust = new Dust();
hands.ranges = S.ranges; hands.gestureHand = S.gHand; hands.smooth = S.smooth; hands.swap = S.swap;
const mouth = new Mouth(), SOURCES = { ...HAND_SOURCES, ...FACE_SOURCES }, isMouth = k => k[0] === 'M', valOf = k => isMouth(k) ? mouth.val[k] : hands.val[k];
const live = {}; // id -> current 0..1 expression value
const toastRef = t => toast(t);
let perf = null, arr = null, touch = null;

// ---------- toast ----------
let toastT;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1200); try { navigator.vibrate?.(25); } catch {} }

// ---------- tabs ----------
// 4 main tabs; each one opens the screen last used in its group (S.sub)
const MAIN = { orig: 'chart', kara: 'chart', pad: 'solo', looper: 'solo', drums: 'solo', dokun: 'solo', tuner: 'hands', io: 'hands' };
S.sub = S.sub && typeof S.sub === 'object' ? S.sub : {};
function showTab(t) {
  if (!$('t-' + t)) t = 'pedals'; const m = MAIN[t] || t; S.tab = t; S.sub[m] = t; document.body.dataset.tab = t; save();
  for (const b of $('tabs').children) b.classList.toggle('sel', b.dataset.t === m);
  document.querySelectorAll('.tab').forEach(el => el.classList.toggle('sel', el.id === 't-' + t)); arr?.refresh();
}
$('tabs').onclick = e => { const t = e.target.dataset.t; if (t) showTab(MAIN[S.sub[t]] === t && (MAIN[S.tab] || S.tab) !== t ? S.sub[t] : t); };
document.addEventListener('click', e => { const b = e.target.closest?.('[data-go]'); if (b) showTab(b.dataset.go); });
showTab(S.tab);
arr = initArrange({ S, save, $, toast });
new ResizeObserver(() => document.documentElement.style.setProperty('--navh', $('tabs').offsetHeight + 'px')).observe($('tabs'));
// while the camera fills the screen (recording, or full screen with the camera on) nothing hides it, not even a bar behind the top buttons: the page is cut off below the tabs instead
const cut = () => {
  const B = document.body.classList, rec = B.contains('recon'), on = rec || (B.contains('full') && camOn); B.toggle('glass', on); B.toggle('faint', on && S.keyA < 96);
  const full = on && B.contains('full'), off = full && !S.fsOpen, h = $('fsFold'); h.hidden = !full; B.toggle('keysoff', off);
  h.lastElementChild.textContent = off ? 'Tuşlar' : 'Gizle'; h.setAttribute('aria-expanded', !off); h.setAttribute('aria-label', off ? 'Tuşlar: bütün tuşları göster' : 'Gizle: tuşları gizle, yalnız kamera kalsın');
  const t = $('tabs'), y = t.getBoundingClientRect().bottom;
  for (const e of t.parentNode.children) if (e !== t) { const d = on && e.offsetParent ? Math.ceil(y - e.getBoundingClientRect().top) : 0, c = d > 0 ? `inset(${d}px -40px -40px)` : ''; if (e.style.clipPath !== c) e.style.clipPath = c; }
  document.body.classList.toggle('scr', on && scrollY > 24);
};
addEventListener('scroll', cut, { passive: true, capture: true }); addEventListener('resize', cut);
{ const o = new MutationObserver(cut), f = { attributes: true, attributeFilter: ['class', 'hidden'] }; o.observe(document.body, f); for (const e of $('tabs').parentNode.children) o.observe(e, f); }

// ---------- pedal chain UI ----------
$('addPedal').innerHTML += Object.entries(PEDALS).sort((a, b) => !!b[1].src - !!a[1].src).map(([k, d]) => `<option value="${k}">${d.src ? '👄 ' + d.name + ' (ağzınla)' : d.name}</option>`).join('');
$('addPedal').onchange = e => {
  const t = e.target.value; if (!t) return; e.target.value = ''; const src = PEDALS[t].src, at = src ? S.chain.findIndex(c => c.type === 'delay' || c.type === 'reverb') : -1; // the talk box speaks before the echoes
  S.chain.splice(at < 0 ? S.chain.length : at, 0, pedal(t, true, {}, src)); chainChanged(); if (src) { S.bypass = false; applyOn(); toast(camOn ? 'Aç: A · büz: O, U · gülümse: E, İ' : '👄 Şimdi kamerayı aç, ağzını görsün'); }
};
const srcOpts = sel => `<option value="none"${sel === 'none' ? ' selected' : ''}>Yok (sabit)</option>` + Object.entries(SOURCES).map(([k, n]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${n}</option>`).join('');
function paramCtl(c, k, p) {
  const v = c.params[k];
  if (p.opts) return `<label>${p.l}<select data-k="${k}">${p.opts.map(([o, n]) => `<option value="${o}"${o === String(v) ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
  const u = unscale(p, v);
  return `<label class="live-p">${p.l} <span data-out="${k}">${fmt(p, v)}</span><input type="range" min="0" max="1" step="0.001" value="${u}" data-k="${k}"></label>`;
}
const fmt = (p, v) => p.u === 'ms' ? Math.round(v) + ' ms' : p.u === 'Hz' ? (+v).toFixed(1) + ' Hz' : Math.round(unscale(p, v) * 100) + '%';
function renderChain() {
  $('chain').innerHTML = S.chain.map((c, i) => {
    const d = PEDALS[c.type], numeric = Object.entries(d.params).filter(([, p]) => !p.opts);
    return `<div class="pd ${c.on ? '' : 'off'}" style="--c:${d.color}" data-i="${i}">
      <div class="hd"><span class="nm">${d.name}</span>
        <button data-a="up" aria-label="Yukarı" title="Öne al">↑</button><button data-a="down" aria-label="Aşağı" title="Sona al">↓</button><button data-a="del" aria-label="Sil" title="Pedalı sil">✕</button>
        <button class="sw ${c.on ? 'on' : ''}" data-a="on">${c.on ? 'AÇIK' : 'KAPALI'}</button></div>
      <div class="ps">${Object.entries(d.params).map(([k, p]) => paramCtl(c, k, p)).join('')}</div>
      <div class="ex"><i>${isMouth(c.expr.src) ? '👄' : '✋'}</i> <select data-e="src" aria-label="El ya da ağız kontrolü">${srcOpts(c.expr.src)}</select>
        → <select data-e="param" aria-label="Kontrol edilen ayar">${numeric.map(([k, p]) => `<option value="${k}"${k === c.expr.param ? ' selected' : ''}>${p.l}</option>`).join('')}</select>
        <label class="check"><input type="checkbox" data-e="inv"${c.expr.inv ? ' checked' : ''}> ters</label></div>
    </div>`;
  }).join('') || '<p class="small">Zincir boş. Yukarıdan pedal ekle.</p>';
  renderBoard(); renderGauges(); renderFoot();
}
$('chain').addEventListener('click', e => {
  const a = e.target.dataset.a; if (!a) return;
  const i = +e.target.closest('.pd').dataset.i, ch = S.chain;
  if (a === 'on') { ch[i].on = !ch[i].on; applyOn(); renderChain(); save(); return; }
  if (a === 'up' && i > 0) [ch[i - 1], ch[i]] = [ch[i], ch[i - 1]];
  if (a === 'down' && i < ch.length - 1) [ch[i + 1], ch[i]] = [ch[i], ch[i + 1]];
  if (a === 'del') ch.splice(i, 1);
  chainChanged();
});
$('chain').addEventListener('input', e => {
  const el = e.target, card = el.closest('.pd'); if (!card) return;
  const i = +card.dataset.i, c = S.chain[i], d = PEDALS[c.type];
  if (el.dataset.k) {
    const p = d.params[el.dataset.k], v = p.opts ? el.value : scale(p, +el.value);
    c.params[el.dataset.k] = v; eng.setParam(i, el.dataset.k, v);
    const out = card.querySelector(`[data-out="${el.dataset.k}"]`); if (out) out.textContent = fmt(p, v);
  }
  if (el.dataset.e === 'src') { c.expr.src = el.value; card.querySelector('.ex i').textContent = isMouth(el.value) ? '👄' : '✋'; renderGauges(); }
  if (el.dataset.e === 'param') { eng.setParam(i, c.expr.param, c.params[c.expr.param]); c.expr.param = el.value; }
  if (el.dataset.e === 'inv') c.expr.inv = el.checked;
  save();
});
function chainChanged() { eng.build(S.chain); applyOn(); renderChain(); save(); }
const touched = new Set(); // pedals a finger on the touch surface keeps open for the moment
function applyOn() { S.chain.forEach((c, i) => eng.setOn(i, (c.on || touched.has(c.type)) && !S.bypass)); renderBoard(); renderGauges(); }
$('btnBypass').onclick = () => { S.bypass = !S.bypass; applyOn(); save(); };

function renderBoard() { $('btnBypass').textContent = S.bypass ? '✕ Efektler kapalı' : '✓ Efektler açık'; $('btnBypass').classList.toggle('warn', S.bypass); $('btnBypass').classList.toggle('on', !S.bypass);
  $('board').innerHTML = S.chain.map((c, i) => `<button data-i="${i}" class="${c.on && !S.bypass ? 'on' : ''}" aria-pressed="${c.on && !S.bypass}" title="Dokun: aç / kapat" style="--c:${PEDALS[c.type].color}">${PEDALS[c.type].name}</button>`).join(''); }
// the pedals over the camera picture are switches too: reachable from every screen
$('board').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (S.bypass) { S.bypass = false; toast('Efektler açık'); } else { const c = S.chain[+b.dataset.i]; c.on = !c.on; } applyOn(); renderChain(); save(); };
function renderGauges() {
  $('gauges').innerHTML = S.chain.filter(c => c.on && !S.bypass && c.expr.src !== 'none').slice(0, 4).map(c => `<div class="gauge" style="--c:${PEDALS[c.type].color}" data-g="${c.id}"><b>0</b><div class="tube"><i></i></div>${PEDALS[c.type].name}</div>`).join('');
}

// presets
let G = null;
function renderPresets() {
  $('presets').innerHTML = S.presets.map((p, i) => `<button data-p="${i}" class="${S.preset === i ? 'sel' : ''}">${i + 1} · ${esc(p.name)}<small>${i < 3 && G ? G.label('pre' + (i + 1)).toLowerCase() : ''}</small></button>`).join('') + `<button data-p="save">Kaydet<small>seçili presete</small></button>`;
}
$('presets').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p === 'save') { S.presets[S.preset].chain = structuredClone(S.chain); save(); toast(`Preset ${S.preset + 1} kaydedildi`); return; }
  loadPreset(+b.dataset.p);
};
function loadPreset(i) {
  S.preset = i; S.chain = structuredClone(S.presets[i].chain).map(c => ({ ...c, id: nid() }));
  chainChanged(); renderPresets(); toast(`${i + 1} · ${S.presets[i].name}`);
  if (midi.out) midi.pc(S.midi.ch, i);
}
renderPresets(); renderChain();

// footswitch target
function renderFoot() {
  const cur = S.foot;
  $('footTarget').innerHTML = `<option value="all">Tüm efektler (bypass)</option>` + S.chain.map(c => `<option value="${c.type}"${c.type === cur ? ' selected' : ''}>${PEDALS[c.type].name}</option>`).join('');
  if (cur === 'all') $('footTarget').value = 'all';
}
$('footTarget').onchange = e => { S.foot = e.target.value; save(); };
function footswitch() {
  let msg;
  if (S.foot === 'all') { S.bypass = !S.bypass; msg = S.bypass ? 'BYPASS' : 'Efektler AÇIK'; }
  else { const c = S.chain.find(x => x.type === S.foot); if (!c) return; c.on = !c.on; msg = `${PEDALS[c.type].name} ${c.on ? 'AÇIK' : 'KAPALI'}`; }
  applyOn(); renderChain(); save(); toast(msg);
  if (midi.out) midi.cc(S.midi.ch, 80, S.bypass ? 0 : 127);
}

// ---------- gestures ----------
G = initGestures({ S, save, $, toast, onChange: () => { try { renderPresets(); } catch {} } });
hands.onGesture = (lab, g) => {
  if (S.gHand === 'off' || lab !== S.gHand || !running || held) return;
  const a = G.actionFor(S.tab, g); if (!a) return;
  if (a.id === 'lplay') { $('lpPlay').click(); return; }
  if (a.id === 'lundo') { $('lpUndo').click(); return; }
  if (a.id === 'dplay') { $('drPlay').click(); return; }
  if (a.scope !== 'g') { perf?.onAction(a.id); return; }
  if (a.id === 'stopall') { perf?.panic(); return; }
  if (a.id === 'rec') takes.toggle();
  else if (a.id === 'foot') footswitch();
  else if (a.id.startsWith('pre')) loadPreset(+a.id.slice(3) - 1);
  else if (a.id === 'loop') { eng.loopStep(); setTimeout(() => toast('Looper: ' + loopLabel(eng.loopState?.state)), 60); if (midi.out) { midi.last = {}; midi.cc(S.midi.ch, 81, 127); } }
};
function perfMode() {
  Object.assign(S.gmap, { sc1: '1', sc2: '2', sc3: '3', sc4: 'four', octup: 'palm', coctup: 'palm', sstop: 'none', cplay: 'none', cstop: 'none' });
  S.gHand = hands.gestureHand = 'L'; $('gHand').value = 'L';
  const chk = (id, v) => { const el = $(id); if (el && el.checked !== v) { el.checked = v; el.dispatchEvent(new Event('change', { bubbles: true })); } };
  const sel = (id, v) => { const el = $(id); if (el && el.value !== v) { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); } };
  chk('chAuto', true); chk('chComp', true); chk('soAuto', false); sel('soStyle', 'pose'); sel('chNotes', 'chord'); sel('soSus', 'on');
  save(); G.mount();
  toast('🎛 Performans modu: SOL el = akor (1-4 parmak) + oktav (açık el) · SAĞ el = nota · Boşluk = başlat/durdur');
}
$('perfModeS').onclick = perfMode;
$('gHand').value = S.gHand; $('gHand').onchange = e => { S.gHand = hands.gestureHand = e.target.value; save(); };

// ---------- hands tab ----------
// how solid the buttons over the camera are: 25 = the usual faint glass, 0 = barely there, from 96 on the normal solid buttons
if (!(S.keyA >= 0)) S.keyA = 25; delete S.fsFaint;
const kv = [], keyLook = () => { const p = S.keyA; for (const [v, f] of kv) { const x = f(p); document.body.style.setProperty(v, typeof x === 'number' ? Math.min(1, x).toFixed(2) : x); } for (const b of [16, 26, 28, 30, 42, 44]) document.body.style.setProperty('--k' + b, (p <= 25 ? b * (.2 + .032 * p) : Math.min(100, b + (100 - b) * (p - 25) / 70)).toFixed(1) + '%'); cut(); };
for (const [v, f] of [['--kop', p => p <= 25 ? .25 + p * .012 : .55 + (p - 25) * .45 / 70], ['--kbd', p => (p <= 25 ? 4 + p * .4 : 14 + (p - 25) * .4) + '%']]) kv.push([v, f]);
$('fsFold').onclick = () => { S.fsOpen = !S.fsOpen; save(); if (!S.fsOpen) scrollTo(0, 0); cut(); };
$('keyA').value = S.keyA; $('keyA').oninput = e => { S.keyA = +e.target.value; save(); keyLook(); }; keyLook();
$('smooth').value = S.smooth; $('smooth').oninput = e => { S.smooth = hands.smooth = +e.target.value; save(); };
$('swap').checked = S.swap; $('swap').onchange = e => { S.swap = hands.swap = e.target.checked; save(); };
$('btnCal').onclick = () => { hands.startCal(); $('btnCal').textContent = 'Ellerini her yöne oynat…'; $('btnCal').classList.add('sel'); };
hands.onCal = () => { S.ranges = hands.ranges; save(); $('btnCal').textContent = 'Kalibre et (3 sn)'; $('btnCal').classList.remove('sel'); toast('Kalibre edildi'); };
$('btnCalReset').onclick = () => { S.ranges = hands.ranges = structuredClone(DEF_RANGES); save(); toast('Varsayılan'); };
$('live').innerHTML = '<span></span>' + Object.values(KINDS).map(k => `<span>${k}</span>`).join('') +
  ['L', 'R'].map(h => `<span>${h === 'L' ? 'Sol' : 'Sağ'}</span>` + Object.keys(KINDS).map(k => `<div class="b"><i id="lv-${h}-${k}"></i></div>`).join('')).join('');

// ---------- looper ----------
const loopLabel = s => ({ empty: 'Boş', rec: 'Kayıt…', play: 'Çalıyor', dub: 'Overdub', stopped: 'Durdu' }[s] || 'Boş');
$('lpStep').onclick = () => eng.loopStep();
$('lpPlay').onclick = () => eng.loop(eng.loopState?.state === 'play' || eng.loopState?.state === 'dub' ? 'stop' : 'play');
$('lpUndo').onclick = () => eng.loop('undo');
let lyKey = '';
function renderLayers(ls) {
  const key = ls.map(l => +l.mute).join('') + ':' + ls.length; if (key === lyKey) return; lyKey = key;
  $('lpLayers').innerHTML = ls.map((l, i) => `<div class="ly${l.mute ? ' m' : ''}" data-i="${i}"><span>${i ? 'Katman ' + (i + 1) : 'Temel'}</span><input type="range" min="0" max="1.5" step="0.01" value="${l.vol}" aria-label="Katman ${i + 1} sesi"><button data-a="mute" class="${l.mute ? 'warn' : ''}" aria-label="Katmanı sustur">M</button><button data-a="del" aria-label="Katmanı sil">🗑</button></div>`).join('');
}
$('lpLayers').oninput = e => { const r = e.target.closest('.ly'); if (r) eng.loop('vol', { i: +r.dataset.i, v: +e.target.value }); };
$('lpLayers').onclick = e => { const b = e.target.closest('button'), r = e.target.closest('.ly'); if (b && r) eng.loop(b.dataset.a, { i: +r.dataset.i }); };
$('btnStop').onclick = () => { if (perf) perf.panic(); else toast('Henüz bir şey çalmıyor'); };
$('btnMute').onclick = $('stMute').onclick = $('dkMute').onclick = () => { eng.setMute(!eng.muted); for (const k of ['btnMute', 'stMute', 'dkMute']) $(k).setAttribute('aria-pressed', eng.muted); $('btnMute').textContent = $('dkMute').textContent = eng.muted ? 'SESSİZ' : 'MUTE'; }; // one switch, also on the stage
$('lpClear').onclick = () => eng.loop('clear');
$('loopVol').value = S.loopVol; $('loopVol').oninput = e => { S.loopVol = +e.target.value; if (eng.loopGain) eng.loopGain.gain.value = S.loopVol; save(); };
eng.onLoop = st => {
  $('loopState').textContent = loopLabel(st.state) + (st.len ? ` · ${(st.len / st.sr).toFixed(1)} sn` : '');
  $('loopPos').style.width = st.len ? (st.pos / st.len * 100) + '%' : st.state === 'rec' ? '100%' : '0';
  $('loopPos').style.background = st.state === 'rec' ? 'var(--red)' : st.state === 'dub' ? '#f2c230' : 'var(--pedal)';
  $('lpStep').textContent = { empty: '● Kayıt', rec: '■ Bitir', play: '+ Overdub', dub: '■ Overdub bitir', stopped: '● Kayıt' }[st.state];
  $('lpStep').classList.toggle('warn', st.state === 'rec' || st.state === 'dub');
  $('lpUndo').disabled = !st.canUndo; renderLayers(st.layers || []);
};

// ---------- drums ----------
$('patterns').innerHTML = Object.entries(PATTERNS).map(([k, p]) => `<button data-pt="${k}">${p.name}</button>`).join('');
const syncPat = () => [...$('patterns').children].forEach(b => b.classList.toggle('sel', b.dataset.pt === S.pattern));
syncPat();
$('patterns').onclick = e => { const k = e.target.dataset.pt; if (!k) return; S.pattern = k; if (eng.drums) eng.drums.pattern = k; syncPat(); save(); };
const setBpm = v => { S.bpm = Math.max(50, Math.min(220, Math.round(v))); $('bpm').value = $('bpmNum').value = S.bpm; eng.setTempo(S.bpm); save(); };
$('bpm').oninput = e => setBpm(+e.target.value); $('bpmNum').onchange = e => setBpm(+e.target.value); setBpm(S.bpm);
let taps = [];
$('tap').onclick = () => { const t = performance.now(); taps = taps.filter(x => t - x < 2500); taps.push(t); if (taps.length > 1) setBpm(60000 / ((taps.at(-1) - taps[0]) / (taps.length - 1))); };
$('drVol').value = S.drVol; $('drVol').oninput = e => { S.drVol = +e.target.value; if (eng.drums) eng.drums.volume = S.drVol; save(); };
$('drPlay').onclick = () => {
  if (!eng.drums) return toast('Önce Başlat');
  if (eng.drums.running) eng.drums.stop(); else { eng.drums.pattern = S.pattern; eng.drums.volume = S.drVol; eng.drums.start(); }
  $('drPlay').textContent = eng.drums.running ? '■ Durdur' : '▶ Davul'; $('drPlay').classList.toggle('on', eng.drums.running);
};

perf = initPerform({ S, save, eng, hands, toast, $, esc });
{ // the touch surface moves the pedals through this
  const at = t => S.chain.findIndex(c => c.type === t), last = {};
  const fx = {
    at,
    move(t, k, v) { const i = at(t), p = PEDALS[t]?.params[k]; if (i < 0 || !p || p.opts) return; const key = S.chain[i].id + k; if (last[key] === v) return; last[key] = v; const x = scale(p, v); eng.setParam(i, k, x); const card = $('chain').children[i], inp = card?.querySelector(`input[data-k="${k}"]`), out = card?.querySelector(`[data-out="${k}"]`); if (inp) inp.value = v; if (out) out.textContent = fmt(p, x); },
    hold(t, on) { on ? touched.add(t) : touched.delete(t); const i = at(t); if (i >= 0) eng.setOn(i, (on || S.chain[i].on) && !S.bypass); }, // the switch on the screen stays as it is
    open(t) { const i = at(t); if (i >= 0 && !S.chain[i].on) { S.chain[i].on = true; applyOn(); renderChain(); save(); } },
    add(t) { const first = ['wah', 'whammy', 'filter', 'talk'].includes(t), echo = S.chain.findIndex(c => c.type === (t === 'delay' ? 'reverb' : 'delay') || c.type === 'reverb'); S.chain.splice(first ? 0 : echo < 0 ? S.chain.length : echo, 0, pedal(t, !first)); chainChanged(); },
  };
  touch = initTouch({ S, save, eng, $, esc, toast, midi, mouth, fx, cam: { on: () => camOn, open: () => $('btnCam').click() }, page: () => perf.songPage, arp: () => perf.arpUi });
}
initHowto({ $ });

// ---------- tuner ----------
const STR = [['E', 2], ['A', 2], ['D', 3], ['G', 3], ['B', 3], ['E', 4]];
$('strings').innerHTML = STR.map(([n, o]) => `<span data-s="${n}${o}">${n}${o}</span>`).join('');
$('tnMute').onchange = e => eng.setMonitor(!e.target.checked && S.monitor);
let tunerT = 0;
function tunerTick(now) {
  if (S.tab !== 'tuner' || !eng.ac || now - tunerT < 90) return; tunerT = now;
  const r = detect(eng.tunerTap, eng.ac.sampleRate);
  if (!r) { $('tnNote').textContent = '—'; $('tnNote').classList.remove('ok'); return; }
  const ok = Math.abs(r.cents) <= 5;
  $('tnNote').textContent = r.note; $('tnNote').classList.toggle('ok', ok);
  $('tnNeedle').style.left = (50 + Math.max(-50, Math.min(50, r.cents))) + '%';
  $('tnInfo').textContent = `${r.freq.toFixed(1)} Hz · ${r.note}${r.octave} · ${r.cents > 0 ? '+' : ''}${r.cents} cent`;
  for (const s of $('strings').children) s.classList.toggle('hit', s.dataset.s === r.note + r.octave);
}

// ---------- audio / io tab ----------
async function listInputs() {
  let devs = [];
  try { devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'); } catch {}
  $('srcSel').innerHTML = `<option value="off">Kapalı (giriş yok)</option><option value="mic:">Mikrofon / gitar (varsayılan)</option>` +
    devs.filter(d => d.deviceId && d.deviceId !== 'default').map((d, i) => `<option value="mic:${esc(d.deviceId)}">${esc(d.label || 'Ses girişi ' + (i + 1))}</option>`).join('') + `<option value="test">Demo gitarı (denemek için)</option>`;
  const cur = S.src === 'mic' ? 'mic:' + S.device : S.src;
  $('srcSel').value = [...$('srcSel').options].some(o => o.value === cur) ? cur : S.src === 'mic' ? 'mic:' : S.src;
}
listInputs(); navigator.mediaDevices?.addEventListener?.('devicechange', listInputs);
$('srcSel').onchange = async e => {
  const v = e.target.value; S.src = v.startsWith('mic') ? 'mic' : v; S.device = v.startsWith('mic:') ? v.slice(4) : ''; save();
  try { await eng.setSource(S.src, S.device); if (S.src === 'mic') { listInputs(); toast('Kulaklık tak!'); } } catch (err) { toast('Giriş açılamadı'); }
  showLat();
};
$('inGain').value = S.inGain; $('inGain').oninput = e => { S.inGain = +e.target.value; if (eng.inGain) eng.inGain.gain.value = S.inGain; save(); };
$('master').value = S.master; $('master').oninput = e => { S.master = +e.target.value; if (eng.master) eng.master.gain.value = S.master; save(); };
$('monitor').checked = S.monitor; $('monitor').onchange = e => { S.monitor = e.target.checked; eng.setMonitor(S.monitor); save(); };
$('latMode').value = S.latMode; $('latMode').onchange = e => { S.latMode = e.target.value; save(); toast('Sayfayı yenileyince geçerli'); };
function showLat() { const l = eng.latencyMs(); $('stLat').textContent = l == null ? '— ms' : `~${l} ms`; }

// ---------- MIDI ----------
$('midiCh').value = S.midi.ch; $('midiCh').onchange = e => { S.midi.ch = Math.max(1, Math.min(16, +e.target.value || 1)); save(); };
function renderMidiOuts() {
  const o = midi.outputs();
  $('midiOut').innerHTML = o.length ? o.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('') : '<option value="">Çıkış yok</option>';
  if (midi.out) $('midiOut').value = midi.out.id;
  $('midiInfo').textContent = midi.out ? `Gönderiliyor: ${midi.out.name} · kanal ${S.midi.ch}` : 'MIDI cihazı yok. Bilgisayarda IAC/loopMIDI, telefonda USB MIDI kablo.';
}
$('btnMidi').onclick = async () => {
  if (!midi.supported) return toast('Bu tarayıcıda MIDI yok (Chrome kullan)');
  try { await midi.open(S.midi.out); midi.onChange = renderMidiOuts; renderMidiOuts(); $('btnMidi').classList.add('on'); $('btnMidi').textContent = 'MIDI açık'; }
  catch { toast('MIDI izni verilmedi'); }
};
$('midiOut').onchange = e => { midi.pick(e.target.value); S.midi.out = e.target.value; save(); renderMidiOuts(); };
function renderMidiMap() {
  $('midiMap').innerHTML = S.midi.map.map((m, i) => `<div class="mm" data-m="${i}"><select data-mf="src">${Object.entries(SOURCES).map(([k, n]) => `<option value="${k}"${k === m.src ? ' selected' : ''}>${n}</option>`).join('')}</select>
    CC <input type="number" min="0" max="127" value="${m.cc}" data-mf="cc"><button data-mf="del" aria-label="Sil">✕</button></div>`).join('');
}
$('midiMap').addEventListener('input', e => { const row = e.target.closest('.mm'); if (!row) return; const m = S.midi.map[+row.dataset.m]; if (e.target.dataset.mf === 'src') m.src = e.target.value; if (e.target.dataset.mf === 'cc') m.cc = Math.max(0, Math.min(127, +e.target.value || 0)); save(); });
$('midiMap').addEventListener('click', e => { if (e.target.dataset.mf !== 'del') return; S.midi.map.splice(+e.target.closest('.mm').dataset.m, 1); renderMidiMap(); save(); });
$('midiAdd').onclick = () => { S.midi.map.push({ src: 'L.y', cc: 4 }); renderMidiMap(); save(); };
renderMidiMap();

// ---------- camera ----------
const video = $('video'), cvs = $('overlay'), ctx = cvs.getContext('2d');
let stream = null, lmk = null, running = false;
const mirrored = () => S.facing === 'user';
for (const el of [video, cvs]) el.classList.toggle('mirror', mirrored()); // also right when no camera opens
// recording takes a sharper picture; otherwise a small one keeps the hand tracking fast
let sharp = false; const camSize = hd => ({ width: { ideal: hd ? 1280 : 640 }, height: { ideal: hd ? 720 : 480 } });
const camHd = async on => { if (sharp === on) return; sharp = on; try { await stream?.getVideoTracks()[0]?.applyConstraints(camSize(on)); } catch {} };
async function openCam() {
  stream?.getTracks().forEach(t => t.stop()); stream = null;
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: S.facing, ...camSize(sharp) }, audio: false });
  video.srcObject = stream; await video.play();
  for (const el of [video, cvs]) el.classList.toggle('mirror', mirrored());
  const s = stream; s.getVideoTracks()[0].onended = () => { if (stream === s) closeCam(); }; camShow(true); // taken by another app or unplugged
}
// the camera button: closing the camera leaves the sound alone; the hands and the mouth let go of everything they were holding
let camOn = false, camBusy = false;
function camShow(on) {
  camOn = on; const b = $('btnCam'), t = on ? 'Kamerayı kapat' : 'Kamerayı aç'; b.classList.toggle('off', !on); b.querySelector('b').textContent = on ? 'KAPAT' : 'AÇ'; b.title = t; b.setAttribute('aria-label', t); $('btnFlip').disabled = !on; $('camOff').hidden = on || !running; cut();
}
function closeCam() {
  const s = stream; stream = null; s?.getTracks().forEach(t => t.stop()); video.srcObject = null; hands.update({}, mirrored(), performance.now()); mouth.lm = null; mouth.seen = false; if (mouth.val['M.open'] != null) mouth.val['M.open'] = 0; dust.clear(); camShow(false);
  $('stHands').textContent = 'Kamera kapalı'; $('stFps').textContent = '— fps';
}
async function reopenCam() {
  if (camBusy) return; camBusy = true; $('btnCam').disabled = true;
  try { await openCam(); lmk ??= await loadLandmarker(() => {}); } catch (e) { if (stream) toast('El takip modeli yüklenemedi: el takibi kapalı'); else { camShow(false); toast('Kamera açılamadı (' + (e.name || e.message) + ')'); } }
  camBusy = false; $('btnCam').disabled = false;
}
$('btnCam').onclick = async () => {
  if (!running) { if (!$('btnStart').disabled) await begin(); return; } if (!camOn) return reopenCam();
  if (takes.on) { toast('Kayıt sürüyor. Önce kaydı bitir'); return; } closeCam();
};
$('btnFlip').onclick = async () => { S.facing = S.facing === 'user' ? 'environment' : 'user'; save(); if (camOn) try { await openCam(); } catch { closeCam(); toast('Kamera değiştirilemedi'); } };

let wake = null;
const keepAwake = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (running || looping)) { keepAwake(); if (!held) eng.ac?.resume(); } });

// All sound of the studio off, microphone included, while there is a reason for it: a finished video is watched or shared, or the phone shows another app.
// An open microphone and running effects behind another app is what made the speakers ring and crackle.
const why = new Set(); let held = false, holdQ = Promise.resolve();
const hold = (k, on) => { on ? why.add(k) : why.delete(k); return holdQ = holdQ.then(async () => {
  const h = why.size > 0; if (h === held || !eng.ac) return; held = h;
  if (h) { eng.muteNode.gain.setTargetAtTime(0, eng.ac.currentTime, 0.01); await new Promise(r => setTimeout(r, 70)); await eng.setSource('off'); await eng.ac.suspend(); }
  else { await eng.ac.resume(); eng.setMute(eng.muted); if (running && S.src !== 'off') try { await eng.setSource(S.src, S.device); } catch { toast('Ses girişi açılamadı'); } }
}).catch(() => {}); };
if (matchMedia('(pointer: coarse)').matches) document.addEventListener('visibilitychange', () => hold('away', document.hidden));

// The sound engine opens on its own when a play button is touched before "Başlat" (kamera ve ses): no camera, no microphone, no dead button
let sound = null, soundOn = false, looping = false; const runLoop = () => { if (!looping) { looping = true; requestAnimationFrame(loop); } };
eng.wake = () => sound ??= (async () => {
  await eng.start(S.latMode);
  eng.inGain.gain.value = S.inGain; eng.master.gain.value = S.master; eng.setMonitor(S.monitor); eng.loopGain.gain.value = S.loopVol;
  eng.setTempo(S.bpm); eng.drums.onBeat = b => [...$('beats').children].forEach((el, i) => el.classList.toggle('on', i === b));
  eng.build(S.chain); applyOn(); await perf.startAudio(); soundOn = true; runLoop(); showLat();
})().catch(e => { sound = null; throw e; });
const PLAYS = '#chPlay,#stPlay,#slPlay,#sdPlay,#drPlay,#lpStep,#lpPlay,#soChords button,#soArpB,#stArpP,#chStrip button,#cdSvg,#tcSvg,#tcPrev,#tcNext,#cdPrev,#cdNext,#liveStage .gl b,.pad,.bkRef,.bkTest'; let waiting = false;
document.addEventListener('click', e => {
  const b = !soundOn && e.target.closest?.(PLAYS); if (!b) return; e.stopImmediatePropagation(); e.preventDefault(); if (waiting) return; waiting = true;
  eng.wake().then(() => { waiting = false; b.isConnected && b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }, () => { waiting = false; toast('Ses açılamadı'); });
}, true);
const begin = async () => {
  $('btnStart').disabled = true;
  try {
    $('loadInfo').textContent = 'Ses başlatılıyor…';
    await eng.wake();
    if (S.src !== 'off') try { await eng.setSource(S.src, S.device); } catch { S.src = 'off'; toast('Ses girişi açılamadı'); }
    $('loadInfo').textContent = 'Kamera açılıyor…';
    let camOk = true; try { await openCam(); } catch (e) { camOk = false; toast('Kamera açılamadı (' + (e.name || e.message) + '): el takibi olmadan devam ediyor'); }
    if (camOk) { try { lmk ??= await loadLandmarker(t => $('loadInfo').textContent = t); } catch (e) { toast('El takip modeli yüklenemedi: el takibi kapalı, ses ve şarkı çalışır'); } }
    $('startScr').style.display = 'none'; document.body.classList.add('running'); running = true; camShow(camOk); keepAwake(); listInputs(); showLat();
    runLoop();
  } catch (e) {
    $('btnStart').disabled = false;
    $('loadInfo').textContent = 'Başlatılamadı: ' + (e.message || e) + '. Kamera iznini ver ve sayfayı yenile.';
  }
};
$('btnStart').onclick = begin;

// ---------- drawing ----------
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const HAND_COL = { R: '#ff6b1a', L: '#4f9dff' };
function drawHands(c, P, s, flip = false) {
  for (const h of hands.lms) {
    const col = HAND_COL[h.lab];
    c.lineWidth = 3 * s; c.strokeStyle = '#ffffffcc';
    for (const [a, b] of BONES) { const [x1, y1] = P(h.lm[a]), [x2, y2] = P(h.lm[b]); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
    for (let i = 0; i < 21; i++) { const [x, y] = P(h.lm[i]); c.fillStyle = i === 9 ? col : '#fff'; c.beginPath(); c.arc(x, y, (i === 9 ? 10 : 3.5) * s, 0, 7); c.fill(); }
    const [x, y] = P(h.lm[0]); c.font = `700 ${16 * s}px "IBM Plex Sans",sans-serif`; c.fillStyle = col;
    const gest = { fist: '✊', '1': '1', '2': '2', '3': '3', four: '4', palm: '' }[h.f.gesture] ?? '';
    const txt = (h.lab === 'R' ? 'SAĞ' : 'SOL') + (S.gHand === h.lab && gest ? '  ' + gest : '');
    c.save(); c.translate(x, y + 28 * s); if (flip) c.scale(-1, 1); c.textAlign = 'center'; c.fillText(txt, 0, 0); c.restore();
  }
}
function drawStage() {
  const dpr = Math.min(2, devicePixelRatio || 1), w = cvs.width = cvs.clientWidth * dpr, h = cvs.height = cvs.clientHeight * dpr;
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480, sc = Math.max(w / vw, h / vh), ox = (w - vw * sc) / 2, oy = (h - vh * sc) / 2;
  ctx.clearRect(0, 0, w, h);
  const P = p => [ox + p.x * vw * sc, oy + p.y * vh * sc];
  if (takes.on) { // recording: what stays outside the video is darker, star dust behind the hands
    const [W, H] = SHAPES[takes.shape], k = Math.max(W / vw, H / vh), fw = W / k * sc, fh = H / k * sc, l = Math.max(0, (w - fw) / 2), t = Math.max(0, (h - fh) / 2);
    ctx.fillStyle = '#0006'; if (l > 1) { ctx.fillRect(0, 0, l, h); ctx.fillRect(w - l, 0, l, h); } if (t > 1) { ctx.fillRect(0, 0, w, t); ctx.fillRect(0, h - t, w, t); } if (l > 1 || t > 1) { ctx.strokeStyle = '#fffa'; ctx.lineWidth = dpr; ctx.strokeRect(l, t, w - 2 * l, h - 2 * t); }
    if (takes.dust) dust.draw(ctx, P, Math.min(w, h), performance.now());
  }
  drawHands(ctx, P, dpr, mirrored()); if (mouthOn) mouth.draw(ctx, P, dpr, mirrored());
  if (!takes.on || ($('krStage').hidden && $('liveStage').hidden)) perf?.draw(ctx, P, w, h, dpr, mirrored()); // seen through a full screen page the note lines would mix with the chords
}
function drawRecOverlay(c, W, H, P) {
  if (takes.dust) dust.draw(c, P, Math.min(W, H), performance.now()); if (!takes.text) return;
  drawHands(c, P, 2); if (mouthOn) mouth.draw(c, P, 2);
  c.fillStyle = '#ff6b1a'; c.font = '900 64px "Big Shoulders Display",Impact,sans-serif'; c.fillText('El Pedalı', 36, 96);
  // pedal chips
  let x = 36, y = H - 60; c.font = '700 26px "IBM Plex Sans",sans-serif';
  for (const p of S.chain) {
    const d = PEDALS[p.type], on = p.on && !S.bypass, tw = c.measureText(d.name).width + 28;
    if (x + tw > W - 140) { x = 36; y -= 52; }
    c.fillStyle = on ? d.color : '#000a'; c.beginPath(); c.roundRect(x, y - 32, tw, 44, 10); c.fill();
    c.fillStyle = on ? '#111' : '#fff8'; c.fillText(d.name, x + 14, y); x += tw + 10;
  }
  // gauges
  const g = S.chain.filter(p => p.expr.src !== 'none' && p.on && !S.bypass).slice(0, 3);
  g.forEach((p, i) => {
    const gx = W - 70 - i * 64, top = 160, bh = H - 420, v = live[p.id] ?? 0;
    c.fillStyle = '#000a'; c.beginPath(); c.roundRect(gx, top, 36, bh, 18); c.fill();
    c.fillStyle = PEDALS[p.type].color; c.beginPath(); c.roundRect(gx, top + bh * (1 - v), 36, bh * v, 18); c.fill();
    c.font = '900 34px "Big Shoulders Display",sans-serif'; c.fillText(Math.round(v * 127), gx - 4, top + bh + 44);
  });
  const ls = eng.loopState?.state;
  if (ls && ls !== 'empty') { c.fillStyle = ls === 'rec' ? '#ff3b3b' : '#fff'; c.font = '700 30px "IBM Plex Sans",sans-serif'; c.fillText('⟳ ' + loopLabel(ls), 36, 150); }
  const t = $('toast'); if (t.classList.contains('show')) { c.font = '900 64px "Big Shoulders Display",sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(t.textContent, W / 2, H * 0.45); c.textAlign = 'start'; }
}

// ---------- recorder ----------
const takes = initTakes({ S, save, $, esc, toast, rec, eng, hold, ready: () => running && (camOn || !lmk), begin: () => running ? reopenCam() : begin(), hd: camHd, quiet: () => perf.panic(), playing: () => perf.now,
  tap: () => { const off = []; for (const st of perf.taps()) try { off.push(eng.recTap(st)); } catch {} return () => off.forEach(f => f()); },
  mic: async on => { const v = on ? 'mic:' + (S.device || '') : 'off'; $('srcSel').value = [...$('srcSel').options].some(o => o.value === v) ? v : 'mic:'; await $('srcSel').onchange({ target: $('srcSel') }); } });

// ---------- main loop ----------
let mouthOn = false, handMs = 0, mouthMs = 0, turn = 0;
const needMouth = () => !!touch?.wants || S.chain.some(c => c.on && !S.bypass && isMouth(c.expr.src)) || (!!midi.out && S.midi.map.some(m => isMouth(m.src)));
let lastT = -1, fpsT = performance.now(), frames = 0, latT = 0, idleT = 0;
function loop(now) {
  if (held) { requestAnimationFrame(loop); return; } // nothing to track or draw behind a finished video
  if (video.readyState >= 2 && video.currentTime !== lastT) {
    lastT = video.currentTime;
    mouthOn = needMouth(); if (mouthOn && !mouth.state) mouth.load().then(() => toast('👄 Ağzın hazır'), () => toast('Ağız takibi yüklenemedi, internete bağlanıp yeniden dene'));
    // both models on every picture when there is time for it, else they take turns
    const both = mouthOn && mouth.det, share = both && handMs + mouthMs > 34, t0 = performance.now(); turn ^= 1;
    if (!share || turn) { let res = {}; try { res = lmk.detectForVideo(video, now); } catch {} hands.update(res, mirrored(), now); handMs += (performance.now() - t0 - handMs) * 0.1; }
    if (both && (!share || !turn)) { const t1 = performance.now(); mouth.detect(video, now); mouthMs += (performance.now() - t1 - mouthMs) * 0.1; }
    if (takes.on && takes.dust) dust.emit(hands.lms, performance.now(), (video.videoWidth || 4) / (video.videoHeight || 3)); else if (dust.p.length) dust.clear();
    drawStage();
    const n = hands.lms.length;
    $('stHands').classList.toggle('mo', mouthOn); $('stHands').innerHTML = (n ? `Eller: <b>${hands.lms.map(h => h.lab === 'R' ? 'sağ' : 'sol').join(' + ')}</b>` : 'Eller: yok') + (!mouthOn ? '' : mouth.state === 'load' ? ' · Ağız: yükleniyor…' : mouth.state !== 'ok' ? ' · Ağız: yok' : mouth.seen ? ` · Ağız: <b>${mouth.vowel()}</b>` : ' · Ağız: görünmüyor');
    frames++;
    if (now - fpsT > 1000) { $('stFps').textContent = Math.round(frames * 1000 / (now - fpsT)) + ' fps'; frames = 0; fpsT = now; }
  } else if (video.readyState < 2 && now - idleT > 60) { idleT = now; hands.update({}, mirrored(), now); drawStage(); } // no camera frames: still draw the overlays (keyboard, pads, solo lines)
  // expressions → pedals
  S.chain.forEach((c, i) => {
    if (c.expr.src === 'none') return; const def = PEDALS[c.type], card = $('chain').children[i];
    const move = (id, k, v) => {
      if (touch?.drives(c.type, k)) { delete live[id]; return false; } // a finger on the touch surface goes first
      if (live[id] !== undefined && Math.abs(live[id] - v) < 0.001) return false; live[id] = v;
      const p = def.params[k]; if (!p || p.opts) return false; const val = scale(p, v); eng.setParam(i, k, val);
      const inp = card?.querySelector(`input[data-k="${k}"]`); if (inp) inp.value = v; const out = card?.querySelector(`[data-out="${k}"]`); if (out) out.textContent = fmt(p, val); return true;
    };
    if (def.pair && c.expr.src === def.src && c.expr.param === def.expr) { const w = valOf(def.pair[0]); if (w != null) move(c.id + ':2', def.pair[1], w); } // the talk box takes the lips along
    let v = valOf(c.expr.src); if (v == null) return; if (c.expr.inv) v = 1 - v; if (!move(c.id, c.expr.param, v)) return;
    const gg = document.querySelector(`[data-g="${c.id}"]`); if (gg) { gg.querySelector('i').style.height = v * 100 + '%'; gg.querySelector('b').textContent = Math.round(v * 127); }
  });
  if (midi.out) for (const m of S.midi.map) { const v = valOf(m.src); if (v != null) midi.cc(S.midi.ch, m.cc, v * 127); }
  if (S.tab === 'hands') for (const h of ['L', 'R']) for (const k of Object.keys(KINDS)) { const el = $(`lv-${h}-${k}`); if (el) el.style.width = ((hands.seen[h] ? hands.val[`${h}.${k}`] : 0) || 0) * 100 + '%'; }
  perf?.frame(now); touch?.frame(now);
  tunerTick(now);
  if (rec.on) { rec.frame(now, video, mirrored(), drawRecOverlay); takes.tick(); }
  if (now - latT > 2000) { latT = now; showLat(); }
  requestAnimationFrame(loop);
}

navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
// the violin is loaded only when its screen is woken: fetch its files early, so that it also plays on a stage without internet
if (navigator.serviceWorker?.controller) setTimeout(() => ['js/keman.js', 'js/keman-dsp.js', 'js/keman-tablo.js', 'ses/keman-pizz.mp3'].forEach(f => fetch(f).catch(() => {})), 4000);
window.__dbg = { get touch() { return touch; }, midi, mouth, dust, eng, hands, S, get perf() { return perf; } };
