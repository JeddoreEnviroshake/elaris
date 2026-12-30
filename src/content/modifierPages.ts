/**
 * Modifier pages (spell-modifiers-plan.md, Phase 3): found paper that rides
 * the carried-blueprint pipeline and teaches one core modifier when filed at a
 * Workbench. Kept free of imports so glyphs.ts and the blueprint tables can
 * read it without a cycle.
 */
export const CORE_MODIFIER_IDS = [
  'chain', 'fork', 'pierce', 'ricochet', 'stun', 'knockback',
  'burst', 'linger', 'fire', 'frost', 'storm', 'earth', 'water', 'air', 'rapid',
  'cluster', 'echo', 'mine', 'carry',
] as const;
export type CoreModifierId = typeof CORE_MODIFIER_IDS[number];
export type ModifierPageId = `${CoreModifierId}-rune`;

export const MODIFIER_PAGE_IDS: readonly ModifierPageId[] = CORE_MODIFIER_IDS.map(id => `${id}-rune` as ModifierPageId);

export function isModifierPageId(id: string): id is ModifierPageId {
  return id.endsWith('-rune') && (CORE_MODIFIER_IDS as readonly string[]).includes(id.slice(0, -'-rune'.length));
}
export function modifierForPage(id: ModifierPageId): CoreModifierId {
  return id.slice(0, -'-rune'.length) as CoreModifierId;
}
