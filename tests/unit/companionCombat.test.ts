import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_SECOND, leveledCreatureDefinition } from '../../src/config/balance';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { COMPANION_ABILITIES, signatureCompanionAbility } from '../../src/content/companionAbilities';
import { prepareCompanionAttack } from '../../src/simulation/companionCombat';
import { advanceWildCreatures } from '../../src/simulation/creatureCombat';
import { strikeCreatureMelee, fireCreatureShot } from '../../src/simulation/creatureStrike';
import { selectCompanionAbility } from '../../src/simulation/gameplayCommands';
import { advancePlayerArrows, fireDirectionalArrow, fireLightningBolt } from '../../src/simulation/playerArrows';
import { damageRaider, firePlayerShot, strikeRaiderMelee } from '../../src/simulation/raids';
import { createInitialState, type GameState, type OwnedCreatureState, type SpeciesId } from '../../src/simulation/state';
import { newWildCreature } from '../../src/simulation/worldGeneration';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { canonicalizeGameState } from '../../src/simulation/determinism';

function world(speciesId: SpeciesId = 'tuftle') {
  const state = createInitialState(77);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.player.x = 600; state.player.y = 600;
  state.buildings = []; state.resourceNodes = []; state.wildCreatures = []; state.raiders = [];
  state.tools = []; state.equippedToolId = null;
  const companion: OwnedCreatureState = {
    id: 'partner', speciesId, name: 'Partner', role: 'follow', assignment: null,
    worksiteId: null, nextWorkTick: 0, bondXp: 0, selectedBattleAbilityId: signatureCompanionAbility(speciesId),
  };
  state.ownedCreatures = [companion]; state.battleCompanionId = companion.id;
  const creature = newWildCreature('enemy', 'tuftle', 608, 600);
  creature.hp = creature.maxHp = 200;
  state.wildCreatures = [creature];
  state.raiders = [{ id: 'raider', kindId: 'scavenger', x: 608, y: 600, hp: 200, maxHp: 200, level: 1, nextAttackTick: 0, targetBuildingId: null }];
  return { state, companion, creature, raider: state.raiders[0]! };
}

function equipBow(state: GameState) {
  state.tools = [{ instanceId: 'bow', definitionId: 'bow', durability: 100, maxDurability: 100, powerRank: 0, speedRank: 0, durabilityRank: 0 }];
  state.equippedToolId = 'bow'; state.inventory.arrow = 20;
}

describe('player-directed companion attacks', () => {
  it('does nothing while idle, while enemies attack, or when turrets damage a raider', () => {
    const { state, companion, creature, raider } = world();
    for (let i = 0; i < 180; i++) { state.tick++; advanceWildCreatures(state); }
    expect(creature.hp).toBe(200);
    damageRaider(state, raider, 1);
    expect(raider.hp).toBe(199);
    expect(companion.nextBattleAbilityTick).toBeUndefined();
    expect(companion.bondXp).toBe(0);
  });

  it.each(['creature', 'raider'] as const)('assists a melee hit on only the attacked %s', kind => {
    const assisted = world(); const solo = world(); solo.state.battleCompanionId = null;
    const strike = kind === 'creature' ? strikeCreatureMelee : strikeRaiderMelee;
    const result = strike(assisted.state, kind === 'creature' ? 'enemy' : 'raider');
    expect(result.ok).toBe(true); expect(result.message).toContain('Shell Bash');
    strike(solo.state, kind === 'creature' ? 'enemy' : 'raider');
    expect(solo[kind].hp - assisted[kind].hp).toBe(5);
    expect(assisted[kind === 'creature' ? 'raider' : 'creature'].hp).toBe(200);
    expect(assisted.state.questProgress.abilityUses['tuftle-guard']).toBe(1);
  });

  it.each([fireCreatureShot, firePlayerShot])('assists targeted bow shots', shoot => {
    const { state, companion } = world(); equipBow(state);
    expect(shoot(state, shoot === fireCreatureShot ? 'enemy' : 'raider').ok).toBe(true);
    expect(companion.bondXp).toBe(1);
    expect(companion.nextBattleAbilityTick).toBe(TICKS_PER_SECOND);
  });

  it.each(['bow', 'lightning'] as const)('assists %s projectiles only when they actually hit', kind => {
    const assisted = world(); const solo = world(); solo.state.battleCompanionId = null;
    for (const { state } of [assisted, solo]) {
      state.raiders = []; state.wildCreatures[0]!.x = 648;
      if (kind === 'bow') { equipBow(state); expect(fireDirectionalArrow(state, { x: 1, y: 0 }).ok).toBe(true); }
      else expect(fireLightningBolt(state, { x: 1, y: 0 }).ok).toBe(true);
    }
    expect(assisted.companion.bondXp).toBe(0);
    for (let i = 0; i < 30; i++) {
      assisted.state.tick++; solo.state.tick++;
      advancePlayerArrows(assisted.state); advancePlayerArrows(solo.state);
    }
    expect(solo.creature.hp - assisted.creature.hp).toBe(5);
    expect(assisted.companion.bondXp).toBe(1);
  });

  it('does not attack on a miss, invalid target, out-of-range swing, or an unpaid attack', () => {
    const { state, companion, creature } = world();
    expect(strikeCreatureMelee(state, 'missing').ok).toBe(false);
    creature.x += 300;
    expect(strikeCreatureMelee(state, creature.id).ok).toBe(false);
    creature.x = 608; state.player.stamina = 0;
    expect(strikeCreatureMelee(state, creature.id).ok).toBe(false);
    equipBow(state); state.player.stamina = state.player.maxStamina;
    fireDirectionalArrow(state, { x: 0, y: -1 });
    for (let i = 0; i < 60; i++) { state.tick++; advancePlayerArrows(state); }
    expect(companion.bondXp).toBe(0);
    expect(companion.nextBattleAbilityTick).toBeUndefined();
  });

  it('shares a persisted cooldown across abilities and waits for another player attack', () => {
    const { state, companion } = world(); companion.bondXp = 36;
    expect(prepareCompanionAttack(state, 200, 1).damage).toBe(5);
    expect(selectCompanionAbility(state, 'tuftle-push').ok).toBe(true);
    expect(prepareCompanionAttack(state, 200, 1).damage).toBe(0);
    const raw = { meta: { saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
    const loaded = migrateToCurrent(JSON.parse(JSON.stringify(raw))).save.state;
    expect(prepareCompanionAttack(loaded, 200, 1).damage).toBe(0);
    loaded.tick = TICKS_PER_SECOND;
    expect(prepareCompanionAttack(loaded, 200, 1).damage).toBe(10);
    expect(() => canonicalizeGameState(loaded)).not.toThrow();
  });

  it('requires a selected follower and respects Bond locks and defeat', () => {
    const { state, companion } = world();
    companion.selectedBattleAbilityId = 'tuftle-push';
    expect(prepareCompanionAttack(state, 200, 1).damage).toBe(0);
    companion.selectedBattleAbilityId = 'tuftle-guard'; companion.role = 'rest';
    expect(prepareCompanionAttack(state, 200, 1).damage).toBe(0);
    companion.role = 'follow'; state.battleCompanionId = null;
    expect(prepareCompanionAttack(state, 200, 1).damage).toBe(0);
    state.battleCompanionId = companion.id; state.player.hp = 0;
    expect(prepareCompanionAttack(state, 200, 1).damage).toBe(0);
  });

  it('lets companion damage finish enemies with normal rewards exactly once', () => {
    const { state, companion, creature } = world(); creature.hp = 3;
    expect(strikeCreatureMelee(state, creature.id).killed).toBe(true);
    expect(state.wildCreatures).toHaveLength(0);
    expect(state.questProgress.creatureDefeats.tuftle).toBe(1);
    expect(state.questProgress.companionWins.tuftle).toBe(1);
    expect(strikeCreatureMelee(state, creature.id).ok).toBe(false);
    expect(state.questProgress.creatureDefeats.tuftle).toBe(1);
    expect(companion.bondXp).toBe(1);
  });

  it('repurposes every unlocked ability and retains the tamed creature level', () => {
    for (const speciesId of Object.keys(COMPANION_ABILITIES) as SpeciesId[]) {
      for (const ability of COMPANION_ABILITIES[speciesId]) {
        const { state, companion } = world(speciesId);
        companion.bondXp = 36; companion.level = 4; companion.selectedBattleAbilityId = ability.id;
        const power = leveledCreatureDefinition(state, { speciesId, level: 4 }).encounter.attackPower;
        expect(prepareCompanionAttack(state, 1000, 1).damage).toBe(Math.max(1, Math.floor(power * ability.damageMultiplierBps / 10000)));
      }
    }
  });
});
