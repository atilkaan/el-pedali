// "Orijinal" tab: plays the original recording of a song with the embedded YouTube player (the small player stays visible, as YouTube requires).
import { ORIGINALS } from './originals.js';
import { sets, star, fold } from './setlists.js';
const KEY = 'elpedali-orig'; // own links per song: { normalised title: video id }
export function ytId(s) {
  const t = String(s).trim(); if (/^[\w-]{11}$/.test(t)) return t;
  const m = t.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})(?![\w-])/); return m ? m[1] : null;
}
const mmss = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

export function initOriginal({ S, $, esc, toast, lib, current, onPlay, onLeave }) {
  const base = new Map(ORIGINALS.map(([title, artist, ...ids]) => [fold(title), { title, artist, ids }]));
  let own = {}; try { own = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  const isOpen = () => !$('orFoot').hidden, live = () => $('t-orig').classList.contains('sel') && isOpen();
  function panel(on) { $('orFoot').hidden = !on; $('orPnl').setAttribute('aria-expanded', on); if (!on) pause(); }
  let sel = null, tries = [], player = null, ready = false, apiP = null, playing = false, wantPlay = false, dragging = false, failed = false;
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
    $('orList').innerHTML = all.map(s => { const has = idsOf(s.k).length, on = s.k === sel; return `<div class="orrow${on ? ' sel' : ''}"><button data-k="${esc(s.k)}"><i>${has ? (on && playing ? '❚❚' : '▶') : '＋'}</i><b>${esc(s.title)}</b><small>${has ? esc(s.artist) : 'link ekle'}</small></button>${star(s.k, esc, s.title)}</div>`; }).join('') || '<p class="small">Bu listede şarkı yok.</p>';
  }
  function head() {
    const s = songs().find(x => x.k === sel); $('orTitle').textContent = s ? s.title : 'Şarkı seç';
    $('orArtist').textContent = !s ? '' : own[sel] ? 'Kendi linkin' : s.artist; $('orLink').value = '';
    $('orLink').placeholder = idsOf(sel).length ? 'Başka bir kayıt için YouTube linki yapıştır' : 'YouTube linkini yapıştır'; $('orSave').textContent = idsOf(sel).length ? 'Linki değiştir' : 'Linki kaydet';
    $('orReset').hidden = !(own[sel] && base.has(sel));
  }
  function paint() { $('orPlay').textContent = playing ? '❚❚ Durdur' : '▶ Çal'; $('orPlay').classList.toggle('on', playing); for (const b of $('orList').querySelectorAll('button[data-k]')) { const on = b.dataset.k === sel; b.parentNode.classList.toggle('sel', on); if (idsOf(b.dataset.k).length) b.firstChild.textContent = on && playing ? '❚❚' : '▶'; } }
  const say = t => { $('orMsg').innerHTML = t; $('orMsg').hidden = !t; };
  const api = () => apiP ||= new Promise((ok, no) => {
    if (window.YT?.Player) return ok(); const old = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { old?.(); ok(); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { apiP = null; s.remove(); no(new Error('net')); }; document.head.appendChild(s);
  });
  function next() { // error on this video: try the next known recording of the same song
    const bad = tries.shift(); if (tries.length) { load(tries[0]); return; }
    failed = true; playing = false; paint(); say(`Bu kayıt uygulama içinde açılmıyor. <a href="https://www.youtube.com/watch?v=${bad}" target="_blank" rel="noopener">YouTube'da aç</a> ya da başka bir link yapıştır.`);
  }
  function load(id) { if (wantPlay) player.loadVideoById(id); else player.cueVideoById(id); }
  async function choose(k, play) {
    if (play) panel(true); sel = k; S.orSel = k; tries = [...idsOf(k)]; failed = false; wantPlay = play; playing = false; say(''); head(); paint(); time(0, 0);
    if (!tries.length) { player && ready && player.stopVideo(); say('Bu şarkının linki yok. YouTube linkini aşağıya yapıştır.'); panel(true); $('orLink').focus({ preventScroll: true }); return; }
    if (!play && !player) return;
    try { await api(); } catch { say('YouTube açılamadı. İnternet bağlantını kontrol edip tekrar dene.'); return; }
    if (sel !== k) return;
    if (player) { if (ready) load(tries[0]); return; }
    player = new YT.Player('orPlayer', { width: 200, height: 200, videoId: tries[0], playerVars: { playsinline: 1, rel: 0, origin: location.origin }, events: {
      onReady: () => { ready = true; if (!live()) wantPlay = false; load(tries[0]); },
      onStateChange: e => { const p = e.data === 1 || e.data === 3; if (p && !live()) { player.pauseVideo(); return; } if (p !== playing) { playing = p; if (p) onPlay?.(); paint(); } if (e.data === 1) say(''); },
      onError: () => next() } });
  }
  function time(a, b) { $('orNow').textContent = mmss(a); $('orDur').textContent = mmss(b); if (!dragging) $('orSeek').value = b ? a / b * 1000 : 0; }
  const pause = () => { wantPlay = false; if (ready) player.pauseVideo(); };
  function toggle() { if (!sel) { const l = shownSongs(); if (l[0]) choose(l[0].k, true); return; } if (!player || !ready || failed) { choose(sel, true); return; } if (playing) pause(); else { panel(true); wantPlay = true; player.playVideo(); } }
  const step = d => { const l = shownSongs().filter(s => idsOf(s.k).length), i = l.findIndex(s => s.k === sel); if (l.length) choose(l[i < 0 ? 0 : (i + d + l.length) % l.length].k, true); };
  setInterval(() => { if (ready && playing) time(player.getCurrentTime?.() || 0, player.getDuration?.() || 0); }, 400);

  $('orList').onclick = e => { const b = e.target.closest('button[data-k]'); if (!b) return; picked = true; if (b.dataset.k === sel && playing) pause(); else if (b.dataset.k === sel && ready && !failed && tries.length) { panel(true); wantPlay = true; player.playVideo(); } else choose(b.dataset.k, true); $('orCard').scrollIntoView({ block: 'nearest' }); };
  $('orPnl').onclick = () => { const was = playing; panel(!isOpen()); if (was) toast('Pencere kapandı, kayıt durdu'); };
  $('orPlay').onclick = toggle; $('orPrev').onclick = () => step(-1); $('orNext').onclick = () => step(1);
  $('orSearch').oninput = list;
  $('orSeek').oninput = () => { dragging = true; if (ready) $('orNow').textContent = mmss($('orSeek').value / 1000 * player.getDuration()); };
  $('orSeek').onchange = () => { dragging = false; if (ready) player.seekTo($('orSeek').value / 1000 * player.getDuration(), true); };
  const saveOwn = () => { try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { toast('Kaydedilemedi'); } };
  $('orSave').onclick = () => { if (!sel) { toast('Önce bir şarkı seç'); return; } const id = ytId($('orLink').value); if (!id) { toast('Geçerli bir YouTube linki yapıştır'); return; } own[sel] = id; saveOwn(); list(); choose(sel, true); };
  $('orLink').onkeydown = e => { if (e.key === 'Enter') $('orSave').click(); };
  $('orReset').onclick = () => { delete own[sel]; saveOwn(); list(); choose(sel, true); };
  // tab opened: show the song that is open in "Şarkı"; tab left: stop (YouTube allows no hidden playback)
  let shown = false, picked = false;
  function sync() { const on = $('t-orig').classList.contains('sel'); if (on === shown) return; shown = on; if (!on) { pause(); if (picked && sel && S.tab === 'chart') onLeave?.(sel); picked = false; return; } const c = current(), k = c && fold(c.title); if (!playing && k && k !== sel) choose(k, false); else head(); list(); $('orList').querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); $('orCard').scrollIntoView({ block: 'nearest' }); }
  new MutationObserver(sync).observe($('t-orig'), { attributes: true, attributeFilter: ['class'] }); sync();
  addEventListener('elpedali-panic', pause); addEventListener('elpedali-lists', () => { if (shown) list(); }); addEventListener('elpedali-lib', () => { if (shown) list(); });
  addEventListener('keydown', e => { if (S.tab !== 'orig' || e.code !== 'Space' || e.target.matches?.('input,select,textarea')) return; e.preventDefault(); e.stopImmediatePropagation(); document.activeElement?.blur?.(); if (!e.repeat) toggle(); }, true);
  return { pause, songs };
}
