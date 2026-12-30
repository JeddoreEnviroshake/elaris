# Elaris protections: the reunion quests

Agreed with the user on 2026-11-29. This extends
[shared-elaris-plan.md](shared-elaris-plan.md) and
[elaris-rebuilding-plan.md](elaris-rebuilding-plan.md).

## What changes

When the last resident comes home (every core Elaris building in the civic
ledger is rebuilt: forge, market, chapel, armoury, magic shop, tavern, arena),
three new quests open. Each one restores **one** of the town's old protections,
for everyone, inside the perimeter:

| Quest | Led by | Rebuilds | Restores |
| --- | --- | --- | --- |
| Hold the Line | Garrick | Elaris Walls (fence breaches and gates) | Raiders can't enter, target or hunt inside; fence collision is back |
| Air Fit to Breathe | Elowen | Great Purifier (courtyard between the forge and the armoury) | Poison fog shelter inside the walls |
| A Sky That Holds | Lyra | Ward of Elaris (centre of the compass in the town square) | Arcane Storm strikes are suppressed inside the walls |

This **reverses** the shared plan's earlier decision "Does a rebuilt wall
restore sanctuary: No". The user chose total protection inside the walls as the
endgame reward for rebuilding the town (2026-11-29). The field, districts and
everything outside the perimeter stay dangerous.

## How each quest works

Same pattern as the resident chapters: **a personal story, then a shared build.**

1. Talk to the leader in Elaris.
2. Two field steps (recover plans or records, survey, bring materials).
3. Report to the leader, who hands over an Elarium.
4. Lay a piece of the project at its worksite (a civic building with an
   authored outline, four stages, the usual daily cap and cure days).
5. When the project is complete, finish the ceremony at the worksite
   (+3 Elarium).

The protection switches on when the **civic project is complete**, not when a
player finishes the story, because the build is shared. The story steps stay
personal, like the resident chapters. A dead leader becomes a ghost who can
still give the quest, as with the residents.

## Rules in code

- `elarisProtectionHolds(state, id)` in `src/simulation/elarisFall.ts`: true in
  Elaris before the fall, or after the fall once that project is rebuilt.
  `isElarisSanctuary` now means all three hold.
- Walls: raids (`raids.ts`), fence collision (`town.ts`).
- Purifier: `isPlayerSheltered` (fog exposure) and the fog's safe-cell display.
- Shield: Arcane Storm strike suppression (`isPlayerStormCovered`).
- The three projects are civic buildings with a `protection` field and a `site`
  outline. They are not core buildings: they don't count toward "Elaris
  rebuilt", and Cinderpost still opens when the seven shops stand.
- Save: `restoration.protections` (one step counter per quest) and three new
  civic ledger keys, added by migration 127 → 128.

## Not in this plan

Raiders besieging or breaking the rebuilt walls; visible dome effects; new
spells; changes to districts or the charter vote.
