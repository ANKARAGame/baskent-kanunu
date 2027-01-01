// Silah çemberi: Q basılıyken açılır, fareyle yön seçilir, bırakınca silah gelir. Kısa basışta açık kalır: tıkla, sayı ya da yeniden Q.
// Açıkken oyun ağır çekimde akar. Dilimler bir kez kurulur, açılınca yalnız yazılar ve sınıflar değişir
import { PI, hyp } from './util.js';
import { G } from './sim.js';
import { GUNS, ORDER } from './guns.js';
const NS = 'http://www.w3.org/2000/svg', N = ORDER.length, R0 = 92, R1 = 232, $ = i => document.getElementById(i);
// yandan görünüşler, 100x50 kutuda, namlu sağda
const SEKIL = {
  yumruk: 'M30 17q0-7 7-7 5 0 6 4 1-6 7-6 6 0 7 6 1-4 6-4 6 0 7 7l2 12q2 13-9 17H45q-10 0-13-9L24 26q-2-6 4-7l8 2z',
  tabanca: 'M14 11h67v12H52q-2 9-11 9h-6l-4 14H15l5-20-6-4z',
  pompali: 'M2 22l24-7h20v-3h51v4H60v3h28v5H58v4H46v-4H36l-6 5-26 8z',
  taramali: 'M2 15h24l3-3h30v-4h5v4h34v4H80v5H66l-2 2 5 18-9 3-7-21h-8l-5 15h-9l4-16h-9L3 27z',
  bomba: 'M44 8h13l14 14-3 3-11-10v3q12 4 12 16 0 14-18 14T33 34q0-12 11-16z',
  roket: 'M2 14l10 4h54l4-5 14 1 14 7-14 7-14 1-4-5H56l-2 14h-7l1-14H38l-4 16h-8l3-16H12L2 28z' };
const E = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e; };
let D = [], sec = -1, mx = 0, my = 0, t0 = 0, sabit = false; export let acik = false;
const var_ = k => !k || !!G.player.guns[k], olur = k => var_(k) && (!k || !G.player.car || GUNS[k].araba);
export function init() {
  const s = E('svg', { viewBox: '-250 -250 500 500', 'aria-hidden': 'true' }); $('cember').prepend(s);
  ORDER.forEach((k, i) => {
    const a = i / N * 2 * PI - PI / 2, h = PI / N - .018, p = (r, b) => `${(Math.cos(a + b) * r).toFixed(1)} ${(Math.sin(a + b) * r).toFixed(1)}`, g = E('g', {}, s); E('path', { class: 'dilim', d: `M${p(R0, -h * .98)}L${p(R1, -h)}A${R1} ${R1} 0 0 1 ${p(R1, h)}L${p(R0, h * .98)}A${R0} ${R0} 0 0 0 ${p(R0, -h * .98)}z` }, g);
    const x = Math.cos(a) * 166, y = Math.sin(a) * 166; E('path', { class: 'sekil', d: SEKIL[k || 'yumruk'], transform: `translate(${x - 44} ${y - 36}) scale(.88)` }, g); const n = E('text', { x, y: y + 34 }, g); g.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sec = i; kapat(true); }); D.push({ g, n });
  }); $('cember').addEventListener('pointerdown', e => { e.preventDefault(); kapat(true); }); $('cember').addEventListener('contextmenu', e => e.preventDefault());
}
function yaz() {
  const P = G.player, k = ORDER[sec], a = k && P.guns[k]; D.forEach((d, i) => d.g.setAttribute('class', (i === sec ? 'sec ' : '') + (olur(ORDER[i]) ? '' : 'yok')));
  $('cad').textContent = k ? GUNS[k].n : 'Yumruk'; $('cmm').textContent = !k ? '' : !a ? 'Sende yok' : GUNS[k].mag > 1 ? `${a.mag} / ${a.res}` : `${a.mag + a.res} adet`; $('cnot').textContent = !k ? '' : !a ? `Haritada A, ₺${GUNS[k].cost.toLocaleString('tr-TR')}` : P.car && !GUNS[k].araba ? 'Araçta kullanılmaz' : '';
}
export function ac(dokun) {
  const P = G.player; if (acik) return kapat(true); if (P.dead) return; acik = true; sabit = !!dokun; t0 = performance.now(); mx = my = 0; sec = Math.max(0, ORDER.indexOf(P.gun));
  ORDER.forEach((k, i) => { const a = k && P.guns[k]; D[i].n.textContent = !k ? '' : !a ? '' : GUNS[k].mag > 1 ? a.mag + a.res : '×' + (a.mag + a.res); }); yaz(); $('cember').hidden = false;
}
export function kapat(al) { if (!acik) return; acik = false; $('cember').hidden = true; if (al && olur(ORDER[sec])) G.player.pick(ORDER[sec]); else if (al) G.sfx('empty', G.player); }
// Q bırakıldı: basılı tutulduysa seç, kısa basıldıysa açık kalsın
export function birak() { if (!acik || sabit) return; if (performance.now() - t0 > 260 || hyp(mx, my) > 30) kapat(true); else sabit = true; }
export function oynat(dx, dy) { mx += dx; my += dy; const l = hyp(mx, my); if (l > 90) { mx *= 90 / l; my *= 90 / l; } if (l < 24) return; const i = ((Math.round((Math.atan2(my, mx) + PI / 2) / (2 * PI) * N) % N) + N) % N; if (i !== sec) { sec = i; yaz(); } }
export function dondur(n) { sec = (sec + n + N) % N; yaz(); }
