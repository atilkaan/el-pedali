// "Caz" on the stage screen: every chord of the song in its richer form. The colour follows what the chord does in the key:
// home chords rest (maj9, m9), chords that lead somewhere get tension (13, 7b9). Root, bass and place stay the same, so the melody still fits.
import { splitChord, isMinor, pcOf } from './chart.js';

const MAJ = { 0: 'maj9', 1: 'maj9', 2: '13', 3: 'maj9', 4: '7b9', 5: 'maj9', 6: '7b9', 7: '13', 8: 'maj9', 9: '7b9', 10: '13', 11: '7b9' };      // a major chord on each step of a major key
const MIN = { 0: '7b9', 1: 'maj9', 2: '7b9', 3: 'maj9', 4: '7b9', 5: '13', 6: '7b9', 7: '7b9', 8: 'maj9', 9: '7b9', 10: '13', 11: '7b9' };       // … of a minor key
const DOM = { major: { 0: '9', 5: '9', 4: '7b9', 9: '7b9', 11: '7b9', 6: '7b9' }, minor: { 0: '7b9', 2: '7b9', 7: '7b9', 4: '7b9', 9: '7b9', 11: '7b9' } };  // a seventh chord; the rest: 13
const LOW = { major: { 4: 'm11', 5: 'm6', 11: 'm7b5' }, minor: { 7: 'm11' } };                                                                          // a minor chord; the rest: m9
const FIFTH = { major: [2, 4, 9], minor: [0, 5, 7] };                                                                                                  // power chords that stand for a minor chord

export function jazzChord(sym, key) {
  const c = splitChord(sym); if (!c) return sym; const mode = isMinor(key) ? 'minor' : 'major', d = ((pcOf(c.root) - (pcOf(splitChord(key)?.root || 'C') ?? 0)) % 12 + 12) % 12, r = c.rest.replace(/^(min|-)/, 'm').replace(/^M/, 'maj').replace(/[()]/g, '');
  const low = LOW[mode][d] || 'm9'; let q = c.rest;
  if (r === '' || r === 'maj' || r === 'add9') q = (mode === 'minor' ? MIN : MAJ)[d];
  else if (r === 'maj7') q = 'maj9'; else if (r === '7') q = DOM[mode][d] || '13';
  else if (r === 'm' || r === 'm7' || r === 'madd9') q = low;
  else if (r === '5') q = FIFTH[mode].includes(d) ? low : (mode === 'minor' ? MIN : MAJ)[d];
  else if (/^sus/.test(r)) q = r === 'sus2' && d !== 7 ? 'maj9' : '7sus4';
  else if (/^(dim|°)$/.test(r)) q = d === 2 || d === 11 ? 'm7b5' : 'dim7';
  return c.root + q + (c.bass ? '/' + c.bass : '');
}
