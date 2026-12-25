export class RaceAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private nitroGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.65;
      master.connect(ctx.destination);
      this.masterGain = master;

      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      const eGain = ctx.createGain();
      eGain.gain.value = 0;
      const eFilter = ctx.createBiquadFilter();
      eFilter.type = 'lowpass';
      eFilter.frequency.value = 420;
      const o1 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.value = 70;
      const o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.value = 140;
      o1.connect(eFilter);
      o2.connect(eFilter);
      eFilter.connect(eGain);
      eGain.connect(master);
      o1.start();
      o2.start();
      this.osc1 = o1;
      this.osc2 = o2;
      this.engineGain = eGain;
      this.engineFilter = eFilter;

      const nSrc = ctx.createBufferSource();
      nSrc.buffer = buf;
      nSrc.loop = true;
      const nFilt = ctx.createBiquadFilter();
      nFilt.type = 'bandpass';
      nFilt.frequency.value = 650;
      const nGain = ctx.createGain();
      nGain.gain.value = 0;
      nSrc.connect(nFilt);
      nFilt.connect(nGain);
      nGain.connect(master);
      nSrc.start();
      this.nitroGain = nGain;

      const sSrc = ctx.createBufferSource();
      sSrc.buffer = buf;
      sSrc.loop = true;
      const sFilt = ctx.createBiquadFilter();
      sFilt.type = 'bandpass';
      sFilt.frequency.value = 1550;
      sFilt.Q.value = 5;
      const sGain = ctx.createGain();
      sGain.gain.value = 0;
      sSrc.connect(sFilt);
      sFilt.connect(sGain);
      sGain.connect(master);
      sSrc.start();
      this.screechGain = sGain;

      this.initialized = true;
    } catch {
      // ignore audio failures
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.65, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(active: boolean, speedRatio: number, gear: number, nitroStage: 0 | 1 | 2 | 3, drifting: boolean): void {
    if (!this.initialized || !this.ctx || !this.engineGain || !this.osc1 || !this.osc2 || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.nitroGain?.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.06);
      return;
    }
    const rpm = Math.min(1, (speedRatio * 6 - (gear - 1)) * 0.72 + 0.25);
    const freq = 58 + rpm * 135 + speedRatio * 44 + (nitroStage > 0 ? 32 : 0);
    this.osc1.frequency.setTargetAtTime(freq, now, 0.04);
    this.osc2.frequency.setTargetAtTime(freq * 1.98, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(360 + rpm * 850 + (nitroStage > 0 ? 450 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.075 + speedRatio * 0.06, now, 0.06);
    this.nitroGain?.gain.setTargetAtTime(nitroStage === 3 ? 0.22 : nitroStage === 2 ? 0.17 : nitroStage === 1 ? 0.12 : 0, now, 0.06);
    this.screechGain?.gain.setTargetAtTime(drifting && speedRatio > 0.2 ? 0.06 : 0, now, 0.05);
  }

  public playTone(freqStart: number, freqEnd: number, duration: number, type: OscillatorType = 'triangle', vol = 0.11): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCrash(intensity = 0.7): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(850 * intensity + 220, now);
    filt.frequency.exponentialRampToValueAtTime(110, now + 0.18);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.24, 0.14 * intensity + 0.05), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.22);
  }

  public dispose(): void {
    try {
      this.osc1?.stop();
      this.osc2?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.initialized = false;
  }
}
