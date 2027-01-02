// Guitar tab as text → notes, moved to another key, drawn as a tab line and as a guitar neck. No DOM in here.
import { isChord } from './chart.js';
export const OPEN = [64, 59, 55, 50, 45, 40];                 // e B G D A E
export const COLS = ['#ff9466', '#fbe955', '#6fc3ae', '#52cfff', '#94a9ff', '#dc9dff'], NAMES = ['e', 'B', 'G', 'D', 'A', 'E'];
export const TOP = 22, PRE = /^\s*(?:[A-Ha-h][#b]?\s*)?[|:\[\]]*/, LINE = /^\s*(?:[A-Ha-h][#b]?\s*)?[|:\[\]]*[-0-9hpbrsxXtTvVoO~\/\\|()<>\[\]{}^*.=:\s]+$/;
export const isLine = l => LINE.test(l) && ((l.match(/-/g) || []).length > 3 || /^\s*[A-Ha-h][#b]?\s*\|-/.test(l));
export const clean = t => t.replace(/\r/g, '').replace(/[\u2010-\u2015\u2212\u2500]/g, '-').replace(/[\u2502\u2503\uFF5C]/g, '|').replace(/\t/g, '    ');

// text → { bars: [{ n: [{ s, f, p, t, b, v }], c: [{ p, sym }] }], bad }.  s: string 0 = thin e, f: fret (-1 = muted), p: place in the bar 0…1,
// t: how it is reached (h p / \), b: bent, v: vibrato. bad: groups that do not have six strings
// where things stand in the (cleaned) text, for the editor: sys[y] = { l: line of each string, pre: length of its "e|", W: columns }; bars: y, a (first column), w; notes: x (column), z (length of the number), e (column after its last sign)
// a whole copied page → only its tab: every group of six string lines, with the chords or the part name above it. '' when there is none
export function onlyTab(text) {
  const L = clean(text || '').split('\n'), out = [];
  for (let i = 0; i < L.length;) {
    if (!isLine(L[i])) { i++; continue; }
    let j = i; while (j < L.length && isLine(L[j])) j++;
    if (j - i >= 6) { const up = (L[i - 1] || '').trimEnd(), w = up.trim().split(/\s+/); if (up && (w.every(isChord) || /^\s*\[?[^|]*\b(solo|intro|riff|outro|giriş|ara)\b[^|]*$/i.test(up) && up.length < 60)) out.push(up); out.push(...L.slice(i, i + (j - i) - (j - i) % 6).map(l => l.trimEnd()), ''); }
    i = j;
  }
  return out.join('\n').trimEnd().slice(0, 20000);
}
export function parseTab(text) {
  const L = clean(text || '').split('\n'), segs = [], sys = []; let bad = 0;
  for (let i = 0; i < L.length;) {
    if (!isLine(L[i])) { i++; continue; }
    let j = i; while (j < L.length && isLine(L[j])) j++;
    const g = L.slice(i, j), above = i ? L[i - 1] : ''; if (g.length % 6) bad++;
    for (let k = 0; k + 6 <= g.length; k += 6) system(g.slice(k, k + 6), k ? '' : above, segs, sys, i + k);
    i = j;
  }
  // the first column after a bar line is nearly always an empty "-": it is not time
  const lead = segs.length && segs.every(s => s.w > 2 && !s.n.some(x => x.c === 0)) ? 1 : 0;
  const bars = segs.map(s => ({ y: s.y, a: s.a, w: s.w, n: s.n.map(({ c, ...x }) => ({ ...x, p: Math.min(0.999, Math.max(0, (c - lead) / (s.w - lead))) })).sort((a, b) => a.p - b.p || a.s - b.s), c: s.ch.map(x => ({ sym: x.sym, p: Math.min(0.999, Math.max(0, (x.c - lead) / (s.w - lead))) })) }));
  return { bars: bars.slice(0, 200), bad, sys, lead };
}
function system(g, above, out, sys, line) {
  const lab = g.map(l => (/^\s*([A-Ha-h])/.exec(l) || [])[1] || ''), pre = PRE.exec(g[0])[0].length;
  const at = { l: g.map((_, i) => line + i), pre: g.map(l => PRE.exec(l)[0].length) }, y = sys.push(at) - 1;
  let body = g.map(l => l.slice(PRE.exec(l)[0].length).replace(/\s+$/, '')); if (lab[0] === 'E' && (lab[5] === 'e' || lab[1] === 'A')) { body.reverse(); at.l.reverse(); at.pre.reverse(); }   // written with the thick string on top
  const W = Math.max(...body.map(l => l.length)); body = body.map(l => l.padEnd(W, '-')); at.W = W;
  const cut = [-1]; for (let c = 0; c < W; c++) if (body.filter(l => l[c] === '|').length > 3) cut.push(c); if (cut.at(-1) !== W - 1) cut.push(W);
  const chs = [...above.matchAll(/\S+/g)], chords = chs.length && chs.every(m => isChord(m[0])) ? chs.map(m => ({ sym: m[0], c: Math.max(0, m.index - pre) })) : [];
  let parts = cut.slice(1).map((e, i) => [cut[i] + 1, e]).filter(([a, e]) => e - a > 2 || (e > a && body.some(l => /\d/.test(l.slice(a, e)))));
  if (parts.length === 1 && cut.length < 4 && parts[0][1] - parts[0][0] > 40) { const [a, e] = parts[0], n = Math.round((e - a) / 16), w = (e - a) / n; parts = Array.from({ length: n }, (_, i) => [Math.round(a + i * w), Math.round(a + (i + 1) * w)]); }   // no bar lines at all
  parts.forEach(([a, e]) => {
    const n = [];
    body.forEach((l, s) => {
      let last = null, end = -9;
      for (let c = a; c < e; c++) {
        const x = l[c]; if (x === '~' || x === 'v' || x === 'V') { if (last) { last.v = 1; if (c === last.e) last.e++; } continue; } if ((x === 'x' || x === 'X')) { n.push(last = { s, f: -1, c: c - a, x: c, z: 1, e: c + 1 }); end = c; continue; } if (!/\d/.test(x)) continue;
        const two = +l.slice(c, c + 2), len = c + 1 < e && /\d/.test(l[c + 1]) && two <= 24 ? 2 : 1, f = len === 2 ? two : +x, how = l.slice(Math.max(a, end + 1), c).replace(/[()\s~]/g, '');
        if (last && /^[br^]+$/.test(how)) { last.b = 1; end = c + len - 1; c = end; last.e = end + 1; continue; }                                                     // "7b9r7": one note, bent
        const t = last && /^-?[hp\/\\stT]-?$/.test(how) ? how.replace(/-/g, '') : ''; if (/^b/.test(l.slice(c + len))) last = null;
        n.push(last = { s, f, c: c - a, x: c, z: len, e: c + len + (/^b/.test(l.slice(c + len)) ? 1 : 0), ...(t && t !== 't' && t !== 'T' ? { t: t === 's' ? '/' : t } : {}), ...(/^b/.test(l.slice(c + len)) ? { b: 1 } : {}) }); end = c + len - 1; c = end;
      }
    });
    out.push({ y, a, w: e - a, n, ch: chords.filter(x => x.c >= a - 1 && x.c < e).map(x => ({ sym: x.sym, c: Math.max(0, x.c - a) })) });
  });
}
// moves the frets by n half tones: on the same strings if they fit on the neck, else an octave away; a note that still falls off goes to another string, or alone an octave away
export function moveTab(bars, n) {
  const fs = bars.flatMap(b => b.n.map(x => x.f)).filter(f => f >= 0); if (!fs.length) return bars;
  const cost = o => fs.filter(f => f + o < 0 || f + o > TOP).length * 40 + (o === n ? 0 : 12), off = [n, n + 12, n - 12].sort((a, b) => cost(a) - cost(b))[0]; if (!off) return bars;
  return bars.map(b => ({ ...b, n: b.n.map(x => {
    if (x.f < 0) return x; const f = x.f + off; if (f >= 0 && f <= TOP) return { ...x, f }; const m = OPEN[x.s] + f, to = [m, m + 12, m - 12].flatMap(q => OPEN.map((o, s) => ({ s, f: q - o })).filter(q => q.f >= 0 && q.f <= TOP).sort((a, c) => Math.abs(a.s - x.s) - Math.abs(c.s - x.s)).slice(0, 1))[0]; return { ...x, ...to, t: '' };
  }) }));
}
// writes one more note (or a rest: note = null) at the end of the text; same = on top of the last one (two strings at once)
export function writeTab(text, note, { bar = false, same = false } = {}) {
  let L = clean(text || '').replace(/\n+$/, '').split('\n'); if (L.length === 1 && !L[0].trim()) L = [];
  let at = L.length - 6; const ok = at >= 0 && L.slice(at).every(isWritten); if (!ok || (/\|$/.test(L[at].trimEnd()) && !bar)) { if (L.length) L.push(''); at = L.length; NAMES.forEach(c => L.push(c + '|-')); }
  let six = L.slice(at).map(l => l.trimEnd()); const w = Math.max(...six.map(l => l.length)); six = six.map(l => l.padEnd(w, '-'));
  if (bar) { if (!/\|-?$/.test(six[0])) six = six.map(l => l + (w > 40 ? '|' : '|-')); }
  else if (!note) six = six.map(l => l + '---');
  else if (same) { const at2 = Math.max(...six.map(l => { const m = [...l.matchAll(/\d+/g)].at(-1); return m ? m.index : -1; })); if (at2 < 0) return writeTab(text, note); const l = six[note.s]; six[note.s] = l.slice(0, at2) + String(note.f).padEnd(2, '-') + l.slice(at2 + 2); const W = Math.max(...six.map(x => x.length)); six = six.map(x => x.padEnd(W, '-')); }
  else six = six.map((l, s) => l + (s === note.s ? String(note.f) : '').padEnd(3, '-'));   // every step is equally wide, so the notes are equally long
  return [...L.slice(0, at), ...six].join('\n');
}
const isWritten = l => /^\s*[A-Ha-h]?\|/.test(l) && !/[^-0-9|A-Ha-hxXprst~\/\\()\s]/.test(l);

// ---------- drawing ----------
const E = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), r1 = x => +x.toFixed(1);
// bars that fit in one line of width w, so that the numbers do not touch: [[first, count], …]
export function pages(bars, w, big) {
  const out = [], room = w - LEFT - 4, need = big ? 21 : 14, most = w < 420 ? 2 : w < 640 ? 3 : 4;
  const fits = (i, c) => { const bw = room / c; for (let k = i; k < i + c; k++) { const ps = [...new Set((bars[k]?.n || []).map(x => x.p))]; for (let j = 1; j < ps.length; j++) if ((ps[j] - ps[j - 1]) * bw < need) return false; } return true; };
  for (let i = 0; i < bars.length;) { let c = Math.min(most, bars.length - i); while (c > 1 && !fits(i, c)) c--; out.push([i, c]); i += c; }
  return out;
}
export const LEFT = 58;
// one line of tab. chords: [{ b: place in bars, name }], the first name stands at the head of the line. now: index into bars[k].n of the sounding notes, head: place in bars
export const tabX = (count, w, k, p) => { const bw = (w - LEFT - 4) / count; return LEFT + k * bw + 9 + p * (bw - 12); };
const tabTop = fs => 17 + fs * .55;
// what stands under a finger: { k, n } = a note, { k, p } = an empty place
export function tabHit(bars, [from, count], { w, gap, fs }, x, y) {
  const bw = (w - LEFT - 4) / count; let best = null, d = 1e9;
  for (let k = 0; k < count; k++) for (const n of bars[from + k]?.n || []) { const dx = tabX(count, w, k, n.p) - x, dy = tabTop(fs) + n.s * gap - y, q = Math.hypot(dx, dy * 1.15); if (Math.abs(dx) < 20 && Math.abs(dy) < Math.max(gap * .75, 14) && q < d) { d = q; best = { k: from + k, n }; } }
  if (best || x < LEFT) return best; const k = Math.min(count - 1, Math.floor((x - LEFT) / bw)); return { k: from + k, p: Math.max(0, Math.min(0.999, (x - LEFT - k * bw - 9) / (bw - 12))) };
}
export function tabLine(bars, [from, count], { w, gap = 12, fs = 12, chords = [], head = -1, dim = false, sel = null, cur = null }) {
  const top = tabTop(fs), H = r1(top + gap * 5 + fs * .55 + 3), bw = (w - LEFT - 4) / count, X = (k, p) => r1(tabX(count, w, k, p)), Y = s => r1(top + s * gap);
  const first = chords.filter(c => c.b <= from + 0.001).at(-1) || chords.find(c => c.b < from + count), nm = first?.name || '', cs = Math.min(26, 58 / Math.max(2, nm.length));
  let s = `<svg class="tbl${dim ? ' dim' : ''}" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true"><text class="tch" x="2" y="${r1(top + gap * 2.5 + cs * .35)}" font-size="${r1(cs)}">${E(nm)}</text>`;
  NAMES.forEach((c, i) => { s += `<text x="${LEFT - 12}" y="${Y(i) + 3.5}" font-size="10" font-weight="700" fill="${COLS[i]}">${c}</text><line x1="${LEFT}" x2="${w - 2}" y1="${Y(i)}" y2="${Y(i)}" stroke="${COLS[i]}" stroke-opacity=".45" stroke-width="${1 + i * .16}"/>`; });
  for (let k = 0; k <= count; k++) { const x = r1(Math.min(w - 2, LEFT + k * bw)); s += `<line x1="${x}" x2="${x}" y1="${Y(0)}" y2="${Y(5)}" stroke="#d8cfc6" stroke-width="1.6"/>` + (k < count ? `<text class="tbn" x="${x + 3}" y="10">${from + k + 1}</text>` : ''); }
  for (const c of chords) if (c !== first && c.b > from + 0.001 && c.b < from + count) { const k = Math.floor(c.b) - from; s += `<text class="tcs" x="${X(k, c.b % 1) + (c.b % 1 ? 0 : 10)}" y="11">${E(c.name)}</text>`; }
  let near = 1e9; for (let k = 0; k < count; k++) { const ps = [...new Set((bars[from + k]?.n || []).map(x => x.p))]; for (let j = 1; j < ps.length; j++) near = Math.min(near, (ps[j] - ps[j - 1]) * (bw - 12)); }
  const F = Math.max(8, Math.min(fs, near / 1.05));
  if (cur && cur.k >= from && cur.k < from + count) { const x = X(cur.k - from, cur.p); s += `<rect class="tcu" x="${r1(x - 9)}" y="${r1(Y(0) - gap * .55)}" width="18" height="${r1(gap * 6.1)}" rx="6"/>`; }
  const t = head < 0 ? null : lastAt(bars, head);
  for (let k = 0; k < count; k++) { const b = bars[from + k]; if (!b) continue; const prev = {}; b.n.forEach(x => {
    const cx = X(k, x.p), cy = Y(x.s), txt = x.f < 0 ? '×' : String(x.f), pw = r1(txt.length * F * .6 + F * .55), on = t ? t.k === from + k && t.p === x.p : sel && sel.k === from + k && sel.p === x.p && (sel.s == null || sel.s === x.s), past = head >= 0 && !on && from + k + x.p < head;
    const q = prev[x.s]; if (q != null && x.t) s += x.t === '/' || x.t === '\\' ? `<line x1="${q + pw / 2}" x2="${cx - pw / 2}" y1="${cy + (x.t === '/' ? 4 : -4)}" y2="${cy + (x.t === '/' ? -4 : 4)}" stroke="${COLS[x.s]}" stroke-width="2"/>` : `<path d="M${q} ${cy - F * .6}Q${(q + cx) / 2} ${cy - F * 1.25} ${cx} ${cy - F * .6}" fill="none" stroke="${COLS[x.s]}" stroke-width="1.5"/>`; prev[x.s] = cx;
    s += `<g${past ? ' opacity=".38"' : ''}>${on ? `<rect x="${r1(cx - pw / 2 - 3)}" y="${r1(cy - F * .62 - 3)}" width="${r1(pw + 6)}" height="${r1(F * 1.24 + 6)}" rx="${r1(F * .5 + 3)}" fill="none" stroke="#fff" stroke-width="2.4"/>` : ''}<rect x="${r1(cx - pw / 2)}" y="${r1(cy - F * .62)}" width="${pw}" height="${r1(F * 1.24)}" rx="${r1(F * .42)}" fill="${COLS[x.s]}"/><text class="tnm" x="${cx}" y="${r1(cy + F * .36)}" font-size="${r1(F)}">${txt}</text>${x.b || x.v ? `<text x="${r1(cx + pw / 2 + 1)}" y="${r1(cy - F * .3)}" font-size="${r1(F * .95)}" font-weight="800" fill="#fff">${x.b ? '\ue016' : '~'}</text>` : ''}</g>`; }); }
  return s + '</svg>';
}
// the note(s) sounding at place "head": bar and place in the bar
export function lastAt(bars, head) { for (let k = Math.min(bars.length - 1, Math.floor(head)); k >= 0; k--) { const l = bars[k].n.filter(x => k + x.p <= head + 0.002); if (l.length) return { k, p: l.at(-1).p }; } return null; }

// a guitar neck seen like the tab: thin string on top. marks: [{ s, f, k, n }]: 'now' = the finger is here (bright, white edge), 'next' = the one after it (full colour),
// 'soon' = the one after that (hollow), 'far' = the rest (small), 'dim' = the rest with their number; n = how often it is struck in a row. links: [[from, to, faint]] draws an arrow, so that the order can be read
const wide = f => Math.pow(0.978, f);
export function neckGeo(lo, hi, w, x0 = 0) { const open = lo === 0, left = x0 + (open ? 22 : 0), from = Math.max(1, lo); let sum = 0; for (let f = from; f <= hi; f++) sum += wide(f); const at = [left]; for (let f = from; f <= hi; f++) at.push(at.at(-1) + wide(f) / sum * (w - left)); return { open, from, at, mid: f => f === 0 ? x0 + 11 : (at[f - from] + at[f - from + 1]) / 2, fret: x => x < left && open ? 0 : Math.max(from, Math.min(hi, from + at.findIndex((a, i) => x >= a && x < (at[i + 1] ?? 1e9)))) }; }
export const neckRows = h => { const H = h - 13, pad = H * .13; return { H, pad, gap: (H - 2 * pad) / 5 }; };
// two notes on the same fret of neighbouring strings step aside a little, so that both numbers stay readable
export const aside = (marks, m) => m.k !== 'far' && marks.some(q => q !== m && q.k !== 'far' && q.f === m.f && Math.abs(q.s - m.s) === 1) ? (m.s % 2 ? .62 : -.62) : 0;
export function neck({ lo, hi, w, h, marks = [], links = [], id, tap = false }) {
  const g = neckGeo(lo, hi, w), num = 13, { H, pad } = neckRows(h), Y = s => r1(pad + s * (H - 2 * pad) / 5), gap = (H - 2 * pad) / 5, R = Math.min(tap ? 14 : 13, gap * .62 + 1.5), L = g.at[0];
  let s = `<svg class="nck" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3322"/><stop offset=".5" stop-color="#47261a"/><stop offset="1" stop-color="#2f1710"/></linearGradient><linearGradient id="${id}f"><stop offset="0" stop-color="#6f6a66"/><stop offset=".45" stop-color="#fbf8f2"/><stop offset="1" stop-color="#77706a"/></linearGradient><radialGradient id="${id}p"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#cbbfae"/></radialGradient></defs><rect x="${L}" width="${w - L}" height="${H}" fill="url(#${id}w)" class="wood"/>`;
  for (let i = 0; i < 9; i++) { const y = r1(H * (i + .6) / 9), d = (i % 3 - 1) * 2.4; s += `<path d="M${L} ${y}C${r1(w * .3)} ${r1(y + d)} ${r1(w * .6)} ${r1(y - d)} ${w} ${r1(y + d * .5)}" stroke="${i % 2 ? '#1d0c07' : '#8a5a3e'}" stroke-opacity=".28" fill="none"/>`; }
  for (let f = Math.max(1, lo); f <= hi; f++) { const m = f % 12, x = r1(g.mid(f)), dot = y => `<circle cx="${x}" cy="${r1(y)}" r="${r1(Math.min(6, H * .055))}" fill="url(#${id}p)"/>`; if (m === 0) s += dot(H * .3) + dot(H * .7); else if ([3, 5, 7, 9].includes(m)) s += dot(H * .5); s += `<text class="nfn" x="${x}" y="${h - 2}"${[0, 3, 5, 7, 9].includes(m) ? ' fill="#fff"' : ''}>${f}</text>`; }
  g.at.forEach((x, i) => { if (!i && g.from > 1) return; s += !i ? `<rect x="${r1(x - 5)}" width="6" height="${H}" rx="1.5" fill="#efe6d2"/>` : `<rect x="${r1(x - 1.6)}" width="3.2" height="${H}" fill="url(#${id}f)"/>`; });
  if (g.open) s += `<text class="nfn" x="11" y="${h - 2}" fill="#fff">0</text>`;
  for (let i = 0; i < 6; i++) { const y = Y(i), t = r1(1 + i * .42), a = i < 3 ? '#e8ecee' : '#d9b27a'; s += `<line x1="0" x2="${w}" y1="${y + t * .7 + .8}" y2="${y + t * .7 + .8}" stroke="#000" stroke-opacity=".5" stroke-width="${t}"/><line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="${a}" stroke-width="${t}"/>` + (i > 2 ? `<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="#5e4122" stroke-width="${t}" stroke-dasharray=".8 1.7" stroke-opacity=".55"/>` : ''); }
  const o = { far: 0, dim: 1, soon: 2, next: 3, now: 4 }, seen = m => m.f >= lo && m.f <= hi, spot = m => [g.mid(m.f) + aside(marks, m) * R, pad + m.s * gap], size = k => k === 'now' ? R + 1 : k === 'next' ? R : k === 'soon' ? R * .82 : k === 'dim' ? R * .8 : Math.min(4, gap * .3);
  for (const m of [...marks].sort((a, b) => o[a.k] - o[b.k])) { if (!seen(m)) continue; const [cx, cy] = spot(m), x = r1(cx), y = r1(cy), c = COLS[m.s], r = r1(size(m.k)), num = (cl, z, dx = 0) => `<text class="${cl}" x="${r1(cx + dx)}" y="${r1(cy + z * .36)}" font-size="${r1(z)}">${m.f}</text>`;
    s += m.k === 'now' ? `<circle cx="${x}" cy="${y}" r="${r1(R + 6)}" fill="${c}" opacity=".34"/><circle class="nw" cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#fff" stroke-width="2.6"/>${num('nnm', R * 1.12)}`
      : m.k === 'next' ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#111111" stroke-width="1.6"/>${num('nnm', R * 1.12)}`
      : m.k === 'soon' || m.k === 'dim' ? `<circle cx="${x}" cy="${y}" r="${r}" fill="#160c07" fill-opacity="${m.k === 'dim' ? .8 : .92}" stroke="${c}" stroke-width="2"/>${num('nnl', R)}` : `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity=".6"/>`;
    if (m.n > 1) s += `<g class="ntm"><rect x="${r1(cx + r * .5)}" y="${r1(cy - r - 5)}" width="19" height="13" rx="6.5"/><text x="${r1(cx + r * .5 + 9.5)}" y="${r1(cy - r + 5)}">×${m.n}</text></g>`; }
  // arrows run from edge to edge; on one string (or nearly) they bow away from it, upwards, near the top edge downwards
  for (const [p, q, faint] of links) { if (!seen(p) || !seen(q) || (p.s === q.s && p.f === q.f)) continue; const [x1, y1] = spot(p), [x2, y2] = spot(q), dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), ra = size(p.k) + 2.5, rb = size(q.k) + 2.5; if (d < ra + rb + 3) continue;
    const flat = Math.abs(dy) < gap * .5, side = y1 < R * 2.2 ? 1 : -1, bow = flat ? side * Math.min(gap * 1.05 + 2, 9 + d * .16) : 0, mx = (x1 + x2) / 2 + (flat ? 0 : -dy / d * 5), my = (y1 + y2) / 2 + bow * 1.5 + (flat ? 0 : dx / d * 5), un = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, [ax, ay] = un(mx - x1, my - y1), [bx, by] = un(mx - x2, my - y2), sx = x1 + ax * ra, sy = y1 + ay * ra, ex = x2 + bx * rb, ey = y2 + by * rb, A = 6.5, path = `M${r1(sx)} ${r1(sy)}Q${r1(mx)} ${r1(my)} ${r1(ex + bx * 4)} ${r1(ey + by * 4)}`, tip = `M${r1(ex)} ${r1(ey)}L${r1(ex + bx * A - by * A * .62)} ${r1(ey + by * A + bx * A * .62)}L${r1(ex + bx * A + by * A * .62)} ${r1(ey + by * A - bx * A * .62)}Z`;
    s += `<g class="nar" opacity="${faint ? .5 : 1}"><path d="${path}" fill="none" stroke="#111111" stroke-width="5" stroke-linecap="round"/><path d="${tip}" fill="#fff" stroke="#111111" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke"/><path d="${path}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g>`; }
  return s + '</svg>';
}
// frets the notes need, at least five wide
export function neckSpan(notes, min = 5) { const f = notes.map(x => x.f).filter(x => x > 0), z = notes.some(x => x.f === 0); let lo = f.length ? Math.min(...f) : 1, hi = f.length ? Math.max(...f) : 5; if (lo <= 4 && z) lo = 1; while (hi - lo + 1 < min) { if (hi < TOP) hi++; if (hi - lo + 1 < min && lo > 1) lo--; } return [z || lo <= 1 ? 0 : lo, hi]; }

// the notes of a stretch as steps in time (struck together = one step), and how each step looks from step i: marks and arrows for neck()
export const stepsOf = notes => { const o = []; for (const x of notes) { if (x.f < 0) continue; const l = o.at(-1); if (l && Math.abs(l.at - x.at) < 1e-6) l.n.push(x); else o.push({ at: x.at, n: [x] }); } return o; };
export function order(steps, i, rest = 'far') {
  const m = new Map(), key = x => x.s + ':' + x.f, put = (st, k) => st?.n.forEach(x => m.set(key(x), { s: x.s, f: x.f, k })), eq = (a, b) => !!a && !!b && a.n.length === b.n.length && a.n.every((x, j) => key(x) === key(b.n[j]));
  // struck several times in a row: one ring with "×2", the arrow goes to the first different one
  const run = j => { let n = 1; while (eq(steps[j], steps[j + n])) n++; return n; }, a = i >= 0 ? run(i) : 0, i1 = i < 0 ? 0 : i + a, i2 = steps[i1] ? i1 + run(i1) : steps.length; steps.forEach((st, j) => { if (j < i || j > i2) put(st, rest); });
  const names = [[steps[i2], 'soon', 1], [steps[i1], 'next', steps[i1] ? run(i1) : 1], [i >= 0 ? steps[i] : null, 'now', a]]; for (const [st, k, n] of names) { put(st, k); if (n > 1) for (const x of st.n) m.get(key(x)).n = n; }
  const near = (p, q) => { let b = null, d = 1e9; for (const x of p.n) for (const y of q.n) { const e = Math.abs(x.s - y.s) * 3 + Math.abs(x.f - y.f); if (e < d) { d = e; b = [m.get(key(x)), m.get(key(y))]; } } return b; }, links = [];
  if (steps[i1] && steps[i2]) links.push([...near(steps[i1], steps[i2]), true]); if (i >= 0 && steps[i1]) links.push(near(steps[i], steps[i1])); return { marks: [...m.values()], links };
}
