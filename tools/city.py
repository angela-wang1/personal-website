# Builds city.js: simplified footprints and heights of the real buildings around the landmarks.
# Data: Overture Maps buildings (OpenStreetMap contributors and others, ODbL).
# Run: python tools/city.py buildings.json   (a list per city of {n: name, h: metres, f: floors, g: GeoJSON})
import json, math, sys, shapely

ORIGIN = {'uw': (-80.5395, 43.4729), 'to': (-79.3871, 43.6426), 'ny': (-73.9897, 40.7560)}
CAMPUS = ['Mathematics & Computer', 'William G. Davis Computer Research Centre', 'Engineering 3', 'Engineering 5', 'Engineering 6', 'Dana Porter Library',
          'Carl A. Pollock Hall', 'Engineering 2', 'Douglas Wright Engineering Building']
SKIP = {'to': {'CN Tower', 'Rogers Centre', "Ripley's Aquarium of Canada", 'Roy Thomson Hall'}, 'ny': {'The New York Times Building', 'Empire State Building', 'Times Square Ball'}}
data = json.load(open(sys.argv[1]))

def keep(city, n, x, y, h):
    if n in SKIP.get(city, ()): return False
    if city == 'uw': return n in CAMPUS
    if city == 'to': return h > (55 if y < 420 else 150) and -170 < x < 420 and 110 < y < 950
    return h > (60 if y < 60 else 105) and -190 < x < 440 and -60 < y < 330

out = {}
for city, (lon, lat) in ORIGIN.items():
    kx, ky, rows, seen = 111320 * math.cos(math.radians(lat)), 110950, [], []
    for b in sorted(data[city], key=lambda b: not b['n']):  # named buildings first, then the gaps between them
        g = shapely.from_geojson(b['g'])
        if g.geom_type == 'MultiPolygon': g = max(g.geoms, key=lambda p: p.area)
        g = shapely.transform(g, lambda p: (p - [lon, lat]) * [kx, ky])
        n, h = b['n'] or '', b['h'] or (b['f'] or 0) * 3.8
        if n == 'One Times Square': h = 110  # the map only has its base
        c = g.centroid
        if g.area < 250 or not keep(city, n, c.x, c.y, h) or any(shapely.Point(c.x, c.y).distance(s) < (12 if n else 38) for s in seen): continue
        seen.append(shapely.Point(c.x, c.y))
        p = shapely.Polygon(g.exterior).simplify(6 if city == 'uw' else 5).exterior
        if p.is_ccw: p = p.reverse()
        rows.append([n, round(c.x), round(c.y), round(h), [[round(x - c.x), round(y - c.y)] for x, y in list(p.coords)[:-1]]])
    out[city] = sorted(rows, key=lambda r: -r[2])
body = ',\n'.join('  %s: [\n%s\n  ]' % (k, ',\n'.join('    ' + json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in v)) for k, v in out.items())
open('city.js', 'w').write('// The real buildings around each landmark: [name, metres east, metres north, height in metres, footprint].\n// Built by tools/city.py from Overture Maps data, including OpenStreetMap (ODbL).\nexport default {\n' + body + '\n};\n')
print({k: len(v) for k, v in out.items()})
