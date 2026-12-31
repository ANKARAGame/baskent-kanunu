// İkinci hikâye, "Kayıp Defter": Ulus, Kale, AŞTİ, Atakule ve Dikmen'e yayılan yedi görev.
// K: missions.js'teki ortak görev araçları (konuşma, hedefe gitme, araba bırakma...)
import { hyp, clamp } from './util.js';
import { world, hit } from './world.js';
import { pickToward } from './harita.js';
import { Car, Haydut, kovala, uslu, yolUstu, navDrive, setStars, spawnPed } from './sim.js';
import { give } from './guns.js';

export function defter(K) {
  const { G, S, P, dist, keep, fail, say, talk, reach, guard, enterCar, lose, putCar, by, park, road, karPay, kacak } = K, sp = k => world.spots[k];

  /* ---------- Cevat'ın adamları ---------- */
  // s noktasının a metre ilerisinde kaldırımda; duvara denk gelirse dışarı itilir
  const adam = (s, a, o, gun, kim) => { let [x, z] = by(s, a, o); for (let i = 0; i < 6; i++) { const k = hit(x, z, .5); if (!k) break; x += k.nx * k.d; z += k.nz * k.d; } return keep(new Haydut(x, z, kim || ['m1', 'm2', 'm4'][Math.random() * 3 | 0], gun)); };
  // hepsi pes edene ya da serilene kadar; oyuncu uzaklaşırsa görev düşer
  function* dovus(L, yer, metin, uzak) {
    let t = 0; for (;;) { const k = L.filter(h => !h.bitti); if (!k.length) break; let b = k[0]; for (const h of k) if (dist(h) < dist(b)) b = h; const D = dist(yer); t = D > 90 ? t + G.dt : 0; S.target = D > 60 ? yer : b; S.objective = D > 60 ? 'Dövüş yerine geri dön' : `${metin}: ${k.length} kişi kaldı`; if (t > 10 || D > 220) fail(uzak); yield; } S.target = null;
  }
  // içinde adamlarla gelen araba: s'nin önünde durur, inerler
  function* baskin(s, n, silah) {
    let e = null, el = 1e9; for (let i = 0; i < 8; i++) { const q = yolUstu(50, 130), l = q ? road(q, s) : 1e9; if (l < el) { el = l; e = q; } } const c = e && putCar('pickup', e.x, e.z, e.h, '#15171a'); if (c) { c.driver = 'npc'; c.lock = true; c.ai = (q, dt) => navDrive(q, { speed: 14, cap: 1, corner: 7, pick: pickToward(s.x, s.z) }, dt); }
    S.objective = 'Yeni bir araba geliyor, hazır ol'; for (let t = 0; c && t < 16 && !c.dead && hyp(c.x - s.x, c.z - s.z) > 13; t += G.dt) { S.target = c; yield; } if (c) { c.ai = null; c.driver = null; c.hb = true; }
    const yakin = c && !c.dead && hyp(c.x - s.x, c.z - s.z) < 45, L = []; for (let i = 0; i < n; i++) { if (yakin) { const h = c.h, q = i % 2 ? 1 : -1; let x = c.x + Math.cos(h) * q * 1.9 - Math.sin(h) * (i >> 1) * 1.5, z = c.z - Math.sin(h) * q * 1.9 - Math.cos(h) * (i >> 1) * 1.5; const k = hit(x, z, .5); if (k) { x += k.nx * k.d; z += k.nz * k.d; } L.push(keep(new Haydut(x, z, ['m1', 'm2', 'm4'][i % 3], i < silah))); } else L.push(adam(s, 24 + i * 2, s.gap + 1.5, i < silah)); } return L;
  }
  // peşe takılan araba; çok geride kalırsa birkaç kez yakından yeniden çıkar
  function takip(color, hiz, tekrar = 3) {
    const e = yolUstu(45, 110); if (!e) return null; const c = putCar('sedan', e.x, e.z, e.h, color); c.driver = 'npc'; c.lock = true; c.dusman = true; c.vx = Math.sin(e.h) * 10; c.vz = Math.cos(e.h) * 10; let geri = 0;
    c.ai = (q, dt) => { geri = dist(q) > 190 ? geri + dt : 0; if (geri > 3 && tekrar > 0) { const n = yolUstu(60, 130); if (n) { tekrar--; geri = 0; q.x = n.x; q.z = n.z; q.h = n.h; q.y = K.zemin(n.x, n.z); q.nav = null; q.vx = Math.sin(n.h) * 12; q.vz = Math.cos(n.h) * 12; } } kovala(q, dt, hiz); }; return c;
  }
  const birak = L => { for (const c of L) if (c && !c.gone && !c.dead) { c.dusman = false; c.lock = false; c.ai = null; c.nav = null; if (c.driver) c.driver = 'npc'; } };

  return [
    { id: 'd1', seri: 2, name: 'Emanet Sandık', at: 'nazli', yer: 'Ulus', who: 'nazli', by: 'Nazlı', pay: 1500, *run() {
      const s = sp('nazli'), c = park('van', s, -11, '#2f5d4a');
      yield* say(['Nazlı', 'Deniz sensin, değil mi? Selin anlattı. Senin borçların da Cevat’a, benimki de.'], ['Deniz', 'Ulus’ta Cevat’a borcu olmayan kaldı mı?'], ['Nazlı', 'Babam onun bütün tefeciliğini bir deftere yazdı, sonra ikiye böldü. Yarısı bu sandıkta.'], ['Nazlı', 'İçi porselen dolu. Kale’de Kâzım Usta bekliyor. Çarpma, kırarsan ikimiz de üzülürüz.']);
      yield* enterCar(c, 'Yeşil Kervan’a bin'); G.noCops = true; setStars(0); let can = 100, vx = c.vx, vz = c.vz, uy = 0;
      for (const [p, t] of [[sp('cilingir'), 'Hacı Bayram’daki çilingire uğra'], [sp('kale'), 'Sandığı Kale’deki Kâzım Usta’ya götür']]) {
        const g = reach(p, t, { car: c, r: 7, slow: true }); while (!g.next().done) {
          // sarsıntı: bir karede hızın frenden fazla değişmesi
          const d = hyp(c.vx - vx, c.vz - vz) - 24 * G.dt; vx = c.vx; vz = c.vz; uy -= G.dt; if (d > 2.5 && uy < 2.5) { can -= Math.min(11, 1.5 + (d - 2.5) * 1.3); if (uy <= 0 || d > 5) { uy = 3; G.sfx('tink', c); talk('Deniz', can > 60 ? 'Yavaş, yavaş. Sandık var arkada.' : 'Bir şey kırıldı galiba...'); } } S.extra = { label: 'Sandık', v: clamp(can / 100) }; if (can <= 0) fail('Sandık paramparça oldu'); yield;
        } if (p === sp('cilingir')) { G.sfx('door', c); yield* say(['Çilingir', 'Kilidi açtım. Yalnız siyah gözlüklü iki kişi bu sandığı sordu, haberin olsun.'], ['Deniz', 'Sen beni görmedin.']); vx = c.vx; vz = c.vz; }
      }
      S.extra = null; if (can > 75) K.ui.bonus = 500; yield* say(['Kâzım Usta', can > 75 ? 'Tek tabak kırılmamış, helal. Beş yüz lira da benden.' : 'Tabakların yarısı gitmiş ama defter sağlam. O yeter.'], ['Kâzım Usta', 'Cevat’ın adamları sabahtan beri dükkânların önünde. Uzağa gitme.']);
    } },
    { id: 'd2', seri: 2, name: 'Kale Kapısı', at: 'kale', yer: 'Kale', who: 'kazim', by: 'Kâzım Usta', pay: 2000, *run() {
      const s = sp('kale'); yield* say(['Kâzım Usta', 'Her ay gelip haraç topluyorlar. Bugün defteri de soruyorlar.'], ['Deniz', 'Kaç kişiler?'], ['Kâzım Usta', 'İkisi şu geliyor. Yumruğun sağlamsa şimdi göster.']); G.noCops = true; setStars(0);
      yield* dovus([adam(s, 17, s.gap + 1.3), adam(s, 20, s.gap + 1.8)], s, 'Cevat’ın adamlarını döv', 'Kâzım Usta’yı yalnız bıraktın'); talk('Kâzım Usta', 'Durma, arkadaşları geliyor!'); P().hp = Math.max(P().hp, 80);
      yield* dovus(yield* baskin(s, 3, 0), s, 'Cevat’ın adamlarını döv', 'Kâzım Usta’yı yalnız bıraktın'); P().hp = Math.max(P().hp, 60);
      yield* say(['Kâzım Usta', 'Otuz yıldır kimse onlara el kaldırmamıştı evlat.'], ['Deniz', 'Defterin öbür yarısı nerede?'], ['Kâzım Usta', 'Onu AŞTİ’deki Hasan Kaptan bilir. Selamımı söyle, anlar.']);
    } },
    { id: 'd3', seri: 2, name: 'Son Sefer', at: 'asti', yer: 'AŞTİ', who: 'hasan', by: 'Hasan Kaptan', pay: 2500, *run() {
      const s = sp('asti'), c = park('otobus', s, 13, '#1d5fa8'), D = [[sp('bosna'), 'Bosna Hersek Caddesi'], [sp('kazak'), 'Kazakistan Caddesi'], [sp('besevler'), 'Beşevler']];
      yield* say(['Hasan Kaptan', 'Kâzım mı yolladı? Anlatırım ama önce bir derdim var. Cevat şoförlerimi korkuttu, sefere çıkan yok.'], ['Deniz', 'Otobüs kullanmayalı çok oldu.'], ['Hasan Kaptan', 'Büyük araba, geniş dön, erken frenle. İki durak yap, son durak Beşevler.']);
      yield* enterCar(c, 'Mavi otobüse bin'); G.noCops = true; setStars(0); c.tough = .5; let o = s, n = 0; S.timer = 30 * karPay();
      for (const [p, ad] of D) {
        S.timer += (28 + road(o, p) / 8) * karPay(); o = p; const son = ad === 'Beşevler', bek = son ? [] : [2.4, 3.6, 4.8].map(a => { const [x, z] = by(p, a, p.gap + 1.4), q = keep(spawnPed(x, z, null, true)); q.h = Math.atan2(-p.ox, -p.oz); return q; });
        const g = reach(p, son ? 'Yolcuları Beşevler’e götür' : `Durakta dur ve yolcuları al: ${ad}`, { car: c, r: 9, slow: true }); while (!g.next().done) { S.timer -= G.dt; if (S.timer <= 0) fail('Sefer gecikti, yolcular indi'); yield; }
        S.objective = son ? 'Yolcular iniyor' : 'Yolcular biniyor'; for (let i = 0; i < 3; i++) { for (let t = .8; t > 0; t -= G.dt) { guard(c); yield; } bek[i]?.remove(); if (!son) n++; G.sfx('door', c); } if (!son) talk('Yolcu', n < 4 ? 'Hele şükür, bir otobüs geldi!' : 'Kaptan, bu hafta ilk defa sefer var.');
      }
      S.timer = null; yield* say(['Hasan Kaptan', 'Telefonum susmuyor, yolcular dua ediyor. Sözümü tutayım.'], ['Hasan Kaptan', 'Defterin öbür yarısı Cevat’ın muhasebecisinde. Siyah arabasıyla her gün AŞTİ’den geçer.'], ['Deniz', 'O zaman yanına dönüp peşine takılırım.']);
    } },
    { id: 'd4', seri: 2, name: 'Gölge Gibi', at: 'asti', yer: 'AŞTİ', who: 'hasan', by: 'Hasan Kaptan', pay: 3000, *run() {
      const s = sp('asti'), son = sp('balgat'), c = park('sedan', s, -11, '#8d9498'), t = putCar('sedan', ...by(s, 26, -.3), s.h, '#15171a'); t.god = t.lock = true;
      yield* say(['Hasan Kaptan', 'Bak, ilerideki siyah araba. Muhasebeci o.'], ['Deniz', 'Nereye gittiğini öğreneceğim.'], ['Hasan Kaptan', 'Çok yaklaşma, fark eder. Çok da uzak kalma, kaybedersin.']);
      yield* enterCar(c, 'Gri Bozkır’a bin'); G.noCops = true; setStars(0); t.driver = 'npc'; const yon = pickToward(son.x, son.z); t.ai = (q, dt) => uslu(q, dt, dist(q) > 150 ? 5 : dist(q) > 100 ? 9 : 14, yon);
      let sup = 0, uz = 0, vur = 0, ilk = 0; for (;;) {
        guard(c); const d = dist(t), sure = ilk += G.dt; if (hyp(t.x - son.x, t.z - son.z) < 26) break; S.target = P().car === c ? t : c;
        if (t.hitP && t.hitP !== vur) { vur = t.hitP; sup += .3; talk('Deniz', 'Olmadı, dikkat çektim.'); } sup = clamp(sup + G.dt * (sure < 8 ? 0 : d < 13 ? .22 : d < 24 ? .09 : -.05), 0, 1); uz = d > 200 ? uz + G.dt : 0;
        S.extra = { label: 'Şüphe', v: sup }; S.objective = P().car !== c ? 'Arabana geri dön' : d < 24 && sure > 8 ? 'Çok yakınsın, geride kal' : d > 120 ? 'Uzak kaldın, hızlan' : 'Siyah arabayı uzaktan takip et'; if (sup >= 1) fail('Muhasebeci seni fark etti'); if (uz > 12) fail('Siyah arabanın izini kaybettin'); yield;
      }
      S.extra = null; S.target = null; t.ai = null; t.driver = null; t.hb = true; yield* say(['Yıldız', 'AŞTİ’den beri arkamdasın. Kötü takip etmiyorsun.'], ['Deniz', 'Bu numarayı nereden buldun?'], ['Yıldız', 'Ben muhasebeciyim, her numarayı bulurum. Cevat’tan ben de kurtulmak istiyorum. Atakule’ye gel, yalnız.']);
    } },
    { id: 'd5', seri: 2, name: 'Atakule Tuzağı', at: 'atakule', yer: 'Atakule', who: 'yildiz', by: 'Yıldız', pay: 4000, *run() {
      const s = sp('atakule'); park('sedan', s, -12, '#1f4f6e'); yield* say(['Yıldız', 'Defterin yarısı bende. İki yarı birleşince Cevat biter.'], ['Deniz', 'Neden bana güveniyorsun?'], ['Yıldız', 'Çünkü sen de listedesin. Dur... Bunlar kim? Beni takip etmişler!']);
      G.noCops = true; setStars(0); give('tabanca', 36); P().pick('tabanca'); G.sfx('alarm', P()); talk('Yıldız', 'Silahlılar! Arabaların arkasına geç!');
      yield* dovus([adam(s, 24, s.gap + 1.4, true), adam(s, 17, s.gap + 1.4), adam(s, -26, s.gap + 1.4)], s, 'Yıldız’ı koru', 'Yıldız’ı yalnız bıraktın'); P().hp = Math.max(P().hp, 90); give('tabanca', 24); talk('Yıldız', 'Bir araba daha geliyor!');
      yield* dovus(yield* baskin(s, 3, 2), s, 'Yıldız’ı koru', 'Yıldız’ı yalnız bıraktın'); P().hp = Math.max(P().hp, 80);
      yield* say(['Yıldız', 'Birisi polisi aramış. İkimizi burada görmesinler!'], ['Deniz', 'Sen git, ben onları oyalarım.']); G.noCops = false; G.maxStars = 2; setStars(2); let sure = 0; const l = lose('Polisten kurtul'); while (!l.next().done) { sure += G.dt; if (sure > 60 && G.maxStars > 1) { K.ease(1); talk('Yıldız', 'Telsizden duydum, bir ekip kaldı peşinde.'); } yield; }
      yield* say(['Yıldız', 'Dikmen’deyim, saklanıyorum. Defteri almaya gelecekler, çabuk ol.']);
    } },
    { id: 'd6', seri: 2, name: 'Dikmen Yokuşu', at: 'dikmen', yer: 'Dikmen', who: 'yildiz', by: 'Yıldız', pay: 5000, *run() {
      const s = sp('dikmen'), son = sp('tunus'), c = park('sport', s, -11, '#c8392b'); yield* say(['Yıldız', 'Sokağın başında iki siyah araba var. Defter çantamda.'], ['Deniz', 'Kavaklıdere’de güvende olursun. Kemerini bağla.'], ['Yıldız', 'Ben zaten hiç çıkarmadım.']);
      yield* enterCar(c, 'Yıldız’la kırmızı Lodos’a bin'); K.gizle('yildiz'); G.noCops = true; setStars(0); c.tough = .45; const L = [], tam = road(c, son); let t = 0, kisi = 0, uy = 0;
      const g = reach(son, 'Yıldız’ı Kavaklıdere’ye götür', { car: c, r: 7, slow: true }); while (!g.next().done) {
        t += G.dt; uy -= G.dt; const d = dist(son), ist = d < 420 ? 0 : t < 5 ? 0 : t < 45 ? 1 : 2; if (d < 420 && L.length && !L.bitti) { L.bitti = true; birak(L); talk('Yıldız', 'Vazgeçtiler! Cadde kalabalık, burada bir şey yapamazlar.'); }
        if (L.length < ist && kisi < 4 && uy <= 0) { const q = takip('#15171a', 27); uy = 3; if (q) { kisi++; L.push(q); talk('Yıldız', L.length < 2 ? 'Arkamızdalar! Bas gaza!' : 'Bir tane daha! Yan sokaktan çıktı!'); } } yield;
      }
      birak(L); yield* say(['Yıldız', c.hp > 60 ? 'Bir daha senin arabana binmem. Ama teşekkür ederim.' : 'Arabadan geriye bir şey kalmadı ama biz sağız.'], ['Yıldız', 'Al, defterin öbür yarısı. Nazlı’ya götür, gerisini o biliyor.']);
    } },
    { id: 'd7', seri: 2, name: 'Hesap Günü', at: 'nazli', yer: 'Ulus', who: 'nazli', by: 'Nazlı', pay: 12000, *run() {
      const s = sp('nazli'), gar = sp('gar'), c = park('sport', s, -11, '#1f7f86'); yield* say(['Nazlı', 'İki yarı birleşti. Babam her kuruşu yazmış.'], ['Deniz', 'Savcıya mı veriyoruz?'], ['Nazlı', 'Verdim bile. Ama Cevat duymuş, Ankara Garı’nın önünden kaçacak. O gelmeden dosya açılmıyor.'], ['Deniz', 'O zaman getireyim.']);
      yield* enterCar(c, 'Turkuaz Lodos’a bin'); G.noCops = true; setStars(0); c.tough = .5; yield* reach(gar, 'Ankara Garı’na git', { r: 85 });
      const t = putCar('sedan', ...by(gar, 0, 0), gar.h, '#15171a'); t.lock = true; t.driver = 'npc'; t.ai = kacak(19); talk('Cevat', 'Bu o! Bas, bas!'); let kor = null, far = 0, sure = 0; const hp0 = t.hp;
      while (t.hp > 45 && !t.burn && !t.dead && !t.sink) { sure += G.dt; S.target = t; S.objective = 'Cevat’ın arabasını çarparak durdur'; S.extra = { label: 'Cevat’ın arabası', v: (t.hp - 45) / (hp0 - 45) }; if (!kor && sure > 9) { kor = takip('#4a4d54', 24, 1); if (kor) talk('Deniz', 'Koruması da peşimde.'); } far = dist(t) > 280 ? far + G.dt : 0; if (far > 8) fail('Cevat kaçtı'); yield; }
      S.extra = null; S.target = null; t.ai = null; t.driver = null; t.hb = true; t.god = !t.dead; t.burn = 0; birak([kor]); talk('Cevat', 'Sen kiminle uğraştığını biliyor musun?'); let x = t.x + Math.cos(t.h) * 2.1, z = t.z - Math.sin(t.h) * 2.1; for (let i = 0; i < 6; i++) { const k = hit(x, z, .5); if (!k) break; x += k.nx * k.d; z += k.nz * k.d; } const cev = keep(new Haydut(x, z, 'm5', false));
      yield* dovus([cev], { x, z }, 'Cevat’ı etkisiz hale getir', 'Cevat kaçtı'); cev.remove(); K.gizle('cevat'); G.sfx('cash'); yield* say(['Cevat', 'Tamam! Tamam, geliyorum. Vurma.'], ['Deniz', 'Bin arabaya. Adliyeye gidiyoruz.']);
      for (;;) { yield* reach(sp('adliye'), 'Cevat’ı arabayla adliyeye götür', { r: 8, slow: true }); if (P().car && !P().car.s.iki) break; S.objective = 'Adliyeye arabayla gel'; yield; }
      yield* say(['Nazlı', 'Gördüm, içeri aldılar. Defterdeki bütün borçlar silindi. Ulus’un, Kale’nin... Seninki de.'], ['Deniz', 'Bu şehirde ilk defa borçsuz geziyorum.'], ['Nazlı', 'Alışırsın. Çaya bekleriz.']);
    } },
  ];
}
