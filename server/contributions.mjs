// Reads the public calendar of a GitHub account, no token.
// Source 1: github-contributions-api.jogruber.de. Source 2: the public HTML of github.com.
const USER = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const FRESH = 6 * 3600e3, STALE = 7 * 86400e3, MISS = 10 * 60e3;
const cache = new Map();
const inflight = new Map();

export const validUser = (u) => typeof u === 'string' && USER.test(u);

async function get(url, fetcher) {
  return fetcher(url, { signal: AbortSignal.timeout(6000), headers: { 'user-agent': 'githattan' } });
}

export function parseGithubHtml(html) {
  const counts = new Map();
  for (const m of html.matchAll(/<tool-tip[^>]*\bfor="(contribution-day-component-[\d-]+)"[^>]*>\s*([\d,]+|No) contribution/g))
    counts.set(m[1], m[2] === 'No' ? 0 : Number(m[2].replace(/,/g, '')));
  const days = [];
  for (const [tag] of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const date = /data-date="(\d{4}-\d\d-\d\d)"/.exec(tag)?.[1];
    const level = Number(/data-level="(\d)"/.exec(tag)?.[1] ?? 0);
    const id = /\bid="([^"]+)"/.exec(tag)?.[1];
    if (date) days.push({ date, level, count: counts.get(id) ?? level });
  }
  return days.sort((a, b) => (a.date < b.date ? -1 : 1));
}

async function load(user, fetcher) {
  let missing = false;
  try {
    const r = await get(`https://github-contributions-api.jogruber.de/v4/${user}?y=last`, fetcher);
    if (r.status === 404) missing = true;
    if (r.ok) {
      const j = await r.json();
      if (j.contributions?.length) return { status: 200, body: { user, source: 'jogruber', days: j.contributions } };
    }
  } catch { /* next source */ }
  try {
    const r = await get(`https://github.com/users/${user}/contributions`, fetcher);
    if (r.status === 404) return { status: 404, body: { error: 'not_found' } };
    if (r.ok) {
      const days = parseGithubHtml(await r.text());
      if (days.length) return { status: 200, body: { user, source: 'github', days } };
    }
  } catch { /* handled below */ }
  return missing ? { status: 404, body: { error: 'not_found' } } : { status: 503, body: { error: 'unavailable' } };
}

export async function contributions(user, fetcher = fetch) {
  if (!validUser(user)) return { status: 400, body: { error: 'invalid_user' } };
  const key = user.toLowerCase(), hit = cache.get(key), age = hit ? Date.now() - hit.t : Infinity;
  if (hit && age < (hit.v.status === 200 ? FRESH : MISS)) return hit.v;
  if (inflight.has(key)) return inflight.get(key);
  const p = load(key, fetcher).then((v) => {
    if (v.status === 503) return hit?.v.status === 200 && age < STALE ? hit.v : v;
    if (cache.size > 2000) cache.delete(cache.keys().next().value);
    cache.set(key, { t: Date.now(), v });
    return v;
  }).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export async function handle(req, res, next) {
  const m = /^\/api\/contributions\/([^/?]+)/.exec(req.url ?? '');
  if (!m) return next();
  let name = '';
  try { name = decodeURIComponent(m[1]); } catch { /* invalid name */ }
  const { status, body } = await contributions(name);
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': status === 200 ? 'public, max-age=3600' : 'no-store' });
  res.end(JSON.stringify(body));
}
