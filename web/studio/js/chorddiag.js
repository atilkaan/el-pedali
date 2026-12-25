// Guitar chord shapes: open shapes + movable E-form / A-form barres, drawn as an SVG diagram.
// frets: low E → high e, -1 = muted, 0 = open.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const root = s => { const m = /^([A-G])([#b♯♭]?)/.exec(s); if (!m) return null; return (PC[m[1]] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0) + 12) % 12; };
const OPEN = {
  C: '-1,3,2,0,1,0', D: '-1,-1,0,2,3,2', E: '0,2,2,1,0,0', G: '3,2,0,0,0,3', A: '-1,0,2,2,2,0',
  Am: '-1,0,2,2,1,0', Dm: '-1,-1,0,2,3,1', Em: '0,2,2,0,0,0',
  A7: '-1,0,2,0,2,0', B7: '-1,2,1,2,0,2', C7: '-1,3,2,3,1,0', D7: '-1,-1,0,2,1,2', E7: '0,2,0,1,0,0', G7: '3,2,0,0,0,1',
  Am7: '-1,0,2,0,1,0', Dm7: '-1,-1,0,2,1,1', Em7: '0,2,0,0,0,0', Bm7: '-1,2,0,2,0,2',
  Cmaj7: '-1,3,2,0,0,0', Dmaj7: '-1,-1,0,2,2,2', Fmaj7: '-1,-1,3,2,1,0', Gmaj7: '3,2,0,0,0,2', Amaj7: '-1,0,2,1,2,0', Emaj7: '0,2,1,1,0,0',
  Asus4: '-1,0,2,2,3,0', Asus2: '-1,0,2,2,0,0', Dsus4: '-1,-1,0,2,3,3', Dsus2: '-1,-1,0,2,3,0', Esus4: '0,2,2,2,0,0',
  Cadd9: '-1,3,2,0,3,0', Gadd9: '3,0,0,2,0,3', Dadd9: '-1,-1,0,2,3,0', Aadd9: '-1,0,2,4,2,0', Eadd9: '0,2,2,1,0,2',
  Em9: '0,2,0,0,0,2', Am9: '-1,0,2,4,1,3', Emaj9: '0,2,1,1,0,2', Amaj9: '-1,0,2,4,2,4', Cmaj9: '-1,3,0,0,0,0', Gmaj9: '3,0,0,0,0,2', E9: '0,2,0,1,0,2', A9: '-1,0,2,4,2,3', E7b9: '0,2,0,1,0,1', A7b9: '-1,0,2,3,2,3',
  E13: '0,2,0,1,2,0', A13: '-1,0,2,0,2,2', Em11: '0,0,0,0,0,0', Am11: '-1,0,0,0,1,0', E7sus4: '0,2,0,2,0,0', A7sus4: '-1,0,2,0,3,0', D7sus4: '-1,-1,0,2,1,3', Em6: '0,2,2,0,2,0', Am6: '-1,0,2,2,1,2', Dm6: '-1,-1,0,2,0,1',
  Fm: '1,3,3,1,1,1', Cm: '-1,3,5,5,4,3', Gm: '3,5,5,3,3,3', Bm: '-1,2,4,4,3,2', F: '1,3,3,2,1,1', B: '-1,2,4,4,4,2',
};
// movable forms: offsets relative to the root fret r (E-form: root on low E, A-form: root on A string)
const EF = { '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, 2, 1, 1, 0, 0], sus4: [0, 2, 2, 2, 0, 0], 6: [0, 2, 2, 1, 2, 0], m6: [0, 2, 2, 0, 2, 0], 5: [0, 2, 2, -9, -9, -9] };
const AF = { '': [-9, 0, 2, 2, 2, 0], m: [-9, 0, 2, 2, 1, 0], 7: [-9, 0, 2, 0, 2, 0], m7: [-9, 0, 2, 0, 1, 0], maj7: [-9, 0, 2, 1, 2, 0], sus4: [-9, 0, 2, 2, 3, 0], sus2: [-9, 0, 2, 2, 0, 0], 6: [-9, 0, 2, 2, 2, 2], m6: [-9, 0, 2, 2, 1, 2], dim: [-9, 0, 1, 2, 1, -9], m7b5: [-9, 0, 1, 0, 1, -9], 9: [-9, 0, -1, 0, 0, 0], 5: [-9, 0, 2, 2, -9, -9] };
// jazz grips (only the strings that matter), root on low E / on A
const EJ = { maj9: [0, -9, 1, 1, 0, 2], m9: [0, -9, 0, 0, 0, 2], 13: [0, -9, 0, 1, 2, -9], '7b9': [0, -9, 0, 1, 0, 1], 9: [0, -9, 0, 1, 0, 2], m11: [0, -9, 0, 0, -2, -9], '7sus4': [0, 2, 0, 2, 0, 0], m7b5: [0, -9, 0, 0, -1, -9], dim7: [0, -9, -1, 0, -1, -9], m6: [0, -9, -1, 0, 0, -9] };
const AJ = { maj9: [-9, 0, -1, 1, 0, -9], m9: [-9, 0, -2, 0, 0, -9], 13: [-9, 0, -1, 0, 0, 2], '7b9': [-9, 0, -1, 0, -1, -9], m11: [-9, 0, 0, 0, 1, 0], '7sus4': [-9, 0, 2, 0, 3, 0], dim7: [-9, 0, 1, -1, 1, -9] };
const NAMES = { '': 'maj', m: 'm', 7: '7', m7: 'm7', maj7: 'maj7', sus4: 'sus4', sus2: 'sus2', 6: '6', m6: 'm6', 5: '5', dim: 'dim', m7b5: 'm7b5', 9: '9' };

// "Em7/B", "Cadd9", "F#m" → normalised quality + root + what was approximated
export function parseSym(sym) {
  const m = /^([A-G][#b♯♭]?)(.*?)(?:\/([A-G][#b♯♭]?))?$/.exec(sym || ''); if (!m) return null;
  let q = m[2].replace(/^(min|-)/, 'm').replace(/^M(?=7|9)/, 'maj').replace(/^maj(?!7|9)/, '').replace('Δ', 'maj7'), approx = '';
  const known = k => k in EF || k in AF || k in EJ || k in AJ || OPEN[m[1] + k] != null;
  if (q === 'sus') q = 'sus4';
  if (!known(q)) { // fall back to a simpler quality
    const base = [['m7b5', /^m7b5|ø/], ['dim', /^dim|°/], ['maj7', /^maj/], ['m7', /^m(7|9|11|13)/], ['m6', /^m6/], ['m', /^m/], ['sus4', /^sus4/], ['sus2', /^sus2/], ['7', /^(7|9|11|13)/], ['', /.*/]].find(([, re]) => re.test(q))[0];
    approx = `${q} → ${base || 'maj'} şekli`; q = base;
  }
  return { r: root(m[1]), name: m[1] + q, root: m[1], q, bass: m[3] || '', approx };
}
export function shapes(sym) {
  const p = parseSym(sym); if (!p || p.r == null) return [];
  const out = [], seen = new Set();
  const add = (frets, label, barre) => { const k = frets.join(); const mx = Math.max(...frets); if (!seen.has(k) && mx <= 12 && frets.filter(x => x >= 0).length >= 3) { seen.add(k); out.push({ frets, label, barre }); } };
  // every open shape of the same quality, moved up the neck (CAGED-style): open strings become the barre
  for (const [nm, str] of Object.entries(OPEN)) {
    const m = /^([A-G])(.*)$/.exec(nm); if (m[2] !== p.q) continue;
    const base = str.split(',').map(Number), n = (p.r - PC[m[1]] + 12) % 12, f = base.map(x => x < 0 ? -1 : x + n);
    add(f, n ? `${n}. perde barre (${m[1]} şekli)` : (['F', 'Fm', 'Cm', 'Gm', 'Bm', 'B'].includes(nm) ? `${Math.min(...base.filter(x => x > 0))}. perde barre` : 'açık'), n > 0 || ['F', 'Fm', 'Cm', 'Gm', 'Bm', 'B'].includes(nm));
  }
  for (const [tbl, rt, nm] of [[EF, 4, 'E'], [AF, 9, 'A']]) if (tbl[p.q]) { const r = (p.r - rt + 12) % 12, f = tbl[p.q].map(x => x === -9 ? -1 : x + r); add(f, r ? `${r}. perde barre (${nm} şekli)` : 'açık', r > 0); }
  for (const [tbl, rt, nm] of [[EJ, 4, 'E'], [AJ, 9, 'A']]) if (tbl[p.q]) { let r = (p.r - rt + 12) % 12; if (Math.min(...tbl[p.q].filter(x => x !== -9)) + r < 0) r += 12; if (r) add(tbl[p.q].map(x => x === -9 ? -1 : x + r), `${r}. perde (${nm} teli)`, false); }
  if (EF[p.q]) { const r = (p.r - 4 + 12) % 12 + 12; if (r <= 12) add(EF[p.q].map(x => x === -9 ? -1 : x + r), `${r}. perde`, true); }
  // small voicings (inversions) on 3-4 adjacent strings, within 12 frets
  const IV = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], dim: [0, 3, 6], m7b5: [0, 3, 6, 10], 5: [0, 7], 9: [0, 4, 7, 10, 2], maj9: [0, 4, 7, 11, 2], m9: [0, 3, 7, 10, 2], 13: [0, 4, 7, 10, 9], '7b9': [0, 4, 7, 10, 1], '7sus4': [0, 5, 7, 10], dim7: [0, 3, 6, 9] }[p.q];
  if (IV) {
    const pcs = IV.map(i => (p.r + i) % 12), need = new Set(IV.length > 3 ? IV.filter(i => i !== 7).map(i => (p.r + i) % 12) : pcs), extra = [];
    for (const n of [4, 3]) for (let s0 = 0; s0 + n <= 6; s0++) {
      const cand = []; for (let k = 0; k < n; k++) { const st = s0 + k; cand.push([...Array(13).keys()].filter(f => pcs.includes((OPEN_MIDI[st] + f) % 12))); }
      const rec = (k, cur) => { if (k === n) { const fr = cur.filter(f => f > 0); if (fr.length && (Math.max(...fr) - Math.min(...fr) > 3 || (cur.includes(0) && Math.min(...fr) > 3))) return; if (![...need].every(pc => cur.some((f, j) => (OPEN_MIDI[s0 + j] + f) % 12 === pc))) return; const full = Array(6).fill(-1); cur.forEach((f, j) => full[s0 + j] = f); extra.push(full); return; } for (const f of cand[k]) rec(k + 1, [...cur, f]); };
      rec(0, []);
    }
    for (let k = extra.length; k--;) if (p.q in EJ && extra[k].filter(x => x >= 0).length < 4) extra.splice(k, 1);
    extra.sort((a, b) => Math.min(...a.filter(x => x > 0), 99) - Math.min(...b.filter(x => x > 0), 99));
    const used = new Set(); extra.sort((a, b) => b.filter(x => x >= 0).length - a.filter(x => x >= 0).length); const pick = extra.filter(f => { const lo = Math.min(...f.filter(x => x > 0), 99), k = lo + '|' + f.findIndex(x => x >= 0); if (used.has(k) || f.includes(0) && lo < 99 && f.filter(x => x > 0).length < 2) return false; used.add(k); return true; }).sort((a, b) => Math.min(...a.filter(x => x > 0), 99) - Math.min(...b.filter(x => x > 0), 99)).slice(0, 12);
    for (const f of pick) { const lo = Math.min(...f.filter(x => x > 0), 99), cnt = f.filter(x => x >= 0).length; add(f, `${cnt} tel · ${lo === 99 ? 'açık' : lo + '. perde civarı'}`, false); }
  }
  const low = s => Math.min(...s.frets.filter(x => x > 0), 99);
  out.sort((a, b) => low(a) - low(b));
  // the shape a player reaches for first: open chord, then the lowest E/A-form barre; the rest stay ordered along the neck
  const rank = s => s.label === 'açık' ? 0 : /^\d+\. perde (barre( \([EA] şekli\))?|\([EA] teli\))$/.test(s.label) ? 1 : /barre/.test(s.label) ? 2 : 3;
  const best = [...out].sort((a, b) => rank(a) - rank(b) || low(a) - low(b))[0];
  if (best) { out.splice(out.indexOf(best), 1); out.unshift(best); }
  return out;
}
// sound the shape: plucked strings (Karplus-Strong), strummed low → high. capo raises every string.
const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
export function strum(ac, out, frets, capo = 0) {
  const t0 = ac.currentTime + 0.02;
  frets.forEach((x, i) => {
    if (x < 0) return; const f = 440 * Math.pow(2, (OPEN_MIDI[i] + x + capo - 69) / 12), len = Math.floor(ac.sampleRate * 1.8), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0), N = Math.max(2, Math.round(ac.sampleRate / f)), ring = new Float32Array(N).map(() => Math.random() * 2 - 1);
    for (let k = 0, p = 0; k < len; k++, p = (p + 1) % N) { const n = (p + 1) % N; ch[k] = ring[p]; ring[p] = 0.996 * 0.5 * (ring[p] + ring[n]); }
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = buf; g.gain.value = 0.2; src.connect(g).connect(out); src.start(t0 + i * 0.025);
  });
}
// SVG diagram: 6 strings, 5 frets window
// nums: the fret numbers stand under their strings instead of the string names
export function diagram(shape, w = 170, nums = false) {
  const f = shape.frets, played = f.filter(x => x > 0), lo = played.length ? Math.min(...played) : 1, hi = played.length ? Math.max(...played) : 1;
  const base = hi <= 5 ? 1 : lo, X0 = 34, Y0 = 34, dx = (w - X0 - 14) / 5, dy = 30, H = Y0 + dy * 5 + (nums ? 27 : 22);
  let s = `<svg viewBox="0 0 ${w} ${H}" width="${w}" role="img" class="cdg">`;
  for (let i = 0; i < 6; i++) s += `<line x1="${X0 + i * dx}" y1="${Y0}" x2="${X0 + i * dx}" y2="${Y0 + dy * 5}" stroke="#bbb" stroke-width="${i < 2 ? 2.4 : i < 4 ? 1.8 : 1.2}"/>`;
  for (let j = 0; j <= 5; j++) s += `<line x1="${X0}" y1="${Y0 + j * dy}" x2="${X0 + dx * 5}" y2="${Y0 + j * dy}" stroke="${j === 0 && base === 1 ? '#fff' : '#777'}" stroke-width="${j === 0 && base === 1 ? 5 : 1.5}"/>`;
  if (base > 1) s += `<text x="4" y="${Y0 + dy / 2 + 6}" fill="#ffd23f" font-size="17" font-weight="800">${base}</text>`;
  const barreFret = shape.barre ? lo : null;
  if (barreFret) { const idx = f.map((x, i) => x === barreFret ? i : -1).filter(i => i >= 0), a = idx[0], b = idx[idx.length - 1]; if (b > a) s += `<rect x="${X0 + a * dx - 9}" y="${Y0 + (barreFret - base) * dy + dy / 2 - 9}" width="${(b - a) * dx + 18}" height="18" rx="9" fill="#ffd23f"/>`; }
  f.forEach((x, i) => {
    const cx = X0 + i * dx;
    if (x === -1) s += `<text x="${cx}" y="${Y0 - 10}" fill="#ff6b6b" font-size="18" font-weight="800" text-anchor="middle">×</text>`;
    else if (x === 0) s += `<circle cx="${cx}" cy="${Y0 - 14}" r="6" fill="none" stroke="#9ff" stroke-width="2.4"/>`;
    else { const cy = Y0 + (x - base) * dy + dy / 2; s += `<circle cx="${cx}" cy="${cy}" r="11" fill="#ffd23f"/>`; }
  });
  (nums ? f.map(x => x < 0 ? 'x' : x) : ['E', 'A', 'D', 'G', 'B', 'e']).forEach((n, i) => { s += `<text x="${X0 + i * dx}" y="${H - 4}" ${nums ? `fill="#fff" font-size="${n > 9 ? 18 : 22}" font-weight="800" font-family="ui-monospace,Menlo,monospace"` : 'fill="#9aa" font-size="13"'} text-anchor="middle">${n}</text>`; });
  return s + '</svg>';
}
export const tabText = shape => shape.frets.map(x => x < 0 ? 'x' : x).join(' ');
export const tabShort = frets => frets.map(x => x < 0 ? 'x' : x).join(frets.some(x => x > 9) ? '-' : '');
export const fretNotes = (frets, capo = 0) => frets.flatMap((x, i) => x < 0 ? [] : [OPEN_MIDI[i] + x + capo]); // what the shape sounds, low string first
// chosen shapes read from a file: { 'Dmaj7': [-1, 5, 4, 2, 2, 2] }
export const cleanShapes = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, f]) => Array.isArray(f) && f.length === 6 && f.every(x => Number.isInteger(x) && x >= -1 && x <= 24) && f.filter(x => x >= 0).length >= 3));
