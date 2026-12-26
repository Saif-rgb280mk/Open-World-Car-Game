# Open-World-Car-Game

Solvane, an open-world 3D driving and racing game that runs in a phone browser. Built with Three.js and Vite.

50 fictional cars, six maps, 81 events, traffic, police, weather, day and night, a garage with paint, parts and tuning, and saved progress. Controls: touch, keyboard and gamepad.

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

Climb test: `node tools/testcrawl.mjs "<cars>" "[event name]" [drive mode]` drives the rock trails and reports time, back-offs and resets.

## Off-road driving

Ironspine is the rock climbing map: 8.4 km square, eleven climbing mounts, each with marked ways up and down. The other maps are 5.4 km square.

The four wheel drive cars have a drive selector, top left, or `N` and `J` on a keyboard:

| Mode | What it does |
| --- | --- |
| 2H | Rear wheels only |
| 4H | All four wheels, for normal driving |
| 4HLc | All four, centre locked |
| 4LL | Low gears: slow and strong |
| 4LLc | Low gears, everything locked: most grip on rock |

Low gears can only be picked below 40 km/h. On Ironspine the game picks a mode itself until you touch the selector. The mini map is off by default: Settings, Driving, Mini map.

## Performance readout

Shows frame rate, pixel ratio, canvas and 3D size, slip, load and suspension travel for each wheel, and the state of the sound. Turn it on in any of these ways: the ••• button then the gauge, Settings then Graphics then Performance readout, F3 on a keyboard, or `#debug` at the end of the address.

## Known limits

- Frame rate has not been measured on a real phone. Settings, Graphics, Quality has Automatic, Low, High and Ultra.
- Tilt steering needs a host that allows the motion sensor.
- It is not installable as an app yet.

## Credits and licences

The makers, cars, places and events are fictional. No real manufacturer has licensed or endorsed this game. Several sounds, textures and model parts are other people's work under CC BY, CC BY-SA, CC0, MIT or OFL terms. They are listed in [`src/game/credits.js`](src/game/credits.js) and in the game's credits screen. Keep those credits with any copy.
