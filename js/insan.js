// Gerçekçi insan modelleri: hazır pişirilmiş vücut, kıyafet, saç; ışık geçiren deri; üç ayrıntı düzeyi
import { kar } from './kis.js';
import { T } from './util.js';
const F = new Map(), AT = { pos: ['position', Uint16Array, 4, 3, 1], no: ['normal', Int8Array, 4, 3, 1], uv: ['uv', Uint16Array, 2, 2, 1], si: ['skinIndex', Uint8Array, 4, 4, 0], sw: ['skinWeight', Uint8Array, 4, 4, 1], bl: ['aBlink', Int8Array, 4, 3, 1], tk: ['aTalk', Int8Array, 4, 3, 1], sm: ['aSmile', Int8Array, 4, 3, 1], mi: ['aMisc', Uint8Array, 4, 4, 1] };
const img = (u, srgb) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { const t = new T.Texture(i); if (srgb) t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; ok(t); }; i.onerror = () => no(new Error('resim ' + u)); i.src = u; });
export async function loadHumans(names, dir = './insan/', tick) {
  let n = 0; await Promise.all(names.map(async k => {
    const [b, map, nm, al] = await Promise.all([fetch(dir + k + '.bin').then(r => { if (!r.ok) throw new Error(k); return r.arrayBuffer(); }), img(dir + k + '.jpg', 1), img(dir + k + '_n.jpg'), img(dir + k + '_a.webp', 1)]);
    const hl = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl))), O = 4 + hl;
    const geo = H.mesh.map(M => M.lod.map(([s, c]) => { const g = new T.BufferGeometry(); M.buf ||= {}; for (const a in AT) { const [nm2, Ty, st, sz, nr] = AT[a]; if (!M.buf[a]) { const ib = new T.InterleavedBuffer(new Ty(b, O + M.at[a][0], M.n * st), st); M.buf[a] = new T.InterleavedBufferAttribute(ib, sz, 0, !!nr); } g.setAttribute(nm2, M.buf[a]); } g.setIndex(new T.BufferAttribute(new Uint16Array(b, O + M.ix + s * 2, c), 1)); g.boundingSphere = new T.Sphere(new T.Vector3(.5, .5, .5), 3); return g; }));
    F.set(k, { H, geo, map, nm, al, mats: null }); tick?.(++n / names.length);
  }));
}
export const ready = k => F.has(k);
export const TIME = { value: 0 };
function mat(f, M, u) {
  const a = M.alpha, m = new T.MeshPhysicalMaterial({ map: a ? f.al : f.map, normalMap: a ? null : f.nm, normalScale: new T.Vector2(.9, -.9), roughness: 1, metalness: 0, side: a ? T.DoubleSide : T.FrontSide, alphaTest: a ? .32 : 0, ...(a ? {} : { sheen: .0 }) });
  kar(m, 1); if (a) m.alphaToCoverage = false; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uLo: { value: new T.Vector3(...M.lo) }, uSz: { value: new T.Vector3(...M.sz) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBlink,aTalk,aSmile;attribute vec4 aMisc;uniform vec3 uLo,uSz,uFace;varying vec4 vMi;varying vec3 vRest;').replace('#include <begin_vertex>', 'vec3 transformed=position*uSz+uLo+(aBlink*uFace.x+aTalk*uFace.y+aSmile*uFace.z)*.03;vMi=aMisc;vRest=transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMi;varying vec3 vRest;uniform vec3 uTint;uniform float uPolis;float sssK;')
      .replace('#include <map_fragment>', `#include <map_fragment>
sssK=vMi.y;${a ? '' : 'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*uTint,vMi.z);'}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(vMi.x,.05);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_SUN_LIGHTS>0
{ // deri: ışığın kızararak yumuşaması ve kulak, burun kenarından geçmesi
float nl=dot(normal,sunLights[0].direction);vec3 wr=clamp((vec3(nl)+vec3(.42,.16,.09))/(1.+vec3(.42,.16,.09)),0.,1.)-clamp(nl,0.,1.);
reflectedLight.directDiffuse+=sssK*wr*sunLights[0].color*BRDF_Lambert(material.diffuseColor)*vec3(.55,.42,.4);
float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);reflectedLight.indirectDiffuse+=(1.-sssK)*rim*.12*diffuseColor.rgb*irradiance;}
#endif`);
  }; m.customProgramCacheKey = () => 'insan' + a; return m;
}
function depthMat(f, i, M) { // gölge geçişi de aynı sıkıştırılmış konumları açmalı
  f.dm ||= []; if (f.dm[i]) return f.dm[i]; const m = new T.MeshDepthMaterial(); m.onBeforeCompile = s => { Object.assign(s.uniforms, { uLo: { value: new T.Vector3(...M.lo) }, uSz: { value: new T.Vector3(...M.sz) } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uLo,uSz;').replace('#include <begin_vertex>', 'vec3 transformed=position*uSz+uLo;'); }; m.customProgramCacheKey = () => 'insanD'; return f.dm[i] = m;
}
const B0 = new T.Matrix4();
export function person(k, { tint = '#ffffff', scale = 1 } = {}) {
  const f = F.get(k), { H } = f, bones = H.bones.map(b => { const o = new T.Bone(); o.position.set(b[1], b[2], b[3]); return o; }), inv = H.bones.map(b => { const r = b.slice(7); return new T.Matrix4().set(r[0], r[1], r[2], b[4], r[3], r[4], r[5], b[5], r[6], r[7], r[8], b[6], 0, 0, 0, 1).invert(); }); H.bones.forEach((b, i) => { if (b[0] >= 0) bones[b[0]].add(bones[i]); });
  const o = new T.Group(), sk = new T.Skeleton(bones, inv), u = { uFace: { value: new T.Vector3() }, uTint: { value: new T.Color(tint) }, uPolis: { value: 0 } }, ms = H.mesh.map((M, i) => { const m = new T.SkinnedMesh(f.geo[i][0], mat(f, M, u)); m.bind(sk, B0); m.frustumCulled = true; m.boundingSphere = new T.Sphere(new T.Vector3(0, .9, 0), 1.6); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthMat(f, i, M); return m; });
  o.add(bones[0], ...ms); o.scale.setScalar(scale); const L = i => new T.Vector3(H.bones[i][1], H.bones[i][2], H.bones[i][3]);
  o.userData = { name: k, tall: H.mesh[0].lo[1] + H.mesh[0].sz[1], ph: Math.random(), bones, sk, ms, fu: u, lod: 0, f, rig: { hip: H.bones[0][2], leg: L(7), L1: L(8).length(), L2: L(11).length(), ank: H.bones[11][5], clav: L(15), arm: L(3), A1: L(4).length(), A2: L(17).length(), fist: .085, chest: L(13), neck: L(14), head: L(2), off0: new T.Vector3(0, H.bones[15][2] + H.bones[3][2], H.bones[15][3] + H.bones[3][3]), ar: (L(4).length() + L(17).length()) / .547 }, setLod(l) { if (l === this.lod) return; this.lod = l; ms.forEach((m, i) => { m.geometry = f.geo[i][l]; }); }, dispose() { sk.dispose(); ms.forEach(m => m.material.dispose()); } };
  return o;
}
