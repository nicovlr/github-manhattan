import * as THREE from 'three';
import { rng } from './data';
import { BD, BW, type Cell, type City, type Solid } from './layout';
import { Facade, mat4, type Skin } from './geo';
import { SHOPS, type Signs } from './signs';

export const LEVEL = ['#9be9a8', '#40c463', '#30a14e', '#216e39'];
const GLASS = ['#4fa87e', '#2f9068', '#217a57', '#12523e'], WALL = ['#8bcb98', '#52b06f', '#3f955b', '#2f6c49'], RIM = ['#bdf5c0', '#8ff0a0', '#7be892', '#a6f06a'];
const STONE = '#e6dcc4', BRICKS = ['#a4553f', '#8c4636', '#b8765a', '#c9a77c', '#7a4b3a', '#d2c3a5'], DARK = '#22302b', WINDOW = '#2b4a45';
export type PropSink = (kind: string, m: THREE.Matrix4, c?: THREE.Color) => void;

export function buildCell(city: City, cell: Cell, F: Facade, signs: Signs, prop: PropSink) {
  const r = rng(cell.seed), pick = <T>(a: T[]) => a[Math.floor(r() * a.length)], lv = Math.max(1, cell.day!.level) - 1, seed = cell.seed % 97;
  const { x: X, z: Z, h } = cell;
  const solid = (x: number, z: number, w: number, d: number, y1: number): Solid => { const s = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y1, cell }; city.addSolid(s); return s; };
  const skin = (st: number, wall: string, glass: string, bay: number, floor: number, roof?: string): Skin => ({ st, wall, glass, bay, floor, seed, roof });
  const plain = (c: string, roof?: string): Skin => skin(0, c, c, 4, 4, roof);
  const tint = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
  const green = tint(WALL[lv], pick(['#6fb7a0', '#8fae5a', '#3f8f6a']), r() * 0.28), stoneGreen = tint(green, STONE, 0.22), roofC = LEVEL[lv], rim = RIM[lv];

  const cap = (poly: [number, number][], cx: number, cz: number, y: number) => {
    const sc = (k: number) => poly.map(([a, b]): [number, number] => [cx + (a - cx) * k, cz + (b - cz) * k]);
    F.prism(sc(1.025), y, y + 0.9, plain(rim, rim)); F.prism(sc(0.93), y + 0.9, y + 1, plain(roofC, roofC));
  };
  const clutter = (x: number, z: number, w: number, d: number, y: number, number = true) => {
    const mw = w * (0.3 + r() * 0.15), md = d * (0.3 + r() * 0.15), mx = x - w * 0.18, mz = z - d * 0.16;
    if (h > 26 && number && r() < 0.5 && cell.day) {
      F.prism(Facade.round(mx, mz, 8.4, 8.4, 4.19, 6), y, y + 0.7, plain('#dfe8d8', '#17382c')); solid(mx, mz, 8, 8, y + 0.7);
      signs.flat('n' + Number(cell.day.date.slice(8)), mx, y + 0.76, mz, 7.6, 7.6);
    } else {
      F.box(mx, mz, mw, md, y, y + 2.6 + r() * 2, plain(tint(STONE, green, 0.3), '#cfd8c4')); solid(mx, mz, mw, md, y + 3.5);
      if (r() < 0.5) F.box(mx, mz, mw * 0.5, md * 0.5, y + 3, y + 5.5, plain('#54685e'));
      if (h > 60) { F.box(mx + mw * 0.3, mz, 0.25, 0.25, y + 3, y + 12, plain('#38463f')); F.box(mx + mw * 0.3, mz, 0.6, 0.6, y + 12, y + 12.7, skin(5, '#ff5136', '#ff5136', 1, 1, '#ff5136')); }
    }
    for (let i = 0; i < 3; i++) F.box(x + w * (0.05 + i * 0.13), z + d * 0.3, 1.5, 1.8, y, y + 1.1, plain('#b9c4b6', '#7e8e84'));
    if (r() < 0.55) { const px = x + w * 0.24, pz = z - d * 0.22; r() < 0.45 ? F.box(px, pz, w * 0.26, d * 0.24, y, y + 0.35, plain('#e8efe2', '#63d6cf')) : F.box(px, pz, w * 0.28, d * 0.28, y, y + 0.4, plain('#8a5b3e', '#7da342')); }
  };
  const shop = (x: number, z: number, w: number, d: number, base: number, wall: string) => {
    const col = pick(['#c0392b', '#1f5f4a', '#22384f', '#e0a526', '#efe6d0']);
    F.box(x, z, w, d, 0.15, base, skin(5, wall, col, 3.2, 6, wall));
  };
  const sign = (x: number, y: number, z: number, w: number, ry: number) => signs.wall('s' + Math.floor(r() * SHOPS.length), x, y, z, w, w / 7, ry);
  const awning = (x: number, z: number, w: number, dz: number) => {
    const c = pick(['#d8442f', '#2f8f5b', '#e8b62c', '#f0ead9', '#2d5d8f']);
    F.prism([[x - w / 2, z + (dz > 0 ? 1.5 : 0)], [x + w / 2, z + (dz > 0 ? 1.5 : 0)], [x + w / 2, z - (dz > 0 ? 0 : 1.5)], [x - w / 2, z - (dz > 0 ? 0 : 1.5)]], 2.75, 3.05, plain(c));
  };

  // Rows of small houses: every lot has its own door and details.
  const rows = (x0: number, x1: number, top: number, forceMax: boolean, zc = Z, depth = BD) => {
    const brown = top < 15, lw = brown ? 6 : 7.6, n = Math.max(1, Math.round((x1 - x0) / lw)), w = (x1 - x0) / n, dd = depth / 2 - 0.6;
    const star = Math.floor(r() * n);
    for (const side of [1, -1]) for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * w, zz = zc + side * (depth / 2 - dd / 2 - (brown ? 1.1 : 0)), d2 = dd - (brown ? 1.1 : 0), front = zz + (side * d2) / 2;
      const hero = forceMax && i === star && side > 0, hh = hero ? top : top * (0.68 + r() * 0.2), wall = hero || r() < (forceMax ? 0.42 : 0.22) ? green : pick(BRICKS);
      const b = brown ? 0.15 : 4.1;
      if (!brown) { shop(x, zz, w, d2, b, wall); if (r() < 0.6) awning(x, front, w * 0.8, side); if (r() < 0.75) sign(x, 3.2, front + side * 0.06, Math.min(w * 0.92, 6.4), side > 0 ? 0 : Math.PI); }
      F.box(x, zz, w, d2, b, hh, skin(brown ? 6 : 2, wall, WINDOW, brown ? 2 : 2.4, 3.3, hero ? roofC : r() < 0.35 ? '#8b9a86' : '#5c6962'));
      F.box(x, zz + side * 0.25, w + 0.1, d2 + 0.5, hh, hh + 0.75, plain(tint(wall, '#ffffff', 0.25), hero ? roofC : '#6d7a70'));
      const s = solid(x, zz, w, d2, hh + 0.75); if (hero) { cell.hero = s; cell.roof = { x, y: hh + 0.75, z: zz }; }
      if (brown) {
        const dx = x - w * 0.25;
        for (let k = 0; k < 4; k++) F.box(dx, front + side * (0.35 + k * 0.42), 1.5, 0.44, 0.15, 1.35 - k * 0.3, plain(tint(wall, '#d8c8ae', 0.3)));
        F.box(dx, front + side * 0.06, 1.25, 0.16, 1.35, 3.7, plain(pick(['#123c2c', '#6b1f1c', '#16283d', '#2b1d14'])));
        F.box(dx, front + side * 0.2, 1.8, 0.5, 3.75, 4.05, plain(tint(wall, '#ffffff', 0.3)));
      } else if (r() < 0.7) { // fire escape
        const fc = '#26302c', fz = front + side * 0.55, fw = w * 0.52;
        for (let y = 7.4, k = 0; y < hh - 1.5; y += 3.3, k++) {
          F.box(x, fz, fw, 1.05, y, y + 0.09, plain(fc)); F.box(x, fz + side * 0.52, fw, 0.05, y + 0.85, y + 0.93, plain(fc)); F.box(x, fz + side * 0.52, fw, 0.04, y + 0.42, y + 0.47, plain(fc));
          for (const q of [-1, 1]) F.box(x + (q * fw) / 2, fz + side * 0.5, 0.06, 0.06, y, y + 0.93, plain(fc));
          if (y + 3.3 < hh - 1.5) for (let j = 0; j < 7; j++) F.box(x + (k % 2 ? 1 : -1) * (fw * 0.36 - (j * fw * 0.72) / 6), fz, 0.62, 0.5, y + 0.2 + j * 0.45, y + 0.27 + j * 0.45, plain(fc));
        }
      }
      if (!brown && !hero && r() < 0.45) { prop('tank', mat4(x + 1, hh + 0.7, zz, r() * 6)); }
    }
  };

  if (cell.best) { // the best day: the grande dame of the island
    const s = skin(3, tint(STONE, WALL[lv], 0.38), '#29493d', 2, 3.7, roofC), y = [18, h * 0.3, h * 0.42, h * 0.82, h * 0.9, h * 0.96];
    shop(X, Z, 40, 22, 5.2, STONE); F.box(X, Z, 40, 22, 5.2, y[0], s); solid(X, Z, 40, 22, y[0]);
    F.box(X, Z, 31, 18.5, y[0], y[1], s); solid(X, Z, 31, 18.5, y[1]); F.box(X, Z, 25, 16, y[1], y[2], s); solid(X, Z, 25, 16, y[2]);
    F.box(X, Z, 18, 13.5, y[2], y[3], s); F.box(X, Z, 10, 15.5, y[2], y[3] - 6, s);
    cap(Facade.rect(X, Z, 18, 13.5), X, Z, y[3]); cell.hero = solid(X, Z, 18, 15, y[3] + 1);
    F.box(X, Z, 11, 8.5, y[3] + 1, y[4], s, 0.92); solid(X, Z, 11, 8.5, y[4]); F.box(X, Z, 7, 6, y[4], y[5], skin(5, '#c8f2a0', '#c8f2a0', 1.2, 3, roofC), 0.75); F.box(X, Z, 3.6, 3.6, y[5], h, plain('#d5e6cf'), 0.5);
    F.box(X, Z, 1, 1, h, h + 26, plain('#e6efe0'), 0.2); solid(X, Z, 7, 6, h);
    cell.roof = { x: X + 7.3, y: y[3] + 1, z: Z + 5.4 }; cell.floors = Math.round(h / 3.7); return;
  }
  if (h < 24) { rows(X - BW / 2, X + BW / 2, h, true); cell.floors = Math.max(1, Math.round(h / 3.3)); return; }

  const side = r() < 0.5 ? -1 : 1, solo = r() < 0.3 && h > 40;
  const w = solo ? 34 : Math.min(28, 19 + h * 0.05 + r() * 4), d = 20 + r() * 2, x = solo ? X : X + side * (BW / 2 - w / 2);
  if (!solo) { const a = X - side * (BW / 2), b = x - (side * w) / 2 - side * 0.4; rows(Math.min(a, b), Math.max(a, b), Math.min(h * 0.62, 11 + r() * 12), false); }
  const base = 5, t = r();
  if (h < 46 && t < 0.62) { // masonry loft, green at the edge of the bricks
    const wall = r() < 0.6 ? stoneGreen : tint(pick(BRICKS), green, 0.5);
    shop(x, Z, w, d, base, STONE); F.box(x, Z, w, d, base, h, skin(2, wall, WINDOW, 2.6, 3.5)); F.box(x, Z, w + 0.7, d + 0.7, h * 0.72, h * 0.72 + 0.6, plain(STONE)); F.box(x, Z, w + 1.2, d + 1.2, h - 0.7, h, plain(STONE));
    cap(Facade.rect(x, Z, w, d), x, Z, h); cell.hero = solid(x, Z, w, d, h + 1);
    prop('tank', mat4(x - w * 0.24, h + 1, Z - d * 0.2, r() * 6, 1.25)); solid(x - w * 0.24, Z - d * 0.2, 3.4, 3.4, h + 7); clutter(x + 1.5, Z, w * 0.8, d * 0.8, h + 1, false);
    cell.roof = { x: x + w * 0.36, y: h + 1, z: Z + d * 0.38 };
  } else if (t < 0.36) { // 1916 setbacks
    const s = skin(r() < 0.5 ? 2 : 3, stoneGreen, r() < 0.5 ? WINDOW : tint(GLASS[lv], '#18332b', 0.4), 2.4, 3.6, roofC);
    const tiers: [number, number][] = [[1, 0.4], [0.82, 0.62], [0.66, 0.82], [0.5, 1]]; let y0 = base; shop(x, Z, w, d, base, STONE);
    tiers.forEach(([k, f], i) => { const y1 = h * f, ww = w * k, dw = d * k; F.box(x, Z, ww, dw, y0, y1, s); if (i < 3) F.box(x, Z, ww + 0.4, dw + 0.4, y1 - 0.8, y1 + 0.35, plain(rim, roofC)); const so = solid(x, Z, ww, dw, y1 + (i < 3 ? 0.35 : 1)); if (i === 3) cell.hero = so; y0 = y1; });
    cap(Facade.rect(x, Z, w * 0.5, d * 0.5), x, Z, h); prop('tank', mat4(x - w * 0.1, h + 1, Z, r() * 6, 1.2)); solid(x - w * 0.1, Z, 3.4, 3.4, h + 7);
    cell.roof = { x: x + w * 0.19, y: h + 1, z: Z + d * 0.17 };
  } else if (t < 0.56 && h > 70) { // Art Deco with a crown
    const s = skin(3, stoneGreen, '#24463a', 2, 3.6, roofC), y = [h * 0.22, h * 0.7]; shop(x, Z, w, d, base, STONE);
    F.box(x, Z, w, d, base, y[0], s); solid(x, Z, w, d, y[0]); F.box(x, Z, w * 0.72, d * 0.78, y[0], y[1], s); cap(Facade.rect(x, Z, w * 0.72, d * 0.78), x, Z, y[1]); cell.hero = solid(x, Z, w * 0.72, d * 0.78, y[1] + 1);
    let cw = w * 0.5, cd = d * 0.54, cy = y[1] + 1; const step = (h - cy) / 5;
    for (let i = 0; i < 5; i++) { F.box(x, Z, cw, cd, cy, cy + step, i % 2 ? skin(5, rim, '#b7f07c', 1.4, step, rim) : s); if (!i) solid(x, Z, cw, cd, h); cy += step; cw *= 0.8; cd *= 0.8; }
    F.box(x, Z, 1.6, 1.6, h, h * 1.16, plain('#dfeedd'), 0.12);
    cell.roof = { x: x + w * 0.3, y: y[1] + 1, z: Z + d * 0.32 };
  } else if (t < 0.7 && h > 120) { // spire
    const sq = 15, s = skin(1, tint(STONE, green, 0.35), GLASS[lv], 3, 4, roofC); shop(x, Z, w, d, base, STONE); F.box(x, Z, w, d, base, 13, skin(4, stoneGreen, GLASS[lv], 3, 4, roofC)); solid(x, Z, w, d, 13);
    for (let y = 13; y < h; y += 34) { const e = Math.min(h, y + 31.5); F.box(x, Z, sq, sq, y, e, s); if (e < h) F.box(x, Z, sq - 1.5, sq - 1.5, e, Math.min(h, e + 2.5), plain(DARK)); }
    cap(Facade.rect(x, Z, sq, sq), x, Z, h); cell.hero = solid(x, Z, sq, sq, h + 1); cell.roof = { x: x + 4.5, y: h + 1, z: Z + 4.5 };
    F.box(x - 2, Z - 2, 5, 5, h + 1, h + 4, plain('#cfdcc9', roofC)); solid(x - 2, Z - 2, 5, 5, h + 4);
  } else if (t < 0.84) { // rounded glass tower with fins
    const rad = r() < 0.45 ? 8.5 : 3.5, poly = Facade.round(x, Z, w - 1, d - 1, rad, rad > 5 ? 7 : 3), s = skin(1, tint(rim, green, 0.55), GLASS[lv], 1.9, 3.7, roofC), y1 = h * (0.55 + r() * 0.15);
    F.prism(Facade.round(x, Z, w - 3, d - 3, rad * 0.8, 4), 0.15, base, skin(5, STONE, STONE, 3, 6)); const tw = r() < 0.5 && h > 55;
    F.prism(poly, base, tw ? y1 : h, s); solid(x, Z, w - 1, d - 1, tw ? y1 : h + 1);
    for (let y = base; y < (tw ? y1 : h); y += 3.7 * (rad > 5 ? 3 : 6)) F.prism(Facade.round(x, Z, w - 0.1, d - 0.1, rad + 0.4, rad > 5 ? 7 : 3), y, y + 0.3, plain(STONE));
    let k = 1; if (tw) { k = 0.74; const p2 = poly.map(([a, b]): [number, number] => [x + (a - x) * k, Z + (b - Z) * k]); F.prism(p2, y1, h, s); cap(p2, x, Z, h); cell.hero = solid(x, Z, (w - 1) * k, (d - 1) * k, h + 1); } else { cap(poly, x, Z, h); cell.hero = city.solids[city.solids.length - 1]; }
    clutter(x, Z, (w - 1) * k * 0.86, (d - 1) * k * 0.86, h + 1); cell.roof = { x: x + w * 0.3 * k, y: h + 1, z: Z + d * 0.32 * k };
  } else { // International Style slab over a glass lobby
    const s = skin(r() < 0.5 ? 1 : 4, tint(green, '#f0efe0', 0.2), GLASS[lv], 2.2, 3.7, roofC), sd = d * 0.82; F.box(x, Z, w - 3, sd - 3, 0.15, base, skin(5, STONE, STONE, 3, 6));
    F.box(x, Z, w, sd, base, h, s); for (const a of [-1, 0, 1]) for (const b of [-1, 1]) F.box(x + a * (w / 2 - 0.8), Z + b * (sd / 2 - 0.8), 0.9, 0.9, 0.15, base, plain(STONE));
    for (const a of [-1, 1]) F.box(x + (a * w) / 2, Z, 0.8, sd * 0.55, base, h + 0.4, plain(r() < 0.5 ? '#b08a63' : stoneGreen));
    cap(Facade.rect(x, Z, w, sd), x, Z, h); cell.hero = solid(x, Z, w, sd, h + 1); clutter(x, Z, w * 0.86, sd * 0.86, h + 1); cell.roof = { x: x + w * 0.32, y: h + 1, z: Z + sd * 0.32 };
  }
  cell.floors = Math.round(h / 3.6);
  const ex = solo ? X + side * 17 : X + side * (BW / 2); // canopy over the avenue
  F.box(ex + side * 1.2, Z, 2.6, 5, 3.6, 3.85, plain(rim)); F.box(ex + side * 0.1, Z, 0.3, 3.4, 0.15, 3.4, skin(5, '#d9e6cf', '#d9e6cf', 1.7, 3.4));
  if (r() < 0.8) sign(ex + side * 0.12, 4.05, Z + 6.2, 5.6, (side * Math.PI) / 2);
}
