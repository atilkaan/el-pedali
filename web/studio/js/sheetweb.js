// Web page → chord sheet. Runs only when the user asks for a page; nothing is fetched by itself.
import { splitChord, isChord, pcOf } from './chart.js';
import { fold } from './setlists.js';

export const AP = 'https://akorpro.com.tr', apSearchUrl = q => AP + '/arama?q=' + encodeURIComponent(q);

// Direct fetch rarely works (no CORS header on the sites). r.jina.ai can return the raw HTML with CORS enabled.
const PROXIES = [
  { n: 'doğrudan', f: (u, signal) => fetch(u, { credentials: 'omit', signal }) },
  { n: 'r.jina.ai', f: (u, signal) => fetch('https://r.jina.ai/' + u, { credentials: 'omit', signal, headers: { 'X-Return-Format': 'html' } }) },
  { n: 'allorigins', f: (u, signal) => fetch('https://api.allorigins.win/raw?url=' + encodeURIComponent(u), { credentials: 'omit', signal }) },
];
// good: does this page hold what we came for? (an error page of a relay does not)
export async function fetchHtml(url, onTry, good = h => /<pre[\s>]/i.test(h), none = 'sayfada akor bulunamadı') {
  let last = '';
  for (let i = 0; i < PROXIES.length; i++) {
    onTry?.(i, PROXIES[i].n);
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
    try {
      const r = await PROXIES[i].f(url, ac.signal); if (!r.ok) throw new Error(PROXIES[i].n + ' HTTP ' + r.status);
      const h = await r.text(); if (good(h)) return h; last = PROXIES[i].n + ': ' + none;
    } catch (e) { last = e.name === 'AbortError' ? PROXIES[i].n + ' zaman aşımı' : e.name === 'TypeError' ? PROXIES[i].n + ' ulaşılamadı' : e.message; } finally { clearTimeout(t); }
  }
  throw new Error(last);
}

// AkorPro makes its lines with block elements, not with line breaks
function blockText(pre) {
  let out = ''; const nl = () => { if (out && !out.endsWith('\n')) out += '\n'; };
  const walk = n => { for (const c of n.childNodes) {
    if (c.nodeType === 3) { out += c.data; continue; } if (c.nodeType !== 1) continue;
    if (c.tagName === 'BR') { out += '\n'; continue; } if (c.tagName === 'HR') { nl(); out += '\n'; continue; }
    const b = /^(DIV|P|LI)$/.test(c.tagName) || /(^|\s)(block|flex)(\s|$)/.test(c.className); if (b) nl(); walk(c); if (b) nl();
  } };
  walk(pre); return out;
}
// "… E Doğal Minör, solo gam: …" → Em. Taken only when the sheet really has a chord on that note
function apKey(desc, text) {
  const m = /—[^.]*\.\s*([A-G][#b♯♭]?)\s+([^.,]+)/.exec(desc || ''); if (!m) return '';
  const minor = /min|dor|fri|phr|eol|aeo|lok|loc/i.test(m[2]); if (!minor && !/maj|iyon|ion|lid|lyd|mi[ks]/i.test(m[2])) return '';
  return text.split(/\s+/).some(t => isChord(t) && pcOf(splitChord(t).root) === pcOf(m[1])) ? m[1] + (minor ? 'm' : '') : '';
}
export function splitTitle(raw) {
  const ap = /^(.+?)\s+Akor(?:u|lar[ıi])?\s+[—–-]\s+(.+?)\s*\|\s*AkorPro\s*$/i.exec(raw); if (ap) return { title: ap[1].trim(), artist: ap[2].trim() };
  const name = raw.replace(/\s*[-–|]\s*(akor|akorları|chords?)\b.*$/i, '').replace(/\s*\(.*?\)\s*$/, '').trim(), m = /^(.+?)\s+[-–]\s+(.+)$/.exec(name);
  return m ? { artist: m[1], title: m[2] } : { artist: '', title: name };
}
export function extractSheet(html) {
  html = html.replace(/<br\s*\/?>[ \t]*\r?\n?/gi, '\n');
  const d = new DOMParser().parseFromString(html, 'text/html'), pres = [...d.querySelectorAll('pre')];
  const pre = d.querySelector('pre.chords') || pres.sort((a, b) => b.textContent.length - a.textContent.length)[0]; if (!pre) return null;
  const ap = pre.querySelector('.song-chord-pair,.song-chord-token'), text = (ap ? blockText(pre) : pre.textContent).replace(/\r/g, '');
  return { ...splitTitle(d.querySelector('meta[property="og:title"]')?.content || d.title || ''), text, key: pre.dataset.key || (ap ? apKey(d.querySelector('meta[name="description"]')?.content, text) : '') };
}
export const siteName = url => { const h = /^https?:\/\/(?:www\.)?([^/:]+)/i.exec(url)?.[1] || ''; return /akorpro/i.test(h) ? 'AkorPro' : /repertuarim/i.test(h) ? 'Repertuarım' : h || 'link'; };

// AkorPro's own search page → [{ path, title, artist }], the songs with exactly this name first
export const isSearch = h => /href="[^"]*\/akor\/[^"/]+\/[^"/]+"/.test(h) || /için sonuç bulunamadı/.test(h);
export function searchHits(html, q) {
  const d = new DOMParser().parseFromString(html, 'text/html'), m = new Map(), k = fold(q);
  for (const a of d.querySelectorAll('a[href*="/akor/"]')) {
    const path = /\/akor\/[a-z0-9-]+\/[a-z0-9-]+$/.exec(a.getAttribute('href') || '')?.[0], l = /^(.+) — (.+?) akoru$/.exec(a.getAttribute('aria-label') || ''); if (!path || m.has(path)) continue;
    const title = (l?.[1] || a.textContent).trim(); if (title) m.set(path, { path, title, artist: (l?.[2] || '').trim() });
  }
  return [...m.values()].sort((a, b) => (fold(b.title) === k) - (fold(a.title) === k)).slice(0, 30);
}
