import type { PartPlaceholder } from './shared';
import { box, partGroup, setColor } from './shared';

/** Seal Stone: a dark slab, red-tinged after a hit that fell short or overshot. Gone when broken. */
export const sealStonePlaceholder: PartPlaceholder<'seal-stone'> = {
  create(def) {
    const group = partGroup(def);
    const slab = box(def.w ?? 1, 2, def.h ?? 1, 0x353a3c); slab.name = 'slab'; slab.position.y = 1; group.add(slab);
    return group;
  },
  update(group, _def, state) {
    group.visible = !state.broken;
    setColor(group.getObjectByName('slab'), state.lastDamage > 0 ? 0x5a2f2a : 0x353a3c);
  },
};
