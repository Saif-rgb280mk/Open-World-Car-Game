// Which screen the game is on, and how many pixels to draw for it. Checked at load and again whenever the window is resized, zoomed, turned or dragged to another monitor.
const ua = navigator.userAgent, mm = q => { try { return matchMedia(q).matches; } catch { return false; } };
/** what the person holds in their hands. An iPad calls itself a Mac, but a Mac has no touch points */
export const HANDHELD = /iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) || (mm('(pointer:coarse)') && !mm('(any-pointer:fine)'));
export const NAMES = { mobile: 'Mobile', mac: /Macintosh/.test(ua) ? 'Desktop Mac' : 'Desktop', k4: 'Desktop 4K' }, WIDE = 3840;
const caps = { tex: 0, rb: 0, aniso: 0, samples: 0, gpu: '' };
export const Display = {
  mode: 'auto', caps, profile: null, dpr: 1, sw: 0, sh: 0, touched: false, menu: false,
  /** the renderer's limits, read from the context the game already has */
  probe(r, gpu) { const g = r.getContext(), n = p => { try { return g.getParameter(p) || 0; } catch { return 0; } }; caps.tex = n(g.MAX_TEXTURE_SIZE) || 4096; caps.rb = n(g.MAX_RENDERBUFFER_SIZE) || 4096; caps.aniso = r.capabilities.getMaxAnisotropy() || 1; caps.samples = r.capabilities.maxSamples || 0; caps.gpu = gpu || ''; },
  /** 4K: about 3840 real pixels across. macOS may show such a monitor as 1920x1080 at 2, 2560x1440 at 2 or 3840x2160 at 1. The 16:10 panel of a MacBook never counts, whatever text size is set */
  detect() { const d = window.devicePixelRatio || 1, w = Math.max(screen.width, screen.height) || innerWidth, h = Math.min(screen.width, screen.height) || innerHeight, px = w * d; this.dpr = d; this.sw = w; this.sh = h; if (this.mode !== 'auto') return this.mode; if (HANDHELD) return 'mobile'; return px >= 3600 && w / h > 1.7 || px >= 4200 ? 'k4' : 'mac'; },
  /** true when anything about the screen changed since the last look; cheap enough for every frame */
  check() { const d = window.devicePixelRatio || 1; if (this.profile && d === this.dpr && Math.max(screen.width, screen.height) === this.sw && Math.min(screen.width, screen.height) === this.sh && this.was === this.mode) return false; const p = this.profile; this.profile = this.detect(); this.was = this.mode; if (p !== this.profile) this.onProfile?.(this.profile, p); return true; },
  /** canvas pixels per page pixel */
  ratio() {
    if (!this.profile) this.check(); const d = this.dpr, p = this.profile; let r = Math.min(d, 2);
    if (p === 'mac' && this.mode === 'mac') r = Math.min(2, Math.max(r, 2560 / this.sw)); /* chosen by hand: at least 2560 across, even if the system reports 1 */
    if (p === 'k4') r = this.mode === 'k4' ? Math.min(4, Math.max(Math.min(1, d), WIDE / this.sw)) : Math.max(Math.min(1, d), Math.min(d, WIDE / this.sw)); /* never more than the monitor can show */
    /* the garage has one car and no race to keep up with: draw every pixel the screen has, and more than that on a coarse monitor */ if (this.menu && this.soft !== true) r = p === 'mobile' ? Math.max(r, Math.min(d, 3)) : p === 'mac' && r < 1.5 ? r * 1.5 : r;
    const lim = Math.min(caps.tex || 8192, caps.rb || 8192), m = Math.max(innerWidth, innerHeight, 1); return Math.min(r, lim / m);
  },
  /** starting quality for this screen and graphics chip */
  quality() {
    if (/swiftshader|llvmpipe|software/i.test(caps.gpu) || caps.tex < 4096) return 'low'; const p = this.profile || this.detect();
    if (HANDHELD) { if (/iPhone|iPad|iPod|Macintosh/.test(ua)) return 'high'; return (navigator.deviceMemory || 6) <= 3 || /Adreno.*\b[3-5]\d\d\b|Adreno.*\b6[01]\d\b|Mali-(T|G3|G5[0-2])|PowerVR/i.test(caps.gpu) ? 'low' : 'high'; }
    if (/Macintosh/.test(ua)) return 'mac'; return p === 'k4' && caps.tex >= 8192 && !/Intel/i.test(caps.gpu) ? 'ultra' : 'high';
  },
  /** touch buttons: only where fingers do the driving, unless chosen by hand */
  touch(set) { return set === 'on' || set !== 'off' && (HANDHELD || this.touched); },
  watch(on) {
    let q = null; const arm = () => { q?.removeEventListener?.('change', hit); q = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`); q.addEventListener?.('change', hit); }, hit = () => { arm(); on(); }; arm();
    addEventListener('resize', on); addEventListener('orientationchange', () => { on(); for (const t of [120, 350, 800]) setTimeout(on, t); }); window.visualViewport?.addEventListener('resize', on); document.addEventListener('fullscreenchange', on); document.addEventListener('webkitfullscreenchange', on); screen.addEventListener?.('change', on);
    if (!HANDHELD) addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !this.touched) { this.touched = true; this.onTouch?.(); } }, true);
  },
};
