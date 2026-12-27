// Live picture tuning while driving: film colour on or off, four sliders per map (day and night apart), copy the numbers.
import { G } from '../core/shared.js'; import { GRADES, TUNE } from '../world/grade.js';
export class LookPanel {
  constructor(g) {
    this.g = g; const e = this.e = document.createElement('div'); e.className = 'lookp'; e.hidden = true; document.body.append(e);
    for (const t of ['pointerdown', 'touchstart', 'keydown']) e.addEventListener(t, q => q.stopPropagation());
    setInterval(() => { if (e.hidden) return; if (g.state !== 'drive') return this.toggle(false); if (this.key !== this.where().join()) this.draw(); }, 400);
  }
  where() { return [this.g.world?.def.id, G.uNight.value > .5 ? 'n' : 'd']; }
  value(k) { const [id, t] = this.where(); return this.g.save.d.set.look?.[id]?.[t]?.[k] ?? GRADES[id][t][k]; }
  toggle(on = this.e.hidden) { this.e.hidden = !on; if (on) this.draw(); }
  text() { const S = this.g.save.d.set, [id, t] = this.where(); return `${this.g.world.def.name} (${id}), ${t === 'n' ? 'night' : 'day'}: ` + Object.entries(TUNE).map(([k, v]) => `${v[0]} ${this.value(k).toFixed(k === 'lift' ? 3 : 2)}`).join(', ') + (S.film === false ? ' [film colour off]' : ''); }
  draw() {
    const g = this.g, S = g.save.d.set, [id, t] = this.where(), e = this.e; if (!id) return; this.key = [id, t].join(); const on = S.film !== false;
    e.innerHTML = `<div class="lh"><button data-a="min" aria-expanded="${!this.min}">${this.min ? 'Show sliders' : 'Hide sliders'}</button><b>${g.world.def.name}, ${t === 'n' ? 'night' : 'day'}</b><button data-a="film" aria-pressed="${on}">${on ? 'Film on' : 'Film off'}</button><button data-a="x" aria-label="Close">Close</button></div>` + (this.min ? '' : Object.entries(TUNE).map(([k, [n, a, b]]) => `<label><span>${n}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${k === 'lift' ? .005 : .01}" value="${this.value(k)}" ${on ? '' : 'disabled'}><output>${this.value(k).toFixed(k === 'lift' ? 3 : 2)}</output></label>`).join('') + `<div class="lf"><button data-a="copy">Copy values</button><button data-a="reset">Reset this map</button></div><textarea readonly rows="2" hidden></textarea>`);
    e.querySelectorAll('input').forEach(q => q.oninput = () => { const L = S.look ||= {}, k = q.dataset.k; ((L[id] ||= {})[t] ||= {})[k] = +q.value; q.nextElementSibling.textContent = (+q.value).toFixed(k === 'lift' ? 3 : 2); g.save.touch(); });
    const A = { min: () => { this.min = !this.min; this.draw(); }, film: () => { S.film = !on; g.save.touch(); this.draw(); }, x: () => this.toggle(false), reset: () => { if (S.look?.[id]) delete S.look[id][t]; g.save.touch(); this.draw(); },
      copy: async () => { const s = this.text(), a = e.querySelector('textarea'), b = e.querySelector('[data-a=copy]'); a.value = s; let ok = false; try { await navigator.clipboard.writeText(s); ok = true; } catch { a.hidden = false; a.select(); try { ok = document.execCommand('copy'); } catch { } } a.hidden = ok; b.textContent = ok ? 'Copied' : 'Select and copy below'; setTimeout(() => { b.textContent = 'Copy values'; }, 1800); } };
    e.querySelectorAll('[data-a]').forEach(b => b.onclick = () => A[b.dataset.a]());
  }
}
