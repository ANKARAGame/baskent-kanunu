// Serbest gezerken yapılacaklar: üç yarış, iki dolmuş hattı, paket işi ve şehre saklanmış güneş kursları.
// K: missions.js'teki ortak görev araçları (defter.js ile aynı)
import { T, hyp, clamp, pick, Geo, mat4, PI } from './util.js';
import { world, ground, district } from './world.js';
import { legs, at, pickToward } from './harita.js';
import { kar } from './kis.js';
import { G, navDrive, setStars, spawnPed } from './sim.js';

export const YARIS = [
  { id: 'y1', name: 'Bulvar Yarışı', yer: 'Ulus', varis: 'Kavaklıdere', son: [886, 2358], hiz: 27, odul: [2500, 1000, 400] },
  { id: 'y2', name: 'Söğütözü Yarışı', yer: 'Söğütözü', varis: 'Mustafa Kemal Mahallesi', son: [-7000, 1150], hiz: 28, odul: [3000, 1200, 500] },
  { id: 'y3', name: 'Dikmen İnişi', yer: 'Dikmen', varis: 'Balgat', son: [-2560, 2350], hiz: 26, odul: [3500, 1400, 600] }];
export const HAT = [
  { id: 'h1', name: 'Kızılay–Abidinpaşa Dolmuşu', yer: 'Kızılay', varis: 'Abidinpaşa', son: [3580, -200] },
  { id: 'h2', name: 'Ulus–Aydınlıkevler Dolmuşu', yer: 'Ulus', varis: 'Aydınlıkevler', son: [2200, -3642] }];
// saklı güneş kursları: yoldan yürünerek ulaşılan, araba yolundan uzak açık noktalar
const KURS = [['Güvenpark', 484.5, 831.5], ['Sakarya', 660.5, 318.8], ['Kocatepe', 1077.6, 905.3], ['Kültür', 769.9, 651.1], ['Abdi İpekçi Parkı', 773.9, -183.9], ['Kurtuluş Parkı', 1377.1, -20.6], ['Gençlik Parkı', 213.6, -1116.1], ['Ulus', 586.7, -1750.1], ['Hacı Bayram', 891.9, -2051.6], ['Ankara Kalesi', 1458.5, -1663.4], ['Hamamönü', 1572.2, -890.1], ['Cebeci', 2322, -513.5], ['50. Yıl Parkı', 2404.8, 154.2], ['Ulucanlar', 2085.6, -1196.1], ['Dışkapı', 1121.3, -3175.9], ['Aydınlıkevler', 2500.4, -3864.5], ['Akköprü', -1216.3, -2725], ['Gazi Mahallesi', -2836.1, -2113.4], ['Ankara Garı', -337.6, -1059.5], ['Anıttepe', -643.3, -686.6], ['Beşevler', -2244.8, -793.4], ['Bahçelievler', -1973.3, -41.8], ['AŞTİ', -2959.4, 848.8], ['Söğütözü', -3575, 1524.8], ['Mustafa Kemal Mahallesi', -7016.3, 1247.5], ['100. Yıl', -3854.2, 3202.7], ['Öveçler', -1715.3, 3407.9], ['Dikmen Vadisi', -143.9, 4461.9], ['Atakule', 744.3, 4356.6], ['Kuğulu Park', 935.9, 2705.7]].map(([yer, x, z], i) => ({ i, yer, x, z }));
export const KURS_N = KURS.length, kurslar = new Set();
export const kalanlar = () => KURS.filter(k => !kurslar.has(k.i)).map(k => k.yer);
const KURS_PARA = 250, ODUL = { 10: 1500, 20: 3000, [KURS_N]: 10000 };

export function serbest(K) {
  const { S, P, dist, keep, fail, say, talk, reach, guard, enterCar, putCar, by, park, road, karPay, curb } = K;

  // s'den hedefe giden yol üzerinde yaklaşık her `ara` metrede bir nokta; köprü, altgeçit ve kısa parçalar atlanır
  function yolBoyu(s, hedef, ara) {
    const r = [], ekle = (e, d, t) => { const c = at(e, 1, t), hx = c.dx * d, hz = c.dz * d, off = e.w - (e.w > 4.6 ? 2.6 : 2); r.push({ mx: c.x, mz: c.z, x: c.x - hz * off, z: c.z + hx * off, hx, hz, ox: -hz, oz: hx, gap: e.w - off, h: Math.atan2(hx, hz) }); };
    let git = 0, son = null; for (const { e, d, a, b } of legs(s.x, s.z, s.h, ...hedef)) { const l = Math.abs(b - a), uygun = !e.k && e.c !== 'service' && l > 45; let u = 0; if (uygun) { while (git + l - u - 20 > ara) { u = Math.max(u + (ara - git), u + 20); if (u > l - 20) break; ekle(e, d, a + (b > a ? u : -u)); git = 0; } son = [e, d, b > a ? b - 5 : b + 5]; } git += l - u; }
    if (son) { if (git < ara * .4 && r.length) r.pop(); ekle(...son); } return r;
  }
  // çarpma ve sert manevra: bir karede hızın frenden fazla değişmesi
  const sarsinti = c => { let vx = c.vx, vz = c.vz; return () => { const d = hyp(c.vx - vx, c.vz - vz) - 24 * G.dt; vx = c.vx; vz = c.vz; return d; }; };
  const sure = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  const yaris = y => ({ ...y, at: y.id, by: 'Yarış', harf: 'Y', yan: true, *run() {
    const s = world.spots[y.id], route = yolBoyu(s, y.son, 380).map(q => ({ x: q.mx, z: q.mz })), N = route.length;
    yield* say(['Yarışçı', `Bitiş: ${y.varis}. İlk üçe para var, birinciye ₺${y.odul[0].toLocaleString('tr-TR')}.`]); G.noCops = true; setStars(0);
    if (!P().car) { const c = park('sport', s, 13, '#e8a72c'); talk('Yarışçı', 'Araban yoksa turuncu Lodos’u al.'); while (!P().car) { S.target = c; S.objective = 'Yarışacağın arabaya bin'; yield; } }
    yield* reach(s, 'Başlangıç çizgisine gel', { r: 7, slow: true }); if (!P().car) yield* enterCar(park('sport', s, 13, '#e8a72c'), 'Turuncu Lodos’a bin');
    const me = P().car; [me.x, me.z] = by(s, 0, -.6); me.h = s.h; me.vx = me.vz = 0; keep(me); me.hp = Math.max(me.hp, 80); me.god = true; me.cp = 0;
    const R = [['#c8392b', 0], ['#f0ede6', -1.5], ['#2c6e8f', -3]].map(([renk, v], k) => { const q = putCar('sport', ...by(s, -8 - k * 6.5, k % 2 ? .4 : -1), s.h, renk); q.driver = 'npc'; q.lock = q.god = true; q.k = 0; q.ai = (o, dt) => {
      if (!o.go || o.k >= N) { o.thr = 0; o.hb = true; return; } const n = route[o.k]; if (hyp(o.x - n.x, o.z - n.z) < 22) { o.k++; if (o.nav) o.nav.nx = null; if (o.k >= N) { o.fin = G.time; return; } }
      // önde giden rakip biraz yavaşlar, geride kalan hızlanır
      const fark = o.k - me.cp; navDrive(o, { speed: y.hiz + v + (fark > 0 ? -5 : fark < 0 ? 6 : 0), cap: 1, corner: 8.5, pick: pickToward(route[o.k].x, route[o.k].z) }, dt); }; return q; });
    for (const n of ['3', '2', '1']) { K.ui.count(n); G.sfx('beep'); for (let t = 1; t > 0; t -= G.dt) { me.vx = me.vz = 0; yield; } } K.ui.count('BAŞLA!'); G.sfx('go'); for (const q of R) q.go = true; const t0 = G.time; S.krono = true;
    while (me.cp < N) {
      const n = route[me.cp], t = G.time - t0; S.timer = t; S.target = n; const pos = 1 + R.filter(q => q.k > me.cp || (q.k === me.cp && hyp(q.x - n.x, q.z - n.z) < dist(n))).length;
      if (P().car && P().car !== me) { me.god = false; fail('Yarış arabanı değiştirdin'); } S.objective = P().car ? `Kontrol noktası ${me.cp + 1}/${N}, sıra ${pos}/4` : 'Arabana dön'; if (!P().car) S.target = me; else if (dist(n) < 22) { me.cp++; P().hp = Math.max(P().hp, 70); G.sfx('beep'); } if (t > 90 + N * 40 || R.every(q => q.fin && G.time - q.fin > 25)) fail('Yarış bitti, geride kaldın'); yield;
    }
    const t = G.time - t0, sira = 1 + R.filter(q => q.fin).length; if (sira > 3) fail('Yarışı sonuncu bitirdin'); K.ui.bonus = y.odul[sira - 1]; S.sonuc = `${sira}. oldun, ${sure(t)}`; G.emit('yaris', y.id, sira, t);
  } });

  const hat = h => ({ ...h, at: h.id, by: 'Dolmuş hattı', harf: 'D', yan: true, *run() {
    const s = world.spots[h.id], D = yolBoyu(s, h.son, 620); let c = P().car?.type === 'dolmus' ? P().car : null;
    yield* say(['Kâhya', `Hat ${h.varis}’a kadar ${D.length} durak. Yumuşak sür, yolcu memnunsa bahşiş bırakır.`]); if (!c) { c = park('dolmus', s, 12); yield* enterCar(c, 'Dolmuşa bin'); } else keep(c);
    G.noCops = true; setStars(0); let ici = 0, kasa = 0, top = 0, memnun = 100, o = s, uy = 0; const vur = sarsinti(c);
    for (let i = -1; i < D.length; i++) {
      const son = i === D.length - 1, d = i < 0 ? s : D[i], bek = son ? [] : [3, 4.2, 5.4, 6.6].slice(0, 1 + (Math.random() * 4 | 0)).map(a => { const [x, z] = by(d, a, d.gap + 1.4), q = keep(spawnPed(x, z, null, true)); q.h = Math.atan2(-d.ox, -d.oz); return q; });
      if (i >= 0) {
        S.timer = (16 + road(o, d) / 8) * karPay(); const g = reach(d, son ? `Son durak: ${h.varis}` : `Durak ${i + 1}/${D.length}: ${district(d.x, d.z) || h.varis}`, { car: c, r: 9, slow: true });
        while (!g.next().done) { S.timer = Math.max(0, S.timer - G.dt); if (!S.timer) memnun -= G.dt * 2; uy -= G.dt; const k = vur(); if (k > 3) { memnun -= Math.min(12, 2 + k); if (uy <= 0) { uy = 4; talk('Yolcu', pick(['Kaptan, yavaş!', 'Ayakta yolcu var, dikkat et!', 'Düşüyordum az kalsın!'])); } } S.extra = { label: `Memnuniyet, kasa ₺${kasa}`, v: clamp(memnun / 100) }; if (memnun <= 0) fail('Yolcular dolmuştan indi'); yield; }
      }
      S.timer = null; S.target = null; const inen = son ? ici : Math.random() * (ici / 2 + 1) | 0; S.objective = son ? 'Yolcular iniyor' : 'Yolcular biniyor'; ici -= inen; if (inen) { G.sfx('door', c); for (let t = .7; t > 0; t -= G.dt) { guard(c); yield; } }
      for (const q of bek) { for (let t = .6; t > 0; t -= G.dt) { guard(c); yield; } q.remove(); ici++; top++; kasa += 60; G.sfx('cash'); } vur(); o = d;
    }
    const bah = Math.round(memnun / 100 * (500 + top * 15) / 10) * 10; K.ui.bonus = kasa + bah; S.sonuc = `${top} yolcu, bahşiş ₺${bah}`; G.emit('dolmus', h.id, top, kasa + bah, memnun);
  } });

  const ADET = 5, kargo = { id: 'kargo', name: 'Paket İşi', yer: 'Kolej', at: 'kargo', by: 'Kurye', harf: 'K', yan: true, *run() {
    const s = world.spots.kargo; yield* say(['Kurye', `${ADET} paket, ${ADET} adres. İstediğin araçla dağıt, erken gidene fazlası var.`]); if (!P().car) park('van', s, 12, '#e88a1a'); G.noCops = true; setStars(0); let para = 0, tam = 0;
    for (let i = 0; i < ADET; i++) {
      const a = curb(260, 800), ped = keep(spawnPed(a.px, a.pz, null, true)); ped.h = Math.atan2(a.x - a.px, a.z - a.pz); const yol = road(P(), a); S.timer = (20 + yol / 11) * karPay(); let gec = false;
      const g = reach(a, `Paketi teslim et: ${i + 1}/${ADET}, ${district(a.x, a.z) || 'adres'}`, { r: 7, slow: true }); while (!g.next().done) { S.timer = Math.max(0, S.timer - G.dt); if (!S.timer && !gec) { gec = true; talk('Kurye', 'Süre doldu, bu paketin parası yarıya indi.'); } if (!P().car && dist(a) > 60) S.objective = `Paket ${i + 1}/${ADET}: bir arabaya bin`; else S.objective = `Paketi teslim et: ${i + 1}/${ADET}, ${district(a.x, a.z) || 'adres'}`; yield; }
      const p = Math.round((80 + yol * .22) * (gec ? .5 : 1) + S.timer * 3); para += p; if (!gec) tam++; G.sfx('cash'); K.ui.toast(`Teslim edildi: ₺${p}`, 3); talk('Müşteri', gec ? 'Yemek saatinden önce gelir sanıyordum.' : pick(['Eline sağlık, tam vaktinde.', 'Hızlı geldin, sağ ol!', 'Ben de seni bekliyordum.'])); ped.stay = false; G.emit('paket', !gec);
    }
    S.timer = null; K.ui.bonus = para; S.sonuc = `${tam}/${ADET} zamanında`; G.emit('kurye', tam === ADET, para);
  } };
  return [...YARIS.map(yaris), ...HAT.map(hat), kargo];
}

/* ---------- güneş kursları ---------- */
let geo, mal, uyari = -1; const MESH = new Map();
function kursGeo() { // Hitit güneş kursunu andıran sade biçim: halka, içinde kafes, çevresinde ışınlar
  const g = new Geo(), c = '#d99a2b'; g.add(new T.TorusGeometry(.42, .055, 8, 28), mat4(0, 0, 0), c); for (let i = -2; i <= 2; i++) { const l = Math.sqrt(.42 ** 2 - (i * .15) ** 2) * 2; g.add(new T.CylinderGeometry(.018, .018, l, 6), mat4(i * .15, 0, 0), c); g.add(new T.CylinderGeometry(.018, .018, l, 6), mat4(0, i * .15, 0, 0, 0, PI / 2), c); }
  for (let i = 0; i < 9; i++) { const a = -PI * .12 + i * PI * 1.24 / 8; g.add(new T.CylinderGeometry(.012, .03, .16, 6), mat4(Math.cos(a) * .53, Math.sin(a) * .53, 0, 0, 0, a - PI / 2), c); g.add(new T.SphereGeometry(.045, 8, 6), mat4(Math.cos(a) * .63, Math.sin(a) * .63, 0), c); } for (const q of [-1, 1]) g.add(new T.CylinderGeometry(.03, .04, .3, 6), mat4(q * .2, -.53, 0, 0, 0, q * .5), c); return g.build();
}
export const yakinKurs = r => { const P = G.player; return KURS.filter(k => !kurslar.has(k.i) && hyp(k.x - P.x, k.z - P.z) < r); };
export function kursStep(toast) {
  const P = G.player, V = yakinKurs(160); for (const [i, m] of MESH) if (kurslar.has(i) || !V.some(k => k.i === i)) { G.scene.remove(m); MESH.delete(i); }
  for (const k of V) {
    let m = MESH.get(k.i); if (!m) { geo ||= kursGeo(); mal ||= kar(new T.MeshStandardMaterial({ vertexColors: true, metalness: .75, roughness: .32, emissive: '#c47a12', emissiveIntensity: .45 }), 1); m = new T.Mesh(geo, mal); m.castShadow = true; G.scene.add(m); MESH.set(k.i, m); }
    const y = ground(k.x, k.z), d = hyp(k.x - P.x, k.z - P.z); m.position.set(k.x, y + 1.15 + Math.sin(G.time * 2) * .08, k.z); m.rotation.y = G.time * 1.6; if (d < 40 && uyari !== k.i) { uyari = k.i; G.sfx('tink', P); }
    if (d < (P.car ? 3 : 1.6) && Math.abs(P.y - y) < 2.5 && !P.dead) { kurslar.add(k.i); const n = kurslar.size, o = ODUL[n] || 0; G.money += KURS_PARA + o; G.sfx('win'); toast(`Güneş kursu ${n}/${KURS_N}: +₺${(KURS_PARA + o).toLocaleString('tr-TR')}${o ? (n === KURS_N ? '. Hepsini buldun!' : '. Koleksiyon ödülü dahil!') : ''}`, 5); G.emit('kurs', n); G.emit('save'); }
  }
}
