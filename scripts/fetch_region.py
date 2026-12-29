"""Download the relief and railways of the regions of a city: python3 scripts/fetch_region.py rio

A region is a wider map (`regions` in cities/<id>/city.json) for what happened beyond the city. Files already in
data/raw/<id>/regions are kept, so an interrupted run can simply be started again.
  Terrain Tiles on AWS (Terrarium encoding): elevation
  OpenStreetMap through Overpass (ODbL): railways, those out of use too, for regions with `rails`, and the rivers named
  in `rivers`
"""
import json, math, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
AGENT = {'User-Agent': 'historical-city-builder/0.1'}


def get(url, data=None, timeout=100):
    return urllib.request.urlopen(urllib.request.Request(url, data, AGENT), timeout=timeout).read()


def fetch(job):
    path, url, query = job
    for attempt in range(6):
        if path.exists():
            return
        try:
            raw = get(SERVERS[attempt % 2], urllib.parse.urlencode({'data': query}).encode()) if query else get(url, timeout=30)
            if query and 'error' in json.loads(raw).get('remark', ''):
                raise RuntimeError('the server gave up')
            path.write_bytes(raw)
        except Exception as error:
            print(path.name, 'retry', attempt + 1, str(error)[:90], flush=True)
            time.sleep(3 + 5 * attempt)
    if not path.exists():
        raise SystemExit(f'could not download {path.name}')


def tile_number(lon, lat, zoom):
    n = 2 ** zoom
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def main(name):
    city, raw = json.loads((ROOT / f'cities/{name}/city.json').read_text()), ROOT / f'data/raw/{name}/regions'
    raw.mkdir(parents=True, exist_ok=True)
    tiles, lines = [], []
    for region in city.get('regions', []):
        b, zoom = region['bounds'], region['zoom']
        x0, y0 = tile_number(b['west'], b['north'], zoom)
        x1, y1 = tile_number(b['east'], b['south'], zoom)
        tiles += [(raw / f'dem-{zoom}-{x}-{y}.png', f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{x}/{y}.png', None)
                  for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
        if region.get('rivers'):
            names = '|'.join(sorted({n for r in region['rivers'] for n in r['of']}))
            box = f"({b['south']},{b['west']},{b['north']},{b['east']})"
            lines.append((raw / f"rivers-{region['id']}.json", None, f'[out:json][timeout:90];way["waterway"~"^(river|stream)$"]["name"~"^({names})$"]{box};out tags geom;'))
        if not region.get('rails'):
            continue
        for i in range(2):
            for j in range(2):
                w, s = b['west'] + (b['east'] - b['west']) * i / 2, b['south'] + (b['north'] - b['south']) * j / 2
                box = f"({s:.3f},{w:.3f},{s + (b['north'] - b['south']) / 2:.3f},{w + (b['east'] - b['west']) / 2:.3f})"
                lines.append((raw / f"rails-{region['id']}-{i}-{j}.json", None, '[out:json][timeout:90];way["railway"~"^(rail|narrow_gauge|disused|abandoned|razed|dismantled|preserved)$"][!"service"]' + box + ';out tags geom;'))
    with ThreadPoolExecutor(8) as many, ThreadPoolExecutor(2) as few:
        list(many.map(fetch, tiles)); list(few.map(fetch, lines))
    print('done', len(tiles), 'tiles', len(lines), 'files of railways and rivers')


main(sys.argv[1])
