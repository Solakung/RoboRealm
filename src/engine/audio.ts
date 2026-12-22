/**
 * Procedural 16-bit Retro Mecha Chiptune & SFX Audio Engine (Web Audio API).
 * Zero external audio files needed — crisp retro synth sounds & combat BGM.
 */
export class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmMode: 'off' | 'hangar' | 'combat' | 'boss' = 'off';

  public sfxVolume = 0.65;
  public bgmVolume = 0.4;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.bgmGain.gain.value = this.bgmVolume;
      this.sfxGain.connect(this.ctx.destination);
      this.bgmGain.connect(this.ctx.destination);

      // Create reusable white-noise buffer for thrusters & explosions
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setVolumes(sfx: number, bgm: number): void {
    this.sfxVolume = sfx;
    this.bgmVolume = bgm;
    if (this.sfxGain) this.sfxGain.gain.value = sfx;
    if (this.bgmGain) this.bgmGain.gain.value = bgm;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    target: 'sfx' | 'bgm' = 'sfx',
    delay = 0
  ): void {
    if (!this.ctx || !this.sfxGain || !this.bgmGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(target === 'sfx' ? this.sfxGain : this.bgmGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, volume: number, q = 1, delay = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playUiClick(confirm = false): void {
    this.unlock();
    if (confirm) {
      this.playTone(520, 780, 0.07, 'square', 0.14);
      this.playTone(780, 1040, 0.08, 'square', 0.12, 'sfx', 0.05);
    } else {
      this.playTone(620, 440, 0.045, 'square', 0.1);
    }
  }

  public playShot(kind: 'rifle' | 'gatling' | 'plasma' | 'rail' | 'shotgun' | 'beam' = 'rifle'): void {
    this.unlock();
    if (kind === 'gatling') {
      this.playTone(460, 140, 0.055, 'sawtooth', 0.12);
      this.playNoise(0.04, 1900, 0.09);
    } else if (kind === 'plasma') {
      this.playTone(920, 260, 0.13, 'triangle', 0.18);
      this.playTone(680, 180, 0.11, 'square', 0.1);
    } else if (kind === 'rail') {
      this.playTone(1300, 95, 0.24, 'sawtooth', 0.22);
      this.playNoise(0.18, 1200, 0.2);
    } else if (kind === 'shotgun') {
      this.playNoise(0.2, 720, 0.3, 0.6);
      this.playTone(260, 62, 0.16, 'sawtooth', 0.24);
    } else if (kind === 'beam') {
      this.playTone(880, 210, 0.34, 'sawtooth', 0.24);
      this.playTone(440, 110, 0.36, 'square', 0.18);
      this.playNoise(0.26, 1600, 0.16);
    } else {
      this.playTone(580, 170, 0.085, 'square', 0.14);
      this.playNoise(0.06, 1500, 0.1);
    }
  }

  public playLandingThud(heavy = false): void {
    this.unlock();
    this.playTone(heavy ? 110 : 145, 36, heavy ? 0.22 : 0.14, 'triangle', heavy ? 0.3 : 0.2);
    this.playNoise(heavy ? 0.16 : 0.09, 360, heavy ? 0.22 : 0.13, 0.7);
  }

  public playOverdriveBeam(): void {
    this.unlock();
    this.playTone(320, 960, 0.14, 'sawtooth', 0.2);
    this.playTone(960, 140, 0.45, 'sawtooth', 0.28, 'sfx', 0.12);
    this.playNoise(0.42, 950, 0.26, 0.8, 0.1);
  }

  public playLockBeep(lockIndex: number): void {
    this.unlock();
    const base = 740 + Math.min(lockIndex, 12) * 85;
    this.playTone(base, base * 1.12, 0.055, 'square', 0.13);
  }

  public playMissileLaunch(count: number): void {
    this.unlock();
    const burst = Math.min(count, 6);
    for (let i = 0; i < burst; i++) {
      this.playNoise(0.18, 900 + i * 160, 0.14, 1.4, i * 0.045);
      this.playTone(420 + i * 40, 150, 0.14, 'sawtooth', 0.1, 'sfx', i * 0.045);
    }
  }

  public playQuickBoost(): void {
    this.unlock();
    this.playNoise(0.24, 650, 0.25, 0.8);
    this.playTone(220, 640, 0.16, 'sawtooth', 0.14);
  }

  public playMeleeSlash(): void {
    this.unlock();
    this.playTone(1100, 210, 0.19, 'sawtooth', 0.2);
    this.playTone(760, 140, 0.22, 'square', 0.15);
    this.playNoise(0.15, 2200, 0.14);
  }

  public playHit(heavy = false): void {
    this.unlock();
    this.playTone(heavy ? 180 : 320, 70, heavy ? 0.14 : 0.07, 'square', heavy ? 0.2 : 0.12);
    this.playNoise(heavy ? 0.12 : 0.05, 1100, heavy ? 0.18 : 0.1);
  }

  public playExplosion(large = false): void {
    this.unlock();
    const dur = large ? 0.65 : 0.34;
    this.playNoise(dur, large ? 340 : 520, large ? 0.35 : 0.24, 0.7);
    this.playTone(large ? 130 : 180, 32, dur * 0.85, 'sawtooth', large ? 0.28 : 0.2);
  }

  public playRadioBlip(): void {
    this.unlock();
    this.playTone(1180, 1180, 0.03, 'square', 0.07);
    this.playTone(880, 880, 0.03, 'square', 0.06, 'sfx', 0.04);
  }

  public playDamageAlert(): void {
    this.unlock();
    this.playTone(300, 190, 0.12, 'sawtooth', 0.22);
    this.playNoise(0.1, 800, 0.18);
  }

  public setBgmMode(mode: 'off' | 'hangar' | 'combat' | 'boss'): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.bgmStep = 0;
    if (mode === 'off') return;

    const tempoMs = mode === 'boss' ? 120 : mode === 'combat' ? 138 : 220;
    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.bgmVolume <= 0.01) return;
      this.tickBgm();
    }, tempoMs);
  }

  private tickBgm(): void {
    const step = this.bgmStep++;
    if (this.bgmMode === 'hangar') {
      // Cool atmospheric Armored Core-inspired garage synth arpeggio (D minor)
      const bass = [146.8, 146.8, 110, 130.8, 116.5, 116.5, 130.8, 146.8];
      const arp = [293.7, 349.2, 440, 523.2, 440, 349.2, 329.6, 293.7];
      if (step % 4 === 0) {
        const b = bass[Math.floor(step / 4) % bass.length];
        this.playTone(b, b, 0.36, 'triangle', 0.14, 'bgm');
      }
      if (step % 2 === 0) {
        const a = arp[Math.floor(step / 2) % arp.length];
        this.playTone(a, a, 0.16, 'square', 0.045, 'bgm');
      }
      return;
    }

    if (this.bgmMode === 'combat') {
      // Driving high-speed aerial mecha synth (E minor)
      const bass = [82.4, 82.4, 98, 82.4, 110, 98, 73.4, 98];
      const lead = [329.6, 0, 392, 493.9, 440, 392, 329.6, 293.7, 329.6, 0, 493.9, 587.3, 493.9, 440, 392, 0];
      const b = bass[step % bass.length];
      this.playTone(b, b, 0.11, 'sawtooth', 0.11, 'bgm');
      const l = lead[step % lead.length];
      if (l > 0) {
        this.playTone(l, l, 0.1, 'square', 0.06, 'bgm');
      }
      if (step % 4 === 0) {
        this.playTone(130, 45, 0.08, 'triangle', 0.16, 'bgm');
      }
      return;
    }

    if (this.bgmMode === 'boss') {
      // Intense urgent boss theme (F# minor / Phrygian drive)
      const bass = [92.5, 92.5, 98, 92.5, 110, 98, 92.5, 82.4];
      const lead = [370, 440, 554.4, 493.9, 440, 392, 370, 0, 554.4, 587.3, 659.3, 554.4, 493.9, 440, 392, 370];
      const b = bass[step % bass.length];
      this.playTone(b, b, 0.1, 'sawtooth', 0.13, 'bgm');
      const l = lead[step % lead.length];
      if (l > 0) {
        this.playTone(l, l, 0.095, 'square', 0.075, 'bgm');
      }
      if (step % 2 === 0) {
        this.playTone(150, 40, 0.06, 'triangle', 0.14, 'bgm');
      }
    }
  }
}

export const audio = new RetroAudioEngine();
