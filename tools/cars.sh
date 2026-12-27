#!/bin/sh
# builds cars from src/cars/specs.js into public/cars: sh tools/cars.sh <python with bpy> <work folder> id [id...]
set -e; P=$1; W=$2; shift 2; mkdir -p "$W/raw" "$W/cab" "$W/log"
node --input-type=module -e "import { CARS, TRAFFIC } from './src/cars/specs.js'; import fs from 'fs'; fs.writeFileSync('$W/cars.json', JSON.stringify([...CARS, ...TRAFFIC]))"
export W P; printf '%s\n' "$@" | xargs -P "${JOBS:-3}" -I{} sh -c '
  "$P" tools/blender/fleet.py "$W/cars.json" "$W/raw" {} > "$W/log/{}.txt" 2>&1; "$P" tools/blender/mirrors.py "$W/raw/{}.raw" >> "$W/log/{}.txt" 2>&1
  case {} in f1*|formula) "$P" tools/blender/driver.py "$W/raw/{}.raw" >> "$W/log/{}.txt" 2>&1;; esac
  "$P" tools/blender/cab.py "$W/cars.json" "$W/raw" "$W/cab" {} >> "$W/log/{}.txt" 2>&1; node tools/pack.mjs "$W/raw" public/cars {}; node tools/polish.mjs public/cars {}; node tools/packcab.mjs "$W/cab" public/cars {}; grep -i "FAIL\|Error\|no shell" "$W/log/{}.txt" || true'
