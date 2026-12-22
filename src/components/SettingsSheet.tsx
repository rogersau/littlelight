import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  DEFAULT_COLOR_INTENSITY,
  getColorPalette,
  MAX_NIGHTLIGHT_TEMP,
  MIN_NIGHTLIGHT_TEMP,
  NIGHTLIGHT_TEMP_PRESETS,
  nightlightColor,
  nightlightTempLabel,
  type Palette,
} from '../domain/colors.ts';
import {
  formatShiftDelta,
  formatTime,
  NOISES,
  resetTravelToHome,
  ROUTINE_PROFILES,
  routineShiftOffset,
  shiftSettingsSchedule,
  SOUND_DURATIONS,
  switchRoutineProfile,
  type Routine,
  type RoutineProfileId,
  type Settings,
  type ShiftMinutes,
  type Stage,
} from '../domain/schedule.ts';
import { NAP_MINUTES, STAGES, type NapMinutes } from '../domain/session.ts';
import { Action, Choices, ColorDot, Range, Section, Toggle, styles as controls } from './Controls.tsx';
import { Horizon } from './Horizon.tsx';
import { Icon, type IconName } from './Illustrations.tsx';
import { CUES, STAGE_COPY, theme } from './theme.ts';
import { formatClockTime } from './ClockPanel.tsx';
import { TimeField } from './TimeField';

const FIELDS = [
  { key: 'bedtime', stage: 'sleep', label: 'Bedtime' },
  { key: 'quiet', stage: 'quiet', label: 'Quiet time' },
  { key: 'rise', stage: 'rise', label: 'Wake-up' },
] as const;
const TABS = ['Routine', 'Light', 'Sound', 'Nap & Now'] as const;
type Tab = typeof TABS[number];
const INTENSITIES = [0, DEFAULT_COLOR_INTENSITY, 100] as const;
const TEMP_GRADIENT = 'linear-gradient(90deg, #ff8a36 0%, #ffae63 24%, #ffd099 48%, #fff0da 72%, #dbe8ff 100%)';
const NOISE_CHOICES = { white: 'White', pink: 'Pink', brown: 'Brown' };
const PROFILE_LABELS: Record<RoutineProfileId, string> = { home: 'Home', travel: 'Travel' };
const OVERRIDE_LABELS = { sleep: 'Red · Sleep', quiet: 'Yellow · Quiet', rise: 'Green · Get up' };

const SHIFT_ROWS = [
  [-60, -30, -15],
  [15, 30, 60],
] as const satisfies readonly (readonly ShiftMinutes[])[];

function timeLabel(minutes: number): string {
  if (minutes === 0) return 'Until I stop it';
  if (minutes === 60) return '1 hour';
  if (minutes === 90) return '1½ hours';
  if (minutes === 120) return '2 hours';
  return `${minutes} min`;
}

function RoutineFields({ routine, quiet, title, palette, onChange }: {
  routine: Routine; quiet: boolean; title: string; palette: Palette; onChange: (key: keyof Routine, value: string) => void;
}) {
  return (
    <View style={styles.timeGroup}>
      <Text style={styles.groupTitle} accessibilityRole="header">{title}</Text>
      {FIELDS.filter(field => field.key !== 'quiet' || quiet).map((field, index) => (
        <View key={field.key} style={index > 0 && styles.rowLine}>
          <TimeField label={`${CUES[field.stage].color} · ${field.label}`} accessibilityLabel={`${title}, ${field.label}`}
            dotColor={palette[`--${field.stage}-accent`]} value={routine[field.key]} onChange={value => onChange(field.key, value)} />
        </View>
      ))}
    </View>
  );
}

function Card({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardIcon}><Icon name={icon} color={theme.accent} size={17} /></View>
        <Text style={styles.cardTitle} accessibilityRole="header">{title}</Text>
      </View>
      {children}
    </View>
  );
}

type Props = {
  draft: Settings;
  updateDraft: (update: (previous: Settings) => Settings) => void;
  onClose: () => void;
  onSave: () => string[];
  clockView: boolean;
  session: boolean;
  leaveClock: () => void;
  endSession: () => void;
  temporary: { kind: 'nap' | 'override'; until: number } | null;
  sleepNow?: () => void;
  startNap: (minutes: NapMinutes) => void;
  startOverride: (stage: Stage) => void;
  cancelTemporary: () => void;
  soundEnabled: boolean;
  soundStatus: string;
  toggleSound: () => void;
  chimePlaying: boolean;
  onPreviewChime: () => void;
  onStopChime: () => void;
  notice: string | null;
};

export function SettingsSheet({ draft, updateDraft, onClose, onSave, clockView, session, leaveClock, endSession,
  temporary, sleepNow, startNap, startOverride, cancelTemporary, soundEnabled, soundStatus, toggleSound,
  chimePlaying, onPreviewChime, onStopChime, notice }: Props) {
  const [tab, setTab] = useState<Tab>('Routine');
  const [errors, setErrors] = useState<string[]>([]);
  const [nap, setNap] = useState<NapMinutes>(60);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const palette = useMemo(() => getColorPalette(draft.colorIntensity), [draft.colorIntensity]);
  const nightlight = useMemo(() => ({
    enabled: draft.nightlightEnabled,
    brightness: draft.nightlightBrightness,
    temperature: draft.nightlightTemperature,
  }), [draft.nightlightEnabled, draft.nightlightBrightness, draft.nightlightTemperature]);
  const nightlightSwatch = useMemo(() => nightlightColor(draft.nightlightTemperature), [draft.nightlightTemperature]);

  useEffect(() => {
    if (tab === 'Routine' && errors.length) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [tab, errors]);

  const update = <K extends keyof Settings>(field: K, value: Settings[K]) => {
    setErrors([]);
    updateDraft(previous => ({ ...previous, [field]: value }));
  };
  const updateTime = (routine: 'everyday' | 'weekend', field: keyof Routine, value: string) => {
    setErrors([]);
    updateDraft(previous => ({ ...previous, [routine]: { ...previous[routine], [field]: value } }));
  };
  const selectProfile = (target: RoutineProfileId) => {
    setErrors([]);
    updateDraft(previous => switchRoutineProfile(previous, target));
  };
  const applyShift = (delta: ShiftMinutes) => {
    const shifted = shiftSettingsSchedule(draft, delta);
    if (!shifted.ok) {
      setErrors(shifted.errors);
      return;
    }
    setErrors([]);
    updateDraft(() => shifted.settings);
  };
  const resetTravel = () => {
    setErrors([]);
    updateDraft(previous => resetTravelToHome(previous));
  };

  const travelSummary = useMemo(() => {
    if (draft.activeProfile !== 'travel' || !draft.standbyProfile) return null;
    const home = draft.standbyProfile;
    const offset = routineShiftOffset(home.everyday, draft.everyday, draft.yellowEnabled);
    const sameMode = home.scheduleMode === draft.scheduleMode && home.yellowEnabled === draft.yellowEnabled;
    const sameWeekend = home.weekend.bedtime === draft.weekend.bedtime
      && home.weekend.quiet === draft.weekend.quiet
      && home.weekend.rise === draft.weekend.rise;
    if (offset === 0 && sameMode && (draft.scheduleMode === 'everyday' || sameWeekend)) {
      return { label: 'Same as Home', differs: false };
    }
    if (offset !== null && offset !== 0) {
      return { label: `Shifted ${formatShiftDelta(offset)} from Home`, differs: true };
    }
    return { label: 'Custom Travel times', differs: true };
  }, [draft]);

  const changeTab = (next: Tab) => {
    if (next === tab) return;
    setTab(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen"
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>LITTLE LIGHT</Text>
              <Text style={styles.title} accessibilityRole="header">Parent settings</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Icon name="close" color={theme.ink} />
            </Pressable>
          </View>

          <View style={styles.top}>
            {session && <View style={styles.sessionBanner}>
              <Text style={styles.sessionText}>Clock is running</Text>
              <View style={styles.sessionActions}>
                {sleepNow && <Action label="Sleep now" icon="moon" onPress={sleepNow} style={styles.sessionButton} />}
                {clockView && <Action label="Back to home" onPress={leaveClock} style={styles.sessionButton} />}
                <Action label="End night" variant="danger" onPress={endSession} style={styles.sessionButton} />
              </View>
            </View>}
            <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="Settings sections">
              {TABS.map(option => {
                const selected = tab === option;
                return <Pressable key={option} accessibilityRole="tab" accessibilityState={{ selected }} aria-selected={selected}
                  onPress={() => changeTab(option)}
                  style={({ pressed }) => [styles.tab, selected && styles.tabActive, pressed && styles.pressed]}>
                  <Text style={[styles.tabLabel, selected && styles.tabLabelActive]}>{option}</Text>
                </Pressable>;
              })}
            </View>
          </View>

          <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View role="tabpanel" accessibilityLabel={tab} style={styles.tabContent}>
              {tab === 'Routine' && <>
                {errors.length > 0 && <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={styles.error}>
                  {errors.map(message => <Text key={message} style={styles.errorText}>{message}</Text>)}
                </View>}
                <Card title="Travel & timezone shift" icon="travel">
                  <Choices label="Active routine" options={ROUTINE_PROFILES} value={draft.activeProfile}
                    onChange={selectProfile} renderLabel={value => PROFILE_LABELS[value]} />
                  <Text style={controls.help}>
                    {draft.activeProfile === 'travel'
                      ? 'Your Home routine stays saved while you shift times for another timezone or trip.'
                      : 'Switch to Travel to shift times for a trip without changing your saved Home routine.'}
                  </Text>
                  {travelSummary && (
                    <View style={styles.travelRow}>
                      <Text style={styles.travelBadge}>{travelSummary.label}</Text>
                      {travelSummary.differs && (
                        <Pressable accessibilityRole="button" onPress={resetTravel}
                          style={({ pressed }) => [styles.resetLink, pressed && controls.pressed]}>
                          <Text style={styles.resetLinkText}>Reset to Home</Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                  <View style={styles.divider} />
                  <Text style={controls.label}>One-tap schedule shift</Text>
                  <View style={styles.shiftRows} accessibilityLabel="Shift schedule times">
                    {SHIFT_ROWS.map((row, rowIndex) => (
                      <View key={rowIndex} style={styles.shiftRow}>
                        {row.map(delta => (
                          <Pressable key={delta} accessibilityRole="button"
                            accessibilityLabel={`Shift routine ${delta > 0 ? 'later' : 'earlier'} by ${Math.abs(delta)} minutes`}
                            onPress={() => applyShift(delta)}
                            style={({ pressed }) => [styles.shiftChip, delta > 0 && styles.shiftChipLater, pressed && controls.pressed]}>
                            <Text style={[styles.shiftChipText, delta > 0 && styles.shiftChipTextLater]}>
                              {`${delta > 0 ? '+' : ''}${delta}m`}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    ))}
                  </View>
                  <Text style={controls.help}>
                    Moves bedtime, quiet time, and wake-up together · Currently {formatTime(draft.everyday.bedtime)} to {formatTime(draft.everyday.rise)}.
                  </Text>
                </Card>
                <Card title={draft.activeProfile === 'travel' ? 'Travel routine' : 'Everyday routine'} icon="clock">
                  <Toggle label="Quiet time before wake-up" value={draft.yellowEnabled}
                    onValueChange={value => update('yellowEnabled', value)} />
                  <RoutineFields title="Routine times" routine={draft.everyday} quiet={draft.yellowEnabled} palette={palette}
                    onChange={(key, value) => updateTime('everyday', key, value)} />
                </Card>
                <Card title="Weekend schedule" icon="moon">
                  <Toggle label="Friday & Saturday nights" description="Use different times on weekend nights"
                    value={draft.scheduleMode === 'weekend'} onValueChange={value => update('scheduleMode', value ? 'weekend' : 'everyday')} />
                  {draft.scheduleMode === 'weekend' && <RoutineFields title="Weekend times" routine={draft.weekend}
                    quiet={draft.yellowEnabled} palette={palette} onChange={(key, value) => updateTime('weekend', key, value)} />}
                </Card>
                <Text style={styles.helper}>Times follow this device’s local clock.</Text>
              </>}

              {tab === 'Light' && <>
                <Card title="Nursery preview" icon="sparkles">
                  <View style={styles.previews}>
                    {STAGES.map(stage => <View key={stage} style={[styles.preview, {
                      borderColor: palette[`--${stage}-accent`] + '51',
                    }]}>
                      <Horizon stage={stage} palette={palette} brightness={draft.brightness} nightlight={nightlight} fade={0} />
                      <View style={styles.previewFooter}>
                        <Text style={[styles.previewColor, { color: palette[`--${stage}-accent`] }]}>{CUES[stage].color}</Text>
                        <Text style={styles.previewTitle}>{STAGE_COPY[stage].short}</Text>
                      </View>
                    </View>)}
                  </View>
                </Card>
                <Card title="Room nightlight" icon="lamp">
                  <Toggle label="Nightlight glow" description="Adds a soft horizon glow behind the hills for dark rooms"
                    value={draft.nightlightEnabled} onValueChange={value => update('nightlightEnabled', value)} />
                  {draft.nightlightEnabled && <>
                    <View style={styles.divider} />
                    <Range label="Nightlight brightness" min={10} max={100} step={5} value={draft.nightlightBrightness}
                      onValueChange={value => update('nightlightBrightness', value)} endpoints={['Whisper dim', 'Bright glow']} />
                    <View style={styles.divider} />
                    <Range label="Colour temperature" min={MIN_NIGHTLIGHT_TEMP} max={MAX_NIGHTLIGHT_TEMP} step={50}
                      value={draft.nightlightTemperature} onValueChange={value => update('nightlightTemperature', value)}
                      formatValue={value => `${nightlightTempLabel(value)} · ${value}K`}
                      trackGradient={TEMP_GRADIENT} thumbColor={nightlightSwatch}
                      endpoints={['1800K Candle', '5500K Moonlight']} />
                    <View style={controls.chips} accessibilityRole="radiogroup" accessibilityLabel="Colour temperature presets">
                      {NIGHTLIGHT_TEMP_PRESETS.map(preset => {
                        const checked = draft.nightlightTemperature === preset.kelvin;
                        return (
                          <Pressable key={preset.kelvin} onPress={() => update('nightlightTemperature', preset.kelvin)}
                            accessibilityRole="radio" accessibilityState={{ checked }} aria-checked={checked}
                            style={({ pressed }) => [controls.chip, styles.tempChip, checked && controls.chipSelected, pressed && controls.pressed]}>
                            <View style={[styles.tempDot, { backgroundColor: preset.hex }]} />
                            <Text style={[controls.chipText, checked && controls.chipTextSelected]}>{preset.label}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Text style={controls.help}>Adjusts the room glow separately from the Red, Yellow, and Green clock light.</Text>
                  </>}
                </Card>
                <Card title="Clock light" icon="sliders">
                  <Range label="Color intensity" value={draft.colorIntensity} onValueChange={value => update('colorIntensity', value)}
                    hint="Gentle to vivid" endpoints={['Gentle', 'Vivid']} />
                  <Choices label="Color intensity presets" options={INTENSITIES} showLabel={false} value={draft.colorIntensity}
                    onChange={value => update('colorIntensity', value)} renderLabel={value => value === 0 ? 'Gentle' : value === 100 ? 'Vivid' : 'Balanced'} />
                  <View style={styles.divider} />
                  <Range label="Clock brightness" min={10} value={draft.brightness} onValueChange={value => update('brightness', value)}
                    endpoints={['10%', '100%']} />
                  <Text style={controls.help}>Dims the clock without changing your device’s brightness.</Text>
                </Card>
                <Card title="Clock display" icon="clock">
                  <Toggle label="Show digital clock" value={draft.showClock} onValueChange={value => update('showClock', value)} />
                  <Toggle label="Show countdown" value={draft.showCountdown} onValueChange={value => update('showCountdown', value)} />
                  <Toggle label="OLED pixel shift" description="Gently drifts the sky and clock overnight to help prevent screen burn-in"
                    value={draft.oledPixelShift} onValueChange={value => update('oledPixelShift', value)} />
                  <Toggle label="Keep screen awake" description="While a clock session is active and the app is visible"
                    value={draft.keepAwake} onValueChange={value => update('keepAwake', value)} />
                </Card>
              </>}

              {tab === 'Sound' && <>
                <Card title="Sleep sounds" icon="sound">
                  <Choices label="Noise type" options={NOISES} value={draft.sound} onChange={value => update('sound', value)}
                    renderLabel={value => NOISE_CHOICES[value]} />
                  <Choices label="Stop sound after" options={SOUND_DURATIONS} value={draft.soundDuration}
                    onChange={value => update('soundDuration', value)} renderLabel={timeLabel} />
                  <View style={styles.divider} />
                  <Range label="Sound volume" max={50} step={1} value={draft.volume} onValueChange={value => update('volume', value)} />
                  <Text style={controls.help}>Start low. A percentage isn’t a sound-level measurement. Changes preview live while playing; save to keep them.</Text>
                  <Action label={soundEnabled ? 'Stop sound' : 'Play sound'} icon="sound" onPress={toggleSound} />
                  <Text style={controls.help} accessibilityLiveRegion="polite">{soundStatus}</Text>
                </Card>
                <Card title="Morning chime" icon="bell">
                  <Toggle label="Gentle morning chime" description="Plays a soft chime once when the green sun rises"
                    value={draft.morningChimeEnabled} onValueChange={value => update('morningChimeEnabled', value)} />
                  <Action label={chimePlaying ? 'Stop chime preview' : 'Preview morning chime'} icon="bell"
                    onPress={chimePlaying ? onStopChime : onPreviewChime} />
                  <Text style={controls.help}>
                    Optional wake-up cue during an active night light session. Hardware speaker volume controls chime loudness.
                  </Text>
                </Card>
              </>}

              {tab === 'Nap & Now' && <>
                {temporary && <View style={styles.temporary}>
                  <Text style={styles.temporaryTitle} accessibilityLiveRegion="polite">
                    {temporary.kind === 'nap' ? 'Nap' : 'Temporary color'} ends at {formatClockTime(new Date(temporary.until))}.
                  </Text>
                  <Action label="Return to saved routine" onPress={cancelTemporary} style={styles.temporaryButton} />
                </View>}
                <Card title="Temporary color" icon="sparkles">
                  <Text style={controls.help}>Show a different color until the next scheduled change.</Text>
                  <View style={styles.overrides}>
                    {STAGES.map(stage => {
                      const tint = palette[`--${stage}-accent`];
                      return <Pressable accessibilityRole="button" key={stage} onPress={() => startOverride(stage)}
                        style={({ pressed }) => [styles.override, { backgroundColor: CUES[stage].chip, borderColor: tint + '51' },
                          pressed && controls.pressed]}>
                        <ColorDot color={tint} size={8} />
                        <Text style={[styles.overrideLabel, { color: tint }]}>{OVERRIDE_LABELS[stage]}</Text>
                      </Pressable>;
                    })}
                  </View>
                </Card>
                <Card title="Nap timer" icon="moon">
                  <Text style={controls.help}>The night light stays red until the nap timer ends, then your saved routine returns.</Text>
                  <Choices label="Nap duration" options={NAP_MINUTES} value={nap} onChange={setNap} renderLabel={timeLabel} />
                  <Action label="Start nap" icon="clock" onPress={() => startNap(nap)} />
                </Card>
                <Section title="Device help & safety">
                  <Text style={controls.help}>This is a visual routine aid, not an alarm. Leave the clock visible and the device safely powered and ventilated. Sleep sounds continue in the background where the device allows, though the visual clock needs the screen awake.</Text>
                  <Text style={controls.help}>Check stay-awake and sound on this device before bedtime. Hardware brightness and speaker volume are separate from app settings.</Text>
                  <Text style={controls.help}>The installed app works offline and saves your routine on this device. The hold gesture helps prevent casual taps and isn’t a security lock.</Text>
                </Section>
              </>}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            {notice && <Text accessibilityLiveRegion="polite" style={controls.help}>{notice}</Text>}
            <Action label="Save settings" variant="primary" icon="check" onPress={() => {
              const messages = onSave();
              setErrors(messages);
              if (messages.length) setTab('Routine');
            }} />
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.canvas },
  header: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 9, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between', gap: 10, flexShrink: 0 },
  headerCopy: { gap: 2, flexShrink: 1 },
  eyebrow: { color: theme.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.65 },
  title: { color: theme.ink, fontFamily: theme.serif, fontSize: 35, letterSpacing: -.7 },
  close: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surfaceElevated,
    alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: theme.surfacePressed },
  top: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 4, gap: 8, flexShrink: 0 },
  sessionBanner: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 5,
    borderRadius: 14, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface, paddingVertical: 5, paddingHorizontal: 9 },
  sessionText: { color: theme.muted, fontSize: 12, fontWeight: '600' },
  sessionActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  sessionButton: { paddingHorizontal: 8 },
  tabs: { flexDirection: 'row', padding: 4, gap: 3, borderRadius: 17, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface },
  tab: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 2, paddingVertical: 5, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: theme.surfaceElevated },
  tabLabel: { color: theme.muted, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  tabLabelActive: { color: theme.accent, fontWeight: '800' },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 13 },
  tabContent: { gap: 11 },
  card: { borderWidth: 1, borderColor: theme.line, padding: 13, gap: 10, borderRadius: 19, backgroundColor: theme.surface },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.accentSoft },
  cardTitle: { color: theme.ink, fontSize: 17, fontWeight: '700', flexShrink: 1 },
  timeGroup: { backgroundColor: theme.surfaceElevated, borderColor: theme.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  groupTitle: { color: theme.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', paddingTop: 7, paddingBottom: 4 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.line },
  helper: { color: theme.muted, fontSize: 12, lineHeight: 18, paddingHorizontal: 3 },
  previews: { flexDirection: 'row', gap: 6 },
  preview: { flex: 1, minWidth: 0, height: 118, borderRadius: 13, overflow: 'hidden', borderWidth: 1,
    backgroundColor: '#000', justifyContent: 'flex-end' },
  previewFooter: { paddingVertical: 6, paddingHorizontal: 4, alignItems: 'center', gap: 1, backgroundColor: 'rgba(0, 0, 0, 0.36)' },
  previewColor: { fontSize: 10.5, fontWeight: '800', textTransform: 'uppercase', letterSpacing: .65, textAlign: 'center' },
  previewTitle: { color: theme.ink, fontSize: 10.5, textAlign: 'center' },
  tempChip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tempDot: { width: 9, height: 9, borderRadius: 5 },
  travelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  travelBadge: { color: theme.accent, backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.accent + '50',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  resetLink: { minHeight: 36, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1, borderColor: theme.line,
    backgroundColor: theme.surfaceElevated, alignItems: 'center', justifyContent: 'center' },
  resetLinkText: { color: theme.ink, fontSize: 12, fontWeight: '700' },
  shiftRows: { gap: 7 },
  shiftRow: { flexDirection: 'row', gap: 7 },
  shiftChip: { flex: 1, minHeight: 44, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1,
    borderColor: theme.line, backgroundColor: theme.surfaceElevated, alignItems: 'center', justifyContent: 'center' },
  shiftChipLater: { borderColor: theme.accent + '45', backgroundColor: theme.accentSoft },
  shiftChipText: { color: theme.ink, fontSize: 13.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  shiftChipTextLater: { color: theme.accent },
  divider: { borderTopWidth: 1, borderColor: theme.line, marginVertical: 3 },
  overrides: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  override: { flexGrow: 1, minHeight: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 6,
    gap: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  overrideLabel: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  temporary: { borderRadius: 14, borderWidth: 1, borderColor: theme.accent + '50', padding: 10, gap: 5, backgroundColor: theme.accentSoft },
  temporaryTitle: { color: theme.accent, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  temporaryButton: { alignSelf: 'flex-start' },
  footer: { backgroundColor: theme.canvas, borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.line, width: '100%',
    maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 6, flexShrink: 0 },
  error: { borderRadius: 10, borderWidth: 1, borderColor: theme.dangerBorder, backgroundColor: theme.dangerBg, gap: 5, padding: 9 },
  errorText: { color: theme.danger, fontSize: 13, lineHeight: 18 },
});
