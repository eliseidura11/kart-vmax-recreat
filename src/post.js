// Tot ce se întâmplă după imaginea 3D, într-un singur lanț:
//   ocluzie ambientală (4) -> lumină volumetrică (10) -> neclaritate de mișcare (11) -> bloom și gradare de culoare (12)
import * as THREE from 'three';
import { U, GL_HALL } from './light.js';

const VS = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const RT = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, ...o });
const GL_DEPTH = `uniform sampler2D tD; uniform mat4 iVP; uniform vec3 cam; uniform vec2 px;
vec3 wpos(vec2 u, float d) { vec4 p = iVP * vec4(vec3(u, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n`;

export class Post {
  constructor(renderer, tier) {
    this.r = renderer; this.tier = tier; this.cam = new THREE.Camera(); this.scene = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad); this.scene.matrixWorldAutoUpdate = false;
    this.main = RT({ depthBuffer: true, samples: tier.msaa, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.ao = RT(); this.ao2 = RT(); this.vol = RT(); this.vol2 = RT(); this.a = RT(); this.b = RT(); this.bl = Array.from({ length: 6 }, () => RT()); this.up = Array.from({ length: 5 }, () => RT());
    const c = this.c = { tD: { value: this.main.depthTexture }, iVP: { value: new THREE.Matrix4() }, VP: { value: new THREE.Matrix4() }, pVP: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector3() }, px: { value: new THREE.Vector2() }, frame: { value: 0 }, uW: U.uW };
    const M = (u, fs, def) => new THREE.ShaderMaterial({ uniforms: { ...c, ...u }, vertexShader: VS, fragmentShader: 'varying vec2 v;\n' + fs, depthTest: false, depthWrite: false, toneMapped: false, defines: def || {} });
    const S = v => ({ value: v });

    this.mAO = M({ pr: S(1), V: S(new THREE.Matrix4()) }, GL_DEPTH + `uniform float pr; uniform mat4 V;
      void main() { float d = texture2D(tD, v).r; if (d >= 0.99999) { gl_FragColor = vec4(1.0, 500.0, 0.0, 1.0); return; } vec3 P = wpos(v, d);
        vec3 l = P - wpos(v - vec2(px.x, 0.0), texture2D(tD, v - vec2(px.x, 0.0)).r), r = wpos(v + vec2(px.x, 0.0), texture2D(tD, v + vec2(px.x, 0.0)).r) - P, b = P - wpos(v - vec2(0.0, px.y), texture2D(tD, v - vec2(0.0, px.y)).r), t = wpos(v + vec2(0.0, px.y), texture2D(tD, v + vec2(0.0, px.y)).r) - P;
        vec3 n = normalize(cross(dot(l, l) < dot(r, r) ? l : r, dot(b, b) < dot(t, t) ? b : t)); float z = distance(P, cam), occ = 0.0, a0 = ign(gl_FragCoord.xy) * 6.2832, j = fract(ign(gl_FragCoord.yx + 7.0) + 0.3);
        // două raze: colțurile mari (1,4 m) și îmbinările mici (0,35 m)
        for (int k = 0; k < DIRS; k++) { float an = a0 + float(k) * 6.2832 / float(DIRS); vec2 dr = vec2(cos(an), sin(an) * px.y / px.x); float best = 0.0, bs = 0.0;
          for (int s = 1; s <= STEPS; s++) { float q = (float(s) - j) / float(STEPS); q *= q; vec2 u = v + dr * min(1.4 * pr / z, 0.28) * q + dr * px.x; float dd = texture2D(tD, u).r; vec3 e = wpos(u, dd) - P; float L = length(e); float h = dot(e, n) / max(L, 1e-4) - 0.09; best = max(best, h * (1.0 - smoothstep(0.7, 1.5, L))); bs = max(bs, h * (1.0 - smoothstep(0.12, 0.38, L))); }
          occ += best * 0.75 + bs * 0.6; }
        float ao = clamp(1.0 - occ / float(DIRS) * 1.15, 0.0, 1.0); gl_FragColor = vec4(mix(ao, 1.0, smoothstep(45.0, 80.0, z)), z, 0.0, 1.0); }`, { DIRS: tier.ao[0], STEPS: tier.ao[1] });
    const blur = `uniform sampler2D t; uniform vec2 dir;`;
    this.mAOb = M({ t: S(null), dir: S(new THREE.Vector2()) }, blur + `void main() { vec4 c = texture2D(t, v); float s = c.r, w = 1.0; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec4 q = texture2D(t, v + dir * float(i)); float k = exp(-float(i * i) * 0.12) * max(0.0, 1.0 - abs(q.g - c.g) / (0.04 * c.g + 0.05)); s += q.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`);

    this.mVol = M({ ...U, tS: S(null), sM: S(new THREE.Matrix4()), sun: S(1) }, GL_HALL + GL_DEPTH + `uniform highp sampler2DShadow tS; uniform mat4 sM; uniform float frame, sun;
      void main() { float d = texture2D(tD, v).r; vec3 P = wpos(v, d), D = P - cam; float L = min(length(D), 46.0); D = normalize(D); float st = L / float(STEPS), t = st * ign(gl_FragCoord.xy); vec3 acc = vec3(0.0); float tr = 1.0;
        for (int i = 0; i < STEPS; i++) { vec3 p = cam + D * t; t += st; vec2 hu = hallUv(p.xz); float dk = texture2D(uDeck, hu).r * step(p.y, 3.3);
          float den = (0.30 + 1.3 * exp(-max(p.y, 0.0) * 1.1) + dk * 1.1) * (0.35 + 1.3 * vno(p.xz * 0.45 + vec2(p.y * 0.8 + uTime * 0.10, uTime * 0.06)));
          // doar aerul de lângă un tub se vede; restul halei rămâne negru, fără văl
          vec2 lc = floor((p.xz - uLG.xy) / uLH.xy + 0.5), lp = p.xz - uLG.xy - lc * uLH.xy; float on = lc.x < 0.0 || lc.y < 0.0 || lc.x >= uLH.z || lc.y >= uLH.w ? 0.0 : texture2D(uLamp, (lc + 0.5) / uLH.zw).r;
          vec3 le = vec3(max(abs(lp.x) - 1.2, 0.0), max(uLG.z - p.y, 0.0) * 0.55 + max(p.y - uLG.z, 0.0) * 2.5, lp.y); float ld = dot(le, le); vec4 sc = sM * vec4(p, 1.0); vec3 su = sc.xyz / sc.w; float sh = 1.0;
          if (all(greaterThan(su, vec3(0.0))) && all(lessThan(su, vec3(1.0)))) sh = texture(tS, vec3(su.xy, su.z - 0.001));
          vec3 li = vec3(0.92, 0.97, 1.05) * on * (0.35 + 0.65 * sh * sun) * max(1.0 / (1.0 + ld * 1.6) - 0.10, 0.0) * 0.0042;
          for (int k = 0; k < 8; k++) { if (k >= uKN) break; vec4 q = uKP[k]; vec3 f = vec3(cos(q.w), -0.07, sin(q.w)), sd = vec3(-sin(q.w), 0.0, cos(q.w)), o = q.xyz + vec3(0.0, 0.26, 0.0) + f * 0.95; vec3 e = p - o; if (dot(e, e) > 260.0) continue;
            for (int h = -1; h <= 1; h += 2) { vec3 e2 = e - sd * float(h) * 0.34; float l = length(e2); li += vec3(0.80, 0.90, 1.0) * smoothstep(0.86, 0.998, dot(e2 / l, f)) * smoothstep(0.2, 3.5, l) / (1.0 + l * l * 0.10) * (k == 0 ? 0.0012 : 0.0032) * (0.4 + 0.6 * pow(max(dot(D, -f), 0.0), 2.0) * 3.0); } }
          acc += li * den * tr * st; tr *= exp(-den * st * 0.0045); }
        gl_FragColor = vec4(acc, distance(P, cam)); }`, { STEPS: tier.vol });
    this.mVb = M({ t: S(null), dir: S(new THREE.Vector2()) }, blur + '// în alfa stă distanța: pixelii mâinilor nu se amestecă cu cei ai pistei\nvoid main() { vec4 c = texture2D(t, v); vec3 s = vec3(0.0); float w = 0.0; for (int i = -3; i <= 3; i++) { vec4 q = texture2D(t, v + dir * float(i)); float k = exp(-float(i * i) * 0.16) * max(1e-4, 1.0 - abs(q.a - c.a) / (0.12 * c.a + 0.05)); s += q.rgb * k; w += k; } gl_FragColor = vec4(s / w, c.a); }');
    this.mComp = M({ tC: S(this.main.texture), tA: S(this.ao.texture), tV: S(this.vol.texture), vs: S(new THREE.Vector2()), onA: S(1), onV: S(1) }, GL_DEPTH + 'uniform sampler2D tC, tA, tV; uniform vec2 vs; uniform float onA, onV;\n// mărire care respectă marginile: din cele patru probe vecine contează cele aflate la aceeași distanță\nvec3 fog() { float z = distance(wpos(v, texture2D(tD, v).r), cam); vec2 p = v * vs - 0.5, i = floor(p), f = p - i; vec3 s = vec3(0.0); float w = 0.0; for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec4 q = texelFetch(tV, ivec2(clamp(i + vec2(x, y), vec2(0.0), vs - 1.0)), 0); float k = ((x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y) + 0.01) / (0.02 + abs(q.a - z) / (z + 0.1)); s += q.rgb * k; w += k; } return s / w; }\nvoid main() { vec3 c = min(texture2D(tC, v).rgb, vec3(60.0)); float lum = dot(c, vec3(0.33)), a = mix(1.0, texture2D(tA, v).r, onA * (1.0 - smoothstep(0.8, 3.0, lum))); c *= pow(a, 1.35); c += onV > 0.0 ? fog() * onV : vec3(0.0); gl_FragColor = vec4(c, 1.0); }');

    this.mMB = M({ t: S(null), kM: S(Array.from({ length: 8 }, () => new THREE.Matrix4())), kI: S(Array.from({ length: 8 }, () => new THREE.Matrix4())), kn: S(0), amt: S(1), fp: S(0) }, GL_DEPTH + `uniform sampler2D t; uniform mat4 pVP, kM[8], kI[8]; uniform int kn; uniform float amt, fp;
      // kM: din poziția de acum în cea de acum o imagine; kI: poziția în cutia kartului
      int kid(vec3 P) { for (int i = 0; i < 8; i++) { if (i >= kn) break; vec3 q = (kI[i] * vec4(P, 1.0)).xyz; if (abs(q.x) < 1.1 && abs(q.z) < 0.78 && q.y > 0.025 && q.y < 1.25) return i; } return -1; }
      void main() { float d = texture2D(tD, v).r; vec3 P = wpos(v, d); int id = kid(P); vec4 q = vec4(P, 1.0); if (id >= 0) { for (int i = 0; i < 8; i++) if (i == id) q = kM[i] * q; } vec4 o = pVP * q; vec2 vel = (v - (o.xy / o.w * 0.5 + 0.5)) * amt; if (id == 0) vel *= 1.0 - 0.85 * fp; float l = length(vel); if (l > 0.11) vel *= 0.11 / l;
        vec3 c = texture2D(t, v).rgb; if (l * 1500.0 < 1.0) { gl_FragColor = vec4(c, 1.0); return; } float w = 1.0, j = ign(gl_FragCoord.xy) - 0.5;
        for (int i = 0; i < 16; i++) { vec2 u = v + vel * ((float(i) + 0.5 + j) / 16.0 - 0.5); if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) continue; if (id < 0 && kid(wpos(u, texture2D(tD, u).r)) >= 0) continue; c += min(texture2D(t, u).rgb, vec3(12.0)); w += 1.0; }
        gl_FragColor = vec4(c / w, 1.0); }`);

    this.mDn = M({ t: S(null), q: S(new THREE.Vector2()), first: S(0), ex: S(1) }, 'uniform sampler2D t; uniform vec2 q; uniform float first, ex; void main() { vec3 s = vec3(0.0); float w = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 c = texture2D(t, v + vec2(x, y) * q).rgb; float k = (2.0 - abs(float(x))) * (2.0 - abs(float(y))); if (first > 0.5) { c *= ex; float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.4, 5.0, l); c = min(c, vec3(26.0)); k /= 1.0 + l * 0.25; } s += c * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }');
    this.mUp = M({ t: S(null), lo: S(null), q: S(new THREE.Vector2()), k: S(1) }, 'uniform sampler2D t, lo; uniform vec2 q; uniform float k; void main() { vec3 s = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture2D(lo, v + vec2(x, y) * q).rgb * (2.0 - abs(float(x))) * (2.0 - abs(float(y))) / 16.0; gl_FragColor = vec4(texture2D(t, v).rgb + s * k, 1.0); }');
    this.mFin = M({ t: S(null), tB: S(null), ex: S(1), as: S(1), split: S(0) }, `uniform sampler2D t, tB; uniform float ex, as, frame; uniform float uW[13];
      vec3 aces(vec3 c) { c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c; c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0); }
      // AgX: culorile puternice se decolorează ca pe senzorul unei camere, roșul nu mai devine portocaliu neon
      vec3 agx(vec3 c) { c = mat3(0.856627, 0.137319, 0.111898, 0.0951212, 0.761242, 0.0767994, 0.0482516, 0.101439, 0.811302) * c; c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0); vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
        c = pow(max(c, 0.0), vec3(1.45)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = l + (c - l) * 1.20; c = mat3(1.1271, -0.1413, -0.1413, -0.1106, 1.1578, -0.1106, -0.0165, -0.0165, 1.2519) * c; return pow(clamp(c, 0.0, 1.0), vec3(2.2)); }
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() { vec2 c = v - 0.5; float r2 = dot(c * vec2(as, 1.0), c * vec2(as, 1.0)); vec3 flatC = texture2D(t, v).rgb * ex * 1.25;
        vec2 ca = c * r2 * 0.0030; vec3 col = vec3(texture2D(t, v - ca).r, texture2D(t, v).g, texture2D(t, v + ca).b) * ex; col += texture2D(tB, v).rgb * 0.040;
        col *= 1.0 - 0.26 * smoothstep(0.12, 0.95, r2); col = agx(col * 1.12); float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col *= mix(vec3(1.02, 1.0, 0.95), vec3(1.015, 1.0, 0.965), smoothstep(0.05, 0.6, l));
        col = srgb(max(col, 0.0)); float g = h(gl_FragCoord.xy + fract(frame * 0.137) * 713.0) + h(gl_FragCoord.xy * 1.01 + fract(frame * 0.071) * 391.0) - 1.0; col += g * 0.021 * (1.0 - 0.6 * l);
        gl_FragColor = vec4(mix(srgb(clamp(flatC, 0.0, 1.0)), col, uW[12]), 1.0); }`);
  }
  size(w, h) {
    this.w = w; this.h = h; const s = (r, k) => r.setSize(Math.max(1, Math.ceil(w * k)), Math.max(1, Math.ceil(h * k))), t = this.tier;
    s(this.main, 1); s(this.a, 1); s(this.b, 1); s(this.ao, t.aoS); s(this.ao2, t.aoS); s(this.vol, t.volS); s(this.vol2, t.volS); this.bl.forEach((r, i) => s(r, 0.5 ** (i + 1))); this.up.forEach((r, i) => s(r, 0.5 ** (i + 1)));
    this.mFin.uniforms.as.value = w / h;
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(camera, light, st) { // st: { ex, karts, dt }
    const c = this.c, W = U.uW.value, u = (m, k, v) => { m.uniforms[k].value = v; }; c.frame.value = (c.frame.value + 1) % 1000; c.cam.value.setFromMatrixPosition(camera.matrixWorld);
    c.pVP.value.copy(st.cut ? c.VP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse) : c.VP.value); c.VP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); c.iVP.value.copy(c.VP.value).invert();
    const set = r => c.px.value.set(1 / r.width, 1 / r.height), aoOn = W[4] > 0.01, volOn = W[10] > 0.01;
    if (aoOn) { set(this.ao); u(this.mAO, 'pr', camera.projectionMatrix.elements[0] * 0.5); this.pass(this.mAO, this.ao); for (const [a, b, x, y] of [[this.ao, this.ao2, 1, 0], [this.ao2, this.ao, 0, 1]]) { u(this.mAOb, 't', a.texture); this.mAOb.uniforms.dir.value.set(x / a.width, y / a.height); this.pass(this.mAOb, b); } }
    if (volOn && light.shadow.map) { set(this.vol); u(this.mVol, 'tS', light.shadow.map.depthTexture); u(this.mVol, 'sM', light.shadow.matrix); u(this.mVol, 'sun', 1); this.pass(this.mVol, this.vol); for (const [a, b, x, y] of [[this.vol, this.vol2, 1, 0], [this.vol2, this.vol, 0, 1]]) { u(this.mVb, 't', a.texture); this.mVb.uniforms.dir.value.set(x / a.width, y / a.height); this.pass(this.mVb, b); } }
    u(this.mComp, 'onA', aoOn ? W[4] : 0); u(this.mComp, 'onV', volOn && light.shadow.map ? W[10] : 0); this.mComp.uniforms.vs.value.set(this.vol.width, this.vol.height); this.pass(this.mComp, this.a); let cur = this.a;
    if (W[11] > 0.01 && !st.cut) { set(this.main); const m = this.mMB.uniforms; m.t.value = cur.texture; m.fp.value = st.fp ? 1 : 0; m.kn.value = st.karts.length; st.karts.forEach((k, i) => { m.kI.value[i].copy(k.now).invert(); m.kM.value[i].multiplyMatrices(k.prev, m.kI.value[i]); }); m.amt.value = W[11] * Math.min(2.4, 0.85 * (1 / 60) / Math.max(0.004, st.dt)); this.pass(this.mMB, this.b); cur = this.b; }
    if (W[12] > 0.01) { let src = cur; this.bl.forEach((b, i) => { const m = this.mDn.uniforms; m.t.value = src.texture; m.q.value.set(1 / src.width, 1 / src.height); m.first.value = i ? 0 : 1; m.ex.value = st.ex; this.pass(this.mDn, b); src = b; });
      let lo = this.bl[5]; for (let i = 4; i >= 0; i--) { const m = this.mUp.uniforms; m.t.value = this.bl[i].texture; m.lo.value = lo.texture; m.q.value.set(1 / lo.width, 1 / lo.height); m.k.value = 0.85; this.pass(this.mUp, this.up[i]); lo = this.up[i]; } }
    u(this.mFin, 't', cur.texture); u(this.mFin, 'tB', this.up[0].texture); u(this.mFin, 'ex', st.ex); this.pass(this.mFin, null);
  }
}

// Cuvântul 7: scena văzută din oglindă, cu plan apropiat oblic, ca să nu apară nimic de sub podea
export class Mirror {
  constructor(scale) { this.k = scale; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam = new THREE.PerspectiveCamera(); this.off = U.uRefl.value; U.uRefl.value = this.rt.texture; }
  size(w, h) { this.rt.setSize(Math.max(4, Math.round(w * this.k)), Math.max(4, Math.round(h * this.k))); }
  render(renderer, scene, camera, y) {
    const v = this.cam, p = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), d = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(camera.matrixWorld); if (p.y < y + 0.02) return false;
    v.position.set(p.x, 2 * y - p.y, p.z); v.up.set(up.x, -up.y, up.z).negate(); v.up.set(-up.x, up.y, -up.z); v.lookAt(p.x + d.x, 2 * y - p.y - d.y, p.z + d.z); v.near = camera.near; v.far = camera.far; v.updateMatrixWorld(); v.projectionMatrix.copy(camera.projectionMatrix);
    U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse); U.uReflY.value = y;
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + 0.004).applyMatrix4(v.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = v.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    U.uReflOn.value = 0; U.uRefl.value = this.off; const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, v); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = au; U.uRefl.value = this.rt.texture; U.uReflOn.value = 1; return true;
  }
}
