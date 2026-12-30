// Serves the copy of the game that the player downloaded for offline play. Without a downloaded copy it does nothing.
const C = 'solvane-offline', B = new URL(self.registration.scope).pathname; let M = null;
const load = async () => { try { const r = await (await caches.open(C)).match(B + '__m'); M = r ? await r.json() : null; } catch { M = null; } return M; };
const kept = async p => { const f = (M || await load())?.files[p]; return f ? (await caches.open(C)).match(B + '__f/' + f[0]) : undefined; };
const soon = (q, ms) => { const a = new AbortController(), t = setTimeout(() => a.abort(), ms); return fetch(q, { signal: a.signal, cache: 'no-cache' }).then(r => { clearTimeout(t); if (!r.ok) throw 0; return r; }); };
self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', e => e.waitUntil(self.clients.claim())); self.addEventListener('message', e => e.waitUntil(load()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(B) || u.searchParams.has('h')) return;
  const p = decodeURIComponent(u.pathname.slice(B.length)) || 'index.html', v = u.searchParams.get('v'); if (/^(version|files)\.json$|^sw\.js$/.test(p)) return;
  if (e.request.mode === 'navigate') return e.respondWith((async () => { await load(); if (M && v && parseInt(v, 36) > parseInt(M.v, 36)) try { return await soon(u.href, 6000); } catch { } return await kept('index.html') || fetch(e.request); })());
  e.respondWith((async () => { if (!M) await load(); if (M && v && v !== M.v) try { const r = await fetch(e.request); if (r.ok) return r; } catch { } return await kept(p) || fetch(e.request); })());
});
