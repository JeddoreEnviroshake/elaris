import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FIRST_PERSON_PITCH_LIMIT_DEGREES,
  FirstPersonLook,
  FirstPersonView,
  groundForward,
  firstPersonBuildPoint,
  headingFromYaw,
  yawForFacing,
  thirdPersonCameraPosition,
  thirdPersonAimPitch,
  thirdPersonAimDirection,
  thirdPersonShoulderOffset,
  THIRD_PERSON_SHOULDER_OFFSET,
  thirdPersonBoom,
  THIRD_PERSON_GROUND_CLEARANCE,
  THIRD_PERSON_FRAMING_DEGREES,
  THIRD_PERSON_MIN_DISTANCE,
  thirdPersonPullIn,
  THIRD_PERSON_ZOOM_MAX,
  THIRD_PERSON_ZOOM_MIN,
  pinchZoomDistance,
  wheelZoomFactor,
} from '../../src/three/firstPersonView';
import { screenToCameraWorldIntent } from '../../src/three/cameraControls';
import { facingFromHeading } from '../../src/simulation/commands';
import { pickCrosshairTarget, type CrosshairCandidate } from '../../src/presentation/crosshairTarget';

describe('view preference', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([null, '', 'invalid', 'first-person'])('defaults to first person with stored value %s', stored => {
    vi.stubGlobal('localStorage', { getItem: () => stored });
    expect(new FirstPersonView().requested).toBe('first-person');
  });

  it('ignores and clears the retired player overhead preference', () => {
    const values = new Map<string, string>([['elaris.viewMode', 'overhead']]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    expect(new FirstPersonView().requested).toBe('first-person');
    expect(values.has('elaris.viewMode')).toBe(false);
  });

  it('remembers the admin overhead choice and allows switching back', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    const view = new FirstPersonView();
    expect(view.toggle()).toBe('overhead');
    expect(new FirstPersonView().requested).toBe('overhead');
    expect(view.toggle()).toBe('first-person');
    expect(new FirstPersonView().requested).toBe('first-person');
  });

  it('defaults to first person when storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(new FirstPersonView().requested).toBe('first-person');
  });
});

describe('first-person look', () => {
  it('aims building at the ground under the crosshair and caps horizon/sky reach', () => {
    const player = { x: 20, y: 20 };
    expect(firstPersonBuildPoint(player, 0, -45)).toEqual({ x: 20, y: 18.5 });
    expect(firstPersonBuildPoint(player, -90, -45).x).toBeCloseTo(21.5);
    for (const pitch of [-0.01, 0, 60]) {
      expect(firstPersonBuildPoint(player, 0, pitch)).toEqual({ x: 20, y: 15 });
    }
  });
  it('turns right when the finger drags right, and looks up when it drags up', () => {
    const look = new FirstPersonLook();
    look.turn(100, 0, 0.3);
    expect(look.yawDegrees).toBeCloseTo(-30);
    expect(look.heading()).toBe(30);
    look.turn(0, -50, 0.3);
    expect(look.pitchDegrees).toBeCloseTo(15);
  });

  it('clamps pitch and wraps yaw', () => {
    const look = new FirstPersonLook();
    look.turnBy(0, 500);
    expect(look.pitchDegrees).toBe(FIRST_PERSON_PITCH_LIMIT_DEGREES);
    look.turnBy(0, -1000);
    expect(look.pitchDegrees).toBe(-FIRST_PERSON_PITCH_LIMIT_DEGREES);
    look.turnBy(370);
    expect(look.yawDegrees).toBeCloseTo(10);
  });

  it('walks forward along the look direction through the same mapping as the overhead stick', () => {
    for (const yaw of [0, 37, -90, 180, 123]) {
      const forward = groundForward(yaw);
      const intent = screenToCameraWorldIntent({ x: 0, y: -1, slow: false }, yaw);
      expect(intent.x).toBeCloseTo(forward.x);
      expect(intent.y).toBeCloseTo(forward.y);
    }
  });

  it('derives the four-way facing from the look heading', () => {
    expect(facingFromHeading(headingFromYaw(yawForFacing('up')))).toBe('up');
    expect(facingFromHeading(headingFromYaw(yawForFacing('left')))).toBe('left');
    expect(facingFromHeading(headingFromYaw(yawForFacing('down')))).toBe('down');
    expect(facingFromHeading(headingFromYaw(yawForFacing('right')))).toBe('right');
  });
});

describe('crosshair target', () => {
  const candidate = (id: string, x: number, y: number, reachPx = 64): CrosshairCandidate => ({
    kind: 'resource', id, x, y, label: id, reachPx,
  });
  const north = { x: 0, y: -1 };

  it('picks the nearest candidate inside the forward cone and reach', () => {
    const picked = pickCrosshairTarget({ x: 0, y: 0 }, north, [
      candidate('far-ahead', 0, -60),
      candidate('near-ahead', 5, -30),
      candidate('behind', 0, 20),
      candidate('beside', 30, 0),
      candidate('out-of-reach', 0, -200),
    ]);
    expect(picked?.id).toBe('near-ahead');
  });

  it('rejects anything outside the cone, however close', () => {
    expect(pickCrosshairTarget({ x: 0, y: 0 }, north, [candidate('side', 20, -10)])).toBeNull();
    expect(pickCrosshairTarget({ x: 0, y: 0 }, north, [candidate('edge', 10, -20)])?.id).toBe('edge');
  });

  it('counts a candidate underfoot as in the cone', () => {
    expect(pickCrosshairTarget({ x: 0, y: 0 }, north, [candidate('underfoot', 2, 2)])?.id).toBe('underfoot');
  });
});

describe('third person camera', () => {
  afterEach(() => vi.unstubAllGlobals());
  const flat = () => 0;

  it.each([[0, -20, 3], [70, 30, 1.5], [-120, 0, 9]])(
    'keeps the head the same angle below the crosshair (yaw %d, pitch %d, zoom %d)', (yaw, pitchDegrees, zoom) => {
      const pivot = { x: 10, y: 20, z: 10 };
      const at = thirdPersonCameraPosition(pivot, yaw, pitchDegrees, flat, zoom);
      const toPivot = { x: pivot.x - at.x, y: pivot.y - at.y, z: pivot.z - at.z };
      const forward = groundForward(yaw);
      const pitch = pitchDegrees * Math.PI / 180;
      const look = { x: forward.x * Math.cos(pitch), y: Math.sin(pitch), z: forward.y * Math.cos(pitch) };
      const up = { x: -forward.x * Math.sin(pitch), y: Math.cos(pitch), z: -forward.y * Math.sin(pitch) };
      const along = toPivot.x * look.x + toPivot.y * look.y + toPivot.z * look.z;
      const above = toPivot.x * up.x + toPivot.y * up.y + toPivot.z * up.z;
      expect(along).toBeCloseTo(zoom);
      // Below the crosshair (negative), by exactly the framing angle.
      expect(Math.atan2(-above, along) * 180 / Math.PI).toBeCloseTo(THIRD_PERSON_FRAMING_DEGREES);
    });

  it('stands south of, above and over the right shoulder when looking north', () => {
    const at = thirdPersonCameraPosition({ x: 0, y: 2, z: 0 }, 0, 0, flat, 3);
    expect(at.z).toBeCloseTo(3);
    // East of the player, so the character shows left of the crosshair.
    expect(at.x).toBeCloseTo(THIRD_PERSON_SHOULDER_OFFSET);
    expect(at.y).toBeGreaterThan(2);
  });

  it('keeps the same shoulder shift at every zoom, shrinking only when a wall pulls in', () => {
    for (const zoom of [THIRD_PERSON_ZOOM_MIN, 3.8, THIRD_PERSON_ZOOM_MAX]) {
      expect(thirdPersonCameraPosition({ x: 0, y: 2, z: 0 }, 0, 0, flat, zoom).x).toBeCloseTo(THIRD_PERSON_SHOULDER_OFFSET);
    }
    const pulled = thirdPersonCameraPosition({ x: 0, y: 2, z: 0 }, 0, 0, flat, THIRD_PERSON_MIN_DISTANCE).x;
    expect(pulled).toBeGreaterThan(0);
    expect(pulled).toBeLessThan(THIRD_PERSON_SHOULDER_OFFSET);
  });

  it('angles shots right to meet the crosshair ray, less the farther they go', () => {
    const near = thirdPersonAimDirection(0, 0, 4, 3);
    const far = thirdPersonAimDirection(0, 0, 40, 3);
    expect(near.y).toBeLessThan(0);
    expect(near.x).toBeGreaterThan(far.x);
    expect(far.x).toBeGreaterThan(0);
    expect(Math.hypot(near.x, near.y)).toBeCloseTo(1);
    // The shot meets the shoulder line `range` out.
    const shift = thirdPersonShoulderOffset(0, 3);
    expect(near.x / -near.y * 4).toBeCloseTo(shift.x);
    expect(shift.y).toBeCloseTo(0);
  });

  it('is lifted above the ground instead of sinking when looking up', () => {
    const at = thirdPersonCameraPosition({ x: 0, y: 2, z: 0 }, 0, 60, () => 1, 3);
    expect(at.y).toBeCloseTo(1 + THIRD_PERSON_GROUND_CLEARANCE);
  });

  it('snaps in at a wall but eases back out', () => {
    expect(thirdPersonPullIn(3.8, 1.5, 1 / 60)).toBeCloseTo(1.25);
    expect(thirdPersonPullIn(3.8, 0.1, 1 / 60)).toBe(THIRD_PERSON_MIN_DISTANCE);
    const out = thirdPersonPullIn(1.25, 10, 0.1);
    expect(out).toBeGreaterThan(1.25);
    expect(out).toBeLessThan(3.8);
    expect(thirdPersonPullIn(3.7, 10, 1)).toBe(3.8);
  });

  it('zooms with pinch and wheel, clamped and remembered', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    expect(pinchZoomDistance(4, 100, 200)).toBeCloseTo(2);
    expect(pinchZoomDistance(4, 200, 100)).toBeCloseTo(8);
    expect(pinchZoomDistance(4, 10, 1000)).toBeLessThan(THIRD_PERSON_ZOOM_MIN);
    expect(pinchZoomDistance(4, 1000, 10)).toBe(THIRD_PERSON_ZOOM_MAX);
    expect(wheelZoomFactor(100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(-100)).toBeLessThan(1);
    const view = new FirstPersonView();
    const heard = vi.fn();
    view.onZoom(heard);
    view.zoomBy(100);
    expect(view.thirdPersonZoom).toBe(THIRD_PERSON_ZOOM_MAX);
    expect(heard).toHaveBeenCalledWith(THIRD_PERSON_ZOOM_MAX);
    view.setThirdPersonZoom(5.25);
    expect(new FirstPersonView().thirdPersonZoom).toBeCloseTo(5.25);
  });

  it('zooming in to the minimum enters first person, zooming out leaves it', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    const view = new FirstPersonView();
    expect(view.thirdPerson).toBe(false);
    expect(view.zoomLevel()).toBe(THIRD_PERSON_ZOOM_MIN);
    // A tremble at the threshold stays in first person.
    view.requestZoom(THIRD_PERSON_ZOOM_MIN * 1.03);
    expect(view.thirdPerson).toBe(false);
    view.zoomBy(1.2);
    expect(view.thirdPerson).toBe(true);
    expect(view.thirdPersonZoom).toBeCloseTo(THIRD_PERSON_ZOOM_MIN * 1.2);
    view.requestZoom(4);
    expect(view.thirdPersonZoom).toBe(4);
    view.requestZoom(THIRD_PERSON_ZOOM_MIN);
    expect(view.thirdPerson).toBe(true);
    view.zoomBy(0.9);
    expect(view.thirdPerson).toBe(false);
    expect(view.requested).toBe('first-person');
  });

  it('remembers the choice and tells listeners', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    const view = new FirstPersonView();
    expect(view.thirdPerson).toBe(false);
    const heard = vi.fn();
    view.onChange(heard);
    expect(view.toggleThirdPerson()).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(new FirstPersonView().thirdPerson).toBe(true);
    expect(view.requested).toBe('first-person');
  });
});

describe('third-person aim pitch', () => {
  it('meets the crosshair ray at the given range', () => {
    for (const pitch of [-30, -5, 0, 10, 40]) {
      const range = 8, distance = 3.8;
      const aimed = thirdPersonAimPitch(pitch, range, distance);
      const boom = thirdPersonBoom(0, pitch);
      const look = { y: Math.sin(pitch * Math.PI / 180), z: -Math.cos(pitch * Math.PI / 180) };
      // Camera, then the crosshair point `range` past the pivot along the look.
      const point = { y: boom.y * distance + look.y * (distance + range), z: boom.z * distance + look.z * (distance + range) };
      expect(aimed).toBeCloseTo(Math.atan2(point.y, -point.z) * 180 / Math.PI, 6);
    }
  });

  it('climbs slightly above the look, less at longer range', () => {
    expect(thirdPersonAimPitch(0, 8, 3.8)).toBeGreaterThan(0);
    expect(thirdPersonAimPitch(0, 20, 3.8)).toBeLessThan(thirdPersonAimPitch(0, 8, 3.8));
  });
});
