// interiors: <id>.cab (tools/blender/cab.py) → public/cars/<id>.c.bin
import path from 'node:path'; import fs from 'node:fs'; import { readRaw, enc } from './pack.mjs';
const [, , inDir, outDir, ...ids] = process.argv; for (const id of ids) { const f = path.join(inDir, id + '.cab'); if (!fs.existsSync(f)) { console.log('missing', id); continue; } console.log(id, (enc(readRaw(f), path.join(outDir, id + '.c.bin')) / 1024 | 0) + 'KB'); }
