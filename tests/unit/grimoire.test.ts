import { OLD_MODIFIERS_ENABLED } from '../../src/content/runes';
import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import {
  COMBO_SPELLS, MASTERWORKS, MASTERWORK_IDS, comboKey, comboName, createDefaultMasterworkBalance, masterworkFor, masterworkSummary, parseCombo,
} from '../../src/content/masterworks';
import { MODIFIER_NUMBERS, modifierDefinition } from '../../src/content/spellModifiers';
import { SPELL_MASTERY } from '../../src/content/spellPaths';
import { WAND_SPELLS, wandModifiers } from '../../src/content/wands';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { validateGameBalance } from '../../src/simulation/admin';
import { GRIMOIRE_MAX_COMBOS, castIntoGrimoire, takeMasterworkDiscoveries } from '../../src/simulation/grimoire';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { selectMagic, unlockMagic } from '../../src/simulation/magicStatus';
import { advancePlayerArrows } from '../../src/simulation/playerArrows';
import { containerContents, openNearestContainer } from '../../src/simulation/worldContainers';
import { enterWorldArea } from '../../src/simulation/areas';
import { liveAreaSites, siteContainerLoot } from '../../src/simulation/sites';
import { advanceSpellField } from '../../src/simulation/spellAreas';
import { grantSpellXp } from '../../src/simulation/spellMastery';
import { SPELL_LEVEL_XP, SPELL_SLOT_LEVELS } from '../../src/content/spellLevels';
import { learnModifier, slotCombo, slotModifier } from '../../src/simulation/spellModifierSlots';
import { buildSpellPacket, preparePacket, type PacketSpell, type SpellPacket } from '../../src/simulation/spellPacket';
import { advanceSpellTriggers } from '../../src/simulation/spellTriggers';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';
import { breakWand, cycleWand, drawWand, grantWand, nextWand, rollRaiderWand, takeWandEvents } from '../../src/simulation/wands';

const aim = { x: 1, y: 0 };
type Mods = Parameters<typeof learnModifier>[1][];

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 200; state.player.maxMana = 200;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}
function drifter(id: string, x: number, y = 600, hp = 5_000): RaiderState {
  return { id, kindId: 'drifter', x, y, hp, maxHp: hp, level: 1, targetBuildingId: null, nextAttackTick: 0 };
}
function equip(state: GameState, spell: PacketSpell & keyof typeof SPELL_MASTERY, ...modifiers: Mods): void {
  unlockMagic(state, spell);
  grantSpellXp(state, spell, SPELL_LEVEL_XP[SPELL_SLOT_LEVELS[1]! - 1]!);
  for (const modifier of modifiers) { learnModifier(state, modifier); expect(slotModifier(state, spell, modifier).ok).toBe(true); }
  state.selectedMagic = spell;
}
function fly(state: GameState, ticks = 30): void {
  for (let i = 0; i < ticks; i++) { state.tick += 1; advancePlayerArrows(state); advanceSpellField(state); advanceSpellTriggers(state); }
}
const taken = (state: GameState, id: string) => { const body = state.raiders.find(r => r.id === id)!; return body.maxHp - body.hp; };
const resave = (state: GameState) => migrateToCurrent(structuredClone({
  meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state })).save.state;

describe('a cast keeps the modifiers it was paid for', () => {
  it('a mine goes off as it was laid, whatever is slotted later', () => {
    const run = (swap: boolean) => {
      const state = world();
      equip(state, 'flame-nova', 'mine');
      learnModifier(state, 'frost'); learnModifier(state, 'stun');
      expect(castSelectedMagic(state, aim).ok).toBe(true);
      expect(state.spellField!.mines![0]!.combo).toBe('flame-nova:mine');
      if (swap) slotCombo(state, 'flame-nova', ['stun', 'frost']);
      fly(state, MODIFIER_NUMBERS.mine.armTicks + 1);
      state.raiders.push(drifter('r', 600 + TILE_SIZE / 2));
      fly(state, 40);
      return state;
    };
    const plain = run(false), swapped = run(true);
    expect(taken(plain, 'r')).toBeGreaterThan(0);
    expect(swapped.raiders).toEqual(plain.raiders);
    expect(swapped.spellField?.effects).toEqual(plain.spellField?.effects);
  });

  it('an echo repeats the first cast even after its slots are emptied', () => {
    const state = world();
    equip(state, 'flame-nova', 'echo', 'frost');
    state.raiders.push(drifter('r', 600 + TILE_SIZE));
    castSelectedMagic(state, aim);
    expect(state.spellField!.casts![0]!.combo).toBe('flame-nova:frost+echo');
    const once = taken(state, 'r');
    slotCombo(state, 'flame-nova', []);
    // Emptied, Nova would burn again; the echo stays frost, so exactly one more hit lands.
    fly(state, 180);
    expect(taken(state, 'r')).toBe(once * 2);
  });

  it('a carried spell lands as it was when the carrier was cast', () => {
    const state = world();
    equip(state, 'flame-nova', 'frost');
    equip(state, 'lightning', 'carry');
    state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'flame-nova', runes: [] }, null, null];
    state.raiders.push(drifter('r', 600 + TILE_SIZE * 2));
    castSelectedMagic(state, aim);
    expect(state.playerArrowFlight!.arrows[0]!.payload!.carry!.combo).toBe('flame-nova:frost');
    expect(resave(state)).toEqual(state);
  });
});

describe('combo keys and names', () => {
  it('one combo has one key in any slot order, and only canonical keys parse', () => {
    expect(comboKey('lightning', ['storm', 'chain'])).toBe(comboKey('lightning', ['chain', 'storm']));
    expect(parseCombo(comboKey('lightning', ['storm', 'chain']))?.spell).toBe('lightning');
    expect(parseCombo('lightning')).toEqual({ spell: 'lightning', modifiers: [] });
    for (const bad of ['', 'levitation', 'lightning:', 'lightning:storm+chain', 'lightning:frost+storm', 'meteor:pierce', 'lightning:chain:storm', 'lightning:nope']) {
      expect(parseCombo(bad), bad).toBeNull();
    }
  });

  it('names read in plain words, and a Masterwork absorbs its own recipe', () => {
    expect(comboName('lightning', [])).toBe('Bolt');
    expect(comboName('lightning', ['chain', 'stun'])).toBe('Stunning Chain Bolt');
    expect(comboName('flame-nova', ['rapid', 'frost'])).toBe('Rapid Frost Nova');
    expect(comboName('fireball', ['mine', 'burst'])).toBe('Bursting Fireball Trap');
    expect(comboName('lightning', ['storm', 'stun', 'chain'])).toBe('Stunning Tempest');
    expect(comboName('lightning', ['storm', 'chain'], false)).toBe('Storm Chain Bolt');
  });
});

describe('Masterworks', () => {
  it('every recipe can be slotted, is unique, and is found with a spare modifier beside it', () => {
    const keys = new Set<string>();
    for (const id of MASTERWORK_IDS) {
      const { spell, modifiers } = MASTERWORKS[id];
      const key = comboKey(spell, modifiers);
      expect(parseCombo(key), id).not.toBeNull();
      keys.add(key);
      expect(masterworkFor(spell, modifiers)).toBe(id);
      expect(masterworkFor(spell, [...modifiers, 'quiet'])).toBe(id);
      expect(masterworkFor(spell, modifiers.slice(1))).toBeNull();
      expect(masterworkSummary(createDefaultMasterworkBalance(), id)).not.toMatch(/NaN|undefined/);
      expect(COMBO_SPELLS.filter(other => other !== spell).map(other => masterworkFor(other, modifiers))).toEqual([null, null, null]);
    }
    expect(keys.size).toBe(MASTERWORK_IDS.length);
  });

  it('each adds exactly its bonus, 0 switches it off, and the editor can leave it out', () => {
    const read: Record<typeof MASTERWORK_IDS[number], (packet: SpellPacket) => number> = {
      tempest: p => p.chain!.hops, volley: p => p.damageBps, icicle: p => p.pierce, sunburst: p => p.burst!.radiusPx,
      'skipping-stone': p => p.bounces, 'dragons-breath': p => p.linger!.ticks,
      'event-horizon': p => p.onHit.reduce((sum, e) => sum + (e.kind === 'pull' ? e.px : 0), 0),
      permafrost: p => p.onHit.reduce((sum, e) => sum + (e.kind === 'chill' ? e.ticks : 0), 0),
      aftershock: p => p.onHit.reduce((sum, e) => sum + (e.kind === 'stagger' ? e.ticks : 0), 0),
      starfall: p => p.cluster!.count,
      mountainfall: p => p.onHit.reduce((sum, e) => sum + (e.kind === 'stun' ? e.ticks : 0), 0),
      tidebreaker: p => p.onHit.reduce((sum, e) => sum + (e.kind === 'knockback' ? e.px : 0), 0),
    };
    for (const id of MASTERWORK_IDS) {
      const state = world(), { spell, modifiers } = MASTERWORKS[id];
      const packet = () => preparePacket(state, buildSpellPacket(state, spell), undefined, { modifiers });
      const withBonus = read[id](packet());
      const hidden = preparePacket(state, buildSpellPacket(state, spell), undefined, { modifiers, hideMasterwork: true });
      state.gameBalance.masterworks[id] = 0;
      const without = read[id](packet());
      expect(read[id](hidden), id).toBe(without);
      const effect = createDefaultMasterworkBalance()[id];
      // Volley's number is a share of the full hit, so Rapid's own scaling applies to it as well.
      if (id === 'volley') expect(withBonus * 5).toBe(without * 6);
      else expect(withBonus - without, id).toBe(effect);
    }
  });

  it('is found by the cast that uses it, once, and announced once', () => {
    const state = world();
    equip(state, 'lightning', 'chain', 'storm');
    castSelectedMagic(state, aim);
    expect(state.grimoire.masterworks).toEqual(['tempest']);
    expect(takeMasterworkDiscoveries(state)).toEqual(['tempest']);
    expect(state.playerArrowFlight!.arrows[0]!.payload!.masterwork).toBe('tempest');
    state.actionCooldownUntilTick = 0;
    castSelectedMagic(state, aim);
    expect(takeMasterworkDiscoveries(state)).toEqual([]);
  });

  it('Event Horizon drags toward the trap, never past it', () => {
    const state = world();
    equip(state, 'flame-nova', 'mine', 'linger');
    castSelectedMagic(state, aim);
    const mine = { ...state.spellField!.mines![0]! };
    fly(state, MODIFIER_NUMBERS.mine.armTicks + 1);
    state.player.x -= TILE_SIZE * 10;
    state.raiders.push(drifter('r', mine.x + TILE_SIZE));
    fly(state, 200);
    expect(Math.hypot(state.raiders[0]!.x - mine.x, state.raiders[0]!.y - mine.y)).toBeLessThan(TILE_SIZE);
  });
});

describe('the Grimoire', () => {
  it('counts casts that went off and keeps the best single hit', () => {
    const state = world();
    equip(state, 'lightning', 'chain');
    state.raiders.push(drifter('r', 600 + TILE_SIZE * 2));
    castSelectedMagic(state, aim);
    // Still recovering: refused, so not counted.
    expect(castSelectedMagic(state, aim).ok).toBe(false);
    fly(state);
    const hit = taken(state, 'r');
    expect(state.grimoire.combos).toEqual({ 'lightning:chain': [1, hit] });
    castSelectedMagic(state, aim);
    fly(state);
    expect(state.grimoire.combos['lightning:chain']).toEqual([2, hit]);
  });

  it('a refused first cast opens no page, and a Nova writes its own hit', () => {
    const state = world();
    equip(state, 'flame-nova');
    state.player.mana = 0;
    expect(castSelectedMagic(state, aim).ok).toBe(false);
    expect(state.grimoire.combos).toEqual({});
    state.player.mana = 200;
    state.raiders.push(drifter('r', 600 + TILE_SIZE));
    castSelectedMagic(state, aim);
    expect(state.grimoire.combos['flame-nova']).toEqual([1, taken(state, 'r')]);
  });

  it('a full book drops its least-cast combo for a new one', () => {
    const state = world();
    // Synthetic keys: only their count matters here.
    for (let i = 0; i < GRIMOIRE_MAX_COMBOS; i++) state.grimoire.combos[`lightning:${i}`] = [i === 7 ? 1 : 5, 0];
    castIntoGrimoire(state, 'meteor', null, () => ({ ok: true }));
    expect(Object.keys(state.grimoire.combos)).toHaveLength(GRIMOIRE_MAX_COMBOS);
    expect(state.grimoire.combos['lightning:7']).toBeUndefined();
    expect(state.grimoire.combos['meteor']).toEqual([1, 0]);
  });

  it('Use slots a combo only when every modifier is learned and the level allows it', () => {
    const state = world();
    unlockMagic(state, 'lightning');
    expect(slotCombo(state, 'lightning', ['chain', 'storm']).message).toContain('Not learned yet: Chain, Storm');
    learnModifier(state, 'chain'); learnModifier(state, 'storm');
    expect(slotCombo(state, 'lightning', ['chain', 'storm']).message).toContain('level 3');
    grantSpellXp(state, 'lightning', SPELL_LEVEL_XP[SPELL_SLOT_LEVELS[1]! - 1]!);
    expect(slotCombo(state, 'lightning', ['chain', 'storm']).ok).toBe(true);
    expect(state.spellMastery.lightning!.modifiers).toEqual(['chain', 'storm']);
  });
});

describe('wands', () => {
  it('always hold a legal pair and teach something new while there is anything to learn', () => {
    const state = world();
    for (let i = 0; i < 200; i++) {
      state.wandsFound = i;
      const wand = nextWand(state);
      expect(WAND_SPELLS).toContain(wand.spell);
      expect(parseCombo(comboKey(wand.spell, wand.modifiers))?.modifiers).toHaveLength(2);
      expect(wand.modifiers).not.toContain('carry');
      expect(nextWand(state)).toEqual(wand);
    }
    for (const id of new Set(WAND_SPELLS.flatMap(wandModifiers))) if (id !== 'cluster') learnModifier(state, id);
    for (let i = 0; i < 50; i++) { state.wandsFound = i; expect(nextWand(state).modifiers, modifierDefinition('cluster').label).toContain('cluster'); }
  });

  it('cast without the spell or modifiers learned, for the spell’s own MP, and crumble', () => {
    const state = world();
    state.wands = [{ id: 'wand-1', spell: 'lightning', modifiers: ['chain', 'storm'], charges: 2 }];
    state.wandsFound = 1;
    expect(drawWand(state, 'wand-1').ok).toBe(true);
    const base = buildSpellPacket(state, 'lightning').manaCost;
    expect(preparePacket(state, buildSpellPacket(state, 'lightning'), undefined, { modifiers: ['chain', 'storm'] }).manaCost).toBe(base);
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(state.player.mana).toBe(200 - base);
    expect(state.wands[0]!.charges).toBe(1);
    expect(state.grimoire.combos['lightning:chain+storm']?.[0]).toBe(1);
    expect(state.grimoire.masterworks).toEqual(['tempest']);
    expect(resave(state)).toEqual(state);
    // Refused: no charge spent.
    expect(castSelectedMagic(state, aim).ok).toBe(false);
    expect(state.wands[0]!.charges).toBe(1);
    state.actionCooldownUntilTick = 0;
    castSelectedMagic(state, aim);
    expect(state.wands).toEqual([]);
    expect(state.drawnWandId).toBeNull();
    expect(takeWandEvents(state).join()).toContain('crumbled');
  });

  it('every wand spell casts with nothing learned', () => {
    for (const spell of WAND_SPELLS) {
      const state = world();
      state.wands = [{ id: 'wand-1', spell, modifiers: ['stun', 'frost'], charges: 1 }];
      drawWand(state, 'wand-1');
      expect(castSelectedMagic(state, aim).ok, spell).toBe(true);
    }
  });

  it('X walks the belt and back to the rune bar, and a rune puts the wand away', () => {
    const state = world();
    expect(cycleWand(state).ok).toBe(false);
    unlockMagic(state, 'lightning');
    grantWand(state); grantWand(state);
    cycleWand(state); expect(state.drawnWandId).toBe('wand-1');
    cycleWand(state); expect(state.drawnWandId).toBe('wand-2');
    cycleWand(state); expect(state.drawnWandId).toBeNull();
    cycleWand(state);
    selectMagic(state, 'lightning');
    expect(state.drawnWandId).toBeNull();
  });

  it('a full belt and a broken wand both give dust', () => {
    const state = world();
    grantWand(state); grantWand(state); grantWand(state);
    expect(state.inventory['arcane-dust'] ?? 0).toBe(0);
    expect(grantWand(state)).toContain('belt full');
    expect(state.wands).toHaveLength(3);
    expect(state.inventory['arcane-dust']).toBe(3);
    drawWand(state, 'wand-2');
    expect(breakWand(state, 'wand-2').ok).toBe(true);
    expect(state.drawnWandId).toBeNull();
    expect(state.inventory['arcane-dust']).toBe(6);
  });

  it.skipIf(!OLD_MODIFIERS_ENABLED)('about every 25th raider drops one, but never before the first spell', () => {
    const state = world();
    for (let i = 0; i < 100; i++) rollRaiderWand(state);
    expect(state.wandsFound).toBe(0);
    unlockMagic(state, 'lightning');
    for (let i = 0; i < 1_000; i++) rollRaiderWand(state);
    expect(state.wandsFound).toBeGreaterThanOrEqual(30);
    expect(state.wandsFound).toBeLessThanOrEqual(50);
    state.gameBalance.wands.raiderTarget = 0;
    const before = state.wandsFound;
    for (let i = 0; i < 100; i++) rollRaiderWand(state);
    expect(state.wandsFound).toBe(before);
  });
});

describe('finding wands', () => {
  const openCache = (kind: 'storm-cache' | 'supply-cache', bps: number, magic = true) => {
    const state = world();
    if (magic) unlockMagic(state, 'lightning');
    state.gameBalance.wands.stormCacheBps = bps;
    state.containers = [{ id: 'c', kind, x: state.player.x, y: state.player.y, opened: false }];
    const result = openNearestContainer(state);
    expect(result.ok).toBe(true);
    return { state, message: result.message };
  };

  it.skipIf(!OLD_MODIFIERS_ENABLED)('a storm cache hands one over and names it; other caches and players without magic get none', () => {
    const found = openCache('storm-cache', 10_000);
    expect(found.state.wands).toHaveLength(1);
    expect(found.message).toContain('a wand (');
    expect(openCache('storm-cache', 0).state.wandsFound).toBe(0);
    expect(openCache('supply-cache', 10_000).state.wandsFound).toBe(0);
    expect(openCache('storm-cache', 10_000, false).state.wandsFound).toBe(0);
  });

  it('rolls at about the shipped rates, and a crate never rolls', () => {
    const { stormCacheBps, strongboxBps } = world().gameBalance.wands;
    const rate = (roll: (i: number) => number, bps: number) => Array.from({ length: 2_000 }, (_, i) => roll(i)).filter(r => r * 10_000 < bps).length / 2_000;
    const cache = rate(i => containerContents({ id: 'c', kind: 'storm-cache', x: i * 16, y: 80, opened: false }, i * 7 + 1).wandRoll, stormCacheBps);
    expect(cache).toBeGreaterThan(0.3); expect(cache).toBeLessThan(0.4);
    const state = createInitialState(2024);
    const site = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [2, 0], [0, 2]]
      .flatMap(([x, y]) => { enterWorldArea(state, x!, y!); return liveAreaSites(state); })[0]!;
    const box = rate(i => siteContainerLoot(2024, site.id, site.containers.length - 1, i, 3, false).wandRoll, strongboxBps);
    expect(box).toBeGreaterThan(0.2); expect(box).toBeLessThan(0.3);
    expect(siteContainerLoot(2024, site.id, 0, 4, 3, false).wandRoll).toBe(1);
  });
});

describe('saves and Admin', () => {
  it('a full book and belt survive a save, and bad ones are refused', () => {
    const state = world();
    state.grimoire = { combos: { 'lightning:chain+storm': [4, 12], meteor: [1, 0] }, masterworks: ['tempest'] };
    grantWand(state); grantWand(state);
    state.drawnWandId = 'wand-2';
    expect(resave(state)).toEqual(state);
    const refuse = (spoil: (broken: GameState) => void) => { const broken = structuredClone(state); spoil(broken); expect(() => resave(broken)).toThrow(); };
    refuse(s => { s.grimoire.combos['lightning:storm+chain'] = [1, 1]; });
    refuse(s => { s.grimoire.combos['meteor'] = [1.5, 0]; });
    refuse(s => { s.grimoire.masterworks.push('tempest'); });
    refuse(s => { s.wands[0]!.modifiers = ['chain']; });
    refuse(s => { s.wands[0]!.charges = 0; });
    refuse(s => { s.drawnWandId = 'wand-9'; });
    refuse(s => { s.gameBalance.masterworks.tempest = -1; });
    refuse(s => { s.gameBalance.wands.meteorCharges = 0; });
  });

  it('Admin refuses half numbers and a wand with no charges', () => {
    const { gameBalance } = world();
    expect(validateGameBalance(gameBalance)).toBeNull();
    gameBalance.masterworks.icicle = 0.5;
    expect(validateGameBalance(gameBalance)).toContain('Icicle');
    gameBalance.masterworks.icicle = 0;
    gameBalance.wands.novaCharges = 0;
    expect(validateGameBalance(gameBalance)).toContain('novaCharges');
  });
});
