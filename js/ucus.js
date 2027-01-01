// Açılış uçuşu: menüde Ulus ve Kızılay tepeden görünür, oyun başlayınca kamera şehrin üstünden oyuncunun yanına iner
import { T, lerp, hyp, smooth } from './util.js';
import { land } from './harita.js';

const YUK = 62; // merkezin yaklaşık kotu, metre
/* kameranın yeri [x, yükseklik, z] ve baktığı nokta: Ulus'un kuzeyi, Kale'nin önü, Sıhhiye, Kızılay'ın doğusu, bulvarın güneyi */
const P = [[470, 245, -2480], [800, 270, -1750], [760, 250, -700], [800, 170, 330], [660, 95, 800]], B = [[760, 5, -1420], [640, 15, -500], [550, 15, 350], [500, 15, 560], [480, 20, 520]];
// şehrin tepeden görünen parçası sabit bir çember; Ulus ve Kale'nin ayrıntılı parçaları arkadan iner
export const ALAN = { x: 620, z: -700, r: 2750 }, ULUS = ['14,3', '13,3', '15,3', '14,4', '13,4', '13,5', '14,5'];
// yumuşak kalkar, yere yaklaştıkça yavaşlar
const egri = t => { const a = .22, s = (t < a ? t * t / (2 * a) : t - a / 2) / (1 - a / 2); return 1 - (1 - s) ** 2.1; };

export function makeUcus(cam) {
  const v = a => new T.Vector3(a[0], a[1] + YUK, a[2]), kon = new T.Vector3(), bak = new T.Vector3(), q = new T.Quaternion(); let yer, hedef, son, t = 0, sure = 1, fov0 = 55;
  const S = { oran: 0 };
  // yükseklere çıktıkça görüş açılır, sis incelir; yere inince ayarın kendi değerlerine döner
  const gor = (g, sis) => { const k = smooth(8, 190, cam.position.y - land(cam.position.x, cam.position.z)); cam.near = lerp(.25, 3, k); cam.far = g.view * (6200 / g.view) ** k; sis.density = g.sis * (.00021 / g.sis) ** k; cam.updateProjectionMatrix(); };
  S.menu = (s, g, sis) => { const a = s * .05; kon.copy(v(P[0])); kon.x += Math.sin(a) * 110; kon.y += Math.sin(a * .7) * 14; kon.z += (1 - Math.cos(a)) * 60; cam.position.copy(kon); cam.lookAt(bak.copy(v(B[0]))); cam.fov = cam.aspect < 1 ? 74 : 55; gor(g, sis); };
  /* çağrıldığında kamera bitiş duruşundadır; başlangıç menüdeki yeridir. Kızılay'a uzak bir kayıtta uçuş o semtin üstünden başlar */
  S.basla = (x, z, yaw) => {
    son = { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov }; const ileri = new T.Vector3(0, 0, -30).applyQuaternion(son.q).add(son.p); t = 0; S.oran = 0; fov0 = cam.aspect < 1 ? 74 : 55; let A, H;
    if (hyp(x - 510, z - 590) > 260) { const s = Math.sin(yaw), c = Math.cos(yaw), y = land(x, z); A = [[420, 420], [170, 200], [40, 50]].map(([d, h]) => new T.Vector3(x - s * d, Math.max(y, land(x - s * d, z - c * d)) + h, z - c * d)); H = A.map(() => new T.Vector3(x, y + 2, z)); sure = 8; }
    else { A = P.map(v); A[0].copy(kon); H = B.map(v); A.push(new T.Vector3(0, 0, 46).applyQuaternion(son.q).add(son.p).setY(son.p.y + 24)); H.push(ileri.clone()); sure = 17; }
    A.push(son.p.clone()); H.push(ileri); yer = new T.CatmullRomCurve3(A, false, 'centripetal'); yer.arcLengthDivisions = 400; hedef = new T.CatmullRomCurve3(H, false, 'centripetal');
  };
  // bitince true döner. Bakış noktası, kameranın yol üstündeki yeriyle aynı dilimde ilerler
  S.adim = (dt, g, sis) => {
    t = Math.min(1, t + dt / sure); const e = S.oran = egri(t), w = yer.getUtoTmapping(e); yer.getPoint(w, cam.position); hedef.getPoint(w, bak); cam.lookAt(bak); if (e > .9) cam.quaternion.slerp(q.copy(son.q), smooth(.9, 1, e)); cam.fov = lerp(fov0, son.f, smooth(.5, 1, e)); gor(g, sis); return t >= 1;
  };
  S.bitir = () => { cam.near = .25; };
  return S;
}
