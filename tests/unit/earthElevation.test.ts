import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/simulation/state';
import { createGridMovementState, requestJump, stepMovement, type MoveIntent } from '../../src/simulation/commands';
import { enterWorldArea } from '../../src/simulation/areas';
import { enterTemple, leaveTemple, templePlatforms, templeRespawnPoint } from '../../src/simulation/temples';
import { templeDefinition } from '../../src/content/temples';
import { buildVerticalIndex, floorAt } from '../../src/simulation/verticalMovement';
import { advancePlayerArrows, fireLightningBolt, playerArrows } from '../../src/simulation/playerArrows';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';

function fixture(x = 70.5, y = 91.5, elevation = 0) {
  const state = createInitialState(731), movement = createGridMovementState();
  enterWorldArea(state, 3, 3);
  const door = templeDefinition('earth').door;
  state.player.x = (door.tileX + .5) * 16; state.player.y = (door.tileY + .5) * 16;
  expect(enterTemple(state, 'earth').ok).toBe(true);
  state.player.x = x * 16; state.player.y = y * 16;
  if (elevation) state.player.elevation = elevation;
  const tick = (dx = 0, dy = 0, count = 1) => {
    const intent: MoveIntent = { x: dx, y: dy, slow: false, continuous: true };
    for (let i = 0; i < count; i++) stepMovement(state, intent, 1000 / 60, movement);
  };
  const walkX = (target: number, direction: number) => {
    for (let i = 0; i < 400 && (direction < 0 ? state.player.x > target * 16 : state.player.x < target * 16); i++) tick(direction);
    expect(Math.abs(state.player.x / 16 - target)).toBeLessThan(.2);
  };
  return { state, movement, tick, walkX };
}

describe('Earth Temple courtyard movement', () => {
  it('climbs the gallery, jumps the break both ways and descends without spells', () => {
    const { state, movement, tick, walkX } = fixture();
    walkX(63.5, -1); expect(state.player.elevation).toBe(2200);
    requestJump(movement); walkX(61, -1); tick(0, 0, 45);
    expect(state.player.elevation).toBe(2200);
    requestJump(movement); walkX(64, 1); tick(0, 0, 45);
    expect(state.player.elevation).toBe(2200);
    walkX(71, 1); tick(0, 0, 10); expect(state.player.elevation ?? 0).toBe(0);
    expect(state.unlockedMagic).not.toContain('levitation');
  });

  it('returns a missed jump to the gallery without losing health, supplies or puzzle progress', () => {
    const { state, tick, walkX } = fixture();
    walkX(63.4, -1);
    const hp = state.player.hp, inventory = { ...state.inventory };
    state.elementalTemples.temples.earth.solvedChambers.push('held-breath');
    let returned = false;
    for (let i = 0; i < 100; i++) {
      const before = state.player.x; tick(-1);
      if (state.player.x > before + 8) { returned = true; break; }
    }
    expect(returned).toBe(true); expect(state.player.elevation).toBe(2200);
    expect(state.player.hp).toBe(hp); expect(state.inventory).toEqual(inventory);
    expect(state.elementalTemples.temples.earth.solvedChambers).toContain('held-breath');
  });

  it('supports the overlook above an underpass and bumps the head beneath the same slab', () => {
    const { state, tick, movement } = fixture(86.5, 94.5);
    tick(0, -1, 75); expect(state.player.elevation).toBe(2200);
    const index = buildVerticalIndex([], templePlatforms(state));
    expect(floorAt(index, 86.5 * 16, 88 * 16, 2500).top).toBe(2200);
    const below = fixture(86.5, 88.5); below.tick();
    expect(below.state.player.elevation ?? 0).toBe(0);
    requestJump(below.movement); let peak = 0;
    for (let i = 0; i < 45; i++) { below.tick(); peak = Math.max(peak, below.state.player.elevation ?? 0); }
    expect(peak).toBeLessThanOrEqual(250);
    expect(movement.grounded).toBe(true);
  });

  it('keeps the four-tile sigil chasm gated even while jumping', () => {
    const { state, movement, tick } = fixture(55.5, 91.5);
    requestJump(movement); tick(-1, 0, 100);
    expect(state.player.x / 16).toBeGreaterThanOrEqual(54);
    expect(state.templeInstance!.parts['fs-bridge']).toMatchObject({ lowered: false });
  });

  it('recovers old saves in the new gap and atop a newly authored stair', () => {
    const gap = fixture(62.5, 91.5), shrine = templeRespawnPoint(gap.state)!;
    gap.tick(); expect(gap.state.player.x).toBe(shrine.x); expect(gap.state.player.y).toBe(shrine.y);
    const stairs = fixture(67, 91.5); stairs.tick(); expect(stairs.state.player.elevation).toBeGreaterThan(1000);
    expect(stairs.movement.grounded).toBe(true);
    const gallery = fixture(64.5, 91.5); gallery.tick(); expect(gallery.state.player.elevation).toBe(2200);
  });

  it('resumes an elevated save on its platform, and exits on overworld ground', () => {
    const { state, tick } = fixture(64.5, 91.5, 2200);
    tick(); expect(state.player.elevation).toBe(2200);
    state.player.verticalVelocity = 50; state.player.hoverElevation = 4000;
    expect(leaveTemple(state).ok).toBe(true);
    expect(state.player.elevation).toBeUndefined(); expect(state.player.verticalVelocity).toBeUndefined();
    expect(state.player.hoverElevation).toBeUndefined();
  });

  it('launches spells at the player’s raised height and keeps that height in flight', () => {
    const { state } = fixture(86.5, 88.5, 2200);
    state.unlockedMagic = ['lightning']; state.player.mana = 100;
    expect(fireLightningBolt(state, { x: 1, y: 0 }).ok).toBe(true);
    expect(playerArrows(state)[0]!.height).toBe(3.25);
    state.tick++; advancePlayerArrows(state);
    expect(playerArrows(state)[0]!.height).toBe(3.25);
  });

  it('upgrades a v109 temple save without losing its height, progress, supplies or elevated projectile', () => {
    const { state } = fixture(64.5, 91.5, 2200);
    state.elementalTemples.temples.earth.solvedChambers = ['held-breath'];
    state.unlockedMagic = ['lightning'];
    expect(fireLightningBolt(state, { x: 1, y: 0 }).ok).toBe(true);
    const raw = { meta: { saveVersion: 109, contentVersion: 81, worldGenVersion: WORLD_GEN_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
    const migrated = migrateToCurrent(JSON.parse(JSON.stringify(raw))).save;
    expect(migrated.meta).toMatchObject({ saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION });
    expect(migrated.state.player.elevation).toBe(2200);
    expect(migrated.state.elementalTemples).toEqual(state.elementalTemples);
    expect(migrated.state.templeInstance).toEqual(state.templeInstance);
    expect(migrated.state.inventory).toEqual(state.inventory);
    expect(migrated.state.playerArrowFlight!.arrows[0]!.originHeight).toBe(3250);
    migrated.state.playerArrowFlight!.arrows[0]!.originHeight = .5;
    expect(() => migrateToCurrent(migrated)).toThrow();
  });
});
