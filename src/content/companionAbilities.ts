import type { CompanionAbilityId, OwnedCreatureState, SpeciesId } from '../simulation/state';

/** Attacks accompany a successful player hit; they never select targets or run on a tick. */
export interface CompanionAbilityDefinition {
  id: CompanionAbilityId;
  displayName: string;
  description: string;
  cooldownSeconds: number;
  unlockBondLevel: number;
  damageMultiplierBps: number;
}

export const BOND_LEVEL_XP: readonly number[] = [0, 3, 8, 15, 24, 36];

export function creatureBondLevel(creature: Pick<OwnedCreatureState, 'bondXp'>): number {
  let level = 1;
  for (let index = 1; index < BOND_LEVEL_XP.length; index += 1) {
    if (creature.bondXp < BOND_LEVEL_XP[index]!) break;
    level = index + 1;
  }
  return level;
}

export const COMPANION_ABILITIES: Readonly<Record<SpeciesId, readonly CompanionAbilityDefinition[]>> = {
  tuftle: [
    { id: 'tuftle-guard', displayName: 'Shell Bash', description: 'Attack the creature or Raider you hit for 100% creature attack power.', cooldownSeconds: 1, unlockBondLevel: 1, damageMultiplierBps: 10000 },
    { id: 'tuftle-heal', displayName: 'Bramble Strike', description: 'Attack the creature or Raider you hit for 125% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 2, damageMultiplierBps: 12500 },
    { id: 'tuftle-recover', displayName: 'Spinning Strike', description: 'Attack the creature or Raider you hit for 150% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 4, damageMultiplierBps: 15000 },
    { id: 'tuftle-push', displayName: 'Bumper Push', description: 'Attack the creature or Raider you hit for 200% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 6, damageMultiplierBps: 20000 },
  ],
  craghopper: [
    { id: 'craghopper-guard', displayName: 'Stone Strike', description: 'Attack the creature or Raider you hit for 100% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 1, damageMultiplierBps: 10000 },
    { id: 'craghopper-fracture', displayName: 'Fracture', description: 'Attack the creature or Raider you hit for 125% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 2, damageMultiplierBps: 12500 },
    { id: 'craghopper-tremor', displayName: 'Tremor', description: 'Attack the creature or Raider you hit for 150% creature attack power.', cooldownSeconds: 4, unlockBondLevel: 4, damageMultiplierBps: 15000 },
    { id: 'craghopper-slam', displayName: 'Bounding Slam', description: 'Attack the creature or Raider you hit for 200% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 6, damageMultiplierBps: 20000 },
  ],
  'glade-stag': [
    { id: 'glade-stag-forward', displayName: 'Antler Sweep', description: 'Attack the creature or Raider you hit for 100% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 1, damageMultiplierBps: 10000 },
    { id: 'glade-stag-withdraw', displayName: 'Hind Kick', description: 'Attack the creature or Raider you hit for 125% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 2, damageMultiplierBps: 12500 },
    { id: 'glade-stag-veil', displayName: 'Canopy Strike', description: 'Attack the creature or Raider you hit for 150% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 4, damageMultiplierBps: 15000 },
    { id: 'glade-stag-charge', displayName: 'Antler Charge', description: 'Attack the creature or Raider you hit for 200% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 6, damageMultiplierBps: 20000 },
  ],
  snarlfox: [
    { id: 'snarlfox-flank', displayName: 'Flank', description: 'Attack the creature or Raider you hit for 100% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 1, damageMultiplierBps: 10000 },
    { id: 'snarlfox-harass', displayName: 'Harass', description: 'Attack the creature or Raider you hit for 125% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 2, damageMultiplierBps: 12500 },
    { id: 'snarlfox-pursue', displayName: 'Pursue', description: 'Attack the creature or Raider you hit for 150% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 4, damageMultiplierBps: 15000 },
    { id: 'snarlfox-feint', displayName: 'Feint', description: 'Attack the creature or Raider you hit for 200% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 6, damageMultiplierBps: 20000 },
  ],
  masonmole: [
    { id: 'masonmole-brace', displayName: 'Claw Strike', description: 'Attack the creature or Raider you hit for 100% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 1, damageMultiplierBps: 10000 },
    { id: 'masonmole-shore-up', displayName: 'Earth Strike', description: 'Attack the creature or Raider you hit for 125% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 2, damageMultiplierBps: 12500 },
    { id: 'masonmole-burrow', displayName: 'Burrow Strike', description: 'Attack the creature or Raider you hit for 150% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 4, damageMultiplierBps: 15000 },
    { id: 'masonmole-collapse', displayName: 'Collapse', description: 'Attack the creature or Raider you hit for 200% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 6, damageMultiplierBps: 20000 },
  ],
  'bulwark-boar': [
    { id: 'bulwark-boar-bulwark', displayName: 'Tusk Strike', description: 'Attack the creature or Raider you hit for 100% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 1, damageMultiplierBps: 10000 },
    { id: 'bulwark-boar-gore', displayName: 'Gore', description: 'Attack the creature or Raider you hit for 125% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 2, damageMultiplierBps: 12500 },
    { id: 'bulwark-boar-stand', displayName: 'Trample', description: 'Attack the creature or Raider you hit for 150% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 4, damageMultiplierBps: 15000 },
    { id: 'bulwark-boar-charge', displayName: 'Charge', description: 'Attack the creature or Raider you hit for 200% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 6, damageMultiplierBps: 20000 },
  ],
  quillfinch: [
    { id: 'quillfinch-volley', displayName: 'Volley', description: 'Attack the creature or Raider you hit for 100% creature attack power.', cooldownSeconds: 1, unlockBondLevel: 1, damageMultiplierBps: 10000 },
    { id: 'quillfinch-pin', displayName: 'Pin', description: 'Attack the creature or Raider you hit for 125% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 2, damageMultiplierBps: 12500 },
    { id: 'quillfinch-dart', displayName: 'Dart', description: 'Attack the creature or Raider you hit for 150% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 4, damageMultiplierBps: 15000 },
    { id: 'quillfinch-barb', displayName: 'Barb', description: 'Attack the creature or Raider you hit for 200% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 6, damageMultiplierBps: 20000 },
  ],
  mistmoth: [
    { id: 'mistmoth-veil', displayName: 'Wing Strike', description: 'Attack the creature or Raider you hit for 100% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 1, damageMultiplierBps: 10000 },
    { id: 'mistmoth-filter', displayName: 'Scale Burst', description: 'Attack the creature or Raider you hit for 125% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 2, damageMultiplierBps: 12500 },
    { id: 'mistmoth-dust', displayName: 'Dust Blast', description: 'Attack the creature or Raider you hit for 150% creature attack power.', cooldownSeconds: 4, unlockBondLevel: 4, damageMultiplierBps: 15000 },
    { id: 'mistmoth-lull', displayName: 'Dusk Strike', description: 'Attack the creature or Raider you hit for 200% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 6, damageMultiplierBps: 20000 },
  ],
  slingtail: [
    { id: 'slingtail-lob', displayName: 'Lob', description: 'Attack the creature or Raider you hit for 100% creature attack power.', cooldownSeconds: 2, unlockBondLevel: 1, damageMultiplierBps: 10000 },
    { id: 'slingtail-sling', displayName: 'Sling', description: 'Attack the creature or Raider you hit for 125% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 2, damageMultiplierBps: 12500 },
    { id: 'slingtail-stagger', displayName: 'Stagger', description: 'Attack the creature or Raider you hit for 150% creature attack power.', cooldownSeconds: 3, unlockBondLevel: 4, damageMultiplierBps: 15000 },
    { id: 'slingtail-barrage', displayName: 'Barrage', description: 'Attack the creature or Raider you hit for 200% creature attack power.', cooldownSeconds: 4, unlockBondLevel: 6, damageMultiplierBps: 20000 },
  ],
};

export const COMPANION_ABILITY_IDS: ReadonlySet<string> = new Set(
  Object.values(COMPANION_ABILITIES).flat().map((ability) => ability.id),
);

export function companionAbilities(speciesId: SpeciesId): readonly CompanionAbilityDefinition[] {
  return COMPANION_ABILITIES[speciesId];
}

export function companionAbility(speciesId: SpeciesId, id: CompanionAbilityId): CompanionAbilityDefinition | null {
  return COMPANION_ABILITIES[speciesId].find((ability) => ability.id === id) ?? null;
}

export function signatureCompanionAbility(speciesId: SpeciesId): CompanionAbilityId {
  return COMPANION_ABILITIES[speciesId][0]!.id;
}

export function isCompanionAbilityId(value: unknown): value is CompanionAbilityId {
  return typeof value === 'string' && COMPANION_ABILITY_IDS.has(value);
}
