import * as THREE from 'three';
import { patch } from './shading';

/** One texture for all the text in the city. */
export class Signs {
  cv = document.createElement('canvas'); g: CanvasRenderingContext2D; tex: THREE.CanvasTexture;
  private x = 0; private y = 0; private row = 0; private map = new Map<string, number[]>();
  p: number[] = []; n: number[] = []; u: number[] = [];
  constructor(public W = 2048, public H = 2048) {
    this.cv.width = W; this.cv.height = H; this.g = this.cv.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
  }
  cell(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    if (this.map.has(key)) return;
    if (this.x + w > this.W) { this.x = 0; this.y += this.row; this.row = 0; }
    if (this.y + h > this.H) throw new Error('atlas plein');
    this.g.save(); this.g.beginPath(); this.g.rect(this.x, this.y, w, h); this.g.clip(); this.g.translate(this.x, this.y); draw(this.g, w, h); this.g.restore();
    const e = 1.5; this.map.set(key, [(this.x + e) / this.W, 1 - (this.y + h - e) / this.H, (this.x + w - e) / this.W, 1 - (this.y + e) / this.H]);
    this.x += w; this.row = Math.max(this.row, h);
  }
  text(key: string, w: number, h: number, txt: string, bg: string, fg: string, size = 0.62, weight = 700) {
    this.cell(key, w, h, (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      let s = h * size; const font = () => (g.font = `${weight} ${s}px "Inter Tight Variable", Helvetica, sans-serif`); font();
      while (g.measureText(txt).width > w * 0.9 && s > 6) { s *= 0.94; font(); }
      g.fillText(txt, w / 2, h * 0.53);
    });
  }
  /** Vertical panel with normal (sin ry, 0, cos ry). */
  wall(key: string, x: number, y: number, z: number, w: number, h: number, ry: number) {
    const c = Math.cos(ry), s = Math.sin(ry), uv = this.map.get(key)!, k = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
    for (const [a, b] of k) { this.p.push(x + (c * a * w) / 2, y + b * h, z - (s * a * w) / 2); this.n.push(s, 0, c); this.u.push(a < 0 ? uv[0] : uv[2], b ? uv[3] : uv[1]); }
  }
  flat(key: string, x: number, y: number, z: number, w: number, d: number) {
    const uv = this.map.get(key)!;
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]]) { this.p.push(x + (a * w) / 2, y, z + (b * d) / 2); this.n.push(0, 1, 0); this.u.push(a < 0 ? uv[0] : uv[2], b > 0 ? uv[1] : uv[3]); }
  }
  build(emi = 'emi=diffuseColor.rgb*(.10+uNight*.45);', key = 'sign') {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    this.tex.needsUpdate = true;
    const m = patch(new THREE.MeshLambertMaterial({ map: this.tex, alphaTest: 0.35 }), { key, emissive: emi });
    return new THREE.Mesh(b, m);
  }
}
export const SHOPS: [string, string, string][] = [
  ['MERGE DELI', '#c8372d', '#fff5df'], ['PULL REQUEST COFFEE', '#14322a', '#f3e9cf'], ['REBASE PIZZA $1.50', '#e8b62c', '#8a1f16'], ['FORK & SPOON', '#f1ead8', '#1d3a2e'],
  ['STASH VINTAGE', '#5a3a6b', '#ffe9b8'], ['CHERRY-PICK MARKET', '#fff', '#c21f3a'], ['HOTEL 404', '#101820', '#ff7a59'], ['BLAME & SONS, ATTORNEYS', '#efe6d0', '#3a2a1c'],
  ['DIFF BARBER SHOP', '#1f4b8f', '#fff'], ['README BOOKS', '#0f5a43', '#f6e7b4'], ['HEAD DETACHED HATS', '#24211f', '#f2c14e'], ['SQUASH RACKET CLUB', '#2c8a5b', '#fff'],
  ['BAGEL -M "FRESH"', '#f3d9a4', '#5b3413'], ['FORCE PUSH GYM', '#111', '#e8503a'], ['LGTM LAUNDROMAT', '#bfe3ee', '#164a63'], ['MAIN BRANCH BANK', '#e9e2cf', '#1c3d31'],
  ['ORIGIN FLOWERS', '#fbe4e6', '#2d6a43'], ['.GITIGNORE BAR', '#1a1420', '#f0a7ff'], ['NODE_MODULES STORAGE', '#e36f2c', '#fff'], ['HOTFIX HOT DOGS', '#d42e2e', '#ffe45c'],
];
