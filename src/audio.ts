import type { World } from './world';
/** Everything is synthesized: no audio file to download. */
export class Sound {
  ctx: AudioContext | null = null; on = true; private master!: GainNode; private noise!: AudioBuffer; private city!: GainNode; private wind!: GainNode; private windF!: BiquadFilterNode; private water!: GainNode; private steam!: GainNode; private nextHorn = 6; private nextBird = 4; private nextSiren = 45; private pad!: GainNode; private nextChord = 0; private chord = 0;
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx; this.master = c.createGain(); this.master.gain.value = this.on ? 0.8 : 0; const lim = c.createDynamicsCompressor(); this.master.connect(lim).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type: BiquadFilterType, f: number, q = 0.7): [GainNode, BiquadFilterNode] => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.master); s.start(0, Math.random() * 3); return [g, b]; };
    [this.city] = loop('lowpass', 210); [this.wind, this.windF] = loop('bandpass', 520, 0.9); [this.water] = loop('bandpass', 750, 0.4); [this.steam] = loop('highpass', 3200); this.pad = c.createGain(); this.pad.gain.value = 0.055; this.pad.connect(this.master);
  }
  toggle() { this.on = !this.on; if (this.ctx) this.master.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.05); return this.on; }
  suspend(s: boolean) { if (this.ctx) void (s ? this.ctx.suspend() : this.ctx.resume()); }
  private tone(f: number, dur: number, vol: number, type: OscillatorType = 'sine', pan = 0, delay = 0, to = f, dest: AudioNode = this.master, atk = 0.012) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); p.pan.value = pan; o.connect(g).connect(p).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  private burst(f: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass') { const c = this.ctx; if (!c || c.state !== 'running') return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur); s.connect(b).connect(g).connect(this.master); s.start(0, Math.random() * 2); s.stop(c.currentTime + dur + 0.02); }
  step(soft: boolean) { this.burst(soft ? 420 : 900 + Math.random() * 500, soft ? 0.09 : 0.05, soft ? 0.09 : 0.12); }
  land(v: number) { this.burst(180, 0.16, Math.min(0.6, v * 0.03), 'lowpass'); }
  splash() { this.burst(900, 0.7, 0.5); this.burst(300, 0.9, 0.5, 'lowpass'); }
  glide(on: boolean) { this.burst(on ? 700 : 380, 0.22, 0.28); }
  horn(pan = 0, vol = 0.07) { const n = Math.random() < 0.5 ? 1 : 2; for (let i = 0; i < n; i++) for (const f of [415, 523]) this.tone(f, 0.24 + Math.random() * 0.14, vol, 'sawtooth', pan, i * 0.32); }
  ding() { this.tone(1318, 0.9, 0.12); this.tone(1046, 1.1, 0.1, 'sine', 0, 0.22); }
  subway() { this.burst(110, 1.5, 0.5, 'lowpass'); this.tone(587, 0.5, 0.09, 'triangle', 0, 0.9); this.tone(466, 0.8, 0.09, 'triangle', 0, 1.25); }
  collect() { for (const [i, f] of [659, 880, 1108].entries()) this.tone(f, 0.35, 0.045, 'triangle', 0, i * 0.07); }
  rise() { [98, 147, 196, 247, 294, 392].forEach((f, i) => this.tone(f, 3.4 - i * 0.3, 0.05, 'triangle', (i - 2.5) * 0.2, i * 0.42, f * 1.002, this.master, 0.4)); this.burst(90, 4, 0.35, 'lowpass'); }
  update(dt: number, x: number, y: number, z: number, speed: number, shoreDist: number, park: boolean, night: number, w: World) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, c.currentTime, 0.4), high = Math.min(1, y / 110);
    set(this.city, 0.55 * (1 - high * 0.75) * (park ? 0.5 : 1)); set(this.wind, 0.02 + high * 0.13 + Math.min(0.2, speed * 0.008) * (y > 6 ? 1 : 0.2)); this.windF.frequency.setTargetAtTime(420 + speed * 28 + Math.sin(c.currentTime * 0.4) * 120, c.currentTime, 0.3);
    set(this.water, Math.max(0, 1 - Math.abs(shoreDist) / 35) * 0.1); let sd = 1e9; for (const s of w.stacks) sd = Math.min(sd, Math.hypot(s.x - x, s.z - z, y)); set(this.steam, Math.max(0, 1 - sd / 14) * 0.09);
    if ((this.nextHorn -= dt) < 0) { this.nextHorn = 5 + Math.random() * 14; if (high < 0.9) this.horn(Math.random() * 1.6 - 0.8, 0.012); }
    if ((this.nextBird -= dt) < 0) { this.nextBird = 2.5 + Math.random() * 6; const p = Math.random() * 1.4 - 0.7; if (shoreDist > -45) for (let i = 0; i < 3; i++) this.tone(1500, 0.26, 0.018, 'triangle', p, i * 0.3, 950); else if (park && night < 0.5) for (let i = 0; i < 4; i++) this.tone(2600 + Math.random() * 900, 0.09, 0.016, 'sine', p, i * 0.12, 3300); }
    if ((this.nextSiren -= dt) < 0) { this.nextSiren = 70 + Math.random() * 60; for (let i = 0; i < 4; i++) { this.tone(600, 1.5, 0.006, 'sawtooth', -0.6 + i * 0.35, i * 3, 1250); this.tone(1250, 1.5, 0.006, 'sawtooth', -0.6 + i * 0.35, i * 3 + 1.5, 600); } }
    if (c.currentTime > this.nextChord) { this.nextChord = c.currentTime + 7.5; const P = [[146.8, 220, 277.2, 329.6, 415.3], [123.5, 185, 220, 293.7, 440], [98, 196, 246.9, 293.7, 370], [110, 164.8, 220, 277.2, 370]][this.chord++ % 4]; P.forEach((f, i) => { this.tone(f, 8.5, 0.34, 'sine', (i - 2) * 0.22, i * 0.12, f, this.pad, 2.2); }); for (let i = 0; i < 3; i++) if (Math.random() < 0.6) this.tone(P[2 + Math.floor(Math.random() * 3)] * 2, 2.4, 0.3, 'triangle', Math.random() - 0.5, 1 + i * 1.9 + Math.random(), undefined, this.pad); }
  }
}
