// Oyun simülasyonu: araç fiziği, trafik, yayalar, polis, oyuncu
import { T, clamp, lerp, damp, angDiff, hyp, PI, pick, smooth } from './util.js';
import { KAR } from './kis.js';
import { SEA, altta, world, hit, blocked, ground, land, surface, knock, lightState } from './world.js';
import { at, proj, edgesNear, pedNear, edgeAt, onDeck, inMap, endOf, startOf, legal, turnOf, pickRandom, pickToward, lanes, cls, slope, MAP } from './harita.js';
export { pickRandom, pickToward };
import { GUNS, ORDER, initGuns, stepGuns, shoot, drop, ray, tracer as trace } from './guns.js';
import { smash, wreck, fix, kir, hinge, stepLoose, gone, setHooks } from './hasar.js';
import { stepPat, bombaAt } from './patlama.js';
import { tutamak, kaskTak, kaskCikar, PEG } from './moto.js';
import { ready } from './insan.js';
import { SEAT, zemin, ustY, boyut, SPEC, PAINT, OUTFIT, carModel, recolor, human, pose, heliModel } from './models.js';

export const G = {
  cars: [], peds: [], cops: [], money: 0, heat: 0, stars: 0, seen: false, lost: 0, last: { x: 0, z: 0 }, night: 0, time: 0, dt: 0, shake: 0, traffic: 18, crowd: 26, ev: {}, noSpawn: false,
  on(k, f) { (this.ev[k] ||= []).push(f); }, emit(k, ...a) { for (const f of this.ev[k] || []) f(...a); }, sfx() { },
};
const HEAT = [20, 75, 160, 270, 420], level = () => { if (G.maxStars) G.heat = Math.min(G.heat, HEAT[G.maxStars] - 1); return HEAT.filter(v => G.heat >= v).length; };
const rnd = (a, b) => a + Math.random() * (b - a);

/* ================= parçacıklar ve fren izi ================= */
const PN = 360, parts = Array.from({ length: PN }, () => ({ l: 0 })); let pi = 0, pg, skid, si = 0; const SN = 500;
export function puff(x, y, z, o = {}) { const p = parts[pi = (pi + 1) % PN]; Object.assign(p, { x, y, z, vx: rnd(-1, 1) * (o.s ?? .6), vy: (o.up ?? 1) * rnd(.6, 1.3), vz: rnd(-1, 1) * (o.s ?? .6), l: o.l ?? 1, L: o.l ?? 1, r: o.r ?? 1, gr: o.gr ?? 1.6, c: o.c || [.6, .6, .6], a: o.a ?? .5, g: o.g || 0 }); }
export const sparks = (x, y, z, n = 8) => { for (let i = 0; i < n; i++) puff(x, y, z, { s: 5, up: 3, l: .45, r: .16, gr: 0, c: [1, .75, .3], a: 1, g: 14 }); };
function boom(x, y, z) { for (let i = 0; i < 26; i++) puff(x + rnd(-1, 1), y + rnd(0, 1.5), z + rnd(-1, 1), { s: 5, up: 4, l: rnd(.5, 1), r: 2.4, gr: 3, c: [1, rnd(.35, .7), .12], a: .95 }); for (let i = 0; i < 18; i++) puff(x, y + 1, z, { s: 3, up: 4, l: rnd(1.6, 3), r: 2.5, gr: 2.4, c: [.12, .11, .11], a: .7 }); sparks(x, y + 1, z, 24); }
function initFx(scene) {
  pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(new Float32Array(PN * 3), 3)); pg.setAttribute('rgba', new T.BufferAttribute(new Float32Array(PN * 4), 4)); pg.setAttribute('sz', new T.BufferAttribute(new Float32Array(PN), 1));
  const m = new T.Points(pg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: world.glow }, k: { value: 600 } }, vertexShader: 'attribute vec4 rgba;attribute float sz;varying vec4 c;uniform float k;void main(){c=rgba;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(sz*k/max(-p.z,.1),400.);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec4 c;uniform sampler2D map;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(c.rgb,c.a*a);\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); G.points = m;
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(SN * 12), 3)); const ix = []; for (let i = 0; i < SN; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); g.setIndex(ix); skid = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#141416', transparent: true, opacity: .42, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); skid.frustumCulled = false; scene.add(skid);
}
function fxStep(dt) {
  const P = pg.attributes.position.array, C = pg.attributes.rgba.array, S = pg.attributes.sz.array;
  for (let i = 0; i < PN; i++) { const p = parts[i]; if (p.l <= 0) { S[i] = 0; C[i * 4 + 3] = 0; continue; } p.l -= dt; p.vy -= p.g * dt; const d = Math.exp(-1.4 * dt); p.vx *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.gr * dt; P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; C[i * 4] = p.c[0]; C[i * 4 + 1] = p.c[1]; C[i * 4 + 2] = p.c[2]; C[i * 4 + 3] = p.a * clamp(p.l / p.L * 1.5); S[i] = p.r; }
  for (const k in pg.attributes) pg.attributes[k].needsUpdate = true;
}
function skidQuad(x0, z0, x1, z1, y) { const a = skid.geometry.attributes.position, l = hyp(x1 - x0, z1 - z0); if (l < .02 || l > 3) return; const nx = -(z1 - z0) / l * .11, nz = (x1 - x0) / l * .11, k = si * 4; y += .03; a.setXYZ(k, x0 + nx, y, z0 + nz); a.setXYZ(k + 1, x0 - nx, y, z0 - nz); a.setXYZ(k + 2, x1 - nx, y, z1 - nz); a.setXYZ(k + 3, x1 + nx, y, z1 + nz); a.needsUpdate = true; si = (si + 1) % SN; }

/* ================= araç ================= */
export class Car {
  constructor(type, x, z, h, color, y) {
    this.type = type; this.s = SPEC[type]; this.x = x; this.z = z; this.h = h; this.y = ground(x, z, y); this.vx = this.vz = this.vy = this.av = 0; this.thr = this.steer = this.st = 0; this.hb = false; this.hp = 100; this.driver = null; this.wrot = 0; this.pitch = this.roll = 0; this.air = false; this.stuck = 0; this.rev = 0; this.burn = 0; this.dead = false; this.sink = 0; this.vf = 0; this.t = 0;
    this.color = color || (type === 'taxi' ? '#ffc21a' : type === 'dolmus' ? '#dfe5ea' : type === 'otobus' ? pick(['#c0161d', '#c0161d', '#1d5fa8']) : type === 'police' ? '#f3f5f7' : type === 'ozel' ? '#1b222c' : pick(PAINT)); this.o = carModel(type, this.color, world.glow); this.o.rotation.order = 'YXZ'; G.scene.add(this.o); G.cars.push(this); this.sync(0);
  }
  get speed() { return hyp(this.vx, this.vz); }
  damage(d, by) { if (this.dead || this.god) return; if (this === G.player?.car) d *= .22 * (this.tough || 1); this.hp -= d * (this.s.zirh || 1); if (this.hp <= 0 && !this.burn) { this.hp = 0; this.burn = 3.5; this.by = by; G.emit('burn', this); } }
  explode() {
    this.dead = true; this.burn = 0; this.ekip = 0; this.olu = null; wreck(this); recolor(this.o, '#1a1817'); this.vy = 6; this.av = rnd(-2, 2); this.air = true; this.y += .1;
    if (this.o.userData.bar) for (const f of this.o.userData.flash) f.visible = false;
    const P = G.player; if (P.car === this) P.hurt(200); patla(this.x, this.y + .6, this.z, { src: this });
    if (this.driver === 'cop' && this.byPlayer) crime(60, true); this.driver = null; G.emit('explode', this);
  }
  step(dt) {
    this.t += dt; const sp = this.s; let s = Math.sin(this.h), c = Math.cos(this.h), vf = this.vx * s + this.vz * c, vr = -this.vx * c + this.vz * s; const v0 = vf, on = !this.dead && !this.burn && !this.sink && this.driver;
    const moving = Math.abs(vf) + Math.abs(vr) + Math.abs(this.av) > .05 || this.air; if (!on && !moving && !this.burn && !this.sink) { this.vf = 0; this.sync(dt); return; }
    if (this.yat) { const v = hyp(vf, vr), k = v > 7 * dt && v > .3 ? 1 - 7 * dt / v : 0; if (!this.air) { vf *= k; vr *= k; this.av *= Math.exp(-2 * dt); if (v > 3 && Math.random() < dt * 30) sparks(this.x, this.y + .1, this.z, 1); } }
    const surf = surface(this.x, this.z, this.y), soft = surf === 'kum' ? .62 : 1, buz = KAR.x && !altta(this.x, this.z, this.y) ? 1 : 0; // buz: karlı yol; lastik az tutar, fren uzar, tünel kuru
    if (!this.air && !this.yat) {
      let thr = on ? this.thr : 0; const hb = this.hb || !this.driver;
      if (thr > 0) vf += (vf < -.5 ? buz ? 10 : 20 : sp.acc * (buz ? .75 : 1) * Math.max(0, 1 - Math.pow(Math.max(0, vf) / (sp.vmax * (soft < 1 ? .55 : 1)), 1.6))) * thr * dt; else if (thr < 0) vf += (vf > .6 ? buz ? -10.5 : -21 : -sp.acc * .6 * Math.max(0, 1 + vf / 11)) * -thr * dt;
      vf *= Math.exp(-(.06 + (soft < 1 ? .35 : 0) + (thr ? 0 : .28)) * dt); if (hb) vf = vf > 0 ? Math.max(0, vf - (buz ? 5 : 8) * dt) : Math.min(0, vf + (buz ? 5 : 8) * dt); if (!on && Math.abs(vf) < .25) vf = 0;
      vr *= Math.exp(-(hb && this.driver ? buz ? .9 : 1.5 : buz ? sp.grip * .42 : sp.grip) * soft * dt); const k = clamp(Math.abs(vf) / sp.vmax * 1.25); this.st = damp(this.st, on ? this.steer : 0, 9, dt); let sa = this.st * lerp(.62, .085, Math.sqrt(k)) * (hb ? 1.7 : 1); if (sp.iki) sa = clamp(sa, -1, 1) * Math.min(1, Math.atan((buz ? 13 : hb ? 28 : 20) * sp.wb / (vf * vf + 1)) / (Math.abs(sa) + .001)); this.sa = sa;
      this.h -= vf / sp.wb * Math.tan(sa) * dt; this.h += this.av * dt; this.av *= Math.exp(-4 * dt);
    } else this.h += this.av * dt;
    this.vx = s * vf - c * vr; this.vz = c * vf + s * vr; this.vf = vf; this.vr = vr;
    const ox = this.x, oz = this.z; this.x += this.vx * dt; this.z += this.vz * dt;
    // dikey
    const g = ground(this.x, this.z, this.y), py = this.y, water = g < -1.7;
    if (g - this.y > .75 && !water) { // yüksek basamak duvar sayılır: boş yöne bakıp yanından kayar, yalnız karşıdan gelen hız çarpar
      let nx = 0, nz = 0; for (let i = 0; i < 8; i++) { const a = i * PI / 4, e = Math.sin(a), f = Math.cos(a); if (ground(ox + e * .9, oz + f * .9, py) - py < .75) { nx += e; nz += f; } } const l = hyp(nx, nz); if (l < .1) { nx = -s * Math.sign(vf || 1); nz = -c * Math.sign(vf || 1); } else { nx /= l; nz /= l; }
      const v = this.vx * nx + this.vz * nz; this.x = ox; this.z = oz; if (v < 0) { this.vx -= nx * v * 1.25; this.vz -= nz * v * 1.25; if (v < -4) this.crash(-v); } const x = ox + this.vx * dt + nx * .02, z = oz + this.vz * dt + nz * .02; if (ground(x, z, py) - py < .75) { this.x = x; this.z = z; this.y = ground(x, z, py); } }
    else if (this.sink || (water && this.y < SEA + .4)) { if (!this.sink) { this.sink = .01; for (let i = 0; i < 20; i++) puff(this.x + rnd(-1, 1), SEA + .2, this.z + rnd(-1, 1), { s: 3, up: 4, l: .8, r: .8, c: [.85, .95, 1], a: .7, g: 9 }); G.sfx('splash', this); } this.sink += dt; this.vx *= Math.exp(-2 * dt); this.vz *= Math.exp(-2 * dt); this.y = Math.max(-5.5, this.y - dt * (this.sink < 1.2 ? .5 : 1.3)); this.hp = Math.min(this.hp, 1); this.air = false; }
    else if (this.y > g + .12 || (this.air && this.vy > 0)) { this.air = true; this.vy -= 17 * dt; this.y += this.vy * dt; if (this.y <= g && !water) { const f = -this.vy; this.y = g; this.air = false; this.vy = 0; if (f > 5) { this.damage((f - 5) * 2.2); G.sfx('land', this); if (this === G.player.car) G.shake = Math.max(G.shake, .25); } } }
    else { this.vy = clamp((g - py) / Math.max(dt, .001), -8, 9); if (g > py + .12 && Math.abs(vf) < 25 && g - py < .2) this.vy = 0; this.y = g; this.air = false; }
    // engeller
    s = Math.sin(this.h); c = Math.cos(this.h); const e = sp.L - sp.w;
    for (const f of e > 2 ? [e, e / 2, 0, -e / 2, -e] : [e, 0, -e]) { const px = this.x + s * f, pz = this.z + c * f, k = hit(px, pz, sp.w, this.y); if (!k) continue; const v = this.vx * k.nx + this.vz * k.nz; if (k.o.prop && this.speed > 4) { knock(k.o, this.vx, this.vz); this.vx *= sp.iki ? .7 : .86; this.vz *= sp.iki ? .7 : .86; sparks(px, this.y + .5, pz, 5); this.damage(2); G.sfx('hit', this, .5); continue; } this.x += k.nx * k.d; this.z += k.nz * k.d; if (v < 0) { this.vx -= k.nx * v * 1.25; this.vz -= k.nz * v * 1.25; const tx = s * f, tz = c * f; this.av += clamp((tz * -k.nx * v - tx * -k.nz * v) * .16, -3, 3); this.vx *= .985; this.vz *= .985; if (v < -3) this.crash(-v, px - k.nx * sp.w, pz - k.nz * sp.w); } }
    // iz
    const slip = Math.abs(vr), sk = !this.air && surf !== 'kum' && (slip > 3.2 || (this.hb && Math.abs(vf) > 5)); this.slip = sk ? Math.min(1, slip / 9 + .25) * (buz ? .3 : 1) : 0;
    if (sk) { const ar = sp.iki ? .68 : 1.3; for (const q of sp.iki ? [0] : [-1, 1]) { const rx = this.x - s * ar - c * q * .75, rz = this.z - c * ar + s * q * .75, L = q < 0 ? 'k0' : 'k1'; if (this[L]) skidQuad(this[L][0], this[L][1], rx, rz, this.y); this[L] = [rx, rz]; if (Math.random() < dt * 22) puff(rx, this.y + .2, rz, buz ? { l: .7, r: .5, a: .4, c: [.93, .95, .98] } : { l: .8, r: .7, a: .28, c: [.75, .75, .78] }); } } else this.k0 = this.k1 = null;
    if (surf === 'kum' && Math.abs(vf) > 7 && Math.random() < dt * 25) puff(this.x - s * 1.6, this.y + .2, this.z - c * 1.6, { l: .9, r: .9, a: .35, c: buz ? [.93, .95, .98] : [.85, .72, .5] });
    const acc = (vf - v0) / Math.max(dt, .004); this.pitch = damp(this.pitch, sp.iki ? this.yat ? 0 : clamp(-acc * .008, -.16, .09) : clamp(-acc * .0045, -.06, .06), 7, dt); this.roll = damp(this.roll, clamp(-(this.sa || 0) * vf * .02, -.075, .075), 7, dt); this.wrot += vf / sp.wr * dt; this.sync(dt);
  }
  crash(v, px = this.x + Math.sin(this.h) * this.s.L, pz = this.z + Math.cos(this.h) * this.s.L) { smash(this, v, px, pz); this.damage(Math.max(0, v - 4) * 1.5); if (v > 4) { sparks(px, this.y + .6, pz, Math.min(16, v | 0)); G.sfx('hit', this, clamp(v / 18)); } if (this === G.player.car) { G.shake = Math.max(G.shake, clamp(v / 30, 0, .7)); if (v > 16 && !this.s.iki) G.player.hurt((v - 16) * 1.2); } if (v > 7.5) this.dus(v); }
  // motosiklet devrilir, sürücü gidiş yönüne savrulur; k: çarpma hızı
  dus(k) {
    if (!this.s.iki || this.yat || this.god || this.dead) return; const P = G.player, me = P.car === this, v = Math.max(this.vf, 0) * .55 + 1.5, vx = Math.sin(this.h) * v, vz = Math.cos(this.h) * v, bin = this.driver; this.yat = this.sa ? Math.sign(this.sa) : pick([-1, 1]); this.av = clamp(this.av + rnd(-2, 2), -3, 3);
    if (me) { if (P.dead) return; P.leave(true); P.safe = G.time + 2; P.knock(vx, vz, 0); P.down = 1.7; P.hurt((k - 5) * 1.7); G.sfx('thud', P); }
    else if (bin) { const ad = this.sat?.userData.name; this.unseat(); this.driver = null; this.nav = null; const p = spawnPed(this.x + Math.cos(this.h) * .8, this.z - Math.sin(this.h) * .8, ad, 0, this.y); p.knock(vx, vz, k * 2.2); G.sfx('thud', p); }
  }
  // iki tekerde duruş: virajda içe yatar, sürücüsüzken ayaklığa yaslanır, devrilince yan yatar
  denge(dt) {
    const o = this.o, u = o.userData, q = .7, s = Math.sin(this.h), c = Math.cos(this.h); let tp = clamp(-this.vy * .035, -.35, .35); if (!this.air) { const a = ground(this.x + s * q, this.z + c * q, this.y), b = ground(this.x - s * q, this.z - c * q, this.y); tp = Math.abs(a - b) < 1 ? -Math.atan2(a - b, q * 2) : 0; }
    const bos = !this.driver && !this.yat, sa = this.sa || 0, yas = this.yat ? this.yat * 1.27 : bos || this.dead ? -.17 : this.air ? 0 : clamp(Math.atan(this.vf * this.vf * Math.tan(sa) / this.s.wb / 20), -.85, .85) - .05 * clamp(1 - Math.abs(this.vf) / 2);
    this.lean = damp(this.lean ?? yas, yas, this.yat ? 7 : 8, dt); this.tilt = damp(this.tilt || 0, this.sink ? .35 : tp, 9, dt); this.gid = damp(this.gid || 0, this.yat ? this.yat * -.5 : bos ? .45 : -sa * lerp(.9, .5, clamp(Math.abs(this.vf) / 12)), 12, dt);
    o.position.set(this.x, this.y, this.z); o.rotation.set(this.tilt, this.h, 0); u.body.position.y = Math.abs(Math.sin(this.pitch)) * .7 + (this.yat ? .09 : 0); u.body.rotation.set(this.pitch, 0, this.lean); u.catal.rotation.y = this.gid; for (const w of u.wheels) w.children[0].rotation.x = this.wrot; u.ayak.visible = bos;
  }
  sync(dt) {
    const o = this.o, u = o.userData; if (this.s.iki) this.denge(dt); else { const s = Math.sin(this.h), c = Math.cos(this.h); let tp = 0; if (!this.air) { const a = ground(this.x + s * 1.3, this.z + c * 1.3, this.y), b = ground(this.x - s * 1.3, this.z - c * 1.3, this.y); if (Math.abs(a - b) < 1.6) tp = -Math.atan2(a - b, 2.6); const e = onDeck(this.x, this.z, this.y) ? [0, 1, 0] : slope(this.x, this.z); this.lean = damp(this.lean || 0, Math.asin(clamp((-e[0] * c + e[2] * s), -.3, .3)), 6, dt); } else if (this.air) tp = clamp(-this.vy * .035, -.35, .35);
    this.tilt = damp(this.tilt || 0, this.sink ? .35 : tp, 9, dt); o.position.set(this.x, this.y, this.z); o.rotation.set(this.tilt, this.h, this.lean || 0); u.body.rotation.set(this.pitch, 0, this.roll); u.wheels.forEach((w, i) => { w.rotation.set(0, i < 2 ? -(this.sa || 0) : 0, 0); w.children[0].rotation.x = this.wrot; }); }
    const lit = this.driver && !this.dead && !this.sink, nt = G.night > .35; u.U.uHead.value = lit && nt ? 1 : 0; u.U.uTail.value = this.dead ? 0 : lit && (this.thr < 0 || this.hb) ? 5 : lit && nt ? 1.1 : .04; u.beam.visible = !!(lit && nt);
    if (u.bar) { const on = this.driver === 'cop' && !this.dead, p = Math.floor(G.time * 7) % 2; u.flash.forEach((f, i) => { f.visible = on && p === i; u.bar[i].material.emissiveIntensity = f.visible ? 9 : .15; }); }
  }
  // direksiyondaki kişi: yalnız yakındayken çizilir
  sit(dt) {
    const u = this.o.userData, P = G.player, me = P?.car === this, C = G.cam.position, d = hyp(this.x - C.x, this.z - C.z), want = (this.o.visible = me || d > (this.s.L > 4 ? 0 : 2.3) || C.y > this.y + 2.6, u.setLod(me || d < 22 ? 0 : d < 60 ? 1 : 2), !this.dead) && (me || (this.driver || this.olu) && this.driver !== 'player' && d < (this.s.iki ? 125 : 62)); if (this.sat && (!want || (me ? this.sat !== P.o : this.sat === P.o))) this.unseat(); if (!want) return;
    if (!this.sat) { const o = this.sat = me ? P.o : human(this.olu || (this.driver === 'cop' || polisMi(this) ? 'polis' : undefined)), q = o.userData, k = o.scale.x, S = SEAT[this.type]; q.gun = null; q.punch = null; o.visible = true; if (this.s.iki) { u.body.add(o); o.rotation.set(0, 0, 0); o.position.set(0, S[0] - q.rig.hip * k, S[1]); q.gnd = null; q.gz = 0; q.moto = { gl: new T.Vector3(), gr: new T.Vector3(), p: [PEG[0] / k, (PEG[1] - S[0]) / k, (PEG[2] - S[1]) / k], y: -S[0] / k, dur: 0, e: 0, a: 0 }; kaskTak(o, me ? '#15171a' : null); this.tut(0); pose(o, 1, 0, 'motor'); } else { q.wheel = [.32 / k, .5 / k, .185 / k]; q.kat = (S[0] - zemin(this.type)) / k; u.body.add(o); o.rotation.set(0, 0, 0); o.position.set(.37, S[0] - q.rig.hip * k, S[1]); o.userData.gnd = null; pose(o, 1, 0, 'drive'); } }
    const q = this.sat.userData; q.setLod(d < 9 ? 0 : d < 24 ? 1 : 2); if (this.olu) { if (!q.yig) { q.yig = 1; for (const [i, a] of [[1, .32], [13, .3], [14, .35], [2, .25]]) q.bones[i].rotateX(a); } return; } if (this.s.iki) { if (d > 45 && !me) return; this.tut(dt); q.shake = clamp(this.speed / 40); if (me) q.gz = clamp(angDiff(G.yaw - this.h), -1, 1) * .4; return pose(this.sat, dt, 0, 'motor'); } q.steer = damp(q.steer || 0, clamp(-(this.sa || 0) * -2.6, -1.5, 1.5), 12, dt); u.sr.rotation.z = q.steer; if (d > 34 && !me) return; q.gas = this.thr; q.shake = clamp(this.speed / 40); if (me) { q.gz = clamp(angDiff(G.yaw - this.h), -1, 1) * .45; } pose(this.sat, dt, this.vf * .0, 'drive');
  }
  tut(dt) { const o = this.sat, k = o.scale.x, S = SEAT.motor, m = o.userData.moto; for (const [s, v] of [[1, m.gl], [-1, m.gr]]) { tutamak(s, this.gid || 0, v); v.y -= S[0]; v.z -= S[1]; v.divideScalar(k); } const v = Math.abs(this.vf); m.dur = damp(m.dur, v < 1.6 && !this.air ? 1 : 0, 9, dt); m.e = damp(m.e, clamp((v - 10) / 30), 3, dt); m.a = this.gid || 0; }
  unseat() { const o = this.sat; if (!o) return; this.sat = null; o.removeFromParent(); kaskCikar(o); if (o === G.player.o) { o.userData.gz = undefined; o.userData.gun = null; G.scene.add(o); o.userData.lh = null; } else o.userData.dispose(); }
  // yapay zekâ sürüşü
  driveTo(tx, tz, v, dt) {
    if (this.rev > 0) { this.rev -= dt; this.thr = -.8; this.steer = -this.rs; this.hb = false; return; }
    const d = angDiff(Math.atan2(tx - this.x, tz - this.z) - this.h); this.steer = clamp(-d * 2.1, -1, 1); const e = v - this.vf; this.thr = clamp(e * .55, -1, 1); if (v < .3 && this.vf < 1) { this.thr = 0; this.hb = true; } else this.hb = false;
    if (v > 2 && Math.abs(this.vf) < .8) { this.stuck += dt; if (this.stuck > 1.6) { this.stuck = 0; this.rev = 1.1; this.rs = this.steer || pick([-1, 1]); } } else this.stuck = Math.max(0, this.stuck - dt * 2);
  }
  remove() { this.unseat(); gone(this); G.scene.remove(this.o); this.gone = true; const i = G.cars.indexOf(this); if (i >= 0) G.cars.splice(i, 1); const u = this.o.userData; u.paint.material.dispose(); u.cam.material.dispose(); u.beam.geometry.dispose(); if (this.spot) this.spot.car = null; }
}
function carPairs() {
  const A = G.cars; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const a = A[i], b = A[j], dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > (a.s.L + b.s.L + .9) ** 2 || Math.abs(a.y - b.y) > 1.5) continue; let best = null; const sa = Math.sin(a.h), ca = Math.cos(a.h), sb = Math.sin(b.h), cb = Math.cos(b.h), ea = a.s.L - a.s.w, eb = b.s.L - b.s.w, R = a.s.w + b.s.w;
    for (const f of ea > 2 ? [ea, ea / 2, 0, -ea / 2, -ea] : [ea, 0, -ea]) for (const g of eb > 2 ? [eb, eb / 2, 0, -eb / 2, -eb] : [eb, 0, -eb]) { const x = b.x + sb * g - a.x - sa * f, z = b.z + cb * g - a.z - ca * f, l = hyp(x, z); if (l < R && (!best || R - l > best.d)) best = { d: R - l, nx: x / (l || 1), nz: z / (l || 1), f, g }; }
    if (!best) continue; const { nx, nz, d, f, g } = best, ma = a.s.mass, mb = b.s.mass, M = ma + mb; a.x -= nx * d * mb / M; a.z -= nz * d * mb / M; b.x += nx * d * ma / M; b.z += nz * d * ma / M; const v = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (v >= 0) continue;
    const pa = a.vx * nx + a.vz * nz, pb = -(b.vx * nx + b.vz * nz), J = -v * 1.25 * ma * mb / M; a.vx -= J * nx / ma; a.vz -= J * nz / ma; b.vx += J * nx / mb; b.vz += J * nz / mb; a.av += clamp((ca * f * -nx - sa * f * -nz) * J * .22, -2.5, 2.5); b.av += clamp((cb * g * nx - sb * g * nz) * J * .22, -2.5, 2.5);
    const im = -v; if (im > 2.5) { const px = a.x + sa * f + nx * a.s.w, pz = a.z + ca * f + nz * a.s.w, P = G.player.car; smash(a, im * (mb > ma * 2 ? 1.25 : 1), px, pz); smash(b, im * (ma > mb * 2 ? 1.25 : 1), px, pz); sparks(px, a.y + .7, pz, Math.min(12, im | 0)); G.sfx('hit', a, clamp(im / 16)); const k = Math.max(0, im - 3) * 1.9; a.damage(k * (b === P ? 1.4 : 1)); b.damage(k * (a === P ? 1.4 : 1)); if (a === P || b === P) { const o = a === P ? b : a; o.byPlayer = true; o.hitP = G.time; G.shake = Math.max(G.shake, clamp(im / 28, 0, .6)); const mine = Math.abs(P.speed) > 5 && (a === P ? pa > pb : pb > pa); if (o.driver === 'cop' || (o.type === 'police' && o.driver)) { if (mine && im > 5) crime(14, true); } else if (o.driver === 'npc' && im > 8 && mine) crime(6); if (im > 15 && !P.s.iki) G.player.hurt((im - 15) * 1.1); if (o.driver === 'npc') { o.panic = im > 7 ? 9 : 0; o.wait = 2; } } if (im > 6.5) { a.dus(im); b.dus(im); } }
  }
}

// görev arabaları: kurallara uyan sürüş ve oyuncunun peşine takılan sürüş
export function uslu(c, dt, v, yon) { const ig = sikis(c, dt); navDrive(c, { speed: v, cap: 1, corner: 5.5, lights: !ig, avoid: ig ? null : ahead, pick: yon }, dt); }
export function kovala(c, dt, v) {
  const P = G.player, q = P.car, dx = P.x - c.x, dz = P.z - c.z, d = hyp(dx, dz), pv = q ? q.speed : P.v; if (d > 55 || blocked(c.x, c.z, P.x, P.z)) return navDrive(c, { speed: v, cap: 1, corner: 8, pick: pickToward(P.x, P.z) }, dt);
  c.nav = null; const lead = clamp(d / 30, 0, .8), sd = c.side ||= rnd(-1.4, 1.4); let s = Math.max(pv + clamp(d - 5, 0, 14) * .8, 8); if (!q) s = d < 9 ? 0 : Math.min(12, d * .5); if (Math.abs(angDiff(Math.atan2(dx, dz) - c.h)) > .9) s = Math.min(s, 9); c.driveTo(P.x + (q ? q.vx : 0) * lead + sd, P.z + (q ? q.vz : 0) * lead + sd * .5, Math.min(s, v), dt);
}

/* ================= yol ağı ================= */
export function navDrive(c, o, dt, depth = 0) {
  const kis = KAR.x, corner = o.corner * (kis ? .8 : 1);
  let n = c.nav ||= edgeAt(c.x, c.z, c.h); n.nx ||= o.pick(n); const L = n.e.L, p = proj(n.e, c.x, c.z), t = n.d > 0 ? p.t : L - p.t, m = endOf(n), S = startOf(n), rem = L - t, tr = n.d > 0 ? n.e.tb : n.e.ta, turn = turnOf(n, n.nx), at_ = Math.abs(turn), uturn = at_ > 2.6;
  if (rem < Math.min(L * .5, uturn ? 1.5 : at_ > .5 ? Math.max(1.5, tr * (turn > 0 ? .75 : .35)) : 2) && depth < 3) { c.nav = { e: n.nx.e, d: n.nx.d }; o.onNode?.(m); return navDrive(c, o, dt, depth + 1); }
  if (p.q > 24) { c.nav = null; if (depth < 3) return navDrive(c, o, dt, 3); }
  // şerit: tek yönde birkaç şerit, iki yönde sağ taraf
  const ln = q => { const l = lanes(q.e, q.d); if (q.e.o && q.d < 0) return 0; if (l.length < 2) return o.lane != null && !q.e.o ? Math.min(l[0], o.lane) : l[0]; c.lk ??= Math.random(); return l[Math.min(l.length - 1, c.lk * l.length | 0)]; };
  let v = Math.min(o.speed * (kis ? .88 : 1), o.cap ? 99 : n.e.v * 1.15), lane = ln(n); if (at_ > .35) v = Math.min(v, Math.sqrt(corner * corner * (at_ > 1 ? 1 : 1.9) + 2 * (kis ? 4 : 6) * Math.max(0, rem - Math.max(6, tr))));
  if (o.lights && m.lit && S.c !== m.c) { const X = MAP.ax[m.c], q = at(n.e, n.d, L - 1), st = lightState(m.c % 2, X && Math.abs(q.dx * X[0] + q.dz * X[1]) < .7 ? 1 : 0), d = rem - tr - 6.4; if (st !== 2 && d > -1.5 && (st === 0 || d > 7)) v = Math.min(v, Math.sqrt(Math.max(0, 2 * (kis ? 3.4 : 5) * (d - .6)))); }
  if (o.avoid) v = Math.min(v, o.avoid(c));
  // ilerideki nokta: kenar bitiyorsa sonraki kenara taşar
  const la = 5 + Math.abs(c.vf) * .42; let q, off = lane, u = t + la; if (u > L) { u = Math.min(u - L, n.nx.e.L); q = at(n.nx.e, n.nx.d, Math.max(u, uturn ? 4 : 0)); off = ln(n.nx); } else q = at(n.e, n.d, u);
  const tx = q.x - q.dz * off, tz = q.z + q.dx * off, a = Math.abs(angDiff(Math.atan2(tx - c.x, tz - c.z) - c.h)); if (a > .5) v = Math.min(v, Math.max(3.5, corner * (a > 1 ? .6 : 1))); c.driveTo(tx, tz, v, dt);
}
function ahead(c) { // önündeki engele göre güvenli hız
  const s = Math.sin(c.h), k = Math.cos(c.h), reach = 5 + Math.abs(c.vf) * (KAR.x ? 1.7 : 1.1), fren = KAR.x ? 3.4 : 5.5; let v = 99; const P = G.player;
  const xl = c.s.L - 2.25, test = (x, z, w, vel, soft, ex = 0, y = c.y) => { if (Math.abs(y - c.y) > 3) return; const dx = x - c.x, dz = z - c.z, f0 = dx * s + dz * k, f = f0 > 0 ? Math.max(.1, f0 - xl - ex) : f0, l = Math.abs(-dx * k + dz * s); if (f > 0 && f < reach + 4 && l < w) { v = Math.min(v, Math.sqrt(2 * fren * Math.max(0, f - 5.6)) + vel); if (f < 9 && soft) c.blockP = true; } };
  c.blockP = false; for (const o of G.cars) if (o !== c && !(o.driver && Math.cos(o.h - c.h) < -.6 && Math.abs((o.x - c.x) * -k + (o.z - c.z) * s) > 1.3) && Math.abs(o.x - c.x) + Math.abs(o.z - c.z) < 40) { const same = Math.cos(o.h - c.h), par = !o.driver && Math.abs(o.vf) < .2; test(o.x, o.z, par ? 1.5 : 1.9, Math.max(0, o.vf * same) * .85, o === P.car, (o.s.L - 2.25) * Math.abs(same), o.y); }
  for (const o of G.peds) if (!o.down) test(o.x, o.z, 1.7, 0, false, 0, o.y); if (!P.car && P.uz !== c) test(P.x, P.z, 1.9, 0, true, 0, P.y); return v;
}
// uzun süre önü kapalı kalan araba birkaç saniye engeli yok sayıp sıyrılır; oyuncunun üstüne sürmez
function sikis(c, dt) { c.idle = Math.abs(c.vf) < .5 ? (c.idle || 0) + dt : 0; if (c.idle > 15 && !c.blockP) { c.gec = 4; c.idle = 0; } c.gec = Math.max(0, (c.gec || 0) - dt); return c.gec > 0; }
function trafficAI(c, dt) {
  if (c.panic > 0) c.panic -= dt; if (c.wait > 0 && !(c.panic > 0)) { c.wait -= dt; c.thr = 0; c.hb = true; return; } const p = c.panic > 0; c.nerve = c.nerve || rnd(9, 13.5);
  const ig = sikis(c, dt);
  navDrive(c, { speed: p ? 21 : c.nerve, corner: p ? 9 : 5.5, lights: !p && !ig, avoid: p || ig ? null : ahead, pick: pickRandom }, dt); if (c.blockP && c.idle > 1.5 && Math.random() < dt * .7) G.sfx('horn', c);
}

/* ================= insanlar ================= */
const UPZ = .36, KISI = .56; // KISI: iki kişinin arasındaki en az uzaklık
class Actor {
  constructor(outfit, x, z, y) { this.o = human(outfit); this.o.rotation.order = 'YXZ'; this.x = x; this.z = z; this.y = ground(x, z, y); this.h = rnd(-PI, PI); this.v = 0; this.hp = 100; this.down = 0; this.kx = this.kz = 0; this.vy = 0; this.rx = 0; G.scene.add(this.o); }
  knock(vx, vz, dmg) { this.hp -= dmg; if (this.low) this.sink(); this.jt = this.o.userData.sars = 0; this.up = 0; this.down = Math.max(this.down, 6 + Math.random() * 3); this.soft = false; this.stag = 0; this.o.userData.stag = 0; this.kx = clamp(vx, -16, 16); this.kz = clamp(vz, -16, 16); this.vy = 2.5 + hyp(vx, vz) * .18; this.h = Math.atan2(-vx, -vz); }
  // yumruk: önce sarsılıp geriye sendeler, sonra olduğu yere yığılır
  stagger(s, c, dmg, side = 0) { this.jt = this.o.userData.sars = 0; this.o.userData.hs = side; this.hp = Math.max(this.hp - dmg, 0); this.cower = 0; this.stag = .62; this.sx = s; this.sz = c; this.o.userData.fl = 1.5; this.o.userData.stag = 1; }
  topple() { this.stag = 0; this.stun = 0; this.o.userData.stag = 0; this.kx = this.sx * .7; this.kz = this.sz * .7; this.vy = 0; this.soft = true; this.h = Math.atan2(-this.sx, -this.sz); this.down = this.hp > 0 ? 6 + Math.random() * 3 : 1; this.up = 0; G.sfx('thud', this); }
  reel(dt) { this.stag -= dt; const k = clamp(this.stag / .62); this.o.userData.stag = Math.sin(Math.min(1, (1 - k) * 2.4) * PI / 2); this.move(this.sx, this.sz, .5 + k * .9, dt, Math.atan2(-this.sx, -this.sz)); this.tick(dt); if (this.stag <= 0) { if (this.stay) { this.stag = 0; this.o.userData.stag = 0; } else this.topple(); } }
  // omuz: oyuncu çarpınca sarsılıp gittiği yöne sendeler, yaralanmaz ve düşmez. g: 0-1 çarpma gücü
  jostle(s, c, g) { this.jt = this.jT = .55 + .35 * g; this.jg = g; this.sx = s; this.sz = c; this.jcd = G.time + 1.1; this.cower = 0; const u = this.o.userData; u.fl = Math.max(u.fl || 0, .35 * g); this.lk = true; }
  sway(dt) { this.jt -= dt; const k = clamp(this.jt / this.jT), g = this.jg, u = this.o.userData, S = Math.sin(this.h), C = Math.cos(this.h); u.sars = (.45 + .55 * g) * Math.sin(Math.min(1, (1 - k) * 4) * PI / 2) * smooth(0, .55, k); u.sy = [this.sx * C - this.sz * S, this.sx * S + this.sz * C]; this.move(this.sx, this.sz, (.8 + 2.4 * g) * k, dt, this.h); this.tick(dt); if (this.jt <= 0) { this.jt = 0; u.sars = 0; } }
  // engele çarpınca hedefe yakın yandan dolanır; seçtiği yanı bir süre bırakmaz
  dolan(dx, dz, dt) { const b = this.bump, l = hyp(dx, dz) || 1; dx /= l; dz /= l; this.dt_ = (this.dt_ || 0) - dt; if (b && dx * b.nx + dz * b.nz < -.2) { if (this.dt_ <= 0) this.ds = -b.nz * dx + b.nx * dz >= 0 ? 1 : -1; this.dt_ = .9; this.dn = [b.nx, b.nz]; } return this.dt_ > .55 ? [dx * .4 - this.dn[1] * this.ds, dz * .4 + this.dn[0] * this.ds] : [dx, dz]; }
  // park etmiş ya da yavaş arabaların içinden geçilmez
  offCars() { for (const c of G.cars) { if (Math.abs(c.x - this.x) + Math.abs(c.z - this.z) > c.s.L + c.s.w + 2 || Math.abs(c.y - this.y) > 1.6) continue; const s = Math.sin(c.h), k = Math.cos(c.h), dx = this.x - c.x, dz = this.z - c.z, f = clamp(dx * s + dz * k, -c.s.L + .8, c.s.L - .8), ex = dx - s * f, ez = dz - k * f, l = hyp(ex, ez) || .01, R = c.s.w + .32; if (l < R) { this.x += ex / l * (R - l); this.z += ez / l * (R - l); this.bump = { nx: ex / l, nz: ez / l }; } } }
  // kalkarken vurulursa yeniden yere serilir
  get low() { return this.up > 0 && this.up > this.upT * .42; }
  sink() { this.up = 0; this.rx = -1.5; this.vy = 0; this.soft = true; this.stag = 0; this.down = 5; }
  move(dx, dz, sp, dt, face) { const u = this.o.userData; if (this.up > .1) sp = 0; this.v = damp(this.v, sp, sp > this.v ? 7 : 11, dt); if (this.v < .04) this.v = 0; if (face != null) { this.h += angDiff(face - this.h) * (1 - Math.exp(-20 * dt)); if (sp > 0) { const l = hyp(dx, dz) || 1; this.wx = damp(this.wx ?? dx / l, dx / l, 12, dt); this.wz = damp(this.wz ?? dz / l, dz / l, 12, dt); } const s = Math.sin(this.h), c = Math.cos(this.h), wx = this.wx ?? s, wz = this.wz ?? c; this.x += wx * this.v * dt; this.z += wz * this.v * dt; u.dir = [wx * c - wz * s, wx * s + wz * c]; } else { if (sp > 0) this.h += angDiff(Math.atan2(dx, dz) - this.h) * (1 - Math.exp(-10 * dt)); this.x += Math.sin(this.h) * this.v * dt; this.z += Math.cos(this.h) * this.v * dt; u.dir = null; this.wx = Math.sin(this.h); this.wz = Math.cos(this.h); } const k = hit(this.x, this.z, .32, this.y); if (k) { this.x += k.nx * k.d; this.z += k.nz * k.d; this.bump = k; } else this.bump = null; if (this !== G.player) { this.offCars(); const P = G.player, ex = this.x - P.x, ez = this.z - P.z, l = hyp(ex, ez) || .01; if (l < KISI && !P.car && !(P.down > 0) && P.jy < .9 && Math.abs(P.y - this.y) < 1) { this.x += ex / l * (KISI - l); this.z += ez / l * (KISI - l); this.bump = { nx: ex / l, nz: ez / l }; } } }
  tick(dt, kind) {
    const ud = this.o.userData; if (dt > 0) { ud.turn = damp(ud.turn || 0, clamp(angDiff(this.h - (this.lh ?? this.h)) / dt, -8, 8), 10, dt); this.lh = this.h; } ud.air = Math.min(1, Math.max(0, this.y - ground(this.x, this.z, this.y)) * 2);
    const g = Math.max(ground(this.x, this.z, this.y), SEA - .9);
    if (this.down > 0) { this.down -= dt; this.vy -= 15 * dt; this.y += this.vy * dt; if (this.y < g) { this.y = g; this.vy = this.vy < -4 ? -this.vy * .25 : 0; this.kx *= .8; this.kz *= .8; } this.x += this.kx * dt; this.z += this.kz * dt; const k = hit(this.x, this.z, .35, this.y); if (k) { this.x += k.nx * k.d; this.z += k.nz * k.d; this.kx *= -.2; this.kz *= -.2; } if (this.soft) { this.rv = Math.min(5.5, (this.rx > -.02 ? .9 : this.rv || .9) + 9 * dt); this.rx = Math.max(-1.5, this.rx - this.rv * dt); this.kx *= Math.exp(-3 * dt); this.kz *= Math.exp(-3 * dt); } else this.rx = damp(this.rx, -1.5, 8, dt); if (this.hp <= 0) this.down = Math.max(this.down, 1); this.o.position.set(this.x, this.y + Math.abs(this.rx) * .1, this.z); this.o.rotation.set(this.rx, this.h, 0); pose(this.o, dt, 0, 'fall'); this.o.position.y = this.y + Math.abs(this.rx) * .1; ud.dead = this.hp <= 0; if (this.down <= 0) { this.up = this.upT = this === G.player ? 1.5 : 2.7 + (1 - this.hp / 100) * 1.1; this.rs = 0; } return; }
    this.y = g; const C = G.cam.position, D = hyp(this.x - C.x, this.z - C.z); ud.setLod(D < 13 || this === G.player && D < 20 ? 0 : D < 34 ? 1 : 2);
    if (this.up > 0) { this.up -= dt; ud.rise = Math.min(1, 1 - this.up / this.upT); const n = smooth(.3, .95, ud.rise), k = UPZ * this.o.scale.x * (n - this.rs); this.rs = n; this.x -= Math.sin(this.h) * k; this.z -= Math.cos(this.h) * k; this.rx = 0; kind = 'up'; } else this.rx = 0;
    this.o.position.set(this.x, this.y + Math.abs(this.rx) * .1, this.z); this.o.rotation.set(this.rx, this.h, 0);
    // uzaktakiler daha seyrek canlandırılır
    this.sk = (this.sk || 0) + dt; this.fr = (this.fr ?? (Math.random() * 4 | 0)) + 1; if (dt > 0 && D > 30 && this.fr % (D > 55 ? 3 : 2)) return;
    if (D < 16) { ud.gnd = this.gnd ||= (a, b) => { const s = Math.sin(this.h), c = Math.cos(this.h); return Math.max(ground(this.x + c * a + s * b, this.z - s * a + c * b, this.y), SEA - .9) - this.y; }; } else ud.gnd = null;
    if (this !== G.player && this.v < 3) { const P = G.player, a = angDiff(Math.atan2(P.x - this.x, P.z - this.z) - this.h), d = hyp(P.x - this.x, P.z - this.z); this.lk ??= Math.random() < .6; if (d < (this.stay ? 9 : 5) && Math.abs(a) < 1.5 && (this.stay || this.lk) && !P.car) { ud.gz = damp(ud.gz || 0, clamp(a, -1.1, 1.1) * .8, 5, dt); ud.gx = clamp(a, -1.1, 1.1) * .2; ud.smile = this.stay ? .6 : .25; } else { ud.gz = ud.gz == null ? undefined : Math.abs(ud.gz) < .02 ? undefined : damp(ud.gz, 0, 4, dt); ud.gx = 0; ud.smile = 0; } }
    pose(this.o, this.sk, this.v, kind); this.sk = 0;
  }
  remove() { G.scene.remove(this.o); this.o.userData.dispose(); this.gone = true; for (const A of [G.peds, G.cops]) { const i = A.indexOf(this); if (i >= 0) A.splice(i, 1); } }
}
class Ped extends Actor {
  constructor(x, z, outfit) { super(outfit, x, z); G.peds.push(this); this.walk = rnd(1.1, 1.7); this.flee = 0; this.tgt = null; }
  // kaldırımda kenar boyunca, köşede hep sağa/sola aynı yöne dönerek yürür; yaya caddesinde boydan boya gider
  aim() { const n = this.n, e = n.e, L = e.L; let end = L; if (!e.ped) end = L - (n.d > 0 ? e.tb : e.ta) * .55; const t = Math.min(end, n.t + 7), q = at(e, n.d, t), o = n.off * n.s; this.last = t >= end - .1; n.t = t; this.tgt = [q.x - q.dz * o, q.z + q.dx * o]; }
  turnBack() { const n = this.n; n.t = Math.max(0, n.e.L - n.t); n.d = -n.d; n.s = -n.s; }
  next() {
    const n = this.n; if (n.e.ped) { this.turnBack(); return this.aim(); } const m = endOf(n); let b = null, bs = 9; for (const q of m.out) { if (q.e === n.e && q.d === -n.d || q.e.k) continue; let a = turnOf(n, q) * n.s; a = -a; if (a < -PI + .2) a += 2 * PI; if (a < bs) { bs = a; b = q; } }
    if (b) { const off = b.e.w + 1.5 + Math.random() * .7, t0 = (b.d > 0 ? b.e.ta : b.e.tb) + 3, q = at(b.e, b.d, Math.min(b.e.L * .5, t0 + 4)), x = q.x - q.dz * off * n.s, z = q.z + q.dx * off * n.s; if (cls(x, z) !== 0 && !hit(x, z, .3)) { this.n = { e: b.e, d: b.d, s: n.s, off, t: Math.max(0, t0 - 6) }; return this.aim(); } } this.turnBack(); this.aim();
  }
  // kaçış: saniyede üç kez çevreye bakıp tehditten uzaklaşan, önü açık ve kalabalıktan ayrılan yönü seçer
  run(dt, P) {
    const f = this.from || P; this.flee -= dt; if (this.fa) { const a = Math.atan2(this.x - f.x, this.z - f.z) + this.fa; this.move(Math.sin(a), Math.cos(a), 5, dt); if (this.flee <= 0) { this.fa = 0; this.tgt = null; } return; }
    this.ft = (this.ft || 0) - dt; if (this.ft <= 0 || this.bump && this.ft < .22) { this.ft = rnd(.28, .42); this.fs = (this.fp ??= rnd(4.7, 5.7)) * (this.hp < 60 ? .72 : 1); this.fb ??= rnd(-.55, .55); this.fh = this.escape(f); }
    this.move(Math.sin(this.fh), Math.cos(this.fh), this.fs, dt); const d = hyp(this.x - f.x, this.z - f.z); if (this.flee <= 0 && f === P && d < 20) this.flee = 1.5; if (d > 48) this.flee = Math.min(this.flee, .01); if (this.flee <= 0) { this.tgt = null; this.ran = true; this.fb = undefined; this.ft = 0; }
  }
  escape(f) {
    const dx = this.x - f.x, dz = this.z - f.z, d = hyp(dx, dz) || 1, c = Math.cos(this.fb), s = Math.sin(this.fb); let ax = (dx * c + dz * s) / d, az = (dz * c - dx * s) / d; if (d < .3) { ax = Math.sin(this.h); az = Math.cos(this.h); }
    for (const p of G.peds) { if (p === this || p.down > 0) continue; const x = this.x - p.x, z = this.z - p.z, q = x * x + z * z; if (q < 25 && q > .0001) { const l = Math.sqrt(q), w = .5 * (1 - l / 5); ax += x / l * w; az += z / l * w; } }
    const l = hyp(ax, az) || 1, base = Math.atan2(ax, az), near = G.cars.filter(c => Math.abs(c.x - this.x) + Math.abs(c.z - this.z) < 11); ax /= l; az /= l; let best = base, bs = -9;
    for (let i = 0; i < 12; i++) { const a = base + (i + 1 >> 1) * (i & 1 ? 1 : -1) * PI / 6, sx = Math.sin(a), sz = Math.cos(a); let free = 0; for (const r of [1, 2.2, 3.8, 6]) { const x = this.x + sx * r, z = this.z + sz * r; if (!inMap(x, z, 3) || hit(x, z, .4, this.y) || near.some(c => hyp(c.x - x, c.z - z) < 1.7)) break; free = r; } const v = (sx * ax + sz * az) + free / 6 * .9 - (free < 2 ? 1.5 : 0) + .3 * Math.cos(a - this.h) - (free < 6 && (sx * dx + sz * dz) / d < -.3 && d < 8 ? 1 : 0); if (v > bs) { bs = v; best = a; } if (i === 0 && free === 6) break; }
    return best;
  }
  step(dt) {
    if (this.down > 0) { this.tick(dt); if (this.down <= 0) { this.fa = 0; this.flee = 8; this.from = G.player; } return; } if (this.stag > 0) return this.reel(dt); if (this.jt > 0) return this.sway(dt);
    if (this.stun > 0) { this.stun -= dt; this.move(0, 0, 0, dt); this.tick(dt); return; } if (this.cower > 0 && this.flee > 0) { this.fa = 0; this.cower -= dt; this.move(0, 0, 0, dt); this.tick(dt, 'cower'); return; }
    const P = G.player; if (this.stay) { const uz = Math.abs(P.x - this.x) + Math.abs(P.z - this.z) > 260; this.o.visible = !uz; if (uz) return; const H = this.home, hx = H ? H[0] - this.x : 0, hz = H ? H[1] - this.z : 0, d = hyp(P.x - this.x, P.z - this.z); if (H && hyp(hx, hz) > .15) { this.move(...this.dolan(hx, hz, dt), 1.1, dt); this.tick(dt); return; } this.home = null; this.move(0, 0, 0, dt); if (d < 9) this.h += angDiff(Math.atan2(P.x - this.x, P.z - this.z) - this.h) * dt * 4; this.tick(dt); return; }
    if (this.flee > 0) this.run(dt, P);
    else {
      if (!this.tgt) { let b = null; for (const e of [...edgesNear(this.x, this.z, 25), ...pedNear(this.x, this.z, 25)]) { if (e.k) continue; const p = proj(e, this.x, this.z), q = p.q - (e.ped ? 3 : 0); if (!b || q < b.q) b = { q, e, p }; } if (!b) { this.hp = 0; this.gone2 = true; this.remove(); return; } let d = Math.random() < .5 ? 1 : -1; const sd = Math.sign(b.p.off) || 1; if (this.ran) { this.ran = false; const q = at(b.e, 1, b.p.t); d = q.dx * (this.x - P.x) + q.dz * (this.z - P.z) > 0 ? 1 : -1; } this.n = { e: b.e, d, s: sd * d, off: b.e.ped ? Math.min(3, Math.abs(b.p.off)) : b.e.w + 1.5 + Math.random() * .7, t: d > 0 ? b.p.t : b.e.L - b.p.t }; this.aim(); }
      const dx = this.tgt[0] - this.x, dz = this.tgt[1] - this.z, d = hyp(dx, dz); if (d < .9) { this.st = 0; if (this.last) this.next(); else this.aim(); } let ax = dx / (d || 1), az = dz / (d || 1); if (this.bump) { this.st = (this.st || 0) + dt; const s = (-this.bump.nz * ax + this.bump.nx * az) >= 0 ? 1 : -1; ax += -this.bump.nz * s * 1.6; az += this.bump.nx * s * 1.6; if (this.st > 2.5) { this.st = 0; this.turnBack(); this.aim(); } } this.move(ax, az, this.walk, dt);
      for (const c of G.cars) if (c.driver && Math.abs(c.vf) > 6) { const dx = this.x - c.x, dz = this.z - c.z, f = dx * Math.sin(c.h) + dz * Math.cos(c.h); if (f > 0 && f < 13 && Math.abs(-dx * Math.cos(c.h) + dz * Math.sin(c.h)) < 1.6) { this.flee = 2; this.from = c; this.fa = pick([-1.2, 1.2]); break; } } }
    this.tick(dt);
  }
}
export function spawnPed(x, z, outfit, stay, y) { const p = new Ped(x, z, outfit); if (y !== undefined) p.y = y; p.stay = stay; return p; }
/* banklarda ve kafe masalarında oturanlar */
export const SITS = []; let sitT = 0;
function sitters(dt) {
  const P = G.player, C = G.cam.position; for (let i = SITS.length - 1; i >= 0; i--) { const q = SITS[i], d = hyp(q.s[0] - C.x, q.s[1] - C.z); if (d > 62) { drop1(i); continue; } q.o.userData.setLod(d < 11 ? 0 : d < 26 ? 1 : 2); q.k += dt; if (q.k > (d < 14 ? 0 : d < 35 ? .1 : .4)) { const u = q.o.userData, a = angDiff(Math.atan2(P.x - q.s[0], P.z - q.s[1]) - q.s[2]); u.gz = damp(u.gz || 0, d < 9 && Math.abs(a) < 1.4 ? a * .7 : Math.sin(G.time * .3 + i) * .4, 3, q.k); pose(q.o, q.k, 0, 'sit'); q.k = 0; } }
  sitT -= dt; if (sitT > 0 || !world.seats) return; sitT = G.boot ? 0 : .5; const n = G.sitMax ?? 16; if (SITS.length >= n) return;
  const A = world.seats.filter(s => Math.abs(s[0] - C.x) < 48 && Math.abs(s[1] - C.z) < 48 && !SITS.some(q => q.s === s)); let ns = G.boot ? 16 : 3; for (let k = 0; k < 40 && ns && A.length && SITS.length < n; k++) { const s = pick(A), d = hyp(s[0] - C.x, s[1] - C.z); if (d > 46 || SITS.some(q => q.s === s) || !G.boot && d < 22 && visible(s[0], s[1])) continue; sitOn(s); ns--; }
}
function sitOn(s) { const o = human(), u = o.userData, k = o.scale.x; o.position.set(s[0], ground(s[0], s[1]) + s[3] - (u.rig.hip - .1) * k, s[1]); o.rotation.y = s[2]; u.wheel = [.03, .33, .11]; u.gnd = null; G.scene.add(o); pose(o, 1, 0, 'sit'); SITS.push({ o, s, k: 0 }); }
function drop1(i) { const q = SITS[i]; G.scene.remove(q.o); q.o.userData.dispose(); SITS.splice(i, 1); }
export const scare = (x, z, r, gun) => { const P = G.player, src = hyp(P.x - x, P.z - z) < 30 ? P : { x, z }; for (let i = SITS.length - 1; i >= 0; i--) { const s = SITS[i].s; if (hyp(s[0] - x, s[1] - z) < r) { const p = new Ped(s[0] + Math.sin(s[2]) * .7, s[1] + Math.cos(s[2]) * .7, SITS[i].o.userData.name); p.h = s[2]; p.flee = rnd(6, 9); p.from = src; drop1(i); } } for (const p of G.peds) if (!p.stay && hyp(p.x - x, p.z - z) < r) { if (gun && !(p.flee > 0) && Math.random() < .35) p.cower = rnd(3, 7); p.flee = Math.max(p.flee, rnd(6, 10)); p.from = src; p.fa = 0; p.ft = Math.min(p.ft || 0, 0); p.o.userData.scream = rnd(.6, 1.3); } };
function runOver() {
  for (const c of G.cars) { const v = c.speed; if (v < 2.5 || c.air && c.y > 1.2) continue; const s = Math.sin(c.h), k = Math.cos(c.h); for (const p of [...G.peds, ...G.cops, G.player]) { if (p.down > 0 || p.car || p.gone || p === G.player && (p.uz === c || p.jy > 1.1)) continue; const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > 14 || p.y > c.y + 1.3 || p.y < c.y - 2) continue; const f = dx * s + dz * k, l = -dx * k + dz * s; if (Math.abs(f) < c.s.L + .3 && Math.abs(l) < c.s.w + .28) { if (p === G.player) { if (v > 4 && G.time > p.safe) { p.hurt(v * 2.2); p.knock(c.vx * .8, c.vz * .8, 0); p.down = 1.6; G.sfx('thud', c); } continue; } if (p.stay) continue; p.knock(c.vx * .9, c.vz * .9, v * 3.2); { const f = c.s.iki ? .8 : .94; c.vx *= f; c.vz *= f; } G.sfx('thud', c); if (c === G.player.car) { const cop = G.cops.includes(p); crime(cop ? 45 : 24, cop); scare(p.x, p.z, 26); } } } }
}

/* ================= patlama ================= */
/* R: etki yarıçapı, araba ve insan: merkezdeki hasar gücü, by: atan, tam: doğrudan vurulan araba, src: patlayan araba */
export function patla(x, y, z, { R = 8, araba = 6, insan = 60, by, tam, src, heli: h } = {}) {
  const P = G.player; boom(x, y, z); G.sfx('boom', { x, z }); G.shake = Math.max(G.shake, 1 - hyp(x - P.x, z - P.z) / 60); if (h) heliVur(999); if (by) crime(25, true); scare(x, z, 45, true);
  for (const c of G.cars) { if (c === src) continue; const dx = c.x - x, dz = c.z - z, d = hyp(dx, dz, Math.max(0, Math.abs(c.y + .6 - y) - 1)); if (c !== tam && d > R) continue; const k = R + 1 - d; if (d > .1) { const m = Math.max(1, c.s.mass); c.vx += dx / d * k / m; c.vz += dz / d * k / m; c.av += rnd(-1, 1); } if (by) c.byPlayer = true; for (let i = 0; i < 4; i++) if (d < 6) kir(c, i, 1); c.damage(c === tam ? 999 : k * araba, by); if (c === tam && c.burn) c.burn = .04; }
  for (const p of [...G.peds, ...G.cops]) { if (p.stay || Math.abs(p.y - y) > 5) continue; const d = hyp(p.x - x, p.z - z); if (d > R - 1) continue; const was = p.hp > 0, cop = G.cops.includes(p), i = 2 + (R - d) * 1.3; p.knock((p.x - x) / (d || 1) * i, (p.z - z) / (d || 1) * i, insan * (1 - d / (R + 4))); p.vy = 4 + (R - d) * .5; if (by && was) crime(p.hp <= 0 ? cop ? 50 : 30 : 10, cop); }
  if (P.car !== src) { const d = hyp(P.x - x, P.z - z, P.y + P.jy + 1 - y); if (d < R - 1 && !P.dead) { P.hurt((R - d) * (by ? 13 : 12) * (P.car ? .35 : 1)); if (!P.car && d < R * .6) { P.knock((P.x - x) / (d || 1) * 5, (P.z - z) / (d || 1) * 5, 0); P.down = Math.max(1.8, P.dead ? 99 : 0); } } }
}
const yerel = (c, x, z) => { const s = Math.sin(c.h), k = Math.cos(c.h); x -= c.x; z -= c.z; return [x * k - z * s, x * s + z * k]; };
/* kurşun sürücüye geldi: yaralanır, ölürse direksiyona yığılır ve araba boşta durur. Görev arabalarında hasar arabaya yazılır */
export function soforVur(c, dmg, d) {
  if (c.god || c.keep) { c.damage(Math.min(40, dmg * .3), G.player); return true; } const cop = c.driver === 'cop' || polisMi(c), x = c.x + d.x * .1, z = c.z + d.z * .1; puff(x, c.y + 1.1, z, { l: .3, r: .16, gr: .5, c: [.42, .05, .05], a: .7, s: .6, up: .5 });
  if (c.s.iki) { const ad = c.sat?.userData.name, p = spawnPed(c.x + Math.cos(c.h) * .5, c.z - Math.sin(c.h) * .5, ad, 0, c.y); c.unseat(); c.driver = c.nav = null; c.yat = pick([-1, 1]); p.knock(c.vx * .6 + d.x * 2, c.vz * .6 + d.z * 2, dmg); G.sfx('thud', p); crime(p.hp <= 0 ? 38 : 14); return true; }
  c.can = (c.can ?? (c.type === 'ozel' ? 150 : 100)) - dmg; if (c.can > 0) { crime(cop ? 10 : 14, cop); if (!cop) { c.panic = 9; c.wait = 0; G.sfx('scream', c); } return true; }
  c.olu = c.sat?.userData.name || (cop ? 'polis' : 'm1'); c.can = undefined; if (c.sat) c.sat.userData.yig = 0; c.driver = c.nav = null; c.panic = 0; if (c.ekip) c.ekip--; crime(cop ? 50 : 38, cop); G.sfx('horn', c); return true;
}

/* ================= suç ve polis ================= */
export const polisMi = c => c.type === 'police' || c.type === 'ozel';
/* yıldız başına: aynı anda peşteki ekip, ayaktaki polis sınırı, yeni ekibin gelme aralığı (sn), özel harekât payı ve görünmeden bir yıldız düşme süresi.
   Ölen ekibin yerine yenisi gelir; aranma ancak gözden uzaklaşınca, birer yıldız azalarak biter. Görevlerdeki sınırlı aramada (maxStars) bunların yerine hafif arama var */
const EKIP = [0, 1, 2, 4, 5, 6], YAYA = [0, 2, 4, 6, 8, 9], GELIS = [9, 5, 3.6, 2.8, 2.1, 1.5], OZEL = [0, 0, 0, 0, .5, .8], DUSME = [0, 12, 12, 12, 13, 15], SEYREK = [1, 1, 1, .8, .5, .35], HELI = 260; const sert = () => !G.maxStars;
const canli = () => G.cops.filter(c => c.hp > 0 && !c.leave);
export function crime(h, sure) { const P = G.player, wit = sure || G.stars > 0 || G.cars.some(c => polisMi(c) && c.driver && hyp(c.x - P.x, c.z - P.z) < 70) || Math.random() < .55; if (!wit || G.noCops || (G.calm && h <= 6)) return; G.heat += h; const s = level(); if (s > G.stars) setStars(s); G.last = { x: P.x, z: P.z }; G.lost = 0; }
export function ease(n) { // görev kolaylığı: üst sınırı indir, fazla ekipleri devriyeye döndür
  G.maxStars = n; if (G.stars > n) { const l = G.lost; G.heat = HEAT[n - 1]; setStars(n); G.lost = l; }
  const P = G.player; G.cars.filter(c => c.driver === 'cop').sort((a, b) => hyp(a.x - P.x, a.z - P.z) - hyp(b.x - P.x, b.z - P.z)).slice(0, -n).forEach(c => { c.driver = 'npc'; c.nav = null; });
}
export function setStars(n) { const up = n > G.stars; G.stars = n; G.heat = n ? Math.max(G.heat, HEAT[n - 1]) : 0; G.lost = 0; G.last = { x: G.player.x, z: G.player.z }; if (up) G.sfx('star'); G.emit('stars', n, up); if (!n) { for (const c of G.cars) if (c.driver === 'cop') { c.driver = 'npc'; c.nav = null; } for (const c of [...G.cops]) if (c.car && !c.car.gone && !c.car.dead) { c.car.driver = 'npc'; c.car.nav = null; c.remove(); } else c.leave = true; } }
class Cop extends Actor {
  constructor(car, i = 0) {
    const c = Math.cos(car.h), s = Math.sin(car.h), q = i % 2 ? -1 : 1, b = i > 1 ? -1.6 : 0, g = car.s.w + .75; let x = car.x + c * g * q + s * b, z = car.z - s * g * q + c * b; const k = hit(x, z, .35, car.y); if (k) { x += k.nx * k.d; z += k.nz * k.d; } super(OUTFIT.polis, x, z, car.y);
    this.home = car; if (!car.officer || car.officer.gone || car.officer.hp <= 0) car.officer = this; car.driver = null; this.shot = rnd(.5, 1.6); this.ozel = car.type === 'ozel'; this.silah = this.ozel ? 'makineli' : sert() && G.stars >= 3 && i % 2 ? 'pompali' : 'tabanca'; if (this.ozel) { this.hp = 160; kaskTak(this.o, '#15171a'); this.o.userData.fu.uTint.value.set('#59616e'); } this.mes = rnd(7, 13); G.cops.push(this);
  }
  // arabaya dönen polis, yakındaki ekip arkadaşlarını da alıp yola çıkar
  bin() { const c = this.home; c.driver = G.stars ? 'cop' : 'npc'; c.officer = null; c.nav = null; c.ekip = (c.ekip || 0) + 1; for (const q of [...G.cops]) if (q !== this && q.home === c && q.hp > 0 && !(q.down > 0) && hyp(q.x - c.x, q.z - c.z) < 9) { c.ekip++; q.remove(); } this.remove(); }
  step(dt) {
    if (this.gone) return; const u = this.o.userData; if (this.hp <= 0 && !this.dropped) { this.dropped = true; drop(...(this.ozel ? ['taramali', this.x + rnd(-.5, .5), this.z + rnd(-.5, .5), 30] : [this.silah, this.x + rnd(-.5, .5), this.z + rnd(-.5, .5), this.silah === 'pompali' ? 6 : 12])); } u.gun = this.down <= 0 && G.stars >= 2 && !this.leave ? this.silah : null; u.aim = false; if (this.down > 0) { this.tick(dt); return; } if (this.stag > 0) return this.reel(dt); if (this.jt > 0) return this.sway(dt); if (this.stun > 0) { this.stun -= dt * (this.ozel ? 2 : 1); this.move(0, 0, 0, dt); this.tick(dt); return; }
    const armed = G.stars >= 3 || (G.stars >= 2 && G.gunT > 0); const P = G.player, dx = P.x - this.x, dz = P.z - this.z, d = hyp(dx, dz), yz = Math.atan2(dx, dz);
    if (this.nobet && (!G.stars || d < 26 || d > 90 && G.time > this.nobet)) this.nobet = 0; if (this.nobet) { u.aim = d < 60; u.pitch = 0; this.move(0, 0, 0, dt, yz); this.tick(dt); return; } // yol kapatan ekip bekler
    const far = d > (this.ozel ? 42 : 34) || this.leave || (P.car && P.car.speed > 7);
    if (far && this.home && !this.home.gone && !this.home.dead && !this.home.driver && this.hp > 0) { const hx = this.home.x - this.x, hz = this.home.z - this.z, l = hyp(hx, hz); if (l < 3.1 || (l > 4 && d > 70)) return this.bin(); this.move(...this.dolan(hx, hz, dt), 6.2, dt); this.tick(dt); return; }
    if (this.leave) { this.move(-dx, -dz, 1.5, dt); this.tick(dt); return; }
    const los = d < 40 && !blocked(this.x, this.z, P.x, P.z), A = ATES[this.silah]; if (armed && los && d > 2.5) { nisan++; this.shot -= dt / Math.max(1, nisanci / 3.5); if (this.shot < 0) { if (this.seri > 1) { this.seri--; this.shot = .1; } else if (this.seri === 1) { this.seri = 0; this.shot = rnd(...A.ara); } else if (A.n > 1) { this.seri = A.n; this.shot = .1; } else this.shot = rnd(...A.ara); if (A.n === 1 || this.shot <= .1) fire(this, d, A); } }
    const aim = armed && los && d > 3 && (d < (P.car ? 17 : this.mes) || G.gunT > 0 && d < this.mes + 4); u.pitch = Math.atan2(this.y - P.y - P.jy, d);
    u.aim = armed && los && d > 2.5; if (u.aim) { const w = this.side ||= pick([-1, 1]); const [ax, az] = aim ? [-dz * w, dx * w] : this.dolan(dx, dz, dt); this.move(ax, az, aim ? (G.time + w) % 4 < 2 ? 1.4 : 0 : 4.6, dt, yz); if (this.bump && aim) this.side = -w; } else this.move(...this.dolan(dx, dz, dt), d < 1 ? 0 : 6.05, dt); this.tick(dt);
    if (d < (P.car ? 2.7 : 1.7) && P.jy < .6 && !P.dead && (P.car ? P.car.speed < 2 : true)) G.bust = (G.bust || 0) + dt * (P.car ? 1 : P.v > 4 ? .5 : 1.2);
  }
}
/* polis ateşi: nisanci, geçen adımda oyuncuyu gören silahlı polis sayısı. Kalabalıkta herkes daha seyrek ateş eder */
let nisan = 0, nisanci = 0; const ATES = { tabanca: { dmg: 7, n: 1, ara: [.7, 1.5] }, pompali: { dmg: 11, n: 1, ara: [1.5, 2.6] }, makineli: { dmg: 4, n: 4, ara: [1.1, 2] } };
function fire(a, d, A = ATES.tabanca) {
  const P = G.player, el = !a.s; if (el) a.o.userData.kick = 1; G.sfx('shot', a, A === ATES.pompali ? 1.9 : A.n > 1 ? .8 : 1); const h = el ? a.h : Math.atan2(P.x - a.x, P.z - a.z), s = Math.sin(h), c = Math.cos(h), x = a.x + s * .8, z = a.z + c * .8, y = a.y + (el ? 1.4 : 1.15); puff(x, y, z, { l: .08, r: .9, gr: 0, c: [1, .85, .4], a: 1, s: 0, up: 0 });
  const sans = clamp(.75 - d / 50 - (P.car ? P.car.speed / 60 : P.v / 18), .08, .7) * (A === ATES.pompali && d > 14 ? .5 : 1) * (el ? 1 : .6); isabet(x, y, z, sans, A.dmg);
}
function isabet(x, y, z, sans, dmg) {
  const P = G.player, vur = Math.random() < sans, q = vur ? 0 : 2; tracer(x, y, z, P.x + rnd(-q, q), P.y + P.jy + 1, P.z + rnd(-q, q)); if (!vur) return; const c = P.car; if (!c) return P.hurt(dmg);
  c.damage(dmg * .6); sparks(c.x, c.y + 1, c.z, 3); const [lx, lz] = yerel(c, x, z); if (Math.random() < .4) kir(c, Math.abs(lz) * c.s.w > Math.abs(lx) * c.s.L ? lz > 0 ? 0 : 1 : lx > 0 ? 2 : 3, .28, c.x, c.z); if (Math.random() < (c.s.iki ? .8 : .35)) P.hurt(dmg * (c.s.iki ? .7 : .43));
}
/* görevlerdeki kavgacı: oyuncuya saldırır, yeterince dayak yiyince pes edip kaçar. silah: tabancalı mı */
export class Haydut extends Ped {
  constructor(x, z, outfit, silah) { super(x, z, outfit); this.keep = this.hay = true; this.silah = silah; this.cd = rnd(.8, 1.8); this.vur = 0; this.yan = pick([-1, 1]); }
  get bitti() { return this.hp <= 0 || !!this.pes || !!this.gone; }
  birak() { this.keep = false; this.pes = true; if (this.hp > 0) { this.flee = 12; this.from = G.player; } }
  // sağlam olan ilk yumrukta düşmez, toparlanır
  topple() { if (this.hp > 60) { this.stag = 0; this.o.userData.stag = 0; this.cd = Math.max(this.cd, .3); return; } super.topple(); }
  // duvarın arkasında takılıp oyuncuya ulaşamıyorsa yola yakın, önü açık bir yere geçer
  ara(dt) {
    const P = G.player, d = hyp(P.x - this.x, P.z - this.z), engel = Math.abs(P.y - this.y) > .9 || blocked(this.x, this.z, P.x, P.z); this.tk = engel && d < 60 && (this.v < 1 || this.bump || d < 5) ? (this.tk || 0) + dt : Math.max(0, (this.tk || 0) - dt * 2); if (this.tk < 4) return; this.tk = 2;
    for (let i = 0; i < 24; i++) { const a = Math.random() * 7, r = rnd(7, 15), x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (!inMap(x, z, 3) || hit(x, z, .6) || Math.abs(ground(x, z) - P.y) > 1.5 || blocked(x, z, P.x, P.z)) continue; this.x = x; this.z = z; this.y = ground(x, z); this.v = this.tk = 0; return; }
  }
  step(dt) {
    const u = this.o.userData; u.aim = false; u.gun = this.silah && this.down <= 0 && !this.pes ? 'tabanca' : null; if (this.hp <= 0 && this.silah && !this.dropped) { this.dropped = true; drop('tabanca', this.x + rnd(-.5, .5), this.z + rnd(-.5, .5), 14); }
    if (this.pes || this.hp <= 0) { u.punch = null; u.guard = false; return super.step(dt); } if (this.down > 0) { u.punch = null; this.vur = 0; this.tick(dt); if (this.down <= 0 && this.hp <= 34) this.birak(); return; } if (this.stag > 0) { u.punch = null; this.vur = 0; return this.reel(dt); } if (this.jt > 0) return this.sway(dt); if (this.stun > 0) { this.stun -= dt; this.move(0, 0, 0, dt); this.tick(dt); return; }
    this.flee = this.cower = 0; this.ara(dt); const P = G.player, dx = P.x - this.x, dz = P.z - this.z, d = hyp(dx, dz) || .01, yz = Math.atan2(dx, dz); this.cd -= dt; if (P.dead) { this.move(0, 0, 0, dt); return this.tick(dt); }
    if (this.silah) {
      const los = d < 32 && !blocked(this.x, this.z, P.x, P.z); u.pitch = Math.atan2(this.y - P.y, d); u.aim = los && d > 2; if (los && this.cd < 0) { this.cd = rnd(1.3, 2.4); fire(this, d); }
      if (los && d < 17) { if (this.bump) this.yan = -this.yan; this.move(-dz * this.yan, dx * this.yan, (G.time + this.yan) % 4 < 1.8 ? 1.4 : 0, dt, yz); } else this.move(...this.dolan(dx, dz, dt), 4.4, dt, los ? yz : null); return this.tick(dt);
    }
    // aynı anda en çok iki kişi vurur, ötekiler çevrede bekler
    if (this.vur > 0) { this.vur -= dt; u.punch = this.vur > 0 ? 1 - this.vur / PT : null; if (this.vur < PT * .45 && !this.did) { this.did = true; if (P.car) { if (d < 3.2) { P.car.damage(6); G.sfx('thud', this); } } else if (d < 1.6 && !(P.down > 0)) { P.hurt(6); P.o.userData.fl = 1.2; G.shake = Math.max(G.shake, .1); G.sfx('thud', P); } } } else u.punch = null;
    let on = 0; for (const h of G.peds) if (h.hay && h !== this && !h.silah && !h.bitti && !(h.down > 0) && hyp(P.x - h.x, P.z - h.z) < d) on++; const bek = on >= 2, R = P.car ? P.car.s.w + 1.1 : bek ? 3.4 : 1.05; u.guard = d < 5;
    if (d > R + .1) this.move(...this.dolan(dx, dz, dt), d > 4 ? 5.7 : bek ? 2.4 : 4.6, dt, d < 4 ? yz : null); else if (bek) this.move(-dz * this.yan, dx * this.yan, 1, dt, yz); else this.move(0, 0, 0, dt, yz);
    if (!bek && this.cd < 0 && !(this.vur > 0) && d < (P.car ? P.car.s.L + .8 : 1.5) && !(P.down > 0)) { this.cd = rnd(1.2, 2.3); this.vur = PT; this.did = false; u.pk = Math.random() * 2 | 0; G.sfx('swing', this); } this.tick(dt);
  }
}
const tracer = (x, y, z, a, b, c) => trace(new T.Vector3(x, y, z), new T.Vector3(a, b, c));
function chaseAI(c, dt) {
  const P = G.player, tx = G.seen ? P.x : G.last.x, tz = G.seen ? P.z : G.last.z, dx = tx - c.x, dz = tz - c.z, d = hyp(dx, dz), pv = P.car ? P.car.speed : P.v; const los = d < 55 && !blocked(c.x, c.z, tx, tz);
  if (!G.seen && d < 18) { c.search = c.search || pickRandom; navDrive(c, { speed: 13, corner: 7, lane: 2, pick: pickRandom }, dt); return; }
  if (los && G.seen) {
    c.nav = null; const lead = clamp(d / 30, 0, .8), vx = P.car ? P.car.vx : 0, vz = P.car ? P.car.vz : 0, sd = c.side ||= rnd(-1.6, 1.6), zor = sert() && G.stars >= 3, dur = sert() && (zor || G.stars === 2 && G.gunT > 0) ? 14 + sd * 2.5 : 8.5; let v = Math.max(pv + clamp(d - 5, 0, 14) * .9 + (zor ? 5 : 0), 9); // üç yıldızdan sonra çarpıp sıkıştırır
    if (!P.car || pv < 3) { v = d < dur ? 0 : Math.min(zor ? 20 : 15, 4 + (d - dur + 8.5) * .5); if (d < dur + 2.5 && c.speed < 4) { indir(c); return; } } else if (zor && d < 24) { c.atT = (c.atT ?? 1) - dt; if (c.atT < 0) { c.atT = rnd(1.1, 2.2); fire(c, d); } }
    const a = Math.abs(angDiff(Math.atan2(dx, dz) - c.h)); if (a > .9) v = Math.min(v, 9); const k = zor ? .35 : 1; c.driveTo(tx + vx * lead + sd * k, tz + vz * lead + sd * .5 * k, Math.min(v, 33 + G.stars * 2.4), dt); return;
  }
  navDrive(c, { speed: 24 + G.stars * 1.2, cap: 1, corner: 8.5, lane: c.side ? 1.5 + c.side * .5 : 2, pick: pickToward(tx, tz) }, dt);
}
// ekip arabadan iner; ayaktaki polis sınırı doluysa kalanlar arabada bekler
function indir(c) { const n = Math.max(1, Math.min(c.ekip ?? 1, YAYA[G.stars] - canli().length)); c.ekip = Math.max(0, (c.ekip ?? 1) - n); for (let i = 0; i < n; i++) new Cop(c, i); }
// üç yıldızdan sonra hızla kaçan oyuncunun önüne iki araba çekilir
function barikat() {
  const P = G.player, h = Math.atan2(P.car.vx, P.car.vz), A = edgesNear(P.x, P.z, 175).filter(e => e.w >= 3 && e.L > 30 && e.c !== 'service' && !e.k);
  for (let k = 0; k < 40 && A.length; k++) {
    const e = pick(A), q = at(e, 1, rnd(.3, .7) * e.L), dx = q.x - P.x, dz = q.z - P.z, D = hyp(dx, dz); if (D < 90 || D > 170 || Math.abs(angDiff(Math.atan2(dx, dz) - h)) > .4 || Math.abs(Math.sin(Math.atan2(q.dx, q.dz) - h)) > .6 || D < 125 && visible(q.x, q.z) && !blocked(G.cam.position.x, G.cam.position.z, q.x, q.z)) continue;
    const yol = Math.atan2(q.dx, q.dz), n = e.w > 4 ? 2 : 1, Y = []; for (let i = 0; i < n; i++) { const o = n > 1 ? (i ? 1 : -1) * 2.55 : 0; Y.push([q.x - q.dz * o, q.z + q.dx * o]); } if (Y.some(([x, z]) => hit(x, z, 1.2) || G.cars.some(c => hyp(c.x - x, c.z - z) < 7))) continue;
    Y.forEach(([x, z], i) => { const c = new Car(G.stars > 3 && i ? 'ozel' : 'police', x, z, yol + PI / 2 * (i ? 1 : -1)); c.ekip = 0; c.barikat = 1; const p = new Cop(c, i); const s = D || 1; p.x = x + dx / s * 2.2; p.z = z + dz / s * 2.2; p.y = ground(p.x, p.z); p.nobet = G.time + 14; }); return true;
  } return false;
}
// boş kalan polis arabaları ve ölüler birikmesin: önce görünmeyen, sonra en uzaktaki gider
let supT = 0; function supur(dt) {
  if ((supT -= dt) > 0) return; supT = .3; const P = G.player, u = o => hyp(o.x - P.x, o.z - P.z), at_ = (L, n, sok) => { if (L.length <= n) return; L.sort((a, b) => visible(a.x, a.z) - visible(b.x, b.z) || u(b) - u(a)); const o = L[0]; if (!visible(o.x, o.z) && u(o) > 12 || u(o) > 45 || L.length > n + 3) sok(o); };
  const sag = new Set(canli().map(c => c.home)); for (const c of G.cars) if (polisMi(c) && !c.driver && !c.dead && c.ekip > 0 && G.stars && c.speed < 3 && !sag.has(c) && canli().length < YAYA[G.stars]) indir(c);
  at_(G.cars.filter(c => polisMi(c) && !c.driver && c !== P.car && !c.keep && !sag.has(c) && !(c.ekip > 0 && !c.dead)), 3, c => { c.officer?.remove(); c.remove(); }); at_(G.cops.filter(c => c.hp <= 0), 3, c => c.remove());
}
let heli, cone; export function heliVur(d) { if (!heli.on || heli.dus > 0) return; heli.hp -= d; if (heli.hp <= 0) { heli.dus = .01; heli.vy = 0; crime(50, true); } }
function police(dt) {
  const P = G.player; let seen = false; if (G.stars) { for (const c of G.cars) if (c.driver === 'cop' && !c.dead) { const d = hyp(c.x - P.x, c.z - P.z); if (d < 75 && (d < 12 || !blocked(c.x, c.z, P.x, P.z))) { seen = true; break; } } if (!seen) for (const c of G.cops) if (!c.leave && c.hp > 0 && hyp(c.x - P.x, c.z - P.z) < 45 && !blocked(c.x, c.z, P.x, P.z)) { seen = true; break; } if (heli.on && hyp(heli.o.position.x - P.x, heli.o.position.z - P.z) < 34) seen = true; }
  G.seen = seen; nisanci = nisan; nisan = 0; if (G.stars) { if (seen) { G.lost = 0; G.last = { x: P.x, z: P.z }; if (G.stars < 5) G.heat += dt * .4; const s = level(); if (s > G.stars) setStars(s); } else { G.lost += dt; if (sert() ? G.lost > DUSME[G.stars] : G.lost > 6 + G.stars * 2.6) { const n = sert() ? G.stars - 1 : 0; if (n) { const l = G.last; G.heat = HEAT[n - 1]; setStars(n); G.last = l; } else { setStars(0); G.emit('escaped'); } } } }
  const zor = sert(), act = G.cars.filter(c => c.driver === 'cop' && !c.dead).length + new Set(canli().filter(c => !c.nobet).map(c => c.home)).size, want = (zor ? EKIP : [0, 1, 2, 3, 5, 6])[G.stars]; G.copT = (G.copT || 0) - dt; supur(dt);
  if (G.stars && act < want && G.copT < 0 && ready('polis')) { const near = G.cars.find(c => polisMi(c) && c.driver === 'npc' && hyp(c.x - P.x, c.z - P.z) < 110); let c = near; if (near) { near.driver = 'cop'; near.nav = null; } else { const e = spawnEdge(75, 140); if (e) { c = new Car(zor && Math.random() < OZEL[G.stars] ? 'ozel' : 'police', e.x, e.z, e.h); c.driver = 'cop'; c.vx = Math.sin(e.h) * 12; c.vz = Math.cos(e.h) * 12; } } if (c) { c.ekip = !zor ? 1 : c.type === 'ozel' ? 3 : G.stars > 1 ? 2 : 1; G.copT = zor ? GELIS[G.stars] : 2.2; } }
  if (zor && G.stars >= 3 && P.car && P.car.speed > 11 && (G.barT = (G.barT ?? 6) - dt) < 0 && ready('polis')) G.barT = G.cars.filter(polisMi).length < 11 && barikat() ? 17 : 1.5;
  G.bust = Math.max(0, (G.bust || 0) - dt * .4); if (G.bust > (G.maxStars ? 3 : 1.4) && !P.dead) { G.bust = 0; P.end('busted'); }
  // helikopter
  const hp = heli.o.position; if (heli.dus > 0) { heli.dus += dt; heli.vy -= 9 * dt; hp.y += heli.vy * dt; hp.x += Math.sin(heli.o.rotation.y) * 4 * dt; heli.o.rotation.y += dt * 5; heli.o.rotation.z = Math.min(.5, heli.dus * .3); heli.o.userData.ro.rotation.y += dt * 9; puff(hp.x, hp.y + 1.5, hp.z, { l: 1.6, r: 1.4, up: 1, c: [.12, .12, .12], a: .6 }); if (hp.y < land(clamp(hp.x, MAP.X0, MAP.W), clamp(hp.z, MAP.Z0, MAP.H)) + 1) { patla(hp.x, hp.y, hp.z, { araba: 12, insan: 120 }); heli.on = heli.o.visible = cone.visible = cone.pool.visible = false; heli.dus = 0; heli.yok = 40; heli.hp = HELI; heli.o.rotation.z = 0; } return; }
  heli.yok = Math.max(0, (heli.yok || 0) - dt); const on = G.stars >= 4 && !heli.yok; if (on && heli.on && zor && seen && !P.dead && hyp(hp.x - P.x, hp.z - P.z) < 50 && (heli.at = (heli.at ?? 3) - dt) < 0) { if (!(heli.seri > 0)) { heli.seri = 6; const o = { x: hp.x, y: hp.y - .5, z: hp.z }, v = new T.Vector3(P.x - o.x, P.y + P.jy + 1.2 - o.y, P.z - o.z), L = v.length(), r = ray(o, v.divideScalar(L), L - 1.5, 2); heli.acik = !r.wall && !r.car; } heli.at = --heli.seri ? .11 : rnd(2.4, 3.8); if (heli.acik) { G.sfx('shot', { x: hp.x, z: hp.z }, 1.2); isabet(hp.x, hp.y - .5, hp.z, P.car ? .3 : .2, 5); } } if (on && !heli.on) { heli.on = true; hp.set(P.x + 150, P.y + 90, P.z + 120); } if (heli.on) { const a = G.time * .25, tx = on ? G.last.x + Math.cos(a) * 16 : hp.x + 60, tz = on ? G.last.z + Math.sin(a) * 16 : hp.z + 60, k = 1 - Math.exp(-.9 * dt), ox = hp.x, oz = hp.z; hp.x += clamp(tx - hp.x, -45, 45) * k; hp.z += clamp(tz - hp.z, -45, 45) * k; hp.y = damp(hp.y, G.last && land(clamp(G.last.x, MAP.X0, MAP.W), clamp(G.last.z, MAP.Z0, MAP.H)) + (on ? 58 : 110), .7, dt); heli.o.rotation.y += angDiff(Math.atan2(G.last.x - hp.x, G.last.z - hp.z) - heli.o.rotation.y) * k; heli.o.rotation.x = clamp(hyp(hp.x - ox, hp.z - oz) / Math.max(dt, .001) * .008, 0, .25); heli.o.userData.ro.rotation.y += dt * 28; if (!on && hyp(hp.x - P.x, hp.z - P.z) > 320) heli.on = false; cone.visible = on && G.night > .2; const gx = seen ? P.x : G.last.x + Math.cos(G.time) * 6, gz = seen ? P.z : G.last.z + Math.sin(G.time * 1.3) * 6; cone.position.copy(hp); cone.lookAt(gx, land(gx, gz), gz); cone.scale.set(1, 1, hyp(hp.x - gx, hp.y - land(gx, gz), hp.z - gz)); cone.pool.visible = cone.visible; cone.pool.position.set(gx, land(gx, gz) + .25, gz); } heli.o.visible = heli.on; if (!heli.on) cone.visible = cone.pool.visible = false;
}

/* ================= doğurma ================= */
const camDir = new T.Vector3();
function visible(x, z) {  const dx = x - G.cam.position.x, dz = z - G.cam.position.z, d = hyp(dx, dz); return (dx * camDir.x + dz * camDir.z) / d > .45; }
export const yolUstu = (a, b) => spawnEdge(a, b);
function spawnEdge(r0, r1) {
  const P = G.player, A = edgesNear(P.x, P.z, r1).filter(e => e.L > 26); if (!A.length) return null;
  for (let k = 0; k < 30; k++) { const e = pick(A); if (e.c === 'service' || e.k || Math.random() > e.w / 6.4) continue; const d = e.o || Math.random() < .5 ? 1 : -1, t = rnd(.15, .8) * e.L, q = at(e, d, t), l = lanes(e, d), lk = Math.random(), o = l[Math.min(l.length - 1, lk * l.length | 0)], x = q.x - q.dz * o, z = q.z + q.dx * o, D = hyp(x - P.x, z - P.z); if (D < r0 || D > r1 || !inMap(x, z, 6) || (D < 120 && visible(x, z) && !blocked(G.cam.position.x, G.cam.position.z, x, z)) || G.cars.some(c => hyp(c.x - x, c.z - z) < 11) || hit(x, z, 1)) continue; return { x, z, h: Math.atan2(q.dx, q.dz), nav: { e, d }, lk }; } return null; }
const MIX = ['motor', 'motor', 'sedan', 'sedan', 'klasik', 'klasik', 'taxi', 'sport', 'pickup', 'van', 'sedan', 'klasik', 'van', 'police'];
let spT = 0;
function spawner(dt) {
  spT -= dt; if (spT > 0) return; spT = .25; const P = G.player, kala = G.maxStars ? 1 : SEYREK[G.stars], arac = G.traffic * kala, yaya = G.crowd * kala; G.cam.getWorldDirection(camDir); let tr = 0; // kala: aranırken sokaklar boşalır
  for (const c of [...G.cars]) { const d = hyp(c.x - P.x, c.z - P.z); if (c.keep || c === P.car) continue; if (c.driver === 'npc') tr++; const lim = c.driver === 'cop' ? 260 : c.spot ? 150 : c.driver === 'npc' && tr > arac ? 75 : 190; if (d > lim || ((c.dead || c.sink > 5) && d > 60 && !visible(c.x, c.z))) { if (c.officer) c.officer.remove(); c.remove(); } }
  if (!G.noSpawn) for (let k = 0; k < 2 && tr < arac; k++) { const e = spawnEdge(G.boot ? 25 : 60, 165); if (!e) break; const c = new Car(e.nav.e.w > 5 && e.nav.e.L > 45 && Math.random() < .3 ? (Math.random() < .42 && G.cars.filter(c => c.type === 'otobus').length < 3 ? 'otobus' : 'dolmus') : pick(ready('polis') ? MIX : MIX.slice(0, -1)), e.x, e.z, e.h); c.driver = 'npc'; c.nav = e.nav; c.lk = e.lk; c.vx = Math.sin(e.h) * 8; c.vz = Math.cos(e.h) * 8; tr++; }
  for (const s of world.parking) { if (s.car || s.used) continue; const d = hyp(s.x - P.x, s.z - P.z); if (d < 125 && (d > 60 || G.boot) && G.cars.length < 46 && (!s.oto || G.cars.filter(c => c.spot?.oto).length < 12) && !G.cars.some(c => hyp(c.x - s.x, c.z - s.z) < (s.oto ? 2.4 : 6))) { s.type ||= s.t || pick(MIX.slice(0, 13)); s.color ||= pick(PAINT); const c = new Car(s.type, s.x, s.z, s.h, s.type === 'taxi' || s.t ? null : s.color); c.spot = s; s.car = c; } }
  for (const p of [...G.peds]) if (!p.stay && !p.keep) { const d = hyp(p.x - P.x, p.z - P.z); if (d > 95 || ((p.hp <= 0 || d > 45 && G.peds.length > yaya) && d > 30 && !visible(p.x, p.z))) p.remove(); } for (const p of [...G.cops]) if (hyp(p.x - P.x, p.z - P.z) > 120) p.remove();
  for (let k = 0; k < 8 && G.peds.length < yaya; k++) { const a = Math.random() * 7, r = rnd(G.boot ? 8 : 38, 85), x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; const yp = pedNear(x, z, 16), A = yp.length && Math.random() < .75 ? yp : edgesNear(x, z, 26); if (!A.length) continue; const e = pick(A); if (!e.ped && (e.c === 'service' || e.L < 24 || e.k)) continue; const q0 = proj(e, x, z), q = at(e, 1, clamp(q0.t, 6, e.L - 6)), o = e.ped ? rnd(-2.6, 2.6) : (Math.random() < .5 ? -1 : 1) * (e.w + 1.8), px = q.x - q.dz * o, pz = q.z + q.dx * o; if (!inMap(px, pz, 4) || cls(px, pz) === 0 || hit(px, pz, .5) || (!G.boot && visible(px, pz) && hyp(px - P.x, pz - P.z) < 60 && !blocked(G.cam.position.x, G.cam.position.z, px, pz))) continue; new Ped(px, pz); }
}

/* ================= oyuncu ================= */
const PT = .46, KT = .7, AT = .62, bitti = g => g.tur === 'bomba' ? 'Bomban kalmadı' : g.tur ? 'Roketin kalmadı' : 'Mermin kalmadı', spotOf = p => p.s ? [p.s[0], p.s[1]] : [p.x, p.z];
export function rouse(q) { const i = SITS.indexOf(q); if (i < 0) return null; const p = new Ped(q.s[0] + Math.sin(q.s[2]) * .35, q.s[1] + Math.cos(q.s[2]) * .35, q.o.userData.name); p.h = q.s[2]; drop1(i); return p; }
// görev kişileri vuruşta sendeler ama yaralanmaz, sonra yerine döner
export function shove(p, s, c) { p.home ||= [p.x, p.z]; p.stagger(s, c, 0); G.sfx('thud', p); }
export class Player extends Actor {
  constructor(x, z) { super(OUTFIT.deniz, x, z); this.car = null; this.safe = 0; this.punchT = this.kickT = this.near_ = this.want = this.combo = 0; this.jump = 0; this.jy = 0; this.busy = 0; this.dead = false; this.hurtT = 9; this.guns = { tabanca: { mag: 12, res: 48 }, pompali: { mag: 6, res: 18 }, bomba: { mag: 1, res: 2 } }; this.gun = null; this.cool = this.rel = this.aimT = this.atT = this.jv = 0; this.aiming = this.hav = false; this.uz = null; this.uq = [];
    this.gnd = (a, b) => { const s = Math.sin(this.h), c = Math.cos(this.h), x = this.x + c * a + s * b, z = this.z - s * a + c * b, u = this.uz; if (!u) return Math.max(ground(x, z, this.y), SEA - .9) - this.y; const [lx, lz] = yerel(u, x, z), t = ustY(u.type, lx, lz); return t < 0 ? 0 : clamp(u.y + t - this.y - this.jy, -.2, .2); }; }
  pick(k) { if (k && !this.guns[k] || k === this.gun) return; this.gun = k; this.rel = 0; this.cool = .25; G.sfx('draw', this); }
  cycle(n = 1) { const A = ORDER.filter(k => !k || this.guns[k]), i = A.indexOf(this.gun); this.pick(A[(i + n + A.length) % A.length]); }
  reload() { const a = this.guns[this.gun], g = GUNS[this.gun]; if (!a || this.rel > 0 || a.mag >= g.mag) return; if (!a.res) return G.emit('got', bitti(g)); this.rel = g.rel; if (g.tur !== 'bomba') G.sfx('reload', this); }
  arm(dt, I) {
    const u = this.o.userData, a = this.guns[this.gun], g = GUNS[this.gun], bomba = g?.tur === 'bomba'; this.cool -= dt; if (this.atT > 0) { const t = this.atT; this.atT -= dt; u.atis = this.atT > 0 ? 1 - this.atT / AT : null; if (t > AT * .54 && this.atT <= AT * .54) bombaAt(this); } else u.atis = null; this.aimT -= dt; if (this.rel > 0 && (this.rel -= dt) <= 0 && a) { const n = Math.min(g.mag - a.mag, a.res); a.mag += n; a.res -= n; }
    const ok = g && !this.dead && !(this.down > 0) && this.busy < 0 && (!this.car || g.araba); this.aiming = !!(ok && !this.car && (I.aim || this.aimT > 0));
    if (ok && I.fire && this.cool <= 0 && this.rel <= 0 && (g.auto || !this.held)) { if (!a.mag) { this.held = true; if (a.res) this.reload(); else { G.sfx('empty', this); this.cool = .3; G.emit('got', bitti(g)); } } else if (this.car || Math.abs(angDiff(G.yaw - this.h)) < .6) { a.mag--; this.cool = g.rate; this.held = true; this.aimT = .8; if (bomba) this.atT = AT; else { u.kick = 1; G.kick = (G.kick || 0) + g.kick; shoot(this, g, I.aim); } if (!a.mag && a.res) this.reload(); } else { this.aimT = .8; this.aiming = !this.car; } } if (!I.fire) this.held = false;
    u.gun = bomba && !(a.mag + a.res) && !(this.atT > 0) ? null : this.gun; u.aim = this.aiming && !bomba; u.pitch = G.pitch; u.reload = this.rel > 0 ? 1 - this.rel / g.rel : 0;
  }
  hurt(d) { if (this.dead || G.god) return; this.hp -= d; this.hurtT = 0; G.emit('hurt', d); if (this.hp <= 0) { this.hp = 0; this.end('wasted'); } }
  end(why) { if (this.dead) return; this.dead = true; this.in(); if (why === 'wasted' && !this.car) this.down = 99; G.emit(why); }
  // ayakları yerden kesikken düşmeye hazırlar: yükseklik artık zeminden değil mutlak ölçülür
  in() { this.y += this.jy; this.jy = this.jv = 0; this.hav = false; this.uz = null; }
  knock(vx, vz, dmg) { this.in(); super.knock(vx, vz, 0); if (dmg) this.hurt(dmg); }
  /* arabaların üstü: kaputa zıplanır, oradan tavana yürünür. Ayak yüzeyden .38 m'den aşağıda değilse araba engel değil basamaktır */
  destek() { const g = ground(this.x, this.z, this.y), f = g + this.jy; let b = null, by = g; for (const c of G.cars) { if (c.s.iki || c.sink || Math.abs(c.x - this.x) + Math.abs(c.z - this.z) > c.s.L + c.s.w + 1 || Math.abs(c.y - g) > 3) continue; const [lx, lz] = yerel(c, this.x, this.z), t = ustY(c.type, lx, lz); if (t > 0 && f >= c.y + t - .38 && c.y + t > by) { by = c.y + t; b = c; } } this.ug = by - g; return b; }
  offCars() {
    const f = ground(this.x, this.z, this.y) + this.jy; for (const c of G.cars) {
      if (Math.abs(c.x - this.x) + Math.abs(c.z - this.z) > c.s.L + c.s.w + 2 || Math.abs(c.y - this.y) > 1.6) continue; const [lx, lz] = yerel(c, this.x, this.z), w = c.s.w; if (c.s.iki) { if (this.jy > 1.2) continue; } else { const [z0, z1] = boyut(c.type); if (f >= c.y + ustY(c.type, clamp(lx, .2 - w, w - .2), clamp(lz, z0 + .2, z1 - .2)) - .38) continue; }
      const q = clamp(lz, -c.s.L + .8, c.s.L - .8), ez = lz - q, l = hyp(lx, ez) || .01, R = w + .32; if (l >= R) continue; const s = Math.sin(c.h), k = Math.cos(c.h), nx = (lx * k + ez * s) / l, nz = (ez * k - lx * s) / l; this.x += nx * (R - l); this.z += nz * (R - l); this.bump = { nx, nz };
    }
  }
  // altındaki araba gidince onunla gider; hızlanınca ya da çarpınca savrulur
  tasi() {
    const c = this.uz; if (!c) return; const q = this.uq, a = c.h - q[2], s = Math.sin(a), k = Math.cos(a), dx = this.x - q[0], dz = this.z - q[1], x = c.x + dx * k + dz * s, z = c.z - dx * s + dz * k, dv = hyp(c.vx - q[3], c.vz - q[4]); this.o.position.x += x - this.x; this.o.position.z += z - this.z; this.x = x; this.z = z; this.h += a; this.uq = [c.x, c.z, c.h, c.vx, c.vz];
    if (c.gone) this.uz = null; else if (c.dead || c.speed > 15 || dv > 5) { const v = Math.max(c.speed, dv); this.safe = G.time + 1; this.knock(c.vx * .8, c.vz * .8, 0); this.down = 1.7; this.hurt(v * .9); G.sfx('thud', this); }
  }
  zipla(dt, I) {
    const b = this.destek(), z = this.ug; if (I.jump && !this.hav) { this.jv = 5.6; this.hav = true; this.jy += .01; } else if (!this.hav) { if (this.jy - z > .35) { this.hav = true; this.jv = 0; } else this.jy = this.jy < z ? Math.min(z, this.jy + 5 * dt) : z; }
    if (this.hav) { this.jv -= 15 * dt; this.jy += this.jv * dt; this.o.userData.vy = this.jv; if (this.jy <= z && this.jv <= 0) { if (this.jv < -9) this.hurt((-this.jv - 9) * 4); this.jy = z; this.jv = 0; this.hav = false; this.o.userData.land = .3; G.sfx(b ? 'hit' : 'step', this, b ? .12 : 1); } }
    const u = this.hav ? null : b; if (u !== this.uz) { this.uz = u; if (u) this.uq = [u.x, u.z, u.h, u.vx, u.vz]; }
  }
  // ayaktaki ve oturan insanlar engeldir; hızlı çarparsan karşıdaki sarsılıp geriye sendeler
  offPeople() {
    if (this.jy > .9) return; const it = (x, z, y, p) => { const ex = this.x - x, ez = this.z - z; if (Math.abs(ex) > KISI || Math.abs(ez) > KISI || Math.abs(y - this.y) > 1) return; const l = hyp(ex, ez) || .01; if (l >= KISI) return; const nx = ex / l, nz = ez / l, v = -(nx * this.wx + nz * this.wz) * this.v; const yan = v > .5 ? (nx * this.wz - nz * this.wx > 0 ? 1 : -1) * (KISI - l) * .5 : 0; this.x += nx * (KISI - l) - nz * yan; this.z += nz * (KISI - l) + nx * yan; if (v < 1) return; if (p && v > 1.6 && !(p.stag > 0) && !(p.jt > 0) && !(G.time < p.jcd)) { if (p.stay) p.home ||= [p.x, p.z]; const g = clamp((v - 1.6) / 5.2); p.jostle(-nx, -nz, g); this.o.userData.fl = Math.max(this.o.userData.fl || 0, .25 * g); G.sfx('thud', p, .35 + .4 * g); } this.v *= p ? .55 : .8; };
    for (const A of [G.peds, G.cops]) for (const p of A) if (!(p.down > 0 || p.up > 0)) it(p.x, p.z, p.y, p); for (const q of SITS) it(q.s[0], q.s[1], this.y, null);
  }
  // önünde yerde yatan en yakın kişi (gövdesinin ayaktan başa uzanan çizgisine göre); ölüler sona kalır
  floored() { let b = null, bd = 1.45, bs = 9; const s = Math.sin(this.h), k = Math.cos(this.h); for (const p of [...G.peds, ...G.cops]) { if (p.stay || !(p.down > 0 || p.low) || Math.abs(p.y - this.y) > .8) continue; const a = -Math.sin(p.h), c = -Math.cos(p.h), t = clamp((this.x - p.x) * a + (this.z - p.z) * c, .2, 1.5), dx = p.x + a * t - this.x, dz = p.z + c * t - this.z, d = hyp(dx, dz); const v = d + (p.hp > 0 ? 0 : 2); if (d < 1.45 && v < bs && (d < .6 || (dx * s + dz * k) / d > -.3)) { bs = v; bd = d; b = p; this.ft = t; } } this.fd = bd; return b; }
  // ayakta ya da bankta oturan en uygun hedef: yakınlık ve bakılan yön birlikte tartılır
  target(I) {
    const f = hyp(I.mx, I.mz) > .1 ? Math.atan2(I.mx, I.mz) : this.h; let b = null, bs = 9; const see = (p, x, z, y, far) => { const dx = x - this.x, dz = z - this.z, d = hyp(dx, dz); if (d > far || Math.abs(y - this.y) > .9) return; const a = Math.atan2(dx, dz), c = d < .4 ? 1 : Math.max(Math.cos(a - f), Math.cos(a - this.h), Math.cos(a - G.yaw) - .15); if (d >= 1.5 && c < .45) return; const v = d + (1 - c) * 1.1; if (v < bs && !(d > 1.2 && blocked(this.x, this.z, x, z))) { bs = v; b = p; this.td = d; } };
    for (const A of [G.peds, G.cops]) for (const p of A) if (!(p.down > 0 || p.low)) see(p, p.x, p.z, p.y, p.v > 2 ? 3.6 : 3); for (const q of SITS) see(q, q.s[0], q.s[1], q.o.position.y + .3, 2.4); return b;
  }
  strike(I) { // tıklama: yerdekine tekme, ayaktakine gerekirse bir iki adım atıp yumruk
    const t = this.target(I), fl = this.floored(); if (fl && !(t && (this.td < this.fd + .15 || fl.hp <= 0))) { if (fl.rx > -.9 && !fl.low) return; this.want = 0; this.foe = fl; this.kickT = KT; this.did = false; this.o.userData.kk = this.fd < .5 || Math.random() < .3 ? 1 : 0; G.sfx('swing', this); return; }
    this.want = 0; this.foe = t; if (t && this.td > 1.35) this.near_ = t.v > 2 ? 1 : .5; else this.swing();
  }
  swing() { const u = this.o.userData, p = this.foe, c = this.combo > 0 ? this.cn = (this.cn || 0) + 1 : this.cn = 0; this.near_ = 0; u.pk = p && p.stag > 0 ? c % 2 ? 3 : 2 : c % 2; this.punchT = PT; this.did = false; G.sfx('swing', this); }
  fight(dt, I) {
    const u = this.o.userData; this.want -= dt; this.combo -= dt; if (I.hit && !this.gun) this.want = .4; if (this.gun) this.want = this.near_ = this.combo = 0;
    if (this.want > 0 && !this.hav && !(this.near_ > 0) && this.punchT < PT * .24 && !(this.kickT > .1)) this.strike(I);
    if (this.near_ > 0) { this.near_ -= dt; const p = this.foe, [x, z] = spotOf(p), d = hyp(x - this.x, z - this.z); if (p.gone || p.down > 0) { this.near_ = 0; this.want = Math.max(this.want, .2); } else if (d < 1.25 || this.near_ <= 0) this.swing(); }
    if (this.kickT > 0) this.kicking(dt); else u.kickp = null;
    if (this.punchT > 0) { this.punchT -= dt; if (this.punchT < PT * .6 && !this.did) { this.did = true; this.land(); } this.combo = 1.3; }
    u.punch = this.punchT > 0 ? 1 - this.punchT / PT : null; u.guard = this.combo > 0 && this.v < 4;
  }
  land() {
    let p = this.foe; if (!p || p.gone || p.down > 0 || p.o && !p.o.parent) return; const [x, z] = spotOf(p), dx = x - this.x, dz = z - this.z, d = hyp(dx, dz); if (d > (p.s ? 2.3 : 1.75)) return; if (p.s) p = rouse(p); if (!p) return;
    const s = Math.sin(this.h), k = Math.cos(this.h), u = this.o.userData; if (p.stay) { shove(p, s, k); G.shake = Math.max(G.shake, .07); scare(this.x, this.z, 14); return; } if (p.stag > 0) { p.hp = Math.max(0, p.hp - 24); p.o.userData.fl = 1.5; p.sx = s; p.sz = k; p.topple(); } else p.stagger(s, k, 24, u.pk === 2 ? -1 : u.pk === 1 ? .5 : 0); G.sfx('thud', p); G.shake = Math.max(G.shake, .07); const cop = G.cops.includes(p); crime(!p.hp ? cop ? 50 : 38 : cop ? 40 : 12, cop); scare(this.x, this.z, 14);
  }
  // dövüşürken hedefe döner, aradaki uzaklığı vuruşa göre ayarlar
  footwork(dt) {
    const p = this.foe, k = this.kickT > 0; if (!p || p.gone || !(k || this.near_ > 0 || this.punchT > PT * .3)) return null; let [x, z] = spotOf(p); if (k) { x -= Math.sin(p.h) * this.ft; z -= Math.cos(p.h) * this.ft; } const dx = x - this.x, dz = z - this.z, d = hyp(dx, dz); if (d < .05) return this.h;
    if (!(this.near_ > 0) && (k ? this.kickT > KT * .55 : !this.did)) { const g = d - (k ? this.o.userData.kk ? .42 : .62 : .92), m = clamp(g, -2.2 * dt, 3.6 * dt); if (Math.abs(g) < 1) { this.x += dx / d * m; this.z += dz / d * m; } } return Math.atan2(dx, dz);
  }
  kicking(dt) {
    this.kickT -= dt; const u = this.o.userData, p = this.foe; u.kickp = this.kickT > 0 ? 1 - this.kickT / KT : null; if (this.kickT > KT * .54 || this.did || !p) return; this.did = true; if (p.gone) return; if (p.low) p.sink(); if (!(p.down > 0)) return; const s = Math.sin(this.h), k = Math.cos(this.h), was = p.hp > 0; p.hp = Math.max(0, p.hp - 26); p.down = Math.max(p.down, 5); const died = was && !p.hp; p.soft = true; p.kx = s * 1.1; p.kz = k * 1.1; p.o.userData.fl = 1.4; p.o.userData.jolt = 1; G.sfx('thud', p); G.shake = Math.max(G.shake, .12); if (was) { const cop = G.cops.includes(p); crime(died ? cop ? 50 : 38 : cop ? 40 : 12, cop); scare(this.x, this.z, 14); }
  }
  near() { let b = null, bd = 9; for (const c of G.cars) { if (c.dead || c.burn || c.sink || c.lock) continue; const s = Math.sin(c.h), k = Math.cos(c.h), dx = this.x - c.x, dz = this.z - c.z, f = clamp(dx * s + dz * k, -c.s.L, c.s.L), d = hyp(dx - s * f, dz - k * f); if (d < 2.9 && d < bd && c.speed < 6) { bd = d; b = c; } } return b; }
  enter(c) {
    this.in(); this.y = c.y; const dr = c.driver, off = c.officer; if (c.olu) { const p = spawnPed(c.x + Math.cos(c.h) * 1.9, c.z - Math.sin(c.h) * 1.9, c.olu, 0, c.y); c.olu = null; c.unseat(); p.knock(Math.cos(c.h), -Math.sin(c.h), 999); p.hp = 0; } if (dr === 'npc' || dr === 'cop') { const p = spawnPed(c.x + Math.cos(c.h) * 1.9, c.z - Math.sin(c.h) * 1.9, polisMi(c) ? OUTFIT.polis : c.sat?.userData.name, 0, c.y); c.unseat(); p.down = 1.2; p.vy = 1; p.rx = -.8; p.flee = 9; p.from = this; crime(polisMi(c) ? 45 : 22); scare(c.x, c.z, 18); G.sfx('scream', p); } else if (polisMi(c)) crime(40, true); else if (c.spot && !c.keep && Math.random() < .3) { crime(12); G.sfx('alarm', c); }
    if (off) c.officer = null; c.ekip = 0; c.driver = 'player'; c.yat = 0; c.thr = c.steer = 0; c.panic = 0; this.car = c; if (c.spot) { c.spot.used = true; c.spot = null; } this.busy = .35; this.v = 0; G.sfx('door', c); G.emit('enter', c);
  }
  leave(force) { const c = this.car; if (!c || (!force && c.speed > 9)) return; const k = Math.cos(c.h), s = Math.sin(c.h); let done = false; for (const q of [1, -1]) { const x = c.x + k * q * (c.s.w + .6), z = c.z - s * q * (c.s.w + .6); if (!hit(x, z, .35, c.y)) { this.x = x; this.z = z; done = true; break; } } if (!done) { this.x = c.x - s * (c.s.L + .7); this.z = c.z - k * (c.s.L + .7); } c.driver = null; c.thr = c.steer = 0; c.hb = false; this.car = null; if (c.s.iki && c.speed > 4) c.yat ||= pick([-1, 1]); c.unseat(); this.h = c.h; this.y = Math.max(ground(this.x, this.z, c.y), SEA - .9); this.o.visible = true; this.busy = .3; this.safe = G.time + .8; G.sfx('door', this); G.emit('exit', c); }
  step(dt, I) {
    this.busy -= dt; this.hurtT += dt; this.arm(dt, I); if (this.hurtT > 6 && this.hp < 60 && !this.dead) this.hp = Math.min(60, this.hp + dt * 5);
    if (this.car) { const c = this.car; if (!this.dead) { c.thr = I.thr; c.steer = I.steer; c.hb = I.jump; if (I.use && this.busy < 0) this.leave(); } else { c.thr = 0; c.hb = true; } if (c.sink > 1.4 || (c.burn && c.burn < .8 && !this.dead && G.time > this.safe)) this.leave(true); this.x = c.x; this.z = c.z; this.y = c.y; this.h = c.h; return; }
    if (this.down > 0) { this.tick(dt); return; } if (this.dead) { this.move(0, 0, 0, dt); this.tick(dt); return; }
    const m = Math.min(1, hyp(I.mx, I.mz)), sw = false, aim = this.aiming && !sw, sp = m > .1 ? (sw ? 2.6 : aim ? (I.aim ? 2.5 : 3.4) : I.run ? 7.2 : 3.6) * (m > .8 ? 1 : m) : 0; const fw = this.gun ? null : this.footwork(dt); const q = this.foe, ko = this.punchT > 0 && !this.did && q && !q.gone && q.v > 2 && hyp(q.x - this.x, q.z - this.z) > .95; if ((this.near_ > 0 || ko) && fw != null) this.move(Math.sin(fw), Math.cos(fw), q.v > 2 ? 7.6 : 6.4, dt, fw); else this.move(I.mx, I.mz, this.kickT > 0 ? 0 : this.punchT > 0 ? sp * .3 : sp, dt, aim ? G.yaw : fw);
    this.offCars(); this.offPeople(); this.zipla(dt, I);
    this.fight(dt, I); this.tick(dt, sw ? 'swim' : this.hav ? 'air' : 'walk'); this.o.position.y += this.jy; if (I.use && this.busy < 0) { const c = this.near(); if (c) this.enter(c); }
  }
}

/* ================= döngü ================= */
export function init(scene, cam) {
  G.scene = scene; G.cam = cam; initFx(scene); setHooks({ puff, sfx: (...a) => G.sfx(...a) }); G.on('repaint', fix); initGuns(scene);
  heli = { o: heliModel(), on: false, hp: HELI, yok: 0, dus: 0 }; heli.o.rotation.order = 'YXZ'; heli.o.visible = false; scene.add(heli.o); G.heli = heli; const cg = new T.CylinderGeometry(.25, 5, 1, 20, 1, true); cg.translate(0, -.5, 0); cg.rotateX(-PI / 2); cone = new T.Mesh(cg, new T.MeshBasicMaterial({ color: '#dfeaff', transparent: true, opacity: .1, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, fog: false })); cone.visible = false; scene.add(cone); cone.pool = new T.Mesh(new T.PlaneGeometry(14, 14), new T.MeshBasicMaterial({ map: world.glow, color: '#dfeaff', transparent: true, opacity: .7, depthWrite: false, blending: T.AdditiveBlending, fog: false })); cone.pool.rotation.x = -PI / 2; cone.pool.visible = false; scene.add(cone.pool);
}
// yayalar birbirinin içinden geçmez: karşılaşınca sağa kayarak yol verirler
function aralik() { const A = G.peds; for (let i = 0; i < A.length; i++) { const p = A[i]; if (p.down > 0) continue; for (let j = i + 1; j < A.length; j++) { const q = A[j], x = q.x - p.x, z = q.z - p.z; if (x > .5 || x < -.5 || z > .5 || z < -.5 || q.down > 0 || Math.abs(p.y - q.y) > 1) continue; const l = hyp(x, z) || .01; if (l >= .5) continue; const d = (.5 - l) * .5, nx = x / l, nz = z / l, m = (o, s) => { if (o.stay) return; o.x += s * (nx * d - nz * d * .6); o.z += s * (nz * d + nx * d * .6); }; m(p, -1); m(q, 1); } } }
export function boot() { G.boot = true; for (let i = 0; i < 16; i++) { spT = 0; spawner(1); } G.boot = false; }
export function step(dt, I) {
  G.time += dt; G.dt = dt; spawner(dt); G.player.step(dt, I);
  for (const c of [...G.cars]) { if (c.driver === 'npc' && !c.ai) trafficAI(c, dt); else if (c.driver === 'cop') chaseAI(c, dt); else if (c.ai && c.driver) c.ai(c, dt); if (c.burn > 0) { c.burn -= dt; if (Math.random() < dt * 40) puff(c.x + Math.sin(c.h) * (c.s.iki ? .1 : 1.3), c.y + (c.s.iki ? .6 : 1), c.z + Math.cos(c.h) * (c.s.iki ? .1 : 1.3), { l: .6, r: .9, up: 2.4, c: [1, rnd(.4, .7), .1], a: .9 }); if (c.burn <= 0) { c.explode(); } } if ((c.hp < 35 || c.dead) && !c.sink && Math.random() < dt * (c.dead ? 6 : 12)) puff(c.x + Math.sin(c.h) * (c.s.iki ? .1 : 1.4), c.y + .9, c.z + Math.cos(c.h) * (c.s.iki ? .1 : 1.4), { l: 1.6, r: .7, up: 1.8, a: .45, c: c.hp < 15 ? [.1, .1, .1] : [.5, .5, .5] }); c.step(dt); c.sit(dt); if (c.dmg) hinge(c, dt, c.o.visible && c.o.userData.near); }
  carPairs(); stepLoose(dt, G.player); { const P = G.player, c = P.car; if (c) { P.x = c.x; P.z = c.z; P.y = c.y; P.h = c.h; c.o.position.x = c.x; c.o.position.z = c.z; } else P.tasi(); } runOver(); for (const p of [...G.peds]) p.step(dt); for (const p of [...G.cops]) p.step(dt); aralik(); police(dt); sitters(dt); fxStep(dt); stepGuns(dt); stepPat(dt); G.shake = Math.max(0, G.shake - dt * 1.6);
}
export function clearPolice() { setStars(0); for (const c of [...G.cops]) c.remove(); for (const c of [...G.cars]) if (polisMi(c) && c !== G.player.car) c.remove(); G.bust = 0; heli.on = false; heli.dus = heli.yok = 0; heli.hp = HELI; }
