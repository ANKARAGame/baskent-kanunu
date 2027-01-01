// Ekran göstergeleri: mini harita, büyük harita, yazılar
import { T, clamp, hyp, PI, canvas } from './util.js';
import { world, district } from './world.js';
import { MAP, E, SECN, secI, secJ, secVar, silOf, edgesNear, inMap } from './harita.js';
import { yol, cizgi, MOR } from './yol.js';
import { G } from './sim.js';
import { S, AV } from './missions.js';
import { GUNS } from './guns.js';
import { radio } from './audio.js';
import { V as MAL } from './garaj.js';
import { yakinKurs } from './serbest.js';
const $ = i => document.getElementById(i), K = .2; let MX, MZ, MW, MH, W, H;
let map, mm, big, dist = '', last = {};
const set = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } };
const show = (id, v) => { const k = id + '_'; if (last[k] !== v) { last[k] = v; $(id).hidden = !v; } };
export const lira = v => '₺' + Math.round(v).toLocaleString('tr-TR');
/* haritanın bir bölümünü çizer; bütün şehir küçük ölçekte bir kez, oyuncunun çevresi ayrıntılı olarak hareket ettikçe */
const BN = new Map(), binalar = (i, j) => { const k = i * 100 + j; if (!BN.has(k)) BN.set(k, silOf(i, j).filter(s => s[6])); return BN.get(k); };
function ciz(g, x0, z0, x1, z1, kaba) {
  g.save(); g.fillStyle = '#d6cfc1'; g.fillRect(x0, z0, x1 - x0, z1 - z0); const ic = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return a < x1 && c > x0 && b < z1 && d > z0; }, P = (L, c) => { g.fillStyle = c; for (const p of L) { if (!kaba && !ic(p)) continue; g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); g.fill(); } };
  P(MAP.green, '#8bb36a'); P(MAP.pedA, '#ecdcb8'); P(MAP.su, '#7fb3c4'); g.strokeStyle = '#8d8578'; g.lineWidth = kaba ? 9 : 3; for (const l of MAP.rail.l) { g.beginPath(); for (let i = 0; i < l.length; i += 3) g[i ? 'lineTo' : 'moveTo'](l[i], l[i + 2]); g.stroke(); }
  for (let i = secI(x0); i <= secI(x1); i++) for (let j = secJ(z0); j <= secJ(z1); j++) if (secVar(i, j)) for (const [x, z, w, d, a, f] of binalar(i, j)) { const c = Math.cos(a), s = Math.sin(a), u = w / 2, v = d / 2; g.fillStyle = f > 9 ? '#a3adb0' : '#bcb4a5'; g.beginPath(); g.moveTo(x - c * u + s * v, z - s * u - c * v); g.lineTo(x + c * u + s * v, z + s * u - c * v); g.lineTo(x + c * u - s * v, z + s * u + c * v); g.lineTo(x - c * u - s * v, z - s * u + c * v); g.fill(); }
  g.lineCap = g.lineJoin = 'round'; for (const l of MAP.sur) { g.strokeStyle = '#7d5f3c'; g.lineWidth = kaba ? 9 : 5; g.beginPath(); for (let i = 0; i < l.length; i += 2) g[i ? 'lineTo' : 'moveTo'](l[i], l[i + 1]); g.stroke(); }
  for (const e of (kaba ? [...E] : edgesNear((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 60)).sort((a, b) => (a.k || 0) - (b.k || 0) || a.w - b.w)) { if (kaba && e.c === 'service') continue; g.strokeStyle = e.k === -1 ? '#3b3f44' : e.c === 'service' ? '#75787b' : '#55595e'; g.lineWidth = kaba ? Math.max(e.w > 5 ? 16 : 9, e.w * 2) : Math.max(5, e.w * 2); g.beginPath(); e.p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.stroke(); } 
  // haritanın dışı en son tek parça boyanır; bölgeye kırpma (clip) her şekli ayrı ayrı on kat yavaşlatıyordu
  g.fillStyle = '#8f8a80'; g.beginPath(); g.rect(x0 - 50, z0 - 50, x1 - x0 + 100, z1 - z0 + 100); MAP.reg.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.closePath(); g.fill('evenodd'); g.restore();
}
const YN = 1200; let yer = null, yx = 1e9, yz = 1e9; function yakin(x, z) { if (Math.abs(x - yx) < 280 && Math.abs(z - yz) < 280) return; yer ||= canvas(YN, YN, () => { }); yx = Math.round(x); yz = Math.round(z); const g = yer.getContext('2d'); g.setTransform(1, 0, 0, 1, YN / 2 - yx, YN / 2 - yz); ciz(g, yx - YN / 2, yz - YN / 2, yx + YN / 2, yz + YN / 2, 0); }
let YL = [], secili = null, isinla, engel, secT = 0;
export function init(yerler, is, en) {
  YL = yerler; isinla = is; engel = en;
  MX = MAP.X0 - 40; MZ = MAP.Z0 - 40; MW = MAP.W - MAP.X0 + 80; MH = MAP.H - MAP.Z0 + 80; W = Math.round(MW * K); H = Math.round(MH * K); map = canvas(W, H, g => { g.scale(K, K); g.translate(-MX, -MZ); ciz(g, MX, MZ, MX + MW, MZ + MH, 1);  }); mm = $('mini').getContext('2d'); big = $('bigmap').getContext('2d'); denetim();
}
const hat = (g, r, c, w) => { g.lineJoin = g.lineCap = 'round'; g.beginPath(); r.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.strokeStyle = 'rgba(16,39,44,.7)'; g.lineWidth = w * 1.6; g.stroke(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
// yol tarifi: önce oyuncunun koyduğu işarete, işaret yoksa görev hedefine
const tarif = (g, w) => { const t = yol.hedef || S.target; if (t) hat(g, cizgi(G.player, t), yol.hedef ? MOR : '#ffc64a', w); };
let bk = 1; function blip(g, x, y, c, l, r = 8) { r *= bk; g.fillStyle = '#10272c'; g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (l) { g.fillStyle = '#10272c'; g.font = '800 ' + r * 1.45 + 'px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l, x, y + 1); } }
function blips(g, pt, edge) {
  const sp = world.spots; for (const [k, l] of [['boya1', 'B'], ['boya2', 'B'], ['hastane', '+'], ['karakol', 'P'], ...AV.map(k => [k, 'A']), ['galeri', 'G'], ['terzi', 'T'], ['ev1', 'E'], ['ev2', 'E'], ['ev3', 'E']]) { const p = pt(sp[k].x, sp[k].z); if (!edge || p[2]) blip(g, p[0], p[1], l === 'E' && MAL.evler.includes(k) ? '#ffc64a' : l === 'A' ? '#a6e07a' : '#8fd6dc', l, l === 'A' ? 8 : 7); } if (MAL.dis && MAL.dis.c !== G.player.car) { const p = pt(MAL.dis.c.x, MAL.dis.c.z); if (!edge || p[2]) blip(g, p[0], p[1], '#ffffff', '', 6); } if (edge) for (const k of yakinKurs(140)) { const p = pt(k.x, k.z); if (p[2]) blip(g, p[0], p[1], '#ffb02e', '', 5); }
  for (const c of G.cars) if (c.driver === 'cop' && !c.dead) { const p = pt(c.x, c.z); if (!edge || p[2]) blip(g, p[0], p[1], Math.floor(G.time * 4) % 2 ? '#ff4b3a' : '#3f7bff', '', 5); } for (const c of G.cops) { const p = pt(c.x, c.z); if (p[2]) blip(g, p[0], p[1], '#3f7bff', '', 3); }
  for (const h of G.peds) if (h.hay && !h.bitti) { const p = pt(h.x, h.z); if (p[2]) blip(g, p[0], p[1], '#ff4b3a', '', 4); } for (const c of G.cars) if (c.dusman && !c.dead) { const p = pt(c.x, c.z); if (!edge || p[2]) blip(g, p[0], p[1], '#ff4b3a', '', 6); }
  for (const b of S.blips) { const p = pt(b.x, b.z, !b.m.yan); if (!b.m.yan || !edge || p[2]) blip(g, p[0], p[1], b.m.yan ? '#7ddc6a' : '#ff7d5e', b.l, b.m.yan ? 8 : 9); } if (S.target) { const p = pt(S.target.x, S.target.z, 1); blip(g, p[0], p[1], '#ffc64a', '', 7); } if (yol.hedef && edge && !g.canvas.id.startsWith('big')) { const p = pt(yol.hedef.x, yol.hedef.z, 1); blip(g, p[0], p[1], MOR, '', 8); }
}
const arrow = (g, x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#fff'; g.strokeStyle = '#10272c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .72, s * .8); g.lineTo(0, s * .4); g.lineTo(-s * .72, s * .8); g.closePath(); g.fill(); g.stroke(); g.restore(); };
export function drawMini(yaw) {
  const g = mm, w = 440, h = 280, P = G.player, sp = P.car ? P.car.speed : 0, s = 2.5 - clamp(sp / 45) * .9, cx = w / 2, cy = h * .66, rot = yaw + PI; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#8f8a80'; g.fillRect(0, 0, w, h); g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(s, s); g.translate(-P.x, -P.z); yakin(P.x, P.z); g.drawImage(yer, yx - YN / 2, yz - YN / 2); tarif(g, 6.6 / s); g.restore(); const c = Math.cos(rot), n = Math.sin(rot);
  blips(g, (x, z, cl) => { const dx = (x - P.x) * s, dz = (z - P.z) * s; let a = cx + dx * c - dz * n, b = cy + dx * n + dz * c; const ok = a > 0 && a < w && b > 0 && b < h; if (cl) { a = clamp(a, 14, w - 14); b = clamp(b, 14, h - 14); } return [a, b, ok]; }, true); arrow(g, cx, cy, -(P.h + PI) + rot, 13);
  if (G.stars && G.seen && Math.floor(G.time * 3) % 2) { g.strokeStyle = '#ff4b3a'; g.lineWidth = 10; g.strokeRect(0, 0, w, h); }
}
const YER = [['Kızılay Meydanı', 520, 532], ['Güvenpark', 420, 745], ['Sakarya', 690, 420], ['Kocatepe', 1085, 1000], ['Kolej', 1190, 215], ['Bakanlıklar', 330, 960], ['Atatürk Bulvarı', 560, 160], ['Meşrutiyet', 790, 860], ['Necatibey', 180, 240], ['Kültür', 850, 640], ['Sıhhiye', 600, -300], ['Abdi İpekçi Parkı', 760, -225], ['Adliye', 385, -517], ['Kurtuluş Parkı', 1330, -110], ['Gençlik Parkı', 190, -1130], ['Opera', 500, -1390], ['Ulus Meydanı', 600, -1740], ['Hacı Bayram', 850, -2050], ['Ankara Kalesi', 1420, -1560], ['Hamamönü', 1500, -930], ['Samanpazarı', 1240, -1240], ['Hastaneler', 1180, -560], ['Kurtuluş', 1840, -120], ['Cebeci', 2290, -560], ['Dikimevi', 2500, -800], ['Mülkiye', 2150, -330], ['Hacettepe', 1700, -700], ['Ulucanlar', 2080, -1270], ['Altındağ', 1850, -2050], ['Aktaş', 2400, -1740], ['Yenidoğan', 2300, -2480], ['Bentderesi', 1330, -2180], ['Dışkapı', 1040, -3120], ['Örnek', 2560, -3180], ['Gültepe', 2980, -2440], ['Plevne', 2820, -1880], ['Demirlibahçe', 2800, -1090], ['50. Yıl Parkı', 2434, 220], ['Akdere', 3040, 620], ['Beştepe', -3480, -120], ['Rüzgarlı', 330, -2230], ['İncesu', 1680, 760], ['Topraklık', 2200, 640], ['Libya Caddesi', 1290, 700], ['Kavaklıdere', 1000, 2250], ['Kuğulu Park', 1034, 2655], ['Ayrancı', 100, 2750], ['Aziziye', 460, 3820], ['Çankaya', 1330, 3950], ['Atakule', 695, 4404], ['Güvenevler', 620, 3080], ['Dikmen', -830, 5140], ['Dikmen Vadisi', -232, 4531], ['Sokullu', -1050, 4350], ['Öveçler', -1750, 3350], ['Balgat', -2560, 2350], ['Çukurambar', -3600, 2350], ['Söğütözü', -3550, 1500], ['AŞTİ', -3026, 844], ['Eskişehir Yolu', -5000, 1950], ['Mustafa Kemal Mah.', -7000, 1150], ['Emek', -2400, 530], ['Bahçelievler', -1900, 0], ['Beşevler', -2200, -700], ['Anıttepe', -650, -650], ['Anıtkabir', -853, 18], ['Maltepe', -60, -330], ['Devlet Mahallesi', -300, 1750], ['Küçükesat', 1700, 1980], ['100. Yıl', -3930, 3200], ['Akköprü', -1250, -2800], ['İskitler', -450, -2650], ['Gazi Mahallesi', -2850, -2050], ['Gazi Üniversitesi', -2300, -1560], ['Tandoğan', -1300, -950], ['Millet Bahçesi', -900, -2080], ['Ankara Garı', -365, -1138], ['Varlık', -1400, -3640], ['Işınlar', -2750, -3800], ['Etlik', -400, -3900], ['Ata Sanayi', -504, -3400], ['Ziraat Fakültesi', 1250, -3850], ['Aydınlıkevler', 2400, -3850], ['Cebeci Asri Mezarlığı', 3594, -2636], ['Şafaktepe', 3450, -1330], ['Abidinpaşa', 3580, -200]], ANA = new Set(['Kızılay Meydanı', 'Kocatepe', 'Sıhhiye', 'Ulus Meydanı', 'Ankara Kalesi', 'Cebeci', 'Dışkapı', 'Kavaklıdere', 'Çankaya', 'Dikmen', 'Öveçler', 'Balgat', 'Çukurambar', 'Söğütözü', 'Mustafa Kemal Mah.', 'Bahçelievler', 'Anıtkabir', 'Sokullu', 'Akköprü', 'İskitler', 'Gazi Mahallesi', 'Aydınlıkevler']);
/* Büyük harita. Geniş ekranda solda bütün şehir, sağda yaklaşılıp gezilebilen harita; dar ekranda yalnız gezilebilen harita.
   V: görünümün ortası ve ölçeği (metre başına CSS pikseli). Panolar tuval pikseliyle: x0, w, h, s, cx, cz */
const V = { x: 0, z: 0, s: 0 }, YAK = 3; let sol = null, sag = null, tile = null, tz = 0, rq = 0; const dpr = () => Math.min(2, devicePixelRatio);
function yerles() {
  const c = $('bigmap'), w = c.width, h = c.height, d = dpr(), dar = w < h * 1.1 || w < 600 * d, a = dar ? -8 : Math.round(Math.min(h * MW / MH + 24, w * .52)), r = w - a - 8, fit = Math.min(r / MW, h / MH) / d;
  sol = dar ? null : { x0: 0, w: a, h, s: Math.min(a / MW, h / MH), cx: MX + MW / 2, cz: MZ + MH / 2 }; if (!V.s) V.s = Math.max(r / 1500, h / (dar ? 2400 : 1150)) / d; V.s = clamp(V.s, fit, YAK);
  const s = V.s * d, hw = r / 2 / s, hh = h / 2 / s; V.x = hw * 2 > MW ? MX + MW / 2 : clamp(V.x, MX + hw, MX + MW - hw); V.z = hh * 2 > MH ? MZ + MH / 2 : clamp(V.z, MZ + hh, MZ + MH - hh); sag = { x0: a + 8, w: r, h, s, cx: V.x, cz: V.z, son: V.s <= fit * 1.001 };
}
const ekran = (q, x, z) => [q.x0 + q.w / 2 + (x - q.cx) * q.s, q.h / 2 + (z - q.cz) * q.s], dunya = (q, a, b) => [q.cx + (a - q.x0 - q.w / 2) / q.s, q.cz + (b - q.h / 2) / q.s];
// ayrıntılı zemin kenar payıyla bir kez çizilir; gezerken kaydırılır, yaklaşırken önce ölçeklenip durunca yeniden çizilir
function zemin(g, q, canli) {
  const [x0, z0] = dunya(q, q.x0, 0), [x1, z1] = dunya(q, q.x0 + q.w, q.h), kap = tile && tile.x0 <= x0 && tile.z0 <= z0 && tile.x1 >= x1 && tile.z1 >= z1, ayni = tile && Math.abs(tile.s / q.s - 1) < 1e-6; clearTimeout(tz);
  const harita = () => { const [a, b] = ekran(q, MX, MZ); g.drawImage(map, a, b, MW * q.s, MH * q.s); }; if (q.s < .3) return harita();
  if (!(ayni && kap)) { if (canli && !ayni) { harita(); tz = setTimeout(() => drawBig(), 140); if (!tile) return; } else { const px = q.w * .2, pz = q.h * .2, w = Math.ceil(q.w + px * 2), h = Math.ceil(q.h + pz * 2), c = tile?.c || document.createElement('canvas'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const t = c.getContext('2d', { willReadFrequently: true }), a = x0 - px / q.s, b = z0 - pz / q.s; tile = { c, s: q.s, x0: a, z0: b, x1: a + w / q.s, z1: b + h / q.s }; t.setTransform(q.s, 0, 0, q.s, -a * q.s, -b * q.s); ciz(t, a, b, tile.x1, tile.z1, 0); } }
  const [a, b] = ekran(q, tile.x0, tile.z0), k = q.s / tile.s; k === 1 ? g.drawImage(tile.c, Math.round(a), Math.round(b)) : g.drawImage(tile.c, a, b, tile.c.width * k, tile.c.height * k);
}
const igne = (g, x, y, r) => { g.fillStyle = MOR; g.strokeStyle = '#10272c'; g.lineWidth = r / 4; g.beginPath(); g.arc(x, y - r * 1.9, r, PI * .8, PI * 2.2); g.lineTo(x, y); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - r * 1.9, r * .38, 0, 7); g.fill(); };
// ışınlanma simgesi: beyaz daire içinde aşağı ok; yer adının üstünde durur
const PIM = 22, isinIm = (g, x, y, r, s) => { g.fillStyle = '#10272c'; g.beginPath(); g.arc(x, y, r * (s ? 1.45 : 1.2), 0, 7); g.fill(); g.fillStyle = s ? '#ffc64a' : '#fff'; g.beginPath(); g.arc(x, y, r * (s ? 1.25 : 1), 0, 7); g.fill(); g.fillStyle = '#10272c'; for (const o of [-.48, .1]) { g.beginPath(); g.moveTo(x - r * .5, y + r * o); g.lineTo(x + r * .5, y + r * o); g.lineTo(x, y + r * (o + .52)); g.fill(); } };
function sec(y) { secili = y; secT = performance.now(); $('isl').hidden = true; $('isb').setAttribute('aria-expanded', false); const e = engel(), b = $('isg'); b.hidden = !y; if (y) { b.textContent = e || `Işınlan: ${y.ad}`; b.disabled = !!e; } }
function pane(g, q, genel, f, canli) {
  const { x0, w, h, s } = q, d = dpr(), pt = (x, z, cl) => { let [a, b] = ekran(q, x, z); const ok = a > x0 && a < x0 + w && b > 0 && b < h; if (cl) { a = clamp(a, x0 + 14, x0 + w - 14); b = clamp(b, 14, h - 14); } return [a, b, ok]; };
  g.save(); g.beginPath(); g.rect(x0, 0, w, h); g.clip(); g.fillStyle = '#8f8a80'; g.fillRect(x0, 0, w, h); if (genel) g.drawImage(map, ...ekran(q, MX, MZ), MW * s, MH * s); else zemin(g, q, canli); g.save(); const o = ekran(q, 0, 0); g.translate(o[0], o[1]); g.scale(s, s); tarif(g, 5 * d / s); g.restore();
  g.textAlign = 'center'; g.font = '700 ' + f + 'px Archivo, sans-serif'; g.lineWidth = f / 4; g.lineJoin = 'round'; g.strokeStyle = 'rgba(16,39,44,.75)'; g.fillStyle = '#fff'; const D = []; for (const [n, x, z] of [...YER].sort((a, b) => ANA.has(b[0]) - ANA.has(a[0]))) { if (s < .3 * d && !ANA.has(n)) continue; const p = pt(x, z), m = g.measureText(n).width / 2 + 6; p[0] = clamp(p[0], x0 + m, x0 + w - m); if (p[2] && !D.some(q => Math.abs(q[0] - p[0]) < q[2] + m - 6 && Math.abs(q[1] - p[1]) < f * 1.1)) { D.push([p[0], p[1], m]); g.strokeText(n, p[0], p[1]); g.fillText(n, p[0], p[1]); } }
  if (genel && sag && !sag.son) { const [a, b] = ekran(q, ...dunya(sag, sag.x0, 0)); g.strokeStyle = '#fff'; g.lineWidth = 1.5 * d; g.strokeRect(a, b, sag.w / sag.s * s, sag.h / sag.s * s); }
  bk = d; blips(g, pt, !genel); bk = 1; for (const y of YL) { const p = pt(y.x, y.z); if (p[2]) isinIm(g, p[0], p[1] - PIM * d, (genel ? 7 : 11) * d, y === secili); } const P = pt(G.player.x, G.player.z); arrow(g, P[0], P[1], -(G.player.h + PI), 14 * d); if (yol.hedef) { const p = pt(yol.hedef.x, yol.hedef.z); igne(g, p[0], p[1], (genel ? 7 : 10) * d); } g.restore();
}
export function drawBig(canli) {
  const g = big, d = dpr(); yerles(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#10272c'; g.fillRect(0, 0, $('bigmap').width, $('bigmap').height); if (sol) pane(g, sol, true, 12 * d); pane(g, sag, false, (sol ? 15 : 14) * d, canli); $('zsil').hidden = !yol.hedef; $('zin').disabled = V.s >= YAK; $('zout').disabled = sag.son;
}
const ciz2 = () => { rq ||= requestAnimationFrame(() => { rq = 0; if (!$('pause').hidden) drawBig(true); }); };
// harita açılınca oyuncunun çevresi
export function acBig() { V.x = G.player.x; V.z = G.player.z; V.s = 0; tile = null; sec(null); drawBig(); }
// (a, b) tuval noktası yerinde kalarak yaklaş ya da uzaklaş
export function zoom(k, a, b) { if (!sag) return; a ??= sag.x0 + sag.w / 2; b ??= sag.h / 2; const [x, z] = dunya(sag, a, b); V.s = clamp(V.s * k, 0, YAK); yerles(); const [u, v] = dunya(sag, a, b); V.x += x - u; V.z += z - v; ciz2(); }
function isaretle(x, z) { if (!inMap(x, z)) return false; yol.hedef = { x, z }; G.emit('save'); return true; }
function denetim() {
  const c = $('bigmap'), T = new Map(), nk = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; }; let yolu = 0, solda = false;
  c.addEventListener('pointerdown', e => { if (e.button) return; try { c.setPointerCapture(e.pointerId); } catch { } const p = nk(e); if (!T.size) { yolu = 0; solda = !!sol && p[0] < sol.w; } else yolu = 1e9; T.set(e.pointerId, p); });
  c.addEventListener('pointermove', e => { const o = T.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse') c.style.cursor = 'crosshair'; return; } const p = nk(e), dx = p[0] - o[0], dy = p[1] - o[1]; yolu += hyp(dx, dy); const esik = (e.pointerType === 'mouse' ? 5 : 11) * dpr(); if (yolu < esik) return T.set(e.pointerId, [...o]); c.style.cursor = 'grabbing';
    if (solda) { [V.x, V.z] = dunya(sol, p[0], p[1]); T.set(e.pointerId, p); return ciz2(); }
    const q = [...T].find(([i]) => i !== e.pointerId)?.[1]; T.set(e.pointerId, p); if (q) { const a = hyp(o[0] - q[0], o[1] - q[1]) || 1, b = hyp(p[0] - q[0], p[1] - q[1]) || 1; V.x -= dx / 2 / sag.s; V.z -= dy / 2 / sag.s; yerles(); zoom(b / a, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); } else { V.x -= dx / sag.s; V.z -= dy / sag.s; yerles(); ciz2(); } });
  c.addEventListener('pointerup', e => { const p = T.get(e.pointerId); if (!p) return; T.delete(e.pointerId); c.style.cursor = 'crosshair'; if (T.size || yolu >= (e.pointerType === 'mouse' ? 5 : 11) * dpr()) return; const q = solda ? sol : sag, r = (e.pointerType === 'mouse' ? 14 : 22) * dpr(), t = yol.hedef;
    if (t) { const [a, b] = ekran(q, t.x, t.z); if (hyp(p[0] - a, p[1] - b) < r || hyp(p[0] - a, p[1] - b + 19 * dpr()) < r) { yol.hedef = null; G.emit('save'); return drawBig(); } }
    { let y = null, m = r * 1.15; for (const k of YL) { const [a, b] = ekran(q, k.x, k.z), u = hyp(p[0] - a, p[1] - b + PIM * dpr()); if (u < m) { m = u; y = k; } } if (y) { sec(y); return drawBig(); } } if (secili) sec(null);
    const [x, z] = dunya(q, p[0], p[1]); if (isaretle(x, z) && solda) { V.x = x; V.z = z; } drawBig(); });
  c.addEventListener('pointercancel', e => { T.delete(e.pointerId); yolu = 1e9; });
  c.addEventListener('wheel', e => { e.preventDefault(); const p = nk(e), k = Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0018); sol && p[0] < sol.w ? zoom(k) : zoom(k, p[0], p[1]); }, { passive: false });
  $('isl').replaceChildren(...YL.map(y => { const b = document.createElement('button'); b.textContent = y.ad; b.onclick = () => { sec(y); V.x = y.x; V.z = y.z; drawBig(); $('isg').focus(); }; return b; }));
  $('isb').onclick = () => { const a = $('isl').hidden; if (a) sec(null); $('isl').hidden = !a; drawBig(); $('isb').setAttribute('aria-expanded', a); }; $('isg').onclick = () => secili && performance.now() - secT > 350 && isinla(secili); // telefonda simgeye dokunuşun tıklaması, altında beliren düğmeye gitmesin
 
  $('zin').onclick = () => zoom(1.6); $('zout').onclick = () => zoom(1 / 1.6); $('zben').onclick = () => { V.x = G.player.x; V.z = G.player.z; drawBig(); }; $('zsil').onclick = () => { yol.hedef = null; G.emit('save'); drawBig(); };
}
let bt = 0, tt = 0, dt_ = 0, ct = 0, vt = 0;
export function banner(a, b, cls) { const e = $('banner'); e.className = cls; $('b1').textContent = a; $('b2').textContent = b; e.hidden = false; bt = 4.2; }
export function toast(m, t = 4) { $('toast').textContent = m; $('toast').hidden = false; tt = t; }
export function count(n) { $('count').textContent = n; $('count').hidden = false; ct = .95; }
export function veh(n) { $('veh').textContent = n; $('veh').hidden = false; vt = 3; }
let mny = 0;
export function mark(k) { const e = $('mark'); e.className = k > 1 ? 'head' : ''; e.hidden = false; mk = .14; }
let mk = 0;
export function step(dt, hint) {
  const P = G.player; for (const [id, v] of [['banner', bt -= dt], ['toast', tt -= dt], ['count', ct -= dt], ['veh', vt -= dt], ['area', dt_ -= dt]]) if (v <= 0 && !$(id).hidden) $(id).hidden = true;
  mny += (G.money - mny) * Math.min(1, dt * 7); if (Math.abs(mny - G.money) < 1) mny = G.money; set('money', lira(mny));
  const st = G.stars + (G.seen || !G.stars ? '' : Math.floor(G.time * 2.5) % 2 ? 'x' : 'y'); if (last.st !== st) { last.st = st; $('stars').className = st.endsWith('x') ? 'dim' : ''; [...$('stars').children].forEach((e, i) => e.classList.toggle('on', i < G.stars)); $('stars').hidden = !G.stars; $('stars').setAttribute('aria-label', G.stars + ' yıldız aranıyorsun'); }
  const hp = Math.round(P.hp); if (last.hp !== hp) { last.hp = hp; $('hp').style.width = hp + '%'; $('hp').style.background = hp < 30 ? '#ff4b3a' : ''; } const c = P.car, chp = c ? Math.round(c.hp) : -1; if (last.chp !== chp) { last.chp = chp; $('chpw').hidden = !c; if (c) $('chp').style.width = chp + '%'; }
  if (mk > 0 && (mk -= dt) <= 0) $('mark').hidden = true; const gn = P.gun && P.guns[P.gun]; show('gun', !!gn); if (gn) { set('gn', GUNS[P.gun].n); set('gm', P.rel > 0 && P.gun !== 'bomba' ? 'Dolduruluyor' : GUNS[P.gun].mag > 1 ? gn.mag + ' / ' + gn.res : '×' + (gn.mag + gn.res)); } show('xh', !!gn && !P.dead); const xs = P.aiming ? '' : 'wide'; if (last.xs !== xs) { last.xs = xs; $('xh').className = xs; }
  show('speedo', !!c); if (c) { set('kmh', String(Math.round(c.speed * 3.6))); set('rad', radio.names[radio.i]); }
  show('obj', !!S.objective); if (S.objective) set('objt', S.objective); const tm = S.timer != null; show('timer', tm); if (tm) { const q = Math.max(0, S.timer); set('timer', Math.floor(q / 60) + ':' + String(Math.floor(q % 60)).padStart(2, '0')); $('timer').classList.toggle('low', q < 12 && !S.krono); } show('extra', !!S.extra); if (S.extra) { set('exl', S.extra.label); $('exv').style.width = clamp(S.extra.v) * 100 + '%'; }
  show('say', !!S.say); if (S.say) { set('who', S.say.who); set('line', S.say.text); } show('hint', !!hint); if (hint) set('hint', hint);
  const d = district(P.x, P.z); if (d !== dist) { dist = d; $('area').textContent = d; $('area').hidden = false; dt_ = 3.5; } if (S.target) { const q = hyp(S.target.x - P.x, S.target.z - P.z); set('dist', q > 950 ? (q / 1000).toFixed(1) + ' km' : Math.round(q / 5) * 5 + ' m'); } else set('dist', '');
}
