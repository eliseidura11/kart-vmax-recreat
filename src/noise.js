// Cuvântul 1: zgomot procedural. Aceeași idee în JavaScript (texturi pe canvas) și în GLSL (pe pixel).
// Cuvântul 2: hărți de normale, calculate din pantele unei imagini de înălțime, cu marginile lipite.
import * as THREE from 'three';

export function rng(seed) { let s = (seed * 9301 + 49297) | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// fbm care se repetă fără cusătură, w x h, cx x cy celule la prima octavă
export function tileFbm(w, h, cx, cy, oct, seed = 1) {
  const out = new Float32Array(w * h), rnd = rng(seed); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const nx = cx << o, ny = cy << o, g = Float32Array.from({ length: nx * ny }, rnd);
    for (let y = 0; y < h; y++) {
      const v = y / h * ny, j = v | 0, f = v - j, fy = f * f * (3 - 2 * f), r0 = (j % ny) * nx, r1 = ((j + 1) % ny) * nx;
      for (let x = 0; x < w; x++) {
        const u = x / w * nx, i = u | 0, q = u - i, t = q * q * (3 - 2 * q), i0 = i % nx, i1 = (i + 1) % nx;
        const a = g[r0 + i0], b = g[r0 + i1], c = g[r1 + i0], d = g[r1 + i1];
        out[y * w + x] += amp * ((a + (b - a) * t) * (1 - fy) + (c + (d - c) * t) * fy);
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
export function tex(c, srgb = true, rep = true) {
  const t = new THREE.CanvasTexture(c); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
// înălțime -> normale; k = cât de tare iese relieful. În canalul alfa nu punem nimic: canvasul ar strica rgb-ul.
export function normalMap(H, w, h, k) {
  return tex(canvas(w, h, g => {
    const im = g.createImageData(w, h), d = im.data;
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
      const dx = (H[y * w + (x + 1) % w] - H[y * w + (x - 1 + w) % w]) * k, dy = (H[((y + 1) % h) * w + x] - H[((y - 1 + h) % h) * w + x]) * k, l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      d[o] = 127.5 - dx * l; d[o + 1] = 127.5 - dy * l; d[o + 2] = 127.5 + l; d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }), false);
}
// înălțimea dintr-o fotografie: luminanța, puțin netezită
export function photoHeight(img, n) {
  let H; canvas(n, n, g => { g.drawImage(img, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data; H = new Float32Array(n * n); for (let i = 0; i < H.length; i++) H[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765; });
  const O = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (y + 1) % n * n, b = y * n, r = (x + 1) % n; O[b + x] = (H[b + x] * 2 + H[b + r] + H[a + x]) / 4; } return O;
}

export const GL_NOISE = /* glsl */`
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vno(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.0), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vno(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s / 0.9375; }
`;
