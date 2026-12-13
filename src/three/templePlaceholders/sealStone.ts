import type { PartPlaceholder } from './shared';
import { box, partGroup, setColor } from './shared';

const SEAL_IRON = 0x8c7c6c;

/** Seal Stone: a cast iron slab, copper-red after a hit that fell short or overshot. Gone when broken. */
export const sealStonePlaceholder: PartPlaceholder<'seal-stone'> = {
  create(def) {
    const group = partGroup(def);
    const slab = box(def.w ?? 1, 2, def.h ?? 1, SEAL_IRON); slab.name = 'slab'; slab.position.y = 1; group.add(slab);
    return group;
  },
  update(group, _def, state) {
    group.visible = !state.broken;
    setColor(group.getObjectByName('slab'), state.lastDamage > 0 ? 0xb25d42 : SEAL_IRON);
  },
};
