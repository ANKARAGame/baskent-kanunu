// Giriş noktası: sahne, kamera, denetimler, menü
import { ortmeKur, ORT } from './ortme.js';
import { T, clamp, lerp, damp, angDiff, hyp, PI, pick, loadImages } from './util.js';
import { makeGrass } from './cim.js';
import * as W from './world.js';
import { loadMap, inMap, altAt } from './harita.js';
import { SPEC, PAINT, recolor } from './models.js';
import { loadHumans } from './insan.js';
import * as Sim from './sim.js';
import * as M from './missions.js';
import * as A from './audio.js';
import * as H from './hud.js';
import * as Y from './yol.js';
import { GUNS, ORDER, give, eskiKayit } from './guns.js';
import * as Cem from './cember.js';
import { makePost, DEN } from './post.js';
T.ShaderChunk.opaque_fragment = T.ShaderChunk.opaque_fragment.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );\n#if defined( STANDARD ) && defined( OPAQUE )\ngl_FragColor.a = smoothstep( .1, .3, roughnessFactor );\n#endif');
import { golgeOnbellek, hafifGolge } from './golge.js';
import { hafifIsik, keskinKur } from './hafif.js';
import { KAR, makeYagis } from './kis.js';
import { makeIsin, inisYeri, YERLER } from './isin.js';
import * as Gar from './garaj.js';
import * as Bas from './basari.js';
import { kurslar, kursStep } from './serbest.js';
const { G } = Sim, S = M.S, $ = i => document.getElementById(i), KEY = 'baskent-kanunu-1', OLD = 'korfez-kanunu-1', touch = matchMedia('(pointer:coarse)').matches;
const ACILIS_INISI = true; // oyun başlarken kamera tepeden sıçrayarak iner; false yapılınca oyun doğrudan başlar
let isin, uzakta = false, derlenen = 0, zayif = false, golge, post, probe, grass, yagis, nefesT = 0, level = 1, manualQ = false, renderer, scene, cam, sky, hour = 15.6, dayT = 0, fixH = null, m0 = false, m2 = false, tFire = false, aimK = 0, state = 'load', yaw = -PI / 2, pitch = .16, idle = 9, camD = 6, zoom = 0, t0 = 0, endT = 0, qual = 1, camP = new T.Vector3(), saved = null, locked = false, noLock = false;
const K = new Set(), I = { mx: 0, mz: 0, thr: 0, steer: 0, jump: false, run: false, use: false, hit: false }, tap = {}, tc = { x: 0, y: 0, thr: 0, hb: false };
try { saved = JSON.parse(localStorage.getItem(KEY)); if (!saved && (saved = JSON.parse(localStorage.getItem(OLD)))) delete saved.x; } catch { } // eski şehirdeki kayıt: para, silah ve görevler kalır, konum kalmaz
function save() { try { const P = G.player; localStorage.setItem(KEY, JSON.stringify({ money: G.money, done: [...S.done], mal: Gar.kayit(), kurs: [...kurslar], x: P.x, z: P.z, guns: P.guns, gun: P.gun, radio: A.radio.i, mute: A.muted, gfx: manualQ ? level : null, kis: KAR.x, isaret: Y.yol.hedef && !Y.yol.hedef.oto && [Y.yol.hedef.x, Y.yol.hedef.z] })); } catch { } }
const bar = (p, t) => { $('loadb').style.width = p + '%'; $('loadt').textContent = t; return new Promise(r => setTimeout(r, 30)); };

// inmeyen dosyayı artan aralıklarla yeniden ister
const inat = async (f, n = 2) => { for (let k = 0; ; k++) { try { return await f(); } catch (e) { if (k >= n) throw e; await new Promise(r => setTimeout(r, Math.min(15000, 900 * 2 ** k))); } } };
// açılışta görünmeyen kişiler menü açıldıktan sonra arkadan iner; geldikçe polis, görev verenler ve öbür yayalar oyuna katılır
async function gerisi() {
  for (const k of ['polis', 'm2', 'f3', 'riza', 'f4', 'm3', 'm5', 'f5', 'kaan', 'm4', 'f2']) { try { await inat(() => loadHumans([k]), 12); } catch { continue; } if (S.active?.seri !== 2) M.yerles(); }
  if (state === 'menu') { for (const p of [...G.peds]) if (!p.stay && !p.keep) p.remove(); Sim.boot(); }
}
// işlemcinin içindeki ekran kartları: oyun Düşük ayarda ve daha sade gölge kenarlarıyla başlar
const zayifKart = gl => { const x = gl.getExtension('WEBGL_debug_renderer_info'), ad = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); return /Intel(?!.*Arc)|Radeon(\(TM\))? (Graphics|Vega \d+ Graphics|R[2-7] Graphics)|SwiftShader|Basic Render|llvmpipe/i.test(ad); };
/* malzemenin programı arka planda derlenir, bitene kadar malzeme çizilmez. Beklenmeden çizilirse zayıf kartta tek bir program
   ekran kartı sürecini, yani bütün sekmeleri 3-4 saniye durdurabiliyor */
const cizilir = o => o.isMesh || o.isPoints || o.isLine || o.isSprite, bilinen = new WeakSet(), bakilan = new WeakSet();
const derle = o => renderer.compileAsync(o, cam, scene);
function yeniler() {
  for (const c of scene.children) { if (bakilan.has(c)) continue; bakilan.add(c); c.traverse(o => { if (!cizilir(o)) return; const M = [].concat(o.material).filter(m => m.visible && !bilinen.has(m)); if (!M.length) return; for (const m of M) { bilinen.add(m); m.visible = false; } derlenen++; derle(o).finally(() => { derlenen--; for (const m of M) m.visible = true; }); }); }
}
/* ekran kartı ısınması: malzemeler birer birer çizilir, her adımda kartın bitirmesi beklenir. Hepsi ilk karede birden derlenip yüklenince
   tarayıcının bütün sekmeleri birkaç saniye donuyordu */
async function isit() {
  const gl = renderer.getContext(), bas = performance.now(), L = [], tek = new Map(), al = o => { if (!cizilir(o)) return; const k = [].concat(o.material).map(m => m.id) + '|' + !!o.isInstancedMesh + !!o.isSkinnedMesh + !!o.castShadow; if (!tek.has(k)) tek.set(k, o); }; scene.traverseVisible(o => { if (cizilir(o)) L.push(o); al(o); }); scene.traverse(al); // önce görünenler, sonra birazdan görünecek olanlar
  const bekle = async () => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), son = performance.now() + 2000; gl.flush(); do await new Promise(r => setTimeout(r, 8)); while (f && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() < son); if (f) gl.deleteSync(f); };
  for (const o of L) o.visible = false; let i = 0; renderer.setScissor(0, 0, 16, 16); renderer.setScissorTest(true); // yalnız derleme ve yükleme gerek, ekranı doldurmak değil
  try { draw(); await bekle(); const D = [...tek.values()], hazir = []; let k = 0, sure = true; const isci = async () => { while (sure && k < D.length) { const o = D[k++]; await derle(o); hazir.push(o); $('loadb').style.width = 94 + hazir.length / D.length * 3 + '%'; } };
    await Promise.race([Promise.all(Array.from({ length: 6 }, isci)), new Promise(r => setTimeout(r, 8000))]); sure = false; // yetişmeyenler oyun açıkken hazır oldukça belirir
    for (const o of [...hazir]) { if (performance.now() - bas > 12000) break; for (const m of [].concat(o.material)) bilinen.add(m); const c = o.frustumCulled, ust = []; for (let p = o; p; p = p.parent) if (!p.visible) { ust.push(p); p.visible = true; } o.frustumCulled = false; draw(); o.frustumCulled = c; for (const p of ust) p.visible = false; $('loadb').style.width = 97 + ++i / hazir.length * 2 + '%'; await bekle(); } } finally { renderer.setScissorTest(false); for (const o of L) o.visible = true; golge.sifirla(); }
  isindi = true; ort = ortmeKur(renderer, scene); draw(); await bekle();
}
async function boot() {
  const yazi = Promise.race([Promise.all([document.fonts.load('900 40px Archivo', 'ŞĞİ'), document.fonts.load('500 16px Archivo', 'ŞĞİ')]), new Promise(r => setTimeout(r, 2500))]).catch(() => { });
  await bar(6, 'Sahne kuruluyor');
  try { renderer = new T.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); } catch { $('loadt').textContent = 'Bu tarayıcıda WebGL açılamadı. Donanım hızlandırmayı aç ya da başka bir tarayıcı dene.'; return; }
  zayif = zayifKart(renderer.getContext()); if (zayif) { hafifGolge(); hafifIsik(); renderer.capabilities.getMaxAnisotropy = () => 4; }
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.14; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  scene = new T.Scene(); cam = new T.PerspectiveCamera(60, 1, .25, 2600); 
  // dokular, ilk görünen kişiler ve harita birlikte iner; telefonda dokuların yarı boyu yeter
  const pay = [0, 0, 0], ilerle = (i, f) => { pay[i] = f; $('loadb').style.width = 6 + pay[0] * 14 + pay[1] * 22 + pay[2] * 16 + '%'; $('loadt').textContent = 'Ankara yükleniyor'; };
  try { await Promise.all([loadImages(['asfalt', 'asfalt_n', 'siva', 'beton', 'cim', 'cim_n', 'kabuk', 'kabuk_n', 'bulut'], f => ilerle(0, f), touch ? k => `tex/k/${k}.${k === 'bulut' ? 'jpg' : 'webp'}` : undefined), ...['deniz', 'selin', 'm1', 'f1'].map((k, i, A) => inat(() => loadHumans([k])).then(() => ilerle(1, pay[1] + 1 / A.length))), inat(() => loadMap()).then(() => ilerle(2, 1)), yazi]); } catch { $('loadt').textContent = 'Dosyalar yüklenemedi. Bağlantını kontrol edip sayfayı yenile.'; return; }
  await bar(60, 'Cepheler ve malzemeler hazırlanıyor'); await W.build(scene); W.world.cam = cam; await bar(66, 'Güneş açılıyor'); sky = W.makeSky(scene, renderer); golge = golgeOnbellek(renderer, scene, sky.sun, () => W.golgeS); post = makePost(renderer); yagis = makeYagis(scene); for (const o of scene.children) o.layers.enable(1); probe = W.makeProbe(scene, renderer); if (touch || zayif) level = 0; mevsim(saved?.kis ? 1 : 0); applyQ();
  Sim.init(scene, cam); HOME = [490, 520, -.15]; G.player = new Sim.Player(HOME[0], HOME[1]); G.player.h = HOME[2]; 
  M.init({ banner: H.banner, toast: H.toast, count: H.count, skip: false, bonus: 0 }); await bar(68, 'Harita çiziliyor'); H.init(YERLER, isinla, isinEngel); Cem.init(); Bas.init(); Gar.init({ toast: H.toast, kapat: shopClose, git, onizle, yol: M.YOL_PARASI }); Y.init(scene, m => H.toast(m, 4)); events(); resize(); const ip = p => { $('loadb').style.width = 70 + Math.max(0, p) * 20 + '%'; $('loadt').textContent = p < 0 ? 'Bağlantı koptu, yeniden deneniyor' : 'Kızılay inşa ediliyor'; }; await W.world.hazirla(HOME[0], HOME[1], 210, ip); G.player.y = W.ground(HOME[0], HOME[1]); menuKam(); W.world.uzak.hepsi(cam.position.x, cam.position.z, cam.far); await bar(92, 'Trafik salınıyor'); Sim.boot(); sky.update(hour, 0, cam.position); await bar(94, 'Ekran kartı hazırlanıyor'); await isit(); isinKur(); await bar(100, 'Hazır');
  A.setMute(!!saved?.mute); $('load').hidden = true; $('menu').hidden = false; if (saved?.done?.length || saved?.money) { $('play').textContent = 'Devam et'; $('fresh').hidden = false; } state = 'menu'; $('play').focus(); requestAnimationFrame(loop); gerisi();
}
// verilen yerin çevresini kurup bekler; bu sırada ekranda bilgi durur
async function yolla(x, z) { state = 'bekle'; $('semt').hidden = false; const t = $('semtt'); t.textContent = 'Semt hazırlanıyor'; await W.world.hazirla(x, z, 200, p => { t.textContent = p < 0 ? 'Bağlantı koptu, yeniden deneniyor' : `Semt hazırlanıyor: %${Math.round(p * 100)}`; }); $('semt').hidden = true; }
// menünün arkası: Güvenpark'ın köşesinden Kızılay
function menuKam() { const a = t0 * .035; const mx = 528 + Math.sin(a) * 5, mz = 690 + Math.cos(a) * 16; cam.position.set(mx, W.land(mx, mz) + 9 + Math.sin(a * .7) * 2, mz); cam.lookAt(545 + Math.sin(a * .5) * 14, W.land(540, 540) + 12, 520); cam.fov = innerWidth < innerHeight ? 74 : 58; cam.updateProjectionMatrix(); }
/* ---------- ışınlanma ---------- */
let menuden = false;
function isinKur() {
  const hizli = () => { const q = QL[level]; sky.sun.shadow.camera.far = q.sf; cam.far = q.view; scene.fog.density = q.fog * (KAR.x ? 1.3 : 1); W.world.farD = q.far; renderer.toneMappingExposure = 1.14; };
  isin = makeIsin({ cam, derlenen: () => derlenen, ses: () => G.sfx('swing'), yazi: t => { $('semt').hidden = !t; if (t) $('semtt').textContent = t; },
    // h: kameranın yüksekliği. Tepeden bakarken sis incelir, gölge yere kadar uzanır; uzak görünümde yalnız 3. katman (sade şehir) çizilir
    gorunum(h, uzak, yay) { if (yay) { scene.fog.density = Math.min(QL[level].fog * (KAR.x ? 1.3 : 1), .2 / h); if (!uzakta) return; } uzakta = !!uzak; W.world.uzak.tam(uzakta); renderer.shadowMap.autoUpdate = !uzakta; cam.layers.set(uzakta ? 3 : 0); golge.sifirla(); if (h === null) return hizli(); W.world.farD = Math.max(QL[level].far, 480); scene.fog.density = Math.min(QL[level].fog, .2 / h); renderer.toneMappingExposure = uzakta ? .74 : 1.14; if (!uzakta) sky.sun.shadow.camera.far = h + 30; },
    oyuncu: dt => camera(dt), uzaklik: () => QL[level].view, hedef(v) { const P = G.player, c = P.car; v.set(P.x, (c ? c.y : P.y) + 1.5, P.z); },
    // ekrandaki son görüntü üstte kalıp erir, altında yeni görünüm çizilir
    ert() { draw(); const e = $('ert'), c = renderer.domElement; e.width = c.width; e.height = c.height; e.getContext('2d').drawImage(c, 0, 0); e.getAnimations().forEach(a => a.cancel()); e.hidden = false; e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, easing: 'ease-in-out' }).onfinish = () => { e.hidden = true; e.width = e.height = 1; }; },
    isit() { renderer.setScissor(0, 0, 16, 16); renderer.setScissorTest(true); try { draw(); } finally { renderer.setScissorTest(false); } } });
}
const isinEngel = () => S.active ? 'Görevdeyken ışınlanamazsın' : G.stars ? 'Polis peşindeyken ışınlanamazsın' : S.fare ? 'Önce taksi mesaisini bitir' : G.player.dead ? 'Şu an ışınlanamazsın' : '';
function isinla(y) {
  const P = G.player, e = isinEngel(); if (e || state !== 'pause') return; if (P.car && (P.car.dead || P.car.burn)) P.leave(true); pause(false); K.clear(); m0 = m2 = tFire = false; P.in(); if (P.car) P.car.vx = P.car.vz = P.car.av = 0; state = 'isin'; $('hud').hidden = $('touch').hidden = true;
  isin.basla({ ad: y.ad, cik: { x: P.x, z: P.z, h: yaw }, in: inisYeri(y, !!P.car), yer: () => inisYeri(y, !!P.car),
    tasi(q) { const c = P.car; P.x = q.x; P.z = q.z; P.h = yaw = q.h; pitch = .15; idle = 9; camB = null; P.y = W.ground(q.x, q.z); if (c) { c.x = q.x; c.z = q.z; c.h = q.h; c.y = P.y; c.vx = c.vz = c.vy = c.av = 0; c.air = false; c.pitch = c.roll = 0; } Sim.boot(); for (const o of [...G.cars]) if (o !== c && hyp(o.x - q.x, o.z - q.z) < (c ? 11 : 5)) { o.officer?.remove(); o.remove(); } Sim.step(.02, NOI); },
    bitti() { state = 'play'; camera(0); $('hud').hidden = false; $('touch').hidden = !touch; lock(); H.toast(y.ad, 4); save(); } });
}
let basladi = false;
async function begin(cont) {
  if (basladi) return; basladi = true; A.start();
  if (cont && saved) { G.money = saved.money || 0; for (const d of saved.done || []) S.done.add(d); M.yerles(); Gar.yukle(saved.mal); for (const i of saved.kurs || []) kurslar.add(i); if (saved.guns) { Object.assign(G.player.guns, eskiKayit(saved.guns)); const k = /makineli|tufek/.test(saved.gun) ? 'taramali' : saved.gun; if (G.player.guns[k]) G.player.gun = k; } if (saved.isaret && inMap(...saved.isaret)) Y.yol.hedef = { x: saved.isaret[0], z: saved.isaret[1] }; A.radio.i = saved.radio || 0; A.setMute(!!saved.mute); if (saved.gfx != null) { level = saved.gfx; manualQ = true; applyQ(); } if (saved.x != null && inMap(saved.x, saved.z, 3)) { await yolla(saved.x, saved.z); const k = W.hit(saved.x, saved.z, .4); G.player.x = saved.x + (k ? k.nx * k.d : 0); G.player.z = saved.z + (k ? k.nz * k.d : 0); G.player.y = W.ground(G.player.x, G.player.z); Sim.boot(); } Gar.devam(); } else { G.money = 250; Gar.giy(); } $('mute').textContent = A.muted ? 'Sesi aç' : 'Sesi kapat'; $('menu').hidden = true; if (S.done.size) for (const k of ['bak', 'kos', 'gec']) gordu.add(k); yaw = G.player.h; pitch = .13; idle = 9; lock();
  if (ACILIS_INISI && !matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise(r => { const P = G.player; state = 'isin'; menuden = true; isin.basla({ ad: 'Ankara', in: { x: P.x, z: P.z, h: yaw }, bitti() { state = 'play'; menuden = false; camera(0); r(); } }); });
  state = 'play'; $('hud').hidden = false; $('touch').hidden = !touch; H.toast(M.next() || M.next(2) ? touch ? 'Görevler haritada turuncu işaretlerde. Haritayı açıp birini seçebilirsin.' : 'Görevler haritada turuncu işaretlerde. M ile haritayı açıp birini seçebilirsin.' : 'Ankara’ya tekrar hoş geldin.', 7);
}
function pause(v) { if (v && state === 'play') { Cem.kapat(); state = 'pause'; birak(); $('pause').hidden = false; $('giveup').hidden = !S.active; showQ(); fitMap(); H.acBig(); save(); document.exitPointerLock?.(); } else if (!v && state === 'pause') { state = 'play'; $('pause').hidden = true; A.start(); lock(); } }
function fitMap() { const c = $('bigmap'), r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio); if (r.width) { c.width = r.width * d; c.height = r.height * d; } }
function lock() { if (touch || locked) return; try { const p = $('c').requestPointerLock?.(); p?.catch?.(() => { noLock = true; }); } catch { noLock = true; } }
// grafik kademeleri: gölge haritası ve menzili, ayrıntı uzaklıkları, sis, çözünürlük (en çok, çarpan), trafik, yaya, oturan
const QL = [
  { n: 'Düşük', d: 'En akıcı oyun. Çözünürlük düşük, gölgeler yalnız yakında, uzak sisli, sokaklar tenha.', sm: 1024, sf: 42, lod: 40, far: 300, tile: 220, ince: 90, view: 560, fog: .0036, px: [1, .75], car: 9, ped: 13, sit: 5 },
  { n: 'Orta', d: 'Dengeli. Net görüntü, bütün gölgeler ve uzaktaki mahalleler var.', sm: 1536, sf: 170, lod: 62, far: 480, tile: 280, ince: 150, view: 1100, fog: .0017, px: [1.5, 1], car: 18, ped: 26, sit: 16 },
  { n: 'Yüksek', d: 'En güzel görüntü. Uzak tepeler, arabalarda canlı yansıma, sallanan çimen, ışık huzmeleri, köşe gölgeleri ve daha kalabalık sokaklar. Güçlü ekran kartı ister.', sm: 3072, sf: 270, lod: 150, far: 1200, tile: 480, ince: 400, view: 2600, fog: .00098, px: [2, 1], car: 26, ped: 42, sit: 26 }], fpsA = [0, 0, 0];
function applyQ() {
  const q = QL[level], s = sky.sun.shadow, w = W.world, k = touch ? .6 : 1; if (s.mapSize.x !== q.sm) { s.mapSize.set(q.sm, q.sm); s.map?.dispose(); s.map = null; } s.camera.far = q.sf; w.lodD = q.lod; w.farD = q.far; w.tileR = q.tile; w.inceD = q.ince; w.inceSh = level > 1; sky.sade(level === 0); golge.sifirla();
  w.kademe(); cam.far = q.view; if (scene.fog) scene.fog.density = q.fog * (KAR.x ? 1.3 : 1); G.traffic = Math.round(q.car * k); G.crowd = Math.round(q.ped * k); G.sitMax = Math.round(q.sit * k); qual = 1; sureK = 0; kareler.length = 0; resize(); showQ();
}
// yaz ya da kış: kar bütün malzemelerde tek uniformla açılır, gök, ışık ve ağaç dalları değişir
function mevsim(v) { KAR.x = v; document.body.classList.toggle('kis', !!v); W.world.kisAgac(v); sky.kis(v); golge?.sifirla(); if (scene.fog) scene.fog.density = QL[level].fog * (v ? 1.3 : 1); }
// soğukta nefes: oyuncu ve yakındaki yayalar
function nefes(dt) { if (!KAR.x || (nefesT -= dt) > 0) return; nefesT = .45; const P = G.player; for (const p of [P, ...G.peds]) { if (p.car || p.dead || p.down || hyp(p.x - P.x, p.z - P.z) > 12 || Math.random() > .3) continue; Sim.puff(p.x + Math.sin(p.h) * .2, p.y + 1.58, p.z + Math.cos(p.h) * .2, { s: .12, up: .18, l: .9, r: .1, gr: .35, c: [.93, .95, .98], a: .2 }); } }
function showQ() { document.querySelectorAll('#mevsim button').forEach((b, i) => b.setAttribute('aria-pressed', i === KAR.x)); document.querySelectorAll('#gfx button').forEach((b, i) => b.setAttribute('aria-pressed', i === level)); $('gfxd').textContent = QL[level].d; $('gfxf').textContent = fpsA[level] ? `Bu ayarda ölçülen akıcılık: saniyede ${Math.round(fpsA[level])} kare` : 'Akıcılığı görmek için bu ayarla biraz oyna'; if (state === 'pause') { W.world.update(G.time, 0, sky.night); sky.update(hour, G.time, sky.sky.position); draw(); Bas.kare(renderer.domElement); const c = $('gfxp'); c.getContext('2d').drawImage(renderer.domElement, 0, 0, c.width, c.height); } }
/* Düşük ve Orta: sahne kenar yumuşatmalı ara hedefe çizilip ekrana kopyalanır. Tuvalin kendisi yumuşatılmaz:
   Yüksek'in kendi hedefi zaten yumuşatılmış, ikinci kez yumuşatmak boşa giderdi. isXRRenderTarget: renkler ekrana çizilir gibi işlensin */
let duz = null, keskin = null;
function duzCiz() {
  const w = renderer.domElement.width, h = renderer.domElement.height, gl = renderer.getContext(); if (!duz) { duz = new T.WebGLRenderTarget(w, h, { samples: 4, resolveDepthBuffer: false }); duz.isXRRenderTarget = true; duz.texture.colorSpace = T.SRGBColorSpace; duz.texture.internalFormat = 'RGBA8'; } duz.setSize(w, h); duz.scissorTest = renderer.getScissorTest(); if (duz.scissorTest) renderer.getScissor(duz.scissor);
  renderer.setRenderTarget(duz); renderer.render(scene, cam); renderer.setRenderTarget(null);
  if (zayif && renderer.getPixelRatio() < devicePixelRatio - .02 && !duz.scissorTest) { keskin ||= keskinKur(renderer); return keskin(duz.texture, level ? .12 : .17); }
  const f = renderer.properties.get(duz).__webglFramebuffer; renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.disable(gl.SCISSOR_TEST); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
}
let isindi = false, ort = null; function draw() { if (isindi) yeniler(); const F = G.player.car || G.player; const c = cam.position; yagis(cam, G.time, level, renderer.domElement.height, !!KAR.x && !W.altta(c.x, c.z, c.y)); if (level === 2) grass ||= makeGrass(renderer, scene); probe(tmpV.set(F.x, F.y + 1.1, F.z), level === 2 && !DEN.probeYok); grass?.(F, cam, W.world.wind.value, level === 2 && !KAR.x && !uzakta && !DEN.cimYok); if (!uzakta) ort?.(cam); if (level < 2 && !DEN.ince) { duzCiz(); } else post.render(scene, cam, { ao: level === 2 || DEN.ao, shafts: !KAR.x, exp: renderer.toneMappingExposure, sun: sky.dir, night: sky.night, time: G.time }); }
// zayıf kartta Orta ekranın kendi noktasıyla, Düşük onun yüzde 72'siyle çizilir; aradaki yumuşama keskinleştirmeyle kapanır
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, (zayif && level === 1 ? 1 : QL[level].px[0]) * (touch && !level ? 1.6 : 1)) * (zayif && !level ? .72 : QL[level].px[1]) * qual); renderer.setSize(w, h, false); post.size(renderer.domElement.width, renderer.domElement.height); cam.aspect = w / h; cam.updateProjectionMatrix(); if (G.points) G.points.material.uniforms.k.value = renderer.domElement.height * .9; if (state === 'pause') { fitMap(); H.drawBig(); } }

function act(code) {
  if (state === 'over') return; if (code === 'KeyF') I.use = true; if (code === 'KeyQ') Cem.ac(); if (/^Digit[1-6]$/.test(code)) { Cem.kapat(); G.player.pick(ORDER[code[5] - 1]); } if (code === 'KeyR' && !G.player.car) G.player.reload(); if (code === 'KeyE') { if (S.offer) M.start(S.offer); else if (S.yer) shopOpen(S.yer); else if (S.av) shopOpen('av'); else if (S.shop) M.repaint(); else if (S.git && bosta()) taksiyle(); else if (touch && G.player.car?.type === 'taxi' && !S.active && !S.fare && G.player.car.speed < 1) M.toggleTaxi(); else I.use = true; } if (code === 'KeyH') A.honk(); if (code === 'KeyC') zoom = (zoom + 1) % 3; if (code === 'KeyT') M.toggleTaxi(); if (code === 'KeyR' && G.player.car) { A.radio.i = (A.radio.i + 1) % 4; } if (code === 'KeyG') S.cyc = (S.cyc || 0) + 1; if (code === 'Enter') skip = true;
}
// telefon düğmeleri: yayayken ve araçtayken yalnız o an işe yarayanlar görünür
let dk = ''; const birak = () => { tc.thr = 0; tc.hb = tFire = false; };
function dugmeler() {
  const P = G.player, c = P.car, y = !c && P.near(), silah = !c || P.gun || G.stars > 0 || G.cars.some(q => q.dusman && !q.dead), in_ = c && c.speed <= 9, k = [!!c, y && (y.driver ? 1 : y.s.iki ? 2 : 3), silah, P.gun, in_].join(); if (k === dk) return;
  if (dk.split(',')[0] !== String(!!c)) birak(); dk = k; $('touch').className = c ? 'arac' : 'yaya'; $('tcar').hidden = !c && !y; $('tcar').style.visibility = c && !in_ ? 'hidden' : ''; $('tcar').textContent = c ? 'İn' : y ? y.driver ? 'Sürücüyü indir ve bin' : y.s.iki ? 'Motosiklete bin' : 'Arabaya bin' : '';
  $('tgun').hidden = !silah; $('thit').hidden = c && !P.gun; $('thit').textContent = P.gun ? 'Ateş' : 'Vur'; $('thb').textContent = c ? 'El freni' : 'Zıpla'; if ($('thit').hidden) tFire = false;
}
// kısa ipuçları: yalnız kendiliğinden anlaşılmayanlar, gerektiği anda ve bir kez; oyuncu zaten yaptıysa hiç çıkmaz
const IPK = 'baskent-kanunu-ipucu', gordu = new Set(); try { for (const k of JSON.parse(localStorage.getItem(IPK)) || []) gordu.add(k); } catch { }
let gezT = 0, yurT = 0; const ogrendi = k => { if (gordu.has(k)) return; gordu.add(k); try { localStorage.setItem(IPK, JSON.stringify([...gordu])); } catch { } };
const ipucu = (k, t) => { if (gordu.has(k) || !$('toast').hidden) return; ogrendi(k); H.toast(t, 6); };
function ipuclari(dt) {
  const P = G.player, c = P.car; if (P.dead) return;
  if (S.say && !S.say.t) ipucu('gec', touch ? 'Konuşmayı geçmek için ekrana dokun.' : 'Konuşmayı geçmek için Enter’a bas.');
  if (G.stars) ipucu('polis', 'Polis peşinde! Gözden uzaklaşıp saklan, yıldızlar silinince kurtulursun.');
  if (c && c.hp < 40 && !c.burn && !S.active) ipucu('tamir', 'Araban dağılmak üzere. Haritadaki B işaretinde ₺200’e tamir ettirebilirsin.');
  if (!touch) return; gezT += dt; if (gezT > 9) ipucu('bak', 'Etrafa bakmak için ekranın boş yerinde parmağını kaydır.');
  if (!c && I.run) ogrendi('kos'); else if (!c && hyp(tc.x, tc.y) > .4 && (yurT += dt) > 5) ipucu('kos', 'Koşmak için çubuğu sonuna kadar it.');
}
let skip = false, HOME = [0, 0, 0];
const bosta = () => !G.player.dead && (!G.player.car || G.player.car.speed < 1);
// uzaktaki sıradaki göreve ücretle gitme
async function taksiyle() {
  const g = S.git; S.git = null; await git(g.to, g.yer);
}
async function git(s, ad) {
  const P = G.player, u = Math.min(M.YOL_PARASI, G.money); S.git = null; if (P.car) P.leave(true); Sim.clearPolice(); G.money -= u; P.x = s.x + s.ox * (s.gap + 1.5) - s.hx * 6; P.z = s.z + s.oz * (s.gap + 1.5) - s.hz * 6; await yolla(P.x, P.z); const k = W.hit(P.x, P.z, .4); if (k) { P.x += k.nx * k.d; P.z += k.nz * k.d; } P.y = W.ground(P.x, P.z); P.h = yaw = Math.atan2(s.hx, s.hz); pitch = .15; Sim.boot(); state = 'play'; H.toast(`Taksi seni ${ad} yakınında indirdi: −${H.lira(u)}`, 5); save();
}
let dukkan = 'av';
function shopOpen(k) { if (G.stars) return H.toast('Polis peşindeyken kapılar kapalı'); dukkan = k; if (G.player.car) G.player.car.vx = G.player.car.vz = 0; state = 'shop'; K.clear(); m0 = m2 = tFire = false; $('dukkan').hidden = false; k === 'av' ? shopDraw() : Gar.ac(k); document.exitPointerLock?.(); }
function shopClose() { $('dukkan').hidden = true; state = 'play'; save(); lock(); }
function shopDraw() {
  const P = G.player; $('avb').textContent = 'Av Bayii'; $('avg').hidden = $('avc').hidden = true; $('avp').textContent = `Paran: ${H.lira(G.money)}`; $('avl').replaceChildren(...ORDER.filter(k => k).map(k => { const g = GUNS[k], own = P.guns[k], c = own ? g.fee : g.cost, dolu = own && own.res >= g.cap, bir = g.mag === 1, b = document.createElement('button'), n = document.createElement('span'), f = document.createElement('b'); n.textContent = k === 'bomba' ? `${g.n}, ${g.lot} adet` + (own ? ` (sende ${own.mag + own.res})` : '') : own ? `${g.n} ${bir ? 'roketi' : 'mermisi'}, ${g.lot} adet (sende ${own.mag + own.res})` : `${g.n}, ${g.lot} yedek ${bir ? 'roketle' : 'mermiyle'}`; f.textContent = dolu ? 'Dolu' : H.lira(c); b.append(n, f); b.disabled = G.money < c || dolu; b.onclick = () => { if (G.money < c) return; G.money -= c; if (give(k, k === 'bomba' && !own ? g.lot - 1 : g.lot)) P.pick(k); G.sfx('cash'); shopDraw(); }; return b; }));
}
// giyim mağazasında oyuncunun önden görünüşü
function onizle(c) {
  const P = G.player, o = cam.position.clone(), q = cam.quaternion.clone(), f = cam.fov, a = cam.aspect, W0 = renderer.domElement; let h = P.h; for (let i = 0; i < 8 && W.blocked(P.x, P.z, P.x + Math.sin(h) * 3.4, P.z + Math.cos(h) * 3.4); i++) h += PI / 4; P.o.rotation.y = h;
  cam.position.set(P.x + Math.sin(h + .25) * 3, P.y + 1.25, P.z + Math.cos(h + .25) * 3); cam.lookAt(P.x, P.y + .93, P.z); const k = Math.min(W0.width, W0.height * c.width / c.height), y = k * c.height / c.width; cam.fov = Math.atan(.36 * W0.height / y) * 360 / PI; cam.updateProjectionMatrix(); draw(); c.getContext('2d').drawImage(W0, (W0.width - k) / 2, (W0.height - y) / 2, k, y, 0, 0, c.width, c.height);
  P.o.rotation.y = P.h; cam.position.copy(o); cam.quaternion.copy(q); cam.fov = f; cam.aspect = a; cam.updateProjectionMatrix(); draw();
}
// üstte açılan pencereler: lisanslar, tuşlar ve başarımlar
let acik = null, acan = null;
function pencere(id, b) { if (acik) $(acik).hidden = true; acik = id; if (id) { acan = b; $(id).hidden = false; $(id).scrollTop = 0; $(id).querySelector('.big').focus(); } else acan?.focus(); }
function events() {
  addEventListener('resize', resize); const game = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Tab']);
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (acik) { if (e.code === 'Escape') pencere(null); return; } if (state === 'play' && game.has(e.code)) e.preventDefault(); if (e.repeat) return; if (state === 'shop') { if (e.code === 'Escape' ? !(dukkan !== 'av' && Gar.don()) : e.code === 'KeyE') shopClose(); return; } if (Cem.acik && e.code === 'Escape') return Cem.kapat(); if (e.code === 'KeyP' || e.code === 'KeyM' || e.code === 'Escape') { pause(state === 'play'); return; } if (state === 'pause') { if (e.key === '+' || e.key === '=') H.zoom(1.6); if (e.key === '-') H.zoom(1 / 1.6); } if (state !== 'play') return; K.add(e.code); act(e.code); });
  addEventListener('keyup', e => { K.delete(e.code); if (e.code === 'KeyQ') Cem.birak(); }); addEventListener('blur', () => { K.clear(); m0 = m2 = tFire = false; pause(true); }); document.addEventListener('visibilitychange', () => { A.sus(document.hidden); if (document.hidden) pause(true); });
  // tarayıcı sesi ilk dokunuştan önce açtırmaz
  for (const n of ['pointerup', 'keyup']) addEventListener(n, () => { if (state === 'menu' || state === 'pause') A.start(); });
  document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === $('c'); if (locked && !l && state === 'play') pause(true); locked = l; if (l) noLock = false; }); document.addEventListener('pointerlockerror', () => { noLock = true; });
  const c = $('c'); c.addEventListener('mousedown', e => { if (state !== 'play') return; if (Cem.acik) return Cem.kapat(e.button === 0); if (!locked && !noLock) { lock(); if (e.button === 0 && !touch) return; } if (e.button === 0) { I.hit = true; m0 = true; } if (e.button === 2) m2 = true; }); addEventListener('mouseup', e => { if (e.button === 0) m0 = false; if (e.button === 2) m2 = false; }); $('avx').onclick = shopClose; addEventListener('mousemove', e => { if (state !== 'play' || touch || !(locked || noLock)) return; look(e.movementX * .0024, e.movementY * .0021); }); c.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => { if (Cem.acik) Cem.dondur(Math.sign(e.deltaY)); else if (state === 'play') camD = clamp(camD + Math.sign(e.deltaY) * .5, 3.5, 11); }, { passive: true });
  $('play').onclick = () => begin(!!saved); $('fresh').onclick = () => { saved = null; begin(false); }; $('resume').onclick = () => pause(false); $('giveup').onclick = () => { M.abort('Görevi bıraktın'); pause(false); }; $('mute').onclick = e => { A.setMute(!A.muted); e.target.textContent = A.muted ? 'Sesi aç' : 'Sesi kapat'; save(); }; document.querySelectorAll('#gfx button').forEach((b, i) => b.onclick = () => { level = i; manualQ = true; applyQ(); save(); }); document.querySelectorAll('#mevsim button').forEach((b, i) => b.onclick = () => { mevsim(i); showQ(); save(); }); for (const b of document.querySelectorAll('.lis')) b.onclick = () => pencere('lisans', b); $('tusb').onclick = () => pencere('tuslar', $('tusb')); $('tusl').append(document.querySelector('#menu .keys').cloneNode(true)); $('basb').addEventListener('click', () => pencere('basari', $('basb'))); for (const i of ['lisx', 'tusx', 'basx']) $(i).onclick = () => pencere(null);
  // dokunmatik
  const j = $('joy'), kn = $('knob'); let jid = null; const jm = e => { const r = j.getBoundingClientRect(), dx = (e.clientX - r.left - r.width / 2) / (r.width / 2), dy = (e.clientY - r.top - r.height / 2) / (r.height / 2), l = Math.max(1, hyp(dx, dy)); tc.x = dx / l; tc.y = dy / l; kn.style.transform = `translate(${tc.x * 36}px,${tc.y * 36}px)`; }; j.addEventListener('pointerdown', e => { jid = e.pointerId; j.setPointerCapture(jid); jm(e); }); j.addEventListener('pointermove', e => { if (e.pointerId === jid) jm(e); }); for (const n of ['pointerup', 'pointercancel']) j.addEventListener(n, () => { jid = null; tc.x = tc.y = 0; kn.style.transform = ''; });
  let lid = null, lx, ly; c.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; lid = e.pointerId; lx = e.clientX; ly = e.clientY; skip = true; }); c.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; look((e.clientX - lx) * .006, (e.clientY - ly) * .005); if (state === 'play' && hyp(e.clientX - lx, e.clientY - ly) > 3) ogrendi('bak'); lx = e.clientX; ly = e.clientY; }); c.addEventListener('pointerup', () => { lid = null; });
  for (const [id, dn, up] of [['tgas', () => tc.thr = 1, () => tc.thr = 0], ['tbrk', () => tc.thr = -1, () => tc.thr = 0], ['thb', () => tc.hb = true, () => tc.hb = false], ['hint', () => touch && act('KeyE')], ['sira', () => act('KeyG')], ['tpause', () => pause(true)], ['mini', () => pause(true)], ['tcar', () => act('KeyF')], ['thit', () => { I.hit = true; tFire = true; }, () => tFire = false], ['tgun', () => Cem.ac(true)], ['thorn', () => act('KeyH')]]) { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); dn(); }); if (up) for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, up); b.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); } // parmak kalkınca oluşan tıklama yeni açılan ekrandaki düğmeye gitmesin
  G.on('wasted', () => over('Yaralandın', 'Hastaneye kaldırılıyorsun')); G.on('busted', () => over('Yakalandın', 'Karakola götürülüyorsun')); G.on('enter', c => H.veh(SPEC[c.type].name + (c.type === 'taxi' ? ', mesai için T' : ''))); G.on('escaped', () => H.toast('İzini kaybettirdin')); G.on('repaint', c => recolor(c.o, c.color = pick(PAINT.filter(p => p !== c.color)))); G.on('save', save); G.on('mark', H.mark); G.on('got', t => H.toast(t, 3)); G.assist = touch; G.on('hurt', () => { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = .4; requestAnimationFrame(() => { f.style.transition = 'opacity .6s'; f.style.opacity = 0; }); });
}
function look(x, y) { if (Cem.acik) return Cem.oynat(x * 416, y * 476); yaw -= x; pitch = clamp(pitch + y, -.75, 1.2); idle = 0; }
function over(a, b) { Cem.kapat(); state = 'over'; endT = 4; $('oa').textContent = a; $('ob').textContent = b; $('over').className = a === 'Yakalandın' ? 'cop' : ''; $('over').hidden = false; }
async function respawn() {
  const P = G.player, cop = $('over').className === 'cop', s0 = W.world.spots[cop ? 'karakol' : 'hastane'], gy = S.failed && G.time - S.failT < 9 && W.world.spots[S.failed.at], s = gy && hyp(gy.x - s0.x, gy.z - s0.z) > 1300 ? gy : s0, fee = Math.min(cop ? 500 : 300, Math.round(G.money * .15)); if (P.car) { const c = P.car; c.driver = null; P.car = null; c.unseat(); } Sim.clearPolice(); P.x = s.x + s.ox * (s.gap + 1.5); P.z = s.z + s.oz * (s.gap + 1.5); P.y = W.ground(P.x, P.z); P.dead = false; P.hp = 100; P.down = 0; P.rx = 0; P.h = Math.atan2(-s.ox, -s.oz); P.o.visible = true; P.safe = G.time + 3; G.money -= fee; yaw = P.h; pitch = .15; if (W.world.hazir(P.x, P.z)) await W.world.hazirla(P.x, P.z); else await yolla(P.x, P.z); Sim.boot(); state = 'play'; $('over').hidden = true; H.toast(`${cop ? 'Kefalet' : 'Hastane masrafı'}: −${H.lira(fee)}` + (S.failed ? `. ${S.failed.name} ${S.failed.yan ? 'için' : 'görevini'} yeniden deneyebilirsin.` : ''), 6); save();
}
function input() {
  const k = c => K.has(c) ? 1 : 0, f = k('KeyW') || k('ArrowUp'), b = k('KeyS') || k('ArrowDown'), l = k('KeyA') || k('ArrowLeft'), r = k('KeyD') || k('ArrowRight'); let fw = f - b - tc.y, rt = r - l + tc.x; const s = Math.sin(yaw), c = Math.cos(yaw), n = Math.max(1, hyp(fw, rt)); I.mx = (s * fw - c * rt) / n; I.mz = (c * fw + s * rt) / n; I.thr = clamp(f - b + (tc.thr || (Math.abs(tc.y) > .6 && Math.abs(tc.y) > Math.abs(tc.x) * 1.3 ? -Math.sign(tc.y) : 0)), -1, 1); I.steer = clamp(r - l + Math.sign(tc.x) * tc.x * tc.x, -1, 1); I.jump = !!k('Space') || tc.hb; I.run = !!(k('ShiftLeft') || k('ShiftRight')) || (touch && hyp(tc.x, tc.y) > .92); I.fire = (m0 || tFire) && !!G.player.gun && !Cem.acik; I.aim = m2 && !Cem.acik; G.yaw = yaw; G.pitch = pitch;
}
function camera(dt) {
  const P = G.player, c = P.car; idle += dt; aimK = damp(aimK, P.aiming ? I.aim ? 1 : .45 : 0, 11, dt); if (G.kick) { pitch -= G.kick * .9; yaw += (Math.random() - .5) * G.kick * .7; G.kick = 0; } const D = [1, 1.45, .72][zoom]; let ty, d, tp = pitch;
  if (c) { const v = c.speed; if (idle > 1.1 && v > 2) { const want = c.vf < -2 ? c.h + PI : Math.atan2(c.vx, c.vz) * 1; yaw += angDiff(lerp(0, angDiff(want - yaw), 1)) * (1 - Math.exp(-3.2 * dt)); pitch = damp(pitch, .2, 2, dt); } d = (camD + 1.2 + v * .045 + (c.s.L - 2.25) * 1.3) * D; ty = c.y + (c.s.L > 4 ? 2.6 : 1.35); cam.fov = damp(cam.fov, 60 + clamp(v / 50) * 17, 4, dt); } else { d = lerp(camD * .78 * D, 2.05, aimK); ty = P.y + P.jy + 1.55 + aimK * .08; cam.fov = damp(cam.fov, I.aim && P.gun ? 47 : 60, 10, dt); } cam.updateProjectionMatrix();
  const s = Math.sin(yaw), k = Math.cos(yaw), cp = Math.cos(tp), sp = Math.sin(tp); let tx = P.x, tz = P.z; if (!c) { const o = .35 + aimK * .3; tx -= k * o; tz += s * o; } const f = W.blocked(tx, tz, tx - s * cp * (d + .5), tz - k * cp * (d + .5), ty + sp * d * .5); { const w = f ? Math.max(.9, d * f - .5) : d; camB = !c || camB == null ? w : w < camB ? damp(camB, w, 16, dt) : Math.min(w, damp(camB, w, 3.5, dt)); d = Math.min(d, camB); } let x = tx - s * cp * d, z = tz - k * cp * d; { const h = W.hit(x, z, .5, ty + sp * d); if (h && !h.o.c) { x += h.nx * h.d; z += h.nz * h.d; } } const un = altAt(x, z), dip = un && P.y < W.land(x, z) - .8, g = dip ? un.y + .35 : Math.max(W.ground(x, z, P.y + 1), W.SEA) + .35; let y = Math.max(g, ty + sp * d); if (dip && un.c) y = Math.min(y, W.land(x, z) - 1.35); camP.set(x, y, z); cam.position.copy(camP); const q = G.shake * G.shake * .7; cam.position.x += (Math.random() - .5) * q; cam.position.y += (Math.random() - .5) * q; cam.lookAt(x + s * 40 * cp, Math.min(y, ty + sp * d) - sp * 40 + (c ? 1.2 : 0), z + k * 40 * cp);
}
let camB = null; let last = 0, hudT = 0, sv = 0;
function hint() { const P = G.player, key = (k, t) => touch ? t : `${k}  ${t}`; if (state !== 'play') return ''; if (S.offer) return key('E', `${S.offer.yan ? 'Başla' : 'Görevi başlat'}: ${S.offer.name}`) + (S.cok && !touch ? '   G  Sıradaki' : ''); if (S.yer) return key('E', Gar.ipucu(S.yer)); if (S.av) return key('E', 'Silah ve mermi al'); if (S.shop) return key('E', 'Boya ve tamir ₺200'); if (S.git && bosta()) return key('E', `Sıradaki göreve taksiyle git: ${S.git.yer}, ₺${M.YOL_PARASI}`); if (P.car) { if (P.car.type === 'taxi' && !S.active && !S.fare && P.car.speed < 1) return key('T', 'Taksi mesaisine başla'); return ''; } const c = !touch && P.near(); if (c) return key('F', c.driver ? 'Sürücüyü indir ve bin' : c.s.iki ? 'Motosiklete bin' : 'Arabaya bin'); return ''; }
function frame(dt) {
  if (state === 'menu') { t0 += dt; menuKam(); Sim.step(dt, NOI); }
  else if (state === 'isin') { const yer = !uzakta; if (!isin.step(dt) && state === 'isin') { if (menuden) { t0 += dt; menuKam(); } else camera(dt); } if (yer && !uzakta) Sim.step(dt, NOI); H.step(dt, ''); }
  else if (state === 'play' && !W.world.hazir(G.player.x, G.player.z)) { yolla(G.player.x, G.player.z).then(() => { state = 'play'; }); return; }
  else if (state === 'play' || state === 'over') { if (Cem.acik) dt *= .2; input(); dayT += dt; const sub = Math.ceil(dt / .024); for (let i = 0; i < sub; i++) { Sim.step(dt / sub, state === 'play' ? I : NOI); I.use = I.hit = false; } G.dt = dt; if (skip) { if (S.say && !S.say.t) ogrendi('gec'); M.skip(); skip = false; } M.step(dt); if (state === 'play') { Gar.step(); kursStep(H.toast); Bas.step(dt); } Y.step(); camera(dt); if (state === 'over') { endT -= dt; if (endT < 0 && state === 'over') { state = 'bekle'; respawn(); } } H.step(dt, hint()); if (touch) { dugmeler(); $('sira').hidden = !S.cok; } if (state === 'play') ipuclari(dt); hudT += dt; if (hudT > .05) { hudT = 0; H.drawMini(yaw); } sv += dt; if (sv > 15 && !S.active) { sv = 0; save(); } }
  nefes(dt); W.tickLights(dt); G.night = sky.night; hour = fixH ?? 13 + 2.7 * Math.sin(1.25 + dayT * .0045); W.world.update(G.time, dt, sky.night); { const F = [{ x: G.player.x, z: G.player.z, r: G.player.car ? 9 : 4 }]; for (const c of G.cars) if (Math.abs(c.vf) > 1) F.push({ x: c.x, z: c.z, r: 6 }); W.world.birds?.(dt, G.time, G.player, F); } sky.update(hour, G.time, state === 'menu' || state === 'isin' ? cam.position : G.player.car ? new T.Vector3(G.player.x + Math.sin(yaw) * 28, G.player.y, G.player.z + Math.cos(yaw) * 28) : G.player.o.position);
  A.step(dt, state === 'isin' ? 'play' : state);
}
const tmpV = new T.Vector3(); const NOI = { mx: 0, mz: 0, thr: 0, steer: 0 };
/* Akıcılık denetimi: son iki saniyenin ortanca kare süresine bakar, bu yüzden tek tük duraklama (parça yüklenmesi, sekme değişimi) ayarı düşürmez.
   Hızlı ekranlarda hedef 70 kare, 60 Hz ekranda 60. Önce çözünürlük biraz, çok yavaşsa kademe iner */
const kareler = []; let sureK = 0, enKisa = 1, denendi = false; // sureK: son değişiklikten beri geçen süre
function denetle(raw) {
  if (raw > .2) return; sureK += raw; if (sureK < 2) { kareler.length = 0; return; } kareler.push(raw); if (kareler.length < 30 || kareler.reduce((a, b) => a + b, 0) < 2) return;
  kareler.sort((a, b) => a - b); const m = kareler[kareler.length >> 1]; enKisa = Math.min(enKisa, kareler[kareler.length >> 3]); fpsA[level] = kareler.length / kareler.reduce((a, b) => a + b, 0); kareler.length = 0;
  const hizli = enKisa < .0125, agir = hizli ? .0156 : .0185, olc = v => { qual = v; sureK = 0; resize(); };
  if (m > .027 && !manualQ && level > 0) { level--; applyQ(); } else if (m > agir && qual > (m > .027 ? manualQ ? .75 : .55 : .8) && !(manualQ && level === 2)) { denendi ||= qual < 1; olc(Math.max(.55, qual - .1)); }
  else if (m < (hizli ? .0095 : .0172) && qual < 1 && !touch && !denendi && sureK > 15) { denendi = true; olc(Math.min(1, qual + .1)); }
}
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (state === 'pause' || state === 'shop' || state === 'bekle' || window.__manual) { if (state !== 'play') A.step(raw, state); return; } const dt = clamp(raw, .001, .06); frame(dt); draw();
  if (state !== 'isin') denetle(raw); else sureK = 0;
}
window.__game = { DEN, get renderer() { return renderer; }, get sky() { return sky; }, get scene() { return scene; }, set qual(v) { qual = v; resize(); }, ORT, isinla, YERLER, get isin() { return isin; }, get uzakta() { return uzakta; }, G, S, M, W, Sim, H, Y, Gar, Bas, kurslar, get cam() { return cam; }, set hour(v) { fixH = v; }, get hour() { return hour; }, set yaw(v) { yaw = v; idle = 0; }, set pitch(v) { pitch = v; }, get state() { return state; }, get golge() { return golge; }, get zayif() { return zayif; }, get qual() { return qual; }, frame, draw, set level(v) { level = v; applyQ(); }, info: () => renderer.info.render, I, K, act };
boot();
