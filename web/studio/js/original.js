// "Orijinal" view: plays the user's own audio file of a song if there is one, else the original recording with the embedded YouTube player (which stays visible while playing, as YouTube requires).
import { ORIGINALS } from './originals.js';
import { sets, songRow, fold } from './setlists.js';
import { songFiles, matchSong } from './songfiles.js';
const KEY = 'elpedali-orig'; // own links per song: { normalised title: video id }
export function ytId(s) {
  const t = String(s).trim(); if (/^[\w-]{11}$/.test(t)) return t;
  const m = t.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})(?![\w-])/); return m ? m[1] : null;
}
let apiP = null; export const ytApi = () => apiP ||= new Promise((ok, no) => {
  if (window.YT?.Player) return ok(); const old = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { old?.(); ok(); };
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { apiP = null; s.remove(); no(new Error('net')); }; document.head.appendChild(s);
});
const mmss = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

export function initOriginal({ S, $, esc, toast, lib, picked, onPlay }) {
  const base = new Map(ORIGINALS.map(([title, artist, ...ids]) => [fold(title), { title, artist, ids }]));
  let own = {}; try { own = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  const isOpen = () => !$('orFoot').hidden, live = () => $('t-orig').classList.contains('sel') && isOpen();
  function panel(on) { $('orFoot').hidden = !on; $('orPnl').setAttribute('aria-expanded', on); if (!on) pause(); }
  let sel = null, tries = [], player = null, ready = false, playing = false, wantPlay = false, dragging = false, failed = false;
  const au = new Audio(); let local = false, url = ''; // own file
  const has = k => songFiles.has(k) || idsOf(k).length > 0;
  const idsOf = k => own[k] ? [own[k]] : base.get(k)?.ids || [];
  // every song of the library plus the built-in list, alphabetical
  function songs() {
    const m = new Map([...base].map(([k, v]) => [k, { k, title: v.title, artist: v.artist }]));
    for (const s of lib()) { const k = fold(s.title); if (k) m.set(k, { k, title: s.title, artist: base.get(k)?.artist || s.artist || '' }); }
    return [...m.values()].sort((a, b) => a.title.localeCompare(b.title, 'tr'));
  }
  const shownSongs = () => sets.apply(songs(), s => s.k);
  function list() {
    const q = fold($('orSearch').value), all = shownSongs().filter(s => !q || fold(s.title + ' ' + s.artist).includes(q));
    $('orCount').textContent = shownSongs().length + ' şarkı';
    $('orList').innerHTML = all.map(s => { const ok = has(s.k), on = s.k === sel; return songRow(esc, { k: s.k, title: s.title, artist: (songFiles.has(s.k) ? '\ue00e ' : '') + (ok ? s.artist : 'link ekle'), attr: `data-k="${esc(s.k)}"`, lead: `<i>${ok ? (on && playing ? '\ue004' : '\ue001') : '\ue00a'}</i>`, cur: on, cls: 'orrow' }); }).join('') || sets.emptyHtml(songs().length, q, esc, '');
  }
  function head() {
    const s = songs().find(x => x.k === sel); $('orTitle').textContent = s ? s.title : 'Şarkı seç'; $('orNowT').innerHTML = s ? esc(s.title) + (s.artist ? ` <span>${esc(s.artist)}</span>` : '') : 'Şarkı seçilmedi';
    $('orArtist').textContent = !s ? '' : songFiles.has(sel) ? (s.artist ? s.artist + ' · ' : '') + 'kendi dosyan' : own[sel] ? 'Kendi linkin' : s.artist; $('orLink').value = '';
    $('orLink').placeholder = idsOf(sel).length ? 'Başka bir kayıt için YouTube linki yapıştır' : 'YouTube linkini yapıştır'; $('orSave').textContent = idsOf(sel).length ? 'Linki değiştir' : 'Linki kaydet';
    const f = songFiles.has(sel); $('orFile').textContent = f ? '\ue00e Dosyayı değiştir' : "\ue00e Kendi mp3'ünü yükle"; $('orFileDel').hidden = !f; $('orPnl').hidden = f;
    $('orReset').hidden = !(own[sel] && base.has(sel));
  }
  function paint() { document.body.classList.toggle('orplay', local && playing); $('orPlay').textContent = playing ? '\ue004 Durdur' : '\ue001 Çal'; $('orPlay').classList.toggle('on', playing); for (const b of $('orList').querySelectorAll('button[data-k]')) { const on = b.dataset.k === sel; b.parentNode.classList.toggle('cur', on); if (has(b.dataset.k)) b.firstChild.textContent = on && playing ? '\ue004' : '\ue001'; } }
  const say = t => { $('orMsg').innerHTML = t; $('orMsg').hidden = !t; };
  function next() { // error on this video: try the next known recording of the same song
    const bad = tries.shift(); if (tries.length) { load(tries[0]); return; }
    failed = true; playing = false; paint(); say(`Bu kayıt uygulama içinde açılmıyor. <a href="https://www.youtube.com/watch?v=${encodeURIComponent(bad)}" target="_blank" rel="noopener">YouTube'da aç</a> ya da başka bir link yapıştır.`);
  }
  function load(id) { if (wantPlay) player.loadVideoById(id); else player.cueVideoById(id); }
  // ---------- own file ----------
  function drop() { local = false; au.pause(); au.removeAttribute('src'); au.load(); if (url) URL.revokeObjectURL(url); url = ''; }
  async function openFile(k) {
    let r = null; try { r = await songFiles.get(k); } catch {}
    if (sel !== k || !local) return; if (!r?.blob) { say('Dosya okunamadı. Yeniden yükle.'); return; }
    if (url) URL.revokeObjectURL(url); url = au.src = URL.createObjectURL(r.blob); if (wantPlay) au.play().catch(() => {});
  }
  const auState = () => { if (!local) return; const p = !au.paused && !au.ended; if (p === playing) return; playing = p; if (p) onPlay?.(); paint(); };
  au.onplay = au.onpause = au.onended = auState;
  au.onloadedmetadata = () => { if (local) time(au.currentTime, dur()); };
  au.onerror = () => { if (!local || !au.src || !url) return; playing = false; paint(); say('Bu dosya çalınamadı. mp3, m4a ya da wav dosyası dene.'); };
  const dur = () => local ? (isFinite(au.duration) ? au.duration : 0) : player?.getDuration?.() || 0;
  async function addFiles(fs) {
    if (!fs.length) return; const all = songs(), ok = [], miss = []; let err = false;
    if (fs.length === 1 && !sel) { toast('Önce bir şarkı seç'); return; }
    for (const f of fs) {
      const k = fs.length === 1 ? sel : matchSong(f.name, all); if (!k || ok.includes(k) || !(f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name))) { miss.push(f.name); continue; }
      try { await songFiles.put(k, f); ok.push(k); } catch { err = true; miss.push(f.name); }
    }
    list(); if (ok.includes(sel)) await choose(sel, false); else head();
    toast(ok.length ? `${ok.length} şarkıya dosya eklendi` : 'Dosya eklenemedi');
    if (miss.length) say(`${err ? 'Kaydedilemeyenler var (telefonda yer kalmamış olabilir). ' : ''}${fs.length === 1 ? 'Bu dosya eklenemedi' : 'Eklenemeyen dosyalar (şarkıyı seçip tek tek yükle)'}: ${esc(miss.join(', '))}`);
  }
  let delT = 0;
  const delArm = on => { clearTimeout(delT); delT = on ? setTimeout(() => delArm(false), 4000) : 0; $('orFileDel').textContent = on ? 'Emin misin? Kaldır' : 'Dosyayı kaldır'; };
  $('orFile').onclick = () => $('orFileIn').click();
  $('orFileIn').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; addFiles(fs); };
  $('orFileDel').onclick = async () => { if (!delT) return delArm(true); delArm(false); try { await songFiles.del(sel); } catch { toast('Kaldırılamadı'); return; } list(); choose(sel, false); toast('Dosya kaldırıldı'); };
  $('chPlay').addEventListener('click', () => { if (local && playing) pause(); }); // the chord page starts its own backing
  songFiles.init().then(() => { if (songFiles.has(sel) && !playing) choose(sel, false); if (shown) list(); });
  async function choose(k, play) {
    const f = songFiles.has(k); if (play && !f) panel(true); drop(); sel = k; tries = [...idsOf(k)]; failed = false; wantPlay = play; playing = false; say(''); head(); paint(); time(0, 0);
    if (f) { local = true; panel(false); if (player && ready) player.stopVideo(); wantPlay = play; return openFile(k); }
    if (!tries.length) { player && ready && player.stopVideo(); say('Bu şarkının linki yok. YouTube linkini aşağıya yapıştır.'); panel(true); $('orLink').focus({ preventScroll: true }); return; }
    if (!play && !player) return;
    try { await ytApi(); } catch { say('YouTube açılamadı. İnternet bağlantını kontrol edip tekrar dene.'); return; }
    if (sel !== k) return;
    if (player) { if (ready) load(tries[0]); return; }
    player = new YT.Player('orPlayer', { width: 200, height: 200, videoId: tries[0], playerVars: { playsinline: 1, rel: 0, origin: location.origin }, events: {
      onReady: () => { ready = true; if (local || !tries.length) return; if (!live()) wantPlay = false; load(tries[0]); },
      onStateChange: e => { const p = e.data === 1 || e.data === 3; if (local) { if (p) player.pauseVideo(); return; } if (p && !live()) { player.pauseVideo(); return; } if (p !== playing) { playing = p; if (p) onPlay?.(); paint(); } if (e.data === 1) say(''); },
      onError: () => { if (!local) next(); } } });
  }
  function time(a, b) { $('orNow').textContent = mmss(a); $('orDur').textContent = mmss(b); if (!dragging) $('orSeek').value = b ? a / b * 1000 : 0; }
  const pause = () => { wantPlay = false; if (local) au.pause(); else if (ready) player.pauseVideo(); };
  const resume = () => { wantPlay = true; if (local) { if (url) au.play().catch(() => {}); } else { panel(true); player.playVideo(); } };
  const canResume = () => local || (ready && !failed && tries.length);
  function toggle() { if (!sel) { const l = shownSongs(); if (l[0]) { picked(l[0].k); choose(l[0].k, true); } return; } if (playing) pause(); else if (canResume()) resume(); else choose(sel, true); }
  const step = d => { const l = shownSongs().filter(s => has(s.k)), i = l.findIndex(s => s.k === sel); if (l.length) { const k = l[i < 0 ? 0 : (i + d + l.length) % l.length].k; picked(k); choose(k, true); } };
  setInterval(() => { if (!playing) return; if (local) time(au.currentTime, dur()); else if (ready) time(player.getCurrentTime?.() || 0, dur()); }, 400);

  $('orList').onclick = e => { const b = e.target.closest('button[data-k]'); if (!b) return; $('orListBox').open = false; if ($('orSearch').value) { $('orSearch').value = ''; list(); } picked(b.dataset.k); if (b.dataset.k === sel && playing) pause(); else if (b.dataset.k === sel && canResume()) resume(); else choose(b.dataset.k, true); $('orCard').scrollIntoView({ block: 'nearest' }); };
  $('orPnl').onclick = () => { const was = playing; panel(!isOpen()); if (was) toast('Pencere kapandı, kayıt durdu'); };
  $('orPlay').onclick = toggle; $('orPrev').onclick = () => step(-1); $('orNext').onclick = () => step(1);
  $('orSearch').oninput = list;
  $('orSeek').oninput = () => { dragging = true; if (local || ready) $('orNow').textContent = mmss($('orSeek').value / 1000 * dur()); };
  $('orSeek').onchange = () => { dragging = false; const t = $('orSeek').value / 1000 * dur(); if (local) au.currentTime = t; else if (ready) player.seekTo(t, true); };
  const saveOwn = () => { try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { toast('Kaydedilemedi'); } };
  $('orSave').onclick = () => { if (!sel) { toast('Önce bir şarkı seç'); return; } const id = ytId($('orLink').value); if (!id) { toast('Geçerli bir YouTube linki yapıştır'); return; } own[sel] = id; saveOwn(); list(); choose(sel, true); };
  $('orLink').onkeydown = e => { if (e.key === 'Enter') $('orSave').click(); };
  $('orReset').onclick = () => { delete own[sel]; saveOwn(); list(); choose(sel, true); };
  // tab opened: show the song that is open in the other views; tab left: YouTube stops (no hidden playback allowed), an own file goes on
  let shown = false;
  function sync() { const on = $('t-orig').classList.contains('sel'); if (on === shown) return; shown = on; if (!on) { if (!local) pause(); return; } const k = S.songKey; if (k && k !== sel && songs().some(s => s.k === k)) { pause(); choose(k, false); } else head(); list(); $('orList').querySelector('.cur')?.scrollIntoView({ block: 'nearest' }); $('orCard').scrollIntoView({ block: 'nearest' }); }
  new MutationObserver(sync).observe($('t-orig'), { attributes: true, attributeFilter: ['class'] }); sync();
  addEventListener('elpedali-panic', pause); addEventListener('elpedali-arrange', () => { if (!local) pause(); }); for (const n of ['elpedali-lists', 'elpedali-files']) addEventListener(n, () => { if (shown) list(); }); addEventListener('elpedali-lib', () => { if (shown) list(); });
  addEventListener('keydown', e => { if (S.tab !== 'orig' || e.code !== 'Space' || e.target.matches?.('input,select,textarea')) return; e.preventDefault(); e.stopImmediatePropagation(); document.activeElement?.blur?.(); if (!e.repeat) toggle(); }, true);
  // for the video recorder: the sound of the own file, straight from the player
  let oc = null, od = null; const tap = () => { if (!oc) { oc = new (window.AudioContext || window.webkitAudioContext)(); const s = oc.createMediaElementSource(au); od = oc.createMediaStreamDestination(); s.connect(oc.destination); s.connect(od); } oc.resume?.(); return od.stream; };
  return { pause, tap, songs, ids: idsOf, get now() { return playing ? { title: songs().find(s => s.k === sel)?.title || '', yt: !local } : null; } };
}
