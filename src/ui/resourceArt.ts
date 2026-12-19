import type { ResourceId } from '../simulation/state';
import type { UiIconName } from './icons';

/** Icons for Bag items; anything missing falls back to the bag. */
export const RESOURCE_ART: Partial<Record<ResourceId, UiIconName>> = {
  wood: 'wood', stone: 'stone', fiber: 'fiber', berry: 'berry',
  'iron-ore': 'ore', 'iron-ingot': 'ingot', arrow: 'arrow', 'taming-snare': 'snare', 'reinforced-snare': 'snare', 'cloth-mask': 'mask',
  'draft-parchment': 'blueprint',
};
