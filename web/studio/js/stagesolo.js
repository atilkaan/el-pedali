// "Solo" on the stage screen: a small strip at the bottom with the tab (bars stand still, a line moves) and a guitar neck, and the window where the tab is pasted or written.
// The tab is kept with the song, only in this browser: song.solo = { t: text, r: row where it starts (null = not set), k: key it is written in }
import { parseTab, moveTab, writeTab, pages, tabLine, tabX, lastAt, neck, neckGeo, neckSpan, OPEN } from './tab.js';
import { transposeSym, pcOf, splitChord, isMinor, KEY_ROOTS } from './chart.js';
import { fold } from './setlists.js';
import { SOLOS } from './solos.js';

const PAGE = new Map(SOLOS.map(([t, u, full]) => [fold(t), { u, full }]));
const EXAMPLE = 'e|---------------------|\nB|--------5--8--5------|\nG|--5--7-----------7---|\nD|---------------------|\nA|---------------------|\nE|---------------------|';

// api: { song(), artist(), save(), rows(), chords(row, bars) → [{ b, name }], pos(row) → bars since that row, playing(), pause(), changed(), flats(), full() }
export function initStageSolo({ S, save, $, esc, toast, eng, api }) {
  let open = false, tab = null, pgs = [], pg = 0, key = '', last = '', demo = null, dims = null;
  const pc = k => pcOf(splitChord(k)?.root || 'C') ?? 0, song = () => api.song();
  // half tones from the written key to what the hand plays now (key change and capo of the song)
  const semis = (k, now = true) => { const s = song(), d = ((pc(s.key) + (now ? s.shift - s.capo : 0) - pc(k)) % 12 + 12) % 12; return d > 6 ? d - 12 : d; };
  // text → what is drawn: frets moved to the key of the song, chord names over the bars
  function build(sol, moved = true) {
    const p = parseTab(sol.t), n = moved ? semis(sol.k) : 0, own = p.bars.flatMap((b, i) => b.c.map(c => ({ b: i + c.p, name: transposeSym(c.sym, n, moved && api.flats()) })));
    const chords = own.length ? own : sol.r == null ? [] : api.chords(sol.r, p.bars.length).map(c => moved ? c : { ...c, name: transposeSym(c.name, -semis(sol.k)) });
    return { bars: moveTab(p.bars, n), chords, bad: p.bad, notes: p.bars.reduce((a, b) => a + b.n.length, 0) };
  }

  // ---------- sound: a plucked string for every note ----------
  const bufs = new Map();
  function pluck(midi, t, len, { soft = false, bent = false } = {}) {
    const ac = eng.ac; if (!ac) return null; let b = bufs.get(midi);
    if (!b) { const sr = ac.sampleRate, n = Math.floor(sr * 1.6), N = Math.max(2, Math.round(sr / (440 * Math.pow(2, (midi - 69) / 12)))), ring = new Float32Array(N).map(() => Math.random() * 2 - 1); b = ac.createBuffer(1, n, sr); const d = b.getChannelData(0); for (let k = 0, p = 0; k < n; k++, p = (p + 1) % N) { const q = (p + 1) % N; d[k] = ring[p]; ring[p] = 0.498 * (ring[p] + ring[q]); } bufs.set(midi, b); }
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = b; if (bent) src.playbackRate.setTargetAtTime(Math.pow(2, 2 / 12), t + 0.06, 0.05);
    g.gain.setValueAtTime(soft ? 0.24 : 0.36, t); g.gain.setTargetAtTime(0, t + Math.max(0.08, len), 0.05); src.connect(g).connect(eng.master); src.start(t); src.stop(t + len + 0.5); return src;
  }
  const barSec = () => 240 / song().bpm;
  function stop() { if (!demo) return; for (const s of demo.src) { try { s.stop(); } catch {} } demo = null; for (const id of ['slPlay', 'sdPlay']) { $(id).innerHTML = '▶ <span>Dinle</span>'; $(id).classList.remove('on'); } key = ''; }
  function listen(where, bars, from, capo) {
    if (demo) { stop(); return; } if (!eng.ac) { toast('Ses başlayamadı'); return; } api.pause();
    const list = bars.flatMap((b, k) => b.n.map(x => ({ ...x, at: k + x.p }))).sort((a, b) => a.at - b.at); if (!list.length) return;
    demo = { where, bars, list, i: list.findIndex(x => x.at >= from), t0: eng.ac.currentTime + 0.12 - from * barSec(), src: [], capo }; if (demo.i < 0) demo.i = 0;
    const b = $(where === 'dlg' ? 'sdPlay' : 'slPlay'); b.innerHTML = '■ <span>Dur</span>'; b.classList.add('on');
  }
  const headOf = () => demo ? (eng.ac.currentTime - demo.t0) / barSec() : -1;
  function pump() {   // called for every picture: notes are handed to the sound card a little ahead
    if (!demo) return; const h = headOf(), sec = barSec(); if (h >= demo.bars.length) { const w = demo.where; stop(); if (w === 'dlg') { dp = 0; paintPreview(); } else pg = 0; return; }
    for (; demo.i < demo.list.length && (demo.list[demo.i].at - h) * sec < 0.25; demo.i++) {
      const x = demo.list[demo.i]; if (x.f < 0) continue; const nx = demo.list.slice(demo.i + 1).find(y => y.s === x.s) || { at: x.at + 0.5 }, any = demo.list.slice(demo.i + 1).find(y => y.at > x.at), end = Math.min(nx.at, any ? any.at + 0.06 : 99);
      const s = pluck(OPEN[x.s] + x.f + demo.capo, Math.max(eng.ac.currentTime, demo.t0 + x.at * sec), Math.min(1.1, (end - x.at) * sec), { soft: x.t === 'h' || x.t === 'p', bent: !!x.b }); if (s) demo.src.push(s);
    }
  }

  // ---------- the strip ----------
  function button() {
    const s = song(), b = $('slBtn'), has = !!s?.solo; b.innerHTML = has ? '🎼 Solo' : '🎼 Solo ekle'; b.className = has ? 'has' + (open ? ' sel' : '') : 'add'; b.ariaLabel = has ? open ? 'Solo şeridini kapat' : 'Solo şeridini aç' : 'Bu şarkıya solo ekle'; if (has) b.setAttribute('aria-expanded', open); else b.removeAttribute('aria-expanded');
  }
  function show(v) {
    if (!v && demo?.where === 'strip') stop(); open = v && !!song()?.solo; $('stSolo').hidden = !open; $('liveStage').classList.toggle('solo', open); button();
    if (open) { pg = 0; layout(); } api.changed();
  }
  function layout() {
    if (!open) return; tab = build(song().solo); const W = Math.min(1240, $('stSolo').clientWidth - 16), wideW = W >= 640, on = S.chart.neck !== false, low = innerHeight < 500, gap = low ? 11 : wideW ? 14 : 12;
    dims = { W, on, gap, wideW, tw: wideW && on ? Math.round(W * 0.6) : W, nw: wideW ? Math.round(W * 0.4) - 12 : W, rows: !wideW && !on ? 2 : 1, fs: gap + (wideW ? 1.5 : 1) };
    $('stSolo').classList.toggle('wide', wideW); $('slNeck').classList.toggle('sel', on); $('slNeck').setAttribute('aria-pressed', on); $('slFret').hidden = !on;
    pgs = pages(tab.bars, dims.tw, wideW); pg = Math.min(pg, Math.max(0, pgs.length - 1)); key = ''; paint();
    $('liveStage').style.setProperty('--soloh', $('stSolo').offsetHeight + 'px');
  }
  const pageOf = h => { const k = Math.floor(h), i = pgs.findIndex(([a, c]) => k >= a && k < a + c); return i < 0 ? 0 : i; };
  function paint() {
    if (!open || !tab || !pgs.length) return; const s = song(), n = tab.bars.length; let head = -1, txt = '';
    if (demo?.where === 'strip') head = Math.max(0, headOf());
    else if (api.playing() && s.solo.r != null) { const p = api.pos(s.solo.r); if (p >= 0 && p < n) head = p; else if (p < 0) { const r = Math.ceil(-p / S.chart.bpl); txt = r <= 1 ? 'birazdan başlıyor' : `${r} satır sonra`; } }
    if (head >= 0) pg = pageOf(head); const [a, c] = pgs[pg]; txt ||= head >= 0 ? `ölçü ${Math.floor(head) + 1} / ${n}` : n > c ? `ölçü ${a + 1}${c > 1 ? '–' + (a + c) : ''} / ${n}` : `${n} ölçü`;
    if ($('slPos').textContent !== txt) $('slPos').textContent = txt;
    const at = head >= 0 ? lastAt(tab.bars, head) : null, k = [pg, at ? at.k + at.p : head >= 0].join('|');
    if (k !== key) {
      key = k; $('slPrev').disabled = !pg; $('slNext').disabled = pg >= pgs.length - 1;
      const o = { w: dims.tw, gap: dims.gap, fs: dims.fs, chords: tab.chords, head }; $('slTab').querySelector('div').innerHTML = tabLine(tab.bars, pgs[pg], o) + (dims.rows > 1 && pgs[pg + 1] ? tabLine(tab.bars, pgs[pg + 1], { ...o, dim: true }) : '');
      if (dims.on) $('slFret').innerHTML = neckNow(a, c, head, at);
    }
    const cur = $('slCur'); cur.hidden = head < 0; if (head >= 0) cur.style.transform = `translateX(${tabX(c, dims.tw, Math.floor(head) - a, head % 1).toFixed(1)}px)`;
  }
  // rings on the neck: standing still every place the hand needs here, moving the sounding note, the next one and the rest small
  function neckNow(a, c, head, at) {
    const all = tab.bars.flatMap(b => b.n).filter(x => x.f >= 0), page = tab.bars.slice(a, a + c).flatMap((b, i) => b.n.map(x => ({ ...x, at: a + i + x.p }))).filter(x => x.f >= 0); let [lo, hi] = neckSpan(all); if (hi - lo > 8) [lo, hi] = neckSpan(page);
    const m = new Map(), put = (x, k) => m.set(x.s + ':' + x.f, { s: x.s, f: x.f, k }); page.forEach(x => put(x, head < 0 ? 'next' : 'dim'));
    if (head >= 0) { const next = page.find(x => x.at > head + 0.002); if (next) page.filter(x => x.at === next.at).forEach(x => put(x, 'next')); if (at) tab.bars[at.k].n.filter(x => x.p === at.p && x.f >= 0).forEach(x => put(x, 'now')); }
    return neck({ lo, hi, w: dims.nw, h: dims.wideW ? $('slTab').offsetHeight || 96 : 84, marks: [...m.values()], id: 'nk' });
  }
  const step = d => { pg = Math.max(0, Math.min(pgs.length - 1, pg + d)); if (demo) { stop(); } paint(); };
  $('slPrev').onclick = () => step(-1); $('slNext').onclick = () => step(1); $('slX').onclick = () => show(false);
  $('slPlay').onclick = () => { if (tab) listen('strip', tab.bars, pgs[pg]?.[0] || 0, song().capo); };
  $('slNeck').onclick = () => { S.chart.neck = S.chart.neck === false; save(); layout(); api.changed(); };
  $('slEdit').onclick = () => dialog(true); $('slBtn').onclick = () => { if (song()?.solo) show(!open); else dialog(true); };
  addEventListener('elpedali-panic', stop);
  addEventListener('resize', () => { clearTimeout(layout.t); layout.t = setTimeout(() => { layout(); if (!$('soloDlg').hidden) paintDialog(); }, 160); });

  // ---------- the window: paste or write ----------
  let was = '', undo = [], same = false, dp = 0, prev = null, NW = 0;
  const NH = 176, area = $('sdText'), draft = () => ({ t: area.value.replace(/\s+$/, ''), r: $('sdRow').value === '' ? null : +$('sdRow').value, k: $('sdKey').value });
  function dialog(v) {
    if (demo) stop(); if (!v) { $('soloDlg').hidden = true; api.full(); return; } const s = song(); if (!s) return; api.pause(); const sol = s.solo, a = api.rows(), guess = a.findIndex(r => /\bsolo\b/i.test(r.section || ''));
    $('sdTitle').textContent = sol ? 'Soloyu düzenle' : 'Solo ekle'; $('sdSong').textContent = s.title; area.value = sol?.t || ''; area.placeholder = EXAMPLE; undo = []; same = false; $('sdSame').classList.remove('sel'); $('sdDel').hidden = !sol; $('sdDel').textContent = 'Sil';
    $('sdRow').innerHTML = '<option value="">Belli değil, elimle açarım</option>' + a.map((r, i) => `<option value="${i}">${i + 1}. satır${r.section && r.section !== 'N' ? ' · ' + esc(r.section) : ''} · ${esc((r.lyric.trim() || r.chords.map(c => c.sym).join(' ')).slice(0, 26))}</option>`).join(''); $('sdRow').value = sol ? sol.r ?? '' : guess < 0 ? '' : guess;
    const m = isMinor(s.key) ? 'm' : '', at = pc(sol?.k || s.key); $('sdKey').innerHTML = KEY_ROOTS.map((_, i) => { const n = transposeSym('C' + m, i, api.flats()); return `<option value="${n}"${i === at ? ' selected' : ''}>${n}${i === pc(s.key) ? ' (orijinal)' : i === ((pc(s.key) + s.shift) % 12 + 12) % 12 ? ' (şu anki)' : ''}</option>`; }).join('');
    const hit = PAGE.get(fold(s.title)), q = 'https://www.google.com/search?q=' + encodeURIComponent(`${s.title} ${api.artist()} gitar solo tab`), site = hit && (/songsterr/.test(hit.u) ? 'Songsterr' : 'Ultimate Guitar');
    $('sdFind').innerHTML = (hit ? `<a class="btn hit" target="_blank" rel="noopener" href="${esc(hit.u)}">🌐 ${hit.full ? 'Tam tab' : 'Solo tabı'}: ${site} ↗</a>` : '') + `<a class="btn" target="_blank" rel="noopener" href="${esc(q)}">${hit ? 'Başka ara' : '🌐 İnternette ara'} ↗</a>`;
    $('sdTip').textContent = hit?.full ? 'Bu sayfada şarkının tamamı var, solosu içinde olabilir. Kopyala, aşağıya yapıştır. Kopyalanmıyorsa alttaki gitara dokunarak yaz.' : 'Bulduğun tabı kopyala, aşağıya yapıştır. Kopyalanmıyorsa alttaki gitara dokunarak yaz.';
    was = JSON.stringify(draft()); dp = 0; $('soloDlg').hidden = false; $('soloDlg').scrollTop = 0; paintDialog(); const f = prev.bars.flatMap(b => b.n.map(x => x.f)).filter(x => x > 0), mid = f.length ? (Math.min(...f) + Math.max(...f)) / 2 : 7; $('sdNeck').scrollLeft = neckGeo(0, 22, NW).mid(Math.round(mid)) - $('sdNeck').clientWidth / 2;
  }
  const close = () => { if (JSON.stringify(draft()) !== was && area.value.trim() && !close.sure) { close.sure = true; setTimeout(() => { close.sure = false; }, 4000); toast('Kaydedilmedi. Kapatmak için ✕’e bir daha bas'); return; } close.sure = false; dialog(false); };
  function paintDialog() { $('sdPrev').hidden = false; prev = build(draft(), false); prev.pages = pages(prev.bars, $('sdPrev').clientWidth || 320, false); paintPreview(); paintNeck(); }
  function paintPreview(head = -1) {
    const P = prev.pages; dp = Math.max(0, Math.min(P.length - 1, dp)); const n = semis(draft().k);
    $('sdPrev').innerHTML = P.length ? tabLine(prev.bars, P[dp], { w: $('sdPrev').clientWidth || 320, gap: 12, fs: 13, chords: prev.chords, head }) : ''; $('sdPrev').hidden = !prev.notes; $('sdPg').hidden = P.length < 2; $('sdPgT').textContent = P.length ? `ölçü ${P[dp][0] + 1}${P[dp][1] > 1 ? '–' + (P[dp][0] + P[dp][1]) : ''} / ${prev.bars.length}` : '';
    $('sdMsg').textContent = prev.notes ? `${prev.bars.length} ölçü, ${prev.notes} nota.${prev.bad ? ' Altı telli olmayan satırlar atlandı.' : ''}${n ? ` Sahnede şarkının tonuna göre ${Math.abs(n)} perde ${n > 0 ? 'yukarı' : 'aşağı'} kayar.` : ''}` : area.value.trim() ? 'Tab bulunamadı. Altı satır olmalı: e|--- B|--- G|--- D|--- A|--- E|---' : ''; $('sdMsg').classList.toggle('no', !prev.notes && !!area.value.trim());
    $('sdPlay').disabled = $('sdSave').disabled = !prev.notes;
  }
  function paintNeck() {
    NW = Math.max($('sdNeck').clientWidth, 1080); const l = prev.bars.map((b, k) => ({ k, b })).filter(x => x.b.n.length).at(-1), p = l && l.b.n.at(-1).p, m = new Map(), put = (x, k) => x.f >= 0 && m.set(x.s + ':' + x.f, { s: x.s, f: x.f, k });
    prev.bars.slice(-2).forEach(b => b.n.forEach(x => put(x, 'dim'))); if (l) l.b.n.filter(x => x.p === p).forEach(x => put(x, 'now')); const y = $('sdNeck').scrollLeft; $('sdNeck').innerHTML = neck({ lo: 0, hi: 22, w: NW, h: NH, marks: [...m.values()], id: 'nd', tap: true }); $('sdNeck').scrollLeft = y;
  }
  const change = (note, o) => { undo.push(area.value); if (undo.length > 200) undo.shift(); area.value = writeTab(area.value, note, o); area.scrollTop = area.scrollHeight; area.scrollLeft = area.scrollWidth; prev = build(draft(), false); prev.pages = pages(prev.bars, $('sdPrev').clientWidth || 320, false); dp = 999; paintPreview(); paintNeck(); };
  $('sdNeck').onclick = e => {
    const r = $('sdNeck').firstElementChild.getBoundingClientRect(), x = e.clientX - r.left, H = NH - 13, pad = H / 12, s = Math.max(0, Math.min(5, Math.round((e.clientY - r.top - pad) / ((H - 2 * pad) / 5)))), f = neckGeo(0, 22, NW).fret(x);
    if (demo) stop(); change({ s, f }, { same }); if (same) { same = false; $('sdSame').classList.remove('sel'); } if (eng.ac?.state === 'running') pluck(OPEN[s] + f, eng.ac.currentTime + 0.01, 0.7);
  };
  $('sdRest').onclick = () => change(null); $('sdBar').onclick = () => { if (area.value.trim()) change(null, { bar: true }); }; $('sdSame').onclick = () => { same = !same; $('sdSame').classList.toggle('sel', same); if (same) toast('Sıradaki nota öncekiyle birlikte çalar'); };
  $('sdUndo').onclick = () => { if (!undo.length) { toast('Geri alınacak bir şey yok'); return; } area.value = undo.pop(); dp = 999; paintDialog(); };
  area.oninput = () => { if (demo) stop(); clearTimeout(area.t); area.t = setTimeout(() => { dp = 0; paintDialog(); }, 200); }; area.onpaste = () => undo.push(area.value); $('sdRow').onchange = $('sdKey').onchange = () => paintDialog();
  $('sdPgA').onclick = () => { dp--; paintPreview(); }; $('sdPgB').onclick = () => { dp++; paintPreview(); };
  $('sdPlay').onclick = () => { paintDialog(); if (!demo) $('sdPrev').scrollIntoView({ block: 'center', behavior: 'smooth' }); listen('dlg', prev.bars, prev.pages[dp]?.[0] || 0, 0); }; $('sdX').onclick = close;
  $('sdSave').onclick = () => { paintDialog(); if (!prev.notes) return; song().solo = draft(); api.save(); dialog(false); show(true); toast('Solo kaydedildi'); };
  $('sdDel').onclick = () => { if (!close.del) { close.del = true; $('sdDel').textContent = 'Emin misin?'; setTimeout(() => { close.del = false; $('sdDel').textContent = 'Sil'; }, 3500); return; } close.del = false; delete song().solo; api.save(); dialog(false); show(false); toast('Solo silindi'); };
  addEventListener('keydown', e => { if ($('soloDlg').hidden) return; if (e.key === 'Escape') { close(); e.preventDefault(); e.stopImmediatePropagation(); } else if (!e.target.closest?.('textarea,select')) e.stopImmediatePropagation(); }, true);

  // the button glows a little when the solo is about to come and the strip is closed
  function glow() { const s = song(), b = $('slBtn'); let v = false; if (s?.solo && s.solo.r != null && !open && api.playing()) { const p = api.pos(s.solo.r); v = p < 0 && p >= -2; } if (b.classList.contains('soon') !== v) b.classList.toggle('soon', v); }
  return {
    get open() { return open; }, get busy() { return !$('soloDlg').hidden; }, hide() { show(false); },
    // every picture while the stage is open
    frame() {
      if (demo?.where === 'strip' && api.playing()) stop(); pump(); if (!this.busy) { if (open) paint(); glow(); return; } if (!demo) return;
      const h = Math.max(0, headOf()), i = prev.pages.findIndex(([a, c]) => h >= a && h < a + c), at = lastAt(prev.bars, h), k = i + '|' + (at ? at.k + at.p : ''); if (i >= 0 && k !== last) { last = k; dp = i; paintPreview(h); }
    },
    song() { stop(); $('soloDlg').hidden = true; show(false); },   // another song, or the stage opens or closes: the strip waits for the user
    refresh() { button(); layout(); },                              // another key or capo
  };
}
