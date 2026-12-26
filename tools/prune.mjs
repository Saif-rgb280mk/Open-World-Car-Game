// drop development files and unused high-detail traffic models from the build, and wrap car data as .json (served everywhere)
import fs from 'node:fs'; fs.rmSync('dist/dev', { recursive: true, force: true }); let n = 0, b = 0;
for (const f of fs.readdirSync('dist/cars')) { const p = 'dist/cars/' + f; if (!f.endsWith('.bin')) continue; if (!/^(t_\w+|police)\.0\.bin$/.test(f)) fs.writeFileSync(p.replace(/bin$/, 'json'), JSON.stringify({ deflate64: fs.readFileSync(p).toString('base64') })); fs.rmSync(p); }
const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else { n++; b += fs.statSync(p).size; } } }; walk('dist'); console.log(n, 'files', (b / 1048576).toFixed(1), 'MiB');
