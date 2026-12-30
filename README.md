# Open-World-Car-Game

Corsavane, an open-world 3D driving and racing game that runs in a phone browser. Built with Three.js and Vite.

87 fictional cars (8 of them Formula and GT circuit cars, 28 made for one map each: four per map, with tyres and springs chosen for its ground), nine maps, 107 events, traffic, police, weather, day and night, a garage with paint, parts and tuning, and saved progress. Controls: touch, keyboard and gamepad.

## Run it

Needs Node 22 or newer.

```sh
npm install
npm run dev      # http://localhost:5199
npm run build    # writes the finished site to dist/
```

## Where things are

| Folder | What it holds |
| --- | --- |
| `src/world` | Maps, roads, terrain, sky, buildings, trees |
| `src/sim` | Car physics, traffic, rivals, police, pedestrians |
| `src/cars` | Car list, models, paint and materials |
| `src/game` | Menus, races, cameras, effects, input, saves |
| `src/audio` | Engine and effect sound mixing |
| `public` | Car models, sounds, textures, pictures |
| `tools` | Scripts that built the assets, and tests |

Tests: `node tools/testphys.mjs`, `node tools/testdrift.mjs`, `node tools/testrace.mjs <map>`.

Ground and collision checks: `node tools/testclimb.mjs [map] [cars]` (drives up hillsides and reports how far the ground ever gets above the wheels), `node tools/testslope.mjs` (every car on perfect slopes: climbing, stalling, sliding back), `node tools/testsolid.mjs [map] [cars]` (rams boulders and cliffs).

The road mesh and the physics share one height function: `Layout.ground()` with the edge profile `SKIRT` in `src/world/layout.js`. Change the shape of a road there, never in one place only.

`car.html` and `glb.html` are development viewers. `glb.html` can also show reference models from `public/dev`, which are not in this repository.

Climb test: `node tools/testcrawl.mjs "<cars>" "[event name]" [drive mode] [map]` drives the rock trails and reports time, back-offs and resets.

## Off-road driving

Skarnfell is the snow map: packed snow, deep powder and lake ice are separate surfaces (`src/sim/vehicle.js`, ids 10 to 12), and every off-road car gets winter tyres there. Snow tests: `node tools/testsnow.mjs [cars]`. Snow drawing and tyre tracks: `src/world/snow.js`. The ten climbing hills (Level 1 to 10) and four wild mountains are the `LV` table in `src/world/maps.js`; their signs are in `src/world/levels.js`.

Levels 7 to 10 are climbing walls (`src/world/wall.js`), because a height map cannot hang over. A wall is a side-view curve pulled 26 m wide. The car is simulated on the same strip rolled out flat, with gravity turned by the angle of the rock under it (`mount`, `swap`, `world_` in `src/sim/vehicle.js`), and is then turned on to the real curve for drawing, camera, race progress and replay. Steepest rock: Level 7 84°, Level 8 86°, Level 9 124°, Level 10 163° (90° is vertical, 180° a flat ceiling). Test: `node tools/testwall.mjs all`.

Police (`src/sim/police.js`): eight stars. Off the road the pursuit is taken over by a four-wheel drive (`src/cars/rover.js`) that climbs slowly in low gears, also up the walls. After an escape at eight stars the police keep the colour of the car until the player is caught.

The first screen offers Continue, New game, Load game and Play offline. Save slots are in `src/game/saves.js`; the offline copy is `src/core/offline.js` with `public/sw.js`, and the build writes its file list. Upgrades are free.

New cars: add a line to `src/cars/specs.js` and to `tools/blender/cockpits.py`, then `sh tools/cars.sh <python with bpy> <work folder> <car id>` and `node tools/calibrate.mjs <car id>`. `home` names the map a car is made for, `fit` multiplies its grip per ground, `like` borrows the build of a related car. Traffic lanes: `node tools/testtraffic.mjs`.

Ironspine is the rock climbing map: 11.5 km square, twenty climbing mounts up to 320 m high, a slot canyon and a rim road, each mount with marked ways up and down. The other maps are 5.4 to 6.1 km square.

Monteverro is the Grand Prix circuit: a 5.1 km lap with eleven corners, kerbs, gravel traps, pits, grandstands and floodlights. `src/world/track.js` holds the plan and the one rule for what lies where; the picture (`src/world/circuit.js`) and the tyres (`src/world/layout.js`) both use it.

Corsavane Straight is one straight road that never ends, with bumper rails, trees and timers for 0 to 10, 0 to 100 and so on that start by themselves. The world repeats every 3,072 m and the car is moved back by exactly that much, so the seam cannot be seen (`src/world/wrap.js`, `src/world/strip.js`, `src/game/meter.js`).

The four wheel drive cars have a drive selector, top left, or `N` and `J` on a keyboard:

| Mode | Drive front/rear | Gearing | Centre | Off the gas on a steep hill |
| --- | --- | --- | --- | --- |
| 2H | 0/100 | high | open | runs away; slides from about 14° of packed snow even with the brake on |
| 4H | 50/50 | high | open | runs away; slides from about 18° of packed snow even with the brake on |
| 4HLc | 50/50 | high | locked | slightly held back; slides from about 28° of packed snow |
| 4LL (up to 30 km/h) | 50/50 | low, x2.72 | open | slows to a stop and holds |
| 4LLc (up to 18 km/h) | 50/50 | low, x2.72 | locked, axles too | slows hard and holds; slips above about 42° of packed snow |
| 4LLcc (up to 12 km/h) | 50/50 | crawler, x3.94 | locked, axles too | most grip and brakes; holds and climbs 60° on any ground, with a 1 in 88 chance per second of one short slip while climbing something steep |
| 4LLccc (up to 9 km/h) | 50/50 | crawler, x4.9 | locked, axles too | claws itself to the rock at any angle, upside down too, with a short slip about every 22 seconds on a wall |

The numbers are in `RANGE` in `src/sim/vehicle.js`. Low gears can only be picked below 40 km/h. The car never changes mode by itself. On a hill the brake holds the car; tap it twice to reverse.

Every car can also shift by hand and hold a chosen speed (two rows, top left). Those rows and the mini map can be switched in Settings, Driving.

Stress test: `node tools/testfuzz.mjs [maps] [cars] [seconds] [seed]` drives every car on every map with random hands on the controls.

Hill tests: `node tools/testhill.mjs [cars] [surface] [degrees]` on perfect slopes, `node tools/testhold.mjs [cars] [modes]` on the rock map, `node tools/testslide.mjs [cars] [modes]` for the steepest hill each mode holds with the brake down.

## Performance readout

Shows frame rate, pixel ratio, canvas and 3D size, slip, load and suspension travel for each wheel, and the state of the sound. Turn it on in any of these ways: the ••• button then the gauge, Settings then Graphics then Performance readout, F3 on a keyboard, or `#debug` at the end of the address.

## Known limits

- Frame rate has not been measured on a real phone. Settings, Graphics, Quality has Automatic, Low, High and Ultra. On a Mac there is also Mac Performance (60 FPS), which Automatic picks there: the 3D picture at 85% of the screen's pixels (at most as many as 2560x1440), 2x edge samples, one 2048 shadow map, traced wet reflections at half size. Render Scale (75%, 85%, 100%) sets the share of pixels by hand.
- Tilt steering needs a host that allows the motion sensor.
- It is not installable as an app yet.

## Credits and licences

The makers, cars, places and events are fictional. No real manufacturer has licensed or endorsed this game. Several sounds, textures and model parts are other people's work under CC BY, CC BY-SA, CC0, MIT or OFL terms. They are listed in [`src/game/credits.js`](src/game/credits.js) and in the game's credits screen. Keep those credits with any copy.

## The glass concept car

Ohm Zero is generated by `tools/blender/concept.py` (body, cabin, steering bar) and `tools/blender/glasswheel.py` (the Glass Turbine wheels), then packed with `tools/pack.mjs` and `tools/packcab.mjs`. Its size is in `tools/blender/concept.json` and must match `src/cars/specs.js`.
