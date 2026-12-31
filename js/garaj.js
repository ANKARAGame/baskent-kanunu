// Para harcanan yerler: garaj (satın alınan, güçlendirilen arabalar), evler ve giyim mağazası
import { hyp, clamp } from './util.js';
import { SPEC, PAINT, recolor } from './models.js';
import { world, hit } from './world.js';
import { nearEdge, at } from './harita.js';
import { G, Car } from './sim.js';
import { S } from './missions.js';
const $ = i => document.getElementById(i), lira = v => '₺' + Math.round(v).toLocaleString('tr-TR');

export const FIYAT = { klasik: 2500, motor: 3500, sedan: 4500, van: 5000, taxi: 6000, pickup: 7000, sport: 15000 };
const PARCA = [['Motor', 'Daha çabuk hızlanır, daha yüksek hıza çıkar', [1500, 3000, 6000]], ['Lastik', 'Virajda ve karda daha iyi tutunur', [800, 1600, 3200]], ['Zırh', 'Çarpmalardan daha az hasar alır', [1200, 2400, 4800]]], BOYA = 150;
export const EV = {
  ev1: { ad: 'Kolej’de daire', yer: 'Kolej', fiyat: 6000, alt: 'Merkezde, küçük ve derli toplu bir daire.' },
  ev2: { ad: 'Hamamönü konağı', yer: 'Hamamönü', fiyat: 18000, alt: 'Kale’ye yakın, eski bir Ankara evi.' },
  ev3: { ad: 'Çankaya’da teras katı', yer: 'Çankaya', fiyat: 40000, alt: 'Atakule’nin yakınında, şehre yukarıdan bakar.' } };
// [ad, fiyat, renk, tür]: ust türü 1 ceketin rengi, 2 şişme mont
export const GIYSI = {
  ust: ['Üst', [['Haki ceket', 0, '#4d5a49', 0], ['Lacivert ceket', 800, '#1d3566', 1], ['Kum rengi ceket', 800, '#b39a6b', 1], ['Bordo ceket', 1200, '#7a2030', 1], ['Siyah ceket', 1200, '#1d1e22', 1], ['Kırmızı şişme mont', 2500, '#a3231c', 2], ['Turkuaz şişme mont', 2500, '#1f7f86', 2], ['Siyah şişme mont', 3000, '#1a1b1f', 2]]],
  alt: ['Alt', [['Mavi kot', 0, '#4f7aa8'], ['Siyah pantolon', 500, '#1d1e22'], ['Bej pantolon', 500, '#b59c72'], ['Haki pantolon', 500, '#4c5538'], ['Koyu kot', 700, '#20355c']]],
  bas: ['Baş', [['Şapkasız', 0, null], ['Siyah bere', 300, '#1d1e22'], ['Bordo bere', 300, '#7a1f2b'], ['Sarı bere', 300, '#d9a21c'], ['Beyaz bere', 300, '#e6e3dc']]] };

/* arabalar: { t: tür, c: renk, y: [motor, lastik, zırh], h: hurda }; evler ve giysiler satın alınanların kimliği */
export const V = { arabalar: [], evler: [], giysi: [], ust: 0, alt: 0, bas: 0, dis: null };
export const yer = () => 2 + V.evler.length * 2;
export const kayit = () => ({ arabalar: V.arabalar, evler: V.evler, giysi: V.giysi, ust: V.ust, alt: V.alt, bas: V.bas, dis: V.dis ? V.arabalar.indexOf(V.dis.k) : -1 });
let ui, son = -1;
export function yukle(k) {
  if (!k) return; V.arabalar = (k.arabalar || []).filter(a => FIYAT[a.t]).map(a => ({ t: a.t, c: a.c, y: [0, 1, 2].map(i => clamp(a.y?.[i] | 0, 0, 3)), h: a.h ? 1 : 0 })); V.evler = (k.evler || []).filter(e => EV[e]); V.giysi = k.giysi || [];
  for (const g in GIYSI) V[g] = GIYSI[g][1][k[g]] ? k[g] : 0; son = k.dis ?? -1;
}
const oyuncu = () => G.player, uzak = s => hyp(s.x - oyuncu().x, s.z - oyuncu().z);

/* ---------- arabalar ---------- */
function ayarla(c, k) { const s = SPEC[k.t], [m, l, z] = k.y; c.s = { ...s, acc: s.acc * (1 + m * .13), vmax: s.vmax * (1 + m * .05), grip: s.grip * (1 + l * .12) }; c.tough = [1, .75, .55, .4][z]; }
// (x, z) çevresinde boş duran arabaları kaldırıp oyuncunun arabasını koyar
function koy(k, x, z, h) {
  geri(); for (const c of [...G.cars]) if (c !== oyuncu().car && hyp(c.x - x, c.z - z) < 6) { c.officer?.remove(); c.remove(); } const c = new Car(k.t, x, z, h, k.c); c.keep = true; ayarla(c, k); V.dis = { k, c }; return c;
}
function geri() { const d = V.dis; if (!d) return; V.dis = null; if (oyuncu().car === d.c) oyuncu().leave(true); if (!d.c.gone) d.c.remove(); }
function getir(k, s) {
  const P = oyuncu(), bos = [10, -10, 17, -17].map(a => [s.x + s.hx * a + s.ox * .9, s.z + s.hz * a + s.oz * .9]), [x, z] = bos.find(([a, b]) => !hit(a, b, 1.4) && !(P.car && P.car !== V.dis?.c && hyp(P.car.x - a, P.car.z - b) < 7)) || bos[0]; koy(k, x, z, s.h); ui.toast(`${SPEC[k.t].name} kapıda`, 4);
}
// kayıttan dönünce: dışarıda bırakılan araba en yakın yolun kenarında bekler
export function devam() { giy(); const k = V.arabalar[son]; son = -1; if (!k || k.h) return; const P = oyuncu(), n = nearEdge(P.x, P.z), e = n.e, d = e.o || n.p.off >= 0 ? 1 : -1, q = at(e, 1, clamp(n.p.t, Math.min(8, e.L / 2), Math.max(e.L - 8, e.L / 2))), hx = q.dx * d, hz = q.dz * d, o = Math.max(0, e.w - 1.4); koy(k, q.x - hz * o, q.z + hx * o, Math.atan2(hx, hz)); }

/* ---------- kıyafet ---------- */
export function giy() {
  const u = oyuncu().o.userData.fu, [, , r, t] = GIYSI.ust[1][V.ust], [, , p] = GIYSI.alt[1][V.alt], [, , b] = GIYSI.bas[1][V.bas]; u.uGiy.value.set(t, b ? 1 : 0, V.alt ? 1 : 0); u.uStil.value.x = oyuncu().o.userData.rig.hip - .12; u.uStil.value.y = u.uStil.value.z = t === 2 ? 1 : 0; if (t) u.uMont.value.set(r); u.uPan.value.set(p); u.uBere.value.set(b || '#3b3d42');
}

/* ---------- pencere ---------- */
let sayfa = [], pen = null;
const el = (t, c, m) => { const e = document.createElement(t); if (c) e.className = c; if (m != null) e.textContent = m; return e; };
const al = (f, is) => { if (G.money < f) return; G.money -= f; if (f) G.sfx('cash'); is(); G.emit('save'); ciz(); };
function satir(ad, alt, sag, tik, { kapali, renk, sec } = {}) { const b = el('button', sec ? 'sec' : ''), l = el('span'); if (renk) { const r = el('i', 'renk'); r.style.background = renk; b.append(r); } l.append(el('strong', '', ad)); if (alt) l.append(el('small', '', alt)); b.append(l); if (sag != null) b.append(el('b', '', sag)); b.disabled = !!kapali; b.onclick = tik; return b; }
const kmh = k => Math.round(SPEC[k.t].vmax * (1 + (k.y?.[0] || 0) * .05) * 3.6), pahali = f => ({ kapali: G.money < f });
const SAYFA = {
  galeri(L) {
    const s = world.spots[pen], ev = pen !== 'galeri'; L.push(el('h3', '', `Arabaların (${V.arabalar.length}/${yer()})`)); if (!V.arabalar.length) L.push(el('p', '', ev ? 'Henüz araban yok. Kızılay’daki garajdan alabilirsin (haritada G).' : 'Henüz araban yok. Aşağıdan birini seç.'));
    for (const k of V.arabalar) L.push(satir(SPEC[k.t].name, k.h ? 'Hurdaya çıktı' : V.dis?.k === k ? 'Dışarıda' : `Garajda, en çok ${kmh(k)} km/sa`, 'Seç', () => { sayfa.push(['araba', k]); ciz(); }, { renk: k.c }));
    if (ev) return 'Garajın'; L.push(el('h3', '', 'Satılık arabalar')); const dolu = V.arabalar.length >= yer(); if (dolu) L.push(el('p', '', 'Garajın dolu. Bir arabanı sat ya da ev al: her ev iki araba daha alır.'));
    for (const t in FIYAT) L.push(satir(SPEC[t].name, `En çok ${kmh({ t })} km/sa${t === 'taxi' ? ', taksi mesaisi yapabilirsin' : ''}`, lira(FIYAT[t]), () => al(FIYAT[t], () => { const k = { t, c: t === 'taxi' ? '#ffc21a' : PAINT[Math.random() * PAINT.length | 0], y: [0, 0, 0], h: 0 }; V.arabalar.push(k); G.emit('mal'); getir(k, s); }), { kapali: dolu || G.money < FIYAT[t] })); return 'Garaj';
  },
  araba(L, k) {
    const s = world.spots[pen], dis = V.dis?.k === k; if (k.h) { const f = FIYAT[k.t] * .1; L.push(satir('Sigortayla yenile', 'Güçlendirmeler korunur', lira(f), () => al(f, () => { k.h = 0; }), pahali(f))); }
    else { L.push(satir('Buraya getir', dis ? 'Araban şu an dışarıda' : 'Tamir edilmiş olarak kapıya gelir', 'Getir', () => { getir(k, s); G.emit('save'); ui.kapat(); }));
      PARCA.forEach(([ad, alt, F], i) => { const n = k.y[i], f = F[n]; L.push(satir(`${ad}: ${n}/3`, alt, f ? lira(f) : 'Tam', () => al(f, () => { k.y[i]++; if (dis) ayarla(V.dis.c, k); G.emit('mal'); }), { kapali: !f || G.money < f })); });
      if (k.t !== 'taxi') { L.push(el('h3', '', `Renk (${lira(BOYA)})`)); const r = el('div', 'renkler'); for (const c of PAINT) { const b = el('button', c === k.c ? 'sec' : ''); b.style.background = c; b.setAttribute('aria-label', 'Renk ' + (PAINT.indexOf(c) + 1)); b.disabled = c === k.c || G.money < BOYA; b.onclick = () => al(BOYA, () => { k.c = c; if (dis) recolor(V.dis.c.o, V.dis.c.color = c); G.sfx('spray'); }); r.append(b); } L.push(r); } }
    const f = Math.round((k.h ? .1 : .5) * (FIYAT[k.t] + k.y.reduce((a, n, i) => a + PARCA[i][2].slice(0, n).reduce((x, y) => x + y, 0), 0))); const b = satir('Sat', 'Güçlendirmelerin yarısı da fiyata dahil', lira(f), () => { if (!b.dataset.emin) { b.dataset.emin = 1; b.querySelector('strong').textContent = 'Satmak için yeniden bas'; return; } if (dis) geri(); V.arabalar.splice(V.arabalar.indexOf(k), 1); sayfa.pop(); al(0, () => { G.money += f; G.sfx('cash'); }); }); L.push(b); return SPEC[k.t].name;
  },
  ev(L) {
    const e = EV[pen], P = oyuncu(); if (!V.evler.includes(pen)) { L.push(el('p', '', `${e.alt} Evde dinlenip iyileşir, kıyafet değiştirir ve arabalarını çağırırsın. Garajına iki araba daha sığar.`), satir('Evi satın al', '', lira(e.fiyat), () => al(e.fiyat, () => { V.evler.push(pen); G.emit('mal'); }), pahali(e.fiyat))); return e.ad; }
    L.push(satir('Dinlen', P.hp < 100 ? 'Canın dolar' : 'Canın zaten dolu', 'Dinlen', () => { P.hp = 100; al(0, () => { }); }, { kapali: P.hp >= 100 }), satir('Arabaların', `${V.arabalar.length} araba`, 'Aç', () => { sayfa.push(['galeri']); ciz(); })); if (!P.car) L.push(satir('Dolap', 'Kıyafet değiştir', 'Aç', () => { sayfa.push(['dolap']); ciz(); }));
    for (const k of V.evler) if (k !== pen) L.push(satir(`Taksiyle git: ${EV[k].ad}`, '', lira(ui.yol), () => { ui.kapat(); ui.git(world.spots[k], EV[k].yer); }, pahali(ui.yol))); return e.ad;
  },
  dolap: L => SAYFA.terzi(L, null, true) && 'Dolabın',
  terzi(L, _, evde) {
    for (const g in GIYSI) { const [bas, A] = GIYSI[g], B = []; A.forEach(([ad, f, r], i) => { const var_ = !f || V.giysi.includes(g + i), giyili = V[g] === i; if (!var_ && evde) return; B.push(satir(ad, '', giyili ? 'Üstünde' : var_ ? 'Giy' : lira(f), () => al(var_ ? 0 : f, () => { if (!var_) V.giysi.push(g + i); V[g] = i; giy(); G.emit('mal'); }), { kapali: giyili || !var_ && G.money < f, renk: r, sec: giyili })); }); L.push(el('h3', '', bas), ...B); } return 'Giyim Mağazası';
  } };
function ciz() {
  const kutu = $('dukkan'), y = kutu.scrollTop, [ad, k] = sayfa[sayfa.length - 1], L = [], b = SAYFA[ad](L, k), giyim = ad === 'terzi' || ad === 'dolap'; $('avb').textContent = b; $('avp').textContent = `Paran: ${lira(G.money)}`; $('avl').replaceChildren(...L); $('avg').hidden = sayfa.length < 2; $('avc').hidden = !giyim; if (giyim) ui.onizle($('avc')); kutu.scrollTop = y;
}
export function ac(k) { pen = k; sayfa = [[EV[k] ? 'ev' : k]]; $('dukkan').scrollTop = 0; ciz(); }
export const don = () => { if (sayfa.length < 2) return false; sayfa.pop(); $('dukkan').scrollTop = 0; ciz(); return true; };

export function init(hooks) { ui = hooks; G.on('repaint', c => { if (V.dis?.c === c) V.dis.k.c = c.color; }); $('avg').onclick = don; }
export const NOKTA = ['galeri', 'terzi', ...Object.keys(EV)];
export function step() {
  const d = V.dis, P = oyuncu(); if (d) {
    const c = d.c; if (c.dead || c.sink > 2.5) { d.k.h = 1; V.dis = null; c.keep = false; ui.toast('Araban hurdaya çıktı. Garajda sigortayla yenileyebilirsin.', 6); G.emit('save'); }
    else if (c.gone) { V.dis = null; ui.toast('Araban garaja çekildi', 4); } else if (!S.active) { c.keep = true; if (P.car !== c && uzak(c) > 450) { geri(); ui.toast('Uzakta kalan araban garaja çekildi', 4); } }
  }
  S.yer = null; if (S.active || S.fare || P.dead) return; for (const k of NOKTA) { const s = world.spots[k]; if (uzak(s) < 5 && (!P.car || k !== 'terzi' && P.car.speed < 2)) S.yer = k; }
}
export const ipucu = k => k === 'galeri' ? 'Garaja gir' : k === 'terzi' ? 'Giyim mağazasına gir' : V.evler.includes(k) ? 'Evine gir' : `Satılık: ${EV[k].ad}, ${lira(EV[k].fiyat)}`;
