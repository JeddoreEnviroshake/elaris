import { SUBPIXELS_PER_PIXEL, type GridMovementState } from '../simulation/commands';

export interface RenderPoint {
  x: number;
  y: number;
}

/** Include the fixed-point remainder so each axis travels smoothly between pixels. */
export function movementRenderPoint(
  player: RenderPoint,
  movement: Pick<GridMovementState, 'subX' | 'subY'>,
): RenderPoint {
  return {
    x: player.x + movement.subX / SUBPIXELS_PER_PIXEL,
    y: player.y + movement.subY / SUBPIXELS_PER_PIXEL,
  };
}

/**
 * Blend between the previous and current fixed-step poses for this render
 * frame. The simulation remains authoritative; this only removes visible
 * stepping on displays that render between simulation updates.
 */
export function interpolateRenderPoint(
  previous: RenderPoint,
  current: RenderPoint,
  alpha: number,
): RenderPoint {
  const t = Math.max(0, Math.min(1, alpha));
  return {
    x: previous.x + (current.x - previous.x) * t,
    y: previous.y + (current.y - previous.y) * t,
  };
}
