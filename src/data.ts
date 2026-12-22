export interface Day { date: string; count: number; level: number }
export interface Year { user: string; demo: boolean; days: Day[] }
export type LoadError = 'not_found' | 'invalid_user' | 'unavailable';

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const DAY = 86400e3;
export const utc = (d: string) => Date.parse(d + 'T00:00:00Z');

/** Made-up year, always labelled as a demo in the interface. */
export function demoYear(): Year {
  const r = rng(1811), days: Day[] = [];
  const end = Math.floor(Date.now() / DAY) * DAY;
  const start = end - 364 * DAY - new Date(end - 364 * DAY).getUTCDay() * DAY;
  const n = Math.round((end - start) / DAY) + 1;
  for (let i = 0; i < n; i++) {
    const t = start + i * DAY, wd = new Date(t).getUTCDay(), w = i / 7;
    const weekend = wd === 0 || wd === 6;
    const wave = 0.55 + 0.45 * Math.sin(w * 0.42 + 1) + (w > 34 && w < 41 ? 0.5 : 0);
    let c = r() < (weekend ? 0.42 : 0.88) ? Math.floor(Math.pow(r(), 2) * 26 * wave + 1) : 0;
    if (w >= 21 && w < 26) c = 0;
    if (w >= 12 && w < 14 && wd > 1 && wd < 5) c = 0;
    if (i === 37 * 7 + 3) c = 58;
    days.push({ date: new Date(t).toISOString().slice(0, 10), count: c, level: c === 0 ? 0 : c < 5 ? 1 : c < 11 ? 2 : c < 18 ? 3 : 4 });
  }
  return { user: 'demo', demo: true, days };
}

function clean(raw: unknown): Day[] {
  if (!Array.isArray(raw)) return [];
  const today = new Date().toISOString().slice(0, 10);
  return raw
    .filter((d) => /^\d{4}-\d\d-\d\d$/.test(d?.date) && d.date <= today && Number.isFinite(d.count))
    .map((d) => ({ date: d.date, count: Math.max(0, d.count), level: d.count > 0 ? Math.min(4, Math.max(1, d.level | 0)) : 0 }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

export async function loadYear(user: string): Promise<Year> {
  const key = 'githattan:' + user.toLowerCase();
  const done = (days: Day[]) => {
    try { localStorage.setItem(key, JSON.stringify(days)); } catch { /* storage unavailable */ }
    return { user, demo: false, days };
  };
  let error: LoadError = 'unavailable';
  for (const url of [`/api/contributions/${encodeURIComponent(user)}`, `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(user)}?y=last`]) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(14000) });
      if (!(r.headers.get('content-type') ?? '').includes('json')) continue;
      const j = await r.json();
      if (r.status === 404) { error = 'not_found'; break; }
      if (r.status === 400) { error = 'invalid_user'; break; }
      const days = clean(j.days ?? j.contributions);
      if (r.ok && days.length) return done(days);
    } catch { /* next source */ }
  }
  if (error === 'unavailable') {
    try {
      const days = clean(JSON.parse(localStorage.getItem(key) ?? 'null'));
      if (days.length) return { user, demo: false, days };
    } catch { /* no local copy */ }
  }
  throw error;
}
