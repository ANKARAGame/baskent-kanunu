// Görüntü zinciri: HDR sahne, köşe gölgesi (SSAO), ışıma, güneş huzmesi, renk düzeltme
import { T } from './util.js';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const fs = (body, un) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + body, uniforms: un, depthTest: false, depthWrite: false });
/* DENEME: seçenekler (gi seken ışık, temas ince gölge, yansi camda sokak yansıması, hava güneşli pus). ince: Düşük ve Orta'da ışıma ve huzme olmadan */
export const DEN = { gi: 0, temas: 0, yansi: 0, hava: 0, ince: 0, isimaYok: 0, probeYok: 0, cimYok: 0, aoYok: 0 };
export function makePost(renderer) {
  const HF = T.HalfFloatType, rt = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: HF, depthBuffer: false, ...o }), N = 5;
  const main = new T.WebGLRenderTarget(4, 4, { type: HF, samples: 4 }); main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const aoA = rt({ type: T.UnsignedByteType }), aoB = rt({ type: T.UnsignedByteType }), dn = Array.from({ length: N }, () => rt()), up = Array.from({ length: N - 1 }, () => rt()), sh = rt();
  const giK = rt(), giA = rt(), giB = rt(), teA = rt({ type: T.UnsignedByteType }), teB = rt({ type: T.UnsignedByteType }), yaA = rt(), yaB = rt(), bos = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); bos.needsUpdate = true;
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
  const V2 = () => new T.Vector2(), DEP = 'uniform sampler2D dep;uniform float near,far;float lin(vec2 p){float z=texture2D(dep,p).x;return near*far/(far-z*(far-near));}';
  const ao = fs(DEP + `uniform vec2 px,tf;vec3 pos(vec2 p){p=(floor(p/px+.25)+.5)*px;float z=lin(p);return vec3((p*2.-1.)*tf*z,-z);}
void main(){float z0=lin(u);if(z0>170.){gl_FragColor=vec4(1.);return;}vec3 P=pos(u);vec3 a=pos(u+vec2(px.x,0.))-P,b=P-pos(u-vec2(px.x,0.)),c=pos(u+vec2(0.,px.y))-P,d=P-pos(u-vec2(0.,px.y));
vec3 dx=abs(a.z)<abs(b.z)?a:b,dy=abs(c.z)<abs(d.z)?c:d;vec3 n=normalize(cross(dx,dy));vec2 m=floor(mod(gl_FragCoord.xy,4.));float j=(mod((m.x+m.y*4.)*7.,16.)+.5)/16.;
float s=0.;float R=1.5;vec2 r=R/(tf*z0)*.5;r=min(r,vec2(.12));for(int i=0;i<14;i++){float f=(float(i)+j)/14.,t=float(i)*2.39996+j*6.2832;vec3 q=pos(u+vec2(cos(t),sin(t))*r*sqrt(f))-P;float l=dot(q,q);s+=max(0.,dot(q,n)-.03-z0*.0016)/(l+.06)*smoothstep(R*R*1.6,0.,l);}
gl_FragColor=vec4(vec3(max(1.-s*.13,.5)),1.);}`, { dep: { value: main.depthTexture }, near: { value: 1 }, far: { value: 1 }, px: { value: V2() }, tf: { value: V2() } });
  const blur = fs(DEP + `uniform sampler2D t;uniform vec2 px;void main(){float z=lin(u),s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 p=u+(vec2(x,y)+.5)*px;float k=max(.001,1.-abs(lin(p)-z)/(.04*z+.05));s+=texture2D(t,p).x*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`, { dep: { value: main.depthTexture }, near: ao.uniforms.near, far: ao.uniforms.far, t: { value: null }, px: { value: V2() } });
  const down = fs(`uniform sampler2D t;uniform vec2 px;uniform float first;vec3 g(vec2 o){vec3 c=min(texture2D(t,u+o*px).rgb,vec3(24.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.2,l);c/=1.+l*.06;}return c;}
void main(){vec3 c=g(vec2(0.))*.25+(g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.125+(g(vec2(2.,0.))+g(vec2(-2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.0625;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: V2() }, first: { value: 0 } });
  const upm = fs(`uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=texture2D(t,u).rgb*.25;for(int i=0;i<4;i++){float a=float(i)*1.5708;c+=texture2D(t,u+vec2(cos(a),sin(a))*px).rgb*.125+texture2D(t,u+vec2(cos(a+.785),sin(a+.785))*px*1.4).rgb*.0625;}gl_FragColor=vec4(texture2D(b,u).rgb+c*.85,1.);}`, { t: { value: null }, b: { value: null }, px: { value: V2() } });
  const shaft = fs(`uniform sampler2D t,dep;uniform vec2 sun;uniform float k;void main(){vec2 d=(sun-u)/28.;vec2 p=u+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);vec3 c=vec3(0.);float w=1.;for(int i=0;i<28;i++){if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.)c+=min(texture2D(t,p).rgb,vec3(2.5))*step(.99999,texture2D(dep,p).x)*w;w*=.95;p+=d;}gl_FragColor=vec4(c/28.*k,1.);}`, { t: { value: null }, dep: { value: main.depthTexture }, sun: { value: V2() }, k: { value: 0 } });
  const ORTAK = DEP + `uniform vec2 px,tf;vec3 pos(vec2 p){float z=lin(p);return vec3((p*2.-1.)*tf*z,-z);}vec3 posk(vec2 p){return pos((floor(p/px+.25)+.5)*px);}
vec3 nor(vec3 P){vec3 a=posk(u+vec2(px.x,0.))-P,b=P-posk(u-vec2(px.x,0.)),c=posk(u+vec2(0.,px.y))-P,d=P-posk(u-vec2(0.,px.y));return normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));}
float jit(){vec2 m=floor(mod(gl_FragCoord.xy,4.));return (mod((m.x+m.y*4.)*7.,16.)+.5)/16.;}vec2 ekr(vec3 q){return q.xy/(tf*-q.z)*.5+.5;}`;
  const on = () => ({ dep: { value: main.depthTexture }, near: ao.uniforms.near, far: ao.uniforms.far, px: ao.uniforms.px, tf: ao.uniforms.tf });
  const kucult = fs(`uniform sampler2D t;uniform vec2 px;vec3 g(vec2 o){return min(texture2D(t,u+o*px).rgb,vec3(4.));}void main(){gl_FragColor=vec4((g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.25,1.);}`, { t: { value: main.texture }, px: ao.uniforms.px });
  // seken ışık: çevredeki aydınlık yüzeylerin rengi, 24 metreye kadar, yüzeye bakış açısına ve uzaklığa göre toplanır
  const gi = fs(ORTAK + `uniform sampler2D t;void main(){float z0=lin(u);if(z0>140.){gl_FragColor=vec4(0.);return;}vec3 P=posk(u),n=nor(P),s=vec3(0.);float j=jit();vec2 r=min(24./(tf*z0)*.5,vec2(.34));
for(int i=0;i<16;i++){float f=(float(i)+j)/16.,a=float(i)*2.39996+j*6.2832;vec2 p=u+vec2(cos(a),sin(a))*r*f;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)continue;vec3 q=pos(p)-P;float l=dot(q,q);s+=texture2D(t,p).rgb*max(0.,dot(q,n)/sqrt(l+.01)-.05)*f*smoothstep(700.,150.,l)/(1.+l*.006);}
gl_FragColor=vec4(s/16.*7.*smoothstep(140.,90.,z0),1.);}`, { ...on(), t: { value: giK.texture } });
  const temas = fs(ORTAK + `uniform vec3 gun;void main(){float z0=lin(u);if(z0>70.){gl_FragColor=vec4(1.);return;}vec3 P=posk(u),n=nor(P);float nl=dot(n,gun);if(nl<.05){gl_FragColor=vec4(1.);return;}float L=.35+z0*.02,b=.012+z0*.0025,s=0.;P+=n*b;float j=jit();for(int i=0;i<10;i++){vec3 q=P+gun*L*(float(i)+j)/10.;vec2 p=ekr(q);float d=-q.z-lin(p);if(d>b&&d<.25+z0*.01){s=1.-float(i)/14.;break;}}gl_FragColor=vec4(vec3(1.-s*smoothstep(70.,45.,z0)),1.);}`, { ...on(), gun: { value: new T.Vector3() } });
  // cam işareti ana hedefin saydamlık kanalında (opaque_fragment)
  const yansi = fs(ORTAK + `uniform sampler2D t,ana;void main(){float m=texture2D(ana,u).a,z0=lin(u);if(m>.7||z0>160.){gl_FragColor=vec4(0.);return;}vec3 P=posk(u),n=nor(P),v=normalize(P),d=reflect(v,n);P+=n*(.02+z0*.002);float j=jit(),a=0.,s=.25+z0*.01;vec3 c=vec3(0.);vec3 q=P;
for(int i=0;i<24;i++){vec3 o=q;q=P+d*(s*(float(i)+j));s*=1.1;if(q.z>-.3)break;vec2 p=ekr(q);if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)break;float e=-q.z-lin(p);if(e>0.&&e<s*1.6+.3){vec3 x=o,y=q;for(int k=0;k<4;k++){vec3 w=(x+y)*.5;if(-w.z>lin(ekr(w)))y=w;else x=w;}p=ekr(y);vec2 g=smoothstep(vec2(0.),vec2(.12),p)*smoothstep(vec2(1.),vec2(.88),p);c=texture2D(t,p).rgb;a=g.x*g.y;break;}}
gl_FragColor=vec4(c*a,a);}`, { ...on(), t: { value: giK.texture }, ana: { value: main.texture } });
  const yum = fs(DEP + `uniform sampler2D t;uniform vec2 px;void main(){float z=lin(u),w=0.;vec4 s=vec4(0.);for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 p=u+(vec2(x,y)+.5)*px;float k=max(.001,1.-abs(lin(p)-z)/(.04*z+.05));s+=texture2D(t,p)*k;w+=k;}gl_FragColor=s/w;}`, { dep: { value: main.depthTexture }, near: ao.uniforms.near, far: ao.uniforms.far, t: { value: null }, px: blur.uniforms.px });
  const fin = fs(`uniform sampler2D t,ao,bl,sh,gi,te,ya,dep;uniform float useAo,exp,time,asp,night,hava,near,far,sis;uniform vec2 tf;uniform vec3 gun;
vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;v=a/b;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
void main(){vec4 c4=texture2D(t,u);vec3 c=c4.rgb;float l0=dot(c,vec3(.33));
{vec4 y=texture2D(ya,u);c=mix(c,y.a>0.?y.rgb/max(y.a,.001):c,y.a*clamp(1.-c4.a,0.,1.)*.75);}
c*=mix(1.,texture2D(te,u).x,smoothstep(.12,.7,l0)*.6);c*=1.+texture2D(gi,u).rgb/(.35+l0*1.2);
if(hava>.5){float z=texture2D(dep,u).x;z=near*far/(far-z*(far-near));if(z<far*.98){vec3 v=normalize(vec3((u*2.-1.)*tf,-1.));float f=1.-pow(2.71828,-pow(z*sis,2.)*1.5),m=max(dot(v,gun),0.);c=mix(c,c*vec3(.95,.99,1.06),f*.6);c+=vec3(1.,.82,.58)*f*(pow(m,4.)*.35+pow(m,24.)*.5);}}
if(useAo>.5){float a=texture2D(ao,u).x;c*=mix(vec3(a),vec3(1.),smoothstep(2.,8.,l0)*.8)*mix(vec3(1.),vec3(1.03,1.,.97),1.-a);}
c+=texture2D(bl,u).rgb*(.085+night*.05)+texture2D(sh,u).rgb;c=aces(c*exp/.6);
float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.12);c=mix(c,c*c*(3.-2.*c),.36);c+=vec3(.01,.003,-.008)*l;
c=clamp(c,0.,1.);c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));vec2 q=(u-.5)*vec2(asp,1.)*.9;c*=1.-dot(q,q)*.2;
c+=(fract(sin(dot(gl_FragCoord.xy+time*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.016;gl_FragColor=vec4(c,1.);}`, { t: { value: main.texture }, ao: { value: aoB.texture }, bl: { value: up[0].texture }, sh: { value: sh.texture }, useAo: { value: 1 }, exp: { value: 1 }, time: { value: 0 }, asp: { value: 1.7 }, night: { value: 0 }, gi: { value: bos }, te: { value: null }, ya: { value: null }, dep: { value: main.depthTexture }, near: ao.uniforms.near, far: ao.uniforms.far, tf: ao.uniforms.tf, gun: temas.uniforms.gun, hava: { value: 0 }, sis: { value: 0 } });
  const beyaz = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); beyaz.needsUpdate = true; const sifir = new T.DataTexture(new Uint8Array(4), 1, 1); sifir.needsUpdate = true;
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam); }; let w = 4, h = 4; const v = new T.Vector3();
  return {
    size(W, H) { w = Math.max(4, W | 0); h = Math.max(4, H | 0); main.setSize(w, h); const a = w >> 1, b = h >> 1; aoA.setSize(a, b); aoB.setSize(a, b); for (const t of [giA, giB, teA, teB, yaA, yaB]) t.setSize(a, b); giK.setSize(w >> 2, h >> 2); sh.setSize(w >> 2, h >> 2); for (let i = 0; i < N; i++) { dn[i].setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1)); if (i < N - 1) up[i].setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1)); } },
    render(scene, camera, o) {
      const tm = renderer.toneMapping; renderer.setRenderTarget(main); renderer.render(scene, camera); const sa = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      { const U = ao.uniforms, t = Math.tan(camera.fov * Math.PI / 360); U.near.value = camera.near; U.far.value = camera.far; U.px.value.set(1 / w, 1 / h); U.tf.value.set(t * camera.aspect, t); } const A_ = (m, a, b) => { draw(m, a); yum.uniforms.t.value = a.texture; draw(yum, b); return b.texture; }, F0 = fin.uniforms; blur.uniforms.px.value.set(2 / w, 2 / h); temas.uniforms.gun.value.copy(o.sun).transformDirection(camera.matrixWorldInverse);
      if (DEN.gi || DEN.yansi) draw(kucult, giK); F0.gi.value = DEN.gi ? A_(gi, giA, giB) : sifir; F0.te.value = DEN.temas ? A_(temas, teA, teB) : beyaz; F0.ya.value = DEN.yansi ? A_(yansi, yaA, yaB) : sifir; F0.hava.value = DEN.hava; F0.sis.value = scene.fog.density;
      if (o.ao && !DEN.aoYok) { draw(ao, aoA); blur.uniforms.t.value = aoA.texture; draw(blur, aoB); }
      const isi = !DEN.ince && !DEN.isimaYok; if (isi) {
      let src = main; for (let i = 0; i < N; i++) { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; draw(down, dn[i]); src = dn[i]; }
      for (let i = N - 2; i >= 0; i--) { upm.uniforms.t.value = src.texture; upm.uniforms.px.value.set(1.2 / src.width, 1.2 / src.height); upm.uniforms.b.value = dn[i].texture; draw(upm, up[i]); src = up[i]; }
      v.copy(o.sun).multiplyScalar(1000).add(camera.position).project(camera); const off = Math.max(Math.abs(v.x), Math.abs(v.y)), k = o.shafts && v.z < 1 && off < 1.6 ? .22 * (1 - Math.max(0, off - .6)) * (1 - o.night) : 0; shaft.uniforms.k.value = k; shaft.uniforms.sun.value.set(v.x * .5 + .5, v.y * .5 + .5); shaft.uniforms.t.value = main.texture; draw(shaft, sh);
      }
      const F = fin.uniforms; F.useAo.value = o.ao && !DEN.aoYok ? 1 : 0; F.bl.value = isi ? up[0].texture : sifir; F.sh.value = isi ? sh.texture : sifir; F.exp.value = o.exp; F.time.value = o.time % 10; F.asp.value = w / h; F.night.value = o.night; draw(fin, null); renderer.shadowMap.autoUpdate = sa; renderer.toneMapping = tm;
    },
  };
}
