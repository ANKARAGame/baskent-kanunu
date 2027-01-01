// Görevler: her görev adım adım ilerleyen bir üreteç (generator)
import { KAR, kar } from './kis.js';
import { T, clamp, hyp, PI, pick, angDiff } from './util.js';
import { world, ground, hit } from './world.js';
import { N, at, lanes, endOf, cls, inMap, edgesNear, route as way } from './harita.js';
import { OUTFIT } from './models.js';
import { ready } from './insan.js';
import { yol } from './yol.js';
import { defter } from './defter.js';
import { serbest } from './serbest.js';
import { G, Car, navDrive, pickToward, pickRandom, spawnPed, setStars, ease, puff } from './sim.js';

class Fail extends Error { }
const fail = m => { throw new Fail(m); };
export const S = { active: null, gen: null, objective: '', target: null, timer: null, extra: '', say: null, done: new Set(), blips: [], fare: null };
let beacon, temp = [], ui, npcs = {};
const P = () => G.player, dist = p => hyp(p.x - P().x, p.z - P().z), keep = o => (temp.push(o), o);

function* say(...lines) { for (const [who, text] of lines) { S.say = { who, text }; let t = 1.4 + text.length * .052; mouth(who, t - .5); ui.skip = false; while (t > 0 && !ui.skip) { t -= G.dt; yield; } } S.say = null; }
const WHO = { Selin: 'selin', 'Rıza': 'riza', Kaan: 'kaan', 'Nazlı': 'nazli', 'Kâzım Usta': 'kazim', 'Hasan Kaptan': 'hasan', 'Yıldız': 'yildiz' }; const mouth = (who, t) => { const n = npcs[WHO[who]], o = who === 'Deniz' ? P().o : n?.o; if (o) o.userData.talk = t; };
function talk(who, text) { mouth(who, 1.4 + text.length * .05); S.say = { who, text, t: 2 + text.length * .055 }; }
function* wait(s) { while (s > 0) { s -= G.dt; yield; } }
function* reach(p, text, { r = 6, car = null, slow = false, foot = false } = {}) {
  S.objective = text; for (;;) { S.target = p; if (car) { guard(car); if (P().car !== car) { S.target = car; S.objective = 'Araca geri dön'; yield; continue; } S.objective = text; } if (dist(p) < r && (!slow || !P().car || P().car.speed < 3) && (!foot || !P().car)) break; yield; } S.target = null;
}
const guard = c => { if (c.dead || c.burn) fail('Araç yok edildi'); if (c.sink) fail('Araç yok edildi'); };
// karda süreli işlere pay
const karPay = () => KAR.x ? 1.35 : 1;
// yoldan gidilecek uzunluk
const road = (a, b) => { const r = way(a.x, a.z, a.h ?? 0, b.x, b.z); let l = 0; for (let i = 1; i < r.length; i++) l += hyp(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); return l; };
function* enterCar(c, text) { S.objective = text; while (P().car !== c) { guard(c); S.target = c; yield; } S.target = null; }
function* lose(text = 'Polisten kurtul') { S.objective = text; S.target = null; while (G.stars > 0) yield; }
function putCar(type, x, z, h, color) { for (const c of [...G.cars]) if (c !== P().car && hyp(c.x - x, c.z - z) < 6) { if (c.officer) c.officer.remove(); c.remove(); } const c = keep(new Car(type, x, z, h, color)); c.keep = true; return c; }
// görev yerinin önünde: yol boyunca a metre ileri, kaldırıma doğru o metre
const by = (s, a, o) => [s.x + s.hx * a + s.ox * o, s.z + s.hz * a + s.oz * o];
const park = (type, s, a, color) => putCar(type, ...by(s, a, .9), s.h, color);
// oyuncudan kaçan arabanın sürüşü: uzaklaşınca yavaşlar ki yetişilebilsin
const kacak = hiz => (q, dt) => { const d = dist(q); navDrive(q, { speed: d > 130 ? 8 : d > 70 ? 14 : hiz, cap: 1, corner: 7.5, pick: n => { let b = null, bs = -1e9; for (let k = 0; k < 6; k++) { const o = pickRandom(n), m = endOf(o), v = hyp(m.x - P().x, m.z - P().z) + Math.random() * 90 - (m.out.length < 2 ? 500 : 0) - (o.e.c === 'service' ? 300 : 0); if (v > bs) { bs = v; b = o; } } return b; } }, dt); };
// kavşağa en yakın düğüm
const node = (x, z) => { let b = null, bd = 1e9; for (const n of N) { const d = hyp(n.x - x, n.z - z) + (n.out.length < 3 ? 60 : 0); if (d < bd) { bd = d; b = n; } } return { x: b.x, z: b.z, i: b.i }; };

// silah ve cephane satılan yerler: Kolej yakını, Kızılay, Ulus, Bahçelievler, Kavaklıdere, Dikmen
export const AV = ['av', 'av2', 'av3', 'av4', 'av5', 'av6'];
// yarış turu: Meşrutiyet, Mithatpaşa, Ziya Gökalp, iki kez
const LAP = [[1008, 787], [940, 623], [878, 482], [747, 525], [760, 870], [870, 835]], ROUTE = [...LAP, ...LAP];

export const LIST = [
  { id: 'm1', name: 'Eski Dost', at: 'kafe', who: 'selin', by: 'Selin', pay: 500, *run() {
    const s = world.spots, c = park('klasik', s.kafe, -12, '#d8412f');
    yield* say(['Selin', 'Deniz! Döndüğünü duymuştum. Ankara seni özledi.'], ['Deniz', 'Şehir değil de, borçlular özlemiştir.'], ['Selin', 'Rıza Baba seni soruyor. Kapıdaki kırmızı Kırlangıç onun, tamirhaneye götür.']);
    yield* enterCar(c, 'Kırmızı Kırlangıç’a bin'); talk('Selin', 'Fazla hırpalama, Rıza o arabaya gözü gibi bakar!');
    yield* reach(s.garaj, 'Arabayı Rıza Oto Tamir’e götür', { car: c, slow: true }); yield* say(['Rıza', c.hp > 75 ? 'Tek çizik yok. Hâlâ iyi kullanıyorsun evlat.' : 'Ah be evlat, bu araba sana ne yaptı?'], ['Rıza', 'Senin gibi bir şoföre işim çok. Hazır olunca uğra.']);
  } },
  { id: 'm2', name: 'Acele Paket', at: 'garaj', who: 'riza', by: 'Rıza', pay: 1000, *run() {
    const s = world.spots, c = park('van', s.garaj, 11, '#f0ede6'), drops = [[s.boya1, 'Kaporta Boya'], [s.hastane, 'Hastane'], [s.karakol, 'Polis merkezi'], [s.otel, 'Otel Sarıkuş']];
    yield* say(['Rıza', 'Dört paket, dört adres. İçinde yedek parça var, başka bir şey sorma.'], ['Deniz', 'Bir tanesi polis merkezine gidiyor.'], ['Rıza', 'Onların arabaları da bozuluyor evlat. Kervan’a atla!']);
    yield* enterCar(c, 'Beyaz Kervan’a bin'); c.tough = .55; G.noCops = true; setStars(0); S.timer = (18 + road(s.garaj, s.boya1) / 10) * karPay(); let k = 0; for (const [p, n] of drops) { k++; const g = reach(p, `Paketi teslim et: ${n} (${k}/4)`, { car: c, r: 7, slow: true }); while (!g.next().done) { S.timer -= G.dt; if (S.timer <= 0) fail('Süre doldu'); yield; } S.timer += k < 4 ? (8 + road(p, drops[k][0]) / 10) * karPay() : 0; G.sfx('cash'); talk('Deniz', pick(['Teslim. Sıradaki!', 'İmza gerekmiyor, iyi günler.', 'Bir paket daha gitti.'])); } S.timer = null;
  } },
  { id: 'm3', name: 'Çantayı Kap', at: 'kafe', who: 'selin', by: 'Selin', pay: 1500, *run() {
    const s = world.spots, c = park('sport', s.kafe, -12, '#1f7f86'), t = putCar('sedan', ...by(s.kafe, 24, -.4), s.kafe.h, '#26282c');
    yield* say(['Selin', 'Deniz, koş! Siyah sedan kasayı alıp kaçtı!'], ['Deniz', 'Anahtarı ver.'], ['Selin', 'Lodos kapıda. Çarp, sıkıştır, ne yaparsan yap ama çantayı getir!']);
    t.god = true; t.lock = true; yield* enterCar(c, 'Turkuaz Lodos’a bin'); t.god = false; G.noCops = true; setStars(0); t.driver = 'npc'; t.hp = 100; t.ai = kacak(20);
    S.objective = 'Siyah sedanı yakala ve çarparak durdur'; let far = 0; const hp0 = t.hp; while (t.hp > 45 && !t.burn) { S.target = t; S.extra = { label: 'Sedan', v: (t.hp - 45) / (hp0 - 45) }; if (t.dead || t.sink) break; far = dist(t) > 260 ? far + G.dt : 0; if (far > 6) fail('Hırsız kaçtı'); yield; }
    S.extra = null; t.ai = null; t.driver = null; t.hb = true; t.god = !t.dead; t.burn = 0; talk('Hırsız', 'Tamam, tamam! Al çantanı, beni bırak!'); const b = spawnPed(t.x + Math.cos(t.h) * 2, t.z - Math.sin(t.h) * 2); b.flee = 14; let bx = t.x - Math.cos(t.h) * 2.2, bz = t.z + Math.sin(t.h) * 2.2; for (let i = 0; i < 6; i++) { const k = hit(bx, bz, .9); if (k) { bx += k.nx * k.d; bz += k.nz * k.d; } } const bag = keep(bagMesh(bx, bz));
    yield* reach(bag, 'Çantayı al', { r: 5 }); bag.remove(); G.noCops = false; G.maxStars = 2; G.sfx('cash'); yield* reach(s.kafe, 'Çantayı Selin’e götür', { slow: true }); yield* say(['Selin', 'Hepsi burada! Bugün hesaplar benden.'], ['Deniz', 'Ben payımı nakit alayım.']);
  } },
  { id: 'm4', name: 'Sıcak Mal', at: 'garaj', who: 'riza', by: 'Rıza', pay: 2500, *run() {
    const s = world.spots; yield* say(['Rıza', 'Otel Sarıkuş’in önünde sarı bir Lodos GT duruyor. Eski depodaki alıcı bekliyor.'], ['Deniz', 'Sahibi?'], ['Rıza', 'Alarm kurdurmuş. Yani alacağın an bütün polis peşinde olur.']);
    const c = park('sport', s.otel, -5, '#ffc21a'); yield* enterCar(c, 'Otel Sarıkuş’taki sarı Lodos GT’yi çal'); c.tough = .55; G.maxStars = 3; let run = 0; G.sfx('alarm', c); setStars(2); talk('Deniz', 'Alarmı duydular. Gidelim güzelim.');
    S.objective = 'Polisten kurtul'; while (G.stars > 0) { guard(c); if (P().car !== c) { S.target = c; S.objective = 'Lodos’a geri dön'; } else { S.target = null; S.objective = 'Polisten kurtul'; } const old = run; run += G.dt; if (old < 30 && run >= 30) { ease(2); talk('Rıza', 'Telsizlerini karıştırdım, bir kısmı dönüyor. Ara sokaklara dal, gözden kaybolunca B’deki boyacıya da girebilirsin.'); } if (old < 70 && run >= 70) { ease(1); talk('Rıza', 'Peşinde tek ekip kaldı. Onu da atlat, bitsin.'); } yield; } talk('Rıza', 'Telsizler sustu. Depoya sür.'); yield* reach(s.depo, 'Lodos’u eski depoya götür', { car: c, slow: true }); if (c.hp > 70) { ui.bonus = 1000; } yield* say(['Alıcı', c.hp > 70 ? 'Kusursuz. Üstüne bin lira daha.' : 'Biraz... kullanılmış. Neyse, anlaştık.']);
  } },
  { id: 'm5', name: 'Kızılay Yarışı', at: 'yaris', who: 'kaan', by: 'Kaan', pay: 3000, *run() {
    const s = world.spots.yaris, route = ROUTE.map(q => node(...q)), start = { x: s.x, z: s.z };
    yield* say(['Kaan', 'Demek o meşhur şoför sensin. Üç rakip, iki tur, kazanan hepsini alır.'], ['Deniz', 'Cüzdanını şimdiden çıkar.']); const mine = park('sport', s, -12, '#e8a72c');
    do { if (!P().car) yield* enterCar(mine, 'Turuncu Lodos’a bin'); yield* reach(start, 'Başlangıç çizgisine gel', { r: 7, slow: true }); } while (!P().car);
    const me = P().car; [me.x, me.z] = by(s, 0, -.6); me.h = s.h; me.vx = me.vz = 0; const R = [['#c8392b', 22], ['#f0ede6', 20.5], ['#2c6e8f', 19]].map(([c, v], k) => { const q = putCar('sport', ...by(s, -8 - k * 6.5, k % 2 ? .4 : -1), s.h, c); q.driver = 'npc'; q.lock = true; q.god = true; q.k = 0; q.go = false; q.ai = (o, dt) => { if (!o.go || o.k >= route.length) { o.thr = 0; o.hb = true; return; } const n = route[o.k]; if (hyp(o.x - n.x, o.z - n.z) < 15) { o.k++; if (o.k >= route.length) { o.fin = G.time; return; } } const lead = o.k - me.cp; navDrive(o, { speed: v + (lead > 0 ? -4 : lead < 0 ? 5 : 0), cap: 1, corner: 8.5, pick: pickToward(route[o.k].x, route[o.k].z) }, dt); }; return q; });
    G.noCops = true; setStars(0); keep(me); me.hp = Math.max(me.hp, 80); me.god = true; me.cp = 0; for (const n of ['3', '2', '1']) { ui.count(n); G.sfx('beep'); let t = 1; while (t > 0) { t -= G.dt; me.vx = me.vz = 0; yield; } } ui.count('BAŞLA!'); G.sfx('go'); for (const q of R) q.go = true;
    while (me.cp < route.length) { const n = route[me.cp]; S.target = n; S.next = route[me.cp + 1]; const pos = 1 + R.filter(q => q.k > me.cp || (q.k === me.cp && q.k < route.length && hyp(q.x - n.x, q.z - n.z) < dist(n))).length; me.pos = pos; S.objective = `Kontrol noktası ${me.cp + 1}/${route.length}, sıra ${pos}/4`; if (P().car && dist(n) < 13) { me.cp++; G.sfx('beep'); } if (!P().car && P().dead === false) { S.objective = 'Bir araca bin ve yarışa dön'; } if (R.every(q => q.k >= route.length)) fail('Yarışı sonuncu bitirdin'); yield; } S.next = null;
    const before = R.filter(q => q.fin).length; if (before) fail(`Yarışı ${before + 1}. bitirdin`); talk('Kaan', 'İnanmıyorum... Al, helal olsun.');
  } },
  { id: 'm6', name: 'Büyük Vurgun', at: 'garaj', who: 'riza', by: 'Rıza', pay: 10000, *run() {
    const s = world.spots; yield* say(['Rıza', 'Son iş, evlat. Bozok Bank. İçerideki adamımız kasayı açık bırakacak.'], ['Deniz', 'Sonra?'], ['Rıza', 'Sonra bütün şehir peşine düşer. Eski depoda minibüs bekliyor, motoru sıcak.']);
    const c = park('sedan', s.garaj, 11, '#26282c'); c.hp = 100; c.tough = .55; G.calm = true; yield* reach(s.banka, 'Bozok Bank’a git', { r: 7, slow: true }); talk('Deniz', 'İçerideyim. Çantaları dolduruyorum.');
    let t = 0; S.objective = 'Çantalar dolana kadar işaretin içinde bekle'; while (t < 9) { S.target = s.banka; if (dist(s.banka) < 9) { t += G.dt; if (Math.random() < G.dt * 6) puff(P().x, P().y + 1.6, P().z, { c: [.3, .8, .45], r: .25, gr: 0, l: .9, a: .9, up: 2 }); } S.extra = { label: 'Çanta', v: t / 9 }; if (t > 6 && !G.stars) { G.sfx('alarm', P()); setStars(2); } yield; } S.extra = null; park('van', s.depo, 9, '#f0ede6'); G.calm = false; G.maxStars = 4; setStars(4); talk('Rıza', 'Her yerden siren sesi geliyor! Depoya, minibüse koş!');
    let run = 0; const way2 = reach(s.depo, 'Eski depodaki minibüse ulaş', { r: 7, slow: true }); while (!way2.next().done) { const old = run; run += G.dt; if (old < 35 && run >= 35) { ease(3); talk('Rıza', 'Yanlış ihbar yaptırdım, helikopter dönüyor. Durma!'); } if (old < 75 && run >= 75) { ease(2); talk('Rıza', 'Ekiplerin çoğu seni kaybetti. Az kaldı!'); } yield; } setStars(0); yield* say(['Rıza', 'Başardın evlat. Ankara bugünü unutmaz.'], ['Deniz', 'Ben de unutmam. Minibüs kalsın, ben buradayım.']);
  } },
  ...defter({ G, S, P, dist, keep, fail, say, talk, reach, guard, enterCar, lose, putCar, by, park, road, karPay, kacak, ease, zemin: ground, get ui() { return ui; }, gizle: k => { npcs[k]?.remove(); delete npcs[k]; } }),
];
// yan işler: yarış, dolmuş hattı, paket işi; istendiği kadar yapılır, hikâyeyi etkilemez
export const YAN = serbest({ S, P, dist, keep, fail, say, talk, reach, guard, enterCar, putCar, by, park, road, karPay, curb, get ui() { return ui; } });
function bagMesh(x, z) { const o = new T.Mesh(new T.BoxGeometry(.75, .4, .4), kar(new T.MeshStandardMaterial({ color: '#7a4a2a', emissive: '#e8a72c', emissiveIntensity: .35 }), 1)); o.position.set(x, ground(x, z) + .5, z); G.scene.add(o); return { x, z, remove() { G.scene.remove(o); } }; }

export const skip = () => { if (S.say && !S.say.t) ui.skip = true; };
// iki hikâye yan yana ilerler; ikincisi ilk görevden sonra açılır, biten hikâyenin görevleri yeniden oynanabilir
export const next = (seri = 1) => LIST.find(m => (m.seri || 1) === seri && !S.done.has(m.id));
const acik = () => S.done.has('m1'), offers = () => [1, 2].flatMap(k => { if (k === 2 && !acik()) return []; const n = next(k); return n ? [n] : LIST.filter(m => (m.seri || 1) === k); });
// görev verenler sıradaki görevlerinin yerinde bekler
const VEREN = { selin: 'selin', riza: 'riza', kaan: 'kaan', nazli: 'f4', kazim: 'm3', hasan: 'm5', yildiz: 'f5' };
export function yerles() { for (const k in VEREN) { const L = LIST.filter(m => m.who === k), m = L.find(m => !S.done.has(m.id)) || L[0], p = world.spots[m.at]; let n = npcs[k]; if (n && n.yer === m.at || !ready(VEREN[k])) continue; n?.remove(); n = npcs[k] = spawnPed(...by(p, 2.5, p.gap + 1.5), VEREN[k], true); n.yer = m.at; n.h = Math.atan2(-p.ox, -p.oz); n.o.userData.fu.uTint.value.set('#ffffff'); } }
// sıradaki görev uzaktaysa taksiyle gitme önerisi; oyuncu olduğu yerden uzaklaşınca kalkar
export const YOL_PARASI = 100;
export function oner(m) { const s = world.spots[m.at]; S.git = dist(s) > 1200 ? { x: P().x, z: P().z, to: s, yer: m.yer } : null; }
export function start(m) {
  if (S.active) return; stopTaxi(); S.git = null; if (yol.hedef?.oto) yol.hedef = null; S.active = m; S.extra = null; S.timer = null; ui.bonus = 0; S.gen = m.run(); setStars(0); S.krono = false; S.sonuc = ''; ui.banner(m.name, m.yan ? m.by : 'Görev', 'go'); G.emit('mission', m);
}
function clean() { G.noCops = G.calm = false; G.maxStars = 0; S.active = S.gen = null; S.krono = false; S.objective = ''; S.target = S.next = null; S.timer = null; S.extra = null; if (S.say && !S.say.t) S.say = null; for (const o of temp) { if (o instanceof Car) { o.keep = false; o.lock = o.dusman = false; o.ai = null; o.god = false; if (o !== P().car && o.driver) o.driver = 'npc'; } else if (o.birak) o.birak(); else o.remove?.(); } temp = []; yerles(); }
export function abort(why) { if (S.active) { const m = S.active; clean(); S.failed = m; S.failT = G.time; ui.banner(m.yan ? 'Olmadı' : 'Görev başarısız', why, 'bad'); } stopTaxi(); }

/* taksi işi */
function stopTaxi(msg) { if (!S.fare) return; S.fare.ped?.remove(); S.fare = null; if (!S.active) { S.objective = ''; S.target = null; S.timer = null; } if (msg) ui.toast(msg); }
export function toggleTaxi() { const c = P().car; if (S.fare) return stopTaxi('Taksi mesaisi bitti'); if (S.active || c?.type !== 'taxi') return; S.fare = { st: 0, n: 0 }; }
function curb(r0, r1) {
  const A = edgesNear(P().x, P().z, r1).filter(e => e.c !== 'service' && !e.k && e.L >= 50 && e.w >= 3.5);
  for (let k = 0; k < 160 && A.length; k++) { const e = pick(A), d = e.o || Math.random() < .5 ? 1 : -1, t = e.L * (.3 + Math.random() * .4), q = at(e, d, t), l = lanes(e, d), o = l[l.length - 1], x = q.x - q.dz * o, z = q.z + q.dx * o, D = hyp(x - P().x, z - P().z), w = e.w + 1.3, px = q.x - q.dz * w, pz = q.z + q.dx * w; if (D > r0 && D < r1 && cls(px, pz) !== 0 && !hit(px, pz, .4) && inMap(px, pz, 6)) return { x, z, px, pz }; }
  const s = world.spots.kafe, [px, pz] = by(s, 0, s.gap + 1.2); return { x: s.x, z: s.z, px, pz };
}
function taxi(dt) {
  const f = S.fare, c = P().car; if (c?.type !== 'taxi') return stopTaxi('Taksi mesaisi bitti');
  if (f.st === 0) { f.p = curb(50, 170); f.ped = spawnPed(f.p.px, f.p.pz, null, true); f.st = 1; } if (f.st === 1) { S.objective = 'Yolcuyu al'; S.target = f.p; if (dist(f.p) < 7 && c.speed < 2) { f.ped.remove(); f.ped = null; f.to = curb(180, 480); f.len = road(f.p, f.to); S.timer = (18 + f.len / 9) * karPay(); f.st = 2; G.sfx('door', c); talk('Yolcu', pick(['Acelem var, treni kaçıracağım!', 'Bas gaza kaptan!', 'Sıhhiye tarafından gitmeyelim, tıkalı.', 'Taksimetreyi açtın değil mi?'])); } }
  else if (f.st === 2) { S.objective = 'Yolcuyu adresine götür'; S.target = f.to; S.timer -= dt; if (S.timer <= 0) { S.timer = null; f.st = 0; talk('Yolcu', 'Çok geç kaldım! Para mara yok.'); } else if (dist(f.to) < 7 && c.speed < 2) { const pay = Math.round((60 + f.len * .35 + S.timer * 4) / 5) * 5; G.money += pay; f.n++; G.sfx('cash'); ui.toast(`Yolculuk ${f.n}: +₺${pay}`); G.emit('taksi'); S.timer = null; f.st = 0; G.emit('save'); } }
}

export function init(hooks) {
  ui = hooks; const g = new T.CylinderGeometry(1, 1, 1, 40, 1, true); g.translate(0, .5, 0); const tx = document.createElement('canvas'); tx.width = 4; tx.height = 64; const c = tx.getContext('2d'), gr = c.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); c.fillStyle = gr; c.fillRect(0, 0, 4, 64);
  const mk = col => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: new T.CanvasTexture(tx), color: col, transparent: true, opacity: .75, side: T.DoubleSide, depthWrite: false, fog: false })); m.visible = false; G.scene.add(m); return m; }; beacon = { t: mk('#ffc64a'), o: LIST.map(() => mk('#ff7d5e')), y: YAN.map(() => mk('#7ddc6a')), b: ['boya1', 'boya2', ...AV, 'galeri', 'terzi', 'ev1', 'ev2', 'ev3'].map(k => { const m = mk(AV.includes(k) ? '#8fc46a' : /^boya/.test(k) ? '#59c7d1' : '#7fb2ff'); const s = world.spots[k]; m.position.set(s.x, ground(s.x, s.z), s.z); AV.includes(k) || k === 'terzi' ? m.scale.set(2, 1.1, 2) : m.scale.set(4, 1.6, 4); m.visible = true; return m; }) };
  yerles();
  G.on('wasted', () => abort('Hastaneye kaldırıldın')); G.on('busted', () => abort('Yakalandın'));
}
// görev ilk kez bitince: sırada ne var
function sonra(m) {
  const k = m.seri || 1, n = next(k); let t = ''; if (!next(1) && !next(2)) t = 'İki hikâye de bitti. Şehir senin: yeşil işaretlerde yarış, dolmuş ve paket işi var.'; else if (!n) t = k === 1 ? 'Bu hikâye bitti. Nazlı’nın işi haritadaki öbür turuncu işarette sürüyor.' : 'Defter kapandı. Rıza’nın ve Selin’in işleri Kızılay’da sürüyor.'; else if (m.id === 'm1') { t = 'Yeni hikâye: Ulus’ta Nazlı seni arıyor (haritada N). Rıza da tamirhanede bekliyor.'; oner(next(2)); } else if (k === 2) { t = `Sıradaki görev: ${n.yer}, ${n.by} (haritada ${n.by[0]})`; oner(n); if (!yol.hedef && S.git) yol.hedef = { x: S.git.to.x, z: S.git.to.z, oto: true }; }
  if (t) setTimeout(() => ui.toast(t, 9), 4500);
}
export function step(dt) {
  if (S.say?.t) { S.say.t -= dt; if (S.say.t <= 0) S.say = null; }
  if (S.gen) { try { const r = S.gen.next(); if (r.done) { const m = S.active, first = !m.yan && !S.done.has(m.id), pay = (m.pay || 0) + (ui.bonus || 0), para = `+₺${pay.toLocaleString('tr-TR')}`; clean(); if (!m.yan) { S.done.add(m.id); yerles(); } S.failed = null; G.money += pay; ui.banner(m.yan ? S.sonuc : 'Görev tamamlandı', para, 'win'); G.sfx('win'); G.emit('save'); if (first) sonra(m); } } catch (e) { if (!(e instanceof Fail)) { console.error(e); abort('Beklenmeyen hata'); } else abort(e.message); } } else if (S.fare) taxi(dt);
  // başlangıç noktaları
  const free = !S.active && !S.fare; S.blips = []; const seen = new Set(); beacon.o.forEach(b => b.visible = false); if (free) for (const m of offers()) { const s = world.spots[m.at]; if (seen.has(m.at)) continue; seen.add(m.at); const all = offers().filter(q => q.at === m.at), cur = all[(S.cyc || 0) % all.length]; S.blips.push({ x: s.x, z: s.z, l: m.by[0], m: cur }); const b = beacon.o[LIST.indexOf(m)]; b.visible = true; b.position.set(s.x, ground(s.x, s.z), s.z); b.scale.set(2.6, 2.4 + Math.sin(G.time * 3) * .3, 2.6); }
  beacon.y.forEach((b, i) => { b.visible = free && acik(); if (!b.visible) return; const m = YAN[i], s = world.spots[m.at]; S.blips.push({ x: s.x, z: s.z, l: m.harf, m }); b.position.set(s.x, ground(s.x, s.z), s.z); b.scale.set(3, 2 + Math.sin(G.time * 3) * .3, 3); });
  S.offer = null; if (free && !P().dead) for (const b of S.blips) if (dist(b) < (b.m.yan && P().car ? 5 : 3.6) && (!P().car || P().car.speed < 4)) S.offer = b.m;
  if (S.git && (S.active || S.fare || G.stars || dist(S.git) > 60)) S.git = null; S.cok = S.offer && offers().filter(m => m.at === S.offer.at).length > 1;
  const t = S.target; beacon.t.visible = !!t; if (t) { const mob = t instanceof Car || t.hay, r = mob ? 1.7 : S.next || /Kontrol/.test(S.objective) ? 11 : 4.5; beacon.t.position.set(t.x, mob ? (t.y || 0) + (t.hay ? 2.1 : 2.4) : ground(t.x, t.z), t.z); beacon.t.scale.set(mob ? .5 : r, mob ? 5 : 5 + Math.sin(G.time * 4) * .5, mob ? .5 : r); }
  // boya dükkânı
  S.av = !P().car && !P().dead && AV.some(k => dist(world.spots[k]) < 3.4); S.shop = null; const c = P().car; if (c && !P().dead) for (const k of ['boya1', 'boya2']) { if (dist(world.spots[k]) < 5 && c.speed < 3 && (G.stars || c.hp < 95)) S.shop = k; }
}
export function repaint() { const c = P().car, cost = 200; if (G.money < cost) return ui.toast('Boya ve tamir ₺200, paran yetmiyor'); if (G.seen && G.stars) return ui.toast('Polis seni görüyorken olmaz'); G.money -= cost; c.hp = 100; c.burn = 0; setStars(0); G.emit('repaint', c); G.sfx('spray'); ui.toast('Araç boyandı ve tamir edildi: −₺200'); G.emit('save'); }
