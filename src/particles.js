// Cuvântul 9: particule fără listă care crește. Fiecare fir are locul, viteza și ora nașterii; restul e o formulă în shader.
//   0 = fum fin de cauciuc și praf, 1 = firimituri de cauciuc, 2 = scântei la parapet
import * as THREE from 'three';
import { U, GL_HALL } from './light.js';

export class Particles {
  constructor(scene, max) {
    this.max = max; this.i = 0; const g = this.g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.A = new Float32Array(max * 4).fill(-99); this.B = new Float32Array(max * 4); const at = (n, a) => { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; }; this.a = at('iA', this.A); this.b = at('iB', this.B); g.instanceCount = max;
    for (let i = 0; i < max; i++) this.A[i * 4 + 3] = -99;
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...U, t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iA, iB; uniform float t; varying vec2 v; varying vec3 vL; varying vec4 vP; ${GL_HALL.replace(/fwidth/g, 'abs')}
        void main() { v = uv; float kind = floor(iB.w), sd = fract(iB.w), a = t - iA.w, life = kind < 0.5 ? 1.5 + sd : kind < 1.5 ? 0.9 : 0.28 + 0.3 * sd, k = a / life; vP = vec4(kind, k, sd, 0.0); vL = vec3(0.0);
          if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float drag = kind < 0.5 ? 2.2 : 0.8, f = (1.0 - exp(-drag * a)) / drag; vec3 p = iA.xyz + iB.xyz * f; p.y += kind < 0.5 ? 0.16 * a : -4.6 * a * a;
          if (kind > 0.5) { float y0 = iA.y - 0.02; if (p.y < y0) p.y = y0 + abs(sin(a * 17.0 + sd * 9.0)) * 0.05 * (1.0 - k); }
          float sz = kind < 0.5 ? 0.14 + 0.85 * sqrt(k) * (0.6 + sd) : kind < 1.5 ? 0.012 + 0.022 * sd : 0.016; vec4 mv = viewMatrix * vec4(p, 1.0); float an = sd * 40.0 + a * (sd - 0.5) * 2.0; vec2 q = position.xy; q = mat2(cos(an), sin(an), -sin(an), cos(an)) * q;
          if (kind > 1.5) { vec3 w = iB.xyz * exp(-drag * a) + vec3(0.0, -9.2 * a, 0.0); vec3 vv = mat3(viewMatrix) * w; vec2 d = normalize(vv.xy + 1e-4); mv.xy += d * position.x * min(0.22, length(vv) * 0.022) + vec2(-d.y, d.x) * position.y * 0.007; } else mv.xy += q * sz;
          vec3 V = normalize(cameraPosition - p), L = normalize(vec3(0.35, 1.0, 0.25)); vL = vec3(0.95, 0.98, 1.03) * hallE(p, vec3(0.0, 1.0, 0.0)) * (0.55 + 0.9 * pow(max(dot(-V, L), 0.0), 2.0)) + heads(p, -V) * 1.2 * uW[10];
          vP.w = kind > 1.5 ? smoothstep(0.9, 2.4, -mv.z) : smoothstep(0.35, 1.3, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 v; varying vec3 vL; varying vec4 vP; float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float vno(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.0), f.x), f.y); }
        void main() { vec2 q = v * 2.0 - 1.0; float r = dot(q, q); 
          if (vP.x < 0.5) { if (r > 1.0) discard; float n = vno(v * 4.0 + vP.z * 50.0) * 0.6 + vno(v * 10.0 + vP.z * 90.0) * 0.4; float a = pow(1.0 - r, 1.5) * smoothstep(0.22, 0.75, n) * pow(1.0 - vP.y, 1.6) * smoothstep(0.0, 0.06, vP.y) * 0.12 * vP.w; gl_FragColor = vec4(vL * 0.30 * a, a); }
          else if (vP.x < 1.5) { if (abs(q.x) + abs(q.y) * 1.4 > 1.0) discard; gl_FragColor = vec4(vL * 0.045, 1.0) * (1.0 - smoothstep(0.7, 1.0, vP.y)); }
          else gl_FragColor = vec4(vec3(1.0, 0.45, 0.12) * 22.0 * (1.0 - vP.y) * (1.0 - r * 0.5) * vP.w, 0.0); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  emit(t, x, y, z, vx, vy, vz, kind) { const i = this.i, o = i * 4; this.A[o] = x; this.A[o + 1] = y; this.A[o + 2] = z; this.A[o + 3] = t; this.B[o] = vx; this.B[o + 1] = vy; this.B[o + 2] = vz; this.B[o + 3] = kind + Math.random() * 0.999; this.i = (i + 1) % this.max; this.dirty = true; }
  update(t) { this.mat.uniforms.t.value = t; this.mesh.visible = U.uW.value[9] > 0.5; if (this.dirty) { this.a.needsUpdate = this.b.needsUpdate = true; this.dirty = false; } }
}

// urmele de cauciuc lăsate la derapaj
export class Skids {
  constructor(scene, hallMat, max = 2600) {
    this.max = max; this.i = 0; const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(max * 12); this.al = new Float32Array(max * 4); const n = new Float32Array(max * 12), ix = new Uint32Array(max * 6); for (let i = 0; i < max * 4; i++) n[i * 3 + 1] = 1; for (let i = 0; i < max; i++) ix.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('aA', new THREE.BufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, vertexShader: 'attribute float aA; varying float a; varying vec3 w; void main() { a = aA; w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float a; varying vec3 w; float h(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9, 78.2))) * 43758.5); } void main() { gl_FragColor = vec4(vec3(0.0012), a * (0.55 + 0.45 * h(w.xz * 60.0))); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh); this.last = new Map();
  }
  mark(id, x, y, z, nx, nz, a) { const L = this.last.get(id); if (a < 0.03) { this.last.delete(id); return; } if (L && Math.hypot(x - L.x, z - L.z) < 0.16) return; const c = { x, y: y + 0.006, z, nx: nx * 0.06, nz: nz * 0.06, a };
    if (L && Math.hypot(x - L.x, z - L.z) < 1.2) { const o = this.i * 12; this.p.set([L.x - L.nx, L.y, L.z - L.nz, L.x + L.nx, L.y, L.z + L.nz, c.x + c.nx, c.y, c.z + c.nz, c.x - c.nx, c.y, c.z - c.nz], o); this.al.set([L.a, L.a, a, a], this.i * 4); this.i = (this.i + 1) % this.max; this.dirty = true; } this.last.set(id, c); }
  update() { if (this.dirty) { this.g.attributes.position.needsUpdate = this.g.attributes.aA.needsUpdate = true; this.dirty = false; } }
}
