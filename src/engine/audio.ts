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

  // Continuous Real-Time Jet Turbine, Afterburner Rumble & Dive Wind Rush nodes
  private flightAudioReady = false;
  private jetRumbleGain: GainNode | null = null;
  private jetRumbleFilter: BiquadFilterNode | null = null;
  private turbineOsc: OscillatorNode | null = null;
  private turbineOsc2: OscillatorNode | null = null;
  private turbineGain: GainNode | null = null;
  private turbineFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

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
    if (!this.flightAudioReady && this.ctx && this.sfxGain && this.noiseBuffer) {
      this.initFlightAudio();
    }
    if (!this.samplesLoading && this.ctx) {
      this.samplesLoading = true;
      this.preloadSamples();
    }
  }

  private initFlightAudio(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.flightAudioReady) return;
    this.flightAudioReady = true;

    // 1. Jet Afterburner Low-Mid Roar (looping filtered noise)
    const jetNoise = this.ctx.createBufferSource();
    jetNoise.buffer = this.noiseBuffer;
    jetNoise.loop = true;
    this.jetRumbleFilter = this.ctx.createBiquadFilter();
    this.jetRumbleFilter.type = 'bandpass';
    this.jetRumbleFilter.frequency.value = 180;
    this.jetRumbleFilter.Q.value = 0.75;
    this.jetRumbleGain = this.ctx.createGain();
    this.jetRumbleGain.gain.value = 0.0001;
    jetNoise.connect(this.jetRumbleFilter);
    this.jetRumbleFilter.connect(this.jetRumbleGain);
    this.jetRumbleGain.connect(this.sfxGain);
    jetNoise.start();

    // 2. Metallic Fighter-Jet Turbine Whine (dual detuned oscillators through resonant metal filter)
    this.turbineOsc = this.ctx.createOscillator();
    this.turbineOsc.type = 'sawtooth';
    this.turbineOsc.frequency.value = 190;
    this.turbineOsc2 = this.ctx.createOscillator();
    this.turbineOsc2.type = 'triangle';
    this.turbineOsc2.frequency.value = 384;
    this.turbineFilter = this.ctx.createBiquadFilter();
    this.turbineFilter.type = 'bandpass';
    this.turbineFilter.frequency.value = 520;
    this.turbineFilter.Q.value = 4.2;
    this.turbineGain = this.ctx.createGain();
    this.turbineGain.gain.value = 0.0001;
    this.turbineOsc.connect(this.turbineFilter);
    this.turbineOsc2.connect(this.turbineFilter);
    this.turbineFilter.connect(this.turbineGain);
    this.turbineGain.connect(this.sfxGain);
    this.turbineOsc.start();
    this.turbineOsc2.start();

    // 3. High-Speed Dive & Flight Wind Rush
    const windNoise = this.ctx.createBufferSource();
    windNoise.buffer = this.noiseBuffer;
    windNoise.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 600;
    this.windFilter.Q.value = 1.4;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0001;
    windNoise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    windNoise.start();
  }

  /**
   * Modulates continuous jet turbine whine, afterburner roar, and aerodynamic wind rush every frame.
   */
  public updateFlightAudio(params: {
    active: boolean;
    thrustLevel: number; // 0 = off, 0.45 = eco, 1.0 = afterburner/boost, 1.35 = quickboost/pullup
    diveSpeed: number;   // 0..1 downward airspeed ratio
    pullupActive: boolean;
  }): void {
    if (!this.ctx || !this.flightAudioReady || !this.jetRumbleGain || !this.jetRumbleFilter || !this.turbineGain || !this.turbineOsc || !this.turbineOsc2 || !this.turbineFilter || !this.windGain || !this.windFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const tau = 0.06;

    if (!params.active) {
      this.jetRumbleGain.gain.setTargetAtTime(0.0001, now, tau);
      this.turbineGain.gain.setTargetAtTime(0.0001, now, tau);
      this.windGain.gain.setTargetAtTime(0.0001, now, tau);
      return;
    }

    const thr = Math.max(0, Math.min(1.4, params.thrustLevel));
    const dive = Math.max(0, Math.min(1, params.diveSpeed));

    // Jet Rumble: deep low-end thrust roar
    const targetRumbleVol = thr > 0.05 ? Math.min(0.32, 0.05 + thr * 0.2) : 0.0001;
    const targetRumbleFreq = 135 + thr * 240 + (params.pullupActive ? 90 : 0);
    this.jetRumbleGain.gain.setTargetAtTime(targetRumbleVol, now, tau);
    this.jetRumbleFilter.frequency.setTargetAtTime(targetRumbleFreq, now, tau);

    // Metallic Jet Turbine Whine: rises in pitch with thrust & G-load
    const targetTurbVol = thr > 0.05 ? Math.min(0.095, 0.018 + thr * 0.055) : 0.0001;
    const basePitch = 165 + thr * 210 + (params.pullupActive ? 85 : 0);
    this.turbineGain.gain.setTargetAtTime(targetTurbVol, now, tau);
    this.turbineOsc.frequency.setTargetAtTime(basePitch, now, 0.08);
    this.turbineOsc2.frequency.setTargetAtTime(basePitch * 2.03, now, 0.08);
    this.turbineFilter.frequency.setTargetAtTime(420 + thr * 720, now, 0.08);

    // Aerodynamic Wind Rush: howls louder the faster you dive or fly
    const windLevel = Math.max(dive * 0.95, thr * 0.35);
    const targetWindVol = windLevel > 0.08 ? Math.min(0.24, windLevel * 0.22) : 0.0001;
    const targetWindFreq = 320 + dive * 980 + thr * 260;
    this.windGain.gain.setTargetAtTime(targetWindVol, now, tau);
    this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.07);
  }

  /**
   * Metallic steel resonance helper (gives heavy armor/hydraulic ring to impacts & thrust shifts).
   */
  private playMetallicClank(baseFreq = 260, volume = 0.16, duration = 0.22, delay = 0): void {
    this.playTone(baseFreq, baseFreq * 0.72, duration, 'triangle', volume, 'sfx', delay);
    this.playTone(baseFreq * 2.41, baseFreq * 1.95, duration * 0.7, 'square', volume * 0.42, 'sfx', delay);
    this.playTone(baseFreq * 3.87, baseFreq * 3.1, duration * 0.45, 'sine', volume * 0.3, 'sfx', delay);
  }

  public playThrusterIgnite(afterburner = false): void {
    this.unlock();
    if (afterburner) {
      this.playSample('piston', 0.42, 0.85);
      this.playSample('hiss', 0.48, 0.95);
      this.playSample('surge', 0.32, 1.15, 0.03);
      this.playMetallicClank(210, 0.15, 0.18);
      this.playNoise(0.24, 340, 0.24, 0.65);
    } else {
      this.playSample('servo', 0.32, 1.12);
      this.playSample('hiss', 0.26, 1.25);
      this.playMetallicClank(340, 0.08, 0.12);
    }
  }

  public playDivePullup(intensity = 0.7): void {
    this.unlock();
    const pwr = Math.max(0.4, Math.min(1, intensity));
    // Heavy metallic hydraulic wing-flap lock + retro-thruster airframe roar
    this.playSample('servo', 0.48 * pwr, 0.82);
    this.playSample('piston', 0.52 * pwr, 0.76, 0.04);
    this.playSample('hiss', 0.56 * pwr, 0.88, 0.02);
    this.playMetallicClank(175, 0.2 * pwr, 0.28, 0.02);
    this.playNoise(0.36, 420, 0.28 * pwr, 0.6);
    this.playTone(150, 380, 0.28, 'sawtooth', 0.11 * pwr, 'sfx', 0.04);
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
    // Multi-layered heavy metallic touchdown: steel impact + sub-bass shock + hydraulic leg compression hiss!
    this.playSample(heavy ? 'stamp' : 'drop', heavy ? 0.72 : 0.56, heavy ? 0.78 : 0.92);
    this.playSample('drop', heavy ? 0.55 : 0.36, heavy ? 0.72 : 0.88, 0.02);
    this.playSample('piston', heavy ? 0.5 : 0.34, heavy ? 0.82 : 0.96, 0.04);
    this.playSample('hiss', heavy ? 0.4 : 0.26, 0.95, 0.09);
    // Low steel hull resonance + metallic clang overtones
    this.playTone(heavy ? 96 : 128, 28, heavy ? 0.32 : 0.2, 'triangle', heavy ? 0.34 : 0.22);
    this.playMetallicClank(heavy ? 185 : 240, heavy ? 0.22 : 0.14, heavy ? 0.3 : 0.18);
    this.playNoise(heavy ? 0.22 : 0.12, heavy ? 280 : 380, heavy ? 0.26 : 0.15, 0.65);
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
    if (mode === 'off' || mode === 'hangar') {
      this.updateFlightAudio({ active: false, thrustLevel: 0, diveSpeed: 0, pullupActive: false });
    }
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
