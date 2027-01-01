// Araç hasarı: çöken gövde, açılıp kopan kaput, kapı, bagaj ve tamponlar, çatlayan camlar.
// Göçük köşe gölgelendiricisinde hesaplanır; hasarsız araç fazladan çizim yapmaz, parçalar ilk çarpmada bir kez kurulur.
import { kar } from './kis.js';
import { T, Geo, clamp, lerp, damp, hyp, PI } from './util.js';
import { ground } from './harita.js';

export const DVERT = `
uniform vec4 uDa,uDm;uniform vec2 uDb;varying float vD,vK;
vec3 dent(vec3 p){vD=0.;if(uDm.w<.5)return p;float l=clamp(p.x/uDm.z*.5+.5,0.,1.),f=smoothstep(uDm.x-1.15,uDm.x,p.z),r=smoothstep(uDm.y+1.05,uDm.y,p.z),a=mix(uDa.y,uDa.x,l)*f,b=mix(uDa.w,uDa.z,l)*r;
float n=sin(p.x*7.3+p.y*5.1)*.5+sin(p.x*17.+p.z*11.+p.y*13.)*.3;p.z-=a*f*(.44+.12*n);p.z+=b*r*(.4+.12*n);
float m=max(uDa.x,uDa.y)*f*(1.-smoothstep(uDm.x-.55,uDm.x,p.z));p.y+=step(.5,p.y)*(m*.13+a*n*.05-b*.03);p.x*=1.-(a+b)*.05;
float s=p.x>0.?uDb.x:uDb.y,q=exp(-p.z*p.z*2.4)*smoothstep(.3*uDm.z,.9*uDm.z,abs(p.x))*s;p.x-=sign(p.x)*q*(.13+.04*sin(p.y*14.+p.z*9.));vD=max(max(a,b),q);return p;}`;
export const DFRAG = `
uniform vec4 uDa,uDm,uB1,uSh;uniform vec2 uB2;varying float vD,vK;float cCrk,cBk;
float hs(vec2 p){p=fract(p*vec2(.1031,.1139));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.1);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
int bolum(float low,float py,vec3 o){float ax=abs(o.x);if(low>.5){if(py>.6&&ax<.76){if(o.z>uDoor.w&&o.z<uDm.x-.1)return 1;if(o.z<uL.x&&o.z>uDm.y+.1)return 2;}
if(o.z>uArch.x+uArch.w+.02&&o.y<uHl.z-.02&&py<.6)return 5;if(o.z<uArch.y-uArch.w-.02&&o.y<uTl.z-.02&&py<.6)return 6;}
if(ax>.42&&o.z>uDoor.y&&o.z<uDoor.x&&(low>.5?o.y>uMisc2.x+.115&&py<.74:py<.55))return o.x>0.?3:4;return 0;}
bool kopuk(int k){return k==1?uB1.x>.5:k==2?uB1.y>.5:k==3?uB1.z>.5:k==4?uB1.w>.5:k==5?uB2.x>.5:k==6?uB2.y>.5:false;}`;
// gövdenin başında: kopan bölümü gövdeden, geri kalanını parçadan çıkar
export const DCUT = `cCrk=cBk=0.;if(uDm.w>.5){int bk=bolum(lower,vP.y,vO);if(vK>.5){if(bk!=int(vK+.5))discard;}else if(kopuk(bk))discard;float cd=z>0.?(vO.x>0.?uDa.x:uDa.y):(vO.x>0.?uDa.z:uDa.w);cBk=step(.4,cd);}`;
export const DGLASS = `if(uDm.w>.5&&cGlass>.5){bool yan=lower<.5?vP.y<.6:(ax>.6&&abs(on.x)>.5);float ck=yan?(vO.x>0.?uSh.z:uSh.w):z>0.?uSh.x:uSh.y;
if(ck>.98)discard;if(ck>.02){vec2 q=(yan?vec2(z,y):vec2(vO.x,y+z*.35))-vec2(yan?-.1:.22,uMisc2.y+.2-(yan?0.:-.1));float rr=length(q),an=atan(q.y,q.x),w=sin(rr*23.)*.05+sin(rr*9.+an*3.)*.07;float ln=line((fract((an+w)*1.432)-.5)*rr*.7,.0012);ln=max(ln,line((fract((an-w)*2.387+.3)-.5)*rr*.42,.0008)*step(.2,rr)*.5);float rg=rr*7.+sin(an*7.)*.25+sin(an*13.)*.15;ln=max(ln,line((fract(rg*.6)-.5)*.24,.0008)*.45*step(.35,nz(q*9.)));cCrk=ln*(1.-smoothstep(ck*.9,ck*1.25,rr))+fill(rr-.05*ck)*.5;}}`;
export const DCOL = `if(uDm.w>.5){cHead*=1.-cBk*.0;cH=mix(cH,vec3(.02),cBk);cEm*=1.-cBk;if(vD>.02&&cGlass<.5){vec2 sp=abs(on.x)>.6?vO.zy:abs(on.y)>.6?vO.xz:vO.xy;float sc=nz(sp*vec2(3.1,31.)+7.)*.6+nz(sp*vec2(7.,8.)+19.)*.4;float k=smoothstep(.62,.74,sc*.72+vD*.42);diffuseColor.rgb=mix(diffuseColor.rgb*(1.-vD*.3),vec3(.16,.155,.15),k*.75*(1.-cDark));}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.86,.88),cCrk);}`;
export const DNORM = `if(vD>.015){vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));float k=min(vD*2.6,.85);normal=normalize(mix(normal,fn,k));`;

const Z4 = () => ({ value: new T.Vector4() }), Z2 = () => ({ value: new T.Vector2() });
export const dmgU = (F, B, w) => ({ uDa: Z4(), uDb: Z2(), uDm: { value: new T.Vector4(F, B, w, 0) }, uB1: Z4(), uB2: Z2(), uSh: Z4() });
// plaka, tampon, çamurluk içi gibi sabit parçaların malzemesi de aynı göçüğü izler
export function trimMat(U) {
  const m = kar(new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .25, side: T.DoubleSide }), 1); U ||= dmgU(1, -1, 1);
  m.onBeforeCompile = s => { for (const k of ['uDa', 'uDb', 'uDm', 'uB1']) s.uniforms[k] = U[k]; s.uniforms.uKap = U.uKap || { value: new T.Vector2(9, 9) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;' + DVERT).replace('#include <begin_vertex>', 'vO=position;vK=0.;vec3 transformed=dent(position);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;uniform vec4 uDm,uB1;uniform vec2 uKap;').replace('#include <color_fragment>', '#include <color_fragment>\nif(uDm.w>.5&&vO.z<uKap.x&&vO.z>uKap.y&&abs(vO.x)>uDm.z-.01&&vO.y>.55&&(vO.x>0.?uB1.z:uB1.w)>.5)discard;'); };
  m.customProgramCacheKey = () => 'arabaek'; return m;
}

/* ---------- parça geometrileri: gövde ağından bir kez ayrılır, aynı türdeki bütün araçlar paylaşır ---------- */
const GEO = {};
function panels(type, body, S, s) {
  if (GEO[type]) return GEO[type]; const P = body.attributes.position.array, U = body.attributes.part.array, X = body.index.array, F = S.st[S.st.length - 1][0], B = S.st[0][0], sill = S.st[S.st.length >> 1][1], M = .13, out = [], top = z => { for (let i = 1; i < S.st.length; i++) if (z <= S.st[i][0]) return lerp(S.st[i - 1][2], S.st[i][2], (z - S.st[i - 1][0]) / (S.st[i][0] - S.st[i - 1][0])); return S.st[S.st.length - 1][2]; };
  const T_ = [null, (l, x, y, z, v) => l && v > .5 && Math.abs(x) < .92 && z > S.hood - M, (l, x, y, z, v) => l && v > .5 && Math.abs(x) < .92 && z < S.trunk + M, (l, x, y, z, v) => x > .3 && z > S.door[1] - M && z < S.door[0] + M && (l ? v < .82 : v < .68), (l, x, y, z, v) => x < -.3 && z > S.door[1] - M && z < S.door[0] + M && (l ? v < .82 : v < .68), (l, x, y, z, v) => l && z > s.wz[0] + s.wr - .05 && y < S.hl[2] + .12 && v < .7, (l, x, y, z, v) => l && z < s.wz[1] - s.wr + .05 && y < S.tl[2] + .12 && v < .7];
  for (let k = 1; k < 7; k++) {
    if ((k === 1 && S.hood > F) || (k === 2 && S.trunk < B) || ((k === 3 || k === 4) && S.door[0] > F)) { out[k] = null; continue; } const map = new Map(), p = [], u = [], ix = [], ok = i => T_[k](U[i * 2] < .5, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], U[i * 2 + 1]), add = i => { let j = map.get(i); if (j == null) { map.set(i, j = p.length / 3); p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); u.push(-k - (U[i * 2] > .5 ? 10 : 0), U[i * 2 + 1]); } return j; };
    for (let i = 0; i < X.length; i += 3) if (ok(X[i]) || ok(X[i + 1]) || ok(X[i + 2])) ix.push(add(X[i]), add(X[i + 1]), add(X[i + 2])); if (!ix.length) { out[k] = null; continue; }
    const N = body.attributes.normal.array, n = new Float32Array(p.length); for (const [i, j] of map) for (let q = 0; q < 3; q++) n[j * 3 + q] = N[i * 3 + q]; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 3)); g.setAttribute('part', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    const w = s.w, piv = k === 1 ? [0, top(S.hood), S.hood] : k === 2 ? [0, top(S.trunk), S.trunk] : k < 5 ? [k === 3 ? w : -w, .7, S.door[0]] : [w * .8, k === 5 ? .5 : .55, k === 5 ? F - .2 : B + .2], c = k === 1 ? [0, top((S.hood + F) / 2), (S.hood + F) / 2] : k === 2 ? [0, top((S.trunk + B) / 2), (S.trunk + B) / 2] : k < 5 ? [k === 3 ? w - .06 : .06 - w, .7, (S.door[0] + S.door[1]) / 2] : [0, k === 5 ? (sill + S.hl[2]) / 2 : (sill + S.tl[2]) / 2, k === 5 ? F - .2 : B + .2]; out[k] = { g, piv, c };
  }
  // kaput altı ve tampon arkası: motor, akü, radyatör, demirler
  const E = new Geo(), W = s.w * .8, hz = Math.min(S.hood, F - .3), fl = top(F - .5) - .4; if (S.hood < F) { E.cbox(0, fl, (hz + F) / 2 - .05, W * 1.75, .06, F - hz - .2, '#17181a'); E.cbox(0, fl + .13, hz + (F - hz) * .42, .62, .22, .5, '#55585b'); E.cbox(0, fl + .26, hz + (F - hz) * .42, .4, .06, .4, '#8a2a20'); E.cbox(-W * .68, fl + .13, hz + .32, .26, .2, .2, '#0d0e10'); E.cbox(W * .66, fl + .12, hz + .36, .2, .18, .3, '#a9adb0'); E.cbox(0, fl + .06, F - .3, W * 1.3, .34, .07, '#222528'); }
  E.cbox(0, .44, F - .16, W * 1.7, .16, .1, '#4a4e52'); E.cbox(0, .3, F - .32, W * 1.5, .22, .2, '#141517'); const R = new Geo(); R.cbox(0, .48, B + .16, W * 1.7, .16, .1, '#4a4e52'); R.cbox(0, .36, B + .32, W * 1.5, .22, .2, '#141517'); if (S.trunk > B) R.cbox(0, top(B + .4) - .36, (S.trunk + B) / 2, W * 1.7, .05, S.trunk - B, '#1b1c1e');
  out.front = E.build(); out.rear = R.build(); return GEO[type] = out;
}

/* ---------- çarpma ---------- */
let hook = {}; export const setHooks = h => { hook = h; };
const loose = [], rnd = (a, b) => a + Math.random() * (b - a), q0 = new T.Quaternion(), q1 = new T.Quaternion(), e0 = new T.Euler(), v0 = new T.Vector3();
function start(c) {
  const u = c.o.userData, U = u.paint.material.userData.U, S = u.shape, G = panels(c.type, u.paint.geometry, S, c.s); U.uKap = { value: new T.Vector2(S.door[0], S.door[1]) }; U.uDm.value.w = 1; const tm = trimMat(U); u.trim.material = tm;
  return c.dmg = { f: [0, 0, 0, 0], s: [0, 0], p: [], G, U, tm, ext: [], pv: 0 };
}
function open(c, k) {
  const D = c.dmg, g = D.G[k]; if (!g || D.p[k]) return D.p[k]; const u = c.o.userData, o = new T.Group(), m = new T.Mesh(g.g, u.paint.material); m.receiveShadow = true; const pv = [...g.piv]; let sd = 1; if (k > 4) { const a = k === 5 ? 0 : 2; sd = D.f[a] > D.f[a + 1] ? -1 : 1; pv[0] *= sd; }
  o.position.set(...pv); m.position.set(-pv[0], -pv[1], -pv[2]); o.add(m); u.body.add(o); flag(D.U, k, 1); if (k === 1 || k === 5) under(c, 'front'); if (k === 2 || k === 6) under(c, 'rear'); if ((k === 3 || k === 4) && u.decal) u.decal[k - 3].visible = false;
  return D.p[k] = { o, m, k, sd, a: 0, v: 1.5, r: k === 1 ? rnd(.3, .5) : k === 2 ? rnd(.35, .7) : k < 5 ? rnd(.3, .6) : rnd(.06, .1), off: false };
}
function under(c, n) { const D = c.dmg; if (D[n]) return; const m = D[n] = new T.Mesh(D.G[n], D.tm); m.receiveShadow = true; c.o.userData.body.add(m); D.ext.push(m); }
const flag = (U, k, v) => { if (k < 5) U.uB1.value.setComponent(k - 1, v); else U.uB2.value.setComponent(k - 5, v); };
function tear(c, k, up = 1) {
  const p = open(c, k); if (!p || p.off) return; p.off = true; const o = p.o, C = c.dmg.G[k].c, scene = c.o.parent; if (!scene) return; c.o.updateMatrixWorld(true); v0.set(...C).applyMatrix4(p.m.matrixWorld); o.getWorldQuaternion(q0); o.removeFromParent(); o.position.copy(v0); o.quaternion.copy(q0); p.m.position.set(-C[0], -C[1], -C[2]); scene.add(o);
  const s = Math.sin(c.h), n = Math.cos(c.h), sx = k === 3 ? 1 : k === 4 ? -1 : 0; loose.push(Object.assign(p, { c, vx: c.vx * .75 + n * sx * 2.5 + rnd(-1, 1), vz: c.vz * .75 - s * sx * 2.5 + rnd(-1, 1), vy: (k > 4 ? 1.5 : 4) * up, wx: rnd(-4, 4) - (k === 1 ? 3 : 0), wy: rnd(-3, 3), wz: rnd(-3, 3), t: 0, rest: false })); if (loose.length > 10) drop(0); hook.sfx?.('hit', c, .35);
}
function drop(i) { const p = loose[i]; p.o.removeFromParent(); loose.splice(i, 1); }
// v: çarpma hızı (m/sn), px/pz: dünya konumu
export function smash(c, v, px, pz) {
  const k0 = clamp((v - 3.2) / 17, 0, .7); if (k0 <= 0 || c.dead || c.s.iki) return; const D = c.dmg || start(c), U = D.U, s = Math.sin(c.h), n = Math.cos(c.h), dx = px - c.x, dz = pz - c.z, lx = dx * n - dz * s, lz = dx * s + dz * n, L = c.s.L, w = c.s.w, end = Math.abs(lz) > L - w * .62;
  const kd = c.s.mass > 3 ? k0 * .5 : k0; if (end) { const a = lz > 0 ? 0 : 2, q = clamp(lx / w, -1, 1); D.f[a] = Math.min(1, D.f[a] + kd * (.75 + q * .5)); D.f[a + 1] = Math.min(1, D.f[a + 1] + kd * (.75 - q * .5)); const m = Math.max(D.f[a], D.f[a + 1]), b = a ? 6 : 5, h = a ? 2 : 1; if (m > .2) open(c, b); if (m > .52) tear(c, b); if (m > .3) open(c, h); if (m > .8) tear(c, h); if (m > .28) glass(c, a ? 1 : 0, a && m > .7 ? 1 : Math.min(.95, m * 1.1), px, pz); }
  else { const a = lx > 0 ? 0 : 1, k = a + 3; D.s[a] = Math.min(1, D.s[a] + kd * 1.1); if (lz > L * .35) D.f[a] = Math.min(1, D.f[a] + kd * .5); else if (lz < -L * .35) D.f[2 + a] = Math.min(1, D.f[2 + a] + kd * .5); if (D.s[a] > .3) open(c, k); if (D.s[a] > .85) tear(c, k); if (D.s[a] > .34) glass(c, 2 + a, 1, px, pz); if (D.s[a] > .12 && c.o.userData.decal) c.o.userData.decal[a].visible = false; }
  U.uDa.value.fromArray(D.f); U.uDb.value.fromArray(D.s);
}
function glass(c, i, v, px, pz) { const U = c.dmg.U, o = U.uSh.value.getComponent(i); if (v <= o) return; U.uSh.value.setComponent(i, v); if (v === 1 && hook.puff) for (let k = 0; k < 9; k++) hook.puff(px, c.y + 1.05, pz, { s: 2.2, up: 1.6, l: .6, r: .07, gr: 0, c: [.75, .9, .92], a: .9, g: 11 }); }
// kurşun ve patlama: cam önce çatlar, sonra dökülür. i: models.js camNo; true: cam zaten yok
export function kir(c, i, v, px = c.x, pz = c.z) { if (c.dead || c.s.iki || i < 0) return false; const U = (c.dmg || start(c)).U, o = U.uSh.value.getComponent(i); if (o >= 1) return true; const n = o + v; glass(c, i, n > .95 ? 1 : Math.max(.45, n), px, pz); hook.sfx?.('cam', c, n > .95 ? 1 : .4); return false; }
export function wreck(c) { if (c.s.iki) return; const D = c.dmg || start(c); D.f = D.f.map(v => Math.max(v, .55)); D.s = D.s.map(v => Math.max(v, .3)); D.U.uDa.value.fromArray(D.f); D.U.uDb.value.fromArray(D.s); D.U.uSh.value.set(1, 1, 1, 1); if (c.o.userData.decal) for (const d of c.o.userData.decal) d.visible = false; tear(c, 1, 2.4); tear(c, Math.random() < .5 ? 3 : 4, 1.4); open(c, 2); open(c, 5); }
export function fix(c) { const D = c.dmg; if (!D) return; for (const p of D.p) if (p) { const i = loose.indexOf(p); if (i >= 0) drop(i); else p.o.removeFromParent(); } for (const m of D.ext) m.removeFromParent(); const U = D.U, u = c.o.userData; for (const k of ['uDa', 'uB1', 'uSh']) U[k].value.set(0, 0, 0, 0); U.uDb.value.set(0, 0); U.uB2.value.set(0, 0); U.uDm.value.w = 0; u.trim.material = u.trim0; D.tm.dispose(); if (u.decal) for (const d of u.decal) d.visible = true; c.dmg = null; }
// menteşeler: yalnız hasarlı ve yakındaki araçta çalışır
export function hinge(c, dt, near) {
  const D = c.dmg; if (D.near !== near) { D.near = near; for (const p of D.p) if (p && !p.off) p.o.visible = near; for (const m of D.ext) m.visible = near; } if (!near || dt <= 0) return; const acc = clamp((c.vf - D.pv) / dt, -30, 30), yaw = c.vf * Math.tan(c.sa || 0) / c.s.wb * c.vf; D.pv = c.vf;
  for (const p of D.p) { if (!p || p.off) continue; const k = p.k; let F = (p.r - p.a) * 38 - p.v * 5; if (k === 1) F += clamp(c.vf / 30) * 26 - acc * .5 + Math.sin(c.t * 23) * clamp(Math.abs(c.vf) / 14) * 5; else if (k === 2) F += acc * .6 + Math.sin(c.t * 19) * clamp(Math.abs(c.vf) / 14) * 4; else if (k < 5) F += -acc * .9 - clamp(c.vf, 0, 25) * .45 + (k === 3 ? 1 : -1) * yaw * .8; else F += Math.sin(c.t * 31) * clamp(Math.abs(c.vf) / 10) * 2.5; p.v += F * dt; p.a += p.v * dt; const hi = k === 1 ? 1.1 : k === 2 ? 1.2 : k < 5 ? 1.15 : .13, lo = k > 4 ? .03 : .05; if (p.a > hi) { p.a = hi; p.v *= -.3; } if (p.a < lo) { p.a = lo; p.v *= -.35; } if (k === 1) p.o.rotation.x = -p.a; else if (k === 2) p.o.rotation.x = p.a; else if (k < 5) p.o.rotation.y = k === 3 ? -p.a : p.a; else p.o.rotation.z = p.sd * p.a; }
}
// yere düşen parçalar
export function stepLoose(dt, P) {
  for (let i = loose.length - 1; i >= 0; i--) { const p = loose[i], o = p.o; p.t += dt; if (p.t > 30 || hyp(o.position.x - P.x, o.position.z - P.z) > 90) { drop(i); continue; } if (p.rest) continue; p.vy -= 13 * dt; o.position.x += p.vx * dt; o.position.y += p.vy * dt; o.position.z += p.vz * dt; const g = ground(o.position.x, o.position.z, o.position.y) + (p.k > 4 ? .16 : .06);
    if (o.position.y < g) { o.position.y = g; p.vy = p.vy < -2 ? -p.vy * .28 : 0; const f = Math.exp(-5 * dt); p.vx *= f; p.vz *= f; p.wx *= .7; p.wz *= .7; p.wy *= f; q1.setFromEuler(e0.set(0, Math.atan2(2 * (o.quaternion.w * o.quaternion.y + o.quaternion.x * o.quaternion.z), 1 - 2 * (o.quaternion.y ** 2 + o.quaternion.x ** 2)), p.k === 3 ? PI / 2 : p.k === 4 ? -PI / 2 : 0, 'YXZ')); o.quaternion.slerp(q1, 1 - Math.exp(-9 * dt)); if (p.t > 1.5 && hyp(p.vx, p.vz) < .15) p.rest = true; }
    o.quaternion.premultiply(q0.setFromEuler(e0.set(p.wx * dt, p.wy * dt, p.wz * dt, 'XYZ'))).normalize(); }
}
export function gone(c) { for (let i = loose.length - 1; i >= 0; i--) if (loose[i].c === c) drop(i); c.dmg?.tm.dispose(); }
export const looseCount = () => loose.length;
