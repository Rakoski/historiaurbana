"""Build the regional maps of a city: python3 scripts/build_region.py rio   (after fetch_region.py)

Writes to public/cities/<id>, for each of its `regions`:
  region-<region>.bin   n*n int16 height in metres, north to south; 0 or less is sea
  region-<region>.json  the definition, with every railway as a line of [lon, lat, year], every river as one of [lon, lat]
                        and what goes `by_river` along those rivers
"""
import heapq, json, math, sys
from collections import defaultdict
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
METRES = 110_950
STEP = 700  # metres between the points of a railway


def relief(raw, b, zoom, n):
    size = 256 * 2 ** zoom
    lon = np.linspace(b['west'], b['east'], n)
    lat = np.linspace(b['north'], b['south'], n)
    px = (lon + 180) / 360 * size
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * size
    x0, x1, y0, y1 = int(px[0] // 256), int(px[-1] // 256), int(py[0] // 256), int(py[-1] // 256)
    whole = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            r, g, bl = np.moveaxis(np.asarray(Image.open(raw / f'dem-{zoom}-{x}-{y}.png').convert('RGB'), float), 2, 0)
            whole[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = r * 256 + g + bl / 256 - 32768
    u, v = np.clip(px - x0 * 256 - .5, 0, whole.shape[1] - 1.001), np.clip(py - y0 * 256 - .5, 0, whole.shape[0] - 1.001)
    i, j, s, t = u.astype(int), v.astype(int), u % 1, (v % 1)[:, None]
    at = lambda a, c: whole[np.ix_(j + a, i + c)]
    return (at(0, 0) * (1 - s) + at(0, 1) * s) * (1 - t) + (at(1, 0) * (1 - s) + at(1, 1) * s) * t


class Tracks:
    """The railways of OpenStreetMap as a network in which the shortest way can be found."""

    def __init__(self, files, lat):
        self.kx, self.kz = METRES * math.cos(math.radians(lat)), METRES
        self.next, seen, ends = defaultdict(list), set(), []
        for file in files:
            for way in json.loads(file.read_text())['elements']:
                if way['id'] in seen:
                    continue
                seen.add(way['id'])
                line = [(round(p['lon'], 5), round(p['lat'], 5)) for p in way['geometry'] if p]
                for a, b in zip(line, line[1:]):
                    self.join(a, b, 1)
                ends += [line[0], line[-1]]
        # Ways that nearly meet are joined, at a cost, so that a lifted bridge or a yard does not cut a line.
        cells = defaultdict(list)
        for p in set(ends):
            cells[int(p[0] / .02), int(p[1] / .02)].append(p)
        for (i, j), here in cells.items():
            near = [q for a in (-1, 0, 1) for b in (-1, 0, 1) for q in cells.get((i + a, j + b), ())]
            for p in here:
                for q in near:
                    if p < q and self.far(p, q) < 1500:
                        self.join(p, q, 4)
        self.nodes = np.array(list(self.next))

    def mouths(self, reach):
        """Rivers seldom share a point where they meet, and stop at dams: joins the ends of each part to the nearest other."""
        part, parts = {}, 0
        for start in self.next:
            if start in part:
                continue
            todo = [start]
            part[start] = parts
            while todo:
                for q, _ in self.next[todo.pop()]:
                    if q not in part:
                        part[q] = parts
                        todo.append(q)
            parts += 1
        of, x, z = np.array([part[tuple(p)] for p in self.nodes.tolist()]), self.nodes[:, 0] * self.kx, self.nodes[:, 1] * self.kz
        for p in [p for p, near in self.next.items() if len(near) == 1]:
            away = np.hypot(x - p[0] * self.kx, z - p[1] * self.kz) + (of == part[p]) * 1e9
            k = int(np.argmin(away))
            if away[k] < reach:
                self.join(p, tuple(self.nodes[k].tolist()), 1.5)

    def far(self, a, b):
        return math.hypot((a[0] - b[0]) * self.kx, (a[1] - b[1]) * self.kz)

    def join(self, a, b, cost):
        if a != b:
            d = self.far(a, b) * cost
            self.next[a].append((b, d)); self.next[b].append((a, d))

    def snap(self, p):
        k = np.argmin(((self.nodes[:, 0] - p[0]) * self.kx) ** 2 + ((self.nodes[:, 1] - p[1]) * self.kz) ** 2)
        q = tuple(self.nodes[k].tolist())
        return q, self.far(p, q)

    def way(self, a, b):
        done, queue, came = set(), [(0, a, None)], {}
        while queue:
            d, p, before = heapq.heappop(queue)
            if p in done:
                continue
            done.add(p); came[p] = before
            if p == b:
                line = [p]
                while came[line[-1]]:
                    line.append(came[line[-1]])
                return line[::-1]
            for q, more in self.next[p]:
                if q not in done:
                    heapq.heappush(queue, (d + more, q, p))
        return None

    def line(self, name, stops, step=STEP, winding=2.6):
        """Points every `step` metres; the years run evenly between two stops."""
        out = []
        for (x0, y0, t0), (x1, y1, t1) in zip(stops, stops[1:]):
            (a, da), (b, db) = self.snap((x0, y0)), self.snap((x1, y1))
            straight, path = self.far((x0, y0), (x1, y1)), None
            if max(da, db) < 6000:
                path = self.way(a, b)
            ends = np.cumsum([0] + [self.far(p, q) for p, q in zip(path, path[1:])]) if path else None
            if not path or ends[-1] > straight * winding + 4000:
                print(f'  {name}: drawn straight from {x0},{y0} to {x1},{y1}', '(no track)' if not path else f'(track {ends[-1] / 1000:.0f} km for {straight / 1000:.0f})')
                path, ends = [(x0, y0), (x1, y1)], np.array([0, straight])
            at = np.linspace(0, ends[-1], max(2, int(ends[-1] / step) + 1))
            part = np.column_stack([np.interp(at, ends, [p[0] for p in path]), np.interp(at, ends, [p[1] for p in path]), np.interp(at, [0, ends[-1]], [t0, t1])])
            out += part[1 if out else 0:].tolist()
        return [[round(x, 5), round(y, 5), round(t, 3)] for x, y, t in out]


def main(name):
    city = json.loads((ROOT / f'cities/{name}/city.json').read_text())
    raw, public = ROOT / f'data/raw/{name}/regions', ROOT / f'public/cities/{name}'
    for region in city.get('regions', []):
        b, n = region['bounds'], region['n']
        lat = (b['north'] + b['south']) / 2
        relief(raw, b, region['zoom'], n).clip(-3000, 6000).astype('<i2').tofile(public / f"region-{region['id']}.bin")
        if region.get('rails'):
            tracks = Tracks(sorted(raw.glob(f"rails-{region['id']}-*.json")), lat)
            for rail in region['rails']:
                rail['line'] = tracks.line(rail['id'], rail.pop('stops'))
                print(f"  {rail['id']}: {len(rail['line'])} points")
        if region.get('rivers'):
            water = Tracks([raw / f"rivers-{region['id']}.json"], lat)
            water.mouths(20_000)
            # Streams that OpenStreetMap lacks and ways over land, drawn by hand between two known places.
            for link in region.pop('links', []):
                at = [water.snap(link[0])[0], *map(tuple, link[1:-1]), water.snap(link[-1])[0]]
                for p, q in zip(at, at[1:]):
                    water.join(p, q, 1)
            for river in region['rivers']:
                del river['of']
                river['line'] = [p[:2] for p in water.line(river['name'], [[*p, 0] for p in river.pop('stops')], 1500, 9)]
            for way in region.get('seas', []):
                if 'by_river' in way:
                    stops = way.pop('by_river')
                    way['along'] = [p[:2] for p in water.line('convoy', [[*p, 0] for p in stops], 1500, 9)]
                    print(f"  by river: {sum(water.far(p, q) for p, q in zip(way['along'], way['along'][1:])) / 1000:.0f} km")
        region |= {'kx': METRES * math.cos(math.radians(lat)), 'kz': METRES}
        (public / f"region-{region['id']}.json").write_text(json.dumps(region, ensure_ascii=False, separators=(',', ':')))
        print(region['id'], 'done')


main(sys.argv[1])
