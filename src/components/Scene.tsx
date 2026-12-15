import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Stage } from '../domain/schedule.ts';
import { useSvgId } from './Illustrations.tsx';

const SCENE_IMAGES: Record<Stage, number> = {
  sleep: require('../../assets/scenes/sleep.webp'),
  quiet: require('../../assets/scenes/quiet.webp'),
  rise: require('../../assets/scenes/rise.webp'),
};

/** Full-bleed storybook scene art. Decorative; the surrounding copy carries meaning. */
export function SceneImage({ stage, session = false }: { stage: Stage; session?: boolean }) {
  return <Image source={SCENE_IMAGES[stage]} style={StyleSheet.absoluteFill} contentFit="cover"
    contentPosition={session ? { top: '42%', left: '52%' } : { top: '43%', left: '50%' }}
    transition={450} cachePolicy="memory-disk" accessible={false} />;
}

const CARD_STOPS = [[0, .52], [.24, .04], [.38, .08], [.56, .34], [.72, .62], [.86, .84], [1, .92]] as const;
const SESSION_STOPS = [[0, .58], [.16, .18], [.32, 0], [.48, .22], [.64, .6], [.82, .88], [1, .97]] as const;

/** Darkening wash that keeps scene text legible without hiding the illustration. */
export function SceneShade({ variant = 'card' }: { variant?: 'card' | 'session' }) {
  const id = useSvgId('scene-shade');
  const stops = variant === 'session' ? SESSION_STOPS : CARD_STOPS;
  return (
    <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
            {stops.map(([offset, opacity]) => <Stop key={offset} offset={offset} stopColor="#150811" stopOpacity={opacity} />)}
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
