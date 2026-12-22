export const DEFAULT_SHIFT_INTERVAL_MS = 60_000;
export const PIXEL_SHIFT_PERIOD_STEPS = 24;
export const DEFAULT_MAX_SHIFT_X = 8;
export const DEFAULT_MAX_SHIFT_Y = 6;
export const COMPACT_MAX_SHIFT_X = 5;
export const COMPACT_MAX_SHIFT_Y = 4;

export type PixelShiftOffset = {
  x: number;
  y: number;
};

export type PixelShiftOptions = {
  enabled?: boolean;
  maxX?: number;
  maxY?: number;
  stepIntervalMs?: number;
};

/** Safe pixel-shift bounds scaled for compact screens so overlays stay well inside safe margins. */
export function getPixelShiftBounds(compact: boolean): { maxX: number; maxY: number } {
  return compact
    ? { maxX: COMPACT_MAX_SHIFT_X, maxY: COMPACT_MAX_SHIFT_Y }
    : { maxX: DEFAULT_MAX_SHIFT_X, maxY: DEFAULT_MAX_SHIFT_Y };
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/**
 * Computes a gentle, deterministic periodic offset on a smooth figure-8 orbit
 * strictly bounded within [-maxX, maxX] x [-maxY, maxY].
 * Steps move by at most a few pixels per minute to protect OLED panels overnight
 * without causing perceptible motion or pushing content out of bounds.
 */
export function getPixelShiftOffset(timestampMs: number, options: PixelShiftOptions = {}): PixelShiftOffset {
  if (options.enabled === false || !Number.isFinite(timestampMs)) {
    return { x: 0, y: 0 };
  }
  const maxX = Math.max(0, Math.round(options.maxX ?? DEFAULT_MAX_SHIFT_X));
  const maxY = Math.max(0, Math.round(options.maxY ?? DEFAULT_MAX_SHIFT_Y));
  const interval = options.stepIntervalMs ?? DEFAULT_SHIFT_INTERVAL_MS;
  if (!Number.isFinite(interval) || interval <= 0 || (maxX === 0 && maxY === 0)) {
    return { x: 0, y: 0 };
  }

  const rawStep = Math.floor(timestampMs / interval);
  const step = ((rawStep % PIXEL_SHIFT_PERIOD_STEPS) + PIXEL_SHIFT_PERIOD_STEPS) % PIXEL_SHIFT_PERIOD_STEPS;
  const angle = (step / PIXEL_SHIFT_PERIOD_STEPS) * 2 * Math.PI;
  const x = Math.max(-maxX, Math.min(maxX, Math.round(Math.sin(angle) * maxX)));
  const y = Math.max(-maxY, Math.min(maxY, Math.round(Math.sin(2 * angle) * maxY)));
  return { x: normalizeZero(x), y: normalizeZero(y) };
}
