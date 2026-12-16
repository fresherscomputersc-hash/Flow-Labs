import type { AudioPreset } from './bloom-data';

export class BloomAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private nodes: AudioNode[] = [];
  private timers: number[] = [];
  private isMuted = false;
  private customAudio: HTMLAudioElement | null = null;
  private activePreset: AudioPreset | null = null;

  public startPreset(preset: AudioPreset) {
    this.stop();
    this.activePreset = preset;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(this.isMuted ? 0.0001 : 0.22, ctx.currentTime + 2.4);
    master.connect(ctx.destination);
    this.masterGain = master;

    // Gentle low-pass filter for warm ambient texture
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = preset === 'celestial_chime' ? 2400 : 980;
    filter.Q.value = 0.7;
    filter.connect(master);
    this.nodes.push(filter);

    const chordMap: Record<AudioPreset, number[]> = {
      velvet_pad: [130.81, 196.0, 246.94, 293.66, 392.0], // C3, G3, B3, D4, G4 (Cmaj9)
      celestial_chime: [220.0, 261.63, 329.63, 392.0, 523.25], // Am7
      sakura_drone: [146.83, 220.0, 293.66, 329.63, 440.0], // Dsus2
    };

    const freqs = chordMap[preset];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 2) * 4.5;

      // Subtle slow LFO breathing on each voice
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.09 + idx * 0.035;
      lfoGain.gain.value = 0.04;
      lfo.connect(lfoGain);
      lfoGain.connect(oscGain.gain);

      oscGain.gain.value = 0.14 / Math.sqrt(freqs.length);
      osc.connect(oscGain);
      oscGain.connect(filter);

      osc.start();
      lfo.start();
      this.nodes.push(osc, lfo, oscGain, lfoGain);
    });

    // Periodic bell / shimmer overtones
    const bellNotes =
      preset === 'celestial_chime'
        ? [523.25, 659.25, 783.99, 1046.5, 880.0]
        : preset === 'sakura_drone'
          ? [440.0, 587.33, 659.25, 880.0]
          : [392.0, 493.88, 587.33, 783.99];

    const triggerChime = () => {
      if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const note = bellNotes[Math.floor(Math.random() * bellNotes.length)];
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(preset === 'celestial_chime' ? 0.09 : 0.045, now + 0.08);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 4.2);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 4.3);
    };

    triggerChime();
    const interval = window.setInterval(triggerChime, preset === 'celestial_chime' ? 2400 : 3800);
    this.timers.push(interval);
  }

  public startCustomUrl(url: string) {
    this.stop();
    const audio = new Audio(url);
    audio.loop = true;
    audio.crossOrigin = 'anonymous';
    audio.volume = this.isMuted ? 0 : 0.7;
    void audio.play().catch(() => {
      // Autoplay blocked until user gesture
    });
    this.customAudio = audio;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.customAudio) {
      this.customAudio.volume = muted ? 0 : 0.7;
      if (!muted && this.customAudio.paused) {
        void this.customAudio.play().catch(() => {});
      }
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.22, now, 0.25);
    }
  }

  public getPreset(): AudioPreset | null {
    return this.activePreset;
  }

  public stop() {
    this.timers.forEach((id) => window.clearInterval(id));
    this.timers = [];
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.src = '';
      this.customAudio = null;
    }
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
      this.masterGain = null;
      this.nodes = [];
    }
  }
}
