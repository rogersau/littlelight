import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  formatShiftDelta,
  getScheduleState,
  normalizeSettings,
  resetTravelToHome,
  routineShiftOffset,
  SHIFT_MINUTES,
  shiftRoutine,
  shiftSettingsSchedule,
  shiftTime,
  switchRoutineProfile,
  validateSettings,
} from '../src/domain/schedule.ts';
import { decodeSettings } from '../src/domain/settings-storage.ts';

const clone = value => structuredClone(value);

test('shiftTime wraps cleanly forward and backward across midnight for all preset deltas', () => {
  assert.deepEqual([...SHIFT_MINUTES], [-60, -30, -15, 15, 30, 60]);
  assert.equal(shiftTime('19:30', 15), '19:45');
  assert.equal(shiftTime('19:30', 30), '20:00');
  assert.equal(shiftTime('19:30', 60), '20:30');
  assert.equal(shiftTime('19:30', -15), '19:15');
  assert.equal(shiftTime('19:30', -30), '19:00');
  assert.equal(shiftTime('19:30', -60), '18:30');
  assert.equal(shiftTime('23:45', 30), '00:15');
  assert.equal(shiftTime('00:15', -30), '23:45');
  assert.equal(shiftTime('00:00', -60), '23:00');
  assert.equal(shiftTime('23:30', 60), '00:30');
});

test('shiftRoutine and shiftSettingsSchedule preserve night length and quiet ordering', () => {
  const shifted = shiftRoutine({ bedtime: '19:30', quiet: '06:30', rise: '07:00' }, 60);
  assert.deepEqual(shifted, { bedtime: '20:30', quiet: '07:30', rise: '08:00' });

  const forward = shiftSettingsSchedule(normalizeSettings(DEFAULT_SETTINGS), 30);
  assert.equal(forward.ok, true);
  assert.deepEqual(forward.errors, []);
  assert.deepEqual(forward.settings.everyday, { bedtime: '20:00', quiet: '07:00', rise: '07:30' });
  assert.deepEqual(forward.settings.weekend, { bedtime: '20:30', quiet: '07:30', rise: '08:00' });

  const back = shiftSettingsSchedule(forward.settings, -30);
  assert.equal(back.ok, true);
  assert.deepEqual(back.settings.everyday, DEFAULT_SETTINGS.everyday);
  assert.deepEqual(back.settings.weekend, DEFAULT_SETTINGS.weekend);
});

test('shiftSettingsSchedule rejects a weekend midnight-split shift instead of saving an invalid schedule', () => {
  const custom = normalizeSettings({
    ...clone(DEFAULT_SETTINGS),
    scheduleMode: 'weekend',
    everyday: { bedtime: '23:00', quiet: '06:30', rise: '07:00' },
    weekend: { bedtime: '23:30', quiet: '07:00', rise: '07:30' },
  });
  // +60m pushes weekend bedtime to 00:30 while weekday stays at 00:00 -> valid, both crossed!
  const bothCross = shiftSettingsSchedule(custom, 60);
  assert.equal(bothCross.ok, true);

  // +45m puts weekday at 23:45 and weekend at 00:15, leaving Friday night anchored at Friday 00:15 (<6h gap).
  const splitCross = shiftSettingsSchedule(custom, 45);
  assert.equal(splitCross.ok, false);
  assert.ok(splitCross.errors.length > 0);
  assert.deepEqual(splitCross.settings.everyday, custom.everyday);
});

test('switching between Home and Travel persists both routines cleanly and initializes Travel from Home', () => {
  const home = normalizeSettings({
    ...clone(DEFAULT_SETTINGS),
    everyday: { bedtime: '20:00', quiet: '06:45', rise: '07:15' },
  });
  assert.equal(home.activeProfile, 'home');
  assert.equal(home.standbyProfile, null);

  // First switch to Travel clones Home so parents start from their familiar baseline.
  const travel = switchRoutineProfile(home, 'travel');
  assert.equal(travel.activeProfile, 'travel');
  assert.deepEqual(travel.everyday, { bedtime: '20:00', quiet: '06:45', rise: '07:15' });
  assert.deepEqual(travel.standbyProfile.everyday, { bedtime: '20:00', quiet: '06:45', rise: '07:15' });

  // Shift Travel +60m then +30m (+1h 30m total); Home stays safely preserved in standbyProfile.
  const travelShifted = shiftSettingsSchedule(shiftSettingsSchedule(travel, 60).settings, 30).settings;
  assert.deepEqual(travelShifted.everyday, { bedtime: '21:30', quiet: '08:15', rise: '08:45' });
  assert.deepEqual(travelShifted.standbyProfile.everyday, { bedtime: '20:00', quiet: '06:45', rise: '07:15' });
  assert.equal(routineShiftOffset(travelShifted.standbyProfile.everyday, travelShifted.everyday), 90);
  assert.equal(formatShiftDelta(90), '+1h 30m');
  assert.equal(formatShiftDelta(-60), '-1h');
  assert.equal(formatShiftDelta(-15), '-15m');

  // Round-trip through JSON storage (AsyncStorage persistence contract).
  const decoded = decodeSettings(JSON.stringify(travelShifted));
  assert.equal(decoded.warning, null);
  assert.deepEqual(decoded.settings, travelShifted);

  // Scheduler uses the active Travel routine times.
  const checkAt8pm = getScheduleState(decoded.settings, new Date(2026, 9, 12, 20, 30));
  assert.equal(checkAt8pm.stage, 'rise');
  assert.equal(checkAt8pm.nightSchedule.bedtime, '21:30');

  // Switch back to Home -> exact Home times restored, Travel times preserved in standbyProfile.
  const backHome = switchRoutineProfile(decoded.settings, 'home');
  assert.equal(backHome.activeProfile, 'home');
  assert.deepEqual(backHome.everyday, { bedtime: '20:00', quiet: '06:45', rise: '07:15' });
  assert.deepEqual(backHome.standbyProfile.everyday, { bedtime: '21:30', quiet: '08:15', rise: '08:45' });

  // Switching back to Travel restores the +1h 30m Travel schedule.
  const travelAgain = switchRoutineProfile(backHome, 'travel');
  assert.equal(travelAgain.activeProfile, 'travel');
  assert.deepEqual(travelAgain.everyday, { bedtime: '21:30', quiet: '08:15', rise: '08:45' });

  // Reset to Home copies Home routine into Travel while remaining in Travel mode.
  const reset = resetTravelToHome(travelAgain);
  assert.equal(reset.activeProfile, 'travel');
  assert.deepEqual(reset.everyday, { bedtime: '20:00', quiet: '06:45', rise: '07:15' });
  assert.equal(routineShiftOffset(reset.standbyProfile.everyday, reset.everyday), 0);
});

test('validation rejects malformed activeProfile or standbyProfile while preserving legacy compatibility', () => {
  for (const invalid of [
    { activeProfile: 'vacation' },
    { activeProfile: null },
    { standbyProfile: 'invalid' },
    { standbyProfile: { scheduleMode: 'everyday', yellowEnabled: true, everyday: { bedtime: '25:00', quiet: '06:30', rise: '07:00' }, weekend: DEFAULT_SETTINGS.weekend } },
  ]) {
    const candidate = { ...clone(DEFAULT_SETTINGS), ...invalid };
    assert.equal(validateSettings(candidate).valid, false, JSON.stringify(invalid));
    assert.deepEqual(normalizeSettings(candidate), clone(DEFAULT_SETTINGS));
  }

  // Non-uniform manual edit returns null offset.
  assert.equal(
    routineShiftOffset(
      { bedtime: '19:30', quiet: '06:30', rise: '07:00' },
      { bedtime: '20:00', quiet: '06:30', rise: '07:00' },
    ),
    null,
  );
});
