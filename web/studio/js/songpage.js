// Akorlar ekranı: akor sayfası (yapıştır / içe aktar), transpoze, kapo, tempoya bağlı otomatik kaydırma,
// Solo + davul kurulumu. Şarkılar yalnızca bu tarayıcıda (localStorage) saklanır.
import { parseChart, detectKey, transposeSym, preferFlats, isMinor, layoutChords, uniqueSeq, pcOf, splitChord, isChord } from './chart.js';
import { parseChord, SOUND_NAMES } from './solo.js';
import { bank, initBankUI } from './bank.js';
import { cleanArps } from './arp.js';
import { STRINGS, STRINGS_NAME, loadStrings } from './yayli.js';
import { Comp } from './comp.js';
import { shapes, diagram, tabText, tabShort, fretNotes, cleanShapes, parseSym, strum } from './chorddiag.js';
import { PATTERNS } from './drums.js';
import { sets, songRow, sortTools, sortable, fold } from './setlists.js';
import { ORIGINALS } from './originals.js';
import { karaData } from './karaoke.js';
import { songSheets } from './songfiles.js';
import { AP, apSearchUrl, fetchHtml, extractSheet, splitTitle, siteName, isSearch, searchHits } from './sheetweb.js';
import { initStageSolo } from './stagesolo.js';
import { jazzChord, nearShapes } from './jazz.js';
import { triadChord, triadKinds, triadShapes, triadNear } from './triads.js';

const LIB = 'elpedali-songs';
const ARTIST = new Map(ORIGINALS.map(([t, a]) => [fold(t), a])), artistOf = s => s.artist || ARTIST.get(fold(s.title)) || '';
const TRI = { r1: 'Lezzetli triadlar, tiz teller', r2: 'Lezzetli triadlar, orta teller', p1: 'Sade triadlar, tiz teller', p2: 'Sade triadlar, orta teller' };
const cleanOwn = o => Object.fromEntries(Object.entries(typeof o === 'object' ? o : {}).filter(([n, x]) => /^\d+$/.test(n) && isChord(x?.s || '')).map(([n, x]) => [n, { s: x.s, ...(isChord(x.v || '') ? { v: x.v } : {}), ...(isChord(x.jv || '') ? { jv: x.jv } : {}), ...(x.shp ? { shp: cleanShapes(x.shp) } : {}), ...(x.jshp ? { jshp: cleanShapes(x.jshp) } : {}), ...(isChord(x.tv || '') ? { tv: x.tv } : {}), ...(x.tshp ? { tshp: cleanShapes(x.tshp) } : {}) }]));
// a song file can come from anyone, so every field is brought to the form it must have before it is kept or shown
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; }, plain = o => o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o) : [], word = (v, d) => typeof v === 'string' && /^[\w-]{1,30}$/.test(v) ? v : d, chordy = v => typeof v === 'string' && isChord(v);
function mend(s) {
  s.title = String(s.title ?? '').slice(0, 200) || 'Adsız'; s.artist = String(s.artist ?? '').slice(0, 200); s.text = typeof s.text === 'string' ? s.text.slice(0, 200000) : '';
  if (!chordy(s.key)) s.key = detectKey(parseChart(s.text).seq) || 'C'; s.shift = Math.round(num(s.shift, -11, 11, 0)); s.capo = Math.round(num(s.capo, 0, 11, 0)); s.bpm = num(s.bpm, 20, 400, 100); s.flats = ['#', 'b'].includes(s.flats) ? s.flats : 'auto'; s.pattern = word(s.pattern, 'rock');
  if (s.vars) s.vars = Object.fromEntries(plain(s.vars).filter(([k, v]) => chordy(k) && Array.isArray(v)).map(([k, v]) => [k, v.filter(chordy)])); if (s.sub) s.sub = Object.fromEntries(plain(s.sub).filter(([k, v]) => chordy(k) && chordy(v)));
  if (s.solo) { const o = s.solo; if (typeof o.t === 'string' && o.t) s.solo = { t: o.t.slice(0, 50000), r: Number.isInteger(o.r) && o.r >= 0 ? o.r : null, k: chordy(o.k) ? o.k : s.key }; else delete s.solo; }
  if (s.from && !/^\/akor\/[a-z0-9-]+\/[a-z0-9-]+$/.test(s.from)) delete s.from;
  return s;
}
const fix = s => { if (s?.artist === 'Ferdi Tayfur' && fold(s.title) === 'bana sor') s.artist = 'Erol Evgin'; return s; }; // wrong name in an earlier song file
// auto: made by the app from the user's recording; its text is kept in songSheets, not in localStorage, until the user edits it
const loadLib = () => { try { return JSON.parse(localStorage.getItem(LIB) || '[]').filter(s => s && typeof s === 'object').map(s => { if (s.auto) s.text = chordy(s.key) ? s.key : 'C'; return fix(mend(s)); }); } catch { return []; } };

export function initSongPage({ S, save, eng, $, esc, toast, solo, arpUi, onOpen }) {
  S.chart = { auto: true, count: 4, id: '', size: 18, bpl: 2, drums: true, solo: true, comp: true, csound: 'strings', cstyle: 'pad', clevel: 0.7, cbass: true, cfx: false, notes: 'chord', play: 'sustain', snap: '1', rhy: 'D-DU-UDU', stSz: 34, ...S.chart };
  let ready = false, lib = loadLib(), song = null, parsed = null, rowEls = [], rowPos = 0, playing = false, lastT = 0, curRow = -1, curChord = -1, cells = [], comp = null, manualMute = false, stageOn = false, pinSym = null, cdKey = '', flat = [], flatIdx = new Map(), playPos0 = 0, playT0 = 0, countTimer = null, manualSym = null, userScrollT = -1e9, scrub = null, selSym = null, editing = false, edSel = null, undoStack = [];
  addEventListener('elpedali-lists', () => { renderLib(); if (!$('stList').hidden) stListFill(); });
  // a list was chosen: open its first song, unless something is playing or the open song is in the list
  addEventListener('elpedali-list-picked', () => { const l = sets.apply(lib, s => fold(s.title)); if (S.tab === 'chart' && !stageOn && !playing && !editing && l.length && !l.includes(song)) open(l[0].id); });
  const persist = () => { near = null; try { localStorage.setItem(LIB, JSON.stringify(lib.map(s => s.auto ? { ...s, text: undefined } : s))); } catch { toast('Kaydedilemedi'); } const n = lib.map(s => s.title).join('|'); if (n !== libSig) { libSig = n; dispatchEvent(new Event('elpedali-lib')); } };
  let libSig = lib.map(s => s.title).join('|');
  const flatsOn = () => song.flats === 'b' ? true : song.flats === '#' ? false : preferFlats(transposeSym(song.key, song.shift));
  const triOn = () => stageOn && TRI[song?.tri] ? song.tri : '', modeOn = () => triOn() || jazzOn();   // the "Triad" menu: which triads, on which strings
  const kindF = () => triOn() ? 'tv' : jazzOn() ? 'jv' : 'v', shapesOf = name => triOn() ? triadShapes(name, song.tri) : shapes(name);
  const jazzOn = () => stageOn && !!song?.jazz && !triOn();                                  // the "Caz" button of the stage screen; the song itself is not changed
  // every chord written in the song has a name of its own, its symbol and its number ("D7§12"), so each one can have its own kind and shape: song.own[12] = { s: 'D7', v: kind, jv: kind while "Caz" is on, shp: { shown name: frets } }.
  // A symbol without a number (the chord buttons of the Şarkı tab) stands for all chords of that name
  const bare = t => t?.split('§')[0], numAt = t => +t.split('§')[1], chordsFlat = () => parsed.rows.flatMap(r => r.chords);
  const ownOf = t => { const i = t ? t.indexOf('§') : -1, o = i > 0 ? song.own?.[t.slice(i + 1)] : null; return o && o.s === t.slice(0, i) ? o : null; };
  const eff = t => { const o = ownOf(t), s = bare(t), j = jazzOn(), T = triOn(), v = (j && o?.jv) || o?.v || song.sub?.[s]; if (T) return o?.tv || triadChord(v || s, song.key, T); return v || (j ? jazzChord(s, song.key) : s); };   // chord actually played; "Caz" leaves a kind chosen by hand alone
  const shown = sym => transposeSym(eff(sym), song.shift - song.capo, flatsOn());   // chord shape to fret
  const sounding = sym => transposeSym(eff(sym), song.shift, flatsOn());            // what is actually heard
  const soloName = sym => { const s = sounding(sym); if (parseChord(s)) return s; const c = splitChord(s); return c ? c.root + (isMinor(s) ? 'm' : '') : s; };

  // the shape chosen with ◀ ▶ for a chord name, kept with the song: the chord button, the accompaniment and every diagram use it
  const shKey = sym => transposeSym(shown(sym), 0), shapeOf = sym => { if (!song) return null; const k = shKey(sym); return shpOf(ownOf(sym), k) || shpOf(song, k) || (modeOn() ? nearOf(sym, k) : null); };
  const shpKey = () => triOn() ? 'tshp' : jazzOn() ? 'jshp' : 'shp', shpOf = (o, k) => triOn() ? o?.tshp?.[k] || null : (jazzOn() && o?.jshp?.[k]) || o?.shp?.[k] || null; // a shape chosen while "Caz" is on is kept apart
  // "Caz": shapes near each other. They follow the chords of the song, not what was changed at a single chord, so changing one chord never moves the others; a kind chosen for one chord gets the shape nearest to its neighbours
  let near = null, nearOwn = null; const nearHow = () => triOn() ? triadNear(song.tri) : null;
  function nearOf(sym, k) {
    if (!near) { nearOwn = new Map(); near = nearShapes(flat.map(t => { const n = shKey(bare(t)); return { name: n, fix: shpOf(song, n) }; }), nearHow()); }
    const m = near.get(k); if (m || !sym.includes('§')) return m || null; if (nearOwn.has(sym + k)) return nearOwn.get(sym + k); nearOwn.set(sym + k, null);
    const i = numAt(sym), at = j => { const t = flat[j], n = t && shKey(bare(t)), f = n && (shpOf(song, n) || near.get(n)); return f ? [{ name: n, fix: f }] : []; }, f = nearShapes([...at(i - 1), { name: k }, ...at(i + 1)], nearHow()).get(k) || null; nearOwn.set(sym + k, f); return f;
  }
  const shapeIdx = sym => { const f = shapeOf(sym)?.join(); return f ? Math.max(0, shapesOf(shown(sym)).findIndex(x => x.frets.join() === f)) : 0; };
  const chordOf = sym => { const c = parseChord(soloName(sym)), f = shapeOf(sym); return c && f ? { ...c, notes: fretNotes(f, song.capo) } : c; };
  function stepShape(sym, d, hear) {
    const list = sym ? shapesOf(shown(sym)) : []; if (!list.length) return; const k = shKey(sym), f = list[(shapeIdx(sym) + d + list.length) % list.length].frets;
    if (stageOn || ownOf(sym)) setOwn(sym, { [shpKey()]: { ...ownOf(sym)?.[shpKey()], [k]: f } }); else { song.shp = { ...song.shp, [k]: f }; persist(); } stripTabs(); flowKey = '';
    solo?.ring(soloName(sym), hear && !playing); paintStrip(); // a ringing button changes at once
  }
  // what one chord of the song has for itself; the others keep theirs
  let ownStep = '';
  function setOwn(sym, patch, quiet) {
    const n = numAt(sym), o = { ...ownOf(sym), ...patch, s: bare(sym) }; for (const k of ['v', 'jv', 'tv', 'shp', 'jshp', 'tshp']) if (!o[k] || (/shp/.test(k) && !Object.keys(o[k]).length)) delete o[k];
    if (!quiet) { if (ownStep !== sym) undoPush(); ownStep = sym; undoHide(); } // stepping through shapes is one step to undo
    song.own = { ...song.own, [n]: o }; if (Object.keys(o).length < 2) delete song.own[n]; if (!Object.keys(song.own).length) delete song.own; ownLoad(); if (!quiet) { mine(); persist(); }
  }
  // the choice travels with the chord object when the sheet is edited; song.own is written anew from the chords in their new order
  const ownLoad = () => chordsFlat().forEach((c, n) => { const o = song.own?.[n]; c.own = o?.s === c.sym ? o : null; });
  const ownSave = () => { const e = chordsFlat().map((c, n) => [n, c.own?.s === c.sym ? c.own : null]).filter(x => x[1]); if (e.length) song.own = Object.fromEntries(e); else delete song.own; };
  function undoPush(more) { undoStack.push({ t: song.text, o: song.own, ...more }); if (undoStack.length > 40) undoStack.shift(); }
  // the chords that are open or ringing keep their card when their number changes; to(n) = the new number, or a negative one
  const reTok = to => { const f = t => { if (!t?.includes('§')) return t; const n = to(numAt(t)); return n >= 0 ? bare(t) + '§' + n : null; }; pinSym = f(pinSym); manualSym = f(manualSym) ?? null; tcPin = f(tcPin); if (stageOn && !pinSym) $('stChordPanel').hidden = true; };
  const tabOf = sym => { const f = shapeOf(sym); return f ? tabShort(f) : ''; };
  function stripTabs() { $('chStrip').querySelectorAll('button').forEach(b => { b.querySelector('em').textContent = tabOf(b.dataset.sym); }); if (stageOn) { $('chBody').querySelectorAll('.bt').forEach(t => { t.textContent = tabOf(t.parentNode.dataset.sym); }); fitTabs(); } }
  // stage: the shape under a chord name goes on two lines (x35 553) or gets smaller when the next chord is close, and is left out when it could not be read any more; the lyric moves down when the button needs the room
  function fitTabs() {
    for (const gl of $('chBody').querySelectorAll('.gl')) {
      const bs = [...gl.querySelectorAll('b')], ts = bs.map(b => b.querySelector('.bt')); gl.style.removeProperty('--dy'); ts.forEach((t, i) => { t.style.fontSize = bs[i].style.paddingInline = ''; t.hidden = true; }); if (!ts.some(t => t.textContent)) continue;
      const room = bs.map((b, i) => Math.max(b.clientWidth, (i + 1 < bs.length ? bs[i + 1].offsetLeft - 3 : gl.clientWidth - 2) - b.offsetLeft - (b.offsetWidth - b.clientWidth)));
      ts.forEach((t, i) => { if (!t.textContent) return; t.hidden = false; const cs = getComputedStyle(bs[i]), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), w = t.offsetWidth; if (w + pad <= room[i]) return;
        const full = parseFloat(getComputedStyle(t).fontSize), fit = () => full * Math.min(1, (room[i] - 2) / t.offsetWidth); let fs = fit();
        if (fs < 12) { const x = t.textContent, d = x.includes('-') ? '-' : '', q = x.split(d); t.textContent = q.slice(0, 3).join(d) + '\n' + q.slice(3).join(d); fs = fit(); }
        if (fs < 7.5) t.hidden = true; else { bs[i].style.paddingInline = '1px'; t.style.fontSize = fs + 'px'; } });
      const ly = gl.querySelector('span'), low = Math.max(...bs.map(b => b.offsetTop + b.offsetHeight)), dy = ly ? low + 1 - ly.offsetTop : low + 4 - gl.clientHeight; if (dy > 0) gl.style.setProperty('--dy', Math.ceil(dy) + 'px');
    }
  }

  // ---------- link → chord sheet ----------
  // Bookmarklet: runs on the chord page, sends title + chord text to this app through the URL hash.
  const appUrl = () => location.origin + location.pathname;
  const bookmarklet = () => `javascript:(()=>{var p=document.querySelector('pre.chords')||document.querySelector('pre');if(!p){alert('Bu sayfada akor bulunamadı');return}var d={t:document.title,k:p.dataset.key||'',x:p.innerText,u:location.origin};window.open(${JSON.stringify(appUrl())}+'#song='+encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(d))))))})()`;
  function importHash() {
    const m = /^#song=(.+)$/.exec(location.hash); if (!m) return null;
    history.replaceState(null, '', location.pathname + location.search);
    try { const d = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1]))))), t = splitTitle(d.t || ''); return addSong(t.title, t.artist, d.x, d.k, siteName(d.u || '')); } catch { toast('Yer imi verisi okunamadı'); return null; }
  }
  // the relays are often busy: say that it still works, it can take over a minute
  const tryText = (t, n) => n > 3 ? `${t}… Ara servis yoğun, yeniden deneniyor (${n}. deneme, en çok 75 saniye).` : t + '…';
  async function addFromUrl() {
    const url = $('chUrl').value.trim(), msg = $('chFetchMsg'); if (!/^https?:\/\//i.test(url)) { msg.textContent = 'Geçerli bir link yapıştır (https://…).'; return; }
    $('chFetch').disabled = true;
    try {
      const html = await fetchHtml(url, n => { msg.textContent = tryText('Sayfa çekiliyor', n); });
      const x = extractSheet(html); if (!x) throw new Error('akor metni bulunamadı');
      const s = addSong(x.title, x.artist, x.text, x.key, siteName(url)); if (!s) throw new Error('akor bulunamadı');
      $('chUrl').value = ''; msg.textContent = `Eklendi: ${s.title} — ton ${s.key}`; $('chAddBox').open = false; open(s.id); toast('Şarkı eklendi: ' + s.title);
    } catch (e) { msg.textContent = `Çekilemedi (${e.message}). Biraz sonra yeniden dene ya da sayfadaki akorlu metni kopyala, aşağıdan “Kopyaladığımı yapıştır”a bas.`; $('chManual').open = true; }
    $('chFetch').disabled = false;
  }
  $('chPaste').onclick = async () => { try { const t = await navigator.clipboard.readText(); if (!t.trim()) { toast('Kopyalanmış metin yok'); return; } $('chText').value = t; } catch { $('chText').focus(); toast('Kutuya uzun bas, Yapıştır de'); } };
  $('chFetch').onclick = addFromUrl; $('chUrl').onkeydown = e => { if (e.key === 'Enter') addFromUrl(); };

  // AkorPro: the user searches, picks one song, and only that page is fetched. It becomes a song of its own; the sheets already here are not touched
  let apHits = [], apBusy = false; const apHave = h => lib.find(s => s.from === h.path);
  const apFill = () => { if (!apBusy) $('apQ').value = $('chSearch').value.trim() || (song?.title || '').replace(/\s*\(.*?\)\s*/g, ' ').trim(); };
  const apSay = (t, url) => { $('apMsg').innerHTML = esc(t) + (url ? ` <a href="${esc(url)}" target="_blank" rel="noopener">AkorPro’da aç \ue016</a>` : ''); };
  const apRows = () => { $('apList').innerHTML = apHits.map((h, i) => songRow(esc, { k: fold(h.title + ' AkorPro'), title: h.title, artist: h.artist, attr: `data-ap="${i}"`, tools: `<span class="apget">${apHave(h) ? '\ue006 Aç' : '\ue00a Al'}</span>` })).join(''); };
  const apWork = on => { apBusy = on; $('apGo').disabled = on; $('apList').classList.toggle('busy', on); };
  const apTry = t => n => apSay(tryText(t, n));
  async function apSearch() {
    const q = $('apQ').value.trim(); if (apBusy) return; if (q.length < 2) { apSay('Şarkının adını yaz.'); return; }
    apWork(true); apHits = []; apRows();
    try {
      apHits = searchHits(await fetchHtml(apSearchUrl(q), apTry('Aranıyor'), isSearch, 'arama sayfası okunamadı'), q);
      if (apHits.length) apSay(`${apHits.length} şarkı bulundu. İstediğine dokun.`); else apSay(`“${q}” AkorPro’da bulunamadı. Yalnız şarkının ya da sanatçının adıyla dene.`);
    } catch (e) { apSay(`Arama yapılamadı (${e.message}).`, apSearchUrl(q)); }
    apWork(false); apRows();
  }
  async function apGet(h) {
    if (apBusy) return; const old = apHave(h); if (old) { open(old.id); apDone(); toast('Zaten listende: ' + old.title); return; }
    apWork(true);
    try {
      const x = extractSheet(await fetchHtml(AP + h.path, apTry(`${h.title} alınıyor`))), s = x && addSong(h.title, h.artist || x.artist, x.text, x.key, 'AkorPro'); if (!s) throw new Error('akor bulunamadı');
      s.from = h.path; persist(); apWork(false); open(s.id); apDone(); toast('Şarkı eklendi: ' + s.title);
    } catch (e) { // the page can always be copied by hand: title and artist are filled in already
      apWork(false); apSay(`Alınamadı (${e.message}). Yeniden dokunup dene. Olmazsa sayfayı aç, akorlu metni kopyala, aşağıdan “Kopyaladığımı yapıştır”a bas.`, AP + h.path); $('chManual').open = true; $('chTitle').value = h.title; $('chArtist').value = h.artist;
    }
  }
  function apDone() { apHits = []; apRows(); apSay(AP_HELP); $('chSearch').value = ''; listFill(); $('chAddBox').open = false; listPanel(false); $('chListBox').scrollIntoView({ block: 'nearest' }); }
  const AP_HELP = 'Yalnız sen arayınca çalışır. Alınan şarkı ayrı eklenir, şimdiki akorların değişmez.'; apSay(AP_HELP);
  $('apGo').onclick = apSearch; $('apQ').onkeydown = e => { if (e.key === 'Enter') apSearch(); };
  $('apList').onclick = e => { const b = e.target.closest('.slr')?.querySelector('[data-ap]'); if (b) apGet(apHits[+b.dataset.ap]); };
  $('chAddBox').addEventListener('toggle', () => { if ($('chAddBox').open) apFill(); });

  // ---------- library ----------
  function renderLib() {
$('chNow').innerHTML = song ? esc(song.title) + (artistOf(song) ? ` <span>${esc(artistOf(song))}</span>` : '') : 'Şarkı seçilmedi'; { const o = song ? sets.of(fold(song.title)) : []; $('chNowL').textContent = o.length ? '\ue007 ' + o.join(', ') : ''; } headFill(); listFill();
  }
  // the name of the song over the sheet; touching it opens the list
  function headFill() { $('chHeadT').textContent = song ? song.title : 'Şarkı seç'; $('chHeadM').textContent = song ? [artistOf(song), transposeSym(song.key, song.shift, flatsOn()), song.capo ? 'Kapo ' + song.capo : '', song.bpm + ' BPM'].filter(Boolean).join(' · ') : 'Listeyi açmak için dokun'; }
  // all songs (or the active list) with a star each
  function songRows(q, none, sort = false) {
    q = fold(q); const n = sets.numbered(), items = sets.apply(lib, s => fold(s.title)).map((s, i) => [s, i + 1]); if (!n) items.sort((a, b) => a[0].title.localeCompare(b[0].title, 'tr'));
    $('chNum').textContent = items.length + ' şarkı';
    if (sort) return items.map(([s], i) => songRow(esc, { k: fold(s.title), title: s.title, artist: artistOf(s), cur: s === song, check: true, tools: sortTools(esc, fold(s.title), s.title, !i, i === items.length - 1) })).join('');
    return items.filter(([s]) => !q || fold(s.title + ' ' + artistOf(s)).includes(q)).map(([s, i]) => songRow(esc, { k: fold(s.title), title: (n ? i + '. ' : '') + s.title, artist: artistOf(s), attr: `data-id="${esc(s.id)}"`, cur: s === song })).join('') || sets.emptyHtml(lib.length, q, esc, none);
  }
  let listOld = false;
  function listFill() {
    listOld = stageOn; if (stageOn) return; // behind the stage nobody sees it: filled again when the stage closes
    const top = $('chList').scrollTop; $('chList').innerHTML = songRows($('chSearch').value, 'Şarkı yok. Aşağıdaki "Şarkı ekle" bölümünden ekle ya da dosyadan içe aktar.'); $('chList').scrollTop = top;
  }
  // scrolls only inside the list box, never the page
  function listSee() { if (stageOn) return; const c = $('chList').querySelector('.cur'), b = $('chList'); if (!c) return; const y = c.offsetTop - b.offsetTop; if (y < b.scrollTop || y + c.offsetHeight > b.scrollTop + b.clientHeight) b.scrollTop = y - b.clientHeight / 2 + c.offsetHeight / 2; }
  const listPanel = on => { $('chListBox').open = on; };
  $('chListBox').ontoggle = () => { if ($('chListBox').open) listSee(); };
  $('chSearch').oninput = () => { listFill(); $('chList').scrollTop = 0; if ($('chAddBox').open) apFill(); };
  $('chList').onclick = e => { const b = e.target.closest('button[data-id]'); if (!b) return; $('chSearch').value = ''; if (b.dataset.id !== song?.id) open(b.dataset.id); else listFill(); listPanel(false); $('chListBox').scrollIntoView({ block: 'nearest' }); };
  // opened by hand: the search box and the songs come to the top of the screen
  for (const d of document.querySelectorAll('.pick')) d.firstElementChild.addEventListener('click', () => { if (!d.open) setTimeout(() => d.scrollIntoView({ block: 'start' }), 30); });
  new MutationObserver(() => { if ($('t-chart').classList.contains('sel')) listSee(); }).observe($('t-chart'), { attributes: true, attributeFilter: ['class'] });
  // src: where the sheet comes from. A song of the same name is never overwritten: the new one gets the source after its name
  function addSong(title, artist, text, keyIn, src = '2') {
    if (/<pre[\s>]/i.test(text)) text = extractSheet(text)?.text || '';
    const { seq } = parseChart(text); if (!seq.length) { toast('Akor bulunamadı'); return null; }
    const key = splitChord(keyIn || '') ? keyIn : detectKey(seq), has = t => lib.some(s => fold(s.title) === fold(t)); title ||= 'Adsız';
    let name = title; for (let i = 1; has(name); i++) name = `${title} (${i > 1 ? src === '2' ? i + 1 : src + ' ' + i : src})`;
    const s = { id: 's' + Date.now().toString(36), title: name, artist: artist || '', text, key, shift: 0, capo: 0, flats: 'auto', bpm: 100, pattern: 'rock' };
    lib.push(s); persist(); return s;
  }
  const mine = () => { if (song.auto) { delete song.auto; songSheets.del(song.id).catch(() => {}); } }; // edited by the user: never made anew
  // chord sheets the app made: [{ title, artist, text, key, bpm }]. A song the user wrote or edited is left alone
  async function putAuto(a) {
    await filled; const by = new Map(lib.map(s => [fold(s.title), s])); let again = false;
    for (const [i, x] of a.entries()) { let s = by.get(fold(x.title)); if (s && !s.auto) continue; if (!s) { s = { id: 'a' + Date.now().toString(36) + i.toString(36), title: x.title, artist: x.artist || '', text: '', key: x.key, shift: 0, capo: 0, flats: 'auto', bpm: x.bpm, pattern: 'rock', auto: 1 }; lib.push(s); by.set(fold(x.title), s); } if (s.text === x.text) continue; s.text = x.text; delete s.own; s.key = x.key; await songSheets.put(s.id, x.text); again ||= s === song; }
    persist(); if (again && !playing && !editing) open(song.id); else renderLib(); if (!$('stList').hidden) stListFill();
  }
  function dropAuto(k) { const s = lib.find(x => x.auto && fold(x.title) === k); if (!s) return; songSheets.del(s.id).catch(() => {}); lib = lib.filter(x => x !== s); persist(); if (s === song) { play(false); open(lib[0]?.id); } else renderLib(); }
  function open(id) {
    song = lib.find(s => s.id === id) || lib[0] || null; S.chart.id = song?.id || ''; save(); if (song && ready) onOpen?.(fold(song.title)); renderLib(); listSee();
    $('t-chart').classList.toggle('nosong', !song); if (!song) { $('chListBox').open = $('chAddBox').open = true; return; }
    undoStack.length = 0; edSel = null; $('stUndo').hidden = true; ownStep = ''; pinSym = manualSym = tcPin = null; // undo and the open chord belong to the song they were made in
    parsed = parseChart(song.text); flat = []; ownLoad(); rowPos = 0; curRow = -1; playing = false; syncPlayBtn();
    renderBody(); renderControls(); applyTempo(); sendSolo();
  }

  // ---------- rendering ----------
  const names = () => uniqueSeq([...parsed.seq, ...flat], soloName); // the chords of the song by number; kinds chosen for single chords come last
  const numOf = () => new Map(names().map((n, i) => [n, i + 1]));
  // long chord names (Gmadd9…) shrink to the room before the next chord / the row end; the last one is also kept inside the row
  function fitChords() {
    if (editing) return;
    for (const gl of $('chBody').querySelectorAll('.gl')) {
      const W = gl.clientWidth; if (!W) continue; const bs = [...gl.querySelectorAll('b')];
      bs.forEach((b, i) => {
        const left = b.offsetLeft, right = i + 1 < bs.length ? bs[i + 1].offsetLeft - 3 : W - 2, avail = right - left, w = b.offsetWidth;
        if (w > avail && avail > 8) { const fs = parseFloat(getComputedStyle(b).fontSize) * Math.max(0.6, avail / w); b.style.fontSize = fs + 'px'; }
        if (b.offsetLeft + b.offsetWidth > W) b.style.left = Math.max(0, W - b.offsetWidth - 1) + 'px';
      });
    }
  }
  // the sheet got wider or narrower (phone turned, the chord flow opened beside it): fit the names again
  let sheetW = 0; new ResizeObserver(() => { const w = $('chBody').offsetWidth; if (!w || w === sheetW) return; sheetW = w; if (song && parsed) { clearTimeout(fitChords.t); fitChords.t = setTimeout(() => { renderBody(); highlight(true); }, 80); } }).observe($('chBody'));
  const shownAt = (sym, c) => shown(c?.tok || sym);
  function renderBody() {
    const keepTop = $('chBody').scrollTop, h = []; near = null;
    flat = []; flatIdx = new Map(); parsed.rows.forEach((r, ri) => r.chords.forEach((c, k) => { c.tok = c.sym + '§' + flat.length; flatIdx.set(ri + ':' + k, flat.length); flat.push(c.tok); }));
    const nums = numOf(); cells = parsed.rows.map(r => layoutChords(r.chords, shownAt));
    parsed.rows.forEach((r, i) => {
      if (r.gap || r.section) h.push(`<div class="chsec">${r.section ? esc(r.section) : ''}</div>`);
      const c = cells[i];
      {
        const L = rowLen(i), bpl = S.chart.bpl, pc = x => (x / L * 100).toFixed(3) + '%', st = snapStep();
        const chs = c.map((x, k) => `<b data-r="${i}" data-k="${k}" data-n="${nums.get(soloName(r.chords[k].tok)) || ''}" data-sym="${esc(r.chords[k].tok)}" class="${song.sub?.[r.chords[k].sym] || ownOf(r.chords[k].tok) ? 'var' : ''}${editing && edSel && edSel.r === i && edSel.k === k ? ' edsel' : ''}" style="left:${(fracOf(i, k, L) * 100).toFixed(3)}%">${esc(x.name)}${stageOn ? '<i class="bt" hidden></i>' : ''}</b>`).join('');
        const ws = [...(r.lyric || '').matchAll(/\S+/g)].map(m => `<span style="left:${pc(m.index)}">${esc(m[0])}</span>`).join('');
        let bars = ''; for (let j = 0; j < Math.ceil(bpl); j++) { const b0 = i * bpl + j; if (Number.isInteger(b0)) bars += `<em style="left:${(j / bpl * 100).toFixed(3)}%">${b0 + 1}</em>`; }
        h.push(`<div class="chrow g" data-r="${i}"><div class="gl" data-r="${i}" data-l="${L}" style="--beats:${bpl * 4};--bars:${bpl};--snapn:${st ? bpl * 4 / st : 0};font-size:min(${fontPx()}px,${(100 / (L * 0.62)).toFixed(3)}cqw)">${bars}${chs}${ws}</div></div>`);
        return;
      }
    });
    $('chBody').innerHTML = h.join('') || '<p class="small">Boş</p>'; $('chBody').style.fontSize = fontPx() + 'px'; $('chBody').classList.toggle('editing', editing);
    { const cur = document.createElement('i'); cur.id = 'chCur'; $('chBody').appendChild(cur); }
    rowEls = [...$('chBody').querySelectorAll('.chrow')];
    const u = uniqueSeq([...parsed.seq, ...flat], sounding);
    if (!selSym || !parsed.seq.includes(selSym)) selSym = parsed.seq[0];
    $('chStrip').innerHTML = uniqueSeq(parsed.seq).map(o => `<button data-sym="${esc(o)}" class="${o === selSym ? 'cur' : ''}${song.sub?.[o] ? ' var' : ''}"><small>${nums.get(soloName(o)) || ''}</small>${esc(shown(o))}<em></em></button>`).join('');
    fitChords(); stripTabs(); pinMark(); renderVar();
    $('chInfo').textContent = `${parsed.rows.length} satır · akorlar: ${u.join(' ')}`;
    curRow = -1; $('chBody').scrollTop = keepTop;
  }
  function renderControls() {
    headFill(); tcUpdate(true);
    const sk = transposeSym(song.key, song.shift, flatsOn());
    $('chOrig').textContent = `Orijinal ton: ${song.key}`;
    const minor = isMinor(song.key), fl = flatsOn();
    $('chKeySel').innerHTML = Array.from({ length: 12 }, (_, i) => { const n = transposeSym(song.key, i, fl); return `<option value="${i}">${esc(n)}${i === 0 ? ' (orj.)' : ''}</option>`; }).join('');
    $('chKeySel').value = ((song.shift % 12) + 12) % 12; $('chCapo').value = song.capo; $('chFlat').value = song.flats;
    $('chBpm').value = song.bpm; $('chPat').value = song.pattern; $('chBars').value = S.chart.bpl; $('chBarsV').textContent = S.chart.bpl; $('chSize').value = S.chart.size;
    $('chDr').checked = S.chart.drums; $('chSolo').checked = S.chart.solo;
    $('chShape').textContent = song.capo ? `Kapo ${song.capo}: ekranda ${transposeSym(song.key, song.shift - song.capo, fl)} şekilleri, ses ${sk}` : '';
    void minor;
  }
  const rerender = () => { renderBody(); renderControls(); sendSolo(); highlight(true); };
  function setShift(n) { song.shift = ((n % 12) + 12) % 12; if (song.shift > 6) song.shift -= 12; persist(); rerender(); }

  // ---------- Solo + drums setup ----------
  function sendSolo() {
    if (!song || !S.chart.solo || !solo) return;
    const prog = names(), key = transposeSym(song.key, song.shift, flatsOn()), pc = pcOf(splitChord(key).root);
    solo.setup(prog.join(' '), isMinor(key) ? 'minpenta' : 'majpenta', String(pc));
  }
  function applyTempo() {
    if (!song) return; $('bpm').value = $('bpmNum').value = song.bpm; $('bpm').dispatchEvent(new Event('input'));
    const pt = song.pattern;
    if (PATTERNS[pt]) { if (eng.drums) eng.drums.pattern = pt; S.pattern = pt; document.querySelectorAll('#patterns button').forEach(b => b.classList.toggle('sel', b.dataset.pt === pt)); }
  }

  // ---------- chord position (shared by highlight and the accompaniment) ----------
  const fontPx = () => stageOn ? S.chart.stSz : S.chart.size;
  // ---------- grid snap (quantize) ----------
  const snapStep = () => +S.chart.snap || 0;                       // beats; 0 = free
  const rowBeats = () => 4 * S.chart.bpl;
  const stepIdx = f => { const st = snapStep(), B = rowBeats(); return Math.max(0, Math.min(Math.ceil(B / st) - 1, Math.round(f * B / st))); };
  const qf = f => { const st = snapStep(); return st ? stepIdx(f) * st / rowBeats() : f; };
  const rowLen = r => {
    const cs = cells[r] || [], st = snapStep(), has = !!(parsed.rows[r].lyric || '').trim();
    return Math.max(1, parsed.rows[r].w || 0, ...(st ? parsed.rows[r].chords.map(c => c.col + c.sym.length) : cs.map(c => c.col + c.len)), (parsed.rows[r].lyric || '').length, has ? 0 : Math.max(32, st ? Math.ceil(2 * rowBeats() / st) : 0));
  };
  // start of chord j in row r as a fraction of the row (quantized when snap is on)
  const fracOf = (r, j, L) => { const c = (cells[r] || [])[j]; if (!c) return 0; return qf((snapStep() ? parsed.rows[r].chords[j].col : c.col) / (L || rowLen(r))); };
  function locate(pos, slack = snapStep() ? 0.002 : 0.02) { // slack: how early a chord counts as reached, in rows
    const n = rowEls.length, i = Math.max(0, Math.min(n - 1, Math.floor(pos))), f = Math.min(1, pos - i);
    for (let r = i; r >= 0; r--) {
      const cs = cells[r] || []; if (!cs.length) continue;
      if (r === i) { const L = rowLen(r); let k = -1; cs.forEach((c, j) => { if (fracOf(r, j, L) <= f + slack) k = j; }); if (k >= 0) return { row: r, k, sym: parsed.rows[r].chords[k].tok }; }
      else return { row: r, k: cs.length - 1, sym: parsed.rows[r].chords.at(-1).tok };
    }
    return { row: i, k: -1, sym: flat[0] };
  }
  // ---------- chord variants ----------
  const SUG = { min: ['m7', 'madd9', 'm9', 'm6', 'm11'], maj: ['maj7', '7', 'add9', 'sus2', 'sus4', '6', '9'], dom: ['9', '13', '7sus4', '7#9'] };
  function variantList(sym) {
    const c = splitChord(sym); if (!c) return [sym];
    const q = /^(m(?!aj)|min|-)/.test(c.rest) ? 'min' : /^(7|9|11|13)/.test(c.rest) ? 'dom' : 'maj';
    const sug = SUG[q].map(x => c.root + x + (c.bass ? '/' + c.bass : ''));
    return [...new Set([sym, ...sug, ...(song.vars?.[sym] || [])])];
  }
  function renderVar() {
    if (!song || !selSym) { $('chVar').innerHTML = ''; return; }
    const list = variantList(selSym), cur = eff(selSym), custom = new Set(song.vars?.[selSym] || []), nm = v => transposeSym(v, song.shift - song.capo, flatsOn());
    $('chVar').innerHTML = `<span class="small">Varyant — <b>${esc(nm(selSym))}</b> akoru:</span> ` + list.map(v => `<span class="vchip ${v === cur ? 'sel' : ''}" data-v="${esc(v)}">${esc(nm(v))}${custom.has(v) ? '<i data-del="1" aria-label="Varyantı sil">×</i>' : ''}</span>`).join('') +
      `<input type="text" id="chVarIn" placeholder="kendi varyantın (örn. ${esc(nm(selSym))}7)" aria-label="Özel varyant"><button id="chVarAdd">\ue00a Ekle</button>`;
  }
  function setVariant(sym, v, preview = true) {
    const was = soloName(sym); song.sub = song.sub || {}; if (v === sym) delete song.sub[sym]; else song.sub[sym] = v; persist(); renderBody(); renderControls(); sendSolo(); highlight(true);
    if (preview) { solo?.ring(soloName(sym), !playing, was); paintStrip(); }
  }
  $('chVar').onclick = e => {
    const chip = e.target.closest('.vchip'); if (chip) {
      const v = chip.dataset.v; if (e.target.dataset.del) { song.vars[selSym] = (song.vars[selSym] || []).filter(x => x !== v); if (song.sub?.[selSym] === v) delete song.sub[selSym]; persist(); renderBody(); sendSolo(); return; }
      return setVariant(selSym, v);
    }
    if (e.target.id === 'chVarAdd') {
      const t = $('chVarIn').value.trim(); if (!isChord(t)) return toast('Akor anlaşılamadı (örn. Em7, Gsus4, D/F#)');
      const orig = transposeSym(t, -(song.shift - song.capo)); song.vars = song.vars || {}; (song.vars[selSym] = song.vars[selSym] || []).push(orig);
      if (!parseChord(transposeSym(orig, song.shift))) toast('Bu varyant solo sesinde basit akor olarak çalınır'); setVariant(selSym, orig);
    }
  };
  // ---------- accompaniment ----------
  function ensureComp() {
    if (comp || !eng.ac) return comp; comp = new Comp(eng.ac, eng.master); wireComp(); return comp;
  }
  // chord buttons (and anything the solo pad rings for the song page) use the accompaniment sound chosen in "Ses"
  const chordVoice = chord => {
    const c = ensureComp(); if (!c || !eng.ac) return null; const sym = parsed && [pinSym, manualSym, selSym, ...parsed.seq, ...flat].find(s => s && parsed.seq.includes(bare(s)) && soloName(s) === chord.name), t = eng.ac.currentTime + 0.01, v = c.vc((sym && chordOf(sym)) || chord), hs = [], g = v.g ?? 1;
    if (v.own === false && chord.bass == null) v.bass = null; // a shape without the root in the bass is heard as it is
    if (v.bass != null) hs.push(c.note(v.bass, t, null, 0.9, 0.5)); v.up.forEach((m, i) => hs.push(c.note(m, t + i * 0.014, null, 0.8, g))); return hs;
  };
  solo?.setChordVoice?.(chordVoice);
  function wireComp() {
    if (!comp) return; comp.cfg = { sound: S.chart.csound, style: S.chart.cstyle, bass: S.chart.cbass, pat: S.chart.rhy, get jazz() { return jazzOn(); } }; comp.out.gain.value = S.chart.clevel;
    comp.out.disconnect(); comp.out.connect(S.chart.cfx ? eng.chainIn : eng.master);
    comp.getBpm = () => song.bpm;
    comp.getChord = ahead => { if (!S.chart.auto && manualMute) return null; const chord = chordOf(symAt(eng.ac.currentTime + ahead)); return chord ? { key: chord.name + (chord.notes ? ':' + chord.notes : ''), chord } : null; };
  }

  // ---------- transport / follow ----------
  const rate = () => song.bpm / 60 / (4 * S.chart.bpl); // rows per second
  // the chord written at a moment of the playing song (with the hand-changed accompaniment: the one that was touched)
  const symAt = (t, slack) => S.chart.auto ? locate(Math.min(rowEls.length - 0.001, playing ? playPos0 + Math.max(0, t - playT0) * rate() : rowPos), slack).sym : (manualSym || selSym || parsed.seq[0]), manualOn = () => comp?.running || (stageOn && !!song?.arp);
  const rebase = (t0) => { playPos0 = rowPos; playT0 = t0 ?? (eng.ac ? eng.ac.currentTime : 0); lastT = performance.now(); };
  const seek = pos => { rowPos = Math.max(0, Math.min(rowEls.length - 0.001, pos)); rebase(playT0 > (eng.ac?.currentTime ?? 0) ? playT0 : undefined); highlight(true); };
  let countEnd = 0;
  function syncPlayBtn() { $('chPlay').textContent = playing ? '\ue004 Dur' : '\ue001 Başlat'; $('chPlay').classList.toggle('on', playing); }
  function play(on) {
    if (!song) return; if (on && rowPos > rowEls.length - 0.05) rowPos = 0; const was = playing; playing = on; lastT = performance.now(); syncPlayBtn(); $('chFollow').hidden = true;
    clearInterval(countTimer); countTimer = null;
    const ac = eng.ac, run = ac && !ac.suspended;
    if (!on) { if (S.chart.drums && eng.drums?.running) $('drPlay').click(); comp?.stop(); return; }
    // count-in: N empty bars of metronome, then drums / accompaniment / the sheet start together
    const beat = 60 / song.bpm, nb = run && !was ? Math.max(0, Math.min(8, S.chart.count | 0)) * 4 : 0, tc = run ? ac.currentTime + 0.1 : 0, t1 = run ? tc + nb * beat : 0;
    if (nb && eng.drums) { let k = 0; const sched = () => { while (k < nb && tc + k * beat < ac.currentTime + 0.25) { eng.drums.click(tc + k * beat, k % 4 === 0 ? 1 : 0.55); k++; } if (k >= nb) { clearInterval(countTimer); countTimer = null; } }; sched(); if (k < nb) countTimer = setInterval(sched, 25); }
    if (S.chart.drums && eng.drums && run && !eng.drums.running) { eng.drums.pattern = S.pattern; eng.drums.volume = S.drVol; eng.drums.start(t1); $('drPlay').textContent = '\ue002 Durdur'; $('drPlay').classList.add('on'); }
    const ts = eng.drums?.running && S.chart.drums ? Math.max(t1, eng.drums.startTime) : t1;
    rebase(ts); userScrollT = -1e9; countEnd = ts; manualMute = false;
    if (S.chart.comp) { const c = ensureComp(); if (c) { wireComp(); c.start(run ? ts : undefined); } } else comp?.stop();
  }
  function highlight(force) {
    if (!song || !rowEls.length) return;
    const i = Math.max(0, Math.min(rowEls.length - 1, Math.floor(rowPos))), f = Math.min(1, rowPos - i);
    if (i !== curRow || force) { rowEls[curRow]?.classList.remove('on'); rowEls[i].classList.add('on'); curRow = i; curChord = -1; }
    const cs = cells[i] || []; const L = rowLen(i), sl = snapStep() ? 0.002 : 0.02;
    let k = -1; cs.forEach((c, j) => { if (fracOf(i, j, L) <= f + sl) k = j; });
    if (k !== curChord) { if (k >= 0) for (const b of $('chBody').querySelectorAll('b.now')) b.classList.remove('now'); /* the last chord of the row before stays lit only until this row's first one */ rowEls[i].querySelectorAll('b').forEach((b, j) => b.classList.toggle('now', j === k)); curChord = k; if (k >= 0 && S.tab === 'chart' && S.chart.auto) solo?.pick(soloName(parsed.rows[i].chords[k].tok)); }
    const box = $('chBody'), el = rowEls[i], nxt = rowEls[i + 1] || el, y = el.offsetTop + (nxt.offsetTop - el.offsetTop) * f, cur = $('chCur'), gl = el.querySelector('.gl');
    if (cur && gl) { cur.style.display = ''; cur.style.transform = `translate(${el.offsetLeft + gl.offsetLeft + f * gl.offsetWidth}px,${el.offsetTop}px)`; cur.style.height = el.offsetHeight + 'px'; } else if (cur) cur.style.display = 'none';
    const following = performance.now() - userScrollT > 6000;
    if (S.tab === 'chart' && ((playing && following) || (force && !editing))) { const tgt = stageOn && box.clientHeight < el.offsetHeight * 1.9 ? el.offsetTop - (S.chart.stFold ? 4 : Math.max(4, Math.min(30, box.clientHeight - el.offsetHeight - 4))) : y - box.clientHeight * 0.3;   /* a low screen: the playing row stays whole */ if (force && !playing) { if (!editing) box.scrollTop = tgt; } else box.scrollTop += (tgt - box.scrollTop) * 0.2; }
    const fo = !(playing && !following); if ($('chFollow').hidden !== fo) $('chFollow').hidden = fo;
  }
  let counting = false;
  function frame(now) {
    if (!song) return;
    if (playing) { if (eng.ac && eng.ac.state === 'running') rowPos = playPos0 + Math.max(0, eng.ac.currentTime - playT0) * rate(); else { rowPos += Math.min(1.5, (now - lastT) / 1000) * rate(); } lastT = now; if (rowPos >= rowEls.length) { rowPos = 0; play(false); highlight(true); toast('Şarkı bitti'); } }
    if (playing && eng.ac && eng.ac.currentTime < countEnd) { const left = Math.ceil((countEnd - eng.ac.currentTime) / (60 / song.bpm)); $('chPlay').textContent = `\ue004 Giriş ${Math.ceil(left / 4)}·${((left - 1) % 4) + 1}`; counting = true; } else if (counting) { counting = false; syncPlayBtn(); }
    if (S.tab === 'chart') { highlight(false); paintStrip(); tcUpdate(false); }
    if (stageOn) { stageFrame(); soloUi.frame(); }
  }
  // ---------- stage screen: full-screen big chords for playing live ----------
  let stHome = null, wake = null;
  function stageFrame() {
    const loc = locate(Math.min(rowEls.length - 0.001, rowPos)), i = flatIdx.get(loc.row + ':' + Math.max(0, loc.k)) ?? 0, cur = flat[i];
    flowFrame(i, cur);
    const pl = $('chPlay').textContent; if ($('stPlay').textContent !== pl) { $('stPlay').textContent = pl; $('stPlay').classList.toggle('on', playing); }
  }
  // "Akor akışı": the playing chord, the one coming next (blue, green on its last beat) and the names of the two after it, moving with the song
  let flowKey = '';
  const flowCard = sym => { const name = shown(sym), sh = shapesOf(name)[shapeIdx(sym)]; return `<b${name.length > 7 ? ' class="xl"' : ''}>${esc(name)}</b>${sh ? diagram(sh, 170, true) : '<small>şekil yok</small>'}`; };
  function flowFrame(i, cur) {
    if (!S.chart.stFlow || !flat.length) return;
    const pos = [], up = []; const look = t => shown(t) + (shapeOf(t) || ''); let last = look(cur);
    cells.forEach((cs, r) => (cs || []).forEach((_, k) => pos.push(r + fracOf(r, k, rowLen(r)))));
    for (let j = i + 1; j < flat.length && up.length < 3; j++) { const n = look(flat[j]); if (n !== last) { up.push(j); last = n; } }
    const key = song.id + '|' + i + '|' + look(cur) + '|' + up.map(j => j + look(flat[j])).join();
    if (key !== flowKey) {
      flowKey = key; $('sfNow').innerHTML = flowCard(cur); $('sfNext').innerHTML = up.length ? flowCard(flat[up[0]]) : '<b>Son</b>';
      $('sfThen').innerHTML = up.slice(1).map(j => shown(flat[j])).map(n => `<b${n.length > 5 ? ' class="xl"' : ''}>${esc(n)}</b>`).join('');
      $('sfNext').classList.remove('in'); void $('sfNext').offsetWidth; $('sfNext').classList.add('in');
    }
    const beats = up.length ? Math.max(0, (pos[up[0]] - rowPos) * 4 * S.chart.bpl) : 0;
    $('stFlow').classList.toggle('soon', playing && up.length > 0 && beats <= 1);
  }
  function flowShow() {
    const on = !!S.chart.stFlow && !soloUi.open && !arpUi.open; $('stFlow').hidden = !on; $('liveStage').classList.toggle('flow', on); $('stChordBtn').classList.toggle('on', on); flowKey = '';
    if (on && stageOn) stageFrame();
  }
  // chord diagram for the stage: the chord you tapped on the sheet
  // tap a diagram = hear that exact shape (including the capo)
  function hearShape(sym) {
    if (!eng.ac) { toast('Ses için önce Başlat'); return; } const sh = shapesOf(shown(sym))[shapeIdx(sym)]; if (sh) strum(eng.ac, eng.master, sh.frets, song?.capo || 0);
  }
  $('cdSvg').onclick = () => hearShape(pinSym || curSymNow());
  $('tcSvg').onclick = () => hearShape(tcSym());
  // fills one diagram card (ids cdXxx on the stage, tcXxx on the Şarkı tab)
  function fillDiag(pre, sym, pinned) {
    const name = shown(sym), p = parseSym(name), list = shapesOf(name), i = shapeIdx(sym), sh = list[i], g = x => $(pre + x);
    g('Name').textContent = name; g('Mode').textContent = pinned ? (pre === 'cd' ? 'yalnız bu akor' : '\ue03f seçili') : 'çalan akor';
    g('Svg').innerHTML = sh ? diagram(sh) : '<p class="small">Bu akor için şekil bulunamadı.</p>';
    g('Tab').textContent = sh ? tabText(sh) : ''; g('Label').textContent = sh ? sh.label : ''; g('Note').textContent = [triOn() ? '' : p?.approx, p?.bass ? 'bas: ' + p.bass : ''].filter(Boolean).join(' · ');
    g('Idx').textContent = list.length ? `${i + 1}/${list.length}` : ''; g('Follow').hidden = !pinned; return list.length;
  }
  function diagUpdate(sym, force) {
    if ($('stChordPanel').hidden || !sym) return; const key = sym + shown(sym) + '|' + (pinSym ? 'p' : 'f') + (shapeOf(sym) || ''); if (key === cdKey && !force) return;
    cdKey = key; fillDiag('cd', sym, !!pinSym); kindFill(sym);
  }
  // the same card on the Şarkı tab (in the Akor drawer)
  let tcPin = null, tcKey = '';
  const tcSym = () => tcPin || (playing && S.chart.auto ? curSymNow() : selSym || parsed?.seq?.[0]);
  function tcUpdate(force) {
    if (stageOn && !force) return; $('tcCard').hidden = !song; if (!song || !parsed) return;
    const sym = tcSym(); if (!sym) return; const key = sym + shown(sym) + '|' + (tcPin ? 'p' : 'f') + (shapeOf(sym) || ''); if (key === tcKey && !force) return;
    tcKey = key; fillDiag('tc', sym, !!tcPin); const t = document.querySelector('[data-dr=chords] span'); if (t) t.textContent = 'Akor: ' + shown(sym);
  }
  const tcStep = d => { stepShape(tcSym(), d, true); tcUpdate(true); };
  $('tcPrev').onclick = () => tcStep(-1); $('tcNext').onclick = () => tcStep(1); $('tcFollow').onclick = () => { tcPin = null; tcKey = ''; tcUpdate(true); };
  const cdStep = d => { const s = pinSym || curSymNow(); stepShape(s, d, true); diagUpdate(s, true); };
  // the kind of one chord (D7 → D9, D13…), its shape, and "the same for all D7"
  function kindList(sym) { const s = bare(sym); if (triOn()) return [...new Set([eff(s), ...triadKinds(ownOf(sym)?.v || song.sub?.[s] || s, song.key), eff(sym)])]; return [...new Set([...(jazzOn() ? [jazzChord(s, song.key)] : []), ...variantList(s), ...(song.sub?.[s] ? [song.sub[s]] : []), eff(sym)])]; }
  function kindFill(sym) {
    const c = splitChord(bare(sym)), cur = eff(sym), list = kindList(sym), nm = v => esc(transposeSym(v, song.shift - song.capo, flatsOn())), op = v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${nm(v)}</option>`, all = c && !triOn() ? QUAL.map(([q]) => c.root + q + (c.bass ? '/' + c.bass : '')).filter(v => !list.includes(v) && isChord(v)) : [];
    $('cdKind').innerHTML = `<optgroup label="Yakışanlar">${list.map(op).join('')}</optgroup>` + (all.length ? `<optgroup label="Bütün türler">${all.map(op).join('')}</optgroup>` : '');
    const n = flat.filter(t => bare(t) === bare(sym)).length, own = !!ownOf(sym); $('cdAll').disabled = !own || n < 2; $('cdAll').innerHTML = `Hepsine uygula<small>${n} tane ${nm(bare(sym))}</small>`; $('cdReset').disabled = !own; // never hidden: the buttons above must not move under the finger
  }
  // after a change at one chord: the sheet is drawn again where it stood, the chord is heard, its card shows it
  function kindShow(sym) {
    const t = $('chBody').scrollTop; renderBody(); renderControls(); sendSolo(); highlight(true); $('chBody').scrollTop = t; flowKey = ''; diagUpdate(sym, true);
    if (!playing) { solo?.hush(); solo?.ring(soloName(sym), 2000); } else if (!S.chart.auto && manualOn() && !manualMute) { manualSym = sym; solo?.pick(soloName(sym)); }
  }
  function setKind(sym, v) { const f = kindF(), was = ownOf(sym), rest = eff(bare(sym)); setOwn(sym, { [f]: v === rest && !(f !== 'v' && was?.v) ? null : v }); kindShow(sym); }
  $('cdKind').onchange = e => { const s = pinSym || curSymNow(); const v = e.target.value; e.target.blur(); if (s) setKind(s, v); };
  const kindStep = d => { const s = pinSym || curSymNow(); if (!s) return; const l = kindList(s); setKind(s, l[(l.indexOf(eff(s)) + d + l.length) % l.length]); };
  $('cdKPrev').onclick = () => kindStep(-1); $('cdKNext').onclick = () => kindStep(1);
  $('cdReset').onclick = () => { const s = pinSym || curSymNow(); if (!s) return; ownStep = ''; setOwn(s, { v: null, jv: null, tv: null, shp: null, jshp: null, tshp: null }); ownStep = ''; kindShow(s); undoShow(`${shown(s)} ilk haline döndü`); };
  $('cdAll').onclick = () => {
    const sym = pinSym || curSymNow(), o = ownOf(sym), s = bare(sym); if (!o) return; const same = flat.filter(t => bare(t) === s), j = !!modeOn(), F = kindF(), v = eff(sym), k = shKey(sym), f = shapeOf(sym);
    const K = shpKey(); undoPush({ all: true, sub: song.sub, shp: song.shp, jshp: song.jshp, tshp: song.tshp }); ownStep = '';
    for (const t of same) { const { [k]: _, ...rest } = ownOf(t)?.[K] || {}; setOwn(t, { [K]: rest, ...(j ? (o[F] ? { [F]: o[F] } : {}) : { v: null }) }, true); } // the choice of one becomes the choice of all of them
    if (!j && o.v) { song.sub = { ...song.sub, [s]: v }; if (v === s) delete song.sub[s]; } if (f) song[K] = { ...song[K], [k]: f }; mine(); persist(); kindShow(sym); undoShow(`${same.length} akor değişti`);
  };
  const curSymNow = () => { const l = locate(Math.min(rowEls.length - 0.001, rowPos)); return flat[flatIdx.get(l.row + ':' + Math.max(0, l.k)) ?? 0]; };
  function pinChord(sym) { pinSym = sym; $('stChordPanel').hidden = false; cdKey = ''; diagUpdate(sym, true); pinMark(); }
  function pinMark() { if (stageOn) $('chBody').querySelectorAll('.gl b').forEach(b => b.classList.toggle('pin', !!pinSym && b.dataset.sym === pinSym)); }
  // a chord button on the stage: its card opens and it is heard for a moment in the chosen shape. While the song plays nothing is added to the sound; with the hand-changed accompaniment ("Elle") it changes the chord
  function stageTap(sym) {
    pinChord(sym); const name = soloName(sym);
    if (playing) { if (!S.chart.auto && manualOn()) { manualMute = false; manualSym = sym; solo?.pick(name); } return; }
    solo?.hush(); solo?.ring(name, 2000);
  }
  $('stChordBtn').onclick = () => { S.chart.stFlow = soloUi.open || arpUi.open || !S.chart.stFlow; save(); arpUi.show(false); if (soloUi.open) soloUi.hide(); else flowShow(); };
  // the solo of the song: a strip under the sheet, only while the user has it open
  const soloUi = initStageSolo({ S, save, $, esc, toast, eng, api: {
    song: () => song, artist: () => artistOf(song), save: persist, rows: () => parsed.rows, flats: () => flatsOn(), playing: () => playing, pause: () => { if (playing) play(false); }, pos: r => (rowPos - r) * S.chart.bpl,
    chords: (r0, bars) => { const out = [], put = (b, name) => { if (b < bars && out.at(-1)?.name !== name) out.push({ b, name }); }; if (r0 >= rowEls.length) return out; put(0, shown(locate(r0).sym)); for (let r = r0; r < rowEls.length && (r - r0) * S.chart.bpl < bars; r++) (cells[r] || []).forEach((_, k) => put((r - r0 + fracOf(r, k, rowLen(r))) * S.chart.bpl, shown(parsed.rows[r].chords[k].tok))); return out; },
    changed: () => { if (soloUi.open) arpUi.show(false); flowShow(); const el = rowEls[curRow], box = $('chBody'); if (stageOn && el) { const y = el.offsetTop - box.scrollTop; if (y > 0 && y < innerHeight && y + el.offsetHeight > box.clientHeight) highlight(true); } },
    full: () => { if (stageOn && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); },
  } });
  // the stage card can be dragged away by any part that is not a button; its place is kept, one for the upright and one for the turned phone
  const cdP = $('stChordPanel'), cdSide = () => innerWidth > innerHeight ? 'l' : 'p'; let cdG = null, cdMoved = 0;
  function cdPlace(r, b) { // gaps to the right and lower edge; held at the bottom so that ◀ ▶ stay under the finger when the card gets taller
    const p = S.chart.cdPos?.[cdSide()]; if (r == null) { if (!p) { cdP.style.right = cdP.style.bottom = cdP.style.top = ''; return; } r = p[0] * innerWidth; b = p[1] * innerHeight; }
    const lim = (v, room) => Math.max(4, Math.min(room - 4, v)); cdP.style.top = 'auto'; cdP.style.right = lim(r, innerWidth - cdP.offsetWidth) + 'px'; cdP.style.bottom = lim(b, innerHeight - cdP.offsetHeight) + 'px';
  }
  new ResizeObserver(() => { if (!cdP.hidden && !cdG) cdPlace(); }).observe(cdP); addEventListener('resize', () => { if (!cdP.hidden) { cdG = null; cdPlace(); } });
  cdP.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button,select')) return; const q = cdP.getBoundingClientRect(); cdG = { id: e.pointerId, x: e.clientX, y: e.clientY, r: innerWidth - q.right, b: innerHeight - q.bottom, on: false }; });
  document.addEventListener('pointermove', e => { if (!cdG || e.pointerId !== cdG.id) return; const dx = e.clientX - cdG.x, dy = e.clientY - cdG.y; if (!cdG.on && Math.hypot(dx, dy) < 7) return; if (!cdG.on) { cdG.on = true; cdP.classList.add('drag'); } cdPlace(cdG.r - dx, cdG.b - dy); });
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, e => {
    if (!cdG || e.pointerId !== cdG.id) return; const g = cdG; cdG = null; cdP.classList.remove('drag'); if (!g.on) return; cdMoved = Date.now();
    const q = cdP.getBoundingClientRect(); S.chart.cdPos = { ...S.chart.cdPos, [cdSide()]: [(innerWidth - q.right) / innerWidth, (innerHeight - q.bottom) / innerHeight] }; save();
  });
  cdP.addEventListener('click', e => { if (Date.now() - cdMoved < 250) { e.stopPropagation(); e.preventDefault(); } }, true); // letting go after a drag is no tap on the diagram
  $('cdX').onclick = () => { pinSym = null; $('stChordPanel').hidden = true; pinMark(); };
  $('cdPrev').onclick = () => cdStep(-1); $('cdNext').onclick = () => cdStep(1);
  $('cdFollow').onclick = () => { pinSym = null; $('stChordPanel').hidden = true; pinMark(); S.chart.stFlow = true; save(); arpUi.show(false); if (soloUi.open) soloUi.hide(); else flowShow(); };
  async function stageOpen() {
    if (!song) { toast('Önce bir şarkı seç'); return; } edEnd();
    stageOn = true; const w = document.querySelector('.chwrap'); stHome = document.createComment('chwrap'); w.before(stHome); $('stBody').appendChild(w);

    if (modeOn()) sendSolo(); stageMeta(); $('liveStage').hidden = false; renderBody(); highlight(true); soloUi.song(); stageFrame(); arpUi.stage(true); flowShow();
    try { await document.documentElement.requestFullscreen?.(); } catch {}
    try { wake = await navigator.wakeLock?.request('screen'); } catch {}
  }
  function stageMeta() {
    const k = transposeSym(song.key, song.shift, flatsOn()), sh = song.shift;
    $('stTitle').textContent = song.title; const fl = flatsOn(); $('stKey').innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i}">${esc(transposeSym(song.key, i, fl))}${i === 0 && innerWidth > 999 ? ' (orj.)' : ''}</option>`).join(''); $('stKey').value = ((sh % 12) + 12) % 12; void k; $('stCapo').value = song.capo;
    soloUi.refresh(); if (stageOn) arpUi.draw(); const jz = jazzOn(); $('stTri').value = triOn(); $('stTri').parentNode.classList.toggle('sel', !!triOn()); $('stJazz').classList.toggle('sel', jz); $('stJazz').setAttribute('aria-pressed', jz); $('stModB').firstElementChild.textContent = triOn() ? 'Tarz: Triad' : jz ? 'Tarz: Caz' : 'Tarz'; $('stMeta').textContent = `Ton ${k}${sh ? ` (orijinal ${song.key})` : ''}${song.capo ? ' · Kapo ' + song.capo : ''} · ${song.bpm} BPM`; void `Orijinal ${song.key}${sh ? ` · ${sh > 0 ? '+' : ''}${sh} ton` : ''}${song.capo ? ' · Kapo ' + song.capo : ''} · ${song.bpm} BPM`;
  }
    // only the chords change: tempo, drums and the accompaniment's rhythm stay as they are
  const modeSet = (jazz, tri) => { delete song.jazz; delete song.tri; if (tri) song.tri = tri; else if (jazz) song.jazz = 1; persist(); rerender(); stageMeta(); cdKey = ''; flowKey = ''; diagUpdate(pinSym || curSymNow(), true); flowShow(); toast(tri ? '\ue01a ' + TRI[tri] : jazz ? '\ue034 Caz akorları açık' : 'Şarkının kendi akorları'); };
  $('stJazz').onclick = () => modeSet(!jazzOn(), '');
  $('stTri').innerHTML = '<option value="">Kapalı: şarkının akorları</option>' + Object.entries(TRI).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  $('stTri').onchange = e => { const v = e.target.value; e.target.blur(); modeSet(0, v); };
  const stShift = d => { setShift(song.shift + d); stageMeta(); cdKey = ''; diagUpdate(pinSym || curSymNow(), true); };
  function stageClose() {
    if (!stageOn) return; undoHide(); arpUi.stage(false); soloUi.song(); const m = modeOn(); stageOn = false; if (m) sendSolo(); $('liveStage').hidden = true; if (stHome) { stHome.after($('stBody').firstElementChild); stHome.remove(); stHome = null; }
    pinSym = null; $('stList').hidden = true; $('stChordPanel').hidden = true; try { wake?.release(); } catch {} wake = null; if (document.fullscreenElement && !document.body.classList.contains('full')) document.exitFullscreen?.().catch(() => {});
    if (listOld) { listFill(); listSee(); } renderBody(); highlight(true);
  }
  document.addEventListener('fullscreenchange', () => { if (stageOn && !document.fullscreenElement && !soloUi.busy) stageClose(); });   // looking for a tab in another browser tab also ends fullscreen: the stage waits
  // the handle under the buttons: folds them away so only the words and chords stay (a thin strip keeps play, the song's name and the way back)
  const foldShow = () => { const on = !!S.chart.stFold, b = $('stFold'); $('liveStage').classList.toggle('fold', on); b.setAttribute('aria-expanded', !on); b.lastElementChild.textContent = on ? 'Düğmeler' : 'Gizle'; b.setAttribute('aria-label', on ? 'Düğmeler: üstteki düğmeleri göster' : 'Üstteki düğmeleri gizle'); };
  $('stFold').onclick = () => { const row = rowEls[curRow], y = row?.offsetTop; S.chart.stFold = !S.chart.stFold; save(); foldShow(); if (row) $('chBody').scrollTop += row.offsetTop - y; highlight(false); const bar = $('stBar'); bar.inert = true; setTimeout(() => { bar.inert = false; }, 350); /* a double tap must not press what appears under the finger */ };
  foldShow();
  $('chStage').onclick = stageOpen; $('stClose').onclick = stageClose;
  $('stPlay').onclick = () => $('chPlay').click(); $('stRew').onclick = () => $('chRew').click();
  const stSz = d => { S.chart.stSz = Math.max(18, Math.min(80, S.chart.stSz + d)); save(); renderBody(); highlight(true); };
  $('stCapo').innerHTML = Array.from({ length: 10 }, (_, i) => `<option value="${i}">${i}</option>`).join('');
  $('stCapo').onchange = e => { song.capo = +e.target.value; persist(); rerender(); stageMeta(); cdKey = ''; diagUpdate(pinSym || curSymNow(), true); };
  // song list on the stage: own full-screen list (native dropdowns are unreliable in fullscreen on phones)
  let stSort = false; // the chosen list is being put in order: only its rows, no search
  function stListFill() {
    if (!sets.numbered()) stSort = false; else $('stNote').hidden = true; const top = $('stItems').scrollTop; $('stList').classList.toggle('ord', stSort); $('stItems').classList.toggle('srt', stSort); $('stListT').textContent = stSort ? '\ue007 ' + sets.name : 'Şarkılar'; $('stSort').textContent = stSort ? '\ue006 Bitti' : '\ue013 Sırala'; $('stSort').setAttribute('aria-pressed', stSort);
    $('stItems').innerHTML = songRows(stSort ? '' : $('stSearch').value, 'Şarkı yok. Aşağıdan şarkı dosyanı içe aktar.', stSort); $('stItems').scrollTop = top;
  }
  const stNote = t => { $('stNote').textContent = t; $('stNote').hidden = !t; };
  $('stSort').onclick = () => {
    stNote(''); if (!stSort) {
      if (!sets.numbered()) { stNote(sets.size ? 'Tüm şarkılar alfabetik durur. Sıralamak için üstten bir liste seç.' : 'Sıralamak için önce \ue007 Listelerim’den bir liste yap.'); const b = $('stList').querySelector(sets.size ? '.setsel' : '.setopen'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); return; }
      if (sets.apply(lib, s => fold(s.title)).length < 2) { stNote('Sıralamak için listede en az iki şarkı olmalı.'); return; }
    }
    stSort = !stSort; $('stSearch').value = ''; stListFill(); $('stItems').querySelector('.cur')?.scrollIntoView({ block: 'nearest' });
  };
  sortable($('stItems'), ks => sets.reorder(ks));
  $('stSong').onclick = () => { stSort = false; stNote(''); $('stSearch').value = ''; stListFill(); $('stList').hidden = false; $('stItems').querySelector('.cur')?.scrollIntoView({ block: 'center' }); };
  $('stImp').onclick = () => $('chImpFile').click();
  $('stListX').onclick = () => { stSort = false; $('stList').hidden = true; };
  $('stSearch').oninput = () => { stListFill(); $('stItems').scrollTop = 0; };
  $('stItems').onclick = e => { const b = e.target.closest('button[data-id]'); if (!b) return; $('stList').hidden = true; open(b.dataset.id); if (stageOn) { pinSym = null; $('stChordPanel').hidden = true; stageMeta(); highlight(true); soloUi.song(); cdKey = ''; diagUpdate(curSymNow(), true); } };
  $('stKey').onchange = e => { setShift(+e.target.value); stageMeta(); cdKey = ''; diagUpdate(pinSym || curSymNow(), true); };
  $('stDown').onclick = () => stShift(-1); $('stUp').onclick = () => stShift(1);
  $('stMinus').onclick = () => stSz(-3); $('stPlus').onclick = () => stSz(3);
  // ---------- library export / import (songs stay on this device; the file is only what you save) ----------
  $('chExport').onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'el-pedali', songs: lib, setlists: sets.export(), karaoke: karaData.export() }, null, 1)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'el-pedali-sarkilar.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  $('chImport').onclick = () => $('chImpFile').click();
  $('chImpFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const j = JSON.parse(await f.text()), arr = Array.isArray(j) ? j : j.songs; if (!Array.isArray(arr)) throw new Error('biçim');
      const have = new Set(lib.map(s => (s.title + '|' + artistOf(s)).toLowerCase())); let add = 0, skip = 0, bad = 0, ns = 0;
      for (const s of arr) {
        if (!s || typeof s.text !== 'string' || !s.title) continue; fix(mend(s)); const k = (s.title + '|' + artistOf(s)).toLowerCase(); if (have.has(k)) { skip++; const o = s.solo?.t && lib.find(x => !x.solo && (x.title + '|' + artistOf(x)).toLowerCase() === k); if (o) { o.solo = s.solo; ns++; } continue; }
        const { seq } = parseChart(s.text); if (!seq.length) { bad++; continue; } have.add(k);
        lib.push({ id: 's' + Date.now().toString(36) + (add++).toString(36), title: s.title, artist: s.artist || '', text: s.text, key: s.key || detectKey(seq), shift: s.shift || 0, capo: s.capo || 0, flats: s.flats || 'auto', bpm: s.bpm || 100, pattern: s.pattern || 'rock', ...(s.vars ? { vars: s.vars } : {}), ...(s.solo?.t ? { solo: s.solo } : {}), ...(s.jazz ? { jazz: 1 } : {}), ...(TRI[s.tri] ? { tri: s.tri } : {}), ...(s.arp ? { arp: 1 } : {}), ...(s.arps ? { arps: cleanArps(s.arps) } : {}), ...(s.tshp ? { tshp: cleanShapes(s.tshp) } : {}), ...(s.sub ? { sub: s.sub } : {}), ...(s.shp ? { shp: cleanShapes(s.shp) } : {}), ...(s.jshp ? { jshp: cleanShapes(s.jshp) } : {}), ...(s.own ? { own: cleanOwn(s.own) } : {}), ...(s.auto ? { auto: 1 } : {}) }); if (s.auto) songSheets.put(lib.at(-1).id, s.text).catch(() => {});
      }
      $('chSearch').value = ''; $('stSearch').value = ''; persist(); sets.setActive('all'); listPanel(true); save(); renderLib(); if (!song && lib.length) open(lib[0].id); if (!$('stList').hidden) stListFill();
      const nl = j.setlists ? sets.merge(j.setlists) : 0; karaData.merge(j.karaoke);
      const msg = [add ? `${add} şarkı eklendi` : skip ? `Bu dosyadaki ${skip} şarkı zaten kayıtlı, hepsi listede` : 'Dosyada eklenecek şarkı yok', ns ? `${ns} solo eklendi` : '', nl ? `${nl} liste eklendi` : '', add && skip ? `${skip} şarkı zaten kayıtlıydı` : '', bad ? `${bad} şarkıda akor bulunamadı` : ''].filter(Boolean).join(', ') + '.';
      $('chImpMsg').textContent = $('stImpMsg').textContent = msg; toast(msg);
    } catch { $('chImpMsg').textContent = 'Dosya okunamadı (el-pedali .json dosyası olmalı).'; toast('İçe aktarılamadı'); }
  };

  // ---------- editor: move / add / rename / delete chords over the lyrics ----------
  const srcText = () => {
    const out = [];
    parsed.rows.forEach((r, i) => {
      if (r.gap && out.length) out.push('');
      if (r.section) out.push(r.section === 'N' ? 'N' : `[${r.section}]`);
      if (r.chords.length) { let l = ''; [...r.chords].sort((a, b) => a.col - b.col).forEach(c => { l += ' '.repeat(Math.max(l.length ? 1 : 0, c.col - l.length)) + c.sym; }); const n = (r.lyric || '').length; if (r.w > Math.max(l.length, n) && (n || l.length < 20 || r.w > 32)) l = l.padEnd(r.w) + '¦'; out.push(l); }
      const nx = parsed.rows[i + 1]; if (r.lyric) out.push(r.lyric); else if (r.chords.length ? nx && !nx.chords.length && !nx.gap && !nx.section && (nx.lyric || nx.keep) : r.keep) out.push('¦');
    });
    return out.join('\n');
  };
  const scrollers = () => { const out = []; for (let el = $('chBody'); el; el = el.parentElement) if (el.scrollTop > 0 || el === $('chBody')) out.push([el, el.scrollTop]); return out; };
  function commit(push = true) {
    const keep = scrollers();
    parsed.rows.forEach(r => r.chords.sort((a, b) => a.col - b.col)); const was = chordsFlat().map(c => c.tok ? numAt(c.tok) : -1); // where each chord stood before
    if (push) undoPush({ was }); ownStep = ''; reTok(n => was.indexOf(n)); ownSave(); song.text = srcText(); mine(); persist();
    parsed = parseChart(song.text); ownLoad(); renderBody(); renderControls(); sendSolo(); highlight(true); edShow();
    keep.forEach(([el, t]) => { el.scrollTop = t; }); requestAnimationFrame(() => keep.forEach(([el, t]) => { el.scrollTop = t; }));
  }
  const charW = () => { const m = document.createElement('span'); m.textContent = 'M'.repeat(20); m.style.cssText = 'position:absolute;visibility:hidden;white-space:pre'; $('chBody').appendChild(m); const w = m.getBoundingClientRect().width / 20; m.remove(); return w || 8; };
  const toOrig = t => transposeSym(t, -(song.shift - song.capo));
  // ---- chord combobox: type to filter (e.g. "dim" lists every diminished chord) ----
  const QUAL = [['', 'majör'], ['m', 'minör minor'], ['7', 'dominant yedili'], ['maj7', 'majör yedili major'], ['m7', 'minör yedili minor'], ['6', 'altılı'], ['m6', 'minör altılı minor'], ['9', 'dokuzlu'], ['m9', 'minör dokuzlu minor'], ['maj9', 'major dokuzlu'], ['11', 'onbirli'], ['13', 'onüçlü'], ['sus2', 'asılı suspended'], ['sus4', 'asılı suspended'], ['7sus4', 'suspended'], ['add9', 'ekli dokuzlu'], ['madd9', 'minör ekli minor'], ['dim', 'diminished eksik azaltılmış'], ['dim7', 'diminished eksik azaltılmış'], ['m7b5', 'yarı eksik half diminished ø'], ['aug', 'augmented artmış'], ['7#9', 'hendrix'], ['7b9', ''], ['mmaj7', 'minör major'], ['6/9', ''], ['5', 'power güç']];
  let pop = null;
  const closePop = () => { pop?.remove(); pop = null; };
  function allChords() { const fl = flatsOn(), R = fl ? ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] : ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; return R.flatMap(r => QUAL.map(([q, k]) => ({ name: r + q, kw: (r + q + ' ' + k).toLowerCase(), root: r }))); }
  function openPop(x, y, onPick, initial = '', onEmptyBackspace = null) {
    closePop(); const used = new Set(parsed.seq.map(shown)), all = allChords();
    pop = document.createElement('div'); pop.className = 'chpop'; pop.innerHTML = '<input type="text" placeholder="akor yaz… (örn. dim, m7, F#)" aria-label="Akor ara" autocomplete="off"><ul></ul>';
    document.body.appendChild(pop); const inp = pop.querySelector('input'), ul = pop.querySelector('ul'); let hit = 0, list = [];
    const draw = () => {
      const q = inp.value.trim().toLowerCase(); list = all.filter(c => !q || c.kw.includes(q) || c.name.toLowerCase().startsWith(q));
      list.sort((a, b) => (b.name.toLowerCase() === q) - (a.name.toLowerCase() === q) || (b.name.toLowerCase().startsWith(q)) - (a.name.toLowerCase().startsWith(q)) || used.has(b.name) - used.has(a.name));
      list = list.slice(0, 60); if (inp.value.trim() && !list.some(c => c.name === inp.value.trim()) && isChord(inp.value.trim())) list.unshift({ name: inp.value.trim(), custom: true });
      hit = Math.min(hit, Math.max(0, list.length - 1));
      ul.innerHTML = list.map((c, i) => `<li data-i="${i}" class="${i === hit ? 'hit' : ''}">${esc(c.name)}${c.custom ? ' <small>(bu şekilde ekle)</small>' : used.has(c.name) ? ' <small>şarkıda</small>' : ''}</li>`).join('') || '<li class="none">Eşleşen akor yok</li>';
      ul.querySelector('.hit')?.scrollIntoView({ block: 'nearest' });
    };
    const pick = c => { if (!c) return; closePop(); onPick(toOrig(c.name)); };
    inp.oninput = () => { hit = 0; draw(); };
    inp.onkeydown = e => { if (e.key === 'ArrowDown') { hit = Math.min(list.length - 1, hit + 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { hit = Math.max(0, hit - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter') { pick(list[hit]); e.preventDefault(); } else if (e.key === 'Escape') closePop(); else if (e.key === 'Backspace' && !inp.value && onEmptyBackspace) { closePop(); onEmptyBackspace(); e.preventDefault(); } e.stopPropagation(); };
    ul.onpointerdown = e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pick(list[+li.dataset.i]); } };
    pop.style.left = Math.max(4, Math.min(innerWidth - 230, x)) + 'px'; pop.style.top = Math.max(4, Math.min(innerHeight - 260, y)) + 'px';
    inp.value = initial; draw(); setTimeout(() => { inp.focus(); inp.select(); }, 0);
    setTimeout(() => document.addEventListener('pointerdown', function h(e) { if (pop && !pop.contains(e.target)) { closePop(); } document.removeEventListener('pointerdown', h); }), 0);
  }
  function edShow() {
    $('chEdBar').hidden = !editing;
    const c = edSel && parsed.rows[edSel.r]?.chords[edSel.k]; if (!c) edSel = null;
    $('chEdHelp').textContent = c ? `${shown(c.tok || c.sym)} seçildi. Çift dokun: değiştir. Sürükle ya da başka yere dokun: taşı. Klavyede ← → kaydırır, Delete siler.` : 'Akora dokun: seç. Çift dokun: değiştir. Sürükle: taşı. Hiçbiri seçili değilken boş yere dokun: yeni akor ekle.';
  }
  // editing starts with a double tap on a chord and ends here
  function edEnd() { if (!editing) return; closePop(); editing = false; edSel = null; renderBody(); edShow(); }
  $('chEdDone').onclick = edEnd;
  $('chEdUndo').onclick = () => { if (!undoStack.length) return; const u = undoStack.pop(); song.text = u.t; if (u.o) song.own = u.o; else delete song.own; if (u.all) for (const k of ['sub', 'shp', 'jshp', 'tshp']) if (u[k]) song[k] = u[k]; else delete song[k]; if (u.was) reTok(n => u.was[n] ?? -1); ownStep = ''; mine(); persist(); parsed = parseChart(song.text); ownLoad(); edSel = null; renderBody(); renderControls(); sendSolo(); edShow(); };
  $('chEdDel').onclick = () => { if (!edSel) return; parsed.rows[edSel.r].chords.splice(edSel.k, 1); edSel = null; commit(); };
  function renameSel(anchor) {
    if (!edSel) return; const cr = edSel.r, ck = edSel.k, rc = (anchor || $('chBody').querySelector('b.edsel'))?.getBoundingClientRect(); if (!rc) return;
    openPop(rc.left, rc.bottom + 4, v => { parsed.rows[cr].chords[ck].sym = v; commit(); }, '', () => { parsed.rows[cr].chords.splice(ck, 1); edSel = null; commit(); });
  }
  const colAt = (gl, x) => {
    const L = +gl.dataset.l || 1, rc = gl.getBoundingClientRect(), f = Math.max(0, Math.min(1, (x - rc.left) / rc.width)), ideal = Math.max(0, Math.min(L - 1, Math.round(f * L)));
    if (!snapStep()) return ideal;
    const want = stepIdx(f), target = qf(f); let best = ideal, bd = 1e9; // a column whose quantized position is the wanted grid step (closest to it)
    for (let c = 0; c < L; c++) { if (stepIdx(c / L) !== want) continue; const d = Math.abs(c / L - target); if (d < bd) { bd = d; best = c; } }
    return best;
  };
  // drag a chord to reposition it (any row); Delete / Backspace removes it; ← → nudge one column
  let drag = null, dragEnd = 0, suppress = false;
  // On the stage a chord is dragged without any edit mode: pull it sideways (up / down with a finger still scrolls), a tap stays a tap.
  $('chBody').addEventListener('pointerdown', e => {
    const b = e.target.closest('b'); if (!b) return;
    if (stageOn && !editing) { if (!e.button && !drag?.on) drag = { b, r: +b.dataset.r, k: +b.dataset.k, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, stage: true }; return; }
    if (!editing) return;
    const r = +b.dataset.r, k = +b.dataset.k, was = !!(edSel && edSel.r === r && edSel.k === k);
    if (!was) { $('chBody').querySelectorAll('b.edsel').forEach(x => x.classList.remove('edsel')); b.classList.add('edsel'); edSel = { r, k }; edShow(); suppress = true; }
    drag = { b, r, k, x: e.clientX, y: e.clientY, on: false }; b.setPointerCapture?.(e.pointerId);
  });
  $('chBody').addEventListener('pointermove', e => {
    if (!drag || (drag.stage && e.pointerId !== drag.id)) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.stage && (!drag.b.isConnected || (e.pointerType === 'mouse' && !e.buttons))) { drag = null; dropMark(null); return; }
    if (!drag.on && Math.hypot(dx, dy) > 5 && (!drag.stage || e.pointerType === 'mouse' || Math.abs(dx) > Math.max(8, Math.abs(dy)))) { drag.on = true; drag.b.classList.add('dragging'); if (drag.stage) { $('stUndo').hidden = true; $('chBody').setPointerCapture?.(e.pointerId); } }
    if (drag.on) { drag.b.style.transform = `translate(${dx}px,${dy}px)`; userScrollT = performance.now(); dropMark(dropAt(drag, e)); }
  });
  // where the chord would land: the row under the finger, and in it the beat its left edge points at
  function dropAt(d, e) {
    d.b.style.pointerEvents = 'none'; const under = document.elementFromPoint(e.clientX, e.clientY); d.b.style.pointerEvents = '';
    const home = d.b.closest('.gl'), row = under?.closest?.('.chrow') || home?.closest('.chrow'); if (!row) return null; const gl = row.querySelector('.gl'), q = home.getBoundingClientRect();
    const r = +row.dataset.r, x = q.left + fracOf(d.r, d.k, rowLen(d.r)) * q.width + e.clientX - d.x, g = gl.getBoundingClientRect(), f = Math.max(0, Math.min(1, (x - g.left) / g.width));
    return { gl, r, ...(landing(r, parsed.rows[d.r].chords[d.k], f) || { full: true }) };
  }
  // the column nearest to fraction f of row r where the chord gets a beat of its own and no other chord of the row moves
  function landing(r, me, f) {
    const L = rowLen(r), free = !snapStep(), eps = free ? 1.5 / L : 1e-6, rest = parsed.rows[r].chords.filter(c => c !== me).map(c => ({ c, col: c.col, sym: c.sym, tok: c.tok, at: fracOf(r, parsed.rows[r].chords.indexOf(c), L) })); let best = null;
    for (let col = 0; col < L; col++) {
      const all = [...rest, { col, sym: me.sym, tok: me.tok, me: true }].sort((a, b) => a.col - b.col); let len = 0;
      const put = all.map(c => { const at = len + Math.max(len ? 1 : 0, c.col - len); len = at + c.sym.length; return { ...c, col: at }; }), lay = layoutChords(put, shownAt), L2 = Math.max(L, ...(free ? lay.map(c => c.col + c.len) : put.map(c => c.col + c.sym.length)));
      const at = put.map((c, i) => qf((free ? lay[i].col : c.col) / L2)), i = put.findIndex(c => c.me);
      if (put.some((c, j) => j !== i && (Math.abs(at[j] - c.at) > eps || Math.abs(at[j] - at[i]) < eps))) continue;
      const cost = Math.abs(at[i] - f) + Math.abs(put[i].col / L2 - f) * 0.01; if (!best || cost < best.cost) best = { cost, col, at: at[i] };
    }
    return best;
  }
  function dropMark(p) { let m = $('chBody').querySelector('.chdrop'); if (!p || p.full) { m?.remove(); return; } if (!m) { m = document.createElement('i'); m.className = 'chdrop'; } if (m.parentNode !== p.gl) p.gl.appendChild(m); m.style.left = p.at * 100 + '%'; }
  let undoT = 0; const undoHide = () => { clearTimeout(undoT); $('stUndo').hidden = true; }, undoShow = t => { $('stUndoT').textContent = t; $('stUndo').hidden = false; clearTimeout(undoT); undoT = setTimeout(undoHide, 7000); };
  $('stUndo').onclick = () => { const t = $('chBody').scrollTop; undoHide(); $('chEdUndo').click(); highlight(true); $('chBody').scrollTop = t; cdKey = ''; diagUpdate(pinSym || curSymNow(), true); };
  const endDrag = e => {
    if (!drag || (drag.stage && e.pointerId !== drag.id)) return; const d = drag; drag = null; try { (d.stage ? $('chBody') : d.b).releasePointerCapture?.(e.pointerId); } catch {}
    dropMark(null); if (!d.on) return; dragEnd = Date.now() + 300; suppress = !d.stage;
    const p = d.b.isConnected && (!d.stage || e.type === 'pointerup') ? dropAt(d, e) : null; d.b.style.transform = ''; d.b.classList.remove('dragging'); if (!p) return; if (p.full) { toast('Bu satırda boş vuruş yok'); return; }
    const ri = p.r, col = p.col, from = parsed.rows[d.r].chords; if (d.stage && ri === d.r && Math.abs(p.at - fracOf(d.r, d.k, rowLen(d.r))) < 1e-6) return;
    const R = parsed.rows[ri]; for (const x of new Set([d.r, ri])) parsed.rows[x].w = rowLen(x); // the rows keep their measure, so every other chord stays on its beat
    const [c] = from.splice(d.k, 1), nm = shown(c.tok);
    c.col = col; R.chords.push(c); if (!from.length && !parsed.rows[d.r].lyric) parsed.rows[d.r].keep = true; edSel = null; commit(); // an emptied row still takes its time
    if (d.stage) { cdKey = ''; diagUpdate(pinSym || curSymNow(), true); flowKey = ''; undoShow(nm + ' taşındı'); return; }
    const ki = parsed.rows[ri]?.chords.findIndex(x => x.col === col && x.sym === c.sym); if (ki >= 0) { edSel = { r: ri, k: ki }; renderBody(); edShow(); }
  };
  $('chBody').addEventListener('pointerup', endDrag); $('chBody').addEventListener('pointercancel', endDrag);
  // keyboard 1-9 on the Şarkı tab = the chord with that number (same as tapping its button)
  document.addEventListener('keydown', e => {
    if (S.tab !== 'chart' || !song || !parsed || editing || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,select,textarea') || !/^[1-9]$/.test(e.key)) return;
    const n = +e.key, nums = numOf(), o = [...uniqueSeq(parsed.seq), ...flat].find(s => nums.get(soloName(s)) === n); if (!o) return;
    e.preventDefault(); tapChord(o);
  });
  document.addEventListener('keydown', e => {
    if (!editing || !edSel || e.target.closest?.('input,select,textarea')) return;
    const c = parsed.rows[edSel.r]?.chords[edSel.k]; if (!c) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { parsed.rows[edSel.r].chords.splice(edSel.k, 1); edSel = null; commit(); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { c.col = Math.max(0, c.col + (e.key === 'ArrowLeft' ? -1 : 1)); const r = edSel.r, col = c.col; commit(); edSel = { r, k: parsed.rows[r].chords.findIndex(x => x.col === col) }; renderBody(); edShow(); e.preventDefault(); }
    else if (e.key === 'Escape') { edSel = null; renderBody(); edShow(); }
    else if (e.key === 'Enter' || e.key === 'F2') { renameSel(); e.preventDefault(); }
  });
  function editClick(e) {
    if (suppress) { suppress = false; return; }
    const b = e.target.closest('b'), row = e.target.closest('.chrow'); if (!row) return; const ri = +row.dataset.r;
    if (b) {
      const r = +b.dataset.r, k = +b.dataset.k;
      if (edSel && edSel.r === r && edSel.k === k) return; // already selected: Backspace/Delete removes, double-click or Enter renames
      edSel = { r, k }; renderBody(); edShow(); return;
    }
    if (Date.now() < dragEnd) return;
    const R = parsed.rows[ri], col = colAt(row.querySelector('.gl'), e.clientX);
    if (edSel) { const from = parsed.rows[edSel.r], [c] = from.chords.splice(edSel.k, 1); c.col = col; R.chords.push(c); edSel = null; commit(); }
    else openPop(e.clientX, e.clientY + 8, v => { R.chords.push({ col, sym: v }); commit(); });
  }
  // orange = the chord that is ringing because of a tap
  function paintStrip() {
    const ringing = !S.chart.auto && playing && comp?.running ? (manualMute ? null : soloName(manualSym || selSym || parsed?.seq?.[0] || '')) : (solo?.latched?.() ?? null);
    $('chStrip').querySelectorAll('button').forEach(x => x.classList.toggle('on', ringing != null && soloName(x.dataset.sym) === ringing));
  }
  // tap a chord: manual mode = the accompaniment / hand notes switch to it; auto mode (or no accompaniment) = it rings until tapped again
  function tapChord(sym) {
    if (!ownOf(sym)) sym = bare(sym); // a chord without a choice of its own is the same as its button
    selSym = bare(sym); $('chStrip').querySelectorAll('button').forEach(x => x.classList.toggle('cur', x.dataset.sym === selSym)); renderVar(); const name = soloName(sym);
    if (!S.chart.auto && playing && comp?.running) { // manual accompaniment: tap = that chord rings, tap again = silence
      if (manualSym === sym && !manualMute) { manualMute = true; comp.releaseAll(eng.ac.currentTime); comp.curKey = null; }
      else { manualMute = false; manualSym = sym; solo?.pick(name); }
    } else { manualSym = sym; solo?.toggle(name); }
    tcPin = sym; tcKey = ''; paintStrip(); tcUpdate(true);
  }
  // ---------- events ----------
  let akT; $('chHead').onclick = () => { $('chListBox').open = !$('chListBox').open; };
  $('chBody').onclick = e => {
    if (editing) return editClick(e); if (Date.now() < dragEnd) return; // the click that ends a drag
    const b = e.target.closest('b'), r = e.target.closest('.chrow');
    if (b && stageOn) stageTap(b.dataset.sym);
    else if (b) { tapChord(b.dataset.sym); if (!playing) { const { r, k } = b.dataset; clearTimeout(akT); akT = setTimeout(() => { if (editing || stageOn || playing) return; dispatchEvent(new CustomEvent('elpedali-dock', { detail: { tab: 'chart', key: 'chords' } })); const x = $('chBody').querySelector(`.gl b[data-r="${+r}"][data-k="${+k}"]`)?.closest('.chrow'), c = $('chBody'); if (x && x.offsetTop + x.offsetHeight > c.scrollTop + c.clientHeight) c.scrollTop = x.offsetTop + x.offsetHeight - c.clientHeight; }, 380); } } // the drawer waits for a possible second tap: a double tap edits the chord
    else if (r && !(Date.now() < scrubEnd)) { const gl = r.querySelector('.gl'), rc = gl?.getBoundingClientRect(); seek(+r.dataset.r + (rc ? Math.max(0, Math.min(0.999, (e.clientX - rc.left) / rc.width)) : 0)); }
  };
  $('chBody').addEventListener('dblclick', e => { if (stageOn) return; if (editing) { const b = e.target.closest('b'); if (b && edSel) renameSel(b); return; } const b = document.elementsFromPoint(e.clientX, e.clientY).find(el => el.matches?.('.gl b')); if (!b || !song) return; const r = +b.dataset.r, k = +b.dataset.k; play(false); clearTimeout(akT); dispatchEvent(new CustomEvent('elpedali-dock', { detail: { tab: 'chart', key: '' } })); editing = true; edSel = { r, k }; renderBody(); edShow(); });
  $('chStrip').onclick = e => { const b = e.target.closest('button'); if (b) tapChord(b.dataset.sym); };
  $('chMinus').onclick = () => song && setShift(song.shift - 1); $('chPlus').onclick = () => song && setShift(song.shift + 1);
  $('chKeySel').onchange = e => setShift(+e.target.value);
  $('chCapo').onchange = e => { song.capo = +e.target.value; persist(); rerender(); };
  $('chFlat').onchange = e => { song.flats = e.target.value; persist(); rerender(); };
  $('chBpm').onchange = e => { song.bpm = Math.max(50, Math.min(220, +e.target.value || 100)); rebase(); persist(); renderControls(); applyTempo(); };
  $('chPat').innerHTML = Object.entries(PATTERNS).map(([k, p]) => `<option value="${k}">${p.name}</option>`).join('');
  $('chPat').onchange = e => { song.pattern = e.target.value; persist(); applyTempo(); };
  $('chBars').oninput = e => { const keep = song && rowEls.length ? rowPos * S.chart.bpl : 0; S.chart.bpl = +e.target.value; $('chBarsV').textContent = S.chart.bpl; save(); if (song) { renderBody(); rowPos = Math.min(rowEls.length - 0.001, keep / S.chart.bpl); rebase(); highlight(true); } };
  $('chSize').oninput = e => { S.chart.size = +e.target.value; $('chBody').style.fontSize = fontPx() + 'px'; save(); };
  $('chDr').onchange = e => { S.chart.drums = e.target.checked; save(); };
  $('chSolo').onchange = e => { S.chart.solo = e.target.checked; save(); sendSolo(); };
  $('chPlay').onclick = () => play(!playing);
  function fillCSound() {
    const opts = [...Object.entries(SOUND_NAMES), [STRINGS, STRINGS_NAME], ...bank.sounds.map(x => ['u:' + x.id, x.name])];
    if (S.chart.csound?.startsWith('u:') && !bank.sounds.some(x => 'u:' + x.id === S.chart.csound)) { S.chart.csound = 'strings'; save(); if (comp) comp.cfg.sound = 'strings'; }
    $('chCSound').innerHTML = opts.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join(''); $('chCSound').value = S.chart.csound;
  }
  $('chCUp').onclick = () => { $('bkBox').open = true; $('bkFile').click(); };
  fillCSound(); initBankUI({ eng, $, toast, esc }); $('bkBox').addEventListener('bankchange', fillCSound); $('bkBox').addEventListener('soundadded', e => { S.chart.csound = 'u:' + e.detail; save(); fillCSound(); if (comp) comp.cfg.sound = S.chart.csound; });
  const bindC = (id, key, conv = v => v, after) => { const el = $(id); if (el.type === 'checkbox') el.checked = S.chart[key]; else el.value = S.chart[key]; el.oninput = el.onchange = () => { S.chart[key] = conv(el.type === 'checkbox' ? el.checked : el.value); save(); wireComp(); after?.(); }; };
  bindC('chAuto', 'auto', v => v, () => { if (!S.chart.auto) manualSym = selSym; }); bindC('chCount', 'count', v => Math.max(0, Math.min(8, +v || 0)));
  bindC('chComp', 'comp', v => v, () => { if (!S.chart.comp) comp?.stop(); else if (playing) { ensureComp()?.start(); wireComp(); } });
  bindC('chSnap', 'snap', v => v, () => { renderBody(); highlight(true); }); bindC('chRhy', 'rhy', v => v.replace(/[^DUBdu1-5-]/g, '').slice(0, 32) || 'D-DU-UDU');
  const rhyShow = () => { $('chRhyRow').hidden = S.chart.cstyle !== 'custom'; }; $('chCStyle').addEventListener('change', rhyShow); rhyShow();
  bindC('chCSound', 'csound', v => v, () => { if (S.chart.csound === STRINGS) loadStrings(eng.ac).catch(() => toast('\ue026 Keman sesi yüklenemedi, internete bağlanıp yeniden dene')); }); bindC('chCStyle', 'cstyle'); bindC('chCLevel', 'clevel', Number); bindC('chCBass', 'cbass'); bindC('chCFx', 'cfx');
  bindC('chNotes', 'notes', v => v, () => solo?.refresh());
  $('chRew').onclick = () => { userScrollT = -1e9; seek(0); $('chBody').scrollTop = 0; };
  let scrubEnd = 0;
  const scrubTo = e => { const gl = e.target.closest?.('.gl') || scrub.gl; if (!gl) return; const rc = gl.getBoundingClientRect(); scrub.gl = gl; seek(+gl.dataset.r + Math.max(0, Math.min(0.999, (e.clientX - rc.left) / rc.width))); };
  $('chBody').addEventListener('pointerdown', e => { if (editing) return; if (e.target === $('chBody')) userScrollT = performance.now(); const gl = e.target.closest('.gl'); if (gl && !(stageOn && e.target.closest('b'))) scrub = { x: e.clientX, gl, on: false }; });
  $('chBody').addEventListener('pointermove', e => { if (!scrub || editing) return; if (!scrub.on && Math.abs(e.clientX - scrub.x) > 8) { scrub.on = true; $('chBody').setPointerCapture?.(e.pointerId); } if (scrub.on) scrubTo(e); });
  for (const ev of ['pointerup', 'pointercancel']) $('chBody').addEventListener(ev, () => { if (scrub?.on) scrubEnd = Date.now() + 250; scrub = null; });
  for (const ev of ['wheel', 'touchmove']) $('chBody').addEventListener(ev, () => { userScrollT = performance.now(); }, { passive: true });
  $('chFollow').onclick = () => { userScrollT = -1e9; };
  $('chSave').onclick = () => {
    const s = addSong($('chTitle').value.trim(), $('chArtist').value.trim(), $('chText').value, $('chKeyIn').value.trim()); if (!s) return;
    $('chText').value = $('chTitle').value = $('chArtist').value = $('chKeyIn').value = ''; $('chAddBox').open = false; open(s.id); toast('Şarkı eklendi: ' + s.title);
  };
  $('chDel').onclick = () => { if (!song || !confirm(`“${song.title}” silinsin mi?`)) return; lib = lib.filter(s => s.id !== song.id); if (song.auto) { songSheets.del(song.id).catch(() => {}); dispatchEvent(new CustomEvent('elpedali-gone', { detail: fold(song.title) })); } persist(); play(false); open(lib[0]?.id); };

  // the texts of the songs the app made come a moment later; one whose text is lost is made again
  const filled = lib.some(s => s.auto) ? songSheets.all().then(a => { const m = new Map(a); lib = lib.filter(s => !s.auto || m.has(s.id)); for (const s of lib) if (s.auto) s.text = m.get(s.id); if (song?.auto) open(song.id); else renderLib(); }).catch(() => {}) : Promise.resolve();
  $('chBm').href = bookmarklet();
  const fromHash = importHash(); if (fromHash) { S.chart.id = fromHash.id; save(); setTimeout(() => document.querySelector('[data-go=chart]')?.click(), 0); }
  renderLib(); { const k = !fromHash && S.songKey, s = k && lib.find(x => fold(x.title) === k); open(s?.id || S.chart.id || lib[0]?.id); if (song && (fromHash || !S.songKey)) onOpen?.(fold(song.title)); ready = true; } if (fromHash) setTimeout(() => toast('Şarkı eklendi: ' + fromHash.title), 400);
  return {
    get comp() { return comp; }, get stage() { return stageOn; },
    // for the arpeggio: beat 1 of the song in the sound clock, the chord at a moment, its switch (kept with the song) and its strip on the stage
    clock: () => playing && eng.ac && song ? { anchor: playT0 - playPos0 / rate(), bpm: song.bpm } : null,
    chordAt: t => !playing || !rowEls.length || t < playT0 - 0.02 || (!S.chart.auto && manualMute) ? null : parseChord(soloName(symAt(t, 0.002))),
    keep: () => persist(),
    setArp(v) { if (!song) return; if (v) song.arp = 1; else delete song.arp; persist(); },
    arpShown(v) { if (v && soloUi.open) soloUi.hide(); else flowShow(); if (stageOn) highlight(true); },
    frame,
    act(id) {
      if (S.tab !== 'chart') return;
      if (id === 'cplay') { if (!playing) { play(true); toast('\ue001 Başladı'); } }
      else if (id === 'cstop') { if (playing) { play(false); toast('\ue002 Durdu'); } }
    },
    panic() { play(false); comp?.stop(); },
    start() { if (!song) return false; if (!playing) { play(true); toast('\ue001 Başladı'); } return true; },
    openKey(k) { const s = lib.find(x => fold(x.title) === k); if (s && s !== song && !playing && !editing) open(s.id); },
    get lib() { return lib; }, get song() { return song; }, get rowPos() { return rowPos; }, get playing() { return playing; }, addSong, putAuto, dropAuto, open, setShift,
  };
}
