// The coloured folder tabs at the bottom edge. A group with a colour in arrange.js (TABS) lies in a drawer: its tab is in the row, touching the tab opens it, touching it again closes it.
// Nothing inside is changed: the groups themselves are moved, so every id and listener stays.
const el = (tag, cls, txt) => { const e = document.createElement(tag); e.className = cls; if (txt) e.textContent = txt; return e; };
export function initDock({ S, save, $ }) {
  if (!S.dock || typeof S.dock !== 'object') S.dock = {}; const docks = {}, last = {}; // tab -> { box, row, body, mods }
  const flat = m => m.querySelectorAll('.mp > details:is(.flat,.pick)');
  function show(t, k) {
    const d = docks[t]; if (!d) return; if (!d.mods.some(m => m.dataset.m === k)) k = ''; S.dock[t] = k; save(); let c = '';
    for (const m of d.mods) { const on = m.dataset.m === k; m.classList.toggle('open', on); if (on) c = m.dataset.c; for (const x of flat(m)) if (x.open !== on) x.open = on; }
    for (const b of d.row.children) b.setAttribute('aria-expanded', b.dataset.dr === k);
    if (k) last[t] = k; d.btn.textContent = k ? '\ue005' : '\ue024'; d.btn.setAttribute('aria-expanded', !!k); d.btn.setAttribute('aria-label', k ? 'Kapat' : 'Ayarlar: ' + d.mods.map(m => m.dataset.n).join(', '));
    d.body.hidden = !k; d.body.className = 'dbody ' + c; if (k) d.body.scrollTop = 0;
  }
  // mods: the groups of the tab in their order. Called again after the order was changed
  function fill(t, mods) {
    if (!mods.length) { if (docks[t]) { docks[t].mods = []; docks[t].box.hidden = true; } return; } const d = docks[t] ??= { box: el('div', 'dock'), row: el('div', 'dtabs'), body: el('div', 'dbody') };
    if (!d.row.isConnected) { d.row.setAttribute('role', 'group'); d.row.setAttribute('aria-label', 'Sekmeler'); d.btn = el('button', 'dockb'); d.btn.onclick = () => show(t, S.dock[t] ? '' : d.mods.some(m => m.dataset.m === last[t]) ? last[t] : d.mods[0].dataset.m); d.box.append(d.row, d.body, d.btn); $('t-' + t).append(d.box); }
    d.mods = mods; const tabs = new Map([...d.row.children].map(b => [b.dataset.dr, b])); for (const [k, b] of tabs) if (!mods.some(m => m.dataset.m === k)) b.remove();
    for (const m of mods) {
      const k = m.dataset.m; let b = tabs.get(k);
      if (!b) { b = el('button', 'dtab ' + m.dataset.c); b.dataset.dr = k; b.append(el('span', '', m.dataset.n)); b.onclick = () => { show(t, S.dock[t] === k ? '' : k); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
        // the app opens and closes some boxes itself (a song was chosen, no song yet): the drawer follows
        for (const x of flat(m)) x.addEventListener('toggle', () => { if (x.open !== (S.dock[t] === k)) show(t, x.open ? k : ''); }); }
      d.row.append(b); d.body.append(m);
    }
    d.box.hidden = false; $('t-' + t).append(d.box); show(t, S.dock[t] || '');
  }
  const off = t => { if (docks[t]) docks[t].box.hidden = true; }; // while the order is changed the groups lie in the page
  // something inside a drawer has to be seen (the guide, a touched chord): open it
  addEventListener('elpedali-dock', e => { const { el: x, tab, key } = e.detail; if (tab) { if (S.dock[tab] !== key) show(tab, key); return; } const m = x?.closest?.('.mod[data-c]'), t = m && Object.keys(docks).find(q => docks[q].mods.includes(m)); if (t) show(t, m.dataset.m); });
  stageTabs($);
  // ⋯ beside the record button
  const more = $('btnMore'), menu = $('moreMenu'), set = v => { menu.classList.toggle('open', v); more.setAttribute('aria-expanded', v); };
  more.onclick = () => set(!menu.classList.contains('open')); document.addEventListener('click', e => { if (!more.contains(e.target)) set(false); });
  return { fill, off, show };
}
// The same tabs on the stage. Akor, Arpej and Solo open the strips that were always there; Ton and Tarz have their own drawer over them
function stageTabs($) {
  const own = { stTonB: 'stTonP', stModB: 'stModP' }, strip = { stChordBtn: 'stFlow', stArpT: 'stArp', slBtn: 'stSolo' }, st = $('liveStage'); let cur = '';
  const sync = () => { for (const [b, p] of Object.entries(own)) { $(p).hidden = b !== cur; $(b).setAttribute('aria-expanded', b === cur); $(b).dataset.up = b === cur ? 1 : ''; } st.classList.toggle('pane', !!cur); for (const [b, p] of Object.entries(strip)) $(b).dataset.up = !cur && !$(p).hidden ? 1 : ''; };
  const pane = b => { cur = b; sync(); };
  $('stTabs').addEventListener('click', e => {
    const b = e.target.closest('.dtab'); if (!b) return; if (own[b.id]) return pane(cur === b.id ? '' : b.id);
    if (cur) { const up = strip[b.id] && !$(strip[b.id]).hidden; pane(''); if (up) e.stopPropagation(); } // the strip under the drawer comes back, it is not switched off
  }, true);
  const o = new MutationObserver(sync), f = { attributes: true, attributeFilter: ['hidden'] }; for (const p of Object.values(strip)) o.observe($(p), f);
  new MutationObserver(() => { if (st.hidden && cur) pane(''); }).observe(st, f); sync();
}
