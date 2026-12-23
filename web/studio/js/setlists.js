// Set lists (one per gig) and the "Seçtiklerim" basket: starred songs wait there until they are moved to a list. Shared by the chord page, the "Orijinal" view and the stage list.
// Songs are referenced by their normalised title, so the same list works for all three. Kept in localStorage; travels in the song export file.
const KEY = 'elpedali-lists';
export const fold = s => String(s).replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const strs = a => Array.isArray(a) ? [...new Set(a.filter(x => typeof x === 'string' && x))] : [];
const clean = j => ({ fav: strs(j?.fav), lists: (Array.isArray(j?.lists) ? j.lists : []).filter(l => l && l.name).map((l, i) => ({ id: String(l.id || 'l' + i), name: String(l.name).slice(0, 60), songs: strs(l.songs) })), active: String(j?.active || 'all') });
let d; try { d = clean(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { d = clean({}); }
let onFail = () => {};
const changed = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { onFail(); } dispatchEvent(new Event('elpedali-lists')); };
const get = id => d.lists.find(l => l.id === id);
const keys = id => id === 'fav' ? d.fav : get(id)?.songs || null; // 'fav' = the basket (never a play list itself)
if (!get(d.active)) d.active = 'all';

export const sets = {
  get active() { return d.active; }, setActive(id) { d.active = get(id) ? id : 'all'; changed(); },
  isFav: k => d.fav.includes(k),
  toggleFav(k) { d.fav = d.fav.includes(k) ? d.fav.filter(x => x !== k) : [...d.fav, k]; changed(); return d.fav.includes(k); },
  // only the songs of the active list, in the order of the list
  apply(items, keyOf) {
    const ks = keys(d.active); if (!ks) return items; const at = new Map(ks.map((k, i) => [k, i]));
    return items.filter(x => at.has(keyOf(x))).sort((a, b) => at.get(keyOf(a)) - at.get(keyOf(b)));
  },
  // shown instead of an empty list: says why it is empty and offers the way back to all songs
  emptyHtml(total, q, esc, none) {
    if (!total) return `<p class="small">${none}</p>`; const all = d.active === 'all', name = esc(get(d.active)?.name || '');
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
const star = (k, esc, title) => { const on = sets.isFav(k); return `<button class="star${on ? ' on' : ''}" data-star="${esc(k)}" aria-pressed="${on}" aria-label="${esc(title)}: seç">${on ? '★' : '☆'}</button>`; };
export { star };

// UI: list pickers (every <select class="setsel">), basket bars (.pool) and the full-screen editor
export function initSets({ $, esc, toast, songs }) {
  onFail = () => toast('Kaydedilemedi');
  let cur = 'fav', delArm = false, picked = new Set(), target = '';
  const cnt = ks => { const all = new Set(songs().map(s => s.k)); return ks.filter(k => all.has(k)).length; };
  const opt = l => `<option value="${esc(l.id)}">📋 ${esc(l.name)} (${cnt(l.songs)})</option>`;
  function pickers() {
    for (const s of document.querySelectorAll('select.setsel')) { s.innerHTML = '<option value="all">Tüm şarkılar</option>' + d.lists.map(opt).join(''); s.value = d.active; }
    const n = cnt(d.fav); for (const p of document.querySelectorAll('.pool')) { p.hidden = !n; p.innerHTML = `<span>★ <b>${n}</b> şarkı seçtin</span><button class="setopen" data-pool>Listeye aktar →</button>`; }
  }
  const others = k => d.lists.filter(l => l.id !== cur && l.songs.includes(k)).map(l => l.name);
  const show = id => { cur = id; delArm = false; picked = new Set(id === 'fav' ? d.fav : []); if (target === id) target = ''; draw(); };
  const visible = () => { const by = new Map(songs().map(s => [s.k, s])); return [(keys(cur) || []).filter(k => by.has(k)), by]; };
  function draw() {
    if ($('setDlg').hidden) return;
    const l = get(cur), pool = cur === 'fav', [inL, by] = visible(), set = new Set(keys(cur) || []); picked = new Set(inL.filter(k => picked.has(k)));
    $('setTabs').innerHTML = [{ id: 'fav', name: '★ Seçtiklerim', songs: d.fav }, ...d.lists].map(x => `<button data-src="${esc(x.id)}" class="${x.id === cur ? 'sel' : ''}" aria-pressed="${x.id === cur}">${esc(x.name)} <small>${cnt(x.songs)}</small></button>`).join('');
    $('setTools').hidden = !l; if (l && document.activeElement !== $('setName')) $('setName').value = l.name;
    $('setDel').textContent = delArm ? 'Emin misin? Sil' : 'Listeyi sil'; $('setUse').textContent = d.active === cur ? '✓ Kullanılıyor' : 'Bu listeyi kullan'; $('setUse').disabled = d.active === cur;
    $('setInT').textContent = pool ? 'Yıldızladığın şarkılar' : 'Listedeki şarkılar'; $('setAllBox').hidden = !inL.length; $('setAll').checked = inL.length > 0 && picked.size === inL.length; $('setAll').indeterminate = picked.size > 0 && picked.size < inL.length;
    $('setIn').innerHTML = inL.map((k, i) => { const o = others(k), t = esc(by.get(k).title); return `<div class="setr${picked.has(k) ? ' pick' : ''}"><label><input type="checkbox" data-pick="${esc(k)}"${picked.has(k) ? ' checked' : ''} aria-label="${t}: seç">${pool ? '' : `<i>${i + 1}</i>`}<span><b>${t}</b>${o.length ? `<small>${esc(o.join(', '))} listesinde</small>` : ''}</span></label>${pool ? '' : `<button data-up="${esc(k)}" aria-label="Yukarı"${i ? '' : ' disabled'}>▲</button><button data-dn="${esc(k)}" aria-label="Aşağı"${i < inL.length - 1 ? '' : ' disabled'}>▼</button>`}<button data-rm="${esc(k)}" aria-label="Çıkar">✕</button></div>`; }).join('')
      || `<p class="small">${pool ? 'Henüz şarkı seçmedin. Şarkı listesinde ☆ işaretine dokun ya da aşağıdan ekle.' : 'Liste boş. Aşağıdan ekle ya da yıldızladığın şarkıları buraya aktar.'}</p>`;
    // transfer bar
    const to = d.lists.filter(x => x.id !== cur); if (target !== 'new' && !to.some(x => x.id === target)) target = to.at(-1)?.id || 'new';
    $('setMove').hidden = !picked.size; $('setMoveN').textContent = `${picked.size} şarkıyı`; $('setTo').innerHTML = to.map(opt).join('') + '<option value="new">＋ Yeni liste…</option>'; $('setTo').value = target; $('setToName').hidden = target !== 'new';
    const q = fold($('setSearch').value), fresh = $('setFresh').checked, rest = songs().filter(s => !set.has(s.k) && (!q || fold(s.title + ' ' + s.artist).includes(q)) && !(fresh && others(s.k).length));
    $('setOut').innerHTML = rest.map(s => { const o = others(s.k); return `<button data-add="${esc(s.k)}"><i>＋</i><span><b>${esc(s.title)}</b>${o.length ? `<small>${esc(o.join(', '))} listesinde</small>` : ''}</span></button>`; }).join('') || '<p class="small">Eklenecek şarkı yok.</p>';
  }
  const openDlg = pool => { $('setSearch').value = ''; $('setNewRow').hidden = true; $('setDlg').hidden = false; show(pool || cnt(d.fav) ? 'fav' : get(d.active) ? d.active : d.lists.at(-1)?.id || 'fav'); $('setDlg').querySelector('.setb').scrollTop = 0; };
  const close = () => { $('setDlg').hidden = true; };
  const write = ks => { if (cur === 'fav') d.fav = ks; else { const l = get(cur); if (!l) return; l.songs = ks; } changed(); };
  function make(name) { // a new list, or null when the name is taken
    const n = (name.trim() || 'Program ' + new Date().toLocaleDateString('tr')).slice(0, 60); if (d.lists.some(l => fold(l.name) === fold(n))) { toast('Bu adda bir liste var'); return null; }
    const l = { id: newId(), name: n, songs: [] }; d.lists.push(l); return l;
  }
  function create() { const l = make($('setNew').value); if (!l) return; $('setNew').value = ''; $('setNew').blur(); $('setNewRow').hidden = true; show(l.id); changed(); toast('Liste oluşturuldu'); }
  function transfer(move) {
    const ks = visible()[0].filter(k => picked.has(k)); if (!ks.length) return; const l = target === 'new' ? make($('setToName').value) : get(target); if (!l) return;
    $('setToName').value = ''; l.songs = strs([...l.songs, ...ks]); target = l.id; if (move) { const src = keys(cur).filter(k => !picked.has(k)); if (cur === 'fav') d.fav = src; else get(cur).songs = src; }
    picked = new Set(); if (cur === 'fav' && move && !cnt(d.fav)) cur = l.id; changed(); toast(`${ks.length} şarkı “${l.name}” listesine ${move ? 'taşındı' : 'kopyalandı'}`);
  }
  $('setTabs').onclick = e => { const b = e.target.closest('[data-src]'); if (b) show(b.dataset.src); };
  $('setPlus').onclick = () => { $('setNewRow').hidden = !$('setNewRow').hidden; if (!$('setNewRow').hidden) $('setNew').focus(); };
  $('setAdd').onclick = create; $('setNew').onkeydown = e => { if (e.key === 'Enter') create(); };
  $('setMv').onclick = () => transfer(true); $('setCp').onclick = () => transfer(false); $('setToName').onkeydown = e => { if (e.key === 'Enter') transfer(true); };
  $('setTo').onchange = e => { target = e.target.value; draw(); if (target === 'new') $('setToName').focus(); };
  $('setAll').onchange = e => { picked = new Set(e.target.checked ? visible()[0] : []); draw(); };
  $('setUse').onclick = () => { sets.setActive(cur); dispatchEvent(new Event('elpedali-list-picked')); close(); toast('Liste açıldı'); };
  $('setName').onchange = e => { const l = get(cur), n = e.target.value.trim(); if (!l) return; if (!n || d.lists.some(x => x !== l && fold(x.name) === fold(n))) { toast(n ? 'Bu adda bir liste var' : 'Ad boş olamaz'); e.target.value = l.name; return; } l.name = n.slice(0, 60); changed(); };
  $('setDel').onclick = () => { if (!delArm) { delArm = true; draw(); return; } d.lists = d.lists.filter(l => l.id !== cur); if (d.active === cur) d.active = 'all'; show(d.lists.at(-1)?.id || 'fav'); changed(); toast('Liste silindi'); };
  $('setIn').onchange = e => { const k = e.target.dataset.pick; if (k == null) return; if (e.target.checked) picked.add(k); else picked.delete(k); draw(); };
  $('setIn').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const ks = [...keys(cur)], { up, dn, rm } = b.dataset;
    if (rm != null) return write(ks.filter(k => k !== rm));
    const vis = visible()[0], k = up ?? dn, j = vis.indexOf(k) + (up != null ? -1 : 1); if (!vis[j]) return;
    const a = ks.indexOf(k), z = ks.indexOf(vis[j]); [ks[a], ks[z]] = [ks[z], ks[a]]; write(ks);
  };
  $('setOut').onclick = e => { const b = e.target.closest('button[data-add]'); if (!b) return; if (cur === 'fav') picked.add(b.dataset.add); write([...keys(cur), b.dataset.add]); };
  $('setSearch').oninput = draw; $('setFresh').onchange = draw; $('setX').onclick = close;
  addEventListener('keydown', e => { if (!$('setDlg').hidden && e.key === 'Escape') { close(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('click', e => {
    const s = e.target.closest?.('[data-star]'); if (s) { toast(sets.toggleFav(s.dataset.star) ? `★ Seçildi (${cnt(d.fav)})` : 'Seçimden çıkarıldı'); return; }
    if (e.target.closest?.('[data-allsongs]')) { sets.setActive('all'); return; }
    const o = e.target.closest?.('.setopen'); if (o) openDlg('pool' in o.dataset);
  });
  document.addEventListener('change', e => { if (e.target.matches?.('select.setsel')) { sets.setActive(e.target.value); dispatchEvent(new Event('elpedali-list-picked')); } });
  addEventListener('elpedali-lists', () => { pickers(); draw(); }); if (d.active !== 'all' && !cnt(keys(d.active) || [])) sets.setActive('all'); else pickers();
  return { refresh: () => { pickers(); draw(); } };
}
