import { equipmentDefinition } from '../../content/equipment';
import type { PartPlaceholder } from './shared';
import { box, partGroup } from './shared';

/**
 * Secret Relic: the backtrack secret's reward. A low stone plinth with the
 * relic floating over it in its own colour; once taken, the plinth stays bare.
 * State: `claimed`.
 */
export const secretRelicPlaceholder: PartPlaceholder<'secret-relic'> = {
  create(def) {
    const group = partGroup(def);
    const plinth = box(.9, .7, .9, 0x8b8f93); plinth.position.y = .35; plinth.name = 'plinth'; group.add(plinth);
    const relic = box(.45, .45, .45, equipmentDefinition(def.equipment).color, 1, 0x554422);
    relic.castShadow = false; relic.name = 'relic'; relic.position.y = 1.2; relic.rotation.set(.6, 0, .6); group.add(relic);
    return group;
  },
  update(group, _def, state, tick, reducedMotion) {
    const relic = group.getObjectByName('relic');
    if (!relic) return;
    relic.visible = !state.claimed;
    if (reducedMotion || state.claimed) return;
    relic.rotation.y = tick * .03;
    relic.position.y = 1.2 + Math.sin(tick * .05) * .08;
  },
};
