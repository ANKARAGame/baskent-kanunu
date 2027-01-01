// Ortak yardımcılar: matematik, rastgelelik, geometri kurucu, tuval dokuları
import * as T from '../vendor/three.module.js';
export { T };
export const PI = Math.PI;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = d => Math.atan2(Math.sin(d), Math.cos(d));
export const hyp = Math.hypot;
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export function rng(s) {
  return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];

const cc = new Map();
export function col(hex) { let c = cc.get(hex); if (!c) { c = new T.Color(hex); cc.set(hex, c); } return c; }

const v = new T.Vector3(), n3 = new T.Matrix3();
// Birçok parçayı tek ağda toplayan kurucu
export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.b = []; }
  // a,b,c,d dışarıdan bakınca saat yönünün tersine
  quad(a, b, c, d, color, uv) {
    const k = this.p.length / 3, C = col(color);
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    if (Math.abs(ux) + Math.abs(uy) + Math.abs(uz) < 1e-6) { ux = d[0] - a[0]; uy = d[1] - a[1]; uz = d[2] - a[2]; [ux, uy, uz, wx, wy, wz] = [wx, wy, wz, ux, uy, uz]; }
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    [a, b, c, d].forEach((q, j) => { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(C.r, C.g, C.b); if (uv) this.u.push(uv[j][0], uv[j][1]); else this.u.push(0, 0); });
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  flat(x0, z0, x1, z1, y, color, uv) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color, uv); }
  // dört yan yüz; uvf(uzunluk, yüz) -> uv dizisi
  walls(x0, y0, z0, x1, y1, z1, color, uvf) {
    const f = (ax, az, bx, bz, s) => this.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], color, uvf && uvf(hyp(bx - ax, bz - az), s));
    f(x0, z1, x1, z1, 0); f(x1, z0, x0, z0, 1); f(x1, z1, x1, z0, 2); f(x0, z0, x0, z1, 3);
  }
  box(x0, y0, z0, x1, y1, z1, color, top = color) { this.walls(x0, y0, z0, x1, y1, z1, color); this.flat(x0, z0, x1, z1, y1, top); }
  cbox(x, y, z, w, h, d, color) { this.box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, color); this.quad([x - w / 2, y - h / 2, z - d / 2], [x + w / 2, y - h / 2, z - d / 2], [x + w / 2, y - h / 2, z + d / 2], [x - w / 2, y - h / 2, z + d / 2], color); }
  // z boyunca kesitler: [z, altY, üstY, altYarıGenişlik, üstYarıGenişlik]
  loft(st, color, belt = .45) {
    const ring = s => { const [z, y0, y1, a, b] = s, m = lerp(y0, y1, belt), w = Math.max(a, b) * 1.03; return [[a, y0, z], [w, m, z], [b, y1, z], [-b, y1, z], [-w, m, z], [-a, y0, z]]; };
    const R = st.map(ring);
    for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < 6; j++) { const k = (j + 1) % 6; this.quad(R[i + 1][j], R[i][j], R[i][k], R[i + 1][k], color); }
    const cap = (r, f) => { const q = f ? r : [...r].reverse(); this.quad(q[0], q[1], q[4], q[5], color); this.quad(q[1], q[2], q[3], q[4], color); };
    cap(R[R.length - 1], true); cap(R[0], false);
  }
  add(g, m, color, bone) {
    const k = this.p.length / 3, U = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal, C = col(color); n3.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); this.n.push(v.x, v.y, v.z);
      this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.c.push(C.r, C.g, C.b); if (bone != null) this.b.push(bone);
    }
    if (g.index) for (const i of g.index.array) this.i.push(k + i); else for (let i = 0; i < P.count; i++) this.i.push(k + i);
    return this;
  }
  // sıkıştırılmış: normal ve renk bayt olarak; uv yalnız gerekiyorsa
  pack(uv = true) {
    const g = new T.BufferGeometry(), n = this.p.length / 3, N = new Int8Array(n * 4), C = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { N[i * 4 + k] = Math.round(this.n[i * 3 + k] * 127); C[i * 4 + k] = Math.min(255, Math.round(this.c[i * 3 + k] * 255)); }
    for (let i = 0; i < n; i++) C[i * 4 + 3] = 255; g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(N, 4), 3, 0, true)); g.setAttribute('color', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(C, 4), 3, 0, true)); if (uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(this.u), 2)); g.setIndex(new T.BufferAttribute(n < 65536 ? new Uint16Array(this.i) : new Uint32Array(this.i), 1)); return g;
  }
  build() {
    const g = new T.BufferGeometry(), f = (a, s) => new T.Float32BufferAttribute(a, s);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('color', f(this.c, 3));
    if (this.b.length) {
      const si = new Uint16Array(this.b.length * 4), sw = new Float32Array(this.b.length * 4);
      this.b.forEach((b, i) => { si[i * 4] = b; sw[i * 4] = 1; });
      g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
    }
    g.setIndex(this.i); return g;
  }
}
export const mat4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));

/* bir kez boyanıp dokuya ya da haritaya dönüşen tuvaller işlemcide boyanır (willReadFrequently): ekran kartında boyanınca on binlerce şekil
   tarayıcının bütün sekmelerinin paylaştığı ekran kartı sürecini kilitliyordu */
export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
export function tex(w, h, draw, { srgb = true, repeat = true } = {}) {
  const t = new T.CanvasTexture(canvas(w, h, draw)); if (srgb) t.colorSpace = T.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}

/* ---------- fotoğraf dokuları ---------- */
export const IMG = {};
export function loadImages(names, tick, adres = k => `tex/${k}.jpg`) { let n = 0; return Promise.all(names.map(k => new Promise(r => { const i = new Image(); i.onload = () => { IMG[k] = i; tick?.(++n / names.length); r(); }; i.onerror = () => { IMG[k] = canvas(8, 8, g => { g.fillStyle = k.endsWith('_n') ? '#8080ff' : '#b5b2ac'; g.fillRect(0, 0, 8, 8); }); tick?.(++n / names.length); r(); }; i.src = adres(k); }))); }
const pc = new Map();
export function photo(k, rx = 1, ry = rx) { const id = k + rx + ',' + ry; let t = pc.get(id); if (!t) { t = new T.Texture(IMG[k]); t.needsUpdate = true; if (!k.endsWith('_n')) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; pc.set(id, t); } return t; }
export const tile = (g, k, w, h, nx, ny) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) g.drawImage(IMG[k], i * w / nx, j * h / ny, w / nx, h / ny); };
// yükseklik tuvalinden normal haritası
export function normalFrom(c, k = 2, wrap = true) {
  const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, o = canvas(w, h, () => { }), g = o.getContext('2d'), d = g.createImageData(w, h), D = d.data, X = new Uint16Array(w), Y = new Uint32Array(h); for (let x = 0; x < w; x++) X[x] = (x + 1) % w; for (let y = 0; y < h; y++) Y[y] = ((y + 1) % h) * w;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const a = s[i], dx = (a - s[(y * w + X[x]) * 4]) * k, dy = (s[(Y[y] + x) * 4] - a) * k, l = 127 / Math.sqrt(dx * dx + dy * dy + 65025) ; D[i] = 128 + dx * l; D[i + 1] = 128 + dy * l; D[i + 2] = 128 + 255 * l; D[i + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new T.CanvasTexture(o); if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
// dünya uzayında üç eksenli ayrıntı: düz renkli yüzeylere gerçek malzeme dokusu verir
export function detail(m, k, scale, amt = 1) {
  const t = photo(k); m.onBeforeCompile = s => { s.uniforms.dT = { value: t }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 dP;varying vec3 dN;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 dw=vec4(transformed,1.);vec3 dn=objectNormal;\n#ifdef USE_INSTANCING\ndw=instanceMatrix*dw;dn=mat3(instanceMatrix)*dn;\n#endif\ndP=(modelMatrix*dw).xyz;dN=mat3(modelMatrix)*dn;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 dP;varying vec3 dN;uniform sampler2D dT;').replace('#include <color_fragment>', `#include <color_fragment>\n{vec3 w=pow(abs(normalize(dN)),vec3(4.));w/=w.x+w.y+w.z;vec3 q=dP*${scale.toFixed(4)};float a=texture2D(dT,q.zy).g*w.x+texture2D(dT,q.xz).g*w.y+texture2D(dT,q.xy).g*w.z,b=texture2D(dT,q.zy*.13).g*w.x+texture2D(dT,q.xz*.13).g*w.y+texture2D(dT,q.xy*.13).g*w.z;diffuseColor.rgb*=mix(1.,a*b*2.2,${amt.toFixed(2)});}`); }; m.customProgramCacheKey = () => 'ayrinti' + scale + '_' + amt; return m;
}
