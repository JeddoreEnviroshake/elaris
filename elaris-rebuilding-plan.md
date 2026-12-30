# Elaris Fall and Rebuilding Plan

Status: Mara and the five original returning residents now have playable
restoration chapters. The authored fall, regional ally chapters, Lyra’s newer
magic-shop branch, and final reunion remain planned.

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

## Permanent resident deaths — November 21, 2026

Start a fight by targeting a resident with the normal combat controls or
landing a projectile in their room. The first damaging hit makes them hostile.
Named NPCs have 200–450 HP and retaliate while the player stays in their room.
Death follows their identity through travel, reloads, the fall and restoration.
Their refuge and restored shop never spawn a replacement. The talk prompt at
the counter still opens conversation.

A killed resident disappears until Elaris falls. Their ghost then offers the
same unfinished chapter in their original Elaris shop, replacing conversations
at their outlying refuge. If the fall is already recorded, the ghost is available
in Elaris immediately. Existing stages, keepsakes, challenges, paid costs and
rewards remain; death does not fail or restart their personal story. Exploration
and worksite objectives remain in their authored locations. Dialogue, journal,
atlas, minimap and compass directions all resolve the same conversation target.

Completing a ghost's chapter restores that district gradually, without reviving
the resident or reopening paid services. The ghost remains in Elaris afterward.
Completed history, earned spells, restored buildings and player property remain.
Living residents' rebuilding chapters still proceed independently, beginning
at their outlying shops as before.

Survivors become wary after one killing, angry after two, and furious after three.
Their dialogue and incidental speech reflect this; at three they refuse trade
and training, while their surviving rebuilding stories remain available.
Assaulted residents defend their own shop and do not pursue the player off-map.

After Elaris falls, the dead appear as intangible, pale ghosts in their original
shops. Elaris residents haunt their home shop, never a second copy at a refuge.
Orin and Selene remain regional characters and haunt their own regional shops.
Ghosts cannot provide paid services or die again. They can start and finish
personal missions, including Lyra's temple story and its free Bolt teaching.
Orin and Selene have no authored personal ally chapters yet; this change does
not add or relocate those future chapters or reopen their regional services.

Save schema 114 records each death's tick, place, weapon, order and whether it
occurred after the fall, plus which ghosts the player has encountered. These
facts provide the foundation for later scares based on in-game actions. Existing
worlds migrate with every resident alive; no personal data outside the game is
involved. Schema 115 / content 87 enable ghost missions without changing any
saved deaths, quest stages, rewards or property. Previously failed personal
chapters become playable through the existing ghosts automatically.

## Proposed player journey

1. Establish a home, bond with a Tuftle, and get to know Elaris's residents.
2. Investigate the missing shipments and spreading blight. Residents warn that
   the town's protection is failing.
3. Experience the fall and learn where survivors have fled. Keep a clear next
   objective and a recoverable route forward.
   **Built 2026-12-14 (first return).** On first entering the ruins after
   the fall, Nell (the relief-wagon driver from Tavi's receipt) waits inside the
   west gate, X 64, Y 84. Her account sends the player past the north gate
   breach, the cold Great Purifier and the empty Ward socket (the same spots
   the reunion quests rebuild) to the survivor board in the square, X 77, Y 86.
   The board lists every resident with an open chapter (ghosts included);
   choosing one pins their quest. Five `ruins-arrival-*` quests, 15 coins at
   the board. Per-player `state.ruinsArrival.step`; the ruins stay derived.
   Content `src/content/ruinsArrival.ts`, sim `src/simulation/ruinsArrival.ts`.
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

## The Hollow and Elarium

Elarium is the source of magic. The old temples learned to draw different
spells from it. Elaris concentrated it in a single keystone underneath the
Ward. When the Ward cracked, its pulses scorched the crops around old ward
stones. The Hollow can sense those pulses from their underground nests. Magic
fills their void for a while, and the hunger always returns.

- **Opening.** Tavi's missing shipment, Orin's blight and Selene's warning lead
  back to Elaris. The Ward flares, the Hollow dig through the old vents and
  force the north gate, then haul the keystone back underground. The journal
  and resident accounts let players reconstruct the attack after the Fall.
- **Investigation.** Tavi's dispatch book points to the drained brood beds in
  Glowstone Cave. A survey in Southwatch Vault traces Stalker routes and the
  shafts to Rimegate Bastion. At Rimegate, clear the Rimehorn and ground the
  stolen keystone. These discoveries also work out of sequence, and each
  resident still has a personal route to reopening their shop.
- **Magic and raids.** Lyra explains the Hollow's hunger as the temple hearts
  increase the player's power. Stronger spellcasters draw more Hollow and
  encounter specialized attackers earlier on raid nights.
- **Hollow combat.** Scavengers are knee-high diggers, Stalkers are long-limbed
  flankers, and Breakers tower over the player. Spitters swell their throats
  before firing a straight Elarium shard that walls can stop. The `?hollowRaid=1`
  practice round brings up all four in one night with Hollow nameplates hidden.
- **Reunion and beyond.** Lyra's existing Ward quest uses the temples' grounding
  pattern to tune a contained replacement focus at Hollowmarch. The rebuilt
  walls, purifier and Ward restore Elaris's sanctuary. Grounding the keystone
  and restoring the town let players follow a reply beyond the charted roads
  through the Cinderpost Waystone. Regional commissions continue from Elaris.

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

- [x] Persist the town's fall and restoration history. Record the fall once;
      reaching another level or reloading must not destroy restored buildings.
- [x] Track each resident's discovery, active quest stage, reconstruction
      progress, and return status independently.
- [x] Add quest prerequisites, authored objectives, dialogue consequences, and
      permanent completion flags. Entering a region alone must not finish a
      resident's personal questline.
- [x] Support staged reconstruction for individual town buildings, including
      ruins, work in progress, and a functioning restored building.
- [x] Make the final return objective restore the building, relocate its NPC,
      reopen services, and grant rewards as one durable completion. Prevent
      duplicate rewards or charges after repeated interactions or reloads.
- [x] Resolve each named resident's location from their story state. After
      displacement they occupy their refuge; after returning they occupy their
      restored Elaris building. Do not show the same person at both counters.
- [x] Decide how regional services continue after their named resident leaves:
      replacement staff or a clearly communicated service relocation. Ensure
      every quest's required tools and services remain obtainable.
- [x] Show resident search regions, discovered refuges, active objectives, and
      restored services in the journal and world map.
- [x] Show town progress through repaired structures, lights, signs, residents,
      and changing dialogue. Keep unrepaired districts visibly ruined.
- [x] Define protection and respawn behavior for ruined, partially rebuilt, and
      restored Elaris. Returning one shop must not silently restore all town
      immunity; provide a usable recovery path at every stage.
- [x] Preserve player construction, stored items, creatures, and housing during
      the fall and reconstruction. Detect footprint conflicts without deleting
      player property or permanently blocking a return quest.
- [x] Migrate existing saves: preserve already-fallen Elaris, provide a quest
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

All six returning residents now use durable chapter progress. The Rebuild Elaris
journal selects each chapter independently. Tavi, Elowen, Garrick, Bram, and
Kael share a data-driven foundation with stage-checked actions, migration,
permanent return/service relocation, quest markers, and staged scaffolding.
Kael requires a new companion battle victory after retrieving the trainee replies.
Message-board objectives remain accessible outside regional sites after their
keepers return, and Orin and Selene stay in their own settlements.

## First playable restoration chapter

- [x] Build the persistent town and Mara state, including save migration.
- [x] Give Mara a refuge conversation and one complete personal questline.
- [x] Restore her forge and move her back when its return objective completes.
- [x] Update her dialogue, service availability, town visuals, and map marker.
- [x] Verify completion and partial progress survive reloads, revisits, defeat,
      and travel without duplicate NPCs, lost property, or repeated costs.
- [x] Verify other districts remain ruined and other residents remain displaced.
- [x] Use this chapter as the foundation for the remaining resident questlines.

The playable sequence is: meet Mara at Cinderpost Forge in region -3, 0;
recover her tool roll at the old forge doorway in Elaris (X 76, Y 80); bring
her the roll and 3 iron ore to forge fittings; repair the old frame and hearth
with 12 wood and 8 stone; then install the fittings to welcome her home.
The Rebuild Elaris journal tab provides directions and explicit repair actions.
Quest keepsakes are stored in chapter progress and survive defeat and full bags.

## Later campaign work

- [ ] Author foreshadowing, evacuation, and the fall sequence around the blight
      and broken ward network.
- [x] Add the five remaining original resident return questlines.
- [ ] Add regional ally objectives and a chapter for Lyra’s newer Elaris branch.
- [x] Build townwide restoration milestones and the final reunion: three reunion
      quests restore the walls, purifier and shield ([elaris-protections-plan.md](elaris-protections-plan.md)).
- [ ] Keep useful regional activities and travel rewards after residents return.
- [x] Validate restoration dependencies so no NPC requires a service that only
      becomes available after their own return.
