import type { FishId, ResourceId } from '../simulation/state';
import { FISH_DEFINITIONS, FISH_IDS } from './fish';
import { TOWN_SUPPLY_DEFINITIONS, TOWN_SUPPLY_IDS, type TownSupplyId } from './townSupplies';

/** Field descriptions complement recipe-derived uses in the Codex. */
export const RESOURCE_FIELD_NOTES: Readonly<Record<ResourceId, string>> = {
  wood: 'Gathered from trees or grown in a Woodlot Planter. Used for construction, equipment and furnace fuel.',
  stone: 'Gathered from stone deposits. Used for sturdy construction and equipment.',
  fiber: 'Gathered from plants and berry bushes, or grown in a Garden Bed. Used for bindings, supplies and construction.',
  berry: 'Gathered from berry bushes. Offer to wild creatures; a favourite gives a stronger bonus.',
  'iron-ore': 'Mined from metal deposits. Smelt into Iron Ingots at a Furnace.',
  'iron-ingot': 'Smelted from Iron Ore. Used for metal construction and equipment.',
  'taming-snare': 'Throw at a wild creature to attempt capture. Food and weakening the creature improve the chance.',
  'reinforced-snare': 'A stronger capture snare made with creature trophies.',
  arrow: 'Ammunition for a Bow or a loaded Turret.',
  'cloth-mask': 'Used automatically when exposed to poison fog. Each mask provides temporary filtration.',
  'safeguard-charm': 'A safeguard against losing valuables on defeat.',
  'draft-parchment': 'Recovered by scrapping duplicate blueprints. Used to draft a blueprint at the workbench.',
  'tuftle-down': 'A trophy from a defeated Tuftle. Used in Reinforced Snares.',
  'craghopper-shell': 'A trophy from a defeated Craghopper. Used in Reinforced Snares.',
  'stag-antler': 'A trophy from a defeated Glade Stag.',
  'snarlfox-pelt': 'A trophy from a defeated Snarlfox.',
  'masonmole-claw': 'A trophy from a defeated Masonmole.',
  'boar-tusk': 'A trophy from a defeated Bulwark Boar.',
  'quillfinch-quill': 'A trophy from a defeated Quillfinch.',
  'mistmoth-scale': 'A trophy from a defeated Mistmoth.',
  'slingtail-stone': 'A trophy from a defeated Slingtail.',
  'scrap-iron': 'Salvaged at field sites or recovered by scrapping equipment.',
  clockwork: 'Salvaged mechanical parts.',
  lens: 'Salvaged glass optics.',
  'arcane-dust': 'Fine arcane salvage from ancient sites.',
  'construct-core': 'Rare salvage from ancient constructs.',
  'ancient-alloy': 'Rare metal salvage.',
  'sealed-satchel': 'A sealed field relic. No usable action is currently available for this item.',
  'vault-key': 'An ancient field relic. No usable action is currently available for this item.',
  'recall-flare': 'A field relic. No usable action is currently available for this item.',
  ...Object.fromEntries(FISH_IDS.map((id) => [id, `Caught with a rod. ${FISH_DEFINITIONS[id].hint} Sells to Tavi, or to Bram for more.`])) as Record<FishId, string>,
  ...Object.fromEntries(TOWN_SUPPLY_IDS.map((id) => [id, TOWN_SUPPLY_DEFINITIONS[id].codex])) as Record<TownSupplyId, string>,
};
