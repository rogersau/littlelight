import type { Noise } from './schedule.ts';

export const NOISE_LABELS: Record<Noise, string> = {
  white: 'White noise',
  pink: 'Pink noise',
  brown: 'Brown noise',
};

export const NOISE_SEEDS: Record<Noise, number> = {
  white: 23259,
  pink: 14453917,
  brown: 5549817,
};

export const NOISE_SAMPLE_RATE = 24_000;
export const DEFAULT_CROSSFADE_SECONDS = 0.5;

type NoiseSampleOptions = {
  sampleRate?: number;
  fadeSeconds?: number;
  seed?: number;
};

/**
 * Synthesizes a deterministic, seamless-looping mono noise buffer.
 * Uses an equal-power (cos/sin) crossfade across the loop wrap so RMS loudness
 * remains flat with zero dip or click at the boundary.
 */
export function createNoiseSamples(
  type: Noise,
  durationSeconds: number,
  options: NoiseSampleOptions = {},
): Float32Array<ArrayBuffer> {
  const sampleRate = options.sampleRate ?? NOISE_SAMPLE_RATE;
  const frames = Math.max(1, Math.round(durationSeconds * sampleRate));
  const requestedFade = Math.round((options.fadeSeconds ?? DEFAULT_CROSSFADE_SECONDS) * sampleRate);
  const fade = Math.max(1, Math.min(requestedFade, Math.floor(frames / 2)));
  const warmup = sampleRate;

  const samples = new Float32Array(frames + fade);
  let seed = (options.seed ?? NOISE_SEEDS[type]) | 0;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let brown = 0, brownLp = 0, brownHpIn = 0, brownHpOut = 0;
  const brownIntAlpha = (2 * Math.PI * 75) / sampleRate;
  const brownLpAlpha = (2 * Math.PI * 220) / (2 * Math.PI * 220 + sampleRate);
  const brownHpAlpha = sampleRate / (2 * Math.PI * 28 + sampleRate);

  for (let i = -warmup; i < samples.length; i += 1) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const white = (seed >>> 0) / 0x80000000 - 1;
    let sample: number;
    if (type === 'white') {
      sample = white * 0.38;
    } else if (type === 'brown') {
      brown = (brown + brownIntAlpha * white) / (1 + brownIntAlpha);
      brownLp += brownLpAlpha * (brown - brownLp);
      const hp = brownHpAlpha * (brownHpOut + brownLp - brownHpIn);
      brownHpIn = brownLp;
      brownHpOut = hp;
      sample = hp * 4.0;
    } else {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    if (i >= 0) samples[i] = sample;
  }

  // Start on the exact continuation of the last frame (angle = 0 -> cos = 1, sin = 0),
  // then equal-power crossfade into the beginning so uncorrelated noise stays at
  // constant RMS power with no -3 dB dip across the wrap.
  for (let i = 0; i < fade; i += 1) {
    const angle = (i / fade) * (Math.PI / 2);
    samples[i] = samples[frames + i] * Math.cos(angle) + samples[i] * Math.sin(angle);
  }

  const loop = new Float32Array(frames);
  let sum = 0;
  for (let i = 0; i < frames; i += 1) {
    sum += samples[i];
  }
  const mean = sum / frames;
  for (let i = 0; i < frames; i += 1) {
    loop[i] = Math.max(-1, Math.min(1, samples[i] - mean));
  }
  return loop;
}

function writeAscii(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/** Encodes mono float samples [-1, 1] into a standard 16-bit PCM RIFF WAVE file. */
export function encodeWavePcm16(samples: Float32Array, sampleRate = NOISE_SAMPLE_RATE): Uint8Array<ArrayBuffer> {
  const dataBytes = samples.length * 2;
  const bytes = new Uint8Array(44 + dataBytes);
  const view = new DataView(bytes.buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  writeAscii(view, 8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }
  return bytes;
}

/** Creates a valid mono 16-bit PCM RIFF WAVE containing digital silence. */
export function createSilentWavePcm16(durationSeconds = 15, sampleRate = 16_000): Uint8Array<ArrayBuffer> {
  const frames = Math.max(1, Math.round(durationSeconds * sampleRate));
  const dataBytes = frames * 2;
  const bytes = new Uint8Array(44 + dataBytes);
  const view = new DataView(bytes.buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  writeAscii(view, 8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);
  return bytes;
}
