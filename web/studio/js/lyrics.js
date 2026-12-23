// Finds the words of a song in LRCLIB (lrclib.net), a free public lyrics library that web pages may ask directly. Only the song title and artist are sent; the result stays in this browser.
import { fold } from './setlists.js';
const API = 'https://lrclib.net/api/search?';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let next = 0;
// one question per 0.8 s; when the library asks to slow down, wait as long as it says and ask again
async function ask(p) {
  for (let n = 0; ; n++) {
    const d = next - Date.now(); next = Math.max(next, Date.now()) + 800; if (d > 0) await sleep(d); const c = new AbortController(), to = setTimeout(() => c.abort(), 15000);
    try { const r = await fetch(API + new URLSearchParams(p), { signal: c.signal, credentials: 'omit' }); if (r.status === 429 && n < 3) { const w = Math.min(60, Math.max(3, +r.headers.get('retry-after') || 8 * (n + 1))) * 1000; next = Math.max(next, Date.now() + w); continue; } if (!r.ok) throw new Error('http ' + r.status); const j = await r.json(); return Array.isArray(j) ? j : []; } finally { clearTimeout(to); }
  }
}
const words = s => fold(s || '').split(' ').filter(w => w.length > 2), bare = s => String(s || '').replace(/[([].*?[)\]]/g, ' ').replace(/\s+-\s+.*$/, '').trim();
// → [{ title, artist, dur, plain, synced, sure, near }], best first; sure = title and artist fit, near = same length as the user's recording
export async function findLyrics(title, artist, dur = 0) {
  const t = bare(title) || title, a = artist && !/^(türkü|anonim)/i.test(artist) ? artist : '', seen = new Set(), out = [];
  const add = l => { for (const x of l) { if (!x || seen.has(x.id) || x.instrumental || !(x.plainLyrics || x.syncedLyrics)) continue; seen.add(x.id); out.push({ title: String(x.trackName || x.name || ''), artist: String(x.artistName || ''), dur: +x.duration || 0, plain: String(x.plainLyrics || ''), synced: String(x.syncedLyrics || '') }); } };
  if (a) add(await ask({ track_name: t, artist_name: a })); if (!out.some(x => x.synced)) add(await ask({ q: a ? `${t} ${a}` : t })); if (!out.length && a) add(await ask({ track_name: t }));
  const T = fold(t), A = words(a); for (const x of out) { const y = fold(bare(x.title)), z = words(x.artist); x.same = y === T || fold(x.title) === T; x.part = !x.same && T.length > 3 && (` ${fold(x.title)} `.includes(` ${T} `) || (y.length > 3 && ` ${T} `.includes(` ${y} `))); x.art = A.length > 0 && A.some(w => z.includes(w)); x.near = dur > 0 && Math.abs(x.dur - dur) <= 2.5; x.sure = (x.same || x.part) && (x.art || (!A.length && x.same && x.near)); }
  const s = x => 4 * x.same + 2 * x.part + 4 * x.art + 3 * x.near + (x.synced ? 1.5 : 0) - (dur && x.dur ? Math.min(2, Math.abs(x.dur - dur) / 30) : 0);
  return out.filter(x => x.same || x.part || x.art).sort((x, y) => s(y) - s(x)).slice(0, 8);
}
// title and artist written inside an mp3 (ID3v2.3 / 2.4)
export async function readTags(file) {
  const out = {}; try {
    const h = new Uint8Array(await file.slice(0, 10).arrayBuffer()); if (h[0] !== 73 || h[1] !== 68 || h[2] !== 51 || h[3] < 3) return out; const sy = (b, i) => b[i] << 21 | b[i + 1] << 14 | b[i + 2] << 7 | b[i + 3], n = Math.min(sy(h, 6), 262144), b = new Uint8Array(await file.slice(10, 10 + n).arrayBuffer());
    let p = 0; if (h[5] & 64) p = h[3] === 4 ? sy(b, 0) : 4 + (b[0] << 24 | b[1] << 16 | b[2] << 8 | b[3]);
    while (p + 10 < b.length && b[p]) { const id = String.fromCharCode(...b.subarray(p, p + 4)), len = h[3] === 4 ? sy(b, p + 4) : b[p + 4] << 24 | b[p + 5] << 16 | b[p + 6] << 8 | b[p + 7]; if (len <= 0) break; const k = { TIT2: 'title', TPE1: 'artist' }[id]; if (k) { const e = b[p + 10], d = b.subarray(p + 11, p + 10 + len); out[k] = new TextDecoder(['windows-1254', 'utf-16', 'utf-16be', 'utf-8'][e] || 'utf-8').decode(d).split('\0')[0].trim(); } p += 10 + len; }
  } catch {} return out;
}
