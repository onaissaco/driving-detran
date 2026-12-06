import type { SimState, Controls } from "../sim";
/** Original four-cylinder synthesis. No recorded third-party audio is used. */
export class DrivingAudio {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private engine!: GainNode;
  private engineFilter!: BiquadFilterNode;
  private oscillators: OscillatorNode[] = [];
  private tire!: GainNode;
  private rain!: GainNode;
  private wind!: GainNode;
  private horn!: GainNode;
  private traffic: {
    gain: GainNode;
    panner: PannerNode;
    osc: OscillatorNode;
    filter: BiquadFilterNode;
    lastDistance: number;
  }[] = [];
  private reverbSend!: GainNode;
  private previousEngine = false;
  private previousGear = 0;
  private previousBrake = false;
  private lastTick = 0;
  private mix = 0.55;
  enabled = false;
  cpu = 0;
  level = 0;
  private analyser: AnalyserNode | null = null;
  private waveform = new Float32Array(256);
  async unlock() {
    if (!this.context) this.init();
    await this.context!.resume();
    this.enabled = true;
  }
  private init() {
    const c = (this.context = new AudioContext());
    this.master = c.createGain();
    this.master.gain.value = 0;
    const compressor = c.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.2;
    this.master.connect(compressor);
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 256;
    compressor.connect(this.analyser);
    this.analyser.connect(c.destination);
    const reverb = c.createConvolver(),
      impulse = c.createBuffer(
        2,
        Math.floor(c.sampleRate * 0.55),
        c.sampleRate,
      );
    for (let channel = 0; channel < 2; channel++) {
      const samples = impulse.getChannelData(channel);
      for (let i = 0; i < samples.length; i++)
        samples[i] =
          (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.09)) * 0.12;
    }
    reverb.buffer = impulse;
    this.reverbSend = c.createGain();
    this.reverbSend.gain.value = 0.07;
    this.master.connect(this.reverbSend);
    this.reverbSend.connect(reverb);
    reverb.connect(compressor);
    this.engine = c.createGain();
    this.engine.gain.value = 0;
    this.engineFilter = c.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 900;
    this.engine.connect(this.engineFilter);
    this.engineFilter.connect(this.master);
    // Harmonic engine pulse train; filtered rather than an unbounded sawtooth.
    const real = new Float32Array(32),
      imag = new Float32Array(32);
    for (let i = 1; i < 32; i++)
      imag[i] = Math.exp(-i * 0.18) / Math.pow(i, 0.65);
    const wave = c.createPeriodicWave(real, imag);
    for (let i = 0; i < 3; i++) {
      const osc = c.createOscillator();
      osc.setPeriodicWave(wave);
      osc.detune.value = (i - 1) * 4;
      const gain = c.createGain();
      gain.gain.value = 0.06;
      osc.connect(gain);
      gain.connect(this.engine);
      osc.start();
      this.oscillators.push(osc);
    }
    const buffer = c.createBuffer(1, c.sampleRate * 3, c.sampleRate),
      data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      brown = (brown + Math.random() * 0.04 - 0.02) / 1.02;
      data[i] = brown * 3;
    }
    const noise = (frequency: number, kind: BiquadFilterType) => {
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = kind;
      filter.frequency.value = frequency;
      const gain = c.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start();
      return gain;
    };
    this.tire = noise(1400, "bandpass");
    this.wind = noise(500, "lowpass");
    this.rain = noise(3400, "highpass");
    this.horn = c.createGain();
    this.horn.gain.value = 0;
    this.horn.connect(this.master);
    for (const f of [349, 440]) {
      const osc = c.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = f;
      const g = c.createGain();
      g.gain.value = 0.12;
      osc.connect(g);
      g.connect(this.horn);
      osc.start();
      this.oscillators.push(osc);
    }
    for (let i = 0; i < 5; i++) {
      const osc = c.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = 72 + i * 4;
      const gain = c.createGain();
      gain.gain.value = 0.025;
      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1800;
      const p = c.createPanner();
      p.panningModel = "HRTF";
      p.distanceModel = "inverse";
      p.refDistance = 4;
      p.maxDistance = 110;
      p.rolloffFactor = 1.5;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(p);
      p.connect(this.master);
      osc.start();
      this.traffic.push({ osc, gain, panner: p, filter, lastDistance: 0 });
    }
  }
  volume(v: number) {
    this.mix = Math.max(0, Math.min(1, v));
  }
  mute() {
    this.enabled = false;
    if (this.context)
      this.master.gain.setTargetAtTime(0, this.context.currentTime, 0.04);
  }
  setPaused(paused: boolean) {
    if (this.context)
      this.master.gain.setTargetAtTime(
        paused || !this.enabled ? 0 : this.mix,
        this.context.currentTime,
        0.04,
      );
  }
  private click(frequency: number, volume: number, duration = 0.065) {
    const c = this.context;
    if (!c) return;
    const osc = c.createOscillator(),
      g = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(frequency, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, frequency * 0.25),
      c.currentTime + duration,
    );
    g.gain.setValueAtTime(volume, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    osc.stop(c.currentTime + duration);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }
  update(
    s: SimState,
    c: Controls,
    traffic: { x: number; z: number; speed: number }[],
    dt: number,
  ) {
    const started = performance.now(),
      ctx = this.context;
    if (!ctx || !this.enabled) return;
    const now = ctx.currentTime,
      interior = s.camera === "cockpit",
      live = !s.paused && !s.finished;
    this.master.gain.setTargetAtTime(live ? this.mix : 0, now, 0.1);
    this.engine.gain.setTargetAtTime(
      s.engine ? (interior ? 0.5 : 0.8) * (0.3 + c.throttle * 0.5) : 0,
      now,
      0.08,
    );
    const base = Math.max(18, (s.rpm / 60) * 2);
    this.oscillators
      .slice(0, 3)
      .forEach((o, i) =>
        o.frequency.setTargetAtTime(
          base * (i === 1 ? 0.5 : i === 2 ? 2 : 1),
          now,
          0.06,
        ),
      );
    this.engineFilter.frequency.setTargetAtTime(
      (interior ? 550 : 1100) + c.throttle * 800 + Math.abs(s.speed) * 15,
      now,
      0.08,
    );
    this.tire.gain.setTargetAtTime(
      Math.min(0.3, Math.abs(s.speed) / 100) *
        (s.weather === "rain" ? 1.6 : 1) +
        (s.slip || 0) * 0.07,
      now,
      0.1,
    );
    this.wind.gain.setTargetAtTime(
      Math.min(0.15, (s.speed * s.speed) / 6000) * (interior ? 0.25 : 1),
      now,
      0.2,
    );
    this.rain.gain.setTargetAtTime(
      s.weather === "rain" ? (interior ? 0.07 : 0.2) : 0,
      now,
      0.4,
    );
    this.reverbSend.gain.setTargetAtTime(interior ? 0.025 : 0.07, now, 0.2);
    this.horn.gain.setTargetAtTime(c.horn ? 1 : 0, now, 0.02);
    if (s.engine && !this.previousEngine) this.click(75, 0.3, 0.4);
    if (s.gear !== this.previousGear && s.engine) this.click(180, 0.08, 0.06);
    if (s.handbrake !== this.previousBrake) this.click(250, 0.07, 0.07);
    if (s.indicator && now - this.lastTick > 0.48) {
      this.click(850, 0.055, 0.035);
      this.lastTick = now;
    }
    this.previousEngine = s.engine;
    this.previousGear = s.gear;
    this.previousBrake = s.handbrake;
    const l = ctx.listener;
    l.positionX.value = s.x;
    l.positionY.value = 1.4;
    l.positionZ.value = s.z;
    l.forwardX.value = -Math.sin(s.heading);
    l.forwardY.value = 0;
    l.forwardZ.value = -Math.cos(s.heading);
    l.upY.value = 1;
    this.traffic.forEach((source, i) => {
      const t = traffic[i];
      if (!t) return;
      source.panner.positionX.value = t.x;
      source.panner.positionY.value = 1;
      source.panner.positionZ.value = t.z;
      const distance = Math.hypot(t.x - s.x, t.z - s.z);
      const radial = source.lastDistance
        ? (distance - source.lastDistance) / Math.max(0.01, dt)
        : 0;
      source.lastDistance = distance;
      source.osc.frequency.setTargetAtTime(
        (72 + i * 4) * Math.max(0.8, Math.min(1.2, 343 / (343 + radial))),
        now,
        0.1,
      );
      // Occlusion by the occupied central blocks, sampled along the source/listener segment.
      let blocked = false;
      for (let sample = 1; sample < 8; sample++) {
        const x = s.x + ((t.x - s.x) * sample) / 8,
          z = s.z + ((t.z - s.z) * sample) / 8;
        if (Math.abs(x) < 44 && Math.abs(z) < 44) {
          blocked = true;
          break;
        }
      }
      source.filter.frequency.setTargetAtTime(
        blocked ? 280 : interior ? 700 : 1800,
        now,
        0.2,
      );
      source.gain.gain.setTargetAtTime(
        (interior ? 0.008 : 0.025) * (blocked ? 0.3 : 1),
        now,
        0.2,
      );
    });
    if (this.analyser) {
      this.analyser.getFloatTimeDomainData(this.waveform);
      let power = 0;
      for (const v of this.waveform) power += v * v;
      this.level = Math.sqrt(power / this.waveform.length);
    }
    this.cpu = performance.now() - started;
  }
  dispose() {
    this.enabled = false;
    void this.context?.close();
    this.context = null;
    this.oscillators = [];
    this.traffic = [];
  }
}
