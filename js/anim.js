// İskelet canlandırması: 38 kemik; ayak basışı ve eller ters kinematikle çözülür. Yürüyüş, koşu, silah tutuş, yumruk, zıplama, yüzme, yerden kalkma, araba kullanma, yüz ve parmaklar
import { T, clamp, lerp, smooth, PI } from './util.js';
import { GUNS, gunMesh } from './guns.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), X = V(1), DN = V(0, -1), E = new T.Euler(), I0 = Q();
const q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), q5 = Q(), qg = Q(), qh = Q(), qw = Q(), v1 = V(), v2 = V(), v3 = V(), gp = V(), hR = V(), hL = V();
const curve = (v, P) => { for (let i = 1; i < P.length; i++) if (v < P[i][0]) return lerp(P[i - 1][1], P[i][1], (v - P[i - 1][0]) / (P[i][0] - P[i - 1][0])); return P[P.length - 1][1]; };
const FREQ = [[0, .8], [1.4, .96], [2.6, 1.2], [3.6, 1.36], [5, 1.47], [7.2, 1.7]], DUTY = [[0, .66], [1.4, .62], [2.4, .54], [3.6, .41], [5, .34], [7.2, .28]];
const eul = (q, x, y, z) => q.setFromEuler(E.set(x, y, z));
const GRIP = Q().setFromAxisAngle(X, -PI / 2), basis = (x, y, z) => Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
const under = (() => { const d = V(-.55, .22, .8).normalize(), x = V(0, -1, 0).addScaledVector(d, d.y).normalize(), y = d.clone().negate(); return basis(x, y, V().crossVectors(x, y)); })();
// iki kemikli çözüm: hedefe uzaklık -> kök açısı ve büküm
function two(d, a, b) { d = clamp(d, Math.abs(a - b) + .02, a + b - .0015); return [Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))]; }

// anahtar kareler arası yumuşak eğri (dövüş hareketleri)
const key = (p, P) => { const n = P.length - 1; if (p <= P[0][0]) return P[0][1]; if (p >= P[n][0]) return P[n][1]; let i = 0; while (p > P[i + 1][0]) i++; const m = j => j <= 0 || j >= n ? 0 : (P[j + 1][1] - P[j - 1][1]) / (P[j + 1][0] - P[j - 1][0]), h = P[i + 1][0] - P[i][0], t = (p - P[i][0]) / h, a = t * t, c = a * t; return (2 * c - 3 * a + 1) * P[i][1] + (c - 2 * a + t) * h * m(i) + (3 * a - 2 * c) * P[i + 1][1] + (c - a) * h * m(i + 1); };
// yumruk: gerilme, vuruş (0.4'te değer), geri çekme
const PEXT = [[0, 0], [.17, -.28], [.4, 1], [.5, .97], [.8, .12], [1, 0]];
// 0 sol direkt, 1 sağ direkt, 2 sol kroşe, 3 sağ aparkat: [kol, kalça, göğüs, öne eğilme]
const PUNCH = [[1, -.12, -.42, .1], [-1, .62, .72, .17], [1, -.55, -.75, .08], [-1, .55, .5, -.1]];
// tekme: savurma ve üstüne basma; sağ ayağın ileri, yukarı yolu, kalça dönüşü, eğilme, ayak ucu
const KICK = [
  { z: [[0, 0], [.27, -.46], [.45, .42], [.6, .6], [.8, .22], [1, 0]], y: [[0, 0], [.14, .1], [.27, .3], [.4, .09], [.47, .13], [.62, .36], [.82, .1], [1, 0]], w: [[0, 0], [.27, -.42], [.5, .4], [.65, .34], [1, 0]], l: [[0, 0], [.27, .2], [.52, -.2], [.7, -.12], [1, 0]], t: [[0, 0], [.25, .8], [.45, .45], [.65, .2], [1, 0]] },
  { z: [[0, 0], [.3, .2], [.46, .36], [.58, .34], [.8, .1], [1, 0]], y: [[0, 0], [.3, .56], [.46, .2], [.58, .19], [.78, .2], [1, 0]], w: [[0, 0], [.3, -.12], [.48, .22], [1, 0]], l: [[0, 0], [.3, -.16], [.47, .26], [.62, .2], [1, 0]], t: [[0, 0], [.3, -.15], [.46, 0], [1, 0]] }];

const UPZ = .36; // kalkarken köke eklenen kayma, sim.js ile aynı
export function pose(o, dt, speed, kind = 'walk') {
  const u = o.userData, b = u.bones, G = u.rig, sc = o.scale.x || 1, v = speed / sc, gun = kind === 'walk' && u.gun && u.punch == null ? GUNS[u.gun] : null, aim = !!(gun && u.aim), mode = kind + (gun ? u.gun : '') + aim;
  if (mode !== u.mode) { const fell = kind === 'fall', was = u.mode?.slice(0, 2); u.tr = kind === 'up' ? .45 : .3;
    if (kind === 'up' || fell && was === 'up') { // yatarken kök döner, kalkarken kalça: aradaki geçişte beden yerinden oynamaz
      q1.setFromAxisAngle(X, fell ? -o.rotation.x : -1.5); const p = b[0].position, y = Math.abs(fell ? o.rotation.x : 1.5) * .1 / sc; if (fell) { p.y -= y; p.applyQuaternion(q1); } else { p.applyQuaternion(q1); p.y += y; } b[0].quaternion.premultiply(q1); }
    u.mode = mode; } u.tr = Math.max(0, (u.tr || 0) - dt); u.age = (u.age ?? Math.random() * 50) + dt; const t = u.age, q = u.tr > 0 ? 1 - Math.exp(-dt * lerp(70, 10, u.tr / .3)) : 1, st = u.st ??= { a: .88 + Math.random() * .26, e: Math.random() * .16 - .05, w: Math.random() * .07, s: Math.random() < .5 ? 1 : -1, n: Math.random() * 9 };
  const R = (i, x, y = 0, z = 0) => b[i].quaternion.slerp(eul(q1, x, y, z), q);
  if (dt > 0) { const a = clamp((v - (u.pv ?? v)) / dt, -30, 30); u.pv = v; u.acc = lerp(u.acc || 0, a, 1 - Math.exp(-9 * dt)); } u.land = (u.land || 0) * Math.exp(-7 * dt); u.kick = (u.kick || 0) * Math.exp(-13 * dt); u.fl = (u.fl || 0) * Math.exp(-6 * dt); u.gw = lerp(u.gw || 0, kind === 'walk' && !gun && (u.guard || u.punch != null) ? 1 : 0, 1 - Math.exp(-(u.punch != null ? 26 : 7) * dt)); if (u.gw < .01) u.gw = 0;
  const pelvis = (x, y, z = 0) => { const p = b[0].position; p.x = lerp(p.x, x, q); p.y = lerp(p.y, y, q); p.z = lerp(p.z, z, q); }, HY = G.hip, KL = (G.L1 + G.L2) / .84;
  const spine = (x, y, z) => { R(1, x * .45, y * .4, z * .5); R(13, x * .55, y * .6, z * .5); }, neck = (x, y, z = 0) => { R(14, x * .4, y * .35, z * .4); R(2, x * .6, y * .65, z * .6); }, clav = (l, r = l, f = 0) => { R(15, 0, -f, -l); R(16, 0, f, r); };
  const hand = (s, c, k = c, tr = c) => { const L = s > 0, i = L ? 23 : 29, m = L ? -1 : 1; R(i, .5 - .2 * c, m * -.15 * c, m * (.1 + .35 * c)); R(i + 1, .15, 0, m * (.15 + .6 * c)); R(i + 2, .14, 0, m * tr * 1.25); R(i + 3, 0, 0, m * tr * 1.45); R(i + 4, -.13, 0, m * k * 1.3); R(i + 5, 0, 0, m * k * 1.5); };
  const loose = (c = .28) => { R(21, 0, .2); R(22, 0, -.2); hand(1, c); hand(-1, c); };
  setGun(o, gun ? u.gun : null); face(u, dt, t);

  if (kind === 'swim') {
    const f = Math.min(1, v / 1.5), tl = lerp(.2, 1.35, f), a = t * (2.2 + f * 2.6), k = Math.sin(t * (5 + f * 7)); pelvis(0, HY); R(0, tl); spine(-.12, Math.sin(a) * .45 * f, 0); neck(-.75 * f, -Math.sin(a) * .4 * f); clav(0, 0); loose(.12);
    if (f > .4) { for (const [i, p] of [[3, 0], [5, PI]]) { const c = a + p, s = i === 3 ? 1 : -1; R(i, -c, 0, s * (.12 + .25 * Math.max(0, -Math.cos(c)))); R(i + 1, -.25 - .9 * Math.max(0, Math.sin(c + 2.4))); } } else { R(3, -.9 + k * .15, 0, .9 + Math.cos(t * 3) * .3); R(5, -.9 - k * .15, 0, -.9 - Math.cos(t * 3) * .3); R(4, -.5); R(6, -.5); }
    R(7, k * .32 - .05); R(9, -k * .32 - .05); R(8, .25 + .2 * k); R(10, .25 - .2 * k); R(11, .9); R(12, .9); R(19, .3); R(20, .3); return;
  }
  if (kind === 'fall') { // yerde: her seferinde biraz farklı
    const s = u.fs ??= Math.random() < .5 ? 1 : -1, w = Math.sin(t * 9) * (u.air || 0); pelvis(0, HY); R(0, 0, 0, s * .05); spine(.08 - (u.air || 0) * .25, s * .3, s * .16); u.jolt = (u.jolt || 0) * Math.exp(-6 * dt); if (u.jolt > .02) { spine(.08 + u.jolt * .55, s * .3 + u.jolt * .3, s * .16); } neck(.22 + u.jolt * .5, s * .75); clav(0, 0); loose(.35 + Math.abs(w) * .3); R(3, -.25 + w * .5, 0, s > 0 ? 1.25 : .55); R(5, -.15 - w * .5, 0, s > 0 ? -.5 : -1.3); R(4, s > 0 ? -.9 : -.3); R(6, s > 0 ? -.25 : -1); R(7, s > 0 ? -.55 : -.06, 0, .18); R(8, s > 0 ? 1.05 : .15); R(9, s > 0 ? -.05 : -.6, 0, -.16); R(10, s > 0 ? .12 : 1.1); R(11, .5); R(12, .5); return;
  }
  u.fs = undefined;
  if (kind === 'up') { // yerden kalkma: doğrul, ayakları topla, elden destek al, çömel, ağır ağır doğrul
    const r = clamp(u.rise ?? 1), S = KL, py = key(r, [[0, .217], [.1, .2], [.32, .15 * S], [.45, .2 * S], [.62, .47 * S], [.8, .7 * S], [1, HY - .012]]), z0 = -HY * .997, pz = key(r, [[0, z0], [.1, z0], [.32, z0 + .06], [.45, z0 + .2], [.62, -.46], [.8, -.38], [1, -UPZ]]) + UPZ * smooth(.3, .95, r), pr = key(r, [[0, -1.5], [.1, -1.48], [.32, -.5], [.45, .05], [.62, .62], [.8, .46], [1, 0]]), wob = Math.sin(t * 2.6) * .05 * Math.sin(r * PI);
    pelvis(wob * .5, py, pz); R(0, pr, 0, wob); spine(key(r, [[0, .06], [.14, .5], [.32, .75], [.5, .5], [.65, .55], [.82, .4], [1, .04]]), Math.sin(r * PI) * -.22, wob); neck(key(r, [[0, .1], [.12, .55], [.32, .1], [.5, -.1], [.65, -.45], [.82, -.2], [1, 0]]), .25 * Math.sin(r * 7)); clav(.08); loose(.3); R(3, .05, -.1, .32); R(5, .05, .1, -.32); R(4, -.35); R(6, -.35);
    for (const s of [1, -1]) { const L = s > 0, i = L ? 7 : 9, d = L ? 0 : .09, k = smooth(.08 + d, .34 + d, r), fz = lerp(0, L ? -.3 : -.44, k) + lerp(0, L ? -.06 : .08, smooth(.72, .97, r)) + UPZ * smooth(.3, .95, r), pt = lerp(-1.05, 0, k) + (L ? .1 : .55) * smooth(.42, .55, r) * (1 - smooth(.7, .92, r)), fy = G.ank + (1 - k) * .03 + Math.sin(k * PI) * .05 + Math.max(0, Math.sin(pt)) * .135 * KL, out = s * (.1 + .12 * Math.sin(r * PI));
      v1.copy(b[i].position).applyQuaternion(b[0].quaternion).add(b[0].position); v2.set(s * (G.leg.x + .03 + .06 * Math.sin(r * PI)), fy, fz).sub(v1); const [a, kn] = two(v2.length(), G.L1, G.L2); v1.copy(v2).normalize(); q2.setFromUnitVectors(DN, v1); q3.setFromAxisAngle(v1, -out); q4.setFromAxisAngle(X, -a); q3.multiply(q2).multiply(q4); q5.copy(b[0].quaternion).invert().multiply(q3); b[i].quaternion.slerp(q5, q); b[i + 1].quaternion.slerp(q4.setFromAxisAngle(X, kn), q);
      q5.copy(b[0].quaternion).multiply(b[i].quaternion).multiply(b[i + 1].quaternion).invert(); eul(q1, pt, out, 0); q5.multiply(q1); b[L ? 11 : 12].quaternion.slerp(q5, q); R(L ? 19 : 20, -Math.max(0, pt) * .8); }
    const P = b[0].position, g = smooth(.06, .2, r) * (1 - smooth(.56, .7, r)), kn = smooth(.4, .58, r) * (1 - smooth(.8, .97, r)); chestInv(b);
    if (g > 0) { eul(qh, -.2, 0, -.2); qh.premultiply(ci); reach(u, -1, toChest(v3.set(-.3, .1 - P.y, lerp(-.16, .06, smooth(.4, .6, r)))), -.5, null, q * g); R(18, -.9 * g); hand(-1, .1); }
    for (const s of [1, -1]) { const w = s > 0 ? Math.max(kn, smooth(.16, .3, r) * (1 - smooth(.8, .97, r))) : kn * (1 - g); if (w <= 0) continue; const i = s > 0 ? 7 : 9; v3.copy(b[i + 1].position).applyQuaternion(b[i].quaternion).add(b[i].position).applyQuaternion(b[0].quaternion); { const c = Math.sin(smooth(.3, .8, r) * PI); v3.y += .06 - .16 * c; v3.z += .14 * c - .05; v3.x += s * .03; } reach(u, s, toChest(v3), s * .6, null, q * w); hand(s, .3); }
    return;
  }
  if (kind === 'drive' || kind === 'sit') { const si = kind === 'sit'; // direksiyonda: a = direksiyon açısı, w = [y, z, yarıçap] kalçaya göre
    const a = u.steer || 0, W = u.wheel || [.32, .5, .185], j = Math.sin(t * 7.3) * (u.shake || 0); pelvis(0, HY); R(0, si ? -.1 : u.kat < .3 ? -.42 : -.28); spine(.04 + clamp((u.acc || 0) * -.004, -.08, .08) + j * .02, a * .06, -a * .08); neck(.2, a * .3 + Math.sin(t * .37 + st.n) * .12 + (u.gz || 0)); clav(.06, .06, -.12);
    for (const s of [1, -1]) { const i = s > 0 ? 7 : 9, g = s < 0 ? Math.max(0, u.gas || 0) * .16 : 0; if (si) { R(i, -1.44 + (s > 0 ? .05 : 0), 0, s * .1); R(i + 1, 1.42 + (st.n % 3 - 1) * .12 * s); R(s > 0 ? 11 : 12, .1); } else { // ayak döşemeye basar: topuk yerde, bacak kalçadan oraya göre bükülür
        v1.copy(b[i].position).applyQuaternion(b[0].quaternion).add(b[0].position); const dy = v1.y - (HY - (u.kat || .32) + G.ank + .035), dx = s * .015, R_ = (G.L1 + G.L2) * .95; v2.set(dx, -dy, Math.sqrt(Math.max(.01, R_ * R_ - dy * dy - dx * dx))); const [th, kn] = two(v2.length(), G.L1, G.L2); v2.normalize(); q2.setFromUnitVectors(DN, v2); q4.setFromAxisAngle(X, -th); q3.copy(q2).multiply(q4); q5.copy(b[0].quaternion).invert().multiply(q3); b[i].quaternion.slerp(q5, q); b[i + 1].quaternion.slerp(q4.setFromAxisAngle(X, kn), q);
        q5.copy(b[0].quaternion).multiply(b[i].quaternion).multiply(b[i + 1].quaternion).invert(); q5.multiply(eul(q1, -.62 + g * 2, s * .08, 0)); b[s > 0 ? 11 : 12].quaternion.slerp(q5, q); } R(s > 0 ? 19 : 20, 0); }
    chestInv(b); for (const s of [1, -1]) { const an = (s > 0 ? .25 : PI - .25) + a * .9, y = Math.sin(an) * W[2], x = Math.cos(an) * W[2]; v3.set(x, W[0] + y * .9, W[1] + y * .42); toChest(v3); eul(qh, -PI / 2 - .35, 0, s * .12 + a * .25); reach(u, s, v3, .95 * s, qh, q); hand(s, .86); } return;
  }
  if (kind === 'motor') { // motosiklette: m.g tutamaklar, m.p ayaklık, m.y yer (hepsi kalçaya göre), m.dur: durunca sol ayak yere basar, m.e öne eğilme
    const m = u.moto, d = m.dur, j = Math.sin(t * 9.1) * (u.shake || 0) * .02; pelvis(0, HY); R(0, .16 + m.e * .2); spine(.34 + m.e * .5 + j, -m.a * .25, 0); neck(-.3 - m.e * .5 - j, m.a * .3 + Math.sin(t * .37 + st.n) * .1 * d + (u.gz || 0)); clav(.04, .04, .1);
    for (const s of [1, -1]) { const i = s > 0 ? 7 : 9, k = s > 0 ? d : 0, out = s * lerp(.12, .3, k); v1.copy(b[i].position).applyQuaternion(b[0].quaternion).add(b[0].position); v2.set(s * lerp(m.p[0], .3 / sc, k), HY + lerp(m.p[1], m.y, k) + G.ank, lerp(m.p[2] - .07, .1, k) + Math.sin(k * PI) * .04).sub(v1); const [a, kn] = two(v2.length(), G.L1, G.L2); v2.normalize(); q2.setFromUnitVectors(DN, v2); q3.setFromAxisAngle(v2, -out); q4.setFromAxisAngle(X, -a); q3.multiply(q2).multiply(q4); q5.copy(b[0].quaternion).invert().multiply(q3); b[i].quaternion.slerp(q5, q); b[i + 1].quaternion.slerp(q4.setFromAxisAngle(X, kn), q);
      q5.copy(b[0].quaternion).multiply(b[i].quaternion).multiply(b[i + 1].quaternion).invert().multiply(eul(q1, lerp(.18, 0, k), s * .14, 0)); b[s > 0 ? 11 : 12].quaternion.slerp(q5, q); R(s > 0 ? 19 : 20, 0); }
    chestInv(b); for (const s of [1, -1]) { v3.copy(s > 0 ? m.gl : m.gr); v3.y += .035; v3.z -= .085; toChest(v3); eul(qh, -PI / 2 + .12, -s * 1.35, 0).premultiply(ci); reach(u, s, v3, .75 * s, qh, q); hand(s, .9); } return;
  }
  if (kind === 'air') { const r = clamp((u.vy || 0) / 5, -1, 1), up = Math.max(0, r), dn = Math.max(0, -r), run = clamp(v / 6), k = 1 - Math.exp(-14 * dt), A = (i, x, y = 0, z = 0) => b[i].quaternion.slerp(eul(q1, x, y, z), k); b[0].position.y = lerp(b[0].position.y, HY, k); b[0].position.x = 0; A(0, .08 + run * .08); A(1, .06 - dn * .05); A(13, .08 - dn * .08); A(14, -.05); A(2, -.08 + dn * .2); A(15, 0, 0, up * .15); A(16, 0, 0, -up * .15); A(3, -.5 - up * .9 - dn * .1, 0, .35 + dn * .7); A(5, -.2 - up * .5 - dn * .1, 0, -.35 - dn * .7); A(4, -.8 + dn * .3); A(6, -.8 + dn * .3); A(7, -.55 - run * .5 * (1 - dn) + dn * .15); A(8, .9 - dn * .55); A(9, .25 * run - .1 - dn * .25); A(10, .55 - dn * .1); A(11, .45); A(12, .55); loose(.4); return; }

  /* yerdeki hareket */
  const rise = kind === 'up' ? clamp(u.rise ?? 1) : 1, cow = kind === 'cower' ? 1 : 0, mv = smooth(.05, .9, v), rn = smooth(2.1, 4.6, v), turn = u.turn || 0, tip = (1 - mv) * smooth(.8, 2.6, Math.abs(turn)) * (cow ? 0 : 1), f = curve(v, FREQ), duty = curve(v, DUTY); u.ph = ((u.ph || 0) + (v > .05 ? dt * f : dt * 1.5 * tip)) % 1; const ph = u.ph, dir = u.dir || [0, 1], C = Math.cos(ph * PI * 2), side = Math.abs(dir[0]);
  const gw = u.gw, pw = u.punch, pk = pw != null ? PUNCH[u.pk || 0] : null, pe = pk ? key(pw, PEXT) : 0, kp = u.kickp, kc = kp != null ? KICK[u.kk || 0] : null, kw = kc ? key(kp, kc.w) : 0, kl = kc ? key(kp, kc.l) : 0, dip = pk && u.pk === 3 ? Math.max(0, -pe) * .22 - Math.max(0, pe) * .02 : 0, gst = gw * (1 - mv);
  const squat = kind === 'up' ? .52 * (1 - smooth(.1, 1, rise)) : 0, step = Math.min(v * duty / f, 1.25 * KL), mid = Math.cos(4 * PI * (ph - duty / 2)), bob = mv * mid * lerp(.017, -.045, rn) * KL, drop = (.012 + .062 * rn + (aim ? .035 : 0) + (cow * .47 + squat + (u.land || 0) * .55 + gw * .055 + dip + (kc ? .05 * Math.sin(kp * PI) : 0))) * KL, sway = Math.sin((ph - duty / 2 + .25) * PI * 2) * .024 * mv * (1 - rn * .6);
  const acc = u.acc || 0, bank = clamp(-turn * v * .012, -.24, .24), lean = (rn * .1 + smooth(5, 7.2, v) * .1 + clamp(acc * .011, -.16, .2)) * (aim ? .3 : 1) * (dir[1] < -.2 ? -.5 : 1), idle = (1 - mv) * (1 - tip), W = Math.sin(t * .23 + st.n), sh = clamp(W * 2.2, -1, 1) * idle * (gun || cow || squat ? .25 : 1) * (1 - gw);
  const tilt = Math.cos((ph - duty / 2) * PI * 2) * mv * lerp(.05, .035, rn) * (1 + (G.arm.x < .15 ? .7 : 0)) + sh * .05, hx = lean * .55 + cow * .25 + squat * 1.1 + gw * .05 + kl * .45 + (pk ? pk[3] * .35 * pe : 0), yaw = -C * mv * lerp(.1, .17, rn) * dir[1] + sh * .05 - gst * .42 + (pk ? pk[1] * pe : 0) + kw, pz = (pk ? Math.max(-.03, pe * .085) : 0) + gst * .01 + (kc ? Math.sin(clamp((kp - .2) / .6) * PI) * .05 : 0); let gl = 0, gr = 0;
  if (u.gnd && !cow) { gl = u.gnd(.1, 0); gr = u.gnd(-.1, 0); u.gl = lerp(u.gl || 0, clamp(gl, -.25, .25), 1 - Math.exp(-12 * dt)); u.gr = lerp(u.gr || 0, clamp(gr, -.25, .25), 1 - Math.exp(-12 * dt)); } else u.gl = u.gr = 0;
  const low = Math.min(0, u.gl, u.gr) * (1 - rn), hy = HY - drop + bob - Math.abs(sh) * .006 + low; pelvis(sway + sh * .035 * (1 - cow) + (kc ? .05 * Math.sin(kp * PI) : 0), hy, pz); R(0, hx, yaw, bank + tilt);
  for (const s of [1, -1]) {
    const p = (ph + (s > 0 ? 0 : .5)) % 1; let z, lift = 0, pt, toe = 0;
    if (p < duty) { const k = p / duty; z = step * (.5 - k); pt = k < .16 ? lerp(-.34 * (1 - rn), 0, smooth(0, .16, k)) : k > .5 ? smooth(.5, 1, k) * lerp(.62, .9, rn) : 0; toe = -pt * .75 * smooth(.5, .8, k); }
    else { const k = (p - duty) / (1 - duty); z = step * (-.5 + k * k * (3 - 2 * k)) + Math.sin(k * PI) * rn * .06; lift = Math.sin(PI * k ** lerp(.82, .72, rn)) * lerp(.07, curve(v, [[3, .2], [5, .33], [7.2, .48]]), rn) * KL; pt = lerp(lerp(.62, .9, rn), -.34 * (1 - rn), smooth(0, .75, k)) + Math.sin(k * PI) * .4 * rn; toe = -.45 * (1 - smooth(0, .35, k)); }
    z = (z - step * .1 * rn) * mv; if (tip) { const k = (p * 2) % 2; if (k > 1) { lift += Math.sin((k - 1) * PI) * .05 * tip; } } pt *= mv * (dir[1] < -.2 ? -.5 : 1 - side * .6); toe *= mv; lift = lift * mv + (tip ? Math.max(0, Math.sin((p - .5) * PI * 2)) * .055 * tip : 0);
    const sta = idle * (aim ? .15 : lerp(.03, .19, gw)) + (squat ? .14 : 0), rel = idle * Math.max(0, -sh * s), fz = z * dir[1] + s * sta + rel * .1 + (cow ? s * .16 : 0), fx0 = z * dir[0] + s * (G.leg.x * -.12 * mv + idle * .005 + rel * .05 + cow * .05 + (aim ? .04 : 0) + gst * .035 + squat * .1), fx = fx0 + s * G.leg.x - b[0].position.x - s * G.leg.x * Math.cos(yaw), g = (s > 0 ? u.gl : u.gr) * (1 - rn * .7), heel = squat || cow ? (s < 0 ? .75 * (cow || squat * 1.9) : 0) : 0; pt += heel; toe -= heel * .8; let kz = -pz; if (s < 0) { if (pk) { const h = Math.max(0, pe) * (pk[0] < 0 ? .75 : .2); pt += h; toe -= h * .8; } else if (gst) { pt += gst * .2; toe -= gst * .16; } if (kc) { kz += key(kp, kc.z) * KL + sta * Math.sin(kp * PI); lift += Math.max(0, key(kp, kc.y)) * KL; pt = lerp(pt, key(kp, kc.t), Math.sin(kp * PI) ** .5); toe = lerp(toe, 0, Math.sin(kp * PI)); } }
    const ay = G.ank + g + lift + Math.max(0, Math.sin(pt)) * .135 * KL + Math.max(0, -Math.sin(pt)) * .055, jy = hy - .03 + s * Math.sin(bank + tilt) * G.leg.x, jz = s > 0 ? -Math.sin(yaw) * G.leg.x : Math.sin(yaw) * G.leg.x, dy = jy - ay, dz = fz + kz - jz, d = Math.hypot(dz, dy, fx), [a, k] = two(d, G.L1, G.L2), th = Math.atan2(dz, dy) + a, i = s > 0 ? 7 : 9, out = s * (.07 + idle * .06 + rel * .15 + cow * .1 + squat * .5 + gst * (s < 0 ? .5 : 0) - (s < 0 && pk && pk[0] < 0 ? Math.max(0, pe) * .4 : 0)) * (s < 0 && kc ? 1 - Math.sin(kp * PI) : 1);
    // kalça dönüşünü geri al, bacağı gövde uzayında kur
    v1.set(fx, -dy, dz).normalize(); q2.setFromUnitVectors(DN, v1); q3.setFromAxisAngle(v1, -out); q4.setFromAxisAngle(X, -a); q3.multiply(q2).multiply(q4); q5.copy(b[0].quaternion).invert().multiply(q3); b[i].quaternion.slerp(q5, q); b[i + 1].quaternion.slerp(q4.setFromAxisAngle(X, k), q);
    q5.copy(b[0].quaternion).multiply(b[i].quaternion).multiply(b[i + 1].quaternion).invert(); eul(q1, pt, out, 0); q5.multiply(q1); b[s > 0 ? 11 : 12].quaternion.slerp(q5, q); R(s > 0 ? 19 : 20, clamp(toe, -.9, .2));
  }
  /* gövde, baş, kollar */
  const br = Math.sin(t * 1.7) * .02 * (1 - mv * .5), look = (u.gz ?? Math.sin(t * .43) * Math.sin(t * .29 + 2) * .6) * (idle * .9 + mv * .35) * (gun ? .3 : 1), pitch = aim ? clamp(u.pitch || 0, -1, .9) : 0, fl = u.fl || 0; const cx = aim ? pitch * .45 - hx - u.kick * .05 : lean * .75 + br * .6 + cow * .75 + squat * .9 + (u.land || 0) * .5 - fl * .35 - (u.stag || 0) * (.2 + Math.sin(t * 9) * .05) + kl + gw * .13 + (pk ? pk[3] * pe : 0);
  const tw = gw || kc ? lerp(-yaw * 2.4, gst * .1 + (pk ? pk[2] * pe : 0) - kw * 1.5, Math.max(gw, kc ? 1 : 0)) : -yaw * 2.4 + fl * .5 * (u.hs || 1);
  spine(cx, aim ? -yaw : tw, -bank * .4 - tilt * 1.25); neck(aim ? pitch * .4 : -(hx + cx) * .85 + cow * .5 + (u.gp || 0) + Math.sin(t * .6) * .03 * idle, look * (1 - gw) + (aim ? 0 : gw || kc ? -(yaw + tw) * .92 : yaw * 1.3) + clamp(turn * .12, -.4, .4), tilt * .25);
  const amp = mv * lerp(.4, .8, rn) * st.a, el = lerp(.2 + st.e + mv * .14, 1.62, rn), ab = .16 + st.w + rn * .06 + side * .1, sr = br * .8 + rn * .03; clav(.15 - sr, .15 - sr, C * mv * lerp(.05, .14, rn) * 0);
  R(3, C * amp * dir[1] + .05 + rn * .12 + br - sh * .04, -.12 - rn * .15, ab + .15); R(5, -C * amp * dir[1] + .05 + rn * .12 + br + sh * .04, .12 + rn * .15, -ab - .15); R(4, -el + Math.cos(ph * PI * 2 + .5) * lerp(.14, .3, rn) * mv); R(6, -el - Math.cos(ph * PI * 2 + .5) * lerp(.14, .3, rn) * mv); loose(lerp(.26, .8, rn)); R(17, -.04 + C * .08 * mv, .42 - rn * .3, .05); R(18, -.04 - C * .08 * mv, -.42 + rn * .3, -.05);
  if (u.stag > .01) { const g = u.stag, w = Math.sin(t * 11) * .2; R(3, .25 * g - w, 0, .85 * g + .2); R(4, -.6 * g - .2); R(5, -.3, 0, -.4); R(6, -.8); chestInv(b); eul(qh, -2.3, -.2, -.7); reach(u, -1, toChest(v3.set(-.07, cp.y + G.off0.y + .1, .1).addScaledVector(v2.set(0, .35, 1).applyQuaternion(q2.copy(ci).invert()), .1)), -.7, qh, q * smooth(.2, .8, g)); neck(-.3 * g + Math.sin(t * 7) * .08 - fl * .25, Math.sin(t * 5.3) * .2 * g + fl * .65 * (u.hs || 0), .2 * g * (u.hs || 1)); }
  if (u.sars > .01) { // omuz yiyen: gövde itildiği yöne savrulur, kollar denge için açılır
    const a = u.sars, [x, z] = u.sy || [0, -1], w = Math.sin(t * 13) * .12 * a; R(1, .42 * a * z + cx * .45, tw * .4 + x * .15 * a, -.4 * a * x); R(13, .3 * a * z + cx * .55, tw * .6 + x * .2 * a, -.25 * a * x); neck(-.35 * a * z, 0, .25 * a * x); if (!gun) { R(3, -.55 * a - w, 0, .3 + .75 * a); R(5, -.55 * a + w, 0, -.3 - .75 * a); R(4, -.35 - .55 * a); R(6, -.35 - .55 * a); } }
  if (u.talk > 0 && !gun && !cow && pw == null && idle > .5) { const k = Math.min(1, u.talk) * idle, a = Math.sin(t * 2.1) * Math.sin(t * .9), c = Math.sin(t * 1.7 + 1); eul(qh, -1.5 + c * .15, 0, .9 + a * .2); reach(u, 1, v3.set(.17 + a * .05, .02 + a * .06, .3 + c * .04).add(G.off0), .55, qh, q * k * smooth(-.4, .3, Math.sin(t * .6))); eul(qh, -1.45 - c * .15, 0, -.9 + a * .2); reach(u, -1, v3.set(-.17 + c * .05, -.02 - a * .05, .28 + a * .05).add(G.off0), -.55, qh, q * k * smooth(-.6, .2, Math.sin(t * .47 + 2))); hand(1, .18); hand(-1, .2); }
  if (cow) { eul(qh, -2.6, .3, .5); reach(u, 1, hL.set(.13, .34 + Math.sin(t * 16) * .006, .04).add(G.off0), 1.1, qh, q); eul(qh, -2.6, -.3, -.5); reach(u, -1, hR.set(-.13, .34 + Math.sin(t * 16 + 1) * .006, .04).add(G.off0), -1.1, qh, q); hand(1, .3); hand(-1, .3); }
  if (kc) { const f = key(kp, [[0, 0], [.27, -.6], [.5, 1], [.7, .7], [1, 0]]), k = Math.sin(kp * PI) ** .6; R(3, -.35 * k - .75 * f, 0, .3 + .5 * k); R(5, -.1 * k + .85 * f, 0, -.3 - .55 * k); R(4, -.3 - .7 * k); R(6, -.3 - .65 * k); hand(1, .7); hand(-1, .7); }
  else if (gw > 0) { // gard: yumruklar çenede; vuran kol gövdeyle birlikte uzar, bilek düz kalır
    chestInv(b); const sy = cp.y + G.off0.y, ps = pk ? pk[0] : 0, k = q * (pk ? 1 : gw), e = Math.max(0, pe), bk = Math.max(0, -pe), bn = Math.sin(t * 5) * .008 * (1 - e);
    for (const s of [1, -1]) {
      v3.set(s > 0 ? .1 : -.13, sy + (s > 0 ? 0 : -.01) + bn, s > 0 ? .4 : .27); let tq = .42, ro = .35;
      if (s === ps) {
        if (u.pk === 2) { const a = lerp(1.25, -.15, clamp((pe + .28) / 1.28)); if (pw < .5) v3.lerp(v2.set(Math.sin(a) * .46 + .02, sy + .12, .14 + Math.cos(a) * .45), clamp(pw / .14)); else v3.lerp(v2.set(-.05, sy + .12, .58), e); tq = lerp(.42, 1.45, clamp(pw < .5 ? pw / .14 : e)); ro = lerp(.35, .9, e); }
        else if (u.pk === 3) { if (pw < .4) { const g = clamp((pe + .28) / 1.28), o = clamp(pw / .15); v3.lerp(v2.set(-.16 + .13 * g, sy - .34 + .6 * g, .2 + .26 * Math.sin(Math.min(1, g * 1.15) * PI * .5)), o); } else v3.lerp(v2.set(-.03, sy + .26, .46), e); tq = .2; ro = lerp(.35, -1.2, e); }
        else { v3.z -= bk * .32; v3.y -= bk * .1; v3.x += s * bk * .12; v3.lerp(v2.set(s * .015, sy + .09, 1), e); tq = lerp(.42, .85, e); ro = lerp(.35, 1.3, e); }
      } else { v3.z -= e * .07; v3.y += e * .03; }
      toChest(v3); reach(u, s, v3, s * tq, null, k); b[s > 0 ? 17 : 18].quaternion.slerp(eul(q1, 0, -s * ro, 0), k); b[s > 0 ? 21 : 22].quaternion.slerp(eul(q1, 0, -s * ro * .55, 0), k); hand(s, lerp(.3, 1, gw));
    }
  }
  if (!gun) return;
  const m = u.gm, rel = u.reload || 0, rw = rel > 0 ? Math.sin(Math.min(1, rel) * PI) : 0, ar = G.ar;
  if (gun.long || aim) {
    const k = u.kick;
    if (aim) { eul(qg, pitch * .55 - k * .16 - rw * .35, 0, 0); gp.fromArray(gun.at); gp.y += Math.sin(t * 1.7) * .003 - .39 + (gun.long ? .035 : .035); gp.z -= k * .07; if (!gun.long) { gp.x = -.02; gp.z = .5 * ar; } gp.applyQuaternion(eul(q2, pitch * .55, 0, 0)); }
    else { eul(qg, .55 - rn * .75 - rw * .3, .95 - rn * .1 + C * .1 * mv, .1); gp.set(-.12 + C * .02 * mv, -.25 + rn * .05 + Math.abs(C) * .015 * mv, .22 + .02 * mv * C); }
    gp.add(G.off0); m.quaternion.slerp(qg, q); m.position.lerp(gp, q); holdR(u, m, 1, -.45); hand(-1, .95, .95, .72);
    if (gun.long) { hL.fromArray(gun.sup); hL.x += .02; hL.y -= .045; hL.z -= .065; qh.copy(m.quaternion).multiply(under); } else { hL.set(.05, -.035, -.085); qh.copy(m.quaternion).multiply(GRIP); }
    hL.applyQuaternion(m.quaternion).add(m.position); if (rw) hL.lerp(v2.set(.16, -.38, .14).add(G.off0), rw); reach(u, 1, hL, .5, qh, 1); hand(1, gun.long ? .62 : .85); if (aim) neck(pitch * .4, gun.long ? -.06 : 0, gun.long ? -.14 : 0);
  } else { // tabanca elde sallanır
    hand(-1, .95, .95, .25); if (rw) { eul(qh, -1.2, .2, .1); reach(u, -1, hR.set(-.08, -.16, .27).add(G.off0), -.3, qh, Math.min(1, rw * 1.5)); eul(qh, -1.7, 0, .5); reach(u, 1, hL.set(.05, -.24, .25).add(G.off0), .4, qh, Math.min(1, rw * 1.5)); }
    if (u.atis != null) { const k = u.atis, a = smooth(0, .34, k), f = smooth(.38, .58, k), e = 1 - smooth(.68, 1, k); v3.set(-.2, .2 * a, -.12 * a).lerp(v2.set(-.05, .26, .52), f).lerp(v1.set(.02, -.2, .36), smooth(.56, .78, k)).add(G.off0); reach(u, -1, v3, lerp(-.9, -.2, f), null, e * Math.min(1, k * 8)); R(13, .05, lerp(-.45 * a, .5, f) * e, 0); m.visible = k < .46 || k > .9; } else m.visible = true;
    q2.copy(b[16].quaternion).multiply(b[5].quaternion).multiply(b[6].quaternion).multiply(b[18].quaternion); v1.copy(FIST).applyQuaternion(b[18].quaternion).add(b[18].position).applyQuaternion(b[6].quaternion).add(b[6].position).applyQuaternion(b[5].quaternion).add(b[5].position).applyQuaternion(b[16].quaternion).add(b[16].position); m.position.lerp(v1, Math.max(q, .5)); m.quaternion.slerp(q2.multiply(q3.copy(GRIP).invert()), Math.max(q, .5));
  }
}
const FIST = V(.032, -.078, .012); // bilekten kabzaya, el uzayında
function holdR(u, m, q, tw) { qh.copy(m.quaternion).multiply(GRIP); hR.copy(FIST).applyQuaternion(qh).negate().add(m.position); reach(u, -1, hR, tw, qh, q); }
// göğüs uzayına çevirme (kalça merkezli noktadan)
const ci = Q(), cp = V(); function chestInv(b) { ci.copy(b[0].quaternion); cp.set(0, 0, 0).add(v1.copy(b[1].position).applyQuaternion(ci)); ci.multiply(b[1].quaternion); cp.add(v1.copy(b[13].position).applyQuaternion(ci)); ci.multiply(b[13].quaternion).invert(); }
const toChest = p => p.sub(cp).applyQuaternion(ci);
// bileği göğüs uzayındaki noktaya götürür; hq verilirse eli o yöne çevirir, önkolu da büker
function reach(u, s, to, tw, hq, q) {
  const b = u.bones, G = u.rig, L = s > 0, i = L ? 3 : 5, c = L ? 15 : 16, h = L ? 17 : 18, w = L ? 21 : 22; if (q <= 0) return;
  v1.copy(b[i].position).applyQuaternion(b[c].quaternion).add(b[c].position); v2.copy(to).sub(v1); let d = v2.length(); const over = clamp((d - (G.A1 + G.A2) * .93) / .1); if (over) { eul(q1, 0, -s * .38 * over, s * clamp(v2.y, -.3, .4) * .8); b[c].quaternion.slerp(q1, q); v1.copy(b[i].position).applyQuaternion(b[c].quaternion).add(b[c].position); v2.copy(to).sub(v1); d = v2.length(); }
  const [a, e] = two(d, G.A1, G.A2); v2.divideScalar(d || 1); q2.setFromUnitVectors(DN, v2); q3.setFromAxisAngle(v2, tw); q4.setFromAxisAngle(X, a); q3.multiply(q2).multiply(q4); q5.copy(b[c].quaternion).invert().multiply(q3); b[i].quaternion.slerp(q5, q); b[i + 1].quaternion.slerp(q4.setFromAxisAngle(X, -e), q);
  if (!hq) return; q5.copy(b[c].quaternion).multiply(b[i].quaternion).multiply(b[i + 1].quaternion).invert().multiply(hq); b[h].quaternion.slerp(q5, q); qw.set(0, b[h].quaternion.y, 0, b[h].quaternion.w); if (qw.w < 0) { qw.y *= -1; qw.w *= -1; } qw.normalize(); b[w].quaternion.slerpQuaternions(I0, qw, .55);
}
// yüz: göz kırpma, konuşma, bakış
function face(u, dt, t) {
  const F = u.fu.uFace.value, b = u.bones; u.bk = (u.bk ?? 2) - dt; if (u.bk < 0) u.bk = 1.6 + Math.random() * 4; const k = u.bk < .17 ? Math.sin(u.bk / .17 * PI) : 0, dead = u.mode === 'fall1' || u.dead; F.x = dead ? .9 : Math.min(1, k * 1.15 + (u.fl || 0) * .8 + (u.aim ? .12 : .04));
  u.talk = Math.max(0, (u.talk || 0) - dt); const m = u.talk > 0 ? Math.max(0, Math.sin(t * 17) * .5 + Math.sin(t * 11.3) * .45 + .25) * (Math.sin(t * 3.1) > -.75 ? 1 : 0) : (u.pant || 0) * .3 + (u.scream || 0); F.y = lerp(F.y, Math.min(1.1, m), 1 - Math.exp(-28 * dt)); u.scream = Math.max(0, (u.scream || 0) - dt * .5); F.z = lerp(F.z, u.smile || 0, 1 - Math.exp(-4 * dt));
  u.sq = (u.sq ?? 0) - dt; if (u.sq < 0) { u.sq = .5 + Math.random() * 2.2; u.ex = (Math.random() - .5) * .3; u.ey = (Math.random() - .5) * .12; } const gx = clamp((u.gx ?? 0) + (u.ex || 0), -.5, .5); for (const i of [36, 37]) b[i].quaternion.slerp(eul(q1, u.ey || 0, gx, 0), 1 - Math.exp(-40 * dt));
}
function setGun(o, k) { const u = o.userData; if (u.gk === k) return; u.gk = k; if (u.gm) u.gm.removeFromParent(); u.gm = null; if (k) { u.gm = gunMesh(k); u.gm.position.set(-.2, -.3, .1).add(u.rig.off0); u.bones[13].add(u.gm); } }
