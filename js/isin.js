// Işınlanma: kamera bulunulan yerin tam tepesine sıçrayarak çıkar, gidilecek yerin üstüne geçer ve sıçrayarak iner
import { T, hyp, clamp, lerp } from './util.js';
import { edgesNear, pedNear, proj, at, inMap, land } from './harita.js';
import { world, hit, ground } from './world.js';

// gidilebilen yerler: haritadaki adı, simgenin konumu; yaya: arabasız gelenin duracağı yer [x, z, baktığı x, z]; yol: görülecek tek bir yapı yok, yol boyunca bakar
export const YERLER = [
  { ad: 'Kızılay', x: 520, z: 532, yaya: [490, 520, 482, 572] }, { ad: 'Ulus', x: 600, z: -1740 }, { ad: 'Anıtkabir', x: -853, z: 18, yaya: [-1000, 30, -880, 100] }, { ad: 'Atakule', x: 700, z: 4418, yaya: [640, 4490, 700, 4418] }, { ad: 'Kocatepe', x: 1085, z: 1000, yaya: [1069, 905, 1085, 1005] },
  { ad: 'AŞTİ', x: -3026, z: 844 }, { ad: 'Kuğulu Park', x: 1034, z: 2655, yaya: [1000, 2660, 1042, 2655] }, { ad: 'Bahçelievler', x: -1900, z: 0, yol: 1 }, { ad: 'Dikmen', x: -830, z: 5140, yol: 1 }, { ad: 'Mustafa Kemal Mahallesi', x: -6745, z: 1240, yol: 1 }];

/* duraklar: [görünen yarıçap m, süre sn, geçiş, uzak görünüm mü]. Uzak duraklarda yalnız bütün şehrin sade hâli, yakın duraklarda yalnız
   kurulmuş parçalar görünür; ikisi hiç yan yana gelmediği için harita yarım durmaz.
   geçiş: kalk (oyuncu açısından tepeye), ak (bir önceki duraktan akarak), ert (eski görüntü eriyerek), in (tepeden oyuncu açısına) */
const CIK = [[42, 1, 'kalk'], [110, .42, 'ak'], [320, .46, 'ak'], [1500, .5, 'ert', 1]], IN = [[1500, .55, 'ert', 1], [950, .5, 'ak', 1], [320, .55, 'ert'], [110, .48, 'ak'], [42, .44, 'ak'], [42, 1.3, 'in']], YAKIN = 320, UZAK = 1500, PAY = 1.1, FOV = 50, AK = .36;
const yum = u => { u = clamp(u); return u * u * u * (u * (u * 6 - 15) + 10); };

// yolun üstünde, kavşaktan uzak ve boş bir nokta: arabayla şeritte, yürüyerek kaldırımda
export function inisYeri(y, araba) {
  if (!araba && y.yaya) { const [x, z, a, b] = y.yaya; return { x, z, h: Math.atan2(a - x, b - z) }; }
  let b = null; for (const r of [120, 320, 700]) {
    for (const e of edgesNear(y.x, y.z, r)) { if (e.k || e.c === 'service' || e.L < 24) continue; const p = proj(e, y.x, y.z), t = clamp(p.t, Math.min(12, e.L / 2), Math.max(e.L - 12, e.L / 2));
      for (const d of e.o ? [1] : [1, -1]) for (const s of araba ? [1] : [1, -1]) { const q = at(e, 1, t), hx = q.dx * d, hz = q.dz * d, o = araba ? Math.max(0, e.w - 1.9) : (e.w + 2) * s, x = q.x - hz * o, z = q.z + hx * o, m = hyp(x - y.x, z - y.z) + (e.c === 'residential' ? 25 : 0) + (e.w < 3.5 ? 40 : 0); if (b && m >= b.m || !inMap(x, z, 8) || world.hazir(x, z, 0) && hit(x, z, araba ? 1.6 : .6)) continue; b = { m, x, z, h: araba || y.yol ? Math.atan2(hx, hz) : Math.atan2(y.x - x, y.z - z) }; } }
    if (b) return b; } return { x: y.x, z: y.z, h: 0 };
}

/* ui: { cam, derlenen(), isit(), gorunum(h ya da null, uzak mı), yazi(metin), ses(), ert(): o anki görüntüyü eriterek örter, oyuncu(dt): kamerayı oyun açısına koyar, hedef(): baktığı nokta } */
export function makeIsin(ui) {
  const cam = ui.cam; let S = null;
  const yuk = R => { const t = Math.tan(FOV * Math.PI / 360); return Math.min(2400, R / (t * Math.hypot(1, cam.aspect))); };
  // kamerayı tam tepeye koyar; k: durağa otururken kalan küçük pay
  function dur(y, d, h = yuk(d[0])) { const uzak = d[3]; cam.fov = FOV; cam.near = uzak ? 20 : 2; cam.far = h + 400; cam.up.set(Math.sin(y.h), 0, Math.cos(y.h)); cam.position.set(y.x, land(y.x, y.z) + h, y.z); cam.lookAt(y.x, land(y.x, y.z), y.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  /* tepeden bakış ile oyuncunun açısı arasında tek bir yay: u 0 tepede, 1 oyun kamerasında. Önce alçalır, sonra oyuncunun arkasına yatar */
  const A = new T.Vector3(), F = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(), yon = new T.Vector3();
  function yay(s, u, dt) {
    ui.oyuncu(dt); cam.updateMatrixWorld(); const fov = cam.fov, h0 = yuk(42); ui.hedef(A); F.copy(cam.position).sub(A); Q.copy(cam.quaternion); cam.getWorldDirection(yon);
    const r1 = F.length(), e1 = Math.asin(clamp(F.y / r1, -1, 1)), b = Math.atan2(-F.x, -F.z), r0 = Math.max(r1, land(A.x, A.z) + h0 - A.y), k = yum(u), e = lerp(Math.PI / 2, e1, k ** 1.7), a = b, r = r0 * (r1 / r0) ** k;
    let c = Math.cos(e); const n = Math.sin(e), sx = Math.sin(a), cz = Math.cos(a); Y.set(sx * n, c, cz * n); // Y: ekranın üstü, tepede de oyuncunun baktığı yöndür, bu yüzden inerken görüntü dönmez
    cam.position.set(A.x - sx * c * r, A.y + n * r, A.z - cz * c * r); cam.up.copy(Y); cam.lookAt(A); cam.up.set(0, 1, 0);
    const w = yum((u - .35) / .65); cam.quaternion.slerp(Q, w); cam.fov = lerp(FOV, fov, k); cam.near = lerp(2, .25, clamp(u * 2)); cam.far = Math.max(h0 + 400, ui.uzaklik()); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); ui.gorunum(r + 20, false, true);
  }
  const bekle = s => new Promise(r => setTimeout(r, s * 1000));
  async function hazirla(s) {
    const u = world.uzak, A = s.cik ? [s.cik, s.in] : [s.in]; world.tut = world.dur = true;
    await u.sabitle(A, UZAK * PAY); if (s.cik) await world.hazirla(s.cik.x, s.cik.z, YAKIN * PAY, null, 200, 12);
    const d = world.hazirla(s.in.x, s.in.z, YAKIN * PAY, p => { s.p = p; }, Math.min(260, Math.max(210, world.tileR || 0)), 12).then(() => { s.gel = s.yer?.() || s.in; s.hazir = true; });
    await Promise.race([d, bekle(1.5)]); s.basla = true;
  }
  return {
    get acik() { return !!S; },
    /* yerlerin h'si: o yerde ekranın üstünün baktığı yön. cik: bulunulan yer (yoksa yalnız iniş), in: gidilecek yer, yer(): parçalar kurulunca kesin nokta, tasi(): oyuncuyu koyar, bitti(): denetim geri verilir */
    basla(o) { S = { ...o, D: [...(o.cik ? CIK.map(d => [o.cik, d]) : []), ...IN.map(d => [null, d])], i: -1, t: 0, bek: 0, p: 0 }; hazirla(S); },
    // true dönerse kamerayı o yönetiyor demektir
    step(dt) {
      const s = S; if (!s) return; s.t += dt; const [y, d] = s.D[s.i] || [];
      if (s.i < 0 ? !s.basla : s.t < d[1]) { if (s.i >= 0) this.otur(y || s.in, d, dt); else if (s.t > .4) ui.yazi(s.p < 0 ? 'Bağlantı koptu, yeniden deneniyor' : s.ad); return s.i >= 0; }
      const n = s.D[s.i + 1];
      // şehrin ayrıntısına inmeden önce her şey kurulmuş, derlenmiş ve karta yüklenmiş olmalı; değilse tepede beklenir
      if (d?.[3] && n && !n[1][3] && !s.isindi) {
        if (!s.hazir) { s.bek += dt; if (s.bek > .5) ui.yazi(s.p < 0 ? 'Bağlantı koptu, yeniden deneniyor' : `${s.ad}: %${Math.round(s.p * 100)}`); return true; }
        if (!s.tasindi) { s.tasindi = 1; s.tasi?.(s.gel); return true; } if (s.tasindi++ < 3 || ui.derlenen()) return true;
        dur(s.gel, n[1], yuk(n[1][0]) * 1.1); ui.gorunum(yuk(n[1][0]), false); world.update(0, 0, 0); ui.isit(); ui.gorunum(yuk(d[0]), true); this.otur(s.in, d, 0); s.isindi = true; return true;
      }
      ui.yazi(null); if (n?.[1][2] === 'ert') ui.ert(); s.i++; s.t = 0; if (s.isindi) s.in = s.gel; if (!n) { S = null; cam.up.set(0, 1, 0); cam.near = .25; world.uzak.birak(); world.tut = world.dur = false; ui.gorunum(null); s.bitti(); return; }
      ui.gorunum(Math.max(yuk(n[1][0]), n[1][2] === 'ak' ? yuk(d[0]) : 0), !!n[1][3]); ui.ses(); this.otur(n[0] || s.in, n[1], dt); return true;
    },
    otur(y, d, dt) {
      const s = S, [R, sure, g] = d, h = yuk(R); if (g === 'kalk') return yay(s, 1 - s.t / sure, dt); if (g === 'in') return yay(s, s.t / sure, dt);
      if (g === 'ak') { const h0 = yuk(s.D[s.i - 1][1][0]); return dur(y, d, h0 * (h / h0) ** yum(s.t / AK)); } // durağa yumuşak kalkıp yumuşak oturur
      dur(y, d, h * (1 + (s.D[s.i][0] ? -.1 : .1) * (1 - yum(s.t / .45))));
    }
  };
}
