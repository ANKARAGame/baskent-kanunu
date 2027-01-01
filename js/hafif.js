// Zayıf ekran kartı için aynı görüntüyü daha az hesapla veren ışık ve ekrana aktarma
import { T } from './util.js';
/* Işık: three.js'in fiziksel hesabı aynı ara değerleri (yarım vektör, Fresnel, çoklu saçılma) metal ve metal olmayan için ayrı ayrı bulur.
   Burada bir kez bulunur. Mat yüzeyde ve yaprakta gök yansıması ayrıca okunmaz, yüzeye gelen dağınık ışıktan alınır: yansımanın payı orada yüzde 4 kadar */
export function hafifIsik() {
  const C = T.ShaderChunk, deg = (k, a, b) => { if (!C[k].includes(a)) return console.warn('hafif ışık uymadı', k); C[k] = C[k].replace(a, b); };
  C.lights_physical_pars_fragment += `
#ifndef PHYSICAL
vec3 hS,hM;float hK;
void RE_DirectH(const in IncidentLight L,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in PhysicalMaterial m,inout ReflectedLight r){
float nl=saturate(dot(N,L.direction));vec3 I=nl*L.color;
#if KAR == 6
r.directDiffuse+=I*(RECIPROCAL_PI*.955)*m.diffuseContribution;
#else
float nv=saturate(dot(N,V));vec3 h=normalize(L.direction+V);float nh=saturate(dot(N,h)),f=1.-saturate(dot(V,h)),f2=f*f;f=f2*f2*f;
float ro=max(m.roughness,.045),a=ro*ro,a2=a*a,d=nh*nh*(a2-1.)+1.;
r.directSpecular+=I*(RECIPROCAL_PI*.5*a2/(d*d*max(mix(2.*nl*nv,nl+nv,a),1e-4)))*(m.specularColorBlended*(1.-f)+f)*m.multiScatteringCompensation;
r.directDiffuse+=I*m.diffuseContribution*(RECIPROCAL_PI*(1.-m.specularColor.x)*(1.-f));
#endif
}
void RE_IndirectDiffuseH(const in vec3 E,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in PhysicalMaterial m,inout ReflectedLight r){
hS=vec3(0.);hM=vec3(0.);computeMultiscattering(m.dfg,m.specularColorBlended,1.,hS,hM);hK=1.-(m.specularColor.x*m.dfg.x+m.dfg.y)-(1.-m.dfg.x-m.dfg.y)*.06;r.indirectDiffuse+=E*(RECIPROCAL_PI*hK)*m.diffuseContribution;}
void RE_IndirectSpecularH(const in vec3 R,const in vec3 E,const in vec3 K,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 C,const in PhysicalMaterial m,inout ReflectedLight r){
vec3 e=E*RECIPROCAL_PI;r.indirectSpecular+=R*hS+hM*e;r.indirectDiffuse+=m.diffuseContribution*(hK*e);}
#undef RE_Direct
#undef RE_IndirectDiffuse
#undef RE_IndirectSpecular
#define RE_Direct RE_DirectH
#define RE_IndirectDiffuse RE_IndirectDiffuseH
#define RE_IndirectSpecular RE_IndirectSpecularH
#endif
`;
  deg('lights_fragment_maps', 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
#ifndef PHYSICAL
vec3 iblRadiance=iblIrradiance*RECIPROCAL_PI;
#if KAR != 6
if(material.roughness<.72)iblRadiance=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness);
#endif
#else
vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
#endif`);
}
/* Keskinleştirme: sahne ekrandan düşük çözünürlükte çizildiğinde, tarayıcının büyütmesiyle yumuşayan ayrıntı geri kazanılır (komşulara göre ölçülü, parlama yapmaz) */
export function keskinKur(renderer) {
  const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, k: { value: .16 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'uniform sampler2D t;uniform float k;void main(){ivec2 p=ivec2(gl_FragCoord.xy),s=textureSize(t,0)-1;vec3 c=texelFetch(t,p,0).rgb,a=texelFetch(t,max(p-ivec2(1,0),0),0).rgb,b=texelFetch(t,min(p+ivec2(1,0),s),0).rgb,d=texelFetch(t,max(p-ivec2(0,1),0),0).rgb,e=texelFetch(t,min(p+ivec2(0,1),s),0).rgb;float mn=min(c.g,min(min(a.g,b.g),min(d.g,e.g))),mx=max(c.g,max(max(a.g,b.g),max(d.g,e.g))),w=-k*sqrt(clamp(min(mn,1.-mx)/max(mx,.004),0.,1.));gl_FragColor=vec4((c+(a+b+d+e)*w)/(1.+4.*w),1.);}' }), sc = new T.Scene(), cam = new T.Camera(), q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q);
  return (doku, k) => { m.uniforms.t.value = doku; m.uniforms.k.value = k; const s = renderer.shadowMap.autoUpdate, i = renderer.info.autoReset; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false; renderer.setRenderTarget(null); renderer.render(sc, cam); renderer.shadowMap.autoUpdate = s; renderer.info.autoReset = i; };
}
