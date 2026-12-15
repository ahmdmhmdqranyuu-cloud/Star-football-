export type WhistleKind =
  | 'kickoff'
  | 'foul'
  | 'offside'
  | 'penalty'
  | 'yellow_card'
  | 'red_card'
  | 'corner'
  | 'halftime'
  | 'fulltime';

export type CrowdReactionKind = 'near_miss' | 'save' | 'boo' | 'cheer';

interface ClubChantProfile {
  drumOffsets: number[];
  drumBaseHz: number;
  chordFreqs: number[];
  intervalMs: number;
  fanfareNotes: number[];
}

const CLUB_CHANT_PROFILES: Record<string, ClubChantProfile> = {
  liv: {
    drumOffsets: [0, 0.32, 0.64],
    drumBaseHz: 78,
    chordFreqs: [196, 246.94, 293.66],
    intervalMs: 4400,
    fanfareNotes: [392, 493.88, 587.33, 783.99],
  },
  rma: {
    drumOffsets: [0, 0.25, 0.5, 0.82],
    drumBaseHz: 86,
    chordFreqs: [220, 277.18, 329.63],
    intervalMs: 4100,
    fanfareNotes: [440, 554.37, 659.25, 880],
  },
  bar: {
    drumOffsets: [0, 0.22, 0.44, 0.72],
    drumBaseHz: 84,
    chordFreqs: [233.08, 293.66, 349.23],
    intervalMs: 3900,
    fanfareNotes: [466.16, 587.33, 698.46, 932.33],
  },
  mci: {
    drumOffsets: [0, 0.28, 0.56],
    drumBaseHz: 80,
    chordFreqs: [207.65, 261.63, 311.13],
    intervalMs: 4200,
    fanfareNotes: [415.3, 523.25, 622.25, 830.61],
  },
  bay: {
    drumOffsets: [0, 0.24, 0.48, 0.72],
    drumBaseHz: 76,
    chordFreqs: [185, 233.08, 277.18],
    intervalMs: 4000,
    fanfareNotes: [369.99, 466.16, 554.37, 739.99],
  },
  psg: {
    drumOffsets: [0, 0.18, 0.42, 0.66],
    drumBaseHz: 88,
    chordFreqs: [246.94, 311.13, 369.99],
    intervalMs: 3800,
    fanfareNotes: [493.88, 622.25, 739.99, 987.77],
  },
  hil: {
    drumOffsets: [0, 0.2, 0.4, 0.68, 0.88],
    drumBaseHz: 90,
    chordFreqs: [207.65, 261.63, 329.63],
    intervalMs: 3650,
    fanfareNotes: [523.25, 659.25, 783.99, 1046.5],
  },
  nsr: {
    drumOffsets: [0, 0.22, 0.52, 0.74],
    drumBaseHz: 85,
    chordFreqs: [220, 261.63, 329.63],
    intervalMs: 3750,
    fanfareNotes: [440, 523.25, 659.25, 880],
  },
  ahl: {
    drumOffsets: [0, 0.18, 0.36, 0.62, 0.8],
    drumBaseHz: 82,
    chordFreqs: [174.61, 220, 261.63],
    intervalMs: 3600,
    fanfareNotes: [349.23, 440, 523.25, 698.46],
  },
  zam: {
    drumOffsets: [0, 0.26, 0.48, 0.76],
    drumBaseHz: 80,
    chordFreqs: [196, 233.08, 293.66],
    intervalMs: 3850,
    fanfareNotes: [392, 466.16, 587.33, 783.99],
  },
};

function getClubChantProfile(clubId: string): ClubChantProfile {
  if (CLUB_CHANT_PROFILES[clubId]) return CLUB_CHANT_PROFILES[clubId];
  let hash = 0;
  for (let i = 0; i < clubId.length; i++) {
    hash = (hash * 31 + clubId.charCodeAt(i)) >>> 0;
  }
  const keys = Object.keys(CLUB_CHANT_PROFILES);
  return CLUB_CHANT_PROFILES[keys[hash % keys.length]];
}

class StadiumAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private commentaryEnabled = true;
  private crowdGain: GainNode | null = null;
  private crowdStarted = false;
  private chantTimer: number | null = null;
  private lastCommentaryAt = 0;
  private activeHomeClubId = 'liv';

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

  public startCrowdAmbience(homeClubId = 'liv') {
    const clubChanged = this.activeHomeClubId !== homeClubId;
    this.activeHomeClubId = homeClubId;

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.crowdStarted) {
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
    }

    if (clubChanged && this.chantTimer !== null) {
      clearInterval(this.chantTimer);
      this.chantTimer = null;
    }

    const profile = getClubChantProfile(this.activeHomeClubId);
    if (this.chantTimer === null) {
      this.chantTimer = window.setInterval(() => {
        if (!this.muted && this.crowdStarted) {
          this.playUltrasChantBeat();
        }
      }, profile.intervalMs);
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
    const profile = getClubChantProfile(this.activeHomeClubId);

    // Club-specific stadium bass drum & clap rhythm
    profile.drumOffsets.forEach((off, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const accent = idx === profile.drumOffsets.length - 1 ? 1.16 : 1.0;
      osc.frequency.setValueAtTime(profile.drumBaseHz * accent, now + off);
      osc.frequency.exponentialRampToValueAtTime(34, now + off + 0.16);
      g.gain.setValueAtTime(0.055, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.18);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + off);
      osc.stop(now + off + 0.19);
    });

    // Crowd harmonic chant swell in the club's horn key
    const swellStart = (profile.drumOffsets[profile.drumOffsets.length - 1] ?? 0.56) + 0.12;
    profile.chordFreqs.forEach((freq) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 460;
      g.gain.setValueAtTime(0.0005, now + swellStart);
      g.gain.linearRampToValueAtTime(0.013, now + swellStart + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0005, now + swellStart + 1.25);
      osc.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      osc.start(now + swellStart);
      osc.stop(now + swellStart + 1.3);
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

  public playWhistle(kind: WhistleKind = 'kickoff') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const playBlast = (start: number, dur: number, freq = 2680, endFreq = freq) => {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== freq) {
        osc.frequency.linearRampToValueAtTime(endFreq, start + dur);
      }

      lfo.type = 'sine';
      lfo.frequency.value = 44;
      lfoGain.gain.value = 96;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.145, start + 0.018);
      gain.gain.setValueAtTime(0.145, Math.max(start + 0.02, start + dur - 0.025));
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + dur + 0.015);
      lfo.stop(start + dur + 0.015);
    };

    switch (kind) {
      case 'kickoff':
        playBlast(now, 0.36, 2720);
        break;
      case 'foul':
        playBlast(now, 0.16, 2860);
        playBlast(now + 0.2, 0.3, 2680);
        break;
      case 'offside':
        playBlast(now, 0.2, 2760, 2940);
        break;
      case 'penalty':
        playBlast(now, 0.14, 2880);
        playBlast(now + 0.17, 0.14, 2880);
        playBlast(now + 0.35, 0.44, 2780, 2920);
        break;
      case 'yellow_card':
        playBlast(now, 0.16, 2820);
        playBlast(now + 0.22, 0.36, 2660);
        break;
      case 'red_card':
        playBlast(now, 0.12, 2940);
        playBlast(now + 0.15, 0.12, 2940);
        playBlast(now + 0.31, 0.48, 2980);
        break;
      case 'corner':
        playBlast(now, 0.2, 2640);
        break;
      case 'halftime':
        playBlast(now, 0.2, 2700);
        playBlast(now + 0.26, 0.44, 2760);
        break;
      case 'fulltime':
      default:
        playBlast(now, 0.2, 2700);
        playBlast(now + 0.26, 0.2, 2700);
        playBlast(now + 0.52, 0.6, 2820);
        break;
    }
  }

  public playGoalRoar(homeClubId = this.activeHomeClubId, isHomeGoal = true) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const profile = getClubChantProfile(homeClubId);

    const dur = isHomeGoal ? 2.4 : 1.3;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (isHomeGoal ? 0.76 : 0.42);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    if (isHomeGoal) {
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.linearRampToValueAtTime(1320, now + 0.65);
    } else {
      filter.frequency.setValueAtTime(560, now);
      filter.frequency.linearRampToValueAtTime(260, now + 0.9);
    }
    filter.Q.value = 0.55;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.02, now);
    gain.gain.linearRampToValueAtTime(isHomeGoal ? 0.36 : 0.14, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.008, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur);

    if (isHomeGoal) {
      profile.fanfareNotes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const t = now + idx * 0.065;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.095, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.9);
      });
    }
  }

  public playCrowdReaction(reaction: CrowdReactionKind) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = reaction === 'boo' ? 1.1 : 0.95;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = reaction === 'boo' ? 1.1 : 0.7;

    const gain = ctx.createGain();
    if (reaction === 'near_miss') {
      filter.frequency.setValueAtTime(480, now);
      filter.frequency.linearRampToValueAtTime(860, now + 0.22);
      filter.frequency.linearRampToValueAtTime(340, now + 0.85);
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.005, now + dur);
    } else if (reaction === 'save' || reaction === 'cheer') {
      filter.frequency.setValueAtTime(640, now);
      filter.frequency.linearRampToValueAtTime(1180, now + 0.35);
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.005, now + dur);
    } else {
      filter.frequency.setValueAtTime(380, now);
      filter.frequency.linearRampToValueAtTime(220, now + 0.9);
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.005, now + dur);
    }

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur);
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
