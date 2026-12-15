class StadiumAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private commentaryEnabled = true;
  private crowdGain: GainNode | null = null;
  private crowdStarted = false;
  private chantTimer: number | null = null;
  private lastCommentaryAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const ua = (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(muted ? 0 : 0.048, this.ctx.currentTime, 0.1);
    }
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setCommentaryEnabled(enabled: boolean) {
    this.commentaryEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public isCommentaryEnabled(): boolean {
    return this.commentaryEnabled;
  }

  public startCrowdAmbience() {
    const ctx = this.ensureContext();
    if (!ctx || this.crowdStarted) return;
    this.crowdStarted = true;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.048;
    this.crowdGain = gain;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    // Periodic stadium ultras drum & chant cadence
    if (this.chantTimer === null) {
      this.chantTimer = window.setInterval(() => {
        if (!this.muted && this.crowdStarted) {
          this.playUltrasChantBeat();
        }
      }, 4200);
    }
  }

  public stopAmbience() {
    if (this.chantTimer !== null) {
      clearInterval(this.chantTimer);
      this.chantTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  private playUltrasChantBeat() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 3-beat stadium bass drum ("Boom - Boom - Boom!")
    const offsets = [0, 0.28, 0.56];
    offsets.forEach((off, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 2 ? 96 : 82, now + off);
      osc.frequency.exponentialRampToValueAtTime(34, now + off + 0.16);
      g.gain.setValueAtTime(0.055, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.18);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + off);
      osc.stop(now + off + 0.19);
    });

    // Subtle crowd harmonic chant swell
    const chord = [220, 277.18, 329.63];
    chord.forEach((freq) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 460;
      g.gain.setValueAtTime(0.0005, now + 0.65);
      g.gain.linearRampToValueAtTime(0.012, now + 1.05);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 1.9);
      osc.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      osc.start(now + 0.65);
      osc.stop(now + 1.95);
    });
  }

  public speakCommentary(
    text: string,
    excitement: 'calm' | 'high' | 'goal' = 'calm',
    force = false,
  ) {
    if (this.muted || !this.commentaryEnabled) return;
    const nowMs = performance.now();
    if (!force && nowMs - this.lastCommentaryAt < 2600) return;
    this.lastCommentaryAt = nowMs;

    // Subtle broadcast announcer chime for tactile feedback even if TTS voices aren't installed
    const ctx = this.ensureContext();
    if (ctx && excitement !== 'calm') {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(excitement === 'goal' ? 880 : 620, t);
      osc.frequency.exponentialRampToValueAtTime(excitement === 'goal' ? 1174 : 740, t + 0.12);
      g.gain.setValueAtTime(0.035, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const ua = (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (ua && !ua.hasBeenActive) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'ar-SA';
        const voices = window.speechSynthesis.getVoices?.() ?? [];
        const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
        if (arVoice) utter.voice = arVoice;
        utter.rate = excitement === 'goal' ? 1.18 : excitement === 'high' ? 1.1 : 1.02;
        utter.pitch = excitement === 'goal' ? 1.24 : excitement === 'high' ? 1.12 : 1.0;
        utter.volume = 0.9;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS platform restrictions
      }
    }
  }

  public playKick(power01 = 0.6) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const pitchMod = 0.92 + Math.random() * 0.16;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime((135 + power01 * 55) * pitchMod, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);

    gain.gain.setValueAtTime(0.18 + power01 * 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playWhistle(kind: 'kickoff' | 'foul' | 'fulltime' = 'kickoff') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const playBlast = (start: number, dur: number, freq = 2650) => {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      lfo.type = 'sine';
      lfo.frequency.value = 42;
      lfoGain.gain.value = 95;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.setValueAtTime(0.14, start + dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + dur + 0.01);
      lfo.stop(start + dur + 0.01);
    };

    if (kind === 'kickoff') {
      playBlast(now, 0.34, 2720);
    } else if (kind === 'foul') {
      playBlast(now, 0.18, 2840);
      playBlast(now + 0.22, 0.26, 2680);
    } else {
      playBlast(now, 0.22, 2700);
      playBlast(now + 0.28, 0.22, 2700);
      playBlast(now + 0.56, 0.55, 2800);
    }
  }

  public playGoalRoar() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const dur = 2.3;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.72;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.linearRampToValueAtTime(1250, now + 0.65);
    filter.Q.value = 0.55;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.02, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.01, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur);

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = now + idx * 0.06;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.85);
    });
  }

  public playTackle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.18;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.value = 0.16;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public playPostClang() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.3);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }
}

export const stadiumAudio = new StadiumAudioEngine();
