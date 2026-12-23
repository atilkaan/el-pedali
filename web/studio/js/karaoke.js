// "Karaoke" view: plays the user's own audio file with the vocal turned down and shows the lyrics line by line, full screen.
// Files stay in this browser (songFiles); line times and own lyrics in localStorage, they travel in the song export file.
import { songRow, fold } from './setlists.js';
import { songFiles, matchSong } from './songfiles.js';
import { parseChart } from './chart.js';
const KEY = 'elpedali-kara'; // { key: { title?, artist?, text?, t: [seconds | null], off } }
let K = {}; try { K = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
let onFail = () => {};
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(K)); return true; } catch { onFail(); return false; } };
export const karaData = {
  export: () => K,
  merge(j) { if (!j || typeof j !== 'object' || Array.isArray(j)) return; for (const [k, v] of Object.entries(j)) if (v && typeof v === 'object' && !K[k]) K[k] = { ...(v.title ? { title: String(v.title) } : {}), ...(v.artist ? { artist: String(v.artist) } : {}), ...(typeof v.text === 'string' ? { text: v.text } : {}), t: Array.isArray(v.t) ? v.t.map(x => Number.isFinite(x) ? x : null) : [], off: +v.off || 0 }; store(); dispatchEvent(new Event('elpedali-lib')); },
};
const mmss = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const split = t => String(t || '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
// sung lines of a chord sheet: no chords, tabs, section names or capo notes
export const sungLines = text => parseChart(text).rows.map(r => (r.lyric || '').replace(/\s+/g, ' ').trim()).filter(l => /\p{L}{2}/u.test(l) && !/^\[|\|.*-{2}|^\(?\s*kapo/i.test(l));
// "[01:23.45] text" lines, or null when the text has no time marks
export function parseLrc(s) {
  const out = []; let off = 0;
  for (const l of String(s).replace(/\r/g, '').split('\n')) {
    const o = l.match(/^\[offset:\s*([+-]?\d+)\]/i); if (o) { off = -o[1] / 1000; continue; }
    const m = [...l.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)]; if (!m.length) continue; const x = l.replace(/\[[^\]]*\]|<[^>]*>/g, '').trim(); if (x) for (const y of m) out.push([y[1] * 60 + +y[2].replace(':', '.'), x]);
  }
  return out.length ? out.sort((a, b) => a[0] - b[0]).map(([t, x]) => [Math.max(0, t + off), x]) : null;
}
const weight = l => (l.match(/[aeıioöuüâîû]/gi)?.length || 1) + 2;
// a time for every line: the marked ones as they are, the others estimated from the length of the words
export function lineTimes(lines, t, dur) {
  const n = lines.length, w = lines.map(weight), r = lines.map((_, i) => Number.isFinite(t?.[i]) ? t[i] : null), m = r.map((x, i) => x == null ? -1 : i).filter(i => i >= 0), sum = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += w[i]; return s; };
  if (!n) return r; if (!m.length) { const a = Math.min(15, dur * 0.08), p = (dur * 0.94 - a) / sum(0, n); let x = a; return w.map(v => { const y = x; x += v * p; return y; }); }
  const f = m[0], l = m.at(-1), pace = l > f ? Math.min(1, (r[l] - r[f]) / sum(f, l)) : 0.35;
  for (let i = f - 1; i >= 0; i--) r[i] = Math.max(0, r[i + 1] - w[i] * pace);
  for (let j = 0; j < m.length - 1; j++) for (let i = m[j] + 1; i < m[j + 1]; i++) r[i] = r[m[j]] + (r[m[j + 1]] - r[m[j]]) * sum(m[j], i) / sum(m[j], m[j + 1]);
  const p2 = l < n - 1 && dur ? Math.min(pace, (dur - r[l]) / sum(l, n)) : pace; for (let i = l + 1; i < n; i++) r[i] = r[i - 1] + w[i - 1] * p2;
  return r;
}

export function initKaraoke({ S, save, $, esc, toast, songs, lib, current, onPlay }) {
  onFail = () => toast('Kaydedilemedi'); S.kr = { vox: 0, size: 1, ...S.kr };
  const au = new Audio(); let sel = null, url = '', playing = false, dragging = false, stage = false, sync = -1, lines = [], times = [], shown = -2, raf = 0, want = false, back = null;
  // ---------- vocal down: what is equal left and right (mostly the voice) is cancelled, the bass is kept ----------
  let ac = null, dry, wet, mid, side, mono = false, quiet = 0;
  function graph() {
    if (ac) return; ac = new (window.AudioContext || window.webkitAudioContext)(); const src = ac.createMediaElementSource(au), g = v => { const x = ac.createGain(); x.gain.value = v; return x; }, sp = ac.createChannelSplitter(2), st = g(1), L = g(1), R = g(-1), l2 = g(0.5), r2 = g(0.5), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter();
    st.channelCount = 2; st.channelCountMode = 'explicit'; hp.type = 'highpass'; lp.type = 'lowpass'; hp.frequency.value = lp.frequency.value = 140; dry = g(1); wet = g(0); mid = ac.createAnalyser(); side = ac.createAnalyser(); mid.fftSize = side.fftSize = 2048;
    src.connect(dry).connect(ac.destination); src.connect(st).connect(sp); sp.connect(L, 0); sp.connect(R, 1); sp.connect(l2, 0); sp.connect(r2, 1); for (const x of [L, R]) { x.connect(hp); x.connect(side); } for (const x of [l2, r2]) { x.connect(lp); x.connect(mid); } hp.connect(wet); lp.connect(wet); wet.connect(ac.destination); vox();
  }
  function vox() { $('krVox').value = $('krVox2').value = S.kr.vox; if (!ac) return; const v = mono ? 1 : S.kr.vox / 100, t = ac.currentTime; dry.gain.setTargetAtTime(v, t, 0.04); wet.gain.setTargetAtTime((1 - v) * 1.1, t, 0.04); }
  vox();
  const rms = a => { const b = new Float32Array(a.fftSize); a.getFloatTimeDomainData(b); let s = 0; for (const x of b) s += x * x; return Math.sqrt(s / b.length); };
  function monoCheck() { // a one-channel recording would go silent: then the vocal is left as it is
    if (!ac || mono || !playing) return; const m = rms(mid); if (m < 0.01) return; if (rms(side) > m * 0.02) { quiet = -1e9; return; }
    if (++quiet > 5) { mono = true; vox(); say('Bu dosya tek kanallı (mono) kaydedilmiş, vokal kısılamıyor. Stereo bir mp3 ile kısılır.'); }
  }
  // ---------- songs ----------
  const say = t => { $('krMsg').textContent = t; $('krMsg').hidden = !t; };
  const all = () => { const m = new Map(songs().map(s => [s.k, s])); for (const [k, v] of Object.entries(K)) if (v.title && !m.has(k)) m.set(k, { k, title: v.title, artist: v.artist || '' }); return m; };
  const textOf = k => K[k]?.text ?? sungLines(lib().find(s => fold(s.title) === k)?.text || '').join('\n');
  const ent = () => K[sel] ||= { t: [], off: 0 };
  const marks = k => (K[k]?.t || []).filter(Number.isFinite).length;
  function list() {
    const q = fold($('krSearch').value), a = [...all().values()].filter(s => q ? fold(s.title + ' ' + s.artist).includes(q) : songFiles.has(s.k)).sort((x, y) => songFiles.has(y.k) - songFiles.has(x.k) || x.title.localeCompare(y.title, 'tr'));
    $('krList').innerHTML = a.map(s => { const f = songFiles.has(s.k), n = split(textOf(s.k)).length, m = marks(s.k); return songRow(esc, { ...s, attr: `data-k="${esc(s.k)}"`, lead: `<i>${f ? '🎤' : '＋'}</i>`, cur: s.k === sel, artist: !f ? 'mp3 ekle' : !n ? 'söz ekle' : m >= n ? '✓ eşlendi' : m ? `${m}/${n} satır` : 'eşlenmedi' }); }).join('') || `<p class="small">${q ? 'Aramana uyan şarkı yok.' : 'Henüz karaoke şarkın yok. Yukarıdan mp3 yükle ya da şarkı ara.'}</p>`;
  }
  function calc() { lines = sel ? split(textOf(sel)) : []; const e = K[sel]; times = lineTimes(lines, e?.t, au.duration || 0).map(x => Math.max(0, x + (e?.off || 0))); shown = -2; }
  function head() {
    const s = all().get(sel), f = songFiles.has(sel), n = lines.length, m = marks(sel);
    $('krTitle').textContent = s ? s.title : 'Şarkı seç'; $('krArtist').textContent = s?.artist || ''; $('krGo').disabled = !f || !n; $('krSync').disabled = !f || !n; $('krPlay').disabled = !f;
    $('krState').textContent = !s ? 'Mp3 yükle ya da listeden bir şarkı seç.' : !f ? 'Bu şarkının mp3 dosyası yok.' : !n ? 'Sözleri yok: aşağıdaki kutuya yapıştır.' : m >= n ? '✓ Sözler müzikle eşlendi.' : m ? `${n} satırın ${m} tanesi eşlendi, kalanı tahmini akar.` : 'Sözler henüz eşlenmedi, tahmini akar. Bir kez "Sözleri eşle" yap.';
    $('krSync').textContent = m ? '👆 Yeniden eşle' : '👆 Sözleri eşle'; $('krOne').hidden = !sel; $('krOne').textContent = f ? "Mp3'ü değiştir" : 'Bu şarkıya mp3 ekle'; $('krDel').hidden = !f;
    $('krText').value = sel ? lines.join('\n') : ''; $('krText').disabled = !sel; $('krOff').value = K[sel]?.off || 0; offTxt(); rows();
  }
  const offTxt = () => { const v = +$('krOff').value; $('krOffV').textContent = v ? `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} sn` : '0'; };
  function rows() { $('krLines').innerHTML = lines.map((l, i) => `<button data-i="${i}"><small>${Number.isFinite(K[sel]?.t?.[i]) ? '' : '~'}${mmss(times[i])}</small><span>${esc(l)}</span></button>`).join(''); }
  async function choose(k, play) {
    pause(); sel = k; S.kr.sel = k; save(); say(''); mono = false; quiet = 0; if (ac) vox(); au.removeAttribute('src'); au.load(); if (url) URL.revokeObjectURL(url); url = ''; calc(); head(); list(); time();
    if (!songFiles.has(k)) return; let r = null; try { r = await songFiles.get(k); } catch {} if (sel !== k) return; if (!r?.blob) { say('Dosya okunamadı. Yeniden yükle.'); return; }
    url = au.src = URL.createObjectURL(r.blob); if (play) start();
  }
  // ---------- playing ----------
  function start() { if (!url) return; want = true; onPlay?.(); graph(); ac.resume?.(); au.play().catch(() => {}); }
  function pause() { want = false; au.pause(); }
  const toggle = () => playing ? pause() : start();
  const seek = t => { au.currentTime = Math.max(0, Math.min(au.duration || 1e9, t)); shown = -2; time(); };
  au.onplay = au.onpause = au.onended = () => { playing = !au.paused && !au.ended; for (const b of [$('krPlay'), $('krSPlay')]) { b.textContent = playing ? '❚❚ Durdur' : '▶ Çal'; b.classList.toggle('on', playing); } if (playing) loop(); else if (sync >= 0 && au.ended) endSync(); };
  au.onloadedmetadata = () => { calc(); rows(); time(); }; au.onerror = () => { if (url) say('Bu dosya çalınamadı. mp3, m4a ya da wav dosyası dene.'); };
  function time() { const d = au.duration || 0, c = au.currentTime || 0; for (const x of ['kr', 'krS']) { $(x + 'Now').textContent = mmss(c); $(x + 'Dur').textContent = mmss(d); if (!dragging) $(x + 'Seek').value = d ? c / d * 1000 : 0; } }
  function loop() { cancelAnimationFrame(raf); const f = () => { if (stage) paint(); if (playing) raf = requestAnimationFrame(f); }; f(); }
  setInterval(() => { if (playing) { time(); monoCheck(); if (!stage) { const i = at(au.currentTime); for (const b of $('krLines').children) b.classList.toggle('cur', +b.dataset.i === i); } } }, 250);
  const at = t => { let i = -1; while (i + 1 < times.length && times[i + 1] <= t) i++; return i; };
  const endOf = i => Math.min(times[i + 1] ?? 1e9, times[i] + Math.max(1.2, weight(lines[i]) * 0.42));
  // ---------- full screen ----------
  function paint() {
    const t = au.currentTime, big = $('krCur');
    if (sync >= 0) { if (shown !== sync) { shown = sync; draw(sync - 1, sync, false); $('krHint').textContent = `${sync + 1}. satır / ${lines.length}: bu satır söylenmeye başlayınca dokun`; } return; }
    let i = at(t), wait = false; if (i < 0 || (t > endOf(i) + 0.6 && times[i + 1] - t < 4 && times[i + 1] - endOf(i) > 3)) { i++; wait = true; }
    if (shown !== i + (wait ? 0.5 : 0)) { shown = i + (wait ? 0.5 : 0); draw(i - 1, i, wait); }
    const p = wait ? 0 : Math.max(0, Math.min(1, (t - times[i]) / (endOf(i) - times[i]))); big.style.setProperty('--p', (p * 100).toFixed(1) + '%');
    const left = wait ? times[i] - t : 0; $('krHint').textContent = !wait ? '' : left > 4 ? '♪' : '● '.repeat(Math.max(1, Math.ceil(left))).trim();
  }
  function draw(a, i, wait) { $('krPrev').textContent = lines[a] || ''; $('krCur').textContent = lines[i] || (i >= lines.length ? '🎤' : ''); $('krCur').style.setProperty('--p', '0%'); $('krNext').textContent = lines[i + 1] || ''; $('krNext2').textContent = lines[i + 2] || ''; $('krBig').classList.remove('in'); void $('krBig').offsetWidth; $('krBig').classList.add('in'); }
  function open(on) { stage = on; $('krStage').hidden = !on; document.body.classList.toggle('kron', on); if (!on) { if (sync >= 0) endSync(); pause(); head(); list(); back?.focus?.(); return; } back = document.activeElement; const s = all().get(sel); $('krSTitle').textContent = s.title; $('krSArt').textContent = s.artist || ''; shown = -2; size(); mode(); paint(); $('krX').focus(); }
  const size = () => $('krStage').style.setProperty('--krz', S.kr.size);
  function mode() { const y = sync >= 0; $('krTap').hidden = !y; $('krUndo').hidden = !y; $('krDone').hidden = !y; $('krCtl').hidden = y; $('krStage').classList.toggle('sync', y); if (!y) $('krHint').textContent = ''; }
  // ---------- line times by tapping ----------
  function startSync(from) { const e = ent(); e.t = lines.map((_, i) => i < from && Number.isFinite(e.t[i]) ? e.t[i] : null); if (!from) e.off = 0; sync = from; if (!stage) open(true); mode(); shown = -2; seek(from && Number.isFinite(e.t[from - 1]) ? e.t[from - 1] + (e.off || 0) - 1 : 0); paint(); start(); }
  function tap() {
    if (sync < 0) return; if (!playing) { start(); return; } const e = ent(), prev = e.t.slice(0, sync).findLast(Number.isFinite) ?? -1, t = Math.max(0, au.currentTime - 0.12 - (e.off || 0)); if (t <= prev + 0.15) return;
    e.t[sync++] = Math.round(t * 100) / 100; store(); try { navigator.vibrate?.(15); } catch {} if (sync >= lines.length) { endSync(); toast('Eşleme tamam'); } else paint();
  }
  function undo() { if (sync <= 0) return; const e = ent(); e.t[--sync] = null; store(); shown = -2; seek(sync ? e.t[sync - 1] + (e.off || 0) - 0.5 : 0); paint(); }
  function endSync() { sync = -1; store(); calc(); mode(); rows(); if (stage) paint(); }
  // ---------- files ----------
  const isAudio = f => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name), bare = n => n.replace(/\.[a-z0-9]{2,4}$/i, '');
  function setLrc(k, r) { K[k] = { ...K[k], text: r.map(x => x[1]).join('\n'), t: r.map(x => Math.round(x[0] * 100) / 100), off: 0 }; store(); }
  async function add(fs, one) {
    const pool = [...all().values()], done = [], miss = [], by = new Map(); let full = false;
    for (const f of fs.filter(isAudio)) {
      let k = one || matchSong(f.name, pool.filter(s => !done.includes(s.k)));
      if (!k) { const p = bare(f.name).replace(/[([].*?[)\]]/g, ' ').replace(/^\s*\d{1,3}\s*[-._]+\s*/, '').replace(/_/g, ' ').split(/\s+[-–—]\s+/).map(x => x.trim()).filter(Boolean), title = p.at(-1) || bare(f.name); k = fold(title); if (!k) { miss.push(f.name); continue; } if (!all().has(k)) { K[k] = { title, artist: p.length > 1 ? p[0] : '', t: [], off: 0 }; store(); } }
      try { await songFiles.put(k, f); done.push(k); by.set(bare(f.name), k); } catch { full = true; miss.push(f.name); }
    }
    for (const f of fs.filter(x => /\.(lrc|txt)$/i.test(x.name))) { const k = one || by.get(bare(f.name)) || matchSong(f.name, [...all().values()]), x = await f.text(), r = parseLrc(x); if (!k) { miss.push(f.name); continue; } if (r) setLrc(k, r); else { K[k] = { ...K[k], text: split(x).join('\n'), t: [], off: 0 }; store(); } if (!done.includes(k)) done.push(k); }
    for (const f of fs) if (!isAudio(f) && !/\.(lrc|txt)$/i.test(f.name)) miss.push(f.name);
    $('krSearch').value = ''; if (done.length) { await choose(done[0], false); toast(done.length > 1 ? `${done.length} şarkı eklendi` : 'Şarkı eklendi'); dispatchEvent(new Event('elpedali-files')); } else list();
    if (miss.length) say(`${full ? 'Kaydedilemeyenler var (cihazda yer kalmamış olabilir). ' : ''}Eklenemeyen dosyalar: ${miss.join(', ')}`);
  }
  let one = false, delT = 0; const arm = on => { clearTimeout(delT); delT = on ? setTimeout(() => arm(false), 4000) : 0; $('krDel').textContent = on ? 'Emin misin? Kaldır' : "Mp3'ü kaldır"; };
  $('krAdd').onclick = () => { one = false; $('krFile').multiple = true; $('krFile').click(); }; $('krOne').onclick = () => { one = true; $('krFile').multiple = false; $('krFile').click(); };
  $('krFile').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) add(fs, one && sel); };
  $('krDel').onclick = async () => { if (!delT) return arm(true); arm(false); try { await songFiles.del(sel); } catch { toast('Kaldırılamadı'); return; } await choose(sel, false); dispatchEvent(new Event('elpedali-files')); toast('Mp3 kaldırıldı'); };
  // ---------- controls ----------
  $('krPlay').onclick = $('krSPlay').onclick = toggle; $('krGo').onclick = () => { if (!playing) seek(0); open(true); start(); }; $('krSync').onclick = () => startSync(0); $('krX').onclick = () => open(false);
  $('krTap').onpointerdown = e => { e.preventDefault(); tap(); }; $('krUndo').onclick = undo; $('krDone').onclick = () => { endSync(); toast('Kaydedildi'); };
  $('krVox').oninput = $('krVox2').oninput = e => { S.kr.vox = +e.target.value; vox(); save(); }; $('krSm').onclick = () => { S.kr.size = Math.max(0.6, S.kr.size - 0.1); size(); save(); }; $('krLg').onclick = () => { S.kr.size = Math.min(1.8, S.kr.size + 0.1); size(); save(); };
  for (const x of ['krSeek', 'krSSeek']) { $(x).oninput = () => { dragging = true; }; $(x).onchange = e => { dragging = false; seek(e.target.value / 1000 * (au.duration || 0)); if (stage) paint(); }; }
  $('krOff').oninput = () => { if (!sel) return; ent().off = +$('krOff').value; store(); offTxt(); calc(); rows(); };
  $('krText').onchange = () => { // same line, same time: only new or changed lines lose their mark
    if (!sel) return; const v = $('krText').value, r = parseLrc(v); if (r) setLrc(sel, r); else { const e = ent(), old = lines.map((l, i) => [l, e.t[i]]), nu = split(v); let j = 0; e.t = nu.map(l => { const x = old.findIndex((o, i) => i >= j && o[0] === l); if (x < 0) return null; j = x + 1; return old[x][1] ?? null; }); e.text = nu.join('\n'); store(); }
    calc(); head(); list(); toast('Sözler kaydedildi');
  };
  let pickI = -1; $('krLines').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; pickI = +b.dataset.i; for (const x of $('krLines').children) x.classList.toggle('pick', x === b); $('krFrom').hidden = false; $('krFrom').textContent = `👆 ${pickI + 1}. satırdan itibaren yeniden eşle`; if (url) { seek(times[pickI]); start(); } };
  $('krFrom').onclick = () => { if (pickI >= 0 && pickI < lines.length && url) startSync(pickI); };
  $('krList').onclick = e => { const b = e.target.closest('button[data-k]'); if (!b) return; pickI = -1; $('krFrom').hidden = true; choose(b.dataset.k, false); $('krCard').scrollIntoView({ block: 'nearest' }); }; $('krSearch').oninput = list;
  let on = false; function vis() { const v = $('t-kara').classList.contains('sel'); if (v === on) return; on = v; if (!v) { pause(); return; } const c = current(), k = c && fold(c.title); if (!sel) { const s = S.kr.sel; choose(k && songFiles.has(k) ? k : s && all().has(s) ? s : k || null, false); } else { calc(); head(); list(); } }
  new MutationObserver(vis).observe($('t-kara'), { attributes: true, attributeFilter: ['class'] }); songFiles.init().then(() => { on = false; vis(); });
  addEventListener('elpedali-panic', pause); for (const n of ['elpedali-lib', 'elpedali-lists']) addEventListener(n, () => { if (on) list(); });
  addEventListener('keydown', e => {
    if (S.tab !== 'kara' || e.target.matches?.('textarea,input:not([type=range]),select')) return;
    if (e.key === 'Escape' && stage) { open(false); e.stopImmediatePropagation(); return; } if (e.code !== 'Space') return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (sync >= 0) tap(); else toggle();
  }, true);
  return { pause };
}
