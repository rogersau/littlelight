import { Platform } from 'react-native';
import type { Palette } from '../domain/colors.ts';
import type { Stage } from '../domain/schedule.ts';

export const theme = {
  canvas: '#0c0a0b',
  surface: '#151214',
  surfaceElevated: '#1d191b',
  surfacePressed: '#272124',
  ink: '#f2e9de',
  muted: '#b3a79c',
  subtle: '#857a70',
  line: '#2a2326',
  accent: '#e9b26b',
  accentInk: '#1b130a',
  accentSoft: '#2a2015',
  danger: '#e57368',
  dangerBg: '#2e1a1b',
  dangerBorder: '#5e3136',
  serif: Platform.select({
    ios: 'Georgia',
    android: 'serif',
    web: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif',
    default: 'serif',
  }) as string,
};

/** Parent-screen tokens for the Horizon look: near-black, warm ink, one soft light button. */
export const ui = {
  card: '#141113',
  cardBorder: '#221d1f',
  paper: '#f2e9de',
  muted: '#a39789',
  faint: '#6f655d',
  button: '#efe3d0',
  buttonInk: '#17120e',
  glass: 'rgba(0, 0, 0, 0.5)',
  glassBorder: 'rgba(242, 233, 222, 0.16)',
  sans: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    web: 'ui-rounded, "SF Pro Rounded", "Avenir Next", "Segoe UI", sans-serif',
    default: 'System',
  }) as string,
};

export const STAGE_COPY = {
  sleep: { label: 'RED · SLEEP', short: 'Sleep', scene: 'Moon comes out', toddlerCue: 'Stay in bed', title: 'Time to sleep', description: 'Snuggle up and rest.', next: 'Sleep time' },
  quiet: { label: 'YELLOW · QUIET', short: 'Quiet time', scene: 'Sun peeks up', toddlerCue: 'Play quietly', title: 'Quiet time', description: 'You can play quietly in your room.', next: 'Quiet time' },
  rise: { label: 'GREEN · GET UP', short: 'Wake up', scene: 'Sun is up', toddlerCue: 'Okay to get up', title: 'Time to get up!', description: 'Good morning! You can come out now.', next: 'Time to get up' },
} as const satisfies Record<Stage, { label: string; short: string; scene: string; toddlerCue: string; title: string; description: string; next: string }>;

export const CUES = {
  sleep: { color: 'Red', title: 'Sleep', swatch: '--red', chip: '#321c1f' },
  quiet: { color: 'Yellow', title: 'Stay cozy', swatch: '--yellow', chip: '#332b18' },
  rise: { color: 'Green', title: 'Get up', swatch: '--green', chip: '#1b2e22' },
} as const satisfies Record<Stage, { color: string; title: string; swatch: keyof Palette; chip: string }>;
