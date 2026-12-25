// Chord-sheet parser + transposer. Pure functions (no DOM) so they can be unit-tested.
const SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const KEY_ROOTS = SH;
const ROOT = '[A-G][#b♯♭]?';
const CHORD_RE = new RegExp(`^(${ROOT})((?:maj|min|dim|aug|m|M|°|ø|\\+|-)?(?:(?:sus|add|maj|dim|aug|alt|[b#♭♯+-])?\\d+|sus|alt)*(?:\\([^)]*\\))?)(?:\\/(${ROOT}))?$`);
const IGNORE_RE = /^(x\d+|\d+x|\||:|-|–|\/|\.{2,}|nc|n\.c\.|\(?x\d\)?)$/i;
const SECTION_RE = /^[\[(]?\s*(giriş|intro|kıta|nakarat|köprü|bridge|solo|verse|chorus|outro|bitiş|ara|pre-?chorus|nak|tekrar)\b[^\])]*[\])]?\s*:?$/i;

export const pcOf = r => { const m = /^([A-G])([#b♯♭]?)$/.exec(r); if (!m) return null; let p = PC[m[1]]; if (m[2] === '#' || m[2] === '♯') p++; else if (m[2]) p--; return (p + 12) % 12; };
export function splitChord(sym) { const m = CHORD_RE.exec(sym); return m ? { root: m[1], rest: m[2] || '', bass: m[3] || '' } : null; }
export const isChord = t => CHORD_RE.test(t);
export const isMinor = sym => { const c = splitChord(sym); return !!c && /^(m(?!aj)|min|-)/.test(c.rest); };

export function transposeSym(sym, n, flats = false) {
  const c = splitChord(sym); if (!c) return sym; const tab = flats ? FL : SH;
  const nm = r => tab[(pcOf(r) + n % 12 + 12) % 12];
  return nm(c.root) + c.rest + (c.bass ? '/' + nm(c.bass) : '');
}
// Flat spelling suits flat keys (F, Bb, Eb, Ab, Db, Gb and their relative minors).
export function preferFlats(keySym) {
  const p = pcOf(splitChord(keySym)?.root || 'C'); if (p == null) return false;
  const maj = isMinor(keySym) ? (p + 3) % 12 : p; return [5, 10, 3, 8, 1, 6].includes(maj);
}

// text → { rows:[{chords:[{col,sym}], lyric, section, gap}], seq:[sym…] }
export function parseChart(text) {
  const rows = [], seq = []; let pending = null, gap = false, section = null;
  const push = r => { if (r.chords.w) r.w = r.chords.w; r.gap = gap; r.section = section; gap = false; section = null; rows.push(r); };
  const flush = () => { if (pending) { push({ chords: pending, lyric: '' }); pending = null; } };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    let line = raw.replace(/\s+$/, ''), w = 0; if (/\s¦$/.test(line)) { w = line.length - 1; line = line.slice(0, -1).trimEnd(); } // ¦ = fixed width of the row, written when a chord was dragged
    if (!line.trim()) { flush(); gap = true; continue; }
    if (line.trim() === '¦') { if (pending) flush(); else push({ chords: [], lyric: '', keep: true }); continue; } // alone: ends a row without words, or is a row that was emptied by dragging
    const toks = [...line.matchAll(/\S+/g)].map(m => ({ col: m.index, s: m[0] }));
    if (toks.length === 1 && /^n$/i.test(toks[0].s)) { flush(); section = 'N'; continue; }
    if (SECTION_RE.test(line.trim()) && !toks.every(t => isChord(t.s))) { flush(); section = line.trim().replace(/^[\[(]|[\])]$|:$/g, ''); continue; }
    const ch = toks.filter(t => isChord(t.s));
    if (ch.length && toks.every(t => isChord(t.s) || IGNORE_RE.test(t.s))) {
      flush(); pending = ch.map(t => ({ col: t.col, sym: t.s })); if (w) pending.w = w; pending.forEach(c => seq.push(c.sym)); continue;
    }
    push({ chords: pending || [], lyric: line }); pending = null;
  }
  flush();
  // a chord-only line typed compactly ("Am F C G") is spread evenly over the row instead of crowding its first beats
  for (const r of rows) if (!r.lyric && !r.w && r.chords.length > 1) { const end = Math.max(...r.chords.map(c => c.col + c.sym.length)); if (end < 20) r.chords.forEach((c, i) => { c.col = Math.round(i * 32 / r.chords.length); }); }
  return { rows, seq };
}
// Best-fit key: how many chords are diatonic to each of the 24 keys, plus a bonus when the
// song opens / ends on the tonic chord.
export function detectKey(seq) {
  const cs = seq.map(s => ({ s, c: splitChord(s) })).filter(x => x.c && pcOf(x.c.root) != null);
  if (!cs.length) return 'C';
  const MAJ = [[0, 0], [2, 1], [4, 1], [5, 0], [7, 0], [9, 1], [11, 2]], // [degree, 0=major 1=minor 2=dim]
    info = cs.map(x => ({ pc: pcOf(x.c.root), q: /^(dim|°|ø)/.test(x.c.rest) ? 2 : isMinor(x.s) ? 1 : 0 }));
  let best = null;
  for (let t = 0; t < 12; t++) for (const minor of [false, true]) {
    const rel = minor ? (t + 3) % 12 : t; // relative major decides the diatonic set
    const set = new Set(MAJ.map(([d, q]) => ((rel + d) % 12) + ':' + q));
    let sc = info.reduce((n, x) => n + (set.has(x.pc + ':' + x.q) || (minor && x.pc === (t + 7) % 12 && x.q === 0) ? 1 : 0), 0);
    const tonic = x => x.pc === t && x.q === (minor ? 1 : 0);
    if (tonic(info[info.length - 1])) sc += 1.6; if (tonic(info[0])) sc += 1.1;
    if (!best || sc > best.sc) best = { sc, t, minor };
  }
  const rel = best.minor ? (best.t + 3) % 12 : best.t;
  return ([5, 10, 3, 8, 1, 6].includes(rel) ? FL : SH)[best.t] + (best.minor ? 'm' : '');
}
// Chord line text for display, keeping columns where possible (min 1 space between chords).
export function layoutChords(chords, f) {
  let out = '', cells = [];
  for (const c of chords) {
    const name = f(c.sym, c), col = Math.max(c.col, out.length ? out.length + 1 : 0);
    out += ' '.repeat(col - out.length) + name; cells.push({ col, len: name.length, sym: c.sym, name });
  }
  return cells;
}
export const uniqueSeq = (seq, f = s => s) => [...new Set(seq.map(f))];
