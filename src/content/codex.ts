import type { FishId, ResourceId } from '../simulation/state';
import { FISH_DEFINITIONS, FISH_IDS } from './fish';
import { hollowHunt, huntCodexNote, huntPlaces } from './hollowHunts';
import { TOWN_SUPPLY_DEFINITIONS, TOWN_SUPPLY_IDS, type TownSupplyId } from './townSupplies';

/** Field descriptions complement recipe-derived uses in the Codex. */
export const RESOURCE_FIELD_NOTES: Readonly<Record<ResourceId, string>> = {
  wood: 'Gathered from trees or grown in a Woodlot Planter. Used for construction, equipment and furnace fuel.',
  stone: 'Gathered from stone deposits. Used for sturdy construction and equipment.',
  fiber: 'Gathered from plants and berry bushes, or grown in a Garden Bed. Used for bindings, supplies and construction.',
  berry: 'Gathered from berry bushes. Use one beside a wild creature to feed it; a favourite gives a stronger bonus. With no creature close by, you eat it and recover some health.',
  'iron-ore': 'Mined from metal deposits. Smelt into Iron Ingots at a Furnace.',
  'iron-ingot': 'Smelted from Iron Ore. In Stats → Homestead defense, fit spikes to walls (6 wood, 1 ingot), reinforce gates or doors (8 wood, 2 ingots), mount a ballista (12 wood, 4 ingots) or set a fire trap on a floor or prepared ground (4 wood, 2 ingots).',
  'taming-snare': 'Throw at a wild creature to attempt capture. Food and weakening the creature improve the chance.',
  'reinforced-snare': 'A stronger capture snare made with creature trophies.',
  arrow: 'Ammunition for a Bow or a loaded Turret. Fit a Ballista on a turret in Stats → Homestead defense to triple damage and prioritize Breakers.',
  'cloth-mask': 'Used automatically when exposed to the Whiteout. Each mask provides temporary filtration.',
  'safeguard-charm': 'Each charm keeps one thing in your bag when you’re defeated: blueprints first, then tools, then gear, then whole stacks.',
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
  'scrap-iron': `Salvaged at field sites or recovered by scrapping equipment. ${huntCodexNote('scavenger')}`,
  clockwork: `Brass teeth and springs from field sites and defeated Watchers. They come from the old music-box works in the hollow base under the world. ${huntCodexNote('breaker')}`,
  lens: `Curved glass salvaged at field sites. Each one is a shard of the Pane, broken off when the globe fell. ${huntCodexNote('stalker')}`,
  'arcane-dust': `Fine arcane salvage from ancient sites. ${huntCodexNote('spitter')}`,
  'construct-core': 'Rare salvage from Sentinels, field sites and strongboxes. It is a pinned drum from the music box under the world, still turning.',
  'ancient-alloy': 'Rare metal salvage.',
  'sealed-satchel': 'A sealed field relic. It can’t be opened yet.',
  'vault-key': 'Opens one Warden Vault door in the far regions. Found every few strongboxes, and carried by Hollow Lieutenants.',
  'recall-flare': 'Light it from the hotbar and hold your ground beside it until it carries you home. Nearby Hollow see the light.',
  ...Object.fromEntries(FISH_IDS.map((id) => [id, `Caught with a rod. ${FISH_DEFINITIONS[id].hint} Sells to Tavi, or to Bram for more.`])) as Record<FishId, string>,
  ...Object.fromEntries(TOWN_SUPPLY_IDS.map((id) => [id, TOWN_SUPPLY_DEFINITIONS[id].codex])) as Record<TownSupplyId, string>,
  cornerstone: `${TOWN_SUPPLY_DEFINITIONS.cornerstone.codex} Every second Spitter drops one. Spitters guard the ruins of ${huntPlaces(hollowHunt('spitter'))}.`,
};
