import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';
import type { Palette } from '../domain/colors.ts';
import type { ScheduleState, Stage } from '../domain/schedule.ts';
import type { NapMinutes } from '../domain/session.ts';
import { formatClockTime } from './ClockPanel.tsx';
import { Dimmer } from './Controls.tsx';
import { Icon, useSvgId } from './Illustrations.tsx';
import { SceneImage, SceneShade } from './Scene.tsx';
import { CUES, STAGE_COPY, storybook, theme } from './theme.ts';

const ROUTES = [
  { stage: 'sleep', field: 'bedtime', soft: '#ffe0d8' },
  { stage: 'quiet', field: 'quiet', soft: '#ffedc4' },
  { stage: 'rise', field: 'rise', soft: '#dcf3c8' },
] as const;
const QUICK_NAPS = [30, 60, 90] as const satisfies readonly NapMinutes[];
const STAGE_OPTIONS = ['sleep', 'quiet', 'rise'] as const satisfies readonly Stage[];

type HomeProps = {
  width: number;
  now: Date;
  stage: Stage;
  palette: Palette;
  brightness: number;
  schedule: ScheduleState;
  quiet: boolean;
  session: boolean;
  wake: string;
  sound: { enabled: boolean; status: string; toggle: () => void; resume?: () => void };
  start: () => void;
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
    <Svg width={29} height={29} viewBox="0 0 32 32" aria-hidden>
      <Circle cx={16} cy={16} r={15} fill={storybook.markBg} />
      <Path d="M19.7 7.6A9 9 0 1 0 24.6 21 7.4 7.4 0 0 1 19.7 7.6Z" fill={storybook.coral} />
      <Path d="M12.8 15.2q1.3 1.4 2.5.1m3.2 1.3q1.2 1.2 2.4-.2" fill="none" stroke="#3b1e2b" strokeWidth={1.1} strokeLinecap="round" />
    </Svg>
  );
}

function StarGlyph({ color, size = 11 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M12 1.8c.7 5.3 4.1 8.7 9.4 9.4-5.3.7-8.7 4.1-9.4 9.4-.7-5.3-4.1-8.7-9.4-9.4 5.3-.7 8.7-4.1 9.4-9.4Z" fill={color} />
    </Svg>
  );
}

function StageGlyph({ stage, size = 20 }: { stage: Stage; size?: number }) {
  const ink = storybook.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      {stage === 'sleep' && <>
        <Path d="M19.5 14.6A8.4 8.4 0 0 1 9.4 4.5a8.5 8.5 0 1 0 10.1 10.1Z" fill={ink} />
        <Path d="M11 11.4q1.1 1.1 2.2 0" stroke={storybook.paper} strokeWidth={1.3} strokeLinecap="round" />
      </>}
      {stage === 'quiet' && <>
        <Path d="M5 16.5a7 7 0 0 1 14 0" fill={ink} />
        <Path d="M3 17h18M12 5v2.3M6.6 7.8l1.5 1.5m8.3-1.5-1.5 1.5" stroke={ink} strokeWidth={1.6} strokeLinecap="round" />
      </>}
      {stage === 'rise' && <>
        <Circle cx={12} cy={12} r={3.7} fill={ink} />
        <Path d="M12 3.3v2.1m0 13.2v2.1M3.3 12h2.1m13.2 0h2.1M5.8 5.8l1.5 1.5m9.4 9.4 1.5 1.5m0-11-1.5 1.5m-9.4 9.4-1.5 1.5" stroke={ink} strokeWidth={1.7} strokeLinecap="round" />
      </>}
    </Svg>
  );
}

function Bookmark() {
  return (
    <View pointerEvents="none" aria-hidden style={styles.bookmark}>
      <Svg width={22} height={46} viewBox="0 0 22 46">
        <Path d="M0 0H22V46L11 36L0 46Z" fill={storybook.ribbon} />
        <Path d="M11 7.5l1.7 4.3 4.3 1.7-4.3 1.7L11 19.5l-1.7-4.3L5 13.5l4.3-1.7Z" fill={storybook.paper} />
      </Svg>
    </View>
  );
}

function PaperGrain() {
  const id = useSvgId('paper-grain');
  return (
    <View pointerEvents="none" aria-hidden style={styles.grain}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} width={11} height={11} patternUnits="userSpaceOnUse">
            <Circle cx={2} cy={2} r={0.7} fill="#7c542c" opacity={0.09} />
            <Circle cx={8.5} cy={7.5} r={0.6} fill="#7c542c" opacity={0.06} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export function Home({ width, now, stage, palette, brightness, schedule, quiet, session, wake, sound, start, startNap, settings,
  showClock, caption, next, countdown, previewSelected, previewSelect, previewNext, previewDismiss }: HomeProps) {
  const compact = width < 640;
  const narrow = width < 480;
  const tiny = width < 360;
  const sceneHeight = narrow ? 336 : width < 640 ? 346 : width < 820 ? 360 : 396;
  const titleSize = narrow ? 36 : width < 640 ? 46 : width < 820 ? 52 : 58;
  const clockSize = narrow ? 34 : width < 640 ? 40 : width < 820 ? 46 : 52;
  const pagePad = narrow ? 8 : width < 820 ? 16 : 24;
  const copy = STAGE_COPY[stage];
  const accent = palette[`--${stage}-accent`];
  const previewActive = previewSelected !== null;
  const parts = showClock ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).formatToParts(now) : [];
  const time = parts.filter(part => part.type !== 'dayPeriod').map(part => part.value).join('').trim();
  const period = parts.find(part => part.type === 'dayPeriod')?.value;
  const kicker = previewActive ? (tiny ? 'Color preview' : next) : caption === 'On schedule' ? 'Tonight’s story' : caption;
  const visibleRoutes = ROUTES.filter(row => row.stage !== 'quiet' || quiet);
  const storySubtitle = quiet ? 'three little chapters to morning' : 'two little chapters to morning';
  const tagLabel = schedule.nightLabel === 'weekend' ? 'WEEKEND' : 'EVERYDAY';

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.page, { paddingHorizontal: pagePad, paddingTop: narrow ? 4 : 14 }]} showsVerticalScrollIndicator={false}>
      <View style={styles.frame}>
        <View style={styles.shell}>
          <View style={[styles.header, { paddingHorizontal: narrow ? 16 : 22 }]}>
            <View style={styles.brand}>
              <BrandMark />
              <Text style={styles.wordmark}>little light<Text style={styles.wordmarkDot}>.</Text></Text>
            </View>
            <View style={styles.tools}>
              <Pressable onPress={sound.toggle} hitSlop={4} accessibilityRole="button"
                accessibilityLabel={sound.enabled ? 'Turn sleep sounds off' : 'Turn sleep sounds on'} accessibilityHint={sound.status}
                style={({ pressed }) => [styles.soundButton, pressed && styles.pressedGlass]}>
                <Icon name="sound" color="#dccabb" size={16} />
                {sound.enabled && <View style={styles.soundDot} />}
              </Pressable>
              <Pressable onPress={settings} hitSlop={4} accessibilityRole="button" accessibilityLabel="Parent settings"
                style={({ pressed }) => [styles.settingsButton, narrow && styles.settingsButtonNarrow, pressed && styles.pressedGlass]}>
                <Icon name="sliders" color="#dccabb" size={15} />
                {!narrow && <Text style={styles.settingsText}>Parent settings</Text>}
              </Pressable>
            </View>
          </View>

          <View style={[styles.scene, { height: sceneHeight }]}>
            <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
              <SceneImage stage={stage} />
            </View>
            <SceneShade variant="card" />
            <Dimmer brightness={brightness} />

            <View style={[styles.sceneTop, { paddingHorizontal: narrow ? 14 : 18, paddingTop: narrow ? 13 : 16 }]}>
              <View style={styles.badge}>
                <View style={[styles.badgeDot, { backgroundColor: accent }]} />
                <Text style={[styles.badgeText, { color: accent }]} numberOfLines={1}>{copy.label}</Text>
              </View>
              <View style={styles.sceneTools}>
                {!(previewActive && tiny) && (
                  <View style={styles.tryPill} accessibilityRole="radiogroup" accessibilityLabel="Preview a lantern color">
                    {!narrow && !previewActive && <Text style={styles.tryLabel}>Try a color</Text>}
                    {STAGE_OPTIONS.map(option => {
                      const swatch = palette[CUES[option].swatch];
                      const selected = stage === option;
                      return (
                        <Pressable key={option} onPress={() => previewSelect(option)} hitSlop={5} accessibilityRole="radio"
                          accessibilityState={{ checked: selected }} aria-checked={selected} accessibilityLabel={`Preview ${CUES[option].color.toLowerCase()}`}
                          style={({ pressed }) => [styles.swatchButton, selected && { borderColor: swatch }, pressed && styles.pressedSoft]}>
                          <View style={[styles.swatchDot, { backgroundColor: swatch }]} />
                        </Pressable>
                      );
                    })}
                  </View>
                )}
                {previewActive && <View style={styles.previewTools}>
                  <Pressable onPress={previewNext} hitSlop={7} accessibilityRole="button" accessibilityLabel="Next preview color"
                    style={({ pressed }) => [styles.previewIconButton, pressed && styles.pressedGlass]}>
                    <Icon name="arrow" color="#dccabb" size={15} />
                  </Pressable>
                  <Pressable onPress={previewDismiss} hitSlop={7} accessibilityRole="button" accessibilityLabel="Finish color preview"
                    style={({ pressed }) => [styles.previewDone, pressed && styles.pressedGlass]}>
                    <Text style={styles.previewDoneText}>Done</Text>
                  </Pressable>
                </View>}
              </View>
            </View>

            <View style={[styles.sceneCopy, { left: narrow ? 19 : 26, right: narrow ? 19 : 26, bottom: narrow ? 54 : 56 }]}>
              <View style={styles.copyTopRow}>
                <View style={styles.copyMain}>
                  <View style={styles.kickerRow}>
                    <StarGlyph color="#ffd47c" size={11} />
                    <Text style={styles.kickerText} numberOfLines={previewActive ? 2 : 1}>{kicker}</Text>
                  </View>
                  <Text accessibilityRole="header" style={[styles.sceneTitle, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.02), letterSpacing: -titleSize * 0.022 }]}>
                    {copy.title}
                  </Text>
                  <Text style={[styles.sceneDesc, narrow && styles.sceneDescNarrow]}>{copy.description}</Text>
                </View>
                {showClock && (
                  <Text style={[styles.sceneClock, { fontSize: clockSize, lineHeight: Math.round(clockSize * 0.98) }]} accessible accessibilityLabel={formatClockTime(now)}>
                    {time}<Text style={styles.sceneClockPeriod}> {period}</Text>
                  </Text>
                )}
              </View>
              {!previewActive && (
                <View style={styles.nextPill}>
                  <Icon name="clock" color={accent} size={13} />
                  <Text style={styles.nextText}>{next}</Text>
                  {countdown && <Text style={[styles.countdown, { color: accent }]}>· {countdown}</Text>}
                </View>
              )}
            </View>
          </View>

          <View style={[styles.sheet, compact ? styles.sheetCompact : styles.sheetWide]}>
            {!compact && <Bookmark />}
            <PaperGrain />
            <View style={compact ? styles.routineCompact : styles.routineWide}>
              <View style={styles.sheetHead}>
                <Text style={styles.sheetTitle}>Tonight’s story{!narrow && <Text style={styles.sheetSub}> {storySubtitle}</Text>}</Text>
                <View style={styles.tag}><Text style={styles.tagText}>{tagLabel}</Text></View>
              </View>
              <View style={styles.steps} accessibilityRole="group" accessibilityLabel="Tonight’s routine">
                {visibleRoutes.map((row, index) => {
                  const [hour, minute] = schedule.nightSchedule[row.field].split(':').map(Number);
                  const timeLabel = formatClockTime(new Date(2000, 0, 15, hour, minute));
                  const selected = row.stage === stage;
                  const rowCopy = STAGE_COPY[row.stage];
                  const rowAccent = palette[`--${row.stage}-accent`];
                  return (
                    <Pressable key={row.stage} onPress={() => previewSelect(row.stage)} accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${rowCopy.short}, ${rowCopy.toddlerCue}, ${timeLabel}${selected ? ', shown now' : ''}. Preview this color.`}
                      style={({ pressed }) => [styles.step, pressed && styles.pressedStep]}>
                      {index < visibleRoutes.length - 1 && <View pointerEvents="none" style={styles.stepLine} />}
                      <View style={[styles.stepRing, selected && styles.stepRingActive]}>
                        <View style={[styles.stepDisc, { backgroundColor: selected ? rowAccent : row.soft, borderColor: selected ? storybook.ink : 'rgba(42, 24, 32, 0.18)' }]}>
                          <StageGlyph stage={row.stage} size={narrow ? 18 : 20} />
                        </View>
                      </View>
                      <Text style={[styles.stepName, narrow && styles.stepNameNarrow]} numberOfLines={1}>{rowCopy.short}</Text>
                      <Text style={[styles.stepTime, selected && styles.stepTimeActive]} numberOfLines={1}>{timeLabel}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={[styles.go, compact ? styles.goCompact : styles.goWide]}>
              <Pressable onPress={start} accessibilityRole="button" accessibilityLabel={session ? 'Return to clock' : 'Start bedtime clock'}
                style={({ pressed }) => [styles.startButton, pressed && styles.startButtonPressed]}>
                <View style={styles.startPlay}><Icon name="play" color={storybook.paper} size={10} /></View>
                <Text style={styles.startText}>{session ? 'Return to clock' : 'Start bedtime clock'}</Text>
              </Pressable>
              <View style={styles.quickRow}>
                <Text style={styles.quickLabel}>Quick nap</Text>
                {QUICK_NAPS.map(minutes => (
                  <Pressable key={minutes} onPress={() => startNap(minutes)} hitSlop={6} accessibilityRole="button"
                    accessibilityLabel={`Start a ${minutes} minute nap`}
                    style={({ pressed }) => [styles.napChip, pressed && styles.napChipPressed]}>
                    <Text style={styles.napChipText}>{minutes}m</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        </View>

        <View style={styles.underShell}>
          {sound.resume && (
            <Pressable onPress={sound.resume} hitSlop={2} accessibilityRole="button" style={({ pressed }) => [styles.resumeButton, pressed && styles.pressedGlass]}>
              <Icon name="sound" color={storybook.paper} size={14} />
              <Text style={styles.resumeText}>Resume sound</Text>
            </Pressable>
          )}
          <Text style={styles.underText}>{session ? wake : 'Keep this screen open on the bedside table.'}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  page: { paddingBottom: 24 },
  frame: { width: '100%', maxWidth: 860, alignSelf: 'center' },
  shell: { width: '100%', overflow: 'hidden', borderRadius: 26, backgroundColor: storybook.night,
    boxShadow: '0 28px 60px rgba(0, 0, 0, 0.45)', elevation: 10 },
  header: { paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', columnGap: 8, flexShrink: 1 },
  wordmark: { fontFamily: theme.serif, fontSize: 25, lineHeight: 28, letterSpacing: -0.4, color: storybook.paper },
  wordmarkDot: { color: '#ff9c89' },
  tools: { flexDirection: 'row', alignItems: 'center', columnGap: 8, flexShrink: 0 },
  soundButton: { position: 'relative', width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(251, 240, 223, 0.17)',
    backgroundColor: 'rgba(251, 240, 223, 0.04)', alignItems: 'center', justifyContent: 'center' },
  soundDot: { position: 'absolute', top: 7, right: 8, width: 5, height: 5, borderRadius: 3, backgroundColor: '#ff9c89',
    boxShadow: '0 0 6px #ff9c89' },
  settingsButton: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(251, 240, 223, 0.17)',
    backgroundColor: 'rgba(251, 240, 223, 0.04)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 7 },
  settingsButtonNarrow: { width: 36, paddingHorizontal: 0 },
  settingsText: { color: '#dccabb', fontFamily: storybook.sans, fontSize: 12.5, fontWeight: '600', lineHeight: 16 },
  pressedGlass: { backgroundColor: 'rgba(251, 240, 223, 0.13)' },
  pressedSoft: { opacity: 0.65 },

  scene: { position: 'relative', overflow: 'hidden', backgroundColor: '#341522' },
  sceneTop: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', columnGap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', columnGap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999,
    borderWidth: 1, borderColor: storybook.glassBorder, backgroundColor: storybook.glass, flexShrink: 1, minWidth: 0 },
  badgeDot: { width: 6, height: 6, borderRadius: 3, boxShadow: '0 0 8px #ff9c89' },
  badgeText: { fontFamily: storybook.sans, fontSize: 10, fontWeight: '800', letterSpacing: 1.3, lineHeight: 13, flexShrink: 1 },
  sceneTools: { flexDirection: 'row', alignItems: 'center', columnGap: 6, flexShrink: 0 },
  tryPill: { flexDirection: 'row', alignItems: 'center', columnGap: 1, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 999,
    borderWidth: 1, borderColor: storybook.glassBorder, backgroundColor: 'rgba(20, 9, 17, 0.5)' },
  tryLabel: { marginRight: 3, fontFamily: storybook.sans, fontSize: 10.5, fontWeight: '600', lineHeight: 14, color: 'rgba(251, 240, 223, 0.8)' },
  swatchButton: { width: 23, height: 23, borderRadius: 12, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatchDot: { width: 13, height: 13, borderRadius: 7, borderWidth: 1.5, borderColor: 'rgba(255, 255, 255, 0.45)' },
  previewTools: { flexDirection: 'row', alignItems: 'center', columnGap: 2, padding: 3, borderRadius: 999, borderWidth: 1,
    borderColor: storybook.glassBorder, backgroundColor: 'rgba(20, 9, 17, 0.55)' },
  previewIconButton: { width: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  previewDone: { height: 27, paddingHorizontal: 8, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(251, 240, 223, 0.14)' },
  previewDoneText: { color: storybook.paper, fontFamily: storybook.sans, fontSize: 11, fontWeight: '800', lineHeight: 14 },

  sceneCopy: { position: 'absolute', zIndex: 2 },
  copyTopRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 10 },
  copyMain: { flex: 1, minWidth: 0 },
  kickerRow: { flexDirection: 'row', alignItems: 'center', columnGap: 6, marginBottom: 7 },
  kickerText: { flexShrink: 1, fontFamily: storybook.sans, fontSize: 9, fontWeight: '800', letterSpacing: 1.5, lineHeight: 13, color: 'rgba(255, 247, 232, 0.76)',
    textTransform: 'uppercase', textShadowColor: 'rgba(20, 7, 15, 0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 },
  sceneTitle: { fontFamily: theme.serif, fontWeight: '500', color: storybook.sceneInk,
    textShadowColor: 'rgba(20, 7, 15, 0.55)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 14 },
  sceneDesc: { marginTop: 7, fontFamily: storybook.sans, fontSize: 14, lineHeight: 20, color: 'rgba(255, 247, 232, 0.88)',
    textShadowColor: 'rgba(20, 7, 15, 0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 10 },
  sceneDescNarrow: { fontSize: 13, lineHeight: 18 },
  sceneClock: { flexShrink: 0, fontFamily: theme.serif, fontWeight: '500', color: storybook.sceneInk, fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(20, 7, 15, 0.55)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 14 },
  sceneClockPeriod: { fontFamily: storybook.sans, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: 'rgba(255, 247, 232, 0.72)' },
  nextPill: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignSelf: 'flex-start', columnGap: 5, rowGap: 2,
    marginTop: 9, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 19, borderWidth: 1, borderColor: storybook.glassBorder,
    backgroundColor: storybook.glass, maxWidth: '100%' },
  nextText: { flexShrink: 1, fontFamily: storybook.sans, fontSize: 11.5, lineHeight: 16, color: 'rgba(255, 247, 232, 0.86)' },
  countdown: { fontFamily: storybook.sans, fontSize: 11.5, lineHeight: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },

  sheet: { position: 'relative', zIndex: 3, marginTop: -36, borderRadius: 25, backgroundColor: storybook.paper,
    paddingTop: 16, paddingBottom: 17, boxShadow: '0 -12px 34px rgba(15, 6, 13, 0.28)', elevation: 12 },
  sheetWide: { flexDirection: 'row', alignItems: 'center', columnGap: 18, paddingHorizontal: 18, marginHorizontal: 14, marginBottom: 14 },
  sheetCompact: { flexDirection: 'column', alignItems: 'stretch', rowGap: 13, paddingHorizontal: 15, paddingTop: 15,
    marginHorizontal: 11, marginBottom: 11 },
  grain: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 25, overflow: 'hidden' },
  bookmark: { position: 'absolute', top: -10, left: '58%', zIndex: 4 },
  routineWide: { flex: 1.2, minWidth: 0 },
  routineCompact: { width: '100%' },
  goWide: { flex: 0.8, minWidth: 0 },
  goCompact: { width: '100%' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 },
  sheetTitle: { flexShrink: 1, fontFamily: theme.serif, fontSize: 18, fontWeight: '600', lineHeight: 22, letterSpacing: -0.2, color: storybook.ink },
  sheetSub: { fontFamily: theme.serif, fontStyle: 'italic', fontWeight: '400', fontSize: 12.5, letterSpacing: 0, color: 'rgba(42, 24, 32, 0.56)' },
  tag: { flexShrink: 0, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(42, 24, 32, 0.075)' },
  tagText: { fontFamily: storybook.sans, fontSize: 9, fontWeight: '800', letterSpacing: 0.9, lineHeight: 12, color: 'rgba(42, 24, 32, 0.64)' },
  steps: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 10 },
  step: { flex: 1, minWidth: 0, position: 'relative', alignItems: 'flex-start', paddingRight: 6 },
  pressedStep: { opacity: 0.66 },
  stepLine: { position: 'absolute', top: 21, left: 43, right: -2, borderTopWidth: 2, borderStyle: 'dotted', borderColor: 'rgba(42, 24, 32, 0.22)' },
  stepRing: { width: 43, height: 43, borderRadius: 22, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  stepRingActive: { borderColor: storybook.ink },
  stepDisc: { width: 35, height: 35, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepName: { marginTop: 3, fontFamily: storybook.sans, fontSize: 12.5, fontWeight: '800', lineHeight: 15, letterSpacing: -0.1, color: storybook.ink },
  stepNameNarrow: { fontSize: 12 },
  stepTime: { marginTop: 1, fontFamily: storybook.sans, fontSize: 10.5, lineHeight: 14, color: 'rgba(42, 24, 32, 0.62)', fontVariant: ['tabular-nums'] },
  stepTimeActive: { fontWeight: '700', color: 'rgba(42, 24, 32, 0.82)' },
  go: { flexDirection: 'column', rowGap: 8 },
  startButton: { width: '100%', minHeight: 47, paddingHorizontal: 12, borderRadius: 15, backgroundColor: storybook.ink,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 9, boxShadow: '0 3px 0 rgba(42, 24, 32, 0.22)' },
  startButtonPressed: { opacity: 0.82 },
  startPlay: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(251, 240, 223, 0.16)' },
  startText: { flexShrink: 1, fontFamily: storybook.sans, fontSize: 13, fontWeight: '800', lineHeight: 17, letterSpacing: -0.05, color: storybook.paper, textAlign: 'center' },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 5, rowGap: 5 },
  quickLabel: { marginRight: 2, fontFamily: storybook.sans, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.95, lineHeight: 13,
    textTransform: 'uppercase', color: 'rgba(42, 24, 32, 0.54)' },
  napChip: { minHeight: 30, paddingHorizontal: 9, borderRadius: 15, borderWidth: 1, borderColor: 'rgba(42, 24, 32, 0.18)',
    backgroundColor: 'rgba(255, 255, 255, 0.38)', alignItems: 'center', justifyContent: 'center' },
  napChipPressed: { backgroundColor: '#fff' },
  napChipText: { fontFamily: storybook.sans, fontSize: 11, fontWeight: '700', lineHeight: 14, color: storybook.ink },

  underShell: { marginTop: 14, paddingHorizontal: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    justifyContent: 'center', columnGap: 14, rowGap: 8 },
  underText: { flexShrink: 1, fontFamily: storybook.sans, fontSize: 12, lineHeight: 18, textAlign: 'center', color: 'rgba(251, 240, 223, 0.56)' },
  resumeButton: { minHeight: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: storybook.glassBorder,
    backgroundColor: 'rgba(251, 240, 223, 0.05)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 6 },
  resumeText: { fontFamily: storybook.sans, fontSize: 12, fontWeight: '700', lineHeight: 16, color: storybook.paper },
});
