// Örtülenleri çizmeme: binaların arkasında kalan parçalar ekran kartına sorulup ana görüntüden çıkarılır; gölgeleri düşmeye devam eder
import { T } from './util.js';
/* Telefonda kapalı: orada denenmedi. Birim: birlikte saklanan parçalar ve onları saran kutu. Her kutu sahnenin sonunda renksiz çizilir, ekran kartı tek noktası görünüyor mu söyler.
   Yanıt birkaç kare geç gelir: kutu biraz geniş tutulur, gizlenen karonun yerinde sade uzak hâli (perde) bekler, kamera sıçrarsa hepsi açılır.
   Kutunun dibindeyken sorulmaz: ön yüzü kameranın yakın sınırında kesilip görünen parça gizli sanılıyor.
   Gizleme 0. katmanı kapatarak yapılır; gölge ve yansıma çizimi 1. katmana baktığı için etkilenmez. */
export const ORT = { acik: !/[?&]ortme=0/.test(location.search) && !matchMedia('(pointer:coarse)').matches, birim: new Set(), gizli: 0, sorulan: 0 };
const acikMi = m => m.visible, PAY = 2, B = new T.Box3(); let no = 0;
export function birim(ms, uzak) {
  const k = new T.Box3(); for (const m of ms) { if (m.isInstancedMesh) { m.computeBoundingBox(); B.copy(m.boundingBox); } else { m.geometry.boundingBox || m.geometry.computeBoundingBox(); B.copy(m.geometry.boundingBox); } if (m.matrixAutoUpdate) m.updateMatrix(); k.union(B.applyMatrix4(m.matrix)); }
  const u = { ms, k: k.expandByScalar(PAY), no: no++, q: null, bekle: false, at: false, say: 0, gizli: false, yeni: true, perde: null };
  if (uzak) { const p = u.perde = new T.Mesh(uzak.geometry, uzak.material); p.matrixAutoUpdate = false; p.visible = false; p.userData.kind = 'perde'; }
  ORT.birim.add(u); return u;
}
const ac = (u, g) => { if (u.gizli === g) return; u.gizli = g; for (const m of u.ms) g ? m.layers.disable(0) : m.layers.enable(0); if (u.perde) u.perde.visible = g; };
export function birimSil(u) { ORT.birim.delete(u); u.sil = true; if (u.perde) u.perde.removeFromParent(); }
export function ortmeKur(renderer, scene) {
  const gl = renderer.getContext(), geo = new T.BoxGeometry(1, 1, 1), mat = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, fog: false, toneMapped: false }), havuz = [], bos = [], F = new T.Frustum(), M = new T.Matrix4(), son = new T.Vector3(1e9, 0, 0); let kare = 0, n = 0;
  const kutu = () => { const m = new T.Mesh(geo, mat); m.renderOrder = 1e4; m.frustumCulled = false; m.userData.kind = 'kutu'; m.onBeforeRender = () => { const u = m.u; u.q = bos.pop() || gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, u.q); }; m.onAfterRender = () => { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); }; scene.add(m); havuz.push(m); return m; };
  return cam => {
    if (!ORT.acik) return; kare++; cam.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const p = cam.position, atla = p.distanceTo(son) > 6; son.copy(p); n = 0; ORT.gizli = 0;
    for (const u of ORT.birim) {
      if (u.perde && !u.perde.parent) scene.add(u.perde);
      if (u.q && gl.getQueryParameter(u.q, gl.QUERY_RESULT_AVAILABLE)) { const g = gl.getQueryParameter(u.q, gl.QUERY_RESULT); bos.push(u.q); u.q = null; if (!u.at) { if (g) { u.say = 0; ac(u, false); } else if (++u.say > 1) ac(u, true); } u.at = false; }
      const ic = u.ms.some(acikMi) && F.intersectsBox(u.k); if (!ic || atla || u.k.distanceToPoint(p) < 1) { ac(u, false); u.say = 0; if (u.q) u.at = true; u.yeni = true; if (!ic || !atla) continue; }
      if (u.gizli) ORT.gizli++; if (u.q || !(u.gizli || u.yeni || u.say || (kare + u.no) % 8 === 0)) continue;
      u.yeni = false; const m = havuz[n++] || (n = havuz.length + 1, kutu()); m.u = u; u.k.getCenter(m.position); u.k.getSize(m.scale); m.visible = true;
    }
    ORT.sorulan = n; for (let i = n; i < havuz.length; i++) havuz[i].visible = false;
  };
}
