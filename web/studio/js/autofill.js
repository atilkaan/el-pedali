// Gives every song that has a recording but no chord sheet its chords (found in the recording itself, chordscan.js) and its words (karaoke.js → lyrics library), and puts it on the song list.
// Works through the songs one by one in the background, waits while music plays and goes on where it stopped.
import { RATE } from './chordscan.js';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let wk = null, wid = 0; const jobs = new Map();
function scan(x) {
  if (!wk) { wk = new Worker(new URL('./chordscan.js', import.meta.url), { type: 'module' }); wk.onmessage = e => { jobs.get(e.data.id)?.(e.data.r); jobs.delete(e.data.id); }; wk.onerror = () => { for (const f of jobs.values()) f(null); jobs.clear(); wk = null; }; }
  return new Promise(ok => { const id = ++wid; jobs.set(id, ok); wk.postMessage({ id, x }, [x.buffer]); });
}
// audio file → mono samples at the rate the chord finder wants (at most ten minutes)
async function samples(blob) {
  const b = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer()), n = Math.min(b.length, RATE * 600), x = new Float32Array(n), C = Math.min(2, b.numberOfChannels); for (let c = 0; c < C; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / C; } return x;
}
export function initFill({ S, save, $, esc, REC, songFiles, songChords, putAuto, autoOf, busy, title, kind, key, midi, todo, words, after }) {
  let on = 0, st = null, end = '', up = false, more = []; const boxes = () => document.querySelectorAll('.fillbox'); // on: 0 idle, 1 running, 2 asked to stop
  function show() {
    const l = on || !up ? [] : todo(), n = l.filter(k => kind(k)).length, h = on ? `<p role="status"><b>\ue027 ${st.wait ? 'Müzik çalarken bekliyor' : 'Akorlar ve sözler ekleniyor'}</b><small>${st.i} / ${st.n}${st.name ? ' · ' + esc(st.name) : ''}${st.left ? ` · yaklaşık ${st.left} dk kaldı` : ''}</small></p><progress max="${st.n}" value="${st.i - 1}"></progress><button data-f="stop">Durdur</button>`
      : `${end ? `<p role="status">${esc(end)}</p><button class="xbtn" data-f="ok" aria-label="Kapat">\ue005</button>` : ''}${l.length ? `<button class="big2" data-f="go">\ue027 ${n || l.length} şarkının ${n ? 'akorunu ve sözünü' : 'sözünü'} ekle</button><small>${n ? 'Akorlar kendi kaydından çıkarılır, sözler internette aranır.' : 'Sözler internette aranır. Akorunu da eklemek için şarkının mp3’ünü yükle.'}</small>` : ''}`;
    for (const b of boxes()) { b.innerHTML = h; b.hidden = !h; b.classList.toggle('msg', !on && !!end); }
  }
  async function start(only) {
    const list = todo().filter(k => !only || only.includes(k)).sort((a, b) => !kind(a) - !kind(b)); // recordings first
    if (on) { more.push(...list); return; } if (!list.length) { show(); return; }
    on = 1; end = ''; st = { i: 1, n: list.length, name: '' }; S.kr.fill = !only || S.kr.fill || list.length > 3; save(); const t0 = Date.now(), seen = new Set(), c = { all: 0, bare: 0, words: 0, none: 0, bad: 0 }; let batch = [], net = 0, rest = 0, full = false;
    const flush = async () => { if (!batch.length) return; const b = batch; batch = []; const a = b.map(autoOf).filter(Boolean); try { await putAuto(a); } catch { full = true; } after(b); };
    for (let q = 0; q < list.length && on === 1 && !full; q++) {
      const k = list[q]; if (seen.has(k)) continue; seen.add(k); while (busy() && on === 1) { if (!st.wait) { st.wait = true; show(); } await sleep(1000); } if (on !== 1) break;
      st = { i: q + 1, n: list.length, name: title(k), left: q > 4 ? Math.max(1, Math.round((Date.now() - t0 - rest) / q * (list.length - q) / 60000)) : 0 }; show();
      const s = kind(k), chords = async () => {
        if (!s || REC.has(k)) return; let r = null; try { const f = await songFiles.get(key(k, s)); r = s === 'mid' ? await midi(f.blob) : await scan(await samples(f.blob)); } catch {}
        r = r ? { tl: r.tl, bpm: r.bpm, key: r.key, dur: r.dur, per: r.per, b0: r.b0 } : { tl: [], bad: 1 }; REC.set(k, r); try { await songChords.put(k, r); } catch { full = true; }
      };
      const [w] = await Promise.all([net > 2 ? false : words(k).then(x => { net = 0; return x; }, () => { net++; return false; }), chords()]);
      const r = REC.get(k); if (!s) w ? c.words++ : c.none++; else if (r?.bad) c.bad++; else if (!r?.tl.length) c.none++; else { c.all++; if (!w) c.bare++; batch.push(k); } if (batch.length >= 8 || (batch.length && list.length < 9)) await flush();
      if (more.length) { list.push(...more.filter(x => !seen.has(x) && !list.includes(x))); more = []; }
    }
    await flush(); const cut = on === 2; on = 0; S.kr.fill = false; save();
    end = [c.all ? `\ue006 ${c.all} şarkı akorlarıyla şarkı listene eklendi${c.bare ? `, ${c.bare} tanesinin sözü bulunamadı` : ', hepsinin sözü var'}.` : '', c.words ? `${c.words} şarkının sözü eklendi, kaydı olmadığı için akoru çıkarılamadı.` : '', c.none ? `${c.none} şarkıda akor ya da söz bulunamadı.` : '', c.bad ? `${c.bad} dosya okunamadı.` : '', net > 2 ? 'Söz arşivine ulaşılamadı, sözler şarkıyı açınca yeniden aranır.' : '', full ? 'Cihazda yer kalmadı, kalanlar eklenemedi.' : '', cut ? 'Durduruldu.' : ''].filter(Boolean).join(' '); show();
  }
  document.addEventListener('click', e => { const b = e.target.closest?.('.fillbox [data-f]'); if (!b) return; const f = b.dataset.f; if (f === 'go') start(); else if (f === 'stop') { on = 2; S.kr.fill = false; save(); b.disabled = true; b.textContent = 'Duruyor…'; } else { end = ''; show(); } });
  addEventListener('elpedali-lib', () => { if (!on) show(); });
  return { start, show, ready() { up = true; show(); if (S.kr.fill) setTimeout(() => { if (!on) start(); }, 4000); } };
}
