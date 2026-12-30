"""Turn raw data and a city definition into the files the viewer loads: python3 scripts/build_city.py rio

Needs numpy and Pillow, and scripts/fetch_city.py first. Coordinates are metres from the middle of the bounds, x east, z south.
Writes to public/cities/<id>:
  city.json     the definition, plus grid sizes and counts
  ground.bin    for n points by m rows: int16 height (decimetres), uint8 land today, uint8 fill number (0 none), uint8 fill coverage
                (for a fill that is `dug`, the share that was land before its year)
  far.bin       M*M int16 height (metres) of the surrounding country
  surface.png   R year a street appears, G year a place is settled, B today's cover (see COVER) and the fields. Years as in code().
                A pond above the level of the rivers has in G the year it was made
  houses.bin    per house 10 int16: x z (half metres), direction (1/10000 rad), length width height (decimetres),
                first and last year (0 always / 32767 never), kind (0 invented, 1 mapped with height, 2 mapped, 3 favela), roof tint
  trees.bin     per tree 5 int16: x z (half metres), height (decimetres), first and last year
"""
import heapq, json, math, re, sys, time, zlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
FAR = 192
WIDEST, POINTS = 8192, 1536  # pixels of the surface and points of the ground from west to east, for a wide map
PIXEL = 3.1                   # but no surface pixel is smaller than this, in metres
METRES = 111195
NEVER = 32767
COVER = {'none': 0, 'pond': 20, 'park': 80, 'beach': 160, 'rock': 240}
# On open ground (from 30) and where there is a park today (from 81), blue also says what a farm had there: five for each of
# the ten FARMED years in which farms begin, first its yard and tracks, then four crops. src/land.ts reads them.
FARMED, CROPS = range(1570, 1841, 30), 4
FELLED = 130  # to 139: how surely the wood was cut down there, where one was `replanted`
GROUNDS = 140  # and on: the `grounds` of the city file, in their order
# Landmarks with a model of their own, which mapped buildings make way for, and those whose site was built on once they had gone.
MODERN = {'tower', 'oval', 'wave', 'station', 'arena', 'museum', 'oca', 'saucer'}
SOLID = {'church', 'palace', 'cone', 'stadium', 'calatrava', 'fort', 'terminal', 'slabs', 'blocks'} | MODERN
LOST = {'church', 'palace', 'cone', 'stadium', 'fort', 'slabs'} | MODERN
# Those that no house may stand in while they last.
MARKED = SOLID | {'spire', 'depot', 'plant', 'runway', 'sambadrome', 'stands', 'village', 'camp', 'pier', 'fountain', 'monument', 'obelisk', 'viaduct', 'aqueduct'}


def seeded(*key):
    """Random numbers for one thing alone. Nothing draws from a common row, so a change in one place shuffles no house or
    tree elsewhere."""
    return np.random.default_rng(zlib.crc32(repr([k if isinstance(k, str) else round(float(k) * 2) for k in key]).encode()))


def dice(x, z, name):
    """A number from 0 to 1 for each place, always the same there."""
    a = np.uint64(zlib.crc32(name.encode()))
    for v in (x, z):
        a = (a ^ np.round(np.asarray(v) * 2).astype('i8').astype('u8')) * np.uint64(0x9E3779B97F4A7C15)
        a = (a ^ (a >> np.uint64(30))) * np.uint64(0xBF58476D1CE4E5B9)
        a = a ^ (a >> np.uint64(27))
    return (a >> np.uint64(11)) / 2. ** 53


def rotated_box(points):
    """Smallest rectangle around a footprint: centre, direction, length, width."""
    best = None
    edges = np.diff(np.vstack([points, points[:1]]), axis=0)
    for a in np.unique(np.round(np.arctan2(edges[:, 1], edges[:, 0]) % (math.pi / 2), 2)):
        c, s = math.cos(a), math.sin(a)
        u, v = points @ [c, s], points @ [-s, c]
        l, w = np.ptp(u), np.ptp(v)
        if best is None or l * w < best[0]:
            mu, mv = (u.min() + u.max()) / 2, (v.min() + v.max()) / 2
            best = (l * w, mu * c - mv * s, mu * s + mv * c, a, l, w)
    _, x, z, a, l, w = best
    return (x, z, a, l, w) if l >= w else (x, z, a + math.pi / 2, w, l)


def polygon_area(p):
    return abs(np.dot(p[:, 0], np.roll(p[:, 1], 1)) - np.dot(p[:, 1], np.roll(p[:, 0], 1))) / 2


class Builder:
    def __init__(self, name):
        self.city = json.loads((ROOT / f'cities/{name}/city.json').read_text())
        self.raw, self.out = ROOT / f'data/raw/{name}', ROOT / f'public/cities/{name}'
        self.out.mkdir(parents=True, exist_ok=True)
        self.files = {}
        b = self.city['bounds']
        self.lon0, self.lat0 = (b['west'] + b['east']) / 2, (b['south'] + b['north']) / 2
        self.kx = METRES * math.cos(math.radians(self.lat0))
        self.x1, self.z1 = (b['east'] - self.lon0) * self.kx, (b['north'] - self.lat0) * METRES
        # Sizes are (across, down). The surface can be cut into squares of 16 pixels.
        wide = round(min(WIDEST, WIDEST * self.x1 / self.z1, 2 * self.x1 / PIXEL) / 16) * 16
        self.surf = wide, round(wide * self.z1 / self.x1 / 16) * 16
        self.n = self.city.get('points') or min(POINTS, wide * 3 // 16)
        self.high = self.city.get('high', 1)
        self.cell = 2 * self.x1 / wide  # metres to a pixel of the surface
        # A land of forest that a company cut into lots and sold: see lots().
        self.frontier = self.city.get('frontier')
        self.m = round(self.n * self.z1 / self.x1)

    # ---- places
    def flat(self, lonlat):
        p = np.asarray(lonlat, float).reshape(-1, 2)
        return np.column_stack([(p[:, 0] - self.lon0) * self.kx, (self.lat0 - p[:, 1]) * METRES])

    def geometry(self, e):
        return self.flat([(g['lon'], g['lat']) for g in e['geometry']])

    def load(self, file):
        if file not in self.files:
            self.files[file] = json.loads((self.raw / file).read_text())['elements']
        return self.files[file]

    def pixels(self, p, size):
        """Metres to pixel coordinates of a square raster over the bounds."""
        return [((x / self.x1 + 1) / 2 * size[0], (z / self.z1 + 1) / 2 * size[1]) for x, z in p]

    def look(self, raster, x, z):
        m, n = raster.shape
        i = np.clip(((np.asarray(x) / self.x1 + 1) / 2 * n).astype(int), 0, n - 1)
        j = np.clip(((np.asarray(z) / self.z1 + 1) / 2 * m).astype(int), 0, m - 1)
        return raster[j, i]

    def code(self, year):
        a, b = self.city['span']
        return int(np.clip(round(1 + (year - a) / (b - a) * 253), 0, 254))

    def area(self, f, size, fill=1):
        """The place of a fill as a picture: a `polygon`, a `line` of some `width` in metres such as an old river bed,
        or for a canal `dug` later the mapped `water` of that name, if need be only the part `within` a polygon."""
        im = Image.new('L', size, 0)
        draw = ImageDraw.Draw(im)
        if 'polygon' in f:
            draw.polygon(self.pixels(self.flat(f['polygon']), size), fill=fill)
        if 'waterways' in f:  # every mapped stream
            for p in self.streams():
                q = self.pixels(p, size)
                draw.line(q, fill=fill, width=max(1, round(f['width'] / (2 * self.x1) * size[0])))
        if 'line' in f:
            p, wide = self.divide(self.flat(f['line']), 12), f['width'] / (2 * self.x1) * size[0]
            for _ in range(3):  # Bends, not corners.
                p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
            q = self.pixels(p, size)
            draw.line(q, fill=fill, width=max(1, round(wide)))
            for x, y in q:
                draw.ellipse((x - wide / 2, y - wide / 2, x + wide / 2, y + wide / 2), fill=fill)
        if 'water' in f:
            pieces = self.lakes(f['water'])
            for k, ring in enumerate(pieces):
                draw.polygon(self.pixels(ring, size), fill=fill)
                # The survey leaves the water out under every bridge, so pieces that nearly meet are joined.
                around = np.hypot(*np.diff(ring, axis=0).T).sum()
                for other in pieces[:k]:
                    if np.hypot(*(ring.mean(0) - other.mean(0))) < 3000:
                        gap = np.hypot(ring[:, None, 0] - other[None, :, 0], ring[:, None, 1] - other[None, :, 1])
                        a, b = np.unravel_index(gap.argmin(), gap.shape)
                        if gap[a, b] < 90:
                            wide = min(24, 2.4 * polygon_area(ring) / around) / (2 * self.x1) * size[0]
                            near = ring[gap[:, b] < gap[a, b] + 25].mean(0), other[gap[a] < gap[a, b] + 25].mean(0)
                            draw.line(self.pixels(near, size), fill=fill, width=max(1, round(wide)))
            if 'within' in f:
                keep = Image.new('L', size, 0)
                ImageDraw.Draw(keep).polygon(self.pixels(self.flat(f['within']), size), fill=1)
                im = Image.fromarray(np.asarray(im) * np.asarray(keep))
        return im

    def lakes(self, name):
        if self.frontier:  # by number too, and also those of the map of greens
            return [self.geometry(e) for e in self.load('green.json') if name in (str(e['id']), e['tags'].get('name')) and e['tags'].get('natural') == 'water' and len(e['geometry']) > 3]
        return [ring for e in self.load('lakes.json') if (e['tags'].get('name') or '').startswith(name) for ring in self.rings(e, 'outer') if len(ring) > 3]

    # ---- ground
    def tiles(self, zoom, lon, lat):
        n = 2 ** zoom
        px = (lon + 180) / 360 * n * 256
        py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 256
        px, py = px - .5, py - .5
        cache = {}

        def at(i, j):
            out = np.empty(i.shape)
            tx, ty = i // 256, j // 256
            for key in set(zip(tx.ravel().tolist(), ty.ravel().tolist())):
                if key not in cache:
                    d = np.asarray(Image.open(self.raw / f'dem-{zoom}-{key[0]}-{key[1]}.png').convert('RGB'), float)
                    cache[key] = d[..., 0] * 256 + d[..., 1] + d[..., 2] / 256 - 32768
                m = (tx == key[0]) & (ty == key[1])
                out[m] = cache[key][j[m] % 256, i[m] % 256]
            return out
        i, j = np.floor(px).astype(int), np.floor(py).astype(int)
        u, v = px - i, py - j
        return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v

    def ground(self):
        c, big, grid = self.city, (self.n * 4, self.m * 4), (self.m, self.n)
        t, v = np.linspace(-1, 1, self.n), np.linspace(-1, 1, self.m)
        lon, lat = np.meshgrid(self.lon0 + t * self.x1 / self.kx, self.lat0 - v * self.z1 / METRES)
        height = self.tiles(13, lon, lat)
        # Radar heights sit on roofs and trees. On low ground take the lowest nearby value and smooth it.
        low = self.blur(self.lowest(height, 5), 3)
        keep = np.clip((height - 22) / 25, 0, 1)
        height = height * keep + np.minimum(low, height) * (1 - keep)
        height = self.levelled(height) if 'datum' in c else self.surveyed(height)
        # The radar rounds sharp summits off and may shift them. A known one is set right, with steep sides.
        for k in c.get('peaks', []):
            x, z = self.flat(k['at'])[0]
            away = np.hypot(t * self.x1 - x, (v * self.z1)[:, None] - z)
            height = np.maximum(height, k['height'] - np.maximum(0, away - k['top']) * k['fall'])
        # Land: the coastline as a wall, the sea poured in from known points.
        mask = Image.new('L', big, 255)
        draw = ImageDraw.Draw(mask)
        for e in self.load('coast.json'):
            draw.line(self.pixels(self.geometry(e), big), fill=100, width=3)
        for p in c['sea']:
            q = tuple(int(v) for v in self.pixels(self.flat(p), big)[0])
            if mask.getpixel(q) == 255:
                ImageDraw.floodfill(mask, q, 0)
        land = np.asarray(mask).copy()
        share = (land == 0).mean()
        print(f'sea covers {share:.0%} of the area')
        assert not c['sea'] or .05 < share < .9, 'the sea leaked over the land or was not found'
        land[land > 0] = 255
        mask = Image.fromarray(land)
        draw = ImageDraw.Draw(mask)
        shores = [self.geometry(e) for e in self.load('green.json') if e['tags'].get('natural') == 'water' and 'geometry' in e and not self.frontier]
        # Inland, only the canals named among the fills lie at the level of the water; ponds are higher up.
        inland = 'datum' in c
        lakes = [] if inland else [ring for e in self.load('lakes.json') for ring in self.rings(e, 'outer')]
        islands = [] if inland else [ring for e in self.load('lakes.json') for ring in self.rings(e, 'inner')]
        for p in shores + lakes:
            if len(p) > 3 and polygon_area(p) > 40000:
                draw.polygon(self.pixels(p, big), fill=0)
        for p in islands:
            if len(p) > 3:
                draw.polygon(self.pixels(p, big), fill=255)
        # Where a canal follows the old river there was always water.
        dug = [np.asarray(self.area(f, big)) > 0 for f in c['fills'] if f.get('dug')]
        old = [np.asarray(self.area(f, big)) > 0 for f in c['fills'] if not f.get('dug')] if dug else []
        dug, old = np.any(dug, axis=0) if dug else False, np.any(old, axis=0) if old else False
        if np.any(dug):
            mask = Image.fromarray(np.where(dug, 0, np.asarray(mask)).astype('u1'))
        self.water = np.asarray(mask) == 0
        smooth = lambda im: np.asarray(im.filter(ImageFilter.GaussianBlur(3)).resize((self.n, self.m), Image.BOX), float) / 255
        land = smooth(mask)
        number, cover, most = np.zeros(grid, 'u1'), np.zeros(grid), np.zeros(grid)
        for k, f in enumerate(c['fills'], 1):
            im = self.area(f, big, 255)
            if np.any(dug):
                im = Image.fromarray(np.where(old if f.get('dug') else dug, 0, np.asarray(im)).astype('u1'))
            # Islands that stood there before the landfill joined them.
            for lon, lat, r in f.get('islands', []):
                x, z = self.flat([lon, lat])[0]
                ImageDraw.Draw(im).ellipse([p for x_, z_ in ((x - r, z - r), (x + r, z + r)) for p in self.pixels([(x_, z_)], big)[0]], fill=0)
            s = smooth(im)
            number[s > np.where(most > .5, most + .04, most)] = k  # where two overlap, the earlier in the list
            most, cover = np.maximum(most, s), np.minimum(cover + s, 1)
        height = np.maximum(height, 1.5)
        # An airfield is level. The radar saw its buildings and trees.
        level = np.asarray(Image.fromarray((self.airfield(60) < NEVER).astype('u1') * 255).resize((self.n, self.m), Image.BOX), float) / 255
        for lon, lat, r, *_ in c.get('bare', []):
            x, z = self.flat([lon, lat])[0]
            level = np.maximum(level, np.clip(1.5 - np.hypot(t * self.x1 - x, (v * self.z1)[:, None] - z) / r, 0, 1))
        if level.any():
            level, dry = np.clip(self.blur(level, 3) * 1.6, 0, 1), (land > .5).astype(float)
            plain = self.lowest(np.where(dry > 0, height, 999), 7)
            plain = np.where(plain < 999, plain, 0)
            height = height * (1 - level) + self.blur(plain * dry, 9) / np.maximum(self.blur(dry, 9), 1e-3) * level
            height = np.maximum(height, 1.5)
        # A pitch is level too; the slopes round it stay.
        for lon, lat, r in c.get('level', []):
            x, z = self.flat([lon, lat])[0]
            away = np.hypot(t * self.x1 - x, (v * self.z1)[:, None] - z)
            level = np.clip((r - away) / (r * .22), 0, 1)
            height = height * (1 - level) + np.percentile(height[away < r * .7], 25) * level
        self.height, self.land, self.number, self.cover = height, land, number, cover
        with open(self.out / 'ground.bin', 'wb') as f:
            f.write((self.height * 10).clip(-32000, 32000).astype('<i2').tobytes())
            f.write((land * 255).astype('u1').tobytes() + number.tobytes() + (cover * 255).astype('u1').tobytes())
        reach = 46000
        t = np.linspace(-reach, reach, FAR)
        x, z = np.meshgrid(t, t)
        far = self.tiles(10, self.lon0 + x / self.kx, self.lat0 - z / METRES)
        if inland:
            far = np.maximum(far - np.mean([d[2] for d in c['datum']]), 5)  # no sea in sight
        far.clip(-100, 3000).astype('<i2').tofile(self.out / 'far.bin')
        c['grid'] = {'n': self.n, 'm': self.m, 'far': FAR, 'reach': reach, 'x1': self.x1, 'z1': self.z1, 'lon0': self.lon0, 'lat0': self.lat0, 'kx': self.kx, 'kz': METRES}

    def rings(self, relation, role):
        """The closed outlines of a relation, joined from the ways that make them up."""
        parts = [[(g['lon'], g['lat']) for g in m['geometry']] for m in relation.get('members', []) if m.get('role') == role and m.get('geometry')]
        while parts:
            line = parts.pop()
            while line[0] != line[-1]:
                k = next((k for k, p in enumerate(parts) if line[-1] in (p[0], p[-1])), None)
                if k is None:
                    break
                p = parts.pop(k)
                line += p[1:] if p[0] == line[-1] else p[-2::-1]
            yield self.flat(line)

    def levelled(self, height):
        """For an inland city: surveyed spot heights in place of the radar, less the level of its rivers (`datum`:
        [lon, lat, metres above the sea]), so that their water lies at 0 like the sea of a coastal one."""
        total, weight = np.zeros((self.m, self.n)), np.zeros((self.m, self.n))
        if not (self.raw / 'spots.json').exists():  # only the radar: without its roofs and trees
            height = self.blur(self.lowest(height, 2), 3)
        for s in self.load('spots.json') if (self.raw / 'spots.json').exists() else []:
            x, z = self.flat(s['at'])[0]
            if self.inside(x, z):
                i, j = round((x / self.x1 + 1) / 2 * (self.n - 1)), round((z / self.z1 + 1) / 2 * (self.m - 1))
                total[j, i] += s['height']
                weight[j, i] += 1
        # First from a wide neighbourhood, then sharper where there are enough points.
        edge = 64
        total, weight = np.pad(total, edge), np.pad(weight, edge)
        for r in (30, 15, 8, 4):
            t, w = (self.blur(a, r)[edge:-edge, edge:-edge] for a in (total, weight))
            trust = np.clip(w * 2 * math.pi * r * r / 1.5, 0, 1)
            trust = trust * trust * (3 - 2 * trust)
            height = height * (1 - trust) + t / np.maximum(w, 1e-12) * trust
        x, z = np.meshgrid(np.linspace(-self.x1, self.x1, self.n), np.linspace(-self.z1, self.z1, self.m))
        near, level = 0, 0
        for lon, lat, up in self.city['datum']:
            a, b = self.flat([lon, lat])[0]
            w = np.exp(-((x - a) ** 2 + (z - b) ** 2) / (2 * 2200 ** 2)) + 1e-9
            near, level = near + w, level + w * up
        height = height - level / near
        # The water of a pond is level.
        for name in self.city.get('ponds', {}):
            for ring in self.lakes(name):
                im = Image.new('L', (self.n, self.m), 0)
                ImageDraw.Draw(im).polygon(self.pixels(ring, (self.n, self.m)), fill=1)
                inside = np.asarray(im) > 0
                if inside.any():
                    height[inside] = np.percentile(height[inside], 15)
        return height

    def surveyed(self, height):
        """Where mapped buildings carry the surveyed height of their ground (`ele`), that replaces the radar heights."""
        total, weight = np.zeros((self.m, self.n)), np.zeros((self.m, self.n))
        for file in self.raw.glob('buildings-*.json'):
            for e in self.load(file.name):
                m = re.match(r'\s*([0-9.]+)', e['tags'].get('ele', ''))
                if m and 'geometry' in e:
                    x, z = self.geometry(e).mean(0)
                    if self.inside(x, z) and float(m[1]) < 700:
                        i, j = round((x / self.x1 + 1) / 2 * (self.n - 1)), round((z / self.z1 + 1) / 2 * (self.m - 1))
                        total[j, i] += float(m[1])
                        weight[j, i] += 1
        # First from a wide neighbourhood, then sharper where there are enough points.
        # On the mountains a few points around a summit would flatten it.
        plain = np.clip((140 - height) / 60, 0, 1)
        for r, enough in ((6, .012), (3, .03), (2, .06)):
            t, w = self.blur(total, r), self.blur(weight, r)
            trust = np.clip(w / enough, 0, 1)
            trust = trust * trust * (3 - 2 * trust) * plain
            height = height * (1 - trust) + t / np.maximum(w, 1e-9) * trust
        return height

    @staticmethod
    def lowest(a, r):
        for axis in (0, 1):
            a = np.min([np.roll(a, s, axis) for s in range(-r, r + 1)], axis=0)
        return a

    @staticmethod
    def blur(a, r):
        k = np.exp(-.5 * (np.arange(-2 * r, 2 * r + 1) / r) ** 2)
        k /= k.sum()
        for axis in (0, 1):
            a = sum(w * np.roll(a, s, axis) for w, s in zip(k, range(-2 * r, 2 * r + 1)))
        return a

    # ---- streets, settlement, cover
    def park(self, name):
        im = Image.new('L', self.surf, 0)
        for e in self.load('green.json'):
            if e['tags'].get('name') == name and 'geometry' in e:
                ImageDraw.Draw(im).polygon(self.pixels(self.geometry(e), self.surf), fill=1)
        return np.asarray(im) > 0

    def airfield(self, margin):
        """For every pixel the year from which runways, aprons and hangars, with a `margin` in metres, take it up."""
        f = self.city.get('airfield')
        im = Image.new('F', self.surf, NEVER)
        if not f:
            return np.array(im)
        draw, first = ImageDraw.Draw(im), {way: int(year) for year, ways in f['earlier'].items() for way in ways}
        for e in sorted(self.load('air.json'), key=lambda e: -first.get(e['id'], f['from'])):
            p, year, kind = self.geometry(e), first.get(e['id'], f['from']), e['tags']['aeroway']
            wide = {'runway': 47, 'taxiway': 24, 'taxilane': 20}.get(kind, 2) + 2 * margin
            self.stroke(draw, p, year, wide / self.cell)
            if kind in ('apron', 'terminal', 'hangar') and len(p) > 2:
                draw.polygon(self.pixels(p, self.surf), fill=year)
        return np.array(im)

    def stroke(self, draw, p, fill, wide):
        """A line `wide` pixels across, with round joints."""
        q, wide = self.pixels(p, self.surf), max(2, round(wide))
        draw.line(q, fill=fill, width=wide)
        if wide > 4:
            for x, y in q:
                draw.ellipse((x - wide / 2, y - wide / 2, x + wide / 2, y + wide / 2), fill=fill)

    def buildings(self):
        """Today's buildings: x, z, direction, length, width, height or 0, whether it is known, its
        year if the city file gives one, or 0; and their outlines."""
        c, seen, found, outlines = self.city, set(), [], []
        stands = any(m['kind'] == 'sambadrome' for m in c['landmarks'])
        models = [m for m in c['landmarks'] if m.get('size') and m['kind'] in MARKED and m.get('to', NEVER) > 2020]
        aero = {e['id'] for e in self.load('air.json') if e['tags']['aeroway'] == 'hangar' or e['tags'].get('ref') in ('T1', 'T2')} if 'airfield' in c else set()
        gone = aero | set(c.get('drawn', []))
        near, far_ = c.get('smallest', [14, 14])
        middle = self.flat(c['home']['at'])[0]
        for file in sorted(self.raw.glob('buildings-*.json')):
            for e in self.load(file.name):
                tags = e.get('tags', {})
                if e['id'] in seen or 'geometry' not in e or len(e['geometry']) < 4:
                    continue
                if e['id'] in gone or stands and tags.get('building') == 'grandstand' or tags.get('building') == 'no' or tags.get('layer', '').startswith('-'):
                    continue  # its own model, or under the ground
                seen.add(e['id'])
                p = self.geometry(e)[:-1]
                x, z, a, l, w = rotated_box(p)
                if not self.inside(x, z) or l * w < (near if math.hypot(x - middle[0], z - middle[1]) < 3500 else far_):
                    continue
                shrink = math.sqrt(max(.35, polygon_area(p) / (l * w)))
                h = self.height_of(tags) or (4.5 if tags.get('building') == 'roof' else None)
                found.append((x, z, a, l * shrink, w * shrink, h or 0, h is not None, c.get('built', {}).get(str(e['id']), 0)))
                outlines.append(p)
        m = np.array(found, float)
        keep = np.ones(len(m), bool)
        for k in models:
            keep &= self.within(k, m) < .12
        for lon, lat, r, _, until in c.get('bare', []):
            if until > 2024:
                x, z = self.flat([lon, lat])[0]
                keep &= np.hypot(m[:, 0] - x, m[:, 1] - z) > r
        return m[keep], [p for p, k in zip(outlines, keep) if k]

    def within(self, mark, rows, grow=3):
        """The share of each house that lies inside the oblong of a landmark."""
        (x, z), a = self.flat(mark['at'])[0], math.radians(mark.get('angle', 0))
        l, w = (v * mark.get('exaggerate', 1) / 2 + grow for v in mark['size'])
        share = np.zeros(len(rows))
        near = np.nonzero(np.hypot(rows[:, 0] - x, rows[:, 1] - z) < math.hypot(l, w) + 100)[0]
        px, pz = self.spots(rows[near])
        u, v = (px - x) * math.cos(a) + (pz - z) * math.sin(a), (pz - z) * math.cos(a) - (px - x) * math.sin(a)
        share[near] = ((abs(u) < l) & (abs(v) < w)).mean(1)
        return share

    @staticmethod
    def spots(rows, inset=1.0, across=7, down=5):
        """Points spread over the plan of each house, up to `inset` metres from its walls."""
        u, v = (g.ravel() for g in np.meshgrid(np.linspace(-1, 1, across), np.linspace(-1, 1, down)))
        l, w = np.maximum(rows[:, 3:4] / 2 - inset, .3) * u, np.maximum(rows[:, 4:5] / 2 - inset, .3) * v
        c, s = np.cos(rows[:, 2:3]), np.sin(rows[:, 2:3])
        return rows[:, 0:1] + l * c - w * s, rows[:, 1:2] + l * s + w * c

    def widths(self, ways):
        """The avenues are given by their whole width, but are mapped as several carriageways side by side. Each gets what is
        left of the width beside the others, so that together they are as wide as the avenue."""
        a, b = np.array([w[0] for w in ways]), np.array([w[1] for w in ways])
        middle, along = (a + b) / 2, (b - a) / np.maximum(np.hypot(*(b - a).T), .1)[:, None]
        out = []
        for m, u, (_, _, whole, least) in zip(middle, along, ways):
            d = middle - m
            side = (d @ [-u[1], u[0]])[(abs(d @ u) < 30) & (abs(d @ [-u[1], u[0]]) < whole) & (abs(along @ u) > .9)]
            out.append(min(whole, max(least, whole - np.ptp(side))))
        return out

    def surface(self):
        c = self.city
        self.mapped, outlines = self.buildings()
        settled, fresh = self.spread(c['extents']), []
        # New land and levelled hills cannot be settled before they exist.
        for f in c['fills']:
            if f.get('dug'):
                continue
            im = self.area(f, self.surf)
            # and are built up over some years.
            settled = np.where(np.asarray(im) > 0, np.maximum(settled, f['year'] + (0 if f.get('park') else 3 + 1.8 * self.ragged(7, f['name']))), settled)
            fresh.append((np.asarray(im) > 0, f))
        # A garden or farm in the middle of the town that was built on only later.
        for f in c.get('late', []):
            settled = np.where(np.asarray(self.area(f, self.surf)) > 0, np.maximum(settled, f['year']), settled)
        self.reached = settled
        # Gardens, cemeteries and small streams, each with the pixels it covers.
        self.grounds = [(g, np.asarray(self.area(g, self.surf)) > 0 if 'park' not in g else self.park(g['park'])) for g in c.get('grounds', [])]

        if self.frontier:
            self.lots()
        width = {'motorway': 20, 'trunk': 18, 'primary': 15, 'secondary': 12, 'tertiary': 10, 'pedestrian': 6}
        known = {s['name']: s for s in c['streets']}
        self.streets, drawn, avenues = [], [], {}
        for e in self.load('streets.json'):
            tags, p = e['tags'], self.geometry(e)
            if tags.get('tunnel') == 'yes':
                continue
            kind, s = tags['highway'], known.get(tags.get('name'))
            if s and kind not in s.get('kinds', [kind]):  # another street of that name
                s = None
            p = self.divide(p, 40)
            years = self.look(settled, *((p[1:] + p[:-1]) / 2).T)
            old = kind.split('_')[0] not in ('motorway', 'trunk') and not kind.endswith('_link') and tags.get('bridge') != 'yes'
            if s and 'by' in s:
                years = np.minimum(years, s['by'])
            elif s:
                # An avenue laid out over open country is there before the town reaches it.
                years = np.full(len(years), float(s['year'])) if s.get('ahead') else np.maximum(years, s['year'])
            elif self.frontier and (kind == 'unclassified' or (tags.get('name') or '').startswith('Estrada')):
                # The roads of the Company, along the ridges and down to the lots, are as old as the clearings beside them.
                years = np.minimum(years, self.look(self.lot_year, *((p[1:] + p[:-1]) / 2).T) + 1)
            elif not old:
                # Expressways, ramps and bridges, whose years are not in the data: each somewhere between 1950 and 1978.
                years = np.maximum(years, 1950 + zlib.crc32((tags.get('name') or str(e['id'])).encode()) % 28)
            # The paths of a garden are as old as the garden.
            for g, here in self.grounds:
                if g['kind'] == 'garden':
                    years = np.where(self.look(here, *((p[1:] + p[:-1]) / 2).T), np.maximum(years, g['from']), years)
            lanes = re.match(r'\d+$', tags.get('lanes', ''))
            wide = max(6, int(lanes[0]) * 3.3 + 2) if lanes else width.get(kind, 8)
            for a, b, y in zip(p[:-1], p[1:], years):
                if s and s.get('width'):
                    avenues.setdefault(s['name'], []).append((a, b, s['width'], wide if lanes else 7, y, old))
                else:
                    drawn.append((y, a, b, wide))
                    if old:
                        self.streets.append((a, b, float(y), NEVER, max(2, round(wide / self.cell)) * self.cell, bool(s) and 'by' not in s))
        for s in c['streets']:
            if 'line' in s:
                p = self.divide(self.flat(s['line']), 40)
                drawn += [(s['year'], a, b, s['width']) for a, b in zip(p[:-1], p[1:])]
                self.streets += [(a, b, float(s['year']), NEVER, s['width'], True) for a, b in zip(p[:-1], p[1:])]
        for ways in avenues.values():
            for (a, b, _, _, y, old), wide in zip(ways, self.widths([w[:4] for w in ways])):
                drawn.append((y, a, b, wide))
                if old:
                    self.streets.append((a, b, float(y), NEVER, wide, True))
        for s in c['lostStreets']:
            p = self.divide(self.flat(s['line']), 40)
            years = np.maximum(self.look(settled, *((p[1:] + p[:-1]) / 2).T), s['year'])
            self.streets += [(a, b, float(y), s['until'], 7, False) for a, b, y in zip(p[:-1], p[1:], years) if y < s['until']]
        streets = Image.new('F', self.surf, NEVER)
        draw = ImageDraw.Draw(streets)
        for y, a, b, w in sorted(drawn, key=lambda d: -d[0]):
            if y < NEVER:
                self.stroke(draw, np.array([a, b]), float(y), w / self.cell)
        streets, strips = np.array(streets), np.zeros(self.surf[::-1], bool)
        # The strips between the carriageways of an avenue belong to it.
        for name, ways in avenues.items():
            inside = Image.new('L', self.surf, 0)
            draw, r = ImageDraw.Draw(inside), min(9, round(ways[0][2] / 2.6 / self.cell))
            for (a, b, *_), wide in zip(ways, self.widths([w[:4] for w in ways])):
                self.stroke(draw, np.array([a, b]), 1, wide / self.cell)
            i0, j0, i1, j1 = (int(v) for v in inside.getbbox() or (0, 0, 1, 1))
            box = max(0, i0 - 20), max(0, j0 - 20), min(self.surf[0], i1 + 20), min(self.surf[1], j1 + 20)
            whole = inside.crop(box)
            for shape in [ImageFilter.MaxFilter(3)] * r + [ImageFilter.MinFilter(3)] * r:
                whole = whole.filter(shape)
            whole = np.asarray(whole) > 0
            strips[box[1]:box[3], box[0]:box[2]] |= whole
            part = streets[box[1]:box[3], box[0]:box[2]]
            part[whole] = np.minimum(part[whole], min(w[4] for w in ways if w[4] < NEVER) if any(w[4] < NEVER for w in ways) else NEVER)
        # Buildings are surveyed and widths of streets are not: a street ends at the walls. What stands on an avenue, or is
        # small and stands on a street, is a kiosk, a canopy or a stop, and is left out.
        plans = Image.new('I', self.surf, 0)
        draw = ImageDraw.Draw(plans)
        for k, p in enumerate(outlines, 1):
            draw.polygon(self.pixels(p, self.surf), fill=k)
        plans, m = np.array(plans), self.mapped
        size = np.maximum(np.bincount(plans.ravel(), minlength=len(m) + 1)[1:], 1)
        share = np.bincount(plans[streets < NEVER], minlength=len(m) + 1)[1:] / size
        wide = np.zeros(self.surf[::-1], bool)
        im = Image.new('L', self.surf, 0)
        for ways in avenues.values():
            for (a, b, *_), w in zip(ways, self.widths([w[:4] for w in ways])):
                self.stroke(ImageDraw.Draw(im), np.array([a, b]), 1, w / self.cell)
        wide = (np.asarray(im) > 0) | strips
        avenue = np.bincount(plans[wide], minlength=len(m) + 1)[1:] / size
        drop = (avenue > .5) | (share > .5) & (m[:, 3] * m[:, 4] < 90)
        streets[np.concatenate([[False], ~drop])[plans]] = NEVER
        field = self.airfield(60)
        streets[self.airfield(15) < NEVER] = NEVER
        for g, here in self.grounds:
            if g.get('clear'):  # for good, also of streets and of the mapped buildings
                streets[here] = NEVER
                drop |= np.bincount(plans[here], minlength=len(m) + 1)[1:] / size > .3
        print('left out on streets', int(drop.sum()))
        self.mapped, self.plans = self.fit(m, plans, streets, ~drop)
        self.street_year = streets
        self.street_map = np.where(streets < NEVER, np.clip(np.round(1 + (streets - c['span'][0]) / (c['span'][1] - c['span'][0]) * 253), 0, 254), 255).astype('u1')
        self.taken_up = np.minimum(np.minimum(streets, field), self.lines())
        for k in c['landmarks']:
            if 'outline' in k:
                here = np.asarray(self.area({'polygon': k['outline']}, self.surf)) > 0
                self.taken_up[here] = np.minimum(self.taken_up[here], k['from'])
        self.wet = np.zeros(streets.shape, 'f4')
        for g, here in self.grounds:
            if g['kind'] == 'stream':
                self.wet[here] = np.maximum(self.wet[here], g['until'])
            elif g['kind'] != 'yard' or g.get('clear'):
                self.taken_up[here] = np.minimum(self.taken_up[here], g['from'])
        # Nobody settles in the forest: only what lies near a street counts as town.
        settled = np.where(self.away(self.street_map < 255) < 110, settled, NEVER)
        # New land is bare earth before it is built on.
        for here, f in fresh:
            if not f.get('park'):
                settled = np.where(here & (settled < NEVER), np.minimum(settled, np.maximum(f['year'], settled - 9)), settled)
        # The ground of a favela changes with its houses.
        w, h = self.surf
        for f in c.get('favelas', []):
            im = Image.new('L', self.surf, 0)
            ImageDraw.Draw(im).polygon(self.pixels(self.flat(f['polygon']), self.surf), fill=1)
            j, i = np.nonzero(np.asarray(im))
            settled[j, i] = self.climbed(f, ((i + .5) / w * 2 - 1) * self.x1, ((j + .5) / h * 2 - 1) * self.z1)
        ponds = np.zeros((h, w), bool)
        for name, year in c.get('ponds', {}).items():
            im = Image.new('L', self.surf, 0)
            for ring in self.lakes(name):
                ImageDraw.Draw(im).polygon(self.pixels(ring, self.surf), fill=1)
            ponds |= np.asarray(im) > 0
            settled = np.where(np.asarray(im) > 0, year, settled)
        self.settled = settled

        cover = Image.new('L', self.surf, 0)
        draw = ImageDraw.Draw(cover)
        for e in self.load('green.json'):
            t = e['tags']
            kind = 'beach' if t.get('natural') == 'beach' else 'rock' if t.get('natural') == 'bare_rock' else 'park' if t.get('leisure') or t.get('natural') == 'wood' or t.get('landuse') == 'forest' else None
            if kind and 'geometry' in e and len(e['geometry']) > 3:
                draw.polygon(self.pixels(self.geometry(e), self.surf), fill=COVER[kind])
        for f in c.get('groves', []):
            draw.polygon(self.pixels(self.flat(f['polygon']), self.surf), fill=COVER['park'])
        green = np.array(cover)
        for f in c['fills']:
            if f.get('park'):
                green[(np.asarray(self.area(f, self.surf)) > 0) & (green == 0)] = COVER['park']
        green[ponds] = COVER['pond']
        self.cover_map = green.copy()
        gardens = Image.new('L', self.surf, 0)
        for e in self.load('green.json'):
            if e['tags'].get('leisure') and 'geometry' in e and len(e['geometry']) > 3:
                ImageDraw.Draw(gardens).polygon(self.pixels(self.geometry(e), self.surf), fill=1)
        self.gardens = np.asarray(gardens) > 0
        if self.frontier:
            self.gardens = self.gardens | (self.cover_map == COVER['park'])
        if self.frontier:
            self.sow(green)
        else:
            self.farms(green)
        for f in c.get('replanted', [])[:1]:
            self.felled = self.clearing(f)
            here = self.felled > .05
            green[here & (green != COVER['rock'])] = (FELLED + np.round(self.felled * 9))[here & (green != COVER['rock'])]
        for k, (_, here) in enumerate(self.grounds):
            green[here] = GROUNDS + k
        coded = np.where(settled >= NEVER, 255, np.clip(np.round(1 + (settled - c['span'][0]) / (c['span'][1] - c['span'][0]) * 253), 0, 254)).astype('u1')
        Image.fromarray(np.dstack([self.street_map, coded, green])).save(self.out / 'surface.png', optimize=False)

    def fit(self, m, plans, streets, keep):
        """The viewer draws oblongs. Where that of a bent building reaches over a street, a smaller one inside the outline
        takes its place."""
        px, pz = self.spots(m)
        bad = np.nonzero(keep & ((self.look(streets, px, pz) < NEVER).mean(1) > .03))[0]
        s, t, du, dv = (g.ravel() for g in np.meshgrid((1, .85, .7, .55, .4, .28), (1, .85, .7, .55, .4, .28), (-1, -.5, 0, .5, 1), (-1, -.5, 0, .5, 1)))
        lost = 0
        for k in bad:
            x, z, a, l, w = m[k, :5]
            u, v = du * (1.25 - s) * l / 2, dv * (1.25 - t) * w / 2
            tries = np.column_stack([x + u * math.cos(a) - v * math.sin(a), z + u * math.sin(a) + v * math.cos(a), np.full(s.size, a), l * s, w * t])
            px, pz = self.spots(tries)
            good = np.where((self.look(streets, px, pz) < NEVER).any(1), 0, s * t * ((self.look(plans, px, pz) == k + 1).mean(1) - .3))
            best = good.argmax()
            if good[best] > 0:
                m[k, :5] = tries[best]
            else:
                keep[k], lost = False, lost + 1
        print('made smaller beside streets', len(bad) - lost, 'and left out', lost)
        return m[keep], plans

    def lines(self, ended=False, lasting=False):
        """For every pixel the first year in which a railway, a tram or an expressway of the `effects` runs over it, with room
        at its sides; `lasting` are only those still there today, and `ended` gives the last year of the others."""
        im = Image.new('F', self.surf, 0 if ended else NEVER)
        draw = ImageDraw.Draw(im)
        room = {'rails': 18, 'train': 18, 'tram': 13, 'road': 6}
        end = lambda e: e.get('until', e['to'])
        year = end if ended else lambda e: e['from']
        for e in sorted(self.city.get('effects', []), key=lambda e: year(e) if ended else -year(e)):
            if e['kind'] in room and len(e.get('along', [])) > 1 and not (ended and end(e) > 2020) and not (lasting and end(e) <= 2020):
                self.stroke(draw, self.flat(e['along']), float(int(year(e))), (room[e['kind']] + (e.get('width', 16) if e['kind'] == 'road' else 0)) / self.cell)
        return np.array(im)

    # ---- farms
    def clearing(self, f):
        """How surely each place lost its trees where a wood was cut down, from 0 at the ragged edge to 1."""
        im = Image.new('L', self.surf, 0)
        ImageDraw.Draw(im).polygon(self.pixels(self.flat(f['polygon']), self.surf), fill=1)
        return np.clip((self.away(np.asarray(im) == 0) + 110 * self.ragged(2, 'clearing')) / 500, 0, 1) * (np.asarray(im) > 0)

    def farms(self, green):
        """Invented farms on the open country round the town: fields about a yard, and a track to the town. Each lasts until
        the town reaches it. Their houses are kept in self.steads for houses(). Known estates are listed under `farms`."""
        c, (w, h) = self.city, self.surf
        gz, gx = np.gradient(self.height, 2 * self.x1 / self.n)
        slope = np.hypot(gx, gz)
        low, high = 2.6, 45 * self.high
        fit = self.widen(((slope < .13) & (self.land > .97) & (self.cover < .05) & (self.height > low) & (self.height < high)).astype('f4')) > .8
        fit &= ((green == COVER['none']) | (green == COVER['park'])) & (self.wet == 0)
        for g, here in self.grounds:
            if g['kind'] == 'yard':
                fit &= ~here
        flat = lambda x, z: self.look(slope, x, z)
        born = min(e['year'] for e in c['extents'])
        town = self.flat(c['extents'][0]['polygon'][0])[0]
        # Tracks follow the easiest way to the first town, so that they meet and make a few roads.
        k = 16
        m, n = h // k, w // k
        y, x = np.mgrid[:m, :n]
        x, y = ((x + .5) / n * 2 - 1) * self.x1, ((y + .5) / m * 2 - 1) * self.z1
        cost = 1 + (self.look(slope, x, y) * 14) ** 2 + np.where(self.look(self.land, x, y) < .6, 60, 0) + np.where(self.look(self.cover, x, y) > .3, 60, 0)
        cost = (cost * seeded('tracks').uniform(.8, 1.25, cost.shape)).tolist()
        place = lambda p: (min(m - 1, max(0, int((p[1] / self.z1 + 1) / 2 * m))), min(n - 1, max(0, int((p[0] / self.x1 + 1) / 2 * n))))
        root = place(town)
        far, back, queue = {root: 0}, {}, [(0, root)]
        while queue:
            d, (j, i) = heapq.heappop(queue)
            if d > far[j, i]:
                continue
            for dj, di in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                b = j + dj, i + di
                if 0 <= b[0] < m and 0 <= b[1] < n:
                    e = d + (cost[j][i] + cost[b[0]][b[1]]) / 2 * (1.414 if dj and di else 1)
                    if e < far.get(b, 1e9):
                        far[b], back[b] = e, (j, i)
                        heapq.heappush(queue, (e, b))
        # Known estates first, then others where there is room.
        step, sites = 430, [(*self.flat(f['at'])[0], f['from'], 1.35) for f in c.get('farms', [])]
        gx, gz = np.meshgrid(np.arange(-self.x1 + 250, self.x1 - 250, step), np.arange(-self.z1 + 250, self.z1 - 250, step))
        luck = seeded('farms')
        shift, late, some = luck.uniform(-150, 150, (gx.size, 2)), luck.normal(0, 38, gx.size), luck.random(gx.size)
        for (x, z), late, some in zip(np.column_stack([gx.ravel(), gz.ravel()]) + shift, late, some):
            away = math.hypot(x - town[0], z - town[1])
            start = born + 5 + 215 * min(1, away / 13000) ** .8 + late
            if some < .86:
                sites.append((x, z, max(born + 4, start), .72 + .5 * some))
        self.field_year, self.steads, tracks = np.full((h, w), NEVER, 'f4'), [], []
        used = np.zeros((h, w), bool)
        for x, z, start, big in sites:
            random = seeded('farm', x, z)
            wave = min(len(FARMED) - 1, max(0, round((start - FARMED[0]) / 30)))
            start = FARMED[wave]
            # The yard goes where the town comes last, on level ground.
            best = None
            for px, pz in np.array([x, z]) + np.vstack([[0, 0], random.uniform(-90, 90, (14, 2))]):
                around = np.array([px, pz]) + 26 * np.array([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.8, .8], [-.8, .8], [.8, -.8], [-.8, -.8]])
                if not self.inside(px, pz) or not self.look(fit, *around.T).all() or self.look(used, *around.T).any():
                    continue
                until = min(self.look(self.reached, *around.T).min(), self.look(self.taken_up, *around.T).min())
                if until > start + 20 and (best is None or min(until, 1950) > best[0]):
                    best = min(until, 1950), px, pz, until
            if not best:
                continue
            _, x, z, until = best
            reach, a = 205 * big, random.uniform(0, math.pi)
            i0, i1 = (int(np.clip(((x + d) / self.x1 + 1) / 2 * w, 0, w)) for d in (-reach * 1.3, reach * 1.3))
            j0, j1 = (int(np.clip(((z + d) / self.z1 + 1) / 2 * h, 0, h)) for d in (-reach * 1.3, reach * 1.3))
            pz, px = np.mgrid[j0:j1, i0:i1]
            px, pz = ((px + .5) / w * 2 - 1) * self.x1 - x, ((pz + .5) / h * 2 - 1) * self.z1 - z
            u, v = px * math.cos(a) + pz * math.sin(a), pz * math.cos(a) - px * math.sin(a)
            lu, lv = random.uniform(58, 92), random.uniform(34, 56)
            iu, iv = np.floor(u / lu + .5).astype(int), np.floor((v + (np.floor(u / lu + .5) % 2) * lv * .4) / lv + .5).astype(int)
            table = random.integers(1, CROPS + 1, (31, 31))
            table[random.random((31, 31)) < .12] = 0
            # Whole plots, as far as the farm goes in their direction.
            cu, cv = iu * lu, iv * lv
            turn, bend = np.arctan2(cv, cu), random.uniform(0, 6.28, 2)
            whole = np.hypot(cu, cv) < reach * (.86 + .2 * np.sin(turn * 2 + bend[0]) + .14 * np.sin(turn * 3 + bend[1]))
            crop = np.where(whole, table[iu + 15, iv + 15], 0)
            fu, fv = abs(u - cu), abs((v + (iu % 2) * lv * .4) - iv * lv)
            crop[(fu > lu / 2 - 2.4) | (fv > lv / 2 - 2)] = 0  # a hedge
            yard = np.hypot(u / 30, v / 23) < 1
            free = fit[j0:j1, i0:i1] & ~used[j0:j1, i0:i1] & (self.settled[j0:j1, i0:i1] > start + 12) & (self.taken_up[j0:j1, i0:i1] > start + 12)
            crop = np.where(yard, 0, crop)
            tilled = free & (crop > 0)
            if tilled.sum() * self.cell ** 2 < 9000:
                continue
            # The house stays about as long as most of the fields.
            ends = self.settled[j0:j1, i0:i1][tilled]
            last = min(until, float(np.percentile(np.where(ends < NEVER, ends, 1962), 70)) + 6) if until < NEVER else float(np.percentile(np.where(ends < NEVER, ends, 1962), 85)) + 4
            part = green[j0:j1, i0:i1]
            on = free & (yard | (crop > 0))
            part[on] = (np.where(part == COVER['park'], COVER['park'] + 1, 30) + 5 * wave + crop)[on]
            self.field_year[j0:j1, i0:i1][on] = start
            used[j0:j1, i0:i1] |= free & (yard | whole)
            self.steads.append((x, z, a, start, last, big))
            route = [place((x, z))]
            while route[-1] in back:
                route.append(back[route[-1]])
            q = np.array([(((i + .5) / n * 2 - 1) * self.x1, ((j + .5) / m * 2 - 1) * self.z1) for j, i in route], float)
            q[0] = x, z
            for _ in range(3):
                if len(q) > 2:
                    q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
            tracks.append((wave, q))
        tracks += [(max(0, round((t['from'] - FARMED[0]) / 30)), self.flat(t['line'])) for t in c.get('tracks', [])]
        lanes = Image.new('L', self.surf, 0)
        draw = ImageDraw.Draw(lanes)
        for wave, q in sorted(tracks, key=lambda t: -t[0]):
            draw.line(self.pixels(q, self.surf), fill=wave + 1, width=2)
        lanes = np.asarray(lanes)
        start = np.array([NEVER, *FARMED])[lanes]
        on = (lanes > 0) & ((self.cover_map == COVER['none']) | (self.cover_map == COVER['park'])) & (self.widen(self.land.astype('f4')) > .9) & (self.settled > start) & (self.taken_up > start) & (self.field_year > start - 1) & (self.wet == 0)
        green[on] = (np.where(self.cover_map == COVER['park'], COVER['park'] + 1, 30) + 5 * (lanes.astype(int) - 1))[on]
        self.field_year[on] = np.minimum(self.field_year, start)[on]
        print('farms', len(self.steads))

    # ---- a land of forest sold in lots
    def streams(self):
        return [p for p in (self.geometry(e) for e in self.load('rivers.json') if e['tags'].get('waterway') in ('river', 'stream') and 'geometry' in e) if len(p) > 1]

    def lots(self):
        """The lots of the Company: strips some `lot` metres wide that run from the road on the ridge down to the nearest
        stream, each with its year of clearing. Which lot was cleared when is not known: it is drawn by chance, sooner
        near where the settlement began. Kept in self.lot (its number), self.lot_year and self.water_away."""
        from scipy.ndimage import distance_transform_edt
        from scipy.spatial import cKDTree
        f, (w, h), k = self.frontier, self.surf, 2
        points, of, along, ends = [], [], [], []
        for i, p in enumerate(self.streams()):
            q = self.divide(p, 12)
            points.append(q)
            of.append(np.full(len(q), i))
            along.append(np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]))
            e = np.zeros(len(q), bool)
            e[[0, -1]] = True
            ends.append(e)
        points, of, along, ends = map(np.concatenate, (points, of, along, ends))
        a = np.gradient(points, axis=0)
        gx, gz = np.meshgrid(((np.arange(w // k) + .5) / (w // k) * 2 - 1) * self.x1, ((np.arange(h // k) + .5) / (h // k) * 2 - 1) * self.z1)
        away, near = cKDTree(points).query(np.column_stack([gx.ravel(), gz.ravel()]), workers=-1)
        dx, dz = gx.ravel() - points[near, 0], gz.ravel() - points[near, 1]
        side = (a[near, 0] * dz - a[near, 1] * dx > 0).astype(int)
        # Round the head of a stream the lots spread like a fan.
        # Where one mapped piece goes on in the next there is no head.
        meet = cKDTree(points)
        ends &= np.array([len({of[j] for j in js}) == 1 for js in meet.query_ball_point(points, 25)])
        fan = np.where(ends[near], np.floor((np.arctan2(dz, dx) + math.pi) / .35), 0).astype(int)
        code = ((of[near] * 200 + np.floor(along[near] / f['lot'])) * 2 + side) * 20 + fan
        names, lot = np.unique(code, return_inverse=True)
        # Slivers go to the lot beside them.
        small = (np.bincount(lot)[lot] * (self.cell * k) ** 2 < 7e4).reshape(gx.shape)
        lot = lot.reshape(gx.shape)
        lot = lot[tuple(distance_transform_edt(small, return_distances=False, return_indices=True))]
        names, lot = np.unique(lot, return_inverse=True)
        lot = lot.reshape(gx.shape)
        size = np.maximum(np.bincount(lot.ravel()), 1)
        mx, mz = np.bincount(lot.ravel(), gx.ravel()) / size, np.bincount(lot.ravel(), gz.ravel()) / size
        x0, z0 = self.flat(f['start'])[0]
        first, last = f['cleared']
        year = first + (last - first) * np.clip(np.hypot(mx - x0, mz - z0) / 9500, 0, 1) ** .8 * .62 + (last - first) * .38 * dice(mx, mz, 'lot')
        year = np.maximum(year, first)
        for lon, lat, r, opened in f.get('opened', []):  # known places
            x, z = self.flat([lon, lat])[0]
            near = np.hypot(mx - x, mz - z) < r
            near[lot[int((z / self.z1 + 1) / 2 * (h // k)), int((x / self.x1 + 1) / 2 * (w // k))]] = True
            year[near] = np.minimum(year[near], opened)
        # Trees fall in the wave of clearing in which the ground changes.
        year = f['from'] + np.clip(np.round((year - f['from']) / f['step']), 0, 9) * f['step'] + .1
        big = lambda v: np.repeat(np.repeat(v, k, 0), k, 1)[:h, :w]
        self.lot, self.lot_year, self.water_away = big(lot), big(year[lot]).astype('f4'), big(away.reshape(gx.shape)).astype('f4')
        self.lot_list = np.column_stack([mx, mz, year, size * (self.cell * k) ** 2])
        print('lots', len(names), 'of', round(float(np.median(size)) * (self.cell * k) ** 2 / 1e4), 'hectares')

    def sow(self, green):
        """Coffee on the upper part of every lot, maize and beans here and there, pasture and the house of the family down by
        the stream, where the frost settles. The numbers in blue are those of the farms, but with the waves of `frontier`."""
        f = self.frontier
        woods = Image.new('L', self.surf, 0)
        for e in self.load('green.json'):
            t = e['tags']
            if 'geometry' in e and len(e['geometry']) > 3 and (t.get('natural') == 'wood' or t.get('landuse') == 'forest' or t.get('name') in f['woods']):
                ImageDraw.Draw(woods).polygon(self.pixels(self.geometry(e), self.surf), fill=1)
        for g in self.city.get('groves', []):
            ImageDraw.Draw(woods).polygon(self.pixels(self.flat(g['polygon']), self.surf), fill=1)
        self.woods = np.asarray(woods) > 0
        wave = np.clip(np.round((self.lot_year - f['from']) / f['step']), 0, 9).astype(int)
        start = f['from'] + wave * f['step']
        edge = np.zeros(green.shape, bool)
        edge[:, 2:] |= self.lot[:, 2:] != self.lot[:, :-2]
        edge[2:] |= self.lot[2:] != self.lot[:-2]
        n = len(self.lot_list)
        luck, reach = dice(np.arange(n), np.zeros(n), 'maize')[self.lot], (90 + 90 * dice(np.arange(n), np.zeros(n), 'pasture'))[self.lot]
        crop = np.where(self.water_away < reach, 3, np.where((luck > .55) & (self.water_away < reach + 130), 4, 1 + (luck * 7).astype(int) % 2))
        crop[edge] = 0
        on = ~self.woods & ((green == COVER['none']) | (green == COVER['park'])) & (self.wet == 0) & (self.settled > start + 1) & (self.taken_up > start + 1)
        green[on] = (np.where(green == COVER['park'], COVER['park'] + 1, 30) + 5 * wave + crop)[on]
        self.field_year = np.where(on, self.lot_year, NEVER).astype('f4')
        # The houses of the families stand in a row along the stream, one to a lot.
        self.steads = []
        flat = np.nonzero((np.abs(self.water_away - reach - 12) < 7).ravel() & on.ravel() & (crop.ravel() > 0))[0]
        middle = {}
        order = np.random.default_rng(7).permutation(len(flat))
        for at in flat[order]:
            middle.setdefault(int(self.lot.ravel()[at]), []).append(at)
        w, h = self.surf
        for lot, spots in middle.items():
            # In the middle of the lot: farthest from its neighbours.
            i, j = np.array(spots[:60]) % w, np.array(spots[:60]) // w
            x, z = ((i + .5) / w * 2 - 1) * self.x1, ((j + .5) / h * 2 - 1) * self.z1
            b = int(np.argmin(np.hypot(x - x.mean(), z - z.mean())))
            _, _, year, area = self.lot_list[lot]
            if area < 60000:
                continue
            until = min(float(self.look(self.settled, x[b], z[b])), float(self.look(self.taken_up, x[b], z[b])))
            luck = seeded('stead', x[b], z[b]).random()
            # After the frost most families left the land.
            last = min(until, NEVER if luck > .8 else 1976 + 16 * luck)
            self.steads.append((x[b], z[b], seeded('turn', x[b], z[b]).uniform(0, 3), year + 1, last, .8 + .45 * seeded('big', x[b], z[b]).random()))
        print('farms', len(self.steads))

    def farmhouses(self, since):
        """A house with a shed or two, and huts beside the larger ones, about the yard of every farm."""
        out = []
        for x, z, a, start, last, big in self.steads:
            random = seeded('stead', x, z)
            u, v = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
            plan = [(0, -11, 0, 13 * big + 2, 8.5, 4.8), (-19, 4, 90, 9, 5.5, 3.3)]
            if random.random() < .6:
                plan.append((19, 3, 90, 11, 6, 3.6))
            if big > .95:
                plan += [(i * 6.6 - 9, 15, 0, 5, 4.2, 2.6) for i in range(int(random.integers(2, 5)))]
            if big > 1.2:
                plan.append((29, -12, 0, 20, 11, 6))  # the mill
            for i, (du, dv, turn, l, w, h) in enumerate(plan):
                p = np.array([x, z]) + u * du + v * dv
                out.append((*p, a + math.radians(turn), l, w, h * random.uniform(.94, 1.06), start - random.uniform(0, 3) if i == 0 else start + random.uniform(0, 5), last, 0, random.integers(0, 1000)))
        rows = np.array(out, float).reshape(-1, 10)
        rows[:, 6] = np.maximum(rows[:, 6], min(e['year'] for e in self.city['extents']))
        px, pz = self.spots(rows, 0)
        built = self.look(since, px, pz)
        rows[:, 7] = np.minimum(rows[:, 7], np.minimum(np.where(built > 0, built, NEVER).min(1), self.look(self.taken_up, px, pz).min(1)) - 1)
        ok = (rows[:, 7] > rows[:, 6] + 8) & (self.look(self.land, px, pz).min(1) > .9)
        return rows[ok]

    def spread(self, extents):
        """The year each place was settled. An extent says how far the town reached by its year, so between two of them
        the edge of the town moves on year by year, a little ragged, and nothing appears all at once."""
        def within(polygons):
            im = Image.new('L', self.surf, 0)
            for polygon in polygons:
                ImageDraw.Draw(im).polygon(self.pixels(self.flat(polygon), self.surf), fill=1)
            return np.asarray(im) > 0
        years = sorted({e['year'] for e in extents})
        settled = np.full(self.surf[::-1], float(NEVER), 'f4')
        for before, year in zip([None] + years, years):
            old = settled < NEVER
            for area, start in ((within(e['polygons'] if 'polygons' in e else [e['polygon']]), e.get('from', before)) for e in extents if e['year'] == year):
                new = area & (settled > year)
                if before is None:
                    settled[new] = year
                elif (area & old).any():
                    gone = self.away(old)
                    left = self.away(~area) if not area.all() else gone.max() - gone
                    settled[new] = (start + (year - start) * gone / np.maximum(gone + left, 1))[new]
                else:
                    # A place of its own grows from its middle, for a generation.
                    left = self.away(~area)
                    settled[new] = (year - (year - start) * left / left[area].max())[new]
        first = years[0]
        rough = np.where(settled > first + 25, self.ragged(9, 'town') * 2.2, 0)
        return np.where(settled < NEVER, np.maximum(settled + rough, first), NEVER)

    def widen(self, a):
        return np.asarray(Image.fromarray(a.astype('f4')).resize(self.surf, Image.BILINEAR))

    def ragged(self, r, name):
        """Smooth noise over the surface, mostly between -2 and 2."""
        a = self.blur(seeded('ragged', name).normal(0, 1, (self.surf[1] // 16, self.surf[0] // 16)), r)
        return self.widen(np.clip(a / a.std(), -2.2, 2.2))

    def away(self, target):
        """Distance in metres from every cell to the nearest cell of `target`, worked out on a coarse grid."""
        k = 16
        m, n = target.shape[0] // k, target.shape[1] // k
        near = target.reshape(m, k, n, k).any((1, 3))
        i, far = np.arange(n), 4 * n
        left = np.maximum.accumulate(np.where(near, i, -far), axis=1)
        right = np.minimum.accumulate(np.where(near, i, far)[:, ::-1], axis=1)[:, ::-1]
        row = np.minimum(np.minimum(i - left, right - i), far).astype(float) ** 2
        best = row.copy()
        for d in range(1, m):
            if d * d >= best.max():
                break
            best[d:] = np.minimum(best[d:], row[:-d] + d * d)
            best[:-d] = np.minimum(best[:-d], row[d:] + d * d)
        return self.widen(np.sqrt(best) * 2 * self.x1 / n)

    @staticmethod
    def divide(p, step):
        out = [p[:1]]
        for a, b in zip(p[:-1], p[1:]):
            n = max(1, int(np.hypot(*(b - a)) // step))
            out.append(a + (b - a) * (np.arange(1, n + 1) / n)[:, None])
        return np.vstack(out)

    # ---- houses
    def inside(self, x, z):
        return (abs(x) < self.x1 - 15) & (abs(z) < self.z1 - 15)

    def height_of(self, tags):
        for key, factor in (('height', 1), ('building:levels', 3.2)):
            m = re.match(r'\s*([0-9.]+)', tags.get(key, ''))
            if m and 2 < float(m[1]) * factor < 200:
                return float(m[1]) * factor
        return None

    def houses(self):
        c, m = self.city, self.mapped
        # Buildings without a height take the typical one of their neighbourhood.
        cell = lambda q: (np.floor(q[:, 0] / 250) * 1000 + np.floor(q[:, 1] / 250)).astype(int)
        cells, has = cell(m), m[:, 6] > 0
        for k in np.unique(cells[~has]):
            near = m[(cells == k) & has, 5]
            pick = (cells == k) & ~has
            typical = np.clip(np.percentile(near, 40), 4, 16) if len(near) > 4 else 6
            m[pick, 5] = typical * (.75 + .5 * dice(m[pick, 0], m[pick, 1], 'height'))
        # Between towers, a kiosk is still a kiosk.
        small, shore = m[:, 3] * m[:, 4] < 60, self.look(self.away(self.cover_map == COVER['beach']), m[:, 0], m[:, 1]) < 30
        m[~has & (small | shore & (m[:, 3] * m[:, 4] < 150)), 5] = 3.4
        # The year of a building is not in the data. It follows from its height and from when the place was settled.
        h, n = m[:, 5], len(m)
        ages = c.get('ages', {'high': [1938, 1988], 'middle': [1918, 1970], 'low': [1865, 1950]})
        luck = lambda low, high, name: low + (high - low) * dice(m[:, 0], m[:, 1], name)
        year = np.where(h > 25, luck(*ages['high'], 'age'), np.where(h > 11, luck(*ages['middle'], 'age'), luck(*ages['low'], 'age')))
        year = np.maximum(year, self.look(self.reached, m[:, 0], m[:, 1]) + luck(2, 20, 'after the town'))
        hills = [(*self.flat(k['at'])[0], max(k['radius']), k['gone'][1]) for k in c['hills']]
        for x, z, r, gone in hills:
            near = np.hypot(m[:, 0] - x, m[:, 1] - z) < r
            year[near] = np.maximum(year[near], gone + luck(2, 25, 'after the hill')[near])
        # What stands today on the site of a landmark that has gone was built after it.
        for k in c['landmarks']:
            if k.get('size') and 1900 < k.get('to', NEVER) <= 2020 and k['kind'] in LOST:
                near = self.within(k, m) > 0
                year[near] = np.maximum(year[near], k['to'] + 1)
        # No building of today is older than the airfield it stands beside, nor than the end of a railway in its place.
        px, pz = self.spots(m)
        beside = self.look(self.airfield(60), px, pz).min(1)
        year = np.where(beside < NEVER, np.maximum(year, beside + luck(1, 20, 'after the airfield')), year)
        year = np.minimum(np.maximum(year, self.look(self.lines(ended=True), px, pz).max(1) + 1), 2024)
        # A yard had its low buildings before the town was near.
        for g, here in self.grounds:
            if g['kind'] == 'yard' and not g.get('clear'):
                year = np.where(self.look(here, m[:, 0], m[:, 1]) & (h < 11), np.minimum(year, luck(g['from'], 1915, 'yard')), year)
        # The kiosks on the beaches are of our own time.
        year = np.where(self.look(self.cover_map, m[:, 0], m[:, 1]) == COVER['beach'], np.maximum(year, 1992), np.where((small | (h == 4.5)) & shore, np.maximum(year, 1970), year))
        year = np.where(m[:, 7] > 0, m[:, 7], year)
        # Nor does one stand on the rails of today, or in the water.
        clear = (self.look(self.lines(lasting=True), px, pz) == NEVER).all(1) & (self.look(self.land, m[:, 0], m[:, 1]) > .5)
        m, h, year, has, n = m[clear], h[clear], year[clear], has[clear], int(clear.sum())

        # Where today's buildings stand, and since when: invented houses make way for them.
        size = self.surf
        since = Image.new('F', size, 0)
        draw = ImageDraw.Draw(since)
        for q, y in zip(m, year):
            draw.polygon(self.pixels(self.corners(*q[:5], 1.5), size), fill=float(y))
        towers = self.towers(since, draw)
        since = np.array(since)
        invented = self.invent(since, hills)
        slopes = self.favelas(m, year, since)
        for part, pick in slopes:
            year[pick] = part
        kinds = np.where(has, 1, 2)
        for _, pick in slopes:
            kinds[pick] = 3
        invented = np.vstack([invented, self.farmhouses(since), *self.crowded, *towers])
        # A landmark and the houses on its site do not stand there at the same time.
        for k in c['landmarks']:
            if k.get('size') and k['kind'] in MARKED:
                here = np.nonzero(self.within(k, invented, 1) > .04)[0]
                first, last, to = invented[here, 6], invented[here, 7], k.get('to', NEVER)
                invented[here, 7] = np.where((first < to) & (last > k['from']), np.floor(k['from']) - 1, last)
        for x, z, r, start, _ in [(*self.flat(q[:2])[0], *q[2:]) for q in c.get('bare', [])]:
            here = np.hypot(invented[:, 0] - x, invented[:, 1] - z) < r + 8
            invented[here, 7] = np.minimum(invented[here, 7], start - 1)
        invented = invented[invented[:, 7] > invented[:, 6] + 2]
        trees = self.trees(since, invented)
        rows = [np.column_stack([m[:, :5], h, year, np.full(n, NEVER), kinds, np.floor(1000 * dice(m[:, 0], m[:, 1], 'roof'))])]
        rows.append(invented)
        rows = np.vstack(rows)
        order = np.lexsort((np.floor(rows[:, 0] / 1000), np.floor(rows[:, 1] / 1000)))
        rows = rows[order]
        rows[:, 2] = np.mod(rows[:, 2] + math.pi / 2, math.pi) - math.pi / 2
        (rows * [2, 2, 10000, 10, 10, 10, 1, 1, 1, 1]).round().clip(-32768, 32767).astype('<i2').tofile(self.out / 'houses.bin')
        c['counts'] = {'mapped': n, 'withHeight': int(has.sum()), 'invented': len(invented), 'trees': len(trees)}
        print(c['counts'])

    @staticmethod
    def corners(x, z, a, l, w, grow=0):
        c, s, l, w = math.cos(a), math.sin(a), l / 2 + grow, w / 2 + grow
        return [(x + u * c - v * s, z + u * s + v * c) for u, v in ((l, w), (l, -w), (-l, -w), (-l, w))]

    def invent(self, since, hills):
        """Rows of narrow houses along both sides of every street that existed before 1915."""
        c, out, waiting = self.city, [], []
        # `newest`: a town of the twentieth century, of detached houses with gardens, invented up to that year.
        newest = c.get('newest')
        cell = 3.0
        taken = np.zeros((int(2 * self.z1 / cell) + 2, int(2 * self.x1 / cell) + 2), bool)
        clear = [(*self.flat(q[:2])[0], *q[2:]) for q in c['clear']]
        clear += [(*self.flat(m['at'])[0], max(m['size']) * .55, m['from'] - 30, m.get('to', 2100)) for m in c['landmarks'] if m['kind'] in LOST - {'cone', 'stadium'}]
        fills = [f['year'] for f in c['fills']]
        founded = min(e['year'] for e in c['extents'])
        middle = self.flat(c['home']['at'])[0]

        def grid(p):
            return np.clip(((p[:, 1] + self.z1) / cell).astype(int), 0, taken.shape[0] - 1), np.clip(((p[:, 0] + self.x1) / cell).astype(int), 0, taken.shape[1] - 1)
        # The streets of today are in the picture; those that have gone are not.
        for a, b, y, until, *_ in self.streets:
            if until < NEVER:
                n = max(2, int(np.hypot(*(b - a)) / 2))
                taken[grid(a + (b - a) * np.linspace(0, 1, n)[:, None])] = True
        # Where OpenStreetMap has streets but no buildings, invented houses stand for those of today as well.
        bare = (self.away(since > 0) > 55) & (c.get('source') != 'geosampa') if not newest else since == 0
        for a, b, y, until, w, special in sorted(self.streets, key=lambda s: s[2]):
            length = float(np.hypot(*(b - a)))
            if newest:  # beside a country road there are no rows of houses until the town comes
                y = max(y, float(self.look(self.reached, *(a + b) / 2)))
            if length < 6 or special or y > 1912 and not (y < (newest or 2010) and self.look(bare, *(a + b) / 2)):
                continue
            u = (b - a) / length
            v = np.array([-u[1], u[0]])
            angle = math.atan2(u[1], u[0])
            dense = 1 if y < 1840 else .9 if y < 1870 else .66
            # The outskirts were looser, with gardens between the houses.
            loose = min(1, max(.42, 1.35 - math.hypot(*((a + b) / 2 - middle)) / 13000))
            half = w / 2 + 1.6
            random = seeded('street', *a, *b)
            for side in (1, -1):
                # Behind the row on the street stand yard houses and kitchens, fewer with every row.
                for row, share in ((0, dense * loose), (1, dense * .62 * loose ** 2), (2, dense * .34 * loose ** 3)):
                    s = 1.0
                    while s < length - 4:
                        wide = random.uniform(5.2, 9.5)
                        deep = random.uniform(12, 19) if row == 0 else random.uniform(7, 12)
                        if newest:
                            if row:
                                break
                            wide, deep = random.uniform(8, 11.5), random.uniform(9, 14)
                            p = a + u * (s + wide / 2 + 1) + v * side * (half + 3.4 + deep / 2)
                            s += wide + random.uniform(2, 5)
                            luck = random.random(7)
                            if luck[0] < (.93 if y < 1990 else .8) and self.inside(*p):
                                waiting.append((row, y, until, *p, angle, u, v, wide, deep, luck))
                            continue
                        p = a + u * (s + wide / 2) + v * side * (half + (deep / 2 if row == 0 else 21 + (row - 1) * 14 + deep / 2))
                        s += wide + (.15 if y < 1870 else random.uniform(.3, 5))
                        luck = random.random(7)
                        if luck[0] > share or not self.inside(*p):
                            continue
                        waiting.append((row, y, until, *p, angle, u, v, wide, deep, luck))
        # Street fronts first, over the whole city, so that yards never push a house off its street.
        waiting.sort(key=lambda h: (h[0], h[1]))
        px, pz = self.spots(np.array([(h[3], h[4], h[5], h[8], h[9]) for h in waiting], float), .4)
        street = self.look(self.taken_up, px, pz).min(1)
        free = ~self.look(self.gardens, px, pz).any(1) & (self.look(self.land, px, pz).min(1) > .6) & ~np.isin(self.look(self.cover_map, px, pz), (COVER['pond'], COVER['beach'])).any(1)
        dry, later = self.look(self.wet, px, pz).max(1), self.look(since, px, pz)
        later = np.where(later > 0, later, NEVER).min(1)  # the first mapped building or tower on any part of it
        for (row, y, until, x, z, angle, u, v, wide, deep, luck), crossed, ok, stream, replaced in zip(waiting, street, free, dry, later):
            if not ok or crossed < y + 6:
                continue
            p = np.array([x, z])
            q = np.array([p + u * i + v * j for i in (-wide * .35, 0, wide * .35) for j in np.linspace(-deep * .42, deep * .42, 5)])
            g = grid(q)
            if taken[g].any() or not self.allowed(x, z, y, clear):
                continue
            taken[g] = True
            # Street dates are rough, but nobody built here before the town itself.
            first = max(founded, y - 10 + 26 * luck[1] + row * 12, stream + 2) if not newest else max(founded, y + 14 * luck[1] ** 1.6)
            open_land = newest or self.look(bare, x, z)
            last = min(until, crossed - 1, (replaced - 1 if replaced < NEVER else NEVER) if newest else NEVER if open_land and crossed == NEVER else self.ends(x, z, first, since, hills, luck[2]))
            fill = int(self.look(self.number, x, z)) if fills and self.look(self.cover, x, z) > .3 else 0
            if fill and self.city['fills'][fill - 1].get('dug'):
                last = min(last, fills[fill - 1] - 1)
            elif fill and self.city['fills'][fill - 1].get('park'):  # nobody builds in a park
                continue
            elif fill:
                first = max(first, fills[fill - 1] + 2)
            if last > first + 4 and (first < 1925 or open_land):
                floors = (1 if first < 1965 or luck[3] < .72 else 2) if newest else 1 if row or luck[3] < (.75 if first < 1750 else .35 if first < 1880 else .3) else 2 if luck[4] < .8 else 3
                # The ridge runs along the street: length is across the plot.
                out.append((x, z, angle, wide, deep, 1.1 + 3.1 * floors - .3 + .8 * luck[5], first, last, 0, int(1000 * luck[6])))
        return np.array(out, float)

    def towers(self, since, draw):
        """Blocks of flats where the map has none: `towers` lists [lon, lat, radius, share, from, to]. Along the streets there,
        one to every plot of a block that the dice say. They are drawn on `since`, so the houses before them make way."""
        out, have, near = [], np.array(since) > 0, []
        for lon, lat, r, share, begin, end in self.city.get('towers', []):
            x0, z0 = self.flat([lon, lat])[0]
            for a, b, y, until, w, special in self.streets:
                mid, length = (a + b) / 2, float(np.hypot(*(b - a)))
                if until < NEVER or length < 24 or math.hypot(mid[0] - x0, mid[1] - z0) > r:
                    continue
                u = (b - a) / length
                for side in (1, -1):
                    random = seeded('tower', *mid, side)
                    if random.random() > share:
                        continue
                    l, d = random.uniform(15, 24), random.uniform(14, 19)
                    x, z = mid + np.array([-u[1], u[0]]) * side * (w / 2 + 6 + d / 2)
                    row = (x, z, math.atan2(u[1], u[0]), l, d)
                    px, pz = self.spots(np.array([row]), -3)
                    if not self.inside(x, z) or self.look(have, px, pz).any() or any(math.hypot(x - i, z - j) < 27 for i, j in near) or (self.look(self.taken_up, px, pz) < NEVER).any() or self.look(self.gardens, px, pz).any() or (self.look(self.settled, px, pz) > 1995).any():
                        continue
                    first = begin + (end - begin) * random.random() ** .8
                    high = 3.1 * int(random.integers(9, 13 if first < 1985 else 22 if first < 2005 else 31))
                    draw.polygon(self.pixels(self.corners(*row, 3), self.surf), fill=float(first))
                    near.append((x, z))
                    out.append((*row, high, int(first), NEVER, 2, int(random.integers(0, 1000))))
        print('towers', len(out))
        return [np.array(out, float)] if out else []

    def climbed(self, f, x, z, rough=0):
        """The year in which a favela reached a place: the farther from where it began, the later."""
        starts = self.flat(f['start'])
        reach = max(np.min([np.hypot(*(p - s)) for s in starts]) for p in self.flat(f['polygon']))
        away = np.min([np.hypot(x - sx, z - sz) for sx, sz in starts], axis=0) / reach
        return f['from'] + (f['by'] - f['from']) * np.clip(away + rough, 0, 1) ** .7

    def favelas(self, m, year, since):
        """Settlements that climbed a hillside house by house from where they began. Mapped buildings inside get the years of
        that growth; between them small houses are invented. Returns the years and which buildings they are for."""
        found, self.crowded = [], []
        for f in self.city.get('favelas', []):
            im = Image.new('L', self.surf, 0)
            ImageDraw.Draw(im).polygon(self.pixels(self.flat(f['polygon']), self.surf), fill=1)
            inside = np.asarray(im) > 0
            def born(x, z):
                return self.climbed(f, x, z, .24 * dice(x, z, 'climb') - .12)
            pick = self.look(inside, m[:, 0], m[:, 1])
            found.append((born(m[pick, 0], m[pick, 1]), pick))
            step = 8.2
            low, high = self.flat(f['polygon']).min(0), self.flat(f['polygon']).max(0)
            x, z = (g.ravel() for g in np.meshgrid(np.arange(low[0], high[0], step), np.arange(low[1], high[1], step)))
            random = seeded('favela', f['name'])
            x, z = x + random.uniform(-1.6, 1.6, x.size), z + random.uniform(-1.6, 1.6, z.size)
            luck, lean = random.random((x.size, 5)), random.normal(0, .18, x.size)
            ok = self.look(inside, x, z) & (self.look(since, x, z) == 0) & (luck[:, 0] < f.get('dense', .8))
            x, z, luck, lean = x[ok], z[ok], luck[ok], lean[ok]
            n, first = x.size, born(x, z)
            # The slope sets the direction of a house, more or less.
            gz, gx = np.gradient(self.height, 2 * self.x1 / self.n)
            turn = np.arctan2(self.look(gx, x, z), -self.look(gz, x, z)) + lean
            floors = np.where(first < 1955, 1, 1 + np.searchsorted([.2, .62, .9], luck[:, 1]))
            rows = np.column_stack([x, z, turn, 5.5 + 3.1 * luck[:, 2], 5 + 2.6 * luck[:, 3], 2.9 * floors - .2 + .8 * luck[:, 4], first, np.full(n, NEVER), np.full(n, 3), np.floor(1000 * dice(x, z, 'roof'))])
            rows = rows[(self.look(self.taken_up, *self.spots(rows, .8)) == NEVER).all(1)]
            n = len(rows)
            self.crowded.append(rows)
            print(f['name'], int(pick.sum()), 'mapped and', n, 'invented houses')
        return found

    def allowed(self, x, z, year, clear):
        if self.look(self.land, x, z) < .75:
            return False
        if any(math.hypot(x - cx, z - cz) < r for cx, cz, r, a, b in clear):
            return False
        j, i = int((z / self.z1 + 1) / 2 * (self.m - 1)), int((x / self.x1 + 1) / 2 * (self.n - 1))
        i, j = min(max(i, 1), self.n - 2), min(max(j, 1), self.m - 2)
        slope = np.hypot(self.height[j, i + 1] - self.height[j, i - 1], self.height[j + 1, i] - self.height[j - 1, i]) / (4 * self.x1 / self.n)
        return slope < .42

    def ends(self, x, z, first, since, hills, luck):
        replaced = float(self.look(since, x, z))
        end = replaced if replaced > first + 5 else 1905 + 50 * luck
        for hx, hz, r, gone in hills:
            if math.hypot(x - hx, z - hz) < r * .95:
                end = min(end, gone - 1)
        return end

    # ---- trees
    def forest(self, since, invented):
        """The forest that covered everything, felled lot by lot; what is left of it; and the trees planted along the streets."""
        step, random = 23.0, seeded('forest')
        gx, gz = np.meshgrid(np.arange(-self.x1 + 20, self.x1 - 20, step), np.arange(-self.z1 + 20, self.z1 - 20, step))
        x, z = gx.ravel() + random.uniform(-9, 9, gx.size), gz.ravel() + random.uniform(-9, 9, gx.size)
        n, tall = x.size, random.uniform(13, 25, x.size)
        homes = Image.new('F', self.surf, NEVER)
        draw = ImageDraw.Draw(homes)
        for q in invented[np.argsort(-invented[:, 6])]:
            draw.polygon(self.pixels(self.corners(*q[:5], 3), self.surf), fill=float(q[6]))
        taken = np.minimum(np.array(homes), self.taken_up)
        built = (since > 0) & (since < NEVER)
        taken[built] = np.minimum(taken, since)[built]
        for k in self.city['landmarks']:
            if k.get('size') and k['kind'] in MARKED:
                here = self.within(k, np.column_stack([x, z, np.zeros((n, 3))]), 8) > 0
                j, i = ((z[here] / self.z1 + 1) / 2 * self.surf[1]).astype(int), ((x[here] / self.x1 + 1) / 2 * self.surf[0]).astype(int)
                taken[j, i] = np.minimum(taken[j, i], k['from'])
        lot, wood = self.look(self.lot_year, x, z), self.look(self.woods, x, z)
        ground = self.look(self.cover_map, x, z)
        # In what the maps show as wood today the first trees still stand, or others in their places.
        last = np.where(wood, NEVER, np.minimum(lot + random.uniform(0, 1.1, n), np.where(self.look(self.settled, x, z) < 1949, self.look(self.settled, x, z) - 1, NEVER)))
        last = np.minimum(last, self.look(taken, x, z) - 1)
        for lon, lat, r, start, _ in self.city.get('bare', []):
            bx, bz = self.flat([lon, lat])[0]
            last = np.where(np.hypot(x - bx, z - bz) < r + 5, np.minimum(last, start - 1), last)
        ok = (ground != COVER['pond']) | ~wood
        first = np.zeros(n)
        out = [np.column_stack([x * 2, z * 2, tall * 10, first, last])[ok & (last > 1900) & (random.random(n) < .96)]]
        # A few trees stay on the pastures and about the houses, and parks are planted later.
        park = (ground == COVER['park']) & ~wood
        new = np.where(park, np.maximum(self.look(np.where(self.settled < NEVER, self.settled, 1985), x, z) + 8, 1972) + random.uniform(0, 14, n), lot + random.uniform(4, 20, n))
        until = np.minimum(self.look(taken, x, z) - 1, np.where(park, NEVER, self.look(self.settled, x, z) - 1))
        keep = ~wood & (ground != COVER['pond']) & (random.random(n) < np.where(park, .5, np.where(self.look(self.water_away, x, z) < 45, .4, .012))) & (until > new + 4)
        out.append(np.column_stack([x * 2, z * 2, random.uniform(60, 120, n), new, until])[keep])
        # Maringá planted a tree before every plot.
        rows = []
        for a, b, y, end, w, _ in self.streets:
            length = float(np.hypot(*(b - a)))
            if end < NEVER or length < 10 or y > 2018 or self.look(self.settled, *(a + b) / 2) >= NEVER:
                continue
            u = (b - a) / length
            v = np.array([-u[1], u[0]])
            luck = seeded('shade', *a, *b)
            for side in (1, -1):
                for s in np.arange(luck.uniform(3, 12), length - 3, 15.0):
                    if luck.random() < .78:
                        rows.append((*(a + u * s + v * side * (w / 2 + .4)), luck.uniform(62, 98), max(y, 1949) + luck.uniform(2, 12), NEVER))
        rows = np.array(rows)
        free = (self.look(np.where(built, 0, 1), rows[:, 0], rows[:, 1]) > 0) & self.inside(rows[:, 0], rows[:, 1])
        # Not on a crossing street.
        free &= self.look(np.asarray(Image.fromarray((self.street_year < NEVER).astype('u1')).filter(ImageFilter.MinFilter(3))), rows[:, 0], rows[:, 1]) == 0
        rows[:, :2] *= 2
        out.append(rows[free])
        t = np.concatenate(out)
        t = t[np.lexsort((np.floor(t[:, 0] / 3000), np.floor(t[:, 1] / 3000)))]
        t.round().clip(-32768, 32767).astype('<i2').tofile(self.out / 'trees.bin')
        return t

    def trees(self, since, invented):
        if self.frontier:
            return self.forest(since, invented)
        # One to a cell of 20 m where there is slope or wild country, fewer in parks.
        step, random = 20.0, seeded('trees')
        gx, gz = np.meshgrid(np.arange(-self.x1 + 20, self.x1 - 20, step), np.arange(-self.z1 + 20, self.z1 - 20, step))
        x = gx.ravel() + random.uniform(-7, 7, gx.size)
        z = gz.ravel() + random.uniform(-7, 7, gx.size)
        height, cover = self.look(self.height, x, z), self.look(self.cover_map, x, z)
        ok = (self.look(self.land, x, z) > .9) & (cover != COVER['beach']) & (cover != COVER['pond'])
        gy, gxx = np.gradient(self.height, 2 * self.x1 / self.n)
        slope = self.look(np.hypot(gy, gxx), x, z)
        ok &= (slope < .95) & (cover != COVER['rock'])
        settled = self.look(self.settled, x, z).astype(float)
        built = (since > 0) | (self.street_map < 255)
        near = np.asarray(Image.fromarray((built * 255).astype('u1')).filter(ImageFilter.MaxFilter(7))) > 0
        free = ~self.look(near, x, z)
        park = cover == COVER['park']
        wild = free & ((height > 60 * self.high) | (slope > .25))
        last = np.where(wild, NEVER, np.where(park & free, NEVER, settled + random.uniform(-12, 10, x.size)))
        for f in self.city.get('favelas', []):
            im = Image.new('L', self.surf, 0)
            ImageDraw.Draw(im).polygon(self.pixels(self.flat(f['polygon']), self.surf), fill=1)
            last = np.where(self.look(np.asarray(im), x, z) > 0, seeded('felled', f['name']).uniform(f['from'], f['by'], x.size), last)
        # Nor do trees grow inside a building or on a runway.
        for k in self.city['landmarks']:
            if k.get('size') and k['kind'] in MARKED - {'viaduct', 'aqueduct'}:
                here = self.within(k, np.column_stack([x, z, np.zeros((x.size, 3))]), 12 if k['kind'] == 'camp' else 8) > 0
                last = np.where(here, np.minimum(last, np.floor(k['from']) - 1), last)
        # Nor in a street, a field, an airfield or a house.
        homes = Image.new('F', self.surf, NEVER)
        draw = ImageDraw.Draw(homes)
        for q in invented[np.argsort(-invented[:, 6])]:
            draw.polygon(self.pixels(self.corners(*q[:5], 1.5), self.surf), fill=float(q[6]))
        field = self.look(self.field_year, x, z)
        for taken in (self.look(self.taken_up, x, z), self.look(np.array(homes), x, z), field + np.where(field < NEVER, random.uniform(0, 6, x.size), 0)):
            last = np.where(taken < NEVER, np.minimum(last, taken - 1), last)
        for lon, lat, r, start, _ in self.city.get('bare', []):
            bx, bz = self.flat([lon, lat])[0]
            last = np.where(np.hypot(x - bx, z - bz) < r + 5, np.minimum(last, start - 1), last)
        ok &= self.look(self.wet, x, z) == 0
        fill = np.where(self.look(self.cover, x, z) > .2, self.look(self.number, x, z), 0)
        years = np.array([0] + [f['year'] + 4 for f in self.city['fills']], float)
        first = years[fill]
        # Low ground was a mosaic of scrub, mangrove and clearings.
        thick = np.where(height > 35 * self.high, .95, np.where(first > 0, .3, .55))
        # The view is mostly on the old city; far from it fewer trees make the same forest.
        hx, hz = self.flat(self.city['home']['at'])[0]
        thick = thick * np.clip(1 - (np.hypot(x - hx, z - hz) - 6500) / 8000, .24, 1)
        felled = self.look(self.felled, x, z) if self.city.get('replanted') else np.zeros(x.size)
        thick = np.where(felled > 0, .8, thick)
        ok &= (random.random(x.size) < thick) & (last > first + 5) & ~((first > 0) & ~park)
        tall = random.uniform(8, 15, x.size) * np.where(height > 60 * self.high, 1.15, .85)
        first = first.astype(float)
        # Where a wood was cut down and planted again, the older trees go and others stand in their places later.
        again = []
        for f in self.city.get('replanted', [])[:1]:
            # What is left stands together in a few groves.
            grove = self.look(self.ragged(1, 'groves'), x, z)
            cut = ok & (random.random(x.size) < felled * 1.6) & (grove < np.quantile(grove, f['share'])) & (last == NEVER)
            new = random.triangular(f['from'], f['from'] * .6 + f['by'] * .4, f['by'], x.size)
            again.append(np.column_stack([x * 2, z * 2, tall * 10, new, last])[cut])
            last = np.where(cut, random.uniform(*f['cut'], x.size), last)
        # Those of a garden, beside its paths.
        for g, here in self.grounds:
            if g['kind'] == 'garden':
                random = seeded('garden', g['name'])
                j, i = np.nonzero(here & (self.street_year == NEVER) & (self.plans == 0))
                pick = random.permutation(len(i))[:int(len(i) * self.cell ** 2 / 210)]
                n = len(pick)
                again.append(np.column_stack([((i[pick] + random.random(n)) / self.surf[0] * 2 - 1) * self.x1 * 2, ((j[pick] + random.random(n)) / self.surf[1] * 2 - 1) * self.z1 * 2, random.uniform(60, 130, n), g['from'] + random.uniform(-1, 2, n), np.full(n, NEVER)]))
        t = np.concatenate([np.column_stack([x * 2, z * 2, tall * 10, first, last])[ok], *again])
        t = t[np.lexsort((np.floor(t[:, 0] / 3000), np.floor(t[:, 1] / 3000)))]
        t.round().clip(-32768, 32767).astype('<i2').tofile(self.out / 'trees.bin')
        return t


def main(name):
    b, start = Builder(name), time.time()
    for step in ('ground', 'surface', 'houses'):
        getattr(b, step)()
        print(f'{step} {time.time() - start:.0f}s', flush=True)
    public = {k: v for k, v in b.city.items() if not k.startswith('_') and k not in ('peaks', 'favelas', 'farms', 'bare', 'level', 'drawn', 'built', 'tracks', 'airfield', 'fetchTiles', 'extract', 'extents', 'streets', 'lostStreets', 'clear', 'sea', 'datum', 'ponds', 'ages', 'smallest', 'points', 'late', 'towers', 'newest', 'groves')}
    if 'datum' in b.city:
        public['inland'] = True
    if 'replanted' in b.city:
        public['replanted'] = [{k: f[k] for k in ('cut', 'from', 'by')} for f in b.city['replanted'][:1]]
    public['grounds'] = [{'kind': g['kind'], 'from': g['from'], 'until': g.get('until', 9999)} for g in b.city.get('grounds', [])]
    if b.frontier:
        # From which year the lots about the town are fields; the country beyond the map follows.
        public['frontier'] = {k: b.frontier[k] for k in ('from', 'step', 'frost')}
    public['founded'] = min(e['year'] for e in b.city['extents'])
    (b.out / 'city.json').write_text(json.dumps(public, ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1])
