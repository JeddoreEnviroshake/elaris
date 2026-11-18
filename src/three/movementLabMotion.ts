/** Ease discrete stair rises without delaying the player's jump or fall trajectory. */
export class LabStepSmoother {
  private offset = 0;
  private velocity = 0;

  reset(): void { this.offset = 0; this.velocity = 0; }

  update(previousY: number, y: number, wasGrounded: boolean, grounded: boolean, dt: number): number {
    const rise = y - previousY;
    if (wasGrounded && grounded && rise > 0 && rise <= .321) this.offset += rise;
    // Exact critically damped spring: continuous velocity across successive risers,
    // no overshoot or frame-rate-dependent interpolation. Only the stair offset
    // is eased; airborne motion is still presented directly from the simulation.
    const frequency = 22;
    const decay = Math.exp(-frequency * dt);
    const change = (this.velocity + frequency * this.offset) * dt;
    this.velocity = (this.velocity - frequency * change) * decay;
    this.offset = (this.offset + change) * decay;
    return y - this.offset;
  }
}
