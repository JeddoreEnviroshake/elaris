/**
 * Town supplies: the Elarium that every civic lay needs, and the potions
 * the returning residents sell (shared-elaris-plan.md, Phase 3). Registered as
 * one family, like fish, so adding them touched each bag-item list once.
 */
export const TOWN_SUPPLY_IDS = [
  'cornerstone',
  'minor-health-potion', 'minor-stamina-potion', 'minor-mana-potion',
  'greater-health-potion', 'greater-stamina-potion', 'greater-mana-potion',
  'teleporter',
] as const;
export type TownSupplyId = typeof TOWN_SUPPLY_IDS[number];
export type PotionId = Exclude<TownSupplyId, 'cornerstone' | 'teleporter'>;
export type PotionVital = 'health' | 'stamina' | 'mana';

export interface TownSupplyDefinition {
  readonly label: string;
  readonly weightHundredths: number;
  /** What Tavi pays. Elarium is never sold: it would turn coins into the town. */
  readonly sellPrice: number;
  readonly codex: string;
}

export interface PotionDefinition {
  readonly vital: PotionVital;
  /** Share of the maximum restored at once, in basis points. */
  readonly restoreBps: number;
  /** Coin price at the counter that sells it. */
  readonly price: number;
}

export const POTION_COOLDOWN_SECONDS = 15;

export const POTIONS: Readonly<Record<PotionId, PotionDefinition>> = {
  'minor-health-potion': { vital: 'health', restoreBps: 3_500, price: 40 },
  'minor-stamina-potion': { vital: 'stamina', restoreBps: 3_500, price: 30 },
  'minor-mana-potion': { vital: 'mana', restoreBps: 3_500, price: 40 },
  'greater-health-potion': { vital: 'health', restoreBps: 7_000, price: 120 },
  'greater-stamina-potion': { vital: 'stamina', restoreBps: 7_000, price: 90 },
  'greater-mana-potion': { vital: 'mana', restoreBps: 7_000, price: 120 },
};

export const TOWN_SUPPLY_DEFINITIONS: Readonly<Record<TownSupplyId, TownSupplyDefinition>> = {
  cornerstone: { label: 'Elarium', weightHundredths: 300, sellPrice: 0,
    codex: 'Elarium, the crystal every spell runs on. These shards are from Elaris’s foundations, scattered in the fall. Every piece you lay at a Rebuild Elaris worksite takes one.' },
  'minor-health-potion': { label: 'Minor Health Potion', weightHundredths: 50, sellPrice: 10,
    codex: 'Restores a third of your health at once. Garrick sells them.' },
  'minor-stamina-potion': { label: 'Minor Stamina Potion', weightHundredths: 50, sellPrice: 8,
    codex: 'Restores a third of your stamina at once. Elowen sells them.' },
  'minor-mana-potion': { label: 'Minor Mana Potion', weightHundredths: 50, sellPrice: 10,
    codex: 'Restores a third of your mana at once. Lyra sells them.' },
  'greater-health-potion': { label: 'Greater Health Potion', weightHundredths: 60, sellPrice: 30,
    codex: 'Restores most of your health at once. Sold in Ironwatch once it is rebuilt.' },
  'greater-stamina-potion': { label: 'Greater Stamina Potion', weightHundredths: 60, sellPrice: 22,
    codex: 'Restores most of your stamina at once. Sold in Stillwater once it is rebuilt.' },
  'greater-mana-potion': { label: 'Greater Mana Potion', weightHundredths: 60, sellPrice: 30,
    codex: 'Restores most of your mana at once. Sold at the rebuilt Sylvaren Apothecary and by Lyra after her temple chapter.' },
  teleporter: { label: 'Teleporter', weightHundredths: 100, sellPrice: 0,
    codex: 'Use it from the hotbar, pick any spot on the map and confirm to go there. It is never used up. Lyra and Selene sell them.' },
};

export function isTownSupplyId(id: string): id is TownSupplyId {
  return (TOWN_SUPPLY_IDS as readonly string[]).includes(id);
}

/**
 * A bag item as messages write it mid-sentence ("Stored 3 wood"). Ids read as
 * words except `cornerstone`, the save id of what players know as Elarium.
 */
export function itemWord(id: string): string {
  return id === 'cornerstone' ? TOWN_SUPPLY_DEFINITIONS.cornerstone.label : id;
}

export function isPotionId(id: string): id is PotionId {
  return id !== 'cornerstone' && id !== 'teleporter' && isTownSupplyId(id);
}

export function townSupplyRecord<T>(value: () => T): Record<TownSupplyId, T> {
  return Object.fromEntries(TOWN_SUPPLY_IDS.map((id) => [id, value()])) as Record<TownSupplyId, T>;
}
