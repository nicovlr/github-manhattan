import * as THREE from 'three';

const tmpC = new THREE.Color(), tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpN = new THREE.Vector3(), nm = new THREE.Matrix3();
export type Col = string | THREE.Color;
export interface At { x?: number; y?: number; z?: number; ry?: number; rx?: number; rz?: number }

/** Collects small coloured parts and merges them into one geometry. */
export class Geo {
  p: number[] = []; n: number[] = []; c: number[] = []; g: number[] = []; limb: number[] = []; hip: number[] = [];
  base = new THREE.Matrix4(); glow = 0; swing = 0; pivot = 0;
  add(geo: THREE.BufferGeometry, col: Col, a: At = {}) {
    const src = geo.index ? geo.toNonIndexed() : geo; src.computeVertexNormals();
    tmpM.makeRotationFromEuler(new THREE.Euler(a.rx ?? 0, a.ry ?? 0, a.rz ?? 0, 'YXZ')).setPosition(a.x ?? 0, a.y ?? 0, a.z ?? 0).premultiply(this.base);
    nm.getNormalMatrix(tmpM); tmpC.set(col as string);
    const P = src.attributes.position, N = src.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      tmpV.fromBufferAttribute(P, i).applyMatrix4(tmpM); tmpN.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.p.push(tmpV.x, tmpV.y, tmpV.z); this.n.push(tmpN.x, tmpN.y, tmpN.z); this.c.push(tmpC.r, tmpC.g, tmpC.b);
      this.g.push(this.glow); this.limb.push(this.swing); this.hip.push(this.pivot);
    }
    return this;
  }
  /** Box resting on y. */
  box(w: number, h: number, d: number, col: Col, a: At = {}) { return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), col, a); }
  cyl(r0: number, r1: number, h: number, seg: number, col: Col, a: At = {}) { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg).translate(0, h / 2, 0), col, a); }
  ball(r: number, col: Col, a: At = {}, det = 1) { return this.add(new THREE.IcosahedronGeometry(r, det), col, a); }
  /** Horizontal rectangle, faster than add. */
  floor(x0: number, x1: number, z0: number, z1: number, y: number, col: Col, inner?: Col) {
    tmpC.set(col as string); const q = [x0, z1, x1, z1, x1, z0, x0, z1, x1, z0, x0, z0];
    for (let i = 0; i < 12; i += 2) {
      if (inner) tmpC.set((i % 4 ? inner : col) as string);
      this.p.push(q[i], y, q[i + 1]); this.n.push(0, 1, 0); this.c.push(tmpC.r, tmpC.g, tmpC.b); this.g.push(this.glow); this.limb.push(0); this.hip.push(0);
    }
    return this;
  }
  quad(pts: number[][], cols: Col[]) {
    const k = [0, 1, 2, 0, 2, 3];
    for (const i of k) { tmpC.set(cols[i] as string); this.p.push(pts[i][0], pts[i][1], pts[i][2]); this.n.push(0, 1, 0); this.c.push(tmpC.r, tmpC.g, tmpC.b); this.g.push(this.glow); this.limb.push(0); this.hip.push(0); }
    return this;
  }
  build(limbs = false) {
    const b = new THREE.BufferGeometry(), f = (a: number[], k: number) => new THREE.Float32BufferAttribute(a, k);
    b.setAttribute('position', f(this.p, 3)); b.setAttribute('normal', f(this.n, 3)); b.setAttribute('color', f(this.c, 3)); b.setAttribute('aG', f(this.g, 1));
    if (limbs) { b.setAttribute('aLimb', f(this.limb, 1)); b.setAttribute('aHip', f(this.hip, 1)); }
    b.computeBoundingSphere(); return b;
  }
}

export interface Skin { st: number; wall: Col; glass: Col; bay: number; floor: number; seed: number; roof?: Col }
type P2 = [number, number];
/** Facade prisms with coordinates in bays and floors. */
export class Facade {
  p: number[] = []; n: number[] = []; c: number[] = []; c2: number[] = []; u: number[] = []; i: number[] = [];
  private a = new THREE.Color(); private b = new THREE.Color(); private r = new THREE.Color();
  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, st: number, seed: number, col: THREE.Color) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(col.r, col.g, col.b); this.c2.push(this.b.r, this.b.g, this.b.b); this.u.push(u, w); this.i.push(st, seed);
  }
  prism(poly: P2[], y0: number, y1: number, s: Skin, top = 1, cx = 0, cz = 0) {
    this.a.set(s.wall as string); this.b.set(s.glass as string); this.r.set((s.roof ?? s.wall) as string);
    const fl = Math.max(1, Math.round((y1 - y0) / s.floor)), k = poly.length; let run = 0;
    const T = poly.map(([x, z]): P2 => [cx + (x - cx) * top, cz + (z - cz) * top]);
    for (let j = 0; j < k; j++) {
      const A = poly[j], B = poly[(j + 1) % k], C = T[j], D = T[(j + 1) % k], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const nx = -(B[1] - A[1]) / len, nz = (B[0] - A[0]) / len, bays = Math.max(1, Math.round(len / s.bay)), u0 = run, u1 = run + bays; run = u1 + 3;
      const q: [P2, number, number, number][] = [[A, y0, u0, 0], [B, y0, u1, 0], [D, y1, u1, fl], [A, y0, u0, 0], [D, y1, u1, fl], [C, y1, u0, fl]];
      for (const [e, y, u, w] of q) this.v(e[0], y, e[1], nx, 0, nz, u, w, s.st, s.seed, this.a);
    }
    for (let j = 1; j < k - 1; j++) for (const e of [T[0], T[j], T[j + 1]]) this.v(e[0], y1, e[1], 0, 1, 0, 0, 0, 0, s.seed, this.r);
    return this;
  }
  /** Point order: normals face outwards. */
  static rect(x: number, z: number, w: number, d: number): P2[] { return [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]]; }
  static round(x: number, z: number, w: number, d: number, r: number, seg = 4): P2[] {
    const o: P2[] = [], cs: [number, number, number][] = [[-1, 1, Math.PI], [1, 1, Math.PI / 2], [1, -1, 0], [-1, -1, -Math.PI / 2]];
    for (const [sx, sz, a0] of cs) for (let i = 0; i <= seg; i++) {
      const a = a0 - (i / seg) * (Math.PI / 2);
      o.push([x + sx * (w / 2 - r) + Math.cos(a) * r, z + sz * (d / 2 - r) + Math.sin(a) * r]);
    }
    return o;
  }
  box(x: number, z: number, w: number, d: number, y0: number, y1: number, s: Skin, top = 1) { return this.prism(Facade.rect(x, z, w, d), y0, y1, s, top, x, z); }
  build() {
    const b = new THREE.BufferGeometry(), f = (a: number[], k: number) => new THREE.Float32BufferAttribute(a, k);
    b.setAttribute('position', f(this.p, 3)); b.setAttribute('normal', f(this.n, 3)); b.setAttribute('color', f(this.c, 3)); b.setAttribute('aC2', f(this.c2, 3)); b.setAttribute('aU', f(this.u, 2)); b.setAttribute('aI', f(this.i, 2));
    b.computeBoundingSphere(); return b;
  }
}

/** Instances sorted along the island: only the visible slice goes to the GPU. */
export class Strip {
  mesh: THREE.InstancedMesh; private m: Float32Array; private c: Float32Array | null = null; private z: number[]; private last = 1e9;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, items: { m: THREE.Matrix4; c?: THREE.Color }[], public range: number, depth?: THREE.Material) {
    items.sort((a, b) => b.m.elements[14] - a.m.elements[14]);
    this.z = items.map((i) => i.m.elements[14]);
    this.m = new Float32Array(items.length * 16); items.forEach((it, i) => this.m.set(it.m.elements, i * 16));
    this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length)); this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (items[0]?.c) { this.c = new Float32Array(items.length * 3); items.forEach((it, i) => it.c!.toArray(this.c!, i * 3)); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(this.c.slice(), 3); }
    if (depth) { this.mesh.castShadow = true; this.mesh.customDepthMaterial = depth; }
    this.mesh.count = 0;
  }
  update(z: number, scale = 1, force = false) {
    if (!force && Math.abs(z - this.last) < 14) return; this.last = z;
    const R = this.range * scale; let a = 0, b = this.z.length;
    while (a < b && this.z[a] > z + R) a++;
    while (b > a && this.z[b - 1] < z - R) b--;
    (this.mesh.instanceMatrix.array as Float32Array).set(this.m.subarray(a * 16, b * 16)); this.mesh.instanceMatrix.needsUpdate = true;
    if (this.c) { (this.mesh.instanceColor!.array as Float32Array).set(this.c.subarray(a * 3, b * 3)); this.mesh.instanceColor!.needsUpdate = true; }
    this.mesh.count = b - a;
  }
}
export const mat4 = (x: number, y: number, z: number, ry = 0, s = 1, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, sy, s));
