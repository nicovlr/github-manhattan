import '@fontsource-variable/inter-tight';
import './style.css';
import * as THREE from 'three';
import { demoYear, loadYear, type LoadError, type Year } from './data';
import { buildLayout, cellAt, deckY, shore, type Cell, type City } from './layout';
import { buildWorld, type World } from './world';
import { Life } from './life';
import { Player, Rig, type Input } from './player';
import { Post } from './post';
import { Sound } from './audio';
import { Hud, type Tool } from './hud';
import { LOOKS, U, seasonOf, skyMat, type Mood } from './shading';
import { count, longDate, monthName, shortDate, t } from './i18n';

const canvas = document.getElementById('view') as HTMLCanvasElement, hud = new Hud(), sound = new Sound();
const coarse = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer: THREE.WebGLRenderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { hud.err.textContent = 'WebGL 2'; throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.25, 6500), post = new Post(renderer), rig = new Rig(cam);
const sky = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 3), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); sun.castShadow = true; sun.shadow.normalBias = 0.35; sun.shadow.bias = -0.0004; sun.shadow.camera.near = 1; sun.shadow.camera.far = 1500; scene.add(sun, sun.target, hemi);

let quality = coarse ? 0 : 1, scale = 1, city: City, world: World, life: Life, player: Player, state: 'title' | 'intro' | 'play' = 'title', busy = false, mapOpen = false, introT = 0, time = 0, visited = new Set<string>();
try { const q = localStorage.getItem('githattan-quality'); if (q && +q >= 0 && +q <= 2) quality = +q; } catch { /* no storage */ }
const RANGE = [0.6, 0.85, 1.1], PEDS = [70, 160, 250], CAP = [1.15, 1.5, 2];

function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, CAP[quality]) * scale; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); post.size(Math.round(w * dpr), Math.round(h * dpr)); cam.aspect = w / h; if (state === 'title' && w > 900) cam.setViewOffset(w, h, -w * 0.17, 0, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); life?.setPx(h * dpr);
}
function applyQuality() { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.setScalar(quality ? 2048 : 1024); post.bloom = quality > 0; post.rt.samples = quality ? 4 : 2; post.rt.dispose(); if (life) life.pedCount = PEDS[quality]; hud.tip('quality', `${t('quality')} : ${t(('q' + quality) as 'q0')}`); scale = 1; resize(); if (world) strips(true); }

// Light: three moods that blend into each other
let mood: Mood = 'gold'; const cur = { ...LOOKS.gold, top: LOOKS.gold.top.clone(), hor: LOOKS.gold.hor.clone(), sun: LOOKS.gold.sun.clone(), amb: LOOKS.gold.amb.clone(), gnd: LOOKS.gold.gnd.clone(), fogSun: LOOKS.gold.fogSun.clone(), water: LOOKS.gold.water.clone(), dir: LOOKS.gold.dir.clone() };
function light(k: number) {
  const L = LOOKS[mood]; for (const c of ['top', 'hor', 'sun', 'amb', 'gnd', 'fogSun', 'water'] as const) cur[c].lerp(L[c], k); cur.dir.lerp(L.dir, k).normalize(); for (const n of ['sunI', 'ambI', 'night', 'fog', 'exp'] as const) cur[n] += (L[n] - cur[n]) * k;
  U.uTop.value.copy(cur.top); U.uHor.value.copy(cur.hor); U.uSunCol.value.copy(cur.sun); U.uFogSun.value.copy(cur.fogSun); U.uWater.value.copy(cur.water); U.uSunDir.value.copy(cur.dir); U.uNight.value = cur.night;
  sun.color.copy(cur.sun); sun.intensity = cur.sunI; hemi.color.copy(cur.amb); hemi.groundColor.copy(cur.gnd); hemi.intensity = cur.ambI; post.out.uniforms.ex.value = cur.exp; post.out.uniforms.night.value = cur.night;
}
function setMood(m: Mood) { mood = m; hud.tip('light', `${t('light')} : ${t(m)} · T`); }
const bx = new THREE.Vector3(), by = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3();
function shadows(x: number, z: number, R: number) {
  const s = sun.shadow.camera; if (s.right !== R) { s.left = s.bottom = -R; s.right = s.top = R; s.updateProjectionMatrix(); }
  bx.crossVectors(up, cur.dir).normalize(); by.crossVectors(cur.dir, bx); sc.set(x, 0, z); const tx = (2 * R) / sun.shadow.mapSize.x, a = Math.round(sc.dot(bx) / tx) * tx, b = Math.round(sc.dot(by) / tx) * tx, c = sc.dot(cur.dir);
  sun.target.position.copy(bx).multiplyScalar(a).addScaledVector(by, b).addScaledVector(cur.dir, c); sun.position.copy(sun.target.position).addScaledVector(cur.dir, 700);
}

function strips(force = false) { const far = Math.max(1, 1 + cam.position.y / 160); const z = cam.position.z - (state === 'play' && !rig.aerialOn ? 0 : 200); for (const s of world.strips) { const wide = s.range >= 250; s.mesh.visible = wide || far < 1.6; if (s.mesh.visible) s.update(z, RANGE[quality] * (wide ? Math.min(1.7, far) : 1), force); } }
function build(year: Year) {
  if (world) { scene.remove(world.group, life.group, player.body); life.dispose(); world.dispose(); }
  city = buildLayout(year); world = buildWorld(city); life = new Life(city, world); player = new Player(city); life.pedCount = PEDS[quality]; scene.add(world.group, life.group, player.body); hud.setCity(city); resize();
  life.onHonk = (x, z) => sound.horn(Math.max(-1, Math.min(1, (x - player.pos.x) / 10)), 0.05 * Math.max(0.2, 1 - Math.hypot(x - player.pos.x, z - player.pos.z) / 40));
  player.onStep = (s) => sound.step(s); player.onLand = (v) => sound.land(v); player.onSplash = () => { sound.splash(); hud.toast(t('splash')); }; player.onGlide = (on) => sound.glide(on);
  try { visited = new Set(JSON.parse(localStorage.getItem('githattan-seen:' + year.user.toLowerCase()) ?? '[]')); } catch { visited = new Set(); }
  const live = new Set(city.cells.filter((c) => c.day?.count).map((c) => c.day!.date)); visited = new Set([...visited].filter((d) => live.has(d)));
  player.place(-28, 0.1, 34); rig.yaw = 0; rig.pitch = 0.1; rig.init = false; rig.aerialOn = false; rig.aerial = 0; hud.press('view', false);
}

async function enter(year: Year) {
  sound.start(); hud.title.classList.add('off'); hud.title.inert = true; hud.play.hidden = true; await new Promise((r) => setTimeout(r, 60)); build(year); post.out.uniforms.time.value = 0;
  state = 'intro'; resize(); introT = 0; U.uGrow.value = calm ? 1 : 0; hud.toast(year.demo ? t('demoTag') : '@' + year.user, 3200); sound.rise(); canvas.focus();
  const url = new URL(location.href); if (year.demo) url.searchParams.delete('u'); else url.searchParams.set('u', year.user); history.replaceState(null, '', url); document.title = year.demo ? 'Githattan' : `@${year.user} · Githattan`;
  if (calm) begin();
}
function begin() { state = 'play'; U.uGrow.value = 1; hud.play.hidden = false; hud.help.classList.remove('off'); setTimeout(() => hud.help.classList.add('off'), 14000); strips(true); }
async function visit(user: string) {
  if (busy) return; busy = true; hud.go.disabled = true; hud.err.textContent = t('building');
  try { const y = await loadYear(user); if (!y.days.some((d) => d.count)) hud.err.textContent = t('none', '@' + user); else { hud.err.textContent = ''; await enter(y); } } catch (e) { hud.err.textContent = typeof e === 'string' ? t(e as LoadError) : t('unavailable'); if (typeof e !== 'string') console.error(e); }
  busy = false; hud.go.disabled = false;
}
function home() { document.exitPointerLock?.(); state = 'title'; resize(); hud.play.hidden = true; hud.title.classList.remove('off'); hud.title.inert = false; player.body.visible = false; hud.input.value = ''; hud.input.focus(); }
hud.onUser = visit; hud.onDemo = () => void enter(demoYear());

// Elevator and subway
let target: { cell: Cell; up: boolean } | null = null;
const street = (c: Cell) => new THREE.Vector3(c.x + 21.9, 0.15, c.z);
async function act() {
  if (!target || busy || state !== 'play') return; busy = true; const { cell, up: u } = target; sound.ding();
  await hud.ride(u ? 0 : cell.floors, u ? cell.floors : 0, () => { if (u) { const r = cell.roof!; player.place(r.x, r.y, r.z); rig.yaw = -0.5; rig.pitch = -0.16; } else { const s = street(cell); player.place(s.x, s.y, s.z); rig.yaw = 0.2; rig.pitch = 0.1; } rig.init = false; strips(true); });
  if (u && !coarse) hud.toast(t('glide')); busy = false;
}
hud.onAct = () => void act();
function openMap(on: boolean) { if (on === mapOpen || busy) return; mapOpen = on; if (on) { document.exitPointerLock?.(); hud.openMap(cellAt(city, player.pos.x, player.pos.z), visited); } else { hud.map.hidden = true; canvas.focus(); } keys.clear(); }
hud.onClose = () => openMap(false);
hud.onCell = async (c) => { openMap(false); busy = true; if (rig.aerialOn) tool('view', true); sound.subway(); const here = cellAt(city, player.pos.x, player.pos.z); await hud.ride(here?.day ? shortDate(here.day.date) : '…', shortDate(c.day!.date), () => { const s = street(c); player.place(s.x, s.y, s.z); rig.yaw = 0.35; rig.pitch = 0.2; rig.init = false; strips(true); }); busy = false; };

function postcard() {
  frame(0); const W = 1800, H = 1200, m = 54, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, w = W - 2 * m, h = H - 2 * m, s = Math.max(w / canvas.width, h / canvas.height);
  g.fillStyle = '#f6f4ec'; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(m, m, w, h); g.clip(); g.drawImage(canvas, m + (w - canvas.width * s) / 2, m + (h - canvas.height * s) / 2, canvas.width * s, canvas.height * s); const sh = g.createLinearGradient(0, H * 0.5, 0, H - m); sh.addColorStop(0, 'rgba(8,16,12,0)'); sh.addColorStop(1, 'rgba(8,16,12,.78)'); g.fillStyle = sh; g.fillRect(m, m, w, h); g.restore();
  const f = '"Inter Tight Variable", Helvetica, sans-serif', st = city.stats, name = city.year.demo ? 'Githattan' : `@${city.year.user}`; g.fillStyle = '#fff'; g.font = `600 44px ${f}`; g.fillText(t('greet'), m + 48, H - m - 226); let z = 158; do g.font = `780 ${z}px ${f}`; while (g.measureText(name).width > w - 100 && (z -= 6) > 40); g.fillText(name, m + 42, H - m - 88);
  g.font = `620 34px ${f}`; g.fillStyle = '#b8f27a'; g.fillText(`${count(st.total)} · ${t('streak', st.streak)} · ${t('best', st.best?.count ?? 0)}`, m + 48, H - m - 36);
  const k = 7, x0 = W - m - 40 - city.weeks * k, y0 = m + 40; g.fillStyle = 'rgba(11,14,13,.82)'; g.fillRect(x0 - 16, y0 - 16, city.weeks * k + 32, 7 * k + 32); for (const q of city.cells) if (q.day) { g.fillStyle = q.day.count ? ['#9be9a8', '#40c463', '#30a14e', '#216e39'][q.day.level - 1] : '#26312b'; g.fillRect(x0 + q.w * k, y0 + q.d * k, k - 1, k - 1); }
  c.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `githattan-${city.year.user}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); hud.toast(t('saved')); }, 'image/png');
}
function tool(k: Tool, force = false) {
  if (state !== 'play' || (busy && !force)) return;
  if (k === 'map') openMap(!mapOpen); if (k === 'light') { const o: Mood[] = ['day', 'gold', 'night']; setMood(o[(o.indexOf(mood) + 1) % 3]); hud.toast(t(mood), 1300); }
  if (k === 'view') { rig.aerialOn = !rig.aerialOn; rig.pitch = 0; hud.press('view', rig.aerialOn); } if (k === 'photo') postcard(); if (k === 'sound') { sound.start(); hud.tip('sound', `${t('sound')} : ${t(sound.toggle() ? 'on' : 'off')} · N`); hud.press('sound', sound.on); }
  if (k === 'quality') { quality = (quality + 1) % 3; try { localStorage.setItem('githattan-quality', String(quality)); } catch { /* no storage */ } applyQuality(); hud.toast(`${t('quality')} : ${t(('q' + quality) as 'q0')}`, 1400); }
  if (k === 'share') navigator.clipboard?.writeText(location.href).then(() => hud.toast(t('copied')), () => hud.toast(location.href, 6000)); if (k === 'newCity') home();
}
hud.onTool = tool;

// Input: keys are read by position, so ZQSD and WASD both work
const keys = new Set<string>(); const input: Input = { x: 0, y: 0, run: false, jump: false }; let touchJump = false, stickId = -1, lookId = -1, sx = 0, sy = 0, jx = 0, jy = 0, lx = 0, ly = 0;
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return; if (mapOpen) { if (e.code === 'Escape' || (e.code === 'KeyM' && !e.repeat) || e.key === 'm') { e.preventDefault(); openMap(false); } return; }
  if (state === 'intro' && !e.repeat) { begin(); return; } if (state !== 'play') return; if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); keys.add(e.code); if (e.repeat) return;
  const c = e.key.toLowerCase(); if (c === 'e') void act(); else if (c === 'm') openMap(true); else if (c === 't') tool('light'); else if (c === 'v') tool('view'); else if (c === 'p') tool('photo'); else if (c === 'n') tool('sound');
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointerdown', (e) => {
  if (state === 'intro') { begin(); return; } if (state !== 'play') return; canvas.focus(); sound.start();
  if (e.pointerType === 'mouse') { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; try { void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {}); } catch { /* fallback: drag */ } }
  else if (e.clientX < innerWidth * 0.45 && stickId < 0) { stickId = e.pointerId; sx = e.clientX; sy = e.clientY; hud.stick.hidden = false; hud.stick.style.left = sx + 'px'; hud.stick.style.top = sy + 'px'; } else if (lookId < 0) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (state !== 'play') return; if (document.pointerLockElement === canvas) { rig.turn(Math.max(-120, Math.min(120, e.movementX)) * 0.0023, Math.max(-120, Math.min(120, e.movementY)) * 0.0021); return; }
  if (e.pointerId === stickId) { const dx = e.clientX - sx, dy = e.clientY - sy, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 48); jx = (dx / d) * m; jy = (-dy / d) * m; hud.stick.style.setProperty('--x', jx * 40 + 'px'); hud.stick.style.setProperty('--y', -jy * 40 + 'px'); } else if (e.pointerId === lookId) { rig.turn((e.clientX - lx) * 0.0052, (e.clientY - ly) * 0.0044); lx = e.clientX; ly = e.clientY; }
});
const release = (e: PointerEvent) => { if (e.pointerId === stickId) { stickId = -1; jx = jy = 0; hud.stick.hidden = true; hud.stick.style.setProperty('--x', '0px'); hud.stick.style.setProperty('--y', '0px'); } if (e.pointerId === lookId) lookId = -1; };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
hud.jump.addEventListener('pointerdown', (e) => { e.preventDefault(); touchJump = true; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const) hud.jump.addEventListener(n, () => (touchJump = false));
addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { sound.suspend(document.hidden); keys.clear(); last = performance.now(); });

function readInput() {
  const k = (...c: string[]) => (c.some((q) => keys.has(q)) ? 1 : 0); let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + jx, y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + jy; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  const off = busy || mapOpen || rig.aerial > 0.3; input.x = off ? 0 : x; input.y = off ? 0 : y; input.run = !!k('ShiftLeft', 'ShiftRight') || Math.hypot(jx, jy) > 0.96; input.jump = !off && (!!k('Space') || touchJump);
}
let tickN = 0, hudT = 0, seasonNow = { snow: 0, fall: 0, spring: 0 };
function status(dt: number) {
  if ((hudT -= dt) > 0) return; hudT = 0.12; const p = player.pos, c = cellAt(city, p.x, p.z), dk = deckY(city, p.x, p.z), ch = dk > 0.05 ? city.channels.find((q) => p.z < q.zs + 6 && p.z > q.zn - 6) : undefined;
  let a: string, b: string; if (ch) { a = t('bridge', ch.days); b = `${shortDate(ch.from)} – ${shortDate(ch.to)}`; } else if (p.z > 8 || p.z < city.north + 56) { a = t(p.z > 8 ? 'battery' : 'uptown'); const y = city.cells.filter((q) => q.day); b = longDate((p.z > 8 ? y[0] : y[y.length - 1]).day!.date); } else if (!c || Math.abs(p.x) > 202) { a = t('water'); b = c?.day ? monthName(c.day.date) : ''; } else if (!c.day) { a = t('today'); b = ''; } else { a = longDate(c.day.date); b = c.day.count ? count(c.day.count) : t('rest'); }
  if (p.y > 8 && !ch) b += (b ? ' · ' : '') + t('height', Math.round(p.y)); hud.where(a, b, p.x, p.z, visited);
  if (c?.day?.count && Math.abs(p.x) < 202 && !ch && !visited.has(c.day.date) && p.y < c.h + 6) { visited.add(c.day.date); try { localStorage.setItem('githattan-seen:' + city.year.user.toLowerCase(), JSON.stringify([...visited])); } catch { /* no storage */ } if (visited.size === city.stats.active) { hud.toast(t('allDone'), 6000); sound.rise(); } else if (c.best) sound.collect(); }
  target = null; if (player.grounded && !rig.aerialOn) for (const q of c ? [c, city.grid[c.w - 1]?.[c.d], city.grid[c.w + 1]?.[c.d]] : []) { const h = q?.hero; if (!q || !h || !q.roof) continue; const inX = Math.max(h.x0 - p.x, 0, p.x - h.x1), inZ = Math.max(h.z0 - p.z, 0, p.z - h.z1), d = Math.hypot(inX, inZ); if (p.y > 5 && d < 0.5 && p.y > h.y1 - 3) { target = { cell: q, up: false }; break; } if (p.y < 3 && q === c && Math.abs(p.x - q.x) < 26 && Math.abs(p.z - q.z) < 14.5) target = { cell: q, up: true }; }
  hud.setAct(!target || busy ? '' : target.up ? `${t('elevator')} <small>${t('floors', target.cell.floors)}</small>` : t('down'));
  const near = city.cells.reduce((m, q) => (q.day && Math.abs(q.z - p.z) < Math.abs(m.z - p.z) ? q : m), city.cells.find((q) => q.day)!); seasonNow = seasonOf(near.day!.date);
}

const focus = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(); const ease = (x: number) => x * x * (3 - 2 * x);
function frame(dt: number) {
  time += dt; U.uTime.value = time; light(1 - Math.exp(-dt * 2.4)); let R = quality ? 135 : 105;
  if (state === 'play') { readInput(); player.update(dt, input, rig.yaw); rig.update(dt, player); const wide = cam.aspect < 0.8 ? 74 : 60, f = wide + (calm ? 0 : Math.min(9, Math.max(0, player.moving - 6) * 0.9)); if (Math.abs(cam.fov - f) > 0.05) { cam.fov += (f - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); } focus.copy(player.pos); status(dt); if (rig.aerial > 0.05) R = 420; else if (player.pos.y > 30) R = 240; }
  else {
    player.body.visible = false; const L = -city.north, a = state === 'title' ? (calm ? 0.35 : time * 0.035 + 0.35) : 0; if (state === 'title') { U.uGrow.value = 1; const s = Math.sin(a); A.set(-330 + s * 90, 205 + Math.sin(a * 0.7) * 26, 250 - (s * 0.5 + 0.5) * 150); B.set(10 + s * 40, 45, -330 - (s * 0.5 + 0.5) * 150); }
    else { introT += dt; U.uGrow.value = Math.min(1, introT / 4.6); const k = ease(Math.min(1, introT / 4.8)), e = ease(Math.max(0, Math.min(1, (introT - 4.2) / 2.2))); A.set(-290 + k * 150, 250 - k * 30, 330 - k * 0.35 * L); B.set(k * 20, 25, -60 - k * 0.72 * L); rig.update(dt, player); player.body.visible = e > 0.4; sc.copy(cam.position); Q.copy(cam.quaternion); cam.position.copy(A); cam.lookAt(B); cam.position.lerp(sc, e); cam.quaternion.slerp(Q, e); if (introT > 6.45) begin(); }
    if (state === 'title') { cam.position.copy(A); M4.lookAt(A, B, up); cam.quaternion.setFromRotationMatrix(M4); if (cam.fov !== 48) { cam.fov = 48; cam.updateProjectionMatrix(); } } else if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } focus.set(0, 200, cam.position.z - 230); R = 420;
  }
  const high = state !== 'play' ? 1 : Math.max(rig.aerial, Math.min(1, Math.max(0, cam.position.y - 30) / 160)); U.uFog.value = cur.fog * (1 - high * 0.55);
  const wideView = R > 400; sun.shadow.autoUpdate = !wideView; if (!wideView || tickN++ % 8 === 0) { shadows(focus.x, focus.z - (state === 'play' ? 25 : 0), R); sun.shadow.needsUpdate = true; } strips(); life.update(Math.min(dt, 0.05), time, focus, state === 'play' ? player.pos : null, state === 'play' && cam.position.y < 150 ? seasonNow : { snow: 0, fall: 0, spring: 0 }, state === 'play' && rig.aerial < 0.1 ? 330 : 700, cam.position);
  if (state === 'play') { const p = player.pos, c = cellAt(city, p.x, p.z); sound.update(dt, p.x, p.y, p.z, Math.hypot(player.vel.x, player.vel.y, player.vel.z), shore(city, p.x, p.z), c?.kind === 'park' || p.z > 8, cur.night, world); }
  sky.position.copy(cam.position); post.out.uniforms.time.value = time % 10; renderer.info.reset(); post.render(scene, cam);
}
// Adaptive resolution: drop pixels before dropping frames
let last = performance.now(), acc = 0, n = 0, good = 0;
function loop(now: number) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (document.hidden) return; frame(Math.min(raw, 0.05));
  if (raw < 0.25 && state === 'play') { acc += raw; if (++n === 50) { const ms = (acc / n) * 1000; if (ms > 19.5 && scale > 0.6) { scale = Math.max(0.6, scale * 0.86); good = 0; resize(); } else if (ms < 17.3 && scale < 1 && ++good > 5) { scale = Math.min(1, scale * 1.1); good = 0; resize(); } acc = n = 0; } }
}
void document.fonts.load('700 40px "Inter Tight Variable"').catch(() => {}).then(() => {
  setMood('gold'); applyQuality(); U.uGrow.value = 1; build(demoYear()); state = 'title'; light(1); requestAnimationFrame(loop);
  const u = new URLSearchParams(location.search).get('u'); if (u) { hud.input.value = u; void visit(u); }
  if (import.meta.env.DEV) Object.assign(window, { __g: { get city() { return city; }, get player() { return player; }, get world() { return world; }, get scale() { return scale; }, rig, renderer, scene, cam, setMood, light, begin, frame, U, tool, enter, act } });
});
