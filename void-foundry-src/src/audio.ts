export type Cue = 'build' | 'mine' | 'research' | 'upgrade' | 'warn' | 'shot' | 'ui' | 'win' | 'lose' | 'storm' | 'discover';

/**
 * Original procedural music and effects. Nothing is sampled.
 * Music and effects sit on separate gains.
 */
export class AudioBus {
  private ctx: AudioContext | null = null;
  private music: GainNode | null = null;
  private sfx: GainNode | null = null;
  private drone: OscillatorNode[] = [];
  private nextNote = 0;
  private step = 0;
  private mineAt = 0;
  musicLevel = 0.55;
  sfxLevel = 0.7;
  tension = 0;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const music = ctx.createGain();
    const sfx = ctx.createGain();
    music.gain.value = this.musicLevel * 0.22;
    sfx.gain.value = this.sfxLevel;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 2.2;
    music.connect(comp);
    sfx.connect(comp);
    comp.connect(ctx.destination);
    this.music = music;
    this.sfx = sfx;
    this.startDrone();
    this.nextNote = ctx.currentTime + 0.2;
  }

  setMusic(v: number) {
    this.musicLevel = v;
    if (this.music) this.music.gain.value = v * 0.22;
  }

  setSfx(v: number) {
    this.sfxLevel = v;
    if (this.sfx) this.sfx.gain.value = v;
  }

  /** Called from the frame loop. Schedules a few notes ahead. */
  tick() {
    const ctx = this.ctx;
    const music = this.music;
    if (!ctx || !music || this.musicLevel <= 0.01) return;
    const chords = [
      [146.83, 220, 293.66],
      [174.61, 220, 349.23],
      [130.81, 196, 261.63],
      [110, 164.81, 246.94],
    ];
    while (this.nextNote < ctx.currentTime + 1.4) {
      const chord = chords[Math.floor(this.step / 8) % chords.length];
      const freq = chord[this.step % chord.length] * (this.tension > 0 ? 1 : 1);
      const tensionNote = this.tension > 0 && this.step % 4 === 0 ? 185 : freq;
      this.blip(music, tensionNote, this.nextNote, 1.05, 'triangle', 0.045);
      if (this.step % 2 === 0) this.noise(music, this.nextNote, 0.04, 1800, 0.012);
      this.step++;
      this.nextNote += 0.72;
    }
  }

  play(cue: Cue) {
    if (!this.ctx || !this.sfx || this.sfxLevel <= 0.01) return;
    const t = this.ctx.currentTime;
    const bus = this.sfx;
    if (cue === 'build') {
      this.noise(bus, t, 0.07, 900, 0.18);
      this.slide(bus, 180, 460, t, 0.14, 'square', 0.05);
    } else if (cue === 'mine') {
      if (t < this.mineAt) return;
      this.mineAt = t + 0.09;
      this.blip(bus, 1480, t, 0.035, 'square', 0.03);
    } else if (cue === 'research') {
      this.blip(bus, 523, t, 0.12, 'sine', 0.06);
      this.blip(bus, 659, t + 0.08, 0.14, 'sine', 0.05);
      this.blip(bus, 784, t + 0.16, 0.2, 'sine', 0.05);
    } else if (cue === 'upgrade') {
      this.blip(bus, 440, t, 0.1, 'sine', 0.05);
      this.blip(bus, 554, t + 0.07, 0.12, 'sine', 0.05);
      this.blip(bus, 880, t + 0.14, 0.18, 'triangle', 0.05);
    } else if (cue === 'discover') {
      this.blip(bus, 587, t, 0.12, 'sine', 0.05);
      this.blip(bus, 740, t + 0.09, 0.16, 'sine', 0.045);
    } else if (cue === 'warn') {
      this.slide(bus, 196, 120, t, 0.18, 'sawtooth', 0.04);
      this.slide(bus, 196, 120, t + 0.2, 0.18, 'sawtooth', 0.035);
    } else if (cue === 'storm') {
      this.noise(bus, t, 0.45, 400, 0.08);
      this.slide(bus, 90, 50, t, 0.5, 'sine', 0.05);
    } else if (cue === 'shot') {
      this.noise(bus, t, 0.04, 1400, 0.08);
      this.slide(bus, 240, 80, t, 0.07, 'square', 0.03);
    } else if (cue === 'ui') {
      this.blip(bus, 660, t, 0.03, 'sine', 0.03);
    } else if (cue === 'win') {
      [523, 659, 784, 1046].forEach((f, i) => this.blip(bus, f, t + i * 0.12, 0.22, 'sine', 0.06));
    } else if (cue === 'lose') {
      this.slide(bus, 196, 70, t, 0.7, 'sawtooth', 0.04);
    }
  }

  private startDrone() {
    const ctx = this.ctx;
    const music = this.music;
    if (!ctx || !music) return;
    for (const freq of [55, 82.4]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = 'sine';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 280;
      gain.gain.value = freq < 60 ? 0.18 : 0.07;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(music);
      osc.start();
      this.drone.push(osc);
    }
  }

  private blip(bus: GainNode, freq: number, when: number, dur: number, type: OscillatorType, gain: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(bus);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private slide(bus: GainNode, from: number, to: number, when: number, dur: number, type: OscillatorType, gain: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), when + dur);
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(bus);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private noise(bus: GainNode, when: number, dur: number, freq: number, gain: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.start(when);
    src.stop(when + dur + 0.02);
  }
}
