// Motosiklet: modeli, kask, sürücünün tutunma noktaları. Yatma, düşme ve denge sim.js'te, sürücü duruşu anim.js'te.
import { kar } from './kis.js';
import { T, Geo, mat4, PI, pick } from './util.js';

const RAKE = .37, BAS = [0, .92, .5], CATAL = .665, GIDON = [.33, .15, -.13], R = .3, ON = .74, ARKA = -.68;
export const OTUR = [.9, -.27], PEG = [.2, .37, -.2]; // kalça [y, z], ayaklık [x, y, z]
const DARK = '#0c0d0f', DEMIR = '#2a2d31', METAL = '#9a9fa4';
let geo, mats;
// z boyunca oval kesitler [z, alt, üst, yarı genişlik]; yüzey normalleri yumuşak
function oval(st, n = 14) {
  const p = [], ix = []; st.forEach(([z, a, b, w]) => { for (let i = 0; i < n; i++) { const t = i / n * PI * 2, c = Math.cos(t), s = Math.sin(t); p.push(Math.sign(c) * Math.abs(c) ** .8 * w, (a + b) / 2 + Math.sign(s) * Math.abs(s) ** .8 * (b - a) / 2, z); } });
  for (let k = 0; k + 1 < st.length; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; ix.push(a, b, b + n, a, b + n, a + n); }
  for (const [k, f] of [[0, 0], [st.length - 1, 1]]) { const c = p.length / 3; p.push(0, (st[k][1] + st[k][2]) / 2, st[k][0]); for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; f ? ix.push(c, a, b) : ix.push(c, b, a); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const UP = new T.Vector3(0, 1, 0), I0 = mat4();
function boru(g, a, b, r, c, n = 8) { const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), l = d.length(); g.add(new T.CylinderGeometry(r, r, l, n), new T.Matrix4().compose(A.addScaledVector(d, .5), new T.Quaternion().setFromUnitVectors(UP, d.divideScalar(l)), new T.Vector3(1, 1, 1)), c); }
const yol = (g, P, r, c) => { for (let i = 0; i + 1 < P.length; i++) { boru(g, P[i], P[i + 1], r, c); if (i) g.add(new T.SphereGeometry(r, 8, 6), mat4(...P[i]), c); } };
function teker(w, far) {
  const g = new Geo(), yan = mat4(0, 0, 0, 0, 0, PI / 2), prof = [[R * .74, -w * .7], [R * .86, -w], [R * .95, -w * .8], [R, -w * .3], [R, w * .3], [R * .95, w * .8], [R * .86, w], [R * .74, w * .7]].map(q => new T.Vector2(q[0], q[1]));
  g.add(new T.LatheGeometry(prof, far ? 14 : 30), yan, '#101112'); g.add(new T.CylinderGeometry(R * .75, R * .75, w * 1.3, far ? 14 : 26, 1, true), yan, '#1b1d20'); for (const q of [-1, 1]) g.add(new T.TorusGeometry(R * .72, .012, far ? 4 : 6, far ? 14 : 28), mat4(q * w * .6, 0, 0, 0, PI / 2, 0), '#c9a13a');
  for (let k = 0; k < 5; k++) for (const e of [-.16, .16]) { const a = k / 5 * PI * 2; g.add(new T.BoxGeometry(.028, R * .66, .02), new T.Matrix4().makeRotationX(a + e).multiply(mat4(0, R * .4, 0, -e * .8)), '#c9a13a'); }
  g.add(new T.CylinderGeometry(.04, .04, w * 2.1, 10), yan, DEMIR); if (!far) for (const q of [-1, 1]) g.add(new T.RingGeometry(R * .32, R * .55, 28), mat4(q * (w + .012), 0, 0, 0, q * PI / 2, 0), METAL); return g.build();
}
function kur() {
  if (geo) return geo; const B = new Geo(), P = new Geo(), F = new Geo(), S = new Geo();
  // boyalı parçalar: depo, yan kanatlar, kuyruk
  P.add(oval([[-.13, .79, .86, .07], [-.08, .76, .93, .115], [.04, .74, 1.0, .15], [.18, .74, 1.035, .175], [.31, .76, 1.02, .17], [.4, .8, .97, .12], [.43, .85, .92, .05]]), I0, '#fff');
  for (const q of [-1, 1]) P.add(oval([[.1, .73, .77, .006], [.2, .68, .82, .014], [.34, .62, .84, .02], [.44, .6, .8, .018], [.52, .66, .74, .006]], 10), mat4(q * .16, 0, 0, 0, q * -.06), '#fff');
  P.add(oval([[-.86, .91, .95, .03], [-.78, .86, .965, .075], [-.62, .8, .93, .11], [-.4, .74, .87, .12], [-.2, .7, .82, .1]]), I0, '#fff');
  // sele, iskelet, motor
  B.add(oval([[-.74, .93, .98, .06], [-.66, .88, 1.0, .1], [-.5, .84, .955, .125], [-.4, .82, .895, .135], [-.22, .8, .88, .13], [-.08, .8, .9, .09], [-.03, .82, .9, .05]]), I0, '#17181b');
  for (const q of [-1, 1]) { yol(B, [[q * .05, .86, .46], [q * .15, .72, .22], [q * .15, .55, -.06], [q * .12, .38, -.12]], .024, DEMIR); yol(B, [[q * .04, .8, .47], [q * .12, .5, .36], [q * .1, .3, .24]], .018, DEMIR); boru(B, [q * .13, .62, -.04], [q * .08, .82, -.55], .015, DEMIR); boru(B, [q * .11, .4, -.1], [q * .1, R, ARKA], .024, '#3a3e43'); B.cbox(q * .1, R, ARKA, .035, .07, .1, DEMIR); boru(B, [q * .1, .4, -.16], [q * .15, PEG[1], PEG[2]], .014, DEMIR); boru(B, [q * .13, PEG[1], PEG[2]], [q * (PEG[0] + .06), PEG[1], PEG[2]], .014, DARK); }
  boru(B, [0, .42, -.18], [0, .7, -.3], .035, '#c23a22', 12); B.cbox(0, .36, .06, .26, .2, .36, '#25282c'); B.add(new T.CylinderGeometry(.11, .11, .33, 18), mat4(0, .36, .12, 0, 0, PI / 2), '#34383d'); B.add(new T.CylinderGeometry(.075, .075, .31, 16), mat4(0, .37, -.06, 0, 0, PI / 2), '#34383d');
  for (let i = 0; i < 7; i++) B.add(new T.BoxGeometry(.25, .012, .21), mat4(0, .475 + i * .028, .17 + i * .008, -.28), i % 2 ? '#4a4f55' : '#3a3e43'); B.add(new T.BoxGeometry(.23, .18, .17), mat4(0, .56, .195, -.28), '#23262a'); B.cbox(0, .68, .2, .24, .05, .2, '#4a4f55'); B.cbox(0, .57, .4, .28, .26, .03, '#101214');
  // egzoz sağda, zincir solda
  yol(B, [[-.06, .55, .31], [-.07, .42, .37], [-.08, .24, .27], [-.09, .2, .05], [-.14, .24, -.18], [-.18, .32, -.36]], .024, METAL); boru(B, [-.18, .32, -.34], [-.2, .5, -.78], .048, '#3b3f44', 14); boru(B, [-.2, .496, -.77], [-.201, .507, -.795], .036, '#050505', 12); boru(B, [.09, .41, -.06], [.09, R + .055, ARKA], .01, '#5a5e62', 5); boru(B, [.09, .32, -.06], [.09, R - .055, ARKA], .01, '#5a5e62', 5); B.add(new T.CylinderGeometry(.065, .065, .012, 16), mat4(.09, R, ARKA, 0, 0, PI / 2), '#5a5e62');
  // arka çamurluk, plaka, sinyaller
  B.add(new T.BoxGeometry(.11, .012, .2), mat4(0, .77, -.8, .75), DARK); B.add(new T.BoxGeometry(.19, .13, .008), mat4(0, .68, -.9, .3), '#e8e8e6'); B.add(new T.BoxGeometry(.03, .13, .01), mat4(.08, .68, -.901, .3), '#1a3fa0'); for (const q of [-1, 1]) { boru(B, [0, .8, -.8], [q * .13, .8, -.82], .007, DARK, 6); B.add(new T.SphereGeometry(.022, 8, 6), mat4(q * .14, .8, -.82), '#e07a10'); }
  // çatal: gidon ekseninin kendi uzayında (y eksen boyunca yukarı)
  for (const q of [-1, 1]) { boru(F, [q * .095, -CATAL, 0], [q * .095, -.3, 0], .028, DARK, 12); boru(F, [q * .095, -.3, 0], [q * .095, .07, 0], .02, '#c9a13a', 12); boru(F, [q * .05, .06, .01], [q * .16, GIDON[1], -.02], .013, DARK); boru(F, [q * .16, GIDON[1], -.02], [q * .4, GIDON[1], GIDON[2] - .02], .013, DARK); boru(F, [q * .28, GIDON[1], GIDON[2] + .035], [q * .41, GIDON[1], GIDON[2] - .025], .02, '#050505', 10); boru(F, [q * .25, GIDON[1], -.03], [q * .38, GIDON[1] - .015, -.045], .006, METAL, 5);
    boru(F, [q * .24, GIDON[1], -.06], [q * .31, GIDON[1] + .16, -.02], .006, DARK, 5); F.add(new T.SphereGeometry(1, 12, 8), mat4(q * .33, GIDON[1] + .18, -.01, 0, q * .2, 0, .062, .038, .02), DARK); F.add(new T.CircleGeometry(1, 14), mat4(q * .33, GIDON[1] + .18, -.032, 0, PI, 0, .054, .031, 1), '#5a6d7c'); F.add(new T.SphereGeometry(.022, 8, 6), mat4(q * .17, -.06, .07), '#e07a10'); boru(F, [q * .1, -.06, .04], [q * .16, -.06, .07], .007, DARK, 6); }
  F.cbox(0, .05, 0, .24, .03, .07, DEMIR); F.cbox(0, -.14, 0, .24, .035, .07, DEMIR); boru(F, [0, -.14, 0], [0, .06, 0], .03, DEMIR); F.add(new T.SphereGeometry(1, 18, 12), mat4(0, -.04, .1, RAKE, 0, 0, .108, .1, .1), DARK); { const y = -.04 - .085 * Math.sin(RAKE), z = .1 + .085 * Math.cos(RAKE); F.add(new T.CylinderGeometry(.092, .098, .05, 24, 1, true), mat4(0, y, z, PI / 2 + RAKE), DARK); F.add(new T.SphereGeometry(.09, 20, 6, 0, PI * 2, 0, PI / 2), mat4(0, y - .012, z + .02, PI / 2 + RAKE, 0, 0, 1, .32, 1), '#c9d2d8'); F.add(new T.SphereGeometry(.045, 14, 6, 0, PI * 2, 0, PI / 2), mat4(0, y - .014, z + .026, PI / 2 + RAKE, 0, 0, 1, .55, 1), '#ffffff'); F.add(new T.TorusGeometry(.092, .007, 6, 26), mat4(0, y - .008, z + .022, RAKE), METAL); } F.add(new T.BoxGeometry(.13, .08, .03), mat4(0, .11, .06, -.5), DARK); F.add(new T.PlaneGeometry(.11, .062), mat4(0, .118, .045, .5, PI), '#1d4a55');
  F.add(new T.TorusGeometry(R + .035, .05, 6, 18, 1.55), new T.Matrix4().makeTranslation(0, -CATAL, 0).multiply(mat4(0, 0, 0, 0, PI / 2, 0)).multiply(mat4(0, 0, 0, 0, 0, .95, 1, 1, 1)), DARK);
  boru(S, [.1, .32, -.02], [.27, .04, -.07], .011, DARK); S.cbox(.275, .035, -.07, .05, .012, .06, DARK);
  const K = new Geo(), Z = new Geo(); K.add(new T.SphereGeometry(1, 22, 16, 0, PI * 2, 0, 2.35), mat4(0, 0, 0, .12, 0, 0, .126, .148, .151), '#fff'); Z.add(new T.SphereGeometry(1, 16, 8, PI / 2 - 1.05, 2.1, 1.12, .62), mat4(0, 0, .002, .12, 0, 0, .129, .151, .154), '#07090b'); Z.add(new T.SphereGeometry(1, 16, 4, PI / 2 - .5, 1, 1.98, .16), mat4(0, 0, .002, .12, 0, 0, .129, .151, .154), '#17191c');
  return geo = { B: B.build(), P: P.build(), F: F.build(), S: S.build(), K: K.build(), Z: Z.build(), t: [[.055, .075].map(w => teker(w)), [.055, .075].map(w => teker(w, 1))], L: new T.BoxGeometry(.11, .035, .03) };
}
const M = () => mats ||= { koyu: kar(new T.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .5, side: T.DoubleSide }), 1), kask: {} };
export function motoModel(color, glow) {
  const g = kur(), m = M(), o = new T.Group(), body = new T.Group(), rake = new T.Group(), catal = new T.Group(), ek = (geo, mt, to, sh) => { const x = new T.Mesh(geo, mt); x.castShadow = sh; x.receiveShadow = true; to.add(x); return x; }; o.add(body); body.add(rake); rake.position.set(...BAS); rake.rotation.x = -RAKE; rake.add(catal);
  const paint = ek(g.P, kar(new T.MeshPhysicalMaterial({ color, roughness: .36, metalness: .35, clearcoat: 1, clearcoatRoughness: .05 }), 1), body, true), govde = ek(g.B, m.koyu, body, true), on = ek(g.F, m.koyu, catal, true), ayak = ek(g.S, m.koyu, body, false), stop = ek(g.L, new T.MeshStandardMaterial({ color: '#5a0806', emissive: '#ff1408', emissiveIntensity: .04, roughness: .3 }), body, false); stop.position.set(0, .9, -.855);
  const wheels = [0, 1].map(i => { const p = new T.Group(), w = ek(g.t[0][i], m.koyu, p, true); p.position.set(0, i ? R : -CATAL, i ? ARKA : 0); (i ? body : catal).add(p); return p; });
  const beam = new T.Mesh(new T.PlaneGeometry(3, 11), M().isik ||= new T.MeshBasicMaterial({ map: glow, color: new T.Color(1, .88, .66), transparent: true, opacity: .13, blending: T.AdditiveBlending, depthWrite: false, fog: false })); beam.rotation.x = -PI / 2; beam.position.set(0, .24, 6.6); beam.renderOrder = 2; beam.visible = false; o.add(beam);
  let lod = 0; const u = Object.assign(o.userData, { body, wheels, catal, ayak, paint, cam: stop, mir: {}, beam, type: 'motor', near: true, U: { uHead: { value: 0 }, uTail: { set value(v) { stop.material.emissiveIntensity = Math.min(3, v); } } } });
  u.setLod = l => { if (l === lod) return; lod = l; u.near = l < 2; wheels.forEach((p, i) => { p.children[0].geometry = g.t[l ? 1 : 0][i]; p.children[0].castShadow = !l; }); on.castShadow = l < 2; }; return o;
}
// gidon tutamağının gövde uzayındaki yeri; a: gidon açısı
export function tutamak(s, a, v) { const c = Math.cos(a), n = Math.sin(a), x0 = s * GIDON[0], x = x0 * c + GIDON[2] * n, z = GIDON[2] * c - x0 * n, C = Math.cos(RAKE), S = Math.sin(RAKE); return v.set(BAS[0] + x, BAS[1] + GIDON[1] * C + z * S, BAS[2] - GIDON[1] * S + z * C); }
/* ---------- kask: kafa kemiğine takılır, inince çıkar ---------- */
const KASK = ['#e9e8e4', '#15171a', '#a81f16', '#1f4f6e', '#c9891a'];
export function kaskTak(o, renk) {
  const u = o.userData; if (u.kask) return; const g = kur(), m = M(), c = renk || (u.kaskR ||= pick(KASK)), k = u.kask = new T.Group(), a = new T.Mesh(g.K, m.kask[c] ||= kar(new T.MeshPhysicalMaterial({ color: c, roughness: .35, clearcoat: 1, clearcoatRoughness: .05, side: T.DoubleSide }), 1)); a.castShadow = true; k.add(a, new T.Mesh(g.Z, m.koyu)); const e = u.bones[36].position; k.position.set(0, e.y + .018, e.z - .066); u.bones[2].add(k);
}
export function kaskCikar(o) { const u = o.userData; u.kask?.removeFromParent(); u.kask = null; }
