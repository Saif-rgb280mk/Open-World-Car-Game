"""Prepare photographic textures: resize, colour-balance to natural means, derive normals, pack atlases.
usage: python3 -I tools/tex.py <stuntrally data dir> <out dir>"""
import sys, os, numpy as np
from PIL import Image, ImageFilter
D, O = sys.argv[1], sys.argv[2]; os.makedirs(O, exist_ok=True); T = D + '/textures/terrain/'
def load(p, n): return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32)
def bal(a, mean, keep=.6, con=1.0):
    g = a.mean(2, keepdims=True); m = a.mean((0, 1)); hue = a / np.maximum(m, 1); gray = g / g.mean()
    q = gray * (1 - keep) + hue * keep; q = 1 + (q - 1) * con; return np.clip(q * np.array(mean), 0, 255)
def flat(a, r):  # remove large-scale brightness blotches so tiling does not show
    n = a.shape[0]; im = Image.fromarray(np.clip(np.tile(a, (3, 3, 1)), 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)); b = np.asarray(im).astype(np.float32)[n:2 * n, n:2 * n]; return np.clip(a * (b.mean((0, 1)) / np.maximum(b, 8)) ** .75, 0, 255)
def nrm(a, s):
    h = a.mean(2) / 255; h = h * .7 + np.asarray(Image.fromarray((h * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255 * .8
    x = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * s; y = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * s; l = 1 / np.sqrt(x * x + y * y + 1); return np.stack([x * l, y * l, l], 2) * 127.5 + 127.5
def save(a, name, q=84): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{O}/{name}.jpg', quality=q, optimize=True)
N = 512
for name, src, mean, keep, con, ns in [
  ('grass', 'grass_green_d', (86, 100, 52), .7, 1.05, 3.2), ('scrub', 'grass_ground_d', (96, 92, 58), .8, 1.0, 3), ('forest', 'grass_rocky_d', (88, 82, 58), .75, 1.0, 4), ('dry', 'savanna_yellow_d', (142, 122, 78), .6, 1.0, 3),
  ('rockA', 'mntn_white_d', (140, 136, 130), .45, .95, 5), ('rockB', 'mntn_canyon_d', (166, 106, 76), .55, 1.0, 5), ('rockC', 'mntn_forest_d', (116, 115, 110), .45, 1.05, 5), ('rockD', 'mntn_yellow2_d', (172, 158, 134), .6, .9, 5),
  ('sand', 'island_sandw_d', (190, 172, 138), .8, 1.3, 3), ('dirt', 'ground_mud_d', (112, 95, 74), .45, .95, 5), ('desert', 'ground_dry_d', (172, 120, 84), .5, .9, 4), ('gravel', 'stones_gray_d', (134, 128, 119), .7, .95, 5), ('snow', 'snow_bumpy_d', (226, 233, 242), .5, .8, 3)]:
    big = name in ('grass', 'dirt', 'forest', 'desert', 'dry'); N = 1024 if big else 512; a = flat(load(T + src + '.jpg', N), 60 * N // 512); save(bal(a, mean, keep, con), name, 76 if big else 84)
    p = T + src[:-2] + '_n.jpg'
    if name in ('grass', 'dirt', 'rockA', 'rockB', 'rockC', 'rockD', 'snow', 'gravel', 'forest', 'scrub', 'dry', 'desert'): save(nrm(a if not big else np.asarray(Image.fromarray(a.astype(np.uint8)).resize((512, 512), Image.LANCZOS)).astype(np.float32), ns), name + 'N', 80)
# ---- foliage ----
M = D + '/models/trees/'; M2 = D + '/models/trees2/'; G = D + '/textures/grass/'
def rgba(p): return Image.open(p).convert('RGBA')
def blur(a, r):
    r = int(r); k = 2 * r + 1
    for _ in range(2):
        for ax in (0, 1):
            pad = [(r + 1, r) if i == ax else (0, 0) for i in range(2)]; c = np.cumsum(np.pad(a, pad, mode='constant'), axis=ax, dtype=np.float64); n = a.shape[ax]
            a = ((np.take(c, np.arange(k, n + k), ax) - np.take(c, np.arange(0, n), ax)) / k).astype(np.float32)
    return a
def crop(im):
    b = im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox(); return im.crop(b)
def bleed(im):  # spread leaf colour under transparent pixels so edges never go white
    a = np.asarray(im).astype(np.float32); al = a[..., 3:] / 255; c = a[..., :3] * al; w = al.copy(); out = np.where(al > .5, a[..., :3], 0); have = al[..., 0] > .5
    for r in (2, 6, 18, 60):
        cc = np.stack([blur(c[..., i], r) for i in range(3)], 2); ww = blur(w[..., 0], r)
        q = (~have) & (ww > .004); out[q] = (cc / np.maximum(ww, 1e-4)[..., None])[q]; have |= q
    m = (a[..., :3] * al).sum((0, 1)) / al.sum(); out[~have] = m; return Image.fromarray(np.dstack([np.clip(out, 0, 255), a[..., 3]]).astype(np.uint8))
def tone(im, mean, keep=.7, con=1.):
    a = np.asarray(im).astype(np.float32); w = a[..., 3:] / 255; c = a[..., :3]; m = (c * w).sum((0, 1)) / w.sum(); g = c.mean(2, keepdims=True); gm = (g * w).sum() / w.sum(); q = 1 + ((c / m) * keep + (g / gm) * (1 - keep) - 1) * con; return Image.fromarray(np.dstack([np.clip(q * np.array(mean), 0, 255), a[..., 3]]).astype(np.uint8))
def bark(p, box=None):
    b = rgba(p); b = b.crop(box) if box else b; return b.convert('RGB').resize((256, 256), Image.LANCZOS)
def atlas(name, parts, bk, bmean):
    A = Image.new('RGBA', (1024, 512)); w = 512 // len(parts)
    for i, im in enumerate(parts): c = bleed(crop(im)); A.paste(c.resize((w - 8, 508), Image.LANCZOS), (i * w + 4, 2))
    A = np.asarray(A).copy(); f = Image.fromarray(A[:, :512]); A[:, :512] = np.asarray(bleed(f)); b = bal(np.asarray(bk).astype(np.float32), bmean, .6)
    for x in (512, 768):
        for y in (0, 256): A[y:y + 256, x:x + 256, :3] = b; A[y:y + 256, x:x + 256, 3] = 255
    Image.fromarray(A).save(f'{O}/t_{name}.webp', quality=86, exact=True, method=5)
pn, pg = rgba(M + 'pine_norm_gr1.png'), rgba(M + 'pine_norm_gr2.png'); w, h = pn.size; s = int(w * .62); pb = bark(M + 'pine_norm_gr1.png', (int(w * .66), 0, w, h)); T1, B1 = pn.crop((0, 0, s, h)), pg.crop((0, 0, s, h))
atlas('spruce', [tone(T1, (40, 53, 33), .6), tone(B1, (45, 60, 36), .5)], pb, (96, 80, 64)); atlas('pine', [tone(T1, (52, 64, 36), .6), tone(B1, (59, 73, 40), .5)], pb, (126, 92, 66)); atlas('cypress', [tone(B1, (56, 72, 40), .5), tone(B1, (50, 66, 38), .5)], pb, (110, 96, 80))
ob = bark(M + 'oak_bark.jpg'); atlas('broad', [tone(rgba(M2 + 'twig26_1g.png'), (84, 104, 44), .6), tone(rgba(M2 + 'twig21g1.png'), (92, 110, 50), .6)], ob, (104, 94, 80)); atlas('sakura', [tone(rgba(M2 + 'twig26_1g.png'), (238, 186, 202), .12, .45), tone(rgba(M2 + 'twig21g1.png'), (244, 200, 213), .12, .45)], ob, (84, 72, 70)); atlas('dead', [rgba(M + 'tree_jng_branch.png'), rgba(M + 'tree_jng_branch.png').transpose(Image.FLIP_LEFT_RIGHT)], ob, (140, 132, 122))
pl = crop(rgba(M + 'palm_coco3_leaf.png')).rotate(90, expand=True); atlas('palm', [tone(pl, (92, 108, 48), .6)], bark(M + 'palm_coco3_bark.png'), (138, 122, 100)); atlas('joshua', [tone(rgba(G + 'grass4v.png'), (104, 112, 62), .5), tone(rgba(G + 'grass4v.png'), (118, 112, 70), .5)], ob, (116, 98, 78)); atlas('scrub', [tone(rgba(G + 'grass6s.png'), (134, 122, 84), .6), tone(rgba(G + 'grass11wg.png'), (140, 130, 92), .6)], ob, (120, 110, 90))
def gat(name, L):
    A = Image.new('RGBA', (1024, 256))
    for i, (p, m) in enumerate(L): im = bleed(crop(tone(rgba(G + p + '.png'), m, .75))); k = min(248 / im.width, 252 / im.height); im = im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS); A.paste(im, (i * 256 + 128 - im.width // 2, 256 - im.height))
    bleed(A).save(f'{O}/g_{name}.webp', quality=84, exact=True, method=5)
gat('green', [('grass19', (98, 110, 52)), ('grass18s', (112, 122, 62)), ('grass19', (86, 102, 46)), ('grass15', (74, 96, 46))]); gat('dry', [('grass12w', (166, 142, 88)), ('grass19', (150, 128, 78)), ('grass6s', (124, 106, 70)), ('grass11wg', (150, 136, 96))]); gat('med', [('grass12y-', (138, 126, 70)), ('grass19', (118, 118, 58)), ('grass3y', (104, 106, 54)), ('grass18s', (146, 134, 80))]); gat('wild', [('grass19', (100, 106, 56)), ('grass15', (72, 90, 46)), ('grass16g', (78, 90, 48)), ('grass18s', (118, 118, 64))])
