import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import type { Palette } from '../domain/colors.ts';
import type { Stage } from '../domain/schedule.ts';
import { ColorDot, Dimmer } from './Controls.tsx';
import { HoldLockButton } from './HoldLockButton.tsx';
import { Icon } from './Illustrations.tsx';
import { SceneImage, SceneShade } from './Scene.tsx';
import { STAGE_COPY, storybook, theme } from './theme.ts';

export function formatClockTime(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

type SessionControls = {
  openSettings: () => void;
  promptHold: () => void;
  wake: string;
  sound: string;
  resumeSound?: () => void;
  notice: string | null;
};

export function ClockPanel({ stage, now, palette, brightness, horizontal, showClock, next, countdown, caption, session }: {
  stage: Stage; now: Date; palette: Palette; brightness: number; horizontal?: boolean;
  showClock: boolean; next: string; countdown: string | null; caption: string; session: SessionControls;
}) {
  const { width, height } = useWindowDimensions();
  const short = Math.min(width, height) < 640;
  const accent = palette[`--${stage}-accent`];
  const copy = STAGE_COPY[stage];
  const parts = showClock ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).formatToParts(now) : [];
  const time = parts.filter(part => part.type !== 'dayPeriod').map(part => part.value).join('').trim();
  const period = parts.find(part => part.type === 'dayPeriod')?.value;
  const titleSize = horizontal ? (short ? 44 : 72) : (short ? 40 : 52);
  const timeSize = horizontal ? (short ? 56 : 86) : (short ? 72 : 86);
  const horizontalPad = horizontal ? (short ? 24 : 56) : (short ? 20 : 30);

  return (
    <View style={styles.session}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        <SceneImage stage={stage} session />
      </View>
      <SceneShade variant="session" />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} bounces={false}>
        <SafeAreaView style={styles.safe}>
          <View style={[styles.inner, { paddingHorizontal: horizontalPad, paddingVertical: short ? 10 : 16 }]}>
            <View style={styles.top}>
              <View style={styles.badge}>
                <ColorDot color={accent} size={5} />
                <Text style={[styles.badgeText, { color: accent }]} numberOfLines={1}>{copy.label}</Text>
              </View>
              <HoldLockButton accent={accent} openSettings={session.openSettings} promptHold={session.promptHold} />
            </View>

            <View style={[styles.body, horizontal ? styles.bodyHorizontal : styles.bodyPortrait]}>
              <View style={styles.copy}>
                <View style={styles.kickerRow}>
                  <Svg width={12} height={12} viewBox="0 0 24 24" aria-hidden>
                    <Path d="M12 1.8c.7 5.3 4.1 8.7 9.4 9.4-5.3.7-8.7 4.1-9.4 9.4-.7-5.3-4.1-8.7-9.4-9.4 5.3-.7 8.7-4.1 9.4-9.4Z" fill="#ffd47c" />
                  </Svg>
                  <Text style={styles.kickerText}>Goodnight</Text>
                </View>
                <Text accessibilityRole="header" style={[styles.title, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.02), letterSpacing: -titleSize * 0.028 }]}>
                  {copy.title}
                </Text>
                <Text style={[styles.description, { fontSize: short ? 14.5 : 16.5, lineHeight: short ? 20 : 24 }]}>{copy.description}</Text>
                {showClock && (
                  <Text style={[styles.timeRow, { marginTop: short ? 8 : 14 }]} accessible accessibilityLabel={formatClockTime(now)}>
                    <Text style={[styles.time, { fontSize: timeSize, lineHeight: Math.round(timeSize * 0.95), letterSpacing: -timeSize * 0.038 }]}>{time}</Text>
                    {period && <Text style={[styles.period, { fontSize: short ? 10.5 : 12 }]}> {period}</Text>}
                  </Text>
                )}
                <View style={[styles.nextPill, { marginTop: short ? 10 : 14 }]}>
                  <Icon name="clock" color={accent} size={14} />
                  <Text style={styles.nextText}>{next}</Text>
                  {countdown && <Text style={[styles.countdown, { color: accent }]}>· {countdown}</Text>}
                </View>
              </View>
            </View>

            <View style={styles.footer}>
              {session.notice && <Text style={styles.notice} accessibilityLiveRegion="polite">{session.notice}</Text>}
              <View style={styles.whisper}>
                <View style={styles.captionRow}>
                  <ColorDot color={accent} size={5} />
                  <Text style={styles.footerText}>{caption}</Text>
                </View>
                <Text style={styles.footerText} accessibilityLiveRegion="polite">{session.wake}</Text>
                <Text style={styles.footerText}>{session.sound}</Text>
                {session.resumeSound && (
                  <Pressable accessibilityRole="button" onPress={session.resumeSound}
                    style={({ pressed }) => [styles.resume, pressed && styles.glassPressed]}>
                    <Icon name="sound" color={storybook.paper} size={14} />
                    <Text style={styles.resumeText}>Resume sound</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        </SafeAreaView>
      </ScrollView>

      <Dimmer brightness={brightness} />
    </View>
  );
}

const sans = storybook.sans;
const serif = theme.serif;
const sceneInk = storybook.sceneInk;
const textShadow = { textShadowColor: 'rgba(18, 7, 15, 0.58)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 14 };

const styles = StyleSheet.create({
  session: { flex: 1, backgroundColor: storybook.night },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  safe: { flexGrow: 1 },
  inner: { flexGrow: 1, width: '100%', maxWidth: 1220, alignSelf: 'center' },
  top: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', columnGap: 5, minHeight: 31, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 24,
    borderWidth: 1, borderColor: storybook.glassBorder, backgroundColor: storybook.glass, flexShrink: 1, minWidth: 0 },
  badgeText: { fontFamily: sans, fontSize: 10, fontWeight: '800', letterSpacing: 1.35, lineHeight: 13, flexShrink: 1, textTransform: 'uppercase' },
  body: { flexGrow: 1 },
  bodyPortrait: { justifyContent: 'flex-end', alignItems: 'flex-start', paddingVertical: 10 },
  bodyHorizontal: { justifyContent: 'center', alignItems: 'flex-start', paddingVertical: 6 },
  copy: { width: '100%', maxWidth: 560, alignItems: 'flex-start' },
  kickerRow: { flexDirection: 'row', alignItems: 'center', columnGap: 6, marginBottom: 8 },
  kickerText: { fontFamily: sans, fontSize: 9.5, fontWeight: '800', letterSpacing: 1.9, lineHeight: 13, textTransform: 'uppercase',
    color: 'rgba(255, 247, 232, 0.68)', textShadowColor: 'rgba(18, 7, 15, 0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 9 },
  title: { fontFamily: serif, fontWeight: '500', color: sceneInk, ...textShadow },
  description: { marginTop: 8, fontFamily: sans, color: 'rgba(255, 247, 232, 0.86)', maxWidth: 440,
    textShadowColor: 'rgba(18, 7, 15, 0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 10 },
  timeRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' },
  time: { fontFamily: serif, fontWeight: '500', color: sceneInk, fontVariant: ['tabular-nums'], ...textShadow },
  period: { fontFamily: sans, fontWeight: '800', letterSpacing: 1.4, color: 'rgba(255, 247, 232, 0.72)', textShadowColor: 'rgba(18, 7, 15, 0.5)',
    textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 9 },
  nextPill: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignSelf: 'flex-start', columnGap: 6, rowGap: 3,
    maxWidth: '100%', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: storybook.glassBorder, backgroundColor: storybook.glass },
  nextText: { flexShrink: 1, fontFamily: sans, fontSize: 12.5, lineHeight: 17, color: 'rgba(255, 247, 232, 0.88)' },
  countdown: { fontFamily: sans, fontSize: 12.5, lineHeight: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  footer: { rowGap: 6 },
  notice: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(16, 8, 15, 0.72)',
    fontFamily: sans, fontSize: 13, lineHeight: 18, color: sceneInk, textAlign: 'center' },
  whisper: { minHeight: 34, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(251, 240, 223, 0.18)',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  captionRow: { flexDirection: 'row', alignItems: 'center', columnGap: 2, flexShrink: 1 },
  footerText: { flexShrink: 1, fontFamily: sans, fontSize: 11, lineHeight: 16, color: 'rgba(255, 247, 232, 0.7)', textAlign: 'center' },
  resume: { minHeight: 44, paddingHorizontal: 11, borderRadius: 22, borderWidth: 1, borderColor: storybook.glassBorder, backgroundColor: storybook.glass,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 6 },
  resumeText: { fontFamily: sans, fontSize: 12, fontWeight: '700', lineHeight: 16, color: storybook.paper },
  glassPressed: { backgroundColor: theme.surfacePressed },
});
