import { NOISE_SAMPLE_RATE } from './noise.ts';
import type { Stage } from './schedule.ts';

export const CHIME_SAMPLE_RATE = NOISE_SAMPLE_RATE;
export const CHIME_DURATION_SECONDS = 3.6;
export const CHIME_WEB_GAIN = 0.65;
export const CHIME_NATIVE_VOLUME = 0.85;

type ChimeNote = {
  frequency: number;
  startSec: number;
  decaySec: number;
  weight: number;
};

/**
 * Warm sunrise arpeggio (C5 -> E5 -> G5 -> C6) modeled after a soft celesta / music box.
 * Soft attack and gentle harmonic rolloff avoid startling a waking toddler.
 */
const SUNRISE_NOTES: readonly ChimeNote[] = [
  { frequency: 523.25, startSec: 0.04, decaySec: 0.95, weight: 0.85 },
  { frequency: 659.25, startSec: 0.46, decaySec: 1.0, weight: 0.9 },
  { frequency: 783.99, startSec: 0.88, decaySec: 1.08, weight: 0.95 },
  { frequency: 1046.5, startSec: 1.32, decaySec: 1.38, weight: 0.88 },
];

type ChimeSampleOptions = {
  sampleRate?: number;
};

/**
 * Synthesizes a deterministic, click-free gentle morning chime as mono float samples in [-1, 1].
 */
export function createMorningChimeSamples(options: ChimeSampleOptions = {}): Float32Array<ArrayBuffer> {
  const sampleRate = options.sampleRate ?? CHIME_SAMPLE_RATE;
  const frames = Math.max(1, Math.round(CHIME_DURATION_SECONDS * sampleRate));
  const samples = new Float32Array(frames);
  const attackSec = 0.032;
  const tailFadeFrames = Math.min(frames, Math.round(0.28 * sampleRate));

  let peak = 0;
  for (let i = 0; i < frames; i += 1) {
    const t = i / sampleRate;
    let value = 0;
    for (const note of SUNRISE_NOTES) {
      const dt = t - note.startSec;
      if (dt < 0) continue;
      // Smooth raised-cosine onset prevents any audible click at note start.
      const attack = dt < attackSec ? 0.5 - 0.5 * Math.cos((Math.PI * dt) / attackSec) : 1;
      const fundamental = Math.sin(2 * Math.PI * note.frequency * dt) * Math.exp(-dt / note.decaySec);
      const second = 0.18 * Math.sin(2 * Math.PI * note.frequency * 2 * dt) * Math.exp(-dt / (note.decaySec * 0.45));
      const third = 0.05 * Math.sin(2 * Math.PI * note.frequency * 3 * dt) * Math.exp(-dt / (note.decaySec * 0.22));
      value += note.weight * attack * (fundamental + second + third);
    }
    samples[i] = value;
    const abs = Math.abs(value);
    if (abs > peak) peak = abs;
  }

  // Normalize to a calm peak (~0.42) so it sounds soothing even at moderate speaker levels.
  const targetPeak = 0.42;
  const scale = peak > 0 ? targetPeak / peak : 1;
  for (let i = 0; i < frames; i += 1) {
    let sample = samples[i] * scale;
    const remaining = frames - 1 - i;
    if (remaining < tailFadeFrames) {
      const ratio = remaining / tailFadeFrames;
      sample *= 0.5 - 0.5 * Math.cos(Math.PI * ratio);
    }
    samples[i] = sample;
  }

  // Remove any tiny residual DC bias while preserving zero endpoints.
  let sum = 0;
  for (let i = 0; i < frames; i += 1) sum += samples[i];
  const mean = sum / frames;
  for (let i = 0; i < frames; i += 1) {
    const edgeWindow = i === 0 || i === frames - 1 ? 0 : 1;
    samples[i] = Math.max(-1, Math.min(1, (samples[i] - mean) * edgeWindow));
  }
  return samples;
}

export type MorningChimeSnapshot = {
  stage: Stage;
  scheduleStage: Stage;
  transitionKey: string;
  isOverride: boolean;
};

/**
 * Decides whether a gentle morning chime should play on the current clock tick.
 * Triggers strictly once per scheduled sunrise when an active session transitions
 * into the live green sun ('rise') from sleep or quiet time — never on previews,
 * manual overrides, app startup during daytime, or afternoon naps.
 */
export function shouldTriggerMorningChime(params: {
  enabled: boolean;
  sessionActive: boolean;
  previous: MorningChimeSnapshot | null;
  current: MorningChimeSnapshot;
  lastChimedKey: string | null;
}): boolean {
  const { enabled, sessionActive, previous, current, lastChimedKey } = params;
  if (!enabled || !sessionActive || !previous) return false;
  if (current.isOverride) return false;
  if (current.stage !== 'rise' || current.scheduleStage !== 'rise') return false;
  if (previous.stage === 'rise') return false;
  if (lastChimedKey === current.transitionKey) return false;
  return true;
}
