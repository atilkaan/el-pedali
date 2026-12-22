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
  Fm: '1,3,3,1,1,1', Cm: '-1,3,5,5,4,3', Gm: '3,5,5,3,3,3', Bm: '-1,2,4,4,3,2', F: '1,3,3,2,1,1', B: '-1,2,4,4,4,2',
};
// movable forms: offsets relative to the root fret r (E-form: root on low E, A-form: root on A string)
const EF = { '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, 2, 1, 1, 0, 0], sus4: [0, 2, 2, 2, 0, 0], 6: [0, 2, 2, 1, 2, 0], m6: [0, 2, 2, 0, 2, 0], 5: [0, 2, 2, -9, -9, -9] };
const AF = { '': [-9, 0, 2, 2, 2, 0], m: [-9, 0, 2, 2, 1, 0], 7: [-9, 0, 2, 0, 2, 0], m7: [-9, 0, 2, 0, 1, 0], maj7: [-9, 0, 2, 1, 2, 0], sus4: [-9, 0, 2, 2, 3, 0], sus2: [-9, 0, 2, 2, 0, 0], 6: [-9, 0, 2, 2, 2, 2], m6: [-9, 0, 2, 2, 1, 2], dim: [-9, 0, 1, 2, 1, -9], m7b5: [-9, 0, 1, 0, 1, -9], 9: [-9, 0, -1, 0, 0, 0], 5: [-9, 0, 2, 2, -9, -9] };
const NAMES = { '': 'maj', m: 'm', 7: '7', m7: 'm7', maj7: 'maj7', sus4: 'sus4', sus2: 'sus2', 6: '6', m6: 'm6', 5: '5', dim: 'dim', m7b5: 'm7b5', 9: '9' };

// "Em7/B", "Cadd9", "F#m" → normalised quality + root + what was approximated
export function parseSym(sym) {
  const m = /^([A-G][#b♯♭]?)(.*?)(?:\/([A-G][#b♯♭]?))?$/.exec(sym || ''); if (!m) return null;
  let q = m[2].replace(/^(min|-)/, 'm').replace(/^M(?=7|9)/, 'maj').replace(/^maj(?!7|9)/, '').replace('Δ', 'maj7'), approx = '';
  const known = k => k in EF || k in AF || OPEN[m[1] + k] != null;
  if (q === 'sus') q = 'sus4';
  if (!known(q)) { // fall back to a simpler quality
    const base = [['m7b5', /^m7b5|ø/], ['dim', /^dim|°/], ['maj7', /^maj/], ['m7', /^m(7|9|11|13)/], ['m6', /^m6/], ['m', /^m/], ['sus4', /^sus4/], ['sus2', /^sus2/], ['7', /^(7|9|11|13)/], ['', /.*/]].find(([, re]) => re.test(q))[0];
    approx = `${q} → ${base || 'maj'} şekli`; q = base;
  }
  return { r: root(m[1]), name: m[1] + q, root: m[1], q, bass: m[3] || '', approx };
}
export function shapes(sym) {
  const p = parseSym(sym); if (!p || p.r == null) return [];
  const out = [], seen = new Set(), add = (frets, label, barre) => { const k = frets.join(); if (!seen.has(k) && Math.max(...frets) <= 15) { seen.add(k); out.push({ frets, label, barre }); } };
  const op = OPEN[p.root + p.q]; if (op) { const bar = ['F', 'Fm', 'Cm', 'Gm', 'Bm', 'B'].includes(p.root + p.q), lo = Math.min(...op.split(',').map(Number).filter(x => x > 0)); add(op.split(',').map(Number), bar ? `${lo}. perde barre` : 'açık', bar); }
  if (EF[p.q]) { const r = (p.r - 4 + 12) % 12; const f = EF[p.q].map(x => x === -9 ? -1 : x + r); add(f, r ? `${r}. perde barre (E şekli)` : 'açık', r > 0); if (r === 0) add(f, 'açık', false); }
  if (AF[p.q]) { const r = (p.r - 9 + 12) % 12; const f = AF[p.q].map(x => x === -9 ? -1 : x + r); if (f.every(x => x >= -1)) add(f, r ? `${r}. perde barre (A şekli)` : 'açık', r > 0); }
  if (EF[p.q]) { const r = (p.r - 4 + 12) % 12 + 12; if (r <= 14) { const f = EF[p.q].map(x => x === -9 ? -1 : x + r); add(f, `${r}. perde (yüksek)`, true); } }
  for (let i = out.length - 1; i >= 0; i--) if (out.length > 1 && Math.min(...out[i].frets.filter(x => x > 0), 99) > 10) out.splice(i, 1);
  out.sort((a, b) => Math.min(...a.frets.filter(x => x > 0), 99) - Math.min(...b.frets.filter(x => x > 0), 99));
  return out;
}
// SVG diagram: 6 strings, 5 frets window
export function diagram(shape, w = 170) {
  const f = shape.frets, played = f.filter(x => x > 0), lo = played.length ? Math.min(...played) : 1, hi = played.length ? Math.max(...played) : 1;
  const base = hi <= 5 ? 1 : lo, X0 = 34, Y0 = 34, dx = (w - X0 - 14) / 5, dy = 30, H = Y0 + dy * 5 + 22;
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
  ['E', 'A', 'D', 'G', 'B', 'e'].forEach((n, i) => { s += `<text x="${X0 + i * dx}" y="${H - 4}" fill="#9aa" font-size="13" text-anchor="middle">${n}</text>`; });
  return s + '</svg>';
}
export const tabText = shape => shape.frets.map(x => x < 0 ? 'x' : x).join(' ');
