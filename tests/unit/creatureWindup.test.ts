import { describe, expect, it } from 'vitest';
import { StateSoundWatcher, soundFrameFrom } from '../../src/audio/stateSounds';
import { FIXED_STEP_MS } from '../../src/config/platform';
import { createDefaultGameBalance } from '../../src/config/balance';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { CREATURE_DEFINITIONS, creatureDefinition } from '../../src/content/creatures';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { validateGameBalance } from '../../src/simulation/admin';
import { createGridMovementState, NO_MOVE, stepMovement } from '../../src/simulation/commands';
import { advanceWildCreatures, provokeCreature } from '../../src/simulation/creatureCombat';
import { strikeCreatureMelee } from '../../src/simulation/creatureStrike';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import {
  COUNTER_DAMAGE_BPS, CREATURE_COUNTER_STAGGER_TICKS, counterCreatureHit, raiderOpen, windupProgress,
} from '../../src/simulation/enemyWindup';
import { multipliedDamage } from '../../src/simulation/strike';
import { createInitialState, type GameState, type SpeciesId, type WildCreatureState } from '../../src/simulation/state';
import { isStaggered, offerToCreature, tameChance } from '../../src/simulation/tameChance';
import { newWildCreature } from '../../src/simulation/worldGeneration';
import { CREATURE_SHOT_TICKS, CreatureShots, creatureTell } from '../../src/three/creatureTells';

const profileOf = (id: SpeciesId) => creatureDefinition(id).encounter;

/** One provoked creature, close enough to attack, on open ground far from town. */
function facing(speciesId: SpeciesId, distance = Math.max(12, profileOf(speciesId).preferredRangePx)): { state: GameState; creature: WildCreatureState } {
  const state = createInitialState(77);
  state.player.x = state.player.y = 600;
  const creature = newWildCreature(`test-${speciesId}`, speciesId, 600 + distance, 600);
  state.wildCreatures = [creature];
  provokeCreature(state, creature);
  creature.fleeUntilTick = 0;
  return { state, creature };
}

function step(state: GameState): void { state.tick += 1; advanceWildCreatures(state); }

/** Run until the wind-up has started, then to the tick before its impact. */
function windUp(state: GameState, creature: WildCreatureState): void {
  for (let i = 0; i < 60 && creature.impactTick === undefined; i++) step(state);
  while (state.tick < creature.impactTick! - 1) step(state);
}

/** Step off the mark just before impact, then back again. */
function dodge(state: GameState, creature: WildCreatureState): void {
  windUp(state, creature);
  state.player.y += 14;
  step(state);
  state.player.y -= 14;
}

describe.each(CREATURE_DEFINITIONS.map(definition => definition.speciesId))('a warned %s attack', (id) => {
  const { windupTicks, openTicks, attackIntervalTicks } = profileOf(id);

  it('gives time to react, and fits inside its interval', () => {
    expect(windupTicks).toBeGreaterThanOrEqual(24);
    expect(windupTicks).toBeLessThan(attackIntervalTicks / 2);
    expect(openTicks).toBeGreaterThan(0);
  });

  it('stands still, hurts nobody before impact, and lands on a player who stayed', () => {
    const { state, creature } = facing(id), hp = state.player.hp;
    windUp(state, creature);
    const at = [creature.x, creature.y], started = creature.windupStartTick!;
    expect(creature.impactTick! - started).toBe(windupTicks);
    expect(state.player.hp).toBe(hp);
    step(state);
    expect(state.player.hp).toBeLessThan(hp);
    expect([creature.x, creature.y]).toEqual(at);
    expect(creature.impactTick).toBeUndefined();
    expect(raiderOpen(state, creature)).toBe(false);
    // The warning costs no cadence.
    expect(creature.nextAttackTick).toBe(started + attackIntervalTicks);
  });

  it('misses a player who stepped aside, and stands open for one counter', () => {
    const { state, creature } = facing(id), hp = state.player.hp;
    dodge(state, creature);
    expect(state.player.hp).toBe(hp);
    expect(creature.openUntilTick).toBe(state.tick + openTicks);
    const at = [creature.x, creature.y];
    step(state);
    expect([creature.x, creature.y]).toEqual(at);
    expect(counterCreatureHit(state, creature, 20)).toEqual({ damage: multipliedDamage(20, COUNTER_DAMAGE_BPS), countered: true });
    expect(creature.staggerUntilTick).toBe(state.tick + CREATURE_COUNTER_STAGGER_TICKS);
    expect(counterCreatureHit(state, creature, 20)).toEqual({ damage: 20, countered: false });
    expect(() => canonicalizeGameState(state)).not.toThrow();
  });
});

describe('creature wind-ups', () => {
  it('can be dodged with the ordinary walk, reacting halfway through', () => {
    const { state, creature } = facing('snarlfox'), hp = state.player.hp;
    const movement = createGridMovementState();
    for (let i = 0; i < 60 && creature.impactTick === undefined; i++) stepMovement(state, NO_MOVE, FIXED_STEP_MS, movement);
    const impact = creature.impactTick!, react = creature.windupStartTick! + 16;
    while (state.tick < react) stepMovement(state, NO_MOVE, FIXED_STEP_MS, movement);
    while (state.tick < impact) stepMovement(state, { x: 0, y: 1, slow: false, continuous: true }, FIXED_STEP_MS, movement);
    expect(state.player.hp).toBe(hp);
    expect(raiderOpen(state, creature)).toBe(true);
  });

  it.each(['snarlfox', 'quillfinch', 'mistmoth', 'slingtail'] as const)('a %s tuned to a reach shorter than its preferred distance still lands its hits', (id) => {
    const { state, creature } = facing(id, 60), hp = state.player.hp = state.player.maxHp = 900;
    const { encounter } = creatureDefinition(id);
    Object.assign(state.gameBalance.creatures[id], { attackRangePx: 16 });
    for (let i = 0; i < encounter.attackIntervalTicks + 60; i++) { provokeCreature(state, creature); creature.fleeUntilTick = 0; step(state); }
    expect(state.player.hp).toBeLessThan(hp);
  });

  it('a counter hits harder, says so, and helps the next snare', () => {
    const { state, creature } = facing('bulwark-boar');
    dodge(state, creature);
    const before = tameChance(state, creature).parts.stagger, hp = creature.hp;
    const result = strikeCreatureMelee(state, creature.id);
    expect(result).toMatchObject({ ok: true, countered: true });
    expect(result.message).toMatch(/^Counter! /);
    const plain = facing('bulwark-boar');
    strikeCreatureMelee(plain.state, plain.creature.id);
    expect(hp - creature.hp).toBeGreaterThan(plain.creature.maxHp - plain.creature.hp);
    expect(isStaggered(state, creature)).toBe(true);
    expect(tameChance(state, creature).parts.stagger).toBeGreaterThan(before);
  });

  it('a counter never shortens the stagger from being worn down', () => {
    const { state, creature } = facing('tuftle');
    creature.staggerUntilTick = 500; creature.openUntilTick = state.tick + 5;
    counterCreatureHit(state, creature, 5);
    expect(creature.staggerUntilTick).toBe(500);
  });

  it('food, a stagger and leaving for safety each break the wind-up', () => {
    const fed = facing('tuftle');
    windUp(fed.state, fed.creature);
    fed.state.inventory.berry = 1;
    expect(offerToCreature(fed.state, fed.creature.id).ok).toBe(true);
    const reeling = facing('tuftle');
    windUp(reeling.state, reeling.creature);
    reeling.creature.staggerUntilTick = reeling.state.tick + 30;
    const safe = facing('tuftle');
    windUp(safe.state, safe.creature);
    safe.state.player.hp = 0;
    for (const { state, creature } of [fed, reeling, safe]) {
      const hp = state.player.hp;
      step(state); step(state);
      expect(state.player.hp).toBe(hp);
      expect(creature).not.toHaveProperty('impactTick');
      expect(creature).not.toHaveProperty('strikeX');
    }
  });

  it('hits at once when Admin sets the wind-up to 0, and refuses one longer than the interval', () => {
    const { state, creature } = facing('tuftle'), hp = state.player.hp;
    state.gameBalance.creatures.tuftle.windupTicks = 0;
    step(state);
    expect(state.player.hp).toBeLessThan(hp);
    expect(creature.impactTick).toBeUndefined();
    const balance = createDefaultGameBalance();
    expect(validateGameBalance(balance)).toBeNull();
    balance.creatures.tuftle.windupTicks = balance.creatures.tuftle.attackIntervalTicks;
    expect(validateGameBalance(balance)).toMatch(/wind-up must be shorter/);
  });

  it('gives an older save its wind-ups, keeps tuned values, and loads mid-swing', () => {
    const { state, creature } = facing('snarlfox');
    windUp(state, creature);
    const meta = { worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: 'test', savedAt: 0 };
    const old = structuredClone(state) as unknown as { gameBalance: { creatures: Record<string, Record<string, unknown>>; raiders: Record<string, Record<string, unknown>> } };
    for (const entry of [...Object.values(old.gameBalance.creatures), old.gameBalance.raiders['breaker']!, old.gameBalance.raiders['poacher']!]) {
      delete entry['windupTicks']; delete entry['openTicks'];
    }
    old.gameBalance.creatures['quillfinch']!['attackIntervalTicks'] = 10;
    old.gameBalance.raiders['poacher']!['windupTicks'] = 0;
    const loaded = migrateToCurrent({ meta: { ...meta, saveVersion: 168 }, state: old } as never).save;
    expect(loaded.meta.saveVersion).toBe(SAVE_SCHEMA_VERSION);
    const { creatures, raiders } = loaded.state.gameBalance;
    expect(creatures.snarlfox.windupTicks).toBe(profileOf('snarlfox').windupTicks);
    expect(creatures.quillfinch.windupTicks).toBe(9);
    expect(raiders.breaker.windupTicks).toBe(50);
    expect(raiders.poacher.windupTicks).toBe(0);
    expect(validateGameBalance(loaded.state.gameBalance)).toBeNull();
    expect(loaded.state.wildCreatures[0]).toMatchObject({ impactTick: creature.impactTick, strikeX: 600, strikeY: 600 });
  });

  it('sounds the wind-up, the dodge and the counter once each', () => {
    const { state, creature } = facing('bulwark-boar'), tracker = new StateSoundWatcher();
    const listen = () => tracker.observe(soundFrameFrom(state, { indoors: false, strike: null }));
    state.tick = 100; listen();
    const heard: string[] = [];
    for (let i = 0; i < 60 && !raiderOpen(state, creature); i++) {
      if (creature.impactTick === state.tick + 1) state.player.y += 14;
      step(state); heard.push(...listen());
    }
    strikeCreatureMelee(state, creature.id); state.tick += 1; heard.push(...listen());
    expect(heard.filter(cue => ['enemy-windup', 'dodge', 'counter'].includes(cue))).toEqual(['enemy-windup', 'dodge', 'counter']);
  });
});

describe('what a creature shows', () => {
  it('draws back, holds, strikes on the impact tick, then slumps while open', () => {
    const { state, creature } = facing('craghopper');
    expect(creatureTell(state, creature, false, false)).toBeNull();
    for (let i = 0; i < 60 && creature.impactTick === undefined; i++) step(state);
    const shown: number[] = [];
    for (; state.tick <= creature.impactTick!; state.tick++) shown.push(creatureTell(state, creature, false, false)!.progress);
    state.tick = creature.impactTick! - 1;
    expect(shown[0]).toBe(0);
    expect(shown.every((value, i) => i === 0 || value >= shown[i - 1]!)).toBe(true);
    expect(shown[Math.floor(shown.length / 2)]).toBeCloseTo(.18);
    expect(shown.at(-1)).toBeCloseTo(.41);
    state.player.y += 14; step(state);
    expect(creatureTell(state, creature, false, false)).toMatchObject({ motion: 'open', tell: 0 });
  });

  it('still warns under reduced motion', () => {
    const { state, creature } = facing('tuftle');
    windUp(state, creature);
    expect(creatureTell(state, creature, false, true)).toMatchObject({ motion: 'windup', progress: .18 });
    expect(creatureTell(state, creature, false, true)!.tell).toBeGreaterThan(.9);
  });

  it('flies a ranged shot onto the marked spot on the impact tick', () => {
    const { state, creature } = facing('snarlfox'), shots = new CreatureShots();
    windUp(state, creature);
    const impact = creature.impactTick!, drawn = (tick: number) => {
      state.tick = tick; shots.begin(); shots.add(state, creature);
      return shots.mesh.count;
    };
    expect(windupProgress(state, creature)).toBeLessThan(1);
    expect(drawn(impact - CREATURE_SHOT_TICKS)).toBe(0);
    expect(drawn(impact - CREATURE_SHOT_TICKS + 1)).toBe(1);
    expect(drawn(impact)).toBe(1);
    expect([shots.mesh.instanceMatrix.array[12], shots.mesh.instanceMatrix.array[14]]).toEqual([37.5, 37.5]);
    expect(drawn(impact + 1)).toBe(0);
    shots.dispose();
  });
});
