import { afterEach, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import {
  RUNES, RUNE_CHOICE_XP, RUNE_IDS, RUNE_LEVEL_XP, RUNE_MAX_LEVEL, RUNE_MAX_XP, RUNE_NUMBERS, createDefaultRuneBalance, runeFits, runeSummary, type RuneId,
} from '../../src/content/runes';
import { SPELL_SHOVE_TICKS, isSpellStunned } from '../../src/simulation/spellStatus';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { clearMagicSlot, equipMagic, selectMagicSlot, unlockMagic, type MagicAbility } from '../../src/simulation/magicStatus';
import { advancePlayerArrows, lightningDamage, playerArrows } from '../../src/simulation/playerArrows';
import {
  addRune, chooseRune, grantRuneXp, magicBarProgress, removeRune, runeChoices, runeLevel, slotRunes, takeRuneEvents,
} from '../../src/simulation/runes';
import { advanceSpellField } from '../../src/simulation/spellAreas';
import { advanceSpellTriggers } from '../../src/simulation/spellTriggers';
import { SPELL_PACKET_BUDGET, buildSpellPacket, preparePacket, type PacketSpell } from '../../src/simulation/spellPacket';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';
import { RunesPanel } from '../../src/ui/runesPanel';
import { SpellbookPanel, castSummary } from '../../src/ui/spellbookPanel';

const aim = { x: 1, y: 0 };
function world(...spells: MagicAbility[]): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 200; state.player.maxMana = 200;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  for (const spell of spells) unlockMagic(state, spell);
  return state;
}
function drifter(id: string, tiles: number, side = 0, hp = 5_000): RaiderState {
  return { id, kindId: 'drifter', x: 600 + Math.round(TILE_SIZE * tiles), y: 600 + Math.round(TILE_SIZE * side), hp, maxHp: hp, level: 1, targetBuildingId: null, nextAttackTick: 0 };
}
function give(state: GameState, slot: number, ...runes: [RuneId, number][]): void {
  for (const [id, level] of runes) {
    state.runeBook.learned[id] = RUNE_LEVEL_XP[level - 1]!;
    expect(addRune(state, slot, id)).toMatchObject({ ok: true });
  }
}
function fly(state: GameState, ticks = 40): void {
  for (let i = 0; i < ticks; i++) { state.tick += 1; advancePlayerArrows(state); advanceSpellField(state); advanceSpellTriggers(state); }
}
const taken = (state: GameState, id: string) => { const body = state.raiders.find(r => r.id === id)!; return body.maxHp - body.hp; };
const packet = (state: GameState, spell: PacketSpell) => preparePacket(state, buildSpellPacket(state, spell));

describe('magic slots', () => {
  it('hold the same spell more than once, each with its own runes, and cast the one in hand', () => {
    const state = world('lightning');
    expect(state.magicSlots.map(slot => slot?.spell ?? null)).toEqual(['lightning', null, null, null]);
    expect(equipMagic(state, 'lightning', 2).ok).toBe(true);
    give(state, 0, ['damage', 2]);
    give(state, 2, ['multishot', 1]);
    expect(selectMagicSlot(state, 0).ok).toBe(true);
    expect(packet(state, 'lightning')).toMatchObject({ damageBps: 13_000, extras: [] });
    expect(selectMagicSlot(state, 2).ok).toBe(true);
    expect(packet(state, 'lightning').damageBps).toBe(10_000);
    expect(packet(state, 'lightning').extras).toHaveLength(1);
    expect(selectMagicSlot(state, 1)).toEqual({ ok: false, message: 'Slot 7 is empty' });
  });

  it('take three different unlocked runes that fit, and never Gravity with Knockback', () => {
    const state = world('lightning', 'shield', 'gale');
    expect(addRune(state, 0, 'damage').message).toContain('not unlocked');
    for (const id of RUNE_IDS) state.runeBook.learned[id] = 0;
    expect(addRune(state, 3, 'damage').message).toContain('Put a spell in');
    expect(addRune(state, 1, 'damage').message).toContain('does nothing');
    expect(addRune(state, 1, 'speed').ok).toBe(true);
    expect(addRune(state, 2, 'speed').ok).toBe(false);
    expect(addRune(state, 0, 'gravity').ok).toBe(true);
    expect(addRune(state, 0, 'gravity').message).toContain('already');
    expect(addRune(state, 0, 'knockback').message).toContain('undo each other');
    addRune(state, 0, 'damage'); addRune(state, 0, 'stun');
    expect(addRune(state, 0, 'leech').message).toContain('full');
    expect(removeRune(state, 0, 'stun').ok).toBe(true);
    expect(addRune(state, 0, 'leech').ok).toBe(true);
    // Another spell keeps the runes that work on it.
    expect(equipMagic(state, 'shield', 0).ok).toBe(true);
    expect(state.magicSlots[0]!.runes).toEqual([]);
    expect(clearMagicSlot(state, 0).ok).toBe(true);
    expect(state.magicSlots[0]).toBeNull();
  });

  it('runes change in a fight; spells do not', () => {
    const state = world('lightning');
    state.runeBook.learned.damage = 0;
    state.raiders.push({ ...drifter('r', 3), chasingPlayer: true });
    expect(addRune(state, 0, 'damage').ok).toBe(true);
    expect(equipMagic(state, 'lightning', 1).ok).toBe(false);
    expect(clearMagicSlot(state, 0).ok).toBe(false);
  });
});

describe('unlocking and levels', () => {
  it('any spell fills the magic bar, and each fill is one rune of the player’s choice', () => {
    const state = world('lightning');
    expect(chooseRune(state, 'stun').ok).toBe(false);
    grantRuneXp(state, RUNE_CHOICE_XP[0]! - 1, []);
    expect(runeChoices(state)).toBe(0);
    expect(magicBarProgress(state)).toEqual({ into: RUNE_CHOICE_XP[0]! - 1, needed: RUNE_CHOICE_XP[0] });
    grantRuneXp(state, 1, []);
    expect(takeRuneEvents(state)).toEqual([{ kind: 'choice' }]);
    expect(chooseRune(state, 'stun').ok).toBe(true);
    expect(runeLevel(state, 'stun')).toBe(1);
    expect(runeChoices(state)).toBe(0);
    grantRuneXp(state, 1_000_000, []);
    for (const id of RUNE_IDS) if (id !== 'stun') expect(chooseRune(state, id).ok, id).toBe(true);
    expect(magicBarProgress(state)).toBeNull();
    expect(runeChoices(state)).toBe(0);
  });

  it('a hit levels the runes in that slot and no others', () => {
    const state = world('lightning');
    give(state, 0, ['damage', 1]);
    state.runeBook.learned.stun = 0;
    state.raiders.push(drifter('r', 2));
    castSelectedMagic(state, aim); fly(state);
    expect(state.runeBook.learned.damage).toBeGreaterThan(0);
    expect(state.runeBook.learned.stun).toBe(0);
    expect(state.runeBook.xp).toBe(state.runeBook.learned.damage);
    grantRuneXp(state, RUNE_LEVEL_XP[1]!, ['damage']);
    expect(takeRuneEvents(state)).toContainEqual({ kind: 'level', rune: 'damage', level: 2 });
    grantRuneXp(state, 1_000_000, ['damage']);
    expect(runeLevel(state, 'damage')).toBe(RUNE_MAX_LEVEL);
    expect(state.runeBook.learned.damage).toBe(RUNE_MAX_XP);
  });
});

describe('what each rune does', () => {
  const bolt = (...runes: [RuneId, number][]) => { const state = world('lightning'); give(state, 0, ...runes); return state; };

  it('Damage, Speed and Range scale by level, and no rune changes MP', () => {
    const plain = packet(world('lightning'), 'lightning');
    const tuned = packet(bolt(['damage', 3], ['speed', 5], ['range', 2]), 'lightning');
    expect(tuned.damageBps).toBe(14_500);
    expect(tuned.cooldownTicks).toBe(Math.round(plain.cooldownTicks * 0.6));
    expect(tuned.rangePx).toBe(Math.floor(plain.rangePx * 1.24));
    for (const id of RUNE_IDS) for (const spell of ['lightning', 'fireball', 'flame-nova', 'meteor'] as const) {
      const core = buildSpellPacket(world(spell), spell);
      expect(preparePacket(world(spell), core, undefined, { runes: runeFits(id, spell) ? [{ id, level: 5 }] : [] }).manaCost, `${id} ${spell}`).toBe(core.manaCost);
    }
  });

  it('Multishot fans one more shot a level at half damage; Double Shot fires again a moment later', () => {
    const multi = bolt(['multishot', 2]);
    castSelectedMagic(multi, aim);
    expect(playerArrows(multi)).toHaveLength(3);
    expect(new Set(playerArrows(multi).map(arrow => arrow.dy)).size).toBe(3);
    const double = bolt(['double-shot', 1]);
    double.raiders.push(drifter('r', 2));
    const hit = lightningDamage(double, 'raider'), { delayTicks } = RUNE_NUMBERS['double-shot'];
    castSelectedMagic(double, aim);
    const mana = double.player.mana;
    expect(playerArrows(double)).toHaveLength(1);
    fly(double, delayTicks - 1);
    const first = double.playerArrowFlight!.nextId;
    // Changing the slot or moving meanwhile changes neither the shot nor its price; it leaves from the player.
    removeRune(double, 0, 'double-shot');
    double.player.y += 4;
    fly(double, 1);
    expect(double.playerArrowFlight!.nextId).toBe(first + 1);
    expect(playerArrows(double).at(-1)!.originY).toBe(604);
    fly(double, 80);
    expect(double.playerArrowFlight!.nextId).toBe(first + 1);
    expect(taken(double, 'r')).toBe(hit + Math.floor(hit * 0.4));
    expect(double.player.mana).toBe(mana);
  });

  it('Double Shot repeats the whole Multishot fan, and at the top hits as hard as the first', () => {
    const state = bolt(['multishot', 2], ['double-shot', 5]);
    castSelectedMagic(state, aim);
    fly(state, RUNE_NUMBERS['double-shot'].delayTicks);
    expect(state.playerArrowFlight!.nextId).toBe(6);
    const plain = bolt(['double-shot', 5]);
    plain.raiders.push(drifter('r', 2));
    castSelectedMagic(plain, aim); fly(plain, 60);
    expect(taken(plain, 'r')).toBe(2 * lightningDamage(plain, 'raider'));
  });

  it('a volley stays inside the budget without losing damage', () => {
    const { extras, count } = preparePacket(world('lightning'), buildSpellPacket(world('lightning'), 'lightning'), undefined, { runes: [{ id: 'multishot', level: 10 }] });
    expect(count + extras.length).toBe(SPELL_PACKET_BUDGET.maxEmissions);
    expect(extras.reduce((sum, extra) => sum + extra.damageBps, 0)).toBeGreaterThan(49_900);
  });

  it('Ricochet jumps to the next enemy and Piercing passes through', () => {
    const jumping = bolt(['ricochet', 1]);
    jumping.raiders.push(drifter('a', 2), drifter('b', 2, 2), drifter('c', 2, 4));
    castSelectedMagic(jumping, aim); fly(jumping, 90);
    expect([taken(jumping, 'a') > 0, taken(jumping, 'b') > 0, taken(jumping, 'c') > 0]).toEqual([true, true, false]);
    const piercing = bolt(['piercing', 1], ['range', 5]);
    piercing.raiders.push(drifter('a', 1.5), drifter('b', 2.5), drifter('c', 3.5));
    castSelectedMagic(piercing, aim); fly(piercing, 90);
    expect([taken(piercing, 'a') > 0, taken(piercing, 'b') > 0, taken(piercing, 'c') > 0]).toEqual([true, true, false]);
  });

  it('Stun holds, Knockback throws back, Gravity drags neighbours to the enemy hit', () => {
    const stun = bolt(['stun', 5]);
    stun.raiders.push(drifter('r', 2));
    castSelectedMagic(stun, aim);
    for (let i = 0; i < 40 && taken(stun, 'r') === 0; i++) fly(stun, 1);
    expect(isSpellStunned(stun, 'raider', 'r')).toBe(true);
    const push = bolt(['knockback', 2]);
    push.raiders.push(drifter('r', 2));
    const from = push.raiders[0]!.x;
    castSelectedMagic(push, aim); fly(push, 40 + SPELL_SHOVE_TICKS);
    expect(push.raiders[0]!.x - from).toBeGreaterThan(TILE_SIZE);
    const pull = bolt(['gravity', 1]);
    pull.raiders.push(drifter('hit', 2), drifter('near', 2, 2), drifter('far', 2, 6));
    castSelectedMagic(pull, aim); fly(pull, 40 + SPELL_SHOVE_TICKS);
    const y = Object.fromEntries(pull.raiders.map(raider => [raider.id, raider.y]));
    expect(y['near']).toBeLessThan(600 + TILE_SIZE * 1.5);
    expect(y['near']).toBeGreaterThanOrEqual(600);
    expect(y['far']).toBe(600 + TILE_SIZE * 6);
  });

  it('Leech heals per hit up to its cap, and extra shots add none', () => {
    const state = world('flame-nova');
    give(state, 0, ['leech', 2]);
    state.player.hp = 10;
    for (let i = 0; i < 5; i++) state.raiders.push(drifter(`r${i}`, i % 2 ? 1 : -1, i / 5 - 0.5));
    castSelectedMagic(state, aim);
    expect(state.player.hp).toBe(10 + 2 * RUNE_NUMBERS.leech.maxBodies);
    const shots = bolt(['leech', 1], ['double-shot', 3]);
    shots.player.hp = 10; shots.raiders.push(drifter('r', 2));
    castSelectedMagic(shots, aim); fly(shots);
    expect(shots.player.hp).toBe(11);
  });

  it('Fireball’s Damage rune and extra shots reach living enemies at the figure they promise', () => {
    const blast = (...runes: [RuneId, number][]) => {
      const state = world('fireball'); give(state, 0, ...runes);
      state.player.mana = 20; state.raiders.push(drifter('r', 2));
      castSelectedMagic(state, aim); fly(state, 60);
      return taken(state, 'r');
    };
    const plain = blast();
    expect(plain).toBeGreaterThan(0);
    expect(blast(['damage', 2])).toBe(Math.floor(plain * 1.3));
    expect(blast(['multishot', 1]) - plain).toBeLessThanOrEqual(Math.floor(plain / 2));
    expect(blast(['double-shot', 1])).toBe(plain + Math.floor(plain * 0.4));
  });

  it('Speed shortens Shield, and Multishot drops more meteors', () => {
    const cooldown = (state: GameState) => { castSelectedMagic(state, aim); return state.actionCooldownUntilTick - state.tick; };
    const plain = cooldown(world('shield'));
    const quick = world('shield'); give(quick, 0, ['speed', 5]);
    expect(cooldown(quick)).toBe(Math.round(plain * 0.6));
    const rain = world('meteor'); give(rain, 0, ['multishot', 2]);
    castSelectedMagic(rain, aim);
    expect(rain.spellField!.impacts).toHaveLength(3);
  });
});

describe('saves', () => {
  const portable = (state: unknown, version = SAVE_SCHEMA_VERSION) => ({ meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION,
    contentVersion: version === SAVE_SCHEMA_VERSION ? CONTENT_VERSION : 130, appVersion: APP_VERSION, savedAt: 0 }, state: structuredClone(state) });

  it('a 164 save keeps its bar, turns modifiers into runes, and gets choices for the rest', () => {
    const old = world('lightning', 'meteor') as unknown as Record<string, unknown>;
    for (const key of ['magicSlots', 'runeBook', 'selectedMagicSlot']) delete old[key];
    delete (old['gameBalance'] as Record<string, unknown>)['runes'];
    old['equippedMagic'] = ['meteor', 'lightning'];
    old['learnedModifiers'] = ['chain', 'pierce', 'frost'];
    old['spellMastery'] = { lightning: { xp: 90, paths: [], modifiers: ['chain', 'frost', 'pierce'], name: 'Zap' } };
    const state = migrateToCurrent(portable(old, 164)).save.state as GameState;
    expect(state.magicSlots).toEqual([{ spell: 'meteor', runes: [] }, { spell: 'lightning', runes: ['ricochet', 'piercing'] }, null, null]);
    expect(state.runeBook.learned).toEqual({ ricochet: 200, piercing: 200 });
    expect(runeChoices(state)).toBe(1);
    expect(state.gameBalance.runes).toEqual(createDefaultRuneBalance());
    expect(state.spellMastery.lightning).toEqual({ xp: 90, paths: [] });
    expect(migrateToCurrent(portable(state)).save.state).toEqual(state);
  });

  it('a 165 save swaps Double Shot’s side-by-side numbers for the new ones', () => {
    const old = world('lightning');
    (old.gameBalance.runes as unknown as Record<string, unknown>)['double-shot'] = { shotsPerLevel: 1, gapPx: 3, damageBps: 5_000 };
    const state = migrateToCurrent(portable(old, 165)).save.state as GameState;
    expect(state.gameBalance.runes).toEqual(createDefaultRuneBalance());
  });

  it('round-trips a rune cast in flight, and refuses broken runes', () => {
    const state = world('lightning');
    give(state, 0, ['multishot', 1], ['double-shot', 1], ['leech', 1]);
    castSelectedMagic(state, aim);
    expect(migrateToCurrent(portable(state)).save.state).toEqual(state);
    const broken = (change: (state: GameState) => void) => { const copy = structuredClone(state); change(copy); return () => migrateToCurrent(portable(copy)); };
    expect(broken(s => { s.magicSlots.pop(); })).toThrow();
    expect(broken(s => { s.magicSlots[0]!.runes = ['damage', 'damage']; })).toThrow();
    expect(broken(s => { s.magicSlots[0]!.runes = ['damage', 'speed', 'range', 'stun']; })).toThrow();
    expect(broken(s => { s.magicSlots[1] = { spell: 'meteor', runes: [] }; })).toThrow();
    expect(broken(s => { s.runeBook.learned.damage = 1.5; })).toThrow();
  });
});

describe('the Magic menu', () => {
  afterEach(() => document.body.replaceChildren());
  const tap = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!.click();

  it('fills a slot: spell, runes, a blank, and the line of what it casts', () => {
    const state = world('lightning', 'fireball');
    state.runeBook.learned = { damage: 0, multishot: RUNE_LEVEL_XP[1]! };
    const book = new SpellbookPanel(document.body, state, () => {});
    book.open(3);
    expect(document.querySelector('[data-slot-editor]')!.textContent).toContain('Slot 9 · empty');
    tap('[data-slot-pick-spell="lightning"]');
    tap('[data-slot-add-rune="damage"]');
    tap('[data-slot-add-rune="multishot"]');
    expect(state.magicSlots[3]).toEqual({ spell: 'lightning', runes: ['damage', 'multishot'] });
    expect(document.querySelector('[data-slot-editor]')!.textContent).toContain('Slot 9 · Bolt + Damage I + Multishot II');
    expect(document.querySelectorAll('[data-slot-blank]')).toHaveLength(1);
    expect(castSummary(state, 3)).toContain('115% damage · 3 shots');
    tap('[data-slot-remove-rune="damage"]');
    expect(state.magicSlots[3]!.runes).toEqual(['multishot']);
    // Slot 6 is untouched.
    expect(slotRunes(state, 0)).toEqual([]);
    tap('[data-slot-clear]');
    expect(state.magicSlots[3]).toBeNull();
    book.destroy();
  });

  it('the Runes page unlocks the rune the player picks', () => {
    const state = world('lightning');
    const panel = new RunesPanel(state, () => {});
    document.body.appendChild(panel.element);
    panel.open();
    expect(document.querySelectorAll('[data-rune]')).toHaveLength(RUNE_IDS.length);
    expect(document.querySelector<HTMLButtonElement>('[data-rune-unlock="leech"]')!.disabled).toBe(true);
    grantRuneXp(state, RUNE_CHOICE_XP[0]!, []);
    panel.render();
    tap('[data-rune-unlock="leech"]');
    expect(runeLevel(state, 'leech')).toBe(1);
    expect(document.querySelector('[data-rune="leech"]')!.textContent).toContain('Leech I');
    expect(document.querySelector('[data-rune="leech"]')!.textContent).toContain(runeSummary(state.gameBalance.runes, 'leech', 2));
    expect(RUNES.leech.label).toBe('Leech');
  });
});
