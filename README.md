# Open-World-Car-Game

Solvane, an open-world 3D driving and racing game that runs in a phone browser. Built with Three.js and Vite.

50 fictional cars, five maps, 58 events, traffic, police, weather, day and night, a garage with paint, parts and tuning, and saved progress. Controls: touch, keyboard and gamepad.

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

`car.html` and `glb.html` are development viewers. `glb.html` can also show reference models from `public/dev`, which are not in this repository.

## Known limits

- Frame rate has not been measured on a real phone. If it stutters, set Graphics to Low.
- Tilt steering needs a host that allows the motion sensor.
- It is not installable as an app yet.

## Credits and licences

The makers, cars, places and events are fictional. No real manufacturer has licensed or endorsed this game. Several sounds, textures and model parts are other people's work under CC BY, CC BY-SA, CC0, MIT or OFL terms. They are listed in [`src/game/credits.js`](src/game/credits.js) and in the game's credits screen. Keep those credits with any copy.
