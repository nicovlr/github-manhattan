import * as THREE from 'three';

/** HDR render, four-level bloom, then grading. */
export class Post {
  rt: THREE.WebGLRenderTarget; private down: THREE.WebGLRenderTarget[] = []; private quad: THREE.Mesh; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); bloom = true;
  private mDown: THREE.ShaderMaterial; private mUp: THREE.ShaderMaterial; out: THREE.ShaderMaterial;
  constructor(private r: THREE.WebGLRenderer) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); for (let i = 0; i < 4; i++) this.down.push(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (fs: string, u: object) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 v;uniform sampler2D t;uniform vec2 px;' + fs, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...u } as Record<string, THREE.IUniform>, depthTest: false, depthWrite: false });
    this.mDown = mk('uniform float th;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb;c/=8.;float l=max(c.r,max(c.g,c.b));if(th>0.)c*=smoothstep(th,th+1.1,l);gl_FragColor=vec4(min(c,vec3(12.)),1.);}', { th: { value: 0 } });
    this.mUp = mk('void main(){vec3 c=vec3(0.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){float w=(i==0?2.:1.)*(j==0?2.:1.);c+=texture2D(t,v+vec2(float(i),float(j))*px*1.3).rgb*w;}gl_FragColor=vec4(c/16.*.85,1.);}', {}); this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;
    this.out = mk(`uniform sampler2D b;uniform float ex,on,time,night;
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 c=texture2D(t,v).rgb+texture2D(b,v).rgb*on*mix(.32,.55,night);c*=ex*.82;
        vec2 q=v-.5;c*=1.-dot(q,q)*.52; c=aces(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.14); c=mix(c,c*vec3(1.03,1.,.95)+vec3(.0,.004,.012)*(1.-l),.8);
        c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); c+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5453)-.5)/160.; gl_FragColor=vec4(c,1.);}`, { b: { value: null }, ex: { value: 1 }, on: { value: 1 }, time: { value: 0 }, night: { value: 0 } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  size(w: number, h: number) { this.rt.setSize(w, h); this.down.forEach((d, i) => d.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); }
  private pass(m: THREE.ShaderMaterial, src: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null) { m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene: THREE.Scene, cam: THREE.Camera) {
    this.r.setRenderTarget(this.rt); this.r.render(scene, cam);
    if (this.bloom) { let s = this.rt; this.down.forEach((d, i) => { this.mDown.uniforms.th.value = i ? 0 : 1.05; this.pass(this.mDown, s, d); s = d; }); const a = this.r.autoClear; this.r.autoClear = false; for (let i = 3; i > 0; i--) this.pass(this.mUp, this.down[i], this.down[i - 1]); this.r.autoClear = a; }
    this.out.uniforms.b.value = this.down[0].texture; this.out.uniforms.on.value = this.bloom ? 1 : 0; this.pass(this.out, this.rt, null);
  }
}
