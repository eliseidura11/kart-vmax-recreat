// Pista: traseul real VMAX Titan (637 m, parter + etaj), asfalt, borduri, parapete, etajul cu structura lui.
import * as THREE from 'three';
import { buildTrackSamples } from './trackgeom.js';
import { physWorld } from './physics.js';
import { hallMat, U } from './light.js';
import { canvas, tex, normalMap, photoHeight, rng } from './noise.js';

export const TR = buildTrackSamples(THREE, 0.5), PW = physWorld(TR);
export const S = TR.samples, N = S.length, DS = TR.ds, LEN = TR.length, HW = TR.width / 2, WALL = 0.62;
const sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// distanța până la cel mai apropiat ax al pistei, la un anumit nivel
const grid = new Map(), cell = 6, key = (x, z) => Math.floor(x / cell) * 1000 + Math.floor(z / cell);
S.forEach((s, i) => { const k = key(s.x, s.z); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
export function roadDist(x, z, y0 = -1, y1 = 99) {
  let b = 99; const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const k of grid.get((cx + i) * 1000 + cz + j) || []) { const s = S[k]; if (s.y >= y0 && s.y <= y1) b = Math.min(b, Math.hypot(s.x - x, s.z - z)); }
  return b;
}
export const inst = (geo, mat, list, parent, f) => { // listă de {x,y,z,h,sx,sy,sz}
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
  list.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, -(p.h || 0), 0); o.scale.set(p.sx || 1, p.sy || 1, p.sz || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (p.c !== undefined) m.setColorAt(i, new THREE.Color(p.c)); });
  m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; if (f) f(m); parent.add(m); return m;
};

// sigla de pe pistă și de pe panouri, desenată din litere
export function wordmark(g, x, y, s, col = '#f2f1ee', sub) {
  g.save(); g.translate(x, y); g.transform(1, 0, -0.22, 1, 0, 0); g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `400 ${s}px "Krona One", "Arial Black", sans-serif`;
  const a = g.measureText('V').width, b = g.measureText('MAX').width, x0 = -(a + b + s * 0.42) / 2; g.fillStyle = '#e0140c'; g.fillText('V', x0, 0); g.fillStyle = col; g.fillText('MAX', x0 + a * 0.95, 0);
  g.fillStyle = '#e0140c'; g.beginPath(); const q = x0 + a + b + s * 0.02; for (const [u, v] of [[0.36, -0.52], [0.02, 0.1], [0.2, 0.1], [0.06, 0.56], [0.52, -0.12], [0.3, -0.12], [0.56, -0.52]]) g.lineTo(q + u * s, v * s); g.fill();
  if (sub) { g.font = `600 ${s * 0.27}px "Saira Condensed", sans-serif`; g.fillStyle = col; g.fillText(sub, x0 + s * 0.1, s * 0.82); }
  g.restore();
}
export function scratches(g, w, h, n, seed, y0 = 0) {
  const r = rng(seed); g.lineCap = 'round';
  for (let k = 0; k < n; k++) { const y = y0 + r() * (h - y0), l = 12 + r() ** 3 * 500, x = r() * w, v = r() < 0.4 ? 4 : 110 + r() * 100; g.strokeStyle = `rgba(${v},${v},${v},${0.03 + r() ** 3 * 0.38})`; g.lineWidth = 0.6 + r() ** 4 * 5; for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + l / 2, y + (r() - 0.5) * 10, x + o + l, y + (r() - 0.5) * 8); g.stroke(); } }
}

export class Quads { // grămadă de patrulatere, cu atribute în plus
  constructor(...extra) { this.p = []; this.n = []; this.u = []; this.i = []; this.e = extra.map(([name, size]) => ({ name, size, a: [] })); }
  v(p, n, u, ...e) { this.p.push(...p); this.n.push(...n); this.u.push(...u); e.forEach((a, k) => this.e[k].a.push(...(Array.isArray(a) ? a : [a]))); return this.p.length / 3 - 1; }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  mesh(mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); for (const e of this.e) g.setAttribute(e.name, new THREE.Float32BufferAttribute(e.a, e.size)); g.setIndex(this.i); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; }
}

// GLSL comun pentru podele: asfalt, beton lustruit
const GL_FLOOR = /* glsl */`
uniform sampler2D uAsf, uAsfN, uTyre, uCon, uLogo, uWhite, uRed; varying vec4 vR; varying vec3 vQ;
vec2 nxy(sampler2D t, vec2 u) { return texture2D(t, u).xy * 2.0 - 1.0; }
float gRub, gGloss, gKerb;
`;
// reflexia plană: scena văzută din oglindă, întinsă și încețoșată după rugozitate
const GL_REFL = /* glsl */`
  { float mt = mix(0.30, 1.0, 1.0 - smoothstep(0.35, 0.8, material.roughness)); reflectedLight.indirectSpecular *= mt; reflectedLight.directSpecular *= mt; ls *= mt; }
  float onP = uReflOn * uW[7] * (1.0 - smoothstep(0.02, 0.16, abs(wp.y - uReflY)));
  if (onP > 0.01) {
    vec4 c0 = uReflM * vec4(wp + vec3(hN.x, 0.0, hN.z) * 0.9, 1.0); vec2 u0 = c0.xy / c0.w; float ro = material.roughness, lod = ro * 6.5, st = ro * 0.055; vec3 rf = vec3(0.0); float ws = 0.0;
    for (int i = -4; i <= 4; i++) { float f = float(i) * 0.5, w = exp(-f * f * 0.55); rf += min(textureLod(uRefl, u0 + vec2(0.0, f * st), lod).rgb, vec3(1.2)) * w; ws += w; }
    rf /= ws; float gl = 1.0 - smoothstep(0.35, 0.95, ro);
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(0.0), onP * gl); 
    reflectedLight.indirectSpecular += rf * (F * (0.30 + gl * 1.15)) * hC * onP; }
`;

export function buildTrack(scene, IMG, tier) {
  const g = new THREE.Group(); scene.add(g);
  const asf = tex(IMG.asphalt), asfN = normalMap(photoHeight(IMG.asphalt, 512), 512, 512, 5.5), con = tex(IMG.concrete), white = tex(IMG.white), red = tex(IMG.red);
  // urmele de pneu apăsate în stratul de cauciuc: blocuri înclinate, 1,3 m lățime x 2,4 m
  const tyreN = (() => { const w = 512, h = 512, H = new Float32Array(w * h), r = rng(5); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (const c of [0.12, 0.88]) { const d = Math.abs(x / w - c) / 0.085; if (d < 1) { const row = ((y / h * 24 + (x / w - c) * 14 * Math.sign(x / w - 0.5)) % 1 + 1) % 1; v -= sm(1, 0.8, d) * (row < 0.72 ? 1 : 0.25); } } H[y * w + x] = v * 1.6 + r() * 0.12; } return normalMap(H, w, h, 1.3); })();
  const logo = tex(canvas(1024, 512, (c, w, h) => { c.clearRect(0, 0, w, h); wordmark(c, w / 2, h * 0.42, 190, '#efeeea', 'TITAN  ·  INDOOR KARTING'); const r = rng(9); c.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 9000; k++) { c.globalAlpha = r() * 0.8; c.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3); } c.globalAlpha = 0.28; for (let k = 0; k < 70; k++) c.fillRect(0, r() * h, w, 1 + r() * 9); }), true, false);
  const uni = { uAsf: { value: asf }, uAsfN: { value: asfN }, uTyre: { value: tyreN }, uCon: { value: con }, uLogo: { value: logo }, uWhite: { value: white }, uRed: { value: red } };

  // ---------- asfaltul
  const kerb = (i, side) => { let c = 0; for (let o = -3; o <= 3; o++) c += S[(i + o * 3 + N) % N].curv / 7; c *= side; return c > 0 ? sm(1 / 34, 1 / 15, c) : 0.9 * sm(1 / 22, 1 / 11, -c); };
  const cols = [-1, -0.86, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.86, 1].map(k => k * (HW + 0.06));
  const road = new Quads(['aR', 4], ['aQ', 3]);
  for (let i = 0; i <= N; i++) { const s = S[i % N], kl = kerb(i % N, -1), kr = kerb(i % N, 1), l = PW.line[i % N], n = new THREE.Vector3(-s.tx * s.slope, 1, -s.tz * s.slope).normalize();
    const a = S[(i - 10 + N) % N], brk = Math.max(0, Math.abs(S[(i + 16) % N].curv) - Math.abs(a.curv)) * 9;
    for (const d of cols) road.v([s.x + s.rx * d, s.y, s.z + s.rz * d], [n.x, n.y, n.z], [d, i * DS], [d, i * DS, kl, kr], [l, s.curv, Math.min(1, brk)]);
    if (i) for (let c = 0; c < cols.length - 1; c++) { const o = (i - 1) * cols.length + c, p = i * cols.length + c; road.q(o, o + 1, p + 1, p); } }
  const roadM = hallMat({ roughness: 0.9, metalness: 0 }, {
    key: 'road', ground: true, uni, vpars: 'attribute vec4 aR; attribute vec3 aQ; varying vec4 vR; varying vec3 vQ;\n', vert: 'vR = aR; vQ = aQ;', pars: GL_FLOOR,
    col: `
      float d = vR.x, s = vR.y; vec2 q = wp.xz; mat2 R = mat2(0.819, 0.574, -0.574, 0.819);
      float a = texture2D(uAsf, q * 0.58).g * 0.62 + texture2D(uAsf, R * q * 0.21 + 0.3).g * 0.38, fl = 0.020;
      float big = fbm(q * 0.22), mid = fbm(q * 1.35 + 9.0), fine = vno(q * 46.0);
      float tone = a * 0.66 * (0.62 + 0.62 * big) * (0.72 + 0.56 * mid) * (0.9 + 0.2 * fine) + 0.003;
      float patchL = smoothstep(0.49, 0.5, vno(vec2(floor(s / 9.0) * 3.7, floor((d + 3.5) / 2.33) * 5.1))); tone *= 1.0 - 0.07 * patchL;              // petice turnate la date diferite
      vec2 sj = vec2(abs(fract(s / 9.0 + 0.5) - 0.5) * 9.0, abs(fract((d + 3.5) / 2.33 + 0.5) - 0.5) * 2.33); float joint = 1.0 - smoothstep(0.004, 0.016, min(sj.x, sj.y) + (mid - 0.5) * 0.01);
      tone *= 1.0 - 0.28 * joint; tone = mix(tone, 0.026, 0.45) * 0.62;
      // cauciucul depus pe linia de cursă și urmele de frânare
      float x = d - vQ.x, st = vno(vec2(d * 7.0, s * 0.11)) * 0.6 + vno(vec2(d * 23.0, s * 0.23)) * 0.4;
      gRub = exp(-x * x / 1.35) * (0.25 + 1.15 * st); float skid = vQ.z * exp(-x * x / 0.9) * smoothstep(0.52, 0.72, vno(vec2(d * 11.0 + sin(s * 0.05) * 3.0, s * 0.05)));
      gRub = clamp(gRub + skid, 0.0, 1.0); tone *= 1.0 - 0.45 * gRub;
      float ed = smoothstep(1.5, 3.4, abs(d)); tone += ed * 0.008 * smoothstep(0.35, 0.75, mid) + ed * 0.035 * step(0.93, vno(q * 38.0)) * smoothstep(0.45, 0.6, mid);   // praf și firimituri de cauciuc spre margine
      vec3 c = mix(vec3(0.030), vec3(tone) * vec3(1.0, 0.985, 0.97), uW[1]);
      // vopseaua: borduri, linii, grila
      float kk = d < 0.0 ? vR.z : vR.w, e = HW - abs(d), wide = mix(0.10, 0.92, smoothstep(0.08, 0.6, kk)), off = mix(0.30, 0.10, smoothstep(0.08, 0.6, kk)), aa = fwidth(d) + 0.004;
      float pm = smoothstep(off - aa, off + aa, e) * (1.0 - smoothstep(off + wide - aa, off + wide + aa, e)), sf = fract(s / 1.9), aS = fwidth(s / 1.9) + 0.002;
      float isR = smoothstep(0.5 - aS, 0.5 + aS, sf) * (1.0 - smoothstep(1.0 - aS, 1.0, sf)); gKerb = pm * smoothstep(0.2, 0.5, kk);
      vec3 pw = vec3(0.40, 0.395, 0.38) * mix(1.0, texture2D(uWhite, vec2(d, s) * 0.42).g * 1.5, uW[1]), pr = mix(vec3(0.15, 0.004, 0.006), texture2D(uRed, vec2(d * 0.8, s * 0.42)).rgb * vec3(0.38, 0.13, 0.19), uW[1]);
      vec3 pc = mix(pw, pr, isR * smoothstep(0.2, 0.5, kk)); float wear = mix(1.0, smoothstep(0.20, 0.42, mid * 0.65 + a * 1.3 + fine * 0.12), uW[1]);
      float sL = s > LEN * 0.5 ? s - LEN : s; vec2 sg = vec2(sL, d);
      float fin = step(abs(sL), 0.5) * step(abs(d), HW - 0.35), chk = mod(floor((sL + 0.5) / 0.25) + floor((d + 7.0) / 0.25), 2.0);
      float gs = -sL - 1.4, gi = floor(gs / 2.15), gf = gs - gi * 2.15, gd = d - (mod(gi, 2.0) < 0.5 ? -1.75 : 1.75), gr = 0.0;
      if (gs > 0.0 && gi < 12.0) gr = max(step(gf, 0.09) * step(abs(gd), 0.85), step(abs(abs(gd) - 0.80), 0.05) * step(gf, 0.75));
      pc = mix(pc, mix(vec3(0.02), vec3(0.52), chk), fin); pc = mix(pc, vec3(0.5), gr * (1.0 - fin)); float pt = max(max(pm, fin), gr);
      // zona de start: vopsea epoxidică neagră, lucioasă
      gGloss = smoothstep(-27.0, -26.9, sL) * (1.0 - smoothstep(31.9, 32.0, sL)) * step(abs(d), HW - 0.42) ; c = mix(c, vec3(0.0065) + tone * 0.13, gGloss * 0.9 * wear);
      vec2 lu = vec2((sL - 5.0) / 4.6, 0.5 + d / 4.8); if (lu.x > 0.0 && lu.x < 1.0 && lu.y > 0.0 && lu.y < 1.0) { vec4 lg = texture2D(uLogo, vec2(0.0, 1.0) + vec2(lu.y, -(1.0 - lu.x)) ); c = mix(c, lg.rgb / max(lg.a, 0.01) * 0.55, lg.a * mix(1.0, wear, 0.8)); }
      c = mix(c, pc * (1.0 - 0.6 * gRub * uW[1]), pt * mix(1.0, wear, 0.85)); gGloss *= wear * (1.0 - joint);
      diffuseColor.rgb = c;`.replaceAll('HW', HW.toFixed(2)).replaceAll('LEN', LEN.toFixed(3)),
    rough: `roughnessFactor = 0.90 - 0.30 * gRub + (fbm(wp.xz * 2.1) - 0.5) * 0.16; roughnessFactor = mix(roughnessFactor, 0.46, gKerb * 0.8); roughnessFactor = mix(roughnessFactor, 0.44 + 0.10 * fbm(wp.xz * 0.6) + gRub * 0.12, gGloss * 0.95); roughnessFactor = clamp(roughnessFactor, 0.08, 1.0);`,
    nor: `{ vec2 q = wp.xz; mat2 R = mat2(0.819, 0.574, -0.574, 0.819); vec2 n1 = nxy(uAsfN, q * 0.58), n2 = nxy(uAsfN, R * q * 1.9) * R; float fade = exp(-length(vViewPosition) * 0.035);
        vec2 t = (n1 * 0.85 + n2 * 0.95 * fade) * mix(1.0, 0.045, gGloss) * (1.0 - 0.45 * gRub);
        vec2 tu = nxy(uTyre, vec2((vR.x - vQ.x) / 1.3 + 0.5, vR.y / 2.4)), td = normalize(dFdx(wp.xz) * dFdy(vR.x) - dFdy(wp.xz) * dFdx(vR.x) + 1e-9), tl = vec2(-td.y, td.x);
        if (abs(vR.x - vQ.x) < 0.65) t += (tl * tu.x + td * tu.y) * 0.55 * smoothstep(0.35, 0.8, gRub) * fade;
        t += vec2(fbm(q * 0.5) - 0.5, fbm(q * 0.5 + 31.0) - 0.5) * 0.05;
        normal = normalize(normal + (viewMatrix * vec4(t.x, 0.0, t.y, 0.0)).xyz * uW[2]); }`,
    // asfalt sigilat, lustruit de cauciuc: luciul e mai plin pe linia de cursă, mai stins în praful de la margine și rupt fin de granulație
    light: `{ float far = exp(-length(vViewPosition) * 0.09), gr = texture2D(uAsf, wp.xz * 0.58).g; reflectedLight.indirectSpecular *= 0.55; reflectedLight.directSpecular *= 0.12;
      float w1 = fbm(wp.xz * 0.35 + 5.0), dust = smoothstep(2.0, 3.5, abs(vR.x)) * 0.35; ga = 0.044 + 0.045 * w1 + dust * 0.10 - 0.02 * gGloss - 0.02 * gRub;
      gl0 = (0.72 + 0.5 * w1 + 0.25 * gRub) * (1.0 - dust) * mix(1.0, clamp(0.35 + gr * 4.5, 0.4, 1.7), 0.75 * far * uW[1]) * mix(1.0, 0.8, gKerb); }`,
  });
  const rm = road.mesh(roadM); rm.name = 'asfalt'; g.add(rm);

  // ---------- parapetul din plastic: profil rotunjit, bandă în carouri, capac roșu translucid în viraje
  const barT = tex(canvas(2048, 1024, (c, w, H) => {
    const h = H / 2;
    for (let k = 0; k < 2; k++) { c.save(); c.translate(0, k * h); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.fillStyle = '#17171a'; c.fillRect(0, 0, w, h); c.globalAlpha = 0.55; for (let x = 0; x < w; x += 768) c.drawImage(IMG.wall, x, 0, 768, h); c.globalAlpha = 1;
      const y = h * 0.20, b = h * 0.36, cs = b / 3;
      if (!k) { for (let x = 0; x < w / cs; x++) for (let r = 0; r < 3; r++) { if (x * cs > w * 0.14 && x * cs < w * 0.86) continue; c.fillStyle = (x + r) % 2 ? '#0e0e10' : '#a9a8a2'; c.fillRect(x * cs, y + r * cs, cs + 0.6, cs + 0.6); } wordmark(c, w * 0.5, y + b / 2 + 4, 108); }
      else { c.fillStyle = '#7d1110'; for (let x = 20; x < w; x += 128) { c.beginPath(); c.moveTo(x, y + 12); c.lineTo(x + 38, y + 12); c.lineTo(x + 84, y + b / 2); c.lineTo(x + 38, y + b - 12); c.lineTo(x, y + b - 12); c.lineTo(x + 46, y + b / 2); c.fill(); } }
      c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.8; for (let x = 0; x < w; x += 512) c.drawImage(IMG.grime, x, 0, 512, h); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      scratches(c, w, h, 420, 11 + k, h * 0.12);
      const dg = c.createLinearGradient(0, h * 0.72, 0, h); dg.addColorStop(0, 'rgba(66,62,58,0)'); dg.addColorStop(1, 'rgba(66,62,58,.5)'); c.fillStyle = dg; c.fillRect(0, h * 0.72, w, h * 0.28);
      for (const x of [0, w / 2]) { c.fillStyle = '#020202'; c.fillRect(x, 0, 6, h); c.fillStyle = 'rgba(190,190,195,.22)'; c.fillRect(x + 6, 0, 2, h); for (const dx of [30, w / 2 - 26]) for (const yy of [0.13, 0.84]) { c.fillStyle = '#040404'; c.beginPath(); c.arc(x + dx, h * yy, 11, 0, 7); c.fill(); c.fillStyle = '#8b8d92'; c.beginPath(); c.arc(x + dx, h * yy, 7, 0, 7); c.fill(); c.fillStyle = '#26272a'; c.beginPath(); c.arc(x + dx, h * yy, 3.2, 0, 7); c.fill(); } }
      c.restore(); }
  }));
  const barN = (() => { const h = photoHeight(IMG.wall, 512); return normalMap(h, 512, 512, 2.2); })();
  const prof = [[0.00, 0.00], [0.00, 0.10], [0.025, 0.13], [0.025, 0.50], [0.0, 0.53], [0.005, 0.585], [0.04, 0.62], [0.10, 0.63], [0.17, 0.62], [0.20, 0.585], [0.20, 0.0]];
  const pv = [1, 0.84, 0.79, 0.21, 0.16, 0.08, 0.05, 0.04, 0.03, 0.02, 0.0], bar = new Quads(['aT', 2]);
  const pn = prof.map((p, k) => { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)], x = b[1] - a[1], y = b[0] - a[0], l = Math.hypot(x, y); return [-x / l, y / l]; });
  const uMax = 6.0;
  for (const side of [-1, 1]) for (let i = 0; i < N; i++) {
    const i1 = (i + 1) % N, kind = Math.max(kerb(i, side), kerb(i, -side)) > 0.45 && S[i].curv * side < 0 ? 1 : 0, v0 = kind * 0.5; const base = [];
    for (const [j, uu] of [[i, i * DS], [i1, (i + 1) * DS]]) { const s = S[j]; prof.forEach((p, k) => { const d = side * (HW + p[0]); base.push(bar.v([s.x + s.rx * d, s.y + p[1], s.z + s.rz * d], [s.rx * side * pn[k][0], pn[k][1], s.rz * side * pn[k][0]], [(kind ? uu : -side * uu) / uMax, 1 - (v0 + pv[k] * 0.5)], [kind && p[1] > 0.52 ? 1 : 0, p[1]])); }); }
    const n = prof.length; for (let k = 0; k < n - 1; k++) { const a = base[k], b = base[k + 1], c = base[n + k + 1], d = base[n + k]; side > 0 ? bar.q(a, b, c, d) : bar.q(a, d, c, b); }
  }
  // Cuvântul 8: lumina trece prin plasticul roșu al capacelor (împrăștiere sub suprafață, varianta pentru jocuri)
  const SSS = `{ float th = vT.x; vec3 L = normalize(vec3(hL0.b, 1.3, hL0.a)); float wrap = clamp(dot(hN, L) * 0.5 + 0.65, 0.0, 1.0), thr = pow(clamp(dot(-hV, normalize(L + hN * 0.35)) * 0.5 + 0.62, 0.0, 1.0), 3.0);
      vec3 hd = heads(wp, -hN) * 1.4 * uW[10]; reflectedLight.indirectDiffuse += uTint * th * uW[8] * (hE * (0.10 * wrap + 0.55 * thr) + hd * 0.6); }`;
  const barM = hallMat({ map: barT, normalMap: barN, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.42, side: THREE.DoubleSide }, {
    key: 'bar', vpars: 'attribute vec2 aT; varying vec2 vT;\n', vert: 'vT = aT;', pars: 'varying vec2 vT; uniform vec3 uTint;', uni: { uTint: { value: new THREE.Color(0.24, 0.002, 0.003) } },
    col: `float m = fbm(vMapUv * vec2(24.0, 9.0)); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.33)) > 0.2 ? 0.4 : 0.03) * mix(vec3(1.0), normalize(diffuseColor.rgb + 0.02) * 1.7, 0.8), diffuseColor.rgb * (0.7 + 0.6 * m), uW[1]); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.003, 0.004) * (0.75 + 0.5 * m), vT.x);
      float low = 1.0 - smoothstep(0.0, 0.16, vT.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.028, 0.026), low * 0.5 * uW[1]);`,
    rough: 'roughnessFactor = clamp(roughnessFactor + (fbm(vMapUv * vec2(40.0, 14.0)) - 0.5) * 0.35 - vT.x * 0.12, 0.14, 1.0);', nor: 'normal = normalize(mix(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), normal, uW[2]));', light: SSS,
  });
  const bm = bar.mesh(barM); bm.castShadow = true; g.add(bm);

  // în spatele parapetului: amortizoare din cauciuc și suporți
  const back = [], blocks = [];
  for (const side of [-1, 1]) for (let i = 0; i < N; i += 5) { const s = S[i], d = side * (HW + 0.30), x = s.x + s.rx * d, z = s.z + s.rz * d; if (s.y > 0.05 || roadDist(x, z, s.y - 1.5, s.y + 1.5) < HW + 0.26 || roadDist(x + s.rx * side * 0.3, z + s.rz * side * 0.3, s.y - 1.5, s.y + 1.5) < HW + 0.5) continue; back.push({ x, y: s.y + 0.27, z, h: Math.atan2(s.rz * side, s.rx * side) });
    const d2 = side * (HW + 0.75), x2 = s.x + s.rx * d2, z2 = s.z + s.rz * d2; if (s.y < 0.1 && Math.abs(s.curv) > 0.045 && roadDist(x2, z2, -1, 2) > HW + 0.7 && !blocks.some(b => Math.hypot(b.x - x2, b.z - z2) < 0.6)) for (const y of [0.11, 0.33, 0.55, 0.77]) blocks.push({ x: x2 + Math.sin(i * 7 + y * 40) * 0.03, y, z: z2 + Math.cos(i * 5 + y * 40) * 0.03, h: i + y, c: Math.floor(i / 20) % 2 ? 0x5e0a09 : 0x8f8c85 }); }
  const rub = hallMat({ color: 0x141415, roughness: 0.75 }, { key: 'rub' });
  inst(new THREE.CylinderGeometry(0.075, 0.075, 0.2, 10).rotateZ(Math.PI / 2), hallMat({ color: 0x8f130c, roughness: 0.5 }, { key: 'plain' }), back, g); inst(new THREE.BoxGeometry(0.06, 0.54, 0.07).translate(0.12, 0, 0), rub, back, g);

  let underM;
  // ---------- etajul: placă, laterale, grinzi, stâlpi, plasă de siguranță
  const deck = new Quads(), fasc = new Quads(), under = [], posts = [], colsD = [], beams = [], rails = new Quads();
  const W = HW + 0.42, i0 = 735, i1 = 1183;
  for (let i = i0; i < i1; i++) { const a = S[i], b = S[i + 1], th = s => Math.min(0.26, Math.max(0, s.y - 0.02)), P = (s, d, y) => [s.x + s.rx * d, y, s.z + s.rz * d];
    const dn = [0, -1, 0], v = i * DS; deck.q(deck.v(P(a, -W, a.y - th(a)), dn, [0, v]), deck.v(P(b, -W, b.y - th(b)), dn, [0, v + DS]), deck.v(P(b, W, b.y - th(b)), dn, [W * 2, v + DS]), deck.v(P(a, W, a.y - th(a)), dn, [W * 2, v]));
    for (const sd of [-1, 1]) { const n = s => [s.rx * sd, 0, s.rz * sd], q = [fasc.v(P(a, sd * W, a.y - th(a) * 1.35), n(a), [v, 0]), fasc.v(P(b, sd * W, b.y - th(b) * 1.35), n(b), [v + DS, 0]), fasc.v(P(b, sd * W, b.y + 0.02), n(b), [v + DS, 1]), fasc.v(P(a, sd * W, a.y + 0.02), n(a), [v, 1])]; sd > 0 ? fasc.q(...q) : fasc.q(q[3], q[2], q[1], q[0]); }
    for (const sd of [-1, 1]) if (a.y > 0.8) { if (i % 5 === 0) posts.push({ x: a.x + a.rx * sd * (HW + 0.32), y: a.y, z: a.z + a.rz * sd * (HW + 0.32), h: Math.atan2(a.tz, a.tx) });
      for (const y of [0.92, 1.18, 1.44, 1.7]) { const r = y > 1.6 ? 0.03 : 0.012, n = [a.rx * sd, 0, a.rz * sd]; const d = sd * (HW + 0.32), q = [rails.v(P(a, d, a.y + y - r), n, [0, 0]), rails.v(P(b, d, b.y + y - r), n, [0, 0]), rails.v(P(b, d, b.y + y + r), n, [0, 0]), rails.v(P(a, d, a.y + y + r), n, [0, 0])]; rails.q(...q); } }
    if (a.y > 1.2 && i % 7 === 0) beams.push({ x: a.x, y: a.y - 0.42, z: a.z, h: Math.atan2(a.rz, a.rx) });
    if (a.y > 1.0 && i % 14 === 0) for (const sd of [-1, 1]) { const x = a.x + a.rx * sd * (W + 0.02), z = a.z + a.rz * sd * (W + 0.02); if (roadDist(x, z, -1, 0.6) > HW + 0.42 && roadDist(x, z, a.y - 1.5, a.y + 9) > HW + 0.1) colsD.push({ x, y: 0, z, sy: a.y - 0.2 }); }
    if (a.y > 2.7 && i % 11 === 0 && roadDist(a.x, a.z, -1, 0.5) < HW + 1) under.push({ x: a.x, y: a.y - 0.56, z: a.z, h: Math.atan2(a.rz, a.rx) }); }
  const triN = { uStN: { value: normalMap(photoHeight(IMG.steel, 512), 512, 512, 3) }, uSt: { value: tex(IMG.steel) } };
  const steel = (col, ro, me, k) => hallMat({ color: col, roughness: ro, metalness: me, side: THREE.DoubleSide }, { key: 'st' + k, uni: triN, pars: 'uniform sampler2D uSt, uStN;', col: 'vec3 w = abs(wn); vec2 u = w.y > 0.6 ? wp.xz : w.x > w.z ? wp.zy : wp.xy; float t = texture2D(uSt, u * 0.45).g; diffuseColor.rgb *= mix(1.0, 0.35 + t * 5.0, uW[1]);', rough: 'roughnessFactor = clamp(roughnessFactor + (fbm(wp.xz * 3.0 + wp.y * 2.0) - 0.5) * 0.4, 0.12, 1.0);' });
  const dark = steel(0x202226, 0.55, 0.3, 1), alu = steel(0xa9adb3, 0.34, 0.9, 2);
  const dm = deck.mesh(steel(0x26282c, 0.7, 0.2, 3)), fm = fasc.mesh(dark), rl = rails.mesh(alu); dm.castShadow = fm.castShadow = true; g.add(dm, fm, rl);
  inst(new THREE.BoxGeometry(W * 2, 0.32, 0.14), dark, beams, g); inst(new THREE.BoxGeometry(0.05, 1.72, 0.05).translate(0, 0.86, 0), dark, posts, g);
  inst(new THREE.CylinderGeometry(0.1, 0.1, 1, 14).translate(0, 0.5, 0), dark, colsD, g);
  inst(new THREE.CylinderGeometry(0.21, 0.21, 0.9, 18).translate(0, 0.45, 0), hallMat({ color: 0xd9a400, roughness: 0.5 }, { key: 'pad', col: 'float b = step(0.5, fract((wp.y * 1.4 + (wp.x + wp.z) * 1.2))); diffuseColor.rgb = mix(vec3(0.014), diffuseColor.rgb, b) * mix(1.0, 0.6 + 0.7 * fbm(wp.xy * 7.0 + wp.z), uW[1]);' }), colsD.map(c => ({ ...c, sy: 1 })), g);
  inst(new THREE.BoxGeometry(1.25, 0.05, 0.10), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 8.4, 9) }), under, g, m => { m.castShadow = false; underM = m; });
  inst(new THREE.LatheGeometry([[0.15, -0.085], [0.19, -0.105], [0.255, -0.105], [0.285, -0.085], [0.292, -0.04], [0.284, -0.03], [0.284, -0.018], [0.294, -0.01], [0.294, 0.01], [0.284, 0.018], [0.284, 0.03], [0.292, 0.04], [0.285, 0.085], [0.255, 0.105], [0.19, 0.105], [0.15, 0.085]].map(p => new THREE.Vector2(...p)), 22), hallMat({ color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide }, { key: 'blk', col: 'float bn = fbm(wp.xz * 5.0 + wp.y * 9.0); diffuseColor.rgb *= mix(1.0, 0.45 + 0.9 * bn, uW[1]);', uni: { uTint: { value: new THREE.Color(1, 0.3, 0.25) } }, pars: 'uniform vec3 uTint;', light: 'reflectedLight.indirectDiffuse += alb * uW[8] * hE * (0.03 + 0.10 * pow(clamp(dot(-hV, vec3(0.0, 1.0, 0.0)) * 0.5 + 0.6, 0.0, 1.0), 3.0));' }), blocks, g);

  // masca etajului (pentru umbra coaptă) se desenează de sus, în hall.js
  return { group: g, underM, road: rm, roadM, uni, dark, alu, under, GL_FLOOR, GL_REFL, deckRange: [i0, i1] };
}
