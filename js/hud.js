// Ekran göstergeleri: mini harita, büyük harita, yazılar
import { T, clamp, hyp, PI, canvas } from './util.js';
import { world, district } from './world.js';
import { MAP, E, SECN, secI, secJ, secVar, silOf, edgesNear, route } from './harita.js';
import { G } from './sim.js';
import { S } from './missions.js';
import { GUNS } from './guns.js';
import { radio } from './audio.js';
const $ = i => document.getElementById(i), K = .2; let MX, MZ, MW, MH, W, H;
let map, mm, big, dist = '', last = {};
const set = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } };
const show = (id, v) => { const k = id + '_'; if (last[k] !== v) { last[k] = v; $(id).hidden = !v; } };
export const lira = v => '₺' + Math.round(v).toLocaleString('tr-TR');
/* haritanın bir bölümünü çizer; bütün şehir küçük ölçekte bir kez, oyuncunun çevresi ayrıntılı olarak hareket ettikçe */
const BN = new Map(), binalar = (i, j) => { const k = i * 100 + j; if (!BN.has(k)) BN.set(k, silOf(i, j).filter(s => s[6])); return BN.get(k); };
function ciz(g, x0, z0, x1, z1, kaba) {
  g.fillStyle = '#8f8a80'; g.fillRect(x0, z0, x1 - x0, z1 - z0); g.save(); g.fillStyle = '#d6cfc1'; g.beginPath(); MAP.reg.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.fill(); g.clip(); const ic = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return a < x1 && c > x0 && b < z1 && d > z0; }, P = (L, c) => { g.fillStyle = c; for (const p of L) { if (!kaba && !ic(p)) continue; g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); g.fill(); } };
  P(MAP.green, '#8bb36a'); P(MAP.pedA, '#ecdcb8'); P(MAP.su, '#7fb3c4'); g.strokeStyle = '#8d8578'; g.lineWidth = kaba ? 9 : 3; for (const l of MAP.rail.l) { g.beginPath(); for (let i = 0; i < l.length; i += 3) g[i ? 'lineTo' : 'moveTo'](l[i], l[i + 2]); g.stroke(); }
  for (let i = secI(x0); i <= secI(x1); i++) for (let j = secJ(z0); j <= secJ(z1); j++) if (secVar(i, j)) for (const [x, z, w, d, a, f] of binalar(i, j)) { const c = Math.cos(a), s = Math.sin(a), u = w / 2, v = d / 2; g.fillStyle = f > 9 ? '#a3adb0' : '#bcb4a5'; g.beginPath(); g.moveTo(x - c * u + s * v, z - s * u - c * v); g.lineTo(x + c * u + s * v, z + s * u - c * v); g.lineTo(x + c * u - s * v, z + s * u + c * v); g.lineTo(x - c * u - s * v, z - s * u + c * v); g.fill(); }
  g.lineCap = g.lineJoin = 'round'; for (const l of MAP.sur) { g.strokeStyle = '#7d5f3c'; g.lineWidth = kaba ? 9 : 5; g.beginPath(); for (let i = 0; i < l.length; i += 2) g[i ? 'lineTo' : 'moveTo'](l[i], l[i + 1]); g.stroke(); }
  for (const e of (kaba ? [...E] : edgesNear((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 60)).sort((a, b) => (a.k || 0) - (b.k || 0) || a.w - b.w)) { if (kaba && e.c === 'service') continue; g.strokeStyle = e.k === -1 ? '#3b3f44' : e.c === 'service' ? '#75787b' : '#55595e'; g.lineWidth = kaba ? Math.max(e.w > 5 ? 16 : 9, e.w * 2) : Math.max(5, e.w * 2); g.beginPath(); e.p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.stroke(); } g.restore();
}
const YN = 1200; let yer = null, yx = 1e9, yz = 1e9; function yakin(x, z) { if (Math.abs(x - yx) < 280 && Math.abs(z - yz) < 280) return; yer ||= canvas(YN, YN, () => { }); yx = Math.round(x); yz = Math.round(z); const g = yer.getContext('2d'); g.setTransform(1, 0, 0, 1, YN / 2 - yx, YN / 2 - yz); ciz(g, yx - YN / 2, yz - YN / 2, yx + YN / 2, yz + YN / 2, 0); }
export function init() {
  MX = MAP.X0 - 40; MZ = MAP.Z0 - 40; MW = MAP.W - MAP.X0 + 80; MH = MAP.H - MAP.Z0 + 80; W = Math.round(MW * K); H = Math.round(MH * K); map = canvas(W, H, g => { g.scale(K, K); g.translate(-MX, -MZ); ciz(g, MX, MZ, MX + MW, MZ + MH, 1);  }); mm = $('mini').getContext('2d'); big = $('bigmap').getContext('2d');
}
let wy = null, wk = ''; const way = (P, t) => { const k = [P.x / 6 | 0, P.z / 6 | 0, t.x / 6 | 0, t.z / 6 | 0, !P.car].join(); if (k !== wk) { wk = k; wy = route(P.x, P.z, P.car ? P.car.h : P.h, t.x, t.z); } wy[0] = [P.x, P.z]; return wy; };
function layer(g, s, yaw, full) {
  if (full) { if (full < 2) g.drawImage(map, MX, MZ, MW, MH); } else { yakin(G.player.x, G.player.z); g.drawImage(yer, yx - YN / 2, yz - YN / 2); } if (S.target) { const P = G.player, r = way(P, S.target); g.strokeStyle = '#ffc64a'; g.lineWidth = 5.5 / s * 1.2; g.lineJoin = 'round'; g.beginPath(); r.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }
}
function blip(g, x, y, c, l, r = 8) { g.fillStyle = '#10272c'; g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (l) { g.fillStyle = '#10272c'; g.font = '800 ' + r * 1.45 + 'px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l, x, y + 1); } }
function blips(g, pt, edge) {
  const sp = world.spots; for (const [k, l] of [['boya1', 'B'], ['boya2', 'B'], ['hastane', '+'], ['karakol', 'P'], ['av', 'A']]) { const p = pt(sp[k].x, sp[k].z); if (!edge || p[2]) blip(g, p[0], p[1], '#8fd6dc', l, 7); }
  for (const c of G.cars) if (c.driver === 'cop' && !c.dead) { const p = pt(c.x, c.z); if (!edge || p[2]) blip(g, p[0], p[1], Math.floor(G.time * 4) % 2 ? '#ff4b3a' : '#3f7bff', '', 5); } for (const c of G.cops) { const p = pt(c.x, c.z); if (p[2]) blip(g, p[0], p[1], '#3f7bff', '', 3); }
  for (const b of S.blips) { const p = pt(b.x, b.z, 1); blip(g, p[0], p[1], '#ff7d5e', b.l, 9); } if (S.target) { const p = pt(S.target.x, S.target.z, 1); blip(g, p[0], p[1], '#ffc64a', '', 7); }
}
const arrow = (g, x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#fff'; g.strokeStyle = '#10272c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .72, s * .8); g.lineTo(0, s * .4); g.lineTo(-s * .72, s * .8); g.closePath(); g.fill(); g.stroke(); g.restore(); };
export function drawMini(yaw) {
  const g = mm, w = 440, h = 280, P = G.player, sp = P.car ? P.car.speed : 0, s = 2.5 - clamp(sp / 45) * .9, cx = w / 2, cy = h * .66, rot = yaw + PI; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#8f8a80'; g.fillRect(0, 0, w, h); g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(s, s); g.translate(-P.x, -P.z); layer(g, s, yaw); g.restore(); const c = Math.cos(rot), n = Math.sin(rot);
  blips(g, (x, z, cl) => { const dx = (x - P.x) * s, dz = (z - P.z) * s; let a = cx + dx * c - dz * n, b = cy + dx * n + dz * c; const ok = a > 0 && a < w && b > 0 && b < h; if (cl) { a = clamp(a, 14, w - 14); b = clamp(b, 14, h - 14); } return [a, b, ok]; }, true); arrow(g, cx, cy, -(P.h + PI) + rot, 13);
  if (G.stars && G.seen && Math.floor(G.time * 3) % 2) { g.strokeStyle = '#ff4b3a'; g.lineWidth = 10; g.strokeRect(0, 0, w, h); }
}
const YER = [['Kızılay Meydanı', 520, 532], ['Güvenpark', 420, 745], ['Sakarya', 690, 420], ['Kocatepe', 1085, 1000], ['Kolej', 1190, 215], ['Bakanlıklar', 330, 960], ['Atatürk Bulvarı', 560, 160], ['Meşrutiyet', 790, 860], ['Necatibey', 180, 240], ['Kültür', 850, 640], ['Sıhhiye', 600, -300], ['Abdi İpekçi Parkı', 760, -225], ['Adliye', 385, -517], ['Kurtuluş Parkı', 1330, -110], ['Gençlik Parkı', 190, -1130], ['Opera', 500, -1390], ['Ulus Meydanı', 600, -1740], ['Hacı Bayram', 850, -2050], ['Ankara Kalesi', 1420, -1560], ['Hamamönü', 1500, -930], ['Samanpazarı', 1240, -1240], ['Hastaneler', 1180, -560], ['Kurtuluş', 1840, -120], ['Cebeci', 2290, -560], ['Dikimevi', 2500, -800], ['Mülkiye', 2150, -330], ['Hacettepe', 1700, -700], ['Ulucanlar', 2080, -1270], ['Altındağ', 1850, -2050], ['Aktaş', 2400, -1740], ['Yenidoğan', 2300, -2480], ['Bentderesi', 1330, -2180], ['Dışkapı', 1040, -3120], ['Örnek', 2560, -3180], ['Gültepe', 2980, -2440], ['Plevne', 2820, -1880], ['Demirlibahçe', 2800, -1090], ['50. Yıl Parkı', 2434, 220], ['Akdere', 3040, 620], ['Beştepe', -3480, -120], ['Rüzgarlı', 330, -2230], ['İncesu', 1680, 760], ['Topraklık', 2200, 640], ['Libya Caddesi', 1290, 700], ['Kavaklıdere', 1000, 2250], ['Kuğulu Park', 1034, 2655], ['Ayrancı', 100, 2750], ['Aziziye', 460, 3820], ['Çankaya', 1330, 3950], ['Atakule', 695, 4404], ['Güvenevler', 620, 3080], ['Dikmen', -830, 5140], ['Dikmen Vadisi', -232, 4531], ['Sokullu', -1050, 4350], ['Öveçler', -1750, 3350], ['Balgat', -2560, 2350], ['Çukurambar', -3600, 2350], ['Söğütözü', -3550, 1500], ['AŞTİ', -3026, 844], ['Eskişehir Yolu', -5000, 1950], ['Mustafa Kemal Mah.', -7000, 1150], ['Emek', -2400, 530], ['Bahçelievler', -1900, 0], ['Beşevler', -2200, -700], ['Anıttepe', -650, -650], ['Anıtkabir', -853, 18], ['Maltepe', -60, -330], ['Devlet Mahallesi', -300, 1750], ['Küçükesat', 1700, 1980], ['100. Yıl', -3930, 3200], ['Akköprü', -1250, -2800], ['İskitler', -450, -2650], ['Gazi Mahallesi', -2850, -2050], ['Gazi Üniversitesi', -2300, -1560], ['Tandoğan', -1300, -950], ['Millet Bahçesi', -900, -2080], ['Ankara Garı', -365, -1138], ['Varlık', -1400, -3640], ['Işınlar', -2750, -3800], ['Etlik', -400, -3900], ['Ata Sanayi', -504, -3400], ['Ziraat Fakültesi', 1250, -3850], ['Aydınlıkevler', 2400, -3850], ['Cebeci Asri Mezarlığı', 3594, -2636], ['Şafaktepe', 3450, -1330], ['Abidinpaşa', 3580, -200]], ANA = new Set(['Kızılay Meydanı', 'Kocatepe', 'Sıhhiye', 'Ulus Meydanı', 'Ankara Kalesi', 'Cebeci', 'Dışkapı', 'Kavaklıdere', 'Çankaya', 'Dikmen', 'Öveçler', 'Balgat', 'Çukurambar', 'Söğütözü', 'Mustafa Kemal Mah.', 'Bahçelievler', 'Anıtkabir', 'Sokullu', 'Akköprü', 'İskitler', 'Gazi Mahallesi', 'Aydınlıkevler']);
// geniş ekranda solda bütün harita, sağda oyuncunun çevresi; dar ekranda yalnız bütün harita
function pane(g, x0, w, h, s, cx, cz, all, f) {
  const ox = x0 + w / 2 - (cx - MX) * s, oz = h / 2 - (cz - MZ) * s, pt = (x, z, cl) => { let a = ox + (x - MX) * s, b = oz + (z - MZ) * s; const ok = a > x0 && a < x0 + w && b > 0 && b < h; if (cl) { a = clamp(a, x0 + 14, x0 + w - 14); b = clamp(b, 14, h - 14); } return [a, b, ok]; };
  g.save(); g.beginPath(); g.rect(x0, 0, w, h); g.clip(); g.fillStyle = '#8f8a80'; g.fillRect(x0, 0, w, h); g.save(); g.translate(ox, oz); g.scale(s, s); g.translate(-MX, -MZ); if (all) layer(g, s, 0, 1); else { const a = MX + (x0 - ox) / s, b = MZ - oz / s; ciz(g, a, b, a + w / s, b + h / s, 0); layer(g, s, 0, 2); } g.restore();
  g.textAlign = 'center'; g.font = '700 ' + f + 'px Archivo, sans-serif'; g.lineWidth = f / 4; g.lineJoin = 'round'; g.strokeStyle = 'rgba(16,39,44,.75)'; g.fillStyle = '#fff'; for (const [n, x, z] of YER) { if (all && !ANA.has(n)) continue; const p = pt(x, z), m = g.measureText(n).width / 2 + 6; p[0] = clamp(p[0], x0 + m, x0 + w - m); if (p[2]) { g.strokeText(n, p[0], p[1]); g.fillText(n, p[0], p[1]); } }
  blips(g, pt, !all); const P = pt(G.player.x, G.player.z); arrow(g, P[0], P[1], -(G.player.h + PI), 14); g.restore();
}
export function drawBig() {
  const c = $('bigmap'), w = c.width, h = c.height, g = big, mw = MW, mh = MH, P = G.player, d = Math.min(2, devicePixelRatio); g.setTransform(1, 0, 0, 1, 0, 0);
  if (w < h * 1.1) return pane(g, 0, w, h, Math.min(w / mw, h / mh), MX + mw / 2, MZ + mh / 2, true, 14 * d);
  const a = Math.round(Math.min(h * mw / mh + 24, w * .52)), r = w - a - 8, s = Math.max(r / 1500, h / 1150), hw = r / 2 / s, hh = h / 2 / s; g.fillStyle = '#10272c'; g.fillRect(0, 0, w, h);
  pane(g, 0, a, h, Math.min(a / mw, h / mh), MX + mw / 2, MZ + mh / 2, true, 12 * d); pane(g, a + 8, r, h, s, hw * 2 > mw ? MX + mw / 2 : clamp(P.x, MX + hw, MX + mw - hw), clamp(P.z, MZ + hh, MZ + mh - hh), false, 15 * d);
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
  if (mk > 0 && (mk -= dt) <= 0) $('mark').hidden = true; const gn = P.gun && P.guns[P.gun]; show('gun', !!gn); if (gn) { set('gn', GUNS[P.gun].n); set('gm', P.rel > 0 ? 'Dolduruluyor' : gn.mag + ' / ' + gn.res); } show('xh', !!gn && !P.dead); const xs = P.aiming ? '' : 'wide'; if (last.xs !== xs) { last.xs = xs; $('xh').className = xs; }
  show('speedo', !!c); if (c) { set('kmh', String(Math.round(c.speed * 3.6))); set('rad', radio.names[radio.i]); }
  show('obj', !!S.objective); if (S.objective) set('objt', S.objective); const tm = S.timer != null; show('timer', tm); if (tm) { const q = Math.max(0, S.timer); set('timer', Math.floor(q / 60) + ':' + String(Math.floor(q % 60)).padStart(2, '0')); $('timer').classList.toggle('low', q < 12); } show('extra', !!S.extra); if (S.extra) { set('exl', S.extra.label); $('exv').style.width = clamp(S.extra.v) * 100 + '%'; }
  show('say', !!S.say); if (S.say) { set('who', S.say.who); set('line', S.say.text); } show('hint', !!hint); if (hint) set('hint', hint);
  const d = district(P.x, P.z); if (d !== dist) { dist = d; $('area').textContent = d; $('area').hidden = false; dt_ = 3.5; } if (S.target) { const q = hyp(S.target.x - P.x, S.target.z - P.z); set('dist', q > 950 ? (q / 1000).toFixed(1) + ' km' : Math.round(q / 5) * 5 + ' m'); } else set('dist', '');
}
