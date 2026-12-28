// Lumina halei: tuburi LED pe o grilă, agățate la 8,4 m, plus lămpi sub etaj.
//  - iradianța e coaptă o dată, la pornire, pe placa video (umbra etajului iese din geometrie, nu e desenată)
//  - reflexiile tuburilor în caroserii sunt calculate pe pixel, deci alunecă pe vopsea când treci pe sub ele
import * as THREE from 'three';
import { GL_NOISE } from './noise.js';

export const LG = { y: 8.4, px: 5.6, pz: 7.4, hl: 0.62, hw: 0.15, x0: 0, z0: 0, nx: 0, nz: 0 };
export const DECK_Y = 3.32;
const black = new THREE.DataTexture(new Uint8Array(4), 1, 1); black.needsUpdate = true;

// uniformele comune ale tuturor materialelor din hală
export const U = {
  uW: { value: new Float32Array(13).fill(1) },           // cuvintele 1..12: 0 = stins, 1 = aprins
  uLM: { value: black }, uLR: { value: new THREE.Vector4() },
  uDeck: { value: black }, uLamp: { value: black },
  uLG: { value: new THREE.Vector4() }, uLH: { value: new THREE.Vector4() },
  uRefl: { value: black }, uReflM: { value: new THREE.Matrix4() }, uReflY: { value: 0 }, uReflOn: { value: 0 },
  uKP: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 0)) },   // karturile: x, y, z, direcția
  uKN: { value: 0 },
  uTime: { value: 0 }, uGloss: { value: 34 }, uUL: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
};

export const GL_HALL = /* glsl */`
#ifndef GROWS
#define GROWS 1
#endif
uniform float uW[13]; uniform sampler2D uLM, uDeck, uLamp, uRefl; uniform vec4 uLR, uLG, uLH; uniform mat4 uReflM; uniform float uReflY, uReflOn, uTime, uGloss; uniform vec4 uUL[6];
uniform vec4 uKP[8]; uniform int uKN;
${GL_NOISE}
vec2 hallUv(vec2 p) { return (p - uLR.xy) * uLR.zw; }
// câtă lumină cade într-un punct; direcția medie vine din aceeași hartă
float hallE(vec3 p, vec3 n) {
  vec4 L = texture2D(uLM, hallUv(p.xz)); float hi = smoothstep(2.3, 3.3, p.y), E = mix(L.r, L.g, hi);
  E *= mix(1.0, 1.35, smoothstep(3.4, 7.5, p.y));
  float k = dot(n, normalize(vec3(L.b, 1.0, L.a)));
  return E * (0.20 + 0.80 * clamp(k * 0.62 + 0.38, 0.0, 1.0)) * mix(0.55, 1.0, smoothstep(-0.9, 0.1, n.y));
}
float edgeSm(float x) { return x <= -1.0 ? 0.0 : x >= 1.0 ? 1.0 : 0.5 + 0.75 * x - 0.25 * x * x * x; }
// strălucirea tuburilor văzute în direcția R, încețoșată după rugozitate
float lampSpec(vec3 P, vec3 R, float ro) {
  if (R.y < 0.03 || P.y > uLG.z - 0.05) return 0.0;
  float t = (uLG.z - P.y) / R.y, open = 1.0; vec2 h = P.xz + R.xz * t;
  if (P.y < ${DECK_Y.toFixed(2)}) open = 1.0 - texture2D(uDeck, hallUv(P.xz + R.xz * ((${DECK_Y.toFixed(2)} - P.y) / R.y))).r;
  vec2 g = (h - uLG.xy) / uLH.xy, c = floor(g + 0.5), d = abs(g - c) * uLH.xy;
  float br = 0.012 * t + ro * ro * t * 1.25 + 0.02, on = texture2D(uLamp, (c + 0.5) / uLH.zw).r;
  if (c.x < 0.0 || c.y < 0.0 || c.x >= uLH.z || c.y >= uLH.w) on = 0.0;
  vec2 b = vec2(${LG.hl}, ${LG.hw});
  vec2 s = vec2(edgeSm((b.x + d.x) / br) + edgeSm((b.x - d.x) / br) - 1.0, edgeSm((b.y + d.y) / br) + edgeSm((b.y - d.y) / br) - 1.0);
  float spread = smoothstep(0.35, 1.0, br / uLH.y);
  return mix(s.x * s.y * on, 4.0 * b.x * b.y / (uLH.x * uLH.y) * 0.75, spread) * open * exp(-t * 0.018);
}
// luciul lămpilor pe podea: pentru fiecare rând de lămpi din direcția privirii, lobul GGX exact.
// Privit razant, lobul se alungește singur spre tine, de aici dârele lungi de pe asfalt. Fără hărți și fără zgomot, deci nu pâlpâie.
float groundLamps(vec3 P, vec3 N, vec3 V, float al) {
  vec2 dir = -V.xz / max(length(V.xz), 1e-3); float nv = max(dot(N, V), 0.03), h = uLG.z - P.y, sum = 0.0, kv = al * 0.5; if (h < 0.5) return 0.0;
  bool zz = abs(dir.y) > abs(dir.x); vec2 pm = zz ? P.zx : P.xz, dm = zz ? dir.yx : dir, og = zz ? uLG.yx : uLG.xy, sp = zz ? uLH.yx : uLH.xy; float sg = sign(dm.x), r0 = floor((pm.x - og.x) / sp.x * sg) - 0.0;
  for (int i = 0; i < GROWS; i++) { float r = (r0 + float(i)) * sg, m = og.x + r * sp.x, x = pm.y + dm.y * (m - pm.x) / dm.x, b = floor((x - og.y) / sp.y);
    for (int k = 0; k < 2; k++) { vec2 c = zz ? vec2(b + float(k), r) : vec2(r, b + float(k)); if (c.x < 0.0 || c.y < 0.0 || c.x >= uLH.z || c.y >= uLH.w) continue;
      vec3 L = vec3(uLG.x + c.x * uLH.x, uLG.z, uLG.y + c.y * uLH.y) - P; float d2 = dot(L, L), d = sqrt(d2); L /= d; float nl = dot(N, L); if (nl < 0.01) continue;
      vec3 H = normalize(L + V); float nh = dot(N, H), a = al + 0.22 / d, a2 = a * a, q = nh * nh * (a2 - 1.0) + 1.0, D = a2 / (3.1416 * q * q), vh = 1.0 - max(dot(V, H), 0.0);
      float on = texelFetch(uLamp, ivec2(c), 0).r * (1.0 - smoothstep(48.0, 66.0, d)); if (P.y < 2.6) on *= 1.0 - texture2D(uDeck, hallUv(P.xz + L.xz / L.y * (3.3 - P.y))).r;
      sum += on * D * L.y / d2 * nl * 0.25 / ((nl * (1.0 - kv) + kv) * (nv * (1.0 - kv) + kv)) * (0.04 + 0.96 * vh * vh * vh * vh * vh); } }
  if (P.y < 1.2) for (int i = 0; i < 6; i++) { if (uUL[i].w < 0.01) continue; vec3 L = uUL[i].xyz - P; float d2 = dot(L, L) + 0.2, d = sqrt(d2); if (d > 30.0 || L.y < 0.3) continue; L /= d; float nl = max(dot(N, L), 0.01);
    vec3 H = normalize(L + V); float nh = dot(N, H), a = al + 0.16 / d, a2 = a * a, q = nh * nh * (a2 - 1.0) + 1.0, vh = 1.0 - max(dot(V, H), 0.0);
    sum += uUL[i].w * a2 / (3.1416 * q * q) * L.y / d2 * nl * 0.25 / ((nl * (1.0 - kv) + kv) * (nv * (1.0 - kv) + kv)) * (0.04 + 0.96 * vh * vh * vh * vh * vh) * (1.0 - smoothstep(18.0, 28.0, d)); }
  return sum;
}
vec2 dfg(float ro, float nv) { vec4 r = ro * vec4(-1, -0.0275, -0.572, 0.022) + vec4(1, 0.0425, 1.04, -0.04); float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; return vec2(-1.04, 1.04) * a + r.zw; }
// farurile karturilor, pe orice suprafață din fața lor
vec3 heads(vec3 p, vec3 n) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < 8; i++) { if (i >= uKN) break; vec4 k = uKP[i]; vec3 f = vec3(cos(k.w), -0.10, sin(k.w)), v = p - (k.xyz + vec3(0.0, 0.30, 0.0) + f * 0.92); float d = length(v); if (d > 22.0) continue; v /= d;
    s += vec3(0.86, 0.93, 1.0) * smoothstep(0.80, 0.985, dot(v, f)) * (0.25 + 0.75 * max(dot(n, -v), 0.0)) * 1.5 / (1.0 + d * d * 0.10) * smoothstep(0.05, 0.7, d); }
  return s;
}
// umbra de contact: distanța până la caroserie și până la fiecare pneu
float contact(vec3 p) {
  float o = 1.0;
  for (int i = 0; i < 8; i++) { if (i >= uKN) break; vec4 k = uKP[i]; vec2 r = p.xz - k.xz; if (dot(r, r) > 6.0 || abs(p.y - k.y) > 0.5) continue;
    float c = cos(k.w), s = sin(k.w); vec2 q = vec2(c * r.x + s * r.y, -s * r.x + c * r.y);
    vec2 b = abs(q - vec2(0.02, 0.0)) - vec2(0.72, 0.46); float db = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0);
    o *= 1.0 - 0.80 * (1.0 - smoothstep(-0.30, 0.42, db));
    vec2 w = vec2(q.x > -0.03 ? q.x - 0.52 : q.x + 0.586, abs(q.y) - 0.52); o *= 1.0 - 0.72 * exp(-dot(w * vec2(1.0, 1.25), w * vec2(1.0, 1.25)) * 34.0); }
  return o;
}
`;

export const DEF = { rows: 9 };
const chunk = THREE.ShaderChunk.lights_fragment_begin;
if (!chunk.includes('getDirectionalLightInfo( directionalLight, directLight );')) console.warn('three.js: s-a schimbat lights_fragment_begin');
const LIGHTS = chunk.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= hSun;');

/* Materialul comun. o: { phys, col, rough, nor, light, post, pars, vpars, vert, uni, ground, spec, key }
   col/rough/nor/light sunt bucăți GLSL; în ele există wp (poziția în lume), wn (normala geometrică în lume). */
let serial = 0;
export function hallMat(p, o = {}) {
  const m = p.isMaterial ? p : new THREE[o.phys ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial'](p), id = 'h' + (o.key || ++serial);
  m.customProgramCacheKey = () => id;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uni);
    if (o.vpars) sh.vertexShader = o.vpars + sh.vertexShader;
    if (o.vert) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vert);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + `#define GROWS ${DEF.rows}\n` + GL_HALL + (o.pars || ''))
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nvec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix); vec3 wn = normalize(vNormal * mat3(viewMatrix)); if (!gl_FrontFacing) wn = -wn;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (o.col ? `{${o.col}}` : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.rough || '') + '\nroughnessFactor = mix(0.95, roughnessFactor, uW[3]);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= uW[3];')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.nor || ''))
      .replace('#include <lights_fragment_begin>', `
        vec3 hN = normalize(normal * mat3(viewMatrix)), hV = normalize(cameraPosition - wp); float hOpen = wp.y < 3.0 ? 1.0 - texture2D(uDeck, hallUv(wp.xz + vec2(0.9, 0.5) * (3.3 - wp.y) * 0.5)).r : 1.0;
        float hE = mix(1.0, hallE(wp, hN), uW[5]), hC = ${o.ground ? 'mix(1.0, contact(wp), uW[4])' : '1.0'};
        vec4 hL0 = texture2D(uLM, hallUv(wp.xz)); vec3 hSun = vec3(mix(1.0, mix(hL0.r * hOpen, hL0.g, smoothstep(2.3, 3.3, wp.y)), uW[5]) * hC);
        #if defined(USE_CLEARCOAT)
          material.clearcoat *= uW[3];
        #endif
      ` + LIGHTS)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 alb = material.diffuseContribution; float nv = clamp(dot(hN, hV), 0.02, 1.0);
        reflectedLight.indirectDiffuse += alb * vec3(0.97, 0.99, 1.03) * hE * hC * 0.42;
        reflectedLight.directDiffuse += alb * heads(wp, hN) * 0.28 * uW[10];
        vec2 ab = dfg(material.roughness, nv); vec3 F = material.specularColorBlended * ab.x + ab.y;
        float ls = 0.0; vec3 hG = ${o.ground ? 'normalize(mix(wn, hN, 0.12))' : 'hN'}; ${o.ground ? 'float gl0 = 1.0, ga = 0.12;' : 'ls = lampSpec(wp, reflect(-hV, hG), material.roughness) * uW[3];'}
        ${o.light || ''}
        ${o.ground ? 'reflectedLight.indirectSpecular += vec3(1.0, 0.985, 0.955) * groundLamps(wp, hG, hV, ga) * gl0 * uGloss * hC * uW[3] * mix(0.35, 1.0, uW[5]);' : ''}
        reflectedLight.indirectSpecular += F * ls * hC * 11.0 * vec3(0.95, 0.98, 1.04) * mix(0.35, 1.0, uW[5]);
        #if defined(USE_CLEARCOAT)
        { vec3 cN = normalize(clearcoatNormal * mat3(viewMatrix)); float cv = clamp(dot(cN, hV), 0.02, 1.0);
          clearcoatSpecularIndirect += lampSpec(wp, reflect(-hV, cN), material.clearcoatRoughness) * (0.04 + 0.96 * pow(1.0 - cv, 5.0)) * 13.0 * mix(0.35, 1.0, uW[5]); }
        #endif
      }`);
    if (o.after) o.after(sh);
  };
  return m;
}

// coacerea: pentru fiecare punct de pe parter și de la etaj, suma tuburilor vizibile
export function bakeLight(renderer, R, lampTex, deckTex, under) {
  const rt = new THREE.WebGLRenderTarget(400, 560, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false });
  const mat = new THREE.ShaderMaterial({
    uniforms: { uLamp: { value: lampTex }, uDeck: { value: deckTex }, R: { value: R }, G: { value: U.uLG.value }, H: { value: U.uLH.value }, un: { value: under.concat(Array(48).fill(0).map(() => new THREE.Vector4(0, 0, 0, 0))).slice(0, 48) } },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 v; uniform sampler2D uLamp, uDeck; uniform vec4 R, G, H, un[48];
      void main() { vec2 p = R.xy + v / R.zw; float a = 0.0, b = 0.0; vec2 dir = vec2(0.0);
        for (int j = 0; j < 40; j++) { if (float(j) >= H.w) break; for (int i = 0; i < 40; i++) { if (float(i) >= H.z) break;
          float on = texelFetch(uLamp, ivec2(i, j), 0).r; if (on < 0.01) continue; vec2 l = G.xy + vec2(i, j) * H.xy;
          for (int k = -1; k <= 1; k += 2) { vec2 q = l + vec2(float(k) * 0.35, 0.0) - p; float r2 = dot(q, q); if (r2 > 900.0) continue;
            float y0 = G.z, y1 = G.z - 3.6, d0 = r2 + y0 * y0, d1 = r2 + y1 * y1, e0 = on * y0 * y0 / (d0 * d0), e1 = on * y1 * y1 / (d1 * d1);
            e0 *= 1.0 - texture2D(uDeck, (p + q * (${DECK_Y} / y0) - R.xy) * R.zw).r; a += e0; b += e1; dir += q / sqrt(d0) * e0; } } }
        for (int i = 0; i < 48; i++) { vec2 q = un[i].xy - p; float d = dot(q, q) + 9.0; a += un[i].w * 9.0 / (d * d) * 0.7; }
        gl_FragColor = vec4(a * 19.0 + 0.05, b * 14.0 + 0.07, dir * 19.0 / (a * 19.0 + 0.05) * 1.2); }`, depthTest: false, depthWrite: false });
  const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; s.add(q);
  renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null); mat.dispose(); rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  U.uLM.value = rt.texture; return rt;
}
