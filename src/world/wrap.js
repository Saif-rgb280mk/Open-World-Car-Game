// length after which the endless road's world repeats: 4 ground tiles, 16 ground pieces, 48 plant squares
export const WRAP = 3072;
/** any landscape formula, made to repeat along z */
export const loop = h => (x, z) => { const q = ((z + WRAP / 2) % WRAP + WRAP) % WRAP, t = q / WRAP, k = t < .7 ? 0 : (t - .7) / .3, w = k * k * (3 - 2 * k), a = h(x, q); return w ? a + (h(x, q - WRAP) - a) * w : a; };
