# Elaris development checkpoint

Updated November 18, 2026. The user requested deploying all pending changes,
including selectable magic, the rune bar, companion combat, and town visuals.

## Agreed direction

Elaris falls and becomes the Ruins of Elaris. Its residents scatter across the
world. The player completes each resident's personal questline to rebuild that
resident's building, reopen their service, and bring them home. Recovery should
be gradual, visible, and saved permanently. Preserve the player's homestead,
creatures, storage, and other property throughout.

The detailed design and remaining checklist are in
[Elaris Fall and Rebuilding Plan](../elaris-rebuilding-plan.md).

## Completed checkpoint

- Current release: Four selectable magic runes sit above the tool hotbar. Keys
  6–9 select Lightning (default), Levitation, Fireball, and Shield; the magic
  button casts the selected spell. Levitation floats one block above ground and
  spends 5 MP/sec until toggled off or MP runs out. Fireball spends all current
  MP for equal impact damage. Shield costs 10 MP and prevents player damage for
  five seconds. Selection, timed effects, and fireball flight are saved.
- Includes pending companion combat: the selected following companion attacks
  the enemy hit by the player, with bond unlocks and second-based cooldowns.
  Creature ability descriptions and the creature panel reflect those attacks.
- Includes taller Elaris service buildings and broken ruin geometry, replacing
  compressed intact building models. Preserve the gradual resident restoration.
- Validation: all 1,449 unit tests and 15 magic/town browser checks pass,
  including desktop/phone rune controls and town visual checks. Production
  build succeeds. Save schema is 103; content version is 75. Existing saves retain their
  state and default to Lightning. See Firebase release history for deployment.

- Previous release: All four player-built door materials are two blocks tall.
  Walls stack above doors, and ceilings attach at their top edge. A doorway
  remains passable beneath raised walls. Placement previews and aiming follow
  door height; demolition and Undo protect supported ceilings and settle walls.
- Blueprint registration away from a Workbench now says: "Blueprints must be
  registered while standing in front of a Workbench" for single and bulk actions.
- Release validation: all 1,427 unit tests pass, desktop and phone door-building
  checks pass, and the production build succeeds. Save schema remains 101 and
  content version remains 74; no migration is needed.
- Previous release: Walls stack vertically with saved block heights. Thatch,
  wood, stone, and metal ceilings attach at wall-block height through continuous
  ceiling chains, with at most 10 tile steps to a supporting wall. Placement,
  preview, material upgrades, undo, demolition, combat salvage, and save loading
  support ceilings. Nearby ceilings cut away in overhead view and remain solid
  overhead in first person. Save schema is 101; content version is 74.
- Pending pursuit changes are included: creatures, roamers, and ruin guards
  maintain a chase while the player remains within their escape distance,
  rather than giving up because they traveled too far from their spawn point.
- Release validation: all 1,424 unit tests pass; desktop and phone building
  checks cover stacked walls and supported ceilings. Production build and live
  deployment verification are recorded with the release.
- Previous release: Magic now increases lightning damage; target damage settings
  for lightning, tools, bow shots, and bare hands multiply damage after stat
  bonuses. Decimal multipliers are saved in fixed-point form. Save schema 99
  preserves existing base damage values and adds neutral multipliers to old saves.
- Includes the pending graphics settings and rendering improvements, area-edge
  continuation, hotbar and building-control updates, refreshed app icons, and
  Elaris magic-shop content. Content version is 73.
- Latest validation: all 1,406 unit tests pass, production build succeeds, and
  all four desktop/phone lightning browser checks pass, including fractional
  admin multipliers applied to object damage.

- Mara's first chapter, A Fire for Elaris, is playable after the fall at level 8.
- Find Mara at Cinderpost Forge in region -3, 0, recover her tool roll from
  the old Elaris forge doorway at X 76, Y 80, bring her 3 iron ore for fittings,
  repair the forge with 12 wood and 8 stone, and install the fittings.
- Mara returns to her restored forge. Smithing and the public workbench reopen;
  Cinderpost becomes unattended. The other Elaris districts remain ruined, and
  townwide immunity does not return.
- The Rebuild Elaris journal, quest stages, dialogue, worksite prompts, compass,
  minimap, world map, and staged world visuals follow the chapter's progress.
- Save schema 94 and content version 72 persist the fall and Mara's stage.
  Old saves migrate without replaying destruction. Quest keepsakes survive
  defeat and full bags. Repeated actions do not charge materials twice.
- The release also includes the crafted woodland journal/interface polish
  already present in the workspace.
- Validation: all 1,312 unit tests pass; the production build succeeds; desktop
  and phone chapter walkthroughs, reloads, reopened services, and first-person
  worksite controls were checked. Save and property-conflict tests pass.

## Continue later

Mara is the foundation for the remaining resident chapters. The next resident
has not been chosen with the user; do not treat the examples below as an agreed
implementation order.

- Tavi: recover shipments and restore the market and trade route.
- Elowen: help survivors and rebuild the chapel.
- Garrick: recover equipment and rebuild the armoury.
- Bram: reconnect displaced residents and reopen the tavern.
- Kael: reunite trainees and restore the arena.
- Orin and Selene remain regional allies in Verdant Reach and Sylvaren; their
  support questlines should preserve those settlements' roles.
- Later campaign work includes foreshadowing, the authored fall/evacuation,
  townwide restoration milestones, the final reunion, and continued reasons to
  visit the regions after residents return.

Generalize Mara's restoration foundation as more residents are added. Keep
quest prerequisites and service dependencies solvable, relocate each named NPC
consistently, and restore individual buildings independently of player level.
Shared-world ownership of restoration remains a future multiplayer decision.

## Release setup

The repository is `JeddoreEnviroshake/elaris`. Firebase Hosting project
`elaris-abb6d` serves `dist` at `https://elaris-abb6d.web.app`.
Use Git history and Firebase release history for the exact release record.

On this Windows environment, Vite's native config loader avoids a parent-folder
access failure. The verified build invocation is
`npm.cmd run build -- C:/Users/jeddo/OneDrive/Desktop/Programs/2d-mmorpg --configLoader native`.
Unit tests use `npm.cmd test -- --configLoader native`. The new browser tests
allow extra loading time for repeated 3D world reloads.
