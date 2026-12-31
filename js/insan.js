// Gerçekçi insan modelleri: hazır pişirilmiş vücut, kıyafet, saç; ışık geçiren deri; üç ayrıntı düzeyi
import { kar } from './kis.js';
import { T } from './util.js';
const F = new Map(), AT = { pos: ['position', Uint16Array, 4, 3, 1], no: ['normal', Int8Array, 4, 3, 1], uv: ['uv', Uint16Array, 2, 2, 1], si: ['skinIndex', Uint8Array, 4, 4, 0], sw: ['skinWeight', Uint8Array, 4, 4, 1], bl: ['aBlink', Int8Array, 4, 3, 1], tk: ['aTalk', Int8Array, 4, 3, 1], sm: ['aSmile', Int8Array, 4, 3, 1], mi: ['aMisc', Uint8Array, 4, 4, 1] };
const img = (u, srgb) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { const t = new T.Texture(i); if (srgb) t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; ok(t); }; i.onerror = () => no(new Error('resim ' + u)); i.src = u; });
export async function loadHumans(names, dir = './insan/', tick) {
  let n = 0; await Promise.all(names.map(async k => {
    const [b, map, nm, al] = await Promise.all([fetch(dir + k + '.bin').then(r => { if (!r.ok) throw new Error(k); return r.arrayBuffer(); }), img(dir + k + '.webp', 1), img(dir + k + '_n.webp'), img(dir + k + '_a.webp', 1)]);
    const hl = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl))), O = 4 + hl;
    const geo = H.mesh.map(M => M.lod.map(([s, c]) => { const g = new T.BufferGeometry(); M.buf ||= {}; for (const a in AT) { const [nm2, Ty, st, sz, nr] = AT[a]; if (!M.buf[a]) { const ib = new T.InterleavedBuffer(new Ty(b, O + M.at[a][0], M.n * st), st); M.buf[a] = new T.InterleavedBufferAttribute(ib, sz, 0, !!nr); } g.setAttribute(nm2, M.buf[a]); } g.setIndex(new T.BufferAttribute(new Uint16Array(b, O + M.ix + s * 2, c), 1)); g.boundingSphere = new T.Sphere(new T.Vector3(.5, .5, .5), 3); return g; }));
    F.set(k, { H, geo, map, nm, al, mats: null }); tick?.(++n / names.length);
  }));
}
export const ready = k => F.has(k);
export const TIME = { value: 0 };
/* kışlık kıyafet: ayrı model yok, aynı ağ kemiklere göre dışa şişer ve boyanır; kapalıyken hiçbir şey değişmez.
   uGiy: oyuncunun dolabı, kış kapalıyken de geçerli (x: 1 ceketin rengi değişir, 2 şişme mont; y: bere; z: pantolon rengi uPan)
   uBas: bere çizgisi (y, z merkezi, tepe); uStil: mont etek hizası, şişme mont mu, renk karışımı (0 ise kendi ceketi kalır) */
const MONT = ['#23303f', '#5b2a2a', '#3a4a38', '#1c1e22', '#7a5a34', '#4b4f58', '#8a2f2a', '#2f4f6b', '#6b6250', '#c08a2e'].map(c => new T.Color(c)), BERE = ['#a8322c', '#2c3e57', '#d9d3c4', '#3b3d42', '#c58a2a', '#4c6b58', '#7d3f5c', '#e6e3dc'].map(c => new T.Color(c)), rast = a => a[Math.random() * a.length | 0];
const KISV = `uniform vec2 kar;uniform vec3 uBas,uStil,uGiy;varying vec4 vKi;
float kM(float b){return b<1.5||b>2.5&&b<6.5||b>12.5&&b<13.5||b>14.5&&b<16.5||b>20.5&&b<22.5?1.:0.;}
float kB(float b){return b<7.5&&b>6.5||b<9.5&&b>8.5?1.:0.;}float kL(float b){return b>6.5&&b<10.5?1.:0.;}float kY(float b){return b>13.5&&b<14.5?1.:0.;}float kF(float b){return b>1.5&&b<2.5||b>34.5?1.:0.;}
float kCiz(vec3 p){return uBas.x+(p.z-uBas.y)*.34;}`;
const KISM = al => `vKi=vec4(0.);
if(kar.x+uGiy.x+uGiy.y+uGiy.z>.5){vec4 w=skinWeight/max(dot(skinWeight,vec4(1.)),.001),b=skinIndex;
#define KT(f) (f(b.x)*w.x+f(b.y)*w.y+f(b.z)*w.z+f(b.w)*w.w)
float y=vRest.y;vKi=vec4(KT(kM)+KT(kB),KT(kY),KT(kF),KT(kL));float h=kCiz(vRest),bas=step(.5,vKi.z)*step(.5,kar.x+uGiy.y);
float m=smoothstep(.3,.8,vKi.x)*smoothstep(uStil.x-.03,uStil.x+.005,y)*(uStil.y>.5?.026:.014)*step(.5,kar.x+uStil.y)+smoothstep(.3,.8,vKi.y)*.02*step(.5,kar.x);
${al ? 'vec2 r=transformed.xz-vec2(0.,.01);transformed.xz+=normalize(r+vec2(1e-4))*m*1.3;' : 'transformed+=normal*m;float t=smoothstep(h-.004,h+.012,y)*bas;transformed+=normal*t*(.014+.006*smoothstep(h+.05,h+.035,y));transformed.y+=t*.022*smoothstep(h+.05,uBas.z,y);'}}
`;
const KISF = `
if(kar.x+uGiy.x+uGiy.y+uGiy.z>.5){float h=uBas.x+(vRest.z-uBas.y)*.34;kMo=step(.5,vKi.x)*step(uStil.x,vRest.y);kAt=step(.5,vKi.y)*step(.5,kar.x);kBe=step(.5,vKi.z)*step(h,vRest.y)*step(.5,kar.x+uGiy.y);
float lu=dot(diffuseColor.rgb,vec3(.3,.6,.1)),ust=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),doy=(ust-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)))/(ust+.004);
if(uGiy.x>.5&&uGiy.x<1.5)diffuseColor.rgb=mix(diffuseColor.rgb,uMont*clamp(lu*9.,.12,1.7),kMo*(1.-smoothstep(.36,.55,doy)));
diffuseColor.rgb=mix(diffuseColor.rgb,uPan*clamp(lu*3.6+.12,.15,1.5),uGiy.z*step(.5,vKi.x+vKi.w)*(1.-step(.5,vMi.y))*max(step(vRest.y,uStil.x),step(vRest.y,uStil.x+.22)*step(diffuseColor.r*1.12,diffuseColor.b)));
kT=mix(vRest.y,dot(vRest.xy*vec2(sign(vRest.x),1.),vec2(-.66,.75)),smoothstep(.17,.23,abs(vRest.x)));kH=uStil.y>.5?abs(sin(kT*42.)):0.;
vec3 mc=uMont*(uStil.y>.5?.62+.45*sqrt(kH):.92+.16*fract(sin(dot(floor(vRest.xy*420.),vec2(12.9,78.2)))*437.5));if(vRest.z>.04&&abs(vRest.x)<.007)mc=vec3(.02);
diffuseColor.rgb=mix(diffuseColor.rgb,mc,kMo*uStil.z);
float an=atan(vRest.x,vRest.z-uBas.y),kiv=.72+.28*abs(sin(an*(vRest.y<h+.04?34.:26.)));diffuseColor.rgb=mix(diffuseColor.rgb,uBere*kiv*(vRest.y<h+.04?.82:1.),kBe);
diffuseColor.rgb=mix(diffuseColor.rgb,uBere*(.7+.3*abs(sin(vRest.y*170.))),kAt);
float tay=step(.5,vKi.w)*step(.2,vMi.y)*(1.-kMo)*step(.5,kar.x);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.021,.026),tay);sssK*=1.-max(max(kMo*uStil.z,kBe),max(kAt,tay));}`;
function mat(f, M, u) {
  const a = M.alpha, m = new T.MeshPhysicalMaterial({ map: a ? f.al : f.map, normalMap: a ? null : f.nm, normalScale: new T.Vector2(.9, -.9), roughness: 1, metalness: 0, side: a ? T.DoubleSide : T.FrontSide, alphaTest: a ? .32 : 0, ...(a ? {} : { sheen: .0 }) });
  kar(m, 1); if (a) m.alphaToCoverage = false; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uLo: { value: new T.Vector3(...M.lo) }, uSz: { value: new T.Vector3(...M.sz) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBlink,aTalk,aSmile;attribute vec4 aMisc;uniform vec3 uLo,uSz,uFace;varying vec4 vMi;varying vec3 vRest;' + KISV).replace('#include <begin_vertex>', 'vec3 transformed=position*uSz+uLo+(aBlink*uFace.x+aTalk*uFace.y+aSmile*uFace.z)*.03;vMi=aMisc;vRest=transformed;' + KISM(a));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#define KARU\nvarying vec4 vMi;varying vec3 vRest;uniform vec2 kar;uniform vec3 uTint,uMont,uBere,uBas,uStil,uGiy,uPan;uniform float uPolis;varying vec4 vKi;float sssK,kMo=0.,kAt=0.,kBe=0.,kT=0.,kH=0.;')
      .replace('#include <map_fragment>', `#include <map_fragment>
sssK=vMi.y;${a ? 'if(kar.x+uGiy.y>.5&&vKi.z>.5&&vRest.y>uBas.x+(vRest.z-uBas.y)*.34+.004)discard;' : 'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*uTint,vMi.z);' + KISF}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(vMi.x,.05);roughnessFactor=mix(roughnessFactor,uStil.y>.5?.55:.95,kMo*uStil.z);roughnessFactor=mix(roughnessFactor,.97,max(kBe,kAt));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${a ? '' : `if(kar.x+uGiy.x+uGiy.y>.5){normal=normalize(mix(normal,nonPerturbedNormal,max(kBe,kAt)));if(uStil.y>.5&&uStil.z>.5&&kMo>.5){float hh=sqrt(kH)*.012*smoothstep(.05,.02,fwidth(kT));vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float de=dot(sx,r1);normal=normalize(abs(de)*normal-sign(de)*(dFdx(hh)*r1+dFdy(hh)*r2));}}`}`)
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
// kendi kalın ceketi olanlar (Deniz, polis) montunu değil yalnız beresini değiştirir
const kisU = (k, f) => { const ad = { deniz: 1, polis: 1 }[k], bas = f.bas ||= basi(f.H); return { uBas: { value: bas }, uMont: { value: rast(MONT) }, uBere: { value: k === 'polis' ? BERE[1] : k === 'deniz' ? BERE[3] : rast(BERE) }, uStil: { value: new T.Vector3(f.H.bones[0][2] - .09 - Math.random() * .08, ad ? 0 : Math.random() < .6 ? 1 : 0, ad ? 0 : 1) }, uGiy: { value: new T.Vector3() }, uPan: { value: new T.Color() } }; };
// bere çizgisi kafanın tepesine göre: göz kemiklerinin (36, 37) üstünden geçer
const basi = H => { const e = H.bones[36], t = e[5] + .105; return new T.Vector3(t - .088, .05 + (e[6] - .13), t); };
const B0 = new T.Matrix4();
export function person(k, { tint = '#ffffff', scale = 1 } = {}) {
  const f = F.get(k), { H } = f, bones = H.bones.map(b => { const o = new T.Bone(); o.position.set(b[1], b[2], b[3]); return o; }), inv = H.bones.map(b => { const r = b.slice(7); return new T.Matrix4().set(r[0], r[1], r[2], b[4], r[3], r[4], r[5], b[5], r[6], r[7], r[8], b[6], 0, 0, 0, 1).invert(); }); H.bones.forEach((b, i) => { if (b[0] >= 0) bones[b[0]].add(bones[i]); });
  const o = new T.Group(), sk = new T.Skeleton(bones, inv), u = { uFace: { value: new T.Vector3() }, uTint: { value: new T.Color(tint) }, uPolis: { value: 0 }, ...kisU(k, f) }, ms = H.mesh.map((M, i) => { const m = new T.SkinnedMesh(f.geo[i][0], mat(f, M, u)); m.bind(sk, B0); m.frustumCulled = true; m.boundingSphere = new T.Sphere(new T.Vector3(0, .9, 0), 1.6); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthMat(f, i, M); return m; });
  o.add(bones[0], ...ms); o.scale.setScalar(scale); const L = i => new T.Vector3(H.bones[i][1], H.bones[i][2], H.bones[i][3]);
  o.userData = { name: k, tall: H.mesh[0].lo[1] + H.mesh[0].sz[1], ph: Math.random(), bones, sk, ms, fu: u, lod: 0, f, rig: { hip: H.bones[0][2], leg: L(7), L1: L(8).length(), L2: L(11).length(), ank: H.bones[11][5], clav: L(15), arm: L(3), A1: L(4).length(), A2: L(17).length(), fist: .085, chest: L(13), neck: L(14), head: L(2), off0: new T.Vector3(0, H.bones[15][2] + H.bones[3][2], H.bones[15][3] + H.bones[3][3]), ar: (L(4).length() + L(17).length()) / .547 }, setLod(l) { if (l === this.lod) return; this.lod = l; ms.forEach((m, i) => { m.geometry = f.geo[i][l]; }); }, dispose() { sk.dispose(); ms.forEach(m => m.material.dispose()); } };
  return o;
}
