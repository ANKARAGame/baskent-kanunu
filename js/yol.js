// Yol tarifi: oyuncunun haritaya koyduğu işaret ve oraya götüren, yolun üstündeki çizgi
import { T, hyp } from './util.js';
import { route, at, lanes, land, cls, yolY, seams, N } from './harita.js';
import { G } from './sim.js';
export const MOR = '#b86bff', yol = { hedef: null };
const VAR = 30, ILERI = 260, EN = .62, MAX = 900; let mesh, son = null, gelince;
/* rota yalnız oyuncu ya da hedef 6 m'lik bir kareden çıkınca yeniden hesaplanır; yanlış yola sapınca da böyle düzelir */
let wy = null, wk = ''; export const way = (P, t) => { const c = P.car, k = [P.x / 6 | 0, P.z / 6 | 0, t.x / 6 | 0, t.z / 6 | 0, !c].join(); if (k !== wk) { wk = k; wy = route(P.x, P.z, c ? c.h : P.h, t.x, t.z, (c || P).y, !!c); } wy[0] = [P.x, P.z]; return wy; };

/* rotanın önümüzdeki parçası: [x, z, k, kalan yol]. Noktalar kenar üzerinde sabit yerlerde durur, böylece çizgi ilerlerken oynamaz */
function orta(L) {
  let kal = 0; for (const q of L) kal += Math.abs(q.b - q.a); const r = []; let git = 0, pr = null;
  for (let i = 0; i < L.length && git < ILERI; i++) {
    const { e, d, a, b } = L[i], l = Math.abs(b - a), ilk = !i, sn = i === L.length - 1, bas = kal; kal -= l; git += l; const ca = N[e.a].c; if (!ilk && !sn && e.L < 40 && ca >= 0 && ca === N[e.b].c) continue; // kavşağın içindeki kısa parça
    const o = e.o ? 0 : lanes(e, d)[0], pa = ilk ? 0 : Math.min((d > 0 ? e.ta : e.tb) || 0, l * .45), pb = sn ? 0 : Math.min((d > 0 ? e.tb : e.ta) || 0, l * .45), U = [a + d * pa], u1 = b - d * pb; for (let u = d > 0 ? Math.floor(U[0] / 3 + 1) * 3 : Math.ceil(U[0] / 3 - 1) * 3; (u1 - u) * d > .5; u += 3 * d) if (Math.abs(u - U[0]) > .5) U.push(u); if (Math.abs(u1 - U[0]) > .1) U.push(u1);
    U.forEach((u, n) => { const p = at(e, 1, u), dx = p.dx * d, dz = p.dz * d, q = [p.x - dz * o, p.z + dx * o, e, bas - Math.abs(u - a), dx, dz]; if (!n && pr) kose(r, pr, q); r.push(pr = q); });
  }
  for (let k = 0; k < 2; k++) for (let i = 1, [x, z] = r[0] || []; i < r.length - 1; i++) { const p = r[i], X = p[0], Z = p[1]; p[0] = (x + X * 2 + r[i + 1][0]) / 4; p[1] = (z + Z * 2 + r[i + 1][1]) / 4; x = X; z = Z; } return r;
}
// iki yol parçasını kavşakta yay ile bağlar
function kose(r, a, b) { const l = hyp(b[0] - a[0], b[1] - a[1]), n = Math.min(24, Math.ceil(l / 1.5)); if (n < 2) return; const D = a[4] * b[5] - a[5] * b[4], t = D ? ((b[0] - a[0]) * b[5] - (b[1] - a[1]) * b[4]) / D : -1, m = Math.abs(D) > .25 && t > 0 && t < l * 1.5 ? [a[0] + a[4] * t, a[1] + a[5] * t] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; for (let i = 1; i < n; i++) { const f = i / n, g = 1 - f; r.push([a[0] * g * g + m[0] * 2 * f * g + b[0] * f * f, a[1] * g * g + m[1] * 2 * f * g + b[1] * f * f, f < .5 ? a[2] : b[2], a[3] * g + b[3] * f]); } }
const yuz = (e, x, z) => e.k ? yolY(e, x, z) : land(x, z) + (cls(x, z) ? .15 : 0);
function kur(w) {
  const R = orta(w.legs), g = mesh.geometry, P = g.attributes.position.array, S = g.attributes.s.array; let n = 0;
  const S0 = []; for (let i = 0; i + 1 < R.length; i++) { const a = R[i], b = R[i + 1], l = hyp(b[0] - a[0], b[1] - a[1]); if (l < .05) continue; const q = seams(a, b); for (let k = 0; k < q.length - 1; k++) S0.push([q[k][0], q[k][1], a[2], a[3] + (b[3] - a[3]) * hyp(q[k][0] - a[0], q[k][1] - a[1]) / l]); } if (R.length > 1) S0.push(R[R.length - 1]);
  for (let i = 0; i < S0.length && n < MAX; i++) { const p = S0[i], a = S0[Math.max(0, i - 1)], b = S0[Math.min(S0.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * EN, nz = (b[0] - a[0]) / l * EN; for (const y of [1, -1]) { const k = n * 6 + (y > 0 ? 0 : 3), j = n * 4 + (y > 0 ? 0 : 2), x = p[0] + nx * y, z = p[1] + nz * y; P[k] = x; P[k + 1] = yuz(p[2], x, z) + .07; P[k + 2] = z; S[j] = p[3]; S[j + 1] = y; } n++; }
  g.attributes.position.needsUpdate = g.attributes.s.needsUpdate = true; g.setDrawRange(0, Math.max(0, n - 1) * 6);
}
export function init(scene, cb) {
  gelince = cb; const g = new T.BufferGeometry(), I = new Uint16Array(MAX * 6), dy = (n, k) => { const a = new T.BufferAttribute(new Float32Array(MAX * 2 * k), k); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); }; dy('position', 3); dy('s', 2); for (let i = 0; i < MAX - 1; i++) I.set([i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3], i * 6); g.setIndex(new T.BufferAttribute(I, 1));
  mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { o: { value: new T.Vector3() }, t: { value: 0 }, c: { value: new T.Color('#9a3cff') } },
    vertexShader: 'attribute vec2 s;varying vec2 v;varying vec3 w;void main(){v=s;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 o,c;uniform float t;varying vec2 v;varying vec3 w;void main(){float d=distance(w.xz,o.xy),e=abs(v.y),a=smoothstep(1.,.86,e)*smoothstep(1.5,o.z,d)*(1.-smoothstep(${ILERI - 90}.,${ILERI - 20}.,d));
float f=fract((v.x+t*5.)/8.-e*.16+4.),k=smoothstep(.36,.4,f)*smoothstep(.62,.58,f)*smoothstep(.9,.8,e)*(1.-smoothstep(45.,90.,d));gl_FragColor=vec4(mix(c*1.15,vec3(1.3),k*.75),a*.82);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1; scene.add(mesh);
}
// işaret yoldan uzaktaysa (park, avlu) yolun bittiği yere varınca yol çizgisi biter, haritada işarete düz çizgi kalır; uzaklaşınca yeniden yol çizilir
const duz = (P, t, q) => t.son || hyp(P.x - t.x, P.z - t.z) < hyp(q.x - t.x, q.z - t.z) + 12;
export const cizgi = (P, t) => { const w = way(P, t), z = w.legs[w.legs.length - 1]; return duz(P, t, at(z.e, 1, z.b)) ? [[P.x, P.z], [t.x, t.z]] : w; };
export function step() {
  const t = yol.hedef, P = G.player; if (!t) { mesh.visible = false; son = null; return; } const w = way(P, t), L = w.legs, z = L[L.length - 1], q = at(z.e, 1, z.b);
  if (hyp(P.x - t.x, P.z - t.z) < VAR) { yol.hedef = son = null; mesh.visible = false; G.emit('save'); gelince('İşaretlediğin yere geldin'); return; }
  const u0 = hyp(P.x - q.x, P.z - q.z); if (!t.son && u0 < VAR / 2) { t.son = true; gelince('Yol burada bitiyor, işarete yürüyerek git'); } else if (t.son && u0 > 150) t.son = false;
  if (w !== son) { son = w; kur(w); } const u = mesh.material.uniforms; u.o.value.set(P.x, P.z, P.car ? 7 : 4); u.t.value = G.time % 800; mesh.visible = !duz(P, t, q);
}
