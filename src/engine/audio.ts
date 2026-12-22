/**
 * Hybrid Robot Foley + 16-bit Retro Mecha Synth Audio Engine (Web Audio API).
 * Loads curated WAVs from Cozy Robots SFX by Spaceyyy (./sfx/) with seamless synth layering & fallback.
 */
const SFX_FILES = {
  boot: 'robot-boot-up-1.wav',
  shutdown: 'robot-shutdown-1.wav',
  beep1: 'beep-ack-1.wav',
  beep2: 'beep-ack-2.wav',
  chirp: 'data-chirp-1.wav',
  scan: 'scan-sweep-1.wav',
  ping: 'status-ping-1.wav',
  joint1: 'joint-click-1.wav',
  joint2: 'joint-click-2.wav',
  piston: 'piston-thump-1.wav',
  hiss: 'pneumatic-hiss-1.wav',
  servo: 'servo-whir-1.wav',
  ratchet: 'ratchet-click-1.wav',
  drop: 'crate-drop-metal-1.wav',
  rivet: 'rivet-gun-1.wav',
  stamp: 'stamp-press-1.wav',
  surge: 'power-surge-1.wav',
  spark: 'spark-arc-1.wav',
  zap: 'short-circuit-zap-1.wav',
  klaxon: 'klaxon-warning-1.wav',
} as const;

type SfxKey = keyof typeof SFX_FILES;

export class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sampleBuffers = new Map<SfxKey, AudioBuffer>();
  private samplesLoading = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmMode: 'off' | 'hangar' | 'combat' | 'boss' = 'off';

  public sfxVolume = 0.65;
  public bgmVolume = 0.35;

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

      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.samplesLoading && this.ctx) {
      this.samplesLoading = true;
      this.preloadSamples();
    }
  }

  private preloadSamples(): void {
    if (!this.ctx) return;
    const entries = Object.entries(SFX_FILES) as Array<[SfxKey, string]>;
    for (const [key, file] of entries) {
      fetch(`./sfx/${file}`)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
        .then((decoded) => {
          if (decoded) this.sampleBuffers.set(key, decoded);
        })
        .catch(() => {
          // Gracefully fall back to procedural synth
        });
    }
  }

  private playSample(key: SfxKey, volume = 0.55, rate = 1.0, delay = 0): boolean {
    if (!this.ctx || !this.sfxGain) return false;
    const buf = this.sampleBuffers.get(key);
    if (!buf) return false;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(Math.max(0.4, Math.min(2.4, rate)), now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    src.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    return true;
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
    if (this.playSample(confirm ? 'beep2' : 'beep1', 0.42, confirm ? 1.05 : 1.0)) return;
    if (confirm) {
      this.playTone(520, 780, 0.07, 'square', 0.14);
      this.playTone(780, 1040, 0.08, 'square', 0.12, 'sfx', 0.05);
    } else {
      this.playTone(620, 440, 0.045, 'square', 0.1);
    }
  }

  public playEquipPart(): void {
    this.unlock();
    if (!this.playSample('ratchet', 0.55, 1.05)) {
      this.playUiClick(true);
    }
  }

  public playCockpitBoot(): void {
    this.unlock();
    if (!this.playSample('boot', 0.55, 1.08)) {
      this.playRadioBlip();
    }
  }

  public playShutdown(): void {
    this.unlock();
    this.playSample('shutdown', 0.5, 1.0);
  }

  public playPickup(): void {
    this.unlock();
    if (!this.playSample('scan', 0.52, 1.1)) {
      this.playUiClick(true);
    }
  }

  public playFootstep(stepIndex: number): void {
    this.unlock();
    const key: SfxKey = stepIndex % 2 === 0 ? 'joint1' : 'joint2';
    this.playSample(key, 0.34, 0.92 + (stepIndex % 2) * 0.12);
    this.playSample('piston', 0.16, 1.15);
  }

  public playBossAlert(): void {
    this.unlock();
    this.playSample('klaxon', 0.45, 1.0);
  }

  public playShot(kind: 'rifle' | 'gatling' | 'plasma' | 'rail' | 'shotgun' | 'beam' = 'rifle'): void {
    this.unlock();
    if (kind === 'gatling') {
      this.playSample('rivet', 0.25, 1.45);
      this.playTone(460, 140, 0.05, 'sawtooth', 0.09);
    } else if (kind === 'plasma') {
      this.playSample('spark', 0.34, 1.2);
      this.playTone(920, 260, 0.12, 'triangle', 0.14);
    } else if (kind === 'rail') {
      this.playSample('surge', 0.44, 1.25);
      this.playTone(1300, 95, 0.22, 'sawtooth', 0.18);
    } else if (kind === 'shotgun') {
      this.playSample('stamp', 0.46, 1.2);
      this.playNoise(0.18, 720, 0.24, 0.6);
    } else if (kind === 'beam') {
      this.playSample('surge', 0.55, 0.92);
      this.playTone(880, 210, 0.32, 'sawtooth', 0.18);
    } else {
      this.playSample('rivet', 0.32, 1.18);
      this.playTone(580, 170, 0.075, 'square', 0.1);
    }
  }

  public playLandingThud(heavy = false): void {
    this.unlock();
    const played = this.playSample(heavy ? 'stamp' : 'drop', heavy ? 0.6 : 0.48, heavy ? 0.88 : 1.0);
    if (!played) {
      this.playTone(heavy ? 110 : 145, 36, heavy ? 0.22 : 0.14, 'triangle', heavy ? 0.3 : 0.2);
      this.playNoise(heavy ? 0.16 : 0.09, 360, heavy ? 0.22 : 0.13, 0.7);
    } else if (heavy) {
      this.playSample('hiss', 0.24, 1.1, 0.06);
    }
  }

  public playOverdriveBeam(): void {
    this.unlock();
    this.playSample('surge', 0.62, 0.85);
    this.playTone(960, 140, 0.42, 'sawtooth', 0.22, 'sfx', 0.08);
    this.playNoise(0.38, 950, 0.2, 0.8, 0.08);
  }

  public playLockBeep(lockIndex: number): void {
    this.unlock();
    const rate = 1.0 + Math.min(lockIndex, 12) * 0.065;
    if (this.playSample('ping', 0.34, rate)) return;
    const base = 740 + Math.min(lockIndex, 12) * 85;
    this.playTone(base, base * 1.12, 0.055, 'square', 0.13);
  }

  public playMissileLaunch(count: number): void {
    this.unlock();
    this.playSample('hiss', 0.42, 1.2);
    const burst = Math.min(count, 6);
    for (let i = 0; i < burst; i++) {
      this.playNoise(0.16, 900 + i * 160, 0.12, 1.4, i * 0.045);
      this.playTone(420 + i * 40, 150, 0.12, 'sawtooth', 0.09, 'sfx', i * 0.045);
    }
  }

  public playQuickBoost(): void {
    this.unlock();
    this.playSample('hiss', 0.5, 1.05);
    this.playNoise(0.2, 650, 0.18, 0.8);
    this.playTone(220, 640, 0.14, 'sawtooth', 0.1);
  }

  public playMeleeSlash(heavyBunker = false): void {
    this.unlock();
    if (heavyBunker) {
      this.playSample('stamp', 0.68, 0.82);
      this.playSample('piston', 0.5, 0.9);
    } else {
      this.playSample('servo', 0.5, 1.25);
      this.playSample('spark', 0.38, 1.15);
    }
    this.playTone(1100, 210, 0.16, 'sawtooth', 0.14);
  }

  public playHit(heavy = false): void {
    this.unlock();
    if (heavy) this.playSample('drop', 0.34, 1.2);
    this.playTone(heavy ? 180 : 320, 70, heavy ? 0.12 : 0.06, 'square', heavy ? 0.16 : 0.1);
  }

  public playExplosion(large = false): void {
    this.unlock();
    if (large) this.playSample('stamp', 0.52, 0.72);
    const dur = large ? 0.65 : 0.34;
    this.playNoise(dur, large ? 340 : 520, large ? 0.32 : 0.22, 0.7);
    this.playTone(large ? 130 : 180, 32, dur * 0.85, 'sawtooth', large ? 0.24 : 0.18);
  }

  public playRadioBlip(): void {
    this.unlock();
    if (this.playSample('chirp', 0.36, 1.08)) return;
    this.playTone(1180, 1180, 0.03, 'square', 0.07);
    this.playTone(880, 880, 0.03, 'square', 0.06, 'sfx', 0.04);
  }

  public playDamageAlert(): void {
    this.unlock();
    this.playSample('zap', 0.45, 1.0);
    this.playTone(300, 190, 0.1, 'sawtooth', 0.15);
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
      const bass = [82.4, 82.4, 98, 82.4, 110, 98, 73.4, 98];
      const lead = [329.6, 0, 392, 493.9, 440, 392, 329.6, 293.7, 329.6, 0, 493.9, 587.3, 493.9, 440, 392, 0];
      const b = bass[step % bass.length];
      this.playTone(b, b, 0.11, 'sawtooth', 0.11, 'bgm');
      const l = lead[step % lead.length];
      if (l > 0) this.playTone(l, l, 0.1, 'square', 0.06, 'bgm');
      if (step % 4 === 0) this.playTone(130, 45, 0.08, 'triangle', 0.16, 'bgm');
      return;
    }

    if (this.bgmMode === 'boss') {
      const bass = [92.5, 92.5, 98, 92.5, 110, 98, 92.5, 82.4];
      const lead = [370, 440, 554.4, 493.9, 440, 392, 370, 0, 554.4, 587.3, 659.3, 554.4, 493.9, 440, 392, 370];
      const b = bass[step % bass.length];
      this.playTone(b, b, 0.1, 'sawtooth', 0.13, 'bgm');
      const l = lead[step % lead.length];
      if (l > 0) this.playTone(l, l, 0.095, 'square', 0.075, 'bgm');
      if (step % 2 === 0) this.playTone(150, 40, 0.06, 'triangle', 0.14, 'bgm');
    }
  }
}

export const audio = new RetroAudioEngine();
