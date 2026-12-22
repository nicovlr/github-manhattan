import { count, longDate, monthName, shortDate, t, weekdayName } from './i18n';
import { LEVEL } from './buildings';
import type { Cell, City } from './layout';

const I: Record<string, string> = {
  map: '<path d="M4 5h4v4H4zM10 5h4v4h-4zM16 5h4v4h-4zM4 11h4v4H4zM10 11h4v4h-4zM16 11h4v4h-4zM4 17h4v3H4zM10 17h4v3h-4z"/>', light: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  view: '<path d="M3 20V11h5v9M8 20V5h6v15M14 20v-7h6v7M2 20h20"/>', photo: '<path d="M4 7h4l2-2h4l2 2h4v12H4z"/><circle cx="12" cy="13" r="3.4"/>', sound: '<path d="M4 10v4h3l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  quality: '<path d="M4 18V14M10 18v-7M16 18V7M21 18V4"/>', share: '<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>', newCity: '<path d="M4 12h15M13 6l6 6-6 6"/>',
};
export type Tool = 'map' | 'light' | 'view' | 'photo' | 'sound' | 'quality' | 'share' | 'newCity';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Hud {
  root = document.getElementById('ui')!; title = el('form', 'title board'); err!: HTMLElement; input!: HTMLInputElement; go!: HTMLButtonElement;
  play = el('div'); who = el('div', 'who board'); tools = el('div', 'tools board'); day = el('button', 'day board'); act = el('button', 'act board'); help = el('div', 'help board'); toastEl = el('div', 'toast board off'); doors = el('div', 'doors', '<output class="board"></output>'); map = el('div', 'map'); stick = el('div', 'stick'); jump = el('button', 'jump', '↑');
  private mini = el('canvas'); private toastT = 0; private label = ''; private city!: City;
  onUser: (u: string) => void = () => {}; onDemo = () => {}; onTool: (t: Tool) => void = () => {}; onAct = () => {}; onCell: (c: Cell) => void = () => {}; onClose = () => {};
  constructor() {
    document.documentElement.lang = t('locale').slice(0, 2);
    this.title.noValidate = true;
    this.title.innerHTML = `<div class="bullets" aria-hidden="true">${[1, 3, 0, 2, 3, 1, 0].map((l, i) => `<i style="background:${LEVEL[l]};${l === 3 ? 'color:#e6ffe9' : ''}">${weekdayName(i)[0]}</i>`).join('')}</div><h1>Githattan</h1><p class="tag">${t('tagline')}</p><p class="legend">${t('legend')}</p>
      <div class="field"><span aria-hidden="true">@</span><input aria-label="${t('placeholder')}" placeholder="${t('placeholder')}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40"/><button type="submit">${t('go')}</button></div><p class="err" role="status"></p><footer><button type="button" class="link">${t('demo')}</button><small>${t('privacy')}</small></footer>`;
    this.err = this.title.querySelector('.err')!; this.input = this.title.querySelector('input')!; this.go = this.title.querySelector('[type=submit]')!;
    this.title.onsubmit = (e) => { e.preventDefault(); const u = this.input.value.trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').replace(/\/.*$/, ''); if (u) this.onUser(u); else this.input.focus(); };
    this.title.querySelector<HTMLButtonElement>('.link')!.onclick = () => this.onDemo();
    const keys: Record<Tool, string> = { map: 'M', light: 'T', view: 'V', photo: 'P', sound: 'N', quality: '', share: '', newCity: '' };
    for (const k of Object.keys(keys) as Tool[]) { const b = el('button', '', `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`); b.dataset.k = k; b.onclick = () => { b.blur(); this.onTool(k); }; this.tools.append(b); this.tip(k, t(k as 'map') + (keys[k] ? ` · ${keys[k]}` : '')); }
    this.day.append(el('b'), el('span'), this.mini, el('small')); this.day.setAttribute('aria-label', t('map')); this.day.onclick = () => { this.day.blur(); this.onTool('map'); };
    this.act.onclick = () => { this.act.blur(); this.onAct(); }; this.toastEl.setAttribute('role', 'status'); this.jump.setAttribute('aria-label', t('jump')); this.map.hidden = this.act.hidden = this.play.hidden = this.stick.hidden = true;
    this.play.append(this.who, this.tools, this.day, this.act, this.help, this.stick, this.jump); this.root.append(this.play, this.title, this.toastEl, this.map, this.doors); void this.keys();
  }
  tip(k: Tool, s: string) { const b = this.tools.querySelector<HTMLButtonElement>(`[data-k=${k}]`)!; b.dataset.tip = s; b.setAttribute('aria-label', s); }
  press(k: Tool, on: boolean) { this.tools.querySelector(`[data-k=${k}]`)!.setAttribute('aria-pressed', String(on)); }
  private async keys() {
    let m: Map<string, string> | undefined; try { m = await (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap(); } catch { /* unknown layout */ }
    const fr = t('locale') === 'fr-FR', k = (c: string, azerty: string) => (m?.get(c) ?? (fr ? azerty : c.slice(-1))).toUpperCase();
    this.help.innerHTML = `<span><kbd>${k('KeyW', 'Z')}</kbd><kbd>${k('KeyA', 'Q')}</kbd><kbd>S</kbd><kbd>D</kbd>${t('walk')}</span><span><kbd>⇧</kbd>${t('run')}</span><span><kbd>␣</kbd>${t('jump')}</span><span><kbd>E</kbd>${t('elevator')}</span>`;
  }
  setCity(c: City) {
    this.city = c; const s = c.stats, name = c.year.demo ? t('demoTag') : '@' + c.year.user;
    this.who.innerHTML = '<i>G</i><div><span></span><small></small></div>'; this.who.querySelector('span')!.textContent = name; this.who.querySelector('i')!.textContent = (c.year.demo ? 'D' : c.year.user[0]).toUpperCase();
    this.who.querySelector('small')!.textContent = `${t('total', s.total.toLocaleString(t('locale')))} · ${t('streak', s.streak)}`;
  }
  toast(s: string, ms = 2600) { this.toastEl.textContent = s; this.toastEl.classList.remove('off'); clearTimeout(this.toastT); this.toastT = window.setTimeout(() => this.toastEl.classList.add('off'), ms); }
  setAct(html: string) { if (html === this.label) return; this.label = html; this.act.hidden = !html; if (html) this.act.innerHTML = `<kbd>E</kbd>${html}`; }
  where(text: string, sub: string, x: number, z: number, visited: Set<string>) {
    const c = this.city, W = c.weeks * 10, H = 70; if (this.mini.width !== W) { this.mini.width = W; this.mini.height = H; } const g = this.mini.getContext('2d')!; g.clearRect(0, 0, W, H);
    g.fillStyle = '#1d4252'; c.weekZ.forEach((v, w) => { if (v === null) g.fillRect(w * 10, 34, 10, 2); }); for (const row of c.grid) for (const q of row) if (q?.day) { g.fillStyle = q.day.count ? LEVEL[q.day.level - 1] : '#26312b'; g.globalAlpha = visited.has(q.day.date) || !q.day.count ? 1 : 0.62; g.fillRect(q.w * 10 + 1, q.d * 10 + 1, 8, 8); } g.globalAlpha = 1;
    let best = c.cells[0]; for (const q of c.cells) if (Math.abs(q.z - z) < Math.abs(best.z - z)) best = q; const px = (best.w + 0.5 + (best.z - z) / 32) * 10, py = Math.max(3, Math.min(67, ((x / 56 + 3.5) * 10))); g.fillStyle = '#0b0e0d'; g.beginPath(); g.arc(px, py, 8, 0, 7); g.fill(); g.fillStyle = '#ee4f38'; g.beginPath(); g.arc(px, py, 6, 0, 7); g.fill();
    const [b, sp, , sm] = this.day.children; if (b.textContent !== text) b.textContent = text; if (sp.textContent !== sub) sp.textContent = sub; const v = t('visited', visited.size, c.stats.active); if (sm.textContent !== v) sm.textContent = v;
  }
  openMap(here: Cell | null, visited: Set<string>) {
    const c = this.city, s = c.stats; this.map.innerHTML = `<div class="board" role="dialog" aria-modal="true" aria-label="${t('map')}"><header><div><h2></h2><p>${t('mapHint')}</p></div><button class="close">${t('close')}</button></header><div class="grid"><div class="cells"></div></div><footer></footer></div>`;
    this.map.querySelector('h2')!.textContent = c.year.demo ? t('demoTag') : '@' + c.year.user; const cells = this.map.querySelector('.cells')!; let last = '';
    c.grid.forEach((row) => { const f = row.find((q) => q?.day)?.day?.date, e = el('em'); if (f && f.slice(0, 7) !== last) { if (last === '' ? Number(f.slice(8)) < 20 : true) e.textContent = monthName(f); last = f.slice(0, 7); } cells.append(e);
      row.forEach((q) => { if (!q?.day) { cells.append(el('span')); return; } const b = el('button'); b.style.background = q.day.count ? LEVEL[q.day.level - 1] : ''; b.title = `${longDate(q.day.date)} · ${q.day.count ? count(q.day.count) : t('rest')}`; b.setAttribute('aria-label', b.title); if (q === here) b.className = 'here'; else if (visited.has(q.day.date)) b.className = 'seen'; b.onclick = () => this.onCell(q); cells.append(b); }); });
    const foot = this.map.querySelector('footer')!; if (s.best) { const b = el('button'); b.textContent = `${t('best', count(s.best.count))} (${shortDate(s.best.date)})`; b.onclick = () => this.onCell(c.cells.find((q) => q.best)!); foot.append(b); }
    const st = el('button'); st.textContent = `${t('streak', s.streak)} (${shortDate(s.streakFrom)} – ${shortDate(s.streakTo)})`; st.onclick = () => this.onCell(c.cells.find((q) => q.day?.date === s.streakFrom)!); foot.append(st, el('span', '', t('visited', visited.size, s.active)));
    this.map.querySelector<HTMLButtonElement>('.close')!.onclick = () => this.onClose(); this.map.onclick = (e) => { if (e.target === this.map) this.onClose(); }; this.map.hidden = false; this.map.querySelector<HTMLButtonElement>('.close')!.focus(); this.map.querySelector('.here')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  async ride(from: string | number, to: string | number, mid: () => void) {
    const o = this.doors.querySelector('output')!, n = typeof from === 'number' && typeof to === 'number'; o.classList.toggle('long', !n); o.textContent = String(from); this.doors.classList.add('live', 'shut'); await wait(450); mid();
    if (n) { for (let i = 0; i <= 20; i++) { const k = i / 20, e = k * k * (3 - 2 * k); o.textContent = String(Math.round((from as number) + ((to as number) - (from as number)) * e)); await wait(38); } } else { o.textContent = String(to); await wait(750); }
    this.doors.classList.remove('shut'); await wait(430); this.doors.classList.remove('live');
  }
}
