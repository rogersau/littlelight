import { writeFileSync } from 'node:fs';
import { createNoiseSamples, encodeWavePcm16, NOISE_SAMPLE_RATE } from '../src/domain/noise.ts';
import { NOISES } from '../src/domain/schedule.ts';

// Mono 16-bit PCM loops for native builds. Seeded via src/domain/noise.ts so
// regenerating the bundled tracks produces byte-identical seamless files.
const DURATION_SECONDS = 16;

for (const type of NOISES) {
  const samples = createNoiseSamples(type, DURATION_SECONDS, { sampleRate: NOISE_SAMPLE_RATE });
  const wav = encodeWavePcm16(samples, NOISE_SAMPLE_RATE);
  writeFileSync(new URL(`../assets/sounds/${type}.wav`, import.meta.url), wav);
}
