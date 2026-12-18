// Tiny synthesised soundscape. No audio files.

const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = false;

  function ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.7;
      master.connect(ctx.destination);
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise = buf;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, peak, slide) {
    const ac = ctx;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, peak, from, to) {
    const ac = ctx;
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  return {
    setMuted(next) {
      muted = next;
      if (master) master.gain.value = muted ? 0 : 0.7;
    },
    get muted() { return muted; },
    unlock() { if (!muted) ensure(); },
    play(event) {
      if (muted) return;
      if (!ensure()) return;
      if (event.type === 'eat') {
        if (event.tier <= 2) {
          const f = PENTA[(event.combo - 1) % PENTA.length];
          tone(f, 0.16, 'triangle', 0.07);
          tone(f * 2, 0.09, 'sine', 0.03);
        } else if (event.tier <= 4) {
          noiseBurst(0.18, 0.1, 900, 180);
          tone(150, 0.12, 'square', 0.05, 70);
        } else {
          tone(96, 0.48, 'sine', 0.16, 34);
          noiseBurst(0.4, 0.08, 220, 50);
        }
      } else if (event.type === 'tier') {
        tone(523.25, 0.32, 'sine', 0.05);
        tone(659.25, 0.36, 'sine', 0.04);
        tone(783.99, 0.4, 'triangle', 0.04);
      } else if (event.type === 'rival') {
        noiseBurst(0.32, 0.09, 1600, 140);
        tone(440, 0.22, 'sine', 0.05, 180);
      }
    }
  };
}
