// Ankara'nın gerçek haritası: arazi, zemin sınıfları ve yol ağı (veri: OpenStreetMap katkıcıları, Overture Maps, SRTM, GEDTM30)
import { clamp, hyp, PI, angDiff } from './util.js';
export let MAP, Z0 = 0; let ter, bin, NI = 0, NJ = 0, RAS = [];
/* Harita iki tür dosyadan gelir: genel.json (arazi, yol ağı, köprüler, uzak görünüm) baştan iner, 640 m'lik parçalar (p/i_j.json) oyuncu yaklaştıkça.
   ?v= harita sürümü: bölme numaraları değişince eski ve yeni dosyalar tarayıcı önbelleğinde karışmasın. */
const ac = async url => { const r = await fetch(url); if (!r.ok) throw new Error('harita ' + r.status); const s = (await r.json()).z; let u; if (Uint8Array.fromBase64) u = Uint8Array.fromBase64(s); else { const t = atob(s); u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); } const b = await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), new Uint8Array(b, 4 + n), s.length]; };
// iki bayt düzlemi (önce alt, sonra üst baytlar) ve zikzak fark çözümü
const u16 = (B, o, n, k) => B[o + k] | B[o + n + k] << 8, zz = v => (v >>> 1) ^ -(v & 1);
export let BIN = null, boyut = 0;
export async function loadMap(url = './harita/') {
  const [m, B, n] = await ac(url + 'genel.json?v=4'); MAP = m; BIN = B; boyut += n; MAP.url = url; Z0 = MAP.Z0;
  { const c = MAP.nx * MAP.nz; ter = new Float32Array(c); for (let j = 0, k = 0; j < MAP.nz; j++) { let v = 0; for (let i = 0; i < MAP.nx; i++, k++) { v = (v + zz(u16(B, 0, c, k))) & 65535; ter[k] = v / 100; } } }
  NI = Math.ceil((MAP.W - MAP.SX) / MAP.SEC); NJ = Math.ceil((MAP.H - MAP.SZ) / MAP.SEC); RAS = new Array(NI * NJ).fill(null); MAP.var = new Uint8Array(NI * NJ); for (const [i, j] of MAP.sek) MAP.var[j * NI + i] = 1;
  graph(); pitInit(); deckInit();
}
/* ---------- parçalar ---------- */
export const SECN = 640, RW = 1344; export const secI = x => Math.floor((x - MAP.SX) / SECN), secJ = z => Math.floor((z - MAP.SZ) / SECN);
export const secVar = (i, j) => i >= 0 && j >= 0 && i < NI && j < NJ && MAP.var[j * NI + i] === 1;
// a/i_j.json: parçanın ağaçları [önceki ağaca göre x, z (dm), boy (yarım m)]. Yerleri ve boyları Meta ile World Resources Institute'un ağaç boyu haritasından (CC BY 4.0)
const agacAl = async (i, j) => { const r = await fetch(`${MAP.url}a/${i}_${j}.json?v=3`); if (!r.ok) throw new Error('harita ' + r.status); const t = await r.text(), L = JSON.parse(t); boyut += t.length; let x = 0; for (let k = 0; k < L.length; k += 3) { x += L[k]; L[k] = MAP.SX + i * SECN + x / 10; L[k + 1] = MAP.SZ + j * SECN + L[k + 1] / 10; L[k + 2] /= 2; } return L; };
export async function secLoad(i, j) { let e; for (let k = 0; k < 4; k++) { try { const [[d, B, n], agac] = await Promise.all([ac(`${MAP.url}p/${i}_${j}.json${MAP.v ? '?v=' + MAP.v : ''}`), agacAl(i, j)]); boyut += n; return { ...d, B, agac, i, j, x: MAP.SX + i * SECN, z: MAP.SZ + j * SECN }; } catch (q) { e = q; await new Promise(r => setTimeout(r, 700 * (k + 1))); } } throw e; }
export function* secRas(d) { const [o, c] = d.ras, r = new Uint8Array(RW * RW); let k = 0; for (let i = 0; i < c; i++) { const v = u16(d.B, o, c, i), m = v & 16383; r.fill(v >> 14, k, k + m); k += m; if (i % 12000 === 11999) yield; } RAS[d.j * NI + d.i] = r; }
export const secUnras = (i, j) => { RAS[j * NI + i] = null; };
// zemin parçaları: { kind, ox, oz, v: 1/50 m, i }
export function* secMesh(d) { let o = 0; for (const [k, nv, ni, ci, cj] of d.M) { const v = new Uint16Array(nv * 2), ix = new Uint16Array(ni); for (let a = 0; a < 2; a++) { let p = 0; for (let q = 0; q < nv; q++) { p = (p + zz(u16(d.B, o, nv, q))) & 65535; v[q * 2 + a] = p; } o += nv * 2; } let hw = 0; for (let q = 0; q < ni; q++) { const t = (hw - u16(d.B, o, ni, q)) & 65535; if (t + 1 > hw) hw = t + 1; ix[q] = t; } o += ni * 2; yield { kind: ['road', 'walk', 'ped', 'grass', 'saha', 'beton', 'kaucuk', 'hali', 'spor', 'toprak', 'tartan'][k], ox: d.x + ci * 160, oz: d.z + cj * 160, v, i: ix }; } }
export function secCurb(d) { const [o, n, L] = d.cu, r = []; let k = 0; for (const l of L) { const p = new Array(l * 2); let a = 0, b = 0; for (let q = 0; q < l; q++, k++) { a = (a + zz(u16(d.B, o, n, k))) & 65535; b = (b + zz(u16(d.B, o + n * 2, n, k))) & 65535; p[q * 2] = d.x + a / 10; p[q * 2 + 1] = d.z + b / 10; } r.push(p); } return r; }
// uzak görünüm için bina kutuları: [x, z, boy, en, açı, kat, içeride mi]
export function silOf(i, j) { let k = 0, n = 0; for (const [a, b, c] of MAP.sil[2]) { if (a === i && b === j) { n = c; break; } k += c; } const [o, N] = MAP.sil, r = []; for (let q = k; q < k + n; q++) r.push([u16(BIN, o, N, q) / 5 + MAP.X0 - 600, u16(BIN, o + N * 2, N, q) / 5 + Z0 - 600, BIN[o + N * 4 + q] / 2, BIN[o + N * 5 + q] / 2, (BIN[o + N * 6 + q] << 24 >> 24) / 128 * PI, BIN[o + N * 7 + q] & 127, BIN[o + N * 7 + q] >> 7]); return r; }
/* ---------- arazi ---------- */
export function land(x, z) {
  const g = MAP.GS, u0 = clamp((x - MAP.X0 + MAP.RING) / g, 0, MAP.nx - 1.001), v0 = clamp((z - Z0 + MAP.RING) / g, 0, MAP.nz - 1.001), i = u0 | 0, j = v0 | 0, u = u0 - i, v = v0 - j, k = j * MAP.nx + i, a = ter[k], d = ter[k + MAP.nx + 1];
  return u > v ? a + (ter[k + 1] - a) * u + (d - ter[k + 1]) * v : a + (d - ter[k + MAP.nx]) * u + (ter[k + MAP.nx] - a) * v;
}
export function slope(x, z) { const e = 6, a = land(x - e, z) - land(x + e, z), b = land(x, z - e) - land(x, z + e), l = Math.hypot(a, 2 * e, b); return [a / l, 2 * e / l, b / l]; }
// 0 yol, 1 kaldırım, 2 çimen, 3 yaya bölgesi
const rasAt = (i, j, u, v) => { const r = i >= 0 && j >= 0 && i < NI && j < NJ ? RAS[j * NI + i] : null; return r ? r[(v * 2 | 0) * RW + (u * 2 | 0)] : 1; };
export function cls(x, z) {
  const X = (x - MAP.SX) / SECN, Z = (z - MAP.SZ) / SECN, i = Math.floor(X), j = Math.floor(Z); if (i < 0 || j < 0 || i >= NI || j >= NJ) return 1; const u = (X - i) * SECN, v = (Z - j) * SECN, r = RAS[j * NI + i]; if (r) return r[((v + 16) * 2 | 0) * RW + ((u + 16) * 2 | 0)];
  // parça yüklü değilse komşunun 16 m'lik payına bak
  const a = u < 15.9 ? -1 : u > 624.1 ? 1 : 0, b = v < 15.9 ? -1 : v > 624.1 ? 1 : 0; if (a && i + a >= 0 && i + a < NI && RAS[j * NI + i + a]) return rasAt(i + a, j, u - a * SECN + 16, v + 16); if (b && RAS[(j + b) * NI + i]) return rasAt(i, j + b, u + 16, v - b * SECN + 16); return 1;
}
export const rasOf = (i, j) => i >= 0 && j >= 0 && i < NI && j < NJ ? RAS[j * NI + i] : null;
/* metro girişleri: zemin merdivenle aşağı iner */
let pits = [], pg = new Set(); const pk = (x, z) => ((x >> 3) + 2048) * 8192 + (z >> 3) + 2048;
function pitInit() { pits = MAP.metro.map(([x, z, w, l, h]) => { const s = Math.sin(h), c = Math.cos(h), ox = x + s * l / 2, oz = z + c * l / 2, run = l - 1.9, p = { x, z, w, l, h, s, c, run, depth: Math.min(5, run * .5), y: land(ox, oz) + .15 }; for (let i = -14; i <= 14; i += 2) for (let j = -14; j <= 14; j += 2) if (Math.abs(i * c - j * s) < w / 2 + 3 && Math.abs(i * s + j * c) < l / 2 + 3) pg.add(pk(x + i, z + j)); return p; }); }
export const pitList = () => pits;
export function pitAt(x, z) { if (!pg.has(pk(x, z))) return null; for (const p of pits) { const dx = x - p.x, dz = z - p.z, b = dx * p.s + dz * p.c, a = dx * p.c - dz * p.s; if (Math.abs(a) < p.w / 2 && Math.abs(b) < p.l / 2) return [p, a, b]; } return null; }
export const ground = (x, z, y) => { if (y !== undefined) { const d = deckY(x, z, y + 1); if (d > -99) return d; } const u = altAt(x, z, y); if (u && (!u.c || y !== undefined && (y < land(x, z) - 2.2 || y < land(x, z) - .9 && Math.abs(y - u.y) < 1))) return u.y; const q = pitAt(x, z); if (q) return q[0].y - q[0].depth * clamp((q[0].l / 2 - q[2]) / q[0].run); return land(x, z) + (cls(x, z) ? .15 : 0); };
/* ---------- köprüler ve rampalar: y yakınındaki en yüksek kat ---------- */
const kg = new Map(), ag = new Map(), DC = 16, dk_ = (i, j) => (i + 1024) * 4096 + j + 1024;
// altgeçit yollarının parçaları, bağlandıkları ilk yolla birlikte: [a, b, yarı genişlik]
let gy_ = null; export const gecitYol = () => gy_ ||= E.filter(e => e.k === -1 || !e.k && [e.a, e.b].some(n => N[n].out.some(q => q.e.k === -1))).map(e => ({ w: e.w, x0: Math.min(...e.p.map(q => q[0])), x1: Math.max(...e.p.map(q => q[0])), z0: Math.min(...e.p.map(q => q[1])), z1: Math.max(...e.p.map(q => q[1])), e }));
// altgeçidin ucu başka bir altgeçide bağlanıyor mu
const uc = (d, q) => MAP.alt.some(o => o !== d && [o.p[0], o.p[o.p.length - 1]].some(p => hyp(p[0] - q[0], p[1] - q[1]) < 1.5));
function deckInit() { MAP.alt = MAP.deck.filter(d => d.u); MAP.deck = MAP.deck.filter(d => !d.u); MAP.ustg = (MAP.ust || []).map(p => ({ w: .9, f: 1, p: p.map(q => [q[0], q[1], q[2], q[2] - land(q[0], q[1])]) })); for (const d of [...MAP.deck, ...MAP.ustg, ...MAP.alt]) for (let k = 1; k < d.p.length; k++) { const a = d.p[k - 1], b = d.p[k]; if (d.u ? Math.min(a[3], b[3]) > -.1 : Math.max(a[3], b[3]) < .28 && !(a[4] || b[4])) continue; const w = d.w + .4, dg = d.u ? ag : kg, s = { a, b, w, d, l: hyp(b[0] - a[0], b[1] - a[1]) || 1, ea: k > 1 || d.u && uc(d, a), eb: k < d.p.length - 1 || d.u && uc(d, b) }; for (let i = Math.floor((Math.min(a[0], b[0]) - w) / DC); i <= Math.floor((Math.max(a[0], b[0]) + w) / DC); i++) for (let j = Math.floor((Math.min(a[1], b[1]) - w) / DC); j <= Math.floor((Math.max(a[1], b[1]) + w) / DC); j++) { const q = dk_(i, j); dg.has(q) ? dg.get(q).push(s) : dg.set(q, [s]); } } }
export function deckY(x, z, lim = 1e9, not = null, m = 0) { const A = kg.get(dk_(Math.floor(x / DC), Math.floor(z / DC))); let r = -99; if (A) for (const s of A) { if (s.d === not) continue; const dx = (s.b[0] - s.a[0]) / s.l, dz = (s.b[1] - s.a[1]) / s.l, t = (x - s.a[0]) * dx + (z - s.a[1]) * dz; if (t < -.6 || t > s.l + .6) continue; if (Math.abs((x - s.a[0]) * -dz + (z - s.a[1]) * dx) > s.w - m) continue; const y = s.a[2] + (s.b[2] - s.a[2]) * clamp(t / s.l); if (y <= lim && y > r) r = y; } return r; }
/* altgeçit: { y, c: üstü örtülü mü }; açık rampada zemin yoktur, örtülü yerde yalnız aşağıdaki görür */
const AR = { y: 0, c: false };
// virajın dış köşesinde iki parçanın arası boş kalmasın diye uçlar yuvarlaktır; y verilirse üst üste binen altgeçitlerden o yükseklikteki seçilir
export function altAt(x, z, y) {
  const A = ag.get(dk_(Math.floor(x / DC), Math.floor(z / DC))); if (!A) return null; let m = 1e9;
  for (const s of A) {
    const dx = (s.b[0] - s.a[0]) / s.l, dz = (s.b[1] - s.a[1]) / s.l, t = (x - s.a[0]) * dx + (z - s.a[1]) * dz, o = t < 0 ? -t : t > s.l ? t - s.l : 0; let q = Math.abs((x - s.a[0]) * -dz + (z - s.a[1]) * dx);
    if (o > .3) { if (!(t < 0 ? s.ea : s.eb)) continue; q = hyp(q, o); } if (q > s.w) continue; const h = s.a[2] + (s.b[2] - s.a[2]) * clamp(t / s.l); if (o > .3) q += 20; if (y !== undefined && Math.abs(h - y) > .6) q += 50; if (q >= m) continue; m = q; AR.y = h; AR.c = s.d.u === 2;
  } return m < 1e9 ? AR : null;
}
// altgeçidin içinde mi (açık rampa da sayılır): burada yalnız altgeçidin kendi duvarları engeldir
export const dipte = (x, z, y) => y < land(x, z) - 1.6 && !!altAt(x, z, y);
export const under = (x, z, y) => { const a = altAt(x, z, y); return !!a && a.c && y < land(x, z) - 1.6; };
export const onDeck = (x, z, y) => deckY(x, z, y + 1) > land(x, z) + .3 || y < land(x, z) - .3 && !!altAt(x, z);
export const inMap = (x, z, m = 0) => { const i = secI(x), j = secJ(z); if (!secVar(i, j)) return false; let c = false; const P = MAP.reg; for (let a = 0, n = P.length, b = n - 1; a < n; b = a++) { const p = P[a], q = P[b]; if (p[1] > z !== q[1] > z && x < p[0]) c = !c; } if (!c || m <= 0) return c; for (let a = 0, n = P.length, b = n - 1; a < n; b = a++) { const p = P[a], q = P[b]; if (hyp(clamp(x, Math.min(p[0], q[0]), Math.max(p[0], q[0])) - x, clamp(z, Math.min(p[1], q[1]), Math.max(p[1], q[1])) - z) < m) return false; } return true; };
export const heights = () => ter;

/* ---------- yol ağı ---------- */
export let N = [], E = [], PE = []; const CELL = 50, eg = new Map(), pgr = new Map(), key = (i, j) => (i + 512) * 4096 + j + 512;
const prep = (e, i, G) => {
  e.i = i; e.s = [0]; for (let k = 1; k < e.p.length; k++) e.s.push(e.s[k - 1] + hyp(e.p[k][0] - e.p[k - 1][0], e.p[k][1] - e.p[k - 1][1])); e.L = e.s[e.s.length - 1]; const seen = new Set();
  for (let t = 0; t <= e.L + 12; t += 12) { const q = at(e, 1, Math.min(t, e.L)), k = key(Math.floor(q.x / CELL), Math.floor(q.z / CELL)); if (!seen.has(k)) { seen.add(k); G.has(k) ? G.get(k).push(e) : G.set(k, [e]); } }
};
const SP = { primary: 13.5, secondary: 11.5, tertiary: 10.5, residential: 8.5, unclassified: 8.5, unknown: 7, living_street: 5, service: 5 };
function graph() {
  N = MAP.N.map(([x, z, c], i) => ({ i, x, z, c, out: [] })); E = MAP.E.map(e => ({ ...e, n: e.n?.replace(/_\d+/, ''), v: SP[e.c] || 7 })); PE = [...MAP.ped.map(e => ({ ...e, n: e.n?.replace(/_\d+/, '') })), ...MAP.foot.map(p => ({ p }))]; const lit = new Set(MAP.lit);
  E.forEach((e, i) => { prep(e, i, eg); N[e.a].out.push({ e, d: 1 }); N[e.b].out.push({ e, d: -1 }); }); PE.forEach((e, i) => { e.w = 1.2; e.ped = true; prep(e, i, pgr); });
  for (const n of N) { n.w = Math.max(...n.out.map(q => q.e.w)); n.lit = n.c >= 0 && lit.has(n.c); }
  // kavşak payı: kesen yolun yarı genişliği kadar içeride biter
  for (const n of N) for (const q of n.out) { let t = 0; if (n.out.length > 2 || n.c >= 0) { const a = at(q.e, q.d, 5); for (const r of n.out) if (r !== q) { const b = at(r.e, r.d, 5), s = Math.abs(a.dx * b.dz - a.dz * b.dx), c = Math.abs(a.dx * b.dx + a.dz * b.dz); if (s > .4) t = Math.max(t, (r.e.w + q.e.w * c) / s); } } q.e[q.d > 0 ? 'ta' : 'tb'] = Math.min(t, 17, q.e.L * .45); }
  // kavşak ekseni: en geniş yolun yönü
  const ax = MAP.ax = {}; for (const n of N) if (n.c >= 0) for (const q of n.out) { const o = q.d > 0 ? N[q.e.b] : N[q.e.a]; if (o.c === n.c && q.e.L < 40) continue; if (!ax[n.c] || q.e.w > ax[n.c][2]) { const t = at(q.e, q.d, 4); ax[n.c] = [t.dx, t.dz, q.e.w]; } }
}
// yönlü kenar üzerinde t metredeki nokta
export function at(e, d, t) { let u = clamp(d > 0 ? t : e.L - t, 0, e.L), k = 1; while (k < e.s.length - 1 && e.s[k] < u) k++; const a = e.p[k - 1], b = e.p[k], l = e.s[k] - e.s[k - 1] || 1, f = (u - e.s[k - 1]) / l; return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, dx: (b[0] - a[0]) / l * d, dz: (b[1] - a[1]) / l * d }; }
// noktanın kenara izdüşümü: t (a'dan b'ye), uzaklık, sağa sapma
export function proj(e, x, z) { let b = { q: 1e9 }; for (let k = 1; k < e.p.length; k++) { const p = e.p[k - 1], r = e.p[k], l = e.s[k] - e.s[k - 1] || 1, dx = (r[0] - p[0]) / l, dz = (r[1] - p[1]) / l, u = (x - p[0]) * dx + (z - p[1]) * dz, c = clamp(u, 0, l), q = hyp(p[0] + dx * c - x, p[1] + dz * c - z); if (q < b.q) b = { q, t: e.s[k - 1] + c, off: (x - p[0]) * -dz + (z - p[1]) * dx, dx, dz }; } return b; }
export function edgesNear(x, z, r, G = eg) { const s = new Set(); for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const e of G.get(key(i, j)) || []) s.add(e); return [...s]; }
export const pedNear = (x, z, r) => edgesNear(x, z, r, pgr);
export function nearEdge(x, z, up) { let b = null; for (const r of [30, 90, 300, 1500, 6000]) { for (const e of edgesNear(x, z, r)) { if (e.k && !up) continue; const p = proj(e, x, z); if (!b || p.q < b.p.q) b = { e, p }; } if (b && b.p.q < r) break; } return b; }
export function edgeAt(x, z, h) { let b = null; const s = Math.sin(h), c = Math.cos(h); for (const r of [40, 120, 1500, 6000]) { for (const e of edgesNear(x, z, r)) { const p = proj(e, x, z), a = p.dx * s + p.dz * c, d = a >= 0 ? 1 : -1, q = p.q + (1 - Math.abs(a)) * 9 + (e.o && d < 0 ? 6 : 0); if (!b || q < b.q) b = { q, e, d }; } if (b) break; } return { e: b.e, d: b.d }; }
export const endOf = n => N[n.d > 0 ? n.e.b : n.e.a], startOf = n => N[n.d > 0 ? n.e.a : n.e.b];
export const legal = q => !(q.e.o && q.d < 0);
const same = (q, n) => q.e === n.e && q.d === -n.d;
export function turnOf(n, q) { const a = at(n.e, n.d, n.e.L - 1), b = at(q.e, q.d, 1); return angDiff(Math.atan2(a.dx, a.dz) - Math.atan2(b.dx, b.dz)); } // artı: sağa
export function pickRandom(n) {
  let o = endOf(n).out.filter(q => legal(q) && !same(q, n)); if (!o.length) { const u = { e: n.e, d: -n.d }; if (legal(u)) return u; o = endOf(n).out.filter(q => !same(q, n)); return o.length ? o[Math.random() * o.length | 0] : u; }
  let s = 0; const w = o.map(q => { const t = Math.abs(turnOf(n, q)); return s += (t < .5 ? 3 : t > 2.4 ? .15 : 1) * (q.e.c === 'service' ? .1 : q.e.w); }), r = Math.random() * s; return o[w.findIndex(v => v >= r)];
}
/* hedefe uzaklık alanı (Dijkstra) */
const cost = q => q.e.L / q.e.v * (legal(q) ? 1 : q.e.k ? 14 : 2.2) * 10 + 5, fields = new Map();
// ikili yığın
const iter = (H, v) => { let i = H.length; H.push(v); while (i) { const p = i - 1 >> 1; if (H[p][0] <= v[0]) break; H[i] = H[p]; i = p; } H[i] = v; }, pop = H => { const r = H[0], v = H.pop(), n = H.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= v[0]) break; H[i] = H[c]; i = c; } H[i] = v; } return r; };
export function field(x, z) {
  const t = nearEdge(x, z), k = t.e.i + ':' + Math.round(t.p.t / 20); if (fields.has(k)) return fields.get(k); const D = new Float64Array(N.length).fill(1e9), H = [], push = (n, d, nx) => { if (d < D[n]) { D[n] = d; F.nx[n] = nx; iter(H, [d, n]); } }, F = { D, nx: [], t }, f = t.p.t / t.e.L;
  push(t.e.a, cost({ e: t.e, d: 1 }) * f, { e: t.e, d: 1 }); push(t.e.b, cost({ e: t.e, d: -1 }) * (1 - f), { e: t.e, d: -1 });
  while (H.length) { const [d, n] = pop(H); if (d > D[n]) continue; for (const q of N[n].out) { const o = q.d > 0 ? q.e.b : q.e.a, r = { e: q.e, d: -q.d }; push(o, d + cost(r), r); } }
  if (fields.size > 40) fields.delete(fields.keys().next().value); fields.set(k, F); return F;
}
export const pickToward = (x, z) => n => { const F = field(x, z), m = endOf(n); let b = null, bs = 1e9; for (const q of m.out) { const o = q.d > 0 ? q.e.b : q.e.a, f = F.t.p.t / F.t.e.L, s = (q.e === F.t.e ? cost(q) * (q.d > 0 ? f : 1 - f) : F.D[o] + cost(q)) + (same(q, n) ? 60 : 0) + Math.abs(turnOf(n, q)) * 2; if (s < bs) { bs = s; b = q; } } return b; };
// yol yüzeyinin yüksekliği: altgeçitte tünelin, köprüde tabliyenin üstü
export const yolY = (e, X, Z) => { if (e.k === -1) { const a = altAt(X, Z); return a ? a.y + .03 : land(X, Z); } return e.k ? Math.max(land(X, Z), deckY(X, Z) + .03) : land(X, Z); };
// rotanın başladığı yol: yükseklik (köprünün üstü mü altı mı) ve arabada yön de hesaba katılır
function startEdge(x, z, h, y, car) { let b = null; const s = Math.sin(h), c = Math.cos(h); for (const r of [40, 120, 1500, 6000]) { for (const e of edgesNear(x, z, r)) { const p = proj(e, x, z), a = p.dx * s + p.dz * c, g = at(e, 1, p.t), q = p.q + Math.min(40, Math.max(0, Math.abs(yolY(e, g.x, g.z) - y) - 1) * 5) + (car ? (1 - Math.abs(a)) * 9 + (e.o && a < 0 ? 6 : 0) : 0); if (!b || q < b.q) b = { q, e, p, a }; } if (b) break; } return b; }
/* rota: yol parçaları dizisi { e, d, a, b } (a'dan b'ye, kenar üzerindeki metre). y verilmezse yalnız zemindeki yollardan başlar */
export function legs(x, z, h, tx, tz, y, car) {
  const F = field(tx, tz), te = F.t, r = [], add = (e, a, b) => r.push({ e, d: a <= b ? 1 : -1, a, b }); let n;
  if (y === undefined) { const s = nearEdge(x, z); if (s.e === te.e) { add(s.e, s.p.t, te.p.t); return r; } const back = s.p.dx * Math.sin(h) + s.p.dz * Math.cos(h) < 0, A = F.D[s.e.a] + s.p.t + (back ? 0 : 25), B = F.D[s.e.b] + s.e.L - s.p.t + (back ? 25 : 0); n = A < B ? s.e.a : s.e.b; add(s.e, s.p.t, A < B ? 0 : s.e.L); }
  else { const s = startEdge(x, z, h, y, car), e = s.e, t = s.p.t, L = e.L || 1, u = car ? 40 : 0, up = s.a < 0 ? u : 0, dn = s.a < 0 ? 0 : u, cu = cost({ e, d: 1 }) / L, cd = cost({ e, d: -1 }) / L, A = F.D[e.a] + cd * t + dn, B = F.D[e.b] + cu * (L - t) + up;
    if (e === te.e) { const q = te.p.t - t, C = q > 0 ? cu * q + up : -cd * q + dn; if (C <= A && C <= B) { add(e, t, te.p.t); return r; } } n = A < B ? e.a : e.b; add(e, t, A < B ? 0 : e.L); }
  for (let k = 0; k < 4000; k++) { const q = F.nx[n]; if (!q) break; if (q.e === te.e) { add(q.e, q.d > 0 ? 0 : q.e.L, te.p.t); break; } add(q.e, q.d > 0 ? 0 : q.e.L, q.d > 0 ? q.e.L : 0); n = q.d > 0 ? q.e.b : q.e.a; } return r;
}
// harita üzerindeki rota çizgisi
export function route(x, z, h, tx, tz, y, car) { const r = [[x, z]], l = legs(x, z, h, tx, tz, y, car); for (const q of l) sub(r, q.e, q.a, q.b); r.push([tx, tz]); r.legs = l; return r; }
function sub(r, e, a, b) { const p = at(e, 1, a); r.push([p.x, p.z]); if (a < b) { for (let k = 0; k < e.s.length; k++) if (e.s[k] > a && e.s[k] < b) r.push(e.p[k]); } else for (let k = e.s.length - 1; k >= 0; k--) if (e.s[k] < a && e.s[k] > b) r.push(e.p[k]); const q = at(e, 1, b); r.push([q.x, q.z]); }
// arazi üçgenlerinin kırıldığı yerlerde bölünmüş doğru parçası
export function seams(a, b) { const g = MAP.GS, T = [0, 1], f = (p, q) => { if (Math.abs(q - p) < 1e-6) return; const lo = Math.min(p, q), hi = Math.max(p, q); for (let k = Math.ceil(lo / g); k * g < hi; k++) T.push((k * g - p) / (q - p)); }; f(a[0], b[0]); f(a[1], b[1]); f(a[0] - a[1], b[0] - b[1]); return T.sort((x, y) => x - y).filter((t, i) => !i || t - T[i - 1] > 1e-4).map(t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
// kenarın [t0,t1] arası, yana kaydırılmış nokta dizisi
export function strip(e, t0, t1, off, step = 6) { const n = Math.max(1, Math.ceil((t1 - t0) / step)), r = []; let pr = null; for (let k = 0; k <= n; k++) { const q = at(e, 1, t0 + (t1 - t0) * k / n), p = [q.x - q.dz * off, q.z + q.dx * off]; if (pr) { const s = seams(pr, p); r.push(...(r.length ? s.slice(1) : s)); } pr = p; } return r; }
export const lanes = (e, d) => { if (!e.o) return [e.w / 2 + (e.w > 4.5 ? .1 : 0)]; const n = clamp(Math.floor((e.w * 2 - (e.c === 'residential' || e.c === 'tertiary' ? 4 : .4)) / 3.1), 1, 3), r = []; for (let i = 0; i < n; i++) r.push((i - (n - 1) / 2) * Math.min(3.6, e.w * 2 / n)); return r; };
export const inPoly = (p, x, z) => { let c = false; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
export function streetAt(x, z) { let b = null; for (const e of [...edgesNear(x, z, 45), ...pedNear(x, z, 45)]) { if (!e.n) continue; const q = proj(e, x, z).q - (e.w || 2); if (q < 14 && (!b || q < b.q)) b = { q, n: e.n }; } return b?.n; }
