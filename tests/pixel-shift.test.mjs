import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPACT_MAX_SHIFT_X,
  COMPACT_MAX_SHIFT_Y,
  DEFAULT_MAX_SHIFT_X,
  DEFAULT_MAX_SHIFT_Y,
  DEFAULT_SHIFT_INTERVAL_MS,
  getPixelShiftBounds,
  getPixelShiftOffset,
  PIXEL_SHIFT_PERIOD_STEPS,
} from '../src/domain/pixel-shift.ts';
import { DEFAULT_SETTINGS, normalizeSettings, validateSettings } from '../src/domain/schedule.ts';

test('pixel shift stays strictly within bounds across a full cycle and visits all four quadrants', () => {
  let sumX = 0;
  let sumY = 0;
  const quadrants = new Set();
  const seen = new Set();
  let previous = null;

  for (let step = 0; step < PIXEL_SHIFT_PERIOD_STEPS; step += 1) {
    const offset = getPixelShiftOffset(step * DEFAULT_SHIFT_INTERVAL_MS);
    assert.ok(Math.abs(offset.x) <= DEFAULT_MAX_SHIFT_X, `x=${offset.x} exceeds maxX`);
    assert.ok(Math.abs(offset.y) <= DEFAULT_MAX_SHIFT_Y, `y=${offset.y} exceeds maxY`);
    assert.ok(!Object.is(offset.x, -0));
    assert.ok(!Object.is(offset.y, -0));
    sumX += offset.x;
    sumY += offset.y;
    seen.add(`${offset.x},${offset.y}`);
    if (offset.x > 0 && offset.y > 0) quadrants.add('Q1');
    if (offset.x < 0 && offset.y > 0) quadrants.add('Q2');
    if (offset.x < 0 && offset.y < 0) quadrants.add('Q3');
    if (offset.x > 0 && offset.y < 0) quadrants.add('Q4');

    if (previous) {
      // Gentle step-to-step movement: never jumps sharply across the screen.
      assert.ok(Math.abs(offset.x - previous.x) <= 3, `x jump too large: ${previous.x} -> ${offset.x}`);
      assert.ok(Math.abs(offset.y - previous.y) <= 4, `y jump too large: ${previous.y} -> ${offset.y}`);
    }
    previous = offset;
  }

  assert.equal(sumX, 0, 'horizontal drift should average to zero over a full cycle');
  assert.equal(sumY, 0, 'vertical drift should average to zero over a full cycle');
  assert.equal(quadrants.size, 4, 'drift orbit should visit all four quadrants');
  assert.ok(seen.size >= 16, 'drift orbit should cover distinct positions');
});

test('pixel shift respects disabled mode, compact bounds, and invalid timestamps', () => {
  assert.deepEqual(getPixelShiftOffset(3 * DEFAULT_SHIFT_INTERVAL_MS, { enabled: false }), { x: 0, y: 0 });
  assert.deepEqual(getPixelShiftOffset(NaN), { x: 0, y: 0 });
  assert.deepEqual(getPixelShiftBounds(true), { maxX: COMPACT_MAX_SHIFT_X, maxY: COMPACT_MAX_SHIFT_Y });
  assert.deepEqual(getPixelShiftBounds(false), { maxX: DEFAULT_MAX_SHIFT_X, maxY: DEFAULT_MAX_SHIFT_Y });

  const compactBounds = getPixelShiftBounds(true);
  for (let step = 0; step < PIXEL_SHIFT_PERIOD_STEPS; step += 1) {
    const offset = getPixelShiftOffset(step * DEFAULT_SHIFT_INTERVAL_MS, compactBounds);
    assert.ok(Math.abs(offset.x) <= COMPACT_MAX_SHIFT_X);
    assert.ok(Math.abs(offset.y) <= COMPACT_MAX_SHIFT_Y);
  }
});

test('oledPixelShift setting defaults to true, validates strictly, and migrates legacy saves', () => {
  assert.equal(DEFAULT_SETTINGS.oledPixelShift, true);
  assert.equal(validateSettings(DEFAULT_SETTINGS).valid, true);
  assert.equal(validateSettings({ ...structuredClone(DEFAULT_SETTINGS), oledPixelShift: false }).valid, true);
  assert.equal(validateSettings({ ...structuredClone(DEFAULT_SETTINGS), oledPixelShift: 'yes' }).valid, false);

  const legacy = structuredClone(DEFAULT_SETTINGS);
  delete legacy.oledPixelShift;
  assert.equal(validateSettings(legacy).valid, true);
  assert.equal(normalizeSettings(legacy).oledPixelShift, true);
});
