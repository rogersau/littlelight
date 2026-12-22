import { writeFileSync } from 'node:fs';
import { CHIME_SAMPLE_RATE, createMorningChimeSamples } from '../src/domain/chime.ts';
import { createNoiseSamples, encodeWavePcm16, NOISE_SAMPLE_RATE } from '../src/domain/noise.ts';
import { NOISES } from '../src/domain/schedule.ts';

// Mono 16-bit PCM audio assets for native builds. Seeded deterministically so
// regenerating the bundled tracks produces byte-identical files.
const DURATION_SECONDS = 16;

for (const type of NOISES) {
  const samples = createNoiseSamples(type, DURATION_SECONDS, { sampleRate: NOISE_SAMPLE_RATE });
  const wav = encodeWavePcm16(samples, NOISE_SAMPLE_RATE);
  writeFileSync(new URL(`../assets/sounds/${type}.wav`, import.meta.url), wav);
}

const chimeSamples = createMorningChimeSamples({ sampleRate: CHIME_SAMPLE_RATE });
const chimeWav = encodeWavePcm16(chimeSamples, CHIME_SAMPLE_RATE);
writeFileSync(new URL('../assets/sounds/morning-chime.wav', import.meta.url), chimeWav);
