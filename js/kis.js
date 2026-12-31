// Kış modu: bütün yüzeylere tek yerden kar, havada yağan kar. Kapalıyken yüzeylerde yalnız bir uniform karşılaştırması kalır.
import { T } from './util.js';
// x: kar açık mı; değer paylaşılan düz nesne olduğu için bütün malzemeler aynı nesneyi okur (UniformsUtils düz nesneyi kopyalamaz)
export const KAR = { x: 0, y: 0 };
/* KAR türü malzemenin defines alanında durur: 0 üste bakan her yer (varsayılan), 1 kar tutmaz, 2 araç yolu, 3 tekerlek izi, 4 araba kaportası,
   5 kaldırım ve yaya yolu, 6 ağaç dalı, 7 uzak zemin resmi, 8 su (donar), 9 yol çizgisi */
export const kar = (m, tur) => { m.defines.KAR = tur; return m; };
for (const k of ['standard', 'physical']) T.ShaderLib[k].uniforms.kar = { value: KAR };
T.ShaderChunk.lights_physical_pars_fragment = `#ifndef KAR
#define KAR 0
#endif
#ifndef KARU
uniform vec2 kar;
#endif
float karS=0.;
float karH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float karN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(karH(i),karH(i+vec2(1.,0.)),f.x),mix(karH(i+vec2(0.,1.)),karH(i+vec2(1.,1.)),f.x),f.y);}
` + T.ShaderChunk.lights_physical_pars_fragment;
T.ShaderChunk.lights_physical_fragment = `#if KAR != 1
if(kar.x>.5){vec3 kw=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;float up=dot(viewMatrix[1].xyz,nonPerturbedNormal);vec3 kc=vec3(.82,.86,.92);float kr=.8;
#if KAR == 4
karS=gl_FrontFacing?smoothstep(.86,.985,up+(karN(vO.xz*7.)-.5)*.1)*.92*(1.-cGlass):0.;
#elif KAR == 6
karS=smoothstep(-.1,.75,up)*.55;
#elif KAR == 7
karS=smoothstep(.15,.24,dot(diffuseColor.rgb,vec3(.3,.6,.1)))*.94;
#elif KAR == 3
diffuseColor.a=min(1.,diffuseColor.a*2.3);diffuseColor.rgb=vec3(.035,.037,.04);roughnessFactor=.38;
#else
float n=karN(kw.xz*.45)*.6+karN(kw.xz*2.3)*.4;
#if KAR == 0
karS=smoothstep(.42,.78,up+(n-.5)*.3);kc*=.94+.1*n;
#elif KAR == 2
karS=(.2+.62*smoothstep(.36,.66,n))*smoothstep(.5,.8,up);kc*=.66;diffuseColor.rgb*=.62;roughnessFactor*=.62;
#elif KAR == 5
karS=(.66+.3*smoothstep(.3,.6,n))*smoothstep(.5,.8,up);kc*=.93;
#elif KAR == 8
karS=.5+.45*smoothstep(.35,.7,n);kc=vec3(.6,.7,.77);kr=.28;
#elif KAR == 9
diffuseColor.a*=1.-.85*smoothstep(.36,.62,n);
#endif
#endif
diffuseColor.rgb=mix(diffuseColor.rgb,kc,karS);roughnessFactor=mix(roughnessFactor,kr,karS);metalnessFactor*=1.-karS;normal=normalize(mix(normal,nonPerturbedNormal,karS*.6));}
#endif
` + T.ShaderChunk.lights_physical_fragment + `
#if defined(USE_CLEARCOAT) && KAR == 4
material.clearcoat*=1.-karS;
#endif
`;

/* yağan kar: kamerayı saran 28 m'lik kutu; taneler ekran kartında düşer, işlemciye yük binmez */
const KUTU = 28, ADET = [2400, 5000, 8000];
export function makeYagis(scene) {
  const n = ADET[2], p = new Float32Array(n * 3), s = new Float32Array(n), g = new T.BufferGeometry(); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = Math.random() * KUTU; s[i] = Math.random(); }
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('s', new T.BufferAttribute(s, 1));
  const u = { ce: { value: new T.Vector3() }, t: { value: 0 }, k: { value: 600 } }, m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
    vertexShader: `attribute float s;uniform vec3 ce;uniform float t,k;varying float a;void main(){vec3 q=position;q.y-=t*(1.3+s*1.1);q.x+=t*.7+sin(t*.9+s*40.)*.5;q.z+=t*.35+cos(t*.7+s*70.)*.5;
q=mod(q-ce,${KUTU}.)-${KUTU / 2}.;float d=length(q);vec4 v=viewMatrix*vec4(q+ce,1.);gl_Position=projectionMatrix*v;float z=max(-v.z,.1),px=(.04+.05*s)*k/z;gl_PointSize=clamp(px,2.,20.);a=smoothstep(${KUTU / 2}.,${KUTU / 2 - 8}.,d)*smoothstep(.6,1.8,z)*min(1.,.45+px*.3);}`,
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.93,.95,.98),a*smoothstep(.5,.2,d)*.95);\n#include <colorspace_fragment>\n}' }));
  m.frustumCulled = false; m.renderOrder = 4; m.visible = false; scene.add(m);
  // on: açık havada mı; yol altındayken ya da kış kapalıyken hiç çizilmez
  return (cam, t, level, h, on) => { m.visible = on; if (!on) return; u.ce.value.copy(cam.position); u.t.value = t % 3600; u.k.value = h / 2 / Math.tan(cam.fov * Math.PI / 360); g.setDrawRange(0, ADET[level]); };
}
