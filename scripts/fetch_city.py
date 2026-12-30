"""Download the raw open data of a city: python3 scripts/fetch_city.py rio

Reads the bounds from cities/<id>/city.json and writes to data/raw/<id> (git-ignored). Files already there are kept,
so an interrupted run can simply be started again.
  OpenStreetMap (ODbL): coastline, water, streets, parks, buildings, airfields. From the file named `extract` in the city file, a whole
  region as .osm.gz such as those of download.bbbike.org; without one through Overpass, which is slow for a large city
  With "source": "geosampa", the open data of the city of São Paulo instead of OpenStreetMap: see geosampa.py
  Terrain Tiles on AWS (Terrarium encoding): elevation
"""
import gzip, json, math, re, sys, time, urllib.parse, urllib.request
import xml.etree.ElementTree as xml
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import geosampa

ROOT = Path(__file__).resolve().parent.parent
SERVERS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter']
AGENT = {'User-Agent': 'historical-city-builder/0.1'}


def get(url, data=None, timeout=90):
    return urllib.request.urlopen(urllib.request.Request(url, data, AGENT), timeout=timeout).read()


def overpass(job):
    path, query = job
    if path.exists():
        return
    body = urllib.parse.urlencode({'data': '[out:json][timeout:80];' + query}).encode()
    for attempt in range(14):
        try:
            raw = get(SERVERS[attempt % 3 // 2], body)
            parsed = json.loads(raw)
            if 'error' in parsed.get('remark', ''):
                raise RuntimeError(parsed['remark'])
            path.write_bytes(raw)
            print(path.name, len(parsed['elements']), flush=True)
            return
        except Exception as error:
            print(path.name, 'retry', attempt + 1, str(error)[:90], flush=True)
            time.sleep(min(30, 5 + 6 * attempt))
    raise SystemExit(f'could not download {path.name}')


STREETS = re.compile('^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)(_link)?$')

AIRFIELD = re.compile('^(runway|taxiway|taxilane|apron|terminal|hangar)$')


def sort_of(tags, relation):
    """The file an element belongs in, as the Overpass queries below would choose."""
    if relation:
        return {'water': 'lakes', 'beach': 'green'}.get(tags.get('natural'))
    if 'building' in tags:
        return 'buildings'
    if tags.get('natural') == 'coastline':
        return 'coast'
    if STREETS.match(tags.get('highway', '')):
        return 'streets'
    if tags.get('leisure') in ('park', 'garden') or tags.get('natural') in ('wood', 'beach', 'water', 'bare_rock') or tags.get('landuse') == 'forest':
        return 'green'


def rings(lines):
    """Closed outlines from the pieces of a relation, which come in any order and direction."""
    lines, closed = [list(l) for l in lines if len(l) > 1], []
    while lines:
        ring = lines.pop()
        while ring[0] != ring[-1]:
            k = next((k for k, l in enumerate(lines) if ring[-1] in (l[0], l[-1])), None)
            if k is None:
                break
            l = lines.pop(k)
            ring += l[1:] if l[0] == ring[-1] else l[-2::-1]
        if ring[0] == ring[-1]:
            closed.append(ring)
    return closed


def split(file, raw, b):
    """Reads a region of OpenStreetMap and writes what lies in the bounds, in the form Overpass gives."""
    margin = .05
    points, ways, found = {}, {}, {k: [] for k in ('coast', 'streets', 'green', 'lakes', 'buildings', 'air')}
    near = lambda p, by: b['west'] - by < p[0] < b['east'] + by and b['south'] - by < p[1] < b['north'] + by
    with gzip.open(file) as stream:
        steps = xml.iterparse(stream, events=('start', 'end'))
        root = next(steps)[1]
        for event, e in steps:
            if event == 'start' or e.tag not in ('node', 'way', 'relation'):
                continue
            if e.tag == 'node':
                p = float(e.get('lon')), float(e.get('lat'))
                if near(p, margin):
                    points[e.get('id')] = p
            else:
                tags = {t.get('k'): t.get('v') for t in e.iter('tag')}
                if e.tag == 'way':
                    line = [points[n.get('ref')] for n in e.iter('nd') if n.get('ref') in points]
                    ways[e.get('id')] = line
                    kind = sort_of(tags, False)
                    # A terminal or hangar is a building as well.
                    if AIRFIELD.match(tags.get('aeroway', '')) and any(near(p, .004) for p in line):
                        found['air'].append({'type': 'way', 'id': int(e.get('id')), 'tags': tags, 'geometry': [{'lon': x, 'lat': y} for x, y in line]})
                    if kind and any(near(p, .004) for p in line):
                        found[kind].append({'type': 'way', 'id': int(e.get('id')), 'tags': tags, 'geometry': [{'lon': x, 'lat': y} for x, y in line]})
                elif sort_of(tags, True):
                    parts = [(m.get('role'), ways[m.get('ref')]) for m in e.iter('member') if m.get('type') == 'way' and m.get('ref') in ways]
                    if tags['natural'] == 'beach':
                        # A long beach is drawn in pieces.
                        for ring in rings([line for r, line in parts if r != 'inner']):
                            if any(near(p, .004) for p in ring):
                                found['green'].append({'type': 'relation', 'id': int(e.get('id')), 'tags': tags, 'geometry': [{'lon': x, 'lat': y} for x, y in ring]})
                    elif any(near(p, .004) for _, line in parts for p in line):
                        found['lakes'].append({'type': 'relation', 'id': int(e.get('id')), 'tags': tags, 'members': [{'type': 'way', 'role': r, 'geometry': [{'lon': x, 'lat': y} for x, y in line]} for r, line in parts]})
            root.clear()
    for kind, elements in found.items():
        (raw / f'{kind if kind != "buildings" else "buildings-all"}.json').write_text(json.dumps({'elements': elements}, ensure_ascii=False))
        print(kind, len(elements), flush=True)


def tile(job):
    path, url = job
    if not path.exists():
        path.write_bytes(get(url, timeout=30))


def tile_number(lon, lat, zoom):
    n = 2 ** zoom
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def main(name):
    city = json.loads((ROOT / f'cities/{name}/city.json').read_text())
    b, raw = city['bounds'], ROOT / f'data/raw/{name}'
    raw.mkdir(parents=True, exist_ok=True)
    box = f"({b['south']-.004},{b['west']-.004},{b['north']+.004},{b['east']+.004})"
    jobs = [
        (raw / 'coast.json', f'way["natural"="coastline"]{box};out geom;'),
        (raw / 'streets.json', f'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)(_link)?$"]{box};out tags geom;'),
        (raw / 'green.json', f'(way["leisure"~"park|garden"]{box};way["natural"~"wood|beach|water|bare_rock"]{box};way["landuse"="forest"]{box};);out tags geom;'),
        (raw / 'air.json', f'way["aeroway"~"^(runway|taxiway|taxilane|apron|terminal|hangar)$"]{box};out tags geom;'),
    ]
    # Lakes with islands or long shores are made of several ways, which `out tags` would leave out.
    jobs.insert(0, (raw / 'lakes.json', f'relation["natural"="water"]{box};out geom;'))
    if 'frontier' in city:  # its lots run down to the streams
        jobs.append((raw / 'rivers.json', f'way["waterway"~"^(river|stream)$"]{box};out tags geom;'))
    # The buildings come in so many parts from west to east and from south to north.
    across, up = city.get('fetchTiles', [5, 5])
    for i in range(across):
        for j in range(up):
            w, s = b['west'] + (b['east'] - b['west']) * i / across, b['south'] + (b['north'] - b['south']) * j / up
            e, t = w + (b['east'] - b['west']) / across, s + (b['north'] - b['south']) / up
            jobs.append((raw / f'buildings-{i}-{j}.json', f'way["building"]({s:.5f},{w:.5f},{t:.5f},{e:.5f});out tags geom;'))
    tiles = []
    for zoom, pad in ((13, .01), (10, .45)):
        x0, y0 = tile_number(b['west'] - pad, b['north'] + pad, zoom)
        x1, y1 = tile_number(b['east'] + pad, b['south'] - pad, zoom)
        tiles += [(raw / f'dem-{zoom}-{x}-{y}.png', f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{x}/{y}.png')
                  for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(tile, tiles))
    print('elevation tiles', len(tiles), flush=True)
    if city.get('source') == 'geosampa':
        geosampa.fetch(raw, b)
    elif 'extract' in city:
        file = raw / 'region.osm.gz'
        if not file.exists():
            part = raw / 'region.part'
            part.write_bytes(get(city['extract'], timeout=600))
            part.rename(file)
        split(file, raw, b)
    else:
        with ThreadPoolExecutor(1) as pool:
            list(pool.map(overpass, jobs))
    print('done')


main(sys.argv[1])
