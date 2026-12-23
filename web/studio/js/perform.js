// Live-performance features: Sahne (song stems + sections), Pad (samples) and Solo (chord synth).
import { putFile, delFile } from './store.js';
import { SongPlayer, detectTempo } from './stage.js';
import { PadBank } from './pads.js';
import { initSongPage } from './songpage.js';
import { initOriginal } from './original.js';
import { initKaraoke } from './karaoke.js';
import { initSets, fold } from './setlists.js';
import { accidentals, accName, SoloSynth, Arpeggiator, parseProg, noteSet, midiName, SOUND_NAMES, SCALES, SCALE_GROUPS, KEY_NAMES, scaleRoot, isTone, isRoot, ARP_RATES, ARP_PATTERNS } from './solo.js';

const PAD_KEYS = 'qwerasdf';
const SEC_NAMES = ['İntro', 'Kıta', 'Nakarat', 'Köprü', 'Solo', 'Nakarat 2', 'Outro'];

export function initPerform(ctx) {
  const { S, save, eng, hands, toast, $, esc } = ctx;
  let uid = Date.now();
  const nid = p => p + (uid++).toString(36);
  const newSong = () => ({ id: nid('s'), name: 'Yeni şarkı', bpm: 120, beats: 4, offset: 0, stems: [], sections: [] });
  S.songs ??= []; if (!S.songs.length) S.songs.push(newSong());
  if (!S.songs.some(s => s.id === S.song)) S.song = S.songs[0].id;
  S.pads = Array.from({ length: 8 }, (_, i) => ({ fileId: '', name: '', mode: 'shot', quant: 'off', vol: 1, fx: false, ...(S.pads?.[i] || {}) }));
  S.solo = { prog: 'Am F C G', cur: 0, set: 'penta', sound: 'lead', slide: 0.3, free: false, oct: 2, base: 3, gate: 'pinch', pad: false, viaFx: true, bars: 2, auto: false, level: 0.7, key: 'chord', sus: 'on', style: 'pose', decay: 0.14, arp: false, arpSrc: 'chord', arpPat: 'up', arpRate: '4', arpOct: 2, arpGate: 0.6, arpSwing: 0, arpSound: 'pluck', arpLevel: 0.7, arpBg: false, ...S.solo };
  const song = () => S.songs.find(s => s.id === S.song);
  const fmtT = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const info = t => { $('sgInfo').textContent = t; };
  let player = null, pads = null, synth = null, arp = null;

  // ================= SAHNE =================
  const renderSongSel = () => { $('songSel').innerHTML = S.songs.map(s => `<option value="${esc(s.id)}"${s.id === S.song ? ' selected' : ''}>${esc(s.name)}</option>`).join(''); };
  const sortedSecs = () => [...song().sections].sort((a, b) => a.bar - b.bar);
  let secKey = '';
  function renderSections() {
    const secs = sortedSecs();
    $('sgSections').innerHTML = secs.map((s, i) => `<button data-j="${i}"><b>${i + 1}</b> ${esc(s.name)}<small>ölçü ${s.bar}</small></button>`).join('') || '<p class="small">Henüz bölüm yok. “Şarkı ayarları” içinden ekle ya da otomatik böl.</p>';
    secKey = '';
  }
  function renderMixer() {
    $('sgStems').innerHTML = song().stems.map((s, i) => `<div class="mx" data-i="${i}"><span class="nm">${esc(s.name)}</span><input type="range" min="0" max="1.5" step="0.01" value="${s.vol}" data-f="vol" aria-label="${esc(s.name)} ses seviyesi"><button data-f="mute" class="${s.mute ? 'warn' : ''}" aria-label="Sustur">M</button><button data-f="solo" class="${s.solo ? 'on' : ''}" aria-label="Solo">S</button></div>`).join('') || '<p class="small">Stem yok. Aşağıdaki “Şarkı ayarları”ndan yükle.</p>';
  }
  function renderSetup() {
    const sg = song();
    $('sgName').value = sg.name; $('sgBpm').value = sg.bpm; $('sgOffset').value = (+sg.offset).toFixed(2); $('sgBeats').value = sg.beats;
    $('sgStemList').innerHTML = sg.stems.map((s, i) => `<div class="mm" data-i="${i}"><input type="text" value="${esc(s.name)}" data-f="name" aria-label="Stem adı"><button data-f="del" aria-label="Sil">✕</button></div>`).join('');
    $('sgSecList').innerHTML = sg.sections.map((s, i) => `<div class="mm" data-i="${i}"><input type="text" value="${esc(s.name)}" data-f="sname" aria-label="Bölüm adı"><input type="number" min="1" value="${s.bar}" data-f="sbar" aria-label="Başlangıç ölçüsü"><button data-f="sdel" aria-label="Sil">✕</button></div>`).join('');
  }
  const renderScene = () => { renderSongSel(); renderSections(); renderMixer(); renderSetup(); };

  async function reload() {
    if (!eng.ac || !player) return;
    try { await player.load(song(), (i, n, name) => info(`Çözülüyor ${i + 1}/${n}: ${name}`)); info(song().stems.length ? `${song().stems.length} stem hazır · ${fmtT(player.duration)}` : 'Stem yok'); }
    catch (e) { info('Yüklenemedi: ' + (e.message || e)); }
  }
  async function addFiles(files) {
    const list = [...files].filter(f => f.type.startsWith('audio') || /\.(wav|mp3|ogg|m4a|flac|aac|opus)$/i.test(f.name));
    if (!list.length) return toast('Ses dosyası seç');
    const sg = song(); info('Kaydediliyor…');
    for (const f of list.sort((a, b) => a.name.localeCompare(b.name))) {
      const id = nid('f'); await putFile(id, f, f.name);
      sg.stems.push({ fileId: id, name: f.name.replace(/\.[^.]+$/, ''), vol: 1, mute: false, solo: false });
    }
    save(); renderMixer(); renderSetup();
    if (eng.ac) await reload(); else info('Dosyalar kaydedildi. Başlat’a basınca yüklenir.');
  }
  $('sgFiles').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
  const drop = $('sgDrop');
  for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('hot'); });
  for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('hot'); });
  drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));

  $('songSel').onchange = async e => { player?.stop(true); S.song = e.target.value; save(); renderScene(); await reload(); };
  $('songNew').onclick = async () => { const s = newSong(); S.songs.push(s); S.song = s.id; save(); player?.stop(true); renderScene(); await reload(); $('sgSetup').open = true; };
  $('songDel').onclick = async () => {
    if (S.songs.length < 2 && !song().stems.length) return;
    if (!confirm(`“${song().name}” silinsin mi?`)) return;
    for (const st of song().stems) await delFile(st.fileId);
    S.songs = S.songs.filter(s => s.id !== S.song); if (!S.songs.length) S.songs.push(newSong());
    S.song = S.songs[0].id; save(); player?.stop(true); renderScene(); await reload();
  };
  $('sgName').onchange = e => { song().name = e.target.value || 'Şarkı'; save(); renderSongSel(); };
  const setBpm = v => { song().bpm = Math.max(40, Math.min(240, +v || 120)); $('sgBpm').value = song().bpm; save(); };
  $('sgBpm').onchange = e => setBpm(e.target.value);
  $('sgHalf').onclick = () => setBpm(song().bpm / 2); $('sgDouble').onclick = () => setBpm(song().bpm * 2);
  $('sgBeats').onchange = e => { song().beats = Math.max(2, Math.min(12, +e.target.value || 4)); save(); };
  $('sgOffset').onchange = e => { song().offset = Math.max(0, +e.target.value || 0); save(); };
  $('sgOffNow').onclick = () => { if (!player) return toast('Önce Başlat'); song().offset = player.pos(); $('sgOffset').value = song().offset.toFixed(2); save(); toast('1. vuruş burası'); };
  $('sgDetect').onclick = () => {
    if (!player?.stems.length) return toast('Önce stem yükle ve Başlat’a bas');
    const i = song().stems.findIndex(s => /drum|davul|perc|beat|kick|click/i.test(s.name));
    const r = detectTempo(player.stems[i >= 0 ? i : 0].buf); setBpm(r.bpm); song().offset = r.offset; $('sgOffset').value = r.offset.toFixed(2); save();
    info(`Tahmin: ${r.bpm} BPM · ilk vuruş ${r.offset.toFixed(2)} sn (yanlışsa ½ / ×2 ile düzelt)`);
  };
  $('sgAuto').onclick = () => {
    const sg = song(), n = Math.max(1, +$('sgAutoBars').value || 8); if (!player?.duration) return toast('Önce stem yükle ve Başlat’a bas');
    const total = Math.floor(player.barAt(player.duration) - 1e-6); sg.sections = [];
    for (let b = 1, k = 0; b <= total; b += n, k++) sg.sections.push({ name: SEC_NAMES[k] || 'Bölüm ' + (k + 1), bar: b });
    save(); renderSections(); renderSetup();
  };
  $('sgSecAdd').onclick = () => {
    const sg = song(), bar = player ? Math.max(1, Math.round(player.barAt(player.pos()))) : 1;
    sg.sections.push({ name: SEC_NAMES[sg.sections.length] || 'Bölüm ' + (sg.sections.length + 1), bar }); save(); renderSections(); renderSetup();
  };
  $('sgStemList').addEventListener('input', e => { const i = +e.target.closest('.mm').dataset.i; if (e.target.dataset.f === 'name') { song().stems[i].name = e.target.value; save(); renderMixer(); } });
  $('sgStemList').addEventListener('click', async e => {
    if (e.target.dataset.f !== 'del') return; const i = +e.target.closest('.mm').dataset.i, st = song().stems[i];
    if (!confirm(`“${st.name}” silinsin mi?`)) return; await delFile(st.fileId); song().stems.splice(i, 1); save(); renderMixer(); renderSetup(); await reload();
  });
  $('sgSecList').addEventListener('input', e => {
    const i = +e.target.closest('.mm').dataset.i, f = e.target.dataset.f, s = song().sections[i];
    if (f === 'sname') s.name = e.target.value; if (f === 'sbar') s.bar = Math.max(1, +e.target.value || 1);
    save(); if (f === 'sname') { const b = $('sgSections').children[sortedSecs().indexOf(s)]; if (b) b.innerHTML = `<b>${sortedSecs().indexOf(s) + 1}</b> ${esc(s.name)}<small>ölçü ${s.bar}</small>`; }
  });
  $('sgSecList').addEventListener('change', e => { if (e.target.dataset.f === 'sbar') renderSections(); });
  $('sgSecList').addEventListener('click', e => { if (e.target.dataset.f === 'sdel') { song().sections.splice(+e.target.closest('.mm').dataset.i, 1); save(); renderSections(); renderSetup(); } });
  $('sgSections').onclick = e => { const b = e.target.closest('button'); if (b && player) player.jump(+b.dataset.j, $('sgQuant').value); else if (b) toast('Önce Başlat'); };
  $('sgStems').addEventListener('input', e => { if (e.target.dataset.f !== 'vol') return; const i = +e.target.closest('.mx').dataset.i; song().stems[i].vol = +e.target.value; player?.applyMix(); save(); });
  $('sgStems').addEventListener('click', e => {
    const f = e.target.dataset.f; if (f !== 'mute' && f !== 'solo') return;
    const i = +e.target.closest('.mx').dataset.i, st = song().stems[i]; st[f] = !st[f]; player?.applyMix(); save(); renderMixer();
  });
  $('sgPlay').onclick = () => player ? player.toggle() : toast('Önce Başlat');
  $('sgStop').onclick = () => player?.stop(true);
  $('sgPrev').onclick = () => player?.step(-1, $('sgQuant').value); $('sgNext').onclick = () => player?.step(1, $('sgQuant').value);
  $('sgLoop').onchange = e => { if (player) player.loopSec = e.target.checked; };
  $('panic').onclick = () => panic(); const toggleFs = () => {
    if (document.fullscreenElement) return document.exitFullscreen?.();
    const el = document.documentElement; if (!el.requestFullscreen) return toast('Bu tarayıcı tam ekranı desteklemiyor');
    el.requestFullscreen({ navigationUI: 'hide' }).catch(() => toast('Tam ekran açılamadı'));
  };
  $('fsBtn').onclick = $('btnFull').onclick = toggleFs;
  document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; $('btnFull').textContent = on ? '✕' : '⛶'; $('btnFull').setAttribute('aria-label', on ? 'Tam ekrandan çık' : 'Tam ekran'); $('fsBtn').textContent = on ? 'Tam ekrandan çık' : 'Tam ekran'; });

  function sceneFrame() {
    if (!player) return; player.tick();
    const p = player.pos(), idx = player.sectionAt(p), q = player.queued?.i ?? -1, bar = Math.max(1, Math.floor(player.barAt(p)));
    $('sgTime').textContent = `${fmtT(p)} / ${fmtT(player.duration)} · ölçü ${bar}`;
    const key = `${idx}|${q}`;
    if (key !== secKey) { secKey = key; [...$('sgSections').children].forEach((b, i) => { b.classList.toggle('sel', i === idx); b.classList.toggle('q', i === q); }); }
  }

  // ================= PAD =================
  let selPad = 0; const hitFlash = []; const QL = { '16': '1/16', '8': '1/8', beat: '1/4', bar: '1 ölçü', '2bar': '2 ölçü', '4bar': '4 ölçü' };
  function renderPads() {
    $('padGrid').innerHTML = S.pads.map((p, i) => `<button class="pad ${pads?.act[i] ? 'on' : ''} ${i === selPad ? 'sel' : ''}" data-i="${i}"><kbd>${PAD_KEYS[i].toUpperCase()}</kbd><b>${esc(p.name || 'Boş')}</b><small>${p.mode === 'loop' ? '⟳ döngü' : '▶ tek vuruş'}${p.quant && p.quant !== 'off' ? ' · ⌗' + QL[p.quant] : ''}${p.loopBeats ? ' · ' + p.loopBeats + 'v' : ''}</small><i class="ph" data-ph="${i}"></i></button>`).join('');
    const p = S.pads[selPad];
    $('padSel').textContent = `Pad ${selPad + 1}${p.name ? ' · ' + p.name : ''}`;
    $('padMode').value = p.mode; $('padQuant').value = p.quant; $('padVol').value = p.vol; $('padFx').checked = p.fx; $('padLoop').value = p.loopBeats || 0; $('padFit').checked = !!p.fit;
  }
  async function loadPad(i, file) {
    if (!file) return; const p = S.pads[i], id = nid('f'); await putFile(id, file, file.name);
    if (p.fileId) await delFile(p.fileId); p.fileId = id; p.name = file.name.replace(/\.[^.]+$/, ''); save(); renderPads(); toast(`Pad ${i + 1}: ${p.name}`);
  }
  function hitPad(i) { selPad = i; pads?.trigger(i).catch(e => toast(e.message || 'Çalınamadı')); hitFlash[i] = performance.now(); renderPads(); }
  $('padGrid').addEventListener('pointerdown', e => { const b = e.target.closest('.pad'); if (b) hitPad(+b.dataset.i); });
  $('padGrid').addEventListener('dragover', e => e.preventDefault());
  $('padGrid').addEventListener('drop', e => { e.preventDefault(); const b = e.target.closest('.pad'); if (b) { selPad = +b.dataset.i; loadPad(selPad, e.dataTransfer.files[0]); } });
  $('padFile').onchange = e => { loadPad(selPad, e.target.files[0]); e.target.value = ''; };
  $('padMode').onchange = e => { S.pads[selPad].mode = e.target.value; save(); renderPads(); };
  $('padQuant').onchange = e => { S.pads[selPad].quant = e.target.value; save(); renderPads(); };
  $('padLoop').onchange = e => { S.pads[selPad].loopBeats = +e.target.value; save(); renderPads(); };
  $('padFit').onchange = e => { S.pads[selPad].fit = e.target.checked; save(); };
  function drawPadLine() {
    const cv = $('padLine'); if (!cv || S.tab !== 'pad') return; const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr), h = Math.round(46 * dpr), p = S.pads[selPad]; if (!w) return; if (cv.width !== w) cv.width = w; if (cv.height !== h) cv.height = h; const c = cv.getContext('2d');
    const beats = p.loopBeats > 0 ? p.loopBeats : 4; c.fillStyle = '#1a1612'; c.fillRect(0, 0, w, h);
    for (let b = 0; b <= beats; b++) { const x = b / beats * (w - 2 * dpr) + dpr, bar = b % 4 === 0; c.fillStyle = bar ? '#ff6b1a' : '#6b6258'; c.fillRect(x - dpr / 2, bar ? 4 * dpr : 14 * dpr, dpr, h - (bar ? 8 : 20) * dpr); }
    if (pads) {
      const ph = pads.phase(selPad); if (ph >= 0) { const x = ph * (w - 2 * dpr) + dpr; c.fillStyle = '#fff'; c.fillRect(x - 1.5 * dpr, 0, 3 * dpr, h); }
      if (pads.waiting(selPad)) { const f = pads.info[selPad], x = 1 * dpr; c.fillStyle = '#ffd24a'; c.fillRect(x, 0, 4 * dpr, h); c.font = `${11 * dpr}px sans-serif`; c.fillText('hizalama bekliyor…', 10 * dpr, h - 6 * dpr); }
    }
    document.querySelectorAll('#padGrid .ph').forEach(el => { const ph = pads?.phase(+el.dataset.ph) ?? -1; el.style.width = ph >= 0 ? ph * 100 + '%' : '0'; });
  }
  $('padVol').oninput = e => { S.pads[selPad].vol = +e.target.value; pads?.setVol(selPad, S.pads[selPad].vol); save(); };
  $('padFx').onchange = e => { S.pads[selPad].fx = e.target.checked; pads?.gain(selPad); save(); };
  $('padClear').onclick = async () => { const p = S.pads[selPad]; pads?.stopPad(selPad); if (p.fileId) await delFile(p.fileId); p.fileId = ''; p.name = ''; save(); renderPads(); };

  // ================= SOLO =================
  let lastDiag = '', prog = [], notes = [], accs = [], up = false, nowN = null, strip = { on: false, x: 0.5, y: 0.6 }, keyIdx = null, gateOn = false, thumbT = false, soloX = 0.5, wasActive = false, soloT0 = 0, lastInfo = '';
  const rebuildNotes = () => {
    prog = parseProg(S.solo.prog); S.solo.cur = Math.max(0, Math.min(S.solo.cur, prog.length - 1));
    if (!['chord', 'penta', 'scale'].includes(S.solo.set) && !SCALES[S.solo.set]) S.solo.set = 'penta';
    notes = prog.length ? noteSet(prog[S.solo.cur], S.tab === 'chart' && S.chart.notes !== 'scale' ? 'chord' : S.solo.set, S.solo.base, S.solo.oct, S.solo.key) : [];
    accs = accidentals(notes);
  };
  function renderChords() {
    $('soChords').innerHTML = prog.map((c, i) => `<button data-c="${i}" class="${i === S.solo.cur ? 'sel' : ''}"><small>${i + 1}</small>${esc(c.name)}</button>`).join('') || '<p class="small">Geçerli akor yok. Örnek: Am F C G</p>';
    const bad = S.solo.prog.split(/[\s,|]+/).filter(Boolean).length - prog.length;
    $('soInfo2').textContent = bad > 0 ? `${bad} akor anlaşılamadı (örn. Am, F#m7, Cmaj7, Dsus4, E7).` : `Elinle çalabileceğin notalar: ${[...new Set(notes.slice(0, 14).map(n => midiName(n).replace(/\d+/, '')))].join(' ') || '—'} (${S.solo.oct} oktavda toplam ${notes.length} ses)`;
  }
  function selectChord(i, user = true) {
    if (!prog[i]) return; S.solo.cur = i; rebuildNotes(); renderChords(); save();
    if (!synth || S.tab !== 'solo') return;
    if (S.solo.pad) synth.chordOn(prog[i]);
    else if (user) { synth.chordOn(prog[i]); setTimeout(() => { if (!S.solo.pad) synth.chordOff(); }, 1100); }
  }
  const bind = (id, key, conv = v => v, after) => { const el = $(id); if (el.type === 'checkbox') el.checked = S.solo[key]; else el.value = S.solo[key]; el.oninput = el.onchange = () => { S.solo[key] = conv(el.type === 'checkbox' ? el.checked : el.value); save(); after?.(); }; };
  $('soSound').innerHTML = Object.entries(SOUND_NAMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  $('soProg').value = S.solo.prog; $('soProg').onchange = e => { S.solo.prog = e.target.value; S.solo.cur = 0; rebuildNotes(); renderChords(); save(); };
  const optG = (l, items) => `<optgroup label="${l}">${items.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</optgroup>`;
  $('soSet').innerHTML = optG('Akora göre', [['chord', 'Sadece akor sesleri'], ['penta', 'Otomatik pentatonik'], ['scale', 'Otomatik gam (7 nota)']]) + SCALE_GROUPS.map(([g, it]) => optG(g, it.map(([k, n]) => [k, n]))).join('');
  $('soKey').innerHTML = '<option value="chord">Akorun kökü (akorla değişir)</option>' + KEY_NAMES.map((n, i) => `<option value="${i}">${n} (sabit ton)</option>`).join('');
  const redo = () => { rebuildNotes(); renderChords(); };
  bind('soSet', 'set', v => v, redo); bind('soKey', 'key', v => v, redo);
  bind('soSound', 'sound', v => v, () => synth?.build(S.solo.sound));
  // arpeggiator controls
  const optS = o => Object.entries(o).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  $('soArpPat').innerHTML = optS(ARP_PATTERNS); $('soArpRate').innerHTML = optS(Object.fromEntries(Object.entries(ARP_RATES).map(([k, v]) => [k, v[0]])));
  $('soArpSound').innerHTML = optS(SOUND_NAMES);
  bind('soArp', 'arp', v => v, () => { arp?.reset(); }); bind('soArpSrc', 'arpSrc', v => v, () => arp?.reset());
  bind('soArpPat', 'arpPat'); bind('soArpRate', 'arpRate'); bind('soArpOct', 'arpOct', Number); bind('soArpGate', 'arpGate', Number);
  bind('soArpSwing', 'arpSwing', Number); bind('soArpSound', 'arpSound'); bind('soArpBg', 'arpBg');
  bind('soArpLevel', 'arpLevel', Number, () => { if (arp) arp.out.gain.value = S.solo.arpLevel; });
  const arpHand = { on: false, idx: 0 };
  function arpNotes() {
    const ch = prog[S.solo.cur]; if (!ch) return [];
    if (S.solo.arpSrc === 'chord') { const lo = 12 * (S.solo.base + 1), top = lo + 12 * S.solo.arpOct; return noteSet(ch, 'chord', S.solo.base, S.solo.arpOct).filter(n => n < top - 0.01); }
    if (!arpHand.on || !notes.length) return [];
    const st = [0, 2, 4, ...(notes.length >= 7 ? [6] : [])].map(d => notes[arpHand.idx + d]).map(n => n == null ? n : n + 12 * (S.solo.octUp || 0)).filter(n => n != null);
    const out = []; for (let o = 0; o < S.solo.arpOct; o++) for (const n of st) out.push(n + 12 * o); return out;
  }
  function arpClock() {
    const ac = eng.ac;
    if (player?.playing) return { anchor: ac.currentTime - player.pos() + (player.song?.offset || 0), bpm: player.bpm };
    if (eng.drums?.running) return { anchor: eng.drums.startTime, bpm: eng.bpm };
    return { anchor: arp.t0, bpm: eng.bpm };
  }
  if (S.solo.sus === 'thumb') S.solo.sus = 'on';
  bind('soSus', 'sus'); bind('soDecay', 'decay', Number); bind('soSlide', 'slide', Number);
  bind('soOct', 'oct', Number, () => { rebuildNotes(); renderChords(); });
  bind('soBase', 'base', Number, () => { rebuildNotes(); renderChords(); });
  if (!S.solo.bars) S.solo.bars = 2; S.solo.style ||= 'pose'; const styleSet = v => { S.solo.style = v; $('soStyle').value = v; $('chStyle').value = v; save(); };
  const octSet = v => { S.solo.octUp = +v || 0; $('soOctUp').value = $('chOctUp').value = String(S.solo.octUp); save(); };
  $('soOctUp').onchange = e => octSet(e.target.value); $('chOctUp').onchange = e => octSet(e.target.value); octSet(S.solo.octUp || 0);
  $('soStyle').onchange = e => styleSet(e.target.value); $('chStyle').onchange = e => styleSet(e.target.value); styleSet(S.solo.style);
  $('soAuto').checked = !!S.solo.auto; $('soAuto').onchange = e => { S.solo.auto = e.target.checked; if (S.solo.auto) soloT0 = eng.ac?.currentTime ?? 0; save(); };
  bind('soPad', 'pad', v => v, () => { if (!synth) return; if (S.solo.pad && S.tab === 'solo' && prog[S.solo.cur]) synth.chordOn(prog[S.solo.cur]); else synth.chordOff(); });
  bind('soFx', 'viaFx', v => v, () => routeSynth());
  bind('soBars', 'bars', Number, () => { soloT0 = eng.ac?.currentTime ?? 0; });
  bind('soLevel', 'level', Number, () => { if (synth) synth.out.gain.value = S.solo.level; });
  const setPad = on => { S.solo.pad = on; $('soPad').checked = on; if (!synth) return; if (on && prog[S.solo.cur]) synth.chordOn(prog[S.solo.cur]); else synth.chordOff(); save(); };
  // tap a chord = it keeps sounding until tapped again (or fist / another chord)
  $('soChords').onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.c;
    if (S.solo.pad && S.solo.cur === i) { setPad(false); toast('Akor durdu'); return; }
    S.solo.cur = i; rebuildNotes(); renderChords(); setPad(true); };
  function routeSynth() { if (!synth) return; synth.out.disconnect(); synth.out.connect(S.solo.viaFx ? eng.chainIn : eng.master); }
  const sc = $('soStrip');
  const stripXY = e => { const r = sc.getBoundingClientRect(); strip.x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); strip.y = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)); };
  sc.addEventListener('pointerdown', e => { sc.setPointerCapture(e.pointerId); stripXY(e); strip.on = true; });
  sc.addEventListener('pointermove', e => { if (strip.on) stripXY(e); });
  for (const ev of ['pointerup', 'pointercancel']) sc.addEventListener(ev, () => { strip.on = false; });

  let lastTab = null;
  function soloFrame(now) {
    hands.digitHold = S.tab === 'solo' || S.tab === 'chart' ? 280 : 650;
    if (!synth) return;
    if (lastTab !== S.tab) { lastTab = S.tab; rebuildNotes(); renderChords(); }
    const onTab = S.tab === 'solo' || S.tab === 'chart', arpWant = S.solo.arp && (onTab || (S.solo.arpBg && S.solo.arpSrc === 'chord'));
    arp.cfg = S.solo;
    if (arpWant && !arp.running) { arp.start(); if (!wasActive) soloT0 = eng.ac.currentTime; } else if (!arpWant && arp.running) arp.stop();
    if (!onTab) {
      if (wasActive) { synth.silence(); wasActive = false; }
      if (arpWant) { if (!prog.length) rebuildNotes(); autoAdvance(); }
      return;
    }
    if (!wasActive) { wasActive = true; soloT0 = eng.ac.currentTime; if (S.tab === 'solo' && S.solo.pad && prog[S.solo.cur]) synth.chordOn(prog[S.solo.cur]); rebuildNotes(); renderChords(); }
    if (S.tab === 'solo') autoAdvance();
    if (!notes.length) { $('soDiag').textContent = 'Çalınacak nota yok: akor listesi boş ya da anlaşılmadı (Solo → Akorlar).'; return; }
    soloLead();
  }
  function autoAdvance() {
    if (S.solo.auto && S.solo.bars > 0 && prog.length > 1) {
      const bars = player?.playing ? Math.floor(Math.max(0, player.barAt(player.pos()) - 1) / S.solo.bars)
        : Math.floor((eng.ac.currentTime - soloT0) / (4 * 60 / eng.bpm * S.solo.bars));
      const i = ((bars % prog.length) + prog.length) % prog.length; if (i !== S.solo.cur) selectChord(i, false);
    }
  }
  // ♯♭ zone: above this line (camera height, 0 = top) the hand plays the notes between the lines
  const accOn = () => S.solo.acc && accs.length > 0;
  if (S.solo.acc == null) S.solo.acc = true; S.solo.accY = Math.max(0.25, Math.min(0.65, +S.solo.accY || 0.42));
  const accUI = () => { for (const e of document.querySelectorAll('.accOn')) e.checked = S.solo.acc; for (const e of document.querySelectorAll('.accY')) { e.value = 1 - S.solo.accY; e.closest('label').hidden = !S.solo.acc; } };
  document.addEventListener('input', e => { if (e.target.matches?.('.accOn')) S.solo.acc = e.target.checked; else if (e.target.matches?.('.accY')) S.solo.accY = 1 - e.target.value; else return; accUI(); save(); }); accUI();
  let XA = 0.06, XB = 0.94, accLine = S.solo.accY; // the playable part of the camera picture; follows what the screen shows of it
  function soloLead() {
    const style = S.solo.style || 'pose'; let x = soloX, y = 0.6, tilt = 0.5, gate = false, vib = 0, sus = S.solo.sus !== 'off', slideOk = style !== 'step';
    if (strip.on) { x = strip.x; y = strip.y; gate = true; up = y > 0.5; }
    else if (keyIdx != null) { up = false; x = keyIdx / Math.max(1, notes.length - 1); gate = true; }
    else if (hands.seen.A) {
      x = hands.raw['A.x'] != null ? soloX * 0.5 + 0.5 * Math.max(0, Math.min(1, (hands.raw['A.x'] - XA) / (XB - XA))) : soloX; y = hands.val['A.y'] ?? 0.5; tilt = hands.val['A.tilt'] ?? 0.5;
      const hy = 1 - (hands.raw['A.y'] ?? 0); up = hy < accLine + (up ? 0.025 : -0.025);
      gate = true; // sound while the hand is visible
      vib = Math.max(0, Math.min(1, (Math.abs(tilt - 0.5) - 0.15) / 0.35));
      const pr = hands.raw['A.pinch']; if (!thumbT && pr < 0.35) thumbT = true; else if (thumbT && pr > 0.55) thumbT = false;
      // pose style: thumb out = separate sustained notes, fist / thumb tucked = glide through the in-between pitches
      slideOk = style === 'glide' || (style === 'pose' && thumbT);
    } else gateOn = false;
    x = Math.max(0, Math.min(1, x)); soloX = x;
    const idx = x * (notes.length - 1), lo = Math.floor(idx), hi = Math.min(notes.length - 1, lo + 1);
    const sh = 12 * (S.solo.octUp || 0), cont = notes[lo] + (notes[hi] - notes[lo]) * (idx - lo) + sh, step = notes[Math.round(idx)] + sh;
    const acc = accOn() && up ? accs.reduce((a, b) => Math.abs(b.pos - idx) < Math.abs(a.pos - idx) ? b : a) : null, play = acc ? acc.n + sh : slideOk ? cont : step; nowN = gate ? { n: play, acc } : null;
    synth.glide = slideOk ? 0.006 + S.solo.slide * 0.14 : 0.004;
    const handArp = S.solo.arp && S.solo.arpSrc === 'hand';
    if (handArp) { if (gate && !arpHand.on) arp.reset(); arpHand.on = gate; arpHand.idx = Math.max(0, Math.min(notes.length - 1, Math.round(idx))); arp.bright = y; } else arpHand.on = false;
    synth.decay = S.solo.decay;
    synth.update(play, y, vib, gate && !handArp, sus, !slideOk);
    const txt = `${acc ? accName(play).join(' / ') : midiName(Math.round(play))} · ${prog[S.solo.cur]?.name || ''}${gate ? ' ♪' : ''}`;
    if (S.tab === 'solo' && txt !== lastInfo) { lastInfo = txt; $('soInfo').textContent = txt; }
    if (S.tab !== 'solo') return;
    drawStrip();
    const dg = `El ${hands.seen.A ? '✓' : '✗ yok'} · ${style === 'pose' ? (thumbT ? 'yumruk: kayma' : 'başparmak açık: tek tek') : style === 'glide' ? 'kayarak' : 'tek tek'}${S.solo.arp ? ' · arp ' + (arp?.running ? 'çalıyor' : 'BEKLİYOR') : ''}${eng.muted ? ' · MUTE!' : ''}`;
    if (dg !== lastDiag) { lastDiag = dg; $('soDiag').textContent = dg; }
  }
  // the sharps / flats as black keys between y0 and y1; X maps a line position to x
  function drawAccs(c, X, y0, y1, dpr, label) {
    const step = Math.abs(X(1) - X(0)); let gap = Infinity; accs.forEach((a, i) => { if (i) gap = Math.min(gap, Math.abs(X(a.pos) - X(accs[i - 1].pos))); });
    const kw = Math.max(9 * dpr, Math.min(46 * dpr, gap * 0.86, step * 0.9)), fs = Math.max(8 * dpr, Math.min(15 * dpr, kw * 0.52));
    for (const a of accs) {
      const x = X(a.pos), hot = nowN?.acc === a, nm = accName(a.n); c.fillStyle = hot ? '#5be37d' : '#0b0908d9'; c.strokeStyle = hot ? '#fff' : '#ffd23f99'; c.lineWidth = 1.5 * dpr;
      c.beginPath(); c.roundRect(x - kw / 2, y0 - 10 * dpr, kw, y1 - y0 + 10 * dpr, 7 * dpr); c.fill(); c.stroke();
      c.font = `700 ${fs}px "IBM Plex Sans",sans-serif`; nm.forEach((t, k) => label(t, x, y1 - 8 * dpr - (nm.length - 1 - k) * fs * 1.15, hot ? '#06210e' : '#ffd23f'));
    }
  }
  function drawStrip() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(sc.clientWidth * dpr), h = Math.round(sc.clientHeight * dpr); if (!w) return;
    if (sc.width !== w) sc.width = w; if (sc.height !== h) sc.height = h; const c = sc.getContext('2d');
    c.clearRect(0, 0, w, h); const ch = prog[S.solo.cur]; if (!ch) return;
    const X = q => (notes.length > 1 ? q / (notes.length - 1) : 0.5) * (w - 40 * dpr) + 20 * dpr, A = accOn(), top = A ? h / 2 : 24 * dpr, ly = A ? h - 8 * dpr : 16 * dpr;
    notes.forEach((n, i) => {
      const x = X(i), tone = isTone(n, ch), root = isRoot(n, scaleRoot(ch, S.solo.key));
      c.fillStyle = root ? '#ff6b1a' : tone ? '#f3ece4' : '#5d544b'; c.fillRect(x - (root ? 2 : 1) * dpr, top, (root ? 4 : 2) * dpr, h - top - (A ? 24 * dpr : 0));
      if (notes.length <= 22 || tone || root) { c.font = `600 ${(notes.length > 22 ? 9 : 11) * dpr}px "IBM Plex Sans",sans-serif`; c.textAlign = 'center'; c.fillText(midiName(n), x, ly); }
    });
    if (A) drawAccs(c, X, 0, h / 2 - 2 * dpr, dpr, (t, x, y, col) => { c.textAlign = 'center'; c.fillStyle = col; c.fillText(t, x, y); });
    const cx = soloX * (w - 40 * dpr) + 20 * dpr, hi = A && up; c.fillStyle = '#5be37d'; if (!hi) c.fillRect(cx - 2 * dpr, A ? h / 2 : 0, 4 * dpr, A ? h / 2 : h);
  }

  // ================= gestures / keys / panic =================
  function onAction(id) {
    if (id === 'octup' || id === 'coctup') { octSet(S.solo.octUp ? 0 : 1); toast(S.solo.octUp ? '⬆ +1 oktav' : '⬇ Normal oktav'); return; }
    if (id === 'cplay' || id === 'cstop') return songPage.act(id);
    if (id === 'pstop') { pads?.panic(); return; }
    if (id === 'sstop') { if (S.solo.pad) { setPad(false); toast('Akor durdu'); } return; }
    const i = { sc1: 0, sc2: 1, sc3: 2, sc4: 3 }[id]; if (i != null && prog[i]) { S.solo.cur = i; rebuildNotes(); renderChords(); setPad(true); toast('🎹 ' + prog[i].name); }
  }
  function panic() {
    dispatchEvent(new Event('elpedali-panic')); songPage?.panic(); latched = null; if (S.solo.pad) { S.solo.pad = false; $('soPad').checked = false; save(); } player?.stop(); pads?.panic(); synth?.silence(); if (S.solo.arp) { S.solo.arp = false; $('soArp').checked = false; arp?.stop(); save(); } eng.drums?.stop(); eng.loop('stop');
    $('drPlay').textContent = '▶ Davul'; $('drPlay').classList.remove('on'); toast('PANİK'); try { navigator.vibrate?.(60); } catch {}
  }
  addEventListener('keydown', e => {
    if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return panic();
    if (e.code === 'Space') { // global start / stop (accompaniment, song, drums, loop, arp, stems)
      e.preventDefault(); document.activeElement?.blur?.(); if (e.repeat) return;
      const ls = eng.loopState?.state, busy = songPage.playing || eng.drums?.running || songPage.comp?.running || player?.playing || arp?.running || ls === 'play' || ls === 'dub' || ls === 'rec';
      if (busy) { panic(); toast('■ Durduruldu'); }
      else if (S.tab === 'drums') $('drPlay').click();
      else if (S.tab === 'looper') $('lpPlay').click();
      else if (!songPage.start()) $('drPlay').click();
      return;
    }
    if (e.repeat) return; const k = e.key.toLowerCase();
    if (S.tab === 'scene') {
      if (/^[1-9]$/.test(k)) player?.jump(+k - 1, $('sgQuant').value);
      else if (e.key === 'ArrowRight') player?.step(1, $('sgQuant').value); else if (e.key === 'ArrowLeft') player?.step(-1, $('sgQuant').value);
    } else if (S.tab === 'pad') { const i = PAD_KEYS.indexOf(k); if (i >= 0) hitPad(i); }
    else if (S.tab === 'solo') {
      if (/^[1-9]$/.test(k)) selectChord(+k - 1);
      const ki = 'asdfghjkl'.indexOf(k); if (ki >= 0 && notes.length) keyIdx = Math.min(notes.length - 1, ki + (e.shiftKey ? 9 : 0));
    }
  });
  addEventListener('keyup', e => { if ('asdfghjkl'.includes(e.key.toLowerCase())) keyIdx = null; });

  // ================= stage overlay (camera view) =================
  const pinch = {}; const GRID = { y0: 0.2, y1: 0.84 };
  function draw(c, P, w, h, dpr, flip) {
    const label = (t, x, y, col) => { c.save(); c.translate(x, y); if (flip) c.scale(-1, 1); c.textAlign = 'center'; c.fillStyle = col; c.fillText(t, 0, 0); c.restore(); };
    if (S.tab === 'pad') {
      const cw = w / 4, rh = h * (GRID.y1 - GRID.y0) / 2, now = performance.now(); c.font = `700 ${16 * dpr}px "IBM Plex Sans",sans-serif`;
      for (let i = 0; i < 8; i++) {
        const vc = i % 4, row = i >> 2, col = flip ? 3 - vc : vc, x = col * cw, y = h * GRID.y0 + row * rh, p = S.pads[i];
        const hot = now - (hitFlash[i] || 0) < 180 || pads?.act[i];
        c.fillStyle = hot ? '#ff6b1acc' : p.fileId ? '#000a' : '#0006'; c.fillRect(x + 4 * dpr, y + 4 * dpr, cw - 8 * dpr, rh - 8 * dpr);
        c.strokeStyle = '#fff6'; c.lineWidth = 2 * dpr; c.strokeRect(x + 4 * dpr, y + 4 * dpr, cw - 8 * dpr, rh - 8 * dpr);
        label(`${PAD_KEYS[i].toUpperCase()} · ${p.name || 'boş'}`, x + cw / 2, y + rh / 2 + 6 * dpr, '#fff');
      }
      for (const hd of hands.lms) {
        const a = hd.lm[4], b = hd.lm[8], [x, y] = P({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        c.fillStyle = '#5be37d'; c.beginPath(); c.arc(x, y, 8 * dpr, 0, 7); c.fill();
        const st = pinch[hd.lab], pr = hd.f.pinch;
        if (!st && pr < 0.3) {
          pinch[hd.lab] = true; const col = Math.floor(x / cw), row = Math.floor((y - h * GRID.y0) / rh);
          if (col >= 0 && col < 4 && row >= 0 && row < 2) hitPad((flip ? 3 - col : col) + row * 4);
        } else if (st && pr > 0.5) pinch[hd.lab] = false;
      }
      for (const l of ['L', 'R']) if (!hands.lms.some(x => x.lab === l)) pinch[l] = false;
    }
    if ((S.tab === 'solo' || S.tab === 'chart') && notes.length) {
      const ch = prog[S.solo.cur], A = accOn(), [ox, oy] = P({ x: 0, y: 0 }), [ex, ey] = P({ x: 1, y: 1 }), v0 = Math.max(0, -ox / (ex - ox)), v1 = Math.min(1, (w - ox) / (ex - ox)); XA = v0 + 0.07 * (v1 - v0); XB = v1 - 0.07 * (v1 - v0);
      const at = v => { v = XA + (XB - XA) * v; return P({ x: flip ? 1 - v : v, y: 0 })[0]; }, X = q => at(notes.length > 1 ? q / (notes.length - 1) : 0.5);
      const ty = A ? Math.max(h * 0.2, Math.min(h * 0.75, h * S.solo.accY)) : h * 0.16, end = Math.min(h * 0.86, h - 62 * dpr); accLine = (ty - oy) / (ey - oy);
      notes.forEach((n, i) => {
        const x = X(i), tone = isTone(n, ch), root = isRoot(n, scaleRoot(ch, S.solo.key));
        c.fillStyle = root ? '#ff6b1acc' : tone ? '#ffffff88' : '#ffffff33'; c.fillRect(x - dpr, ty, root ? 3 * dpr : 2 * dpr, end - ty);
        c.font = `600 ${12 * dpr}px "IBM Plex Sans",sans-serif`; if (tone) label(midiName(n), x, A ? end + 15 * dpr : h * 0.14, root ? '#ff6b1a' : '#fff');
      });
      if (A) {
        drawAccs(c, X, Math.min(h * 0.12, ty - 60 * dpr), ty - 4 * dpr, dpr, label);
        c.fillStyle = up && nowN ? '#5be37d' : '#ffd23f'; c.fillRect(0, ty - 1 * dpr, w, 2 * dpr);
        c.font = `600 ${11 * dpr}px "IBM Plex Sans",sans-serif`; label('♯♭ elini bu çizginin üstüne kaldır', w / 2, ty + 14 * dpr, '#ffd23f');
      }
      const cx = at(soloX), hi = A && up; c.fillStyle = '#5be37d'; if (hi) c.fillRect(cx - 2 * dpr, ty - 6 * dpr, 4 * dpr, 12 * dpr); else c.fillRect(cx - 2 * dpr, ty, 4 * dpr, end - ty);
      if (nowN) { // the note being played, large, beside the line
        const t = nowN.acc ? accName(nowN.n).join(' / ') : midiName(Math.round(nowN.n)), fs = 26 * dpr; c.font = `800 ${fs}px "IBM Plex Sans",sans-serif`; const tw = c.measureText(t).width + 20 * dpr, bx = Math.max(tw / 2 + 4 * dpr, Math.min(w - tw / 2 - 4 * dpr, cx)), by = ty + (end - ty) * 0.5;
        c.fillStyle = '#5be37d'; c.beginPath(); c.roundRect(bx - tw / 2, by - fs, tw, fs * 1.4, 10 * dpr); c.fill(); label(t, bx, by - fs * 0.05, '#06210e');
      }
    }
  }

  // ================= setup =================
  async function startAudio() {
    player = new SongPlayer(eng); player.init(); player.loopSec = $('sgLoop').checked;
    player.onChange = () => { $('sgPlay').textContent = player.playing ? '❚❚ Duraklat' : '▶ Oynat'; $('sgPlay').classList.toggle('on', player.playing); };
    pads = new PadBank(eng, player, () => S.pads); pads.onChange = renderPads;
    synth = new SoloSynth(eng.ac); if (pendingVoice) synth.chordVoice = pendingVoice; synth.build(S.solo.sound); synth.out.gain.value = S.solo.level; routeSynth();
    arp = new Arpeggiator(eng.ac, synth.out); arp.out.gain.value = S.solo.arpLevel; arp.cfg = S.solo; arp.getNotes = arpNotes; arp.getClock = arpClock;
    reload();
  }
  rebuildNotes(); renderChords(); renderScene(); renderPads();
  // hooks used by the Şarkı (chord sheet) tab
  let latched = null, pendingVoice = null;
  const soloApi = {
    setup(progStr, set, key) {
      Object.assign(S.solo, { prog: progStr, cur: 0, set, key });
      $('soProg').value = progStr; $('soSet').value = set; $('soKey').value = key; rebuildNotes(); renderChords(); save();
    },
    toggle(name) { // tap a chord = sounds until tapped again
      const i = prog.findIndex(c => c.name === name); if (i < 0 || !synth) return;
      if (latched === name) { latched = null; synth.chordOff(); return; }
      latched = name; synth.chordOn(prog[i], 3, true);
    },
    setChordVoice(fn) { if (synth) synth.chordVoice = fn; else pendingVoice = fn; },
    latched: () => latched,
    pick(name) { const i = prog.findIndex(c => c.name === name); if (i < 0 || i === S.solo.cur) return; S.solo.cur = i; rebuildNotes(); },
    refresh() { rebuildNotes(); },
    chord(name) {
      let i = prog.findIndex(c => c.name === name); if (i < 0) return;
      S.solo.cur = i; rebuildNotes(); renderChords();
      if (synth) { synth.chordOn(prog[i]); setTimeout(() => { if (!S.solo.pad) synth.chordOff(); }, 1100); }
    },
  };
  const songPage = initSongPage({ S, save, eng, $, esc, toast, solo: soloApi });
  const orig = initOriginal({ S, $, esc, toast, lib: () => songPage.lib, current: () => songPage.song, onPlay: () => { kara?.pause(); if (songPage.playing || songPage.comp?.running) songPage.panic(); }, onLeave: k => songPage.openKey(k) });
  const kara = initKaraoke({ S, save, $, esc, toast, songs: orig.songs, ids: orig.ids, lib: () => songPage.lib, current: () => songPage.song, onPlay: () => { orig.pause(); if (songPage.playing || songPage.comp?.running) songPage.panic(); } });
  const setsUI = initSets({ $, esc, toast, songs: orig.songs }); addEventListener('elpedali-lib', () => setsUI.refresh());
  return { get synth() { return synth; }, get player() { return player; }, get arp() { return arp; }, get songPage() { return songPage; }, startAudio, frame: now => { sceneFrame(); soloFrame(now); drawPadLine(); songPage.frame(now); }, draw, onAction, panic, renderPads };
}
