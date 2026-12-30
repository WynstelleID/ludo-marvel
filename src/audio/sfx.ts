import type { FactionId } from '../config/factions';

type AudioContextLike = AudioContext;
const noiseBuffers = new WeakMap<AudioContextLike, AudioBuffer>();

function getNoiseBuffer(ctx: AudioContextLike): AudioBuffer {
  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;
  const length = Math.floor(ctx.sampleRate * 2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1337;
  for (let i = 0; i < length; i += 1) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  noiseBuffers.set(ctx, buffer);
  return buffer;
}

interface ToneOptions {
  type: OscillatorType;
  freq: number;
  endFreq?: number;
  start?: number;
  duration: number;
  gain: number;
  attack?: number;
  filterType?: BiquadFilterType;
  filterFreq?: number;
  filterEndFreq?: number;
  filterQ?: number;
  detune?: number;
}

function tone(ctx: AudioContextLike, out: AudioNode, options: ToneOptions): void {
  if (ctx.state === 'closed') return;
  const now = ctx.currentTime;
  const start = now + (options.start ?? 0);
  const attack = options.attack ?? 0.008;
  const duration = Math.max(options.duration, 0.03);
  const osc = ctx.createOscillator();
  osc.type = options.type;
  osc.frequency.setValueAtTime(Math.max(options.freq, 20), start);
  if (options.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(options.endFreq, 20),
      start + duration * 0.92,
    );
  }
  if (options.detune) osc.detune.setValueAtTime(options.detune, start);

  const gain = ctx.createGain();
  const peak = Math.max(options.gain, 0.0002);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(attack, duration * 0.5));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  let filter: BiquadFilterNode | null = null;
  if (options.filterType && options.filterFreq) {
    filter = ctx.createBiquadFilter();
    filter.type = options.filterType;
    filter.Q.setValueAtTime(options.filterQ ?? 0.8, start);
    filter.frequency.setValueAtTime(options.filterFreq, start);
    if (options.filterEndFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(options.filterEndFreq, 30),
        start + duration,
      );
    }
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }
  gain.connect(out);

  osc.start(start);
  osc.stop(start + duration + 0.04);
  osc.onended = () => {
    osc.disconnect();
    filter?.disconnect();
    gain.disconnect();
  };
}

interface NoiseOptions {
  start?: number;
  duration: number;
  gain: number;
  attack?: number;
  filterType?: BiquadFilterType;
  filterFreq?: number;
  filterEndFreq?: number;
  filterQ?: number;
}

function noise(ctx: AudioContextLike, out: AudioNode, options: NoiseOptions): void {
  if (ctx.state === 'closed') return;
  const now = ctx.currentTime;
  const start = now + (options.start ?? 0);
  const attack = options.attack ?? 0.006;
  const duration = Math.max(options.duration, 0.03);
  const source = ctx.createBufferSource();
  const buffer = getNoiseBuffer(ctx);
  source.buffer = buffer;
  source.loop = true;

  let filter: BiquadFilterNode | null = null;
  const gain = ctx.createGain();
  const peak = Math.max(options.gain, 0.0002);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(attack, duration * 0.5));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  if (options.filterType && options.filterFreq) {
    filter = ctx.createBiquadFilter();
    filter.type = options.filterType;
    filter.Q.setValueAtTime(options.filterQ ?? 0.8, start);
    filter.frequency.setValueAtTime(options.filterFreq, start);
    if (options.filterEndFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(options.filterEndFreq, 30),
        start + duration,
      );
    }
    source.connect(filter);
    filter.connect(gain);
  } else {
    source.connect(gain);
  }
  gain.connect(out);

  source.start(start, 0.1 + Math.floor(Math.random() * 30) / 100);
  source.stop(start + duration + 0.04);
  source.onended = () => {
    source.disconnect();
    filter?.disconnect();
    gain.disconnect();
  };
}

function pluck(
  ctx: AudioContextLike,
  out: AudioNode,
  freq: number,
  start: number,
  duration = 0.25,
  gain = 0.11,
  type: OscillatorType = 'triangle',
): void {
  tone(ctx, out, { type, freq, start, duration, gain, attack: 0.004 });
}

function shimmer(ctx: AudioContextLike, out: AudioNode, start: number, amount = 0.05) {
  noise(ctx, out, {
    filterType: 'highpass',
    filterFreq: 2600,
    filterEndFreq: 5200,
    start,
    duration: 0.65,
    gain: amount,
    attack: 0.08,
  });
}

function factionChord(factionId: FactionId): number[] {
  switch (factionId) {
    case 'doom':
      return [146.83, 174.61, 220, 293.66, 349.23];
    case 'scarlet':
      return [220, 261.63, 311.13, 415.3, 523.25];
    case 'thor':
      return [164.81, 246.94, 329.63, 493.88, 659.25];
    case 'sentry':
      return [261.63, 329.63, 392, 523.25, 659.25, 783.99];
    case 'strange':
      return [196, 233.08, 293.66, 392, 466.16];
    case 'blackpanther':
      return [207.65, 246.94, 311.13, 415.3, 493.88];
    case 'ghostrider':
      return [123.47, 146.83, 185, 246.94, 329.63];
    case 'storm':
      return [293.66, 369.99, 440, 587.33, 739.99];
  }
}

function factionCaptureSignature(
  ctx: AudioContextLike,
  out: AudioNode,
  factionId: FactionId,
): void {
  switch (factionId) {
    case 'doom':
      tone(ctx, out, {
        type: 'sawtooth',
        freq: 110,
        endFreq: 48,
        duration: 0.95,
        gain: 0.16,
        filterType: 'lowpass',
        filterFreq: 380,
        filterEndFreq: 130,
      });
      tone(ctx, out, {
        type: 'triangle',
        freq: 155.56,
        endFreq: 77.78,
        duration: 0.9,
        gain: 0.1,
      });
      noise(ctx, out, {
        filterType: 'bandpass',
        filterFreq: 720,
        filterEndFreq: 180,
        filterQ: 2.2,
        duration: 0.7,
        gain: 0.14,
        attack: 0.03,
      });
      tone(ctx, out, {
        type: 'sine',
        freq: 880,
        endFreq: 330,
        duration: 0.45,
        start: 0.06,
        gain: 0.045,
      });
      break;
    case 'scarlet':
      tone(ctx, out, {
        type: 'sawtooth',
        freq: 333,
        endFreq: 104,
        duration: 0.8,
        gain: 0.1,
        detune: -14,
        filterType: 'bandpass',
        filterFreq: 1400,
        filterEndFreq: 520,
        filterQ: 1.6,
      });
      tone(ctx, out, {
        type: 'sawtooth',
        freq: 352,
        endFreq: 116,
        duration: 0.82,
        gain: 0.09,
        detune: 18,
        filterType: 'bandpass',
        filterFreq: 1700,
        filterEndFreq: 640,
        filterQ: 1.4,
      });
      noise(ctx, out, {
        filterType: 'bandpass',
        filterFreq: 1050,
        filterEndFreq: 260,
        filterQ: 3.5,
        duration: 0.85,
        gain: 0.13,
        attack: 0.04,
      });
      tone(ctx, out, {
        type: 'sine',
        freq: 1046,
        endFreq: 196,
        duration: 0.55,
        start: 0.05,
        gain: 0.06,
      });
      shimmer(ctx, out, 0.1, 0.045);
      break;
    case 'thor':
      noise(ctx, out, {
        filterType: 'lowpass',
        filterFreq: 520,
        filterEndFreq: 70,
        duration: 1.15,
        gain: 0.34,
        attack: 0.012,
      });
      noise(ctx, out, {
        filterType: 'highpass',
        filterFreq: 3200,
        duration: 0.16,
        gain: 0.16,
        attack: 0.002,
      });
      noise(ctx, out, {
        filterType: 'highpass',
        filterFreq: 2500,
        duration: 0.22,
        start: 0.13,
        gain: 0.12,
        attack: 0.002,
      });
      tone(ctx, out, {
        type: 'sawtooth',
        freq: 118,
        endFreq: 55,
        duration: 0.7,
        gain: 0.14,
        filterType: 'lowpass',
        filterFreq: 760,
        filterEndFreq: 210,
      });
      tone(ctx, out, {
        type: 'triangle',
        freq: 659.25,
        endFreq: 440,
        duration: 0.5,
        gain: 0.055,
      });
      noise(ctx, out, {
        filterType: 'bandpass',
        filterFreq: 3500,
        filterQ: 5,
        duration: 0.35,
        gain: 0.08,
      });
      break;
    case 'sentry': {
      const chord = factionChord('sentry');
      chord.forEach((freq, index) => {
        tone(ctx, out, {
          type: 'sine',
          freq,
          duration: 1.1 - index * 0.06,
          gain: 0.075,
          attack: 0.018,
        });
        tone(ctx, out, {
          type: 'triangle',
          freq: freq * 2,
          duration: 0.8,
          gain: 0.025,
          attack: 0.02,
          start: 0.02,
        });
      });
      tone(ctx, out, {
        type: 'sine',
        freq: 65.41,
        endFreq: 49,
        duration: 0.75,
        gain: 0.28,
      });
      shimmer(ctx, out, 0, 0.075);
      break;
    }
    case 'strange':
      tone(ctx, out, {
        type: 'sine',
        freq: 196,
        endFreq: 392,
        duration: 0.9,
        gain: 0.075,
        filterType: 'bandpass',
        filterFreq: 1200,
        filterEndFreq: 2400,
        filterQ: 3,
      });
      shimmer(ctx, out, 0.12, 0.06);
      break;
    case 'blackpanther':
      noise(ctx, out, {
        filterType: 'bandpass',
        filterFreq: 1800,
        filterEndFreq: 400,
        filterQ: 2.6,
        duration: 0.42,
        gain: 0.16,
        attack: 0.004,
      });
      tone(ctx, out, {
        type: 'triangle',
        freq: 311.13,
        endFreq: 155.56,
        duration: 0.55,
        gain: 0.075,
      });
      break;
    case 'ghostrider':
      tone(ctx, out, {
        type: 'sawtooth',
        freq: 123.47,
        endFreq: 61.74,
        duration: 0.95,
        gain: 0.12,
        filterType: 'lowpass',
        filterFreq: 620,
        filterEndFreq: 160,
      });
      noise(ctx, out, {
        filterType: 'bandpass',
        filterFreq: 520,
        filterEndFreq: 180,
        filterQ: 1.8,
        duration: 0.8,
        gain: 0.13,
        attack: 0.04,
      });
      break;
    case 'storm':
      noise(ctx, out, {
        filterType: 'bandpass',
        filterFreq: 900,
        filterEndFreq: 3400,
        filterQ: 1.4,
        duration: 0.9,
        gain: 0.12,
        attack: 0.09,
      });
      noise(ctx, out, {
        filterType: 'highpass',
        filterFreq: 3600,
        duration: 0.14,
        gain: 0.14,
        attack: 0.002,
      });
      break;
  }
}

function victimReturnSwoosh(ctx: AudioContextLike, out: AudioNode, start: number): void {
  noise(ctx, out, {
    start,
    duration: 0.48,
    gain: 0.075,
    attack: 0.15,
    filterType: 'bandpass',
    filterFreq: 320,
    filterEndFreq: 1500,
    filterQ: 2.2,
  });
  tone(ctx, out, {
    type: 'sine',
    freq: 520,
    endFreq: 130,
    start,
    duration: 0.42,
    gain: 0.05,
    attack: 0.1,
  });
}

export function playDiceRoll(
  ctx: AudioContextLike,
  out: AudioNode,
  durationMs: number,
): void {
  const rolls = 7;
  for (let i = 0; i < rolls; i += 1) {
    const t = (i / rolls) * (durationMs / 1000) * 0.72;
    noise(ctx, out, {
      start: t,
      duration: 0.07,
      gain: 0.13 - i * 0.011,
      attack: 0.002,
      filterType: 'bandpass',
      filterFreq: 850 + i * 180,
      filterQ: 2.5,
    });
    pluck(ctx, out, 410 + i * 26, t, 0.06, 0.045, 'square');
  }
  const settle = (durationMs / 1000) * 0.84;
  noise(ctx, out, {
    start: settle,
    duration: 0.18,
    gain: 0.17,
    attack: 0.003,
    filterType: 'lowpass',
    filterFreq: 360,
  });
  pluck(ctx, out, 196, settle, 0.16, 0.085, 'triangle');
}

export function playTokenMove(
  ctx: AudioContextLike,
  out: AudioNode,
  steps: number,
  exitsBase: boolean,
): void {
  if (exitsBase) {
    tone(ctx, out, {
      type: 'sine',
      freq: 360,
      endFreq: 640,
      duration: 0.24,
      gain: 0.1,
      attack: 0.01,
    });
    pluck(ctx, out, 820, 0.16, 0.2, 0.055, 'triangle');
    return;
  }
  const count = Math.min(Math.max(steps, 1), 6);
  for (let i = 0; i < count; i += 1) {
    const t = i * 0.1;
    pluck(ctx, out, 310 + i * 22, t, 0.095, 0.085, 'triangle');
    noise(ctx, out, {
      start: t,
      duration: 0.045,
      gain: 0.045,
      attack: 0.002,
      filterType: 'bandpass',
      filterFreq: 1900,
      filterQ: 3,
    });
  }
}

export function playCapture(
  ctx: AudioContextLike,
  out: AudioNode,
  factionId: FactionId,
): void {
  noise(ctx, out, {
    duration: 0.42,
    gain: 0.24,
    attack: 0.004,
    filterType: 'lowpass',
    filterFreq: 220,
    filterEndFreq: 65,
  });
  tone(ctx, out, {
    type: 'sine',
    freq: 96,
    endFreq: 42,
    duration: 0.55,
    gain: 0.32,
    attack: 0.005,
  });
  factionCaptureSignature(ctx, out, factionId);
  victimReturnSwoosh(ctx, out, 0.65);
}

export function playFinish(
  ctx: AudioContextLike,
  out: AudioNode,
  factionId: FactionId,
): void {
  const chord = factionChord(factionId);
  chord.forEach((freq, index) => {
    const start = index * 0.085;
    pluck(ctx, out, freq, start, 0.55, 0.11, index % 2 === 0 ? 'triangle' : 'sine');
    pluck(ctx, out, freq * 2, start + 0.02, 0.35, 0.035, 'sine');
  });
  const chordStart = 0.52;
  chord.forEach((freq, index) => {
    tone(ctx, out, {
      type: index === 0 ? 'sine' : 'triangle',
      freq,
      start: chordStart,
      duration: 0.9,
      gain: 0.075,
      attack: 0.02,
    });
  });
  tone(ctx, out, {
    type: 'sine',
    freq: 65.41,
    start: chordStart,
    duration: 0.8,
    gain: 0.16,
    attack: 0.03,
  });
  shimmer(ctx, out, chordStart, 0.065);

  if (factionId === 'thor') {
    noise(ctx, out, {
      filterType: 'highpass',
      filterFreq: 3000,
      duration: 0.14,
      gain: 0.11,
      attack: 0.002,
    });
  } else if (factionId === 'scarlet') {
    tone(ctx, out, {
      type: 'sawtooth',
      freq: 440,
      endFreq: 880,
      duration: 0.6,
      gain: 0.035,
      filterType: 'bandpass',
      filterFreq: 1600,
      filterQ: 2.5,
    });
  } else if (factionId === 'doom') {
    tone(ctx, out, {
      type: 'sawtooth',
      freq: 73.42,
      duration: 1.15,
      gain: 0.075,
      filterType: 'lowpass',
      filterFreq: 340,
    });
  } else {
    tone(ctx, out, {
      type: 'sine',
      freq: 1568,
      duration: 0.9,
      gain: 0.035,
      attack: 0.05,
    });
  }
}

export function playSkillSound(
  ctx: AudioContextLike,
  out: AudioNode,
  factionId: FactionId,
): void {
  noise(ctx, out, {
    duration: 0.55,
    gain: 0.075,
    attack: 0.2,
    filterType: 'bandpass',
    filterFreq: 240,
    filterEndFreq: 2600,
    filterQ: 2.4,
  });
  switch (factionId) {
    case 'doom':
      [73.42, 87.31, 110, 146.83].forEach((freq, index) => {
        tone(ctx, out, {
          type: 'sawtooth',
          freq,
          endFreq: freq * 0.94,
          start: 0.18 + index * 0.03,
          duration: 0.95,
          gain: 0.075,
          filterType: 'lowpass',
          filterFreq: 520,
        });
      });
      tone(ctx, out, {
        type: 'sine',
        freq: 932,
        endFreq: 466,
        start: 0.35,
        duration: 0.65,
        gain: 0.055,
      });
      noise(ctx, out, {
        start: 0.2,
        duration: 0.8,
        gain: 0.06,
        attack: 0.2,
        filterType: 'bandpass',
        filterFreq: 700,
        filterEndFreq: 300,
        filterQ: 3,
      });
      break;
    case 'scarlet':
      tone(ctx, out, {
        type: 'sawtooth',
        freq: 174,
        endFreq: 880,
        duration: 0.75,
        gain: 0.06,
        detune: -16,
        filterType: 'bandpass',
        filterFreq: 1100,
        filterEndFreq: 2200,
        filterQ: 2.2,
      });
      tone(ctx, out, {
        type: 'sawtooth',
        freq: 185,
        endFreq: 932,
        duration: 0.78,
        gain: 0.05,
        detune: 20,
        filterType: 'bandpass',
        filterFreq: 1300,
        filterEndFreq: 2600,
        filterQ: 2,
      });
      shimmer(ctx, out, 0.25, 0.07);
      tone(ctx, out, {
        type: 'sine',
        freq: 1244,
        endFreq: 186,
        start: 0.55,
        duration: 0.45,
        gain: 0.06,
      });
      break;
    case 'thor':
      noise(ctx, out, {
        start: 0.16,
        duration: 0.1,
        gain: 0.2,
        attack: 0.002,
        filterType: 'highpass',
        filterFreq: 3400,
      });
      noise(ctx, out, {
        start: 0.32,
        duration: 0.65,
        gain: 0.28,
        attack: 0.01,
        filterType: 'lowpass',
        filterFreq: 600,
        filterEndFreq: 75,
      });
      tone(ctx, out, {
        type: 'sawtooth',
        freq: 82,
        endFreq: 440,
        duration: 0.5,
        gain: 0.1,
        filterType: 'lowpass',
        filterFreq: 900,
      });
      tone(ctx, out, {
        type: 'triangle',
        freq: 329.63,
        endFreq: 659.25,
        start: 0.3,
        duration: 0.7,
        gain: 0.075,
      });
      break;
    case 'sentry':
      [261.63, 329.63, 392, 523.25, 659.25, 783.99].forEach((freq, index) => {
        tone(ctx, out, {
          type: 'sine',
          freq: freq * 0.8,
          endFreq: freq,
          start: 0.1 + index * 0.045,
          duration: 0.95,
          gain: 0.065,
          attack: 0.05,
        });
      });
      shimmer(ctx, out, 0.18, 0.085);
      tone(ctx, out, {
        type: 'sine',
        freq: 65.41,
        start: 0.12,
        duration: 0.9,
        gain: 0.2,
      });
      break;
    case 'strange':
      [196, 233.08, 293.66, 392].forEach((freq, index) => {
        tone(ctx, out, {
          type: 'sine',
          freq: freq * 0.85,
          endFreq: freq * 1.5,
          start: 0.1 + index * 0.06,
          duration: 0.95,
          gain: 0.06,
          attack: 0.06,
          filterType: 'bandpass',
          filterFreq: 1500,
          filterEndFreq: 3200,
          filterQ: 2.4,
        });
      });
      shimmer(ctx, out, 0.2, 0.07);
      break;
    case 'blackpanther':
      noise(ctx, out, {
        start: 0.12,
        duration: 0.18,
        gain: 0.16,
        attack: 0.004,
        filterType: 'bandpass',
        filterFreq: 2400,
        filterEndFreq: 700,
        filterQ: 3.2,
      });
      [207.65, 311.13, 415.3].forEach((freq, index) => {
        tone(ctx, out, {
          type: 'triangle',
          freq,
          endFreq: freq * 1.25,
          start: 0.18 + index * 0.05,
          duration: 0.85,
          gain: 0.07,
        });
      });
      break;
    case 'ghostrider':
      noise(ctx, out, {
        start: 0.1,
        duration: 0.9,
        gain: 0.16,
        attack: 0.12,
        filterType: 'bandpass',
        filterFreq: 420,
        filterEndFreq: 1600,
        filterQ: 1.8,
      });
      [123.47, 185, 246.94].forEach((freq, index) => {
        tone(ctx, out, {
          type: 'sawtooth',
          freq,
          endFreq: freq * 1.5,
          start: 0.16 + index * 0.06,
          duration: 0.95,
          gain: 0.07,
          filterType: 'lowpass',
          filterFreq: 900,
          filterEndFreq: 1800,
        });
      });
      break;
    case 'storm':
      noise(ctx, out, {
        start: 0.08,
        duration: 0.95,
        gain: 0.14,
        attack: 0.16,
        filterType: 'bandpass',
        filterFreq: 800,
        filterEndFreq: 4200,
        filterQ: 1.3,
      });
      noise(ctx, out, {
        start: 0.34,
        duration: 0.12,
        gain: 0.17,
        attack: 0.002,
        filterType: 'highpass',
        filterFreq: 3600,
      });
      [293.66, 440, 587.33].forEach((freq, index) => {
        tone(ctx, out, {
          type: 'triangle',
          freq,
          endFreq: freq * 1.5,
          start: 0.2 + index * 0.05,
          duration: 0.85,
          gain: 0.065,
        });
      });
      break;
  }
}

export function playSkillReady(
  ctx: AudioContextLike,
  out: AudioNode,
  factionId: FactionId,
): void {
  const root = factionChord(factionId)[0] ?? 220;
  const type: OscillatorType = factionId === 'scarlet' ? 'sawtooth' : 'triangle';
  pluck(ctx, out, root * 2, 0, 0.35, 0.075, type);
  pluck(ctx, out, root * 3, 0.13, 0.5, 0.065, type);
  shimmer(ctx, out, 0.12, 0.035);
}

export function playVictory(
  ctx: AudioContextLike,
  out: AudioNode,
  factionId: FactionId,
): void {
  const chord = factionChord(factionId);
  const progression = [chord.slice(0, 4), chord.slice(1, 5), chord, chord.slice(0, 5)];
  progression.forEach((notes, chordIndex) => {
    const start = chordIndex * 0.42;
    notes.forEach((freq, noteIndex) => {
      tone(ctx, out, {
        type: noteIndex === 0 ? 'sine' : 'triangle',
        freq: freq * (chordIndex === 3 ? 1.5 : 1),
        start: start + noteIndex * 0.035,
        duration: chordIndex === 3 ? 1.2 : 0.7,
        gain: 0.06 + (chordIndex === 3 ? 0.018 : 0),
        attack: 0.025,
      });
    });
    tone(ctx, out, {
      type: 'sine',
      freq: 65.41,
      start,
      duration: 0.65,
      gain: 0.13,
      attack: 0.03,
    });
  });
  shimmer(ctx, out, 0.9, 0.075);
  noise(ctx, out, {
    start: 1.15,
    duration: 0.9,
    gain: 0.04,
    attack: 0.3,
    filterType: 'bandpass',
    filterFreq: 600,
    filterEndFreq: 2200,
    filterQ: 1.5,
  });
  if (factionId === 'thor') {
    noise(ctx, out, {
      start: 0.9,
      duration: 0.85,
      gain: 0.2,
      attack: 0.018,
      filterType: 'lowpass',
      filterFreq: 500,
      filterEndFreq: 70,
    });
  }
}

export function playDefeat(ctx: AudioContextLike, out: AudioNode): void {
  [220, 196, 174.61, 146.83].forEach((freq, index) => {
    tone(ctx, out, {
      type: 'triangle',
      freq,
      start: index * 0.16,
      duration: 0.9,
      gain: 0.055,
      filterType: 'lowpass',
      filterFreq: 500,
    });
  });
  tone(ctx, out, {
    type: 'sine',
    freq: 55,
    duration: 1.1,
    gain: 0.1,
    attack: 0.05,
  });
}

export function playExtraTurn(ctx: AudioContextLike, out: AudioNode): void {
  pluck(ctx, out, 659.25, 0, 0.14, 0.075);
  pluck(ctx, out, 880, 0.09, 0.22, 0.07);
}

export function playNoMoves(ctx: AudioContextLike, out: AudioNode): void {
  pluck(ctx, out, 329.63, 0, 0.22, 0.065);
  pluck(ctx, out, 246.94, 0.14, 0.32, 0.055);
}

export function playInvalid(ctx: AudioContextLike, out: AudioNode): void {
  tone(ctx, out, {
    type: 'triangle',
    freq: 155,
    endFreq: 125,
    duration: 0.16,
    gain: 0.075,
    attack: 0.004,
  });
}

export function playUiClick(ctx: AudioContextLike, out: AudioNode): void {
  pluck(ctx, out, 523.25, 0, 0.06, 0.035, 'sine');
}

export function playDiceReveal(
  ctx: AudioContextLike,
  out: AudioNode,
  factionId: FactionId,
): void {
  const root = factionChord(factionId)[0] ?? 220;
  pluck(ctx, out, root * 2.5, 0, 0.18, 0.04, 'sine');
}
