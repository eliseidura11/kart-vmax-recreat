// Kartul Sodi RSX2 și pilotul: modelele lui Elis, cu materiale scrise pentru lumina halei.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { hallMat, U } from './light.js';
import { canvas, tex } from './noise.js';

const A = { lod: {}, pil: null, T: {} };
const GL_OBJ = 'varying vec3 vO; varying vec3 vON;\n';
export async function loadKarts(base, hi, step) {
  // texturile din GLB trec prin <img>, nu prin fetch(blob:), pe care unele pagini găzduite îl blochează
  const L = new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'img' }; }), get = async f => { const g = await L.loadAsync(base + f), P = {}; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) P[o.name] = { geo: o.geometry, pos: o.position.clone(), mat: o.material }; }); step(); return P; };
  const tl = new THREE.TextureLoader(), T = async (k, f, srgb) => { const t = await tl.loadAsync(base + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; A.T[k] = { value: t }; };
  const [far, near, bin] = await Promise.all([get('rsx2_lod2.glb'), hi ? get('rsx2_lod0.glb') : null, fetch(base + 'pilot.bin').then(r => { if (!r.ok) throw new Error('pilot.bin ' + r.status); return r.arrayBuffer(); }).then(b => (step(), b)),
    T('uTw', 'twill.jpg', 1), T('uTwN', 'twill_n.jpg'), T('uTwR', 'twill_r.jpg'), T('uWv', 'weave.png'), T('uMk', 'marks.jpg', 1), T('uMkN', 'marks_n.jpg')]);
  A.lod = { far, near: near || far }; A.pil = parsePilot(bin);
}

function parsePilot(b) {
  const L = new Uint32Array(b, 0, 1)[0], J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), o0 = 4 + L, D = { hub: new THREE.Vector3(...J.hub), bones: J.bones, geo: {} };
  for (const m of J.parts) {
    const g = new THREE.BufferGeometry(), c = m.c, V = (T, k, n) => new T(b, o0 + m.o[k], c * n), p = Float32Array.from(V(Int16Array, 'p', 3), v => v / 20000), u = Float32Array.from(V(Int16Array, 'uv', 2), v => v / 4096);
    const col = V(Uint8Array, 'c', 3), r = V(Uint8Array, 'r', 1), me = V(Uint8Array, 'm', 1), kd = V(Uint8Array, 'k', 1), ao = V(Uint8Array, 'ao', 1), C = new Uint8Array(c * 4), K = new Uint8Array(c * 4);
    for (let i = 0; i < c; i++) { C.set([col[i * 3], col[i * 3 + 1], col[i * 3 + 2], r[i]], i * 4); K.set([me[i], kd[i] * 16, ao[i], 0], i * 4); }
    const at = (n, a, s, z = true) => g.setAttribute(n, new THREE.BufferAttribute(a, s, z)); at('position', p, 3, false); at('normal', new Int8Array(V(Int8Array, 'n', 3)), 3); at('uv', u, 2, false); at('aC', C, 4); at('aK', K, 4);
    if (m.o.j !== undefined) { const j = new Uint8Array(V(Uint8Array, 'j', 4)), w = new Uint8Array(V(Uint8Array, 'w', 4)); if (m.n === 'limbs') elbows(J.bones, p, j, w); at('skinIndex', j, 4, false); at('skinWeight', w, 4); }
    g.setIndex(new THREE.BufferAttribute(m.w32 ? new Uint32Array(b, o0 + m.i, m.t) : new Uint16Array(b, o0 + m.i, m.t), 1)); g.computeBoundingSphere(); (D.geo[m.n] ||= [])[m.l] = g;
  }
  return D;
}
// la cot, trecerea dintre braț și antebraț se face treptat
function elbows(bones, p, j, w) {
  const V = a => new THREE.Vector3(...a);
  for (const q of ['L', 'R']) { const ia = bones.findIndex(b => b.n === 'Arm.' + q), jf = bones.findIndex(b => b.n === 'Forearm.' + q), E = V(bones[jf].h), n = V(bones[jf].h).sub(V(bones[ia].h)).normalize().add(V(bones[jf].t).sub(E).normalize()).normalize();
    for (let i = 0; i < p.length / 3; i++) { const x = p[i * 3] - E.x, y = p[i * 3 + 1] - E.y, z = p[i * 3 + 2] - E.z; if (Math.hypot(x, y, z) > 0.13) continue; let arm = 0; for (let k = 0; k < 4; k++) if (j[i * 4 + k] === ia || j[i * 4 + k] === jf) arm += w[i * 4 + k]; if (arm < 200) continue;
      const s = Math.max(0, Math.min(1, (x * n.x + y * n.y + z * n.z) / 0.105 + 0.5)), f = Math.round(s * s * (3 - 2 * s) * 255); j[i * 4] = ia; j[i * 4 + 1] = jf; w[i * 4] = 255 - f; w[i * 4 + 1] = f; w[i * 4 + 2] = w[i * 4 + 3] = 0; } }
}

const numTex = num => tex(canvas(512, 220, (g, w, h) => { g.font = '800 230px "Saira Condensed", "Arial Black", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ecedec'; g.fillText(num, w / 2, h / 2 + 12); }), true, false);
// vopsea lăcuită pe caroserie, plastic mat pe bara de protecție, metal pe cadru; roșul se schimbă după culoarea kartului
function bodyMat(src, color, num) {
  const m = new THREE.MeshPhysicalMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, emissiveMap: src.emissiveMap, emissive: 0xffffff, emissiveIntensity: 5, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.045 });
  for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].anisotropy = 16;
  return hallMat(m, { key: 'rsx', vpars: GL_OBJ, vert: 'vO = position; vON = normal;', uni: { uMain: { value: new THREE.Color(color) }, uNum: { value: numTex(num) } }, pars: GL_OBJ + 'uniform vec3 uMain; uniform sampler2D uNum; float gBody, gDirt;\n',
    col: `vec2 nu = (vMapUv - vec2(0.1318, 0.8105)) / vec2(0.2441, 0.1055); if (nu.x > 0.0 && nu.x < 1.0 && nu.y > 0.0 && nu.y < 1.0) { vec4 nc = texture2D(uNum, vec2(nu.x, nu.y)); diffuseColor.rgb = mix(vec3(0.007), nc.rgb, nc.a); }
      float red = smoothstep(0.1, 0.3, diffuseColor.r - max(diffuseColor.g, diffuseColor.b) * 1.6) * step(-0.80, vO.x); diffuseColor.rgb = mix(diffuseColor.rgb, uMain * clamp(diffuseColor.r / 0.73, 0.0, 1.3), red);
      float lum = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); gBody = step(0.4995, vMapUv.y); float low = 1.0 - smoothstep(0.05, 0.36, vO.y); vec2 q = vO.xz + vO.y * vec2(1.3, 0.7);
      gDirt = smoothstep(0.42, 0.75, fbm(q * 9.0)) * 0.55 + low * 0.45 * smoothstep(0.45, 0.8, fbm(q * vec2(7.0, 11.0))); gDirt = clamp(gDirt, 0.0, 1.0);
      vec3 cB = diffuseColor.rgb * mix(1.0, 0.72, gDirt * 0.6), cP = max(diffuseColor.rgb, vec3(0.011)) + vec3(0.014, 0.0135, 0.013) * gDirt; diffuseColor.rgb = mix(diffuseColor.rgb, mix(cP, cB, gBody), uW[1]);`,
    rough: 'roughnessFactor = mix(clamp(roughnessFactor + gDirt * 0.25, 0.22, 1.0), 0.28 + gDirt * 0.4, gBody);',
    after: sh => { sh.fragmentShader = sh.fragmentShader.replace('material.clearcoat *= uW[3];', 'material.clearcoat *= uW[3] * gBody * (1.0 - 0.75 * gDirt);'); } });
}
// felurile din modelul pilotului: 1 pânză, 2 țesătură, 3 sigle, 4 cască, 5 roșu, 6 vizieră, 7 carbon
function pilotMat(kind, color) {
  const coat = kind !== 'suit', m = coat ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  return hallMat(m, { key: 'pil' + kind, uni: { ...A.T, uHel: { value: new THREE.Color(color) } }, vpars: 'attribute vec4 aC, aK; varying vec4 vC; varying vec3 vK; varying vec2 vU2;\n', vert: 'vC = vec4(pow(aC.rgb, vec3(2.2)), aC.a); vK = vec3(aK.x, aK.y * 15.9375, aK.z); vU2 = uv;',
    pars: `uniform sampler2D uTw, uTwN, uTwR, uWv, uMk, uMkN; uniform vec3 uHel; varying vec4 vC; varying vec3 vK; varying vec2 vU2; vec3 gT; float gRo, gMe, gCoat, gCl;
      vec3 tang(vec3 Nn, vec3 t) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vU2), s1 = dFdy(vU2); vec3 a = cross(q1, Nn), b = cross(Nn, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)), k = d < 1e-24 ? 0.0 : inversesqrt(d); vec3 r = T * k * t.x + B * k * t.y + Nn * t.z; return dot(r, r) > 1e-6 ? normalize(r) : Nn; }\n`,
    col: `int k = int(vK.y + 0.5); vec2 gx = dFdx(vU2), gy = dFdy(vU2); vec3 c = vC.rgb; gRo = vC.a; gMe = vK.x; gT = vec3(0.0, 0.0, 1.0); gCoat = 0.0; gCl = 0.0;
      if (k == 1) { c = textureGrad(uTw, vU2, gx, gy).rgb; gRo = textureGrad(uTwR, vU2, gx, gy).g; gT = textureGrad(uTwN, vU2, gx, gy).xyz * 2.0 - 1.0; gCl = 1.0; }
      else if (k == 2) { gT = textureGrad(uWv, vU2, gx, gy).xyz * 2.0 - 1.0; gCl = 0.5; }
      else if (k == 3) { c = textureGrad(uMk, vU2, gx, gy).rgb; gCoat = ${coat ? '1.0' : '0.0'}; ${coat ? 'if (c.r > 0.5 && c.g > 0.5) c = uHel;' : ''} }
      else if (k == 4) { c = uHel; gCoat = 1.0; gRo = 0.35; } else if (k == 6) { gCoat = 1.0; gRo = 0.1; }
      else if (k == 7) { c = textureGrad(uMk, vU2, gx, gy).rgb * 1.6; gT = textureGrad(uMkN, vU2, gx, gy).xyz * 2.0 - 1.0; gRo = 0.42; gCoat = 0.55; }
      if (k == 1 || k == 2) gT.xy *= 1.8; diffuseColor.rgb = max(c, vec3(0.016)) * 0.9;`,
    rough: 'roughnessFactor = clamp(gRo, 0.06, 1.0);', nor: 'if (gT.z < 0.9999) normal = normalize(mix(normal, tang(normal, normalize(gT)), uW[2]));',
    light: `float ao = sqrt(clamp(vK.z, 0.0, 1.0)), rim = pow(1.0 - nv, 3.0); float ad = mix(${kind === 'wheel' ? '0.65' : '0.42'}, 1.0, ao); reflectedLight.directDiffuse *= ad; reflectedLight.indirectDiffuse *= ad * (1.0 + gCl * 1.2 * rim); ls *= ad;`,
    after: sh => { sh.fragmentShader = sh.fragmentShader.replace('metalnessFactor *= uW[3];', 'metalnessFactor = gMe * uW[3];').replace('material.clearcoat *= uW[3];', 'material.clearcoat *= uW[3] * gCoat;'); } });
}

const AX = new THREE.Vector3(0.99982, -0.01914, 0).normalize(), X = new THREE.Vector3(1, 0, 0);
export class KartVis {
  constructor(scene, { color = 0xd40d12, num = '10', helmet = 0xf1f1ef, near = false, pilot = true }) {
    const L = near ? A.lod.near : A.lod.far, D = A.pil, g = this.group = new THREE.Group(), body = this.body = new THREE.Group(); scene.add(g); g.add(body); this.near = near;
    const mat = bodyMat(L.Root.mat, color, num), mk = (geo, par, m = mat) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
    mk(L.Root.geo, body).position.copy(L.Root.pos); this.wheels = [];
    for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) { const piv = new THREE.Group(), spin = new THREE.Group(); piv.position.copy(L[n].pos); piv.add(spin); g.add(piv); mk(L[n].geo, spin); this.wheels.push({ piv, spin, front: n[6] === 'F' }); }
    if (!pilot) return;
    const lod = near ? 0 : 1, suit = pilotMat('suit', 0xffffff), hm = pilotMat('helmet', helmet), wm = pilotMat('wheel', 0xffffff), bones = D.bones.map(b => { const o = new THREE.Bone(); o.position.set(...b.h); body.add(o); return o; }), ix = Object.fromEntries(D.bones.map((b, i) => [b.n, i])), sk = new THREE.Skeleton(bones, D.bones.map(b => new THREE.Matrix4().makeTranslation(-b.h[0], -b.h[1], -b.h[2])));
    const skin = (n, par) => { const o = new THREE.SkinnedMesh(D.geo[n][lod], suit); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.2); o.castShadow = o.receiveShadow = true; o.bind(sk, new THREE.Matrix4()); par.add(o); return o; };
    this.limbs = skin('limbs', body); this.torso = skin('torso', body); this.head = new THREE.Group(); this.head.position.set(...D.bones[ix.Helmet].h); body.add(this.head); mk(D.geo.helmet[lod], this.head, hm);
    this.steer = new THREE.Group(); this.steer.position.copy(D.hub); body.add(this.steer); mk(D.geo.wheel[lod], this.steer, wm);
    const V = n => new THREE.Vector3(...D.bones[ix[n]].h); this.arms = ['L', 'R'].map(q => ({ S: V('Arm.' + q), E: V('Forearm.' + q), H: V('Hand.' + q), b: [ix['Arm.' + q], ix['Forearm.' + q], ix['Hand.' + q]] })); this.bones = bones; this.pose(0);
  }
  pose(th, fp) { // mâinile rămân pe volan, coatele se îndoaie
    const Q = new THREE.Quaternion().setFromAxisAngle(AX, th), H = this.steer.position; this.steer.quaternion.copy(Q);
    for (const m of this.arms) { const sg = Math.sign(m.S.z), Sh = fp ? new THREE.Vector3(fp[0], fp[1], fp[2] * sg) : m.S, T = m.H.clone().sub(H).applyQuaternion(Q).add(H), Lu = m.S.distanceTo(m.E), Lf = m.E.distanceTo(m.H), dir = T.clone().sub(Sh), d = dir.length(); dir.divideScalar(d); const Dc = Math.min(d, (Lu + Lf) * 0.995), pole = fp ? new THREE.Vector3(0, -0.75, 0.65 * sg) : m.E.clone().sub(m.S); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const x = (Lu * Lu - Lf * Lf + Dc * Dc) / (2 * Dc), h = Math.sqrt(Math.max(0, Lu * Lu - x * x)), E = Sh.clone().addScaledVector(dir, x).addScaledVector(pole, h), B = this.bones, [u, f, w] = m.b;
      m.r ||= [basis(m.S, m.E, m.S, m.H, m.E).invert(), basis(m.E, m.H, m.S, m.H, m.E).invert()];
      B[u].position.copy(Sh); B[u].quaternion.copy(basis(Sh, E, Sh, T, E)).multiply(m.r[0]); B[f].position.copy(E); B[f].quaternion.copy(basis(E, T, Sh, T, E)).multiply(m.r[1]); B[w].position.copy(T); B[w].quaternion.copy(Q); }
  }
  dispose(scene) { scene.remove(this.group); }
}
function basis(p, q, S, H, E) { const x = q.clone().sub(p).normalize(), y = E.clone().sub(S).cross(H.clone().sub(S)).normalize(), z = x.clone().cross(y).normalize(); y.crossVectors(z, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }

export function parkKarts(scene, list) { // karturile din standuri: aceeași geometrie, instanțiată
  const L = A.lod.far, mat = bodyMat(L.Root.mat, 0xd40d12, '7'), o = new THREE.Object3D(), M = new THREE.Matrix4(), out = [];
  for (const n of ['Root', 'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) { const im = new THREE.InstancedMesh(L[n].geo, mat, list.length); list.forEach((p, i) => { o.position.set(p.x, 0, p.z); o.rotation.set(0, -p.h, 0); o.updateMatrix(); im.setMatrixAt(i, M.copy(o.matrix).multiply(new THREE.Matrix4().makeTranslation(L[n].pos.x, L[n].pos.y, L[n].pos.z))); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); out.push(im); }
  return out;
}
