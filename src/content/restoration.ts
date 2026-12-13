import { createProtectionChapters, type ProtectionId, type ProtectionProgress } from './elarisProtections';
import { createResidentChapters, type ResidentId, type ResidentProgress } from './residentRestoration';
/** Ordered, durable events in Mara's first restoration chapter. */
export const MARA_STAGES = ['unmet', 'tools', 'fittings', 'rebuild', 'hearth', 'returned'] as const;
export type MaraStage = typeof MARA_STAGES[number];

export interface RestorationState {
  fallenAtTick: number | null;
  maraStage: MaraStage;
  residents: Record<ResidentId, ResidentProgress>;
  /** The reunion quests (elaris-protections-plan.md): one personal step counter each. */
  protections: Record<ProtectionId, ProtectionProgress>;
}

export function createRestorationState(): RestorationState {
  return { fallenAtTick: null, maraStage: 'unmet', residents: createResidentChapters(), protections: createProtectionChapters() };
}

export const MARA_REFUGE = { areaKey: '-3,0', tileX: 79, tileY: 73, label: 'Mara at Cinderpost Forge' } as const;
/** Outside the original forge's door, clear of its room and the public bench. */
export const MARA_OLD_FORGE = { areaKey: '0,0', tileX: 76, tileY: 80, label: "Mara's old forge" } as const;
export const MARA_FITTINGS_ORE = 3;
export const MARA_REBUILD_WOOD = 12;
export const MARA_REBUILD_STONE = 8;

export const MARA_CHAPTER_STEPS = [
  { id: 'mara-find', title: 'A Smith Far from Home', stage: 'unmet', destination: MARA_REFUGE,
    objective: 'Travel west to Cinderpost Forge in region -3, 0. Speak to Mara and offer to help her return.' },
  { id: 'mara-tools', title: 'Tools in the Ashes', stage: 'tools', destination: MARA_OLD_FORGE,
    objective: 'Return to the old forge in the Ruins of Elaris, X 76, Y 80. Use Rebuild Elaris to recover Mara’s tool roll from the doorway rubble and see what’s folded inside.' },
  { id: 'mara-fittings', title: 'The Sound of a Hammer', stage: 'fittings', destination: MARA_REFUGE,
    objective: 'Show Mara the scorched Elarium from her tool roll and bring 3 iron ore to Cinderpost Forge. She supplies the furnace and fuel for the replacement fittings.' },
  { id: 'mara-rebuild', title: 'Raise the Forge', stage: 'rebuild', destination: MARA_OLD_FORGE,
    objective: 'Lay a piece of the new forge at X 76, Y 80. Each stage needs its material and an Elarium. Open Rebuild Elaris.' },
  { id: 'mara-return', title: 'A Fire for Elaris', stage: 'hearth', destination: MARA_OLD_FORGE,
    objective: 'When the forge is fully rebuilt, open Rebuild Elaris at its doorway and install the fittings. Mara reopens her smithing services there.' },
] as const;
