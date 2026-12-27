// Hala: podea lustruită, tavan și grinzi negre, tuburi LED suspendate, stâlpi în carouri, bannere, standuri, poarta de start.
import * as THREE from 'three';
import { S, N, DS, HW, inst, roadDist, wordmark, scratches, Quads } from './track.js';
import { hallMat, LG, U, DECK_Y } from './light.js';
import { canvas, tex, rng } from './noise.js';

export function buildHall(scene, IMG, T) {
  const g = new THREE.Group(); scene.add(g);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const s of S) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); }
  const X0 = x0 - 11, X1 = x1 + 11, Z0 = z0 - 11, Z1 = z1 + 21, H = 11.2, W = X1 - X0, D = Z1 - Z0, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2, PZ = z1 + 8.5;
  U.uLR.value.set(X0, Z0, 1 / W, 1 / D);
  const add = (geo, mat, x, y, z, ry = 0, sh = false, par = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = sh; m.receiveShadow = true; par.add(m); return m; };
  const Box = (a, b, c) => new THREE.BoxGeometry(a, b, c);

  // ---------- lămpile
  LG.nx = Math.floor((W - 4) / LG.px) + 1; LG.nz = Math.floor((D - 4) / LG.pz) + 1; LG.x0 = X0 + (W - (LG.nx - 1) * LG.px) / 2; LG.z0 = Z0 + (D - (LG.nz - 1) * LG.pz) / 2;
  U.uLG.value.set(LG.x0, LG.z0, LG.y, 0); U.uLH.value.set(LG.px, LG.pz, LG.nx, LG.nz);
  const on = new Uint8Array(LG.nx * LG.nz * 4), lamps = [], r = rng(4);
  for (let j = 0; j < LG.nz; j++) for (let i = 0; i < LG.nx; i++) { const x = LG.x0 + i * LG.px, z = LG.z0 + j * LG.pz, near = roadDist(x, z) < HW + 3.5 || (z > PZ - 3 && Math.abs(x + 2) < 26); const q = r(); let v = near ? (q < 0.07 ? 0.12 : 0.78 + 0.22 * r()) : 0; on[(j * LG.nx + i) * 4] = v * 255; if (v) lamps.push({ x, y: LG.y, z, v }); }
  const lampTex = new THREE.DataTexture(on, LG.nx, LG.nz); lampTex.needsUpdate = true; U.uLamp.value = lampTex;
  const tubeM = new THREE.MeshBasicMaterial({ color: 0xffffff }); const tubes = inst(new THREE.CapsuleGeometry(0.034, LG.hl * 2 - 0.07, 4, 8).rotateZ(Math.PI / 2), tubeM, lamps, g, m => { m.castShadow = m.receiveShadow = false; });
  lamps.forEach((l, i) => tubes.setColorAt(i, new THREE.Color(13.5 * l.v, 14 * l.v, 14.8 * l.v))); tubes.name = 'tuburi';
  const housing = hallMat({ color: 0x0c0c0d, roughness: 0.5 }, { key: 'plain' });
  inst(Box(LG.hl * 2 + 0.1, 0.05, 0.13), housing, lamps.map(l => ({ ...l, y: LG.y + 0.065 })), g, m => { m.castShadow = false; });

  // ---------- masca etajului, văzută de sus
  const deckC = canvas(400, 560, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = (HW * 2 + 0.8) / W * w; c.lineJoin = 'round'; c.beginPath(); for (let i = 768; i < 1100; i++) c.lineTo((S[i].x - X0) / W * w, (S[i].z - Z0) / D * h); c.stroke(); });
  const deckTex = tex(deckC, false, false); deckTex.flipY = false; U.uDeck.value = deckTex;

  // ---------- podeaua: beton sclivisit, cu luciu
  const floorM = hallMat({ roughness: 0.3 }, { key: 'floor', ground: true, uni: T.uni, vpars: 'varying vec4 vR; varying vec3 vQ;\n', vert: 'vR = vec4(0.0); vQ = vec3(0.0);', pars: T.GL_FLOOR,
    col: `vec2 q = wp.xz; float t = texture2D(uCon, q * 0.13).g * 0.6 + texture2D(uCon, q.yx * 0.31 + 0.4).g * 0.4, m = fbm(q * 0.4); float v = 0.012 + t * 0.32 * (0.5 + m); vec2 j = abs(fract(q / 5.0) - 0.5) * 5.0; v *= 1.0 - 0.7 * (1.0 - smoothstep(0.006, 0.02, 2.5 - max(j.x, j.y))); diffuseColor.rgb = mix(vec3(0.05), vec3(v, v, v * 1.03), uW[1]);`,
    rough: 'float fm = fbm(wp.xz * 0.55), fs = fbm(wp.xz * 3.1); roughnessFactor = 0.15 + 0.22 * smoothstep(0.38, 0.75, fm) + 0.10 * fs;',
    nor: 'normal = normalize(normal + (viewMatrix * vec4((fbm(wp.xz * 0.9) - 0.5) * 0.012, 0.0, (fbm(wp.xz * 0.9 + 40.0) - 0.5) * 0.012, 0.0)).xyz * uW[2]);', light: T.GL_REFL });
  const fl = add(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), floorM, cx, -0.012, cz); fl.name = 'podea';

  // ---------- pereții din tablă cutată, tavanul
  const wallM = hallMat({ color: 0x1c1d20, roughness: 0.6, metalness: 0.15 }, { key: 'wall', pars: 'uniform sampler2D uCon;', uni: T.uni, col: 'float u = abs(wn.x) > 0.5 ? wp.z : wp.x; float t = texture2D(uCon, vec2(u, wp.y) * 0.12).g; diffuseColor.rgb *= mix(1.0, 0.4 + t * 5.5, uW[1]);',
    nor: 'float uu = (abs(wn.x) > 0.5 ? wp.z : wp.x) * 4.0, ff = fract(uu), sl = (smoothstep(0.08, 0.14, ff) - smoothstep(0.2, 0.26, ff)) - (smoothstep(0.58, 0.64, ff) - smoothstep(0.7, 0.76, ff)); normal = normalize(normal + (viewMatrix * vec4(abs(wn.x) > 0.5 ? vec3(0.0, 0.0, sl) : vec3(sl, 0.0, 0.0), 0.0)).xyz * 0.7 * uW[2] * exp(-length(vViewPosition) * 0.03));' });
  for (const [w, x, z, ry] of [[W, cx, Z0, 0], [W, cx, Z1, Math.PI], [D, X0, cz, Math.PI / 2], [D, X1, cz, -Math.PI / 2]]) add(new THREE.PlaneGeometry(w, H), wallM, x, H / 2, z, ry);
  const base = hallMat({ color: 0x8f100b, roughness: 0.45 }, { key: 'plain' });
  for (const [w, x, z, ry] of [[W, cx, Z0 + 0.03, 0], [W, cx, Z1 - 0.03, 0], [D, X0 + 0.03, cz, Math.PI / 2], [D, X1 - 0.03, cz, Math.PI / 2]]) add(Box(w, 0.22, 0.05), base, x, 2.25, z, ry);
  add(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), hallMat({ color: 0x0a0a0b, roughness: 0.95 }, { key: 'plain' }), cx, H, cz);

  // ---------- grinzi cu zăbrele, conducte, trasee de cabluri
  const bars = [], bar = (a, b, rad) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b); bars.push([A, B, rad]); };
  const truss = (a, b, h, n, rad, dz = 0) => { const L = [0, 1, 2].map(k => b[k] - a[k]), P = (t, y) => [a[0] + L[0] * t, a[1] + L[1] * t + y, a[2] + L[2] * t + dz]; bar(P(0, 0), P(1, 0), rad); bar(P(0, h), P(1, h), rad); for (let i = 0; i < n; i++) { bar(P(i / n, 0), P((i + 0.5) / n, h), rad * 0.55); bar(P((i + 0.5) / n, h), P((i + 1) / n, 0), rad * 0.55); } };
  const rows = []; for (let z = Z0 + 6; z < Z1 - 2; z += 12.4) { rows.push(z); truss([X0, 9.35, z], [X1, 9.35, z], 1.2, 30, 0.06, -0.09); truss([X0, 9.35, z], [X1, 9.35, z], 1.2, 30, 0.06, 0.09); }
  const barMesh = (list, mat, seg = 6) => { const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, seg), mat, list.length), o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(); list.forEach(([a, b, q], i) => { d.subVectors(b, a); const l = d.length(); o.position.addVectors(a, b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(up, d.divideScalar(l)); o.scale.set(q, l, q); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.computeBoundingSphere(); m.receiveShadow = true; g.add(m); return m; };
  const beamM = hallMat({ color: 0x1a1b1e, roughness: 0.6, metalness: 0.2 }, { key: 'plain' }); barMesh(bars.splice(0), beamM, 5);
  for (let x = X0 + 3; x < X1; x += 4.2) add(Box(0.14, 0.28, D), beamM, x, H - 0.2, cz);
  for (let j = 0; j < LG.nz; j++) add(Box(W - 2, 0.05, 0.06), beamM, cx, LG.y + 0.14, LG.z0 + j * LG.pz);
  inst(Box(0.012, H - LG.y - 0.3, 0.012), beamM, lamps.flatMap(l => [-0.9, 0.9].map(o => ({ x: l.x + o, y: (H + LG.y) / 2, z: l.z }))), g, m => { m.castShadow = false; });
  const ductM = hallMat({ color: 0x8f9398, roughness: 0.32, metalness: 0.85 }, { key: 'plain' }), rings = [];
  for (const x of [X0 + W * 0.26, X0 + W * 0.73]) { add(new THREE.CylinderGeometry(0.45, 0.45, D - 1, 24, 1, true).rotateX(Math.PI / 2), ductM, x, 9.0, cz); for (let z = Z0 + 1; z < Z1; z += 1.8) rings.push({ x, y: 9.0, z }); }
  inst(new THREE.TorusGeometry(0.455, 0.022, 6, 24), ductM, rings, g, m => { m.castShadow = false; });

  // ---------- stâlpii halei, îmbrăcați în carouri
  const wrapT = tex(canvas(512, 1024, (c, w, h) => { c.fillStyle = '#0f0f11'; c.fillRect(0, 0, w, h); const k = w / 8; for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) { const f = Math.min(1, Math.abs(y / 15 - 0.5) * 3 - 0.25); if ((x + y) % 2 && f > 0) { c.fillStyle = `rgba(222,220,214,${f})`; c.fillRect(x * k, y * k, k + 0.5, k + 0.5); } } for (const x of [w * 0.25, w * 0.75]) { c.save(); c.translate(x, h * 0.5); c.rotate(-Math.PI / 2); wordmark(c, 0, 0, 92); c.restore(); } scratches(c, w, h, 160, 3); }));
  const wrapM = hallMat({ map: wrapT, roughness: 0.38 }, { key: 'wrap', col: 'diffuseColor.rgb *= mix(1.0, 0.65 + 0.6 * fbm(wp.xy * 1.7 + wp.z), uW[1]);' }), colM = hallMat({ color: 0x232428, roughness: 0.7 }, { key: 'plain' }), cols = [];
  let best = { n: -1 }; for (let ox = 2; ox < 13; ox += 0.5) { const l = []; for (const z of rows) for (let x = X0 + ox; x < X1 - 1.5; x += 11) if (roadDist(x, z) > HW + 0.95 && !(z > PZ - 1 && Math.abs(x + 2) < 18)) l.push({ x, z }); if (l.length > best.n) best = { n: l.length, l }; }
  cols.push(...best.l);
  inst(new THREE.CylinderGeometry(0.3, 0.3, 9.4, 20).translate(0, 4.7, 0), colM, cols.map(c => ({ ...c, y: 0 })), g); inst(new THREE.CylinderGeometry(0.40, 0.40, 2.6, 28, 1, true).translate(0, 1.3, 0), wrapM, cols.map((c, i) => ({ ...c, y: 0.35, h: i })), g); inst(new THREE.CylinderGeometry(0.62, 0.3, 0.55, 4).rotateY(Math.PI / 4).translate(0, 9.2, 0), colM, cols.map(c => ({ ...c, y: 0 })), g);

  // ---------- bannerele: print pe pânză, lumina trece puțin prin ele
  const banner = k => tex(canvas(1536, 512, (c, w, h) => { const q = rng(20 + k), gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#08080a'); gr.addColorStop(0.55, k ? '#1a0607' : '#0f0f12'); gr.addColorStop(1, k === 1 ? '#b0120c' : '#4a0806'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 70; i++) { const y = h * (0.15 + q() * 0.8), l = c.createLinearGradient(0, 0, w, 0), a = q() * 0.35; l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(0.2 + q() * 0.6, `rgba(${200 + q() * 55 | 0},${q() * 50 | 0},${q() * 25 | 0},${a})`); l.addColorStop(1, 'rgba(0,0,0,0)'); c.strokeStyle = l; c.lineWidth = 1 + q() ** 3 * 18; c.beginPath(); c.moveTo(0, y + 60); c.bezierCurveTo(w * 0.35, y, w * 0.7, y - 30, w, y - 110); c.stroke(); } c.globalCompositeOperation = 'source-over';
    if (k === 2) { for (let x = 0; x < 9; x++) for (let y = 0; y < 8; y++) { c.fillStyle = (x + y) % 2 ? '#0b0b0c' : '#d8d6d0'; c.globalAlpha = 1 - x / 9; c.fillRect(x * 64, y * 64 + Math.sin(x * 0.7) * 14, 65, 65); } c.globalAlpha = 1; }
    wordmark(c, w * (k === 2 ? 0.64 : 0.5), h * 0.44, k === 2 ? 150 : 185, '#f2f1ee', 'ELECTRIC INDOOR KARTING'); }), true, false);
  const banM = [0, 1, 2].map(k => hallMat({ map: banner(k), roughness: 0.66 }, { key: 'ban', col: 'float f = fbm(vMapUv * vec2(9.0, 2.0)); diffuseColor.rgb *= mix(1.0, 0.72 + 0.5 * f, uW[1]);', nor: 'float bw = sin(vMapUv.x * 21.0 + sin(vMapUv.y * 3.0)) * 0.05 + (fbm(vMapUv * vec2(14.0, 3.0)) - 0.5) * 0.3; normal = normalize(normal + (viewMatrix * vec4(bw, 0.0, bw, 0.0)).xyz * uW[2]);',
    light: 'reflectedLight.indirectDiffuse += alb * (0.30 + uW[8] * (0.55 + 0.9 * smoothstep(0.1, 0.9, vMapUv.y))) * mix(1.0, texture2D(uLM, hallUv(wp.xz)).g + 0.35, uW[5]);' })); let bk = 0;
  const ban = (x, y, z, ry, w = 11) => add(new THREE.PlaneGeometry(w, w / 3), banM[bk++ % 3], x, y, z, ry, true);
  for (let k = 0; k < 4; k++) { ban(X0 + W * (0.14 + k * 0.24), 5.2, Z0 + 0.12, 0); ban(X0 + W * (0.14 + k * 0.24), 5.2, Z1 - 0.12, Math.PI); }
  for (let k = 0; k < 6; k++) { ban(X0 + 0.12, 5.2, Z0 + D * (0.09 + k * 0.165), Math.PI / 2); ban(X1 - 0.12, 5.2, Z0 + D * (0.09 + k * 0.165), -Math.PI / 2); }
  for (const [x, z, ry, y] of [[1, 27.6, 0, 6.6], [-12, 20, Math.PI / 2, 6.4], [12.8, 3, Math.PI / 2, 6.4], [-11, -6, 0.1, 6.5], [11, -20, Math.PI / 2, 6.6]]) { ban(x, y, z, ry, 6.6); bk--; ban(x - Math.sin(ry) * 0.03, y, z - Math.cos(ry) * 0.03, ry + Math.PI, 6.6); }

  // ---------- poarta de start: schelă de aluminiu, panou, cinci lumini
  const st = S[0], yaw = Math.atan2(st.tz, st.tx), gate = new THREE.Group(); gate.position.set(st.x, 0, st.z); gate.rotation.y = -yaw; g.add(gate);
  const al = [], Al = (a, b, w) => { const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.42)), ax = Math.abs(b[1] - a[1]) > 1 ? [[1, 0, 0], [0, 0, 1]] : Math.abs(b[2] - a[2]) > 1 ? [[1, 0, 0], [0, 1, 0]] : [[0, 1, 0], [0, 0, 1]], c = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([p, q]) => [0, 1, 2].map(k => (ax[0][k] * p + ax[1][k] * q) * w / 2)), P = (t, o) => new THREE.Vector3(...[0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t + o[k])); for (const o of c) al.push([P(0, o), P(1, o), 0.022]); for (let i = 0; i < n; i++) for (let f = 0; f < 4; f++) al.push([P(i / n, c[f]), P((i + 1) / n, c[(f + 1) % 4]), 0.0095]); };
  Al([0, 0, -HW - 0.62], [0, 4.6, -HW - 0.62], 0.3); Al([0, 0, HW + 0.62], [0, 4.6, HW + 0.62], 0.3); Al([0, 4.6, -HW - 0.9], [0, 4.6, HW + 0.9], 0.3);
  const alM = barMesh(al, T.alu, 6); alM.castShadow = true; gate.add(alM);
  const gt = tex(canvas(2048, 256, (c, w, h) => { c.fillStyle = '#0b0b0d'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) for (let y = 0; y < 2; y++) { c.fillStyle = (x / 32 + y) % 2 ? '#0b0b0d' : '#e8e6e0'; c.fillRect(x, y ? h - 32 : 0, 32, 32); } wordmark(c, w / 2, h / 2 + 4, 120); c.font = '800 74px "Saira Condensed", Arial'; c.fillStyle = '#e8e6e0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('START', w * 0.17, h / 2 + 4); c.fillText('FINISH', w * 0.83, h / 2 + 4); }), true, false);
  const gm = hallMat({ map: gt, roughness: 0.5 }, { key: 'gate', light: 'reflectedLight.indirectDiffuse += alb * 0.55;' });
  for (const q of [-1, 1]) add(new THREE.PlaneGeometry(HW * 2 + 0.6, 0.92), gm, q * 0.2, 4.1, 0, q * Math.PI / 2, q < 0, gate);
  const lights = []; for (let i = 0; i < 5; i++) { const m = new THREE.MeshBasicMaterial({ color: 0x180302 }); add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 20).rotateZ(Math.PI / 2), m, -0.24, 3.42, (i - 2) * 0.42, 0, false, gate); add(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 20, 1, true).rotateZ(Math.PI / 2), housing, -0.27, 3.42, (i - 2) * 0.42, 0, false, gate); lights.push(m); } add(Box(0.08, 0.42, 2.2), housing, -0.17, 3.42, 0, 0, true, gate);

  // ---------- standurile: karturi parcate (kart.js le așază), masă, ecran, gard
  const pitX = -2, park = []; const lineM = hallMat({ color: 0xb8b6ae, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }, { key: 'plain' });
  for (let k = 0; k < 8; k++) { const x = pitX - 14 + k * 2.6; add(Box(0.07, 0.004, 2.6), lineM, x - 1.3, -0.009, PZ + 1.2, -0.45); if (k !== 3) park.push({ x, z: PZ + 1.1, h: -Math.PI / 2 - 0.45 }); }
  const ptr = []; al.length = 0; Al([-19, 3.6, PZ + 4.2], [15, 3.6, PZ + 4.2], 0.3); for (const x of [-19, -7.6, 3.8, 15]) Al([x, 0, PZ + 4.2], [x, 3.6, PZ + 4.2], 0.3); barMesh(al, T.alu, 6).castShadow = true;
  const board = canvas(1024, 512, () => {}), boardT = tex(board, true, false), scrM = new THREE.MeshBasicMaterial({ map: boardT, color: new THREE.Color(1.5, 1.5, 1.5) });
  for (const x of [-12.5, 9]) { add(Box(5.2, 2.7, 0.14), housing, x, 2.4, PZ + 4.0, 0, true); const m = add(new THREE.PlaneGeometry(5.0, 2.5), scrM, x, 2.4, PZ + 3.92, Math.PI); m.receiveShadow = false; }
  add(Box(9, 1.05, 0.7), hallMat({ color: 0x17181a, roughness: 0.4 }, { key: 'plain' }), -1.8, 0.52, PZ + 5.6, 0, true); add(Box(9.1, 0.05, 0.85), hallMat({ color: 0x8f100b, roughness: 0.25 }, { key: 'plain' }), -1.8, 1.07, PZ + 5.6, 0, true);
  const hel = [], hc = [0xf2f2f0, 0xd01810, 0x101012, 0xe8b400, 0x1a5fd0, 0xf2f2f0, 0x101012]; for (let k = 0; k < 14; k++) hel.push({ x: -5.6 + k * 0.56, y: 1.24, z: PZ + 5.55, h: k, c: hc[k % 7] });
  inst(new THREE.SphereGeometry(0.14, 20, 14).scale(1.1, 1, 0.95), hallMat({ color: 0xffffff, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }, { phys: true, key: 'helm' }), hel, g);

  // tot ce e fix nu își mai recalculează matricea
  g.updateMatrixWorld(true); T.group.updateMatrixWorld(true); for (const q of [g, T.group]) q.traverse(o => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; });
  // lumina de sub etaj pentru coacere
  const under = T.under.map(u => new THREE.Vector4(u.x, u.z, 0, 1.7));
  return { group: g, tubes, glow: [tubes, T.underM], lampTex, deckTex, under, lights, park, board, boardT, bounds: { X0, X1, Z0, Z1, H }, PZ, lamps };
}
