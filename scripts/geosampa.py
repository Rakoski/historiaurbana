"""The open data of the municipality of São Paulo (GeoSampa, CC BY-SA 4.0), written in the form Overpass gives, so that
build_city.py need not know where a city comes from. Used by fetch_city.py for a city file with "source": "geosampa".

  streets    classificacao_viaria_cet: names in capitals without accents, such as "AV PAULISTA"
  buildings  edificacao: every one with its measured height
  lakes      massa_d_agua: rivers and lakes
  green      parks and squares
  spots      ponto_cotado: surveyed heights of the ground
"""
import gzip, json, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

SERVER = 'https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs'
CLASSES = {'VTR': 'trunk', 'Arterial': 'primary', 'Coletora': 'tertiary', 'Local': 'residential', 'Rodovia': 'trunk', 'Vias de pedestre': 'pedestrian'}
KINDS = {'TN': {'tunnel': 'yes'}, 'VD': {'bridge': 'yes'}, 'PTE': {'bridge': 'yes'}, 'ELEV': {'bridge': 'yes'}, 'EL': {'bridge': 'yes'}}


def ask(layer, box, fields='', where=''):
    """All features of a layer that touch the box (west, south, east, north), page by page."""
    w, s, e, n = box
    query = {'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': f'geoportal:{layer}', 'outputFormat': 'application/json',
             'srsName': 'EPSG:4326', 'count': 10000, 'sortBy': 'cd_identificador_hidrografia_poligono' if layer == 'massa_d_agua' else 'cd_identificador'}
    shape = 'ge_multipoligono' if layer in ('pde_parque_municipal', 'GEOSAMPA_v_praca_largo') else 'ge_linha' if layer == 'classificacao_viaria_cet' else 'ge_ponto' if layer == 'ponto_cotado' else 'ge_poligono'
    query['cql_filter'] = f"BBOX({shape},{w},{s},{e},{n},'EPSG:4326')" + (f' AND {where}' if where else '')
    if fields:
        query['propertyName'] = f'{shape},{fields}'
    found = []
    while True:
        query['startIndex'] = len(found)
        request = urllib.request.Request(SERVER + '?' + urllib.parse.urlencode(query), headers={'User-Agent': 'historical-city-builder/0.1', 'Accept-Encoding': 'gzip'})
        for attempt in range(6):
            try:
                with urllib.request.urlopen(request, timeout=90) as answer:
                    raw = answer.read()
                    page = json.loads(gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw)
                break
            except Exception as error:
                print(layer, 'retry', attempt + 1, str(error)[:90], flush=True)
                time.sleep(3 + 5 * attempt)
        else:
            raise SystemExit(f'could not download {layer}')
        found += page['features']
        if len(page['features']) < query['count']:
            return found


def points(line):
    return [{'lon': round(p[0], 7), 'lat': round(p[1], 7)} for p in line]


def polygons(shape):
    return [] if not shape else shape['coordinates'] if shape['type'] == 'MultiPolygon' else [shape['coordinates']]


def lines(shape):
    return [] if not shape else shape['coordinates'] if shape['type'] == 'MultiLineString' else [shape['coordinates']]


def fetch(raw, b):
    whole = b['west'], b['south'], b['east'], b['north']

    def save(name, elements):
        part = raw / (name + '.part')
        part.write_text(json.dumps({'elements': elements}, ensure_ascii=False))
        part.rename(raw / f'{name}.json')
        print(name, len(elements), flush=True)

    def streets():
        out = []
        for f in ask('classificacao_viaria_cet', whole):
            p = f['properties']
            tags = {'highway': CLASSES.get(p['dc_tipo_classificacao_viaria'], 'residential'), 'name': ' '.join((p['nm_logradouro_completo'] or '').split()), 'class': p['dc_tipo_classificacao_viaria']}
            tags |= KINDS.get(p['cd_tipo_logradouro'], {})
            out += [{'id': p['cd_identificador'], 'tags': tags, 'geometry': points(line)} for line in lines(f['geometry'])]
        save('streets', out)

    def lakes():
        save('lakes', [{'type': 'relation', 'id': f['properties']['cd_identificador_hidrografia_poligono'], 'tags': {'natural': 'water', 'name': f['properties']['nm_acidente']},
                        'members': [{'role': 'inner' if i else 'outer', 'geometry': points(ring)} for i, ring in enumerate(rings)]}
                       for f in ask('massa_d_agua', whole) for rings in polygons(f['geometry'])])

    def green():
        save('green', [{'id': f['properties']['cd_identificador'], 'tags': {'leisure': 'park', 'name': f['properties'].get('nm_parque') or f['properties'].get('nome')}, 'geometry': points(rings[0])}
                       for layer, where in (('pde_parque_municipal', "tx_tipo_situacao_projeto='Existente'"), ('GEOSAMPA_v_praca_largo', 'area_metro>400')) for f in ask(layer, whole, where=where) for rings in polygons(f['geometry'])])

    def spots():
        save('spots', [{'at': f['geometry']['coordinates'][:2], 'height': f['properties']['cd_altitude']} for f in ask('ponto_cotado', whole, 'cd_altitude') if f['geometry']])

    def buildings(cell):
        i, j = cell
        w, s = b['west'] + (b['east'] - b['west']) * i / SIDE, b['south'] + (b['north'] - b['south']) * j / SIDE
        box = w, s, w + (b['east'] - b['west']) / SIDE, s + (b['north'] - b['south']) / SIDE
        save(f'buildings-{i}-{j}', [{'id': f['properties']['cd_identificador'], 'tags': {'height': str(f['properties']['qt_altura_edificacao'] or '')}, 'geometry': points(rings[0])}
                                   for f in ask('edificacao', box, 'cd_identificador,qt_altura_edificacao', 'qt_area_projecao_beiral>25') for rings in polygons(f['geometry'])])

    SIDE = 8
    jobs = [(name, call) for name, call in (('streets', streets), ('lakes', lakes), ('green', green), ('spots', spots))]
    jobs += [(f'buildings-{i}-{j}', lambda cell=(i, j): buildings(cell)) for i in range(SIDE) for j in range(SIDE)]
    if not (raw / 'coast.json').exists():
        save('coast', [])
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda job: job[1](), [j for j in jobs if not (raw / f'{j[0]}.json').exists()]))
