# UIUC Simulator

A walkable, 1:1 University of Illinois Urbana-Champaign campus in the browser, rebuilt from OpenStreetMap and USGS LiDAR. Inspired by [stanfordsimulator.com](https://stanfordsimulator.com).

Live at <https://victorliwentao.github.io/uiuc-simulator/>. (The old `/illinois-simulator/` link redirects here.)

Unofficial fan project, not affiliated with the University of Illinois.

## What's in it

- **Measured, not guessed**: 101,972,922 laser returns from the USGS 3D Elevation Program set the roof height of 1,301 buildings and locate 9,453 individual tree crowns, each placed where it stands with its measured height and spread.
- **Realistic rendering** (three.js r170): physically based materials, a Preetham daylight sky with a moving cloud deck, image-based lighting from that sky, soft sun shadows, bloom, MSAA and a filmic tone curve. The sun sits where it does over Urbana right now.
- **Buildings**: textured brick, limestone, concrete and siding; reflective glass with parallax rooms behind each window; stone sills and lintels, parapets, eaves and soffits; lit windows that follow a night-time schedule.
- **Trees and ground**: five procedurally grown tree types (round, vase, conifer, ornamental) with leaf-card crowns, wind and four seasons (bare twigs in winter, blossom in spring); grass blades around you; textured lawns, asphalt, sidewalks and pavers; wet puddles in rain and drifting, sparkling snow in winter; ground occlusion around walls and under canopies.
- **Landmarks**: the Alma Mater, Altgeld's chime tower (climb it and ring the bells), the porticos of Foellinger Auditorium and the Illini Union, the Hallene Gateway, Memorial Stadium, the State Farm Center and the Morrow Plots corn.
- **Things to do**: ride the 22 Illini between 12 stop locations, play a class day (reach five real classrooms on time and get a GPA), find 32 landmarks with fact cards, a 24-item bucket list and three daily challenges, squirrels, public art, Green Street food.
- **Tools**: minimap and full map with waypoints, photo mode, first-person view, character customization, touch controls, three quality levels (Settings).
- **Links to landmarks**: add a landmark id to the address to start there, for example `#alma`, `#chimes`, `#morrow` or `#stadium`.

Live multiplayer and the AI guide "Ask Alma" use Claude's artifact runtime, so they only switch on in the version hosted on claude.ai. Here those parts are hidden and everything else works.

## Controls

`WASD` move · `Shift` run · `Space` jump · `B` bike · `E` interact · drag to look · scroll to zoom · `M` map · `J` bucket list · `C` class day · `P` photo · `V` first person · `G` wave · `H` hide HUD · `Esc` menu

## Data

- `campus.json` is derived from OpenStreetMap data, © OpenStreetMap contributors, under the [Open Database License](https://opendatacommons.org/licenses/odbl/).
- Building heights and trees come from USGS 3DEP LiDAR (`IL_8County_PlusChampaign_B3_QL1_2019`, public domain), read from the public EPT tiles on AWS.
- The 22 Illini loop links real stop locations by shortest road paths; it is not MTD's actual route or timetable. Landmark facts were written for this project.

## Files

- `index.html`: the whole game, written by the build script. three.js r170 loads as ES modules from jsDelivr.
- `campus.json`: buildings (with LiDAR heights in `lh`), areas, road and path graphs, trees (LiDAR crowns in `ltrees`), stops and points of interest, delta-encoded in decimetres.
- `tex/`: procedural textures (WebP), made by `scripts/textures.py`.
- `scripts/src/`: page source: `template.html`, `style.css` and the JS modules, joined in name order. Run `python3 scripts/build.py`.
- `scripts/fetch_osm.sh`, `scripts/process.py`: rebuild `campus.json` from OpenStreetMap.
- `scripts/lidar/`: `ept_plan.py` picks the EPT tiles over campus, `lidar_grid.py` downloads and rasterises them into 1 m grids, `lidar_features.py` measures buildings, finds tree crowns and merges both into `campus.json`.
- `og.jpg`: the link preview.
