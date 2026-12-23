// "Düzenle" mode: every tab is split into named modules whose order the user can change (saved in S.order).
const GEST = ['gest', 'El hareketi atamaları', '.chp:has(.gchips)'];
// [key, name, selector of the module's first element (or of something inside it)]; a module runs until the next one starts. What comes before the first module stays fixed on top.
const MODS = {
  pedals: [['presets', 'Presetler', '#presets'], GEST, ['add', 'Pedal ekle / tümünü kapat', '#btnBypass'], ['chain', 'Pedallar', '#chain']],
  chart: [['song', 'Seçili şarkı', '.songrow'], ['list', 'Şarkı listesi', '#chListBox'], ['addsong', 'Şarkı ekle / sil', '#chAddBox'], ['bank', 'Ses bankam', '#bkBox'], ['key', 'Ton ve kapo', '.chbar', 1], ['play', 'Başlat, sahne, BPM, davul', '#chPlay', 1], ['view', 'Görünüm (satır, yazı, akor hizası)', '#chBars', 1], ['opts', 'Çalma seçenekleri', '#chDr', 1], ['strip', 'Akor düğmeleri', '#chStrip', 1], [...GEST, 1], ['comp', 'Akorları kendi çalsın', '#chComp', 1], ['handnotes', 'Notaları elle çal', '#chNotes', 1], ['edit', 'Akorları düzenle', '#chEdit', 1], ['shape', 'Akor şekli', '#tcToggle', 1], ['sheet', 'Akorlar ve sözler', '.chwrap', 1]],
  orig: [['player', 'Çalar', '#orCard'], ['list', 'Şarkı listesi', '#orSearch']],
  solo: [['prog', 'Akorlar', '#soProg'], ['strip', 'Nota şeridi', '#soStrip'], ['sound', 'Ses, gam, çalma tarzı', '#soSound'], ['perf', 'Performans modu', '#perfModeS'], ['auto', 'Akor pedi ve akış', '#soPad'], ['set', 'Ayarlar', '.chp:has(#soKey)'], ['arp', 'Arpejiyatör', '#soArp'], GEST, ['help', 'Nasıl çalınır', '.sohelp']],
  pad: [GEST, ['grid', "Pad'ler", '#padGrid'], ['set', 'Seçili pad ayarları', '#padSel']],
  looper: [GEST, ['state', 'Döngü durumu', '.loopview'], ['btns', 'Kayıt düğmeleri', '#lpStep'], ['layers', 'Katmanlar ve ses', '#lpLayers']],
  drums: [GEST, ['play', 'Davulu başlat', '#drPlay'], ['pat', 'Ritimler', '#patterns'], ['bpm', 'Tempo', '#bpm'], ['vol', 'Davul sesi', '#drVol']],
  tuner: [GEST, ['tuner', 'Akort göstergesi', '.tuner'], ['str', 'Teller', '#strings']],
  hands: [['hand', 'El seçimi', '#gHand'], ['map', 'Hareket listesi', '[data-gc=all]'], ['cal', 'Kalibrasyon', '#btnCal'], ['live', 'Canlı el bilgisi', '#live']],
  io: [GEST, ['audio', 'Ses girişi ve çıkışı', '#ioAudio'], ['midi', 'MIDI', '#ioMidi']],
};
export function initArrange({ S, save, $, toast }) {
  if (!S.order || typeof S.order !== 'object') S.order = {};
  const names = {}, els = {};
  for (const [t, mods] of Object.entries(MODS)) {
    const tab = $('t-' + t), kids = [...tab.childNodes]; let cur = null, i = 0; names[t] = {}; els[t] = {};
    for (const n of kids) {
      const hit = n.nodeType === 1 && mods.slice(i).findIndex(m => n.matches(m[2]) || n.querySelector(m[2]));
      if (n.nodeType === 1 && hit >= 0) { const [k, name, , song] = mods[i + hit]; i += hit + 1; cur = document.createElement('section'); cur.className = 'mod' + (song ? ' song' : ''); cur.dataset.m = k; tab.insertBefore(cur, n); names[t][k] = name; els[t][k] = cur; }
      if (cur) cur.appendChild(n);
    }
    place(t);
  }
  // saved order first; modules it does not know (added later) keep their default neighbour
  function order(t) {
    const def = MODS[t].map(m => m[0]).filter(k => els[t][k]), out = (Array.isArray(S.order[t]) ? S.order[t] : []).filter((k, i, a) => def.includes(k) && a.indexOf(k) === i);
    if (!out.length) return def;
    def.forEach((k, i) => { if (!out.includes(k)) out.splice(i ? out.indexOf(def[i - 1]) + 1 : 0, 0, k); }); return out;
  }
  // the module holding the YouTube iframe is never moved itself (moving an iframe reloads it): the others are put around it
  function place(t) {
    const o = order(t).map(k => els[t][k]), tab = $('t-' + t), p = Math.max(0, o.findIndex(e => e.querySelector('#orCard')));
    for (let i = 0; i < p; i++) o[p].before(o[i]); for (let i = p + 1; i < o.length; i++) tab.appendChild(o[i]);
  }
  const panel = $('btnArr').closest('.panel'), rows = $('arrRows'); let on = false;
  const set = (t, o) => { S.order[t] = o; save(); place(t); draw(); };
  function draw() {
    if (!on) return; const o = order(S.tab), last = o.length - 1;
    $('arrName').textContent = S.tab === 'orig' ? 'Şarkı · Orijinal' : S.tab === 'chart' ? 'Şarkı · Akorlar' : document.querySelector(`#tabs [data-t="${S.tab}"]`)?.textContent || '';
    rows.innerHTML = o.map((k, i) => `<div class="arr" data-k="${k}"><span class="arrh" aria-hidden="true">☰</span><b>${names[S.tab][k]}</b><button data-d="-1" aria-label="${names[S.tab][k]}: yukarı"${i ? '' : ' disabled'}>▲</button><button data-d="1" aria-label="${names[S.tab][k]}: aşağı"${i < last ? '' : ' disabled'}>▼</button></div>`).join('');
    $('arrGo').hidden = !['chart', 'orig'].includes(S.tab); $('arrGo').dataset.go = S.tab === 'chart' ? 'orig' : 'chart'; $('arrGo').textContent = S.tab === 'chart' ? 'Orijinal görünümünü düzenle' : 'Akorlar görünümünü düzenle';
  }
  function mode(v) { on = v; panel.classList.toggle('arranging', on); $('arrBox').hidden = !on; $('btnArr').classList.toggle('sel', on); $('btnArr').setAttribute('aria-pressed', on); if (on) dispatchEvent(new Event('elpedali-arrange')); draw(); }
  $('btnArr').onclick = () => { mode(!on); if (on) $('arrBox').scrollIntoView({ block: 'nearest' }); };
  $('arrX').onclick = $('arrDone').onclick = () => mode(false);
  $('arrReset').onclick = () => { delete S.order[S.tab]; save(); place(S.tab); draw(); toast('İlk sıraya döndü'); };
  rows.onclick = e => {
    const b = e.target.closest('button[data-d]'); if (!b) return; const k = b.closest('.arr').dataset.k, d = +b.dataset.d, o = order(S.tab), i = o.indexOf(k); if (!o[i + d]) return;
    [o[i], o[i + d]] = [o[i + d], o[i]]; set(S.tab, o); const r = rows.children[i + d]; (r.querySelector(`[data-d="${d}"]:not(:disabled)`) || r.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  };
  // drag by the ☰ handle (mouse or finger)
  let drag = null;
  rows.addEventListener('pointerdown', e => { const h = e.target.closest('.arrh'); if (!h) return; e.preventDefault(); drag = h.parentNode; drag.classList.add('drag'); rows.setPointerCapture(e.pointerId); });
  rows.addEventListener('pointermove', e => {
    if (!drag) return; const mid = r => { const b = r.getBoundingClientRect(); return b.top + b.height / 2; };
    while (drag.previousElementSibling && e.clientY < mid(drag.previousElementSibling)) drag.previousElementSibling.before(drag);
    while (drag.nextElementSibling && e.clientY > mid(drag.nextElementSibling)) drag.nextElementSibling.after(drag);
  });
  const drop = () => { if (!drag) return; drag = null; set(S.tab, [...rows.children].map(r => r.dataset.k)); };
  rows.addEventListener('pointerup', drop); rows.addEventListener('pointercancel', drop);
  return { refresh: draw };
}
