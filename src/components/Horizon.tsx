import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Palette } from '../domain/colors.ts';
import type { Stage } from '../domain/schedule.ts';
import { useSvgId } from './Illustrations.tsx';

const SIGNAL = { sleep: '--red', quiet: '--yellow', rise: '--green' } as const satisfies Record<Stage, keyof Palette>;
/** How far each layer is pulled toward black. The sky stays mostly black so the room stays dark. */
const SHADE = {
  sleep: { sky: .8, back: .87, front: .95 },
  quiet: { sky: .74, back: .84, front: .94 },
  rise: { sky: .76, back: .66, front: .83 },
} as const satisfies Record<Stage, { sky: number; back: number; front: number }>;
const STARS = [[.18, .14, 1], [.35, .32, .8], [.85, .12, .9], [.14, .46, .7], [.9, .5, .9], [.5, .09, .7], [.06, .66, .6]] as const;

export function signalColor(palette: Palette, stage: Stage): string {
  return palette[SIGNAL[stage]];
}

/** The nearest hill's colour, so content can sit below the art without a seam. */
export function groundColor(palette: Palette, stage: Stage): string {
  return shade(signalColor(palette, stage), SHADE[stage].front);
}

export function shade(hex: string, amount: number): string {
  const channels = [1, 3, 5].map(offset => Math.round(parseInt(hex.slice(offset, offset + 2), 16) * (1 - amount)));
  return `#${channels.map(value => value.toString(16).padStart(2, '0')).join('')}`;
}

function crescent(cx: number, cy: number, r: number): string {
  // The moon is the outer disc minus an offset disc. A path keeps it free of masks.
  const dx = r * .48, dy = -r * .32, inner = r * .82;
  const d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
  const a = (r * r - inner * inner + d * d) / (2 * d), h = Math.sqrt(r * r - a * a);
  const px = cx + a * ux, py = cy + a * uy;
  const p1 = [px - h * uy, py + h * ux], p2 = [px + h * uy, py - h * ux];
  return `M${p1[0]} ${p1[1]} A${r} ${r} 0 1 1 ${p2[0]} ${p2[1]} A${inner} ${inner} 0 ${a > d ? 1 : 0} 0 ${p1[0]} ${p1[1]} Z`;
}

function Rays({ cx, cy, r, color, angles, weight }: { cx: number; cy: number; r: number; color: string; angles: readonly number[]; weight: number }) {
  return <>{angles.map(angle => {
    const rad = angle * Math.PI / 180, x = Math.cos(rad), y = Math.sin(rad);
    return <Line key={angle} x1={cx + x * r * 1.35} y1={cy + y * r * 1.35} x2={cx + x * r * 1.72} y2={cy + y * r * 1.72}
      stroke={color} strokeWidth={r * weight} strokeLinecap="round" />;
  })}</>;
}

function hills(w: number, h: number, base: number, rise: number, peak: number) {
  return `M0 ${base} Q${w * peak} ${base - h * rise} ${w * peak * 2} ${base - h * rise * .35} T${w} ${base - h * rise * .5} L${w} ${h} L0 ${h} Z`;
}

/** Three dark cutout strokes so toddlers can read sleep -> peek -> awake with zero extra light. */
function Face({ stage, cx, cy, r, color }: { stage: Stage; cx: number; cy: number; r: number; color: string }) {
  const ink = shade(color, .72);
  if (stage === 'sleep') {
    const fx = cx - r * .36, fy = cy + r * .31;
    const rad = 28 * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const pt = (x: number, y: number) => `${fx + x * cos - y * sin} ${fy + x * sin + y * cos}`;
    const arc = (x1: number, y1: number, mx: number, my: number, x2: number, y2: number) =>
      `M${pt(x1, y1)} Q${pt(mx, my)} ${pt(x2, y2)}`;
    return (
      <G fill="none" stroke={ink} strokeWidth={r * .08} strokeLinecap="round">
        <Path d={arc(-r * .27, -r * .03, -r * .18, r * .07, -r * .09, -r * .03)} />
        <Path d={arc(r * .09, -r * .03, r * .18, r * .07, r * .27, -r * .03)} />
        <Path d={arc(-r * .075, r * .14, 0, r * .215, r * .075, r * .14)} />
      </G>
    );
  }
  if (stage === 'quiet') {
    const fy = cy - r * .54;
    return (
      <G fill="none" stroke={ink} strokeWidth={r * .072} strokeLinecap="round">
        <Path d={`M${cx - r * .33} ${fy - r * .01} q${r * .095} ${-r * .10} ${r * .19} 0`} />
        <Path d={`M${cx + r * .14} ${fy - r * .01} q${r * .095} ${-r * .10} ${r * .19} 0`} />
        <Path d={`M${cx - r * .10} ${fy + r * .14} q${r * .10} ${r * .085} ${r * .20} 0`} />
      </G>
    );
  }
  return (
    <G>
      <Circle cx={cx - r * .30} cy={cy - r * .10} r={r * .085} fill={ink} />
      <Circle cx={cx + r * .30} cy={cy - r * .10} r={r * .085} fill={ink} />
      <Path d={`M${cx - r * .24} ${cy + r * .14} q${r * .24} ${r * .24} ${r * .48} 0`}
        fill="none" stroke={ink} strokeWidth={r * .095} strokeLinecap="round" />
    </G>
  );
}

/** The scene drawn at a fixed size. Exported for the small parent preview. */
export const HorizonArt = memo(function HorizonArt({ stage, palette, width: w, height: h }: {
  stage: Stage; palette: Palette; width: number; height: number;
}) {
  const sky = useSvgId('horizon-sky');
  const halo = useSvgId('horizon-glow');
  const color = signalColor(palette, stage);
  const tint = SHADE[stage];
  const landscape = w > h * 1.15;
  const unit = Math.min(w, h * .62);
  const backBase = h * (landscape ? .74 : .71);
  const frontBase = h * (landscape ? .87 : .81);

  let body = null;
  let glow = { cx: w / 2, cy: h / 2, r: 0, opacity: .4 };
  if (stage === 'sleep') {
    const r = unit * .19, cx = w * (landscape ? .64 : .62), cy = h * (landscape ? .34 : .3);
    glow = { cx, cy, r: r * 2.7, opacity: .34 };
    body = <>
      <Path d={crescent(cx, cy, r)} fill={color} />
      <Face stage="sleep" cx={cx} cy={cy} r={r} color={color} />
      {STARS.map(([x, y, size]) => <Circle key={`${x}-${y}`} cx={w * x} cy={backBase * y * 1.2} r={Math.max(1.2, unit * .009 * size)} fill={color} fillOpacity={.55} />)}
    </>;
  } else if (stage === 'quiet') {
    const r = unit * .27, cx = w / 2, cy = backBase + r * .05;
    glow = { cx, cy, r: r * 2.8, opacity: .42 };
    body = <>
      <Circle cx={cx} cy={cy} r={r} fill={color} />
      <Rays cx={cx} cy={cy} r={r} color={color} angles={[-155, -125, -90, -55, -25]} weight={.12} />
      <Face stage="quiet" cx={cx} cy={cy} r={r} color={color} />
    </>;
  } else {
    const r = unit * .2, cx = w / 2, cy = h * (landscape ? .36 : .34);
    glow = { cx, cy, r: r * 3.1, opacity: .4 };
    body = <>
      <Circle cx={cx} cy={cy} r={r} fill={color} />
      <Rays cx={cx} cy={cy} r={r} color={color} angles={[0, 45, 90, 135, 180, 225, 270, 315]} weight={.16} />
      <Face stage="rise" cx={cx} cy={cy} r={r} color={color} />
    </>;
  }

  return (
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <Defs>
        <LinearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000" />
          <Stop offset=".35" stopColor={shade(color, .97)} />
          <Stop offset="1" stopColor={shade(color, tint.sky)} />
        </LinearGradient>
        <RadialGradient id={halo} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={glow.opacity} />
          <Stop offset=".45" stopColor={color} stopOpacity={glow.opacity * .35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={w} height={h} fill={`url(#${sky})`} />
      <Circle cx={glow.cx} cy={glow.cy} r={glow.r} fill={`url(#${halo})`} />
      <G>{body}</G>
      <Path d={hills(w, h, backBase, .075, .25)} fill={shade(color, tint.back)} />
      <Path d={hills(w, h, frontBase, .08, .3)} fill={shade(color, tint.front)} />
    </Svg>
  );
});

/**
 * Full-bleed horizon that fills its parent. Stage changes cross-fade slowly so
 * a sleeping child isn't woken by a sudden jump in light.
 */
export function Horizon({ stage, palette, fade = 1600 }: { stage: Stage; palette: Palette; fade?: number }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [previous, setPrevious] = useState<Stage | null>(null);
  const shown = useRef(stage);
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (shown.current === stage) return;
    setPrevious(shown.current);
    shown.current = stage;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: fade, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' })
      .start(({ finished }) => { if (finished) setPrevious(null); });
  }, [stage, fade, opacity]);

  function layout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setSize(current => current && current.width === width && current.height === height ? current : { width, height });
  }

  return (
    <View style={StyleSheet.absoluteFill} onLayout={layout} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
      {size && previous && <View style={StyleSheet.absoluteFill}><HorizonArt stage={previous} palette={palette} {...size} /></View>}
      {size && <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}><HorizonArt stage={stage} palette={palette} {...size} /></Animated.View>}
    </View>
  );
}
