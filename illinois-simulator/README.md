# Illinois Simulator

A walkable, 1:1 University of Illinois Urbana-Champaign campus in the browser, built from OpenStreetMap. Inspired by [stanfordsimulator.com](https://stanfordsimulator.com).

Live at <https://victorliwentao.github.io/illinois-simulator/>.

Unofficial fan project, not affiliated with the University of Illinois.

## What's in it

- **The campus at real scale**: about 1,360 buildings with heights and roof shapes from OpenStreetMap, roads, paths, the Boneyard Creek, about 2,300 mapped trees, crosswalks, lamps, benches, bike racks and parked cars. Window styles change with the building type, and lit windows go dark as the night goes on.
- **Landmarks**: the Alma Mater, Altgeld's chime tower (climb it and ring the bells), the porticos of Foellinger Auditorium and the Illini Union, the Hallene Gateway, Memorial Stadium, the State Farm Center and the Morrow Plots corn.
- **Live Champaign time**: the sun sits where it does in Urbana right now. Seasons and weather can be set or left to match today.
- **Things to do**: ride the 22 Illini between 12 stop locations, play a class day (reach five real classrooms on time and get a GPA), find 32 landmarks with fact cards, work through a 24-item bucket list and three daily challenges, befriend squirrels, find public art and eat on Green Street.
- **Tools**: a minimap and full map with waypoints, photo mode, first-person view, character customization, touch controls on phones. Progress is saved in the browser.
- **Links to landmarks**: add a landmark id to the address to start there, for example `#alma`, `#chimes`, `#morrow` or `#stadium` (Map › Link to this spot copies one).

Live multiplayer and the AI guide "Ask Alma" use Claude's artifact runtime, so they only switch on in the version hosted on claude.ai. Here those parts are hidden and everything else works.

## Controls

`WASD` move · `Shift` run · `Space` jump · `B` bike · `E` interact · drag to look · scroll to zoom · `M` map · `J` bucket list · `C` class day · `P` photo · `V` first person · `G` wave · `H` hide HUD · `Esc` menu

## Data

`campus.json` is derived from OpenStreetMap data, © OpenStreetMap contributors, and is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/). The 22 Illini loop links real stop locations by shortest road paths; it is not MTD's actual route or timetable. Landmark facts were written for this project.

## Files

- `index.html`: the whole game (Three.js r158 from cdnjs), written by the build script.
- `campus.json`: buildings, areas, road and path graphs, trees, stops and points of interest, delta-encoded in decimetres.
- `scripts/src/`: the page source: `template.html`, `style.css` and the JS modules, joined in name order.
- `scripts/build.py`: writes `index.html` from `scripts/src`. Run `python3 scripts/build.py`.
- `scripts/fetch_osm.sh` and `scripts/process.py`: rebuild `campus.json` from OpenStreetMap. Run `bash scripts/fetch_osm.sh raw && python3 scripts/process.py raw campus.json`.
- `og.png`: the link preview.
