// "Triad" on the stage screen: every chord as a small three-string shape, all of them close together on the neck.
// Plain: the chord itself (Am7 → Am). Tasty: another triad of the key over the same bass, which makes a richer chord with three notes: C over A = Am7, Em over C = Cmaj7, Bdim over G = G7.
import { splitChord, isMinor, pcOf, transposeSym } from './chart.js';

const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] }, IV = { '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus4: [0, 5, 7], sus2: [0, 2, 7] };
const norm = q => q.replace(/[()]/g, '').replace(/^(min|-)/, 'm').replace(/^M/, 'maj');
const inKey = (c, key) => { const s = SCALE[isMinor(key) ? 'minor' : 'major'], d = ((pcOf(c.root) - (pcOf(splitChord(key)?.root || 'C') ?? 0)) % 12 + 12) % 12; return i => s.includes((d + i) % 12); };
const quality = q => /^(dim|°|ø|m7b5)/.test(q) ? 'dim' : /^(aug|\+|7\+|7#5)/.test(q) ? 'aug' : /sus2/.test(q) ? 'sus2' : /sus/.test(q) ? 'sus4' : /^m(?!aj)/.test(q) ? 'm' : '';
const over = (c, n, q) => transposeSym(c.root, n, /b|♭/.test(c.root) || (n === 3 || n === 10)) + q + '/' + c.root;

export function plainTriad(sym, key) {
  const c = splitChord(sym); if (!c) return sym; const q = norm(c.rest);
  return c.root + (q === '5' && !inKey(c, key)(4) ? 'm' : quality(q)) + (c.bass ? '/' + c.bass : '');
}
export function tastyTriad(sym, key) {
  const c = splitChord(sym), plain = plainTriad(sym, key); if (!c || c.bass) return plain; // a written bass (C/G) is already a colour of its own
  const q = norm(c.rest), has = inKey(c, key), k = splitChord(plain).rest;
  if (/^(7|9|11)?sus/.test(q)) return /^(7|9|11)/.test(q) ? over(c, 10, '') : plain;        // G7sus4 = F over G
  if (/^(m7b5|ø)/.test(q)) return over(c, 3, 'm');                                           // Bm7b5 = Dm over B
  if (/^(m?maj|mmaj)/.test(q) && k === 'm') return plain;
  if (k === 'm') return /^m6/.test(q) ? over(c, 9, 'dim') : /^m(7|9|11)/.test(q) || has(10) ? over(c, 3, '') : plain;
  if (k !== '') return plain;
  if (/^maj/.test(q) && q !== 'maj') return over(c, 4, 'm');
  if (/^6/.test(q)) return over(c, 9, 'm');
  if (/^(7|9|11|13)/.test(q)) return over(c, 4, 'dim');
  if (/^(add9|2)/.test(q)) return has(11) ? over(c, 7, '') : plain;                          // Cadd9: G over C
  return has(11) ? over(c, 4, 'm') : over(c, 4, 'dim');                                      // C → Em over C; a chord that leads (G in C) → Bdim over G
}
export const triadChord = (sym, key, mode) => mode[0] === 'r' ? tastyTriad(sym, key) : plainTriad(sym, key);
// what the chord card offers for one chord: its own colours, the ones in the key first
export function triadKinds(sym, key) {
  const c = splitChord(sym), a = tastyTriad(sym, key), p = plainTriad(sym, key); if (!c || c.bass) return [...new Set([a, p])]; const k = splitChord(p).rest;
  const more = k === 'm' ? [over(c, 3, ''), over(c, 10, ''), over(c, 7, 'm')] : k === '' ? [over(c, 4, 'm'), over(c, 9, 'm'), over(c, 7, ''), over(c, 10, ''), over(c, 7, 'm'), over(c, 4, 'dim')] : [];
  const has = inKey(c, key), fits = s => { const t = splitChord(s), d = (pcOf(t.root) - pcOf(c.root) + 12) % 12; return IV[t.rest].every(i => has(d + i)); };
  const sus = k === 'm' || k === '' ? [c.root + 'sus2', c.root + 'sus4'] : [];
  return [...new Set([a, p, ...[...more, ...sus].sort((x, y) => fits(y) - fits(x))])];
}

// ---------- shapes: three neighbouring strings, all inversions up to the 12th fret ----------
const OPEN = [40, 45, 50, 55, 59, 64], SETS = [[3, 'tiz teller'], [2, 'orta teller'], [1, 'kalın teller']], INV = ['kök altta', '1. çevrim', '2. çevrim'];
const lowest = f => Math.min(...f.filter(x => x > 0), 99);
export function triadShapes(name, mode) {
  const c = splitChord(name); if (!c) return []; const r = pcOf(c.root), pcs = IV[quality(norm(c.rest))].map(i => (r + i) % 12), out = [];
  const sets = mode[1] === '2' ? [SETS[1], SETS[0], SETS[2]] : SETS;
  for (const [s0, label] of sets) {
    const l = [];
    for (let inv = 0; inv < 3; inv++) for (let a = 0; a <= 12; a++) {
      if ((OPEN[s0] + a) % 12 !== pcs[inv]) continue; let m = OPEN[s0] + a; const fr = [a];
      for (let k = 1; k < 3; k++) { m += ((pcs[(inv + k) % 3] - m) % 12 + 12) % 12; fr.push(m - OPEN[s0 + k]); }
      const p = fr.filter(x => x > 0); if (fr.some(x => x < 0 || x > 13) || p.length && Math.max(...p) - Math.min(...p) > 4) continue;
      const frets = Array(6).fill(-1); fr.forEach((x, k) => { frets[s0 + k] = x; }); l.push({ frets, label: `${label} · ${INV[inv]}`, barre: false });
    }
    out.push(...l.sort((x, y) => lowest(x.frets) - lowest(y.frets)));
  }
  return out;
}
// for choosing near shapes: only the wanted strings, not too high up
export const triadNear = mode => { const s0 = mode[1] === '2' ? 2 : 3; return { list: n => triadShapes(n, mode).map(s => s.frets).filter(f => f.findIndex(x => x >= 0) === s0), ease: f => { const lo = lowest(f); return (lo === 99 ? 0 : lo * 0.08 + Math.max(0, lo - 7) * 0.6) + (Math.max(...f) - lo > 3 ? 1 : 0); } }; };
