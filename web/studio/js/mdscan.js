// Goes through a folder of backing tracks ("MD" recordings, mp3…): files of songs the user has are tied to them by name, every other file becomes a song of its own. Nothing is read or uploaded here, only names are compared.
import { fold } from './setlists.js';
const NOISE = /\b(md|mini ?disc?|karaoke|alt ?yapi(si)?|playback|playbak|enstrumantal|enstrumental|instrumental|orj|orjinal|orijinal|original|official|audio|video|hq|hd|cover|kopya|copy|kopyasi|versiyon|version|remaster(ed)?|mp3|wav|track|\d+ ?bpm|sozlu|sozsuz|lyrics?)\b/g, NOISE1 = new RegExp(NOISE.source.replace(/^\\b/, '^').replace(/\\b$/, '$'));
export const PLAYS = /\.(mp3|m4a|aac|wav|ogg|opus|flac|midi?|kar)$/i, OTHER = /\.(wma|oma|aea|at3|aa3|aif|aiff|cda|ape|ra|amr)$/i;
const words = s => fold(s).replace(NOISE, ' ').split(' ').filter(Boolean), idx = (a, b) => { for (let i = 0; i + b.length <= a.length; i++) if (b.every((x, j) => a[i + j] === x)) return i; return -1; };
// how well a file name fits a song: 0 = not at all, 3 and more = certain
function fit(R, dir, s) {
  const T = s.k.split(' '), A = fold(s.artist || '').split(' ').filter(w => w.length > 2), art = A.length > 0 && A.filter(w => R.includes(w) || dir.includes(w)).length >= Math.min(2, A.length), i = idx(R, T);
  const rest = i >= 0 ? [...R.slice(0, i), ...R.slice(i + T.length)].filter(w => !A.includes(w)) : R.filter(w => !A.includes(w)), len = a => a.join('').length;
  if (i >= 0 || R.join('') === T.join('')) { const x = i < 0 ? 0 : rest.length; if (art) return 6 - Math.min(2, x * 0.4); if (!x) return T.length > 1 ? 4 : 2.5; return T.length > 1 && len(T) > 6 && x <= 4 ? 2 - x * 0.2 : 0; }
  if (T.length > 1 && T.every(w => R.includes(w))) return art ? 4 : 1.8;
  if (rest.length && len(rest) > 4 && idx(T, rest) >= 0 && len(rest) >= len(T) * 0.35) return art ? 3 : 1.5; // a shortened title
  return 0;
}
export const bare = n => n.normalize('NFC').replace(/\.[a-z0-9]{2,4}$/i, ''), sig = f => f.name + '|' + f.size;
const isMid = f => /\.(midi?|kar)$/i.test(f.name), hasWord = t => words(t).some(w => /[a-z]/.test(w));
const tidy = t => { const x = t.replace(/(^|\s)alt\s?yap[ıiIİ]\S*|(^|\s)\d{2,3}\s?bpm(?=\s|$)/gi, ' ').split(/\s+/).filter(w => w && !NOISE1.test(fold(w))).join(' ').replace(/^[-–—,.\s]+|[-–—,.\s]+$/g, ''); return x || t.trim(); };
// title and artist from the file names. Which side of " - " the artist is on: a known artist decides, else the side with fewer different names in the folder
export function naming(files, artists) {
  const num = files.filter(f => /^\d{1,3}\s/.test(f.name)).length > files.length * 0.6 && files.length > 3, L = files.map(f => {
    let t = bare(f.name).replace(/_/g, ' ').replace(/^\s*(\d{1,3}\s*[-.)]+\s*|0\d{1,2}\s+)/, ''); if (num) t = t.replace(/^\d{1,3}\s+/, ''); t = t.replace(/[([].*?[)\]]/g, ' ').trim(); if (!hasWord(t)) return { f, p: [], t: bare(f.name).trim() };
    let p = t.split(/\s+[-–—]+\s+|\s*[–—]\s*/); if (p.length < 2) { const q = t.split('-'); if (q.length === 2 && q.some(x => artists.has(fold(x)))) p = q; } p = p.filter(x => words(x).length).map(tidy);
    if (p.length === 1) { const w = p[0].split(' '); for (let n = w.length - 1; n > 0 && p.length === 1; n--) { const a = w.slice(0, n).join(' '), b = w.slice(n).join(' '), c = w.slice(0, -n).join(' '), d = w.slice(-n).join(' '); if (n > 1 && artists.has(fold(a))) p = [a, b]; else if (n > 1 && artists.has(fold(d))) p = [c, d]; } }
    return { f, p };
  });
  const two = L.filter(x => x.p.length > 1), first = x => fold(x.p[0]), last = x => fold(x.p.at(-1)), hit = g => two.filter(x => artists.has(g(x))).length, kinds = g => new Set(two.map(g)).size, d = hit(first) - hit(last), front = Math.abs(d) > Math.max(2, two.length * 0.15) ? d > 0 : kinds(last) >= kinds(first) * 0.85;
  return new Map(L.map(x => {
    const { f, p } = x; if (!p.length) return [f, { title: x.t, artist: '', weak: true }]; const dir = ((f.webkitRelativePath || '').split('/').at(-2) || '').normalize('NFC').trim(); if (p.length < 2) return [f, { title: p[0], artist: artists.has(fold(dir)) && fold(dir) !== fold(p[0]) ? dir : '' }];
    const a = artists.has(first(x)) || (front && !artists.has(last(x))); return [f, a ? { title: p.slice(1).join(' - '), artist: p[0] } : { title: p.slice(0, -1).join(' - '), artist: p.at(-1) }];
  }));
}
// a key and title nobody uses yet: "Köprü", "Köprü (Haluk Levent)", the whole file name, "Köprü (2)"
export function freeName(f, n, used) {
  for (const t of [n.title, n.artist && `${n.title} (${n.artist})`, bare(f.name).trim()]) { const k = t && fold(t); if (k && !used(k)) return { k, title: t, artist: n.artist }; }
  for (let i = 2; ; i++) { const t = `${n.title} (${i})`, k = fold(t); if (!used(k)) return { k, title: t, artist: n.artist }; }
}
// files; songs [{ k, title, artist }] still without a file; have: files stored already (sig); artists: known ones, folded
// → sure: [{ f, k, title, artist }] files of those songs, ask: the same, less certain, own: files that are songs of their own, had / dup / other: files left out (stored already, the same file twice, a type browsers cannot play)
export function scan(files, songs, have, artists) {
  const got = new Set(), au = [], by = new Map(); let had = 0, dup = 0, other = 0;
  for (const f of files) { if (f.name.startsWith('.')) continue; if (OTHER.test(f.name)) { other++; continue; } if (!PLAYS.test(f.name)) continue; const s = sig(f); if (have.has(s)) had++; else if (got.has(s)) dup++; else { got.add(s); au.push(f); } }
  for (const f of au) {
    const R = words(bare(f.name).replace(/^\s*\d{1,3}(?=\s*[-._\s])\s*[-._]*/, '')), dir = words((f.webkitRelativePath || '').split('/').slice(1, -1).join(' ')); if (!R.length) continue;
    let best = 0, to = null; for (const s of songs) { const v = fit(R, dir, s); if (v > best || (v === best && v && s.k.length > to.k.length)) { best = v; to = s; } }
    if (to) { const g = +isMid(f) + to.k; if (!by.has(g)) by.set(g, []); by.get(g).push({ f, k: to.k, title: to.title, artist: to.artist, v: best }); }
  }
  const sure = [], ask = [], tied = new Set(), T = (a, b) => a.title.localeCompare(b.title, 'tr');
  for (const l of by.values()) { l.sort((a, b) => b.v - a.v || a.f.name.length - b.f.name.length); const h = l[0]; tied.add(h.f); (h.v >= 3 || (h.v === 2.5 && l[1]?.v !== 2.5) ? sure : ask).push(h); }
  return { sure: sure.sort(T), ask: ask.sort(T), own: au.filter(f => !tied.has(f)), names: naming(au, artists), had, dup, other, bytes: au.reduce((a, f) => a + f.size, 0) };
}
