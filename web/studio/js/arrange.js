import { initDock } from './dock.js';
// Every tab is made of titled groups. "Düzenle" mode: drag a group by its title on the screen itself (order saved in S.layout).
// A group with a colour lies in a drawer at the bottom edge (dock.js).
// Pieces: [key, selector of the first element of the piece (or of something inside it), needs an open song]; a piece runs until the next one starts.
const TABS = {
  pedals: { p: [['presets', '#presets'], ['add', '#btnBypass'], ['chain', '#chain']],
    g: [['presets', 'Presetler', ['presets'], 'kirmizi'], ['chain', 'Pedal zinciri', ['add', 'chain']]] },
  chart: { p: [['head', '#chHead'], ['list', '#chListBox'], ['play', '.playrow', 1], ['sheet', '#chEdBar', 1], ['key', '.keyrow', 1], ['strip', '#chStrip', 1], ['set', '#chSet', 1], ['view', '#chView', 1]],
    g: [['song', 'Şarkı', ['head', 'play']], ['sheet', 'Akorlar ve sözler', ['sheet']], ['chords', 'Akor', ['strip'], 'mor'], ['key', 'Ton', ['key'], 'sari'], ['set', 'Eşlik', ['set'], 'yesil'], ['list', 'Şarkılar', ['list'], 'mavi'], ['view', 'Görünüm', ['view'], 'kirmizi']] },
  orig: { p: [['list', '#orListBox'], ['player', '#orCard']], g: [['player', 'Orijinal kayıt', ['player']], ['list', 'Şarkılar', ['list'], 'mavi']] },
  kara: { p: [['player', '#krCard'], ['list', '#krListBox'], ['words', '#krWords']], g: [['player', 'Karaoke', ['player']], ['list', 'Şarkılar', ['list'], 'mavi'], ['words', 'Sözler', ['words'], 'mor']] },
  solo: { p: [['prog', '#soProg'], ['strip', '#soStrip'], ['sound', '#soSound'], ['perf', '#perfModeS'], ['auto', '#soPad'], ['set', '.chp:has(#soKey)'], ['arp', '#soArpB'], ['arpset', '#arpSet'], ['echo', '#arpEcho']],
    g: [['chords', 'Akorlar', ['prog', 'arp']], ['arp', 'Arpej sesi', ['arpset'], 'yesil'], ['echo', 'Yankı', ['echo'], 'mavi'], ['hand', 'Elle solo', ['strip', 'sound', 'auto', 'perf'], 'kirmizi'], ['adv', 'Gelişmiş', ['set'], 'sari']] },
  pad: { p: [['grid', '#padGrid'], ['set', '#padSel']], g: [['grid', "Pad'ler", ['grid']], ['set', 'Seçili pad', ['set'], 'mavi']] },
  looper: { p: [['state', '.loopview'], ['btns', '#lpStep'], ['layers', '#lpLayers']], g: [['loop', 'Döngü', ['state', 'btns']], ['layers', 'Katmanlar ve ses', ['layers'], 'yesil']] },
  drums: { p: [['play', '#drPlay'], ['pat', '#patterns'], ['bpm', '#bpm'], ['vol', '#drVol']], g: [['beat', 'Ritim', ['play', 'pat']], ['tempo', 'Tempo ve ses', ['bpm', 'vol'], 'sari']] },
  tuner: { p: [['tuner', '.tuner'], ['str', '#strings']], g: [['tuner', 'Akort göstergesi', ['tuner']], ['str', 'Teller', ['str'], 'yesil']] },
  hands: { p: [['hand', '#gHand'], ['map', '[data-gc=all]'], ['cal', '#btnCal'], ['live', '#live']], g: [['map', 'Hareket listesi', ['map']], ['hand', 'El seçimi', ['hand'], 'mavi'], ['cal', 'Kalibrasyon', ['cal'], 'sari'], ['live', 'Canlı el', ['live'], 'kirmizi']] },
  tema: { p: [['tema', '#temas']], g: [['tema', 'Tema', ['tema']]] },
  io: { p: [['audio', '#srcSel'], ['midi', '#midiBox'], ['bank', '#bkBox']], g: [['audio', 'Ses girişi ve çıkışı', ['audio']], ['midi', 'MIDI', ['midi'], 'mor'], ['bank', 'Ses bankam', ['bank'], 'yesil']] },
};
// in the look "sade" these groups lie in the page: they are what the screen is for
const INLINE = new Set(['pedalspresets']), lies = m => m.dataset.c && !(m.hasAttribute('data-in') && document.documentElement.dataset.tema === 'sade');
const el = (tag, cls, txt) => { const e = document.createElement(tag); e.className = cls; if (txt) e.textContent = txt; return e; };
export function initArrange({ S, save, $, toast }) {
  if (!S.layout || typeof S.layout !== 'object') S.layout = {}; delete S.order; if (S.layout4) { Object.assign(S.layout, S.layout4); delete S.layout4; } // order made on the trial page
  const dock = initDock({ S, save, $ }); let on = false; const els = {}, fixed = e => !!e.querySelector('#orCard');
  for (const [t, { p, g }] of Object.entries(TABS)) {
    const tab = $('t-' + t), piece = {}; let cur = null, i = 0; els[t] = {};
    for (const n of [...tab.childNodes]) {
      const hit = n.nodeType === 1 ? p.slice(i).findIndex(m => n.matches(m[1]) || n.querySelector(m[1])) : -1;
      if (hit >= 0) { const [k, , song] = p[i + hit]; i += hit + 1; cur = piece[k] = el('div', 'mp' + (song ? ' song' : '')); }
      if (cur) cur.appendChild(n);
    }
    for (const [k, name, ks, c] of g) {
      const m = els[t][k] = el('section', 'mod'), h = el('div', 'modh'), b = el('div', 'modb'), parts = ks.map(x => piece[x]).filter(Boolean); m.dataset.m = k; if (c) { m.classList.add(c); m.dataset.c = c; m.dataset.n = name; if (INLINE.has(t + k)) m.dataset.in = ''; }
      if (parts.every(x => x.classList.contains('song'))) m.classList.add('song');
      const mk = (d, s, w) => { const x = el('button', 'modmv', s); x.dataset.d = d; x.setAttribute('aria-label', `${name}: ${w}`); return x; };
      h.append(el('span', 'modg', '\ue017'), el('h2', '', name), mk(-1, '\ue00c', 'yukarı'), mk(1, '\ue00d', 'aşağı')); b.append(...parts); m.append(h, b); m.setAttribute('aria-label', name); tab.appendChild(m);
    }
    place(t);
  }
  // saved order first; groups it does not know (added later) keep their default neighbour
  function order(t) {
    const def = TABS[t].g.map(m => m[0]), out = (Array.isArray(S.layout[t]) ? S.layout[t] : []).filter((k, i, a) => def.includes(k) && a.indexOf(k) === i);
    if (!out.length) return def;
    def.forEach((k, i) => { if (!out.includes(k)) out.splice(i ? out.indexOf(def[i - 1]) + 1 : 0, 0, k); }); return out;
  }
  // the group holding the YouTube iframe is never moved itself (moving an iframe reloads it): the others are put around it
  function place(t) {
    const o = order(t).map(k => els[t][k]), tab = $('t-' + t), p = Math.max(0, o.findIndex(fixed));
    for (let i = 0; i < p; i++) o[p].before(o[i]); for (let i = p + 1; i < o.length; i++) tab.appendChild(o[i]);
    tab.classList.toggle('one', o.filter(m => !lies(m)).length < 2); if (on) dock.off(t); else dock.fill(t, o.filter(lies));
  }
  const panel = $('tabs').closest('.panel'), calm = matchMedia('(prefers-reduced-motion:reduce)'), shown = e => e && e.offsetParent !== null;
  const near = (m, d) => { let n = m; do n = d < 0 ? n.previousElementSibling : n.nextElementSibling; while (n && !(n.classList.contains('mod') && shown(n))); return n; };
  function swap(m, d) { // m changes places with its visible neighbour, which slides over
    const n = near(m, d); if (!n) return false; const y = n.getBoundingClientRect().top;
    if (fixed(n)) d < 0 ? n.before(m) : n.after(m); else d < 0 ? m.after(n) : m.before(n);
    if (!calm.matches) n.animate([{ transform: `translateY(${y - n.getBoundingClientRect().top}px)` }, { transform: 'none' }], 160); return true;
  }
  const keep = () => { S.layout[S.tab] = [...$('t-' + S.tab).querySelectorAll(':scope > .mod')].map(m => m.dataset.m); save(); ends(); };
  // the small "?" of the screen sits at the end of the main tabs
  const help = el('button', 'mhelp', '\ue037'); help.setAttribute('aria-label', 'Bu ekran nasıl kullanılır?'); help.title = 'Bu ekran nasıl kullanılır?';
  const helpPlace = () => { help.dataset.help = S.tab; if (!help.parentNode) $('tabs').append(help); };
  function ends() { helpPlace(); if (on) for (const m of $('t-' + S.tab)?.querySelectorAll(':scope > .mod') || []) for (const b of m.querySelectorAll('.modmv')) b.disabled = !near(m, +b.dataset.d); }
  function mode(v) {
    on = v; panel.classList.toggle('arranging', on); $('arrBox').hidden = !on; $('btnArr').classList.toggle('on', on); $('btnArr').setAttribute('aria-pressed', on); $('btnArr').dataset.l = on ? 'Bitti' : 'Düzenle'; for (const t in TABS) place(t);
    for (const b of panel.querySelectorAll('.modb')) b.inert = on; if (on) dispatchEvent(new Event('elpedali-arrange')); ends();
  }
  $('btnArr').onclick = () => mode(!on); $('arrDone').onclick = () => mode(false);
  $('arrReset').onclick = () => { delete S.layout[S.tab]; save(); place(S.tab); ends(); toast('İlk sıraya döndü'); };
  panel.addEventListener('click', e => { const b = e.target.closest?.('.modmv'); if (!on || !b) return; const m = b.closest('.mod'); if (swap(m, +b.dataset.d)) { keep(); m.scrollIntoView({ block: 'nearest' }); (b.disabled ? m.querySelector('.modmv:not(:disabled)') : b)?.focus({ preventScroll: true }); } });
  // ---------- drag by the title ----------
  let drag = null; // { m, grab: finger distance from the top of the group, y: finger }
  const scroller = () => panel.scrollHeight > panel.clientHeight + 1 && getComputedStyle(panel).overflowY !== 'visible' ? panel : document.scrollingElement;
  function move() {
    if (!drag) return; const { m } = drag, want = drag.y - drag.grab, h = m.offsetHeight; m.style.transform = 'none'; let top = m.getBoundingClientRect().top;
    for (let i = 0; i < 20; i++) {
      const d = want < top ? -1 : 1, n = near(m, d); if (!n) break; n.getAnimations().forEach(a => a.finish()); const r = n.getBoundingClientRect(), mid = r.top + r.height / 2;
      if (d < 0 ? want >= mid : want + h <= mid) break; swap(m, d); top = m.getBoundingClientRect().top; if (d < 0 ? want >= top : want <= top) break;
    }
    m.style.transform = `translateY(${want - top}px)`;
  }
  function tick() { // scroll when the finger is close to the edge
    if (!drag) return; const s = scroller(), r = s === panel ? panel.getBoundingClientRect() : { top: 0, bottom: innerHeight }, top = r.top + 130, bot = r.bottom - 80;
    const v = drag.y < top ? (drag.y - top) / 7 : drag.y > bot ? (drag.y - bot) / 5 : 0; if (v) { const was = s.scrollTop; s.scrollTop += v; if (s.scrollTop !== was) move(); }
    requestAnimationFrame(tick);
  }
  panel.addEventListener('pointerdown', e => {
    const h = on && !drag && e.button === 0 && !e.target.closest('.modmv') && e.target.closest('.modh'); if (!h) return; e.preventDefault();
    const m = h.parentNode; drag = { m, id: e.pointerId, y: e.clientY, grab: e.clientY - m.getBoundingClientRect().top }; m.classList.add('drag'); requestAnimationFrame(tick);
  });
  document.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { drag.y = e.clientY; move(); } });
  const drop = e => { if (!drag || e.pointerId !== drag.id) return; const { m } = drag; drag = null; m.classList.remove('drag'); m.style.transform = ''; keep(); };
  document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);
  ends(); return { refresh: ends, look: () => { for (const t in TABS) place(t); } };
}
