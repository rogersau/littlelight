import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ClockPanel, formatClockTime } from './components/ClockPanel.tsx';
import { Home } from './components/Home.tsx';
import { SettingsSheet } from './components/SettingsSheet.tsx';
import { STAGE_COPY, theme } from './components/theme.ts';
import { shouldTriggerMorningChime, type MorningChimeSnapshot } from './domain/chime.ts';
import { getColorPalette, nightlightTempLabel } from './domain/colors.ts';
import {
  DEFAULT_SETTINGS,
  formatShiftDelta,
  getScheduleState,
  normalizeSettings,
  routineShiftOffset,
  switchRoutineProfile,
  validateSettings,
  type RoutineProfileId,
  type Settings,
  type Stage,
} from './domain/schedule.ts';
import { clockState, countdownText, deadlineReached, nextPreview, startNap, startOverride, startSleepNow, type NapMinutes, type TemporaryColor } from './domain/session.ts';
import { decodeSettings, SETTINGS_KEY } from './domain/settings-storage.ts';
import { useDeviceClock, useScreenAwake } from './hooks/useDeviceClock.ts';
import { useMorningChime } from './hooks/useMorningChime';
import { NOISE_LABELS, useNoise } from './hooks/useNoise';
import { useServiceWorker } from './hooks/useServiceWorker';

export default function App() {
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><LittleLight /></SafeAreaProvider>;
}

function LittleLight() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [session, setSession] = useState(false);
  const [clockView, setClockView] = useState(false);
  const [preview, setPreview] = useState<Stage | null>(null);
  const [temporary, setTemporary] = useState<TemporaryColor | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useCallback((text: string) => {
    clearTimeout(noticeTimer.current);
    setNotice(text);
    noticeTimer.current = setTimeout(() => setNotice(null), 5_500);
  }, []);

  const { now, appState } = useDeviceClock();
  const options = settings ?? DEFAULT_SETTINGS;
  const wake = useScreenAwake(session, options.keepAwake, appState === 'active');
  const sound = useNoise(now, notify);
  const chime = useMorningChime(notify);
  useServiceWorker(!session && !clockView && !draft && !sound.playback);
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(SETTINGS_KEY).then(raw => {
      if (cancelled) return;
      const result = decodeSettings(raw);
      setSettings(result.settings);
      if (result.warning) notify(result.warning);
    }).catch(() => {
      if (cancelled) return;
      setSettings(normalizeSettings(null));
      notify('Saved settings are unavailable. You can still use Little Light for this visit.');
    });
    return () => { cancelled = true; clearTimeout(noticeTimer.current); };
  }, [notify]);

  const promptHold = useCallback(() => notify('Hold for a moment to open parent settings.'), [notify]);
  useEffect(() => {
    if (!clockView || draft) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { promptHold(); return true; });
    return () => back.remove();
  }, [clockView, draft, promptHold]);

  useEffect(() => {
    if (temporary && deadlineReached(temporary.until, now)) setTemporary(null);
  }, [now, temporary]);

  const intensity = draft?.colorIntensity ?? options.colorIntensity;
  const palette = useMemo(() => getColorPalette(intensity), [intensity]);
  const nightlight = useMemo(() => ({
    enabled: options.nightlightEnabled,
    brightness: options.nightlightBrightness,
    temperature: options.nightlightTemperature,
  }), [options.nightlightEnabled, options.nightlightBrightness, options.nightlightTemperature]);
  const schedule = useMemo(() => getScheduleState(options, now), [options, now]);
  const current = clockState(schedule, temporary, preview, now);

  const liveStage = current.temporary?.stage ?? schedule.stage;
  const isOverride = current.temporary?.kind === 'override';
  const previousChimeSnapshot = useRef<MorningChimeSnapshot | null>(null);
  const lastChimedKey = useRef<string | null>(null);

  useEffect(() => {
    if (!settings) return;
    const snapshot: MorningChimeSnapshot = {
      stage: liveStage,
      scheduleStage: schedule.stage,
      transitionKey: schedule.transitionKey,
      isOverride,
    };
    if (!session || draft) {
      if (schedule.stage === 'rise') {
        lastChimedKey.current = schedule.transitionKey;
      }
      previousChimeSnapshot.current = snapshot;
      return;
    }
    if (shouldTriggerMorningChime({
      enabled: settings.morningChimeEnabled,
      sessionActive: session,
      previous: previousChimeSnapshot.current,
      current: snapshot,
      lastChimedKey: lastChimedKey.current,
    })) {
      lastChimedKey.current = snapshot.transitionKey;
      void chime.play();
    }
    previousChimeSnapshot.current = snapshot;
  }, [chime, draft, isOverride, liveStage, schedule.stage, schedule.transitionKey, session, settings]);

  const travelOffsetLabel = useMemo(() => {
    if (options.activeProfile !== 'travel' || !options.standbyProfile) return null;
    const offset = routineShiftOffset(options.standbyProfile.everyday, options.everyday, options.yellowEnabled);
    if (offset === 0) return null;
    return offset !== null ? formatShiftDelta(offset) : 'Custom';
  }, [options]);

  function openSettings() {
    setNotice(null);
    setDraft(normalizeSettings(options));
  }

  function discardDraft() {
    setDraft(null);
    chime.stop();
    if (settings) sound.applySettings(settings);
  }

  function updateDraft(update: (previous: Settings) => Settings) {
    if (!draft) return;
    const next = update(draft);
    setDraft(next);
    if (next.morningChimeEnabled && !draft.morningChimeEnabled) {
      chime.prime();
    }
    if (next.sound !== draft.sound || next.volume !== draft.volume || next.soundDuration !== draft.soundDuration) {
      sound.applySettings(next);
    }
  }

  function save(): string[] {
    if (!draft) return [];
    const result = validateSettings(draft);
    if (!result.valid) return result.errors;
    const next = normalizeSettings(draft);
    setDraft(null);
    setSettings(next);
    setPreview(null);
    setTemporary(null);
    chime.stop();
    if (next.morningChimeEnabled) chime.prime();
    sound.applySettings(next);
    void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).then(
      () => notify('Settings saved.'),
      () => notify('Applied for this visit, but the device could not save your settings.'),
    );
    return [];
  }

  function toggleNightlight() {
    if (!settings) return;
    const next = normalizeSettings({ ...settings, nightlightEnabled: !settings.nightlightEnabled });
    setSettings(next);
    const label = next.nightlightEnabled
      ? `Nightlight on · ${nightlightTempLabel(next.nightlightTemperature)} ${next.nightlightBrightness}%.`
      : 'Nightlight off.';
    void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).then(
      () => notify(label),
      () => notify('Applied for this visit, but the device could not save your settings.'),
    );
  }

  function switchProfile(target: RoutineProfileId) {
    if (!settings || settings.activeProfile === target) return;
    const next = switchRoutineProfile(settings, target);
    setSettings(next);
    setPreview(null);
    const label = target === 'travel'
      ? 'Switched to Travel routine. Adjust times or shift in Settings.'
      : 'Switched back to your Home routine.';
    void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).then(
      () => notify(label),
      () => notify('Applied for this visit, but the device could not save your settings.'),
    );
  }

  function startClock() {
    if (options.morningChimeEnabled) chime.prime();
    if (schedule.stage === 'rise') {
      lastChimedKey.current = schedule.transitionKey;
    }
    setPreview(null);
    setSession(true);
    setClockView(true);
  }

  function endSession() {
    setSession(false);
    setClockView(false);
    setPreview(null);
    setTemporary(null);
    setDraft(null);
    sound.stop();
    chime.stop();
    notify('Night ended.');
  }

  function beginTemporary(value: TemporaryColor, message: string) {
    setTemporary(value);
    discardDraft();
    startClock();
    notify(message);
  }

  function startTimedNap(minutes: NapMinutes) {
    beginTemporary(startNap(minutes, new Date()), `A ${minutes}-minute nap has started. Your saved routine resumes afterward.`);
  }

  function putToSleepNow() {
    const liveSchedule = getScheduleState(options, new Date());
    if (liveSchedule.stage === 'sleep') {
      setTemporary(null);
      discardDraft();
      startClock();
      notify('Back to sleep.');
      return;
    }
    const untilText = formatClockTime(liveSchedule.nextTransition);
    const message = liveSchedule.nextStage === 'sleep'
      ? `Asleep now. Your bedtime routine takes over at ${untilText}.`
      : `Asleep now until ${untilText}.`;
    beginTemporary(startSleepNow(liveSchedule), message);
  }

  if (!settings) return (
    <SafeAreaView style={styles.loading}>
      <StatusBar style="light" />
      <ActivityIndicator accessibilityLabel="Loading Little Light" color={theme.accent} />
    </SafeAreaView>
  );

  const activeSound = draft ?? settings;
  const soundStatus = sound.playback
    ? `${NOISE_LABELS[sound.playback.sound]} · ${sound.playing ? 'on' : sound.failed ? 'could not play' : sound.loading ? 'starting…' : 'paused'}`
    : `${NOISE_LABELS[activeSound.sound]} · off`;
  const soundTimer = sound.playback?.endsAt != null ? ` · ends ${formatClockTime(new Date(sound.playback.endsAt))}` : '';
  const resumeSound = sound.playback && !sound.playing && !sound.loading ? sound.resume : undefined;
  const toggleSound = () => sound.toggle(activeSound);
  const horizontal = clockView && width > height && width >= 560;
  const activeStage = current.temporary?.stage ?? schedule.stage;
  const isSleeping = activeStage === 'sleep';
  const caption = current.temporary?.kind === 'nap'
    ? 'A little nap in progress'
    : current.temporary?.stage === 'sleep'
      ? 'Asleep for now'
      : current.temporary
        ? 'A temporary little light'
        : settings.activeProfile === 'travel'
          ? `Travel routine${travelOffsetLabel ? ` (${travelOffsetLabel})` : ''}`
          : 'On schedule';
  const nextLabel = current.temporary
    ? current.temporary.kind === 'nap'
      ? 'Nap ends'
      : current.temporary.stage === 'sleep' && schedule.nextStage === 'sleep'
        ? 'Bedtime schedule takes over'
        : 'Your routine returns'
    : STAGE_COPY[schedule.nextStage].next;
  const next = preview ? 'Color preview · Saved routine unchanged'
    : `${current.temporary ? '' : 'Next: '}${nextLabel} at ${formatClockTime(current.nextAt)}`;
  const countdown = settings.showCountdown && !preview
    ? countdownText(now, current.nextAt) : null;
  const previewControls = {
    selected: preview,
    select: setPreview,
    next: () => setPreview(previous => previous ? nextPreview(previous) : null),
    dismiss: () => setPreview(null),
  };

  return (
    <SafeAreaView style={styles.screen} edges={clockView ? [] : undefined}>
      <StatusBar style="light" hidden={clockView && !draft} />
      {clockView ? (
        <ClockPanel stage={current.stage} now={now} palette={palette} brightness={settings.brightness} nightlight={nightlight}
          horizontal={horizontal} showClock={settings.showClock}
          oledPixelShift={settings.oledPixelShift} morningChimeEnabled={settings.morningChimeEnabled}
          next={next} countdown={countdown} caption={caption}
          session={{ openSettings, promptHold, wake, sound: soundStatus + soundTimer, resumeSound, notice: draft ? null : notice }} />
      ) : (
        <Home width={width} now={now} stage={current.stage} palette={palette} brightness={settings.brightness}
          nightlight={{ ...nightlight, toggle: toggleNightlight }}
          schedule={schedule} quiet={settings.yellowEnabled}
          activeProfile={settings.activeProfile} travelOffsetLabel={travelOffsetLabel} switchProfile={switchProfile}
          session={session} wake={wake}
          sound={{ enabled: !!sound.playback, status: soundStatus + soundTimer, toggle: toggleSound, resume: resumeSound }}
          start={startClock} sleepNow={isSleeping ? undefined : putToSleepNow}
          cancelTemporary={current.temporary ? () => { setTemporary(null); notify('Back to your saved routine.'); } : undefined}
          startNap={startTimedNap} settings={openSettings} showClock={settings.showClock}
          caption={caption} next={next} countdown={countdown}
          previewSelected={previewControls.selected} previewSelect={previewControls.select}
          previewNext={previewControls.next} previewDismiss={previewControls.dismiss} />
      )}
      {notice && !draft && !clockView && <View style={styles.notice}>
        <Text style={styles.noticeText} accessibilityLiveRegion="polite">{notice}</Text>
      </View>}
      {draft && <SettingsSheet draft={draft} updateDraft={updateDraft}
        onClose={discardDraft} onSave={save} clockView={clockView} session={session}
        leaveClock={() => { setClockView(false); discardDraft(); }} endSession={endSession}
        temporary={current.temporary}
        sleepNow={isSleeping ? undefined : putToSleepNow}
        startNap={startTimedNap}
        startOverride={stage => beginTemporary(startOverride(stage, getScheduleState(settings, new Date())), 'Temporary color set until the next scheduled change.')}
        cancelTemporary={() => { setTemporary(null); notify('Back to your saved routine.'); }}
        soundEnabled={!!sound.playback} soundStatus={soundStatus + soundTimer} toggleSound={toggleSound}
        chimePlaying={chime.playing} onPreviewChime={() => { void chime.preview(); }} onStopChime={chime.stop}
        notice={notice} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.canvas },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.canvas },
  notice: { alignSelf: 'center', maxWidth: 520, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12,
    borderWidth: 1, borderColor: theme.line, backgroundColor: theme.accentSoft },
  noticeText: { fontSize: 13, lineHeight: 18, color: theme.accent, textAlign: 'center' },
});
