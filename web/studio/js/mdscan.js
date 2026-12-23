// Looks through a folder of backing tracks ("MD" recordings, mp3…) for the user's own songs, by file name. Nothing is read or uploaded here, only names are compared.
import { fold } from './setlists.js';
const NOISE = /\b(md|mini ?disc?|karaoke|alt ?yapi(si)?|playback|playbak|enstrumantal|enstrumental|instrumental|orj|orjinal|orijinal|original|official|audio|video|hq|hd|cover|kopya|copy|kopyasi|versiyon|version|remaster(ed)?|mp3|wav|track|\d+ ?bpm|sozlu|sozsuz|lyrics?)\b/g;
export const PLAYS = /\.(mp3|m4a|aac|wav|ogg|opus|flac|midi?|kar)$/i, OTHER = /\.(wma|oma|aea|at3|aa3|aif|aiff|cda|ape|ra|amr)$/i;
const words = s => fold(s).replace(NOISE, ' ').split(' ').filter(Boolean), idx = (a, b) => { for (let i = 0; i + b.length <= a.length; i++) if (b.every((x, j) => a[i + j] === x)) return i; return -1; };
// how well a file name fits a song: 0 = not at all, 3 and more = certain
function fit(R, dir, s) {
  const T = s.k.split(' '), A = fold(s.artist || '').split(' ').filter(w => w.length > 2), art = A.length > 0 && A.filter(w => R.includes(w) || dir.includes(w)).length >= Math.min(2, A.length), i = idx(R, T);
  const rest = i >= 0 ? [...R.slice(0, i), ...R.slice(i + T.length)].filter(w => !A.includes(w)) : R.filter(w => !A.includes(w)), len = a => a.join('').length;
  if (i >= 0 || R.join('') === T.join('')) { const x = i < 0 ? 0 : rest.length; if (art) return 6 - Math.min(2, x * 0.4); if (!x) return T.length > 1 ? 4 : 2; return T.length > 1 && len(T) > 6 && x <= 4 ? 2 - x * 0.2 : 0; }
  if (T.length > 1 && T.every(w => R.includes(w))) return art ? 4 : 1.8;
  if (rest.length && len(rest) > 4 && idx(T, rest) >= 0 && len(rest) >= len(T) * 0.35) return art ? 3 : 1.5; // a shortened title
  return 0;
}
// files, songs [{ k, title, artist }] → { hits: [{ f, k, title, artist, sure }], seen: audio files looked at, other: files a browser cannot play }
export function scan(files, songs) {
  const by = new Map(); let seen = 0, other = 0;
  for (const f of files) {
    if (f.name.startsWith('.')) continue; if (OTHER.test(f.name)) { other++; continue; } if (!PLAYS.test(f.name)) continue; seen++;
    const R = words(f.name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/^\s*\d{1,3}(?=\s*[-._\s])\s*[-._]*/, '')), dir = words((f.webkitRelativePath || '').split('/').slice(1, -1).join(' ')); if (!R.length) continue;
    let best = 0, to = null; for (const s of songs) { const v = fit(R, dir, s); if (v > best || (v === best && v && s.k.length > to.k.length)) { best = v; to = s; } }
    if (to) { if (!by.has(to.k)) by.set(to.k, []); by.get(to.k).push({ f, k: to.k, title: to.title, artist: to.artist, v: best }); }
  }
  const hits = []; for (const l of by.values()) { l.sort((a, b) => b.v - a.v || a.f.name.length - b.f.name.length); l.slice(0, 3).forEach((h, i) => { if (!i || h.v > 1.7) hits.push({ ...h, sure: !i && h.v >= 3 }); }); }
  return { hits: hits.sort((a, b) => a.title.localeCompare(b.title, 'tr') || b.v - a.v), seen, other };
}
