export const EQUIPMENT_SLOTS = ['head', 'chest', 'gloves', 'legs', 'boots', 'cloak'] as const;
export type EquipmentSlot = typeof EQUIPMENT_SLOTS[number];
export const EQUIPMENT_SLOT_LABELS: Record<EquipmentSlot, string> = {
  head: 'Head', chest: 'Chest', gloves: 'Gloves', legs: 'Legs', boots: 'Boots', cloak: 'Cloak',
};

/** Fixed bonuses: equipment never changes the player's permanent attributes. */
export interface EquipmentBonuses {
  armour: number; melee: number; ranged: number; magic: number; gathering: number;
  maxHp: number; maxStamina: number; maxMana: number;
  healthRegen: number; staminaRegen: number; manaRegen: number;
  carry: number; speed: number; sprintSaving: number; taming: number;
}
export interface EquipmentDefinition {
  readonly id: string;
  readonly name: string;
  readonly slot: EquipmentSlot;
  readonly quality: 'common' | 'uncommon' | 'rare';
  readonly style: 'armour' | 'scout' | 'arcane';
  readonly color: number;
  readonly description: string;
  readonly bonuses: Partial<EquipmentBonuses>;
  /** A temple relic: only its secret room gives it, never a cache, drop or shop. */
  readonly templeRelic?: true;
  /** Made at the Equipment tab only: never a cache find, drop or shop stock. */
  readonly crafted?: true;
}
export const EQUIPMENT: readonly EquipmentDefinition[] = [
  { id: 'raider-helmet', name: 'Hollow Helmet', slot: 'head', quality: 'common', style: 'armour', color: 0x89999c,
    description: 'A battered iron helm with a reinforced brow.', bonuses: { armour: 2, maxHp: 5, speed: -2 } },
  { id: 'beastkeeper-hood', name: 'Beastkeeper’s Hood', slot: 'head', quality: 'uncommon', style: 'scout', color: 0x758b48,
    description: 'Soft woodland cloth, familiar to wary creatures.', bonuses: { taming: 500, maxStamina: 5 } },
  { id: 'arcanist-circlet', name: 'Arcanist’s Circlet', slot: 'head', quality: 'rare', style: 'arcane', color: 0xbca1e3,
    description: 'A silver circlet set with a violet focus stone.', bonuses: { magic: 2, maxMana: 8 } },
  { id: 'raider-breastplate', name: 'Hollow Breastplate', slot: 'chest', quality: 'uncommon', style: 'armour', color: 0x73858d,
    description: 'Overlapping iron plates trade mobility for protection.', bonuses: { armour: 4, maxHp: 15, speed: -5 } },
  { id: 'trailfinder-jacket', name: 'Trailfinder’s Jacket', slot: 'chest', quality: 'common', style: 'scout', color: 0x9c703f,
    description: 'A light leather jacket with deep supply pockets.', bonuses: { carry: 800, maxStamina: 10 } },
  { id: 'arcanist-robes', name: 'Arcanist’s Robes', slot: 'chest', quality: 'rare', style: 'arcane', color: 0x65519e,
    description: 'Layered violet robes threaded with pale runes.', bonuses: { maxMana: 10, manaRegen: 25 } },
  { id: 'iron-gauntlets', name: 'Iron Gauntlets', slot: 'gloves', quality: 'uncommon', style: 'armour', color: 0x8d999c,
    description: 'Heavy knuckle plates put weight behind a strike.', bonuses: { armour: 1, melee: 3 } },
  { id: 'salvager-gloves', name: 'Salvager’s Gloves', slot: 'gloves', quality: 'common', style: 'scout', color: 0xaf7e48,
    description: 'Stout work gloves with reinforced palms.', bonuses: { gathering: 3, carry: 500 } },
  { id: 'spellwoven-wraps', name: 'Spellwoven Wraps', slot: 'gloves', quality: 'rare', style: 'arcane', color: 0x9882cf,
    description: 'Runic hand wraps channel a steadier spell.', bonuses: { magic: 3, manaRegen: 10 } },
  { id: 'raider-greaves', name: 'Hollow Greaves', slot: 'legs', quality: 'uncommon', style: 'armour', color: 0x76858a,
    description: 'Iron thigh and shin plates over quilted leggings.', bonuses: { armour: 3, maxHp: 5, speed: -3 } },
  { id: 'ranger-trousers', name: 'Ranger’s Trousers', slot: 'legs', quality: 'common', style: 'scout', color: 0x738154,
    description: 'Flexible trail trousers cut for a long stride.', bonuses: { ranged: 2, maxStamina: 10 } },
  { id: 'runic-leggings', name: 'Runic Leggings', slot: 'legs', quality: 'rare', style: 'arcane', color: 0x8370b3,
    description: 'Indigo cloth traced with quiet silver sigils.', bonuses: { maxMana: 8, healthRegen: 10 } },
  { id: 'iron-sabatons', name: 'Iron Sabatons', slot: 'boots', quality: 'uncommon', style: 'armour', color: 0x88979b,
    description: 'Broad iron boots hold firm under an attack.', bonuses: { armour: 2, maxHp: 5, speed: -2 } },
  { id: 'scout-boots', name: 'Scout’s Boots', slot: 'boots', quality: 'common', style: 'scout', color: 0xae8152,
    description: 'Supple leather boots made for swift travel.', bonuses: { speed: 8, sprintSaving: 20 } },
  { id: 'mistwalker-shoes', name: 'Mistwalker’s Shoes', slot: 'boots', quality: 'rare', style: 'arcane', color: 0x9b8fc1,
    description: 'Pale slippers woven with a traveller’s enchantment.', bonuses: { speed: 4, manaRegen: 15 } },
  { id: 'wardens-mantle', name: 'Warden’s Mantle', slot: 'cloak', quality: 'uncommon', style: 'armour', color: 0x9e5144,
    description: 'A crimson mantle fastened with an iron clasp.', bonuses: { armour: 1, maxHp: 10 } },
  { id: 'traveller-cloak', name: 'Traveller’s Cloak', slot: 'cloak', quality: 'common', style: 'scout', color: 0x697f41,
    description: 'A generous green cloak with a practical travel roll.', bonuses: { carry: 1000, maxStamina: 5, staminaRegen: 20 } },
  { id: 'starwoven-cloak', name: 'Starwoven Cloak', slot: 'cloak', quality: 'rare', style: 'arcane', color: 0x3d488c,
    description: 'A midnight-blue cloak embroidered with silver stars.', bonuses: { magic: 2, maxMana: 5, manaRegen: 20 } },
  // The elemental temples' backtrack secrets (elemental-temples-plan.md). One each, never sold or dropped.
  { id: 'deepstone-greaves', name: 'Deepstone Greaves', slot: 'legs', quality: 'rare', style: 'armour', color: 0x6f5a45, templeRelic: true,
    description: 'Stone-plated greaves cooled in the Earth Temple’s lava vault.', bonuses: { armour: 2, maxHp: 15 } },
  { id: 'slagforged-gauntlets', name: 'Slagforged Gauntlets', slot: 'gloves', quality: 'rare', style: 'armour', color: 0x8a4a2c, templeRelic: true,
    description: 'Gauntlets forged under the Fire Temple’s falling slag.', bonuses: { armour: 1, magic: 2, maxMana: 5 } },
  { id: 'choirsilk-hood', name: 'Choirsilk Hood', slot: 'head', quality: 'rare', style: 'arcane', color: 0x4f86a8, templeRelic: true,
    description: 'A sea-blue hood kept in the Water Temple’s wind-sealed choir loft.', bonuses: { maxMana: 10, manaRegen: 15 } },
  // Crafted cloth (Bag → Equipment). The starter set: a little protection for fiber anyone can cut.
  { id: 'cloth-hood', name: 'Cloth Hood', slot: 'head', quality: 'common', style: 'scout', color: 0xcbbd98, crafted: true,
    description: 'Plain woven fiber, stitched into a close hood.', bonuses: { armour: 1 } },
  { id: 'cloth-tunic', name: 'Cloth Tunic', slot: 'chest', quality: 'common', style: 'scout', color: 0xc4b38b, crafted: true,
    description: 'A padded fiber tunic, quilted twice over the chest.', bonuses: { armour: 1, maxHp: 5 } },
  { id: 'cloth-gloves', name: 'Cloth Gloves', slot: 'gloves', quality: 'common', style: 'scout', color: 0xbfae86, crafted: true,
    description: 'Wrapped fiber gloves that save your palms on rough work.', bonuses: { gathering: 1 } },
  { id: 'cloth-trousers', name: 'Cloth Trousers', slot: 'legs', quality: 'common', style: 'scout', color: 0xb5a47e, crafted: true,
    description: 'Loose woven trousers, tied at the ankle.', bonuses: { armour: 1, maxStamina: 5 } },
  { id: 'cloth-shoes', name: 'Cloth Shoes', slot: 'boots', quality: 'common', style: 'scout', color: 0xa8976f, crafted: true,
    description: 'Soft wrapped shoes with a doubled sole.', bonuses: { speed: 2 } },
  { id: 'cloth-cape', name: 'Cloth Cape', slot: 'cloak', quality: 'common', style: 'scout', color: 0xb9a985, crafted: true,
    description: 'A short fiber cape with a pocket roll at the hem.', bonuses: { carry: 300 } },
];
export const EQUIPMENT_CRAFT_RESOURCES = ['fiber', 'wood', 'stone', 'iron-ingot'] as const;
export type EquipmentCraftResource = typeof EQUIPMENT_CRAFT_RESOURCES[number];
/**
 * What each crafted piece costs, in the order the Equipment tab lists them.
 * These are the shipped defaults: live costs come from
 * `gameBalance.equipment[id].craftCost` (Admin → Global Values → Equipment).
 */
export interface EquipmentRecipe { readonly equipmentId: string; readonly cost: Readonly<Partial<Record<EquipmentCraftResource, number>>>; readonly xp: number }
export const EQUIPMENT_RECIPES: readonly EquipmentRecipe[] = [
  { equipmentId: 'cloth-hood', cost: { fiber: 6 }, xp: 8 },
  { equipmentId: 'cloth-tunic', cost: { fiber: 10 }, xp: 10 },
  { equipmentId: 'cloth-gloves', cost: { fiber: 5 }, xp: 6 },
  { equipmentId: 'cloth-trousers', cost: { fiber: 8 }, xp: 8 },
  { equipmentId: 'cloth-shoes', cost: { fiber: 5 }, xp: 6 },
  { equipmentId: 'cloth-cape', cost: { fiber: 8 }, xp: 8 },
];
/** Every bonus key, in the order the Admin editor lists them. */
export const EQUIPMENT_BONUS_KEYS: readonly (keyof EquipmentBonuses)[] = [
  'armour', 'melee', 'ranged', 'magic', 'gathering', 'maxHp', 'maxStamina', 'maxMana',
  'healthRegen', 'staminaRegen', 'manaRegen', 'carry', 'speed', 'sprintSaving', 'taming',
];
/**
 * One piece's live tuning, published to every player through Global Values.
 * Bonuses carry all fifteen keys (0 = none) so the document stays one shape;
 * only crafted pieces have a craft cost.
 */
export interface EquipmentTuning {
  bonuses: EquipmentBonuses;
  craftCost?: Record<EquipmentCraftResource, number>;
}
export type EquipmentBalance = Record<string, EquipmentTuning>;
export function createDefaultEquipmentBalance(): EquipmentBalance {
  return Object.fromEntries(EQUIPMENT.map(definition => {
    const bonuses = Object.fromEntries(EQUIPMENT_BONUS_KEYS.map(key => [key, definition.bonuses[key] ?? 0])) as unknown as EquipmentBonuses;
    const recipe = EQUIPMENT_RECIPES.find(candidate => candidate.equipmentId === definition.id);
    const tuning: EquipmentTuning = { bonuses };
    if (recipe) tuning.craftCost = Object.fromEntries(EQUIPMENT_CRAFT_RESOURCES.map(resource => [resource, recipe.cost[resource] ?? 0])) as Record<EquipmentCraftResource, number>;
    return [definition.id, tuning];
  }));
}
export function equipmentDefinition(id: string): EquipmentDefinition {
  const definition = EQUIPMENT.find(item => item.id === id);
  if (!definition) throw new Error(`Unknown equipment: ${id}`);
  return definition;
}
export const EQUIPMENT_BONUS_LABELS: Record<keyof EquipmentBonuses, string> = {
  armour: 'Physical protection', melee: 'Melee damage', ranged: 'Ranged damage', magic: 'Magic damage', gathering: 'Gathering damage',
  maxHp: 'Maximum health', maxStamina: 'Maximum stamina', maxMana: 'Maximum mana',
  healthRegen: 'Health / second', staminaRegen: 'Stamina / second', manaRegen: 'Mana / second',
  carry: 'Carry capacity', speed: 'Movement speed', sprintSaving: 'Sprint stamina saving', taming: 'Taming chance',
};
export function formatEquipmentBonus(key: keyof EquipmentBonuses, amount: number): string {
  const value = ['healthRegen', 'staminaRegen', 'manaRegen', 'carry', 'taming'].includes(key) ? amount / 100 : amount;
  return `${value > 0 ? '+' : ''}${value}${['speed', 'sprintSaving', 'taming'].includes(key) ? '%' : ''} ${EQUIPMENT_BONUS_LABELS[key]}`;
}
