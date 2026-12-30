import { bagItemLabel } from '../config/balance';
import { magicAbility, type MagicAbility } from '../simulation/magicStatus';
import { reattuneBlockedReason, reattuneCost, reattuneSpell, reattunableSpells } from '../simulation/spellGlyphs';
import { chosenPaths } from '../simulation/spellMastery';
import { BAG_ITEM_IDS, BAG_ITEM_LABELS, toolDefinition } from '../config/balance';
import { commissionBoardOffers } from './commissionBoard';
import { CREATURE_DEFINITIONS } from '../content/creatures';
import {
  FARM_ORDER_COSTS,
  MAGIC_STAFF_COST,
  SELL_PRICES,
  SKILL_POINT_COST,
  type ToolUpgradeAxis,
} from '../content/economy';
import { NPC_DEFINITIONS, type NpcId, type NpcService } from '../content/npcs';
import { npcServiceBlockedReason } from '../simulation/npcConsequences';
import { helpOrin } from '../simulation/windmillRepair';
import { ATTRIBUTE_DESCRIPTIONS, ATTRIBUTE_LABELS } from '../simulation/characterProgression';
import {
  effectiveToolActionTicks,
  effectiveToolDamage,
  farmOrderBlockedReason,
  magicStaffPurchaseBlockedReason,
  orderTrainedCreature,
  purchaseMagicStaff,
  purchaseSkillPoint,
  sellAllResource,
  sellResource,
  toolUpgradeCost,
  toolUpgradeRank,
  upgradeTool,
  bramFishPrice,
  purchaseWillowRod,
  sellFishToBram,
  willowRodPurchaseBlockedReason,
} from '../simulation/economy';
import { WILLOW_ROD_COST } from '../content/economy';
import { FISH_IDS } from '../content/fish';
import type { CommandResult } from '../simulation/gameplayCommands';
import { repairTool, repairToolBlockedReason } from '../simulation/gameplayCommands';
import {
  PACK_RANK_CAPACITY_HUNDREDTHS,
  RESTOCK_ITEM_IDS,
  RESTOCK_MARKUP,
  RUMOUR_COST,
  SAFEGUARD_CHARM_COST,
  TELEPORTER_COST,
} from '../content/npcStock';
import {
  buyArcaneStudy,
  buyReinforcedPack,
  buyRumour,
  buySafeguardCharm,
  buySupply,
  buyTeleporter,
  effectiveBagCapacityHundredths,
  nextArcaneStudyCost,
  nextPackRankCost,
  restockPrice,
  rumourBlockedReason,
  safeguardCharmBlockedReason,
  teleporterBlockedReason,
  sellCarriedBlueprint,
  BLUEPRINT_SALE_PRICE,
} from '../simulation/npcStock';
import { formatWeight } from '../simulation/bagWeight';
import { unknownBlueprintIds } from '../simulation/blueprintKnowledge';
import { EXPEDITION_ROUTES, EXPEDITION_SPECIALTY, expeditionRoute } from '../content/expeditions';
import { ATTRIBUTE_IDS } from '../simulation/characterProgression';
import { EQUIPMENT_SLOT_LABELS, equipmentDefinition, formatEquipmentBonus, type EquipmentBonuses } from '../content/equipment';
import { equipmentStats } from '../simulation/equipment';
import { GARRICK_ARMOUR_PRICE, KAEL_TRIALS, KAEL_TRIAL_DAYS, MARA_TOOL_STOCK, TOWN_POTION_STOCK, TOWN_RESOURCE_STOCK } from '../content/townServices';
import { POTIONS, TOWN_SUPPLY_DEFINITIONS } from '../content/townSupplies';
import { civicDay } from '../simulation/civicBuild';
import {
  ARMOUR_REINFORCE_MAX_RANK, BRANNOC_ARMOUR_PRICE, BRANNOC_ARMOUR_STOCK, DISTRICT_POTIONS, DISTRICT_SKILLS, DORRAN_TOOL_STOCK,
  PELL_RUMOURS, beaconBlessingBlockedReason, buyBeaconBlessing, buyDistrictSkillPoint, buyFineArmour, buyFineArmourBlockedReason,
  buyGreaterPotion, buyGreaterPotionBlockedReason, buyIronTool, buyIronToolBlockedReason, buyPellRumour, districtKeeperBlockedReason,
  districtSkillBlockedReason, fitPackAtQuartermaster, fitPackBlockedReason, fitSaddlebags, pellRumourBlockedReason, reinforceArmour,
  reinforceBlockedReason, reinforceCost, saddlebagBlockedReason,
  bowDrawBlockedReason, bowDrawCost, cloisterRestBlockedReason, restAtCloister, upgradeBowDraw,
} from '../simulation/districtServices';
import { BOW_DRAW_DAMAGE_PER_RANK, BOW_DRAW_MAX_RANK, CLOISTER_REST_PRICE } from '../content/economy';
import { BEACON_BLESSING_COST, LYRA_ELEMENTAL_MATERIALS, LYRA_ELEMENTAL_POTION, SADDLEBAG_BONUS_PERCENT, SADDLEBAG_MAX_RANK, saddlebagCost } from '../content/townServices';
import {
  GARRICK_ARMOUR_STOCK, acceptTrial, acceptTrialBlockedReason, buyArmour, buyArmourBlockedReason, buySmithTool,
  buySmithToolBlockedReason, buyTownStock, buyTownStockBlockedReason, companionDrillBlockedReason, companionDrillCost,
  drillCompanion, isCoreSmithTool, kaelTrialProgress, lyraElementalStockUnlocked, reportTrial, sellToolToSmith, sellToolToSmithBlockedReason,
  smithBuybackPrice, smithToolPrice, townStockPrice, unlearnAttribute, unlearnBlockedReason, unlearnCost,
} from '../simulation/townServices';
import {
  collectBlockedReason,
  collectExpedition,
  dispatchBlockedReason,
  dispatchExpedition,
  formatRemaining,
  isCreatureAway,
  isExpeditionHome,
} from '../simulation/expeditions';
import type { AttributeId, GameState } from '../simulation/state';

/**
 * A renderer-neutral action exposed by an NPC service. DOM, Three.js, and the
 * retained 2D presentation can all invoke the same atomic command through this
 * descriptor.
 */
export interface NpcServiceActionModel {
  id: string;
  label: string;
  accessibilityLabel: string;
  disabledReason: string | null;
  title: string;
  execute: () => CommandResult;
}

/** One displayed service offer; an informational offer may have no actions. */
export interface NpcServiceOfferModel {
  id: string;
  title: string;
  detail: string;
  accessibilityLabel: string | null;
  actions: readonly NpcServiceActionModel[];
}

export interface NpcServiceModel {
  service: NpcService;
  balance: string;
  offers: readonly NpcServiceOfferModel[];
}

/** Build a fresh view over mutable state whenever a service surface refreshes. */
export function npcServiceModel(state: GameState, service: NpcService, npcId: NpcId = NPC_DEFINITIONS.find(npc => npc.service === service)!.id): NpcServiceModel {
  const blocked = npcServiceBlockedReason(state, npcId);
  return {
    service,
    balance: `Coin purse: ${state.coins}`,
    offers: blocked ? [offer('shop-closed', 'Services unavailable', blocked)] : serviceOffers(state, service, npcId).map(offer => ({ ...offer,
      actions: offer.actions.map(action => ({ ...action, execute: () => {
        const reason = npcServiceBlockedReason(state, npcId);
        return reason ? { ok: false, message: reason } : action.execute();
      } })),
    })),
  };
}

/**
 * Each resident's counter (shared-elaris-plan.md, Phase 3, the user's lists of
 * 2026-11-23). Skill points, iron-and-finer tools, upgrades and the pack moved
 * to the residents' districts. Selene's Magic training retired with the stat.
 */
function serviceOffers(state: GameState, service: NpcService, npcId: NpcId): readonly NpcServiceOfferModel[] {
  const district = districtOffers(state, npcId);
  if (district) return district;
  switch (service) {
    case 'market': return [...blueprintSaleOffers(state), willowRodOffer(state), ...marketOffers(state), ...restockOffers(state), ...townResourceOffers(state, 'market')];
    case 'weaponsmith': return smithCounterOffers(state);
    case 'farm': return [...(npcId === 'orin-stockkeeper' ? windmillOffers(state) : []),
      ...farmOffers(state), ...expeditionOffers(state), ...townResourceOffers(state, 'farm')];
    case 'church': return [potionOffer(state, 'church'), safeguardCharmOffer(state)];
    case 'armoury': return [...armourOffers(state), potionOffer(state, 'armoury')];
    case 'magic-shop': return npcId === 'lyra-apprentice'
      ? [potionOffer(state, 'magic-shop'), ...(lyraElementalStockUnlocked(state) ? [
        potionOffer(state, 'magic-shop', LYRA_ELEMENTAL_POTION, npcId),
        ...townResourceOffers(state, 'magic-shop', LYRA_ELEMENTAL_MATERIALS, npcId),
      ] : []), teleporterOffer(state), ...reattuneOffers(state)]
      : [...magicShopOffers(state), teleporterOffer(state), arcaneStudyOffer(state), ...reattuneOffers(state)];
    case 'tavern': return [...commissionBoardOffers(state, { kind: 'tavern' }), ...bramFishOffers(state), rumourOffer(state)];
    case 'arena': return kaelOffers(state);
  }
}

/**
 * The district residents' counters (shared-elaris-plan.md, Phases 4–5): the
 * next tier of their patron's craft. Null for anyone else.
 */
function districtOffers(state: GameState, npcId: NpcId): readonly NpcServiceOfferModel[] | null {
  switch (npcId) {
    case 'dorran-forgemaster': return [...DORRAN_TOOL_STOCK.map(id => {
      const definition = toolDefinition(id);
      const price = smithToolPrice(state, id);
      const blocked = buyIronToolBlockedReason(state, id);
      return offer(`forgeworks-stock-${id}`, `${definition.displayName} · ${price} coins`, `Owned ${state.tools.filter(tool => tool.definitionId === id).length} · ${definition.damage} power`,
        [action(`buy-iron-${id}`, 'Buy', `Buy ${definition.displayName}`, blocked, blocked ?? `Buy for ${price} coins`, () => buyIronTool(state, id))]);
    }), ...weaponsmithOffers(state)];
    case 'ondine-contemplative': {
      const blocked = cloisterRestBlockedReason(state);
      const { hp, maxHp, stamina, maxStamina, mana, maxMana } = state.player;
      return [offer('cloister-rest', `Rest · ${CLOISTER_REST_PRICE} coins`,
        `Restores health, stamina and mana to full · now ${hp}/${maxHp} HP, ${stamina}/${maxStamina} SP, ${mana}/${maxMana} MP`,
        [action('cloister-rest', 'Rest', 'Rest in the cloister', blocked, blocked ?? `Rest for ${CLOISTER_REST_PRICE} coins`,
          () => restAtCloister(state))])];
    }
    case 'isolde-fencer': {
      const bows = state.tools.filter(tool => toolDefinition(tool.definitionId).kind === 'bow');
      if (bows.length === 0) {
        return [offer('bow-draw-none', 'Bow tuning', `Each Draw rank adds ${BOW_DRAW_DAMAGE_PER_RANK} damage to every arrow · bring a bow`,
          [action('bow-draw-none', 'Tune', 'Tune a bow', 'Carry a bow to tune', 'Carry a bow to tune', () => ({ ok: false, message: 'Carry a bow to tune' }))])];
      }
      return bows.map(bow => {
        const rank = bow.drawRank ?? 0;
        const cost = bowDrawCost(rank);
        const blocked = bowDrawBlockedReason(state, bow.instanceId);
        return offer(`bow-draw-${bow.instanceId}`,
          `${toolDefinition(bow.definitionId).displayName} · Draw ${rank}/${BOW_DRAW_MAX_RANK}`,
          `+${rank * BOW_DRAW_DAMAGE_PER_RANK} arrow damage · each rank adds ${BOW_DRAW_DAMAGE_PER_RANK}`,
          [action(`bow-draw-${bow.instanceId}`, cost === null ? 'Max' : `Draw +1 · ${cost}`,
            `Raise ${toolDefinition(bow.definitionId).displayName} Draw`, blocked,
            blocked ?? `Raise Draw to rank ${rank + 1} for ${cost} coins`, () => upgradeBowDraw(state, bow.instanceId))]);
      });
    }
    case 'hesta-drillmaster':
    case 'sefa-quartermaster':
    case 'vaela-lector':
    case 'corvin-champion': {
      const skills = (DISTRICT_SKILLS[npcId] ?? []).map(attribute => {
        const blocked = districtSkillBlockedReason(state, npcId, attribute);
        const current = state.player.attributes[attribute];
        return offer(`skill-${attribute}`, `${ATTRIBUTE_LABELS[attribute]} skill point · ${SKILL_POINT_COST} coins`,
          `Current ${current} · ${ATTRIBUTE_DESCRIPTIONS[attribute]}`,
          [action(`purchase-skill-${attribute}`, `Purchase +1`,
            `Purchase ${ATTRIBUTE_LABELS[attribute]} skill point`, blocked, blocked ?? `Increase ${ATTRIBUTE_LABELS[attribute]} to ${current + 1}`,
            () => buyDistrictSkillPoint(state, npcId, attribute))]);
      });
      if (npcId !== 'sefa-quartermaster') return skills;
      const pack = reinforcedPackOffer(state);
      const packBlocked = fitPackBlockedReason(state);
      return [...skills, { ...pack, actions: pack.actions.map(packAction => ({ ...packAction,
        disabledReason: packBlocked ?? packAction.disabledReason, execute: () => fitPackAtQuartermaster(state) })) }];
    }
    case 'brannoc-armourer': {
      const offers: NpcServiceOfferModel[] = BRANNOC_ARMOUR_STOCK.map(id => {
        const definition = equipmentDefinition(id);
        const blocked = buyFineArmourBlockedReason(state, id);
        const bonuses = (Object.entries(equipmentStats(state, id)) as [keyof EquipmentBonuses, number][]).map(([key, amount]) => formatEquipmentBonus(key, amount)).join(' · ');
        return offer(`fine-armour-${id}`, `${definition.name} · ${BRANNOC_ARMOUR_PRICE} coins`, `${EQUIPMENT_SLOT_LABELS[definition.slot]} · ${bonuses}`,
          [action(`buy-fine-armour-${id}`, 'Buy', `Buy ${definition.name}`, blocked, blocked ?? `Buy for ${BRANNOC_ARMOUR_PRICE} coins`, () => buyFineArmour(state, id))]);
      });
      for (const item of state.equipment) {
        const definition = equipmentDefinition(item.definitionId);
        const rank = item.reinforced ?? 0;
        const blocked = reinforceBlockedReason(state, item.instanceId);
        offers.push(offer(`reinforce-${item.instanceId}`, `Reinforce ${definition.name} · rank ${rank}/${ARMOUR_REINFORCE_MAX_RANK}`,
          'Each rank adds +1 physical protection, for good',
          [action(`reinforce-${item.instanceId}`, rank >= ARMOUR_REINFORCE_MAX_RANK ? 'Max' : `Rank ${rank + 1} · ${reinforceCost(rank)}c`,
            `Reinforce ${definition.name}`, blocked, blocked ?? `Pay ${reinforceCost(rank)} coins`, () => reinforceArmour(state, item.instanceId))]));
      }
      offers.push(districtPotionOffer(state, npcId));
      return offers;
    }
    case 'maelis-infirmarian': {
      const blocked = beaconBlessingBlockedReason(state);
      return [districtPotionOffer(state, npcId), offer('beacon-blessing', `Beacon Blessing · ${BEACON_BLESSING_COST} coins`,
        `${(state.townServices.beaconBlessings ?? 0) > 0 ? 'Blessed' : 'Not blessed'} · your next death cache waits 20 minutes instead of 10`,
        [action('buy-beacon-blessing', 'Receive', 'Receive a Beacon Blessing', blocked, blocked ?? `Pay ${BEACON_BLESSING_COST} coins`,
          () => buyBeaconBlessing(state))])];
    }
    case 'ithren-alchemist': return [districtPotionOffer(state, npcId)];
    case 'wren-guildmistress': return gateOffers(state, npcId, commissionBoardOffers(state, { kind: 'guild' }));
    case 'pell-cartographer': {
      const blocked = pellRumourBlockedReason(state);
      return [offer('pell-rumour', `Charted rumour · ${PELL_RUMOURS.cost} coins`,
        'Pell points you at the nearest cache or sealed crate still unopened in this region',
        [action('purchase-pell-rumour', 'Consult the charts', 'Buy a charted rumour from Pell', blocked,
          blocked ?? 'Learn a bearing and rough distance', () => buyPellRumour(state))])];
    }
    case 'juno-outfitter': return gateOffers(state, npcId, [willowRodOffer(state), ...restockOffers(state)]);
    case 'marek-caravan-master': return gateOffers(state, npcId, marketOffers(state));
    case 'hollis-drover': {
      const rank = state.townServices.saddlebagRanks ?? 0;
      const blocked = saddlebagBlockedReason(state);
      return [offer('saddlebags', rank >= SADDLEBAG_MAX_RANK ? 'Saddlebags · fully fitted' : `Saddlebags rank ${rank + 1} · ${saddlebagCost(rank)} coins`,
        `Rank ${rank}/${SADDLEBAG_MAX_RANK} · expeditions carry +${SADDLEBAG_BONUS_PERCENT * rank}% · each rank adds ${SADDLEBAG_BONUS_PERCENT}% more, for good`,
        [action('fit-saddlebags', rank >= SADDLEBAG_MAX_RANK ? 'Max' : `Fit rank ${rank + 1}`, `Fit saddlebags rank ${rank + 1}`, blocked,
          blocked ?? `Pay ${saddlebagCost(rank)} coins`, () => fitSaddlebags(state))])];
    }
    case 'tamsin-trapper': return gateOffers(state, npcId, townResourceOffers(state, 'farm'));
    default: return null;
  }
}

/** A district keeper's greater potion: Buy 1 or Buy 5. */
function districtPotionOffer(state: GameState, npcId: NpcId): NpcServiceOfferModel {
  const potion = DISTRICT_POTIONS[npcId]!;
  const { label } = TOWN_SUPPLY_DEFINITIONS[potion];
  const price = POTIONS[potion].price;
  return offer(`potion-${potion}`, `${label} · ${price} coins`,
    `Carrying ${state.inventory[potion]} · restores ${POTIONS[potion].restoreBps / 100}% at once · put it on the hotbar to drink`,
    [1, 5].map(amount => {
      const blocked = buyGreaterPotionBlockedReason(state, amount, npcId);
      return action(`buy-${amount}-${potion}`, `Buy ${amount}`, `Buy ${amount} ${label}`, blocked,
        blocked ?? `Buy ${amount} for ${price * amount} coins`, () => buyGreaterPotion(state, amount, npcId));
    }));
}

/**
 * A district keeper reusing a core counter's rows: every action also waits
 * for the keeper's own building, so a stale panel cannot trade early.
 */
function gateOffers(state: GameState, npcId: NpcId, offers: readonly NpcServiceOfferModel[]): readonly NpcServiceOfferModel[] {
  return offers.map(row => ({ ...row, actions: row.actions.map(rowAction => ({ ...rowAction,
    disabledReason: districtKeeperBlockedReason(state, npcId) ?? rowAction.disabledReason,
    execute: () => {
      const closed = districtKeeperBlockedReason(state, npcId);
      return closed ? { ok: false, message: closed } : rowAction.execute();
    } })) }));
}

/** A counter's potion: Buy 1 or Buy 5. */
function potionOffer(state: GameState, service: NpcService, potion = TOWN_POTION_STOCK[service]!, seller?: NpcId): NpcServiceOfferModel {
  const { label } = TOWN_SUPPLY_DEFINITIONS[potion];
  const price = POTIONS[potion].price;
  return offer(`potion-${potion}`, `${label} · ${price} coins`,
    `Carrying ${state.inventory[potion]} · restores ${POTIONS[potion].restoreBps / 100}% at once · put it on the hotbar to drink`,
    [1, 5].map(amount => {
      const blocked = buyTownStockBlockedReason(state, service, potion, amount, seller);
      return action(`buy-${amount}-${potion}`, `Buy ${amount}`, `Buy ${amount} ${label}`, blocked,
        blocked ?? `Buy ${amount} for ${price * amount} coins`, () => buyTownStock(state, service, potion, amount, seller));
    }));
}

/** Bulk goods at the restock markup: Tavi's basic resources, Orin's snares. */
function townResourceOffers(state: GameState, service: NpcService, resources = TOWN_RESOURCE_STOCK[service] ?? [], seller?: NpcId): readonly NpcServiceOfferModel[] {
  return resources.map(resource => {
    const price = townStockPrice(service, resource, seller)!;
    const label = BAG_ITEM_LABELS[resource];
    const lots = service === 'market' ? [1, 10] : [1, 5];
    return offer(`stock-${service}-${resource}`, `Buy ${label} · ${price} coins each`,
      `Carrying ${state.inventory[resource]} · sold at ${RESTOCK_MARKUP}× the buying price`,
      lots.map(amount => {
        const blocked = buyTownStockBlockedReason(state, service, resource, amount, seller);
        return action(`buy-${amount}-${service}-${resource}`, `Buy ${amount}`, `Buy ${amount} ${label}`, blocked,
          blocked ?? `Buy ${amount} for ${price * amount} coins`, () => buyTownStock(state, service, resource, amount, seller));
      }), `${label} stock row`);
  });
}

/** Mara's counter: wooden and stone tools to buy, and your own to repair or sell. */
function smithCounterOffers(state: GameState): readonly NpcServiceOfferModel[] {
  const offers: NpcServiceOfferModel[] = MARA_TOOL_STOCK.map(id => {
    const definition = toolDefinition(id);
    const price = smithToolPrice(state, id);
    const blocked = buySmithToolBlockedReason(state, id);
    const owned = state.tools.filter(tool => tool.definitionId === id).length;
    return offer(`smith-stock-${id}`, `${definition.displayName} · ${price} coins`, `Owned ${owned} · ${definition.damage} power`,
      [action(`buy-tool-${id}`, 'Buy', `Buy ${definition.displayName}`, blocked, blocked ?? `Buy for ${price} coins`, () => buySmithTool(state, id))]);
  });
  for (const tool of state.tools) {
    const definition = toolDefinition(tool.definitionId);
    if (!isCoreSmithTool(state, tool.definitionId)) {
      offers.push(offer(`tool-${tool.instanceId}`, `${definition.displayName} · ${tool.durability}/${tool.maxDurability} durability`,
        'Iron and finer tools are repaired and upgraded at Cinderpost once it is rebuilt.'));
      continue;
    }
    const repairBlocked = repairToolBlockedReason(state, tool.instanceId);
    const buyback = smithBuybackPrice(state, tool.instanceId)!;
    const sellBlocked = sellToolToSmithBlockedReason(state, tool.instanceId);
    offers.push(offer(`tool-${tool.instanceId}`, `${definition.displayName} · ${tool.durability}/${tool.maxDurability} durability`,
      `Mara pays ${buyback} coins for it as it is`, [
        action(`repair-${tool.instanceId}`, 'Repair', `Repair ${definition.displayName}`, repairBlocked,
          repairBlocked ?? 'Restore full durability for half the tool’s crafting materials', () => repairTool(state, tool.instanceId)),
        action(`sell-tool-${tool.instanceId}`, `Sell · ${buyback}c`, `Sell ${definition.displayName} to Mara`, sellBlocked,
          sellBlocked ?? `Sell for ${buyback} coins`, () => sellToolToSmith(state, tool.instanceId)),
      ]));
  }
  return offers;
}

/** Garrick's counter: the common armour pieces. */
function armourOffers(state: GameState): readonly NpcServiceOfferModel[] {
  return GARRICK_ARMOUR_STOCK.map(id => {
    const definition = equipmentDefinition(id);
    const blocked = buyArmourBlockedReason(state, id);
    const bonuses = (Object.entries(equipmentStats(state, id)) as [keyof EquipmentBonuses, number][])
      .map(([key, amount]) => formatEquipmentBonus(key, amount)).join(' · ');
    return offer(`armour-${id}`, `${definition.name} · ${GARRICK_ARMOUR_PRICE} coins`, `${EQUIPMENT_SLOT_LABELS[definition.slot]} · ${bonuses}`,
      [action(`buy-armour-${id}`, 'Buy', `Buy ${definition.name}`, blocked, blocked ?? `Buy for ${GARRICK_ARMOUR_PRICE} coins`, () => buyArmour(state, id))]);
  });
}

/** Kael: trials, companion drills, and unlearning a point to spend again. */
function kaelOffers(state: GameState): readonly NpcServiceOfferModel[] {
  const offers: NpcServiceOfferModel[] = [];
  const progress = kaelTrialProgress(state);
  if (progress) {
    const left = progress.deadlineDay - civicDay(state);
    offers.push(offer('kael-trial-active', `${progress.definition.name} · ${progress.defeated}/${progress.definition.raiders} Hollow`,
      progress.expired ? 'Out of time. Report to clear it.' : `${left <= 0 ? 'Ends after this danger phase' : `${left + 1} danger phases left`} · pays ${progress.definition.reward} coins`,
      [action('report-trial', 'Report', 'Report the trial to Kael', progress.done || progress.expired ? null : `${progress.defeated}/${progress.definition.raiders} Hollow defeated`,
        progress.done ? 'Collect the reward' : progress.expired ? 'Clear the expired trial' : 'Defeat more of the Hollow first', () => reportTrial(state))]));
  }
  for (const trial of KAEL_TRIALS) {
    const blocked = acceptTrialBlockedReason(state, trial.tier);
    offers.push(offer(`kael-trial-${trial.tier}`, `${trial.name} · ${trial.fee} coins`,
      `Defeat ${trial.raiders} Hollow anywhere within ${KAEL_TRIAL_DAYS + 1} danger phases · pays ${trial.reward} coins, and an Elarium for the first win each day`,
      [action(`accept-trial-${trial.tier}`, 'Accept', `Accept the ${trial.name}`, blocked, blocked ?? `Pay ${trial.fee} coins to begin`, () => acceptTrial(state, trial.tier))]));
  }
  const drillCost = companionDrillCost(state);
  const drillBlocked = companionDrillBlockedReason(state);
  offers.push(offer('kael-drill', `Companion drill${drillCost === null ? '' : ` · ${drillCost} coins`}`,
    'Drill with the creature at your side: bond XP, so its companion abilities unlock sooner',
    [action('drill-companion', 'Drill', 'Drill with your companion', drillBlocked, drillBlocked ?? `Pay ${drillCost} coins`, () => drillCompanion(state))]));
  const cost = unlearnCost(state);
  offers.push(offer('kael-unlearn', `Unlearn a point · ${cost} coins`,
    `Take one point out of an attribute; it returns as a point to spend on your character sheet. Unspent points: ${state.player.attributePoints}`,
    ATTRIBUTE_IDS.map(attribute => {
      const blocked = unlearnBlockedReason(state, attribute);
      return action(`unlearn-${attribute}`, `${ATTRIBUTE_LABELS[attribute]} ${state.player.attributes[attribute]}`, `Unlearn one ${ATTRIBUTE_LABELS[attribute]} point`,
        blocked, blocked ?? `Unlearn one ${ATTRIBUTE_LABELS[attribute]} for ${cost} coins`, () => unlearnAttribute(state, attribute));
    })));
  return offers;
}

/** Tavi's fishing rod: cheap, repairable at Mara's, and the way into fishing. */
function willowRodOffer(state: GameState): NpcServiceOfferModel {
  const unavailable = willowRodPurchaseBlockedReason(state);
  const owned = state.tools.filter((tool) => tool.definitionId === 'willow-rod').length;
  return offer(
    'willow-rod',
    `Willow Rod · ${WILLOW_ROD_COST} coins`,
    `Owned ${owned} · Equip it, face water and Cast. Fish sell here and at Bram's tavern.`,
    [action(
      'purchase-willow-rod',
      `Purchase`,
      'Purchase Willow Rod',
      unavailable,
      unavailable ?? 'Buy a Willow Rod for fishing',
      () => purchaseWillowRod(state),
    )],
  );
}

/** Bram's kitchen buys fish at a premium; one row per species carried. */
function bramFishOffers(state: GameState): readonly NpcServiceOfferModel[] {
  return FISH_IDS.filter((id) => state.inventory[id] > 0).map((id) => {
    const label = BAG_ITEM_LABELS[id];
    const price = bramFishPrice(id);
    return offer(
      `bram-fish-${id}`,
      `${label} · ${price} coins each`,
      `Owned ${state.inventory[id]} · Bram pays more than the market for his kitchen`,
      [
        action(`bram-sell-one-${id}`, 'Sell 1', `Sell 1 ${label} to Bram`, null, `Sell one ${label}`, () => sellFishToBram(state, id, 1)),
        action(`bram-sell-all-${id}`, 'Sell all', `Sell all ${label} to Bram`, null, `Sell all ${state.inventory[id]} ${label}`,
          () => sellFishToBram(state, id, state.inventory[id])),
      ],
      `${label} tavern row`,
    );
  });
}

/**
 * The per-NPC stock added on top of the original service list. Each of these is
 * repeatable, which is the point: before them the coin economy had only finite
 * sinks and stopped mattering once a player had bought everything once.
 */
function restockOffers(state: GameState): readonly NpcServiceOfferModel[] {
  return RESTOCK_ITEM_IDS.map((resource) => {
    const price = restockPrice(resource);
    const label = BAG_ITEM_LABELS[resource];
    const unavailable = state.coins < price ? `Need ${price - state.coins} more coins` : null;
    return offer(
      `restock-${resource}`,
      `Buy ${label} · ${price} coins each`,
      `Carrying ${state.inventory[resource]} · Tavi resells at ${RESTOCK_MARKUP}× her buying price`,
      [
        action(
          `buy-one-${resource}`,
          'Buy 1',
          `Buy 1 ${label}`,
          unavailable,
          unavailable ?? `Buy one ${label} for ${price} coins`,
          () => buySupply(state, resource, 1),
        ),
        action(
          `buy-five-${resource}`,
          'Buy 5',
          `Buy 5 ${label}`,
          state.coins < price * 5 ? `Need ${price * 5 - state.coins} more coins` : null,
          `Buy five ${label} for ${price * 5} coins`,
          () => buySupply(state, resource, 5),
        ),
      ],
      `${label} restock row`,
    );
  });
}

function safeguardCharmOffer(state: GameState): NpcServiceOfferModel {
  const unavailable = safeguardCharmBlockedReason(state);
  return offer(
    'safeguard-charm',
    `Safeguard Charm · ${SAFEGUARD_CHARM_COST} coins`,
    `Carrying ${state.inventory['safeguard-charm']} · Spent automatically on defeat to keep your bag and tools`,
    [action(
      'purchase-safeguard-charm',
      `Purchase`,
      'Purchase Safeguard Charm',
      unavailable,
      unavailable ?? 'One defeat will cost you nothing carried',
      () => buySafeguardCharm(state),
    )],
  );
}

function teleporterOffer(state: GameState): NpcServiceOfferModel {
  const unavailable = teleporterBlockedReason(state);
  return offer(
    'teleporter',
    `Teleporter · ${TELEPORTER_COST} coins`,
    `Carrying ${state.inventory.teleporter} · Pick any spot on the map and go there · never used up`,
    [action(
      'purchase-teleporter',
      'Purchase',
      'Purchase Teleporter',
      unavailable,
      unavailable ?? `Buy for ${TELEPORTER_COST} coins`,
      () => buyTeleporter(state),
    )],
  );
}

/** The Reinforced Pack moved to Ironwatch's district (shared-elaris-plan.md). */
export function reinforcedPackOffer(state: GameState): NpcServiceOfferModel {
  const cost = nextPackRankCost(state);
  const unavailable = state.coins < cost ? `Need ${cost - state.coins} more coins` : null;
  return offer(
    'reinforced-pack',
    `Reinforced Pack rank ${state.packRanks + 1} · ${cost} coins`,
    `Carry limit ${formatWeight(effectiveBagCapacityHundredths(state))} · each rank adds `
    + `${formatWeight(PACK_RANK_CAPACITY_HUNDREDTHS)} permanently`,
    [action(
      'purchase-reinforced-pack',
      `Fit rank ${state.packRanks + 1}`,
      `Fit Reinforced Pack rank ${state.packRanks + 1}`,
      unavailable,
      unavailable ?? `Raise the carry limit to ${formatWeight(effectiveBagCapacityHundredths(state) + PACK_RANK_CAPACITY_HUNDREDTHS)}`,
      () => buyReinforcedPack(state),
    )],
  );
}

function arcaneStudyOffer(state: GameState): NpcServiceOfferModel {
  const cost = nextArcaneStudyCost(state);
  const [next] = unknownBlueprintIds(state);
  const unavailable = !next
    ? 'No further Arcane Study is available'
    : state.coins < cost ? `Need ${cost - state.coins} more coins` : null;
  const lesson = next ? next.replace(/-/g, ' ') : 'nothing';
  return offer(
    'arcane-study',
    `Arcane Study · ${cost} coins`,
    next
      ? `Buy a building blueprint: ${lesson}. Permanently learn it for building. Each purchase costs more.`
      : 'You have learned all available building blueprints.',
    [action(
      'purchase-arcane-study',
      `Buy blueprint`,
      next ? `Buy ${lesson} building blueprint` : 'Buy building blueprint',
      unavailable,
      unavailable ?? `Permanently learn the ${lesson} building blueprint`,
      () => buyArcaneStudy(state),
    )],
  );
}

/**
 * Orin's expedition ledger: one row per creature that is away, then one row per
 * resting creature offering each route. Dispatching through the Farm keeps the
 * whole "creature work" surface in one place rather than adding another rail.
 */
function expeditionOffers(state: GameState): readonly NpcServiceOfferModel[] {
  const offers: NpcServiceOfferModel[] = [];

  for (const expedition of state.expeditions) {
    const creature = state.ownedCreatures.find((candidate) => candidate.id === expedition.creatureId);
    const route = expeditionRoute(expedition.routeId);
    const home = isExpeditionHome(expedition);
    const blocked = collectBlockedReason(state, expedition.id);
    offers.push(offer(
      `expedition-${expedition.id}`,
      `${creature?.name ?? 'Party'} · ${route.displayName}`,
      home ? 'Returned — goods waiting at the ledger' : `Away · ${formatRemaining(expedition.remainingMs)} to go`,
      [action(
        `collect-${expedition.id}`,
        home ? 'Collect' : formatRemaining(expedition.remainingMs),
        `Collect ${creature?.name ?? 'party'} expedition`,
        blocked,
        blocked ?? 'Take delivery of everything they carried home',
        () => collectExpedition(state, expedition.id),
      )],
    ));
  }

  const resting = state.ownedCreatures.filter(
    (creature) => creature.role === 'rest' && !isCreatureAway(state, creature.id),
  );
  if (resting.length === 0) {
    offers.push(offer(
      'expedition-none-available',
      'No creature free to send',
      state.ownedCreatures.length === 0
        ? 'Tame or order a creature first.'
        : 'Set a creature to Rest and Orin will find them a route.',
    ));
    return offers;
  }

  for (const creature of resting) {
    const specialty = EXPEDITION_SPECIALTY[creature.speciesId];
    offers.push(offer(
      `expedition-dispatch-${creature.id}`,
      `Send ${creature.name} out`,
      `Brings back ${specialty} · longer routes pay more`,
      EXPEDITION_ROUTES.map((route) => {
        const blocked = dispatchBlockedReason(state, creature.id, route.id);
        return action(
          `dispatch-${creature.id}-${route.id}`,
          `${route.displayName} · ${formatRemaining(route.durationMs)}`,
          `Send ${creature.name} on the ${route.displayName}`,
          blocked,
          blocked ?? route.summary,
          () => dispatchExpedition(state, creature.id, route.id),
        );
      }),
    ));
  }
  return offers;
}

function rumourOffer(state: GameState): NpcServiceOfferModel {
  const unavailable = rumourBlockedReason(state);
  return offer(
    'tavern-rumour',
    `Rumour · ${RUMOUR_COST} coins`,
    'Bram points you at the nearest cache still unopened in this region',
    [action(
      'purchase-rumour',
      'Ask around',
      'Buy a rumour from Bram',
      unavailable,
      unavailable ?? 'Learn a bearing and rough distance',
      () => buyRumour(state),
    )],
  );
}

/**
 * Tavi buys unregistered blueprints, one row per piece of paper in the bag.
 * Listed above the resource rows because a player standing here holding one is
 * almost certainly here for exactly this.
 */
function blueprintSaleOffers(state: GameState): readonly NpcServiceOfferModel[] {
  return state.carriedBlueprints.map((carried) => {
    const name = carried.blueprintId.replace(/-/g, ' ');
    return offer(
      `blueprint-sale-${carried.instanceId}`,
      `Blueprint: ${name} · ${BLUEPRINT_SALE_PRICE} coins`,
      'Unregistered. Selling it means giving up the recipe.',
      [action(
        `sell-blueprint-${carried.instanceId}`,
        'Sell',
        `Sell the ${name} blueprint`,
        null,
        `Sell the ${name} blueprint for ${BLUEPRINT_SALE_PRICE} coins`,
        () => sellCarriedBlueprint(state, carried.instanceId),
      )],
    );
  });
}

function marketOffers(state: GameState): readonly NpcServiceOfferModel[] {
  // Zero-priced items are quest and key items that sellResource refuses, so
  // they never get a market row that could only ever say no.
  return BAG_ITEM_IDS.filter((resource) => SELL_PRICES[resource] > 0).map((resource) => {
    const label = BAG_ITEM_LABELS[resource];
    const unavailable = state.inventory[resource] <= 0 ? `No ${bagItemLabel(resource)} to sell` : null;
    return offer(
      `market-${resource}`,
      `${label} · ${SELL_PRICES[resource]} coins each`,
      `Owned ${state.inventory[resource]}`,
      [
        action(
          `sell-one-${resource}`,
          'Sell 1',
          `Sell 1 ${resource}`,
          unavailable,
          unavailable ?? `Sell one ${resource}`,
          () => sellResource(state, resource, 1),
        ),
        action(
          `sell-all-${resource}`,
          'Sell all',
          `Sell all ${resource}`,
          unavailable,
          unavailable ?? `Sell all ${state.inventory[resource]} ${bagItemLabel(resource)}`,
          () => sellAllResource(state, resource),
        ),
      ],
      `${label} market row`,
    );
  });
}

/** Repairs and Power/Speed/Durability ranks for every tool: Cinderpost's workshop. */
export function weaponsmithOffers(state: GameState): readonly NpcServiceOfferModel[] {
  const offers: NpcServiceOfferModel[] = [];
  if (state.tools.length === 0) {
    offers.push(offer('weaponsmith-no-tools', 'No tools to upgrade', 'Craft a tool first, then bring it to Mara.'));
    return offers;
  }
  for (const tool of state.tools) {
    const definition = toolDefinition(tool.definitionId);
    const repairBlocked = repairToolBlockedReason(state, tool.instanceId);
    const repairAction = action(
      `repair-${tool.instanceId}`,
      'Repair',
      `Repair ${definition.displayName}`,
      repairBlocked,
      repairBlocked ?? 'Restore full durability for half the tool’s crafting materials',
      () => repairTool(state, tool.instanceId),
    );
    const upgradeActions = (['power', 'speed', 'durability'] as const).map((axis) => {
      const rank = toolUpgradeRank(tool, axis);
      const cost = toolUpgradeCost(tool, axis);
      const unavailable = cost === null
        ? 'Maximum rank reached'
        : state.coins < cost
          ? `Need ${cost - state.coins} more coins`
          : null;
      const label = cost === null
        ? `${axisLabel(axis)} R${rank} max`
        : `${axisLabel(axis)} R${rank + 1} · ${cost}c`;
      return action(
        `upgrade-${tool.instanceId}-${axis}`,
        label,
        label,
        unavailable,
        cost === null ? 'Maximum rank reached' : unavailable ?? `Raise ${axisLabel(axis)} to rank ${rank + 1}`,
        () => upgradeTool(state, tool.instanceId, axis),
      );
    });
    offers.push(offer(
      `tool-${tool.instanceId}`,
      `${definition.displayName} · ${effectiveToolDamage(state, tool)} power · ${effectiveToolActionTicks(state, tool)} ticks`,
      `${tool.durability}/${tool.maxDurability} durability`,
      [repairAction, ...upgradeActions],
    ));
  }
  return offers;
}

export function skillOffers(state: GameState, attributes: readonly AttributeId[]): readonly NpcServiceOfferModel[] {
  return attributes.map((attribute) => {
    const current = state.player.attributes[attribute];
    const unavailable = state.coins < SKILL_POINT_COST ? `Need ${SKILL_POINT_COST - state.coins} more coins` : null;
    return offer(
      `skill-${attribute}`,
      `${ATTRIBUTE_LABELS[attribute]} skill point · ${SKILL_POINT_COST} coins`,
      `Current ${current} · ${ATTRIBUTE_DESCRIPTIONS[attribute]}`,
      [action(
        `purchase-skill-${attribute}`,
        `Purchase +1`,
        `Purchase ${ATTRIBUTE_LABELS[attribute]} skill point`,
        unavailable,
        unavailable ?? `Increase ${ATTRIBUTE_LABELS[attribute]} to ${current + 1}`,
        () => purchaseSkillPoint(state, attribute),
      )],
    );
  });
}

function magicShopOffers(state: GameState): readonly NpcServiceOfferModel[] {
  const offers: NpcServiceOfferModel[] = [];
  const unavailable = magicStaffPurchaseBlockedReason(state);
  const owned = state.tools.filter((tool) => tool.definitionId === 'magic-staff').length;
  offers.push(offer(
    'magic-staff',
    `Magic Staff · ${MAGIC_STAFF_COST} coins`,
    `Owned ${owned} · Iron-tier staff effective against every resource`,
    [action(
      'purchase-magic-staff',
      `Purchase`,
      'Purchase Magic Staff',
      unavailable,
      unavailable ?? 'Buy a Magic Staff',
      () => purchaseMagicStaff(state),
    )],
  ));
  return offers;
}

function windmillOffers(state: GameState): NpcServiceOfferModel[] {
  if (state.currentArea.key !== '1,0' || !state.currentArea.verdantMill) return [];
  const stage = state.regionalProgress.windmill;
  const title = 'The slipped belt';
  if (stage === 'repaired') return [offer('mill-running', title + ' · Complete',
    '“Hear that low rumble? That’s the first flour we’ve ground since the storm.”')];
  if (stage === 'searching') return [offer('mill-search', title,
    'Follow the spilled grain east past the Feed Barn plot. Turn north to the stone wheel in Sunwheel Orchard (104, 68).')];
  const returning = stage === 'belt';
  const label = returning ? 'Return belt and repair mill' : 'Look for the belt';
  return [offer('mill-repair', title + ' · Optional', returning
    ? '“That’s the one. Hold the buckle while I splice it. We’ll have those sails turning before you head west.”'
    : '“My sack split on the way to Sunwheel Orchard. I lost the mill belt with it. Follow the grain east and look by the stone wheel.”',
    [action(returning ? 'repair-mill' : 'find-belt', label, label, null, label,
      () => helpOrin(state, returning ? 'repair' : 'accept'))])];
}

function farmOffers(state: GameState): readonly NpcServiceOfferModel[] {
  return CREATURE_DEFINITIONS.map((definition) => {
    const unavailable = farmOrderBlockedReason(state, definition.speciesId);
    const cost = FARM_ORDER_COSTS[definition.speciesId];
    return offer(
      `farm-order-${definition.speciesId}`,
      `Trained ${definition.displayName} · ${cost} coins`,
      unavailable ?? 'Discovered and ready to order',
      [action(
        `order-${definition.speciesId}`,
        `Place order`,
        `Order trained ${definition.displayName}`,
        unavailable,
        unavailable ?? `Order a trained ${definition.displayName}`,
        () => orderTrainedCreature(state, definition.speciesId),
      )],
    );
  });
}

/**
 * Re-attuning (magic-and-tools-plan.md, Phase 3b): coins clear a spell's
 * picked paths so its ranks can be spent again at a Workbench. One row per
 * spell that has a path; nothing shows until one does.
 */
function reattuneOffers(state: GameState): NpcServiceOfferModel[] {
  return reattunableSpells(state).map(spell => {
    const label = magicAbility(spell as MagicAbility).label;
    const cost = reattuneCost(state, spell);
    const blocked = reattuneBlockedReason(state, spell);
    const paths = chosenPaths(state, spell).map(option => option.label).join(', ');
    return offer(
      `reattune-${spell}`,
      `Re-attune ${label} · ${cost} coins`,
      `Clears ${paths}. Choose its paths again at a Workbench. Glyphs stay set.`,
      [action(
        `reattune-${spell}`,
        `Re-attune`,
        `Re-attune ${label}`,
        blocked,
        blocked ?? `Clear ${label}'s paths for ${cost} coins`,
        () => reattuneSpell(state, spell),
      )],
    );
  });
}

function offer(
  id: string,
  title: string,
  detail: string,
  actions: readonly NpcServiceActionModel[] = [],
  accessibilityLabel: string | null = null,
): NpcServiceOfferModel {
  return { id, title, detail, accessibilityLabel, actions };
}

function action(
  id: string,
  label: string,
  accessibilityLabel: string,
  disabledReason: string | null,
  title: string,
  execute: () => CommandResult,
): NpcServiceActionModel {
  return { id, label, accessibilityLabel, disabledReason, title, execute };
}

function axisLabel(axis: ToolUpgradeAxis): string {
  return axis[0]!.toUpperCase() + axis.slice(1);
}
