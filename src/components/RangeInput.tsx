import Slider from '@react-native-community/slider';
import { StyleSheet } from 'react-native';
import { theme } from './theme.ts';

export type RangeInputProps = {
  label: string; value: number; min: number; max: number; step: number; hint?: string;
  valueText?: string; trackGradient?: string; thumbColor?: string;
  onValueChange: (value: number) => void;
};

export function RangeInput({ label, value, min, max, step, hint, thumbColor, onValueChange }: RangeInputProps) {
  const accent = thumbColor ?? theme.accent;
  return <Slider accessibilityLabel={label} accessibilityHint={hint} value={value}
    minimumValue={min} maximumValue={max} step={step} onValueChange={onValueChange}
    minimumTrackTintColor={accent} maximumTrackTintColor={theme.line} thumbTintColor={accent} style={styles.slider} />;
}

const styles = StyleSheet.create({ slider: { width: '100%', height: 44 } });
