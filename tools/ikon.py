#!/usr/bin/env python3
# Builds web/studio/vendor/icons/icons.woff2: one outline icon family as a font (Lucide, ISC licence; 24 px grid, 1.5 px stroke, round caps).
# An icon is a character of the private area (U+E001…), so it takes the colour and the size of the text beside it: 24 px at the 16 px body text, its middle on the middle of the capitals.
# A new icon: add it at the END of ICONS, then   python3 tools/ikon.py <folder of npm lucide-static>   (needs fonttools, brotli, shapely, svgpathtools)
import sys
ICONS = '''play square circle-dot pause x check list-music clipboard-paste globe plus undo-2 chevron-up chevron-down music piano hand pointer smile arrow-up-down chevron-left chevrons-up
arrow-up-right grip-vertical star star! guitar download upload arrow-up arrow-down mic-vocal music-2 triangle-alert skip-back skip-forward sliders-horizontal trash-2 music-4 file-music maximize search settings
folder sparkles save hourglass camera rectangle-vertical rectangle-horizontal timer pencil music-3 triangle palette circle-question-mark arrow-down-to-line headphones corner-up-left sliders-vertical delete separator-vertical rotate-ccw
pin volume-x refresh-cw volume-2 hand-fist grid-2x2 circle switch-camera repeat clapperboard book-open minus chevron-right audio-waveform ellipsis video video-off panel-bottom-open drum minimize layers'''.split()
def main():
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    from shapely.geometry import LineString, Polygon
    from shapely.ops import unary_union
    from svgpathtools import parse_path
    import xml.etree.ElementTree as ET; nodes = lambda k: [(e.tag.split('}')[1], e.attrib) for e in ET.parse(f'{sys.argv[1]}/icons/{k}.svg').getroot()]; U = 1600; S = 100  # 24 units of the grid = 1.5 em
    def lines(tag, a):
        f = lambda k, d=0: float(a.get(k, d))
        if tag == 'circle' or tag == 'ellipse':
            rx, ry = (f('r'), f('r')) if tag == 'circle' else (f('rx'), f('ry')); d = f"M{f('cx')-rx} {f('cy')}a{rx} {ry} 0 1 0 {2*rx} 0a{rx} {ry} 0 1 0 {-2*rx} 0"
        elif tag == 'line': d = f"M{f('x1')} {f('y1')}L{f('x2')} {f('y2')}"
        elif tag in ('polyline', 'polygon'): d = 'M' + a['points'] + ('z' if tag == 'polygon' else '')
        elif tag == 'rect':
            x, y, w, h = f('x'), f('y'), f('width'), f('height'); r = f('rx', a.get('ry', 0))
            d = f"M{x+r} {y}h{w-2*r}" + (f"a{r} {r} 0 0 1 {r} {r}" if r else '') + f"v{h-2*r}" + (f"a{r} {r} 0 0 1 {-r} {r}" if r else '') + f"h{2*r-w}" + (f"a{r} {r} 0 0 1 {-r} {-r}" if r else '') + f"v{2*r-h}" + (f"a{r} {r} 0 0 1 {r} {-r}" if r else '') + 'z'
        else: d = a['d']
        for sub in parse_path(d).continuous_subpaths():
            pts = []
            for s in sub:
                n = 1 if type(s).__name__ == 'Line' else max(4, min(24, int(s.length() * 2)))
                pts += [s.point(i / n) for i in range(n)]
            yield [(p.real, p.imag) for p in pts + [sub[-1].end]]
    names = ['.notdef']; glyphs = {'.notdef': TTGlyphPen(None).glyph()}; cmap = {}
    for i, k in enumerate(ICONS):
        parts = []
        for tag, a in nodes(k.rstrip('!')):
            for p in lines(tag, a):
                if k.endswith('!'): parts.append(Polygon(p))
                parts.append(LineString(p if len(set(p)) > 1 else [p[0], (p[0][0] + .01, p[0][1])]).buffer(.75, quad_segs=6, join_style='round'))
        g = unary_union(parts).simplify(.015); pen = TTGlyphPen(None)
        for poly in getattr(g, 'geoms', [g]):
            for ring, cw in [(poly.exterior, True)] + [(r, False) for r in poly.interiors]:
                c = list(ring.coords)[:-1]; c = [(round(x * S), round((12 - y) * S + .349 * U)) for x, y in c]
                area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(c, c[1:] + c[:1]))
                if (area < 0) != cw: c.reverse()
                pen.moveTo(c[0]); [pen.lineTo(q) for q in c[1:]]; pen.closePath()
        names.append(k); glyphs[k] = pen.glyph(); cmap[0xE001 + i] = k
    fb = FontBuilder(U, isTTF=True); fb.setupGlyphOrder(names); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    gt = fb.font['glyf']; fb.setupHorizontalMetrics({n: (24 * S if n != '.notdef' else 0, getattr(gt[n], 'xMin', 0) or 0) for n in names})
    fb.setupHorizontalHeader(ascent=int(1.025 * U), descent=-int(.275 * U)); fb.setupNameTable({'familyName': 'El Pedali Ikon', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=int(1.025 * U), sTypoDescender=-int(.275 * U), usWinAscent=int(1.2 * U), usWinDescent=int(.5 * U)); fb.setupPost()
    fb.font.flavor = 'woff2'; fb.save(sys.argv[2] if len(sys.argv) > 2 else 'web/studio/vendor/icons/icons.woff2'); print(len(ICONS), 'ikon')
if __name__ == '__main__': main()
