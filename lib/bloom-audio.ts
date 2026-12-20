import type { AudioPreset } from './bloom-data';

export class BloomAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private nodes: AudioNode[] = [];
  private timers: number[] = [];
  private isMuted = false;
  private customAudio: HTMLAudioElement | null = null;
  private voiceAudio: HTMLAudioElement | null = null;
  private activePreset: AudioPreset | null = null;
  private energySmooth = 0;

  private ensureContext(): AudioContext | null {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(this.isMuted ? 0.0001 : 0.22, ctx.currentTime + 2.2);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.85;
    master.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.analyser = analyser;
    this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    return ctx;
  }

  public startPreset(preset: AudioPreset) {
    this.stop();
    this.activePreset = preset;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = preset === 'celestial_chime' ? 2400 : 980;
    filter.Q.value = 0.7;
    filter.connect(this.masterGain);
    this.nodes.push(filter);

    const chordMap: Record<AudioPreset, number[]> = {
      velvet_pad: [130.81, 196.0, 246.94, 293.66, 392.0],
      celestial_chime: [220.0, 261.63, 329.63, 392.0, 523.25],
      sakura_drone: [146.83, 220.0, 293.66, 329.63, 440.0],
    };

    const freqs = chordMap[preset];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 2) * 4.5;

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

    try {
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        const source = ctx.createMediaElementSource(audio);
        source.connect(this.masterGain);
        this.masterGain.gain.setValueAtTime(this.isMuted ? 0.0001 : 0.85, ctx.currentTime);
        this.nodes.push(source);
      }
    } catch {
      // Fallback to plain HTMLAudioElement if CORS blocks MediaElementSource
    }

    void audio.play().catch(() => {
      // Autoplay blocked until user gesture
    });
    this.customAudio = audio;
  }

  public getEnergy(): number {
    if (this.isMuted || !this.analyser || !this.freqData) {
      this.energySmooth *= 0.9;
      return this.energySmooth;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    // Focus on warm low/mid bins for organic petal pulse
    const bins = Math.min(20, this.freqData.length);
    let sum = 0;
    for (let i = 0; i < bins; i++) {
      sum += this.freqData[i];
    }
    const raw = sum / (bins * 255);
    const boosted = Math.min(1, raw * 2.1);
    this.energySmooth += (boosted - this.energySmooth) * 0.14;
    return this.energySmooth;
  }

  public playVoiceNote(url: string) {
    if (this.voiceAudio) {
      this.voiceAudio.pause();
      this.voiceAudio = null;
    }

    const duck = (active: boolean) => {
      if (this.isMuted) return;
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(active ? 0.06 : 0.22, now, 0.3);
      }
      if (this.customAudio) {
        this.customAudio.volume = active ? 0.2 : 0.7;
      }
    };

    const audio = new Audio(url);
    audio.crossOrigin = 'anonymous';
    audio.volume = this.isMuted ? 0 : 0.95;
    audio.onplay = () => duck(true);
    audio.onended = () => {
      duck(false);
      this.voiceAudio = null;
    };
    audio.onerror = () => duck(false);
    this.voiceAudio = audio;
    void audio.play().catch(() => {
      duck(false);
    });
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.customAudio) {
      this.customAudio.volume = muted ? 0 : 0.7;
      if (!muted && this.customAudio.paused) {
        void this.customAudio.play().catch(() => {});
      }
    }
    if (this.voiceAudio) {
      this.voiceAudio.volume = muted ? 0 : 0.95;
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
    this.energySmooth = 0;
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.src = '';
      this.customAudio = null;
    }
    if (this.voiceAudio) {
      this.voiceAudio.pause();
      this.voiceAudio.src = '';
      this.voiceAudio = null;
    }
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
      this.masterGain = null;
      this.analyser = null;
      this.freqData = null;
      this.nodes = [];
    }
  }
}
