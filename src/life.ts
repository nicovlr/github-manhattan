import * as THREE from 'three';
import { rng } from './data';
import { BRIDGE_AVES, aveX, deckY, shore, type City } from './layout';
import { Geo, mat4 } from './geo';
import { GLSL, U, moverDepth, moverMat, pedMat } from './shading';
import type { World } from './world';

const geo = (f: (g: Geo) => void, limbs = false) => { const g = new Geo(); f(g); return g.build(limbs); };
const wheels = (g: Geo, l: number, w: number, r = 0.33) => { for (const a of [-1, 1]) for (const b of [-1, 1]) g.cyl(r, r, 0.24, 9, '#15191a', { x: a * w + 0.12, y: r, z: b * l, rz: Math.PI / 2 }); };
const lamps = (g: Geo, l: number, w: number, y: number) => { g.glow = 2.4; for (const s of [-1, 1]) g.box(0.32, 0.16, 0.06, '#fff0c4', { x: s * w, y, z: l }).box(0.34, 0.14, 0.06, '#ff3c28', { x: s * w, y, z: -l }); g.glow = 0; };
const sedan = (g: Geo, c: string) => { g.box(1.84, 0.52, 4.5, c, { y: 0.36 }).add(new THREE.CylinderGeometry(1.02, 1.3, 0.62, 4, 1).rotateY(Math.PI / 4).scale(0.94, 1, 1.55), '#22302f', { y: 1.17, z: -0.2 }).box(1.36, 0.07, 1.95, c, { y: 1.46, z: -0.2 }).box(1.88, 0.14, 4.56, '#2a2f2e', { y: 0.3 }); wheels(g, 1.42, 0.82); lamps(g, 2.27, 0.66, 0.62); };
interface Car { z: number; v: number; kind: number; hue: THREE.Color; len: number; wait: number }
interface Lane { x: number; dir: number; a: number; b: number; cars: Car[]; ave: number }

export class Life {
  group = new THREE.Group(); private lanes: Lane[] = []; private carMesh: THREE.InstancedMesh[]; private peds: { x: number; z: number; v: number; line: number; c: THREE.Color; s: number }[] = [];
  private pedMesh: THREE.InstancedMesh; private boats: { m: THREE.Object3D; v: number; x: number }[] = []; private birds: THREE.InstancedMesh; private lines: number[] = [];
  private weather: THREE.Points; private trash: { dispose(): void }[] = []; onHonk: (x: number, z: number) => void = () => {}; pedCount = 180;
  private q = new THREE.Matrix4();
  constructor(private city: City, private world: World) {
    const r = rng(42), blank = '#ffffff';
    const kinds = [
      geo((g) => { sedan(g, '#f7b512'); g.box(0.9, 0.26, 0.34, '#fff6d6', { y: 1.53, z: -0.2 }); g.glow = 2.2; g.box(0.6, 0.16, 0.36, '#ffe9a0', { y: 1.58, z: -0.2 }); g.glow = 0; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) if (i % 2) g.box(0.02, 0.12, 0.2, '#16191a', { x: s * 0.93, y: 0.68, z: -0.9 + i * 0.2 }); }),
      geo((g) => sedan(g, blank)),
      geo((g) => { g.box(2.1, 2.3, 4.6, blank, { y: 0.6, z: -0.9 }).box(2, 1.5, 1.7, '#e9e4d6', { y: 0.55, z: 2.2 }).box(1.8, 0.65, 0.1, '#22302f', { y: 1.35, z: 3.05 }).box(2.12, 0.5, 2.6, '#40c463', { y: 1.5, z: -0.9 }); wheels(g, 1.9, 0.92, 0.42); lamps(g, 3.12, 0.75, 0.8); }),
      geo((g) => { g.box(2.35, 2.5, 10.6, '#eef0ea', { y: 0.45 }).box(2.4, 0.95, 9.6, '#25332f', { y: 1.55 }).box(2.42, 0.28, 10.65, '#1f63b5', { y: 0.95 }).box(2.1, 0.24, 9.4, '#d8dcd4', { y: 2.95 }); wheels(g, 3.4, 1.06, 0.48); lamps(g, 5.35, 0.85, 0.75); g.glow = 2.2; g.box(1.5, 0.3, 0.05, '#ffb43c', { y: 2.6, z: 5.33 }); }),
    ];
    const paint = ['#e9e6dc', '#20292b', '#a8332a', '#2b557d', '#8f9a98', '#2f7d57', '#d9d2c0', '#4a5557'];
    for (let a = 0; a < 8; a++) for (const o of [-1.95, 1.95]) for (const s of BRIDGE_AVES.includes(a) ? [{ zs: city.land[0].zs, zn: city.land[city.land.length - 1].zn }] : city.land) {
      const lane: Lane = { x: aveX(a) + o + (a === 3 ? 0.6 : a === 4 ? -0.6 : 0), dir: a % 2 ? 1 : -1, a: s.zn + 3, b: s.zs - 3, cars: [], ave: a }, L = lane.b - lane.a;
      if (L < 40) continue; let z = lane.a + 5;
      while (z < lane.b - 18) { const k = r(), kind = k < 0.44 ? 0 : k < 0.86 ? 1 : k < 0.95 ? 2 : 3; lane.cars.push({ z, v: 0, kind, hue: new THREE.Color(kind === 1 ? paint[Math.floor(r() * 8)] : '#fff'), len: [4.6, 4.6, 6.4, 10.8][kind], wait: 0 }); z += 17 + Math.pow(r(), 1.6) * 62; }
      if (lane.dir < 0) lane.cars.reverse(); // last to first in driving direction
      this.lanes.push(lane);
    }
    this.carMesh = kinds.map((g) => this.inst(g, moverMat, 420, true));
    this.pedMesh = this.inst(geo((g) => {
      const skin = '#c98d68'; g.pivot = 0.86;
      g.swing = 1; g.cyl(0.08, 0.1, 0.86, 6, '#29323b', { x: 0.1 }).box(0.14, 0.09, 0.28, '#181b1e', { x: 0.1, z: 0.05 }); g.swing = -1; g.cyl(0.08, 0.1, 0.86, 6, '#29323b', { x: -0.1 }).box(0.14, 0.09, 0.28, '#181b1e', { x: -0.1, z: 0.05 });
      g.pivot = 1.42; g.swing = -0.8; g.cyl(0.055, 0.075, 0.6, 6, '#e6e6e6', { x: 0.27, y: 0.82, rz: 0.08 }); g.swing = 0.8; g.cyl(0.055, 0.075, 0.6, 6, '#e6e6e6', { x: -0.27, y: 0.82, rz: -0.08 }); g.swing = 0;
      g.cyl(0.23, 0.2, 0.62, 8, blank, { y: 0.8 }).cyl(0.2, 0.09, 0.1, 8, blank, { y: 1.42 }).ball(0.145, skin, { y: 1.63 }).add(new THREE.IcosahedronGeometry(0.165, 1).scale(1, 0.7, 1), '#3a2a20', { y: 1.71, z: -0.03 });
    }, true), pedMat, 260, true);
    for (let a = 0; a < 8; a++) for (const s of [-1, 1]) if (!((a === 0 && s < 0) || (a === 7 && s > 0))) this.lines.push(aveX(a) + s * 6.7);
    for (let i = 0; i < 260; i++) this.peds.push({ x: 0, z: 1e6, v: (1 + r() * 0.8) * (r() < 0.5 ? -1 : 1), line: 0, s: 0.92 + r() * 0.18, c: new THREE.Color(['#d9503c', '#e8b23a', '#2f6f9f', '#ede6d6', '#3c3f45', '#5d8f6a', '#8a5a7a', '#c9a27a'][Math.floor(r() * 8)]) });

    const L = -city.north, sail = (g: Geo) => { g.box(2.4, 1, 7, '#b5673e', { y: -0.2 }).box(2, 0.1, 6.4, '#e8d2a4', { y: 0.8 }).cyl(0.09, 0.07, 9, 5, '#6d4a30', { y: 0.8 }); const s = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 1.8, -0.2, 0, 9.4, -0.1, 0.5, 1.8, -4, 0, 1.8, -0.2, 0.5, 1.8, -4, 0, 9.4, -0.1, 0, 1.6, 0.2, 0.3, 1.6, 3.4, 0, 8.4, 0.1, 0, 1.6, 0.2, 0, 8.4, 0.1, 0.3, 1.6, 3.4], 3)); g.add(s, '#fff4dc'); };
    const ferry = (g: Geo) => { g.box(11, 3, 38, '#f0782a', { y: -0.4 }).box(9.6, 3, 31, '#f59034', { y: 2.6 }).box(9.7, 1, 30, '#2a3836', { y: 3.6 }).box(8.4, 2.6, 24, '#f0782a', { y: 5.6 }).box(8.5, 0.9, 23, '#2a3836', { y: 6.4 }).box(4, 2, 5, '#f4e8cf', { y: 8.2, z: 8 }).cyl(1, 1, 3, 8, '#22302f', { y: 8.2, z: -5 }); };
    const tug = (g: Geo) => { g.box(5, 2, 13, '#22463c', { y: -0.3 }).box(3.4, 2.4, 5, '#e9e2cf', { y: 1.7, z: 1 }).box(3.5, 0.8, 4.4, '#22302f', { y: 2.7, z: 1 }).cyl(0.6, 0.6, 2.6, 8, '#d8442f', { y: 3, z: -3 }); };
    for (let i = 0; i < 13; i++) { const s = i % 2 ? 1 : -1, g = geo(i === 0 ? ferry : i % 5 === 3 ? tug : sail), m = new THREE.Mesh(g, moverMat); m.position.set(s * (290 + r() * 190), -1.2, 260 - r() * (L + 500)); if (i === 0) m.position.set(150, -1.2, 210); this.group.add(m); this.trash.push(g); this.boats.push({ m, v: (i === 0 ? 3.6 : 1.4 + r() * 1.6) * (r() < 0.5 ? -1 : 1), x: m.position.x }); }
    this.birds = this.inst(geo((g) => { const w = (s: number) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, s * 1.1, 0.28, 0, 0, 0, -0.25, 0, 0, 0.3, 0, 0, -0.25, s * 1.1, 0.28, 0], 3)); g.add(w(1), '#f4f5f0').add(w(-1), '#f4f5f0').box(0.14, 0.12, 0.7, '#fff', { y: -0.06 }); }), moverMat, 24, false);
    this.steam(); this.weather = this.flakes();
  }
  private inst(g: THREE.BufferGeometry, m: THREE.Material, n: number, cast: boolean) {
    const i = new THREE.InstancedMesh(g, m, n); i.count = 0; i.frustumCulled = false; i.castShadow = cast; i.receiveShadow = true; i.customDepthMaterial = moverDepth; i.setColorAt(0, new THREE.Color('#fff')); i.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(i); this.trash.push(g, i); return i;
  }
  private points(pos: number[], extra: number[], vert: string, frag: string, u: Record<string, { value: unknown }> = {}) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(extra, 2));
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, uPx: { value: 900 }, ...u }, transparent: true, depthWrite: false, vertexShader: `attribute vec2 aR; varying vec3 vW; varying vec4 vK; uniform float uTime,uPx,uNight; ${vert}`, fragmentShader: `varying vec3 vW; varying vec4 vK; ${GLSL} ${frag}` });
    const p = new THREE.Points(g, m); p.frustumCulled = false; this.group.add(p); this.trash.push(g, m); return p;
  }
  private steam() {
    const p: number[] = [], e: number[] = [], r = rng(3); for (const s of this.world.stacks) for (let i = 0; i < 16; i++) { p.push(s.x, s.y, s.z); e.push(i / 16, r()); }
    if (p.length) this.points(p, e, 'void main(){float k=fract(aR.x+uTime*.16);vec3 w=position+vec3(sin(aR.y*40.+k*3.)*k*1.6+k*k*2.2,k*8.5,cos(aR.y*30.)*k*1.3);vW=w;vec4 mv=viewMatrix*vec4(w,1.);vK=vec4(smoothstep(0.,.12,k)*pow(1.-k,1.4)*.34);gl_Position=projectionMatrix*mv;gl_PointSize=min(uPx*(.7+k*3.4)/-mv.z,420.);}',
      'void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.05,d)*vK.x;if(a<.004)discard;gl_FragColor=vec4(fogged(mix(uHor,vec3(1.),.55)*mix(1.,.55,uNight),vW),a);}');
  }
  private flakes() {
    const p: number[] = [], e: number[] = [], r = rng(8); for (let i = 0; i < 1500; i++) { p.push(r() * 70, r() * 34, r() * 70); e.push(r(), r()); }
    return this.points(p, e, `uniform vec3 uS; void main(){
      vec3 o=vec3(70.,34.,70.);float fall=mix(1.5,1.1,aR.x);float kind=aR.y; float sn=step(kind,uS.x),lf=(1.-sn)*step(kind,uS.y*.13),pt=(1.-sn)*(1.-lf)*step(kind,uS.z*.2);
      vec3 q=position+vec3(sin(uTime*.7+aR.x*30.)*1.4+uTime*.6,-uTime*fall,cos(uTime*.6+aR.y*30.)*1.4);
      vec3 w=cameraPosition+mod(q-cameraPosition,o)-o*.5; vW=w; vec4 mv=viewMatrix*vec4(w,1.); float on=max(sn,max(lf,pt));
      vK=vec4(sn>.5?vec3(.95,.98,1.):lf>.5?mix(vec3(.75,.25,.04),vec3(.85,.5,.08),aR.x):vec3(.98,.62,.74),on*smoothstep(35.,20.,length(w-cameraPosition)));
      gl_Position=on>.5&&w.y>0.?projectionMatrix*mv:vec4(2.,2.,2.,1.); gl_PointSize=uPx*(sn>.5?.05:.10)/-mv.z*(sn>.5?1.:.6+.4*abs(sin(uTime*4.+aR.x*50.)));}`,
      'void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vK.rgb*mix(1.,.45,uNight),vK.a*smoothstep(.5,.3,d));}', { uS: { value: new THREE.Vector3() } });
  }
  setPx(px: number) { this.group.traverse((o) => { const u = ((o as THREE.Points).material as THREE.ShaderMaterial)?.uniforms?.uPx; if (u) u.value = px; }); }
  update(dt: number, time: number, focus: THREE.Vector3, player: THREE.Vector3 | null, season: { snow: number; fall: number; spring: number }, far: number, eye: THREE.Vector3) {
    (this.weather.material as THREE.ShaderMaterial).uniforms.uS.value.set(season.snow, season.fall, season.spring);
    const n = [0, 0, 0, 0], M = this.q;
    for (const l of this.lanes) {
      const L = l.b - l.a, C = l.cars;
      for (let i = 0; i < C.length; i++) {
        const c = C[i], f = C[(i + 1) % C.length]; let gap = C.length > 1 ? ((f.z - c.z) * l.dir + L) % L - (c.len + f.len) / 2 : 1e3;
        if (player && Math.abs(player.x - l.x) < 1.7) { const g = (player.z - c.z) * l.dir - c.len / 2 - 1; if (g > -1 && g < 16 && player.y - Math.max(0, deckY(this.city, l.x, player.z)) < 2) { gap = Math.min(gap, g); if (g < 4 && (c.wait += dt) > 0.7) { c.wait = -4 - Math.random() * 4; this.onHonk(l.x, c.z); } } }
        const want = gap < 2 ? 0 : Math.min(9.5, (gap - 2) * 0.9); c.v += Math.max(-14 * dt, Math.min(3.2 * dt, want - c.v)); if (gap < 1) c.v = 0; c.z += c.v * l.dir * dt;
        if (c.z > l.b) c.z -= L; else if (c.z < l.a) c.z += L;
        if (Math.abs(c.z - focus.z) < far && n[c.kind] < 420) {
          const e = Math.min(1, Math.min(c.z - l.a, l.b - c.z) / 5), dk = deckY(this.city, l.x, c.z), y = Math.max(0, dk); let rx = 0; if (dk > 0) rx = Math.atan2(deckY(this.city, l.x, c.z + 1) - deckY(this.city, l.x, c.z - 1), 2);
          M.makeRotationFromEuler(new THREE.Euler(-rx * l.dir, l.dir > 0 ? 0 : Math.PI, 0, 'YXZ')).scale(new THREE.Vector3(e, e, e)).setPosition(l.x, y, c.z);
          this.carMesh[c.kind].setMatrixAt(n[c.kind], M); this.carMesh[c.kind].setColorAt(n[c.kind]++, c.hue);
        }
      }
    }
    this.carMesh.forEach((m, i) => { m.count = n[i]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    let k = 0;
    if (focus.y < 90) for (let i = 0; i < this.pedCount; i++) {
      const p = this.peds[i];
      if (Math.abs(p.z - focus.z) > 100 || Math.abs(p.x - focus.x) > 95) {
        const near = this.lines.filter((x) => Math.abs(x - focus.x) < 85); if (!near.length) continue;
        const first = Math.abs(p.z - focus.z) > 220; p.line = near[Math.floor(Math.random() * near.length)] + (Math.random() - 0.5) * 1.3; p.x = p.line; p.z = focus.z + (first ? (Math.random() - 0.5) * 196 : -Math.sign(p.v) * (92 + Math.random() * 7));
      }
      p.z += p.v * dt; let tx = p.line; if (player && Math.abs(p.z - player.z) < 2.2 && Math.abs(p.line - player.x) < 1) tx += p.line >= player.x ? 1 : -1; p.x += (tx - p.x) * Math.min(1, dt * 3);
      if (shore(this.city, p.x, p.z) > -3 || (Math.hypot(p.x - eye.x, p.z - eye.z) < 3.4 && eye.y < 6)) continue;
      M.copy(mat4(p.x, 0.13, p.z, p.v > 0 ? 0 : Math.PI, p.s)); this.pedMesh.setMatrixAt(k, M); this.pedMesh.setColorAt(k++, p.c);
    }
    this.pedMesh.count = k; this.pedMesh.instanceMatrix.needsUpdate = true; if (this.pedMesh.instanceColor) this.pedMesh.instanceColor.needsUpdate = true;
    this.boats.forEach((b, i) => { b.m.position.z += b.v * dt; if (b.m.position.z > 330) b.m.position.z = this.city.north - 200; if (b.m.position.z < this.city.north - 220) b.m.position.z = 320; b.m.rotation.set(Math.sin(time * 0.8 + i) * 0.03, b.v > 0 ? 0 : Math.PI, Math.sin(time + i * 2) * 0.05); });
    for (let i = 0; i < 24; i++) { const a = time * (0.12 + (i % 5) * 0.02) + i, R = 26 + (i % 7) * 11, s = i % 2 ? 1 : -1, x = s * 222 + Math.cos(a) * R * 0.6, z = focus.z - 40 + Math.sin(a) * R * 2; M.compose(new THREE.Vector3(x, 22 + (i % 6) * 7 + Math.sin(a * 3) * 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, -0.3)), new THREE.Vector3(1.1, 0.4 + Math.sin(time * 5 + i * 2) * 1.6, 1.1)); this.birds.setMatrixAt(i, M); }
    this.birds.count = 24; this.birds.instanceMatrix.needsUpdate = true;
    if (this.world.crane) this.world.crane.rotation.y = Math.sin(time * 0.07) * 1.6;
  }
  dispose() { this.trash.forEach((d) => d.dispose()); }
}
