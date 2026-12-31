// Rekorlar, başarımlar ve arkadaşa gönderilecek skor kartı. Hepsi yalnız bu tarayıcıda saklanır; yeni oyunda silinmez.
import { hyp, canvas } from './util.js';
import { G } from './sim.js';
import { S, LIST } from './missions.js';
import { V } from './garaj.js';
import { YARIS, HAT, KURS_N, kurslar, kalanlar } from './serbest.js';
const KEY = 'baskent-kanunu-rekor', $ = i => document.getElementById(i), n0 = v => Math.round(v).toLocaleString('tr-TR');
export const R = { kacis: 0, kacisY: 0, hiz: 0, ucus: 0, km: 0, kacma: 0, yaris: {}, birinci: [], yolcu: 0, hatKasa: 0, hat: [], paket: 0, kusursuz: 0, taksi: 0, kurs: 0, para: 0, ac: [] };
try { const k = JSON.parse(localStorage.getItem(KEY)); if (k) for (const a in R) if (typeof k[a] === typeof R[a] && Array.isArray(k[a]) === Array.isArray(R[a]) && k[a] !== null) R[a] = k[a]; } catch { }
let kirli = false; export function kaydet() { if (!kirli) return; kirli = false; try { localStorage.setItem(KEY, JSON.stringify(R)); } catch { } }
const yaz = (k, v) => { R[k] = v; kirli = true; };
export const dk = t => t < 60 ? `${Math.floor(t)} sn` : `${Math.floor(t / 60)} dk ${Math.floor(t % 60)} sn`;

const seri = k => LIST.filter(m => (m.seri || 1) === k), bitti = k => seri(k).filter(m => S.done.has(m.id)).length, tam = () => Math.max(0, ...V.arabalar.map(a => a.y[0] + a.y[1] + a.y[2]));
// [kimlik, ad, açıklama, şimdiki değer, hedef]
const LISTE = [
  ['ilk', 'Ankara’ya hoş geldin', 'İlk görevi bitir', () => bitti(1), 1], ['hik1', 'Büyük vurgun', 'Kızılay hikâyesini bitir', () => bitti(1), 6], ['hik2', 'Defter kapandı', 'Kayıp Defter hikâyesini bitir', () => bitti(2), 7],
  ['araba', 'Kendi arabam', 'Garajdan bir araba al', () => V.arabalar.length, 1], ['filo', 'Filo', 'Aynı anda dört araban olsun', () => V.arabalar.length, 4], ['guc', 'Tam donanım', 'Bir arabanın bütün güçlendirmelerini tamamla', tam, 9],
  ['ev', 'Ev sahibi', 'Bir ev al', () => V.evler.length, 1], ['evler', 'Emlak zengini', 'Üç evi de al', () => V.evler.length, 3], ['moda', 'Yeni tarz', 'Üç parça kıyafet al', () => V.giysi.length, 3],
  ['yaris', 'Damalı bayrak', 'Bir yarışı birinci bitir', () => R.birinci.length, 1], ['yarislar', 'Başkent şampiyonu', 'Üç yarışı da birinci bitir', () => R.birinci.length, YARIS.length],
  ['kaptan', 'Müsait bir yerde', 'Dolmuşla 50 yolcu taşı', () => R.yolcu, 50], ['hat', 'Yumuşak kaptan', 'İki hattı da memnuniyet 80’in üstündeyken bitir', () => R.hat.length, HAT.length],
  ['paket', 'Kapınıza geldik', '25 paket teslim et', () => R.paket, 25], ['kusursuz', 'Tam vaktinde', 'Bir paket işinde beş paketi de zamanında götür', () => R.kusursuz, 1], ['taksi', 'Taksimetre açık', 'Taksiyle 10 yolcu taşı', () => R.taksi, 10],
  ['kurs10', 'Meraklı', '10 güneş kursu bul', () => R.kurs, 10], ['kurs', 'Güneş avcısı', 'Bütün güneş kurslarını bul', () => R.kurs, KURS_N],
  ['kac3', 'İz bırakmadan', 'Üç yıldızla aranırken izini kaybettir', () => R.kacisY, 3], ['kac', 'Bütün şehir peşimde', 'Polisten 3 dakika kaçıp kurtul', () => R.kacis, 180, dk],
  ['hiz', '200’lük', 'Arabayla saatte 200 km hıza çık', () => R.hiz, 200], ['ucus', 'Uçan araba', 'Arabayla 20 metre uç', () => R.ucus, 20], ['km', 'Ankara turu', 'Toplam 100 km araba sür', () => R.km, 100], ['para', 'Kasa dolu', 'Cebinde aynı anda ₺50.000 olsun', () => R.para, 50000]];

let kuyruk = [], pt = 0, bak = 0, kac = 0, kacY = 0, u0 = null, ilk = true;
function denetle() {
  const yeni = LISTE.filter(a => !R.ac.includes(a[0]) && a[3]() >= a[4]); if (!yeni.length) return; for (const a of yeni) R.ac.push(a[0]); kirli = true; if (ilk && yeni.length > 2) kuyruk.push([`${yeni.length} başarım açıldı`, 'Haritadaki Başarımlar düğmesinden bak']); else for (const a of yeni) kuyruk.push([a[1], a[2]]); kaydet();
}
const rekor = t => kuyruk.push(['Yeni rekor', t]);
export function init() {
  G.on('escaped', () => { yaz('kacma', R.kacma + 1); if (kacY > R.kacisY) yaz('kacisY', kacY); if (kac > R.kacis) { if (R.kacis && kac > 30) rekor(`En uzun polis kaçışı: ${dk(kac)}`); yaz('kacis', kac); } kac = 0; });
  G.on('yaris', (id, sira, t) => { if (sira === 1 && !R.birinci.includes(id)) yaz('birinci', [...R.birinci, id]); if (!(R.yaris[id] <= t)) { if (R.yaris[id]) rekor(`${YARIS.find(y => y.id === id).name}: ${dk(t)}`); yaz('yaris', { ...R.yaris, [id]: t }); } });
  G.on('dolmus', (id, n, para, m) => { yaz('yolcu', R.yolcu + n); if (m >= 80 && !R.hat.includes(id)) yaz('hat', [...R.hat, id]); if (para > R.hatKasa) { if (R.hatKasa) rekor(`En kazançlı dolmuş seferi: ₺${n0(para)}`); yaz('hatKasa', para); } });
  G.on('paket', () => yaz('paket', R.paket + 1)); G.on('kurye', tamam => { if (tamam) yaz('kusursuz', R.kusursuz + 1); }); G.on('taksi', () => yaz('taksi', R.taksi + 1)); G.on('kurs', n => { if (n > R.kurs) yaz('kurs', n); }); G.on('save', () => { denetle(); kaydet(); });
  $('basb').onclick = () => { liste(); }; $('kartp').onclick = paylas; $('karti').onclick = indir;
}
export function step(dt) {
  const P = G.player, c = P.car;
  if (G.stars > 0 && !P.dead) { kac += dt; kacY = Math.max(kacY, G.stars); } else if (kac) kac = kacY = 0;
  if (c) {
    const v = c.speed * 3.6; if (v > R.hiz && !c.air) yaz('hiz', v); yaz('km', R.km + c.speed * dt / 1000);
    if (c.air && !c.sink) u0 ||= [c.x, c.z]; else if (u0) { const m = hyp(c.x - u0[0], c.z - u0[1]); if (!c.sink && m > R.ucus && m > 4) { if (R.ucus && m > 10) rekor(`En uzun uçuş: ${Math.round(m)} m`); yaz('ucus', m); } u0 = null; }
  } else u0 = null;
  if (G.money > R.para) yaz('para', G.money); if ((bak -= dt) < 0) { bak = 1; denetle(); ilk = false; }
  const e = $('basarim'); if (pt > 0) { if ((pt -= dt) <= 0) e.hidden = true; } else if (kuyruk.length) { const [a, b] = kuyruk.shift(); $('ba1').textContent = a; $('ba2').textContent = b; e.hidden = false; pt = 4.5; G.sfx('win'); }
}

/* ---------- liste ve skor kartı ---------- */
const rekorlar = () => [['En uzun polis kaçışı', R.kacis ? dk(R.kacis) : '–'], ['En yüksek hız', R.hiz ? `${n0(R.hiz)} km/sa` : '–'], ['En uzun uçuş', R.ucus ? `${n0(R.ucus)} m` : '–'], ['Gezilen yol', `${R.km < 10 ? R.km.toFixed(1).replace('.', ',') : n0(R.km)} km`], ...YARIS.map(y => [y.name, R.yaris[y.id] ? dk(R.yaris[y.id]) : '–']), ['Dolmuş yolcusu', n0(R.yolcu)], ['Teslim edilen paket', n0(R.paket)]];
let zemin = null; export const kare = c => { zemin = canvas(1080, 720, g => { const k = Math.max(1080 / c.width, 720 / c.height); g.drawImage(c, (1080 - c.width * k) / 2, (720 - c.height * k) / 2, c.width * k, c.height * k); }); };
const el = (t, c, m) => { const e = document.createElement(t); if (c) e.className = c; if (m != null) e.textContent = m; return e; };
function liste() {
  $('bask').textContent = `${R.ac.length}/${LISTE.length} başarım`; $('rekl').replaceChildren(...rekorlar().map(([a, b]) => { const d = el('div'); d.append(el('dt', '', a), el('dd', '', b)); return d; }));
  $('basl').replaceChildren(...LISTE.map(([id, ad, ac, f, h, y]) => { const var_ = R.ac.includes(id), v = Math.min(f(), h), e = el('li', var_ ? 'var' : ''), t = el('div', 'track'), i = el('i'); e.append(el('strong', '', ad), el('span', '', ac)); if (!var_ && h > 1) { i.style.width = v / h * 100 + '%'; t.append(i); e.append(t, el('small', '', y ? `${y(v)} / ${y(h)}` : `${n0(Math.floor(v))} / ${n0(h)}`)); } else if (var_) e.append(el('small', '', 'Tamam')); return e; }));
  const K = kalanlar(); $('kursk').textContent = K.length ? `Güneş kursu: bu oyunda ${kurslar.size}/${KURS_N} buldun. Kalanlar şu semtlerde: ${K.join(', ')}.` : 'Bütün güneş kurslarını buldun.'; const c = kart(), g = $('kart'); g.width = c.width; g.height = c.height; g.getContext('2d').drawImage(c, 0, 0); $('kartd').textContent = '';
}
function kart() {
  return canvas(1080, 1350, g => {
    const F = (w, s, st = '') => { g.font = `${w} ${s}px Archivo, sans-serif`; g.fontStretch = st || 'normal'; }, sig = (t, s, w, en, st) => { do F(w, s--, st); while (g.measureText(t).width > en && s > 16); };
    g.fillStyle = '#10272c'; g.fillRect(0, 0, 1080, 1350); if (zemin) g.drawImage(zemin, 0, 0); let q = g.createLinearGradient(0, 0, 0, 720); q.addColorStop(0, 'rgba(16,39,44,.85)'); q.addColorStop(.32, 'rgba(16,39,44,.6)'); q.addColorStop(.5, 'rgba(16,39,44,.1)'); q.addColorStop(1, '#10272c'); g.fillStyle = q; g.fillRect(0, 0, 1080, 721);
    g.fillStyle = '#fff6e6'; g.textBaseline = 'alphabetic'; F(900, 92, 'expanded'); g.fillText('Başkent', 64, 140); g.fillText('Kanunu', 64, 224);
    const A = R.kacis >= 20 ? ['Polisten en uzun kaçışım', dk(R.kacis)] : R.hiz >= 60 ? ['En yüksek hızım', `${n0(R.hiz)} km/sa`] : ['Ankara’da gezdiğim yol', rekorlar()[3][1]]; F(700, 40); g.fillText(A[0], 64, 560); g.fillStyle = '#ffc64a'; sig(A[1], 136, 900, 950, 'expanded'); g.fillText(A[1], 60, 690);
    const y = YARIS.filter(y => R.yaris[y.id]).sort((a, b) => R.birinci.includes(b.id) - R.birinci.includes(a.id))[0], L = [['Başarım', `${R.ac.length}/${LISTE.length}`], ['Güneş kursu', `${R.kurs}/${KURS_N}`], ...(A[0][0] === 'P' ? [['En yüksek hız', `${n0(R.hiz)} km/sa`]] : [['Görev', `${bitti(1) + bitti(2)}/${LIST.length}`]]), y ? [y.name, dk(R.yaris[y.id])] : ['En uzun uçuş', `${n0(R.ucus)} m`], ['Dolmuş yolcusu', n0(R.yolcu)], ['Teslim edilen paket', n0(R.paket)]];
    L.forEach(([a, b], i) => { const x = 64 + (i % 2) * 492, z = 760 + (i >> 1) * 142; g.fillStyle = '#1b3c44'; g.fillRect(x, z, 460, 122); g.fillStyle = '#b9cfd0'; F(600, 28); g.fillText(a, x + 24, z + 42); g.fillStyle = '#fff6e6'; sig(b, 52, 900, 412, 'semi-expanded'); g.fillText(b, x + 24, z + 98); });
    g.fillStyle = '#f2634a'; g.fillRect(0, 1210, 1080, 140); g.fillStyle = '#2a0d06'; F(900, 50, 'expanded'); g.fillText('angaracity.com', 64, 1296); F(700, 30); g.textAlign = 'right'; g.fillText('Sen geçebilir misin?', 1016, 1282); F(500, 20); g.fillText('Harita © OpenStreetMap katkıcıları', 1016, 1318);
  });
}
const AD = 'baskent-kanunu-skor.png', blob = () => new Promise(r => $('kart').toBlob(r, 'image/png')), metin = () => (R.kacis >= 20 ? `Başkent Kanunu’nda polisten ${dk(R.kacis)} kaçtım. Geçebilir misin?` : 'Ankara’da geçen ücretsiz oyun Başkent Kanunu’nu oynuyorum. Rekorumu geçebilir misin?') + ' https://angaracity.com/';
async function indir() { const b = await blob(), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = AD; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('kartd').textContent = 'Kart indirildi.'; }
async function paylas() {
  const f = new File([await blob()], AD, { type: 'image/png' }), d = { files: [f], text: metin() }; if (navigator.canShare?.(d)) { try { await navigator.share(d); } catch (e) { if (e.name !== 'AbortError') indir(); } return; }
  await indir(); try { await navigator.clipboard.writeText(metin()); $('kartd').textContent = 'Kart indirildi, mesaj panoya kopyalandı. İkisini birlikte gönderebilirsin.'; } catch { }
}
