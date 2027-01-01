// Gölge önbelleği: duran şehir gölge haritasına yalnız gerektiğinde çizilir, her karede üstüne sadece hareket edenler eklenir
import { T } from './util.js';
import { SunLightShadow } from '../vendor/SunLightShadow.js';

/* Güneşin iki gölge kademesi var (yakın, uzak). Her biri gerekenden biraz geniş bir alan için bir kez çizilir ve kamera o alandan
   taşana kadar yeniden kullanılır. duran: 1. katmandaki parçalar (userData.oynar olanlar hariç). surum: duran bir şey yerinden oynayınca artar. */
export function golgeOnbellek(renderer, scene, sun, surum) {
  const sm = renderer.shadowMap, sh = sun.shadow, asil = sm.render, olcu = new SunLightShadow(), sil = renderer.clear, BOS = { intersectsObject: () => false, intersectsSprite: () => false }, TS = new T.Vector3();
  const sahne = () => ({ visible: true, layers: scene.layers, children: [], traverse() { } }), duran = sahne(), oynar = sahne();
  const K = [0, 1].map(() => ({ R: 0, x: 0, y: 0, dip: 0, yakin: 0, imza: 0, n: 0 })); let S = null, sv = -1, kare = 0, cizilen = [false, false], tam = 0;
  const bak = sh.getFrustum.bind(sh); let sec = false; sh.getFrustum = i => sec && !cizilen[i] ? BOS : bak(i); sh.updateMatrices = () => { };
  const q = new T.Quaternion();
  const imza = i => { const f = bak(i); let v = 0; for (const o of duran.children) { if (!o.isGroup && !(o.isMesh && o.castShadow)) continue; if (o.isGroup || !o.frustumCulled || f.intersectsObject(o)) v = (v * 31 + o.id) | 0; } return v; };
  // görüş alanına bakıp hangi kademelerin yeniden çizileceğini bulur
  function hazirla(light, cam) {
    olcu.mapSize.copy(sh.mapSize); olcu.radius = sh.radius; olcu.camera.near = sh.camera.near; olcu.camera.far = sh.camera.far; olcu.camera.coordinateSystem = sh.camera.coordinateSystem; olcu.camera._reversedDepth = sh.camera._reversedDepth; olcu.updateMatrices(light, cam);
    for (let i = 0; i < 2; i++) {
      const c = olcu._cameras[i], k = K[i], r = c.right; sh._cascadeData[i].copy(olcu._cascadeData[i]); sh._viewports[i].copy(olcu._viewports[i]); q.copy(c.quaternion).invert(); TS.copy(c.position).applyQuaternion(q);
      const dip = TS.z - c.far, pay = Math.max(8, r * .15); let yap = !k.R || Math.abs(TS.x - k.x) + r > k.R || Math.abs(TS.y - k.y) + r > k.R || dip < k.dip || k.R > (r + pay) * 1.5;
      k.n++; if (!yap && k.n > 5 && (kare + i * 2) % 4 === 0 && k.imza !== imza(i)) yap = true;
      if (!(cizilen[i] = yap)) continue;
      const R = r + pay, px = 2 * R / (sh.mapSize.x * sh._viewports[i].z), o = sh._cameras[i]; TS.x = Math.round(TS.x / px) * px; TS.y = Math.round(TS.y / px) * px; k.R = R - px; k.x = TS.x; k.y = TS.y; k.dip = dip - pay; k.n = 0;
      o.quaternion.copy(c.quaternion); o.position.copy(TS).applyQuaternion(c.quaternion); o.left = o.bottom = -R; o.right = o.top = R; o.near = c.near; o.far = c.far + pay; o.coordinateSystem = c.coordinateSystem; o._reversedDepth = c._reversedDepth; o.updateProjectionMatrix(); o.updateMatrixWorld(); sh._updateMatrix(o, sh._matrices[i], sh._frustums[i], sh._viewports[i]); k.imza = imza(i);
    }
  }
  sm.render = function (lights, sc, cam) { const mk = cam.layers.mask; cam.layers.enable(1); try { ciz(lights, sc, cam); } finally { cam.layers.mask = mk; } }; // örtülüp gizlenenler de gölge düşürür
  const ciz = function (lights, sc, cam) {
    if (sm.enabled === false || !sm.autoUpdate && !sm.needsUpdate) return;
    if (sc !== scene || !lights.includes(sun)) return asil.call(sm, lights, sc, cam);
    duran.children.length = oynar.children.length = 0; for (const o of scene.children) if (o.visible) (o.layers.mask & 2 && !o.userData.oynar ? duran : oynar).children.push(o);
    kare++; if (sv !== surum()) { sv = surum(); K[0].R = K[1].R = 0; }
    const w = sh.mapSize.x * 2, h = sh.mapSize.y; if (S && (S.width !== w || S.height !== h || !sh.map)) { S.depthTexture.dispose(); S.dispose(); S = null; } if (!S) K[0].R = K[1].R = 0;
    hazirla(sun, cam); const L = sh.map;
    if (cizilen[0] || cizilen[1]) { tam++; const iki = cizilen[0] && cizilen[1]; if (S) { S.scissorTest = !iki; S.scissor.set(cizilen[0] ? 0 : w / 2, 0, w / 2, h); } sh.map = S; sec = true; asil.call(sm, lights, duran, cam); sec = false; S = sh.map; }
    sh.map = L; if (!L) { asil.call(sm, lights, { ...oynar, children: [] }, cam); } renderer.copyTextureToTexture(S.depthTexture, sh.map.depthTexture);
    if (kare === 1) { const h = renderer.getContext().getError(); if (h) { console.warn('gölge önbelleği kapandı', h); sm.render = asil; delete sh.getFrustum; delete sh.updateMatrices; renderer.setRenderTarget(null); return asil.call(sm, lights, scene, cam); } } // sürücü derinlik kopyasını desteklemiyorsa eski yol
    renderer.clear = () => { }; try { asil.call(sm, lights, oynar, cam); } finally { renderer.clear = sil; }
  };
  return { sifirla() { K[0].R = K[1].R = 0; }, get tam() { return tam; }, get kare() { return kare; } };
}
// zayıf ekran kartında gölge kenarı Düşük ve Orta'da beş yerine tek örnekle, Yüksek'te (radius < 1.5) sekiz örnekle yumuşatılır; daha geniş yayınca korkuluk gibi ince gölgeler kayboluyor
export function hafifGolge() { const a = T.ShaderChunk.shadowmap_pars_fragment, b = a.replace(/float phi = interleavedGradientNoise[^;]*;\s*shadow = \([\s\S]*?\) \* 0\.2;/, 'if(shadowRadius<1.5){shadow=0.;float phi=interleavedGradientNoise(gl_FragCoord.xy)*PI2;for(int i=0;i<8;i++)shadow+=texture(shadowMap,vec3(shadowCoord.xy+vogelDiskSample(i,8,phi)*radius,shadowCoord.z));shadow*=.125;}else shadow=texture(shadowMap,shadowCoord.xyz);'); if (b === a) console.warn('gölge sadeleşmedi'); T.ShaderChunk.shadowmap_pars_fragment = b; }
