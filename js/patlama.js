// El bombası ve roket: atış, uçuş, sekme ve patlama anı. Patlamanın kendisi sim.js'teki patla()
import { T, clamp, hyp } from './util.js';
import { world, hit, ground } from './world.js';
import { G, puff, patla, crime } from './sim.js';
import { gunMesh, ray, iz, hedefle } from './guns.js';

const M = [], havuz = { bomba: [], fuze: [] }, D = new T.Vector3(), Z = new T.Vector3(0, 0, 1), FITIL = 2.3;
function al(k) { const o = havuz[k].pop() || gunMesh(k); o.visible = true; G.scene.add(o); return o; }
function birak(m) { G.scene.remove(m.o); havuz[m.k].push(m.o); M.splice(M.indexOf(m), 1); }
const ates = (P, x, z) => { G.gunT = 14; G.shotT = .5; if (G.peds.some(p => !p.stay && hyp(p.x - x, p.z - z) < 45)) crime(7); };

// elden çıkış: bakılan yöne, biraz yukarı; dokunmatikte kilitlenen hedefin uzaklığına göre
export function bombaAt(P) {
  const t = G.assist && hedefle(P), h = t ? Math.atan2(t.x - P.x, t.z - P.z) : G.yaw, el = t ? .6 : clamp(.42 - G.pitch, -.7, 1.1), v = t ? clamp(Math.sqrt(hyp(t.x - P.x, t.z - P.z) * 14 / Math.sin(1.2)), 5, 19) : 17, c = Math.cos(el) * v;
  const o = al('bomba'); M.push({ k: 'bomba', o, x: P.x + Math.sin(h) * .45, y: P.y + P.jy + 1.75, z: P.z + Math.cos(h) * .45, vx: Math.sin(h) * c, vy: Math.sin(el) * v, vz: Math.cos(h) * c, t: FITIL, r: 0 }); G.sfx('swing', P); ates(P, P.x, P.z);
}
export function roketAt(P, muz, yon) { const o = al('fuze'); o.quaternion.setFromUnitVectors(Z, yon); M.push({ k: 'fuze', o, x: muz.x, y: muz.y, z: muz.z, d: yon.clone(), v: 14, t: 3.5, s: 0 }); G.sfx('roket', P); for (let i = 0; i < 7; i++) puff(muz.x - yon.x * 1.3, muz.y - yon.y * 1.3, muz.z - yon.z * 1.3, { s: 1.6, up: .5, l: .9, r: .5, gr: 1.6, c: [.72, .7, .68], a: .4 }); ates(P, P.x, P.z); }

function bomba(m, dt) {
  m.t -= dt; m.vy -= 14 * dt; const v = hyp(m.vx, m.vy, m.vz);
  if (v > .4) { D.set(m.vx / v, m.vy / v, m.vz / v); const r = ray(m, D, v * dt + .12); if (r.car) { m.vx = m.vx * -.3 + r.car.vx * .5; m.vz = m.vz * -.3 + r.car.vz * .5; m.vy = Math.abs(m.vy) * .3 + .8; G.sfx('sek', m); } }
  m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
  const k = hit(m.x, m.z, .09, m.y); if (k) { m.x += k.nx * k.d; m.z += k.nz * k.d; const q = m.vx * k.nx + m.vz * k.nz; if (q < 0) { m.vx -= k.nx * q * 1.45; m.vz -= k.nz * q * 1.45; if (q < -2) G.sfx('sek', m); } }
  const g = ground(m.x, m.z, m.y) + .05; if (m.y < g) { m.y = g; if (m.vy < -1.5) { m.vy *= -.38; G.sfx('sek', m); } else m.vy = 0; const f = Math.exp(-5 * dt); m.vx *= f; m.vz *= f; }
  m.r += v * dt * 3; m.o.position.set(m.x, m.y, m.z); m.o.rotation.set(m.r, m.r * .3, .6); if (m.t <= 0) { birak(m); patla(m.x, m.y, m.z, { R: 8, araba: 17, insan: 175, by: G.player }); iz(m.x, m.y, m.z); }
}
function fuze(m, dt) {
  m.t -= dt; m.v = Math.min(48, m.v + 90 * dt); const L = m.v * dt, r = ray(m, m.d, Math.max(L, .5)), vur = r.car || r.ped || r.wall || r.heli, l = vur ? Math.min(L, r.t) : L; m.x += m.d.x * l; m.y += m.d.y * l; m.z += m.d.z * l; m.o.position.set(m.x, m.y, m.z);
  m.s -= dt; if (m.s < 0) { m.s = .022; puff(m.x - m.d.x * .5, m.y - m.d.y * .5, m.z - m.d.z * .5, { s: .3, up: .25, l: 1.1, r: .35, gr: 1.1, c: [.8, .79, .77], a: .42 }); puff(m.x - m.d.x * .45, m.y - m.d.y * .45, m.z - m.d.z * .45, { s: .1, up: 0, l: .07, r: .8, gr: 0, c: [1, .7, .3], a: .9 }); }
  if (!vur && m.t > 0) return; birak(m); patla(m.x, m.y, m.z, { R: 8.5, araba: 19, insan: 190, by: G.player, tam: r.car, heli: r.heli }); if (r.wall?.[1] || !vur) iz(m.x, m.y, m.z);
}
export function stepPat(dt) { for (let i = M.length - 1; i >= 0; i--) (M[i].k === 'bomba' ? bomba : fuze)(M[i], dt); }
