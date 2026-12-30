// Solo tab from Ultimate Guitar: the page of the artist lists the tabs, the page of a tab holds the text. Runs only when the user asks, one song at a time; nothing is kept but what the user saves.
import { fetchHtml } from './sheetweb.js';
import { fold } from './setlists.js';
import { onlyTab } from './tab.js';

const TAB = /^https:\/\/tabs\.ultimate-guitar\.com\/tab\/[a-z0-9_/-]+$/i;
export const isTabUrl = u => TAB.test(u);
// songs whose tab page is known already: one request less. Only addresses, never the notes
const KNOWN = {
  ankara: ['haluk-levent/ankara-tabs-70549'], anlasana: ['haluk-levent/anlasana-tabs-70550', 'haluk-levent/anlasana-tabs-5772200'], 'aldirma gonul': ['3836804'], 'bu kalp seni unutur mu': ['6062324'], 'inci tanem': ['tarkan/inci-tanem-tabs-5505369'],
  'gullerin icinden': ['1936821'], 'yalnizlik omur boyu': ['6170030'], gulpembe: ['2596710', '4685309', '5111089'], 'kol dugmeleri': ['77203'], 'yalnizlar rihtimi': ['erkin-koray/yalnizlar-rihtimi-tabs-6181226'], copculer: ['erkin-koray/copculer-tabs-4954066'],
  'kardesin duymaz': ['3295607'], belalim: ['sezen-aksu/belalim-tabs-3108512'], 'oyle sarhos olsam ki': ['tanju-okan/oyle-sarhos-olsam-ki-tabs-4041463'], cemalim: ['3160208', '5235525'], 'sozlerimi geri alamam': ['297709'], gemiler: ['teoman/gemiler-tabs-401875'], 'gittigin yagmurla gel': ['1814117'],
};
// their pages carry their data as JSON in one attribute
export function store(html) {
  try { return JSON.parse(new DOMParser().parseFromString(html, 'text/html').querySelector('.js-store')?.dataset.content || 'null')?.store?.page?.data || null; } catch { return null; }
}
const gone = h => /find that page/i.test(h) && !/js-store/.test(h);
// artists whose page is reached only by its number there
const ARTIST = { 'baris manco': 10823, mfo: 41629, 'levent yuksel': 28931, 'bulutsuzluk ozlemi': 47722, 'yeni turku': 14222, 'fikret kizilok': 41621, 'zulfu livaneli': 59041, 'bulent ortacgil': 41416, gundogarken: 1697093, yasar: 352134, 'yasar kurt': 24443, 'candan ercetin': 29224 };
export const slug = name => fold(name).replace(/ /g, '_');
const bare = s => String(s).replace(/[çğıöşüÇĞİÖŞÜ]/g, ''); // some titles there have simply lost these letters
const key = s => fold(String(s ?? '').replace(/\(.*?\)/g, '')).replace(/ /g, '');
// the written tabs of this song, the solo first, then the best rated
export function pick(data, title) {
  const k = key(title), k2 = key(bare(title)), rank = x => (x.part === 'solo' ? 0 : !x.part ? 1 : 2), all = Object.keys(data || {}).filter(n => /_tabs$/.test(n) && Array.isArray(data[n])).flatMap(n => data[n]), m = new Map();
  if (k) for (const x of all) if (x && x.type === 'Tabs' && isTabUrl(x.tab_url) && (key(x.song_name) === k || k2.length > 3 && key(x.song_name) === k2)) m.set(x.tab_url, x);
  return [...m.values()].sort((a, b) => rank(a) - rank(b) || (b.votes || 0) - (a.votes || 0)).map(x => ({ u: x.tab_url, solo: x.part === 'solo' })).slice(0, 8);
}
export async function findTabs(title, artist, onTry) {
  const at = fold(title); if (Object.hasOwn(KNOWN, at)) return KNOWN[at].map(u => ({ u: 'https://tabs.ultimate-guitar.com/tab/' + u }));
  const s = slug(artist || ''); if (!s) return [];
  const h = await fetchHtml('https://www.ultimate-guitar.com/' + (Object.hasOwn(ARTIST, fold(artist)) ? 'artist/' + ARTIST[fold(artist)] : 'tabs/' + s + '_tabs.htm'), onTry, t => gone(t) || !!store(t), 'sayfa okunamadı'); return pick(store(h), title);
}
export async function getTab(url, onTry) {
  if (!isTabUrl(url)) throw new Error('bu adres bir tab sayfası değil');
  const text = h => store(h)?.tab_view?.wiki_tab?.content, h = await fetchHtml(url, onTry, t => !!store(t)?.tab, 'sayfa okunamadı');
  return onlyTab(String(text(h) || '').replace(/\[\/?(tab|ch)\]/g, ''));
}
