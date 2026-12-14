import { Vector3, Vector4 } from 'three';
import type { FishingSession } from '../simulation/state';

/** Render-space contacts shared by all visible terrain slots. No simulation
 * state or per-step geometry. Positions are relative to the active area. */
export class SurfaceMotion {
  readonly grass = { value: new Vector4(0, 0, 0, 0) }; // contact xz, strength, landing
  readonly trail = { value: new Vector3() }; // trailing offset, inverse squared length
  readonly wake = { value: new Vector4(0, 0, 0, 0) }; // hull xz, filtered velocity
  readonly rings = { value: new Vector4(0, 0, 0, 0) }; // bobber xz, intensity, elapsed
  private lastTime = -Infinity;
  private x = 0;
  private z = 0;
  private boating = false;
  private falling = false;
  private stage = '';

  reset(): void {
    this.lastTime = -Infinity;
    this.boating = this.falling = false;
    this.stage = '';
    this.grass.value.set(0,0,0,0);
    this.trail.value.set(0,0,0);
    this.wake.value.set(0,0,0,0);
    this.rings.value.set(0,0,0,0);
  }

  shiftOrigin(dx: number, dz: number): void {
    this.x += dx;
    this.z += dz;
    this.grass.value.x += dx;
    this.grass.value.y += dz;
    this.wake.value.x += dx;
    this.wake.value.y += dz;
  }

  update(time: number, reduced: boolean, x: number, z: number, grounded: boolean,
    falling: boolean, boat: boolean, bobber: {x:number; z:number}, stage?: FishingSession['stage']): void {
    if (reduced) { this.reset(); return; }
    const dt = (time - this.lastTime) / 1000;
    const dx = x - this.x, dz = z - this.z;
    const continuous = dt >= 0 && dt < .4 && dx*dx + dz*dz < 9;
    if (!continuous) this.reset();
    const elapsed = continuous ? dt : 0;
    const grass = this.grass.value, trail = this.trail.value;
    // The trailing end follows the contact point like a damped spring.
    // Hold the last contact in place while the player leaves the ground.
    const decay = Math.exp(-elapsed * 5);
    const dragging = grounded && grass.z > 0 && !this.falling && !this.boating;
    const tx = (trail.x - (dragging ? dx : 0)) * decay;
    const tz = (trail.y - (dragging ? dz : 0)) * decay;
    const scale = Math.min(1, 1.8 / Math.max(.001, Math.hypot(tx,tz)));
    trail.set(tx*scale,tz*scale,1/Math.max(.001,(tx*tx+tz*tz)*scale*scale));
    if (grounded) grass.set(x,z,1,this.falling ? 1 : grass.w*Math.exp(-elapsed*8));
    else { grass.z *= decay; grass.w = 0; }

    const wake = this.wake.value;
    if (boat && this.boating && continuous && dt > 0) {
      const blend = 1 - Math.exp(-dt * 7);
      wake.set(x,z,wake.z + (dx/dt-wake.z)*blend,wake.w + (dz/dt-wake.w)*blend);
    } else if (!boat || !this.boating) wake.set(x,z,0,0);
    const rings = this.rings.value;
    if (stage) rings.set(bobber.x,bobber.z,stage==='waiting' ? .32 : stage==='bite' ? 1 : .72,
      stage===this.stage ? rings.w+elapsed : 0);
    else rings.set(0,0,0,0);
    this.stage = stage ?? '';
    this.x = x;
    this.z = z;
    this.boating = boat;
    this.falling = falling;
    this.lastTime = time;
  }
}

export const surfaceMotion = new SurfaceMotion();
