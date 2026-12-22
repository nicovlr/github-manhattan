import * as THREE from 'three';
import { utc } from './data';
import type { City } from './layout';

const c = (h: string) => new THREE.Color(h);
export type Mood = 'day' | 'gold' | 'night';
interface Look { top: THREE.Color; hor: THREE.Color; sun: THREE.Color; amb: THREE.Color; gnd: THREE.Color; fogSun: THREE.Color; water: THREE.Color; dir: THREE.Vector3; sunI: number; ambI: number; night: number; fog: number; exp: number }
const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
export const LOOKS: Record<Mood, Look> = {
  day: { top: c('#3f8fd6'), hor: c('#cfeaf0'), sun: c('#fff0cf'), amb: c('#a9cdf0'), gnd: c('#8a9a86'), fogSun: c('#fff6dc'), water: c('#1f7f9c'), dir: dir(-0.45, 0.8, 0.42), sunI: 3.1, ambI: 1.75, night: 0, fog: 0.00125, exp: 0.94 },
  gold: { top: c('#2f86c6'), hor: c('#dfe6cc'), sun: c('#ffd092'), amb: c('#bcd6e8'), gnd: c('#a89c7c'), fogSun: c('#ffe2a8'), water: c('#1d6680'), dir: dir(-0.62, 0.52, 0.5), sunI: 4.1, ambI: 2.2, night: 0.08, fog: 0.00105, exp: 1.0 },
  night: { top: c('#060a1c'), hor: c('#2b3a63'), sun: c('#93b2ee'), amb: c('#4a62a0'), gnd: c('#39465c'), fogSun: c('#4d5f94'), water: c('#0b2136'), dir: dir(-0.45, 0.62, -0.5), sunI: 1.1, ambI: 2.9, night: 1, fog: 0.0015, exp: 1.12 },
};

const v = <T>(value: T) => ({ value });
export const U = {
  uTime: v(0), uNight: v(0), uGrow: v(0), uSunDir: v(new THREE.Vector3(0, 1, 0)), uSunCol: v(c('#fff')), uTop: v(c('#fff')), uHor: v(c('#fff')),
  uFogSun: v(c('#fff')), uWater: v(c('#fff')), uFog: v(0.0015), uZ: v(new THREE.Vector2(0, -1)), uSeason: v<THREE.Texture | null>(null),
};

export const GLSL = /* glsl */ `
uniform float uTime,uNight,uFog; uniform vec3 uSunDir,uSunCol,uTop,uHor,uFogSun; uniform vec2 uZ; uniform sampler2D uSeason;
float h1(float n){return fract(sin(n)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.y*31.);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+17.;a*=.5;}return s;}
vec3 season(float z){return texture2D(uSeason,vec2(clamp((uZ.x-z)/(uZ.x-uZ.y),0.,1.),.5)).rgb;}
vec3 skyCol(vec3 d){
  vec3 s=mix(uHor*1.22,uTop,pow(clamp(d.y,0.,1.),mix(.4,.55,uNight)));
  float g=max(dot(d,uSunDir),0.);
  return s+uFogSun*(pow(g,6.)*.2+pow(g,40.)*.3)*(1.-uNight*.6);
}
vec3 fogged(vec3 col,vec3 w){
  vec3 r=w-cameraPosition;float d=length(r);r/=d;
  float hi=exp(-max(min(w.y,cameraPosition.y)-20.,0.)*.006);
  float f=1.-exp(-pow(d*uFog*mix(.55,1.,hi),1.45));
  float g=pow(max(dot(normalize(vec3(r.x,.12,r.z)),normalize(vec3(uSunDir.x,.12,uSunDir.z))),0.),3.);
  vec3 fc=mix(uHor*.93,uFogSun,g*.75);
  return mix(col,fc,clamp(f,0.,.97));
}`;
const GROW = /* glsl */ `
uniform float uGrow; uniform vec2 uZg;
float growAt(float z){float t=clamp((uGrow*1.5-clamp((uZg.x-z)/(uZg.x-uZg.y),0.,1.)*1.0)/.5,0.,1.);float s=1.6,k=t-1.;return max(k*k*((s+1.)*k+s)+1.,.001);}`;

export interface Patch { key: string; vHead?: string; vBody?: string; vWorld?: string; fHead?: string; color?: string; emissive?: string; grow?: boolean }
export function patch<T extends THREE.Material>(m: T, p: Patch): T {
  m.customProgramCacheKey = () => p.key;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uZg: U.uZ });
    s.vertexShader = `varying vec3 vW; varying vec3 vN; uniform float uTime,uNight;\n${GROW}\n${p.vHead ?? ''}\n` + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vBody ?? ''}`)
      .replace('#include <project_vertex>', `
        vec4 wq=vec4(transformed,1.); vec3 nq=objectNormal;
        #ifdef USE_INSTANCING
          wq=instanceMatrix*wq; nq=mat3(instanceMatrix)*nq;
        #endif
        wq=modelMatrix*wq; vN=normalize(mat3(modelMatrix)*nq);
        ${p.grow === false ? '' : 'wq.y*=growAt(wq.z);'}
        ${p.vWorld ?? ''}
        vW=wq.xyz; vec4 mvPosition=viewMatrix*wq; gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = `varying vec3 vW; varying vec3 vN;\n${GLSL}\n${p.fHead ?? ''}\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 emi=vec3(0.);\n${p.color ?? ''}`)
      .replace('#include <emissivemap_fragment>', `${p.emissive ?? ''}\ntotalEmissiveRadiance+=emi;`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb=fogged(gl_FragColor.rgb,vW);');
  };
  return m;
}
export function depthFor(key: string, grow = true, vHead = '', vBody = '') {
  const m = new THREE.MeshDepthMaterial();
  m.customProgramCacheKey = () => 'd' + key;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uZg: U.uZ });
    s.vertexShader = `uniform float uTime;\n${GROW}\n${vHead}\n` + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vBody}`)
      .replace('#include <project_vertex>', `
        vec4 wq=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wq=instanceMatrix*wq;
        #endif
        wq=modelMatrix*wq; ${grow ? 'wq.y*=growAt(wq.z);' : ''}
        vec4 mvPosition=viewMatrix*wq; gl_Position=projectionMatrix*mvPosition;`);
  };
  return m;
}

const SNOW = `float sn=season(vW.z).r*smoothstep(.6,.9,vN.y)*step(abs(vW.x),420.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.89,.92),sn*smoothstep(.34,.62,fbm(vW.xz*.32)+.12)*.92);`;

/** Facades: windows are computed in the shader, in units of bays and floors. */
export const facadeMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
  key: 'facade',
  vHead: 'attribute vec2 aU; attribute vec3 aC2; attribute vec2 aI; varying vec2 vU; varying vec3 vC2; flat varying vec2 vI;',
  vBody: 'vU=aU; vC2=aC2; vI=aI;',
  fHead: `varying vec2 vU; varying vec3 vC2; flat varying vec2 vI;
    float bd(float f,float a,float b,float w){return smoothstep(a-w,a+w,f)-smoothstep(b-w,b+w,f);}`,
  color: /* glsl */ `
    float st=floor(vI.x+.5); vec3 wall=diffuseColor.rgb; float gl=0.,lit=0.,item=0.; vec3 gcol=vC2; vec3 V=normalize(cameraPosition-vW);
    if(st<.5){ ${SNOW} wall=diffuseColor.rgb*(.93+.14*ns(vW.xz*1.7+vW.y)); emi=vC2*uNight*.42*step(vC2.r*1.25+.12,vC2.g); }
    else {
      vec2 id=floor(vU),f=fract(vU),fw=fwidth(vU); vec2 w=fw*.75+.004;
      float fade=smoothstep(.3,.95,max(fw.x,fw.y)),avg=.5;
      float rn=h2(id+vI.y*17.13),rf=h2(vec2(id.y,vI.y*3.7));
      if(st<1.5){ // curtain wall
        gl=bd(f.x,.05,.95,w.x)*bd(f.y,.06,.97,w.y); avg=.84;
        float sp=bd(f.y,.78,.97,w.y)*(1.-fade); gcol*=mix(1.,.55,sp); if(sp>.5)rn=0.;
        float big=mod(id.y,8.); wall=mix(wall,wall*.55,step(big,.5));
      } else if(st<2.5){ // punched masonry
        gl=bd(f.x,.25,.75,w.x)*bd(f.y,.2,.78,w.y); avg=.29;
        float sill=bd(f.x,.2,.8,w.x)*(bd(f.y,.12,.2,w.y)+bd(f.y,.78,.86,w.y)); wall*=1.+sill*.28*(1.-fade);
        wall*=.92+.16*h2(floor(vU*vec2(5.,9.)+vI.y))*(1.-smoothstep(.1,.4,max(fw.x,fw.y)*3.));
        gl*=1.-.8*bd(f.y,.47,.51,w.y)*(1.-fade);
      } else if(st<3.5){ // Art Deco piers
        float bay=bd(f.x,.2,.8,w.x),win=bd(f.y,.3,.92,w.y); gl=bay*win; avg=.37;
        wall=mix(wall,mix(vC2,wall,.25)*.7,bay*(1.-win)*(1.-fade)); wall*=1.+.12*bd(f.x,.93,1.,w.x);
      } else if(st<4.5){ // ribbon windows
        gl=bd(f.y,.36,.9,w.y)*bd(f.x,.03,.97,w.x); avg=.51;
      } else if(st<5.5){ // shop
        gl=bd(f.x,.05,.95,w.x)*bd(f.y,.1,.74,w.y); avg=.6; wall=mix(wall,vC2,step(.76,f.y)); float ix=vU.x*7.,ik=h2(vec2(floor(ix),vI.y+id.x)); item=step(f.y,.16+.34*ik)*step(.12,fract(ix))*step(fract(ix),.86)*(1.-fade); gcol=vec3(.10,.13,.13); rn=.999*step(.22,rn);
      } else { // brownstone
        gl=bd(f.x,.28,.72,w.x)*bd(f.y,.14,.8,w.y); avg=.28;
        wall*=1.+.5*bd(f.x,.22,.78,w.x)*bd(f.y,.8,.92,w.y)*(1.-fade);
      }
      gl=mix(gl,avg,fade);
      float ratio=mix(.04,.46,uNight); if(st>4.5&&st<5.5)ratio=.8;
      lit=step(1.-ratio,rn)*step(.12,rf+uNight*.0); lit=mix(lit,ratio*.9,fade);
      gcol*=mix(.72+.5*rn,1.,fade);
      float strip=bd(f.y,.55,.66,w.y)*(1.-fade);
      vec3 warm=mix(vec3(1.,.74,.38),vec3(.72,.9,1.),st>4.5&&st<5.5?0.:step(.8,h1(id.y*3.1+vI.y)));
      vec3 R=reflect(-V,vN); R.y=abs(R.y)*.9+.05; float fr=.10+.62*pow(1.-max(dot(V,vN),0.),3.);
      float cl=smoothstep(.45,.75,fbm(R.xz/(R.y+.25)*1.3+vI.y*.01));
      vec3 refl=mix(skyCol(normalize(R)),vec3(1.)*mix(1.,.12,uNight),cl*.3);
      emi=gl*(refl*fr*mix(.95,.6,uNight)*(st<1.5||st>3.5&&st<4.5?1.:.5)+warm*lit*mix(.07+.22*strip,.5+.7*strip,uNight)*(st>4.5&&st<5.5?.62*mix(.5,1.15,f.y)*(1.-item*.72):1.));
      if(item>.5) gcol=.34*(.75+.45*cos(6.283*(h1(floor(vU.x*7.)+vI.y)+vec3(0.,.33,.67)))); wall=mix(wall,gcol,gl);
      wall*=.94+.1*ns(vec2(vW.x+vW.z,vW.y*.12)*.6);
    }
    wall*=mix(.62,1.,smoothstep(-2.,26.,vW.y)); diffuseColor.rgb=wall;`,
});
export const facadeDepth = depthFor('facade');

/** Objects: vertex colour, aG = night glow (>1: always on). */
const G_HEAD = 'attribute float aG; varying float vG;', G_FRAG = 'varying float vG;';
const G_EMI = 'emi=diffuseColor.rgb*(vG>1.5?vG-1.:max(vG,0.)*(.12+uNight*2.));';
export const propMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'prop', vHead: G_HEAD, vBody: 'vG=aG;', fHead: G_FRAG, color: 'float cd=length(vW-cameraPosition); if(cd<5.&&h2(gl_FragCoord.xy)>smoothstep(2.,5.,cd)) discard;' + SNOW, emissive: G_EMI });
export const flatMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'flat', grow: false, vHead: G_HEAD, vBody: 'vG=aG;', fHead: G_FRAG, color: 'if(vG<-.5){vec2 jt=abs(fract(vW.xz/1.75)-.5);vec2 jw=fwidth(vW.xz/1.75);float jl=max(smoothstep(.5-.02-jw.x,.5,jt.x),smoothstep(.5-.02-jw.y,.5,jt.y));diffuseColor.rgb*=1.-.22*jl*(1.-smoothstep(.15,.5,max(jw.x,jw.y)));diffuseColor.rgb*=.94+.1*h2(floor(vW.xz/1.75+.5));}' + SNOW + 'diffuseColor.rgb*=.92+.14*ns(vW.xz*1.3);', emissive: G_EMI });
export const moverMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'mover', grow: false, vHead: G_HEAD, vBody: 'vG=aG;', fHead: G_FRAG, emissive: G_EMI + 'emi+=diffuseColor.rgb*uNight*vec3(.16,.13,.09);' });
const WALK = 'float ph=uTime*7.5+float(gl_InstanceID)*2.4; transformed.z+=sin(ph)*aLimb*max(aHip-transformed.y,0.)*.75; transformed.y+=abs(cos(ph))*.04;';
export const pedMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'ped', grow: false, vHead: G_HEAD + 'attribute float aLimb,aHip;', vBody: 'vG=aG;' + WALK, fHead: G_FRAG, emissive: G_EMI + 'emi+=diffuseColor.rgb*uNight*vec3(.16,.13,.09);' });
export const leafMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
  key: 'leaf', vHead: G_HEAD, vBody: 'vG=aG;', vWorld: 'wq.xz+=sin(uTime*1.3+wq.z*.4+wq.x*.3)*.02*wq.y;', fHead: G_FRAG, color: 'float cd=length(vW-cameraPosition); if(cd<10.&&h2(gl_FragCoord.xy)>smoothstep(5.,10.,cd)) discard;' + SNOW.replace('.6,.9', '.1,.8'),
  emissive: 'emi=diffuseColor.rgb*uSunCol*.05*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),2.);',
});
export const propDepth = depthFor('prop'), moverDepth = depthFor('mover', false);

export const groundMat = patch(new THREE.MeshLambertMaterial({ color: '#ffffff' }), {
  key: 'ground', grow: false,
  color: /* glsl */ `
    float n=ns(vW.xz*3.1)*.5+ns(vW.xz*.21)*.5; vec3 g=mix(vec3(.040,.050,.058),vec3(.075,.085,.092),n);
    float pt=smoothstep(.62,.66,ns(floor(vW.xz/vec2(3.,7.))*7.3)); g*=1.-.18*pt;
    float grain=h2(floor(vW.xz*14.)); g*=.88+.24*grain*(1.-smoothstep(10.,45.,length(vW-cameraPosition)));
    float s=season(vW.z).r; g=mix(g,vec3(.62,.68,.76),s*.55*smoothstep(.45,.7,ns(vW.xz*vec2(.9,.12))));
    diffuseColor.rgb=g;`,
  emissive: 'float wet=pow(1.-max(dot(normalize(cameraPosition-vW),vN),0.),5.); emi=skyCol(vec3(0.,.25,-1.))*wet*.10;',
});

export function waterMat(city: City) {
  const list = city.pieces.map((p) => new THREE.Vector4((p.z0 + p.z1) / 2, (p.z1 - p.z0) / 2, p.r, p.x1));
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uP: v(list) },
    vertexShader: 'varying vec3 vW; void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: /* glsl */ `varying vec3 vW; ${GLSL} uniform vec3 uWater; uniform vec4 uP[${list.length}];
      float sd(vec2 p){float m=1e5;for(int i=0;i<${list.length};i++){vec4 q=uP[i];vec2 d=abs(vec2(p.x,p.y-q.x))-vec2(q.w,q.y)+q.z;m=min(m,length(max(d,0.))+min(max(d.x,d.y),0.)-q.z);}return m;}
      void main(){
        vec2 p=vW.xz; float dist=length(vW-cameraPosition); vec3 V=(vW-cameraPosition)/dist; float t=uTime;
        float near=1.-smoothstep(30.,420.,dist);
        vec2 q=p*.11+vec2(t*.10,-t*.07); float a=ns(q*1.),b=ns(q*2.7+t*.11),e=ns(p*.75+t*.35);
        vec3 N=normalize(vec3(((a-.5)*.5+(e-.5)*.55*near)*mix(.22,1.,near),1.,((b-.5)*.5+(e-.5)*.4*near)*mix(.22,1.,near)));
        float fr=.05+.8*pow(1.-max(dot(-V,N),0.),4.); vec3 R=reflect(V,N); R.y=abs(R.y);
        float big=fbm(p*.012+t*.01); vec3 deep=uWater*mix(.28,.62,smoothstep(.3,.7,big));
        float s=sd(p); deep=mix(uWater*vec3(1.1,1.35,1.2),deep,smoothstep(0.,26.,s));
        vec3 col=mix(deep*(mix(1.,.8,uNight)),skyCol(R)*.92,fr);
        float fleck=smoothstep(.66,.72,ns(p*vec2(.9,.6)+vec2(t*.5,t*.2))*.6+big*.55); col+=fleck*mix(.16,.03,uNight)*uFogSun*near;
        float wave=sin(s*.9-t*1.5+a*5.); float foam=smoothstep(5.,0.,s)*smoothstep(.1,.7,wave*.5+e*.8); col=mix(col,vec3(.9,.97,.94)*mix(1.,.25,uNight),foam*.7);
        vec3 H=normalize(uSunDir-V); float sp=pow(max(dot(N,H),0.),260.); col+=uSunCol*sp*mix(1.6,.7,uNight)*step(.35,e);
        float col2=ns(vec2(p.y*.16,3.))*ns(vec2(p.y*.9+t*.4,p.x*.05)); col+=uNight*exp(-max(s,0.)/75.)*col2*col2*vec3(.6,.9,.5)*.5;
        gl_FragColor=vec4(fogged(col,vW),1.);
      }`,
  });
}
export const skyMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false,
  vertexShader: 'varying vec3 vD; void main(){vD=position;gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.)).xyww;}',
  fragmentShader: /* glsl */ `varying vec3 vD; ${GLSL}
    void main(){
      vec3 d=normalize(vD); vec3 c=skyCol(vec3(d.x,max(d.y,0.),d.z)); float g=max(dot(d,uSunDir),0.);
      if(d.y>.0){
        vec2 p=d.xz/(d.y+.16)*1.15+uTime*.004; float n=fbm(p*1.6),m=fbm(p*1.6+uSunDir.xz*.13);
        float k=smoothstep(.46,.66,n)*smoothstep(.0,.16,d.y); float sh=clamp((n-m)*4.+.55,0.,1.);
        vec3 cc=mix(mix(uTop,uHor,.55)*.92,mix(vec3(1.),uFogSun,.45)*1.08,sh); cc=mix(cc,uTop*2.2+.012,uNight);
        c=mix(c,cc,k*mix(.88,.5,uNight));
        vec2 sp=d.xz/(d.y+.5)*90.; float s=h2(floor(sp)); float tw=.6+.4*sin(uTime*2.+s*90.);
        c+=uNight*(1.-k)*step(.988,s)*smoothstep(.35,.0,length(fract(sp)-.5))*tw*smoothstep(.05,.3,d.y);
      }
      float disc=smoothstep(.99935,.9996,g); c+=uSunCol*disc*mix(5.,1.6,uNight);
      gl_FragColor=vec4(c,1.);
    }`,
});

/** r: snow, g: fall, b: spring, along the island. */
export function seasonOf(date: string) {
  const d = new Date(utc(date)), t = d.getUTCMonth() + d.getUTCDate() / 31;
  const bump = (a: number, b: number, s: number) => { const x = Math.min(Math.abs(t - a), 12 - Math.abs(t - a)); return Math.max(0, Math.min(1, (b - x) / s)); };
  return { snow: bump(0.75, 1.75, 0.6), fall: bump(10.0, 1.6, 0.7), spring: bump(3.9, 1.3, 0.6) };
}
export function setSeasons(city: City) {
  const n = 512, data = new Uint8Array(n * 4), z0 = 74, z1 = city.north;
  const pts = city.cells.filter((c2) => c2.day).map((c2) => ({ z: c2.z, d: c2.day!.date }));
  for (let i = 0; i < n; i++) {
    const z = z0 + ((z1 - z0) * i) / (n - 1);
    let b = pts[0]; for (const p of pts) if (Math.abs(p.z - z) < Math.abs(b.z - z)) b = p;
    const s = seasonOf(b.d); data.set([s.snow * 255, s.fall * 255, s.spring * 255, 255], i * 4);
  }
  U.uSeason.value?.dispose();
  const t = new THREE.DataTexture(data, n, 1); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  U.uSeason.value = t; U.uZ.value.set(z0, z1);
}

/** Street lamp pool of light at night. */
export const poolMat = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 vP; uniform float uNight; void main(){float d=length(vP); gl_FragColor=vec4(vec3(1.,.66,.30)*uNight*.62*pow(max(1.-d,0.),1.6),1.);}',
});
