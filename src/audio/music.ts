const CHORDS: number[][] = [
  [73.42, 110, 146.83, 174.61, 220],
  [58.27, 87.31, 116.54, 146.83, 174.61],
  [49, 73.42, 98, 116.54, 146.83],
  [55, 82.41, 110, 123.47, 164.81],
];

const BELL_NOTES = [587.33, 698.46, 880, 783.99, 523.25, 1046.5];

export class ProceduralMusic {
  private timer: number | null = null;
  private running = false;
  private nextChordTime = 0;
  private chordIndex = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly output: GainNode,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.nextChordTime = this.ctx.currentTime + 0.15;
    this.timer = window.setInterval(() => this.tick(), 650);
    this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private tick(): void {
    if (!this.running || this.ctx.state === 'closed') return;
    const horizon = this.ctx.currentTime + 3;
    let guard = 0;
    while (this.nextChordTime < horizon && guard < 2) {
      this.scheduleChord(this.nextChordTime, this.chordIndex);
      this.nextChordTime += 6.8;
      this.chordIndex += 1;
      guard += 1;
    }
  }

  private scheduleChord(start: number, index: number): void {
    const ctx = this.ctx;
    const chord = CHORDS[index % CHORDS.length]!;
    const duration = 7.6;

    const bus = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, start);
    filter.frequency.linearRampToValueAtTime(900, start + 3.4);
    filter.frequency.linearRampToValueAtTime(420, start + duration);
    filter.Q.setValueAtTime(0.8, start);

    bus.gain.setValueAtTime(0.0001, start);
    bus.gain.linearRampToValueAtTime(0.5, start + 2.1);
    bus.gain.setValueAtTime(0.5, start + duration - 2.4);
    bus.gain.linearRampToValueAtTime(0.0001, start + duration + 0.4);

    bus.connect(filter);
    filter.connect(this.output);

    const oscillators: OscillatorNode[] = [];
    for (const freq of chord) {
      for (const [detune, level, type] of [
        [-5, 0.12, 'triangle'],
        [6, 0.1, 'sine'],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        osc.detune.setValueAtTime(detune, start);
        const noteGain = ctx.createGain();
        noteGain.gain.setValueAtTime(level, start);
        osc.connect(noteGain);
        noteGain.connect(bus);
        osc.start(start);
        osc.stop(start + duration + 0.5);
        oscillators.push(osc);
      }
    }

    // Sparse bell motif above the pad.
    const bellOffsets = [1.6, 4.4];
    bellOffsets.forEach((offset, bellIndex) => {
      const freq = BELL_NOTES[(index * 2 + bellIndex * 3) % BELL_NOTES.length]!;
      const bellStart = start + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, bellStart);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, bellStart);
      gain.gain.exponentialRampToValueAtTime(0.035, bellStart + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, bellStart + 2.2);
      osc.connect(gain);
      gain.connect(this.output);
      osc.start(bellStart);
      osc.stop(bellStart + 2.3);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    });

    const cleanupAt = (start - ctx.currentTime + duration + 0.7) * 1000;
    window.setTimeout(
      () => {
        for (const osc of oscillators) osc.disconnect();
        bus.disconnect();
        filter.disconnect();
      },
      Math.max(cleanupAt, 1000),
    );
  }
}
