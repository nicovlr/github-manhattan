import * as THREE from 'three';
import { rng, utc } from './data';
import { AVE_ROAD, BRIDGE_AVES, HALF, PX, PZ, aveX, deckY, type Cell, type City } from './layout';
import { buildCell } from './buildings';
import { Facade, Geo, Strip, mat4, type At, type Col } from './geo';
import { SHOPS, Signs } from './signs';
import { facadeDepth, facadeMat, flatMat, groundMat, leafMat, poolMat, propDepth, propMat, seasonOf, setSeasons, waterMat } from './shading';
import { monthName, t, weekdayName } from './i18n';

const PAVE = '#a8a69a', PAVE_IN = '#77786f', LAWN = '#5d8f3c', LAWN2 = '#79a844', PATH = '#d3c4a0', IRON = '#22332c';

function kinds(): Record<string, { geo: THREE.BufferGeometry; range: number; leaf?: boolean }> {
  const mk = (f: (g: Geo) => void) => { const g = new Geo(); f(g); return g.build(); };
  return {
    trunk: { range: 260, geo: mk((g) => g.cyl(0.16, 0.1, 2.6, 5, '#5b4433').box(1.3, 0.04, 1.3, '#4c4a40')) },
    leaf: { range: 460, leaf: true, geo: mk((g) => { g.ball(1.5, '#fff', { y: 3.7 }).ball(1.15, '#dcdcdc', { x: 0.95, y: 3.1, z: 0.4 }, 0).ball(1.1, '#ececec', { x: -0.85, y: 3.3, z: -0.55 }, 0).ball(0.95, '#fff', { y: 4.85, x: 0.25 }, 0); }) },
    poplar: { range: 460, leaf: true, geo: mk((g) => { g.add(new THREE.ConeGeometry(1.05, 3.4, 7), '#e6e6e6', { y: 3.1 }).add(new THREE.ConeGeometry(0.85, 2.8, 7), '#fff', { y: 4.7, ry: 0.5 }); }) },
    lamp: { range: 330, geo: mk((g) => { g.cyl(0.13, 0.08, 6.6, 6, IRON).cyl(0.22, 0.16, 0.6, 6, IRON).box(1.9, 0.09, 0.09, IRON, { x: 0.9, y: 6.55, rz: 0.12 }); g.glow = 2.2; g.box(0.75, 0.1, 0.26, '#ffe2a0', { x: 1.9, y: 6.68 }); }) },
    light: { range: 220, geo: mk((g) => { g.cyl(0.12, 0.09, 5.4, 6, '#3b4742').box(4.4, 0.1, 0.1, '#3b4742', { x: 2.2, y: 5.2 }).box(0.42, 1.15, 0.36, '#e9ae1c', { x: 4, y: 4.3 }).box(0.42, 1.15, 0.36, '#e9ae1c', { x: 0.2, y: 2.9 }); for (const s of [1, -1]) { g.glow = 0; g.box(0.2, 0.2, 0.05, '#5a1510', { x: 4, y: 5.13, z: s * 0.19 }).box(0.2, 0.2, 0.05, '#5c4508', { x: 4, y: 4.78, z: s * 0.19 }); g.glow = 2.4; g.box(0.22, 0.22, 0.05, '#49f08a', { x: 4, y: 4.4, z: s * 0.19 }); } }) },
    hydrant: { range: 90, geo: mk((g) => g.cyl(0.17, 0.14, 0.62, 7, '#d8402c').ball(0.16, '#d8402c', { y: 0.65 }).box(0.5, 0.14, 0.14, '#e9d9b0', { y: 0.36 })) },
    bin: { range: 90, geo: mk((g) => g.cyl(0.26, 0.32, 0.85, 8, '#2d4a3c').cyl(0.28, 0.28, 0.06, 8, '#101a15', { y: 0.84 })) },
    mail: { range: 90, geo: mk((g) => g.box(0.62, 1, 0.6, '#23509b', { y: 0.2 }).add(new THREE.CylinderGeometry(0.3, 0.3, 0.62, 8), '#23509b', { y: 1.2, rz: Math.PI / 2 }).box(0.5, 0.2, 0.5, '#183a72')) },
    news: { range: 90, geo: mk((g) => { ['#d63f2e', '#f1c232', '#2f8f5b', '#e9e4d6'].forEach((c, i) => g.box(0.46, 0.95, 0.45, c, { x: i * 0.52, y: 0.12 }).box(0.36, 0.34, 0.02, '#1b2622', { x: i * 0.52, y: 0.62, z: 0.23 })); }) },
    bench: { range: 120, geo: mk((g) => g.box(1.8, 0.08, 0.5, '#5e7f45', { y: 0.45 }).box(1.8, 0.42, 0.07, '#5e7f45', { y: 0.6, z: -0.24 }).box(0.1, 0.45, 0.45, IRON, { x: -0.75 }).box(0.1, 0.45, 0.45, IRON, { x: 0.75 })) },
    cart: { range: 160, geo: mk((g) => { g.box(2.1, 0.95, 1, '#d7dcd8', { y: 0.35 }).box(2.12, 0.35, 1.02, '#d8402c', { y: 0.6 }).cyl(0.28, 0.28, 0.12, 8, '#222', { x: -0.7, y: 0.28, z: 0.5, rx: Math.PI / 2 }).cyl(0.28, 0.28, 0.12, 8, '#222', { x: 0.7, y: 0.28, z: 0.5, rx: Math.PI / 2 }).cyl(0.03, 0.03, 1.4, 5, '#999', { y: 1.3 }); for (let i = 0; i < 8; i++) { const c = new THREE.ConeGeometry(1.6, 0.6, 1, 1, true, (i * Math.PI) / 4, Math.PI / 4); g.add(c, i % 2 ? '#f7d046' : '#2a62b8', { y: 2.75 }); } }) },
    stack: { range: 200, geo: mk((g) => { for (let i = 0; i < 6; i++) g.cyl(0.36, 0.36, 0.5, 10, i % 2 ? '#f4f0e6' : '#f06a25', { y: i * 0.5 }); g.cyl(0.6, 0.5, 0.15, 10, '#444'); }) },
    subway: { range: 240, geo: mk((g) => { g.box(1.9, 0.04, 4.2, '#0d1512', { y: 0.01 }); for (let i = 0; i < 5; i++) g.box(1.7, 0.02, 0.4, i % 2 ? '#525a55' : '#39403c', { y: 0.05, z: 1.7 - i * 0.42 }); for (const s of [-1, 1]) { g.box(0.07, 1, 4.2, '#1f6b45', { x: s * 0.95 }).box(0.13, 0.08, 4.3, '#2f9160', { x: s * 0.95, y: 1 }).cyl(0.07, 0.07, 2.5, 6, '#1f6b45', { x: s * 0.95, z: 2.1 }); } g.box(1.9, 1, 0.07, '#1f6b45', { z: -2.1 }).box(2, 0.5, 0.1, '#111', { y: 2.05, z: 2.1 }); g.glow = 2.3; for (const s of [-1, 1]) g.ball(0.24, '#7df08c', { x: s * 0.95, y: 2.75, z: 2.1 }); }) },
    tank: { range: 700, geo: mk((g) => { for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(0.16, 2.5, 0.16, '#3a3f38', { x: a, z: b }); g.box(2.7, 0.14, 2.7, '#3a3f38', { y: 2.4 }).cyl(1.45, 1.38, 2.7, 10, '#8d6340', { y: 2.5 }).cyl(1.49, 1.49, 0.09, 10, '#4a3626', { y: 3.2 }).cyl(1.46, 1.46, 0.09, 10, '#4a3626', { y: 4.3 }).cyl(1.6, 0.04, 1.1, 10, '#59654f', { y: 5.2 }); }) },
    buoy: { range: 500, geo: mk((g) => { g.cyl(1, 0.8, 0.6, 8, '#e0482f').cyl(0.6, 0.2, 1.6, 6, '#f0a92c', { y: 0.6 }); g.glow = 2.5; g.ball(0.18, '#ffd060', { y: 2.4 }); }) },
    rail: { range: 200, geo: mk((g) => { g.box(0.07, 0.07, 4, IRON, { y: 1.05 }).box(0.05, 0.05, 4, IRON, { y: 0.6 }); for (let i = 0; i < 4; i++) g.box(0.06, 1.05, 0.06, IRON, { z: -1.5 + i }); }) },
  };
}

function suspension(g: Geo, len: number, deck: (s: number) => number, h: number, stone: string, wide = 7) {
  const n = Math.max(16, Math.round(len / 9)), T = [0.2, 0.8];
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n, y0 = deck(a), y1 = deck(b), L = len / n, z = -(a + b) / 2 * len, rx = Math.atan2(y1 - y0, L), y = (y0 + y1) / 2;
    g.box(wide * 2, 0.7, L + 0.25, '#49524f', { y: y - 0.72, z, rx });
    g.box(0.14, 0.02, 3, '#e8e2cc', { y: y + 0.0, z, rx });
    for (const s of [-1, 1]) g.box(0.5, 1, L + 0.25, stone, { x: s * (wide - 0.25), y: y - 0.25, z, rx }).box(2, 0.12, L + 0.2, '#b98e5e', { x: s * (wide - 1.6), y: y, z, rx });
  }
  const top = h, cable = (s: number) => {
    if (s < T[0]) return deck(0) + 1 + (top - deck(0) - 1) * Math.pow(s / T[0], 1.35);
    if (s > T[1]) return deck(1) + 1 + (top - deck(1) - 1) * Math.pow((1 - s) / (1 - T[1]), 1.35);
    const k = (s - 0.5) / 0.3; return deck(0.5) + 3 + (top - deck(0.5) - 3) * k * k;
  };
  const m = n * 2;
  for (const s of [-1, 1]) for (let i = 0; i < m; i++) {
    const a = i / m, b = (i + 1) / m, ya = cable(a), yb = cable(b), L = len / m, x = s * (wide - 0.1);
    g.box(0.32, 0.32, Math.hypot(L, yb - ya) + 0.1, '#5f6f66', { x, y: (ya + yb) / 2 - 0.16, z: (-(a + b) / 2) * len, rx: Math.atan2(yb - ya, L) });
    const d = deck(b); if (yb - d > 1.4) g.box(0.07, yb - d, 0.07, '#8c988f', { x, y: d, z: -b * len });
  }
  for (const k of T) { // stone piers, two pointed arches
    const z = -k * len, d = deck(k), pier = (x: number, w: number) => g.box(w, top + 4, 3.6, stone, { x, y: -4, z });
    pier(-wide - 0.6, 2.4); pier(wide + 0.6, 2.4); g.box(1.5, top + 4, 3.2, stone, { y: -4, z });
    g.box(wide * 2 + 4.2, top * 0.24, 3.4, stone, { y: top * 0.78, z }).box(wide * 2 + 5.4, 1, 4.6, stone, { y: top, z }).box(wide * 2 + 5, 0.8, 4.2, stone, { y: top * 0.74, z });
    for (const s of [-1, 1]) for (const q of [-1, 1]) for (let i = 0; i < 4; i++) g.box(1.15, 1.5, 3.2, stone, { x: s * (wide / 2 + 0.1) + q * (wide / 2 - 0.55 - i * 0.62), y: top * 0.74 - (4 - i) * 1.2, z });
    g.box(wide * 2 + 7, d + 2, 6, stone, { y: -4, z });
  }
}

export interface World { group: THREE.Group; strips: Strip[]; stacks: THREE.Vector3[]; subways: THREE.Vector3[]; carts: THREE.Vector3[]; ponds: THREE.Vector3[]; crane: THREE.Object3D | null; dispose(): void }

export function buildWorld(city: City): World {
  const group = new THREE.Group(), r = rng(9), signs = new Signs(), K = kinds(), items: Record<string, { m: THREE.Matrix4; c?: THREE.Color }[]> = {};
  const put = (k: string, m: THREE.Matrix4, c?: THREE.Color) => (items[k] ??= []).push({ m, c });
  const stacks: THREE.Vector3[] = [], subways: THREE.Vector3[] = [], carts: THREE.Vector3[] = [], ponds: THREE.Vector3[] = [], disposables: { dispose(): void }[] = [];
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, cast?: THREE.Material, recv = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !!cast; if (cast) m.customDepthMaterial = cast; m.receiveShadow = recv; group.add(m); disposables.push(geo); return m; };
  setSeasons(city);

  // Text
  for (let i = 1; i < 32; i++) signs.cell('n' + i, 96, 96, (g, w) => { g.clearRect(0, 0, w, w); g.fillStyle = '#17382c'; g.beginPath(); g.arc(48, 48, 46, 0, 7); g.fill(); g.strokeStyle = '#b8f27a'; g.lineWidth = 5; g.beginPath(); g.arc(48, 48, 41, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.font = '800 48px "Inter Tight Variable", Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i), 48, 51); });
  SHOPS.forEach(([s, bg, fg], i) => signs.text('s' + i, 448, 64, s, bg, fg));
  for (let a = 0; a < 8; a++) signs.text('a' + a, 256, 44, a < 7 ? t('avenue', weekdayName(a)) : 'EAST RIVER DR', '#0d6b3f', '#fff', 0.66);
  signs.text('site', 448, 96, t('site'), '#ff7a2f', '#1a1208', 0.4, 800);

  const leaf = (date: string | undefined, x: number, y: number, z: number, s: number) => {
    const e = date ? seasonOf(date) : { snow: 0, fall: 0, spring: 0 }, c = new THREE.Color().setHSL(0.24 + r() * 0.07, 0.42 + r() * 0.12, 0.32 + r() * 0.1);
    if (e.fall > r() * 0.9) c.set(['#d9802a', '#c9552a', '#e3b13a', '#b8432c', '#cf9a35'][Math.floor(r() * 5)]);
    else if (e.spring > 0.35 && r() < e.spring * 0.62) c.set(r() < 0.6 ? '#f3b3c6' : '#fbdfe6');
    if (e.snow > 0.4) c.lerp(new THREE.Color('#8d8f7a'), 0.55);
    put('trunk', mat4(x, y, z, r() * 6, s)); put(r() < 0.8 || e.spring > 0.35 ? 'leaf' : 'poplar', mat4(x, y, z, r() * 6, s * (e.snow > 0.6 ? 0.72 : 1), s), c);
  };

  // Island base
  const slab = (x0: number, x1: number, z0: number, z1: number, rad: number, y0: number, h: number) => {
    const s = new THREE.Shape(), a = -z1, b = -z0; s.moveTo(x0 + rad, a).lineTo(x1 - rad, a).absarc(x1 - rad, a + rad, rad, -Math.PI / 2, 0, false).lineTo(x1, b - rad).absarc(x1 - rad, b - rad, rad, 0, Math.PI / 2, false).lineTo(x0 + rad, b).absarc(x0 + rad, b - rad, rad, Math.PI / 2, Math.PI, false).lineTo(x0, a + rad).absarc(x0 + rad, a + rad, rad, Math.PI, Math.PI * 1.5, false);
    return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 14 }).rotateX(-Math.PI / 2).translate(0, y0, 0);
  };
  city.pieces.forEach((p, i) => mesh(slab(p.x0, p.x1, p.z0, p.z1, p.r, -4, 4 - (i ? 0.012 : 0)), groundMat));

  const chunks = new Map<number, { F: Facade; G: Geo }>();
  const chunk = (w: number) => { const k = Math.floor(w / 5); let c = chunks.get(k); if (!c) chunks.set(k, (c = { F: new Facade(), G: new Geo() })); return c; };
  const PX2 = PX / 2, sx = PX2 - AVE_ROAD / 2, sz = 13.25, isPark = (c: Cell | null | undefined) => c?.kind === 'park';
  const linked = (c: Cell, dir: 1 | -1) => { const n = city.grid[c.w + dir]?.[c.d]; return isPark(c) && isPark(n) && Math.abs(n!.z - c.z) < PZ + 1; };

  for (const cell of city.cells) {
    const { F, G } = chunk(cell.w), { x: X, z: Z } = cell, q = rng(cell.seed + 5), date = cell.day?.date;
    // sidewalk, with soft shading at the foot of buildings
    G.glow = -1; const y = 0.15, o = [[X - sx, y, Z + sz], [X + sx, y, Z + sz], [X + sx, y, Z - sz], [X - sx, y, Z - sz]], n = [[X - 20, y, Z + 11], [X + 20, y, Z + 11], [X + 20, y, Z - 11], [X - 20, y, Z - 11]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; G.quad([o[i], o[j], n[j], n[i]], [PAVE, PAVE, PAVE_IN, PAVE_IN]); }
    G.floor(X - 20, X + 20, Z - 11, Z + 11, y, cell.kind === 'site' ? '#a98a62' : PAVE_IN); G.glow = 0;
    for (const s of [-1, 1]) G.box(0.16, 0.16, sz * 2, '#c9c6b8', { x: X + s * sx, z: Z }).box(sx * 2, 0.16, 0.16, '#c9c6b8', { x: X, z: Z + s * sz });

    if (cell.kind === 'tower') buildCell(city, cell, F, signs, put);
    else if (cell.kind === 'site') {
      for (const s of [-1, 1]) for (let i = 0; i < 10; i++) G.box(3.9, 1.9, 0.1, i % 2 ? '#2f8f5b' : '#e9e4d6', { x: X - 18 + i * 4, y: 0.15, z: Z + s * 10.8 });
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) G.box(0.1, 1.9, 4.2, i % 2 ? '#2f8f5b' : '#e9e4d6', { x: X + s * 19.8, y: 0.15, z: Z - 8.6 + i * 4.3 });
      signs.wall('site', X, 0.5, Z + 10.9, 8, 1.6, 0); signs.wall('site', X, 0.5, Z - 10.9, 8, 1.6, Math.PI);
      for (let i = 0; i < 5; i++) G.box(3 + q() * 4, 0.6 + q() * 2, 1.2, ['#b9b4a4', '#8d6340', '#c96a2f'][i % 3], { x: X - 13 + i * 6, y: 0.15, z: Z + q() * 10 - 5, ry: q() });
      city.addSolid({ x0: X - 20, x1: X + 20, z0: Z - 11, z1: Z + 11, y1: 2, cell });
    } else { // day without commits: a park
      const N = linked(cell, 1), S = linked(cell, -1), z1 = Z + (S ? PZ / 2 : 11), z0 = Z - (N ? PZ / 2 : 11);
      if (N) { G.glow = -1; G.floor(X - sx, X + sx, Z - PZ + sz, Z - sz, 0.15, PAVE); G.glow = 0; }
      const big = N && S, kind = q(), avoid: [number, number, number][] = [];
      const lawn = (a: Col, b: Col) => { const d = 0.28, m = (z0 + z1) / 2; G.quad([[X - 19.4, d, z1], [X + 19.4, d, z1], [X + 19.4, d, m], [X - 19.4, d, m]], [a, b, a, b]).quad([[X - 19.4, d, m], [X + 19.4, d, m], [X + 19.4, d, z0], [X - 19.4, d, z0]], [b, a, b, a]); for (const s of [-1, 1]) G.box(0.3, 0.32, z1 - z0, '#bdb7a2', { x: X + s * 19.5, y: 0.02, z: m }); if (!S) G.box(39, 0.32, 0.3, '#bdb7a2', { x: X, y: 0.02, z: z1 }); if (!N) G.box(39, 0.32, 0.3, '#bdb7a2', { x: X, y: 0.02, z: z0 }); };
      if (!big && kind < 0.14) { // basketball court
        G.floor(X - 15, X + 15, Z - 8.5, Z + 8.5, 0.2, '#2f8a63').floor(X - 13, X + 13, Z - 7, Z + 7, 0.22, '#d2683a').floor(X - 0.08, X + 0.08, Z - 7, Z + 7, 0.24, '#f3ead5');
        G.add(new THREE.RingGeometry(1.9, 2.05, 24).rotateX(-Math.PI / 2), '#f3ead5', { x: X, y: 0.24, z: Z });
        for (const s of [-1, 1]) G.floor(X + s * 10 - 3, X + s * 10 + 3, Z - 2.2, Z + 2.2, 0.235, '#2f8a63').cyl(0.12, 0.12, 3.6, 6, '#333', { x: X + s * 13.6, z: Z }).box(0.1, 1.1, 1.8, '#f5f3ea', { x: X + s * 12.9, y: 3, z: Z }).add(new THREE.TorusGeometry(0.28, 0.035, 5, 12).rotateX(Math.PI / 2), '#f0602b', { x: X + s * 12.5, y: 3.15, z: Z });
        avoid.push([X, Z, 16]);
      } else if (!big && kind < 0.3) { // small square with a fountain
        G.cyl(4.6, 4.6, 0.55, 20, '#cfc7b0', { x: X, y: 0.15, z: Z }).cyl(4, 4, 0.5, 20, '#5fc4c8', { x: X, y: 0.24, z: Z }).cyl(0.8, 0.5, 1.8, 10, '#cfc7b0', { x: X, y: 0.3, z: Z }).cyl(0.9, 1.9, 0.4, 14, '#cfc7b0', { x: X, y: 1.9, z: Z }).ball(0.8, '#d9f5f2', { x: X, y: 2.4, z: Z });
        city.addSolid({ x0: X - 4, x1: X + 4, z0: Z - 4, z1: Z + 4, y1: 0.7, cell }); avoid.push([X, Z, 6]); ponds.push(new THREE.Vector3(X, 0, Z));
        for (const s of [-1, 1]) for (const u of [-1, 1]) put('bench', mat4(X + s * 8, 0.15, Z + u * 4, (s * Math.PI) / 2 + Math.PI));
      } else {
        lawn(LAWN, LAWN2);
        if (big && kind < 0.62) { // pond
          const s = new THREE.Shape(); for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2, k = 1 + 0.16 * Math.sin(a * 3 + cell.seed), x = Math.cos(a) * 12.5 * k, z = Math.sin(a) * 8.6 * k; i ? s.lineTo(x, z) : s.moveTo(x, z); }
          G.add(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).scale(1.09, 1, 1.09), PATH, { x: X, y: 0.3, z: Z }).add(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), '#3f9fae', { x: X, y: 0.33, z: Z });
          for (let i = 0; i < 9; i++) { const a = q() * 6.3; G.ball(0.5 + q() * 0.8, '#8c9086', { x: X + Math.cos(a) * 12.8, y: 0.3, z: Z + Math.sin(a) * 8.9 }, 0); }
          for (let i = 0; i < 7; i++) G.box(2.6, 0.18, 1.35, '#b98e5e', { x: X, y: 0.45 + Math.sin(((i + 0.5) / 7) * Math.PI) * 1.1, z: Z - 8 + (i * 16) / 6 * 1, ry: 0 });
          ponds.push(new THREE.Vector3(X, 0, Z)); avoid.push([X, Z, 14]);
        } else { G.floor(X - 1.3, X + 1.3, z0, z1, 0.3, PATH).floor(X - 19.4, X + 19.4, Z - 1.2, Z + 1.2, 0.3, PATH); avoid.push([X, Z, 3.4]); }
        for (const s of [-1, 1]) put('bench', mat4(X + s * 6, 0.28, Z + s * 2.4, s > 0 ? 0 : Math.PI));
        const nT = big ? 13 : 9;
        for (let i = 0; i < nT; i++) { const x = X + (q() - 0.5) * 35, z = z0 + 1.5 + q() * (z1 - z0 - 3); if (avoid.some(([a, b, c]) => Math.hypot(a - x, b - z) < c) || Math.abs(x - X) < 2.6 || Math.abs(z - Z) < 2.4) continue; leaf(date, x, 0.25, z, 1.15 + q() * 0.9); }
        for (let i = 0; i < 4; i++) G.ball(0.7 + q() * 0.5, q() < 0.5 ? '#4f7f38' : '#6d9a3f', { x: X + (q() - 0.5) * 34, y: 0.5, z: Z + (q() < 0.5 ? -1 : 1) * (6 + q() * 4) }, 0);
      }
    }
    // street furniture
    for (const s of [-1, 1]) {
      for (const dz of [-7.4, 0.6, 7.4]) if (q() < 0.62) leaf(date, X + s * 22.4, 0.15, Z + dz, 0.85 + q() * 0.3);
      put('lamp', mat4(X + s * 23, 0.15, Z + 3.8 * (q() < 0.5 ? 1 : -1), s > 0 ? 0 : Math.PI)); const e = q();
      if (e < 0.2) put('hydrant', mat4(X + s * 22.9, 0.15, Z - 11, q() * 6)); else if (e < 0.4) put('bin', mat4(X + s * 22.8, 0.15, Z + 11.3)); else if (e < 0.5) put('mail', mat4(X + s * 22.7, 0.15, Z - 10.6, q() * 6)); else if (e < 0.62) put('news', mat4(X + s * 22.7, 0.15, Z + 9.6, Math.PI / 2));
      else if (e < 0.7) { put('cart', mat4(X + s * 22.2, 0.15, Z + 4.4, Math.PI / 2)); carts.push(new THREE.Vector3(X + s * 22.2, 0, Z + 4.4)); }
    }
    if (cell.d < 7 && q() < 0.05) { const p = new THREE.Vector3(X - PX2 + (q() < 0.5 ? -1 : 1) * 1.6, 0, Z + 4); put('stack', mat4(p.x, 0, p.z)); stacks.push(p.setY(3)); }
    if ((cell.d === 2 || cell.d === 5) && cell.w % 4 === 1) { subways.push(new THREE.Vector3(X - 21.9, 0.15, Z - 4)); put('subway', mat4(X - 21.9, 0.15, Z - 4)); city.addSolid({ x0: X - 23, x1: X - 20.9, z0: Z - 6.2, z1: Z - 1.7, y1: 1.1, cell: null }); }
  }

  // Avenues: markings, crosswalks, street signs
  for (let w = 0; w < city.weeks; w++) {
    const zc = city.weekZ[w]; if (zc === null) continue; const { G } = chunk(w), first = city.year.days.find((d) => city.grid[w].some((c) => c?.day === d))!.date;
    const zs = zc + PZ / 2, day = Number(first.slice(8)); signs.text('w' + w, 168, 44, `${day} ${monthName(first)}`, '#0d6b3f', '#fff', 0.68);
    for (let a = 0; a < 8; a++) {
      const x = aveX(a); for (let i = 0; i < 4; i++) G.floor(x - 0.07, x + 0.07, zc - 11 + i * 7 - 1.4, zc - 11 + i * 7 + 1.4, 0.02, '#e9e4d2');
      for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) G.floor(x - 4.1 + i * 1.12, x - 3.55 + i * 1.12, zs + s * 4.3 - 1.15, zs + s * 4.3 + 1.15, 0.022, '#e6e3d6'); }
      if (a === 3 || a === 4) { const e = a === 3 ? -1 : 1; G.floor(x + e * 3.95 - 0.55, x + e * 3.95 + 0.55, zc - 9, zc + 9, 0.018, '#2f9a58').floor(x + e * 3.32 - 0.05, x + e * 3.32 + 0.05, zc - 9, zc + 9, 0.02, '#e9e4d2'); }
      if (a > 0) put('light', mat4(x - 5.1, 0.15, zs - 3.4, 0)); if (a < 7) put('light', mat4(x + 5.1, 0.15, zs + 3.4, Math.PI));
      const px = a < 7 ? x + 5.6 : x - 5.6, pz = zs - 3.6; G.cyl(0.05, 0.05, 3.5, 5, '#555f5a', { x: px, z: pz });
      for (const e of [0, Math.PI]) { signs.wall('w' + w, px, 3.5, pz + (e ? -0.03 : 0.03), 1.5, 0.39, e); signs.wall('a' + a, px + (e ? -0.03 : 0.03), 3.1, pz, 1.9, 0.33, e + Math.PI / 2); }
    }
  }
  // Waterfront promenades
  const E = new Geo();
  for (const l of city.land) for (const s of [-1, 1]) {
    const a = l.zs - 14, b = l.zn + 14; E.glow = -1; E.floor(Math.min(s * 201.2, s * 213.6), Math.max(s * 201.2, s * 213.6), b, a, 0.1, '#b7ab93'); E.glow = 0;
    for (let z = a - 2; z > b + 1; z -= 4) put('rail', mat4(s * 213.2, 0.1, z));
    for (let z = a - 6; z > b; z -= 11) { const c = city.cells.reduce((m, c2) => (Math.abs(c2.z - z) < Math.abs(m.z - z) ? c2 : m)); leaf(c.day?.date, s * 206, 0.1, z, 1.15 + r() * 0.4); put('bench', mat4(s * 211, 0.1, z - 4, (-s * Math.PI) / 2 + Math.PI)); if (r() < 0.6) put('lamp', mat4(s * 203, 0.1, z + 3, s > 0 ? 0 : Math.PI)); }
    for (let z = a; z > b; z -= 90) put('buoy', mat4(s * (250 + r() * 60), -1.5, z));
  }
  // Battery at the southern tip, and the northern park
  for (const [z0, z1, rad, d] of [[4, 68, 60, city.cells[0].day?.date], [city.north + 6, city.north + 54, 42, city.year.days[city.year.days.length - 1].date]] as [number, number, number, string][]) {
    const lawn = new Geo(); lawn.add(slab(-206, 206, z0, z1, Math.min(rad, (z1 - z0) / 2 - 0.5), 0, 0.12), '#c2b494').add(slab(-196, 196, z0 + 7, z1 - 6, Math.min(rad, (z1 - z0 - 13) / 2 - 0.5), 0.1, 0.1), LAWN);
    for (let a = 0; a < 8; a++) lawn.floor(aveX(a) - 3, aveX(a) + 3, z0 + 7, z1 - 6, 0.23, PATH);
    mesh(lawn.build(), flatMat);
    for (let i = 0; i < 80; i++) { const x = (r() - 0.5) * 350, z = z0 + 9 + r() * (z1 - z0 - 18); if (Math.abs(((x + 28 + 560) % 56) - 28) < 4.5 + 0) continue; if (z0 > 0 && Math.abs(x + 28) < 60 && r() < 0.6) continue; leaf(d, x, 0.2, z, 1.2 + r() * 0.8); }
  }
  mesh(E.build(), flatMat);

  // Bridges: the ones over breaks can be walked, the eastern one is scenery
  for (const c of city.channels) { const G = new Geo(); for (const a of BRIDGE_AVES) {
    const len = c.zs - c.zn + 10; G.base.makeTranslation(aveX(a), 0, c.zs + 5); suspension(G, len, (s) => deckY(city, aveX(a), c.zs + 5 - Math.min(0.999, Math.max(0.001, s)) * len), 30, a === 2 ? '#b9a78a' : '#7fae94');
    for (const k of [0.2, 0.8]) for (const [x, w] of [[0, 1.5], [-7.6, 2.4], [7.6, 2.4]]) city.addSolid({ x0: aveX(a) + x - w / 2, x1: aveX(a) + x + w / 2, z0: c.zs + 5 - k * len - 1.7, z1: c.zs + 5 - k * len + 1.7, y1: 31, cell: null });
  } mesh(G.build(), flatMat, propDepth); for (let i = 0; i < 5; i++) put('buoy', mat4((r() - 0.5) * 340, -1.5, (c.zs + c.zn) / 2 + (r() - 0.5) * 50)); }
  const L = -city.north, far = new Geo(); far.base.makeRotationY(-Math.PI / 2).setPosition(HALF - 6, 0, -L * 0.13); suspension(far, 400, (s) => 1 + 15 * Math.pow(Math.sin(Math.PI * s), 0.7), 62, '#b39c7c');
  far.base.makeRotationY(Math.PI / 2).setPosition(-HALF + 6, 0, -L * 0.84); suspension(far, 440, (s) => 1 + 15 * Math.pow(Math.sin(Math.PI * s), 0.7), 70, '#7f93a0');
  // Miss Liberty, holding a commit
  far.base.makeRotationY(0).setPosition(-70, -2, 250); const cu = '#6fb7a0', cu2 = '#5aa08a';
  far.cyl(38, 34, 3.4, 9, '#8d9384').cyl(33, 33, 0.5, 9, LAWN, { y: 3.4 }).cyl(15, 13, 5, 8, '#c9b994', { y: 3.6 }).box(13, 17, 13, '#d3c4a0', { y: 8.5 }).box(15, 1.6, 15, '#c9b994', { y: 25 })
    .cyl(5.2, 3.2, 17, 9, cu, { y: 26.5 }).cyl(4.7, 3, 14, 5, cu2, { y: 26.5, ry: 0.4 }).cyl(3.3, 2.3, 7, 8, cu, { y: 43 }).cyl(1, 1, 2, 7, cu, { y: 49.5 }).ball(1.9, cu, { y: 52.6 }, 1).cyl(2.1, 2.3, 0.8, 10, cu2, { y: 53.2 });
  for (let i = 0; i < 7; i++) far.box(0.3, 3.2, 0.3, cu, { y: 53.8, x: Math.sin((i - 3) * 0.42) * 2, z: 0, rz: -(i - 3) * 0.42 });
  far.cyl(1.1, 0.8, 11, 7, cu, { x: -2.6, y: 47, rz: 0.2 }).box(1.9, 5, 0.9, cu2, { x: 3, y: 42, z: 2, rz: -0.3 }).cyl(1, 1.7, 1.6, 8, cu2, { x: -4.9, y: 57.6 });
  far.glow = 2.6; far.box(3.6, 3.6, 3.6, '#40e06a', { x: -4.9, y: 60, ry: 0.6 }); mesh(far.build(), flatMat, propDepth);

  // Far shores
  const H = new Facade(), N = (a: number, b: number) => Math.sin(a * 0.013 + b * 0.7) * 0.5 + Math.sin(a * 0.0051 + 2.1) * 0.5;
  for (const s of [-1, 1]) {
    const hills = new THREE.PlaneGeometry(1500, L + 3600, 12, 46).rotateX(-Math.PI / 2), P = hills.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i) + 750, z = P.getZ(i), e = x / 1500; P.setXYZ(i, s * (580 + x + N(z, s) * 70), e < 0.01 ? -6 : 3 + Math.pow(e, 1.25) * (240 + 190 * N(z * 1.7, s * 3)) * (0.75 + 0.5 * r()), z - L / 2 + (r() - 0.5) * 34); }
    if (s < 0) { const id = hills.index!; for (let i = 0; i < id.count; i += 3) { const a = id.getX(i); id.setX(i, id.getX(i + 1)); id.setX(i + 1, a); } }
    const g = new Geo(); g.add(hills, s < 0 ? '#7f9a72' : '#8a9f78'); mesh(g.build(), flatMat);
    for (let i = 0; i < 120; i++) { const z = 300 - r() * (L + 700), near = r(), h = 8 + Math.pow(r(), 3) * 62, w = 14 + r() * 18; H.box(s * (668 + N(z, s) * 70 + near * 110), z, w, 14 + r() * 14, -2, h + 6, { st: r() < 0.5 ? 2 : 4, wall: ['#b8775c', '#c9b48f', '#9fb59a', '#87a89a', '#a9a596'][i % 5], glass: '#38544e', bay: 3, floor: 3.6, seed: i }); }
  }
  mesh(H.build(), facadeMat);
  { const g = new Geo(); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, R = 2100 + r() * 500 + L / 2; { const k = new THREE.IcosahedronGeometry(1, 2), P = k.attributes.position, sx = 420 + r() * 420, sy = 120 + r() * 260, o = r() * 9; for (let j = 0; j < P.count; j++) { const x = P.getX(j), y = P.getY(j), z = P.getZ(j), n = 1 + 0.24 * Math.sin(x * 5 + o) * Math.cos(z * 6 + o) + 0.12 * Math.sin(y * 11 + x * 9); P.setXYZ(j, x * sx, Math.max(-0.1, y) * sy * n, z * sx * 0.8); } g.add(k, i % 2 ? '#7d9a86' : '#8ba38c', { x: Math.cos(a) * R, y: -4, z: -L / 2 + Math.sin(a) * (R + L * 0.15), ry: r() * 6 }); } } mesh(g.build(), flatMat); }

  // Times Square: the busiest week shows the account's numbers
  const B = new Signs(1024, 1024), st = city.stats, who = city.year.demo ? t('demoTag') : '@' + city.year.user, num = (k: number) => k.toLocaleString(t('locale'));
  const ad = (i: number, big: string, small: string, bg: string, fg: string) => B.cell('b' + i, 512, 288, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.globalAlpha = 0.12; for (let k = 0; k < 18; k++) for (let j = 0; j < 4; j++) if ((k * 7 + j * 5 + i) % 3) g.fillRect(6 + k * 28, h - 114 + j * 28, 23, 23); g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 132; const f = () => (g.font = `900 ${s}px "Inter Tight Variable", Helvetica, sans-serif`); f(); while (g.measureText(big).width > w * 0.9) { s *= 0.94; f(); } g.fillText(big, w / 2, h * 0.42); g.font = '700 34px "Inter Tight Variable", Helvetica, sans-serif'; g.fillText(small, w / 2, h * 0.8, w * 0.92); });
  ad(0, who, 'GITHATTAN', '#0d1117', '#56f07a'); ad(1, num(st.total), t('contributions'), '#e9432f', '#fff4dc'); ad(2, num(st.streak), t('streakAd'), '#ffc928', '#161a12'); ad(3, num(st.best?.count ?? 0), t('bestAd'), '#1c4fd6', '#ffffff'); ad(4, num(st.active), t('activeAd'), '#35d06a', '#06281a'); ad(5, 'I ♥ PR', 'githattan', '#f7f3e8', '#d92f2f');
  let ads = 0; const BG = new Geo();
  for (const c of city.cells) if (c.kind === 'tower' && Math.abs(c.w - st.bestWeek) < 2 && c.d > 0 && c.d < 6) for (const s of [-1, 1]) {
    const w = 11 + r() * 5, h = w * 0.5625, y = 6 + r() * 7, x = c.x + s * 20.7, z = c.z + (r() - 0.5) * 5; B.wall('b' + (ads++ * 5) % 6, x + s * 0.32, y, z, w, h, (s * Math.PI) / 2); BG.box(0.5, h + 0.6, w + 0.6, '#1a211e', { x, y: y - 0.3, z }); for (const u of [-1, 1]) BG.box(0.3, y, 0.3, '#2b3531', { x: x - s * 0.3, z: z + u * w * 0.35 });
  }
  if (ads) { mesh(BG.build(), propMat, propDepth); const m = B.build('emi=diffuseColor.rgb*(.6+uNight*.55)*(.9+.1*sin(uTime*2.+vW.z*.2))*(.86+.14*step(.25,fract(vW.y*5.)));', 'ads'); group.add(m); disposables.push(m.geometry, B.tex); }

  for (const { F, G } of chunks.values()) { if (F.p.length) mesh(F.build(), facadeMat, facadeDepth); mesh(G.build(), flatMat); }
  const sm = signs.build(); sm.receiveShadow = true; group.add(sm); disposables.push(sm.geometry, signs.tex);

  const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, L + 6000).rotateX(-Math.PI / 2), waterMat(city)); water.position.set(0, -1.6, -L / 2); group.add(water); disposables.push(water.geometry, water.material);

  let crane: THREE.Object3D | null = null; const site = city.cells.find((c) => c.kind === 'site');
  if (site) { const g = new Geo(), col = '#f0a21e'; for (let i = 0; i < 15; i++) { for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(0.2, 4, 0.2, col, { x: a, y: i * 4, z: b }); g.box(2.8, 0.16, 0.16, col, { y: i * 4 + 2, z: 1, rz: i % 2 ? 0.9 : -0.9 }).box(0.16, 0.16, 2.8, col, { y: i * 4 + 2, x: 1, rx: i % 2 ? 0.9 : -0.9 }); } const m = mesh(g.build(), propMat, propDepth); m.position.set(site.x, 0.15, site.z);
    const j = new Geo(); j.box(1.6, 2, 1.8, '#e9e4d6', { y: 0, z: 1.8 }).box(1.2, 1, 40, col, { y: 2, z: -16 }).box(0.3, 7, 0.3, col, { y: 2 }).box(0.12, 0.12, 27, '#555', { y: 6, z: -13, rx: -0.21 }).box(2.4, 2.4, 3, '#8b8f86', { y: 1, z: 7 }).box(0.08, 22, 0.08, '#444', { y: -20, z: -24 }); j.glow = 2.6; j.box(2, 2, 2, '#40c463', { y: -22, z: -24 }).ball(0.35, '#ff4a30', { y: 9.2 }); crane = mesh(j.build(), propMat, propDepth); crane.position.set(site.x, 60, site.z); }

  const lampAt = (items.lamp ?? []).map((l) => { const e = l.m.elements; return { m: mat4(e[12] + e[0] * 1.9, 0.21, e[14], 0, 10) }; });
  const pool = new Strip(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), poolMat, lampAt, 300); group.add(pool.mesh); disposables.push(pool.mesh.geometry, pool.mesh);
  const strips = Object.entries(items).map(([k, list]) => { const d = K[k], s = new Strip(d.geo, d.leaf ? leafMat : propMat, list, d.range, propDepth); s.mesh.receiveShadow = true; group.add(s.mesh); disposables.push(d.geo, s.mesh); return s; }).concat(pool);
  void utc; void ({} as At);
  return { group, strips, stacks, subways, carts, ponds, crane, dispose() { disposables.forEach((d) => d.dispose()); } };
}
