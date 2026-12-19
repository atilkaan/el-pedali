// Audio file storage in IndexedDB (falls back to memory when the browser blocks it) and decoded-buffer cache.
const mem = new Map();
let dbp = null;
const db = () => dbp ??= new Promise((res, rej) => {
  if (!window.indexedDB) return rej(new Error('no idb'));
  const r = indexedDB.open('elpedali', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('files', mode), req = fn(t.objectStore('files'));
    t.oncomplete = () => res(req?.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
export async function putFile(id, blob, name) {
  mem.set(id, { id, blob, name });
  try { await tx('readwrite', s => s.put({ id, blob, name })); return true; } catch { return false; }
}
export async function getFile(id) {
  if (mem.has(id)) return mem.get(id);
  try { const r = await tx('readonly', s => s.get(id)); if (r) mem.set(id, r); return r; } catch { return null; }
}
export async function delFile(id) {
  mem.delete(id); buffers.delete(id);
  try { await tx('readwrite', s => s.delete(id)); } catch {}
}

export const buffers = new Map();
export async function loadBuffer(ac, id) {
  if (buffers.has(id)) return buffers.get(id);
  const rec = await getFile(id);
  if (!rec) throw new Error('Dosya bulunamadı: yeniden yükle');
  const buf = await ac.decodeAudioData(await rec.blob.arrayBuffer());
  buffers.set(id, buf); return buf;
}
