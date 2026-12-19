// Şarkı sekmesi: akor sayfası (yapıştır / içe aktar), transpoze, kapo, tempoya bağlı otomatik kaydırma,
// Solo + davul kurulumu. Şarkılar yalnızca bu tarayıcıda (localStorage) saklanır.
import { parseChart, detectKey, transposeSym, preferFlats, isMinor, layoutChords, uniqueSeq, pcOf, splitChord, KEY_ROOTS } from './chart.js';
import { parseChord } from './solo.js';
import { PATTERNS } from './drums.js';

const LIB = 'elpedali-songs';
const loadLib = () => { try { return JSON.parse(localStorage.getItem(LIB) || '[]'); } catch { return []; } };

export function initSongPage({ S, save, eng, $, esc, toast, solo }) {
  S.chart = { id: '', size: 18, bpl: 2, drums: true, solo: true, ...S.chart };
  let lib = loadLib(), song = null, parsed = null, rowEls = [], rowPos = 0, playing = false, lastT = 0, curRow = -1, curChord = -1, cells = [];
  const persist = () => { try { localStorage.setItem(LIB, JSON.stringify(lib)); } catch { toast('Kaydedilemedi'); } };
  const flatsOn = () => song.flats === 'b' ? true : song.flats === '#' ? false : preferFlats(transposeSym(song.key, song.shift));
  const shown = sym => transposeSym(sym, song.shift - song.capo, flatsOn());   // chord shape to fret
  const sounding = sym => transposeSym(sym, song.shift, flatsOn());            // what is actually heard
  const soloName = sym => { const s = sounding(sym); if (parseChord(s)) return s; const c = splitChord(s); return c ? c.root + (isMinor(s) ? 'm' : '') : s; };

  // ---------- link → chord sheet ----------
  // Direct fetch rarely works (no CORS header on the site). r.jina.ai can return the raw HTML with CORS enabled.
  const PROXIES = [
    { n: 'doğrudan', f: (u, signal) => fetch(u, { credentials: 'omit', signal }) },
    { n: 'r.jina.ai', f: (u, signal) => fetch('https://r.jina.ai/' + u, { credentials: 'omit', signal, headers: { 'X-Return-Format': 'html' } }) },
    { n: 'allorigins', f: (u, signal) => fetch('https://api.allorigins.win/raw?url=' + encodeURIComponent(u), { credentials: 'omit', signal }) },
  ];
  async function fetchHtml(url, onTry) {
    let last = '';
    for (let i = 0; i < PROXIES.length; i++) {
      onTry?.(i, PROXIES[i].n);
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
      try {
        const r = await PROXIES[i].f(url, ac.signal); if (!r.ok) throw new Error(PROXIES[i].n + ' HTTP ' + r.status);
        const h = await r.text(); if (/<pre[\s>]/i.test(h)) return h; last = PROXIES[i].n + ': sayfada akor bulunamadı';
      } catch (e) { last = e.name === 'AbortError' ? PROXIES[i].n + ' zaman aşımı' : e.name === 'TypeError' ? PROXIES[i].n + ' ulaşılamadı' : e.message; } finally { clearTimeout(t); }
    }
    throw new Error(last);
  }
  function extractSheet(html) {
    html = html.replace(/<br\s*\/?>[ \t]*\r?\n?/gi, '\n');
    const d = new DOMParser().parseFromString(html, 'text/html'), pres = [...d.querySelectorAll('pre')];
    const pre = d.querySelector('pre.chords') || pres.sort((a, b) => b.textContent.length - a.textContent.length)[0]; if (!pre) return null;
    return { ...splitTitle(d.querySelector('meta[property="og:title"]')?.content || d.title || ''), text: pre.textContent.replace(/\r/g, ''), key: pre.dataset.key || '' };
  }
  function splitTitle(raw) {
    const name = raw.replace(/\s*[-–|]\s*(akor|akorları|chords?)\b.*$/i, '').replace(/\s*\(.*?\)\s*$/, '').trim(), m = /^(.+?)\s+[-–]\s+(.+)$/.exec(name);
    return m ? { artist: m[1], title: m[2] } : { artist: '', title: name };
  }
  // Bookmarklet: runs on the chord page, sends title + chord text to this app through the URL hash.
  const appUrl = () => location.origin + location.pathname;
  const bookmarklet = () => `javascript:(()=>{var p=document.querySelector('pre.chords')||document.querySelector('pre');if(!p){alert('Bu sayfada akor bulunamadı');return}var d={t:document.title,k:p.dataset.key||'',x:p.innerText};window.open(${JSON.stringify(appUrl())}+'#song='+encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(d))))))})()`;
  function importHash() {
    const m = /^#song=(.+)$/.exec(location.hash); if (!m) return null;
    history.replaceState(null, '', location.pathname + location.search);
    try { const d = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1]))))), t = splitTitle(d.t || ''); return addSong(t.title, t.artist, d.x, d.k); } catch { toast('Yer imi verisi okunamadı'); return null; }
  }
  async function addFromUrl() {
    const url = $('chUrl').value.trim(), msg = $('chFetchMsg'); if (!/^https?:\/\//i.test(url)) { msg.textContent = 'Geçerli bir link yapıştır (https://…).'; return; }
    $('chFetch').disabled = true;
    try {
      const html = await fetchHtml(url, (i, n) => { msg.textContent = i ? `Doğrudan çekilemedi, ${n} deneniyor…` : 'Sayfa çekiliyor…'; });
      const x = extractSheet(html); if (!x) throw new Error('akor metni bulunamadı');
      const s = addSong(x.title, x.artist, x.text, x.key); if (!s) throw new Error('akor bulunamadı');
      $('chUrl').value = ''; msg.textContent = `Eklendi: ${s.title} — ton ${s.key}`; $('chAddBox').open = false; open(s.id); toast('Şarkı eklendi: ' + s.title);
    } catch (e) { msg.textContent = `Çekilemedi (${e.message}). Aşağıdaki “elle yapıştır” kutusunu kullanabilirsin.`; $('chBmBox').open = true; $('chManual').open = true; }
    $('chFetch').disabled = false;
  }
  $('chFetch').onclick = addFromUrl; $('chUrl').onkeydown = e => { if (e.key === 'Enter') addFromUrl(); };

  // ---------- library ----------
  function renderLib() {
    $('chSong').innerHTML = lib.map(s => `<option value="${s.id}">${esc(s.title)}${s.artist ? ' – ' + esc(s.artist) : ''}</option>`).join('') || '<option value="">(şarkı yok — aşağıdan ekle)</option>';
    $('chSong').value = S.chart.id;
  }
  function addSong(title, artist, text, keyIn) {
    if (/<pre[\s>]/i.test(text)) { const d = new DOMParser().parseFromString(text, 'text/html'); text = (d.querySelector('pre.chords,pre') || d.body).innerText || d.body.textContent; }
    const { seq } = parseChart(text); if (!seq.length) { toast('Akor bulunamadı'); return null; }
    const key = splitChord(keyIn || '') ? keyIn : detectKey(seq);
    const s = { id: 's' + Date.now().toString(36), title: title || 'Adsız', artist: artist || '', text, key, shift: 0, capo: 0, flats: 'auto', bpm: 100, pattern: 'rock' };
    lib.push(s); persist(); return s;
  }
  function open(id) {
    song = lib.find(s => s.id === id) || lib[0] || null; S.chart.id = song?.id || ''; save(); renderLib();
    $('chMain').hidden = !song; if (!song) return;
    parsed = parseChart(song.text); rowPos = 0; curRow = -1; playing = false; syncPlayBtn();
    renderBody(); renderControls(); applyTempo(); sendSolo();
  }

  // ---------- rendering ----------
  function renderBody() {
    const h = [];
    parsed.rows.forEach((r, i) => {
      if (r.gap || r.section) h.push(`<div class="chsec">${r.section ? esc(r.section) : ''}</div>`);
      const c = layoutChords(r.chords, shown);
      let line = '', pos = 0;
      c.forEach((x, k) => { line += ' '.repeat(Math.max(0, x.col - pos)) + `<b data-r="${i}" data-k="${k}" data-sym="${esc(r.chords[k].sym)}">${esc(x.name)}</b>`; pos = x.col + x.len; });
      h.push(`<div class="chrow" data-r="${i}">${r.chords.length ? `<div class="chl">${line}</div>` : ''}${r.lyric ? `<div class="chy">${esc(r.lyric)}</div>` : ''}</div>`);
    });
    $('chBody').innerHTML = h.join('') || '<p class="small">Boş</p>'; $('chBody').style.fontSize = S.chart.size + 'px';
    rowEls = [...$('chBody').querySelectorAll('.chrow')]; cells = parsed.rows.map(r => layoutChords(r.chords, shown));
    const u = uniqueSeq(parsed.seq, sounding);
    $('chStrip').innerHTML = uniqueSeq(parsed.seq).map(o => `<button data-sym="${esc(o)}">${esc(shown(o))}</button>`).join('');
    $('chInfo').textContent = `${parsed.rows.length} satır · akorlar: ${u.join(' ')}`;
    curRow = -1;
  }
  function renderControls() {
    const sk = transposeSym(song.key, song.shift, flatsOn());
    $('chKeyNow').textContent = sk; $('chOrig').textContent = `Orijinal ton: ${song.key}`;
    const minor = isMinor(song.key), fl = flatsOn();
    $('chKeySel').innerHTML = Array.from({ length: 12 }, (_, i) => { const n = transposeSym(song.key, i, fl); return `<option value="${i}">${n}${i === 0 ? ' (orijinal)' : ''}</option>`; }).join('');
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
    const prog = uniqueSeq(parsed.seq, soloName), key = transposeSym(song.key, song.shift, flatsOn()), pc = pcOf(splitChord(key).root);
    solo.setup(prog.join(' '), isMinor(key) ? 'minpenta' : 'majpenta', String(pc));
  }
  function applyTempo() {
    if (!song) return; $('bpm').value = $('bpmNum').value = song.bpm; $('bpm').dispatchEvent(new Event('input'));
    if (eng.drums && PATTERNS[song.pattern]) { eng.drums.pattern = song.pattern; S.pattern = song.pattern; document.querySelectorAll('#patterns button').forEach(b => b.classList.toggle('sel', b.dataset.pt === song.pattern)); }
  }

  // ---------- transport / follow ----------
  const rate = () => song.bpm / 60 / (4 * S.chart.bpl); // rows per second
  function syncPlayBtn() { $('chPlay').textContent = playing ? '❚❚ Dur' : '▶ Başlat'; $('chPlay').classList.toggle('on', playing); }
  function play(on) {
    if (!song) return; playing = on; lastT = performance.now(); syncPlayBtn();
    if (S.chart.drums && eng.drums && !eng.ac?.suspended) { if (on && !eng.drums.running) $('drPlay').click(); else if (!on && eng.drums.running) $('drPlay').click(); }
  }
  function highlight(force) {
    if (!song || !rowEls.length) return;
    const i = Math.max(0, Math.min(rowEls.length - 1, Math.floor(rowPos))), f = Math.min(1, rowPos - i);
    if (i !== curRow || force) { rowEls[curRow]?.classList.remove('on'); rowEls[i].classList.add('on'); curRow = i; curChord = -1; }
    const cs = cells[i] || []; const L = Math.max(1, ...cs.map(c => c.col + c.len), (parsed.rows[i].lyric || '').length);
    let k = -1; cs.forEach((c, j) => { if (c.col / L <= f + 0.02) k = j; });
    if (k !== curChord) { rowEls[i].querySelectorAll('b').forEach((b, j) => b.classList.toggle('now', j === k)); curChord = k; }
    const box = $('chBody'), el = rowEls[i], nxt = rowEls[i + 1] || el, y = el.offsetTop + (nxt.offsetTop - el.offsetTop) * f;
    if (S.tab === 'chart') box.scrollTop += (y - box.clientHeight * 0.3 - box.scrollTop) * 0.2;
  }
  function frame(now) {
    if (!song) return;
    if (playing) { const dt = Math.min(1.5, (now - lastT) / 1000); lastT = now; rowPos += dt * rate(); if (rowPos >= rowEls.length) { rowPos = rowEls.length - 0.001; play(false); toast('Şarkı bitti'); } }
    if (S.tab === 'chart') highlight(false);
  }

  // ---------- events ----------
  $('chSong').onchange = e => open(e.target.value);
  $('chBody').onclick = e => {
    const b = e.target.closest('b'), r = e.target.closest('.chrow');
    if (b) { solo?.chord(soloName(b.dataset.sym)); }
    if (r) { rowPos = +r.dataset.r; highlight(true); }
  };
  $('chStrip').onclick = e => { const b = e.target.closest('button'); if (b) solo?.chord(soloName(b.dataset.sym)); };
  $('chMinus').onclick = () => song && setShift(song.shift - 1); $('chPlus').onclick = () => song && setShift(song.shift + 1);
  $('chKeySel').onchange = e => setShift(+e.target.value);
  $('chCapo').onchange = e => { song.capo = +e.target.value; persist(); rerender(); };
  $('chFlat').onchange = e => { song.flats = e.target.value; persist(); rerender(); };
  $('chBpm').onchange = e => { song.bpm = Math.max(50, Math.min(220, +e.target.value || 100)); persist(); renderControls(); applyTempo(); };
  $('chPat').innerHTML = Object.entries(PATTERNS).map(([k, p]) => `<option value="${k}">${p.name}</option>`).join('');
  $('chPat').onchange = e => { song.pattern = e.target.value; persist(); applyTempo(); };
  $('chBars').oninput = e => { S.chart.bpl = +e.target.value; $('chBarsV').textContent = S.chart.bpl; save(); };
  $('chSize').oninput = e => { S.chart.size = +e.target.value; $('chBody').style.fontSize = S.chart.size + 'px'; save(); };
  $('chDr').onchange = e => { S.chart.drums = e.target.checked; save(); };
  $('chSolo').onchange = e => { S.chart.solo = e.target.checked; save(); sendSolo(); };
  $('chPlay').onclick = () => play(!playing);
  $('chRew').onclick = () => { rowPos = 0; highlight(true); $('chBody').scrollTop = 0; };
  $('chSave').onclick = () => {
    const s = addSong($('chTitle').value.trim(), $('chArtist').value.trim(), $('chText').value, $('chKeyIn').value.trim()); if (!s) return;
    $('chText').value = $('chTitle').value = $('chArtist').value = $('chKeyIn').value = ''; $('chAddBox').open = false; open(s.id); toast('Şarkı eklendi: ' + s.title);
  };
  $('chDel').onclick = () => { if (!song || !confirm(`“${song.title}” silinsin mi?`)) return; lib = lib.filter(s => s.id !== song.id); persist(); play(false); open(lib[0]?.id); };

  $('chBm').href = bookmarklet();
  const fromHash = importHash(); if (fromHash) { S.chart.id = fromHash.id; save(); setTimeout(() => document.querySelector('[data-t=chart]')?.click(), 0); }
  renderLib(); open(S.chart.id || lib[0]?.id); if (fromHash) setTimeout(() => toast('Şarkı eklendi: ' + fromHash.title), 400);
  return {
    frame,
    onGesture(lab, g) { if (S.tab !== 'chart') return false; if (g === 'fist') { play(!playing); toast(playing ? 'Başladı' : 'Durdu'); return true; } return false; },
    get song() { return song; }, get rowPos() { return rowPos; }, get playing() { return playing; }, addSong, open, setShift,
  };
}
