// Downloads the whole game into the browser's storage so it opens without internet. Files are kept by content, so an update only fetches what changed, and the new list is written last: a broken download never damages a working copy.
const C = 'solvane-offline', B = new URL('./', location.href).pathname, mk = B + '__m', fk = h => B + '__f/' + h;
export const can = __V__ !== 'dev' && 'serviceWorker' in navigator && 'caches' in globalThis && !!globalThis.crypto?.subtle && !/claude/.test(location.hostname);
export const job = { on: false, done: 0, all: 0, err: '', quiet: false, stop: false, see: null }; const tell = () => job.see?.(job);
const list = async () => { try { const r = await (await caches.open(C)).match(mk); return r ? await r.json() : null; } catch { return null; } };
const have = async c => new Set((await c.keys()).map(r => new URL(r.url).pathname));
/** the downloaded copy's build number, or null when there is none or part of it is missing */
export async function copy() { if (!can) return null; const m = await list(); if (!m) return null; const k = await have(await caches.open(C)); return Object.values(m.files).every(f => k.has(fk(f[0]))) ? m.v : null; }
/** size of the download in MB, from the list the build writes */
export const size = { mb: 0 }; export async function measure() { if (!can || size.mb) return size.mb; try { const m = await (await fetch('files.json', { cache: 'no-cache' })).json(), s = new Set(); let n = 0; for (const [h, b] of Object.values(m.files)) if (!s.has(h)) { s.add(h); n += b; } size.mb = Math.round(n / 1048576); } catch { } return size.mb; }
export const wanted = async () => can && !!await list();
const hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 10).map(x => x.toString(16).padStart(2, '0')).join('');
export async function download(quiet = false) {
  if (!can || job.on) return false; Object.assign(job, { on: true, done: 0, all: 0, err: '', stop: false, quiet }); tell(); let lock = null;
  try {
    if (!quiet) { try { await navigator.storage?.persist?.(); } catch { } try { lock = await navigator.wakeLock?.request('screen'); } catch { } }
    const r = await fetch('files.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('net'); const m = await r.json(), c = await caches.open(C), k = await have(c), seen = new Set(), todo = [];
    for (const [p, [h, n]] of Object.entries(m.files)) { if (seen.has(h)) continue; seen.add(h); job.all += n; if (k.has(fk(h))) job.done += n; else todo.push([p, h, n]); } tell();
    const one = async ([p, h, n]) => { for (let t = 0; ; t++) { if (job.stop) throw new Error('stop'); try { const a = new AbortController(), w = setTimeout(() => a.abort(), 60000); let q, b; try { q = await fetch(p + '?h=' + h, { cache: 'no-store', signal: a.signal }); if (!q.ok) throw new Error('net'); b = await q.arrayBuffer(); } finally { clearTimeout(w); } if (await hex(b) !== h) throw new Error('changed'); await c.put(fk(h), new Response(b, { headers: { 'content-type': q.headers.get('content-type') || 'application/octet-stream' } })); job.done += n; tell(); return; } catch (e) { if (t > 2 || job.stop || e.name === 'QuotaExceededError') throw e; await new Promise(z => setTimeout(z, 900 * (t + 1))); } } };
    let i = 0, bad = null; await Promise.all(Array.from({ length: 5 }, async () => { while (i < todo.length && !bad) try { await one(todo[i++]); } catch (e) { bad = e; } })); if (bad) throw bad;
    await navigator.serviceWorker.register('sw.js'); const w = await navigator.serviceWorker.ready; await c.put(mk, new Response(JSON.stringify(m), { headers: { 'content-type': 'application/json' } })); w.active?.postMessage('new');
    for (const q of await c.keys()) { const p = new URL(q.url).pathname; if (p !== mk && !seen.has(p.slice(fk('').length))) await c.delete(q); } return true;
  } catch (e) { job.err = job.stop ? '' : e.name === 'QuotaExceededError' ? 'Your phone has no room for it. Free about 400 MB and try again.' : !navigator.onLine ? 'No internet. What you already have is kept, so it carries on from there next time.' : 'The download stopped. Tap again to carry on from where it was.'; return false; } finally { job.on = false; lock?.release?.(); tell(); }
}
export async function remove() { job.stop = true; try { await caches.delete(C); for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope.endsWith(B)) { r.active?.postMessage('new'); await r.unregister(); } } catch { } }
