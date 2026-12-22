import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CHIME_DURATION_SECONDS,
  CHIME_SAMPLE_RATE,
  createMorningChimeSamples,
  shouldTriggerMorningChime,
} from '../src/domain/chime.ts';
import { encodeWavePcm16 } from '../src/domain/noise.ts';
import { DEFAULT_SETTINGS, normalizeSettings, validateSettings } from '../src/domain/schedule.ts';

test('bundled morning-chime.wav is a valid gentle PCM track matching deterministic synthesis byte-for-byte', () => {
  const wav = readFileSync(new URL('../assets/sounds/morning-chime.wav', import.meta.url));
  const samples = createMorningChimeSamples({ sampleRate: CHIME_SAMPLE_RATE });
  const regenerated = encodeWavePcm16(samples, CHIME_SAMPLE_RATE);

  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt32LE(24), CHIME_SAMPLE_RATE);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
  assert.ok(Math.abs((wav.length - 44) / (2 * CHIME_SAMPLE_RATE) - CHIME_DURATION_SECONDS) < 0.01);
  assert.ok(wav.equals(regenerated), 'morning-chime.wav should match createMorningChimeSamples output');

  // Check gentle envelope: soft peak, near-zero DC offset, click-free endpoints.
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sum += samples[i];
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }
  assert.ok(peak > 0.2 && peak <= 0.5, `chime peak ${peak.toFixed(3)} should be audible yet gentle`);
  assert.ok(Math.abs(sum / samples.length) < 1e-3, 'chime should have near-zero DC offset');
  assert.equal(samples[0], 0);
  assert.equal(samples[samples.length - 1], 0);
});

test('morning chime triggers strictly once on live sunrise transitions and ignores previews, overrides, and repeats', () => {
  const quietSnap = { stage: 'quiet', scheduleStage: 'quiet', transitionKey: 'quiet:100', isOverride: false };
  const sleepSnap = { stage: 'sleep', scheduleStage: 'sleep', transitionKey: 'sleep:50', isOverride: false };
  const riseSnap = { stage: 'rise', scheduleStage: 'rise', transitionKey: 'rise:200', isOverride: false };
  const manualRise = { stage: 'rise', scheduleStage: 'sleep', transitionKey: 'sleep:50', isOverride: true };

  // Triggers when quiet -> rise during an active session with chime enabled.
  assert.equal(shouldTriggerMorningChime({
    enabled: true, sessionActive: true, previous: quietSnap, current: riseSnap, lastChimedKey: null,
  }), true);

  // Also triggers when yellow quiet time is disabled and sleep -> rise occurs.
  assert.equal(shouldTriggerMorningChime({
    enabled: true, sessionActive: true, previous: sleepSnap, current: riseSnap, lastChimedKey: null,
  }), true);

  // Does not fire again for the same morning transitionKey.
  assert.equal(shouldTriggerMorningChime({
    enabled: true, sessionActive: true, previous: quietSnap, current: riseSnap, lastChimedKey: 'rise:200',
  }), false);

  // Does not fire when already in rise (e.g. steady daytime tick or app startup).
  assert.equal(shouldTriggerMorningChime({
    enabled: true, sessionActive: true, previous: riseSnap, current: riseSnap, lastChimedKey: null,
  }), false);
  assert.equal(shouldTriggerMorningChime({
    enabled: true, sessionActive: true, previous: null, current: riseSnap, lastChimedKey: null,
  }), false);

  // Does not fire when opt-in toggle is off or no session is running.
  assert.equal(shouldTriggerMorningChime({
    enabled: false, sessionActive: true, previous: quietSnap, current: riseSnap, lastChimedKey: null,
  }), false);
  assert.equal(shouldTriggerMorningChime({
    enabled: true, sessionActive: false, previous: quietSnap, current: riseSnap, lastChimedKey: null,
  }), false);

  // Does not fire on a manual temporary green override.
  assert.equal(shouldTriggerMorningChime({
    enabled: true, sessionActive: true, previous: sleepSnap, current: manualRise, lastChimedKey: null,
  }), false);

  // Fires again the next morning when transitionKey advances.
  assert.equal(shouldTriggerMorningChime({
    enabled: true, sessionActive: true, previous: quietSnap,
    current: { ...riseSnap, transitionKey: 'rise:300' }, lastChimedKey: 'rise:200',
  }), true);
});

test('morningChimeEnabled is opt-in (false by default), validates strictly, and migrates legacy saves', () => {
  assert.equal(DEFAULT_SETTINGS.morningChimeEnabled, false);
  assert.equal(validateSettings({ ...structuredClone(DEFAULT_SETTINGS), morningChimeEnabled: true }).valid, true);
  assert.equal(validateSettings({ ...structuredClone(DEFAULT_SETTINGS), morningChimeEnabled: 1 }).valid, false);

  const legacy = structuredClone(DEFAULT_SETTINGS);
  delete legacy.morningChimeEnabled;
  assert.equal(validateSettings(legacy).valid, true);
  assert.equal(normalizeSettings(legacy).morningChimeEnabled, false);
});
