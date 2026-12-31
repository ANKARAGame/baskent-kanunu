// Silahlar: modeller, isabet hesabı, yerdeki silahlar ve mermi izleri
import { kar } from './kis.js';
import { T, clamp, hyp, PI, pick, angDiff, Geo, mat4 } from './util.js';
import { world, hit, ground, blocked } from './world.js';
import { G, puff, sparks, crime, scare, SITS, rouse, shove } from './sim.js';
const rnd = (a, b) => a + Math.random() * (b - a);
export const GUNS = {
  tabanca: { n: 'Tabanca', mag: 12, dmg: 34, rate: .2, spread: .01, range: 90, rel: 1.3, at: [-.035, .5, .47], sup: [.045, -.035, .015], snd: 1, kick: .012, tip: [0, .055, .17], fee: 60, lot: 24 },
  pompali: { n: 'Pompalı', mag: 6, dmg: 15, pel: 8, rate: .85, spread: .05, range: 40, rel: 2, long: 1, at: [-.12, .4, .24], sup: [.01, .015, .34], snd: 1.9, kick: .05, tip: [0, .07, .66], cost: 900, fee: 80, lot: 12 },
  makineli: { n: 'Hafif makineli', mag: 30, dmg: 19, rate: .085, auto: 1, spread: .02, range: 75, rel: 1.7, long: 1, at: [-.11, .41, .27], sup: [.01, -.02, .23], snd: .8, kick: .009, tip: [0, .06, .4], cost: 1400, fee: 90, lot: 60 },
  tufek: { n: 'Tüfek', mag: 30, dmg: 32, rate: .115, auto: 1, spread: .012, range: 140, rel: 1.9, long: 1, at: [-.12, .4, .23], sup: [.01, .02, .33], snd: 1.3, kick: .013, tip: [0, .07, .64], cost: 3200, fee: 120, lot: 60 },
};
export const ORDER = [null, 'tabanca', 'pompali', 'makineli', 'tufek'];
const geo = {}; let mat;
function build(k) { // namlu +z, kabza başlangıç noktasında; pahlı profiller, çelik/polimer/ahşap ayrı parlar
  const g = new Geo(), rm = [], add = (q, m, c, r, t) => { if (q.index) q = q.toNonIndexed(); g.add(q, m, c); while (rm.length < g.p.length / 3) rm.push([r, t]); };
  const MT = { S: ['#54585e', .36, .9], M: ['#5b6066', .28, .95], P: ['#2a2b2e', .62, .05], R: ['#141516', .85, 0], W: ['#6b3a1c', .42, 0], B: ['#b8873a', .25, 1], K: ['#060607', .9, .1], L: ['#a9adb0', .22, 1] };
  // [z,y] noktalarından pahlı levha
  const E = (pts, w, t, x = 0, bv = .003) => { const sh = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))), d = Math.max(.0006, w - bv * 2), q = new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 2, curveSegments: 6 }); q.translate(0, 0, -d / 2); q.rotateY(-PI / 2); add(q, mat4(x, 0, 0), ...MT[t]); };
  const C = (y, z, r, l, t, r2 = r, x = 0, n = 20) => add(new T.CylinderGeometry(r, r2, l, n), mat4(x, y, z, PI / 2), ...MT[t]), X = (x, y, z, r, l, t, n = 12) => add(new T.CylinderGeometry(r, r, l, n), mat4(x, y, z, 0, 0, PI / 2), ...MT[t]), Q = (x, y, z, w, h, d, t, rx = 0) => add(new T.BoxGeometry(w, h, d), mat4(x, y, z, rx), ...MT[t]);
  const guard = (z, y, r, t = 'S') => add(new T.TorusGeometry(r, .0035, 8, 24, PI * 1.15), mat4(0, y, z, 0, PI / 2, 0).multiply(new T.Matrix4().makeRotationZ(PI * .93)), ...MT[t]), trig = (z, y) => E([[z, y], [z + .008, y], [z + .012, y - .012], [z + .018, y - .023], [z + .012, y - .024], [z + .004, y - .012]], .007, 'S', 0, .001);
  if (k === 'tabanca') {
    E([[-.052, .078], [.138, .078], [.142, .072], [.142, .046], [.134, .038], [-.052, .038], [-.056, .044], [-.056, .072]], .028, 'S', 0, .004);
    E([[-.05, .037], [.128, .037], [.126, .022], [.07, .02], [.066, .012], [.02, .012], [.004, .0], [-.008, -.07], [-.012, -.083], [-.05, -.083], [-.052, -.074], [-.034, -.012], [-.046, .018]], .026, 'P', 0, .004);
    for (const s of [-1, 1]) { E([[-.036, .008], [.0, .002], [-.012, -.066], [-.046, -.066], [-.028, -.014]], .003, 'R', s * .0135, .001); for (let i = 0; i < 7; i++) Q(s * .0142, .058, -.046 + i * .0055, .0012, .03, .0024, 'K'); for (let i = 0; i < 4; i++) Q(s * .0142, .058, .108 + i * .0055, .0012, .028, .0024, 'K'); Q(s * .0138, .03, .02, .003, .006, .026, 'S'); }
    Q(.0136, .064, .04, .0022, .016, .036, 'L'); C(.06, .143, .0085, .01, 'M'); C(.06, .1486, .0058, .002, 'K'); C(.034, .12, .005, .02, 'S'); guard(.045, .012, .024, 'P'); trig(.034, .012); Q(0, .081, .13, .004, .008, .007, 'S'); Q(-.007, .081, -.045, .006, .008, .008, 'S'); Q(.007, .081, -.045, .006, .008, .008, 'S'); Q(0, .0852, .1265, .0026, .0026, .001, 'L'); E([[-.05, .052], [-.057, .066], [-.066, .07], [-.064, .058], [-.056, .045]], .008, 'S', 0, .001); E([[-.054, -.081], [-.008, -.081], [-.008, -.09], [-.054, -.09]], .027, 'P', 0, .002);
  }
  if (k === 'pompali') {
    E([[-.3, .062], [-.3, -.052], [-.292, -.058], [-.12, -.022], [-.07, -.03], [-.045, -.052], [-.02, -.046], [-.004, .008], [-.02, .034], [-.06, .044], [-.12, .04]], .036, 'W', 0, .012); E([[-.318, .064], [-.318, -.054], [-.301, -.055], [-.301, .064]], .036, 'R', 0, .004);
    E([[-.05, .084], [.15, .088], [.16, .08], [.16, .022], [.14, .014], [-.02, .012], [-.055, .026]], .038, 'S', 0, .005); Q(.0186, .066, .075, .002, .024, .07, 'K'); Q(.0192, .066, .068, .002, .018, .05, 'L');
    C(.07, .4, .0125, .5, 'S'); C(.07, .651, .0098, .002, 'K'); C(.07, .645, .0142, .012, 'S'); C(.04, .37, .0118, .42, 'S'); C(.04, .585, .0135, .022, 'M'); Q(0, .086, .38, .006, .004, .46, 'S'); for (let i = 0; i < 9; i++) Q(0, .0832, .18 + i * .052, .004, .006, .008, 'S'); Q(0, .056, .59, .01, .03, .014, 'S'); add(new T.SphereGeometry(.004, 10, 8), mat4(0, .092, .605), ...MT.B);
    C(.038, .33, .023, .17, 'W', .023, 0, 24); for (let i = 0; i < 9; i++) C(.038, .265 + i * .0165, .0246, .0075, 'W', .0246, 0, 24); guard(.03, .014, .026); trig(.02, .014); X(0, .05, .0, .0035, .04, 'M'); X(0, .05, .11, .0035, .04, 'M');
  }
  if (k === 'makineli') {
    E([[-.07, .088], [.19, .088], [.196, .08], [.196, .036], [.12, .028], [-.07, .026], [-.076, .034], [-.076, .08]], .04, 'S', 0, .005); E([[-.04, .028], [.1, .028], [.1, .014], [.022, .006], [.006, -.004], [-.006, -.082], [-.044, -.082], [-.028, -.01], [-.044, .014]], .03, 'P', 0, .005);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) Q(s * .0152, -.02 - i * .012, -.022 - i * .0016, .0014, .004, .024, 'K'); E([[.078, .02], [.112, .02], [.122, -.06], [.136, -.142], [.102, -.146], [.088, -.06]], .022, 'S', 0, .003); for (const s of [-1, 1]) for (const y of [0, 1]) E([[.09 + y * .013, .0], [.0935 + y * .013, .0], [.115 + y * .01, -.13], [.1115 + y * .01, -.13]], .001, 'K', s * .0112, .0002);
    E([[.194, .084], [.3, .078], [.3, .034], [.194, .032]], .038, 'P', 0, .007); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) Q(s * .0192, .058, .212 + i * .022, .0014, .022, .009, 'K'); C(.06, .34, .0095, .1, 'S'); C(.06, .388, .014, .034, 'S'); C(.06, .4056, .006, .002, 'K');
    Q(0, .0925, .06, .02, .007, .22, 'S'); for (let i = 0; i < 16; i++) Q(0, .098, -.04 + i * .0135, .02, .005, .006, 'S'); E([[.02, .1], [.066, .1], [.066, .118], [.058, .136], [.03, .136], [.02, .118]], .026, 'P', 0, .003); C(.12, .019, .011, .002, 'M'); C(.12, .067, .011, .002, 'M'); Q(0, .112, .168, .006, .024, .01, 'S'); Q(.0205, .066, .05, .002, .018, .05, 'K'); X(-.026, .07, .12, .005, .022, 'S');
    for (const s of [-1, 1]) C(.064, -.16, .0045, .19, 'S', .0045, s * .013, 10); E([[-.262, .082], [-.246, .082], [-.246, -.02], [-.262, -.026]], .034, 'R', 0, .004); guard(.045, .01, .025, 'P'); trig(.034, .012);
  }
  if (k === 'tufek') {
    E([[-.06, .1], [.16, .1], [.166, .094], [.166, .05], [.12, .04], [-.066, .04], [-.066, .09]], .036, 'S', 0, .005); E([[-.066, .042], [.15, .042], [.15, .014], [.078, .008], [.022, .012], [.004, .004], [-.012, -.084], [-.048, -.084], [-.03, -.008], [-.066, .02]], .03, 'S', 0, .004); E([[-.032, .006], [.004, .004], [-.012, -.084], [-.05, -.084]], .034, 'P', 0, .005); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) Q(s * .0172, -.014 - i * .011, -.02 - i * .0018, .0014, .0035, .024, 'K');
    E([[.084, .02], [.142, .02], [.146, -.04], [.162, -.118], [.108, -.13], [.09, -.05]], .023, 'P', 0, .003); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) E([[.096 + i * .014, .004], [.1 + i * .014, .004], [.106 + i * .015, -.05], [.12 + i * .013, -.112], [.116 + i * .013, -.112], [.102 + i * .015, -.05]], .001, 'K', s * .0118, .0002);
    E([[.166, .096], [.4, .092], [.4, .046], [.166, .044]], .042, 'P', 0, .009); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) Q(s * .0212, .07, .19 + i * .03, .0014, .014, .018, 'K'); for (let i = 0; i < 26; i++) Q(0, .1035, -.052 + i * .0172, .02, .0065, .0085, 'S'); Q(0, .1, .17, .018, .005, .45, 'S');
    C(.07, .5, .0088, .2, 'S'); C(.07, .43, .013, .012, 'S'); C(.07, .625, .0125, .06, 'S'); for (let i = 0; i < 3; i++) Q(0, .07, .61 + i * .014, .0256, .008, .006, 'K'); C(.07, .6558, .0068, .002, 'K'); E([[.42, .078], [.44, .078], [.434, .128], [.426, .128]], .008, 'S', 0, .001); X(0, .07, .43, .012, .02, 'S');
    C(.068, -.12, .0155, .13, 'S'); E([[-.31, .092], [-.17, .088], [-.13, .086], [-.13, .05], [-.2, .044], [-.27, -.012], [-.31, -.022]], .032, 'P', 0, .007); E([[-.324, .094], [-.311, .094], [-.311, -.024], [-.324, -.024]], .034, 'R', 0, .004);
    Q(0, .112, .03, .022, .014, .06, 'S'); C(.139, .035, .0185, .11, 'S', .0185, 0, 28); C(.139, .1, .0225, .04, 'S', .0185, 0, 28); C(.139, -.026, .0205, .03, 'S', .0205, 0, 28); C(.139, .1206, .0195, .001, 'K', .0195, 0, 24); C(.139, -.0415, .0165, .001, 'K', .0165, 0, 24); add(new T.CylinderGeometry(.0085, .0085, .016, 16), mat4(0, .162, .035), ...MT.S); X(.022, .139, .035, .0085, .014, 'S', 16);
    Q(.0185, .076, .055, .002, .02, .055, 'K'); Q(.0192, .076, .05, .001, .014, .04, 'M'); X(0, .03, .02, .004, .034, 'M'); X(0, .03, -.045, .004, .034, 'M'); guard(.046, .012, .025); trig(.034, .014);
  }
  if (k !== 'tabanca') for (let i = 2; i < g.p.length; i += 3) if (g.p[i] < -.07) g.p[i] = -.07 + (g.p[i] + .07) * .7; const o = g.build(); o.setAttribute('aRM', new T.Float32BufferAttribute(rm.flat(), 2)); return o;
}
export function gunMesh(k) {
  if (!mat) { mat = kar(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.25 }), 1); mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRM;varying vec2 vRM;varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM=aRM;vL=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;varying vec3 vL;float gh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}').replace('#include <roughnessmap_fragment>', 'float gn=gh(floor(vL*900.)),gw=sin(vL.z*160.+sin(vL.z*37.+vL.y*90.)*2.2+vL.y*420.);float roughnessFactor=clamp(vRM.x+(gn-.5)*.12,.05,1.);float isW=step(vRM.y,.01)*step(vRM.x,.5);diffuseColor.rgb*=1.+isW*gw*.2+(gn-.5)*.1;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;'); }; }
  const m = new T.Mesh(geo[k] ||= build(k), mat); m.castShadow = m.receiveShadow = true; return m;
}

/* ================= izler ================= */
let holes, hi = 0, lines = [], li = 0; const HN = 80, _m = new T.Matrix4(), _q = new T.Quaternion(), _v = new T.Vector3(), _z = new T.Vector3(0, 0, 1), ONE = new T.Vector3(1, 1, 1);
export const drops = []; const FIX = [];
export function initGuns(scene) {
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), r = x.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, 'rgba(8,8,8,1)'); r.addColorStop(.3, 'rgba(16,15,14,.95)'); r.addColorStop(.45, 'rgba(150,145,138,.55)'); r.addColorStop(1, 'rgba(150,145,138,0)'); x.fillStyle = r; x.fillRect(0, 0, 32, 32);
  holes = new T.InstancedMesh(new T.PlaneGeometry(.16, .16), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), HN); holes.frustumCulled = false; holes.count = 0; scene.add(holes);
  for (let i = 0; i < 10; i++) { const l = new T.Mesh(new T.BoxGeometry(.018, .018, 1), new T.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: .75, depthWrite: false })); l.visible = false; l.frustumCulled = false; scene.add(l); lines.push(l); }
  const s = world.spots; for (const [k, X, Z] of [['makineli', 398, 772], ['pompali', s.depo.x + s.depo.ox * 5 - s.depo.hx * 13, s.depo.z + s.depo.oz * 5 - s.depo.hz * 13]]) FIX.push({ k, x: X, z: Z, t: 0, d: null });
}
function hole(p, n) { _q.setFromUnitVectors(_z, _v.set(n[0], n[1], n[2])); _m.compose(new T.Vector3(p.x + n[0] * .012, p.y + n[1] * .02, p.z + n[2] * .012), _q, ONE); holes.setMatrixAt(hi, _m); hi = (hi + 1) % HN; holes.count = Math.min(HN, Math.max(holes.count, hi || HN)); holes.instanceMatrix.needsUpdate = true; }
export function tracer(a, b) { const l = lines[li = (li + 1) % lines.length], d = a.distanceTo(b); if (d < 1.5) return; const u = Math.random() * .3, e = Math.min(1, u + .55); l.position.copy(a).lerp(b, (u + e) / 2); l.lookAt(b); l.scale.z = d * (e - u); l.visible = true; l.userData.t = .045; }

/* ================= ışın ================= */
export function ray(o, d, range, t0 = 0) {
  let best = { t: range }; const a = d.x * d.x + d.z * d.z, ra = Math.sqrt(a) || 1e-4;
  for (const p of [...G.peds, ...G.cops]) { const dx = p.x - o.x, dz = p.z - o.z, k = (dx * d.x + dz * d.z) / (a || 1e-4); if (k < 0 || k > best.t + .5) continue; const w = Math.abs(dx * d.z - dz * d.x) / ra, low = p.down > 0; if (w > (low ? .7 : .34)) continue; const t = Math.max(0, k - Math.sqrt(Math.max(0, .09 - w * w)) / ra), y = o.y + d.y * t - p.y; if (t < t0 || t > best.t || y < 0 || y > (low ? .5 : p.cower > 0 ? 1.25 : 1.84)) continue; best = { t, ped: p, head: !low && y > (p.cower > 0 ? .95 : 1.52) && w < .2 }; }
  for (const q of SITS) { const [x, z] = q.s, dx = x - o.x, dz = z - o.z, k = (dx * d.x + dz * d.z) / (a || 1e-4); if (k < t0 || k > best.t || Math.abs(dx * d.z - dz * d.x) / ra > .34) continue; const y = o.y + d.y * k - ground(x, z); if (y > 0 && y < 1.35) best = { t: k, ped: q, head: y > 1.08 }; }
  for (const c of G.cars) { if (c === G.player.car) continue; const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) + Math.abs(dz) > best.t * 1.5 + 8) continue; const s = Math.sin(c.h), k = Math.cos(c.h), O = [dx * k - dz * s, o.y - c.y, dx * s + dz * k], D = [d.x * k - d.z * s, d.y, d.x * s + d.z * k], H = [[-c.s.w, c.s.w], [.2, c.type === 'van' ? 2 : 1.4], [-c.s.L, c.s.L]]; let n = 0, f = best.t; for (let i = 0; i < 3; i++) { if (Math.abs(D[i]) < 1e-6) { if (O[i] < H[i][0] || O[i] > H[i][1]) { n = 1e9; } continue; } let p = (H[i][0] - O[i]) / D[i], q = (H[i][1] - O[i]) / D[i]; if (p > q) [p, q] = [q, p]; n = Math.max(n, p); f = Math.min(f, q); } if (n < f && n >= t0) best = { t: n, car: c }; }
  const solid = t => { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, g = Math.max(ground(x, z, y), -1.5); if (y < g) return [0, 1, 0]; const h = hit(x, z, .02, Math.max(y, 0)); return h ? [h.nx, 0, h.nz] : null; };
  for (let t = t0 + .3; t < best.t; t += .5) { let n = solid(t); if (n) { let a = t - .5, b = t; for (let i = 0; i < 7; i++) { const m = (a + b) / 2, r = solid(m); if (r) { b = m; n = r; } else a = m; } best = { t: Math.max(t0, a), wall: n }; break; } }
  return best;
}
/* ================= ateş ================= */
const at = (o, d, t) => new T.Vector3(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
function assist(P) { // dokunmatikte en yakın hedefe kilitlen
  let b = null, bs = .3; for (const p of [...G.cops, ...G.peds, ...G.cars]) { if (p === P.car || p.stay || (p.s ? p.driver !== 'cop' : p.hp <= 0 || p.down > 0)) continue; const dx = p.x - P.x, dz = p.z - P.z, d = hyp(dx, dz); if (d > 45 || d < .5) continue; const a = Math.abs(angDiff(Math.atan2(dx, dz) - G.yaw)) + (G.cops.includes(p) || p.s || p.hay && !p.pes ? 0 : .12); if (a < bs && !blocked(P.x, P.z, p.x, p.z)) { bs = a; b = p; } } return b;
}
export function shoot(P, g, aimed) {
  const cam = G.cam, C = cam.position.clone(), D = cam.getWorldDirection(new T.Vector3()), chest = new T.Vector3(P.x, P.y + (P.jy || 0) + (P.car ? 1.15 : 1.42), P.z); let far; const tg = G.assist && assist(P);
  if (tg) far = new T.Vector3(tg.x, tg.y + (tg.s ? .8 : 1.15), tg.z); else { const r = ray(C, D, g.range + 12, Math.max(0, chest.clone().sub(C).dot(D)) + .4); far = at(C, D, r.t); }
  const base = far.sub(chest).normalize(), h = Math.atan2(base.x, base.z), muz = chest.clone().addScaledVector(base, P.car ? 1.2 : g.long ? .8 : .62); muz.x -= Math.cos(h) * .06; muz.z += Math.sin(h) * .06; muz.y += .05;
  const sp = g.spread * (aimed ? 1 : 1.9) * (1 + Math.min(1, P.v / 5) * (g.pel ? .3 : 1.2)) + (P.car ? .015 : 0); let any = 0; G.sfx('shot', P, g.snd); puff(muz.x, muz.y, muz.z, { l: .06, r: .55 + g.snd * .25, gr: 0, c: [1, .84, .42], a: 1, s: 0, up: 0 }); puff(muz.x, muz.y, muz.z, { l: .5, r: .2, gr: .9, c: [.75, .75, .75], a: .16, s: .3, up: .4 }); if (!P.car) puff(muz.x - base.x * .4, muz.y, muz.z - base.z * .4, { l: .5, r: .05, gr: 0, c: [.85, .65, .25], a: 1, s: 1.6, up: 2.4, g: 11 });
  for (let i = 0; i < (g.pel || 1); i++) { const d = base.clone(); d.x += rnd(-sp, sp); d.y += rnd(-sp, sp); d.z += rnd(-sp, sp); d.normalize(); const r = ray(chest, d, g.range, .2), e = at(chest, d, r.t); if (i % 3 === 0) tracer(muz, e); if (impact(r, e, d, g)) any = Math.max(any, r.head ? 2 : 1); }
  if (any) G.emit('mark', any); G.gunT = 14; G.shotT = .5; if (G.time - (P.lastCr || -9) > 1.2) { P.lastCr = G.time; if (G.peds.some(p => !p.stay && hyp(p.x - P.x, p.z - P.z) < 45)) crime(7); } scare(P.x, P.z, 42, true); return muz;
}
function impact(r, e, d, g) {
  if (r.ped) { const p = r.ped.s ? rouse(r.ped) : r.ped; if (!p) return 0; if (p.stay) { if (!(p.stag > 0)) shove(p, d.x, d.z); return 1; } puff(e.x, e.y, e.z, { l: .3, r: .14, gr: .5, c: [.42, .05, .05], a: .7, s: .6, up: .5 }); wound(p, g.dmg * (r.head ? 3.2 : 1), d); return 1; }
  if (r.car) { const c = r.car; sparks(e.x, e.y, e.z, 3); G.sfx('tink', c); if (c.driver === 'cop' || (c.type === 'police' && c.driver)) crime(3, true); else if (c.driver === 'npc') { c.panic = 9; c.wait = 0; } c.byPlayer = true; c.damage(g.dmg * (c.keep ? .22 : .3), G.player); return 1; }
  if (r.wall) { hole(e, r.wall); puff(e.x + r.wall[0] * .1, e.y + .05, e.z + r.wall[2] * .1, { l: .5, r: .18, gr: 1.1, c: [.68, .64, .58], a: .5, s: .5, up: .7 }); } return 0;
}
export function wound(p, dmg, d) { const was = p.hp > 0, cop = G.cops.includes(p); p.hp -= dmg; p.o.userData.fl = 1; p.stun = .45; if (!was) return; if (p.hp <= 0) { p.hp = 0; p.cower = 0; p.knock(d.x * 2.6, d.z * 2.6, 0); p.vy = 1.2; G.sfx('thud', p); crime(cop ? 50 : 38, cop); } else { if (!cop) { p.flee = 10; p.cower = 0; p.from = G.player; G.sfx('scream', p); } crime(cop ? 10 : 14, cop); } }

/* ================= yerdeki silahlar ================= */
export function drop(k, x, z, n, life = 60) { const o = new T.Group(), m = gunMesh(k); m.scale.setScalar(1.5); m.rotation.z = .3; const s = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), new T.MeshBasicMaterial({ map: world.glow, color: '#ffc64a', transparent: true, opacity: .55, depthWrite: false })); s.rotation.x = -PI / 2; s.position.y = -.5; o.add(m, s); o.position.set(x, ground(x, z) + .6, z); G.scene.add(o); const d = { k, x, z, n, o, t: life }; drops.push(d); return d; }
export function give(k, n) { const P = G.player, g = P.guns[k], nw = !g; if (nw) P.guns[k] = { mag: GUNS[k].mag, res: n }; else g.res = Math.min(400, g.res + n); return nw; }
export function stepGuns(dt) {
  const P = G.player; G.gunT = Math.max(0, (G.gunT || 0) - dt); for (const l of lines) if (l.visible && (l.userData.t -= dt) < 0) l.visible = false;
  for (const f of FIX) { if (f.d && !drops.includes(f.d)) { f.d = null; f.t = 150; } if (!f.d && (f.t -= dt) < 0) f.d = drop(f.k, f.x, f.z, GUNS[f.k].lot, 1e9); }
  for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.t -= dt; d.o.rotation.y += dt * 1.6; const got = !P.car && !P.dead && !(P.down > 0) && hyp(P.x - d.x, P.z - d.z) < 1.3; if (got) { const nw = give(d.k, d.n); if (nw) P.pick(d.k); G.sfx('reload', P); G.emit('got', nw ? `${GUNS[d.k].n} aldın` : `${GUNS[d.k].n} mermisi: +${d.n}`); } if (got || d.t < 0) { G.scene.remove(d.o); d.o.children[1].geometry.dispose(); d.o.children[1].material.dispose(); drops.splice(i, 1); } }
}
