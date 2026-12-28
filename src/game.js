// VMAX Test: pornirea, regulile, camera, comenzile și bucla.
import * as THREE from 'three';
import { KART_SPECS, physSpread, physReset, physStep, physProfile, physDrive, flyingStart, physLocate } from './physics.js';
import { REF_LAPS } from './reflaps.js';
import { U, bakeLight, hallMat, DEF } from './light.js';
import { S, N, DS, LEN, HW, PW, buildTrack } from './track.js';
import { buildHall } from './hall.js';
import { loadKarts, KartVis, parkKarts } from './kart.js';
import { Post, Mirror } from './post.js';
import { Particles, Skids } from './particles.js';
import { WORDS, stepWords } from './words.js';
import { Sound } from './audio.js';
import { Net, now, preload } from './net.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), Q = new URLSearchParams(location.search), TEST = Q.has('test');
const show = (id, on) => { $(id).hidden = !on; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('vmaxtest.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('vmaxtest.' + k, JSON.stringify(v)); } catch { /* fără memorie locală */ } } };
const fmt = t => t == null || !isFinite(t) ? '–' : (t >= 60 ? Math.floor(t / 60) + ':' + (t % 60).toFixed(3).padStart(6, '0') : t.toFixed(3));
let done = 0; const step = (txt) => { done++; $('bar').firstChild.style.width = Math.min(100, 6 + done * 11) + '%'; if (txt) $('lt').textContent = txt; };
const breathe = () => new Promise(r => setTimeout(r, 0));

// ---------- placa video și nivelul de calitate
const touch = matchMedia('(pointer: coarse)').matches, renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance', stencil: false });
const gpu = (() => { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; })();
const TIER = Q.get('q') || (touch ? 'low' : /Intel|UHD|Iris|SwiftShader|llvmpipe/i.test(gpu) ? 'mid' : 'high');
const tier = { high: { msaa: 4, ao: [4, 6], aoS: 0.5, vol: 30, volS: 0.5, mir: 0.5, sh: 4096, px: 5.4e6, dpr: 2, parts: 9000 }, mid: { msaa: 4, ao: [3, 5], aoS: 0.5, vol: 20, volS: 0.34, mir: 0.4, sh: 2048, px: 2.1e6, dpr: 1.25, parts: 4000 }, low: { msaa: 2, ao: [2, 5], aoS: 0.5, vol: 14, volS: 0.25, mir: 0.34, sh: 2048, px: 1.25e6, dpr: 2, parts: 2500 } }[TIER];
DEF.rows = { high: 9, mid: 8, low: 6 }[TIER]; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.08, 260); scene.background = new THREE.Color(0x050506);
const SUN = new THREE.Vector3(0.45, 1, 0.25).normalize(), sun = new THREE.DirectionalLight(0xfaf8ff, 3.1); sun.castShadow = true; sun.shadow.mapSize.set(tier.sh, tier.sh); sun.shadow.radius = 2.6; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; { const c = sun.shadow.camera; c.left = c.bottom = -32; c.right = c.top = 32; c.near = 1; c.far = 90; } scene.add(sun, sun.target);

const img = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('nu s-a încărcat ' + f)); i.src = 'assets/tex/' + f + '.jpg'; });
const names = ['asphalt', 'concrete', 'grime', 'steel', 'wall', 'red', 'white'];
const [ims] = await Promise.all([Promise.all(names.map(img)).then(r => (step(), r)), loadKarts('assets/', TIER !== 'low', () => step()), Promise.all(['400 40px "Krona One"', '600 40px "Saira Condensed"', '800 40px "Saira Condensed"', '500 16px Saira'].map(f => document.fonts.load(f, 'VMAXșț'))).catch(() => 0)]);
const IMG = Object.fromEntries(names.map((n, i) => [n, ims[i]])); step('Se toarnă asfaltul'); await breathe();
const T = buildTrack(scene, IMG, tier); step('Se ridică hala'); await breathe();
const HALL = buildHall(scene, IMG, T); parkKarts(scene, HALL.park); step('Se aprind lămpile'); await breathe();
bakeLight(renderer, U.uLR.value, HALL.lampTex, HALL.deckTex, HALL.under);

// ---------- karturile
const LOOK = [{ color: 0xd40d12, num: '10', helmet: 0xf1f1ef }, { color: 0x0f4fd6, num: '7', helmet: 0xe8b400 }, { color: 0xe8b200, num: '23', helmet: 0x111113 }, { color: 0x0a8f4a, num: '44', helmet: 0xf1f1ef }, { color: 0xe9e7e1, num: '3', helmet: 0xd01810 }, { color: 0xe85a08, num: '88', helmet: 0x1a5fd0 }, { color: 0x7a2bd8, num: '15', helmet: 0xf1f1ef }, { color: 0x00a5b8, num: '61', helmet: 0x111113 }];
const NAMES = ['Tu', 'Radu', 'Ioana', 'Vlad', 'Mara', 'Andrei'];
const vis = LOOK.slice(0, 6).map((l, i) => new KartVis(scene, { ...l, near: i === 0 }));
const mkKart = i => ({ i, name: NAMES[i], vis: vis[i], spec: KART_SPECS.rsx2, x: 0, y: 0, z: 0, h: 0, idx: 0, lap: 0, roll: 0, pitch: 0, spin: [0, 0, 0, 0], steerV: 0, prev: new THREE.Matrix4(), now: new THREE.Matrix4(), avoid: 0 });
const K = vis.map((_, i) => mkKart(i)), me = K[0]; K.forEach(k => { k.look = LOOK[k.i]; });
const parts = new Particles(scene, tier.parts), skids = new Skids(scene, hallMat), post = new Post(renderer, tier), mirror = new Mirror(tier.mir), snd = new Sound();

// ---------- Cuvântul 5: mediul halei, fotografiat din scenă; tuburile lipsesc din el, fiindcă au reflexia lor calculată
const GRID = 5 * 0.75 + 0.9, pm = new THREE.PMREMGenerator(renderer); let envHall, envFlat;
{ const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), new THREE.MeshBasicMaterial({ color: 0x3a3d42, side: THREE.BackSide })); s.add(m); envFlat = pm.fromScene(s).texture; }
{ vis.forEach(v => { v.group.visible = false; }); HALL.tubes.visible = false; parts.mesh.visible = false; scene.environment = envFlat; scene.environmentIntensity = 0.35; sun.target.position.set(S[0].x, 0, S[0].z); sun.position.copy(sun.target.position).addScaledVector(SUN, 50); scene.updateMatrixWorld(); U.uKN.value = 0;
  envHall = pm.fromScene(scene, 0, 0.1, 200, { position: new THREE.Vector3(S[24].x, 1.1, S[24].z) }).texture; scene.environment = envHall; HALL.tubes.visible = true; vis.forEach(v => { v.group.visible = true; }); }
scene.environmentIntensity = 1; step('Se pregătesc materialele');

// ---------- starea jocului
const G = { state: 'menu', mode: 'ta', cls: 'adult', t: 0, clock: 0, cam: 0, laps: 3, n: 1, cut: true, hide: false, best: null, ord: [] };
const ctl = { l: 0, r: 0, u: 0, d: 0, b: 0, st: 0, ts: 0, tg: 0, tb: 0, tx: 0, auto: false };
const refs = {}; for (const c of ['adult', 'vmax']) { const r = REF_LAPS[c], sp = KART_SPECS.rsx2, line = physSpread(N, r.e, -(HW - 0.95), HW - 0.95), pmu = physSpread(N, r.p, 0.5, 1.6), pf = b => physProfile(PW, sp, line, b, 1).map((v, i) => Math.min((b ? sp.vboost : sp.vmax) + 1, v * pmu[i])); refs[c] = { line, prof: pf(false), profB: pf(true), look: r.c[0], lk: r.c[1], us: r.c[2], yd: r.c[3], b: r.b }; }
function place(k, idx, lat, v = 0) { idx = (idx + N) % N; const s = S[idx]; Object.assign(k, { idx, d: lat, x: s.x + s.rx * lat, z: s.z + s.rz * lat, y: s.y, h: Math.atan2(s.tz, s.tx), sPos: s.s, boost: k.spec.boost, boosting: false, lap: 0, lapT: 0, last: null, bestL: null, fin: null, back: false, cp: 0, steerV: 0, steerIn: 0 }); physReset(k); if (v) { k.vx = Math.cos(k.h) * v; k.vz = Math.sin(k.h) * v; k.w = v / 0.137; k.vF = v; } k.warm = 1; k.impact = 0; k._fxImpact = 0; k.trace = []; k.ref = null; k.T = k.P = null; physLocate(PW, k); }
function begin(mode) {
  if (G.net) return; for (const k of K) { k.remote = false; k.gone = false; k.pid = -1; k.name = NAMES[k.i] || ''; if (k.i < 6) { k.look = LOOK[k.i]; k.vis.setLook(k.look); } k.vis.setTag(''); }
  G.mode = mode; G.laps = 3; G.n = mode === 'race' ? 6 : 1; G.clock = 0; G.cut = true; G.tour = null; snd.start(); me.trace = [];
  for (const k of K) { k.vis.group.visible = k.i < G.n; k.feel = undefined; k.drv = { ...refs[G.cls], pace: 0.70 + 0.022 * k.i }; k.avoid = 0; k.lane = (k.i % 3 - 1) * 0.35; }
  if (mode === 'race') { const ord = [3, 0, 1, 2, 4, 5]; for (let i = 0; i < 6; i++) place(K[i], N - Math.round((2.4 + ord[i] * 2.15) / DS), ord[i] % 2 ? 1.75 : -1.75); for (const k of K) k.lap = -1; G.state = 'grid'; G.lt = 0; }
  else { const f = flyingStart(PW); place(me, f.idx, f.d, f.v); me.h = f.h; me.vx = Math.cos(f.h) * f.v; me.vz = Math.sin(f.h) * f.v; me.lap = -1; G.state = 'run'; big('Lansat', 'cronometrul pornește la linie', 1.6); }
  const b = store.get('best.' + G.cls, null); G.best = b; if (b) me.ref = b.tr;
  show('menu', false); show('pause', false); show('hud', !G.hide); show('top', true); show('touch', touch); show('words', false); document.body.classList.remove('wo'); lapsHud();
}
function toMenu() { G.net = false; show('res', false); K.forEach(k => { k.remote = false; k.gone = false; k.vis.setTag(''); k.name = NAMES[k.i] || ''; if (k.i < 6) { k.look = LOOK[k.i]; k.vis.setLook(k.look); } }); G.ord = []; G.state = 'menu'; G.tour = null; G.cut = true; for (const k of K) k.vis.group.visible = k.i < 4; const lat = [0.35, -1.9, 2.0, -1.2]; K.forEach((k, i) => { if (i < 4) { place(k, i ? 12 + i * 9 : 10, lat[i]); } }); show('menu', true); show('hud', false); show('top', false); show('touch', false); show('pause', false); snd.x && snd.set(0, 0, 0, 0, 0); bestTxt(); }
function bestTxt() { const b = store.get('best.' + G.cls, null); $('best').textContent = b ? 'Recordul tău: ' + fmt(b.t) + (medal(b.t) ? ', ' + medal(b.t).toLowerCase() : '') : 'Prima țintă: ' + fmt(MED[G.cls][2]) + ', bronz'; }
const MED = { adult: [43.5, 46.5, 51], vmax: [40, 43, 47] }, medal = t => ['Aur', 'Argint', 'Bronz'][MED[G.cls].findIndex(m => t <= m)] || '';
let bigT = 0; function big(a, b = '', s = 1.4) { $('big').innerHTML = ''; $('big').append(a); if (b) { const e = document.createElement('small'); e.textContent = b; $('big').append(e); } bigT = s; }
function lapsHud() { const L = $('laps'); L.textContent = ''; const row = (a, b, big) => { const d = document.createElement('div'), x = document.createElement(big ? 'b' : 'span'); x.textContent = b; d.append(a + ' ', x); L.append(d); };
  if (G.mode === 'race') { const p = G.ord.indexOf(me) + 1 || 1; row('Loc', p + ' / ' + G.n, 1); row('Tur', clamp(me.lap + 1, 1, G.laps) + ' / ' + G.laps); } else row('Tur', String(Math.max(1, me.lap + 1)), 1);
  row('Ultimul', fmt(me.last)); row('Record', fmt(G.best && G.best.t)); }

// ---------- un pas de fizică
function crossed(k, s0, s1, dt) { // trecerea liniei, cu timpul interpolat
  if (s0 > LEN * 0.8 && s1 < LEN * 0.2) { const f = (LEN - s0) / (LEN - s0 + s1), t = G.clock - dt * (1 - f); if (k.back) { k.back = false; k.cp = 0; return; } if (k.lap >= 0 && k.cp < 2) return; k.lap++; k.cp = 0; if (k.lap > 0) lapDone(k, t - k.t0); k.t0 = t; k.boost = k.spec.boost; if (k.i === 0) { me.trace = []; lapsHud(); } } else if (s0 < LEN * 0.2 && s1 > LEN * 0.8) { if (k.lap >= 0) k.back = true; }
  // puncte de control: un tur contează doar dacă ai trecut pe rând prin ele, nu dacă dai înapoi peste linie
  const f = s1 / LEN; if (k.cp === 0 && f > 0.30 && f < 0.42) k.cp = 1; else if (k.cp === 1 && f > 0.62 && f < 0.74) k.cp = 2; }
function lapDone(k, t) { k.last = t; k.bestL = Math.min(k.bestL ?? 1e9, t);
  if (k.i === 0) { const old = G.best; if (!old || t < old.t) { G.best = { t, tr: me.trace.slice() }; store.set('best.' + G.cls, G.best); big(fmt(t), old ? 'record, cu ' + (old.t - t).toFixed(3) + ' s mai bun' : (medal(t) ? 'medalie de ' + medal(t).toLowerCase() : 'primul timp'), 2.6); } else big(fmt(t), '+' + (t - old.t).toFixed(3) + ' s', 2); me.ref = G.best.tr; }
  if (G.mode === 'race' && k.lap >= G.laps && k.fin == null) { k.fin = G.clock; if (G.net && k.i === 0) netFinish(); if (k.i === 0) { rank(); const p = G.ord.indexOf(me) + 1; G.net ? big('Ai terminat', 'cel mai bun tur ' + fmt(me.bestL), 2.5) : big(p === 1 ? 'Ai câștigat' : 'Locul ' + p, 'cel mai bun tur ' + fmt(me.bestL), 6); } } }
const prog = k => (k.lap - (k.back ? 1 : 0)) * LEN + k.sPos;
function rank() { G.ord = K.slice(0, G.n).filter(k => !k.gone).sort((a, b) => (a.fin ?? 1e9) - (b.fin ?? 1e9) || prog(b) - prog(a)); }
function sub(dt) {
  if (G.state === 'grid') { G.lt += dt; const n = Math.min(5, Math.floor(G.lt / 0.75)); if (n !== G.ln) { G.ln = n; if (n) snd.beep(520); } if (G.lt > GRID + (G.rnd ??= Math.random())) { G.state = 'run'; G.ln = 0; G.rnd = undefined; snd.beep(1040, 0.4); big('Start', '', 1); for (const k of K) { k.t0 = G.clock; } } }
  const run = G.state === 'run'; if (run) G.clock += dt; const list = K.slice(0, G.n);
  for (const k of list) {
    if (k.remote || k.gone) continue;
    let inp; const mine = k.i === 0 && k.fin == null && !G.auto;
    if (mine) { const kb = ctl.r - ctl.l, tgt = clamp(kb || ctl.ts || ctl.st, -1, 1), rate = kb ? 5.2 : 14; k.steerIn += clamp(tgt - k.steerIn, -(Math.abs(tgt) < Math.abs(k.steerIn) ? rate * 1.7 : rate) * dt, (Math.abs(tgt) < Math.abs(k.steerIn) ? rate * 1.7 : rate) * dt); inp = { steer: k.steerIn, throttle: Math.max(ctl.u, ctl.tg, ctl.tx), brake: Math.max(ctl.d, ctl.tb), assist: true }; k.boosting = G.cls === 'vmax' ? inp.throttle > 0 : !!(ctl.b || ctl.tx) && k.boost > 0; }
    else { const zb = k.drv.b.some(z => { const q = (k.sPos - z[0] + LEN) % LEN; return q < z[1]; }), bo = G.cls === 'vmax' || (zb && k.boost > 0); let slow = 1; k.want = 0;
      for (const o of list) { if (o === k) continue; const dx = o.x - k.x, dz = o.z - k.z, c = Math.cos(k.h), s = Math.sin(k.h), a = dx * c + dz * s, b = -dx * s + dz * c; if (a > 0 && a < 5.5 && Math.abs(b) < 1.5 && Math.abs(o.y - k.y) < 1) { k.want = b > 0 ? -1.5 : 1.5; if (a < 2.6 && Math.abs(b) < 1) slow = 0.86; } }
      k.avoid += clamp(k.want - k.avoid, -1.6 * dt, 1.6 * dt); inp = physDrive(PW, k, { ...k.drv, pace: k.drv.pace * slow * (k.fin != null ? 0.75 : 1) }, bo, k.lane + k.avoid); k.boosting = !!inp.boost && inp.throttle > 0.3; if (G.auto && k.i === 0) k.drv.pace = 0.93; }
    if (!run) { inp.throttle = 0; inp.brake = 0; k.boosting = false; if (k.i) inp.steer = 0; }
    k.thr = inp.throttle; k.brk = inp.brake; const s0 = k.sPos; physStep(PW, k, inp, dt, G.cls === 'vmax'); if (run) crossed(k, s0, k.sPos, dt);
    if (run && k.i === 0 && k.lap >= 0) { const b = Math.floor(k.sPos / 5); if (me.trace[b] === undefined) me.trace[b] = +(G.clock - k.t0).toFixed(3); }
  }
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) if (!list[a].gone && !list[b].gone) bump(list[a], list[b]);
}
function bump(a, b) { // karturile se ating: două discuri pe fiecare
  if (Math.abs(a.y - b.y) > 0.8 || Math.hypot(a.x - b.x, a.z - b.z) > 2.2) return;
  for (const p of [0.38, -0.38]) for (const q of [0.38, -0.38]) { const ax = a.x + Math.cos(a.h) * p, az = a.z + Math.sin(a.h) * p, bx = b.x + Math.cos(b.h) * q, bz = b.z + Math.sin(b.h) * q; let nx = bx - ax, nz = bz - az; const d = Math.hypot(nx, nz) || 1, o = 1.24 - d; if (o <= 0) continue; nx /= d; nz /= d; const wa = a.remote ? 0 : 1, wb = b.remote ? 0 : 1; if (!wa && !wb) return; a.x -= nx * o / 2 * wa; a.z -= nz * o / 2 * wa; b.x += nx * o / 2 * wb; b.z += nz * o / 2 * wb; const v = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (v < 0) { const j = -v * 0.62; a.vx -= nx * j * wa; a.vz -= nz * j * wa; b.vx += nx * j * wb; b.vz += nz * j * wb; if (a.i === 0 || b.i === 0) me.hitK = Math.max(me.hitK || 0, -v); } } }

// ---------- ce se vede din fizică: poziția, înclinarea, roțile, brațele, particulele
const _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), WX = [[0.52, -0.5], [0.52, 0.5], [-0.586, -0.52], [-0.586, 0.52]];
function pose(k, dt) {
  const g = k.vis.group, s = S[k.idx], sl = s.slope * (Math.cos(k.h) * s.tx + Math.sin(k.h) * s.tz), f = Math.min(1, dt * 9); k.prev.copy(k.now);
  k.roll += (clamp(k.ay || 0, -20, 20) * 0.0019 - k.roll) * f; k.pitch += (clamp(k.ax || 0, -14, 14) * 0.0022 - k.pitch) * f; const v = Math.abs(k.vF || 0), rum = G.state === 'menu' ? 0 : Math.min(1, v / 12) * 0.0012 * (k.kerb ? 4 : 1);
  g.position.set(k.x, k.y + 0.002, k.z); _e.set(0, -k.h, Math.atan(sl)); g.rotation.copy(_e); k.vis.body.rotation.set(-k.roll, 0, k.pitch + (Math.random() - 0.5) * rum * 0.6); k.vis.body.position.y = (Math.random() - 0.5) * rum * 1.4;
  k.steerV += ((k.delta || 0) * 2.2 - k.steerV) * Math.min(1, dt * 18); k.vis.wheels.forEach((w, i) => { k.spin[i] -= (i < 2 ? k.vF || 0 : (k.w || 0) * 0.137) / 0.145 * dt; w.spin.rotation.z = k.spin[i] % 6.2832; if (w.front) w.piv.rotation.y = -(k.delta || 0) * 0.85; });
  const fp = k.i === 0 && G.cam === 1 && G.state !== 'menu'; k.vis.pose(k.steerV); k.vis.head.visible = k.vis.torso.visible = !fp; k.vis.head.rotation.set(clamp(k.ay * 0.006, -0.12, 0.12), -k.steerV * 0.22, 0);
  g.updateMatrixWorld(); k.now.copy(g.matrixWorld);
}
let emitT = 0; const rnd = () => Math.random() - 0.5;
function effects(k, dt, t) {
  const ch = Math.cos(k.h), sh = Math.sin(k.h), v = Math.abs(k.vF || 0), wp = i => [k.x + ch * WX[i][0] - sh * WX[i][1], k.y + 0.03, k.z + sh * WX[i][0] + ch * WX[i][1]];
  if (v > 1) for (let i = 0; i < 4; i++) { const sl = (k.sl && k.sl[i]) || 0, p = wp(i); skids.mark(k.i * 4 + i, p[0], k.y, p[2], -sh, ch, (k.fz && k.fz[i] > 60) ? clamp((sl - 1.15) * 0.22, 0, i > 1 ? 0.5 : 0.28) : 0);
    const edge = Math.abs(k.d || 0) > HW - 1.35 ? 1 : 0, dens = (clamp((sl - 0.9) / 2.4, 0, 1) * 46 + v * 0.28 + edge * v * 0.9) * (i > 1 ? 1 : 0.45) * dt; let n = Math.floor(dens + Math.random());
    while (n-- > 0) { const u = 0.10 + Math.random() * 0.28; parts.emit(t - Math.random() * dt, p[0] + rnd() * 0.12, p[1] + Math.random() * 0.05, p[2] + rnd() * 0.12, k.vx * u + rnd() * 0.9 - sh * Math.sign(WX[i][1]) * 0.35, 0.25 + Math.random() * 0.5, k.vz * u + rnd() * 0.9 + ch * Math.sign(WX[i][1]) * 0.35, 0); }
    n = Math.floor((clamp(sl - 0.8, 0, 3) * 14 + edge * v * 1.6 + v * 0.10) * dt + Math.random()); while (n-- > 0) parts.emit(t, p[0], p[1], p[2], k.vx * 0.35 + rnd() * 1.8, 0.7 + Math.random() * 1.7, k.vz * 0.35 + rnd() * 1.8, 1); }
  if (k._fxImpact > 0.7) { const s = S[k.idx], sd = Math.sign(k.d), x = s.x + s.rx * sd * (HW - 0.02), z = s.z + s.rz * sd * (HW - 0.02), n = Math.min(46, 6 + k._fxImpact * 9); for (let i = 0; i < n; i++) { const u = Math.random() * 1.6 - 0.8; parts.emit(t, x + s.tx * u, k.y + 0.12 + Math.random() * 0.12, z + s.tz * u, k.vx * (0.4 + Math.random() * 0.6) - s.rx * sd * (0.5 + Math.random() * 2), 0.6 + Math.random() * 2.6, k.vz * (0.4 + Math.random() * 0.6) - s.rz * sd * (0.5 + Math.random() * 2), i % 3 ? 2 : 1); if (i % 4 === 0) parts.emit(t, x, k.y + 0.1, z, k.vx * 0.3 + rnd(), 0.5, k.vz * 0.3 + rnd(), 0); } if (k.i === 0) { snd.hit(k._fxImpact); C.shake = Math.min(1, C.shake + k._fxImpact * 0.16); } }
  k._fxImpact = 0; k.impact = 0;
}

// ---------- camera
const C = { yaw: 0, p: new THREE.Vector3(), l: new THREE.Vector3(), shake: 0, fov: 60, mt: 0, tv: -1 };
const TV = [6, 92, 175, 262, 350, 430, 520, 600, 690, 790, 880, 985, 1090, 1190].map(i => { const s = S[i], sd = s.curv > 0 ? -1 : 1; const v = new THREE.Vector3(s.x + s.rx * sd * (HW + 0.55), s.y + (s.y > 0.7 ? 2.1 : 1.25 + (i % 3) * 0.35), s.z + s.rz * sd * (HW + 0.55)); v.i = i; return v; });
// cât de bună e o cameră pentru locul kartului: aproape, și pe aceeași bucată de pistă
const tvD = (p, k) => { const a = Math.abs(p.i - k.idx), arc = Math.min(a, N - a) * DS; return p.distanceTo(k.vis.group.position) + Math.max(0, arc - 32) * 3; };
function cam(dt) {
  const k = me, v = Math.abs(k.vF || 0), mph = v * 2.237, ch = Math.cos(k.h), sh = Math.sin(k.h); C.shake *= Math.exp(-dt * 6); camera.up.set(0, 1, 0); let fov = 60; const portrait = innerHeight > innerWidth;
  if (G.state === 'menu') { C.mt += dt; const a = k.h + 0.62 + Math.sin(C.mt * 0.13) * 0.42, r = portrait ? 5.4 : 3.45; C.p.set(k.x + Math.cos(a) * r, k.y + 0.72 + Math.sin(C.mt * 0.21) * 0.14, k.z + Math.sin(a) * r); C.l.set(k.x, k.y + 0.42, k.z); camera.position.copy(C.p); const off = portrait ? 0 : 0.95 * clamp(innerWidth / innerHeight / 1.7, 0.4, 1.1); C.l.x += Math.sin(a) * -off; C.l.z += Math.cos(a) * off; if (portrait) C.l.y -= 0.9; camera.lookAt(C.l); fov = 40; }
  else if (G.cam === 1) { const m = k.vis.group.matrixWorld, sway = (k.ay || 0) * 0.0012; camera.position.set(-0.56, 1.0, sway).applyMatrix4(m); C.l.set(-0.56 + 7, 1.0 - (portrait ? 1.15 : 1.9), sway + k.steerV * 0.8).applyMatrix4(m); camera.up.set(0, 1, 0).applyAxisAngle(new THREE.Vector3(ch, 0, sh), clamp((k.ay || 0) * 0.0022, -0.05, 0.05)); camera.lookAt(C.l); fov = 66 + clamp(v - 13, 0, 7) * 0.7; }
  else if (G.cam === 2) { let b = -1, bd = 1e9; TV.forEach((p, i) => { const d = tvD(p, k); if (d < bd) { bd = d; b = i; } }); if (b !== C.tv && (C.tv < 0 || tvD(TV[C.tv], k) > bd + 5)) { C.tv = b; G.cut = true; } camera.position.copy(TV[C.tv]); C.l.set(k.x, k.y + 0.45, k.z); camera.lookAt(C.l); fov = clamp(70 - bd * 2.1, 20, 62); if (G.cut) C.fov = fov; }
  else { const dir = v > 2 ? Math.atan2(k.vz, k.vx) : k.h; let t = k.h + clamp(Math.atan2(Math.sin(dir - k.h), Math.cos(dir - k.h)), -0.5, 0.5) * 0.55 * (k.vF > 0 ? 1 : 0); if (G.cut) C.yaw = t; C.yaw += Math.atan2(Math.sin(t - C.yaw), Math.cos(t - C.yaw)) * Math.min(1, dt * 9.5);
    const sp = clamp((v - 9) / 10, 0, 1), dist = 2.55 + sp * 0.42, h = 1.17 + sp * 0.05, cy = Math.cos(C.yaw), sy = Math.sin(C.yaw), i = (k.idx + 12) % N, s = S[k.idx], dy = S[i].y - s.y, back = S[(k.idx - 5 + N) % N].y - s.y;
    C.p.set(k.x - cy * dist, k.y + h + back * 0.9, k.z - sy * dist); C.l.set(k.x + cy * 3.2, k.y + 0.52 + dy * 0.45, k.z + sy * 3.2); camera.position.copy(C.p); camera.up.set(0, 1, 0).applyAxisAngle(new THREE.Vector3(cy, 0, sy), clamp((k.ay || 0) * 0.0016, -0.035, 0.035)); camera.lookAt(C.l); fov = 58 + sp * 9 + (k.boosting ? 3 : 0); }
  if (portrait && G.state !== 'menu') fov = Math.min(84, fov * 1.28);
  if (C.shake > 0.01 && G.cam < 2) { camera.position.x += rnd() * 0.07 * C.shake; camera.position.y += rnd() * 0.07 * C.shake; }
  C.fov += (fov - C.fov) * (G.cut ? 1 : Math.min(1, dt * 5)); camera.fov = C.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}

// ---------- imaginea
let scale = 1, W0 = 0, H0 = 0; function resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, tier.dpr, Math.sqrt(tier.px / (w * h))) * scale; W0 = Math.max(2, Math.round(w * d)); H0 = Math.max(2, Math.round(h * d)); renderer.setPixelRatio(1); renderer.setSize(W0, H0, false); post.size(W0, H0); mirror.size(W0, H0); camera.aspect = w / h; G.cut = true; }
const tx = 64 / tier.sh, sr = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize(), su = new THREE.Vector3().crossVectors(SUN, sr);
// cele mai apropiate șase lămpi de sub etaj, stinse lin înainte să iasă din listă
function ulamps() { const p = camera.position, l = HALL.ul.map(u => [(u.x - p.x) ** 2 + (u.z - p.z) ** 2, u]).sort((a, b) => a[0] - b[0]), far = Math.sqrt(l[6] ? l[6][0] : 1e4); for (let i = 0; i < 6; i++) { const q = l[i]; if (q) U.uUL.value[i].set(q[1].x, q[1].y, q[1].z, 0.32 * clamp((far - Math.sqrt(q[0])) / 4, 0, 1)); } }
function draw(dt) {
  const W = U.uW.value, list = K.filter(k => k.vis.group.visible); list.forEach((k, i) => { if (i < 8) U.uKP.value[i].set(k.x, k.y, k.z, k.h); }); U.uKN.value = list.length; ulamps(); U.uTime.value += dt;
  const env = WORDS[4].on ? envHall : envFlat; if (scene.environment !== env) scene.environment = env; scene.environmentIntensity = WORDS[4].on ? 1 : 0.6;
  // umbrele urmează kartul, pe o grilă de texeli, ca să nu tremure
  const f = new THREE.Vector3(me.x, me.y, me.z); if (G.state !== 'menu' && G.cam !== 2) { f.x += Math.cos(me.h) * 13; f.z += Math.sin(me.h) * 13; } const a = Math.round(f.dot(sr) / tx) * tx - f.dot(sr), b = Math.round(f.dot(su) / tx) * tx - f.dot(su); f.addScaledVector(sr, a).addScaledVector(su, b); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(SUN, 45); sun.shadow.intensity = W[6]; renderer.shadowMap.autoUpdate = W[6] > 0.01 || W[10] > 0.01;
  renderer.info.reset(); scene.updateMatrixWorld(); U.uReflOn.value = 0; const py = me.y > 3 ? 3.6 : 0; if (W[7] > 0.01 && camera.position.y < py + 4.5) { parts.mesh.visible = false; HALL.glow.forEach(m => { m.visible = false; }); mirror.render(renderer, scene, camera, py); HALL.glow.forEach(m => { m.visible = true; }); }  // tuburile nu intră în oglindă: reflexia lor e calculată exact, deci nu pâlpâie
  parts.update(U.uTime.value); skids.update(); renderer.setRenderTarget(post.main); renderer.clear(); renderer.render(scene, camera); post.render(camera, sun, { ex: 3.7, fp: G.cam === 1 && G.state !== 'menu', karts: list, dt, cut: G.cut }); G.cut = false;
}

// ---------- sensul de mers: kartul stă cu fața invers față de pistă
let wrongT = 0, wrongOn = false, wrongB = 0;
function wrongWay(dt) {
  const s = S[me.idx], c = Math.cos(me.h) * s.tx + Math.sin(me.h) * s.tz, bad = G.state === 'run' && me.fin == null && c < (wrongOn ? 0.1 : -0.25);
  wrongT = bad ? wrongT + dt : 0; const on = wrongT > 0.45 && G.state === 'run'; if (on !== wrongOn) { wrongOn = on; wrongB = 0; show('wrong', on); }
  if (on && (wrongB -= dt) <= 0) { snd.beep(330, 0.22); wrongB = 1.1; }
}

// ---------- afișajul
const mc = $('map').getContext('2d'), B = HALL.bounds, mp = (x, z) => [(x + 29.5) / 60 * 220, (z + 46) / 91 * 344]; const mbg = document.createElement('canvas'); mbg.width = 220; mbg.height = 344; { const g = mbg.getContext('2d'); g.lineJoin = 'round'; for (const [w, c] of [[13, 'rgba(0,0,0,.55)'], [7, '#d9d7d1']]) for (const up of [0, 1]) { g.strokeStyle = up && w === 7 ? '#fff' : c; g.lineWidth = w; let on = false; g.beginPath(); for (let i = 0; i <= N; i++) { const s = S[i % N], u = s.y > 1.6; if (u != up) { on = false; continue; } const p = mp(s.x, s.z); on ? g.lineTo(...p) : g.moveTo(...p); on = true; } g.stroke(); } const p = mp(S[0].x, S[0].z); g.fillStyle = '#e0140c'; g.fillRect(p[0] - 2, p[1] - 9, 4, 18); }
$('bst').append(...Array.from({ length: 6 }, () => document.createElement('i'))); let hudT = 0;
function hud(dt) {
  if (bigT > 0 && (bigT -= dt) <= 0) $('big').textContent = ''; if (G.state === 'menu' || G.hide) return; $('kmh').textContent = Math.round(Math.abs(me.vF) * 3.6); const run = G.state === 'run'; $('now').textContent = fmt(run && me.lap >= 0 && me.fin == null ? G.clock - me.t0 : 0);
  $('bst').hidden = G.cls === 'vmax'; [...$('bst').children].forEach((e, i) => e.style.setProperty('--f', clamp(me.boost - i, 0, 1)));
  if ((hudT -= dt) > 0) return; hudT = 0.09; const b = Math.floor(me.sPos / 5), r = me.ref && me.ref[b], c = me.trace[b]; if (r && c && me.lap >= 0) { const d = c - r; $('dl').textContent = (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2); $('dl').style.color = d < 0 ? '#5fe08a' : '#ff6a5c'; } else $('dl').textContent = '';
  if (G.mode === 'race') { rank(); lapsHud(); } mc.clearRect(0, 0, 220, 344); mc.drawImage(mbg, 0, 0); for (const k of K.slice(0, G.n).reverse()) { const p = mp(k.x, k.z); if (k.gone) continue; mc.fillStyle = '#' + k.look.color.toString(16).padStart(6, '0'); mc.strokeStyle = '#000'; mc.lineWidth = 3; mc.beginPath(); mc.arc(p[0], p[1], k.i ? 6 : 9, 0, 7); mc.stroke(); mc.fill(); if (!k.i) { mc.lineWidth = 2; mc.strokeStyle = '#fff'; mc.stroke(); } }
}
let boardT = 0; function board(dt) { if ((boardT -= dt) > 0) return; boardT = 1; const g = HALL.board.getContext('2d'); g.fillStyle = '#060607'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#e0140c'; g.fillRect(0, 0, 1024, 84); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = '800 58px "Saira Condensed", Arial'; g.fillText('VMAX TEST', 30, 46); g.textAlign = 'right'; g.fillText(G.cls === 'vmax' ? '70 KM/H' : '60 KM/H', 994, 46); g.textAlign = 'left'; g.font = '600 52px "Saira Condensed", Arial'; const l = (G.ord.length ? G.ord : K).slice(0, 6); l.forEach((k, i) => { const y = 128 + i * 66; g.fillStyle = i % 2 ? '#111114' : '#1a1a1e'; g.fillRect(16, y - 30, 992, 60); g.fillStyle = '#e0140c'; g.fillText(String(i + 1), 40, y + 2); g.fillStyle = '#f2f0ea'; g.fillText(k.look.num + '   ' + k.name, 110, y + 2); g.textAlign = 'right'; g.fillText(fmt(k.bestL), 980, y + 2); g.textAlign = 'left'; }); HALL.boardT.needsUpdate = true; }

// ---------- cele 12 cuvinte: listă, taste, prezentarea pe rând
let sayT = 0; const say = (a, b) => { const e = $('say'); e.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; e.append(s); } e.classList.add('on'); sayT = 2.2; };
const btn = WORDS.map(w => { const b = document.createElement('button'), k = document.createElement('kbd'), s = document.createElement('span'); b.id = 'w' + w.n; k.textContent = w.key; s.textContent = w.name; b.append(k, s, document.createElement('i')); b.onclick = () => { G.tour = null; flip(w); }; $('wl').append(b); return b; });
const sync = () => WORDS.forEach((w, i) => btn[i].setAttribute('aria-pressed', w.on)); function flip(w, on = !w.on) { w.set(on); sync(); say(w.name, on ? w.say : 'oprit'); } sync();
const all = on => { WORDS.forEach(w => w.set(on)); sync(); };
$('wAll').onclick = () => { G.tour = null; all(true); }; $('wNone').onclick = () => { G.tour = null; all(false); say('Jocul gol', 'pornește tehnicile una câte una'); }; $('wPlay').onclick = () => { all(false); G.tour = { i: 0, t: 1.6 }; say('Jocul gol'); };
$('bW').onclick = $('bWords').onclick = () => { $('words').hidden = !$('words').hidden; document.body.classList.toggle('wo', !$('words').hidden); };

// ---------- comenzile
const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'b', ShiftLeft: 'b', ShiftRight: 'b' };
const pause = on => { if (G.state === 'menu') return; $('pRe').textContent = G.net ? 'Pune-mă pe pistă' : 'Reia de la start'; if (G.net) { show('pause', on && $('res').hidden); G.ovl = on; return; } if (on && G.state !== 'pause') { G.was = G.state; G.state = 'pause'; show('pause', true); snd.set(0, 0, 0, 0, 0); } else if (!on && G.state === 'pause') { G.state = G.was; show('pause', false); } };
const nextCam = () => { G.cam = (G.cam + 1) % 3; G.cut = true; C.tv = -1; say(['Din spate', 'Cockpit', 'Televiziune'][G.cam]); };
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEY[e.code]; if (k) { if (G.state !== 'menu' && G.state !== 'pause') e.preventDefault(); ctl[k] = 1; } if (e.repeat) return; const w = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6, Digit8: 7, Digit9: 8, Digit0: 9, Minus: 10, Equal: 11, NumpadSubtract: 10, NumpadAdd: 11 }[e.code] ?? { '-': 10, '=': 11 }[e.key]; if (w !== undefined) { G.tour = null; flip(WORDS[w]); } if (e.code === 'KeyC' && G.state !== 'menu') nextCam(); if (e.code === 'KeyR' && G.state !== 'menu') again(); if (e.code === 'KeyP' || e.code === 'Escape') pause(G.net ? !G.ovl : G.state !== 'pause'); if (e.code === 'KeyH') { G.hide = !G.hide; show('hud', !G.hide && G.state !== 'menu'); show('top', !G.hide && G.state !== 'menu'); show('menu', !G.hide && G.state === 'menu'); show('words', false); } });
addEventListener('keyup', e => { const k = KEY[e.code]; if (k) ctl[k] = 0; }); addEventListener('blur', () => { Object.assign(ctl, { l: 0, r: 0, u: 0, d: 0, b: 0, ts: 0, tg: 0, tb: 0, tx: 0 }); if (!TEST && !G.net) pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden && !G.net) pause(true); });
$('bTA').onclick = () => begin('ta'); $('bRace').onclick = () => begin('race'); $('bCam').onclick = nextCam; $('bP').onclick = () => pause(true); $('pGo').onclick = () => pause(false); $('pRe').onclick = () => again(); $('pMenu').onclick = () => { if (G.net) net.leave(); toMenu(); }; $('pSnd').onclick = e => { snd.mute(snd.on); e.target.textContent = 'Sunet: ' + (snd.on ? 'pornit' : 'oprit'); };
for (const b of $('cls').children) b.onclick = () => { G.cls = b.dataset.c; for (const q of $('cls').children) q.setAttribute('aria-pressed', q === b); bestTxt(); };
{ const z = $('zs'), kn = $('knob').firstChild; let id = null, x0 = 0; z.onpointerdown = e => { id = e.pointerId; x0 = e.clientX; z.setPointerCapture(id); }; z.onpointermove = e => { if (e.pointerId !== id) return; const d = clamp((e.clientX - x0) / 72, -1, 1); ctl.ts = Math.sign(d) * Math.abs(d) ** 1.35; kn.style.transform = `translateX(${d * 30}px)`; }; z.onpointerup = z.onpointercancel = () => { id = null; ctl.ts = 0; kn.style.transform = ''; };
  for (const [i, k] of [['tg', 'tg'], ['tb', 'tb'], ['tx', 'tx']]) { const b = $(i), s = v => e => { e.preventDefault(); ctl[k] = v; b.classList.toggle('on', !!v); }; b.onpointerdown = s(1); b.onpointerup = b.onpointercancel = b.onpointerleave = s(0); } }
let pb = []; function pad() { const p = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if (!p) return; const x = p.axes[0] || 0; ctl.st = Math.abs(x) < 0.06 ? 0 : Math.sign(x) * Math.abs(x) ** 1.4; const b = i => p.buttons[i] ? p.buttons[i].value : 0; if (b(7) > 0.02 || pb[7]) ctl.u = b(7); if (b(6) > 0.02 || pb[6]) ctl.d = b(6); if (b(0) || pb[0]) ctl.b = b(0); if (b(3) && !pb[3] && G.state !== 'menu') nextCam(); if (b(9) && !pb[9]) pause(G.net ? !G.ovl : G.state !== 'pause'); pb = p.buttons.map(q => q.value > 0.02 ? 1 : 0); }

// ---------- online cu prietenii
const again = () => { if (!G.net) return begin(G.mode); if (G.state !== 'run' || me.fin != null) return; // online: te pune înapoi pe pistă, fără să-ți piardă turul
  const { lap, t0, cp, back, last, bestL, trace, ref, boost } = me; place(me, me.idx, 0); Object.assign(me, { lap, t0, cp, back, last, bestL, trace, ref, boost }); G.cut = true; pause(false); };
const hex = c => '#' + c.toString(16).padStart(6, '0'), SITE = 'https://eliseidura11.github.io/kart-vmax-recreat/', LOCKED = /claude/i.test(location.hostname);
const note = (t, bad) => { $('oSt').textContent = t; $('oSt').classList.toggle('bad', !!bad); };
const net = new Net({
  status: note, joined: n => { snd.beep(880, 0.12); $('online').hidden ? say(n, 'a intrat în cameră') : note(n + ' a intrat în cameră.'); },
  room(racing) { view('room'); note(net.host ? 'Trimite codul prietenilor și ține jocul deschis pe ecran.' : racing ? 'Ceilalți sunt în cursă. Intri la următoarea.' : 'Ești în cameră. Gazda pornește cursa.'); lobby(); }, lobby,
  start: netBegin,
  left(p) { const k = K.find(q => q.remote && q.pid === p.pid); if (G.net && k) { k.gone = true; k.vis.group.visible = false; rank(); lapsHud(); results(); } if (!$('online').hidden) note(p.name + ' a ieșit din cameră.'); else say(p.name, 'a ieșit'); },
  event(m) { const k = K.find(q => q.remote && q.pid === m.pid); if (!G.net || !k) return; k.last = +m.last || null; k.bestL = +m.best || null; if (m.type === 'fin' && k.fin == null) { k.fin = +m.t || G.clock; rank(); lapsHud(); if (me.fin == null) say(k.name, 'a terminat cursa'); results(); } },
  gone(racing) { if (G.net && racing) { for (const k of K) if (k.remote) { k.gone = true; k.vis.group.visible = false; } G.n = 1; rank(); big('Gazda a ieșit', 'poți termina cursa singur', 3); results(); } else { if (G.state !== 'menu') toMenu(); openOnline(); note('Gazda a închis camera.', true); } },
});
const view = v => { show('oA', v === 'start'); show('oB', v === 'room'); };
function lobby() {
  if (!net.inRoom) return; const h = net.host, n = net.players.length; $('oCode').textContent = net.code; show('oShare', h); show('oGo', h); $('oGo').disabled = n < 2; $('oGo').textContent = n < 2 ? 'Așteaptă un prieten' : 'Pornește cursa, ' + n + ' piloți';
  $('oList').replaceChildren(...net.players.map(p => { const li = document.createElement('li'), i = document.createElement('i'), s = document.createElement('span'), t = document.createElement('small'); i.style.background = hex(LOOK[p.pid].color); s.textContent = p.name; t.textContent = [p.pid === 0 && 'gazdă', p.pid === net.pid && 'tu'].filter(Boolean).join(', '); li.append(i, s, t); return li; }));
  for (const [id, k] of [['oLaps', 'laps'], ['oCls', 'cls']]) for (const b of $(id).children) { b.setAttribute('aria-pressed', String(net.opts[k]) === b.dataset.v); b.disabled = !h; }
  results();
}
function openOnline() { snd.start(); show('menu', false); show('online', true); if (LOCKED) { view('no'); show('oN', true); return; } preload(); view(net.inRoom ? 'room' : 'start'); lobby(); note(''); }
const mynm = () => { const v = $('oName').value.trim(); store.set('nume', v); return v; };
$('oName').value = store.get('nume', ''); $('bOn').onclick = openOnline; $('oBack').onclick = () => { net.leave(); show('online', false); toMenu(); }; $('oNew').onclick = () => net.create(mynm(), { cls: G.cls, laps: 3 }); $('oJoin').onclick = () => net.join($('oIn').value, mynm()); $('oIn').onkeydown = e => { if (e.key === 'Enter') $('oJoin').click(); }; $('oGo').onclick = $('rGo').onclick = () => net.host && net.players.length > 1 && net.startRace();
for (const [id, k] of [['oLaps', 'laps'], ['oCls', 'cls']]) for (const b of $(id).children) b.onclick = () => { net.setOpts({ [k]: k === 'laps' ? +b.dataset.v : b.dataset.v }); lobby(); };
$('oShare').onclick = async () => { const url = location.origin + location.pathname + '?join=' + net.code, text = 'Hai la o cursă VMAX! Codul camerei: ' + net.code; try { if (navigator.share && touch) return void await navigator.share({ title: 'VMAX Test', text, url }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text + '\n' + url); note('Link copiat. Trimite-l prietenilor.'); } catch { note('Trimite-le linkul: ' + url); } };
$('rRoom').onclick = () => { if (!net.inRoom) return toMenu(); G.net = false; toMenu(); show('menu', false); show('online', true); view('room'); lobby(); note(net.host ? '' : 'Gazda pornește cursa următoare.'); }; $('rOut').onclick = () => { net.leave(); toMenu(); };

function netBegin(m) {
  const cls = m.opts.cls === 'vmax' ? 'vmax' : 'adult', R = m.race; G.net = false; while (K.length < R.length) { const k = mkKart(K.length); k.vis = new KartVis(scene, LOOK[K.length]); K.push(k); }
  G.cls = cls; for (const q of $('cls').children) q.setAttribute('aria-pressed', q.dataset.c === cls); G.net = true; G.mode = 'race'; G.n = R.length; G.laps = clamp(+m.opts.laps || 3, 1, 20); G.clock = 0; G.lt = 0; G.ln = 0; G.rnd = G.rnd0 = clamp(+m.rnd || 0, 0, 1); G.w0 = now(); G.cut = true; G.tour = null; G.ovl = false; G.endT = 0; snd.start();
  const slots = [me, ...K.slice(1, R.length)]; let j = 1; for (const k of K) k.vis.group.visible = false;
  R.forEach((p, i) => { const mine = p.pid === net.pid, k = mine ? slots[0] : slots[j++]; k.pid = p.pid; k.name = String(p.name).slice(0, 14); k.look = LOOK[p.pid] || LOOK[0]; k.vis.setLook(k.look); k.vis.setTag(mine ? '' : k.name); place(k, N - Math.round((2.4 + i * 2.15) / DS), i % 2 ? 1.75 : -1.75); k.lap = -1; k.gone = false; k.remote = !mine; k.feel = undefined; k.drv = { ...refs[cls], pace: 0.75 }; k.avoid = 0; k.lane = 0; k.vis.group.visible = true; k.grid = [k.x, k.z]; });
  const b = store.get('best.' + cls, null); G.best = b; if (b) me.ref = b.tr; G.state = 'grid'; rank();
  for (const id of ['menu', 'online', 'pause', 'res', 'words']) show(id, false); document.body.classList.remove('wo'); show('hud', !G.hide); show('top', true); show('touch', touch); lapsHud();
}
net.state = () => G.net && me.pid >= 0 ? [me.pid, +now().toFixed(3), +me.x.toFixed(3), +me.y.toFixed(3), +me.z.toFixed(3), +me.h.toFixed(4), +(me.vF || 0).toFixed(2), +(me.delta || 0).toFixed(3), me.lap, +me.sPos.toFixed(2), me.boosting ? 1 : 0, +Math.max(0, ...(me.sl || [0])).toFixed(1), me.back ? 1 : 0] : null;
function netPose(dt) { for (const k of K.slice(1, G.n)) { if (!k.remote || k.gone) continue; const s = net.sample(k.pid, dt); if (!s) continue; const v = s[6]; Object.assign(k, { x: s[2], y: s[3], z: s[4], h: s[5], vF: v, vx: Math.cos(s[5]) * v, vz: Math.sin(s[5]) * v, w: v / 0.137, delta: s[7], lap: s[8], sPos: s[9], boosting: !!s[10], back: !!s[12], ay: v * v * Math.tan(clamp(s[7], -0.4, 0.4)) / 1.05, ax: 0 }); k.idx = Math.round(s[9] / DS) % N; const c = S[k.idx]; k.d = (k.x - c.x) * c.rx + (k.z - c.z) * c.rz; k.sl = [s[11], s[11], s[11], s[11]]; k.fz = [99, 99, 99, 99]; } }
const netFinish = () => net.tell({ type: 'fin', pid: me.pid, t: +me.fin.toFixed(3), last: me.last, best: me.bestL }); let lapSent = null;
function netTick(dt) { if (me.last !== lapSent) { lapSent = me.last; if (me.last && me.fin == null) net.tell({ type: 'lap', pid: me.pid, last: me.last, best: me.bestL }); }
  if (me.fin != null) { G.endT += dt; if (G.endT > 2.6 && $('res').hidden) { show('res', true); for (const id of ['pause', 'hud', 'top', 'touch', 'words']) show(id, false); results(); } } }
function results() { // clasamentul se completează pe măsură ce ajung ceilalți
  if (!G.net || $('res').hidden) return; rank(); const f = G.ord[0] && G.ord[0].fin; $('rT').textContent = G.ord[0] === me ? 'Ai câștigat' : 'Locul ' + (G.ord.indexOf(me) + 1);
  $('rList').replaceChildren(...G.ord.map((k, i) => { const tr = document.createElement('tr'); if (k === me) tr.className = 'me'; for (const t of [i + 1, k.name, k.fin == null ? 'pe pistă' : i ? '+' + (k.fin - f).toFixed(3) : fmt(k.fin), fmt(k.bestL)]) { const d = document.createElement('td'); d.textContent = t; tr.append(d); } return tr; }));
  const on = net.inRoom; show('rGo', on && net.host); $('rGo').disabled = net.players.length < 2; $('rRoom').textContent = on ? 'Înapoi în cameră' : 'Meniu'; show('rOut', on); $('rN').textContent = !on ? 'Camera s-a închis.' : net.host ? '' : 'Gazda poate porni revanșa.'; }
{ const j = (Q.get('join') || '').replace(/\D/g, '').slice(0, 5); if (j.length === 5) { $('oIn').value = j; G.joinAt = true; } }

// ---------- bucla
let acc = 0, slow = 0, fast = 0, cap = 1;
// Fizica are pași ficși de 1/120 s, ecranul are ritmul lui. Desenăm kartul între ultimii doi pași, altfel imaginea tremură.
const PH = 1 / 120, keep = k => [k.x, k.y, k.z, k.h], put = (k, a) => { [k.x, k.y, k.z, k.h] = a; };
function advance(dt) {
  if (G.net) netPose(dt); const list = K.slice(0, G.n).filter(k => !k.remote && !k.gone); for (const k of list) if (k.T) put(k, k.T);
  acc = Math.min(acc + dt, 0.1); while (acc >= PH) { for (const k of list) k.P = keep(k); sub(PH); acc -= PH; }
  const a = acc / PH; for (const k of list) { const T = k.T = keep(k), P = k.P; if (P) put(k, [0, 1, 2].map(i => P[i] + (T[i] - P[i]) * a).concat(P[3] + Math.atan2(Math.sin(T[3] - P[3]), Math.cos(T[3] - P[3])) * a)); }
}
function tick(dt) {
  pad(); if (sayT > 0 && (sayT -= dt) <= 0) $('say').classList.remove('on'); if (G.tour && (G.tour.t -= dt) <= 0) { const w = WORDS[G.tour.i++]; if (w) { flip(w, true); G.tour.t = 2.6; } else G.tour = null; } stepWords(dt);
  // online, ceasul e cel real: un telefon care se blochează o clipă nu câștigă timp
  if (G.net && G.state === 'grid') G.lt = Math.max(G.lt, now() - G.w0); else if (G.net && G.state === 'run' && me.fin == null) G.clock = Math.max(G.clock, now() - G.w0 - GRID - G.rnd0);
  if (G.state === 'run' || G.state === 'grid') advance(dt);
  if (G.net) netTick(dt); const list = K.filter(k => k.vis.group.visible); if (G.state !== 'pause') { for (const k of list) pose(k, dt); if (G.state === 'run') for (const k of list) effects(k, dt, U.uTime.value + dt); if (me.hitK) { snd.hit(me.hitK); C.shake = Math.min(1, C.shake + me.hitK * 0.1); me.hitK = 0; } }
  HALL.lights.forEach((m, i) => { const on = G.state === 'grid' && i < G.ln; m.color.setRGB(on ? 16 : 0.03, on ? 0.7 : 0.004, on ? 0.3 : 0.003); if (G.state === 'run' && G.clock < 2 && G.mode === 'race') m.color.setRGB(0.3, 9, 1.2); });
  cam(dt); if (G.state !== 'pause') wrongWay(dt); hud(dt); board(dt); if (G.state === 'run') snd.set(me.vF, me.thr || 0, me.sq || 0, me.boosting, dt);
}
function adapt(dt) { // rezoluția se potrivește singură cu placa video
  if (dt > 0.2 || document.hidden) return; slow = slow * 0.96 + (dt > 1 / 48 ? 0.04 : 0); if (slow > 0.6 && scale > 0.5) { cap = scale; scale *= 0.87; slow = 0; fast = 0; resize(); } else if (dt < 1 / 56) { fast += dt; if (fast > 9 && scale < Math.min(1, cap * 0.95)) { scale = Math.min(1, scale * 1.07); fast = 0; resize(); } } else fast = Math.max(0, fast - dt * 3); }
addEventListener('resize', resize); resize(); toMenu(); pose(me, 0.016); cam(0.016);
$('lt').textContent = 'Se compilează lumina'; await breathe(); if (renderer.compileAsync) { try { await renderer.compileAsync(scene, camera); } catch { /* se compilează la primul cadru */ } } step();
if (TEST) window.VT = { net, netBegin, G, K, me, U, WORDS, C, S, N, HALL, T, camera, scene, renderer, post, begin, toMenu, tick, draw, resize, place, sub, all, step(n, dt = 1 / 60) { for (let i = 0; i < n; i++) { tick(dt); if (i < n - 2) U.uTime.value += dt; if (i === n - 2) draw(dt); } draw(dt); } };
window.__gata = true; if (G.joinAt) { openOnline(); if (!LOCKED) note('Scrie-ți numele și apasă Intră.'); } draw(0.016); $('load').classList.add('off'); setTimeout(() => { $('load').hidden = true; }, 700);
if (!TEST) { let t0 = performance.now(); renderer.setAnimationLoop(t => { const dt = clamp((t - t0) / 1000, 0.001, 0.1); adapt((t - t0) / 1000); t0 = t; tick(dt); draw(dt); }); }
