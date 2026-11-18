import type { PartPlaceholder } from './shared';
import { box, GREY, partGroup, setColor } from './shared';

const LEVEL_COLORS = { high: 0x2f6fd8, mid: 0x4f9fd8, low: 0x9fd0e8 } as const;
/** Water Level Valve: a wheel whose colour shows the room's level (high / mid / low). */
export const waterValvePlaceholder: PartPlaceholder<'water-valve'> = {
  create(def) {
    const group = partGroup(def);
    const pipe = box(.16, 1.2, .16, GREY.dark); pipe.position.y = .6; group.add(pipe);
    const wheel = box(.6, .6, .12, LEVEL_COLORS[def.initial]); wheel.name = 'wheel'; wheel.position.y = 1.25; group.add(wheel);
    return group;
  },
  update(group, _def, state) { setColor(group.getObjectByName('wheel'), LEVEL_COLORS[state.level]); },
};
