// Açılış uçuşu: menüde Ulus çok yukarıdan görünür; oyun başlayınca kamera Hitit Güneş Kursu ile Kızılay arasında 15 metreye iner, Atatürk Bulvarı'nda hafif alçalarak Kızılay AVM'nin önünde durur
import { T, lerp, smooth } from './util.js';
import { land } from './harita.js';

/* kameranın yolu: [x, yerden yükseklik, z, hız m/sn, bakışın aşağı eğimi]. Yönü hep güney, bulvar boyunca */
const YOL = [[572, 480, -2110, 280, .78], [582, 430, -1700, 390, .67], [566, 310, -1100, 410, .5], [576, 185, -560, 310, .36], [596, 90, -150, 195, .26], [586, 38, 90, 102, .16], [549, 15.5, 260, 56, .09]];
const YON = -.15; // bulvarın yönü; oyun da bu yöne bakarak başlar
// tepeden görünen çember ve ayrıntılı inen parçalar: Ulus'tan Sıhhiye'ye, sırayla geride kalırlar
export const ALAN = { x: 620, z: -700, r: 2750 }, ULUS = ['13,3', '14,3', '13,4', '14,4', '13,5'], KURS = { x: 600, z: -60 }, BAS_YON = YON;

// uc: yolun oyuna göre değişen son noktaları
export function makeUcus(cam, uc) {
  const Y = [...YOL, ...uc];
  const S = { oran: 0, yol: 0 }, son = { p: new T.Vector3(), q: new T.Quaternion(), f: 60 }, q = new T.Quaternion(), eu = new T.Euler(0, 0, 0, 'YXZ'), bas = new T.Vector3(); let egri, L = 1, s = 0, t = 0, fov0 = 55, dur = [];
  const yer = ([x, h, z]) => new T.Vector3(x, land(x, z) + h, z), dik = () => cam.aspect < 1;
  // yükseklere çıktıkça görüş açılır, sis incelir; alçaktan uçarken bulvarın ucu görünsün diye biraz açık kalır, yere inince ayarın kendi değerine döner
  const gor = (g, sis) => { const h = smooth(20, 190, cam.position.y - land(cam.position.x, cam.position.z)), k = Math.max(h, .35 * (1 - smooth(.94, 1, S.oran))); cam.near = lerp(.25, 3, h); cam.far = g.view * (6200 / g.view) ** k; sis.density = g.sis * (.00021 / g.sis) ** k; cam.updateProjectionMatrix(); };
  const bakis = a => cam.quaternion.setFromEuler(eu.set(-a, YON + Math.PI, 0));
  S.menu = (sn, g, sis) => { cam.position.copy(yer(Y[0])); cam.position.x += Math.sin(sn * .05) * 60; cam.position.z += (1 - Math.cos(sn * .05)) * 40; bakis(Y[0][4]); fov0 = cam.fov = dik() ? 74 : 55; S.oran = 0; gor(g, sis); bas.copy(cam.position); };
  // çağrıldığında kamera bitiş duruşundadır; başlangıç menüdeki yeridir
  S.basla = () => {
    son.p.copy(cam.position); son.q.copy(cam.quaternion); son.f = cam.fov; const A = [bas.clone(), ...Y.slice(1).map(yer), son.p.clone()]; egri = new T.CatmullRomCurve3(A, false, 'centripetal'); egri.arcLengthDivisions = 1200; L = egri.getLength(); const B = egri.getLengths(), n = A.length - 1; dur = A.map((_, i) => B[Math.round(i / n * 1200)]); s = t = 0; S.oran = 0;
  };
  // i: geçilen nokta, f: sonrakine oran
  const ara = k => { let i = 0; while (i < Y.length - 1 && dur[i + 1] < s) i++; const f = Math.min(1, (s - dur[i]) / (dur[i + 1] - dur[i])), a = Y[i][k], b = i + 1 < Y.length ? Y[i + 1][k] : a; return lerp(a, b, f); };
  // bitince true döner; son metrelerde yavaşlayıp durur
  S.adim = (dt, g, sis) => {
    t += dt; const k = L - s; s = Math.min(L, s + Math.min(ara(3) * smooth(-.6, 1.8, t), Math.sqrt(2 * 10 * k) * (1 + (k / 200) ** 2) + .8) * dt); S.oran = s / L; egri.getPointAt(S.oran, cam.position); bakis(ara(4)); const e = smooth(Math.max(0, 1 - 110 / L), 1, S.oran); cam.quaternion.slerp(q.copy(son.q), e); cam.fov = lerp(fov0, son.f, smooth(.5, .95, S.oran)); gor(g, sis); return s >= L - .02;
  };
  S.bitir = () => { cam.near = .25; };
  return S;
}
