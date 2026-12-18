import type { CSSProperties } from 'react';
import type { RangeInputProps } from './RangeInput.tsx';
import { theme } from './theme.ts';

const track = 'height:6px;border-radius:999px;background:var(--little-light-track);';
const thumb = `width:20px;height:20px;border-radius:50%;border:1px solid ${theme.accentInk};background:var(--little-light-thumb);`;
const sliderStyles = `
  .little-light-range::-webkit-slider-runnable-track { ${track} }
  .little-light-range::-moz-range-track { ${track} }
  .little-light-range::-webkit-slider-thumb { -webkit-appearance:none;appearance:none;margin-top:-7px;${thumb} }
  .little-light-range::-moz-range-thumb { ${thumb} }
  @media (forced-colors: active) { .little-light-range { appearance:auto !important; } }
`;

export function RangeInput({ label, value, min, max, step, hint, valueText, trackGradient, thumbColor, onValueChange }: RangeInputProps) {
  const percent = ((value - min) / (max - min)) * 100;
  const accent = thumbColor ?? theme.accent;
  const style: CSSProperties & { '--little-light-track': string; '--little-light-thumb': string } = {
    width: '100%', height: 44, margin: 0, appearance: 'none', WebkitAppearance: 'none', background: 'transparent', colorScheme: 'dark',
    accentColor: accent, cursor: 'pointer',
    '--little-light-track': trackGradient ?? `linear-gradient(to right, ${accent} ${percent}%, ${theme.line} ${percent}%)`,
    '--little-light-thumb': accent,
  };
  return <>
    <style>{sliderStyles}</style>
    <input className="little-light-range" type="range" aria-label={label} aria-description={hint} aria-valuetext={valueText ?? value + '%'}
      value={value} min={min} max={max} step={step} onChange={event => onValueChange(event.currentTarget.valueAsNumber)} style={style} />
  </>;
}
