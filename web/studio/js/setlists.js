// Favourites and set lists (one per gig), shared by the chord page, the "Orijinal" view and the stage list.
// Songs are referenced by their normalised title, so the same list works for all three. Kept in localStorage; travels in the song export file.
const KEY = 'elpedali-lists';
export const fold = s => String(s).replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const strs = a => Array.isArray(a) ? [...new Set(a.filter(x => typeof x === 'string' && x))] : [];
const clean = j => ({ fav: strs(j?.fav), lists: (Array.isArray(j?.lists) ? j.lists : []).filter(l => l && l.name).map((l, i) => ({ id: String(l.id || 'l' + i), name: String(l.name).slice(0, 60), songs: strs(l.songs) })), active: String(j?.active || 'all') });
let d; try { d = clean(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { d = clean({}); }
let onFail = () => {};
const changed = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { onFail(); } dispatchEvent(new Event('elpedali-lists')); };
const get = id => d.lists.find(l => l.id === id);
const keys = id => id === 'fav' ? d.fav : get(id)?.songs || null;
if (d.active !== 'all' && !keys(d.active)) d.active = 'all';

export const sets = {
  get active() { return d.active; }, setActive(id) { d.active = keys(id) ? id : 'all'; changed(); },
  isFav: k => d.fav.includes(k),
  toggleFav(k) { d.fav = d.fav.includes(k) ? d.fav.filter(x => x !== k) : [...d.fav, k]; changed(); return d.fav.includes(k); },
  // only the songs of the active list, in the order of the list
  apply(items, keyOf) {
    const ks = keys(d.active); if (!ks) return items; const at = new Map(ks.map((k, i) => [k, i]));
    return items.filter(x => at.has(keyOf(x))).sort((a, b) => at.get(keyOf(a)) - at.get(keyOf(b)));
  },
  // shown instead of an empty list: says why it is empty and offers the way back to all songs
  emptyHtml(total, q, esc, none) {
    if (!total) return `<p class="small">${none}</p>`; const all = d.active === 'all', name = d.active === 'fav' ? 'Favoriler' : esc(get(d.active)?.name || '');
    return `<div class="noset"><p>${q ? (all ? 'Aramana uyan şarkı yok.' : `“${name}” listesinde aramana uyan şarkı yok.`) : `“${name}” listesi seçili ve boş. ${total} şarkın duruyor.`}</p>${all ? '' : '<button data-allsongs>Tüm şarkıları göster</button>'}</div>`;
  },
  numbered: () => !!get(d.active),
  export: () => ({ fav: d.fav, lists: d.lists }),
  // merge from an exported file: nothing on this device is removed
  merge(j) {
    const n = clean(j); let add = 0; d.fav = strs([...d.fav, ...n.fav]);
    for (const l of n.lists) { const mine = d.lists.find(x => fold(x.name) === fold(l.name)); if (mine) mine.songs = strs([...mine.songs, ...l.songs]); else { d.lists.push({ ...l, id: newId() }); add++; } }
    changed(); return add;
  },
};
const newId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const star = (k, esc, title) => { const on = sets.isFav(k); return `<button class="star${on ? ' on' : ''}" data-star="${esc(k)}" aria-pressed="${on}" aria-label="${esc(title)}: favori">${on ? '★' : '☆'}</button>`; };
export { star };

// UI: list pickers (every <select class="setsel">) and the full-screen editor
export function initSets({ $, esc, toast, songs }) {
  onFail = () => toast('Kaydedilemedi');
  let cur = 'fav', delArm = false;
  const cnt = ks => { const all = new Set(songs().map(s => s.k)); return ks.filter(k => all.has(k)).length; };
  const opts = () => `<option value="fav">★ Favoriler (${cnt(d.fav)})</option>` + d.lists.map(l => `<option value="${esc(l.id)}">📋 ${esc(l.name)} (${cnt(l.songs)})</option>`).join('');
  function pickers() {
    for (const s of document.querySelectorAll('select.setsel')) { s.innerHTML = '<option value="all">Tüm şarkılar</option>' + opts(); s.value = d.active; }
  }
  const others = k => d.lists.filter(l => l.id !== cur && l.songs.includes(k)).map(l => l.name);
  function draw() {
    if ($('setDlg').hidden) return;
    const l = get(cur), ks = keys(cur) || [], all = songs(), by = new Map(all.map(s => [s.k, s])), inL = ks.filter(k => by.has(k)), set = new Set(ks);
    $('setPick').innerHTML = opts(); $('setPick').value = cur; $('setTools').hidden = !l; if (l && document.activeElement !== $('setName')) $('setName').value = l.name;
    $('setDel').textContent = delArm ? 'Emin misin? Sil' : 'Listeyi sil';
    $('setInT').textContent = `Listede (${inL.length})`;
    $('setIn').innerHTML = inL.map((k, i) => { const o = others(k); return `<div class="setr"><i>${i + 1}</i><span><b>${esc(by.get(k).title)}</b>${o.length ? `<small>Ayrıca: ${esc(o.join(', '))}</small>` : ''}</span><button data-up="${esc(k)}" aria-label="Yukarı"${i ? '' : ' disabled'}>▲</button><button data-dn="${esc(k)}" aria-label="Aşağı"${i < inL.length - 1 ? '' : ' disabled'}>▼</button><button data-rm="${esc(k)}" aria-label="Listeden çıkar">✕</button></div>`; }).join('') || '<p class="small">Liste boş. Aşağıdan şarkı ekle.</p>';
    const q = fold($('setSearch').value), fresh = $('setFresh').checked, rest = all.filter(s => !set.has(s.k) && (!q || fold(s.title + ' ' + s.artist).includes(q)) && !(fresh && others(s.k).length));
    $('setOut').innerHTML = rest.map(s => { const o = others(s.k); return `<button data-add="${esc(s.k)}"><i>＋</i><span><b>${sets.isFav(s.k) ? '★ ' : ''}${esc(s.title)}</b>${o.length ? `<small>${esc(o.join(', '))} listesinde</small>` : ''}</span></button>`; }).join('') || '<p class="small">Eklenecek şarkı yok.</p>';
  }
  const openDlg = () => { cur = d.active !== 'all' ? d.active : d.lists.at(-1)?.id || 'fav'; delArm = false; $('setSearch').value = ''; $('setDlg').hidden = false; draw(); };
  const close = () => { $('setDlg').hidden = true; };
  const write = ks => { if (cur === 'fav') d.fav = ks; else { const l = get(cur); if (!l) return; l.songs = ks; } changed(); };
  function create() {
    const n = $('setNew').value.trim() || 'Program ' + new Date().toLocaleDateString('tr'); if (d.lists.some(l => fold(l.name) === fold(n))) { toast('Bu adda bir liste var'); return; }
    const l = { id: newId(), name: n.slice(0, 60), songs: [] }; d.lists.push(l); cur = l.id; d.active = l.id; delArm = false; $('setNew').value = ''; $('setNew').blur(); changed(); toast('Liste oluşturuldu');
  }
  $('setAdd').onclick = create; $('setNew').onkeydown = e => { if (e.key === 'Enter') create(); };
  $('setPick').onchange = e => { cur = e.target.value; delArm = false; draw(); };
  $('setName').onchange = e => { const l = get(cur), n = e.target.value.trim(); if (!l) return; if (!n || d.lists.some(x => x !== l && fold(x.name) === fold(n))) { toast(n ? 'Bu adda bir liste var' : 'Ad boş olamaz'); e.target.value = l.name; return; } l.name = n.slice(0, 60); changed(); };
  $('setDel').onclick = () => { if (!delArm) { delArm = true; draw(); return; } d.lists = d.lists.filter(l => l.id !== cur); if (d.active === cur) d.active = 'all'; cur = d.lists.at(-1)?.id || 'fav'; delArm = false; changed(); toast('Liste silindi'); };
  $('setIn').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const ks = [...keys(cur)], { up, dn, rm } = b.dataset;
    if (rm != null) return write(ks.filter(k => k !== rm));
    const known = new Set(songs().map(s => s.k)), vis = ks.filter(k => known.has(k)), k = up ?? dn, j = vis.indexOf(k) + (up != null ? -1 : 1); if (!vis[j]) return;
    const a = ks.indexOf(k), z = ks.indexOf(vis[j]); [ks[a], ks[z]] = [ks[z], ks[a]]; write(ks);
  };
  $('setOut').onclick = e => { const b = e.target.closest('button[data-add]'); if (b) write([...keys(cur), b.dataset.add]); };
  $('setSearch').oninput = draw; $('setFresh').onchange = draw; $('setX').onclick = close;
  addEventListener('keydown', e => { if (!$('setDlg').hidden && e.key === 'Escape') { close(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('click', e => {
    const s = e.target.closest?.('[data-star]'); if (s) { toast(sets.toggleFav(s.dataset.star) ? '★ Favorilere eklendi' : 'Favorilerden çıkarıldı'); return; }
    if (e.target.closest?.('[data-allsongs]')) { sets.setActive('all'); return; }
    if (e.target.closest?.('.setopen')) openDlg();
  });
  document.addEventListener('change', e => { if (e.target.matches?.('select.setsel')) { sets.setActive(e.target.value); dispatchEvent(new Event('elpedali-list-picked')); } });
  addEventListener('elpedali-lists', () => { pickers(); draw(); }); if (d.active !== 'all' && !cnt(keys(d.active) || [])) sets.setActive('all'); else pickers();
  return { refresh: () => { pickers(); draw(); } };
}
