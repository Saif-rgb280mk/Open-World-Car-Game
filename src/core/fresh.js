// Keeps an installed or cached copy up to date: asks the site for its build number and reloads the page, never in the middle of a drive.
import { wanted, copy, download } from './offline.js';
let late = false, busy = false;
const go = v => { try { if (sessionStorage.fresh === v) return; sessionStorage.fresh = v; } catch { return; } const u = new URL(location.href); u.searchParams.set('v', v); location.replace(u); };
export async function fresh(game) {
  if (__V__ === 'dev' || busy) return; busy = true;
  try { if (!late) { const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { const { v } = await r.json(); if (v && v !== __V__ && parseInt(v, 36) > parseInt(__V__, 36)) late = v; } }
    if (late && game.state === 'menu') { if (await wanted() && await copy() !== late) await download(true); /* a downloaded game is brought up to date first */ if (game.state === 'menu' && !game.hold && game.ui.cur !== 'saves') { game.save?.flush(); go(late); } } } catch { /* offline: keep playing this copy */ }
  busy = false;
}
export function watch(game) { fresh(game); document.addEventListener('visibilitychange', () => document.hidden || fresh(game)); addEventListener('pageshow', e => e.persisted && fresh(game)); }
