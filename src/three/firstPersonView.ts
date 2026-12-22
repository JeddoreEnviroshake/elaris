/**
 * First-person view: how every player sees the overworld.
 *
 * First person is the standard view. There is no option, for players or
 * admins, to switch to the old aerial (overhead) view; new features need not
 * plan for it. The overhead render path survives only as a test fixture
 * (`TEST_VIEW_MODE_KEY`, `setRequested`) for older browser specs.
 *
 * Nothing here is game state. The view mode, look angles and sensitivity live
 * in this module and in localStorage only; they never reach GameState or the
 * published balance. The simulation only ever sees the integer `heading` that
 * WorldScene derives from the look yaw.
 *
 * Comfort is the whole point of this file. The user is prone to motion
 * sickness, so the camera moves only when a thumb asks it to:
 * - look angles change only in `turn`/`turnBy`, directly from input, with no
 *   smoothing, inertia or easing;
 * - pitch is clamped and never moves on its own;
 * - there is no bob, sway, roll, shake or FOV change anywhere.
 */

import type { BuildingState } from '../simulation/state';
import { WALL_BLOCK_HEIGHT, wallBuildRayHit } from '../simulation/wallStacking';
import { ceilingBuildRayHit, ceilingPlacementLevel, ceilingPlacementLevelBelow } from '../simulation/ceilingSupport';

export type ViewMode = 'overhead' | 'first-person';

/** Vertical field of view in degrees. Fixed: sprinting never changes it. */
export const FIRST_PERSON_FOV_DEGREES = 70;
export const FIRST_PERSON_NEAR = 0.05;
export const FIRST_PERSON_FAR = 120;
/** Eye height above the player's render pose, in tiles (one tile = one world unit). */
export const FIRST_PERSON_EYE_HEIGHT = 1.5;
/** Fog tuned for a camera at the player, so the loaded area's edge never shows. */
export const FIRST_PERSON_FOG_NEAR = 10;
export const FIRST_PERSON_FOG_FAR = 45;
/** Chunks and entities are shown out to the fog, plus a margin, around the player. */
export const FIRST_PERSON_VIEW_RADIUS_TILES = FIRST_PERSON_FOG_FAR + 3;
export const FIRST_PERSON_PITCH_LIMIT_DEGREES = 60;
/** Degrees of turn per CSS pixel of drag. */
export const DEFAULT_LOOK_SENSITIVITY = 0.3;
/** Q/E keyboard fallback turn rate, degrees per second. */
export const KEYBOARD_TURN_DEGREES_PER_SECOND = 110;
/** Third person: default distance behind the pivot, in tiles. Pinch or scroll changes it. */
export const THIRD_PERSON_DISTANCE = 3.8;
/** The zoom range the pinch and scroll wheel move between, in tiles. */
export const THIRD_PERSON_ZOOM_MIN = 1.5;
export const THIRD_PERSON_ZOOM_MAX = 10;
/**
 * Leaving first person needs a zoom-out past MIN by this factor, so a
 * trembling pinch at the threshold does not flicker between views.
 */
export const THIRD_PERSON_ENTER_FACTOR = 1.08;
/** Third person frames from the top of the head. */
export const THIRD_PERSON_PIVOT_HEIGHT = FIRST_PERSON_EYE_HEIGHT + 0.3;
/**
 * How far below the crosshair the top of the head sits, in degrees. The camera
 * is raised in proportion to its distance, so this holds at every zoom and
 * the character never covers what the player is aiming at.
 */
export const THIRD_PERSON_FRAMING_DEGREES = 12;
/**
 * Over-the-shoulder offset in tiles: the camera sits this far to the
 * character's right at every zoom, so the crosshair stays about half a body
 * width clear of the character's right side (the body is ~0.8 tiles across
 * with its arms). A fixed world offset, as in Ark, keeps that gap the same
 * size relative to the character whether zoomed in or out.
 */
export const THIRD_PERSON_SHOULDER_OFFSET = 0.8;
/** The camera never dips closer than this to the ground under it. */
export const THIRD_PERSON_GROUND_CLEARANCE = 0.35;

/**
 * Test-fixture only: older browser specs start overhead by seeding this key
 * before the page loads. The game never writes it and no UI offers it.
 */
const TEST_VIEW_MODE_KEY = 'elaris.testViewMode';
/** Retired view preferences (player, then admin): cleared so nobody stays overhead. */
const RETIRED_VIEW_MODE_KEYS = ['elaris.viewMode', 'elaris.adminViewMode'];
const SENSITIVITY_KEY = 'elaris.lookSensitivity';
/** The player's own choice to watch their character from behind. */
const THIRD_PERSON_KEY = 'elaris.thirdPerson';
const THIRD_PERSON_ZOOM_KEY = 'elaris.thirdPersonZoom';

function readStorage(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function removeStorage(key: string): void {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    // Nothing to clear when storage is blocked.
  }
}

function writeStorage(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Private windows and blocked storage simply forget the preference.
  }
}

/**
 * Look angles in the same yaw convention as the overhead camera
 * (`screenToCameraWorldIntent`): yaw 0 looks north (-y), and positive yaw turns
 * the view counter-clockwise seen from above. Forward on the ground is
 * (-sin yaw, -cos yaw) in world x/y.
 */
export class FirstPersonLook {
  yawDegrees = 0;
  pitchDegrees = 0;

  /** Turn by a drag of (dx, dy) CSS pixels: drag right turns right, drag up looks up. */
  turn(dxPx: number, dyPx: number, sensitivity: number): void {
    this.turnBy(-dxPx * sensitivity, -dyPx * sensitivity);
  }

  turnBy(yawDegrees: number, pitchDegrees = 0): void {
    if (Number.isFinite(yawDegrees)) this.yawDegrees = wrapDegrees(this.yawDegrees + yawDegrees);
    if (Number.isFinite(pitchDegrees)) {
      this.pitchDegrees = Math.max(
        -FIRST_PERSON_PITCH_LIMIT_DEGREES,
        Math.min(FIRST_PERSON_PITCH_LIMIT_DEGREES, this.pitchDegrees + pitchDegrees),
      );
    }
  }

  /** Whole degrees clockwise from north, the form `MoveIntent.heading` takes. */
  heading(): number {
    return headingFromYaw(this.yawDegrees);
  }
}

export function headingFromYaw(yawDegrees: number): number {
  return ((Math.round(-yawDegrees) % 360) + 360) % 360;
}

/** Yaw that looks along a four-way facing, used when entering first person. */
export function yawForFacing(facing: 'up' | 'down' | 'left' | 'right'): number {
  return facing === 'up' ? 0 : facing === 'left' ? 90 : facing === 'down' ? 180 : -90;
}

/** Unit forward vector on the ground, in world x/y (y grows south). */
export function groundForward(yawDegrees: number): { x: number; y: number } {
  const yaw = yawDegrees * Math.PI / 180;
  return { x: -Math.sin(yaw), y: -Math.cos(yaw) };
}

/** Ray from the first-person eye along the look, in world tiles with y as height. */
export function firstPersonEyeRay(
  player: { x: number; y: number }, yawDegrees: number, pitchDegrees: number, elevation = 0,
): { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number } } {
  const forward = groundForward(yawDegrees);
  const pitch = pitchDegrees * Math.PI / 180;
  return {
    origin: { x: player.x, y: elevation + FIRST_PERSON_EYE_HEIGHT, z: player.y },
    direction: { x: forward.x * Math.cos(pitch), y: Math.sin(pitch), z: forward.y * Math.cos(pitch) },
  };
}

/**
 * The spot the crosshair touches first: a wall panel, a supported ceiling
 * plane or the ground, whichever the ray meets nearest. With nothing in reach
 * (the horizon or sky) the point is capped `maxDistance` ahead on the ground.
 * Coordinates and maxDistance use tiles; `elevation` is the feet height in
 * tiles (roofs, stairs).
 *
 * Wall placement aims at a hit panel's edge so the next block stacks on it;
 * ceiling placement aims at the cell just in front of whatever was hit.
 * For ceilings, `ceilingLevel` is the wall level to snap to: the plane the ray
 * hit, or else the highest connected level below the eye at the aimed cell.
 */
export function firstPersonBuildPoint(
  player: { x: number; y: number }, yawDegrees: number, pitchDegrees: number, maxDistance = 5,
  walls: readonly BuildingState[] = [],
  ceilingBuildings: readonly BuildingState[] = [],
  elevation = 0,
): { x: number; y: number; ceilingLevel?: number } {
  const { origin, direction } = firstPersonEyeRay(player, yawDegrees, pitchDegrees, elevation);
  const along = (distance: number) => ({ x: origin.x + direction.x * distance, y: origin.z + direction.z * distance });
  const candidates: Array<{ distance: number; point: { x: number; y: number; ceilingLevel?: number } }> = [];
  if (direction.y < -1e-9) {
    const ground = (origin.y - elevation) / -direction.y;
    if (ground <= maxDistance) candidates.push({ distance: ground, point: along(ground) });
  }
  const ceilingPlacement = ceilingBuildings.length > 0;
  const wall = wallBuildRayHit(walls, origin, direction, maxDistance);
  // Stepping back a hair keeps floor() on the near side of the panel that was hit.
  if (wall) {
    const near = along(Math.max(0, wall.distance - 0.05));
    // A ceiling aimed at a wall panel snaps to the top of the block that was hit.
    const blockTop = Math.max(1, Math.ceil((origin.y + direction.y * wall.distance) / WALL_BLOCK_HEIGHT));
    const level = ceilingPlacement
      ? ceilingPlacementLevel(ceilingBuildings, Math.floor(near.x), Math.floor(near.y), blockTop) : null;
    candidates.push({ distance: wall.distance, point: !ceilingPlacement ? { x: wall.x, y: wall.y }
      : level !== null ? { ...near, ceilingLevel: level } : near });
  }
  const ceiling = ceilingPlacement ? ceilingBuildRayHit(ceilingBuildings, origin, direction, maxDistance, elevation) : null;
  if (ceiling) candidates.push({ distance: ceiling.distance, point: { x: ceiling.x, y: ceiling.y, ceilingLevel: ceiling.level } });
  candidates.sort((a, b) => a.distance - b.distance);
  const point = candidates[0]?.point;
  if (point && ceilingPlacement && point.ceilingLevel === undefined) {
    const below = ceilingPlacementLevelBelow(ceilingBuildings, Math.floor(point.x), Math.floor(point.y), origin.y);
    if (below !== null) return { ...point, ceilingLevel: below };
  }
  if (point) return point;
  // Nothing in reach: cap on the ground straight ahead.
  const forward = groundForward(yawDegrees);
  return { x: player.x + forward.x * maxDistance, y: player.y + forward.y * maxDistance };
}

/**
 * Third-person camera position: back from the pivot along the look
 * direction, raised and shifted over the right shoulder (see thirdPersonCameraOffset),
 * so the crosshair ray runs parallel to the look just above and right of the
 * character. It is rigidly attached to the
 * look angles: no lag, spring or easing. Looking up would put the camera in
 * the ground, so it is lifted to `groundY + clearance` instead (it never moves
 * on its own otherwise). Coordinates are three.js world units (y up).
 */
export function thirdPersonCameraPosition(
  pivot: { x: number; y: number; z: number },
  yawDegrees: number,
  pitchDegrees: number,
  groundY: (x: number, z: number) => number,
  distance = THIRD_PERSON_DISTANCE,
): { x: number; y: number; z: number } {
  const offset = thirdPersonCameraOffset(yawDegrees, pitchDegrees, distance);
  const x = pivot.x + offset.x;
  const z = pivot.z + offset.z;
  const y = Math.max(pivot.y + offset.y, groundY(x, z) + THIRD_PERSON_GROUND_CLEARANCE);
  return { x, y, z };
}

/**
 * Offset from the pivot to the camera per tile of zoom distance: straight
 * back along the look, plus straight up in the camera's own frame by
 * tan(framing), so the pivot shows THIRD_PERSON_FRAMING_DEGREES below the
 * crosshair whatever the pitch. Its length is 1 / cos(framing), not 1.
 * The shoulder shift is added separately (thirdPersonCameraOffset).
 */
export function thirdPersonBoom(yawDegrees: number, pitchDegrees: number): { x: number; y: number; z: number } {
  const forward = groundForward(yawDegrees);
  const pitch = pitchDegrees * Math.PI / 180;
  const lift = Math.tan(THIRD_PERSON_FRAMING_DEGREES * Math.PI / 180);
  // Look direction and the camera's up vector (look rotated up by 90 degrees).
  const look = { x: forward.x * Math.cos(pitch), y: Math.sin(pitch), z: forward.y * Math.cos(pitch) };
  const up = { x: -forward.x * Math.sin(pitch), y: Math.cos(pitch), z: -forward.y * Math.sin(pitch) };
  return { x: -look.x + up.x * lift, y: -look.y + up.y * lift, z: -look.z + up.z * lift };
}

/**
 * How far right of the character the camera sits, in tiles. Fixed at every
 * player zoom; only a wall pulling the camera in closer than the nearest zoom
 * shrinks it with the distance, so the lens never swings out into a side wall.
 */
export function thirdPersonShoulderShift(distanceTiles: number): number {
  return THIRD_PERSON_SHOULDER_OFFSET * Math.max(0, Math.min(1, distanceTiles / THIRD_PERSON_ZOOM_MIN));
}

/** Full pivot-to-camera offset at this boom length: the boom plus the shoulder shift. */
export function thirdPersonCameraOffset(
  yawDegrees: number, pitchDegrees: number, distanceTiles: number,
): { x: number; y: number; z: number } {
  const boom = thirdPersonBoom(yawDegrees, pitchDegrees);
  const side = thirdPersonShoulderOffset(yawDegrees, distanceTiles);
  return { x: boom.x * distanceTiles + side.x, y: boom.y * distanceTiles, z: boom.z * distanceTiles + side.y };
}

/**
 * Third person: the level offset in tiles (world x/y) from the character to
 * the line the crosshair ray runs above: the shoulder shift, to the right.
 */
export function thirdPersonShoulderOffset(yawDegrees: number, distanceTiles: number): { x: number; y: number } {
  const forward = groundForward(yawDegrees);
  const shift = thirdPersonShoulderShift(distanceTiles);
  return { x: -forward.y * shift, y: forward.x * shift };
}

/**
 * Third person: the level direction a shot leaves the character in so it
 * lands on the crosshair ray `rangeTiles` out. The camera sits to the
 * character's right (see thirdPersonCameraOffset), so the shot angles slightly right
 * to converge on the crosshair. World x/y unit vector.
 */
export function thirdPersonAimDirection(
  yawDegrees: number, pitchDegrees: number, rangeTiles: number, distanceTiles: number,
): { x: number; y: number } {
  const forward = groundForward(yawDegrees);
  const pitch = pitchDegrees * Math.PI / 180;
  const raise = Math.tan(THIRD_PERSON_FRAMING_DEGREES * Math.PI / 180) * distanceTiles;
  const across = Math.cos(pitch) * rangeTiles - Math.sin(pitch) * raise;
  const angle = Math.atan2(thirdPersonShoulderShift(distanceTiles), Math.max(1e-6, across));
  const right = { x: -forward.y, y: forward.x };
  return {
    x: forward.x * Math.cos(angle) + right.x * Math.sin(angle),
    y: forward.y * Math.cos(angle) + right.y * Math.sin(angle),
  };
}

/**
 * Third person: the pitch a shot leaves the character at so it lands on the
 * crosshair ray `rangeTiles` out. The camera sits back and above the pivot
 * (see thirdPersonBoom), so the crosshair ray runs parallel to the look but
 * above the character; the shot climbs slightly to meet it. The sideways
 * shoulder shift is corrected by thirdPersonAimDirection.
 */
export function thirdPersonAimPitch(pitchDegrees: number, rangeTiles: number, distanceTiles: number): number {
  const pitch = pitchDegrees * Math.PI / 180;
  const raise = Math.tan(THIRD_PERSON_FRAMING_DEGREES * Math.PI / 180) * distanceTiles;
  const across = Math.cos(pitch) * rangeTiles - Math.sin(pitch) * raise;
  const up = Math.sin(pitch) * rangeTiles + Math.cos(pitch) * raise;
  return Math.atan2(up, Math.max(1e-6, across)) * 180 / Math.PI;
}

/** Closest the camera comes to the pivot when a wall is right behind the player. */
export const THIRD_PERSON_MIN_DISTANCE = 0.7;
/** Tiles per second the camera eases back out once the wall behind is gone. */
export const THIRD_PERSON_RECOVER_SPEED = 6;

/**
 * Next boom length. A wall behind the player pulls the camera in at once (it
 * must never show the far side of a wall); open space lets it back out at a
 * steady rate rather than a jump. `clearance` is the free distance behind.
 */
export function thirdPersonPullIn(current: number, clearance: number, deltaSeconds: number, max = THIRD_PERSON_DISTANCE): number {
  const target = Math.max(THIRD_PERSON_MIN_DISTANCE, Math.min(max, clearance - 0.25));
  if (target <= current) return target;
  return Math.min(target, current + THIRD_PERSON_RECOVER_SPEED * Math.max(0, deltaSeconds));
}

function clampZoom(distance: number): number {
  return Math.max(THIRD_PERSON_ZOOM_MIN, Math.min(THIRD_PERSON_ZOOM_MAX, distance));
}

/** Scroll-wheel zoom factor for one wheel event: a normal notch is about 10%. */
export function wheelZoomFactor(deltaY: number, deltaMode = 0): number {
  const pixels = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(Math.max(-300, Math.min(300, pixels)) * 0.001);
}

/**
 * Pinch zoom: spreading the fingers apart brings the camera in. Not clamped
 * at the near end, because going past it is how first person is reached.
 */
export function pinchZoomDistance(startZoom: number, startSpreadPx: number, spreadPx: number): number {
  if (!(startSpreadPx > 0) || !(spreadPx > 0)) return startZoom;
  return Math.min(THIRD_PERSON_ZOOM_MAX, startZoom * startSpreadPx / spreadPx);
}

function wrapDegrees(degrees: number): number {
  const wrapped = ((degrees + 180) % 360 + 360) % 360 - 180;
  return wrapped === -180 ? 180 : wrapped;
}

/**
 * The view mode (always first person outside test fixtures) plus the live look angles. One instance is
 * shared by WorldScene (movement mapping, targeting) and the renderer (camera).
 */
export class FirstPersonView {
  readonly look = new FirstPersonLook();
  /** First person; only test fixtures ask for overhead. Transitions and respawning can suspend it. */
  requested: ViewMode;
  sensitivity: number;
  /** Set by WorldScene each frame: requested first person and nothing forcing overhead. */
  active = false;
  /**
   * Over-the-shoulder camera on the same look controls, so the player can see
   * their own character. Purely presentation: movement, targeting and the HUD
   * are identical to first person.
   */
  thirdPerson: boolean;
  /** How far back the third-person camera sits, in tiles, before walls pull it in. */
  thirdPersonZoom: number;
  private readonly zoomListeners = new Set<(distance: number) => void>();
  private readonly listeners = new Set<(mode: ViewMode) => void>();

  constructor() {
    for (const key of RETIRED_VIEW_MODE_KEYS) removeStorage(key);
    this.requested = readStorage(TEST_VIEW_MODE_KEY) === 'overhead' ? 'overhead' : 'first-person';
    this.thirdPerson = readStorage(THIRD_PERSON_KEY) === '1';
    const zoom = Number(readStorage(THIRD_PERSON_ZOOM_KEY) ?? NaN);
    this.thirdPersonZoom = Number.isFinite(zoom) ? clampZoom(zoom) : THIRD_PERSON_DISTANCE;
    const stored = Number(readStorage(SENSITIVITY_KEY));
    this.sensitivity = Number.isFinite(stored) && stored > 0.02 && stored < 3 ? stored : DEFAULT_LOOK_SENSITIVITY;
  }

  /** Test-fixture seam only (browser and perf specs). Not saved; no UI calls it. */
  setRequested(mode: ViewMode): void {
    if (this.requested === mode) return;
    this.requested = mode;
    for (const listener of this.listeners) listener(mode);
  }

  setThirdPerson(enabled: boolean): void {
    if (this.thirdPerson === enabled) return;
    this.thirdPerson = enabled;
    writeStorage(THIRD_PERSON_KEY, enabled ? '1' : '0');
    for (const listener of this.listeners) listener(this.requested);
  }

  toggleThirdPerson(): boolean {
    this.setThirdPerson(!this.thirdPerson);
    return this.thirdPerson;
  }

  /** Set the third-person distance (clamped); saved and announced only when it changes. */
  setThirdPersonZoom(distance: number): void {
    if (!Number.isFinite(distance)) return;
    const next = clampZoom(distance);
    if (Math.abs(next - this.thirdPersonZoom) < 1e-4) return;
    this.thirdPersonZoom = next;
    writeStorage(THIRD_PERSON_ZOOM_KEY, next.toFixed(2));
    for (const listener of this.zoomListeners) listener(next);
  }

  /**
   * The zoom a gesture starts from. First person sits at the near end of the
   * same scale, so one control covers both views.
   */
  zoomLevel(): number {
    return this.thirdPerson ? this.thirdPersonZoom : THIRD_PERSON_ZOOM_MIN;
  }

  /**
   * Ask for a camera distance. Zooming in to the minimum enters first person;
   * zooming out from first person enters third person.
   */
  requestZoom(distance: number): void {
    if (!Number.isFinite(distance)) return;
    if (this.thirdPerson) {
      if (distance < THIRD_PERSON_ZOOM_MIN) {
        this.setThirdPersonZoom(THIRD_PERSON_ZOOM_MIN);
        this.setThirdPerson(false);
        return;
      }
      this.setThirdPersonZoom(distance);
      return;
    }
    if (distance <= THIRD_PERSON_ZOOM_MIN * THIRD_PERSON_ENTER_FACTOR) return;
    this.setThirdPersonZoom(distance);
    this.setThirdPerson(true);
  }

  /** Multiply the distance: above 1 pulls back, below 1 moves in. */
  zoomBy(factor: number): void {
    if (factor > 0) this.requestZoom(this.zoomLevel() * factor);
  }

  onZoom(listener: (distance: number) => void): () => void {
    this.zoomListeners.add(listener);
    return () => this.zoomListeners.delete(listener);
  }

  setSensitivity(value: number): void {
    if (!Number.isFinite(value) || value <= 0) return;
    this.sensitivity = value;
    writeStorage(SENSITIVITY_KEY, String(value));
  }

  onChange(listener: (mode: ViewMode) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const firstPersonView = new FirstPersonView();
