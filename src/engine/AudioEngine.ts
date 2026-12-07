/**
 * Procedural Web Audio synthesizer for turbine acoustics & tactile mechanical UI SFX.
 * Lazy-initializes AudioContext only after explicit user interaction.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rumbleGain: GainNode | null = null;
  private whineOsc: OscillatorNode | null = null;
  private whineGain: GainNode | null = null;
  private rushGain: GainNode | null = null;

  private rumbleOsc: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private enabled = false;

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Low mechanical rumble (55Hz sawtooth -> 140Hz lowpass)
    const rumbleOsc = ctx.createOscillator();
    rumbleOsc.type = 'sawtooth';
    rumbleOsc.frequency.value = 55;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 140;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.0;
    rumbleOsc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(master);
    rumbleOsc.start();
    this.rumbleOsc = rumbleOsc;
    this.rumbleGain = rumbleGain;

    // 2. Turbine whine (sine scaling 220 + rpm * 520 Hz)
    const whineOsc = ctx.createOscillator();
    whineOsc.type = 'sine';
    whineOsc.frequency.value = 320;
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0.0;
    whineOsc.connect(whineGain);
    whineGain.connect(master);
    whineOsc.start();
    this.whineOsc = whineOsc;
    this.whineGain = whineGain;

    // 3. Jet air rush (2s procedural white-noise buffer -> 900Hz bandpass)
    const bufferLen = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;
    const rushFilter = ctx.createBiquadFilter();
    rushFilter.type = 'bandpass';
    rushFilter.frequency.value = 900;
    rushFilter.Q.value = 0.85;
    const rushGain = ctx.createGain();
    rushGain.gain.value = 0.0;
    noiseSource.connect(rushFilter);
    rushFilter.connect(rushGain);
    rushGain.connect(master);
    noiseSource.start();
    this.noiseSource = noiseSource;
    this.rushGain = rushGain;

    return ctx;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.32, ctx.currentTime, 0.08);
      }
    } else if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  public update(rpm: number, isPlaying: boolean, isAirflowModel: boolean): void {
    if (!this.ctx || !this.enabled) return;

    const now = this.ctx.currentTime;
    const activeRpm = isPlaying ? rpm : 0;

    if (this.rumbleGain && this.rumbleOsc) {
      this.rumbleOsc.frequency.setTargetAtTime(42 + activeRpm * 24, now, 0.08);
      this.rumbleGain.gain.setTargetAtTime(activeRpm > 0 ? 0.18 + activeRpm * 0.12 : 0, now, 0.08);
    }

    if (this.whineGain && this.whineOsc) {
      this.whineOsc.frequency.setTargetAtTime(220 + activeRpm * 520, now, 0.08);
      this.whineGain.gain.setTargetAtTime(activeRpm > 0 ? 0.045 + activeRpm * 0.035 : 0, now, 0.08);
    }

    if (this.rushGain) {
      const rushTarget = activeRpm > 0 ? (isAirflowModel ? 0.14 : 0.05) * (0.4 + activeRpm * 0.6) : 0;
      this.rushGain.gain.setTargetAtTime(rushTarget, now, 0.08);
    }
  }

  /**
   * Short 60ms tactile mechanical blip for part selection.
   */
  public playSelectBlip(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.06);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /**
   * Short pneumatic actuator whoosh for explode/collapse actions.
   */
  public playPneumaticWhoosh(expanding: boolean): void {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    if (expanding) {
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.24);
    } else {
      filter.frequency.setValueAtTime(1500, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.24);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.28);
  }

  public dispose(): void {
    try {
      this.rumbleOsc?.stop();
      this.whineOsc?.stop();
      this.noiseSource?.stop();
    } catch {
      // Ignore already-stopped nodes
    }
    this.rumbleOsc = null;
    this.whineOsc = null;
    this.noiseSource = null;
    this.noiseBuffer = null;

    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
