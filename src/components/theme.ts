import { Platform } from 'react-native';
import type { Palette } from '../domain/colors.ts';
import type { Stage } from '../domain/schedule.ts';

export const theme = {
  canvas: '#150b13',
  surface: '#231521',
  surfaceElevated: '#2e1d2c',
  surfacePressed: '#3a2537',
  ink: '#fbf0df',
  muted: '#c9b8ab',
  subtle: '#98867d',
  line: '#3b2c3a',
  accent: '#ff8f7d',
  accentInk: '#2a1820',
  accentSoft: '#3a2028',
  danger: '#e57368',
  dangerBg: '#361f22',
  dangerBorder: '#5e3136',
  serif: Platform.select({
    ios: 'Georgia',
    android: 'serif',
    web: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif',
    default: 'serif',
  }) as string,
};

/** The warm paper-and-ink palette used by the storybook home and bedside clock. */
export const storybook = {
  night: '#1c0f1b',
  nightDeep: '#150b13',
  markBg: '#321b2b',
  paper: '#fbf0df',
  ink: '#2a1820',
  sceneInk: '#fff7e8',
  ribbon: '#e86f62',
  coral: '#ff8f7d',
  glass: 'rgba(20, 9, 17, 0.58)',
  glassBorder: 'rgba(251, 240, 223, 0.21)',
  sans: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    web: 'ui-rounded, "SF Pro Rounded", "Avenir Next", "Segoe UI", sans-serif',
    default: 'System',
  }) as string,
};

export const STAGE_COPY = {
  sleep: { label: 'RED · SLEEP', short: 'Sleep', toddlerCue: 'Stay in bed', title: 'Time to sleep', description: 'Snuggle up and rest.', next: 'Sleep time' },
  quiet: { label: 'YELLOW · QUIET', short: 'Quiet time', toddlerCue: 'Play quietly', title: 'Quiet time', description: 'You can play quietly in your room.', next: 'Quiet time' },
  rise: { label: 'GREEN · GET UP', short: 'Wake up', toddlerCue: 'Okay to get up', title: 'Time to get up!', description: 'Good morning! You can come out now.', next: 'Time to get up' },
} as const satisfies Record<Stage, { label: string; short: string; toddlerCue: string; title: string; description: string; next: string }>;

export const CUES = {
  sleep: { color: 'Red', title: 'Sleep', swatch: '--red', chip: '#321c1f' },
  quiet: { color: 'Yellow', title: 'Stay cozy', swatch: '--yellow', chip: '#332b18' },
  rise: { color: 'Green', title: 'Get up', swatch: '--green', chip: '#1b2e22' },
} as const satisfies Record<Stage, { color: string; title: string; swatch: keyof Palette; chip: string }>;
