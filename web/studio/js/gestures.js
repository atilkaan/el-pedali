// Gesture → function assignments with a picker popup and conflict warnings.
import { hand, art } from './howto.js';
export const GL = { none: 'Yok', fist: 'Yumruk', '1': '1 parmak', '2': '2 parmak', '3': '3 parmak', four: '4 parmak', palm: 'Açık el (5)' };
const FING = { fist: [0, 0, 0, 0, 0], '1': [0, 1, 0, 0, 0], '2': [0, 1, 1, 0, 0], '3': [0, 1, 1, 1, 0], four: [0, 1, 1, 1, 1], palm: [1, 1, 1, 1, 1] };
export const SCOPES = { g: 'Her ekranda', looper: 'Looper ekranında', pad: 'Pad ekranında', solo: 'Solo ekranında', chart: 'Akorlar ekranında', drums: 'Davul ekranında' };
export const ACTIONS = [
  { id: 'foot', scope: 'g', label: 'Efekt aç/kapa (footswitch)', def: 'fist' },
  { id: 'pre1', scope: 'g', label: 'Preset 1', def: '1' }, { id: 'pre2', scope: 'g', label: 'Preset 2', def: '2' }, { id: 'pre3', scope: 'g', label: 'Preset 3', def: '3' },
  { id: 'loop', scope: 'g', label: 'Looper kayıt / oynat / overdub', def: 'none' },
  { id: 'stopall', scope: 'g', label: 'DURDUR (çalan her şeyi durdur)', def: 'none' },
  { id: 'rec', scope: 'g', label: 'Video kaydını başlat / bitir', def: 'none' },
  { id: 'lplay', scope: 'looper', label: 'Döngüyü oynat/durdur', def: 'none' }, { id: 'lundo', scope: 'looper', label: 'Son katmanı sil', def: 'none' },
  { id: 'pstop', scope: 'pad', label: 'Tüm padleri durdur', def: 'none' },
  { id: 'dplay', scope: 'drums', label: 'Davul çal/durdur', def: 'none' },
  { id: 'sc1', scope: 'solo', label: 'Akor 1 (çalıp tutar)', def: '1' }, { id: 'sc2', scope: 'solo', label: 'Akor 2', def: '2' }, { id: 'sc3', scope: 'solo', label: 'Akor 3', def: '3' }, { id: 'sc4', scope: 'solo', label: 'Akor 4', def: 'four' },
  { id: 'sstop', scope: 'solo', label: 'Akoru durdur', def: 'none' },
  { id: 'octup', scope: 'solo', label: 'Oktav yükselt (aç/kapa)', def: 'none' }, { id: 'coctup', scope: 'chart', label: 'Oktav yükselt (aç/kapa)', def: 'none' },
  { id: 'sarp', scope: 'solo', label: 'Arpeji aç / kapat', def: 'none' }, { id: 'srise', scope: 'solo', label: 'Arpeji yükselt', def: 'none' }, { id: 'aon', scope: 'chart', label: 'Arpeji aç / kapat', def: 'none' }, { id: 'aup', scope: 'chart', label: 'Arpeji yükselt', def: 'none' },
  { id: 'cplay', scope: 'chart', label: 'Akorları başlat', def: 'none' }, { id: 'cstop', scope: 'chart', label: 'Akorları durdur', def: 'none' },
];
export function initGestures({ S, save, $, toast, onChange }) {
  S.gmap = { ...Object.fromEntries(ACTIONS.map(a => [a.id, a.def])), ...(S.gmap || {}) };
  if (S.gmapV !== 2) { S.gmap.loop = 'none'; S.gmapV = 2; save(); } // opening the hand passed through 4 fingers and started recording
  const get = id => S.gmap[id] || 'none', act = id => ACTIONS.find(a => a.id === id);
  const sameScope = a => ACTIONS.filter(b => b.scope === a.scope && b.id !== a.id);
  const conflicts = id => { const a = act(id), g = get(id); return g === 'none' ? [] : sameScope(a).filter(b => get(b.id) === g); };
  const shadows = id => { const a = act(id), g = get(id); return a.scope === 'g' || g === 'none' ? [] : ACTIONS.filter(b => b.scope === 'g' && get(b.id) === g); };
  const anyConflict = () => ACTIONS.some(a => conflicts(a.id).length);
  function actionFor(tab, g) {
    const sc = ['solo', 'chart', 'looper', 'pad', 'drums'].includes(tab) ? tab : null;
    return (sc && ACTIONS.find(a => a.scope === sc && get(a.id) === g)) || ACTIONS.find(a => a.scope === 'g' && get(a.id) === g) || null;
  }
  const chip = a => { const c = conflicts(a.id), sh = shadows(a.id), g = get(a.id);
    return `<button class="gbtn ${c.length ? 'warn' : ''}" data-act="${a.id}" title="${c.length ? 'Çakışma: ' + c.map(x => x.label).join(', ') : sh.length ? 'Bu ekranda ' + sh.map(x => x.label).join(', ') + ' yerine geçer' : 'El hareketini değiştir'}"><span>${a.label}</span><b>${c.length ? '\ue021 ' : ''}\ue010 ${GL[g]}</b></button>`; };
  function mount() {
    document.querySelectorAll('[data-gc]').forEach(el => {
      const sc = el.dataset.gc;
      if (sc === 'all') el.innerHTML = Object.entries(SCOPES).map(([k, n]) => `<h4>${n}</h4><div class="gchips">${ACTIONS.filter(a => a.scope === k).map(chip).join('')}</div>`).join('');
      else el.innerHTML = ACTIONS.filter(a => a.scope === sc || (sc === 'looper' && a.id === 'loop')).map(chip).join('');
    });
    const w = $('gWarn'); if (w) { const bad = ACTIONS.filter(a => conflicts(a.id).length); w.hidden = !bad.length; w.textContent = bad.length ? '\ue021 Çakışan el hareketleri var: ' + bad.map(a => `${a.label} (${GL[get(a.id)]})`).join(', ') + '. Birine farklı bir hareket ata; uyarı o zaman kalkar.' : ''; }
    onChange?.();
  }
  const dlg = document.createElement('dialog'); dlg.className = 'how gdlg'; document.body.appendChild(dlg);
  let cur = null;
  function render() {
    const a = act(cur), g = get(cur), c = conflicts(cur), sh = shadows(cur);
    const owner = x => { const o = ACTIONS.find(b => b.scope === a.scope && b.id !== a.id && get(b.id) === x); return o ? o.label : ''; };
    dlg.innerHTML = `<div class="howh"><h2>${a.label}</h2><button class="xbtn" id="gClose" aria-label="Kapat">\ue005</button></div>
      <p class="small">${SCOPES[a.scope]} hangi el hareketi bunu yapsın? Hareketi yarım saniye sabit tut.</p>
      ${c.length ? `<div class="gw">\ue021 Çakışma: <b>${GL[g]}</b> hareketi şu işleve de atanmış: ${c.map(x => x.label).join(', ')}. Alternatif bir hareket seç (ya da öbür işlevi değiştir). Bu uyarı çakışma bitene kadar kalkmaz.</div>` : ''}
      ${!c.length && sh.length ? `<div class="gi">ℹ Bu ekranda ${GL[g]}, "${sh.map(x => x.label).join(', ')}" yerine bunu yapar.</div>` : ''}
      <div class="hgrid">${Object.keys(GL).map(k => { const o = k === 'none' ? '' : owner(k); return `<button class="gpick ${k === g ? 'sel' : ''} ${o ? 'used' : ''}" data-g="${k}"><div class="hg">${k === 'none' ? '<div class="gno">\ue005</div>' : art(FING[k].map(Boolean))}</div><b>${GL[k]}</b><span>${o ? 'Kullanımda: ' + o : k === g ? 'Seçili' : ''}</span></button>`; }).join('')}</div>`;
  }
  dlg.onclick = e => {
    if (e.target.id === 'gClose') return dlg.close();
    const b = e.target.closest('.gpick'); if (!b) return;
    S.gmap[cur] = b.dataset.g; save(); render(); mount();
    if (conflicts(cur).length) toast('\ue021 Çakışma var, alternatif seç'); else toast(`${act(cur).label}: ${GL[b.dataset.g]}`);
  };
  document.addEventListener('click', e => { const b = e.target.closest('.gbtn'); if (!b) return; cur = b.dataset.act; render(); try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); } });
  mount();
  return { get, actionFor, mount, conflicts, anyConflict, label: id => GL[get(id)] };
}
