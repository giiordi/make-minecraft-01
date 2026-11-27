// All of Updrift's sound is synthesised in the browser with WebAudio: filtered noise for breaking,
// a low thump for placing, a rising sweep for a flip, a bright arpeggio for a crystal, and short
// chords for winning and losing. No audio files anywhere.

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  /** Browsers only allow audio after a gesture, so the first click builds the graph. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(this.ctx.destination);
    // Long enough for the slowest noise swell (lose() runs 0.9s) to fade on its own instead of cutting off.
    const length = Math.floor(this.ctx.sampleRate * 1.2);
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return this.ctx;
  }

  tone({ freq, endFreq = freq, type = 'sine', duration = 0.2, volume = 0.5, delay = 0 }) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  noise({ duration = 0.14, volume = 0.5, frequency = 900, q = 1.2, delay = 0, sweep = 0 }) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(frequency, now);
    if (sweep) filter.frequency.exponentialRampToValueAtTime(Math.max(60, frequency + sweep), now + duration);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  /** A little pitch scatter per hit, so a run of mining is not one robotic sample repeated. */
  static vary(freq, amount = 0.09) {
    return freq * (1 - amount + Math.random() * amount * 2);
  }

  breakBlock() {
    this.noise({ duration: 0.16, volume: 0.55, frequency: Sound.vary(780), q: 0.9, sweep: -420 });
    this.tone({ freq: Sound.vary(180), endFreq: Sound.vary(90), type: 'triangle', duration: 0.11, volume: 0.22 });
  }

  placeBlock() {
    this.tone({ freq: Sound.vary(200, 0.06), endFreq: Sound.vary(120, 0.06), type: 'triangle', duration: 0.1, volume: 0.35 });
    this.noise({ duration: 0.05, volume: 0.2, frequency: Sound.vary(1600, 0.05), q: 2 });
  }

  flip() {
    this.tone({ freq: 180, endFreq: 760, type: 'sine', duration: 0.42, volume: 0.34 });
    this.tone({ freq: 90, endFreq: 320, type: 'triangle', duration: 0.36, volume: 0.18, delay: 0.03 });
    this.noise({ duration: 0.45, volume: 0.18, frequency: 320, q: 0.6, sweep: 900 });
  }

  pickup() {
    const notes = [880, 1174, 1568];
    notes.forEach((freq, index) => this.tone({ freq, type: 'sine', duration: 0.3, volume: 0.3, delay: index * 0.07 }));
    this.tone({ freq: 2349, type: 'sine', duration: 0.5, volume: 0.12, delay: 0.2 });
  }

  win() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, index) => this.tone({ freq, type: 'triangle', duration: 0.55, volume: 0.3, delay: index * 0.13 }));
    this.tone({ freq: 1568, type: 'sine', duration: 0.9, volume: 0.14, delay: 0.54 });
  }

  lose() {
    this.tone({ freq: 260, endFreq: 55, type: 'sawtooth', duration: 1.1, volume: 0.24 });
    this.noise({ duration: 0.9, volume: 0.22, frequency: 600, q: 0.5, sweep: -520 });
  }
}
