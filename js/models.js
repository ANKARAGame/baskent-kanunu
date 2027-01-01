// Araç ve insan modelleri (tamamı kodla üretilir)
import { kar } from './kis.js';
import { person, ready } from './insan.js';
import { REF } from './world.js';
import { motoModel, OTUR } from './moto.js';
import { DVERT, DFRAG, DCUT, DGLASS, DCOL, DNORM, dmgU, trimMat } from './hasar.js';
import { T, Geo, mat4, PI, col, tex, pick, lerp, clamp, smooth } from './util.js';

/* w: yarı genişlik, L: yarı boy, iki: iki tekerlekli */
export { pose } from './anim.js';
export const SPEC = {
  sedan: { name: 'Bozkır 1.6', w: .92, L: 2.25, wb: 2.7, vmax: 38, acc: 9.5, grip: 7, mass: 1.2, wr: .34, wz: [1.4, -1.35] },
  klasik: { name: 'Kırlangıç 1300', w: .85, L: 2.1, wb: 2.5, vmax: 33, acc: 8, grip: 5, mass: 1.05, wr: .32, wz: [1.3, -1.25] },
  taxi: { name: 'Taksi', w: .92, L: 2.25, wb: 2.7, vmax: 40, acc: 10, grip: 7, mass: 1.2, wr: .34, wz: [1.4, -1.35] },
  sport: { name: 'Lodos GT', w: .98, L: 2.2, wb: 2.6, vmax: 54, acc: 16, grip: 8.5, mass: 1.15, wr: .35, wz: [1.38, -1.32] },
  pickup: { name: 'Bozdağ 4x4', w: 1, L: 2.55, wb: 3.1, vmax: 36, acc: 9.5, grip: 7, mass: 1.7, wr: .42, wz: [1.65, -1.5] },
  van: { name: 'Kervan', w: 1, L: 2.5, wb: 3.1, vmax: 31, acc: 7, grip: 6, mass: 1.9, wr: .36, wz: [1.65, -1.6] },
  dolmus: { name: 'Dolmuş', w: 1, L: 2.5, wb: 3.1, vmax: 31, acc: 7, grip: 6, mass: 1.9, wr: .36, wz: [1.65, -1.6] },
  otobus: { name: 'Belediye Otobüsü', w: 1.25, L: 5.05, wb: 5.7, vmax: 25, acc: 4.6, grip: 6, mass: 5, wr: .48, wz: [3.15, -2.55] },
  motor: { name: 'Poyraz 400', w: .36, L: 1.05, wb: 2.4, vmax: 50, acc: 15, grip: 11, mass: .3, wr: .3, wz: [.74, -.68], iki: 1 },
  police: { name: 'Polis Aracı', w: .94, L: 2.3, wb: 2.75, vmax: 47, acc: 14, grip: 8.5, mass: 1.45, wr: .35, wz: [1.42, -1.38] },
  ozel: { name: 'Özel Harekât Aracı', w: 1, L: 2.5, wb: 3.1, vmax: 45, acc: 12, grip: 8, mass: 2.8, wr: .36, wz: [1.65, -1.6], zirh: .45 },
};
export const PAINT = ['#a81f16', '#e9e8e4', '#15171a', '#1f4f6e', '#8d9498', '#c9891a', '#2b5a45', '#571722', '#a5937c', '#16305c'];
const mats = {}, geos = {};

/* ---------- arabalar ----------
   Gövde iki yumuşak yüzeyden oluşur (alt gövde ve kabin). Cam, far, ızgara, kapı çizgisi ve
   çamurluk boşluğu geometri değil: boya gölgelendiricisi bunları nesne uzayında çizer. */
// kesitler arası taşmasız yumuşak eğri (monoton kübik)
function dense(st, step) {
  const nc = Math.max(...st.map(q => q.length)), n = st.length; st = st.map(q => q.length < nc ? [...q, .03] : q); const sl = (i, j) => (st[i + 1][j] - st[i][j]) / (st[i + 1][0] - st[i][0]), M = st.map((q, i) => q.map((_, j) => { if (!j) return 0; if (i === 0) return sl(0, j); if (i === n - 1) return sl(n - 2, j); const a = sl(i - 1, j), b = sl(i, j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); })), r = [];
  for (let i = 0; i + 1 < n; i++) { const A = st[i], B = st[i + 1], d = B[0] - A[0], k = Math.max(3, Math.ceil(d / step)); for (let e = 0; e < k; e++) { const t = e / k, t2 = t * t, t3 = t2 * t; r.push(A.map((v, j) => j ? (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * M[i][j] * d + (3 * t2 - 2 * t3) * B[j] + (t3 - t2) * M[i + 1][j] * d : v + d * t)); } } r.push(st[n - 1]); return r;
}
// kesit(st) -> yarım kesit noktaları [x,y,v]; part: 0 alt gövde, 1 kabin
function skin(out, rings, sec, part) {
  const base = out.p.length / 3; let M = 0; rings.forEach(s => { const h = sec(s), full = [...h.map(q => [q[0], q[1], q[2]]), ...h.slice(0, -1).reverse().map(q => [-q[0], q[1], q[2]])]; M = full.length; for (const q of full) { out.p.push(q[0], q[1], s[0]); out.u.push(part, q[2]); } });
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j + 1 < M; j++) { const a = base + i * M + j, b = a + M; out.i.push(b, a, a + 1, b, a + 1, b + 1); }
  if (!part) for (const [r, f] of [[0, 1], [rings.length - 1, 0]]) { const z = rings[r][0], o = out.p.length / 3; let y = 0; for (let j = 0; j < M; j++) { const k = (base + r * M + j) * 3; out.p.push(out.p[k], out.p[k + 1], z); out.u.push(0, .4); y += out.p[k + 1] / M; } out.p.push(0, y, z); out.u.push(0, .4); for (let j = 0; j < M; j++) { const a = o + j, b = o + (j + 1) % M; f ? out.i.push(o + M, b, a) : out.i.push(o + M, a, b); } }
}
const secBody = ([z, yb, ys, w, cr = .03]) => { const H = ys - yb, r = Math.min(.065, H * .25); return [[w * .8, yb, 0], [w * .95, yb + H * .05, .08], [w * .985, yb + H * .2, .2], [w, yb + H * .42, .34], [w * .995, yb + H * .6, .46], [w * .97, ys - r, .56], [w * .93, ys - r * .38, .64], [w * .85, ys - r * .06, .72], [w * .62, ys + cr * .6, .84], [w * .3, ys + cr * .92, .93], [0, ys + cr, 1]]; };
const secCab = ([z, yb, yt, wb, wt]) => { const H = yt - yb, r = Math.min(.11, H * .3), X = t => lerp(wb, wt, t); return [[X(0), yb, 0], [X(.2), yb + H * .2, .14], [X(.42), yb + H * .42, .28], [X(.66), yb + H * .66, .42], [X(.88), yt - r, .54], [X(1) * .965, yt - r * .42, .62], [X(1) * .87, yt - r * .12, .7], [X(1) * .6, yt + H * .018, .82], [X(1) * .3, yt + H * .03, .92], [0, yt + H * .034, 1]]; };
/* SHAPE: st alt gövde kesitleri [z, alt, üst, yarı genişlik, tümsek]; cab kabin [z, alt, üst, altG, üstG]
   win: yan cam [arka z, ön z, alt pay, üst pay]; pil: B direği z; ws/rw: ön ve arka cam başlangıcı z; hl/tl: far/stop [iç x, dış x, alt y, üst y]
   gr/lo: ızgara ve alt hava girişi [yarı genişlik, alt y, üst y]; door: kapı çizgileri; hood/trunk: kaput ve bagaj z */
const sedanSt = [[-2.33, .56, .66, .5, 0], [-2.31, .46, .8, .74], [-2.22, .33, .97, .85], [-1.9, .25, 1.02, .91], [-1.2, .2, 1.0, .925], [-.3, .19, .965, .92], [.6, .19, .95, .92], [1.15, .2, .935, .925], [1.7, .22, .86, .915], [2.08, .25, .75, .87], [2.26, .33, .65, .77], [2.32, .42, .56, .52, 0]];
const SHAPE = {
  sedan: { st: sedanSt, cab: [[-1.98, .93, .985, .8, .72], [-1.75, .93, 1.1, .81, .66], [-1.3, .93, 1.33, .815, .61], [-.8, .92, 1.44, .82, .6], [-.1, .92, 1.465, .82, .6], [.42, .91, 1.42, .82, .61], [.9, .9, 1.19, .81, .68], [1.28, .89, .955, .79, .74]], win: [-1.5, .92, .06, .13], pil: -.28, ws: .5, rw: -1.08, hl: [.42, .84, .6, .73], tl: [.42, .86, .72, .86], gr: [.36, .52, .66], lo: [.56, .3, .43], door: [.72, -.3, -1.22], hood: 1.12, trunk: -1.85, roof: 1.47 },
  klasik: { st: [[-2.13, .5, .78, .74, 0], [-2.11, .4, .9, .82], [-2.02, .33, .945, .84], [-1.2, .28, .95, .85], [0, .26, .94, .85], [1, .28, .93, .85], [1.9, .33, .9, .84], [2.08, .4, .86, .82], [2.11, .48, .76, .74, 0]], cab: [[-1.62, .9, .95, .78, .72], [-1.45, .9, 1.12, .78, .67], [-1.18, .9, 1.36, .785, .64], [-.8, .9, 1.41, .79, .64], [.1, .9, 1.42, .79, .64], [.4, .9, 1.38, .79, .64], [.72, .9, 1.15, .785, .69], [.98, .89, .94, .78, .74]], win: [-1.25, .72, .06, .1], pil: -.35, ws: .42, rw: -1.12, hl: [.44, .78, .6, .76], tl: [.5, .8, .62, .8], gr: [.4, .6, .76], lo: [.0, .3, .31], door: [.62, -.36, -1.08], hood: .98, trunk: -1.6, roof: 1.42, chrome: 1, round: 1 },
  sport: { st: [[-2.24, .5, .68, .56, 0], [-2.21, .36, .82, .84], [-2.08, .24, .9, .94], [-1.5, .17, .93, .985], [-.8, .15, .86, .965], [.1, .14, .8, .945], [.9, .14, .79, .965], [1.45, .15, .76, .98], [1.95, .17, .6, .93], [2.2, .22, .48, .8], [2.27, .28, .4, .54, 0]], cab: [[-1.92, .82, .87, .74, .62], [-1.4, .8, 1.03, .78, .57], [-.85, .78, 1.17, .8, .54], [-.3, .77, 1.215, .81, .54], [.12, .76, 1.18, .81, .55], [.7, .75, .97, .8, .63], [1.22, .74, .79, .78, .7]], win: [-1.15, .8, .05, .11], pil: -.62, ws: .16, rw: -.72, hl: [.46, .88, .5, .585], tl: [.3, .86, .7, .765], gr: [.0, .3, .31], lo: [.66, .21, .36], door: [.62, -.62, -.62], hood: 1.15, trunk: -1.95, roof: 1.22 },
  pickup: { st: [[-2.63, .62, .9, .6, 0], [-2.61, .5, 1.08, .9], [-2.52, .45, 1.13, .96], [-1.5, .4, 1.13, .985], [0, .38, 1.12, .985], [1.2, .38, 1.12, .985], [2.1, .42, 1.06, .97], [2.48, .46, .98, .92], [2.6, .55, .88, .8], [2.63, .64, .78, .56, 0]], cab: [[-1.12, 1.07, 1.12, .87, .8], [-1.02, 1.07, 1.5, .87, .75], [-.88, 1.07, 1.76, .875, .72], [-.3, 1.07, 1.8, .88, .72], [.4, 1.07, 1.77, .88, .72], [.85, 1.06, 1.5, .87, .78], [1.3, 1.05, 1.12, .85, .81]], win: [-.95, .95, .07, .13], pil: -.05, ws: .48, rw: -.9, hl: [.56, .9, .78, .94], tl: [.78, .94, .7, 1.02], gr: [.5, .68, .93], lo: [.6, .5, .6], door: [.92, -.05, -.98], hood: 1.25, trunk: -9, bed: [-2.45, -1.2], roof: 1.8 },
  van: { st: [[-2.572, .8, .82, .7, 0], [-2.565, .8, 1.6, .7, 0], [-2.54, .5, 2.0, .93], [-2.42, .42, 2.08, .97], [-1.2, .37, 2.105, .977], [0, .355, 2.125, .987], [.7, .36, 2.115, .984], [1.15, .365, 2.02, .979], [1.55, .37, 1.66, .98], [1.98, .39, 1.22, .97], [2.3, .42, 1.06, .93], [2.5, .48, .92, .84], [2.56, .58, .78, .56, 0]], cab: null, win: [.5, 1.72, 0, 0], vy: [1.2, 1.78], pil: -9, ws: 1.22, rw: -9, hl: [.5, .86, .72, .9], tl: [.78, .93, .8, 1.2], gr: [.42, .62, .8], lo: [.6, .44, .56], door: [1.5, .45, -.9], hood: 2.02, trunk: -9, roof: 2.12 },
  otobus: { st: [[-5.03, .9, 1, .9, 0], [-5.01, .6, 2.6, 1.16], [-4.93, .42, 2.92, 1.22], [-4.6, .36, 3.02, 1.25], [-2, .34, 3.05, 1.25], [0, .34, 3.05, 1.25], [2.5, .34, 3.05, 1.25], [4.5, .36, 3.03, 1.25], [4.88, .42, 2.96, 1.23], [5.0, .5, 2.8, 1.19], [5.05, .62, 2.3, 1.12], [5.07, .9, 1.4, .9, 0]], cab: null, win: [-4.75, 3.5, 0, 0], vy: [1.42, 2.5], pil: -9, ws: 4.7, rw: -9, hl: [.62, 1.06, .72, .88], tl: [.86, 1.12, .9, 1.35], gr: [.4, .62, .74], lo: [.8, .46, .56], door: [9, 9, 9], hood: 9, trunk: -9, roof: 3.05 },
}; SHAPE.dolmus = { ...SHAPE.van, win: [-2.25, 1.72, 0, 0] }; SHAPE.taxi = SHAPE.sedan; SHAPE.ozel = SHAPE.van; const VN = t => t === 'van' || t === 'ozel' || t === 'dolmus' || t === 'otobus', BUS = t => t === 'otobus'; SHAPE.police = SHAPE.sedan;
/* aracın dış ölçüsü: kurşun, üstüne çıkma ve camlar buna göre hesaplanır. Konumlar araç uzayında, x artı: sürücü yanı */
const ara = (A, z, j) => { for (let i = 1; i < A.length; i++) if (z <= A[i][0]) return lerp(A[i - 1][j], A[i][j], clamp((z - A[i - 1][0]) / (A[i][0] - A[i - 1][0]))); return A[A.length - 1][j]; };
// (x, z) noktasında gövdenin üst yüzeyi; gövdenin dışında -1
export function ustY(type, x, z) { const S = SHAPE[type]; if (!S) return -1; const A = S.st, C = S.cab; if (z < A[0][0] || z > A[A.length - 1][0] || Math.abs(x) > ara(A, z, 3)) return -1; const y = ara(A, z, 2); return C && z > C[0][0] && z < C[C.length - 1][0] && Math.abs(x) < ara(C, z, 4) + .08 ? Math.max(y, ara(C, z, 2)) : y; }
export const boyut = type => { const S = SHAPE[type]; return [S.st[0][0], S.st[S.st.length - 1][0], S.roof]; };
// noktadaki cam: 0 ön, 1 arka, 2 sürücü yanı, 3 öbür yan, -1 cam yok
export function camNo(type, x, y, z) {
  const S = SHAPE[type]; if (!S) return -1; const A = S.st, C = S.cab, yan = x > 0 ? 2 : 3;
  if (!C) { const [a, b] = S.vy; if (z > S.ws && y > 1.2 && Math.abs(x) < SPEC[type].w * .86) return 0; if (z < A[0][0] + .35) return y > 1.2 && y < 2.4 ? 1 : -1; return y > a - .05 && y < b + .05 && z > S.win[0] && z < S.win[1] ? yan : -1; }
  if (z < C[0][0] || z > C[C.length - 1][0] || y < ara(A, z, 2) + .04) return -1; const ic = Math.abs(x) < ara(C, z, 4) * .9; if (ic && z > S.ws) return 0; if (ic && z < S.rw) return 1; return y > ara(C, z, 2) - .07 ? -1 : yan;
}
const CARFRAG = `
uniform vec4 uWin,uHl,uTl,uGr,uLo,uArch,uMisc,uMisc2,uDoor;uniform vec3 uL;uniform float uKind;uniform vec3 uCab;varying vec3 vO;varying vec3 vN;varying vec2 vP;
vec3 cH;float cGlass,cDark,cChrome,cHead,cTail,cRough,cEm,cPaint;
float bx(vec2 p,vec2 a,vec2 b,float r){vec2 c=(a+b)*.5,h=(b-a)*.5-r;vec2 q=abs(p-c)-h;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float fill(float d){float w=fwidth(d)+.0005;return 1.-smoothstep(-w,w,d);}
float line(float d,float h){float w=max(fwidth(d),.0008);return (1.-smoothstep(h,h+w*1.5,abs(d)))*clamp(h*3./w,.25,1.);}` + DFRAG;
const CARMAIN = `
{float ax=abs(vO.x),y=vO.y,z=vO.z;vec3 on=normalize(vN);float lower=1.-step(.5,vP.x);
` + DCUT + `
if(lower>.5&&ax>.45&&vP.y<.7){if(length(vec2(z-uArch.x,y-uArch.z))<uArch.w||length(vec2(z-uArch.y,y-uArch.z))<uArch.w)discard;}
cH=vec3(.6);cGlass=cDark=cChrome=cHead=cTail=cEm=cPaint=0.;float side=step(.45,abs(on.x)),front=smoothstep(.25,.4,on.z),rear=smoothstep(.25,.4,-on.z);
if(lower<.5){ // kabin
 float slope=(y-uMisc2.y)*.42;float g=max(max(uWin.x-z+slope*.6,z-uWin.y+slope*.9),max(.1-vP.y,vP.y-.535)*.75);g=max(g,.028-abs(z-uMisc.x+slope*.12));cGlass=fill(g);
 float w=max(uMisc.y-z,.7-vP.y);cGlass=max(cGlass,fill(w));cGlass=max(cGlass,fill(max(z-uMisc.z,.71-vP.y)));
 cDark=max(cDark,fill(abs(g)-.013)*(1.-cGlass)*.9);if(vP.y<.05)cDark=max(cDark,.8);
}else{
 if(uKind>1.5&&uKind<2.5){ // panelvan camları
  float g=max(max(uWin.x-z,z-uWin.y+(y-1.2)*.75),max(uMisc2.z-y,y-uMisc2.w));if(ax>.6)cGlass=max(cGlass,fill(max(g,.02-vP.y)));if(uKind>2.2){cGlass*=step(.045,abs(fract(z/.98+.18)-.5));if(ax>.5&&y>.92&&y<1.08)cPaint=1.;}float w=max(max(uMisc.y-z,z-1.98),max(ax-.8+(y-1.2)*.12,1.24-y));if(on.y>.2)cGlass=max(cGlass,fill(w));if(rear>.5){cGlass=max(cGlass,fill(bx(vec2(ax,y),vec2(.05,1.25),vec2(.74,1.8),.05)));cDark=max(cDark,line(vO.x,.006));}}
 if(uKind>2.8){float dz1=max(abs(z-4.15)-.55,max(.5-y,y-2.52)),dz2=max(abs(z-.35)-.6,max(.5-y,y-2.52));if(ax>.9){float g=max(max(uWin.x-z,z-(vO.x<0.?3.4:4.6)),max(uMisc2.z-y,y-uMisc2.w));cGlass=max(cGlass,fill(g)*step(.03,abs(fract(z/1.42+.3)-.5)));cDark=max(cDark,fill(g-.05)*(1.-cGlass));if(vO.x<0.){for(int i=0;i<2;i++){float q=i==0?dz1:dz2,zc=i==0?4.15:.35;cDark=max(cDark,fill(q));cGlass=mix(cGlass,step(.04,abs(z-zc))*fill(q+.07),fill(q));}}if(y>.62&&y<1.28)cPaint=1.;}
  if(front>.5){float g=bx(vec2(vO.x,y),vec2(-1.1,1.12),vec2(1.1,2.52),.1);cGlass=max(cGlass,fill(g));cDark=max(cDark,fill(g-.04));cDark=max(cDark,fill(bx(vec2(vO.x,y),vec2(-.95,2.6),vec2(.95,2.86),.03)));}
  if(rear>.5){cGlass=max(cGlass,fill(bx(vec2(vO.x,y),vec2(-.95,1.6),vec2(.95,2.5),.1)));cDark=max(cDark,fill(bx(vec2(vO.x,y),vec2(-.7,.7),vec2(.7,1.3),.04))*step(.4,fract(y*16.)));}}
 if(front>.0){float r=uKind>.5&&uKind<1.5?.075:.035;cHead=fill(bx(vec2(ax,y),uHl.xz,uHl.yw,r))*step(0.,z);float gr=fill(bx(vec2(vO.x,y),vec2(-uGr.x,uGr.y),vec2(uGr.x,uGr.z),.03));cDark=max(cDark,gr);if(gr>.5)cChrome=step(.62,fract(y*34.))*.8;float gg=bx(vec2(vO.x,y),vec2(-uGr.x,uGr.y),vec2(uGr.x,uGr.z),.03);if(uGr.x>.01)cChrome=max(cChrome,fill(abs(gg-.008)-.009));cDark=max(cDark,fill(bx(vec2(vO.x,y),vec2(-uLo.x,uLo.y),vec2(uLo.x,uLo.z),.05))*(1.-cHead));}
 if(rear>.0){cTail=fill(bx(vec2(ax,y),uTl.xz,uTl.yw,.03));cDark=max(cDark,fill(bx(vec2(vO.x,y),vec2(-.62,.2),vec2(.62,uTl.z-.3),.05)));}
 if(ax>.42){float yy=smoothstep(uMisc2.x+.1,uMisc2.x+.13,y);float dl=0.;for(int i=0;i<3;i++)dl=max(dl,line(z-uDoor[i]-(y-.6)*(i==0?.1:.05),.0045));dl*=yy*step(vP.y,.74);dl=max(dl,line(y-uMisc2.x-.115,.0045)*step(uDoor.z,z)*step(z,uDoor.x));cDark=max(cDark,dl*.95*side);
  cDark=max(cDark,(1.-smoothstep(uMisc2.x+.035,uMisc2.x+.05,y))*.96);for(int i=0;i<2;i++){float hz=uDoor[i]-.2-.16*float(i==0);float h=bx(vec2(z,y),vec2(hz-.09,uMisc.w-.17),vec2(hz+.09,uMisc.w-.135),.012);if(uDoor[i+1]<uDoor[i]-.1||i==0){cDark=max(cDark,fill(abs(h-.012)-.008)*.6);cChrome=max(cChrome,fill(h)*.0);}}}
 if(vP.y>.6){float hd=max(line(z-uDoor.w,.005),line(ax-.74+max(0.,z-uDoor.w)*.05,.0045)*step(uDoor.w,z));cDark=max(cDark,hd*.9);if(uL.x<-5.){}else cDark=max(cDark,line(z-uL.x,.005)*.9);}
 if(uL.y<-.5){float b=bx(vec2(vO.x,z),vec2(-.82,uL.y),vec2(.82,uL.z),.05);if(vP.y>.6){cDark=max(cDark,fill(b));}}
}
#ifdef CAM
` + DGLASS + `
if(cGlass<.5||!gl_FrontFacing)discard;cDark=0.;
#else
if(cGlass>.5)discard;if(lower>.5&&vP.y>.6&&z>uCab.x&&z<uCab.y&&ax<uCab.z)discard;
#endif
if(cHead>.01){vec2 hq=vec2(ax-uHl.x,y-uHl.z),hs=vec2(uHl.y-uHl.x,uHl.w-uHl.z);float rr=hs.y*.36;cH=vec3(.035)+.05*step(.5,fract(hq.x*60.))*step(hq.y,hs.y*.5);float n=uKind>.5&&uKind<1.5?1.:2.;
if(n<1.5){float d=length(hq-hs*.5);rr=min(hs.x,hs.y)*.47;cH=mix(vec3(.5),vec3(.72,.74,.76)*(.75+.25*step(.5,fract(hq.x*55.))),fill(d-rr*.9));}
else{for(int i=0;i<2;i++){float d=length(hq-vec2(hs.x*(.3+.4*float(i)),hs.y*.55));cH=mix(cH,vec3(.55),fill(d-rr));cH=mix(cH,vec3(.03),fill(d-rr*.8));cH=mix(cH,vec3(.75,.82,.9),fill(d-rr*.62));}float dl=fill(abs(hq.y-hs.y*.12)-.008)*step(hs.x*.06,hq.x);cH=mix(cH,vec3(1.),dl);cEm=dl;}}
if(cTail>.01){cTail*=.62+.38*step(.28,fract(y*42.));}
diffuseColor.rgb=mix(diffuseColor.rgb,uKind>2.8?vec3(.85,.85,.83):vec3(.03,.13,.42),cPaint);cDark*=1.-cGlass;if(!gl_FrontFacing){cDark=cChrome=cHead=cTail=0.;}float dirt=(1.-smoothstep(.2,.75,y))*.16;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.13,.1),dirt*lower);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),cDark);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.018,.02),cGlass);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6),cChrome);diffuseColor.rgb=mix(diffuseColor.rgb,cH,cHead);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.008,.006),cTail);if(!gl_FrontFacing)diffuseColor.rgb=mix(vec3(.05,.048,.045),vec3(.2,.19,.18),step(uMisc2.y+.35,y));
` + DCOL + `}
`;
const LIN = c => new T.Color(c);
function paintMat(type, color, glass, dU) {
  const S = SHAPE[type], s = SPEC[type], m = new T.MeshPhysicalMaterial({ color, roughness: .42, metalness: .35, clearcoat: 1, clearcoatRoughness: .045, envMapIntensity: 1.25, side: glass ? T.FrontSide : T.DoubleSide, ...(glass ? { transparent: true, premultipliedAlpha: true, depthWrite: false } : {}) }), V = (...a) => ({ value: new T.Vector4(...a) }), sill = S.st[Math.floor(S.st.length / 2)][1], belt = S.st[Math.floor(S.st.length / 2)][2];
  const U = m.userData.U = { ...(dU || dmgU(S.st[S.st.length - 1][0], S.st[0][0], s.w)), uWin: V(...S.win), uHl: V(S.hl[0], S.hl[1], S.hl[2], S.hl[3]), uTl: V(...S.tl), uGr: V(...S.gr, 0), uLo: V(...S.lo, 0), uArch: V(s.wz[0], s.wz[1], s.wr, s.wr + .075), uMisc: V(S.pil, S.ws, S.rw, VN(type) ? 1.12 : belt), uMisc2: V(sill, belt, ...(S.vy || [0, 0])), uDoor: V(...S.door, S.hood), uL: { value: new T.Vector3(S.trunk, ...(S.bed || [0, 0])) }, uKind: { value: BUS(type) ? 3 : type === 'dolmus' ? 2.3 : VN(type) ? 2 : S.round ? 1 : 0 }, uHead: { value: 0 }, uTail: { value: 0 }, uCab: { value: S.cab ? new T.Vector3(S.cab[0][0] + .06, S.cab[S.cab.length - 1][0] - .05, S.cab[3][3] - .05) : new T.Vector3(9, -9, 0) } };
  kar(m, glass ? 1 : 4); m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { uRef: REF.map, uRon: REF.on }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;varying vec3 vN;varying vec2 vP;attribute vec2 part;' + DVERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vN=normal;vP=part;vK=0.;if(part.x<-.5){vK=part.x<-10.5?-part.x-10.:-part.x;vP.x=part.x<-10.5?1.:0.;}transformed=dent(position);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHead,uTail,uRon;uniform samplerCube uRef;' + (glass ? '\n#define CAM\n' : '') + CARFRAG).replace('#include <color_fragment>', '#include <color_fragment>' + CARMAIN).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.55,cDark);roughnessFactor=mix(roughnessFactor,.04,max(cGlass,cTail));roughnessFactor=mix(roughnessFactor,.12,max(cChrome,cHead));').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,0.,max(cDark,max(cGlass,cTail)));metalnessFactor=mix(metalnessFactor,1.,max(cChrome,cHead*.25));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{vec2 lc=vec2(abs(vO.x)-(uHl.x+uHl.y)*.5,vO.y-(uHl.z+uHl.w)*.5);float bulb=exp(-dot(lc,lc)*420.);totalEmissiveRadiance+=vec3(1.,.93,.8)*cHead*(uHead*(1.-cBk)*(1.2+bulb*9.)+cEm*1.1);totalEmissiveRadiance+=vec3(1.,.03,.015)*cTail*uTail*(1.-cBk);}').replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n' + DNORM + 'clearcoatNormal=normalize(mix(clearcoatNormal,fn,k));}').replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
if(uRon>.5&&gl_FrontFacing){vec3 rw=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);vec3 rc=min(textureCube(uRef,rw).rgb,vec3(8.));clearcoatRadiance=rc;radiance=mix(rc,radiance,smoothstep(.1,.3,material.roughness));}`).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=1.-cDark*.85;if(!gl_FrontFacing)material.clearcoat=0.;');
    if (glass) sh.fragmentShader = sh.fragmentShader.replace('#include <premultiplied_alpha_fragment>', 'float gz=step(uMisc.x-.05,vO.z);gl_FragColor.a=max(mix(.62,.24,gz),cCrk*.8);'); };
  m.customProgramCacheKey = () => 'araba' + (glass ? 'cam' : ''); return m;
}
const DARK = '#0b0c0d';
// sürücü kalça noktası: [y, z]
export const SEAT = { sedan: [.6, -.28], taxi: [.6, -.28], police: [.6, -.28], klasik: [.56, -.3], sport: [.38, -.5], pickup: [.94, -.28], van: [1.02, .62], ozel: [1.02, .62], dolmus: [1.02, .62], otobus: [1.22, 3.75], motor: OTUR };
// iç zemin yüksekliği: koltuğun ve gövde altının üstünde, ayaklar buraya basar
export const zemin = type => { const st = SHAPE[type].st; return Math.max(st[Math.floor(st.length / 2)][1] + .08, SEAT[type][0] - .36); };
function shape(type) {
  if (geos[type]) return geos[type]; const s = SPEC[type], S = SHAPE[type], o = { p: [], u: [], i: [] };
  skin(o, dense(S.st, .1), secBody, 0); if (S.cab) skin(o, dense(S.cab, .09), secCab, 1);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('part', new T.Float32BufferAttribute(o.u, 2)); g.setIndex(o.i); g.computeVertexNormals();
  const D = new Geo(), W = s.w, F = S.st[S.st.length - 1][0], B = S.st[0][0];
  // taban, çamurluk içi, plakalar, tampon
  D.cbox(0, S.st[4][1] + .06, 0, W * 1.6, .1, (F - B) * .9, DARK); for (const z of s.wz) for (const q of [-1, 1]) { D.add(new T.CylinderGeometry(s.wr + .08, s.wr + .08, .34, 20, 1, true, 0, PI), mat4(q * (W - .2), s.wr, z, 0, 0, PI / 2), '#050606'); const c = new T.CircleGeometry(s.wr + .08, 20, 0, PI); D.add(c, mat4(q * (W - .36), s.wr, z, 0, q * PI / 2, 0), '#050606'); }
  if (VN(type)) { D.cbox(0, .62, B + .03, W * 1.72, .42, .07, '#17191b'); D.cbox(0, .6, F - .05, W * 1.5, .36, .07, '#17191b'); }
  const py = VN(type) || type === 'pickup' ? .62 : type === 'sport' ? .4 : .46; D.cbox(0, py, F + .004, .52, .11, .02, '#e8e8e6'); D.cbox(0, type === 'pickup' ? .62 : type === 'sport' ? .56 : py + .14, B - .004, .52, .11, .02, '#e8e8e6'); D.cbox(-.24, py, F + .008, .04, .11, .02, '#1a3fa0');
  if (S.chrome) for (const z of [F + .03, B - .03]) { D.add(new T.CapsuleGeometry(.055, W * 1.72, 4, 10), mat4(0, .47, z, 0, 0, PI / 2), '#aab0b4'); }
  // aynalar: gövde rengi için ayrı ağ
  const M = new Geo(), my = BUS(type) ? 2.2 : VN(type) ? 1.28 : S.st[4][2] + .1, mz = S.ws + (BUS(type) ? .1 : VN(type) ? .5 : .42), mw = BUS(type) ? 1.24 : VN(type) ? 1.0 : S.cab[3][3]; for (const q of [-1, 1]) { M.add(new T.SphereGeometry(1, 14, 10), mat4(q * (mw + .17), my, mz, 0, q * .15, 0, .09, .058, .05), '#fff'); D.cbox(q * (mw + .05), my - .04, mz, .16, .03, .05, DARK); D.add(new T.CircleGeometry(1, 14), mat4(q * (mw + .17), my, mz - .05, 0, PI, 0, .07, .042, 1), '#5a6d7c'); }
  if (type === 'sport') { M.add(new T.CapsuleGeometry(.04, 1.5, 4, 10), mat4(0, 1.06, -2.02, 0, 0, PI / 2, .45, 1, 3.2), '#fff'); for (const q of [-1, 1]) D.cbox(q * .55, .97, -1.98, .04, .2, .14, DARK); for (const q of [-1, 1]) D.add(new T.CylinderGeometry(.038, .038, .1, 12), mat4(q * .42, .27, -2.17, PI / 2), '#8a8f93'); } else D.add(new T.CylinderGeometry(.03, .03, .12, 10), mat4(-.5, .27, B + .04, PI / 2), '#777');
  if (type === 'taxi') { D.cbox(0, S.roof + .11, -.25, .56, .18, .2, '#fff0b8'); D.cbox(0, S.roof + .03, -.25, .6, .03, .24, DARK); for (const q of [-1, 1]) for (let z = -.95; z < .7; z += .13) for (const r of [0, 1]) if ((Math.round((z + .95) / .13) + r) % 2) D.cbox(q * (W + .002), .64 + r * .065, z, .006, .065, .13, '#0c0c0c'); }
  // iç mekân: koltuklar, gösterge paneli, kapı içleri
  const I = new Geo(), K = SEAT[type], hy = K[0], hz = K[1], bw = BUS(type) ? 1.1 : VN(type) ? .86 : S.cab[3][3], fl = zemin(type), LT = type === 'sport' ? '#5a1f18' : type === 'klasik' ? '#5c4a36' : '#2b2d30', rd = (x, y, z, w, h, d, c, rx = 0) => { const e = new T.CapsuleGeometry(.5, .6, 5, 12); I.add(e, mat4(x, y, z, rx, 0, 0, w, h / 1.6, d), c); }, zb = BUS(type) ? -4.7 : type === 'dolmus' ? -2.2 : VN(type) ? hz - .55 : S.cab[0][0] + .1, zf = BUS(type) ? 4.75 : VN(type) ? 2.1 : S.cab[S.cab.length - 1][0];
  I.box(-bw, fl - .03, zb, bw, fl, zf, '#141517'); const seat = (x, z, w) => { rd(x, Math.max(hy - .13, fl + .1), z + .12, w, .24, .56, LT); rd(x, hy + .24, z - .17, w * .96, .74, .2, LT, -.24); rd(x, hy + .7, z - .29, w * .52, .24, .13, LT, -.2); I.cbox(x, hy + .58, z - .26, .1, .1, .03, '#777'); }; seat(.37, hz, .5); if (!BUS(type)) seat(-.37, hz, .5); if (BUS(type) || type === 'dolmus') for (let z = hz - 1.1; z > zb + .5; z -= .85) for (const x of BUS(type) ? [-.85, -.42, .42, .85] : [-.6, -.18, .55]) { I.cbox(x, hy - .1, z, .4, .1, .42, '#23509a'); I.cbox(x, hy + .28, z - .22, .4, .7, .07, '#23509a'); } if (BUS(type)) for (let z = -4; z < 3; z += 1.7) for (const x of [-.2, .2]) I.add(new T.CylinderGeometry(.018, .018, 2, 6), mat4(x, 1.6, z), '#e8c22c');
  if (type !== 'van' && type !== 'pickup' && type !== 'sport') { rd(0, hy - .1, hz - .82, 1.3, .24, .5, LT); rd(0, hy + .2, hz - 1.08, 1.3, .62, .18, LT, -.3); }
  { const dz = hz + .8, dy = hy + .24; I.box(-bw, dy - .22, dz - .06, bw, dy, zf, '#1c1e20'); rd(0, dy, dz + .02, bw * 1.9, .13, .3, '#1c1e20'); rd(.37, dy + .06, dz - .02, .4, .13, .2, '#17181a'); I.cbox(.37, dy + .055, dz - .125, .3, .075, .01, '#0a2a33'); I.cbox(0, dy - .06, dz - .08, .26, .13, .02, '#0b2430'); I.cbox(0, fl + .14, hz + .3, .22, .28, .9, '#1a1b1d'); I.add(new T.CylinderGeometry(.012, .012, .18, 8), mat4(0, fl + .36, hz + .42, .2), '#888'); I.add(new T.SphereGeometry(.028, 10, 8), mat4(0, fl + .46, hz + .44), '#111'); for (const q of [-1, 1]) I.cbox(q * (bw - .03), hy + .05, hz + .1, .05, .5, 1.6, '#222426'); if (type !== 'van') I.cbox(0, S.roof - .1, S.ws - .06, .24, .06, .025, '#0c0d0e'); }
  // teker: lastik, jant, disk
  const w = new Geo(), R = s.wr, prof = [[R * .66, -.1], [R * .72, -.115], [R * .93, -.115], [R * .985, -.09], [R, -.05], [R, .05], [R * .985, .09], [R * .93, .115], [R * .72, .115], [R * .66, .1]].map(q => new T.Vector2(q[0], q[1]));
  w.add(new T.LatheGeometry(prof, 28), mat4(0, 0, 0, 0, 0, PI / 2), '#101112'); w.add(new T.CylinderGeometry(R * .67, R * .67, .19, 24, 1, true), mat4(0, 0, 0, 0, 0, PI / 2), '#3a3e42');
  for (let k = 0; k < 44; k++) { const a = k / 44 * PI * 2; for (const q of [-1, 1]) w.add(new T.BoxGeometry(.075, .012, .02), new T.Matrix4().makeRotationX(a + q * .035).multiply(mat4(q * .062, R + .001, 0, 0, q * .5, 0)), '#17181a'); } for (const y of [-.022, .022]) w.add(new T.TorusGeometry(R, .004, 3, 36), mat4(y, 0, 0, 0, PI / 2, 0), '#040404');
  for (const q of [-1, 1]) { const x = q * .1, rim = S.chrome ? '#b8bcc0' : type === 'sport' ? '#2a2c30' : '#a4a9ad'; w.add(new T.TorusGeometry(R * .665, .014, 6, 28), mat4(x, 0, 0, 0, PI / 2, 0), rim); w.add(new T.CylinderGeometry(R * .42, R * .42, .012, 20), mat4(q * .035, 0, 0, 0, 0, PI / 2), '#6d7276'); w.add(new T.CylinderGeometry(R * .15, R * .17, .03, 14), mat4(q * .095, 0, 0, 0, 0, PI / 2), rim); w.add(new T.TorusGeometry(R * .83, .006, 5, 40), mat4(q * .113, 0, 0, 0, PI / 2, 0), '#26282a'); w.add(new T.TorusGeometry(R * .76, .004, 4, 40), mat4(q * .115, 0, 0, 0, PI / 2, 0), '#303234'); for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; w.add(new T.CylinderGeometry(.009, .009, .012, 6), new T.Matrix4().makeRotationX(a).multiply(mat4(q * .108, R * .115, 0, 0, 0, PI / 2)), '#777b7f'); } const n = type === 'sport' ? 10 : S.chrome ? 8 : VN(type) ? 6 : 5; for (let k = 0; k < n; k++) { const a = k / n * PI * 2; w.add(new T.BoxGeometry(.022, R * .56, n > 7 ? .03 : .062), new T.Matrix4().makeRotationX(a).multiply(mat4(q * .088, R * .39, 0, 0, 0, q * -.05)), rim); } }
  const far = new Geo(); far.add(new T.CylinderGeometry(R, R, .22, 16, 1, true), mat4(0, 0, 0, 0, 0, PI / 2), '#121314'); for (const q of [-1, 1]) { far.add(new T.RingGeometry(R * .66, R, 16), mat4(q * .11, 0, 0, 0, q * PI / 2, 0), '#141516'); far.add(new T.CircleGeometry(R * .66, 10), mat4(q * .1, 0, 0, 0, q * PI / 2, 0), S.chrome ? '#8a8e92' : type === 'sport' ? '#1d1f22' : '#6f7478'); }
  return geos[type] = { far: far.build(), body: g, D: D.build(), M: M.build(), I: I.build(), wheel: w.build(), roof: S.roof };
}
export function carModel(type, color, glow) {
  if (type === 'motor') return motoModel(color, glow);
  const g = shape(type), s = SPEC[type], o = new T.Group(), body = new T.Group(); o.add(body);
  mats.trim ||= trimMat(); mats.wheel ||= kar(new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .45 }), 1);
  const paint = paintMat(type, color), mk = (geo, m, sh) => { const x = new T.Mesh(geo, m); x.castShadow = sh; x.receiveShadow = true; body.add(x); return x; };
  const P = mk(g.body, paint, true); const trm = mk(g.D, mats.trim, false); const cam = mk(g.body, null, false); cam.material = paintMat(type, '#0d1413', true, paint.userData.U); cam.receiveShadow = false; cam.renderOrder = 1; cam.material.userData.U.uHead = paint.userData.U.uHead; const inn = mk(g.I, mats.inter ||= kar(new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), 1), false);
  const K = SEAT[type], sw = new T.Group(), sr = new T.Mesh(mats.swg ||= (() => { const w = new Geo(); w.add(new T.TorusGeometry(.185, .015, 8, 28), mat4(), '#111214'); w.add(new T.CylinderGeometry(.055, .06, .04, 16), mat4(0, 0, 0, PI / 2), '#1a1b1d'); for (const a of [0, PI, -PI / 2]) w.add(new T.BoxGeometry(.13, .03, .014), mat4(Math.cos(a) * .115, Math.sin(a) * .115, 0, 0, 0, a), '#1a1b1d'); return w.build(); })(), mats.inter); sw.position.set(.37, K[0] + .32, K[1] + .5); sw.rotation.x = .42; sw.add(sr); body.add(sw); const mir = mk(g.M, mats['a' + color] ||= kar(new T.MeshPhysicalMaterial({ color, roughness: .42, metalness: .35, clearcoat: 1, clearcoatRoughness: .05 }), 1), false);
  const wheels = []; for (const z of s.wz) for (const q of [-1, 1]) { const p = new T.Group(), w = new T.Mesh(g.wheel, mats.wheel); w.castShadow = true; w.receiveShadow = true; p.position.set(q * (s.w - .125), s.wr, z); p.add(w); o.add(p); wheels.push(p); }
  mats.beam ||= new T.MeshBasicMaterial({ map: glow, color: new T.Color(1, .88, .66), transparent: true, opacity: .13, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const beam = new T.Mesh(new T.PlaneGeometry(6, 13), mats.beam); beam.rotation.x = -PI / 2; beam.position.set(0, .24, s.L + 6); beam.renderOrder = 2; beam.visible = false; o.add(beam);
  const u = Object.assign(o.userData, { trim: trm, trim0: mats.trim, shape: SHAPE[type], body, wheels, sr, cam, U: paint.userData.U, paint: P, mir, beam, type });
  let lod = 0; u.near = true; u.setLod = l => { if (l === lod) return; lod = l; u.near = l < 2; for (const p of wheels) { p.children[0].geometry = l ? g.far : g.wheel; p.children[0].castShadow = !l; } sw.visible = !l; inn.visible = l < 2; };
  if (type === 'police' || type === 'ozel') {
    const oz = type === 'ozel', bz = oz ? .75 : -.35, D = new Geo(); D.cbox(0, g.roof + .05, bz, 1.16, .05, .3, '#101214'); mk(D.build(), mats.trim, true); u.bar = [0, 1].map(i => { const m = kar(new T.MeshStandardMaterial({ color: i ? '#0a2cff' : '#ff1410', emissive: i ? '#1a48ff' : '#ff1a14', emissiveIntensity: .15, roughness: .15 }), 1), x = new T.Mesh(new T.CapsuleGeometry(.065, .4, 4, 10), m); x.rotation.z = PI / 2; x.scale.z = 1.7; x.position.set(i ? .29 : -.29, g.roof + .12, bz); body.add(x); return x; });
    u.flash = [0, 1].map(i => { const x = new T.Sprite(new T.SpriteMaterial({ map: glow, color: i ? '#3a6bff' : '#ff3a3a', transparent: true, opacity: .7, blending: T.AdditiveBlending, depthWrite: false, fog: false })); x.scale.setScalar(2.4); x.position.set(i ? .4 : -.4, g.roof + .15, bz); x.visible = false; body.add(x); return x; });
    mats.pol ||= new T.MeshStandardMaterial({ roughness: .35, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, map: tex(1024, 200, (c, w, h) => { c.fillStyle = '#12306b'; c.beginPath(); c.moveTo(0, 60); c.lineTo(w, 30); c.lineTo(w, 150); c.lineTo(0, 170); c.fill(); c.fillStyle = '#fff'; c.font = '900 104px Archivo, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('POLİS', w / 2, 106); }, { repeat: false }) });
    u.decal = []; for (const q of [1, -1]) { const x = new T.Mesh(new T.PlaneGeometry(1.8, .35), mats.pol); u.decal.push(x); x.position.set(q * (s.w - (oz ? -.004 : .008)), oz ? 1.35 : .62, oz ? -.9 : -.28); x.rotation.y = q * PI / 2; body.add(x); }
  }
  return o;
}
export const recolor = (o, color) => { const u = o.userData; u.paint.material.color.set(color); u.mir.material = mats['a' + color] ||= kar(new T.MeshPhysicalMaterial({ color, roughness: .42, metalness: .35, clearcoat: 1, clearcoatRoughness: .05 }), 1); if (color === '#1a1817') { u.paint.material.clearcoat = .001; u.paint.material.roughness = .95; u.paint.material.metalness = 0; } };

/* ---------- insanlar: ayrı dosyalardan yüklenen gerçekçi karakterler ---------- */
export const OUTFIT = { deniz: 'deniz', polis: 'polis', riza: 'riza', selin: 'selin', kaan: 'kaan' };
const BOY = { deniz: 1.82, polis: 1.83, riza: 1.74, selin: 1.7, kaan: 1.84, m1: 1.83, m2: 1.79, m3: 1.72, m4: 1.76, m5: 1.75, f1: 1.71, f2: 1.69, f3: 1.65, f4: 1.64, f5: 1.6 }, WALKERS = ['m1', 'm2', 'm3', 'm4', 'm5', 'f1', 'f2', 'f3', 'f4', 'f5'];
const TINTS = { m1: ['#ffffff', '#e2b08a', '#8fb0c9', '#7f9a72', '#c96f5c', '#4a4d54'], m4: ['#ffffff', '#c9b49a', '#9fb7c4', '#c98d7d'], m5: ['#ffffff', '#c8b9a5', '#a9b3a0'], f1: ['#ffffff', '#ffc7b0', '#d8ffe0'], f4: ['#ffffff', '#8fd0e8', '#c9e29a'], f2: ['#ffffff', '#ffd2a8'] }; let last = '';
// modeli henüz inmemiş kişi yerine sıradan bir yaya gelir
export function human(k) {
  if (!k || !ready(k)) { const A = WALKERS.filter(n => n !== last && ready(n)); k = last = pick(A.length ? A : ['m1', 'f1'].filter(ready)); } const h = BOY[k] * (OUTFIT[k] ? 1 : .97 + Math.random() * .06), o = person(k, { tint: TINTS[k] ? pick(TINTS[k]) : '#ffffff', scale: 1 }); o.scale.setScalar(h / o.userData.tall); return o;
}
export function heliModel() {
  const g = new Geo(); g.loft([[-1.6, .3, 1.5, .3, .3], [-.8, 0, 2, .8, .7], [.8, -.1, 2, .9, .7], [1.9, .1, 1.1, .6, .4]], '#1d3f7a'); g.loft([[.7, .9, 1.95, .8, .6], [1.95, .6, 1, .55, .35]], '#17242b'); g.loft([[-6, 1.3, 1.6, .08, .08], [-1.4, 1, 1.7, .3, .25]], '#f2f2f2'); g.cbox(0, 2, -6, .1, 1.5, .7, '#1d3f7a'); g.cbox(0, 2.2, 0, .2, .5, .2, '#333'); for (const q of [-1, 1]) { g.cbox(q * .9, -.7, .1, .1, .1, 3.4, '#333'); g.cbox(q * .8, -.35, -.7, .08, .7, .08, '#333'); g.cbox(q * .8, -.35, .9, .08, .7, .08, '#333'); }
  const o = new T.Group(), b = new T.Mesh(g.build(), kar(new T.MeshStandardMaterial({ vertexColors: true, roughness: .4 }), 1)); b.castShadow = true; o.add(b); const r = new T.Mesh(new T.BoxGeometry(9.5, .04, .3), kar(new T.MeshStandardMaterial({ color: '#222' }), 1)); r.position.y = 2.5; const r2 = r.clone(); r2.rotation.y = PI / 2; const ro = new T.Group(); ro.add(r, r2); o.add(ro); o.userData.ro = ro; return o;
}
