import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { nightlightTempLabel, type Palette } from '../domain/colors.ts';
import { getPixelShiftBounds, getPixelShiftOffset } from '../domain/pixel-shift.ts';
import type { Nightlight, Stage } from '../domain/schedule.ts';
import { HoldLockButton } from './HoldLockButton.tsx';
import { Horizon, signalColor } from './Horizon.tsx';
import { Icon } from './Illustrations.tsx';
import { STAGE_COPY, ui } from './theme.ts';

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

/**
 * The bedside screen. The child only needs the picture: moon, peeking sun or
 * full sun. Everything for parents is small and faint so the room stays dark.
 * When OLED pixel shift is enabled, both the sky elements and parent chrome
 * drift gently within reserved safe bounds to protect OLED panels overnight.
 */
export function ClockPanel({ stage, now, palette, brightness, nightlight, showClock, oledPixelShift = true, morningChimeEnabled = false,
  next, countdown, caption, session }: {
  stage: Stage; now: Date; palette: Palette; brightness: number; nightlight: Nightlight; horizontal?: boolean;
  showClock: boolean; oledPixelShift?: boolean; morningChimeEnabled?: boolean;
  next: string; countdown: string | null; caption: string; session: SessionControls;
}) {
  const { width, height } = useWindowDimensions();
  const short = Math.min(width, height) < 500;
  const color = signalColor(palette, stage);
  const copy = STAGE_COPY[stage];
  const chromeOpacity = 1 - ((100 - brightness) / 100) * .45;

  const bounds = getPixelShiftBounds(short);
  const shift = getPixelShiftOffset(now.getTime(), { enabled: oledPixelShift, ...bounds });
  const [shiftX] = useState(() => new Animated.Value(shift.x));
  const [shiftY] = useState(() => new Animated.Value(shift.y));

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const easing = Easing.inOut(Easing.quad);
    Animated.parallel([
      Animated.timing(shiftX, { toValue: shift.x, duration: 1200, easing, useNativeDriver }),
      Animated.timing(shiftY, { toValue: shift.y, duration: 1200, easing, useNativeDriver }),
    ]).start();
  }, [shift.x, shift.y, shiftX, shiftY]);

  const insetX = oledPixelShift ? bounds.maxX : 0;
  const insetY = oledPixelShift ? bounds.maxY : 0;

  return (
    <View style={styles.session}>
      <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image"
        accessibilityLabel={`${copy.label.replace(' · ', ', ')}. ${copy.title}. ${copy.description}`}>
        <Horizon stage={stage} palette={palette} brightness={brightness} nightlight={nightlight} pixelShift={shift} />
      </View>

      <SafeAreaView style={[styles.safe, { opacity: chromeOpacity, paddingHorizontal: insetX, paddingVertical: insetY }]} pointerEvents="box-none">
        <Animated.View style={[styles.drift, { transform: [{ translateX: shiftX }, { translateY: shiftY }] }]} pointerEvents="box-none">
          <View style={[styles.top, { paddingHorizontal: short ? 14 : 22, paddingTop: short ? 8 : 14 }]} pointerEvents="box-none">
            {showClock ? (
              <Text style={[styles.clock, { fontSize: short ? 18 : 22 }]} accessibilityLabel={`Time ${formatClockTime(now)}`}>{formatClockTime(now)}</Text>
            ) : <View />}
            <View style={styles.lock}>
              <HoldLockButton accent={color} openSettings={session.openSettings} promptHold={session.promptHold} />
            </View>
          </View>

          <View style={styles.spacer} pointerEvents="none" />

          <View style={[styles.footer, { paddingHorizontal: short ? 14 : 22, paddingBottom: short ? 8 : 14 }]} pointerEvents="box-none">
            {session.notice && <Text style={styles.notice} accessibilityLiveRegion="polite">{session.notice}</Text>}
            {session.resumeSound && (
              <Pressable accessibilityRole="button" onPress={session.resumeSound}
                style={({ pressed }) => [styles.resume, pressed && styles.resumePressed]}>
                <Icon name="sound" color={ui.paper} size={14} />
                <Text style={styles.resumeText}>Resume sound</Text>
              </Pressable>
            )}
            <View style={styles.whisper}>
              <Text style={styles.whisperText}>{next}{countdown ? ` · ${countdown}` : ''}</Text>
              <Text style={styles.whisperText}>{caption}</Text>
              <Text style={styles.whisperText} accessibilityLiveRegion="polite">{session.wake}</Text>
              <Text style={styles.whisperText}>{session.sound}</Text>
              {nightlight.enabled && <Text style={styles.whisperText}>Nightlight · {nightlightTempLabel(nightlight.temperature)} {nightlight.brightness}%</Text>}
              {morningChimeEnabled && <Text style={styles.whisperText}>Morning chime on</Text>}
              {oledPixelShift && <Text style={styles.whisperText}>OLED pixel shift</Text>}
            </View>
          </View>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const whisper = 'rgba(255, 244, 230, 0.34)';

const styles = StyleSheet.create({
  session: { flex: 1, backgroundColor: '#000' },
  safe: { flex: 1 },
  drift: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  clock: { fontFamily: ui.sans, fontWeight: '600', color: whisper, fontVariant: ['tabular-nums'], letterSpacing: -0.2 },
  lock: { opacity: 0.6, flexGrow: 1, flexShrink: 1, alignItems: 'flex-end' },
  spacer: { flex: 1 },
  footer: { alignItems: 'center', rowGap: 8 },
  notice: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(0, 0, 0, 0.7)',
    fontFamily: ui.sans, fontSize: 13, lineHeight: 18, color: 'rgba(255, 244, 230, 0.8)', textAlign: 'center' },
  resume: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255, 244, 230, 0.2)',
    backgroundColor: 'rgba(0, 0, 0, 0.5)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 6 },
  resumePressed: { backgroundColor: 'rgba(255, 244, 230, 0.12)' },
  resumeText: { fontFamily: ui.sans, fontSize: 12, fontWeight: '700', lineHeight: 16, color: ui.paper },
  whisper: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 2 },
  whisperText: { fontFamily: ui.sans, fontSize: 11, lineHeight: 16, color: whisper, textAlign: 'center' },
});
