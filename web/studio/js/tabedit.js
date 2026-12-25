// Changes a tab that is kept as text without ever breaking its columns: all six lines of a system always stay equally long. No DOM in here.
// A place in the tab ("cur") is { y: system, x: column, s: string, kind }. kind: 'note' = on a note, 'rest' = on an empty step (the next note goes after it),
// 'hole' = an empty column (the next note goes exactly there), 'ins' = the next note is squeezed in there. null = the end of the tab.
import { parseTab, writeTab, clean, isLine, PRE } from './tab.js';

const STEP = 3, blank = c => c === '-' || c === undefined, digit = c => c >= '0' && c <= '9';
export function read(text) {
  const p = parseTab(text), L = clean(text || '').split('\n'), notes = p.bars.flatMap((b, k) => b.n.map(n => ({ ...n, k, y: b.y }))).sort((a, b) => a.y - b.y || a.x - b.x || a.s - b.s);
  return { ...p, L, notes, six: y => p.sys[y].l.map((l, s) => L[l].slice(p.sys[y].pre[s]).replace(/\s+$/, '').padEnd(p.sys[y].W, '-')) };
}
const write = (t, y, six) => { const W = Math.max(...six.map(l => l.length)), q = t.sys[y], L = [...t.L]; six.forEach((b, s) => { L[q.l[s]] = L[q.l[s]].slice(0, q.pre[s]) + b.padEnd(W, '-'); }); return L.join('\n'); };
// n new columns at c in every line, but never inside a number
const widen = (six, c, n, ch = '-') => six.map(l => { let i = c; while (digit(l[i - 1]) && digit(l[i])) i++; l = l.padEnd(i, '-'); return l.slice(0, i) + ch.padEnd(n, '-').slice(0, n) + l.slice(i); });
const put = (six, s, x, str) => six.map((l, i) => i === s ? l.padEnd(x + str.length, '-').slice(0, x) + str + l.slice(x + str.length) : l);
// writes a number on string s at column x; makes room where it would touch another number
function place(six, s, x, str) {
  if (digit(six[s][x - 1])) { six = widen(six, x, 1); x++; }
  for (let i = 0; i < str.length; i++) if (!blank(six[s][x + i])) { six = widen(six, x + i, str.length - i); break; }
  if (digit(six[s][x + str.length])) six = widen(six, x + str.length, 1);
  return { six: put(six, s, x, str), x };
}
export const same = (a, b) => !!a && !!b && a.y === b.y && a.x === b.x && a.s === b.s;
export const noteAt = (t, c) => c && c.kind === 'note' ? t.notes.find(n => same(n, c)) : null;
export const curOf = n => n ? { y: n.y, x: n.x, s: n.s, kind: 'note' } : null;
// the bar and the place in it (0…1) where a cursor stands
export function placeOf(t, c) { if (!c) return null; const k = t.bars.findIndex(b => b.y === c.y && c.x >= b.a && c.x < b.a + b.w); if (k < 0) return null; const b = t.bars[k]; return { k, p: Math.min(0.999, Math.max(0, (c.x - b.a - t.lead) / Math.max(1, b.w - t.lead))) }; }
export const columnOf = (t, k, p) => { const b = t.bars[k]; return { y: b.y, x: Math.max(b.a, Math.min(b.a + b.w - 1, Math.round(b.a + t.lead + p * (b.w - t.lead)))), s: 0, kind: 'hole' }; };

const word = (l, n, f) => String(f) + l.slice(n.x + n.z, n.e).replace(/\d+/g, d => Math.max(0, Math.min(24, +d + (n.f < 0 ? 0 : f - n.f))));   // "7b9" → "8b10"
// takes a note out: only its own signs turn into "-"
function wipe(l, n) {
  let a = n.x, e = n.e; if (n.t && /[hps\/\\]/.test(l[a - 1] || '')) a--; if (/[hpstT\/\\]/.test(l[e] || '')) e++; if (/[(<\[]/.test(l[a - 1] || '') && /[)>\]]/.test(l[e] || '')) { a--; e++; }
  return l.slice(0, a) + '-'.repeat(e - a) + l.slice(e);
}
// Sil: a note leaves an empty place (the next note goes there); an empty place closes up
export function remove(text, cur) {
  const t = read(text); let n = noteAt(t, cur); if (!cur) n = t.notes.at(-1);
  if (n) { const six = t.six(n.y); six[n.s] = wipe(six[n.s], n); const more = t.notes.find(q => q.y === n.y && q.x === n.x && q.s !== n.s); return { text: write(t, n.y, six), cur: more ? curOf(more) : { y: n.y, x: n.x, s: n.s, kind: 'hole' } }; }
  if (!cur) return null; const six = t.six(cur.y); let k = 0; while (k < STEP && cur.x + k < six[0].length && six.every(l => blank(l[cur.x + k]))) k++;
  const left = curOf(t.notes.filter(q => q.y < cur.y || (q.y === cur.y && q.x < cur.x)).at(-1)); if (!k) return { text, cur: left };
  return { text: write(t, cur.y, six.map(l => l.slice(0, cur.x) + l.slice(cur.x + k))), cur: left };
}
// the same note on another fret, or on another string; null = that string already sounds at this moment
export function move(text, cur, s, f) {
  const t = read(text), n = noteAt(t, cur); if (!n) return null; let six = t.six(n.y); const w = word(six[n.s], n, f);
  if (s !== n.s) {
    if (t.notes.some(q => q.y === n.y && q.s === s && q.x < n.x + w.length + 1 && q.e > n.x - 1)) return null;
    six[n.s] = wipe(six[n.s], n); const r = place(six, s, n.x, w); return { text: write(t, n.y, r.six), cur: { y: n.y, x: r.x, s, kind: 'note' } };
  }
  const l = six[s], had = n.e - n.x, more = w.length - had; if (more <= 0) six[s] = l.slice(0, n.x) + w.padEnd(had, '-') + l.slice(n.e);
  else if ([...Array(more).keys()].every(i => blank(l[n.e + i])) && !digit(l[n.e + more])) six[s] = (l.slice(0, n.x) + w + l.slice(n.e + more));
  else six = widen(six, n.e, more).map((q, i) => i === s ? l.slice(0, n.x) + w + l.slice(n.e) : q);
  return { text: write(t, n.y, six), cur: { y: n.y, x: n.x, s, kind: 'note' } };
}
const endOf = (t, c) => Math.max(c.x + 1, ...t.notes.filter(n => n.y === c.y && n.x === c.x).map(n => n.e));
const nextUsed = (six, x) => { for (let c = x; c < six[0].length; c++) if (!six.every(l => blank(l[c]))) return c; return Infinity; };
// a new note: after the chosen one, or together with it
export function add(text, cur, note, together = false) {
  const t = read(text), str = note.f < 0 ? 'x' : String(note.f);
  if (!cur) { const q = writeTab(text, note, { same: together }), u = read(q), l = u.notes.at(-1); return { text: q, cur: curOf(together ? u.notes.find(n => n.y === l.y && n.x === l.x && n.s === note.s) || l : l) }; }
  let six = t.six(cur.y), x = cur.x; const done = r => ({ text: write(t, cur.y, r.six), cur: { y: cur.y, x: r.x, s: note.s, kind: 'note' } });
  if (together && cur.kind === 'note') { const there = t.notes.find(n => n.y === cur.y && n.s === note.s && n.x <= x && n.e > x); return there ? move(text, curOf(there), note.s, note.f) : done(place(six, note.s, x, str)); }
  if (cur.kind === 'hole') return done(place(six, note.s, x, str));
  if (cur.kind === 'ins') return done(place(widen(six, x, STEP), note.s, x, str));
  const e = endOf(t, cur), used = nextUsed(six, e), at = x + STEP;
  if (used > at + str.length) { if (at + str.length > six[0].length) six = six.map(l => l.padEnd(at + STEP, '-')); return done(place(six, note.s, Math.max(at, e + 1), str)); }
  const c = Math.min(at, used); return done(place(widen(six, c, STEP), note.s, Math.max(e + 1, c), str));
}
const atEnd = (t, c) => !c || (c.y === t.sys.length - 1 && !t.notes.some(n => n.y === c.y && n.x > c.x) && c.x + STEP >= t.sys[c.y].W && !t.six(c.y)[0].slice(c.x).includes('|'));
// an empty step after the chosen note
export function rest(text, cur) {
  const t = read(text); if (!cur) { const q = writeTab(text, null), u = read(q), y = u.sys.length - 1; return { text: q, cur: { y, x: u.sys[y].W - STEP, s: 0, kind: 'rest' } }; }
  let six = t.six(cur.y); const e = endOf(t, cur), c = Math.min(cur.x + STEP, nextUsed(six, e)); if (cur.x + STEP >= six[0].length) six = six.map(l => l.padEnd(cur.x + STEP, '-') + '-'.repeat(STEP)); else six = widen(six, c, STEP);
  return { text: write(t, cur.y, six), cur: { y: cur.y, x: Math.max(e, c), s: cur.s, kind: 'rest' } };
}
// a bar line after the chosen note
export function bar(text, cur) {
  const t = read(text); if (atEnd(t, cur)) return { text: writeTab(text, null, { bar: true }), cur: null };
  const six = t.six(cur.y), c = Math.min(cur.x + STEP, nextUsed(six, endOf(t, cur))); if (six.filter(l => l[c] === '|').length > 3) return { text, cur: { y: cur.y, x: c + 2, s: cur.s, kind: 'ins' } };
  return { text: write(t, cur.y, widen(six, c, 2, '|')), cur: { y: cur.y, x: c + 2, s: cur.s, kind: 'ins' } };
}
// the note before / after the cursor
export function go(text, cur, d) { const t = read(text), N = t.notes; if (!cur) return curOf(d < 0 ? N.at(-1) : N[0]); const i = N.findIndex(n => same(n, cur)), v = n => n.y * 1e6 + n.x * 10 + n.s, me = cur.y * 1e6 + cur.x * 10 + (cur.s || 0); if (i >= 0) return curOf(N[Math.max(0, Math.min(N.length - 1, i + d))]); return curOf(d < 0 ? N.filter(n => v(n) < me).at(-1) || N[0] : N.find(n => v(n) > me) || N.at(-1)); }

// ---------- the same care for typing in the text box ----------
const SIGN = /[0-9hpbrsxXtTvV~()<>^\/\\]/;
const area = (v, a, b) => { const la = v.lastIndexOf('\n', a - 1) + 1, i = v.indexOf('\n', b), le = i < 0 ? v.length : i; return { la, le, lines: v.slice(la, le).split('\n') }; };
const head = (v, i) => { const q = v.lastIndexOf('\n', i - 1) + 1, e = v.indexOf('\n', q); return q + PRE.exec(v.slice(q, e < 0 ? v.length : e))[0].length; };   // where the tab of this line begins, after "e|"
// Deleting in a tab line: numbers and signs turn into "-", lines and columns stay. dir -1 = Backspace, 1 = Delete. null = nothing special here, let the box do its usual thing
export function eraseText(v, a, b, dir) {
  const { la, le, lines } = area(v, a, b); if (!lines.every(isLine)) return null;
  if (a === b) {
    let i = dir < 0 ? a - 1 : a; if (i < head(v, a) || i >= le) return { v, a }; if (!SIGN.test(v[i])) return { v, a: dir < 0 ? i : i + 1 };
    let e = i + 1; if (digit(v[i])) { while (digit(v[i - 1])) i--; while (digit(v[e])) e++; } return { v: v.slice(0, i) + '-'.repeat(e - i) + v.slice(e), a: dir < 0 ? i : e };
  }
  if (a === la && b === le) return null;                 // whole lines: really gone
  let o = ''; for (let i = a; i < b; i++) o += v[i] !== '\n' && i >= head(v, i) && SIGN.test(v[i]) ? '-' : v[i]; return { v: v.slice(0, a) + o + v.slice(b), a };
}
// Typing in a tab line: writes over what stands there instead of pushing the line to the right
export function typeText(v, a, b, str) {
  if (/\n/.test(str) || !str) return null; const { le, lines } = area(v, a, b); str = str.replace(/ /g, '-'); if (lines.length > 1 || !lines.every(isLine) || a < head(v, a) || a >= le || !/^[-0-9hpbrsxXtTvV~()<>^|\/\\]+$/.test(str)) return null;
  const c = v.slice(0, le).split(''); for (let i = a; i < b; i++) if (SIGN.test(c[i])) c[i] = '-'; let i = a; for (const ch of str) { while (c[i] === '|' && ch !== '|') i++; c[i++] = ch; } return { v: c.join('') + v.slice(le), a: i };
}
// caret in the text box → place in the tab
export function fromCaret(text, i) {
  if (clean(text) !== text) return undefined; const t = read(text), before = text.slice(0, i).split('\n'), line = before.length - 1, y = t.sys.findIndex(q => q.l.includes(line)); if (y < 0) return undefined;
  const s = t.sys[y].l.indexOf(line), x = before.at(-1).length - t.sys[y].pre[s]; if (x < 0) return undefined; const n = t.notes.find(q => q.y === y && q.s === s && x >= q.x && x <= q.x + q.z); if (n) return curOf(n);
  if (x >= t.sys[y].W) return y === t.sys.length - 1 ? null : undefined; return t.six(y).some(l => l[x] === '|') ? undefined : { y, x, s, kind: 'hole' };
}
// where a note stands in the text
export const caretOf = (t, n) => { const q = t.sys[n.y]; return t.L.slice(0, q.l[n.s]).reduce((a, l) => a + l.length + 1, 0) + q.pre[n.s] + n.x; };
