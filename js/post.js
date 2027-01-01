// Görüntü zinciri: HDR sahne, köşe gölgesi (SSAO), seken ışık, ışıma, güneş huzmesi, renk düzeltme
import { T } from './util.js';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const fs = (body, un) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + body, uniforms: un, depthTest: false, depthWrite: false });
export function makePost(renderer) {
  const HF = T.HalfFloatType, rt = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: HF, depthBuffer: false, ...o }), N = 5;
  const main = new T.WebGLRenderTarget(4, 4, { type: HF, samples: 4 }); main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const aoA = rt({ type: T.UnsignedByteType }), aoB = rt({ type: T.UnsignedByteType }), dn = Array.from({ length: N }, () => rt()), up = Array.from({ length: N - 1 }, () => rt()), sh = rt(), giK = rt(), giA = rt(), giB = rt();
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
  const V2 = () => new T.Vector2(), DEP = 'uniform sampler2D dep;uniform float near,far;float lin(vec2 p){float z=texture2D(dep,p).x;return near*far/(far-z*(far-near));}';
  const ao = fs(DEP + `uniform vec2 px,tf;vec3 pos(vec2 p){p=(floor(p/px+.25)+.5)*px;float z=lin(p);return vec3((p*2.-1.)*tf*z,-z);}
void main(){float z0=lin(u);if(z0>170.){gl_FragColor=vec4(1.);return;}vec3 P=pos(u);vec3 a=pos(u+vec2(px.x,0.))-P,b=P-pos(u-vec2(px.x,0.)),c=pos(u+vec2(0.,px.y))-P,d=P-pos(u-vec2(0.,px.y));
vec3 dx=abs(a.z)<abs(b.z)?a:b,dy=abs(c.z)<abs(d.z)?c:d;vec3 n=normalize(cross(dx,dy));vec2 m=floor(mod(gl_FragCoord.xy,4.));float j=(mod((m.x+m.y*4.)*7.,16.)+.5)/16.;
float s=0.;float R=1.5;vec2 r=R/(tf*z0)*.5;r=min(r,vec2(.12));for(int i=0;i<14;i++){float f=(float(i)+j)/14.,t=float(i)*2.39996+j*6.2832;vec3 q=pos(u+vec2(cos(t),sin(t))*r*sqrt(f))-P;float l=dot(q,q);s+=max(0.,dot(q,n)-.03-z0*.0016)/(l+.06)*smoothstep(R*R*1.6,0.,l);}
gl_FragColor=vec4(vec3(max(1.-s*.13,.5)),1.);}`, { dep: { value: main.depthTexture }, near: { value: 1 }, far: { value: 1 }, px: { value: V2() }, tf: { value: V2() } });
  const blur = fs(DEP + `uniform sampler2D t;uniform vec2 px;void main(){float z=lin(u),s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 p=u+(vec2(x,y)+.5)*px;float k=max(.001,1.-abs(lin(p)-z)/(.04*z+.05));s+=texture2D(t,p).x*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`, { dep: { value: main.depthTexture }, near: ao.uniforms.near, far: ao.uniforms.far, t: { value: null }, px: { value: V2() } });
  // seken ışık: ekranda görünen aydınlık yüzeylerin rengi, 24 metreye kadar, yüzeye bakış açısına ve uzaklığa göre toplanır. Tek bir geçersiz (NaN) nokta geniş beyaz lekeye yayılmasın diye küçültürken elenir
  const kucult = fs(`uniform sampler2D t;uniform vec2 px;vec3 g(vec2 o){vec3 c=texture2D(t,u+o*px).rgb;return vec3(c.r>0.?min(c.r,4.):0.,c.g>0.?min(c.g,4.):0.,c.b>0.?min(c.b,4.):0.);}void main(){gl_FragColor=vec4((g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.25,1.);}`, { t: { value: main.texture }, px: ao.uniforms.px });
  const gi = fs(DEP + `uniform sampler2D t;uniform vec2 px,tf;vec3 pos(vec2 p){float z=lin(p);return vec3((p*2.-1.)*tf*z,-z);}vec3 posk(vec2 p){return pos((floor(p/px+.25)+.5)*px);}
void main(){float z0=lin(u);if(z0>140.){gl_FragColor=vec4(0.);return;}vec3 P=posk(u),a=posk(u+vec2(px.x,0.))-P,b=P-posk(u-vec2(px.x,0.)),c=posk(u+vec2(0.,px.y))-P,d=P-posk(u-vec2(0.,px.y)),n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d)),s=vec3(0.);
vec2 m=floor(mod(gl_FragCoord.xy,4.)),r=min(24./(tf*z0)*.5,vec2(.34));float j=(mod((m.x+m.y*4.)*7.,16.)+.5)/16.;
for(int i=0;i<16;i++){float f=(float(i)+j)/16.,k=float(i)*2.39996+j*6.2832;vec2 p=u+vec2(cos(k),sin(k))*r*f;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)continue;vec3 q=pos(p)-P;float l=dot(q,q);s+=texture2D(t,p).rgb*max(0.,dot(q,n)/sqrt(l+.01)-.05)*f*smoothstep(700.,150.,l)/(1.+l*.006);}
gl_FragColor=vec4(s/16.*7.*smoothstep(140.,90.,z0),1.);}`, { dep: ao.uniforms.dep, near: ao.uniforms.near, far: ao.uniforms.far, px: ao.uniforms.px, tf: ao.uniforms.tf, t: { value: giK.texture } });
  const yum = fs(DEP + `uniform sampler2D t;uniform vec2 px;void main(){float z=lin(u),w=0.;vec3 s=vec3(0.);for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 p=u+(vec2(x,y)+.5)*px;float k=max(.001,1.-abs(lin(p)-z)/(.04*z+.05));s+=texture2D(t,p).rgb*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`, { dep: ao.uniforms.dep, near: ao.uniforms.near, far: ao.uniforms.far, t: { value: giA.texture }, px: blur.uniforms.px });
  const down = fs(`uniform sampler2D t;uniform vec2 px;uniform float first;vec3 g(vec2 o){vec3 c=min(texture2D(t,u+o*px).rgb,vec3(24.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.2,l);c/=1.+l*.06;}return c;}
void main(){vec3 c=g(vec2(0.))*.25+(g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.125+(g(vec2(2.,0.))+g(vec2(-2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.0625;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: V2() }, first: { value: 0 } });
  const upm = fs(`uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=texture2D(t,u).rgb*.25;for(int i=0;i<4;i++){float a=float(i)*1.5708;c+=texture2D(t,u+vec2(cos(a),sin(a))*px).rgb*.125+texture2D(t,u+vec2(cos(a+.785),sin(a+.785))*px*1.4).rgb*.0625;}gl_FragColor=vec4(texture2D(b,u).rgb+c*.85,1.);}`, { t: { value: null }, b: { value: null }, px: { value: V2() } });
  const shaft = fs(`uniform sampler2D t,dep;uniform vec2 sun;uniform float k;void main(){vec2 d=(sun-u)/28.;vec2 p=u+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);vec3 c=vec3(0.);float w=1.;for(int i=0;i<28;i++){if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.)c+=min(texture2D(t,p).rgb,vec3(2.5))*step(.99999,texture2D(dep,p).x)*w;w*=.95;p+=d;}gl_FragColor=vec4(c/28.*k,1.);}`, { t: { value: null }, dep: { value: main.depthTexture }, sun: { value: V2() }, k: { value: 0 } });
  const fin = fs(`uniform sampler2D t,ao,bl,sh,gi;uniform float useAo,exp,time,asp,night;
vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;v=a/b;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
void main(){vec3 c=texture2D(t,u).rgb;float l0=dot(c,vec3(.33));if(useAo>.5){c*=1.+texture2D(gi,u).rgb/(.35+l0*1.2);float a=texture2D(ao,u).x;c*=mix(vec3(a),vec3(1.),smoothstep(2.,8.,l0)*.8)*mix(vec3(1.),vec3(1.03,1.,.97),1.-a);}
c+=texture2D(bl,u).rgb*(.085+night*.05)+texture2D(sh,u).rgb;c=aces(c*exp/.6);
float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.12);c=mix(c,c*c*(3.-2.*c),.36);c+=vec3(.01,.003,-.008)*l;
c=clamp(c,0.,1.);c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));vec2 q=(u-.5)*vec2(asp,1.)*.9;c*=1.-dot(q,q)*.2;
c+=(fract(sin(dot(gl_FragCoord.xy+time*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.016;gl_FragColor=vec4(c,1.);}`, { t: { value: main.texture }, ao: { value: aoB.texture }, bl: { value: up[0].texture }, gi: { value: giB.texture }, sh: { value: sh.texture }, useAo: { value: 1 }, exp: { value: 1 }, time: { value: 0 }, asp: { value: 1.7 }, night: { value: 0 } });
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam); }; let w = 4, h = 4; const v = new T.Vector3();
  return {
    size(W, H) { w = Math.max(4, W | 0); h = Math.max(4, H | 0); main.setSize(w, h); const a = w >> 1, b = h >> 1; aoA.setSize(a, b); aoB.setSize(a, b); giA.setSize(a, b); giB.setSize(a, b); giK.setSize(w >> 2, h >> 2); sh.setSize(w >> 2, h >> 2); for (let i = 0; i < N; i++) { dn[i].setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1)); if (i < N - 1) up[i].setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1)); } },
    render(scene, camera, o) {
      const tm = renderer.toneMapping; renderer.setRenderTarget(main); renderer.render(scene, camera); const sa = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      if (o.ao) { const U = ao.uniforms, t = Math.tan(camera.fov * Math.PI / 360); U.near.value = camera.near; U.far.value = camera.far; U.px.value.set(1 / w, 1 / h); U.tf.value.set(t * camera.aspect, t); draw(ao, aoA); blur.uniforms.t.value = aoA.texture; blur.uniforms.px.value.set(2 / w, 2 / h); draw(blur, aoB); draw(kucult, giK); draw(gi, giA); draw(yum, giB); }
      let src = main; for (let i = 0; i < N; i++) { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; draw(down, dn[i]); src = dn[i]; }
      for (let i = N - 2; i >= 0; i--) { upm.uniforms.t.value = src.texture; upm.uniforms.px.value.set(1.2 / src.width, 1.2 / src.height); upm.uniforms.b.value = dn[i].texture; draw(upm, up[i]); src = up[i]; }
      v.copy(o.sun).multiplyScalar(1000).add(camera.position).project(camera); const off = Math.max(Math.abs(v.x), Math.abs(v.y)), k = o.shafts && v.z < 1 && off < 1.6 ? .22 * (1 - Math.max(0, off - .6)) * (1 - o.night) : 0; shaft.uniforms.k.value = k; shaft.uniforms.sun.value.set(v.x * .5 + .5, v.y * .5 + .5); shaft.uniforms.t.value = main.texture; draw(shaft, sh);
      const F = fin.uniforms; F.useAo.value = o.ao ? 1 : 0; F.exp.value = o.exp; F.time.value = o.time % 10; F.asp.value = w / h; F.night.value = o.night; draw(fin, null); renderer.shadowMap.autoUpdate = sa; renderer.toneMapping = tm;
    },
  };
}
