import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { nightlightColor, nightlightTempLabel, type Palette } from '../domain/colors.ts';
import type { Nightlight, RoutineProfileId, ScheduleState, Stage } from '../domain/schedule.ts';
import type { NapMinutes } from '../domain/session.ts';
import { formatClockTime } from './ClockPanel.tsx';
import { groundColor, Horizon, shade, signalColor } from './Horizon.tsx';
import { Icon } from './Illustrations.tsx';
import { CUES, STAGE_COPY, theme, ui } from './theme.ts';

const ROUTES = [
  { stage: 'sleep', field: 'bedtime' },
  { stage: 'quiet', field: 'quiet' },
  { stage: 'rise', field: 'rise' },
] as const;
const QUICK_NAPS = [30, 60, 90] as const satisfies readonly NapMinutes[];
const STAGE_OPTIONS = ['sleep', 'quiet', 'rise'] as const satisfies readonly Stage[];
const DAY = 24 * 60;
const LEAD_IN = 60;
const TAIL = 120;

type HomeProps = {
  width: number;
  now: Date;
  stage: Stage;
  palette: Palette;
  brightness: number;
  nightlight: Nightlight & { toggle: () => void };
  schedule: ScheduleState;
  quiet: boolean;
  activeProfile: RoutineProfileId;
  travelOffsetLabel: string | null;
  switchProfile: (profile: RoutineProfileId) => void;
  session: boolean;
  wake: string;
  sound: { enabled: boolean; status: string; toggle: () => void; resume?: () => void };
  start: () => void;
  sleepNow?: () => void;
  cancelTemporary?: () => void;
  startNap: (minutes: NapMinutes) => void;
  settings: () => void;
  showClock: boolean;
  caption: string;
  next: string;
  countdown: string | null;
  previewSelected: Stage | null;
  previewSelect: (stage: Stage) => void;
  previewNext: () => void;
  previewDismiss: () => void;
};

function BrandMark() {
  return (
    <Svg width={28} height={28} viewBox="0 0 32 32" aria-hidden>
      <Circle cx={16} cy={16} r={15} fill="#1d1715" />
      <Path d="M8.5 19a7.5 7.5 0 0 1 15 0Z" fill={theme.accent} />
      <Line x1={6} y1={20.5} x2={26} y2={20.5} stroke={theme.accent} strokeWidth={1.6} strokeLinecap="round" />
      <Path d="M16 7.4v2.2M9.6 10.2l1.4 1.4M22.4 10.2 21 11.6" stroke={theme.accent} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

export function StageGlyph({ stage, color, size = 20 }: { stage: Stage; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      {stage === 'sleep' && <Path d="M19.5 14.6A8.4 8.4 0 0 1 9.4 4.5a8.5 8.5 0 1 0 10.1 10.1Z" fill={color} />}
      {stage === 'quiet' && <>
        <Path d="M5 16.5a7 7 0 0 1 14 0" fill={color} />
        <Path d="M3 17h18M12 5v2.3M6.6 7.8l1.5 1.5m8.3-1.5-1.5 1.5" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      </>}
      {stage === 'rise' && <>
        <Circle cx={12} cy={12} r={3.7} fill={color} />
        <Path d="M12 3.3v2.1m0 13.2v2.1M3.3 12h2.1m13.2 0h2.1M5.8 5.8l1.5 1.5m9.4 9.4 1.5 1.5m0-11-1.5 1.5m-9.4 9.4-1.5 1.5" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
      </>}
    </Svg>
  );
}

function toMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function shortHour(minutes: number) {
  const hour = Math.floor(((minutes % DAY) + DAY) % DAY / 60);
  return `${hour % 12 || 12}${hour < 12 ? 'a' : 'p'}`;
}

/** A strip from just before bedtime to a couple of hours after wake-up. */
function NightStrip({ schedule, quiet, palette, now }: { schedule: ScheduleState; quiet: boolean; palette: Palette; now: Date }) {
  const bed = toMinutes(schedule.nightSchedule.bedtime);
  const start = bed - LEAD_IN;
  const ahead = (time: string) => (toMinutes(time) - start + DAY) % DAY;
  const rise = ahead(schedule.nightSchedule.rise);
  const yellow = quiet ? ahead(schedule.nightSchedule.quiet) : rise;
  const span = rise + TAIL;
  const pct = (value: number) => `${(value / span) * 100}%` as const;
  const nowAt = (now.getHours() * 60 + now.getMinutes() - start + DAY) % DAY;
  const segments = [
    { from: 0, to: LEAD_IN, color: '#2a2326' },
    { from: LEAD_IN, to: yellow, color: signalColor(palette, 'sleep') },
    { from: yellow, to: rise, color: signalColor(palette, 'quiet') },
    { from: rise, to: span, color: signalColor(palette, 'rise') },
  ].filter(segment => segment.to > segment.from);
  const ticks = [0, .25, .5, .75, 1].map(fraction => Math.round((start + span * fraction) / 30) * 30);

  return (
    <View style={styles.strip} aria-hidden importantForAccessibility="no-hide-descendants">
      <View style={styles.bar}>
        {segments.map(segment => <View key={segment.from} style={{ width: pct(segment.to - segment.from), backgroundColor: segment.color, opacity: .85 }} />)}
      </View>
      {nowAt <= span && <View style={[styles.hand, { left: pct(nowAt) }]} />}
      <View style={styles.ticks}>{ticks.map((tick, index) => <Text key={index} style={styles.tick}>{shortHour(tick)}</Text>)}</View>
    </View>
  );
}

export function Home({ width, now, stage, palette, brightness, nightlight, schedule, quiet, activeProfile, travelOffsetLabel, switchProfile, session, wake, sound, start, sleepNow, cancelTemporary, startNap, settings,
  showClock, caption, next, countdown, previewSelected, previewSelect, previewNext, previewDismiss }: HomeProps) {
  const wide = width >= 860;
  const narrow = width < 480;
  const tiny = width < 360;
  const sceneHeight = wide ? 340 : narrow ? 230 : 280;
  const titleSize = narrow ? 30 : wide ? 40 : 36;
  const copy = STAGE_COPY[stage];
  const color = signalColor(palette, stage);
  const sleepColor = signalColor(palette, 'sleep');
  const previewActive = previewSelected !== null;
  const visibleRoutes = ROUTES.filter(row => row.stage !== 'quiet' || quiet);
  const tagLabel = schedule.nightLabel === 'weekend' ? 'Weekend' : schedule.nightLabel === 'weeknight' ? 'Weeknight' : 'Every day';
  const kicker = previewActive ? 'Preview · your routine is unchanged' : caption === 'On schedule' ? 'Right now' : caption;

  const scene = (
    <View style={styles.scene}>
      <View style={[styles.art, { height: sceneHeight }]}>
        <Horizon stage={stage} palette={palette} brightness={brightness} nightlight={nightlight} fade={700} />
      </View>

      <View style={[styles.sceneTop, { padding: narrow ? 12 : 16 }]}>
        <View style={styles.badge}>
          <View style={[styles.badgeDot, { backgroundColor: color }]} />
          <Text style={[styles.badgeText, { color }]} numberOfLines={1}>{copy.label}</Text>
        </View>
        <View style={styles.sceneTools}>
          {!(previewActive && tiny) && (
            <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel="Preview the bedside screen">
              {STAGE_OPTIONS.map(option => {
                const swatch = palette[CUES[option].swatch];
                const selected = stage === option;
                return (
                  <Pressable key={option} onPress={() => previewSelect(option)} hitSlop={5} accessibilityRole="radio"
                    accessibilityState={{ checked: selected }} aria-checked={selected} accessibilityLabel={`Preview ${CUES[option].color.toLowerCase()}`}
                    style={({ pressed }) => [styles.swatchButton, selected && { borderColor: swatch }, pressed && styles.pressed]}>
                    <View style={[styles.swatchDot, { backgroundColor: swatch }]} />
                  </Pressable>
                );
              })}
            </View>
          )}
          {previewActive && <View style={styles.swatches}>
            <Pressable onPress={previewNext} hitSlop={7} accessibilityRole="button" accessibilityLabel="Next preview color"
              style={({ pressed }) => [styles.previewIcon, pressed && styles.pressedGlass]}>
              <Icon name="arrow" color={ui.paper} size={15} />
            </Pressable>
            <Pressable onPress={previewDismiss} hitSlop={7} accessibilityRole="button" accessibilityLabel="Finish color preview"
              style={({ pressed }) => [styles.previewDone, pressed && styles.pressedGlass]}>
              <Text style={styles.previewDoneText}>Done</Text>
            </Pressable>
          </View>}
        </View>
      </View>

      <View style={[styles.sceneCopy, { backgroundColor: shade(groundColor(palette, stage), ((100 - brightness) / 100) * .65), paddingHorizontal: narrow ? 16 : 22, paddingTop: 4, paddingBottom: narrow ? 16 : 20 }]}>
        <View style={styles.copyMain}>
          <Text style={styles.kicker} numberOfLines={2}>{kicker}</Text>
          <Text accessibilityRole="header" style={[styles.sceneTitle, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.08) }]}>{copy.title}</Text>
          <Text style={styles.sceneDesc}>{copy.description}</Text>
        </View>
        {showClock && <Text style={[styles.sceneClock, narrow && styles.sceneClockNarrow]} accessibilityLabel={`Time ${formatClockTime(now)}`}>{formatClockTime(now)}</Text>}
      </View>
    </View>
  );

  const plan = (
    <View style={styles.plan}>
      <View style={styles.planHead}>
        <View style={styles.planHeadCopy}>
          <Text style={styles.planTitle}>Tonight</Text>
          <Text style={[styles.tag, activeProfile === 'travel' && styles.tagTravel]}>
            {activeProfile === 'travel'
              ? `Travel${travelOffsetLabel ? ` · ${travelOffsetLabel}` : ''}`
              : tagLabel}
          </Text>
        </View>
        <View style={styles.profileSwitch} accessibilityRole="radiogroup" accessibilityLabel="Active routine">
          {(['home', 'travel'] as const).map(profile => {
            const checked = activeProfile === profile;
            const label = profile === 'home' ? 'Home' : 'Travel';
            return (
              <Pressable key={profile} onPress={() => switchProfile(profile)} accessibilityRole="radio"
                accessibilityState={{ checked }} aria-checked={checked} accessibilityLabel={`${label} routine`}
                style={({ pressed }) => [styles.profileOption, checked && styles.profileOptionActive, pressed && styles.pressed]}>
                <Text style={[styles.profileOptionText, checked && styles.profileOptionTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {!previewActive && <Text style={styles.next}>{next}{countdown ? <Text style={{ color }}> · {countdown}</Text> : null}</Text>}

      <NightStrip schedule={schedule} quiet={quiet} palette={palette} now={now} />

      <View accessibilityRole="list" accessibilityLabel="Tonight’s routine">
        {visibleRoutes.map((row, index) => {
          const [hour, minute] = schedule.nightSchedule[row.field].split(':').map(Number);
          const timeLabel = formatClockTime(new Date(2000, 0, 15, hour, minute));
          const [time, period] = timeLabel.split(' ');
          const selected = row.stage === stage;
          const rowCopy = STAGE_COPY[row.stage];
          const rowColor = signalColor(palette, row.stage);
          return (
            <Pressable key={row.stage} onPress={() => previewSelect(row.stage)} accessibilityRole="button" accessibilityState={{ selected }}
              accessibilityLabel={`${rowCopy.scene}, ${CUES[row.stage].color.toLowerCase()}, ${rowCopy.toddlerCue}, ${timeLabel}${selected ? ', showing now' : ''}. Preview it.`}
              style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, selected && styles.rowSelected, pressed && styles.pressed]}>
              <View style={[styles.rowGlyph, { backgroundColor: rowColor + '22' }]}><StageGlyph stage={row.stage} color={rowColor} size={20} /></View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowName} numberOfLines={1}>{rowCopy.scene}</Text>
                <Text style={styles.rowCue} numberOfLines={1}>{CUES[row.stage].color} · {rowCopy.toddlerCue}</Text>
              </View>
              <Text style={styles.rowTime}>{time}{period ? <Text style={styles.rowPeriod}> {period.toLowerCase()}</Text> : null}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable onPress={start} accessibilityRole="button" accessibilityLabel={session ? 'Return to the bedside screen' : 'Start the bedside screen'}
        style={({ pressed }) => [styles.startButton, pressed && styles.startPressed]}>
        <Icon name="play" color={ui.buttonInk} size={12} />
        <Text style={styles.startText}>{session ? 'Return to bedside screen' : 'Start night light'}</Text>
      </Pressable>
      {sleepNow && (
        <Pressable onPress={sleepNow} accessibilityRole="button" accessibilityLabel="Put to sleep right now"
          style={({ pressed }) => [styles.sleepNowButton, { borderColor: sleepColor + '55' }, pressed && styles.pressed]}>
          <Icon name="moon" color={sleepColor} size={15} />
          <Text style={[styles.sleepNowText, { color: sleepColor }]}>Put to sleep now</Text>
        </Pressable>
      )}
      {cancelTemporary && (
        <Pressable onPress={cancelTemporary} accessibilityRole="button" accessibilityLabel="Return to saved routine"
          style={({ pressed }) => [styles.cancelTempButton, pressed && styles.pressedGlass]}>
          <Text style={styles.cancelTempText}>Return to saved routine</Text>
        </Pressable>
      )}
      <View style={styles.naps}>
        <Text style={styles.napLabel}>Or a nap</Text>
        {QUICK_NAPS.map(minutes => (
          <Pressable key={minutes} onPress={() => startNap(minutes)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Start a ${minutes} minute nap`}
            style={({ pressed }) => [styles.napChip, pressed && styles.pressedGlass]}>
            <Text style={styles.napText}>{minutes} min</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.page, { paddingHorizontal: narrow ? 12 : 20 }]} showsVerticalScrollIndicator={false}>
      <View style={[styles.frame, { maxWidth: wide ? 1040 : 560 }]}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <BrandMark />
            <Text style={styles.wordmark}>little light</Text>
          </View>
          <View style={styles.tools}>
            <Pressable onPress={nightlight.toggle} hitSlop={4} accessibilityRole="button"
              accessibilityLabel={nightlight.enabled ? 'Turn nightlight off' : 'Turn nightlight on'}
              accessibilityHint={nightlight.enabled ? `${nightlightTempLabel(nightlight.temperature)}, ${nightlight.brightness}%` : 'Nightlight off'}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressedGlass]}>
              <Icon name="lamp" color={nightlight.enabled ? nightlightColor(nightlight.temperature) : ui.muted} size={16} />
              {nightlight.enabled && <View style={[styles.soundDot, { backgroundColor: nightlightColor(nightlight.temperature) }]} />}
            </Pressable>
            <Pressable onPress={sound.toggle} hitSlop={4} accessibilityRole="button"
              accessibilityLabel={sound.enabled ? 'Turn sleep sounds off' : 'Turn sleep sounds on'} accessibilityHint={sound.status}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressedGlass]}>
              <Icon name="sound" color={sound.enabled ? theme.accent : ui.muted} size={16} />
              {sound.enabled && <View style={styles.soundDot} />}
            </Pressable>
            <Pressable onPress={settings} hitSlop={4} accessibilityRole="button" accessibilityLabel="Parent settings"
              style={({ pressed }) => [styles.iconButton, !narrow && styles.settingsButton, pressed && styles.pressedGlass]}>
              <Icon name="sliders" color={ui.muted} size={15} />
              {!narrow && <Text style={styles.settingsText}>Settings</Text>}
            </Pressable>
          </View>
        </View>

        <View style={[styles.body, wide && styles.bodyWide]}>
          <View style={wide ? styles.sceneColumn : undefined}>{scene}</View>
          <View style={wide ? styles.planColumn : undefined}>{plan}</View>
        </View>

        <View style={styles.under}>
          {sound.resume && (
            <Pressable onPress={sound.resume} accessibilityRole="button" style={({ pressed }) => [styles.resume, pressed && styles.pressedGlass]}>
              <Icon name="sound" color={ui.paper} size={14} />
              <Text style={styles.resumeText}>Resume sound</Text>
            </Pressable>
          )}
          <Text style={styles.underText}>
            {session ? wake : nightlight.enabled
              ? 'Leave the phone on the bedside table. Nightlight adds a soft horizon glow behind the light.'
              : 'Leave the phone on the bedside table. The screen stays dim and mostly black.'}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const sans = ui.sans;

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  page: { paddingTop: 6, paddingBottom: 28 },
  frame: { width: '100%', alignSelf: 'center' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', columnGap: 9, flexShrink: 1 },
  wordmark: { fontFamily: theme.serif, fontSize: 22, lineHeight: 26, letterSpacing: -0.3, color: ui.paper },
  tools: { flexDirection: 'row', alignItems: 'center', columnGap: 8 },
  iconButton: { position: 'relative', minWidth: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: ui.cardBorder,
    backgroundColor: ui.card, alignItems: 'center', justifyContent: 'center' },
  settingsButton: { flexDirection: 'row', columnGap: 7, paddingHorizontal: 14 },
  settingsText: { fontFamily: sans, fontSize: 13, fontWeight: '600', color: ui.muted },
  soundDot: { position: 'absolute', top: 8, right: 9, width: 5, height: 5, borderRadius: 3, backgroundColor: theme.accent },
  pressed: { opacity: 0.65 },
  pressedGlass: { backgroundColor: 'rgba(242, 233, 222, 0.1)' },

  body: { rowGap: 14 },
  bodyWide: { flexDirection: 'row', columnGap: 18, alignItems: 'stretch' },
  sceneColumn: { flex: 1.15 },
  planColumn: { flex: 1 },

  scene: { position: 'relative', overflow: 'hidden', borderRadius: 24, backgroundColor: '#000', borderWidth: 1, borderColor: ui.cardBorder },
  art: { position: 'relative', overflow: 'hidden' },
  sceneTop: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', columnGap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999,
    borderWidth: 1, borderColor: ui.glassBorder, backgroundColor: ui.glass, flexShrink: 1, minWidth: 0 },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontFamily: sans, fontSize: 10, fontWeight: '800', letterSpacing: 1.3, lineHeight: 13, flexShrink: 1 },
  sceneTools: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  swatches: { flexDirection: 'row', alignItems: 'center', columnGap: 2, padding: 3, borderRadius: 999, borderWidth: 1,
    borderColor: ui.glassBorder, backgroundColor: ui.glass },
  swatchButton: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatchDot: { width: 14, height: 14, borderRadius: 7 },
  previewIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  previewDone: { height: 28, paddingHorizontal: 10, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(242, 233, 222, 0.14)' },
  previewDoneText: { color: ui.paper, fontFamily: sans, fontSize: 11.5, fontWeight: '800' },
  sceneCopy: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 12 },
  copyMain: { flex: 1, minWidth: 0 },
  kicker: { fontFamily: sans, fontSize: 10, fontWeight: '800', letterSpacing: 1.4, lineHeight: 14, textTransform: 'uppercase', color: 'rgba(242, 233, 222, 0.6)' },
  sceneTitle: { marginTop: 4, fontFamily: theme.serif, fontWeight: '500', letterSpacing: -0.5, color: ui.paper },
  sceneDesc: { marginTop: 4, fontFamily: sans, fontSize: 13.5, lineHeight: 19, color: 'rgba(242, 233, 222, 0.72)' },
  sceneClock: { fontFamily: theme.serif, fontSize: 28, lineHeight: 32, color: 'rgba(242, 233, 222, 0.82)', fontVariant: ['tabular-nums'] },
  sceneClockNarrow: { fontSize: 22, lineHeight: 26 },

  plan: { borderRadius: 24, borderWidth: 1, borderColor: ui.cardBorder, backgroundColor: ui.card, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16 },
  planHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 8 },
  planHeadCopy: { flexDirection: 'row', alignItems: 'center', columnGap: 8, flexShrink: 1 },
  planTitle: { fontFamily: theme.serif, fontSize: 24, lineHeight: 28, color: ui.paper, letterSpacing: -0.3 },
  tag: { fontFamily: sans, fontSize: 10, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', color: ui.muted,
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(242, 233, 222, 0.06)', overflow: 'hidden' },
  tagTravel: { color: theme.accent, backgroundColor: theme.accentSoft },
  profileSwitch: { flexDirection: 'row', alignItems: 'center', padding: 3, borderRadius: 999, borderWidth: 1,
    borderColor: ui.cardBorder, backgroundColor: '#0e0c0d' },
  profileOption: { minHeight: 30, paddingHorizontal: 11, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  profileOptionActive: { backgroundColor: theme.accentSoft },
  profileOptionText: { fontFamily: sans, fontSize: 11.5, fontWeight: '700', color: ui.muted },
  profileOptionTextActive: { color: theme.accent },
  next: { marginTop: 4, fontFamily: sans, fontSize: 13, lineHeight: 18, color: ui.muted },
  strip: { marginTop: 16, marginBottom: 6, position: 'relative' },
  bar: { height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row' },
  hand: { position: 'absolute', top: -5, width: 3, height: 20, marginLeft: -1.5, borderRadius: 2, backgroundColor: ui.paper },
  ticks: { marginTop: 6, flexDirection: 'row', justifyContent: 'space-between' },
  tick: { fontFamily: sans, fontSize: 10, color: ui.faint, fontVariant: ['tabular-nums'] },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', columnGap: 12, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 14 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#2a2326' },
  rowSelected: { backgroundColor: 'rgba(242, 233, 222, 0.05)' },
  rowGlyph: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, minWidth: 0 },
  rowName: { fontFamily: sans, fontSize: 14.5, fontWeight: '700', lineHeight: 19, color: ui.paper },
  rowCue: { fontFamily: sans, fontSize: 12, lineHeight: 16, color: ui.muted },
  rowTime: { fontFamily: theme.serif, fontSize: 22, lineHeight: 26, color: ui.paper, fontVariant: ['tabular-nums'] },
  rowPeriod: { fontFamily: sans, fontSize: 12, color: ui.muted },
  startButton: { marginTop: 14, minHeight: 50, borderRadius: 16, backgroundColor: ui.button, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', columnGap: 9, paddingHorizontal: 14 },
  startPressed: { opacity: 0.85 },
  startText: { fontFamily: sans, fontSize: 15, fontWeight: '800', color: ui.buttonInk },
  sleepNowButton: { marginTop: 8, minHeight: 46, borderRadius: 15, borderWidth: 1, backgroundColor: CUES.sleep.chip,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 8, paddingHorizontal: 14 },
  sleepNowText: { fontFamily: sans, fontSize: 14, fontWeight: '800' },
  cancelTempButton: { marginTop: 8, minHeight: 40, borderRadius: 13, borderWidth: 1, borderColor: ui.cardBorder,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  cancelTempText: { fontFamily: sans, fontSize: 13, fontWeight: '700', color: ui.muted },
  naps: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6, rowGap: 6 },
  napLabel: { fontFamily: sans, fontSize: 12, color: ui.faint, marginRight: 2 },
  napChip: { minHeight: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: ui.cardBorder, alignItems: 'center', justifyContent: 'center' },
  napText: { fontFamily: sans, fontSize: 12.5, fontWeight: '700', color: ui.paper },

  under: { marginTop: 16, alignItems: 'center', rowGap: 10 },
  underText: { fontFamily: sans, fontSize: 12, lineHeight: 18, textAlign: 'center', color: ui.faint, maxWidth: 420 },
  resume: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: ui.cardBorder, flexDirection: 'row',
    alignItems: 'center', columnGap: 6 },
  resumeText: { fontFamily: sans, fontSize: 12, fontWeight: '700', color: ui.paper },
});
