// Everything around a recording: the Kayıt window, count-in, the finished video, share / save, and "Kayıtlarım" (kept only in this browser, IndexedDB).
import { takes as shelf } from './songfiles.js';
import { fold } from './setlists.js';
import { SHAPES } from './recorder.js';
const mmss = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const mb = n => n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' GB' : n >= 1e7 ? Math.round(n / 1e6) + ' MB' : (n / 1e6).toFixed(1).replace('.', ',') + ' MB';
const day = t => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function initTakes({ S, save, $, esc, toast, rec, eng, ready, begin, hd, hold, quiet, tap, playing, mic }) {
  S.rec = { shape: 'dik', count: 3, text: true, dust: true, ...S.rec };
  const dlg = $('recDlg'), vid = $('recVideo'); let cur = null, url = '', count = 0, busy = false, untap = null, song = null, items = [], retry = false;
  const say = (t = '') => { $('recMsg').textContent = t; $('recMsg').hidden = !t; };
  // ---------- the window: menu or one video ----------
  function drop() { vid.pause(); vid.removeAttribute('src'); vid.load(); if (url) { const u = url; url = ''; setTimeout(() => URL.revokeObjectURL(u), 60000); } cur = null; }
  const show = () => { if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; };
  function menu() {
    drop(); hold('rec', false); $('recT').textContent = 'Kayıt'; $('recBack').hidden = true; $('recOne').hidden = true; $('recMenu').hidden = false; paint(); list(); show(); level();
  }
  function paint() {
    for (const [id, k] of [['recShape', 'shape'], ['recCount', 'count']]) for (const b of $(id).children) { const on = b.dataset.v === String(S.rec[k]); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); }
    $('recText').checked = S.rec.text; $('recDust').checked = S.rec.dust; $('recMic').checked = S.src !== 'off'; $('recMicN').hidden = S.src === 'off'; $('recGoS').textContent = (ready() ? '' : 'Kamera açılır. ') + (S.rec.count ? `${S.rec.count} saniye sayar, sonra başlar` : 'Hemen başlar');
  }
  async function list() {
    try { items = (await shelf.all()).sort((a, b) => b[0] - a[0]); } catch { items = []; }
    $('recN').textContent = items.length ? `${items.length} video · ${mb(items.reduce((n, [, v]) => n + v.blob.size, 0))}` : '';
    $('recList').innerHTML = items.map(([k, v]) => `<div class="rcrow"><button data-k="${k}"><span class="rcpic">${v.thumb ? `<img src="${esc(v.thumb)}" alt="">` : ''}<i>\ue001</i></span><span><b>${esc(v.title || 'Video')}</b><small>${day(k)} · ${mmss(v.sec)} · ${mb(v.blob.size)}</small></span></button></div>`).join('') || '<p class="small">Çektiğin videolar burada saklanır.</p>';
  }
  // a finished video. All sound stays off while it is watched or shared
  function one(k, v, fresh) {
    drop(); hold('rec', true); cur = { k, v }; url = URL.createObjectURL(v.blob); vid.poster = v.thumb || ''; vid.src = url;
    const mp4 = v.blob.type.includes('mp4'), opus = /opus/i.test(v.blob.type), name = [fold(v.title || '').replace(/ /g, '-') || 'el-pedali', new Date(k).toLocaleString('sv').slice(0, 16).replace(/[: ]/g, '-')].join('-') + (mp4 ? '.mp4' : '.webm');
    cur.file = new File([v.blob], name, { type: v.blob.type.split(';')[0] }); $('recDl').href = url; $('recDl').download = name;
    $('recT').textContent = fresh ? 'Videon hazır' : v.title || 'Video'; $('recBack').hidden = false; $('recMenu').hidden = true; $('recOne').hidden = false; $('recOne').classList.toggle('wide', v.shape === 'yatay'); arm(false);
    let can = false; try { can = !!navigator.canShare?.({ files: [cur.file] }); } catch {} $('recShare').hidden = !can; $('recDl').classList.toggle('main', !can);
    $('recInfo').textContent = `${day(k)} · ${mmss(v.sec)} · ${mb(v.blob.size)}` + (!mp4 ? ' · WebM: Instagram kabul etmezse CapCut ile MP4 yap.' : opus ? ' · MP4, sesi Opus: Instagram sessiz gösterirse CapCut ile yeniden kaydet.' : ' · MP4');
    say(v.yt ? 'YouTube’un sesi videoya girmez. Şarkının mp3’ünü yüklersen müzik de girer.' : ''); show();
  }
  // some recordings do not tell their length until they were read to the end once
  vid.onloadedmetadata = () => { if (vid.duration === Infinity) { vid.ondurationchange = () => { if (vid.duration !== Infinity) { vid.ondurationchange = null; vid.currentTime = 0; } }; vid.currentTime = 1e7; } };
  dlg.addEventListener('close', () => { drop(); hold('rec', false); });
  $('recClose').onclick = () => dlg.close(); $('recBack').onclick = menu;
  $('recList').onclick = e => { const b = e.target.closest('button[data-k]'), it = b && items.find(([k]) => k === +b.dataset.k); if (it) one(...it); };
  $('recShare').onclick = async () => {
    if (!cur) return; vid.pause(); say(); try { await navigator.share({ files: [cur.file] }); } catch (e) { if (e.name !== 'AbortError') say('Paylaşım açılamadı. İndir’e dokun, videoyu galeriden paylaş.'); }
  };
  $('recDl').addEventListener('click', () => { vid.pause(); say('İndiriliyor. Videoyu İndirilenler klasöründe bulursun.'); });
  const arm = on => { $('recDel').classList.toggle('warn', on); $('recDel').textContent = on ? 'Silinsin mi? Evet, sil' : '\ue025 Sil'; };
  $('recDel').onclick = async () => { if (!$('recDel').classList.contains('warn')) return arm(true); const k = cur?.k; try { await shelf.del(k); } catch {} menu(); };
  $('recNew').onclick = () => go(); $('recGo').onclick = () => go();
  const pick = (id, k, num) => { $(id).onclick = e => { const b = e.target.closest('button'); if (!b) return; S.rec[k] = num ? +b.dataset.v : b.dataset.v; save(); paint(); }; };
  pick('recShape', 'shape'); pick('recCount', 'count', true);
  $('recText').onchange = e => { S.rec.text = e.target.checked; save(); }; $('recDust').onchange = e => { S.rec.dust = e.target.checked; save(); };
  $('recMic').onchange = async e => { await mic(e.target.checked); paint(); };
  // shows that sound arrives
  let lvT = 0; function level() { clearInterval(lvT); lvT = setInterval(() => { if (!dlg.open || $('recMenu').hidden) return clearInterval(lvT); $('recLv').style.width = Math.min(100, Math.sqrt(eng.recLevel?.() || 0) * 130) + '%'; }, 80); }

  // ---------- recording ----------
  const label = t => { $('btnRec').dataset.l = t; $('recPill').querySelector('b').textContent = t; };
  let was = false; // body.recon: the camera fills the whole screen behind everything else
  function marks() { const on = rec.on || count > 0; $('btnRec').classList.toggle('on', on); $('recPill').classList.toggle('on', on); $('stage').classList.toggle('recording', rec.on); document.body.classList.toggle('recon', on); if (on !== was) { was = on; requestAnimationFrame(place); } $('btnRec').setAttribute('aria-label', on ? 'Kaydı bitir' : 'Kayıt'); $('recCnt').hidden = !count; if (!on) label('Kayıt'); place(); }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function go() {
    if (busy || rec.on) return; busy = true; const id = ++go.n, off = () => go.n !== id;
    try {
      if (dlg.open) dlg.close(); if (!ready()) { await begin(); if (!ready()) return; }
      await hold('rec', false); if (off()) return;
      const sharp = hd(true);
      for (count = S.rec.count; count > 0; count--) { $('recCnt').querySelector('b').textContent = count; label('İptal'); marks(); await wait(1000); if (off()) return; }
      count = 0; await Promise.race([sharp, wait(700)]); if (off()) return; run();
    } finally { if (go.n === id) { count = 0; busy = false; if (!rec.on) { hd(false); marks(); } } }
  } go.n = 0;
  function run() {
    song = playing(); untap ||= tap(); let end; try { end = rec.start(eng.recDest.stream, S.rec.shape); } catch { stopTap(); toast('Bu tarayıcı video kaydedemiyor'); return; }
    label('0:00'); marks(); end.then(done);
  }
  const stopTap = () => { untap?.(); untap = null; };
  async function done({ blob, sec, thumb, failed }) {
    if (failed && sec < 5 && !retry) { retry = true; if (!document.hidden) { run(); return; } } // this format is listed but does not work here: the next one
    retry = false; stopTap(); hd(false); marks(); if (failed) { toast('Kayıt yapılamadı'); return; }
    quiet(); const k = Date.now(), v = { title: song?.title || '', yt: !!song?.yt, sec, thumb, shape: S.rec.shape, blob }; one(k, v, true);
    try { await shelf.put(k, v); navigator.storage?.persist?.().catch(() => {}); } catch { say('Yer kalmadığı için video burada saklanamadı. Kapatmadan önce indir ya da paylaş.'); }
  }
  function stop() { if (rec.on) rec.stop(); else if (count) { go.n++; count = 0; busy = false; hd(false); marks(); toast('Kayıt iptal'); } }
  const press = () => { if (rec.on || count) stop(); else if (!$('krStage').hidden || !$('liveStage').hidden) go(); else menu(); };
  $('btnRec').onclick = press; $('recPill').onclick = press;
  // leaving the page freezes the picture: the recording ends there and is kept
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  addEventListener('beforeunload', e => { if (rec.on) e.preventDefault(); });
  // ---------- the small button: on the full-screen pages, and while recording when the camera is scrolled away ----------
  function place() {
    const p = $('recPill'), full = !$('krStage').hidden ? $('krStage') : !$('liveStage').hidden ? $('liveStage') : null, home = full || document.body; if (p.parentNode !== home) home.appendChild(p);
    p.classList.toggle('rcfull', !!full); const on = rec.on || count > 0; p.hidden = full === $('krStage') ? false : full ? !on : !(on && $('btnRec').getBoundingClientRect().bottom < 40); // the stage screen shows it only while a recording runs, to end it
  }
  for (const id of ['krStage', 'liveStage']) new MutationObserver(place).observe($(id), { attributes: true, attributeFilter: ['hidden'] }); addEventListener('scroll', () => { if (rec.on || count) place(); }, { passive: true }); place();
  let shown = -1;
  return { go, stop, toggle: () => rec.on || count ? stop() : go(), get open() { return dlg.open; }, get text() { return S.rec.text; }, get dust() { return S.rec.dust; }, get shape() { return S.rec.shape in SHAPES ? S.rec.shape : 'dik'; }, get on() { return rec.on || count > 0; },
    tick() { const s = Math.floor(rec.seconds); if (s !== shown) { shown = s; label(mmss(s)); const p = playing(); if (p) song = { title: song?.title || p.title, yt: song?.yt || p.yt }; } } };
}
