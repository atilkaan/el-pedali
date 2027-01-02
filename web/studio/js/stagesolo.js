// "Solo" on the stage screen: a small strip at the bottom with the tab (bars stand still, a line moves) and a guitar neck, and the window where the tab is pasted or written.
// The tab is kept with the song, only in this browser: song.solo = { t: text, r: row where it starts (null = not set), k: key it is written in }
import { parseTab, moveTab, pages, tabLine, tabHit, tabX, lastAt, neck, neckGeo, neckRows, neckSpan, aside, stepsOf, order, clean, onlyTab, OPEN } from './tab.js';
import * as E from './tabedit.js';
import { transposeSym, pcOf, splitChord, isMinor, KEY_ROOTS } from './chart.js';
import { fold } from './setlists.js';
import { SOLOS } from './solos.js';
import { findTabs, getTab, isTabUrl } from './tabweb.js';
import { AIS, PARTS, load as aiLoad, keep as aiKeep, forget, findSolo, fits } from './ai.js';

const PAGE = new Map(SOLOS.map(([t, u, full]) => [fold(t), { u, full }]));
const EXAMPLE = 'e|---------------------|\nB|--------5--8--5------|\nG|--5--7-----------7---|\nD|---------------------|\nA|---------------------|\nE|---------------------|';

// api: { song(), artist(), save(), rows(), chords(row, bars) → [{ b, name }], pos(row) → bars since that row, playing(), pause(), changed(), flats(), full() }
export function initStageSolo({ S, save, $, esc, toast, eng, api }) {
  let open = false, tab = null, pgs = [], pg = 0, key = '', last = '', demo = null, dims = null, neckOn = false, steps = [], si = -1;   // the neck comes closed every time; si: the step chosen by hand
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
  function stop() { if (!demo) return; for (const s of demo.src) { try { s.stop(); } catch {} } demo = null; for (const id of ['slPlay', 'sdPlay']) { $(id).innerHTML = '\ue001 <span>Dinle</span>'; $(id).classList.remove('on'); } key = ''; }
  function listen(where, bars, from, capo) {
    if (demo) { stop(); return; } if (!eng.ac) { toast('Ses başlayamadı'); return; } api.pause();
    const list = bars.flatMap((b, k) => b.n.map(x => ({ ...x, at: k + x.p }))).sort((a, b) => a.at - b.at); if (!list.length) return;
    demo = { where, bars, list, i: list.findIndex(x => x.at >= from), t0: eng.ac.currentTime + 0.12 - from * barSec(), src: [], capo }; if (demo.i < 0) demo.i = 0;
    const b = $(where === 'dlg' ? 'sdPlay' : 'slPlay'); b.innerHTML = '\ue002 <span>Dur</span>'; b.classList.add('on');
  }
  const headOf = () => demo ? (eng.ac.currentTime - demo.t0) / barSec() : -1;
  function pump() {   // called for every picture: notes are handed to the sound card a little ahead
    if (!demo) return; const h = headOf(), sec = barSec(); if (h >= demo.bars.length) { const w = demo.where; stop(); if (w === 'dlg') paint2(); else pg = 0; return; }
    for (; demo.i < demo.list.length && (demo.list[demo.i].at - h) * sec < 0.25; demo.i++) {
      const x = demo.list[demo.i]; if (x.f < 0) continue; const nx = demo.list.slice(demo.i + 1).find(y => y.s === x.s) || { at: x.at + 0.5 }, any = demo.list.slice(demo.i + 1).find(y => y.at > x.at), end = Math.min(nx.at, any ? any.at + 0.06 : 99);
      const s = pluck(OPEN[x.s] + x.f + demo.capo, Math.max(eng.ac.currentTime, demo.t0 + x.at * sec), Math.min(1.1, (end - x.at) * sec), { soft: x.t === 'h' || x.t === 'p', bent: !!x.b }); if (s) demo.src.push(s);
    }
  }

  // ---------- the strip ----------
  function button() {
    const s = song(), b = $('slBtn'), has = !!s?.solo; b.firstElementChild.textContent = has ? 'Solo' : 'Solo ekle'; b.className = 'dtab koyu ' + (has ? 'has' + (open ? ' sel' : '') : 'add'); b.ariaLabel = has ? open ? 'Solo şeridini kapat' : 'Solo şeridini aç' : 'Bu şarkıya solo ekle'; if (has) b.setAttribute('aria-expanded', open); else b.removeAttribute('aria-expanded');
  }
  function show(v) {
    if (!v && demo?.where === 'strip') stop(); open = v && !!song()?.solo; $('stSolo').hidden = !open; $('liveStage').classList.toggle('solo', open); button();
    neckOn = false; si = -1; if (open) { pg = 0; layout(); } api.changed();
  }
  function layout() {
    if (!open) return; tab = build(song().solo); const W = Math.min(1240, $('stSolo').clientWidth - 16), wideW = W >= 640, on = neckOn, low = innerHeight < 500, gap = low ? 11 : wideW ? 14 : 12;
    dims = { W, on, gap, wideW, tw: wideW && on ? Math.round(W * 0.6) : W, nw: wideW ? Math.round(W * 0.4) - 12 : W, rows: !wideW && !on ? 2 : 1, fs: gap + (wideW ? 1.5 : 1) };
    $('stSolo').classList.toggle('wide', wideW); $('slNeck').classList.toggle('sel', on); $('slNeck').setAttribute('aria-pressed', on); $('slFret').hidden = !on;
    steps = stepsOf(tab.bars.flatMap((b, k) => b.n.map(x => ({ ...x, at: k + x.p })))); pgs = pages(tab.bars, dims.tw, wideW); pg = Math.min(pg, Math.max(0, pgs.length - 1)); key = ''; paint();
    $('liveStage').style.setProperty('--soloh', $('stSolo').offsetHeight + 'px');
  }
  const pageOf = h => { const k = Math.floor(h), i = pgs.findIndex(([a, c]) => k >= a && k < a + c); return i < 0 ? 0 : i; };
  function paint() {
    if (!open || !tab || !pgs.length) return; const s = song(), n = tab.bars.length; let head = -1, txt = '';
    if (demo?.where === 'strip') head = Math.max(0, headOf());
    else if (api.playing() && s.solo.r != null) { const p = api.pos(s.solo.r); if (p >= 0 && p < n) head = p; else if (p < 0) { const r = Math.ceil(-p / S.chart.bpl); txt = r <= 1 ? 'birazdan başlıyor' : `${r} satır sonra`; } }
    if (head >= 0) pg = pageOf(head); const [a, c] = pgs[pg]; if (head < 0 && dims.on && (si < 0 || !steps[si] || steps[si].at < a || steps[si].at >= a + c)) si = firstOf(); if (head < 0 && dims.on && steps[si]) txt ||= `nota ${si + 1} / ${steps.length}`; txt ||= head >= 0 ? `ölçü ${Math.floor(head) + 1} / ${n}` : n > c ? `ölçü ${a + 1}${c > 1 ? '–' + (a + c) : ''} / ${n}` : `${n} ölçü`;
    if ($('slPos').textContent !== txt) $('slPos').textContent = txt;
    const at = head >= 0 ? lastAt(tab.bars, head) : null, k = [pg, at ? at.k + at.p : head >= 0, si].join('|');
    if (k !== key) {
      key = k; $('slPrev').disabled = !pg; $('slNext').disabled = pg >= pgs.length - 1;
      const o = { w: dims.tw, gap: dims.gap, fs: dims.fs, chords: tab.chords, head, sel: head < 0 && steps[si] ? { k: Math.floor(steps[si].at), p: steps[si].n[0].p } : null }; $('slTab').querySelector('div').innerHTML = tabLine(tab.bars, pgs[pg], o) + (dims.rows > 1 && pgs[pg + 1] ? tabLine(tab.bars, pgs[pg + 1], { ...o, dim: true }) : '');
      if (dims.on) $('slFret').innerHTML = neckNow(a, c, head, at);
    }
    const cur = $('slCur'); cur.hidden = head < 0; if (head >= 0) cur.style.transform = `translateX(${tabX(c, dims.tw, Math.floor(head) - a, head % 1).toFixed(1)}px)`;
  }
  const firstOf = () => { const [a, c] = pgs[pg] || [0, 0]; return steps.findIndex(x => x.at >= a && x.at < a + c); };
  // the neck shows the order: where the finger is, an arrow to the next note in full colour, the one after it hollow, the others as dots
  function neckNow(a, c, head, at) {
    const all = tab.bars.flatMap(b => b.n).filter(x => x.f >= 0), from = Math.max(0, steps.findIndex(x => x.at >= a)), to = steps.findIndex(x => x.at >= a + c), part = steps.slice(from, to < 0 ? undefined : to + 2); let [lo, hi] = neckSpan(all); if (hi - lo > 8) [lo, hi] = neckSpan(part.flatMap(x => x.n));
    const i = head < 0 ? si - from : at ? part.findIndex(x => Math.abs(x.at - at.k - at.p) < 1e-6) : -1; return neck({ lo, hi, w: dims.nw, h: dims.wideW ? $('slTab').offsetHeight || 96 : 104, ...order(part, i), id: 'nk' });
  }
  const step = d => { pg = Math.max(0, Math.min(pgs.length - 1, pg + d)); si = neckOn ? firstOf() : -1; if (demo) { stop(); } paint(); };
  const ring = list => { if (eng.ac?.state === 'running') for (const x of list) if (x.f >= 0) pluck(OPEN[x.s] + x.f + (song()?.capo || 0), eng.ac.currentTime + 0.01, 0.7); };
  // by hand, before the song: a tap on the neck goes one note on, a tap on a number goes to that note
  const toStep = i => { if (demo?.where === 'strip') stop(); if (api.playing() || !steps.length) return; si = (i + steps.length) % steps.length; pg = pageOf(steps[si].at); ring(steps[si].n); paint(); };
  $('slFret').onclick = () => toStep(si + 1);
  $('slTab').onclick = e => { const svg = e.target.closest('svg'); if (!svg || !dims) return; const r = svg.getBoundingClientRect(), page = pgs[pg + [...svg.parentNode.children].indexOf(svg)], h = page && tabHit(tab.bars, page, { w: dims.tw, gap: dims.gap, fs: dims.fs }, e.clientX - r.left, e.clientY - r.top); if (h?.n) toStep(steps.findIndex(x => Math.abs(x.at - h.k - h.n.p) < 1e-6)); };
  $('slPrev').onclick = () => step(-1); $('slNext').onclick = () => step(1); $('slX').onclick = () => show(false);
  $('slPlay').onclick = () => { if (tab) listen('strip', tab.bars, pgs[pg]?.[0] || 0, song().capo); };
  $('slNeck').onclick = () => { neckOn = !neckOn; si = neckOn ? firstOf() : -1; layout(); api.changed(); };
  $('slEdit').onclick = () => dialog(true); $('slBtn').onclick = () => { if (song()?.solo) show(!open); else dialog(true); };
  addEventListener('elpedali-panic', stop);
  addEventListener('resize', () => { clearTimeout(layout.t); layout.t = setTimeout(() => { layout(); if (!$('soloDlg').hidden) { reread(); paint2({ turn: false }); } }, 160); });

  // ---------- the window: paste or write, then change every single note ----------
  const TIP = 'Gelen tabda yalnız soloyu bırak, gerisini sil. Ya da alttaki sapa dokunarak kendin yaz.';
  let web = {}, was = '', undo = [], same = false, dp = 0, prev = null, NW = 0, cur = null, hands = [], drag = null, tapped = null, onNote = false, lastText = '', due = null, typed = null;
  const NH = 198, area = $('sdText'), fret = $('sdNeck'), wood = fret.querySelector('.nks'), grips = fret.querySelector('.nkh'), draft = () => ({ t: area.value.replace(/\s+$/, ''), r: $('sdRow').value === '' ? null : +$('sdRow').value, k: $('sdKey').value });
  function dialog(v) {
    if (demo) stop(); if (!v) { $('soloDlg').hidden = true; api.full(); return; } const s = song(); if (!s) return; api.pause(); const sol = s.solo, a = api.rows(), guess = a.findIndex(r => /\bsolo\b/i.test(r.section || ''));
    $('sdTitle').textContent = sol ? 'Soloyu düzenle' : 'Solo ekle'; $('sdSong').textContent = s.title; area.value = sol?.t || ''; area.placeholder = EXAMPLE; lastText = area.value; undo = []; cur = null; tapped = null; together(false); $('sdDel').hidden = !sol; $('sdDel').textContent = 'Soloyu sil';
    $('sdRow').innerHTML = '<option value="">Belli değil, elimle açarım</option>' + a.map((r, i) => `<option value="${i}">${i + 1}. satır${r.section && r.section !== 'N' ? ' · ' + esc(r.section) : ''} · ${esc((r.lyric.trim() || r.chords.map(c => c.sym).join(' ')).slice(0, 26))}</option>`).join(''); $('sdRow').value = sol ? sol.r ?? '' : guess < 0 ? '' : guess;
    const m = isMinor(s.key) ? 'm' : '', at = pc(sol?.k || s.key); $('sdKey').innerHTML = KEY_ROOTS.map((_, i) => { const n = transposeSym('C' + m, i, api.flats()); return `<option value="${n}"${i === at ? ' selected' : ''}>${n}${i === pc(s.key) ? ' (orijinal)' : i === ((pc(s.key) + s.shift) % 12 + 12) % 12 ? ' (şu anki)' : ''}</option>`; }).join('');
    const hit = PAGE.get(fold(s.title)), q = 'https://www.google.com/search?q=' + encodeURIComponent(`${s.title} ${api.artist()} gitar solo tab`), site = hit && (/songsterr/.test(hit.u) ? 'Songsterr' : 'Ultimate Guitar');
    $('sdFind').innerHTML = `<button id="sdGet"></button><div class="sdai"><select id="sdPart" aria-label="Hangi solo">${Object.entries(PARTS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select><button id="sdAi"></button><button id="sdAiSet" aria-label="Yapay zekâ ve anahtar" title="Yapay zekâ ve anahtar">\ue02a</button></div><button id="sdPaste">\ue008 Kopyaladığım</button>` + (hit && site === 'Songsterr' ? `<a class="btn hit" target="_blank" rel="noopener" href="${esc(hit.u)}">${site} \ue016</a>` : '') + `<a class="btn" target="_blank" rel="noopener" href="${esc(q)}">Google \ue016</a>`;
    web = { l: null, i: 0 }; getLabel(); aiLabel(); $('sdKeyBox').hidden = true; $('sdAi').onclick = fromAi; $('sdAiSet').onclick = () => { if ($('sdKeyBox').hidden) aiBox(); else $('sdKeyBox').hidden = true; }; $('sdPart').value = !sol && $('sdRow').value === '0' ? 'intro' : 'main'; $('sdGet').onclick = () => fromWeb(); $('sdPaste').onclick = fromClip; $('sdTip').textContent = TIP;
    was = JSON.stringify(draft()); dp = 0; $('soloDlg').hidden = false; $('soloDlg').scrollTop = 0; reread(); cur = E.curOf(prev.t.notes[0]); paint2({ turn: false }); const f = prev.bars.flatMap(b => b.n.map(x => x.f)).filter(x => x > 0), mid = f.length ? (Math.min(...f) + Math.max(...f)) / 2 : 7; fret.scrollLeft = neckGeo(0, 22, NW).mid(Math.round(mid)) - fret.clientWidth / 2;
  }
  const close = () => { if (JSON.stringify(draft()) !== was && area.value.trim() && !close.sure) { close.sure = true; setTimeout(() => { close.sure = false; }, 4000); toast('Kaydedilmedi. Kapatmak için \ue005’e bir daha bas'); return; } close.sure = false; dialog(false); };
  const PIC = () => ({ w: $('sdPrev').clientWidth || $('soloDlg').clientWidth - 26, gap: 17, fs: 15 });
  function reread() { $('sdPrev').hidden = false; prev = build(draft(), false); prev.t = E.read(draft().t); prev.pages = pages(prev.bars, PIC().w, false); }
  // the tab as a picture: big numbers to tap
  function paintPreview(head = -1) {
    const P = prev.pages, at = E.placeOf(prev.t, cur), n = semis(draft().k), note = cur?.kind === 'note'; dp = Math.max(0, Math.min(P.length - 1, dp));
    $('sdPrev').innerHTML = P.length ? tabLine(prev.bars, P[dp], { ...PIC(), chords: prev.chords, head, sel: at && note ? { ...at, s: cur.s } : null, cur: at && !note ? at : null }) : ''; $('sdPrev').hidden = !prev.bars.length; $('sdPg').hidden = P.length < 2; $('sdPgA').disabled = !dp; $('sdPgB').disabled = dp >= P.length - 1; $('sdPgT').textContent = P.length ? `ölçü ${P[dp][0] + 1}${P[dp][1] > 1 ? '–' + (P[dp][0] + P[dp][1]) : ''} / ${prev.bars.length}` : '';
    $('sdMsg').textContent = prev.notes ? `${prev.bars.length} ölçü, ${prev.notes} nota.${prev.bad ? ' Altı telli olmayan satırlar atlandı.' : ''}${n ? ` Sahnede şarkının tonuna göre ${Math.abs(n)} perde ${n > 0 ? 'yukarı' : 'aşağı'} kayar.` : ''}` : area.value.trim() && !prev.bars.length ? 'Tab bulunamadı. Altı satır olmalı: e|--- B|--- G|--- D|--- A|--- E|---' : ''; $('sdMsg').classList.toggle('no', !prev.bars.length && !!area.value.trim());
    $('sdPlay').disabled = $('sdSave').disabled = !prev.notes; $('sdCut').disabled = $('sdBack').disabled = $('sdNext').disabled = !prev.notes && !cur; $('sdAgain').disabled = !note; $('sdUndo').disabled = !undo.length;
  }
  // the neck: all notes of the bars in the picture; the chosen one (or the sounding one, head) is bright, arrows show what comes next
  function paintNeck(grip = true, head = -1) {
    NW = Math.max(fret.clientWidth, 1080); const [k, bars] = prev.pages[dp] || [0, 1], N = prev.t.notes, here = x => x.k >= k && x.k < k + bars, all = stepsOf(N.filter(x => x.k >= k).map(x => ({ ...x, at: x.k + x.p }))), end = all.findIndex(x => x.at >= k + bars), part = all.slice(0, end < 0 ? undefined : end + 1), at = head < 0 ? null : lastAt(prev.bars, head);
    const i = head >= 0 ? (at ? part.findIndex(x => Math.abs(x.at - at.k - at.p) < 1e-6) : -1) : cur?.kind === 'note' ? part.findIndex(x => x.n.some(q => E.same(q, cur))) : -1, o = i < 0 ? { marks: [...new Map(N.filter(x => here(x) && x.f >= 0).map(x => [x.s + ':' + x.f, { s: x.s, f: x.f, k: 'dim' }])).values()], links: [] } : order(part, i, 'dim');
    if (i >= 0 && head < 0) for (const m of o.marks) if (m.k === 'now' && m.s !== cur.s) m.k = 'soon'; wood.innerHTML = neck({ lo: 0, hi: 22, w: NW, h: NH, ...o, id: 'nd', tap: true }); fret.firstElementChild.style.width = NW + 'px'; if (head >= 0) grips.innerHTML = ''; if (!grip) return;
    // one handle for every place; a place used several times belongs to the note nearest to the chosen one
    const g = neckGeo(0, 22, NW), { pad, gap } = neckRows(NH), me = cur ? cur.x + cur.y * 1e4 : 1e9; hands = o.marks.map(m => ({ m, n: N.filter(x => x.s === m.s && x.f === m.f && x.k >= k && x.k <= k + bars).sort((a, b) => (E.same(b, cur) - E.same(a, cur)) || Math.abs(a.x + a.y * 1e4 - me) - Math.abs(b.x + b.y * 1e4 - me))[0] })).filter(h => h.n);
    grips.innerHTML = hands.map(({ m, n }, j) => { const on = E.same(n, cur), w = on ? 52 : 38, h = gap + 2; return `<button class="nh${on ? ' me' : ''}" data-i="${j}" aria-label="${'eBGDAE'[m.s]} teli ${m.f}. perde${on ? ', seçili' : ''}" style="left:${(g.mid(m.f) + aside(o.marks, m) * 14 - w / 2).toFixed(1)}px;top:${(pad + m.s * gap - h / 2).toFixed(1)}px;width:${w}px;height:${h.toFixed(1)}px"></button>`; }).join('');
  }
  // the chosen number is also marked in the text box
  let cell = null;
  function paintMark() {
    const n = E.noteAt(prev.t, cur), i = $('sdMark'); if (!n || clean(area.value) !== area.value) { i.hidden = true; return; } if (!cell) { const c = getComputedStyle(area), x = document.createElement('canvas').getContext('2d'); x.font = `${c.fontSize} ${c.fontFamily}`; cell = { w: x.measureText('-'.repeat(50)).width / 50, h: parseFloat(c.lineHeight), l: parseFloat(c.paddingLeft) + 1, t: parseFloat(c.paddingTop) + 1 }; }
    const q = prev.t.sys[n.y], x = cell.l + (q.pre[n.s] + n.x) * cell.w - area.scrollLeft, y = cell.t + q.l[n.s] * cell.h - area.scrollTop; i.hidden = x < 4 || y < 2 || x + cell.w * n.z > area.clientWidth || y + cell.h > area.clientHeight; i.style.cssText = `left:${x - 2}px;top:${y}px;width:${cell.w * n.z + 4}px;height:${cell.h}px`;
  }
  function seeText() { const n = E.noteAt(prev.t, cur); if (n && cell && document.activeElement !== area) { const q = prev.t.sys[n.y], x = (q.pre[n.s] + n.x) * cell.w, y = q.l[0] * cell.h; if (x < area.scrollLeft + 20 || x > area.scrollLeft + area.clientWidth - 50) area.scrollLeft = Math.max(0, x - area.clientWidth / 2); if (y < area.scrollTop || y + cell.h * 6 > area.scrollTop + area.clientHeight) area.scrollTop = Math.max(0, y - 6); } }
  function seeNeck(n = E.noteAt(prev.t, cur)) { if (!n || n.f < 0) return; const x = neckGeo(0, 22, NW).mid(n.f); if (x < fret.scrollLeft + 40 || x > fret.scrollLeft + fret.clientWidth - 40) fret.scrollLeft = x - fret.clientWidth / 2; }
  // everything after a change or another choice
  function paint2({ grip = true, turn = true, text = true } = {}) { const at = E.placeOf(prev.t, cur); if (turn) { if (at) dp = Math.max(0, prev.pages.findIndex(([a, c]) => at.k >= a && at.k < a + c)); else if (!cur && text) dp = 999; } paintPreview(); paintNeck(grip); paintMark(); if (text) { seeText(); paintMark(); } if (grip) seeNeck(); }
  const sound = n => { if (n && n.f >= 0 && eng.ac?.state === 'running') pluck(OPEN[n.s] + n.f, eng.ac.currentTime + 0.01, 0.7); };
  const keep = (t = area.value, c = cur) => { undo.push({ t, c }); if (undo.length > 300) undo.shift(); };
  const together = v => { same = v; $('sdSame').classList.toggle('sel', v); $('sdSame').setAttribute('aria-pressed', v); };
  function choose(c, o) { if (demo) stop(); cur = c; paint2(o); }
  // one change of the tab: { text, cur } from tabedit.js
  function apply(r, o = {}) { if (demo) stop(); if (!r) return; if (r.text !== area.value) keep(); area.value = lastText = r.text; cur = r.cur; still(() => { reread(); paint2(o); }); }
  // the picture above may appear or change its height: the neck stays under the finger
  function still(fn) { const y = fret.getBoundingClientRect().top; fn(); $('soloDlg').scrollTop += fret.getBoundingClientRect().top - y; }
  const cut = () => { tapped = null; apply(E.remove(area.value, cur)); }, walk = d => { const c = E.go(area.value, cur, d); choose(c); sound(E.noteAt(prev.t, c)); };
  // the first tap chooses a note, a second quick one deletes it
  function tap(n) { const c = E.curOf(n), now = performance.now(); if (tapped && E.same(tapped.c, c) && now - tapped.t < 420) { cur = c; cut(); return true; } tapped = { c, t: now }; return false; }

  // ----- on the neck -----
  const under = e => { const r = wood.getBoundingClientRect(), { pad, gap } = neckRows(NH); return { x: e.clientX - r.left, s: Math.max(0, Math.min(5, Math.round((e.clientY - r.top - pad) / gap))) }; };
  fret.addEventListener('pointerdown', e => {
    const h = e.target.closest('.nh'); onNote = !!h; if (!h || (e.button ?? 0) > 0) return; const n = hands[+h.dataset.i].n; if (tap(n)) return;
    grips.querySelectorAll('.nh').forEach(q => q.classList.toggle('me', q === h)); choose(E.curOf(n), { grip: false }); sound(n); const x = under(e).x; drag = { id: e.pointerId, el: h, base: area.value, c: cur, s: n.s, f: n.f, s0: n.s, y0: e.clientY, off: x - neckGeo(0, 22, NW).mid(n.f), e, moved: false };
    fret.setPointerCapture(e.pointerId); const roll = () => { if (!drag) return; const b = fret.getBoundingClientRect(), v = drag.e.clientX < b.left + 30 ? -7 : drag.e.clientX > b.right - 30 ? 7 : 0; if (v && drag.moved) { fret.scrollLeft += v; pull(drag.e); } requestAnimationFrame(roll); }; requestAnimationFrame(roll);
  });
  function pull(e) {
    drag.e = e; const { gap, pad } = neckRows(NH), g = neckGeo(0, 22, NW), f = g.fret(under(e).x - drag.off), dy = e.clientY - drag.y0, s = Math.max(0, Math.min(5, drag.s0 + (Math.abs(dy) > gap * .8 ? Math.round(dy / gap) : 0))); if (f === drag.f && s === drag.s) return;
    const r = E.move(drag.base, drag.c, s, f); if (!r) return; if (!drag.moved) { drag.moved = true; keep(drag.base, drag.c); tapped = null; } drag.f = f; drag.s = s; area.value = lastText = r.text; cur = r.cur; reread(); paint2({ grip: false }); drag.el.style.left = g.mid(f) - drag.el.offsetWidth / 2 + 'px'; drag.el.style.top = pad + s * gap - drag.el.offsetHeight / 2 + 'px'; sound(E.noteAt(prev.t, cur));
  }
  fret.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) pull(e); });
  const drop = e => { if (!drag || e.pointerId !== drag.id) return; const m = drag.moved; drag = null; paintNeck(); if (m) seeNeck(); }; fret.addEventListener('pointerup', drop); fret.addEventListener('pointercancel', drop);
  fret.onclick = e => { if (onNote) return; const { x, s } = under(e), f = neckGeo(0, 22, NW).fret(x); apply(E.add(area.value, cur, { s, f }, same)); together(false); tapped = null; sound({ s, f }); };
  // ----- on the picture -----
  $('sdPrev').onclick = e => {
    const svg = $('sdPrev').firstElementChild; if (!svg) return; const r = svg.getBoundingClientRect(), h = tabHit(prev.bars, prev.pages[dp], PIC(), e.clientX - r.left, e.clientY - r.top); if (!h) return;
    if (h.n) { const n = prev.t.notes.find(x => x.k === h.k && x.x === h.n.x && x.s === h.n.s); if (n && !tap(n)) { choose(E.curOf(n)); sound(n); } } else { tapped = null; choose(E.columnOf(prev.t, h.k, h.p)); }
  };
  // ----- buttons -----
  $('sdCut').onclick = cut; $('sdBack').onclick = () => walk(-1); $('sdNext').onclick = () => walk(1);
  $('sdAgain').onclick = () => { const n = E.noteAt(prev.t, cur); if (!n) return; const all = prev.t.notes.filter(q => q.y === n.y && q.x === n.x); let r = { text: area.value, cur }; all.forEach((q, i) => { r = E.add(r.text, r.cur, { s: q.s, f: q.f }, i > 0); }); apply(r); all.forEach(sound); };
  $('sdRest').onclick = () => apply(E.rest(area.value, cur)); $('sdBar').onclick = () => { if (prev.notes) apply(E.bar(area.value, cur)); };
  $('sdSame').onclick = () => { together(!same); if (same) toast('Şimdi dokunacağın nota, seçili notayla birlikte çalar'); };
  const back = () => { const u = undo.pop(); if (!u) return; if (demo) stop(); area.value = lastText = u.t; cur = u.c; tapped = null; still(() => { reread(); paint2(); }); }; $('sdUndo').onclick = back;
  $('sdRow').onchange = $('sdKey').onchange = () => { reread(); paintPreview(); };
  const flip = d => { if (demo) stop(); dp = Math.max(0, Math.min(prev.pages.length - 1, dp + d)); const [a, c] = prev.pages[dp]; cur = E.curOf(prev.t.notes.find(n => n.k >= a && n.k < a + c)); tapped = null; paint2({ turn: false }); }; $('sdPgA').onclick = () => flip(-1); $('sdPgB').onclick = () => flip(1);
  // ----- in the text box: only the numbers go, the lines and their columns stay -----
  const follow = () => { if (area.selectionStart !== area.selectionEnd || $('soloDlg').hidden) return; const c = E.fromCaret(area.value, area.selectionStart); if (c === undefined && !cur) return; cur = c ?? null; paint2({ text: false }); };
  const wrote = (v, caret) => { if (v !== lastText) keep(lastText); area.value = lastText = v; area.setSelectionRange(caret, caret); clearTimeout(area.t); area.t = setTimeout(() => { reread(); follow(); paint2({ text: false }); }, 160); };
  // a pasted tab goes onto the neck at once: its first note is chosen, the arrows show the order; on a phone the keyboard makes room
  let pasteAt = 0;
  function pasted() {
    clearTimeout(area.t); const c = clean(area.value); if (c !== lastText) keep(lastText); area.value = lastText = c; tapped = null; reread(); const T = prev.t, n = T.notes.find(x => E.caretOf(T, x) >= pasteAt) || T.notes[0]; cur = E.curOf(n); if (!n) { paint2({ text: false }); return; }
    const i = E.caretOf(T, n); area.setSelectionRange(i, i); if (matchMedia('(pointer: coarse)').matches) area.blur(); area.scrollTop = area.scrollLeft = 0; paint2(); fret.scrollLeft = neckGeo(0, 22, NW).mid(Math.max(0, n.f)) - fret.clientWidth / 2; const see = () => { if (!$('soloDlg').hidden) fret.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }; const w = [setTimeout(see, 60), setTimeout(see, 450)]; $('soloDlg').addEventListener('pointerdown', () => w.forEach(clearTimeout), { once: true, capture: true }); // twice: the phone's keyboard may still be closing. Never under a finger
  }
  // copied from a page, the whole of it or a part: only the tab comes into the box. ↶ brings the earlier text back
  function put(text) { const t = onlyTab(text); if (!t) return false; if (demo) stop(); area.value = t; pasteAt = 0; pasted(); return true; }
  async function fromClip() {
    let t; try { t = await navigator.clipboard.readText(); } catch { area.focus(); toast('Kutuya uzun bas, Yapıştır de'); return; } if (isTabUrl(t.trim())) { fromWeb(t.trim()); return; }
    toast(!t.trim() ? 'Kopyalanmış metin yok' : put(t) ? 'Tab kutuya yazıldı' : 'Kopyaladığın metinde altı satırlık tab yok');
  }
  // the tab of this song from the internet: the first press takes the best one, the next presses the others
  const getLabel = t => { const w = web, b = $('sdGet'); b.disabled = !!t; b.textContent = t || (w.l?.length > 1 ? `\ue009 Başka tab getir (${(w.i % w.l.length) + 1}/${w.l.length})` : '\ue009 İnternetten getir'); };
  async function fromWeb(url) {
    const w = web, mine = () => w === web && !$('soloDlg').hidden, tries = what => n => { if (mine()) getLabel(`\ue02e ${what}${n > 3 ? ', ' + n + '. deneme' : ''}`); }, s = song(); let end = '';
    getLabel('\ue02e Aranıyor');
    try {
      let t = '', solo = false; if (url) t = await getTab(url, tries('Tab alınıyor'));
      if (!mine()) return;
      if (!t && !url) { w.l ??= await findTabs(s.title, api.artist(), tries('Aranıyor')); for (let k = 0; k < w.l.length && !t && mine(); k++) { const x = w.l[w.i++ % w.l.length]; t = await getTab(x.u, tries('Tab alınıyor')); solo = x.solo; } }
      if (!mine()) return; end = t && put(t) ? (solo ? 'Solo tabı kutuya yazıldı' : 'Tab kutuya yazıldı, solosu içinde olabilir') : url ? 'O sayfada yazılı tab yok' : 'Bu şarkının yazılı tabı bulunamadı';
      $('sdTip').textContent = t ? TIP : `${end}. Google’da bulursan sayfanın hepsini ya da Ultimate Guitar linkini kopyala, “Kopyaladığım”a dokun.`;
    } catch (e) { if (!mine()) return; end = 'Tab alınamadı'; $('sdTip').textContent = `Tab alınamadı (${e.message}). Yeniden dene ya da Google’dan sayfayı kopyala, “Kopyaladığım”a dokun.`; }
    getLabel(); toast(end);
  }
  // the solo of the recording, found by the user's own AI
  const aiLabel = t => { const b = $('sdAi'); b.disabled = !!t; b.textContent = t || '\ue02c Orijinalini bul'; }, SURE = { high: 'yüksek', medium: 'orta', low: 'düşük' };
  function aiShow() { const a = aiLoad(), p = $('sdAiP').value, x = AIS[p]; $('sdGem').value = ''; $('sdGem').placeholder = a.key(p) ? 'Kayıtlı, değiştirmek için yapıştır' : 'Anahtarı yapıştır'; $('sdAiM').value = a.model(p); $('sdAiM').placeholder = x.m; $('sdAiL').href = x.page; $('sdAiL').textContent = x.n + ' anahtarı al \ue016'; $('sdAiN').textContent = x.note; $('sdAiDel').hidden = !a.key(p); }
  function aiBox(text) { $('sdAiP').innerHTML = Object.entries(AIS).map(([k, x]) => `<option value="${k}">${x.n}</option>`).join(''); $('sdAiP').value = aiLoad().p; $('sdKeyBox').hidden = false; aiShow(); if (text) toast(text); }
  $('sdAiP').onchange = aiShow; $('sdAiDel').onclick = () => { forget($('sdAiP').value); aiShow(); toast('Anahtar silindi'); };
  $('sdKeyBox').onsubmit = e => { e.preventDefault(); const no = aiKeep($('sdAiP').value, $('sdGem').value, $('sdAiM').value); if (no) { toast(no); return; } $('sdGem').value = ''; $('sdKeyBox').hidden = true; fromAi(); };
  async function fromAi() {
    const ai = aiLoad(), name = AIS[ai.p].n; if (!ai.key(ai.p)) { aiBox(); return; } const w = web, s = song(), part = $('sdPart').value, mine = () => w === web && !$('soloDlg').hidden, tip = $('sdTip'); let end = '';
    aiLabel(`\ue02e ${name} ${ai.p === 'gemini' ? 'dinliyor' : 'arıyor'}, birkaç dakika sürebilir`);
    try {
      const r = await findSolo({ title: s.title, artist: api.artist() || '', key: s.key, bpm: s.bpm, part, chords: api.rows().flatMap(x => x.chords.map(c => c.sym)).slice(0, 24) }, AbortSignal.timeout(300000)); if (!mine()) return;
      if (!r) { end = `${name} ${PARTS[part][0].toLocaleLowerCase('tr')} için güvenilir nota bulamadı`; tip.textContent = end + '. Başka bir bölüm ya da yapay zekâ seç. Kutuya bir şey yazılmadı.'; }
      else {
        const k = r.key || s.key, bad = fits(r.tab, k) < .7; $('sdKey').selectedIndex = pc(k); if (part === 'intro' && $('sdRow').value === '') $('sdRow').value = '0'; put(r.tab); end = PARTS[part][0] + ' kutuya yazıldı';
        tip.textContent = `${name}: ${r.how === 'kayıt' ? 'kaydı dinleyip yazdı' + (r.at ? ` (${r.at})` : '') : r.how === 'sayfa' ? 'bu sayfadan aldığını söylüyor: ' : 'bir sayfa bulamadı, ezberinden yazdı'}`; if (r.url) { const l = document.createElement('a'); l.href = r.url; l.target = '_blank'; l.rel = 'noopener'; l.textContent = new URL(r.url).hostname + ' \ue016'; tip.append(l); }
        tip.append(`. Kendi güveni ${SURE[r.sure]}. ${bad ? 'Dikkat: notaların çoğu şarkının tonuna uymuyor. ' : ''}Kayıtla karşılaştırarak dinle, yanlış notayı sapta düzelt.`);
      }
    } catch (e) { if (!mine()) return; end = e.message; if (e.key) aiBox(); }
    aiLabel(); toast(end);
  }
  area.addEventListener('beforeinput', e => {
    const t = e.inputType, v = area.value, a = area.selectionStart, b = area.selectionEnd; due = null; pasteAt = a; if (demo) stop(); if (t === 'historyUndo') { e.preventDefault(); back(); return; } if (e.isComposing || /Composition/.test(t)) return;
    const r = /^delete/.test(t) ? E.eraseText(v, a, b, /Forward/.test(t) ? 1 : -1) : /^insert(Text|FromPaste|ReplacementText)$/.test(t) ? E.typeText(v, a, b, e.data ?? e.dataTransfer?.getData('text/plain') ?? '') : null; if (!r) return; if (e.cancelable) { e.preventDefault(); wrote(r.v, r.a); } else due = r;
  });
  area.addEventListener('input', e => {
    let v = area.value, r = due; due = null; const at = area.selectionStart;
    // some phone keyboards change the box first and ask later: work out what was typed and do it properly
    if (!r && Math.abs(v.length - lastText.length) <= 4 && (e.isComposing || /Composition|^delete/.test(e.inputType || ''))) { let i = 0, j = 0; const m = Math.min(v.length, lastText.length); while (i < m && v[i] === lastText[i]) i++; while (j < m - i && v.at(-1 - j) === lastText.at(-1 - j)) j++; const gone = lastText.slice(i, lastText.length - j), came = v.slice(i, v.length - j); if (!/\n/.test(gone + came) && gone.length + came.length <= 4) r = came ? E.typeText(lastText, at - came.length, at - came.length + gone.length, came) : gone ? E.eraseText(lastText, at + gone.length, at + gone.length, -1) : null; }
    if (r) { wrote(r.v, r.a); return; } if (/Paste|Drop/.test(e.inputType || '')) { pasted(); return; } const c = clean(v); if (c !== v && !e.isComposing) wrote(c, c.length); else { if (v !== lastText) keep(lastText); lastText = v; clearTimeout(area.t); area.t = setTimeout(() => { cur = null; reread(); follow(); paint2({ text: false }); }, 160); }
  });
  for (const t of ['click', 'keyup']) area.addEventListener(t, follow); area.addEventListener('scroll', () => { if (prev) paintMark(); });
  // ----- keyboard, when the text box is not in use: numbers change the fret -----
  function keys(e) {
    const n = E.noteAt(prev.t, cur), k = e.key; if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') back(); else if (e.ctrlKey || e.metaKey || e.altKey) return; else if (k === 'Delete' || k === 'Backspace') cut(); else if (k === 'ArrowLeft') walk(-1); else if (k === 'ArrowRight') walk(1);
    else if ((k === 'ArrowUp' || k === 'ArrowDown') && n) { const s = n.s + (k === 'ArrowUp' ? -1 : 1); if (s >= 0 && s < 6) apply(E.move(area.value, cur, s, n.f)); }
    else if (/^\d$/.test(k) && n) { const now = performance.now(), two = typed && now - typed.t < 900 && E.same(typed.c, cur) ? +(typed.d + k) : 99, f = two <= 22 ? two : +k; apply(E.move(area.value, cur, n.s, f)); typed = { t: now, d: k, c: cur }; sound({ s: n.s, f }); }
    else return; e.preventDefault();
  }
  $('sdPlay').onclick = () => { if (demo) { stop(); paint2(); return; } last = ''; reread(); $('sdPrev').scrollIntoView({ block: 'center', behavior: 'smooth' }); listen('dlg', prev.bars, prev.pages[dp]?.[0] || 0, 0); }; $('sdX').onclick = close;
  $('sdSave').onclick = () => { reread(); if (!prev.notes) return; song().solo = draft(); api.save(); dialog(false); show(true); toast('Solo kaydedildi'); };
  $('sdDel').onclick = () => { if (!close.del) { close.del = true; $('sdDel').textContent = 'Emin misin?'; setTimeout(() => { close.del = false; $('sdDel').textContent = 'Soloyu sil'; }, 3500); return; } close.del = false; delete song().solo; api.save(); dialog(false); show(false); toast('Solo silindi'); };
  addEventListener('keydown', e => { if ($('soloDlg').hidden) return; if (e.key === 'Escape') { close(); e.preventDefault(); e.stopImmediatePropagation(); } else if (e.target === area && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { back(); e.preventDefault(); } else if (!e.target.closest?.('textarea,select')) { keys(e); e.stopImmediatePropagation(); } }, true);

  // the button glows a little when the solo is about to come and the strip is closed
  function glow() { const s = song(), b = $('slBtn'); let v = false; if (s?.solo && s.solo.r != null && !open && api.playing()) { const p = api.pos(s.solo.r); v = p < 0 && p >= -2; } if (b.classList.contains('soon') !== v) b.classList.toggle('soon', v); }
  return {
    get open() { return open; }, get busy() { return !$('soloDlg').hidden; }, hide() { show(false); },
    // every picture while the stage is open
    frame() {
      if (demo?.where === 'strip' && api.playing()) stop(); pump(); if (!this.busy) { if (open) paint(); glow(); return; } if (!demo) return;
      const h = Math.max(0, headOf()), i = prev.pages.findIndex(([a, c]) => h >= a && h < a + c), at = lastAt(prev.bars, h), k = i + '|' + (at ? at.k + at.p : ''); if (i >= 0 && k !== last) { last = k; dp = i; paintPreview(h); paintNeck(false, h); if (at) seeNeck(prev.bars[at.k].n.find(x => x.p === at.p)); }
    },
    song() { stop(); $('soloDlg').hidden = true; show(false); },   // another song, or the stage opens or closes: the strip waits for the user
    refresh() { button(); layout(); },                              // another key or capo
  };
}
