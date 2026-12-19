import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createNoiseSamples,
  createSilentWavePcm16,
  DEFAULT_CROSSFADE_SECONDS,
  encodeWavePcm16,
  NOISE_SAMPLE_RATE,
} from '../src/domain/noise.ts';
import { NOISES } from '../src/domain/schedule.ts';

function rms(samples, start, length) {
  let sumSq = 0;
  for (let i = start; i < start + length; i += 1) {
    const s = samples[i];
    sumSq += s * s;
  }
  return Math.sqrt(sumSq / length);
}

test('all three bundled noise loops are distinct, 16-second, non-silent mono PCM tracks', () => {
  const tracks = NOISES.map(type => readFileSync(new URL(`../assets/sounds/${type}.wav`, import.meta.url)));
  for (let idx = 0; idx < NOISES.length; idx += 1) {
    const type = NOISES[idx];
    const wav = tracks[idx];
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
    assert.equal(wav.readUInt16LE(20), 1);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt32LE(24), NOISE_SAMPLE_RATE);
    assert.equal(wav.readUInt16LE(34), 16);
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.equal((wav.length - 44) / (2 * wav.readUInt32LE(24)), 16);
    assert.ok(wav.subarray(44).some(byte => byte !== 0));

    // Bundled WAV matches deterministic domain synthesis byte-for-byte.
    const regenerated = encodeWavePcm16(createNoiseSamples(type, 16), NOISE_SAMPLE_RATE);
    assert.ok(wav.equals(regenerated), `${type}.wav should match createNoiseSamples output`);
  }
  assert.equal(new Set(tracks.map(wav => wav.subarray(44, 512).toString('hex'))).size, 3);
});

test('synthesized noise loops seamlessly without boundary step clicks or crossfade loudness dips', () => {
  const fadeFrames = Math.round(DEFAULT_CROSSFADE_SECONDS * NOISE_SAMPLE_RATE);
  for (const type of NOISES) {
    const samples = createNoiseSamples(type, 16);
    const total = samples.length;

    // Mean DC offset is removed and samples stay strictly within [-1, 1].
    let sum = 0;
    let maxAbs = 0;
    for (let i = 0; i < total; i += 1) {
      sum += samples[i];
      const abs = Math.abs(samples[i]);
      if (abs > maxAbs) maxAbs = abs;
    }
    assert.ok(Math.abs(sum / total) < 1e-4, `${type} noise should have near-zero DC offset`);
    assert.ok(maxAbs > 0.05 && maxAbs <= 1, `${type} noise should be audible and within [-1, 1]`);

    // Equal-power crossfade preserves RMS energy across the loop boundary (no -3 dB dip).
    const steadyRms = rms(samples, Math.floor(total / 2), fadeFrames);
    const fadeMidRms = rms(samples, Math.floor(fadeFrames * 0.25), Math.floor(fadeFrames * 0.5));
    const ratio = fadeMidRms / steadyRms;
    assert.ok(ratio > 0.72 && ratio < 1.35, `${type} crossfade RMS ratio ${ratio.toFixed(3)} should stay near steady-state`);

    // Sample transition from last frame back to frame 0 behaves like any adjacent interior pair.
    const wrapDelta = Math.abs(samples[0] - samples[total - 1]);
    let maxAdjacent = 0;
    for (let i = 1; i < total; i += 1) {
      const delta = Math.abs(samples[i] - samples[i - 1]);
      if (delta > maxAdjacent) maxAdjacent = delta;
    }
    assert.ok(wrapDelta <= maxAdjacent, `${type} loop wrap delta should not exceed interior step deltas`);
  }
});

test('brown noise has a much deeper low-frequency spectrum than pink and white noise', () => {
  // Measure high-frequency energy via first-difference RMS divided by total RMS:
  // deeper/darker noise changes more slowly sample-to-sample, so diffRatio is much smaller.
  function diffRatio(samples) {
    let sumSq = 0;
    let diffSq = 0;
    for (let i = 1; i < samples.length; i += 1) {
      const s = samples[i];
      const d = s - samples[i - 1];
      sumSq += s * s;
      diffSq += d * d;
    }
    return Math.sqrt(diffSq / sumSq);
  }

  const whiteRatio = diffRatio(createNoiseSamples('white', 4));
  const pinkRatio = diffRatio(createNoiseSamples('pink', 4));
  const brownRatio = diffRatio(createNoiseSamples('brown', 4));

  assert.ok(pinkRatio < whiteRatio * 0.5, `pink (${pinkRatio.toFixed(4)}) should be much deeper than white (${whiteRatio.toFixed(4)})`);
  assert.ok(brownRatio < pinkRatio * 0.25, `brown (${brownRatio.toFixed(4)}) should be dramatically deeper than pink (${pinkRatio.toFixed(4)})`);
});

test('silent background keep-alive WAV is a valid, completely silent mono PCM stream', () => {
  const wav = createSilentWavePcm16(15, 16_000);
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  assert.equal(Buffer.from(wav.subarray(0, 4)).toString('ascii'), 'RIFF');
  assert.equal(Buffer.from(wav.subarray(8, 16)).toString('ascii'), 'WAVEfmt ');
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 16_000);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 15 * 16_000 * 2);
  assert.equal(wav.byteLength, 44 + 15 * 16_000 * 2);
  assert.ok(wav.subarray(44).every(byte => byte === 0));
});

test('app config enables native background audio playback', () => {
  const config = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  const audioPlugin = config.expo.plugins.find(entry => Array.isArray(entry) && entry[0] === 'expo-audio');
  assert.ok(audioPlugin, 'expo-audio plugin must be configured');
  assert.equal(audioPlugin[1].enableBackgroundPlayback, true);
});
