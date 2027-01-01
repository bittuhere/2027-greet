/**
 * Fully synthesised firework audio (no audio files).
 * Nothing is created until the visitor switches sound on.
 */
export class Sound {
  enabled = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastBoom = 0;
  private lastLaunch = 0;

  enable(): boolean {
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 5;
      const master = ctx.createGain();
      master.gain.value = 0.75;
      master.connect(comp);
      comp.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.master = master;
      this.noise = buf;
    }
    void this.ctx.resume();
    this.enabled = true;
    return true;
  }

  disable() {
    this.enabled = false;
    void this.ctx?.suspend();
  }

  dispose() {
    this.enabled = false;
    void this.ctx?.close();
    this.ctx = null;
  }

  private out(pan: number): AudioNode | null {
    const ctx = this.ctx;
    if (!ctx || !this.master) return null;
    if (typeof ctx.createStereoPanner !== "function") return this.master;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan * 0.8));
    p.connect(this.master);
    return p;
  }

  /** Deep report of a shell bursting. */
  boom(pan: number, power: number) {
    const ctx = this.ctx;
    if (!this.enabled || !ctx || !this.noise) return;
    const t = ctx.currentTime + 0.07;
    if (t - this.lastBoom < 0.045) return;
    this.lastBoom = t;
    const out = this.out(pan);
    if (!out) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.45 + Math.random() * 0.5;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1200 + power * 1800, t);
    lp.frequency.exponentialRampToValueAtTime(80, t + 0.95);
    const g = ctx.createGain();
    const tail = 0.9 + power * 0.7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.85 * power, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
    src.connect(lp);
    lp.connect(g);
    g.connect(out);
    src.start(t, Math.random());
    src.stop(t + tail + 0.05);

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(105, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.36);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.7 * power, t + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
    osc.connect(og);
    og.connect(out);
    osc.start(t);
    osc.stop(t + 0.5);
  }

  /** Fizzing crackle after glitter shells. */
  crackle(pan: number) {
    const ctx = this.ctx;
    if (!this.enabled || !ctx || !this.noise) return;
    const out = this.out(pan);
    if (!out) return;
    const t = ctx.currentTime + 0.35;
    const dur = 0.85;
    const curve = new Float32Array(72);
    for (let i = 0; i < curve.length - 1; i++) curve[i] = Math.random() < 0.34 ? Math.random() * 0.2 : 0;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 3200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.setValueCurveAtTime(curve, t, dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  /** Soft whoosh of a rocket leaving the ground. */
  launch(pan: number) {
    const ctx = this.ctx;
    if (!this.enabled || !ctx || !this.noise) return;
    const t = ctx.currentTime;
    if (t - this.lastLaunch < 0.09) return;
    this.lastLaunch = t;
    const out = this.out(pan);
    if (!out) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(420, t);
    bp.frequency.exponentialRampToValueAtTime(1900, t + 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(t, Math.random());
    src.stop(t + 0.85);
  }
}
