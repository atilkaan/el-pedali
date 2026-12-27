// "Caz" on the stage screen: every chord of the song in its richer form, in shapes that lie close together on the neck.
// The added notes (7, 9, 13) are taken from the key of the song, so the chords fit each other and the melody. Root, bass and place stay the same.
import { splitChord, isMinor, pcOf } from './chart.js';
import { shapes } from './chorddiag.js';

const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };

export function jazzChord(sym, key) {
  const c = splitChord(sym); if (!c) return sym;
  const scale = SCALE[isMinor(key) ? 'minor' : 'major'], d = ((pcOf(c.root) - (pcOf(splitChord(key)?.root || 'C') ?? 0)) % 12 + 12) % 12, r = c.rest.replace(/^(min|-)/, 'm').replace(/^M/, 'maj').replace(/[()]/g, '').replace(/^sus$/, 'sus4');
  const has = i => scale.includes((d + i) % 12), toMinor = has(8) && !has(9);                       // toMinor: the chord it leads to, a fifth below, is a minor one in this key
  const dom = () => toMinor || !has(2) ? '7b9' : has(9) ? '13' : '9';                                // chords that lead somewhere get tension
  const maj = () => has(11) && d !== 6 && !(toMinor && !has(4)) ? (has(2) ? 'maj9' : 'maj7') : dom(); // home chords rest
  const min = () => has(10) ? (has(2) ? 'm9' : 'm7') : has(9) ? 'm6' : 'm7';
  let q = c.rest;
  if (r === '' || r === 'maj') q = maj();
  else if (r === 'add9' || r === 'sus2') { const k = r === 'sus2' && !has(4) ? min() : maj(); q = /^maj|^m9/.test(k) && has(2) ? k : k === '13' || k === '9' ? '9' : q; } // its own 9 stays in the chord
  else if (r === 'maj7') q = has(2) ? 'maj9' : r;
  else if (r === '7') q = dom();
  else if (r === 'm') q = min();
  else if (r === 'm7') q = has(2) ? 'm9' : r;
  else if (r === 'madd9') q = has(10) ? 'm9' : q;
  else if (r === '5') q = has(4) ? maj() : min();
  else if (r === 'sus4') q = has(10) ? '7sus4' : r;
  else if (/^(dim|°)$/.test(r)) q = has(10) ? 'm7b5' : 'dim7';
  return c.root + q + (c.bass ? '/' + c.bass : '');
}

// ---------- shapes that lie close together ----------
const OPEN = [40, 45, 50, 55, 59, 64], fretted = f => f.filter(x => x > 0), mean = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const hand = f => { const p = fretted(f); return p.length ? [Math.min(...p), mean(p)] : [1, 1]; };
export const jump = (a, b) => { const p = hand(a), q = hand(b); return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])); }; // how far the hand moves, in frets
const top = f => { for (let i = 5; i >= 0; i--) if (f[i] >= 0) return OPEN[i] + f[i]; return 0; };
// from one chord to the next: a small move of the hand, common notes held, the top note close
function move(a, b) {
  const j = Math.max(0, jump(a, b) - 1); let c = j * j * 0.5 + Math.abs(top(a) - top(b)) * 0.15;
  for (let s = 0; s < 6; s++) { const x = a[s], y = b[s]; if (x >= 0 && y >= 0) c += x === y ? -0.5 : Math.min(4, Math.abs(x - y)) * 0.15; else if (x >= 0 || y >= 0) c += 0.25; }
  return c;
}
// how good a shape is by itself: playable with four fingers, the bass note lowest, not too high up
function ease(f, bass) {
  const p = fretted(f), lo = Math.min(...p, 99), n = f.filter(x => x >= 0).length, low = f.findIndex(x => x >= 0), above = f.filter(x => x > lo);
  const pair = above.length > 3 && f.some((x, i) => x > lo && x === f[i + 1]), fingers = (p.length ? 1 : 0) + above.length - (pair ? 1 : 0), span = p.length ? Math.max(...p) - lo : 0;
  return (fingers > 4 || span > 4 ? 50 : 0) + (span > 3 ? 2 : 0) + (pair ? 2 : 0) + ((OPEN[low] + f[low]) % 12 === bass ? 0 : 3) + (n < 4 ? 1 : n > 5 ? 0.4 : 0) + Math.max(0, lo === 99 ? 0 : lo - 8) * 0.6;
}
// seq: the chords in playing order, [{ name, fix }]; fix = a shape chosen by hand, which stays. → Map name → frets, one shape for each chord name in the whole song
// how: other shapes than the usual ones, { list: name → [frets], ease }
export function nearShapes(seq, how) {
  const id = x => x.fix ? 'x' + x.fix : x.name, node = new Map(), edge = new Map(), out = new Map();
  for (const x of seq) if (!node.has(id(x))) { const c = splitChord(x.name), bass = pcOf(c?.bass || c?.root || ''), l = x.fix ? [x.fix] : how ? how.list(x.name) : shapes(x.name).map(s => s.frets); if (l.length) node.set(id(x), { x, l, e: x.fix ? [0] : l.map(f => how ? how.ease(f) : ease(f, bass)), near: [] }); }
  const run = seq.map(id).filter(k => node.has(k)), link = (a, b) => { if (a === b) return; const k = a < b ? a + '\n' + b : b + '\n' + a; edge.set(k, (edge.get(k) || 0) + 1); };
  run.forEach((k, i) => { if (i) link(run[i - 1], k); }); if (!run.length) return out;
  for (const [k, w] of edge) { const [a, b] = k.split('\n'), A = node.get(a), B = node.get(b), v = 1 + Math.log2(w), m = A.l.map(f => B.l.map(g => move(f, g) * v)); A.near.push([B, (i, j) => m[i][j]]); B.near.push([A, (i, j) => m[j][i]]); }
  const all = [...node.values()], count = new Map(run.map(k => [k, 0])); run.forEach(k => count.set(k, count.get(k) + 1));
  const cost = (n, i, at) => n.e[i] * 1.5 + n.near.reduce((s, [m, f]) => s + (at.has(m) ? f(i, at.get(m)) : 0), 0), best = (n, at) => { let b = 0, c = 1e9; n.l.forEach((_, i) => { const v = cost(n, i, at); if (v < c - 1e-9) { c = v; b = i; } }); return b; };
  const head = [...node].sort((a, b) => count.get(b[0]) - count.get(a[0])).map(x => x[1]), start = head.find(n => n.l.length > 1) || head[0]; let win = null, low = 1e9;
  for (let s = 0; s < start.l.length; s++) {                      // begin with each shape of the most played chord, settle the rest around it, keep the calmest result
    const at = new Map(all.filter(n => n.l.length === 1).map(n => [n, 0])); at.set(start, s); const todo = new Set(all.filter(n => !at.has(n)));
    while (todo.size) { const n = [...todo].sort((a, b) => b.near.filter(x => at.has(x[0])).length - a.near.filter(x => at.has(x[0])).length)[0]; at.set(n, best(n, at)); todo.delete(n); }
    for (let turn = 0, moved = true; moved && turn < 20; turn++) { moved = false; for (const n of all) { const b = best(n, at); if (b !== at.get(n)) { at.set(n, b); moved = true; } } }
    const sum = all.reduce((t, n) => t + n.e[at.get(n)] * 1.5 + n.near.reduce((u, [m, f]) => u + f(at.get(n), at.get(m)) / 2, 0), 0); if (sum < low - 1e-9) { low = sum; win = at; }
  }
  for (const n of all) if (!n.x.fix) out.set(n.x.name, n.l[win.get(n)]);
  return out;
}
