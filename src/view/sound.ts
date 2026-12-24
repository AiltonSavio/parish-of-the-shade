/** Every sound is made here from oscillators and noise, so the game ships no audio files. */
export class Sound {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private wind!: GainNode;
  private windTone!: BiquadFilterNode;
  private noise!: AudioBuffer;
  muted = localStorage.getItem("muted") === "1";

  /** Browsers only allow sound after a click or key press. */
  start(): void {
    if (this.context) return;
    const c = (this.context = new AudioContext());
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = c.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    this.windTone = c.createBiquadFilter();
    this.windTone.type = "bandpass";
    this.windTone.Q.value = 1.2;
    this.wind = c.createGain();
    this.wind.gain.value = 0;
    source.connect(this.windTone).connect(this.wind).connect(this.master);
    source.start();
  }

  toggle(): void {
    this.muted = !this.muted;
    localStorage.setItem("muted", this.muted ? "1" : "0");
    if (this.context) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.context.currentTime, 0.05);
  }

  gale(strength: number, now: number): void {
    if (!this.context) return;
    const gust = 0.75 + 0.25 * Math.sin(now / 1700) * Math.sin(now / 730);
    this.wind.gain.setTargetAtTime(strength * 0.018 * gust, this.context.currentTime, 0.3);
    this.windTone.frequency.setTargetAtTime(260 + strength * 28 * gust, this.context.currentTime, 0.4);
  }

  private tone(
    frequency: number,
    at: number,
    length: number,
    volume: number,
    type: OscillatorType = "sine",
    to = frequency,
  ): void {
    const c = this.context;
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    const start = c.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(frequency, start);
    o.frequency.exponentialRampToValueAtTime(to, start + length);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + length);
    o.connect(g).connect(this.master);
    o.start(start);
    o.stop(start + length);
  }
  private hiss(at: number, length: number, volume: number, frequency: number): void {
    const c = this.context;
    if (!c) return;
    const s = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    const start = c.currentTime + at;
    s.buffer = this.noise;
    f.type = "lowpass";
    f.frequency.value = frequency;
    g.gain.setValueAtTime(volume, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + length);
    s.connect(f).connect(g).connect(this.master);
    s.start(start);
    s.stop(start + length);
  }

  click = (): void => this.tone(520, 0, 0.05, 0.08, "triangle", 380);
  build = (): void => {
    this.tone(150, 0, 0.18, 0.5, "sine", 60);
    this.hiss(0, 0.25, 0.25, 900);
    this.tone(210, 0.09, 0.12, 0.25, "triangle", 120);
  };
  bell = (): void =>
    [1, 2.01, 2.98, 4.2].forEach((n, i) => this.tone(262 * n, 0, 3.2 / (i + 1), 0.22 / (i + 1)));
  good = (): void => [392, 494, 587].forEach((f, i) => this.tone(f, i * 0.09, 0.5, 0.12, "triangle"));
  bad = (): void => [220, 208].forEach((f, i) => this.tone(f, i * 0.16, 0.6, 0.16, "triangle", f * 0.94));
  water = (): void => [700, 930, 820].forEach((f, i) => this.tone(f, i * 0.07, 0.12, 0.1, "sine", f * 1.6));
  won = (): void =>
    [262, 330, 392, 523, 659].forEach((f, i) => this.tone(f, i * 0.18, 2.2, 0.14, "triangle"));
  lost = (): void => [262, 233, 196, 147].forEach((f, i) => this.tone(f, i * 0.35, 1.6, 0.16, "triangle"));
}
