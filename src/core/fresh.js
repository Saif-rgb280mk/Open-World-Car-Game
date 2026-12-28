// Keeps an installed or cached copy up to date: asks the site for its build number and reloads the page, never in the middle of a drive.
import { wanted, copy, download } from './offline.js';
let late = false, busy = false;
const go = (v, g) => { try { if (sessionStorage.fresh === v) return; sessionStorage.fresh = v; } catch { return; } const u = new URL(location.href); u.searchParams.set('v', v); g.again(0, u) || location.replace(u); };
export async function fresh(game, back) {
  if (__V__ === 'dev' || busy) return; busy = true;
  try { if (!late) { const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { const { v } = await r.json(); if (v && v !== __V__ && parseInt(v, 36) > parseInt(__V__, 36)) late = v; } }
    /* back from another app the drive stands paused: the new version comes in there too, at the same spot. Never during a race */ const rest = () => game.state === 'menu' || back && game.state === 'drive' && game.paused && !game.race && !game.rep; if (late && rest()) { if (await wanted() && await copy() !== late) await download(true); /* a downloaded game is brought up to date first */ if (rest() && !game.hold && game.ui.cur !== 'saves') { game.save?.flush(); go(late, game); } } } catch { /* offline: keep playing this copy */ }
  busy = false;
}
export function watch(game) { fresh(game); document.addEventListener('visibilitychange', () => document.hidden || fresh(game, 1)); addEventListener('pageshow', e => e.persisted && fresh(game, 1)); }
