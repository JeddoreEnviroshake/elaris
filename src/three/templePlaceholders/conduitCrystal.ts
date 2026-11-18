import type { PartPlaceholder } from './shared';
import { box, partGroup, setColor } from './shared';

/** Conduit Crystal: a tall thin crystal, pale blue while charged. */
export const conduitCrystalPlaceholder: PartPlaceholder<'conduit-crystal'> = {
  create(def) {
    const group = partGroup(def);
    const crystal = box(.35, 1.6, .35, 0x5b6b8a); crystal.name = 'crystal'; crystal.position.y = .8; crystal.rotation.y = Math.PI / 4; group.add(crystal);
    return group;
  },
  update(group, _def, state, tick) {
    const charged = state.chargedUntilTick !== null && state.chargedUntilTick > tick;
    setColor(group.getObjectByName('crystal'), charged ? 0xbfe6ff : 0x5b6b8a, charged ? 0x4aa0ff : 0);
  },
};
