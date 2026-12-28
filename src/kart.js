// Kartul Sodi RSX2 și pilotul, versiunea V10: modelele lui Elis, împachetate pentru web în trei niveluri de detaliu.
// Fiecare vârf are și ocluzia lui (cât de ascuns e între kart și pilot), calculată dinainte cu raze.
import * as THREE from 'three';
import { hallMat } from './light.js';
import { canvas, tex } from './noise.js';

const A = { lod: {}, T: {}, bones: null };
const FAB = ['suede', 'flex', 'quilt'];
export async function loadKarts(base, hi, step) {
  const dir = base + 'v10/', img = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('nu s-a încărcat ' + f)); i.src = dir + f; });
  const T = async (f, srgb) => { const t = new THREE.Texture(await img(f)); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const bin = async f => { const r = await fetch(dir + f); if (!r.ok) throw new Error(f + ' ' + r.status); const o = parse(await r.arrayBuffer()); step(); return o; };
  // țesăturile și siglele stau într-un singur teanc de texturi, ca tot pilotul să se deseneze dintr-o dată
  const stack = async (files, srgb) => { const n = hi ? 1024 : 512, D = new Uint8Array(n * n * 4 * files.length), im = await Promise.all(files.map(img)); im.forEach((q, k) => canvas(n, n, g => { g.drawImage(q, 0, 0, n, n); D.set(g.getImageData(0, 0, n, n).data, k * n * n * 4); })); const t = new THREE.DataArrayTexture(D, n, n, files.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const [lo, mid, top, map, nor, orm, emi, lay, layN, knit, knitN] = await Promise.all([bin('v10_lo.bin'), bin('v10_mid.bin'), hi ? bin('v10_hi.bin') : null, T(hi ? 'kart_4k.webp' : 'kart_2k.webp', 1), T('kart_n.jpg'), T('kart_orm.jpg'), T('kart_e.webp', 1), stack([...FAB.map(f => f + '.webp'), 'mark.webp', 'print.webp'], 1), stack(FAB.map(f => f + '_nr.jpg')), T('knit.webp', 1), T('knit_nr.jpg')]);
  step(); A.lod = { park: lo.geo, far: (hi ? mid : lo).geo, near: (top || mid).geo }; A.bones = lo.bones; A.pos = lo.pos; A.T = { map, nor, orm, emi, pil: { uLay: { value: lay }, uLayN: { value: layN }, uKn: { value: knit }, uKnN: { value: knitN } } };
}

function parse(b) {
  const L = new Uint32Array(b, 0, 1)[0], J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), o0 = 4 + L, out = { bones: J.bones, geo: {}, pos: {} };
  for (const m of J.parts) {
    const g = new THREE.BufferGeometry(), c = m.c, q = new Int16Array(b, o0 + m.p, c * 4), p = new Float32Array(c * 3), nb = new THREE.InterleavedBuffer(new Int8Array(b, o0 + m.nn, c * 4), 4); for (let i = 0; i < c; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = q[i * 4 + k] / 30000;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('aAO', new THREE.InterleavedBufferAttribute(nb, 1, 3, true));
    if (m.k) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, o0 + m.u, c * 2), 2, true));
    else { g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(new Int16Array(b, o0 + m.u, c * 2), v => v / 4096), 2)); const kd = new Float32Array(c); for (let i = 0; i < c; i++) kd[i] = q[i * 4 + 3]; g.setAttribute('aKind', new THREE.BufferAttribute(kd, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(b, o0 + m.j, c * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(b, o0 + m.wt, c * 4), 4, true)); }
    g.setIndex(new THREE.BufferAttribute(m.w ? new Uint32Array(b, o0 + m.i, m.t) : new Uint16Array(b, o0 + m.i, m.t), 1)); g.computeBoundingSphere(); out.geo[m.n] = g; out.pos[m.n] = new THREE.Vector3(...m.o);
  }
  return out;
}

const AO = (lo, extra = '') => `float ad = mix(${lo}, 1.0, smoothstep(0.0, 0.85, vAO)); reflectedLight.directDiffuse *= mix(0.55, 1.0, ad); reflectedLight.indirectDiffuse *= ad; reflectedLight.indirectSpecular *= ad; ls *= smoothstep(0.05, 0.6, vAO); ${extra}`;
const numTex = num => tex(canvas(512, 220, (g, w, h) => { g.font = '800 230px "Saira Condensed", "Arial Black", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ecedec'; g.fillText(num, w / 2, h / 2 + 12); }), true, false);
// vopsea lăcuită pe caroserie, plastic mat pe bara de protecție, metal pe cadru; roșul ia culoarea kartului
function bodyMat(color, num) {
  const t = A.T, m = new THREE.MeshPhysicalMaterial({ map: t.map, normalMap: t.nor, normalScale: new THREE.Vector2(0.31, -0.31), roughnessMap: t.orm, metalnessMap: t.orm, emissiveMap: t.emi, emissive: 0xffffff, emissiveIntensity: 5, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.045, side: THREE.DoubleSide });
  const own = num === '10';   // kartul tău păstrează grafica din model
  return hallMat(m, { key: 'rsx' + own, vpars: 'attribute float aAO; varying float vAO; varying vec3 vO;\n', vert: 'vO = position; vAO = aAO;', uni: { uMain: { value: new THREE.Color(color) }, uNum: { value: own ? null : numTex(num) } }, pars: 'varying float vAO; varying vec3 vO; uniform vec3 uMain; uniform sampler2D uNum; float gBody, gDirt;\n',
    col: `${own ? '' : `vec2 nu = (vMapUv - vec2(0.1250, 0.0790)) / vec2(0.2570, 0.1170); if (nu.x > 0.0 && nu.x < 1.0 && nu.y > 0.0 && nu.y < 1.0) { vec4 nc = texture2D(uNum, vec2(nu.x, 1.0 - nu.y)); float wh = smoothstep(0.1, 0.4, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))); diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.010, 0.010, 0.012), wh), nc.rgb, nc.a); }
      float red = smoothstep(0.1, 0.3, diffuseColor.r - max(diffuseColor.g, diffuseColor.b) * 1.6) * step(-0.80, vO.x); diffuseColor.rgb = mix(diffuseColor.rgb, uMain * clamp(diffuseColor.r / 0.73, 0.0, 1.3), red);`}
      { float rd = smoothstep(0.08, 0.3, diffuseColor.r - max(diffuseColor.g, diffuseColor.b) * 1.6); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.34, 0.20, 0.27), rd); }
      gBody = step(vMapUv.y, 0.4995); float low = 1.0 - smoothstep(0.05, 0.36, vO.y); vec2 q = vO.xz + vO.y * vec2(1.3, 0.7);
      gDirt = clamp(smoothstep(0.42, 0.75, fbm(q * 9.0)) * 0.4 + low * 0.45 * smoothstep(0.45, 0.8, fbm(q * vec2(7.0, 11.0))) + (1.0 - vAO) * 0.25, 0.0, 1.0);
      vec3 cB = diffuseColor.rgb * mix(1.0, 0.74, gDirt * 0.6), cP = max(diffuseColor.rgb, vec3(0.011)) + vec3(0.012, 0.0115, 0.011) * gDirt; diffuseColor.rgb = mix(diffuseColor.rgb, mix(cP, cB, gBody), uW[1]);`,
    rough: 'roughnessFactor = mix(clamp(roughnessFactor + gDirt * 0.25, 0.2, 1.0), clamp(roughnessFactor, 0.2, 0.5) + gDirt * 0.3, gBody);', light: AO('0.16'),
    after: sh => { sh.fragmentShader = sh.fragmentShader.replace('material.clearcoat *= uW[3];', 'material.clearcoat *= uW[3] * gBody * (1.0 - 0.7 * gDirt) * smoothstep(0.05, 0.5, vAO);'); } });
}
// pilotul: 14 materiale din model, alese pe vârf; țesăturile vin din teancul de texturi
function pilotMat(kind, helmet, accent) {
  const coat = kind === 'helmet', m = coat ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  return hallMat(m, { key: 'pil' + kind, uni: { ...A.T.pil, uHel: { value: new THREE.Color(helmet) }, uAcc: { value: new THREE.Color(accent) } }, vpars: 'attribute float aAO, aKind; varying float vAO, vKi; varying vec2 vU2;\n', vert: 'vAO = aAO; vKi = aKind; vU2 = uv;',
    pars: `uniform highp sampler2DArray uLay, uLayN; uniform sampler2D uKn, uKnN; uniform vec3 uHel, uAcc; varying float vAO, vKi; varying vec2 vU2; vec3 gT; float gRo, gMe, gCoat, gCl;
      vec3 tang(vec3 Nn, vec3 t) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vU2), s1 = dFdy(vU2); vec3 a = cross(q1, Nn), b = cross(Nn, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)), k = d < 1e-24 ? 0.0 : inversesqrt(d); vec3 r = T * k * t.x + B * k * t.y + Nn * t.z; return dot(r, r) > 1e-6 ? normalize(r) : Nn; }
      vec3 unN(vec4 q, float s) { vec2 n = (q.xy * 2.0 - 1.0) * s; return vec3(n.x, -n.y, sqrt(max(0.05, 1.0 - dot(n, n)))); }\n`,
    col: `int k = int(vKi + 0.5); vec2 gx = dFdx(vU2), gy = dFdy(vU2); vec3 c = vec3(0.02); gRo = 0.6; gMe = 0.0; gT = vec3(0.0, 0.0, 1.0); gCoat = 0.0; gCl = 0.0;
      if (k == 0 || k == 13 || k == 3 || k == 6) { float L = k == 3 ? 1.0 : k == 6 ? 2.0 : 0.0; vec4 q = textureGrad(uLayN, vec3(vU2, L), gx, gy); c = textureGrad(uLay, vec3(vU2, L), gx, gy).rgb * 1.25; gRo = q.b; gT = unN(q, k == 6 ? 1.5 : 1.2); gCl = 1.0; }
      else if (k == 8) { vec4 q = textureGrad(uKnN, vU2, gx, gy); c = textureGrad(uKn, vU2, gx, gy).rgb; gRo = q.b; gT = unN(q, 1.4); gCl = 1.0; float r = smoothstep(0.05, 0.25, c.r - max(c.g, c.b) * 1.5); c = mix(c * 1.25, uAcc * c.r * 1.7, r); }
      else if (k == 1) { c = textureGrad(uLay, vec3(vU2, 3.0), gx, gy).rgb; float r = smoothstep(0.1, 0.4, c.r - max(c.g, c.b) * 1.5); c = mix(c, uAcc, r); gRo = 0.56; }
      else if (k == 2) { c = uAcc * 0.95; gRo = 0.58; gCl = 0.4; } else if (k == 4) { c = vec3(0.55); gRo = 0.6; } else if (k == 5) { c = vec3(0.325, 0.344, 0.379); gMe = 0.8; gRo = 0.29; } else if (k == 7) { c = vec3(0.194); gRo = 0.82; }
      else if (k == 9) { c = uHel; gRo = 0.22; gCoat = 1.0; } else if (k == 10) { c = vec3(0.010, 0.014, 0.022); gMe = 0.4; gRo = 0.07; gCoat = 1.0; } else if (k == 11) { c = vec3(0.004); gRo = 0.26; gCoat = 0.8; }
      else if (k == 12) { vec3 p = textureGrad(uLay, vec3(vU2, 4.0), gx, gy).rgb; float r = smoothstep(0.1, 0.4, p.r - p.g * 1.5), w = smoothstep(0.2, 0.7, p.g); c = mix(mix(dot(uHel, vec3(0.33)) < 0.12 ? vec3(0.8) : vec3(0.006), uHel, w), r > 0.0 && dot(abs(uHel - uAcc), vec3(1.0)) > 0.3 ? uAcc : vec3(0.6, 0.0, 0.0), r); gRo = 0.21; gCoat = 1.0; }
      c *= mix(vec3(1.0), vec3(0.30, 0.18, 0.24), smoothstep(0.06, 0.25, c.r - max(c.g, c.b) * 1.6)); diffuseColor.rgb = max(c, vec3(0.006));`,
    rough: 'roughnessFactor = clamp(gRo, 0.06, 1.0);', nor: 'if (gT.z < 0.9999) normal = normalize(mix(normal, tang(normal, normalize(gT)), uW[2]));',
    light: AO('0.18', 'float sp = mix(1.0, 0.35, step(0.5, gCl)); F *= sp; reflectedLight.directSpecular *= sp; reflectedLight.indirectSpecular *= sp; reflectedLight.indirectDiffuse *= 1.0 + gCl * 1.3 * pow(1.0 - nv, 3.0);'),
    after: sh => { sh.fragmentShader = sh.fragmentShader.replace('metalnessFactor *= uW[3];', 'metalnessFactor = gMe * uW[3];').replace('material.clearcoat *= uW[3];', 'material.clearcoat *= uW[3] * gCoat * smoothstep(0.05, 0.5, vAO);'); } });
}

const AX = new THREE.Vector3(0.99982, -0.01914, 0).normalize(), X = new THREE.Vector3(1, 0, 0);
export class KartVis {
  constructor(scene, { color = 0xd40d12, num = '10', helmet = 0xf1f1ef, near = false }) {
    const L = near ? A.lod.near : A.lod.far, P = A.pos, g = this.group = new THREE.Group(), body = this.body = new THREE.Group(); scene.add(g); g.add(body); this.near = near;
    const mat = bodyMat(color, num); this.parts = { body: [], suit: [], helm: [] }; const mk = (geo, par, m = mat) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; par.add(o); this.parts[m === mat ? 'body' : 'helm'].push(o); return o; };
    mk(L.Root, body); this.wheels = [];
    for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) { const piv = new THREE.Group(), spin = new THREE.Group(); piv.position.copy(P[n]); piv.add(spin); g.add(piv); mk(L[n], spin); this.wheels.push({ piv, spin, front: n[6] === 'F' }); }
    const acc = num === '10' ? 0xca0c19 : color, suit = pilotMat('suit', helmet, acc), hm = pilotMat('helmet', helmet, acc), B = A.bones, bones = B.map(b => { const o = new THREE.Bone(); o.position.set(...b.h); body.add(o); return o; }), ix = Object.fromEntries(B.map((b, i) => [b.n, i])), sk = new THREE.Skeleton(bones, B.map(b => new THREE.Matrix4().makeTranslation(-b.h[0], -b.h[1], -b.h[2])));
    const skin = n => { const o = new THREE.SkinnedMesh(L[n], suit); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.2); o.castShadow = o.receiveShadow = true; o.bind(sk, new THREE.Matrix4()); body.add(o); this.parts.suit.push(o); return o; };
    this.limbs = skin('limbs'); this.torso = skin('torso'); this.head = new THREE.Group(); this.head.position.copy(P.helmet); body.add(this.head); mk(L.helmet, this.head, hm);
    this.steer = new THREE.Group(); this.steer.position.copy(P.Steering); body.add(this.steer); mk(L.Steering, this.steer);
    const V = n => new THREE.Vector3(...B[ix[n]].h); this.arms = ['L', 'R'].map(q => ({ S: V('Arm.' + q), E: V('Forearm.' + q), H: V('Hand.' + q), b: [ix['Arm.' + q], ix['Forearm.' + q], ix['Hand.' + q]] })); this.bones = bones; this.pose(0); this.look = num + color;
  }
  setLook({ color, num, helmet }) { // alt pilot în același kart: se schimbă doar materialele, programele sunt deja compilate
    if (this.look === num + color) return; this.look = num + color; const acc = num === '10' ? 0xca0c19 : color, n = { body: bodyMat(color, num), suit: pilotMat('suit', helmet, acc), helm: pilotMat('helmet', helmet, acc) };
    for (const k in n) { const old = this.parts[k][0].material; this.parts[k].forEach(o => { o.material = n[k]; }); old.dispose(); }
  }
  setTag(name) { // numele deasupra căștii
    if (this.tag) { this.group.remove(this.tag); this.tag.material.map.dispose(); this.tag.material.dispose(); this.tag = null; } if (!name) return;
    const t = tex(canvas(512, 96, (g, w, h) => { g.font = '800 66px "Saira Condensed", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(name, w / 2, h / 2 + 4); g.fillStyle = '#fff'; g.fillText(name, w / 2, h / 2 + 4); }), true, false);
    const s = this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: 0x7a7a7a, transparent: true, depthWrite: false })); s.scale.set(1.25, 0.234, 1); s.position.set(-0.45, 1.36, 0); s.renderOrder = 6; this.group.add(s);
  }
  pose(th, fp) { // mâinile rămân pe volan, coatele se îndoaie
    const Q = new THREE.Quaternion().setFromAxisAngle(AX, th), H = this.steer.position; this.steer.quaternion.copy(Q);
    for (const m of this.arms) { const sg = Math.sign(m.S.z), Sh = fp ? new THREE.Vector3(fp[0], fp[1], fp[2] * sg) : m.S, T = m.H.clone().sub(H).applyQuaternion(Q).add(H), Lu = m.S.distanceTo(m.E), Lf = m.E.distanceTo(m.H), dir = T.clone().sub(Sh), d = dir.length(); dir.divideScalar(d); const Dc = Math.min(d, (Lu + Lf) * 0.995), pole = fp ? new THREE.Vector3(0, -0.75, 0.65 * sg) : m.E.clone().sub(m.S); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const x = (Lu * Lu - Lf * Lf + Dc * Dc) / (2 * Dc), h = Math.sqrt(Math.max(0, Lu * Lu - x * x)), E = Sh.clone().addScaledVector(dir, x).addScaledVector(pole, h), B = this.bones, [u, f, w] = m.b;
      m.r ||= [basis(m.S, m.E, m.S, m.H, m.E).invert(), basis(m.E, m.H, m.S, m.H, m.E).invert()];
      const qu = basis(Sh, E, Sh, T, E).multiply(m.r[0]), qf = basis(E, T, Sh, T, E).multiply(m.r[1]);
      // răsucirea palmei se împarte pe tot brațul, ca la un om: altfel încheietura mănușii se strânge
      m.af ||= m.H.clone().sub(m.E).normalize(); m.au ||= m.E.clone().sub(m.S).normalize(); const rel = qf.clone().invert().multiply(Q), tw = 2 * Math.atan2(rel.x * m.af.x + rel.y * m.af.y + rel.z * m.af.z, rel.w), a = Math.atan2(Math.sin(tw), Math.cos(tw));
      qf.multiply(new THREE.Quaternion().setFromAxisAngle(m.af, a * 0.82)); qu.multiply(new THREE.Quaternion().setFromAxisAngle(m.au, a * 0.42));
      B[u].position.copy(Sh); B[u].quaternion.copy(qu); B[f].position.copy(E); B[f].quaternion.copy(qf); B[w].position.copy(T); B[w].quaternion.copy(Q); }
  }
  dispose(scene) { scene.remove(this.group); }
}
function basis(p, q, S, H, E) { const x = q.clone().sub(p).normalize(), y = E.clone().sub(S).cross(H.clone().sub(S)).normalize(), z = x.clone().cross(y).normalize(); y.crossVectors(z, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }

export function parkKarts(scene, list) { // karturile din standuri: aceeași geometrie, instanțiată
  const L = A.lod.park, mat = bodyMat(0xd40d12, '7'), o = new THREE.Object3D(), M = new THREE.Matrix4(), out = [];
  for (const n of ['Root', 'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR', 'Steering']) { const im = new THREE.InstancedMesh(L[n], mat, list.length); list.forEach((p, i) => { o.position.set(p.x, 0, p.z); o.rotation.set(0, -p.h, 0); o.updateMatrix(); im.setMatrixAt(i, M.copy(o.matrix).multiply(new THREE.Matrix4().makeTranslation(A.pos[n].x, A.pos[n].y, A.pos[n].z))); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); out.push(im); }
  return out;
}
