// Set lists (one per gig) and the "Seçtiklerim" basket: starred songs stay there, also after they were put in a list, until the basket is cleared. Shared by the chord page, the "Orijinal" view and the stage list.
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
  of: k => d.lists.filter(l => l.songs.includes(k)).map(l => l.name), // names of the lists a song is in
  numbered: () => !!get(d.active),
  get name() { return get(d.active)?.name || ''; }, get size() { return d.lists.length; },
  // ks: the songs that were on the screen, in their new order. Songs of the list that are not on this device keep their places
  reorder(ks, id = d.active) { const l = get(id), on = new Set(ks); let i = 0; if (!l) return; l.songs = l.songs.map(k => on.has(k) ? ks[i++] : k); changed(); },
  export: () => ({ fav: d.fav, lists: d.lists }),
  // merge from an exported file: nothing on this device is removed
  merge(j) {
    const n = clean(j); let add = 0; d.fav = strs([...d.fav, ...n.fav]);
    for (const l of n.lists) { const mine = d.lists.find(x => fold(x.name) === fold(l.name)); if (mine) mine.songs = strs([...mine.songs, ...l.songs]); else { d.lists.push({ ...l, id: newId() }); add++; } }
    changed(); return add;
  },
};
const newId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const star = (k, esc, title) => { const on = sets.isFav(k); return `<button class="star${on ? ' on' : ''}" data-star="${esc(k)}" aria-pressed="${on}" aria-label="${esc(title)}: seç">${on ? '\ue019' : '\ue018'}</button>`; };
// The one song row used by every song list. attr: attributes of the row button; lead: html before the title; tools: html at the right end (default: the star); check: the row ticks a box instead
export function songRow(esc, { k, title, artist, attr = '', lead = '', tools, cur, check, cls = '' }) {
  const t = sets.of(k), body = `${lead}<span class="slt"><b>${esc(title)}</b>${t.length ? `<em>\ue007 ${esc(t.join(', '))}</em>` : ''}</span><small>${esc(artist || '')}</small>`;
  return `<div class="slr${cur ? ' cur' : ''}${cls ? ' ' + cls : ''}">${check ? `<label class="slm">${body}</label>` : `<button class="slm" ${attr}>${body}</button>`}${tools ?? star(k, esc, title)}</div>`;
}

// "Sırala": the right end of a row while a list is being put in order: one step up, one step down, and the handle for dragging
export const sortTools = (esc, k, title, first, last) => { const t = esc(title); k = esc(k); return `<button class="slx" data-up="${k}" aria-label="${t}: yukarı"${first ? ' disabled' : ''}>\ue00c</button><button class="slx" data-dn="${k}" aria-label="${t}: aşağı"${last ? ' disabled' : ''}>\ue00d</button><span class="slg" title="Tut, sürükle" aria-hidden="true">\ue017</span>`; };
// Rows made with sortTools can be moved. done(keys) gets the new order and draws the list again
export function sortable(box, done) {
  let g = null; // { m: the held row, id: pointer, y: finger, grab: finger distance from the top of the row, was: order before }
  const key = r => r.querySelector('[data-up]')?.dataset.up, order = () => [...new Set([...box.children].map(key).filter(Boolean))];
  const scroller = () => { let s = box; while (s && !(s.scrollHeight > s.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; return s; };
  function move() { // the neighbours change places, the held row stays in the page (a moved element would lose the finger)
    const { m } = g, h = m.offsetHeight, want = g.y - g.grab; m.style.transform = 'none';
    for (let i = 0; i < 400; i++) {
      const top = m.getBoundingClientRect().top, up = m.previousElementSibling, dn = m.nextElementSibling, mid = n => top + n.offsetTop - m.offsetTop + n.offsetHeight / 2;
      const n = up && want < mid(up) ? up : dn && want + h > mid(dn) ? dn : null; if (!n) break; if (n === up) m.after(n); else m.before(n);
      n.animate([{ transform: `translateY(${n === up ? -h : h}px)` }, { transform: 'none' }], { duration: 130, easing: 'ease-out' });
    }
    m.style.transform = `translateY(${want - m.getBoundingClientRect().top}px)`;
  }
  function tick() { // scrolls when the finger is close to the edge
    if (!g) return; if (!g.m.isConnected) { g = null; return; } const s = scroller();
    if (s) { const r = s.getBoundingClientRect(), a = Math.max(0, r.top), z = Math.min(innerHeight, r.bottom), e = Math.min(60, (z - a) / 4), v = g.y < a + e ? (g.y - a - e) / 5 : g.y > z - e ? (g.y - z + e) / 5 : 0, was = s.scrollTop; if (v) { s.scrollTop += Math.max(-16, Math.min(16, v)); if (s.scrollTop !== was) move(); } }
    requestAnimationFrame(tick);
  }
  box.addEventListener('pointerdown', e => {
    const h = !g && e.button === 0 && e.target.closest('.slg'); if (!h) return; e.preventDefault(); const m = h.closest('.slr');
    g = { m, id: e.pointerId, y: e.clientY, grab: e.clientY - m.getBoundingClientRect().top, was: order() }; m.classList.add('held'); h.setPointerCapture(e.pointerId); requestAnimationFrame(tick);
  });
  box.addEventListener('pointermove', e => { if (g && e.pointerId === g.id) { g.y = e.clientY; move(); } });
  const drop = e => { if (!g || e.pointerId !== g.id) return; const { was } = g; g = null; done(e.type === 'pointerup' ? order() : was); };
  box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', drop);
  // one step: the row stays under the finger when the list can scroll, so ▲ ▲ ▲ moves the same song
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-up],[data-dn]'); if (!b || g) return; const m = b.closest('.slr'), up = 'up' in b.dataset, n = up ? m.previousElementSibling : m.nextElementSibling; if (!n) return;
    const k = key(m), y = m.getBoundingClientRect().top; if (up) m.after(n); else m.before(n); done(order());
    const r = [...box.children].find(x => key(x) === k), s = scroller(); if (!r) return; if (s) s.scrollTop += r.getBoundingClientRect().top - y; r.classList.add('moved'); (r.querySelector(up ? '[data-up]:enabled' : '[data-dn]:enabled') || r.querySelector('.slx:enabled'))?.focus({ preventScroll: true });
  });
}

// UI: list pickers (every <select class="setsel">), basket bars (.pool) and the full-screen editor
export function initSets({ $, esc, toast, songs }) {
  onFail = () => toast('Kaydedilemedi');
  let cur = 'fav', delArm = false, clrArm = 0, sorting = false, picked = new Set(), target = '';
  const cnt = ks => { const all = new Set(songs().map(s => s.k)); return ks.filter(k => all.has(k)).length; };
  const opt = l => `<option value="${esc(l.id)}">${esc(l.name)} (${cnt(l.songs)})</option>`;
  function pickers() {
    for (const s of document.querySelectorAll('select.setsel')) { s.innerHTML = '<option value="all">Tüm şarkılar</option>' + d.lists.map(opt).join(''); s.value = d.active; }
    const n = cnt(d.fav); for (const p of document.querySelectorAll('.pool')) { p.hidden = !n; p.innerHTML = `<span>\ue019 <b>${n}</b> şarkı seçtin</span><button data-clearpool>${clrArm ? 'Emin misin?' : 'Temizle'}</button><button class="setopen" data-pool>Listeye aktar →</button>`; }
    $('setClr').textContent = clrArm ? 'Emin misin? Temizle' : 'Seçilenleri temizle';
  }
  const others = k => d.lists.filter(l => l.id !== cur && l.songs.includes(k)).map(l => l.name);
  const show = id => { cur = id; delArm = sorting = false; picked = new Set(id === 'fav' ? d.fav : []); if (target === id) target = ''; draw(); };
  const visible = () => { const by = new Map(songs().map(s => [s.k, s])); return [(keys(cur) || []).filter(k => by.has(k)), by]; };
  function draw() {
    if ($('setDlg').hidden) return;
    const l = get(cur), pool = cur === 'fav', [inL, by] = visible(), set = new Set(keys(cur) || []); picked = new Set(inL.filter(k => picked.has(k)));
    $('setTabs').innerHTML = [{ id: 'fav', name: '\ue019 Seçtiklerim', songs: d.fav }, ...d.lists].map(x => `<button data-src="${esc(x.id)}" class="${x.id === cur ? 'sel' : ''}" aria-pressed="${x.id === cur}">${esc(x.name)} <small>${cnt(x.songs)}</small></button>`).join('');
    $('setTools').hidden = !l; if (l && document.activeElement !== $('setName')) $('setName').value = l.name;
    $('setDel').textContent = delArm ? 'Emin misin? Sil' : 'Listeyi sil'; $('setUse').textContent = d.active === cur ? '\ue006 Kullanılıyor' : 'Bu listeyi kullan'; $('setUse').disabled = d.active === cur;
    $('setInT').textContent = pool ? 'Yıldızladığın şarkılar' : 'Listedeki şarkılar'; $('setAllBox').hidden = !inL.length; $('setAll').checked = inL.length > 0 && picked.size === inL.length; $('setAll').indeterminate = picked.size > 0 && picked.size < inL.length;
    $('setClr').hidden = !pool || !inL.length; $('setSort').hidden = pool || inL.length < 2; $('setSort').textContent = sorting ? '\ue006 Bitti' : '\ue013 Sırala'; $('setSort').classList.toggle('fin', sorting); if (sorting) $('setAllBox').hidden = true;
    $('setIn').classList.toggle('srt', sorting); $('setIn').innerHTML = inL.map((k, i) => { const s = by.get(k), t = esc(s.title); return songRow(esc, { ...s, title: (pool || sorting ? '' : i + 1 + '. ') + s.title, cur: picked.has(k), check: true,
      lead: sorting ? '' : `<input type="checkbox" data-pick="${esc(k)}"${picked.has(k) ? ' checked' : ''} aria-label="${t}: seç">`,
      tools: pool ? undefined : sorting ? sortTools(esc, k, s.title, !i, i === inL.length - 1) : `<button class="slx" data-rm="${esc(k)}" aria-label="${t}: listeden çıkar">\ue005</button>` }); }).join('')
      || `<p class="small">${pool ? 'Henüz şarkı seçmedin. Şarkı listesinde \ue018 işaretine dokun ya da aşağıdan ekle.' : 'Liste boş. Aşağıdan ekle ya da yıldızladığın şarkıları buraya aktar.'}</p>`;
    // transfer bar
    const to = d.lists.filter(x => x.id !== cur); if (target !== 'new' && !to.some(x => x.id === target)) target = to.at(-1)?.id || 'new';
    $('setMove').hidden = !picked.size || sorting; $('setCp').hidden = pool; $('setMv').textContent = pool ? 'Listeye aktar →' : 'Listeye taşı →'; $('setMoveN').textContent = `${picked.size} şarkıyı`; $('setTo').innerHTML = to.map(opt).join('') + '<option value="new">Yeni liste…</option>'; $('setTo').value = target; $('setToName').hidden = target !== 'new';
    const q = fold($('setSearch').value), fresh = $('setFresh').checked, rest = songs().filter(s => !set.has(s.k) && (!q || fold(s.title + ' ' + s.artist).includes(q)) && !(fresh && others(s.k).length));
    $('setOut').innerHTML = rest.map(s => songRow(esc, { ...s, attr: `data-add="${esc(s.k)}"`, tools: pool ? undefined : `<button class="slx add" data-add="${esc(s.k)}" aria-label="${esc(s.title)}: ekle">\ue00a</button>` })).join('') || '<p class="small">Eklenecek şarkı yok.</p>';
  }
  const openDlg = pool => { $('setSearch').value = ''; $('setNewRow').hidden = true; $('setDlg').hidden = false; show(pool ? 'fav' : get(d.active) ? d.active : d.lists.at(-1)?.id || 'fav'); $('setDlg').querySelector('.setb').scrollTop = 0; };
  const close = () => { $('setDlg').hidden = true; };
  const write = ks => { if (cur === 'fav') d.fav = ks; else { const l = get(cur); if (!l) return; l.songs = ks; } changed(); };
  function make(name) { // a new list, or null when the name is taken
    const n = (name.trim() || 'Program ' + new Date().toLocaleDateString('tr')).slice(0, 60); if (d.lists.some(l => fold(l.name) === fold(n))) { toast('Bu adda bir liste var'); return null; }
    const l = { id: newId(), name: n, songs: [] }; d.lists.push(l); return l;
  }
  function create() { const l = make($('setNew').value); if (!l) return; $('setNew').value = ''; $('setNew').blur(); $('setNewRow').hidden = true; show(l.id); changed(); toast('Liste oluşturuldu'); }
  function transfer(move) {
    const ks = visible()[0].filter(k => picked.has(k)); if (!ks.length) return; const l = target === 'new' ? make($('setToName').value) : get(target); if (!l) return;
    const had = ks.filter(k => l.songs.includes(k)).length, pool = cur === 'fav'; $('setToName').value = ''; l.songs = strs([...l.songs, ...ks]); target = l.id;
    if (!pool) { if (move) get(cur).songs = keys(cur).filter(k => !picked.has(k)); picked = new Set(); } // the basket keeps its songs, so they can go to the next list too
    changed(); toast(had === ks.length ? `Hepsi zaten “${l.name}” listesinde` : `${ks.length - had} şarkı “${l.name}” listesine ${pool ? 'aktarıldı' : move ? 'taşındı' : 'kopyalandı'}${had ? `, ${had} tanesi zaten vardı` : ''}`);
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
    const b = e.target.closest('button'); if (!b) return; const { rm } = b.dataset; if (rm != null) write(keys(cur).filter(k => k !== rm));
  };
  sortable($('setIn'), ks => sets.reorder(ks, cur));
  $('setSort').onclick = () => { sorting = !sorting; draw(); };
  $('setOut').onclick = e => { const st = e.target.closest('[data-star]'); if (st) { picked.add(st.dataset.star); return; } const b = e.target.closest('button[data-add]'); if (!b) return; if (cur === 'fav') picked.add(b.dataset.add); write([...keys(cur), b.dataset.add]); };
  $('setSearch').oninput = draw; $('setFresh').onchange = draw; $('setX').onclick = close;
  addEventListener('keydown', e => { if (!$('setDlg').hidden && e.key === 'Escape') { close(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('click', e => {
    const s = e.target.closest?.('[data-star]'); if (s) { toast(sets.toggleFav(s.dataset.star) ? `\ue019 Seçildi (${cnt(d.fav)})` : 'Seçimden çıkarıldı'); return; }
    if (e.target.closest?.('[data-clearpool]')) { // two taps, so that a slip does not empty the basket
      clearTimeout(clrArm); if (!clrArm) { clrArm = setTimeout(() => { clrArm = 0; pickers(); }, 4000); pickers(); return; }
      clrArm = 0; d.fav = []; picked = cur === 'fav' ? new Set() : picked; changed(); toast('Seçilenler temizlendi'); return;
    }
    if (e.target.closest?.('[data-allsongs]')) { sets.setActive('all'); return; }
    const o = e.target.closest?.('.setopen'); if (o) openDlg('pool' in o.dataset);
  });
  document.addEventListener('change', e => { if (e.target.matches?.('select.setsel')) { sets.setActive(e.target.value); dispatchEvent(new Event('elpedali-list-picked')); } });
  addEventListener('elpedali-lists', () => { pickers(); draw(); }); if (d.active !== 'all' && !cnt(keys(d.active) || [])) sets.setActive('all'); else pickers();
  return { refresh: () => { pickers(); draw(); } };
}
