// The user's own audio files (mp3, m4a, wav…), one per song. Stored only in this browser (IndexedDB), never uploaded.
import { fold } from './setlists.js';
const box = (name, st) => { let p = null; const db = () => p ||= new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore(st); r.onsuccess = () => ok(r.result); r.onerror = () => { p = null; no(r.error); }; }); return async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(st, mode), r = f(t.objectStore(st)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); }; };
const run = box('elpedali-songaudio', 'files');
const keys = new Set(); let kept = false;
export const songFiles = {
  has: k => keys.has(k),
  async init() { try { for (const k of await run('readonly', s => s.getAllKeys())) keys.add(k); } catch {} },
  get: k => run('readonly', s => s.get(k)),
  async put(k, file) { await run('readwrite', s => s.put({ name: file.name, blob: file }, k)); keys.add(k); if (!kept) { kept = true; navigator.storage?.persist?.().catch(() => {}); } },
  async del(k) { await run('readwrite', s => s.delete(k)); keys.delete(k); },
  // "name|size" of every stored file
  async sigs() { const out = new Set(); await run('readonly', s => { const r = s.openCursor(); r.addEventListener('success', () => { const c = r.result; if (!c) return; if (c.value?.blob) out.add(c.value.name + '|' + c.value.blob.size); c.continue(); }); return r; }); return out; },
};
const shelf = (name, st) => { const r = box(name, st); return { get: k => r('readonly', s => s.get(k)), put: (k, v) => r('readwrite', s => s.put(v, k)), del: k => r('readwrite', s => s.delete(k)), async all() { const [k, v] = await Promise.all([r('readonly', s => s.getAllKeys()), r('readonly', s => s.getAll())]); return k.map((x, i) => [x, v[i]]); } }; };
// with a big folder there is too much of these for localStorage: words found on the internet for songs outside the song list, chords found in recordings, chord sheets made from both
export const songWords = shelf('elpedali-words', 'words'), songChords = shelf('elpedali-chords', 'chords'), songSheets = shelf('elpedali-sheets', 'sheets');
export const takes = shelf('elpedali-takes', 'takes'); // recorded videos
// finds the song a file name belongs to: "03 - Barış Manço - Gülpembe (Remaster).mp3" -> "gulpembe"
export function matchSong(name, songs) {
  const t = name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[([].*?[)\]]/g, ' ').replace(/^\s*\d{1,3}(?=\s*[-._\s])\s*[-._]*/, ''), all = fold(t), parts = new Set([all, ...t.split(/\s*[-–—_|]\s+|\s+[-–—_|]\s*/).map(fold)]);
  const best = l => l.sort((a, b) => b.k.length - a.k.length)[0]?.k || null, art = s => fold(s.artist || '');
  return best(songs.filter(s => parts.has(s.k))) || best(songs.filter(s => art(s) && (all === art(s) + ' ' + s.k || all === s.k + ' ' + art(s)))) || best(songs.filter(s => s.k.includes(' ') && (' ' + all + ' ').includes(' ' + s.k + ' ')));
}
