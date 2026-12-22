import type { ResourceId } from '../simulation/state';
import type { UiIconName } from './icons';

/** Icons for Bag items; anything missing falls back to the bag. */
export const RESOURCE_ART: Partial<Record<ResourceId, UiIconName>> = {
  wood: 'wood', stone: 'stone', fiber: 'fiber', berry: 'berry',
  'iron-ore': 'ore', 'iron-ingot': 'ingot', arrow: 'arrow', 'taming-snare': 'snare', 'reinforced-snare': 'snare', 'cloth-mask': 'mask',
  'draft-parchment': 'blueprint', 'recall-flare': 'flare', teleporter: 'compass',
  'minor-health-potion': 'potion-health', 'greater-health-potion': 'potion-health-greater',
  'minor-stamina-potion': 'potion-stamina', 'greater-stamina-potion': 'potion-stamina-greater',
  'minor-mana-potion': 'potion-mana', 'greater-mana-potion': 'potion-mana-greater',
};
