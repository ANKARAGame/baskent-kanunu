// Ses: motor, siren, efektler, üç radyo kanalı ve menü müziği; hepsi WebAudio ile üretilir
import { clamp, hyp, damp } from './util.js';
import { G } from './sim.js';
// ana: genel ses; out: oyunun bütün sesleri; mm: menü müziği. Menüde out kısılır, mm açılır.
let A, ana, out, mm, mms, mus, noise, eng, sir, skd, wave, rot;
export const radio = { i: 0, names: ['Başkent FM 94.2', 'Meyhane FM', 'Bozkır 88', 'Radyo kapalı'], on: false };
export let muted = false;
export function setMute(v) { muted = v; if (ana) ana.gain.value = v ? 0 : .8; }
const gain = (v, to = out) => { const g = A.createGain(); g.gain.value = v; g.connect(to); return g; };
export function start() {
  if (A) { if (A.state !== 'running') A.resume(); return; } try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = A.createDynamicsCompressor(); comp.connect(A.destination); ana = gain(muted ? 0 : .8, comp); out = gain(0, ana); mus = gain(0);
  { mm = gain(0, ana); mms = A.createBiquadFilter(); mms.type = 'lowpass'; mms.frequency.value = 2400; mms.connect(mm); const d = A.createDelay(1), f = gain(.38, d), w = gain(.3, mm); d.delayTime.value = .47; mms.connect(d); d.connect(f); d.connect(w); }
  noise = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const osc = (type, f, to) => { const o = A.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; }, loop = (f, q, g, type = 'bandpass') => { const s = A.createBufferSource(); s.buffer = noise; s.loop = true; const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const v = gain(g); s.connect(b); b.connect(v); s.start(); return { v, b }; };
  { const v = gain(0), f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; f.connect(v); const m = gain(.35, f); eng = { v, f, a: osc('sawtooth', 60, f), b: osc('square', 30, m) }; } { const v = gain(0), f = A.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = .7; f.connect(v); sir = { v, o: osc('sawtooth', 700, f) }; }
  skd = loop(1700, 3, 0); wave = loop(420, .4, 0, 'lowpass'); rot = loop(130, 1.2, 0, 'lowpass');
}
const env = (g, t, a, v, d) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
function tone(f, t, d, v, type = 'sine', to = out, f2, cut) { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); env(g, t, .006, v, d); let n = o; if (cut) { const b = A.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = cut; o.connect(b); n = b; } n.connect(g); g.connect(to); o.start(t); o.stop(t + d + .05); }
function hiss(t, d, v, f, type = 'highpass', to = out, q = .7) { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; env(g, t, .003, v, d); s.connect(b); b.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + d + .05); }
let lastHit = 0;
G.sfx = (k, src, p = 1) => {
  if (!A || muted) return; const t = A.currentTime, P = G.player, v = src?.x != null ? clamp(1 - hyp(src.x - P.x, src.z - P.z) / 70) ** 2 : 1; if (v < .02) return;
  if (k === 'hit') { if (t - lastHit < .06) return; lastHit = t; hiss(t, .12 + p * .3, .5 * v * p + .05, 900, 'lowpass'); tone(110 + Math.random() * 60, t, .15, .4 * v * p, 'square', out, 45, 500); if (p > .45) hiss(t + .03, .35, .16 * v, 4200); }
  else if (k === 'boom') { hiss(t, 1.6, 1.3 * v, 500, 'lowpass'); tone(90, t, 1, 1 * v, 'sine', out, 28); } else if (k === 'shot') { hiss(t, .1 + p * .07, (.42 + p * .2) * v, 1900 / Math.sqrt(p), 'lowpass'); hiss(t, .03, .3 * v, 3200); tone(230 / p, t, .07 + p * .04, .34 * v, 'square', out, 55); hiss(t + .06, .5 * p, .07 * v * p, 500, 'lowpass'); } else if (k === 'reload') { for (const [d, f] of [[0, 1900], [.32, 1300], [.62, 2300]]) { hiss(t + d, .045, .22 * v, f, 'bandpass', out, 3); tone(f / 6, t + d, .03, .08 * v, 'square', out, null, 1500); } } else if (k === 'cam') { hiss(t, .1 + p * .25, (.12 + p * .2) * v, 5200); if (p > .5) for (let i = 0; i < 5; i++) tone(2400 + Math.random() * 2600, t + .03 + Math.random() * .25, .08, .05 * v, 'triangle'); } else if (k === 'roket') { hiss(t, .9, .7 * v, 900, 'bandpass', out, .5); hiss(t, .18, .6 * v, 400, 'lowpass'); } else if (k === 'sek') { tone(900, t, .05, .12 * v, 'triangle', out, 500); hiss(t, .04, .12 * v, 1400, 'bandpass'); } else if (k === 'empty') hiss(t, .03, .2, 2600, 'bandpass', out, 4); else if (k === 'draw') { hiss(t, .07, .1, 1500, 'bandpass'); hiss(t + .09, .03, .14, 2400, 'bandpass', out, 4); } else if (k === 'tink') tone(1800 + Math.random() * 900, t, .09, .1 * v, 'triangle', out, 900); else if (k === 'step') hiss(t, .06, .1 * v * p, 420, 'lowpass'); else if (k === 'thud') { tone(95, t, .16, .6 * v * p, 'sine', out, 45); hiss(t, .07, .2 * v * p, 600, 'lowpass'); }
  else if (k === 'swing') hiss(t, .13, .16, 900, 'bandpass'); else if (k === 'door') { tone(130, t, .09, .35 * v, 'square', out, 70, 500); hiss(t, .05, .2 * v, 1800, 'lowpass'); } else if (k === 'land') { hiss(t, .2, .5 * v, 380, 'lowpass'); } else if (k === 'splash') hiss(t, 1.1, .6 * v, 900, 'bandpass'); else if (k === 'spray') hiss(t, 1.1, .25, 3500);
  else if (k === 'horn') { for (const f of [392, 494]) tone(f, t, .45, .1 * v, 'sawtooth', out, null, 1600); } else if (k === 'alarm') for (let i = 0; i < 8; i++) { tone(880, t + i * .4, .16, .1 * v, 'square', out, null, 2500); tone(660, t + i * .4 + .2, .16, .1 * v, 'square', out, null, 2500); }
  else if (k === 'scream') tone(620, t, .35, .12 * v, 'sawtooth', out, 380, 1500); else if (k === 'star') { tone(520, t, .1, .15, 'square', out, null, 1800); tone(780, t + .1, .18, .15, 'square', out, null, 1800); } else if (k === 'cash') { tone(1320, t, .09, .18); tone(1760, t + .08, .3, .18); } else if (k === 'beep') tone(660, t, .16, .2, 'square', out, null, 2000); else if (k === 'go') tone(1320, t, .5, .2, 'square', out, null, 2500);
  else if (k === 'win') [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { tone(f, t + i * .13, .35, .16, 'triangle'); tone(f / 2, t + i * .13, .3, .1, 'sawtooth', out, null, 900); });
};
/* radyo sıralayıcı */
const hz = n => 440 * 2 ** ((n - 69) / 12); let nt = 0, st = 0;
function seq(ch, s, t, q) {
  const b = s >> 4, k = s & 15;
  if (ch === 0) { const r = [45, 41, 48, 43][b % 4]; if (k % 4 === 0) tone(120, t, .16, .5, 'sine', mus, 45); if (k % 8 === 4) hiss(t, .16, .22, 1500, 'highpass', mus); if (k % 2 === 1) hiss(t, .04, .08, 7000, 'highpass', mus); if (k % 2 === 0) tone(hz(r - 12 + (k % 8 === 6 ? 12 : 0)), t, q * 1.8, .22, 'sawtooth', mus, null, 420); const ch = [0, 4, 7, 11].map(x => r + 12 + (r === 45 && x === 4 ? 3 : r === 45 && x === 11 ? 10 : x)); tone(hz(ch[[0, 2, 1, 3, 2, 1, 3, 2][k % 8]] + 12), t, .22, .07, 'square', mus, null, 2200); if (k === 0) for (const n of ch) tone(hz(n), t, q * 15, .045, 'sawtooth', mus, null, 900); if (b % 8 > 3) { const m = [76, 0, 0, 74, 0, 0, 72, 0, 71, 0, 72, 0, 69, 0, 0, 0][k]; if (m) tone(hz(m + (b % 2 ? 0 : -2)), t, .4, .09, 'triangle', mus); } }
  else if (ch === 1) { const D = 'D..T..T.D...T.kk'[k]; if (D === 'D') tone(105, t, .22, .6, 'sine', mus, 60); if (D === 'T') hiss(t, .06, .3, 2600, 'bandpass', mus, 2); if (D === 'k') hiss(t, .04, .16, 3400, 'bandpass', mus, 2); const Hc = [62, 63, 66, 67, 69, 70, 72, 74], L = [[4, 3, 2, 3, 2, 1, 0, -1], [0, 2, 3, 4, 3, 2, 1, -1], [4, 5, 4, 3, 4, 3, 2, -1], [7, 6, 5, 4, 5, 4, 3, 4]][(b >> 1) % 4]; if (k % 2 === 0) { const n = L[(k >> 1)]; if (n >= 0) { tone(hz(Hc[n]), t, .32, .16, 'sawtooth', mus, null, 1700); tone(hz(Hc[n]) * 1.004, t + .012, .28, .1, 'sawtooth', mus, null, 1900); } } if (k === 0) tone(hz(38), t, q * 14, .18, 'triangle', mus); }
  else { const r = [38, 38, 34, 36][b % 4], sw = k % 2 ? q * .3 : 0; t += sw; if ([0, 7, 10].includes(k)) tone(100, t, .25, .65, 'sine', mus, 38); if (k === 4 || k === 12) hiss(t, .2, .3, 1300, 'bandpass', mus); if (k % 2 === 0) hiss(t, .03, .08, 8000, 'highpass', mus); if (k === 0 || k === 10) tone(hz(r), t, .5, .3, 'triangle', mus); if (k === 0) for (const x of [12, 15, 19, 22, 26]) tone(hz(r + 12 + x), t, q * 12, .05, 'triangle', mus); const m = [0, 0, 0, 74, 0, 72, 0, 0, 69, 0, 0, 67, 0, 0, 65, 0][k]; if (m && b % 2) tone(hz(m), t, .5, .08, 'sine', mus); }
}
// menü müziği: ağır tempolu, davulsuz; uzun akorlar ve seyrek tuşlu bir ezgi (ölçü 5 saniye)
const MQ = 5 / 8; let mt = 0, mi = 0;
function pad(f, t, d, v) { const o = A.createOscillator(), g = A.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .35); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); g.connect(mms); o.start(t); o.stop(t + d + .05); }
function menuSeq(s, t) {
  const b = s >> 3, k = s & 7, C = [[45, 60, 64, 67], [41, 60, 64, 69], [48, 59, 64, 67], [43, 59, 62, 69]][b % 4];
  if (k === 0) { for (const n of C.slice(1)) pad(hz(n), t, 6.4, .05); pad(hz(C[0]), t, 6, .11); }
  const n = [C[1], 0, C[2], 0, C[3], 0, C[2], 0][k]; if (n) tone(hz(n + 12), t, 1.6, .035, 'sine', mms);
  const e = [[76, 0, 0, 74, 72, 0, 0, 0], [69, 0, 0, 0, 72, 0, 0, 0], [74, 0, 0, 72, 71, 0, 67, 0], [69, 0, 0, 0, 0, 0, 0, 0]][b % 4][k]; if (e && b % 8 > 1) { tone(hz(e), t + .02, 2.4, .1, 'sine', mms); tone(hz(e) * 2, t + .02, .9, .018, 'sine', mms); }
}
// sekme arkadayken her şey susar
export function sus(v) { if (A) v ? A.suspend() : A.resume(); }
export function step(dt, state) {
  if (!A) return; const menu = state === 'menu' || state === 'pause', playing = state === 'play', P = G.player, c = P.car, t = A.currentTime, set = (p, v, k = .06) => p.setTargetAtTime(v, t, k); const live = playing && !muted;
  set(out.gain, menu ? 0 : 1, .05); set(mm.gain, menu ? .7 : 0, menu ? .5 : .12); if (menu && !muted) { if (mt < t) mt = t + .1; while (mt < t + 1.2) { menuSeq(mi++, mt); mt += MQ; } }
  if (c && live && !c.sink && !c.dead) { const s = Math.abs(c.vf) / c.s.vmax * 5, g = Math.min(4, Math.floor(s)), r = .32 + (s - g) * .68, th = Math.abs(c.thr), f = c.s.iki ? 68 + r * 190 + g * 10 : 42 + r * (c.type === 'sport' ? 120 : 88) + g * 6; set(eng.a.frequency, f); set(eng.b.frequency, f / 2); set(eng.f.frequency, (c.s.iki ? 420 : 260) + r * 700 + th * 600); set(eng.v.gain, .07 + th * .07 + r * .03); set(skd.v.gain, (c.slip || 0) * .16); } else { set(eng.v.gain, 0); set(skd.v.gain, 0); }
  let sd = 1e9; if (live) for (const q of G.cars) if (q.driver === 'cop' && !q.dead) sd = Math.min(sd, hyp(q.x - P.x, q.z - P.z)); set(sir.v.gain, sd < 160 ? .13 * (1 - sd / 160) ** 1.5 : 0, .1); if (sd < 160) { const w = t % 8 < 5 ? .5 + .5 * Math.sin(t * 1.9) : (t * 5 % 1); set(sir.o.frequency, 620 + w * 760, .02); }
  set(wave.v.gain, live ? .12 * clamp(1 - (P.x + 30) / 90) * (.7 + .3 * Math.sin(t * .7)) : 0, .3); const h = G.heli; set(rot.v.gain, live && h?.on ? (.35 + .3 * Math.sin(t * 75)) * clamp(1 - h.o.position.distanceTo(P.o.position) / 160) * 1.6 : 0, .01);
  const on = c && live && radio.i < 3; set(mus.gain, on ? .42 : 0, .12); if (on) { const q = [60 / 104 / 4, 60 / 98 / 4, 60 / 84 / 4][radio.i]; if (nt < t) nt = t + .05; while (nt < t + .25) { seq(radio.i, st++, nt, q); nt += q; } }
}
export function honk() { G.sfx('horn', G.player); }
