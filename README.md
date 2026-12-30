# Cities through time

A bird's-eye 3D view of a city that can be moved through its history. Three so far: Rio de Janeiro and São Paulo, 1530–2026, and Maringá, 1920–2026.

```sh
npm install
npm run dev        # http://localhost:5173, ?year=1711 opens a year, &view=lon,lat,distance,bearing,pitch a view, &lang=pt a language, &city=saopaulo or &city=maringa a city
npm test           # checks on the built data
npm run build      # static site in dist/
```

Without a year in the address, a city opens where its `span` begins: 1530 for Rio and São Paulo, 1920 for Maringá.

Every push to `main` goes to the VPS (`.github/workflows/deploy.yml`, as in nahero-front): the site is tested and built into an image of nginx (`Dockerfile`), pushed to `ghcr.io/rakoski/historiaurbana`, and restarted over SSH on `127.0.0.1:3010`, where the web server of the VPS has to pass its domain on. The environment `historiaurbana` of the repository needs the secrets `VPS_HOST`, `VPS_USER`, `VPS_PORT` and `SERVER_SSH_KEY`.

**Donations.** Pix needs no server: the code is written in the page (`src/pix.ts`, where the receiver stands). Card payments go to payment pages of Stripe, on the same account as nahero-back; `STRIPE_API_KEY=sk_live_... node scripts/stripe_links.mjs` makes them once and writes their addresses to `src/stripe.json`. The key is not kept. Until the live addresses are there, the public site offers only Pix.

The built data of all cities is in `public/cities`, so the steps below are only needed after changing a definition.

## Moving through time

- **By event** (the default) flies to an event and stays there until you move on, with Play, › or the list.
- **By year** starts the years running, one a second at 1× and four at 4×, without a stop. The cards of the events pass by; Pause keeps one. **By event** then goes to the event on screen, or the last one before that year.
- **− / +** (also on the keyboard) go from ¼× to 4×. `[` and `]` step through the events; the Events button lists them.

- **Show event card** switches the card off for good, or on again; the events themselves go on. On a phone the card is small and scrolls, and ☰ holds the other buttons.
- An event's own music plays only in the year of that event.
- **City** (the first list at the top) opens another city in the year on screen. The year is kept in the address, so a reload, a copied link and the Back button open in it too.

## How it works

| Part | Does |
|---|---|
| `cities/<id>/city.json` | Everything known about a city: bounds, landfill, removed hills, extent by year, special and lost streets, landmarks, effects |
| `cities/<id>/events.json` | The events of a city, in order. `"show": false` hides one |
| `scripts/fetch_city.py <id>` | Downloads OpenStreetMap and elevation to `data/raw` (git-ignored); with `"source": "geosampa"` the survey of São Paulo in place of OpenStreetMap (`scripts/geosampa.py`) |
| `scripts/build_city.py <id>` | Makes the grids, houses and trees in `public/cities/<id>` (needs Python with numpy and Pillow, and scipy for a city with a `frontier`) |
| `scripts/check_moves.mjs [<id>]` | Runs every scene with people or vehicles on the built city and ends with an error if they go through houses, water or land, or if cars drive where no street is drawn; with `--routes` it first leads such marches round the houses, in `along` of both city files |
| `scripts/fetch_region.py <id>`, `scripts/build_region.py <id>` | The same for the wider maps under `regions`: relief, and railways found along the tracks of OpenStreetMap |
| `src/region.ts` | The regional maps: railways that grow by year, gold roads, rivers and the canoes on them, sea routes, seats of government |
| `src/city.ts` | Loads a city; ground height for any year |
| `src/land.ts` | Ground, water, streets and fields, coloured on the graphics card |
| `src/crowd.ts` | Houses and trees, each with a first and last year |
| `src/landmarks.ts` | One small model builder per `kind` of landmark |
| `src/effects.ts` | Fire, gunfire and dust, listed under `effects` in the city file |
| `src/assembled.ts`, `src/daylight.ts` | The Maracanã and Christ the Redeemer in pieces that put themselves together, and the days and nights that pass meanwhile (`timelapse` on an event) |
| `src/music.ts`, `public/sound/` | The music and the sounds of battle, all in the manner of a 16-bit game, listed with their makers, and sound files of your own |
| `scripts/cut_sound.py` | Cuts recordings from their sources, for `scripts/snes.py` |
| `scripts/snes.py` | Makes everything in `public/sound/` as the sound chip of a Super Nintendo would: `all` at once, `play` one piece from its notes in `docs/scores/`, or `treat` a recording of your own |
| `src/people.ts` | Builders, crowds, marches, boats, fleets, trains, trams, cars and cable cars, also from `effects` |
| `scripts/fetch_sources.py` | Downloads the sources in `docs/sources/list.tsv` that are missing |
| `src/i18n.ts` | Languages and every text of the interface |

Every object carries the years of its life. The graphics card compares them with the year on the timeline.

## Choosing the events

Open `cities/<id>/events.json`. Each event begins with `"show": true`; change it to `false` and the event leaves the site but stays in the file. While `npm run dev` runs, the page reloads by itself when the file is saved. Nothing has to be built again. Buildings and effects belong to the map, so they stay.

`"music"` names what plays on arrival, in place of the background: `turcs`, `corte` or `imperial`. `"sound"` adds a fight: `swords`, `muskets` or `guns`. Add or remove either line as you like. Cannon that are seen to fire on the map are heard in any case.

## Your own sound file

Put a file named after a tune in `local/music/`, such as `maracana-music.mp3`, `cristo-music.mp3`, `brejeiro-music.mp3` or `imperial-music.mp3` (or ogg, m4a, wav, flac), and restart `npm run dev`. It replaces the recording of the site. The Maracanã has no music without such a file. The files for the Maracanã and the Christ play during the building, from its beginning and again while the building lasts. If the file cannot be loaded, the building goes on in silence and the file is tried again the next time. Git ignores the folder, so the file stays off the repository and outside its licence. `npm run build` does copy it into `dist`: leave it out of a build that you publish unless you may share it.

## Adding a city

1. Write `cities/<id>/city.json`, using Rio's as the example. Start with `bounds`, `sea` (points in open water; `[]` for an inland city) and `extents`. São Paulo's shows what an inland city needs besides: `datum` (the level of its rivers), `ponds`, and `fills` with a `line` for an old river bed and `dug` for the canal that took its place. `late` keeps a garden or farm free until its year, a street with `ahead` is there before the town reaches it, and `ages` and `smallest` say when mapped buildings went up and which are left out. `farms` names known estates (the other farms are invented), `tracks` old country roads, `grounds` gardens, graveyards and small streams with years of their own, `level` and `airfield` what must be flat, `bare` places kept free of everything, `drawn` mapped buildings that have a model, and `built` the years of mapped buildings that are known. A street with a `line` is one that OpenStreetMap lacks. For a town cut out of the forest, as Maringá was, `frontier` clears the forest lot by lot between streams and ridges, plants coffee, kills it in the year of `frost` and sows soya after it; `wooden` gives the early houses planks, `groves` are woods that the map lacks, and `towers` and `newest` say where invented blocks of flats and detached houses stand. The random numbers of the build belong to places, so a change moves houses only near it.
2. `npm run city:fetch <id>`, then `npm run city:build <id>` (about two minutes for Rio). For a large city name a regional file of OpenStreetMap as `extract`, for example from [download.bbbike.org](https://download.bbbike.org/osm/bbbike/); without one the public Overpass servers are asked, which is slow. After every build run `npm run city:check <id>` (under a minute a city): it finds people and vehicles that now go through houses. `npm run city:check <id> -- --routes` leads the marches round them.
3. Add it to `public/cities/index.json` and open `?city=<id>`.
4. Add landmarks, and the events in `cities/<id>/events.json`. A new sort of building needs a builder in `src/landmarks.ts`.

An event must cite a source (`title`, `url`, `primary` for a primary source) or carry a `review` note, and every text needs every language, as `{"en": …, "pt": …}`. The tests enforce both, and that no two events are more than 25 years apart. An event with `region` is shown on that regional map, and the distance of its view is then in kilometres. An event with `since` starts at that year and runs up to its own, so that the building work is seen. What was read for each city is in `docs/sources.md`, with copies in `docs/sources/` (third-party works: check their licences before publishing the repository).

To add a language, add it in `src/i18n.ts`; `npm test` then names the city texts that lack it.

## What is certain

- **Mapped:** today's coast, streets, buildings (about half with a recorded height) and ground levels.
- **Interpreted:** old shorelines, removed hills, extents and lost streets. Drawn by hand and approximate. To improve them, georeference old maps (for example in QGIS) and trace over them.
- **Railways:** today's track, with disused lines where OpenStreetMap has them; three short stretches without a track are drawn straight. Years are known for the stations named in the city file and spread evenly between them. Old roads and sea routes are approximate.
- **Outskirts:** Niterói, the northern suburbs, Ilha do Governador and São Conrado grow by rough dates, not from old maps. Where OpenStreetMap has streets but no buildings, invented houses stand there today too.
- **Invented:** every person, boat, scaffold and vehicle that moves, ordinary earlier houses, trees, farms with their fields, houses and tracks, and the construction years of ordinary buildings.

Data: © OpenStreetMap contributors, ODbL (the derived files in `public/cities` fall under it too); Terrain Tiles on AWS.
The site's icon is the city at sunset from Google's [Noto Emoji](https://github.com/googlefonts/noto-emoji) (images Apache 2.0, font SIL OFL 1.1).
imagineRio is not used: its terms allow only private, non-commercial use and no automated collection.
