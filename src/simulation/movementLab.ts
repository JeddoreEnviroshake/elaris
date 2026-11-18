/** Isolated, metre-based prototype. Deliberately independent of world saves. */
export interface LabPlatform {
  id: string; x: number; z: number; width: number; depth: number;
  bottom: number; top: number; color: number;
}
export const LAB_RADIUS = .24;
export const LAB_BODY_HEIGHT = 1.8;
export const LAB_GRAVITY = 18;
export const LAB_JUMP_SPEED = 5.5;
export const LAB_SPEED = 4.6;
export const LAB_PLATFORMS: readonly LabPlatform[] = [
  ...Array.from({ length: 10 }, (_, i) => ({
    id: `stair-${i}`, x: 4, z: 17.4 - i * .6, width: 3, depth: .6,
    bottom: 0, top: (i + 1) * .3, color: i % 2 ? 0x8c9680 : 0x9da58d,
  })),
  { id: 'terrace', x: 3, z: 8, width: 7, depth: 4, bottom: 0, top: 3, color: 0x929b83 },
  { id: 'bridge-start', x: 10, z: 8, width: 3, depth: 3, bottom: 2.65, top: 3, color: 0xb3a47d },
  { id: 'bridge-end', x: 14.6, z: 8, width: 5.4, depth: 3, bottom: 2.65, top: 3, color: 0xb3a47d },
  { id: 'levitation-ledge', x: 21, z: 8, width: 4, depth: 3, bottom: 0, top: 4.5, color: 0x6d9e9a },
  { id: 'bridge-pier', x: 18.8, z: 8, width: .6, depth: .6, bottom: 0, top: 2.65, color: 0x7d856f },
];
export interface LabBody {
  x: number; z: number; y: number; vy: number; grounded: boolean;
  levitating: boolean; hoverY: number; coyote: number; jumpBuffer: number;
  surface: string; jumps: number; recoveries: number;
}
export function createLabBody(): LabBody {
  return { x: 5.5, z: 20, y: 0, vy: 0, grounded: true, levitating: false,
    hoverY: 0, coyote: .1, jumpBuffer: 0, surface: 'ground', jumps: 0, recoveries: 0 };
}
export function requestLabJump(body: LabBody): void { body.jumpBuffer = .14; }
export function toggleLabLevitation(body: LabBody): void {
  body.levitating = !body.levitating;
  body.hoverY = body.y + 1.8;
  body.vy = 0;
  body.jumpBuffer = 0;
}
function overlaps(p: LabPlatform, x: number, z: number, radius = LAB_RADIUS): boolean {
  return x + radius > p.x + .001 && x - radius < p.x + p.width - .001
    && z + radius > p.z + .001 && z - radius < p.z + p.depth - .001;
}
function blocked(body: LabBody, x: number, z: number): boolean {
  const stepHeight = body.grounded && !body.levitating ? .32 : .001;
  return LAB_PLATFORMS.some(p => overlaps(p, x, z)
    && body.y < p.top - stepHeight && body.y + LAB_BODY_HEIGHT > p.bottom + .001);
}
/** Fixed 120 Hz caller; axis-separated walls, step-up, swept landing and ceilings. */
export function stepLabBody(body: LabBody, inputX: number, inputZ: number, dt: number): void {
  const length = Math.max(1, Math.hypot(inputX, inputZ));
  const dx = inputX / length * LAB_SPEED * dt, dz = inputZ / length * LAB_SPEED * dt;
  if (!blocked(body, body.x + dx, body.z)) body.x = Math.max(.4, Math.min(27.6, body.x + dx));
  if (!blocked(body, body.x, body.z + dz)) body.z = Math.max(.4, Math.min(23.6, body.z + dz));
  body.coyote = body.grounded ? .1 : Math.max(0, body.coyote - dt);
  body.jumpBuffer = Math.max(0, body.jumpBuffer - dt);
  if (body.jumpBuffer > 0 && body.coyote > 0 && !body.levitating) {
    body.vy = LAB_JUMP_SPEED; body.grounded = false; body.coyote = 0;
    body.jumpBuffer = 0; body.jumps++;
  }
  const previousY = body.y;
  if (body.levitating) body.vy = Math.max(-3, Math.min(3, (body.hoverY - body.y) * 8));
  else body.vy -= LAB_GRAVITY * dt;
  let nextY = body.y + body.vy * dt;
  // Permit a single stair riser while walking, but never snap onto a high ledge.
  let floor = 0, surface = 'ground';
  for (const p of LAB_PLATFORMS) {
    if (!overlaps(p, body.x, body.z, LAB_RADIUS * .65)) continue;
    const step = body.grounded && !body.levitating && p.top <= previousY + .32;
    if ((p.top <= previousY + .001 || step) && p.top > floor) { floor = p.top; surface = p.id; }
    if (body.vy > 0 && previousY + LAB_BODY_HEIGHT <= p.bottom + .001 && nextY + LAB_BODY_HEIGHT > p.bottom) {
      nextY = p.bottom - LAB_BODY_HEIGHT; body.vy = 0;
      if (body.levitating) body.hoverY = nextY;
    }
  }
  body.grounded = nextY <= floor && body.vy <= 0;
  if (body.grounded) { nextY = floor; body.vy = 0; }
  body.y = nextY; body.surface = body.grounded ? surface : 'air';
  // Protect the sandbox against invalid positions without touching health/items.
  if (!Number.isFinite(body.y) || body.y < -4) {
    const recoveries = body.recoveries + 1;
    Object.assign(body, createLabBody(), { recoveries });
  }
}
