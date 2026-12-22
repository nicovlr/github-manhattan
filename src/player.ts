import * as THREE from 'three';
import { BRIDGE_AVES, aveX, deckY, shore, type City, type Solid } from './layout';
import { Geo } from './geo';
import { moverDepth, moverMat } from './shading';

export interface Input { x: number; y: number; run: boolean; jump: boolean }
const RED = '#ee4f38', part = (f: (g: Geo) => void) => { const g = new Geo(); f(g); const m = new THREE.Mesh(g.build(), moverMat); m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = moverDepth; return m; };

export class Player {
  pos = new THREE.Vector3(); vel = new THREE.Vector3(); face = Math.PI; grounded = true; glide = false; moving = 0; body = new THREE.Group(); air = 0;
  onStep: (soft: boolean) => void = () => {}; onLand: (v: number) => void = () => {}; onSplash: () => void = () => {}; onGlide: (on: boolean) => void = () => {};
  private legs: THREE.Object3D[]; private arms: THREE.Object3D[]; private umbrella: THREE.Object3D; private phase = 0; private safe = new THREE.Vector3(); private held = false; private step = 0;
  constructor(public city: City) {
    const torso = part((g) => { g.cyl(0.27, 0.23, 0.58, 10, RED, { y: 0.84 }).cyl(0.23, 0.12, 0.1, 10, RED, { y: 1.42 }).cyl(0.285, 0.285, 0.09, 10, '#c93c28', { y: 0.8 }).box(0.34, 0.42, 0.17, '#1f3d33', { y: 0.93, z: -0.27 }).box(0.3, 0.09, 0.15, '#2b5546', { y: 1.35, z: -0.26 }); for (let i = 0; i < 6; i++) g.box(0.07, 0.07, 0.03, ['#9be9a8', '#40c463', '#216e39', '#30a14e', '#9be9a8', '#40c463'][i], { x: -0.09 + (i % 3) * 0.09, y: 1.06 + (i > 2 ? 0.09 : 0), z: -0.36 }); });
    const head = part((g) => { g.add(new THREE.IcosahedronGeometry(0.225, 2), RED, { y: 1.68 }).add(new THREE.SphereGeometry(0.16, 10, 8), '#e3ab84', { y: 1.67, z: 0.09 }).box(0.05, 0.06, 0.02, '#1c1a18', { x: 0.055, y: 1.67, z: 0.245 }).box(0.05, 0.06, 0.02, '#1c1a18', { x: -0.055, y: 1.67, z: 0.245 }); for (const s of [-1, 1]) g.add(new THREE.ConeGeometry(0.075, 0.17, 5), RED, { x: s * 0.12, y: 1.92, rz: -s * 0.25 }); });
    const limb = (x: number, y: number, w: number, h: number, c: string, end: string) => { const m = part((g) => g.cyl(w * 0.42, w * 0.55, h, 8, c, { y: -h }).box(w, 0.11, w * (w > 0.16 ? 1.7 : 1), end, { y: -h - 0.02, z: w > 0.16 ? 0.05 : 0 })); m.position.set(x, y, 0); return m; };
    this.legs = [limb(0.115, 0.86, 0.19, 0.84, '#27394a', '#f4efe2'), limb(-0.115, 0.86, 0.19, 0.84, '#27394a', '#f4efe2')];
    this.arms = [limb(0.29, 1.44, 0.14, 0.6, RED, '#e3ab84'), limb(-0.29, 1.44, 0.14, 0.6, RED, '#e3ab84')];
    this.umbrella = part((g) => { g.cyl(0.025, 0.025, 1.5, 5, '#3a2a1c', { y: 1.35 }); for (let i = 0; i < 8; i++) g.add(new THREE.ConeGeometry(1.35, 0.62, 1, 1, true, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? '#40c463' : '#f4efe2', { y: 2.9 }); for (let i = 0; i < 8; i++) g.add(new THREE.ConeGeometry(1.34, 0.6, 1, 1, true, (i * Math.PI) / 4, Math.PI / 4).scale(-1, 1, 1), '#2a7f45', { y: 2.88 }); });
    this.umbrella.position.x = 0.2; this.body.add(torso, head, ...this.legs, ...this.arms, this.umbrella); this.umbrella.scale.setScalar(0.001);
  }
  place(x: number, y: number, z: number, face = Math.PI) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.face = face; this.glide = false; this.grounded = true; this.safe.copy(this.pos); this.sync(0); }
  floorAt(x: number, z: number, y: number, near: Solid[]) {
    const dk = deckY(this.city, x, z); let f = dk >= 0 && y > dk - 1.5 ? dk : shore(this.city, x, z) < 0 ? 0.1 : -1.6;
    for (const s of near) if (s.y1 <= y + 0.55 && s.y1 > f && x > s.x0 - 0.12 && x < s.x1 + 0.12 && z > s.z0 - 0.12 && z < s.z1 + 0.12) f = s.y1;
    return f;
  }
  update(dt: number, i: Input, yaw: number) { const n = Math.max(1, Math.ceil(dt / 0.017)); for (let k = 0; k < n; k++) this.tick(dt / n, i, yaw); this.sync(dt); }
  private tick(dt: number, i: Input, yaw: number) {
    const mag = Math.min(1, Math.hypot(i.x, i.y)), sp = this.glide ? 15 : i.run ? 13 : 5.4, s = Math.sin(yaw), c = Math.cos(yaw);
    let wx = (i.x * c - i.y * s) * sp, wz = (-i.x * s - i.y * c) * sp;
    if (this.glide && mag < 0.1) { wx = Math.sin(this.face) * 9; wz = Math.cos(this.face) * 9; }
    const k = 1 - Math.exp(-dt * (this.grounded ? 12 : this.glide ? 1.8 : 3)); this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;
    this.moving = Math.hypot(this.vel.x, this.vel.z);
    if (this.moving > 0.4) { let d = Math.atan2(this.vel.x, this.vel.z) - this.face; d = Math.atan2(Math.sin(d), Math.cos(d)); this.face += d * (1 - Math.exp(-dt * (this.glide ? 3 : 12))); }
    const near = this.city.near(this.pos.x, this.pos.z, 2), floor0 = this.floorAt(this.pos.x, this.pos.z, this.pos.y, near);
    if (i.jump && !this.held) { if (this.grounded) { this.vel.y = 7.4; this.grounded = false; } else if (this.glide) { this.glide = false; this.onGlide(false); } else if (this.pos.y - floor0 > 2.2) { this.glide = true; this.onGlide(true); } }
    this.held = i.jump;
    this.vel.y -= 21 * dt; if (this.glide) this.vel.y = Math.max(this.vel.y, -2.6); this.vel.y = Math.max(this.vel.y, -55);
    const airborne = this.pos.y - floor0 > 1.2;
    for (const ax of ['x', 'z'] as const) {
      const old = this.pos[ax]; this.pos[ax] += this.vel[ax] * dt; let hit = false;
      for (const q of near) if (q.y1 > this.pos.y + 0.55 && this.pos.x > q.x0 - 0.38 && this.pos.x < q.x1 + 0.38 && this.pos.z > q.z0 - 0.38 && this.pos.z < q.z1 + 0.38) hit = true;
      if (!hit && !airborne) { const dk = deckY(this.city, this.pos.x, this.pos.z), edge = shore(this.city, this.pos.x, this.pos.z); if (this.pos.y < 9 && edge > -0.9 && dk < 0) hit = true; if (dk > 0.5 && this.nearAve(this.pos.x) > 6.2) hit = true; }
      if (hit) { this.pos[ax] = old; this.vel[ax] = 0; }
    }
    this.pos.x = Math.max(-560, Math.min(560, this.pos.x)); this.pos.z = Math.max(this.city.north - 260, Math.min(320, this.pos.z));
    this.pos.y += this.vel.y * dt; const f = this.floorAt(this.pos.x, this.pos.z, Math.max(this.pos.y, this.pos.y - this.vel.y * dt), near);
    const stick = this.grounded && this.vel.y <= 0 && this.pos.y - f < 0.5;
    if (this.pos.y <= f || stick) {
      if (f < -1 && this.pos.y <= f) { this.onSplash(); const dk = deckY(this.city, this.safe.x, this.safe.z); this.place(this.safe.x, Math.max(dk, this.safe.y), this.safe.z, this.face); return; }
      if (!this.grounded) this.onLand(-this.vel.y); if (this.glide) { this.glide = false; this.onGlide(false); }
      this.pos.y = f; this.vel.y = 0; this.grounded = true; this.air = 0; if (f >= 0 && shore(this.city, this.pos.x, this.pos.z) < -3) this.safe.copy(this.pos);
    } else { this.grounded = false; this.air += dt; }
  }
  private nearAve(x: number) { return Math.min(...BRIDGE_AVES.map((a) => Math.abs(x - aveX(a)))); }
  private sync(dt: number) {
    const m = this.grounded ? this.moving : 0; this.phase += dt * (m > 8 ? 13 : 4.4 + m * 0.95) * (m > 0.3 ? 1 : 0); const a = Math.min(0.95, m * 0.115), s = Math.sin(this.phase);
    const st = Math.floor(this.phase / Math.PI); if (st !== this.step && m > 0.5) { this.step = st; const c = this.pos; this.onStep(shoreSoft(this.city, c.x, c.z)); }
    this.legs[0].rotation.x = this.glide ? 0.5 : this.grounded ? s * a : 0.6; this.legs[1].rotation.x = this.glide ? 0.2 : this.grounded ? -s * a : -0.4;
    this.arms[0].rotation.x = this.glide ? Math.PI : this.grounded ? -s * a : -1.2; this.arms[1].rotation.x = this.glide ? -0.4 : this.grounded ? s * a : -1.2;
    const u = this.umbrella.scale.x + ((this.glide ? 1 : 0.001) - this.umbrella.scale.x) * Math.min(1, dt * 10); this.umbrella.scale.setScalar(u); this.umbrella.visible = u > 0.02;
    this.body.position.copy(this.pos); this.body.position.y += Math.abs(Math.cos(this.phase)) * a * 0.09; this.body.rotation.set(this.glide ? 0.22 : m > 8 ? 0.13 : 0, this.face, 0, 'YXZ');
  }
}
function shoreSoft(city: City, x: number, z: number) { const c = city.cells.find((q) => Math.abs(q.x - x) < 20 && Math.abs(q.z - z) < 12); return c?.kind === 'park' || z > 8; }

/** Orbit camera: moves in at once in front of a wall, backs off slowly. */
export class Rig {
  yaw = 0; pitch = -0.05; dist = 7; want = 7; aerial = 0; aerialOn = false; private eye = new THREE.Vector3(); private look = new THREE.Vector3(); private f = new THREE.Vector3(); init = false;
  constructor(public cam: THREE.PerspectiveCamera) {}
  turn(dx: number, dy: number) { this.yaw -= dx; this.pitch = Math.max(-1.35, Math.min(this.aerialOn ? 1.2 : 0.95, this.pitch - dy)); }
  update(dt: number, p: Player) {
    const e = 1 - Math.exp(-dt * 2.6); this.aerial += ((this.aerialOn ? 1 : 0) - this.aerial) * e; if (Math.abs(this.aerial - (this.aerialOn ? 1 : 0)) < 0.002) this.aerial = this.aerialOn ? 1 : 0;
    this.f.set(p.pos.x, p.pos.y + 2.05, p.pos.z); if (!this.init) { this.look.copy(this.f); this.init = true; }
    if (this.look.distanceTo(this.f) > 12) this.look.copy(this.f); this.look.x = this.f.x; this.look.z = this.f.z; this.look.y += (this.f.y - this.look.y) * (1 - Math.exp(-dt * 16));
    this.want = p.glide ? 12 : p.grounded ? 7.6 : 8.6; const pit = this.pitch * (1 - this.aerial) + (-0.62 + this.pitch * 0.25) * this.aerial;
    const orb = Math.min(pit * (pit > 0 ? 0.35 : 1), 0.1), c = Math.cos(orb), d = new THREE.Vector3(Math.sin(this.yaw) * c, -Math.sin(orb), Math.cos(this.yaw) * c); let max = this.want;
    if (this.aerial < 0.02) {
      for (const s of p.city.near(this.look.x, this.look.z, max + 1)) { const t = ray(this.look, d, s); if (t < max) max = Math.max(0.35, t - 0.15); }
      if (d.y < 0) max = Math.min(max, Math.max(0.6, (this.look.y - p.pos.y - 0.3) / -d.y));
      this.dist = max < this.dist ? max : this.dist + (max - this.dist) * (1 - Math.exp(-dt * 4)); if (d.y < 0) this.dist = Math.min(this.dist, max);
    } else this.dist = this.want;
    const D = this.dist + Math.pow(this.aerial, 1.5) * 430; this.eye.copy(this.look).addScaledVector(d, D); if (this.aerial < 0.02) this.eye.y = Math.max(this.eye.y, p.pos.y + 0.25);
    this.cam.position.copy(this.eye); this.cam.rotation.set(pit, this.yaw, 0, 'YXZ'); p.body.visible = this.dist > 0.9;
  }
}
function ray(o: THREE.Vector3, d: THREE.Vector3, s: Solid) {
  const g = 0.32, q = (a: number, b: number, lo: number, hi: number): [number, number] => { if (Math.abs(b) < 1e-6) return a > lo && a < hi ? [-1e9, 1e9] : [1e9, -1e9]; const t0 = (lo - a) / b, t1 = (hi - a) / b; return t0 < t1 ? [t0, t1] : [t1, t0]; };
  const X = q(o.x, d.x, s.x0 - g, s.x1 + g), Y = q(o.y, d.y, -5, s.y1 + g), Z = q(o.z, d.z, s.z0 - g, s.z1 + g), a = Math.max(X[0], Y[0], Z[0]), b = Math.min(X[1], Y[1], Z[1]); return a <= b && b > 0 ? Math.max(0, a) : 1e9;
}
