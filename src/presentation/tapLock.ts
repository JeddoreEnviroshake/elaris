/**
 * Tap-to-lock in first and third person.
 *
 * The canvas is the look pad there, so a world tap cannot be a ground
 * raycast. Instead the renderer reports a still, quick tap as `look-tap`
 * together with a projector, and the scene picks the body drawn nearest the
 * finger (see WorldScene.handleLookTap).
 */

/** Every intent the 3D view sends the scene. `look-tap` is a tap on the first/third-person look pad. */
export type WorldPointerIntent = 'tap' | 'long-press' | 'hover' | 'paint-start' | 'paint-move' | 'paint-end' | 'look-tap';

/** World pixels plus a height in tiles above the ground there → client pixels, or null when off screen or behind the camera. */
export type WorldProjector = (worldX: number, worldY: number, heightTiles: number) => { x: number; y: number } | null;

/** A look-pad press counts as a tap only if the finger stayed this still… */
export const LOOK_TAP_MAX_TRAVEL_PX = 10;
/** …and lifted this soon. Longer holds are a look drag that happened not to move. */
export const LOOK_TAP_MAX_MS = 300;
/** The least slack around a body's on-screen span that still counts as tapping it. */
export const TAP_LOCK_MIN_SLACK_PX = 28;

/** Distance from a point to the segment a→b, in the same pixels. */
export function distanceToSegment(px: number, py: number, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / lengthSq));
  return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
}
