# Elaris Fall and Rebuilding Plan

Status: Mara's first restoration chapter is implemented. Other resident
questlines and the authored fall sequence remain planned.

Elaris becomes the Ruins of Elaris, scattering its residents across the world.
The player rebuilds the town over time by finding those residents and completing
their personal questlines. Completing a resident's return quest restores their
part of Elaris and lets them move home. Each return brings back a familiar face,
a useful service, and a visible piece of the town.

## Agreed direction

- Keep the fall of Elaris as a major story turning point.
- Spread displaced NPCs across the world so exploration reconnects the player
  with people they knew before the destruction.
- Give each returning resident a questline with a reason they cannot yet return.
- Rebuild Elaris gradually through those questlines, with individual buildings
  and services returning as their residents come home.
- Make restoration lasting progress, saved independently from player level.

## Proposed player journey

1. Establish a home, bond with a Tuftle, and get to know Elaris's residents.
2. Investigate the missing shipments and spreading blight. Residents warn that
   the town's protection is failing.
3. Experience the fall and learn where survivors have fled. Keep a clear next
   objective and a recoverable route forward.
4. Find a displaced resident, learn what they lost, and help resolve their
   personal problem through exploration, creature cooperation, and preparation.
5. Finish their questline with a return-home objective that includes the needed
   reconstruction work. Restore their building and bring them home together.
6. Repeat with other residents, choosing the next questline where dependencies
   allow. Show partially restored Elaris throughout the process.
7. Complete a final town restoration milestone and reunion. Exact protection
   rewards and the final displayed town name remain design choices.

Restoration should be earned through varied quests. Material deliveries can
support rebuilding, but each questline also needs a personal or adventurous
objective. Avoid making every resident require the same delivery checklist.

## Proposed resident questlines

The six residents with existing Elaris service buildings form the first return
roster. Existing field locations are candidates for their refuge locations.
These are quest concepts, not final scripts or costs.

| Resident | Existing field location | Questline concept | Return reward |
| --- | --- | --- | --- |
| Mara | Cinderpost Forge | Recover her lost tools, salvage the forge, and produce replacement fittings. | Rebuilt forge and smithing services in Elaris. |
| Tavi | Kestrel Crossing Market | Trace scattered shipments and reestablish a supply route to the ruins. | Reopened market and renewed trade. |
| Elowen | Stillwater Chapel | Find separated survivors and recover what is needed to restore the chapel. | Rebuilt chapel and caretaker services. |
| Garrick | Ironwatch Armoury | Recover equipment and prepare a defensible place for residents to return. | Repaired armoury and training services. |
| Bram | Fallowmere Tavern | Reconnect a scattered group of regulars and recover a keepsake from the old tavern. | Reopened tavern and a community gathering place. |
| Kael | Hollowmarch Arena | Reunite trainees and complete a challenge that prepares them to defend the town. | Restored arena and training services. |

Orin already lives in Verdant Reach, and Selene already lives in Sylvaren.
They can support food, creature care, and ward restoration through allied
questlines. Making them former Elaris residents or adding Elaris branches needs
an explicit content decision; preserve their regional roles in the meantime.

## Mechanics to build

- [ ] Persist the town's fall and restoration history. Record the fall once;
      reaching another level or reloading must not destroy restored buildings.
- [ ] Track each resident's discovery, active quest stage, reconstruction
      progress, and return status independently.
- [ ] Add quest prerequisites, authored objectives, dialogue consequences, and
      permanent completion flags. Entering a region alone must not finish a
      resident's personal questline.
- [ ] Support staged reconstruction for individual town buildings, including
      ruins, work in progress, and a functioning restored building.
- [ ] Make the final return objective restore the building, relocate its NPC,
      reopen services, and grant rewards as one durable completion. Prevent
      duplicate rewards or charges after repeated interactions or reloads.
- [ ] Resolve each named resident's location from their story state. After
      displacement they occupy their refuge; after returning they occupy their
      restored Elaris building. Do not show the same person at both counters.
- [ ] Decide how regional services continue after their named resident leaves:
      replacement staff or a clearly communicated service relocation. Ensure
      every quest's required tools and services remain obtainable.
- [ ] Show resident search regions, discovered refuges, active objectives, and
      restored services in the journal and world map.
- [ ] Show town progress through repaired structures, lights, signs, residents,
      and changing dialogue. Keep unrepaired districts visibly ruined.
- [ ] Define protection and respawn behavior for ruined, partially rebuilt, and
      restored Elaris. Returning one shop must not silently restore all town
      immunity; provide a usable recovery path at every stage.
- [ ] Preserve player construction, stored items, creatures, and housing during
      the fall and reconstruction. Detect footprint conflicts without deleting
      player property or permanently blocking a return quest.
- [ ] Migrate existing saves: preserve already-fallen Elaris, provide a quest
      entry point, and never replay destruction over an existing homestead.
- [ ] Before online play, define who owns town restoration and NPC locations
      in a shared world. Current player-level-based ruins do not settle this.

## Current implementation constraints

Elaris still falls above level 7. Its fall is now recorded in the save, and
Mara's forge can reopen independently of player level. The restored forge
provides indoor shelter and services; the town's breached perimeter, other
ruins, and loss of municipal protection remain unchanged.

`src/content/townBuildings.ts` currently gates whole Elaris service sites through
`requiresElarisStanding` and retains matching field sites for the six residents.
Mara's availability, collision, interiors, rendering, NPC placement, and map
labels now resolve her restoration state. Cinderpost Forge becomes unattended
after her return, and both her Elaris forge and the public workbench reopen.

Mara's dialogue and quest objectives now use durable chapter stages. The
remaining residents still need their own stages, objectives, and return logic.

## First playable restoration chapter

- [x] Build the persistent town and Mara state, including save migration.
- [x] Give Mara a refuge conversation and one complete personal questline.
- [x] Restore her forge and move her back when its return objective completes.
- [x] Update her dialogue, service availability, town visuals, and map marker.
- [x] Verify completion and partial progress survive reloads, revisits, defeat,
      and travel without duplicate NPCs, lost property, or repeated costs.
- [x] Verify other districts remain ruined and other residents remain displaced.
- [ ] Use this chapter as the foundation for the remaining resident questlines.

The playable sequence is: meet Mara at Cinderpost Forge in region -3, 0;
recover her tool roll at the old forge doorway in Elaris (X 76, Y 80); bring
her the roll and 3 iron ore to forge fittings; repair the old frame and hearth
with 12 wood and 8 stone; then install the fittings to welcome her home.
The Rebuild Elaris journal tab provides directions and explicit repair actions.
Quest keepsakes are stored in chapter progress and survive defeat and full bags.

## Later campaign work

- [ ] Author foreshadowing, evacuation, and the fall sequence around the blight
      and broken ward network.
- [ ] Add the remaining resident questlines and regional ally objectives.
- [ ] Build townwide restoration milestones and the final reunion.
- [ ] Keep useful regional activities and travel rewards after residents return.
- [ ] Validate restoration dependencies so no NPC requires a service that only
      becomes available after their own return.
