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
    objective: 'Talk to Mara at Cinderpost Forge (region -3, 0), X 79, Y 73, about getting her forge back.' },
  { id: 'mara-tools', title: 'Tools in the Ashes', stage: 'tools', destination: MARA_OLD_FORGE,
    objective: 'Dig Mara’s tool roll out of her old forge doorway in the Ruins of Elaris, X 76, Y 80, through Rebuild Elaris.' },
  { id: 'mara-fittings', title: 'The Sound of a Hammer', stage: 'fittings', destination: MARA_REFUGE,
    objective: 'Bring the tool roll and 3 iron ore to Mara at Cinderpost Forge, X 79, Y 73. She’ll forge the new fittings.' },
  { id: 'mara-rebuild', title: 'Raise the Forge', stage: 'rebuild', destination: MARA_OLD_FORGE,
    objective: 'Build the new forge at X 76, Y 80 through Rebuild Elaris. Each stage takes its materials and one Elarium.' },
  { id: 'mara-return', title: 'A Fire for Elaris', stage: 'hearth', destination: MARA_OLD_FORGE,
    objective: 'Once the forge is finished, install the fittings at its doorway through Rebuild Elaris. Mara moves home and reopens.' },
] as const;
