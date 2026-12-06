import { describe, expect, it } from 'vitest';
import { TEMPLE_FOG_TICKS_TO_DEATH, type TemplePartDefinitionOf, type TemplePartState } from '../../src/content/templeParts';
import {
  advanceBrambles, advanceSigil, advanceStormRing, advanceVent, advanceWaterValve, chargeConduit, conditionTermMet, conditionMet, cycleWaterValve,
  flowPush, hitSeal, hitSigil, igniteBramble, initialPartState, lightBrazier, manaWellGain, openShortcut, openVent,
  partActive, resolveDoor, resolveFog, resolvePlate, strikeBarrier, templeFogDamage, waterFloorState, waterLevelDry,
} from '../../src/simulation/templeParts';

const base = { chamber: 'test', x: 10, y: 10 };
function state<K extends TemplePartState['kind']>(def: TemplePartDefinitionOf<K>, solved = false) {
  return initialPartState(def, solved, 0) as Extract<TemplePartState, { kind: K }>;
}

describe('temple puzzle parts', () => {
  it('target sigils latch, or stay lit for their window and then reset', () => {
    const latch: TemplePartDefinitionOf<'target-sigil'> = { ...base, id: 'a', kind: 'target-sigil', mode: 'latch' };
    const timed: TemplePartDefinitionOf<'target-sigil'> = { ...base, id: 'b', kind: 'target-sigil', mode: 'timed', ticks: 360 };
    const a = state(latch), b = state(timed);
    expect(hitSigil(latch, a, 5)).toBe(true); expect(hitSigil(latch, a, 6)).toBe(false);
    hitSigil(timed, b, 100);
    expect(advanceSigil(b, 459)).toBe(false); expect(b.lit).toBe(true);
    expect(advanceSigil(b, 460)).toBe(true); expect(b.lit).toBe(false);
    expect(advanceSigil(a, 100_000)).toBe(false); expect(a.lit).toBe(true);
  });

  it('a pressure plate is pressed by the player, a companion, a block or a counterweight', () => {
    const plate = state<'pressure-plate'>({ ...base, id: 'p', kind: 'pressure-plate' });
    const none = { player: false, companion: false, block: false, weight: false };
    expect(resolvePlate(plate, none)).toBe(false);
    for (const holder of ['player', 'companion', 'block', 'weight'] as const) {
      resolvePlate(plate, { ...none, [holder]: true });
      expect(plate.pressedBy).toBe(holder);
      expect(partActive(plate, 0)).toBe(true);
    }
    resolvePlate(plate, none); expect(partActive(plate, 0)).toBe(false);
  });

  it('cracked walls need a pick, roots an axe, brambles a sickle; thick bramble only burns', () => {
    const wallDef: TemplePartDefinitionOf<'cracked-wall'> = { ...base, id: 'w', kind: 'cracked-wall', hits: 2 };
    const wall = state(wallDef);
    expect(strikeBarrier(wallDef, wall, 'axe')).toEqual({ ok: false, reason: 'wrong-tool' });
    expect(strikeBarrier(wallDef, wall, 'pick')).toEqual({ ok: true, done: false, hitsLeft: 1 });
    expect(strikeBarrier(wallDef, wall, 'pick')).toEqual({ ok: true, done: true, hitsLeft: 0 });
    expect(strikeBarrier(wallDef, wall, 'pick')).toEqual({ ok: false, reason: 'already-clear' });
    const rootDef: TemplePartDefinitionOf<'root-barrier'> = { ...base, id: 'r', kind: 'root-barrier', hits: 1 };
    expect(strikeBarrier(rootDef, state(rootDef), 'axe')).toMatchObject({ ok: true, done: true });
    const thickDef: TemplePartDefinitionOf<'bramble'> = { ...base, id: 't', kind: 'bramble', hits: 1, thick: true };
    const thick = state(thickDef);
    expect(strikeBarrier(thickDef, thick, 'sickle')).toEqual({ ok: false, reason: 'too-thick' });
    expect(igniteBramble(thick, 0)).toBe(true); expect(thick.phase).toBe('burning');
  });

  it('fire spreads to touching brambles and burns them away for good', () => {
    const defs: TemplePartDefinitionOf<'bramble'>[] = [0, 1, 2, 5].map(offset => ({ ...base, id: `b${offset}`, kind: 'bramble', x: 10 + offset, hits: 3 }));
    const states: Record<string, TemplePartState> = Object.fromEntries(defs.map(def => [def.id, initialPartState(def, false, 0)]));
    igniteBramble(states['b0'] as Extract<TemplePartState, { kind: 'bramble' }>, 0);
    for (let tick = 0; tick <= 200; tick++) advanceBrambles(defs, states, tick);
    expect(['b0', 'b1', 'b2'].map(id => (states[id] as { phase: string }).phase)).toEqual(['gone', 'gone', 'gone']);
    expect((states['b5'] as { phase: string }).phase).toBe('intact');
  });

  it('temple fog has no grace period and kills from full health in about three seconds', () => {
    expect(templeFogDamage(100, 1, 0)).toBe(0);
    let dealt = 0, hp = 100, tick = 0;
    while (hp > 0 && tick < 1000) { tick++; const damage = templeFogDamage(100, tick, dealt); dealt += damage; hp -= damage; }
    expect(tick).toBe(TEMPLE_FOG_TICKS_TO_DEATH);
    // Damage starts within the first half second: no grace.
    expect(templeFogDamage(100, 30, 0)).toBeGreaterThan(0);
  });

  it('purifier vents clear their fog for a window, or while their plate is held', () => {
    const ventDef: TemplePartDefinitionOf<'purifier-vent'> = { ...base, id: 'v', kind: 'purifier-vent', fog: 'f', ticks: 120 };
    const vent = state(ventDef);
    const fog = state<'temple-fog'>({ ...base, id: 'f', kind: 'temple-fog', rects: [{ x: 0, y: 0, w: 2, h: 2 }] });
    expect(fog.active).toBe(true);
    openVent(ventDef, vent, 10);
    resolveFog(fog, true, partActive(vent, 50)); expect(fog.active).toBe(false);
    advanceVent(vent, false, 130); resolveFog(fog, true, partActive(vent, 130)); expect(fog.active).toBe(true);
    advanceVent(vent, true, 131); expect(partActive(vent, 131)).toBe(true);
  });

  it('seal stones need one big enough hit, and reset when a window is overshot', () => {
    const min: TemplePartDefinitionOf<'seal-stone'> = { ...base, id: 's', kind: 'seal-stone', minDamage: 30 };
    const seal = state(min);
    expect(hitSeal(min, seal, 29)).toBe('too-weak'); expect(seal.lastDamage).toBe(29);
    expect(hitSeal(min, seal, 30)).toBe('broken'); expect(hitSeal(min, seal, 99)).toBe('already-broken');
    const window: TemplePartDefinitionOf<'seal-stone'> = { ...base, id: 'w', kind: 'seal-stone', minDamage: 40, maxDamage: 50 };
    const windowed = state(window);
    expect(hitSeal(window, windowed, 55)).toBe('too-strong'); expect(windowed.broken).toBe(false);
    expect(hitSeal(window, windowed, 45)).toBe('broken');
  });

  it('braziers light from Lightning or Fireball but never from arrows', () => {
    const brazier = state<'brazier'>({ ...base, id: 'b', kind: 'brazier' });
    expect(lightBrazier(brazier, 'arrow')).toBe(false);
    expect(lightBrazier(brazier, 'lightning')).toBe(true); expect(brazier.lit).toBe(true);
  });

  it('conduit crystals relay a bolt down the chain', () => {
    const defs: TemplePartDefinitionOf<'conduit-crystal'>[] = [
      { ...base, id: 'c1', kind: 'conduit-crystal', next: 'c2', ticks: 60 },
      { ...base, id: 'c2', kind: 'conduit-crystal', next: 'c1', ticks: 90 },
    ];
    const states: Record<string, TemplePartState> = Object.fromEntries(defs.map(def => [def.id, initialPartState(def, false, 0)]));
    expect(chargeConduit(defs, states, 'c1', 10)).toEqual(['c1', 'c2']);
    expect(partActive(states['c2'], 99)).toBe(true); expect(partActive(states['c1'], 70)).toBe(false);
  });

  it('water valves cycle high → mid → low and decide which floors are dry', () => {
    const def: TemplePartDefinitionOf<'water-valve'> = { ...base, id: 'v', kind: 'water-valve', initial: 'high' };
    const valve = state<'water-valve'>(def);
    expect(waterLevelDry('high', 'mid')).toBe(false); expect(waterLevelDry('high', 'high')).toBe(true);
    cycleWaterValve(def, valve, 0); expect(valve.level).toBe('mid'); expect(waterLevelDry('mid', 'mid')).toBe(true);
    cycleWaterValve(def, valve, 0); expect(valve.level).toBe('low'); expect(waterLevelDry('low', 'low')).toBe(true);
    cycleWaterValve(def, valve, 0); expect(valve.level).toBe('high');
    expect(valve.resetAtTick).toBeNull();
  });

  it('a sluice flows back to its level on time, and every shot restarts the clock', () => {
    const def: TemplePartDefinitionOf<'water-valve'> = { ...base, id: 'v', kind: 'water-valve', initial: 'high', resetTicks: 600 };
    const valve = state<'water-valve'>(def);
    cycleWaterValve(def, valve, 100); expect(valve).toMatchObject({ level: 'mid', resetAtTick: 700 });
    cycleWaterValve(def, valve, 300); expect(valve).toMatchObject({ level: 'low', resetAtTick: 900 });
    expect(advanceWaterValve(def, valve, 899)).toBe(false);
    expect(advanceWaterValve(def, valve, 900)).toBe(true); expect(valve).toMatchObject({ level: 'high', resetAtTick: null });
    expect(initialPartState({ ...def, solvedLevel: 'low' }, true, 0)).toMatchObject({ level: 'low' });
  });

  it('water floors: passages and pools drain, pontoons float, and valve terms test levels', () => {
    const rect = { x: 0, y: 0, w: 1, h: 1 };
    expect(waterFloorState({ id: 'p', valve: 'v', kind: 'passage', floor: 'mid', rect }, 'high')).toBe('flooded');
    expect(waterFloorState({ id: 'p', valve: 'v', kind: 'passage', floor: 'mid', rect }, 'mid')).toBe('dry');
    expect(waterFloorState({ id: 'p', valve: 'v', kind: 'pool', floor: 'low', rect }, 'mid')).toBe('flooded');
    expect(waterFloorState({ id: 'p', valve: 'v', kind: 'pontoon', floor: 'high', rect }, 'high')).toBe('afloat');
    expect(waterFloorState({ id: 'p', valve: 'v', kind: 'pontoon', floor: 'high', rect }, 'mid')).toBe('sunk');
    const parts: Record<string, TemplePartState> = { v: { kind: 'water-valve', level: 'mid', resetAtTick: null } };
    expect(conditionTermMet('v=mid', parts, 0)).toBe(true); expect(conditionTermMet('v=high', parts, 0)).toBe(false);
    expect(conditionTermMet('v@mid', parts, 0)).toBe(true); expect(conditionTermMet('v@high', parts, 0)).toBe(false);
    expect(conditionTermMet('v@low', parts, 0)).toBe(true);
  });

  it('currents push twice as hard while levitating', () => {
    const current: TemplePartDefinitionOf<'current'> = { ...base, id: 'c', kind: 'current', rect: { x: 0, y: 0, w: 4, h: 4 }, dx: 1, dy: 0, pxPerSecond: 48 };
    const sum = (levitating: boolean) => Array.from({ length: 60 }, (_, tick) => flowPush(current, tick, levitating).x).reduce((a, b) => a + b, 0);
    expect(sum(false)).toBe(48); expect(sum(true)).toBe(96);
  });

  it('storm rings telegraph, then strike on their rhythm', () => {
    const ringDef: TemplePartDefinitionOf<'storm-ring'> = { ...base, id: 's', kind: 'storm-ring', rect: { x: 0, y: 0, w: 3, h: 3 }, periodTicks: 120, warningTicks: 45, damage: 20 };
    const ring = state(ringDef);
    expect(advanceStormRing(ringDef, ring, 74).changed).toBe(false);
    expect(advanceStormRing(ringDef, ring, 75)).toEqual({ changed: true, strike: false }); expect(ring.warning).toBe(true);
    expect(advanceStormRing(ringDef, ring, 120)).toEqual({ changed: true, strike: true }); expect(ring.nextStrikeTick).toBe(240);
  });

  it('latch doors stay open; plain doors follow their condition; shortcuts open from inside only', () => {
    const latch: TemplePartDefinitionOf<'door'> = { ...base, id: 'd', kind: 'door', latch: true, when: { all: ['x'] } };
    const plain: TemplePartDefinitionOf<'door'> = { ...base, id: 'e', kind: 'door', latch: false, when: { all: ['x'] } };
    const a = state(latch), b = state(plain);
    resolveDoor(latch, a, true); resolveDoor(plain, b, true); resolveDoor(latch, a, false); resolveDoor(plain, b, false);
    expect(a.open).toBe(true); expect(b.open).toBe(false);
    const shortcut: TemplePartDefinitionOf<'shortcut-door'> = { ...base, id: 's', kind: 'shortcut-door', w: 3, insideDx: 0, insideDy: -1 };
    const door = state(shortcut);
    expect(openShortcut(shortcut, door, 11, 12)).toBe('wrong-side');
    expect(openShortcut(shortcut, door, 11, 9)).toBe('opened');
  });

  it('conditions combine parts and the boss', () => {
    const parts: Record<string, TemplePartState> = { a: { kind: 'brazier', lit: true }, b: { kind: 'brazier', lit: false } };
    expect(conditionMet({ all: ['a'] }, parts, 0, false)).toBe(true);
    expect(conditionMet({ all: ['a', 'b'] }, parts, 0, false)).toBe(false);
    expect(conditionMet({ all: ['boss:defeated'] }, parts, 0, true)).toBe(true);
  });

  it('mana wells refill exactly their rate each second', () => {
    const well: TemplePartDefinitionOf<'mana-well'> = { ...base, id: 'm', kind: 'mana-well', rect: { x: 0, y: 0, w: 2, h: 2 }, manaPerSecond: 10 };
    expect(Array.from({ length: 60 }, (_, tick) => manaWellGain(well, tick)).reduce((a, b) => a + b, 0)).toBe(10);
  });

  it('parts in a solved chamber start in their solution state, decoys excepted', () => {
    expect(initialPartState({ ...base, id: 'w', kind: 'cracked-wall', hits: 3 }, true, 0)).toMatchObject({ broken: true });
    expect(initialPartState({ ...base, id: 'w', kind: 'cracked-wall', hits: 3, floodsFog: 'f' }, true, 0)).toMatchObject({ broken: false });
    expect(initialPartState({ ...base, id: 'b', kind: 'bramble', hits: 3 }, true, 0)).toMatchObject({ phase: 'gone' });
    expect(initialPartState({ ...base, id: 's', kind: 'target-sigil', mode: 'timed', ticks: 60 }, true, 0)).toMatchObject({ lit: false });
  });
});
