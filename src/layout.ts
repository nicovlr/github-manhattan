import { DAY, rng, utc, type Day, type Year } from './data';

// 1 unit = 1 m. x: west -> east (Sunday -> Saturday). z: time runs north (-z).
export const BW = 40, BD = 22, PX = 56, PZ = 32, HALF = 214, AVE_ROAD = 9, SW = 3.5, ST_SW = 2.25;
export const aveX = (a: number) => (a - 3.5) * PX;

export interface Solid { x0: number; x1: number; z0: number; z1: number; y1: number; cell: Cell | null }
export interface Cell {
  w: number; d: number; day: Day | null; x: number; z: number; h: number; seed: number;
  kind: 'tower' | 'park' | 'site'; best: boolean;
  roof?: { x: number; y: number; z: number }; hero?: Solid; floors: number;
}
export interface Piece { x0: number; x1: number; z0: number; z1: number; r: number }
export interface Channel { zs: number; zn: number; days: number; from: string; to: string }
export interface Stats {
  total: number; active: number; best: Day | null; streak: number; streakFrom: string; streakTo: string;
  pause: number; bestWeek: number;
}
export interface City {
  year: Year; cells: Cell[]; grid: (Cell | null)[][]; weekZ: (number | null)[]; weeks: number;
  pieces: Piece[]; land: { zs: number; zn: number }[]; channels: Channel[]; stats: Stats; south: number; north: number;
  solids: Solid[]; near(x: number, z: number, r: number): Solid[]; addSolid(s: Solid): void;
}
export const BRIDGE_AVES = [2, 5];

function stats(days: Day[], week: (d: Day) => number): Stats {
  let total = 0, active = 0, best: Day | null = null, run = 0, streak = 0, end = -1, gap = 0, pause = 0;
  const sums: number[] = [];
  days.forEach((d, i) => {
    total += d.count;
    const w = week(d); sums[w] = (sums[w] ?? 0) + d.count;
    if (d.count) { active++; run++; gap = 0; if (!best || d.count > best.count) best = d; if (run > streak) { streak = run; end = i; } }
    else { run = 0; pause = Math.max(pause, ++gap); }
  });
  return { total, active, best, streak, streakFrom: end < 0 ? '' : days[end - streak + 1].date, streakTo: end < 0 ? '' : days[end].date, pause, bestWeek: sums.indexOf(Math.max(...sums)) };
}

export function heightFor(count: number, ref: number) {
  const t = count / ref;
  return t <= 1 ? 9 + 121 * Math.pow(t, 0.72) : Math.min(290, 130 + 48 * Math.log2(t));
}

export function buildLayout(year: Year): City {
  const days = year.days, t0 = utc(days[0].date), sunday = t0 - new Date(t0).getUTCDay() * DAY;
  const weekOf = (d: Day) => Math.floor((utc(d.date) - sunday) / DAY / 7);
  const weeks = weekOf(days[days.length - 1]) + 1;
  const table: (Day | null)[][] = Array.from({ length: weeks }, () => Array(7).fill(null));
  for (const d of days) table[weekOf(d)][new Date(utc(d.date)).getUTCDay()] = d;
  const st = stats(days, weekOf);

  // Height reference per account; at least 12, so that a lone commit stays a small house.
  const sorted = days.filter((d) => d.count).map((d) => d.count).sort((a, b) => a - b);
  const ref = Math.max(12, sorted[Math.floor(sorted.length * 0.94)] ?? 12);

  // Three empty weeks in a row: the island opens and a bridge crosses the break.
  const empty = table.map((row) => row.every((d) => !d || !d.count));
  const weekZ: (number | null)[] = Array(weeks).fill(null), channels: Channel[] = [], land: { zs: number; zn: number }[] = [];
  let z = 0, start = 0;
  for (let w = 0; w < weeks;) {
    let e = w; while (e < weeks && empty[e]) e++;
    const n = e - w;
    if (n >= 3) {
      if (w === 0 || e === weeks) { // at the edge of the calendar, two weeks of park are enough
        const keep = w === 0 ? e - 2 : w;
        for (let k = keep; k < keep + 2; k++) { weekZ[k] = z - PZ / 2; z -= PZ; }
      } else {
        land.push({ zs: start, zn: z - 6 });
        const len = Math.min(300, 100 + n * 14), zs = z - 6;
        let from = w * 7, to = e * 7 - 1;
        const flat = table.flat();
        while (from > 0 && flat[from - 1] && !flat[from - 1]!.count) from--;
        while (to < flat.length - 1 && flat[to + 1] && !flat[to + 1]!.count) to++;
        channels.push({ zs, zn: zs - len, days: to - from + 1, from: flat[from]!.date, to: flat[to]!.date });
        z = zs - len - 6; start = zs - len;
      }
      w = e;
    } else { weekZ[w] = z - PZ / 2; z -= PZ; w++; }
  }
  land.push({ zs: start, zn: z });
  const pieces: Piece[] = land.map((l) => ({ x0: -HALF, x1: HALF, z0: l.zn, z1: l.zs, r: 14 }));
  pieces.push({ x0: -HALF, x1: HALF, z0: -60, z1: 74, r: 66 }, { x0: -HALF, x1: HALF, z0: z - 58, z1: z + 40, r: 48 });

  const cells: Cell[] = [], grid: (Cell | null)[][] = [];
  for (let w = 0; w < weeks; w++) {
    grid.push(Array(7).fill(null));
    if (weekZ[w] === null) continue;
    for (let d = 0; d < 7; d++) {
      const day = table[w][d], seed = Math.floor(rng(w * 7 + d + 77)() * 1e6), c = day?.count ?? 0;
      const cell: Cell = {
        w, d, day, x: (d - 3) * PX, z: weekZ[w]!, seed, kind: !day ? 'site' : c ? 'tower' : 'park',
        h: c ? heightFor(c, ref) : 0, best: !!day && day === st.best, floors: 0,
      };
      cells.push(cell); grid[w][d] = cell;
    }
  }
  const buckets = new Map<number, Solid[]>(), solids: Solid[] = [], B = 24;
  const key = (i: number, j: number) => i * 4096 + j;
  const city: City = {
    year, cells, grid, weekZ, weeks, pieces, land, channels, stats: st, south: 74, north: z - 58, solids,
    addSolid(s) {
      solids.push(s);
      for (let i = Math.floor(s.x0 / B); i <= Math.floor(s.x1 / B); i++)
        for (let j = Math.floor(s.z0 / B); j <= Math.floor(s.z1 / B); j++) {
          const k = key(i, j), a = buckets.get(k); if (a) a.push(s); else buckets.set(k, [s]);
        }
    },
    near(x, z2, r) {
      const out = new Set<Solid>();
      for (let i = Math.floor((x - r) / B); i <= Math.floor((x + r) / B); i++)
        for (let j = Math.floor((z2 - r) / B); j <= Math.floor((z2 + r) / B); j++)
          for (const s of buckets.get(key(i, j)) ?? []) out.add(s);
      return [...out];
    },
  };
  return city;
}

export function shore(city: City, x: number, z: number) {
  let m = 1e9;
  for (const p of city.pieces) {
    const qx = Math.abs(x - (p.x0 + p.x1) / 2) - (p.x1 - p.x0) / 2 + p.r, qz = Math.abs(z - (p.z0 + p.z1) / 2) - (p.z1 - p.z0) / 2 + p.r;
    m = Math.min(m, Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - p.r);
  }
  return m;
}
/** Deck height, or -1 off a bridge. */
export function deckY(city: City, x: number, z: number) {
  for (const c of city.channels) {
    if (z > c.zs + 5 || z < c.zn - 5) continue;
    for (const a of BRIDGE_AVES) if (Math.abs(x - aveX(a)) < 7) {
      const s = (c.zs + 5 - z) / (c.zs - c.zn + 10);
      return 6 * Math.pow(Math.sin(Math.PI * s), 1.3);
    }
  }
  return -1;
}
export function cellAt(city: City, x: number, z: number): Cell | null {
  let best: Cell | null = null, bd = 1e9;
  for (const c of city.cells) {
    const d = Math.max(Math.abs(c.x - x) / PX, Math.abs(c.z - z) / PZ);
    if (d < bd) { bd = d; best = c; }
  }
  return bd < 1.2 ? best : null;
}
