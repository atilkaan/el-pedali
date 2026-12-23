// The user's own audio files (mp3, m4a, wav…), one per song. Stored only in this browser (IndexedDB), never uploaded.
import { fold } from './setlists.js';
let dbP = null;
const db = () => dbP ||= new Promise((ok, no) => { const r = indexedDB.open('elpedali-songaudio', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => { dbP = null; no(r.error); }; });
const run = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('files', mode), r = f(t.objectStore('files')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
const keys = new Set();
export const songFiles = {
  has: k => keys.has(k),
  async init() { try { for (const k of await run('readonly', s => s.getAllKeys())) keys.add(k); } catch {} },
  get: k => run('readonly', s => s.get(k)),
  async put(k, file) { await run('readwrite', s => s.put({ name: file.name, blob: file }, k)); keys.add(k); navigator.storage?.persist?.().catch(() => {}); },
  async del(k) { await run('readwrite', s => s.delete(k)); keys.delete(k); },
};
// finds the song a file name belongs to: "03 - Barış Manço - Gülpembe (Remaster).mp3" -> "gulpembe"
export function matchSong(name, songs) {
  const t = name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[([].*?[)\]]/g, ' ').replace(/^\s*\d{1,3}(?=\s*[-._\s])\s*[-._]*/, ''), all = fold(t), parts = new Set([all, ...t.split(/\s*[-–—_|]\s+|\s+[-–—_|]\s*/).map(fold)]);
  const best = l => l.sort((a, b) => b.k.length - a.k.length)[0]?.k || null, art = s => fold(s.artist || '');
  return best(songs.filter(s => parts.has(s.k))) || best(songs.filter(s => art(s) && (all === art(s) + ' ' + s.k || all === s.k + ' ' + art(s)))) || best(songs.filter(s => s.k.includes(' ') && (' ' + all + ' ').includes(' ' + s.k + ' ')));
}
