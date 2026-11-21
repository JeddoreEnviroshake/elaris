# Elaris development checkpoint

## Sprint on the stick — November 21, 2026 (local)

Deployed with part B below (commit `6524cd0`, live entry `index-DLSfj9GJ.js`).
No Sprint button: the stick sprints from 80% deflection
(`STICK_SPRINT_MAGNITUDE`), Shift toggles sprint on keyboard (Shift no longer
slow-walks; `slow` is now unbound). Emptying the bar sets
`GridMovementState.winded` until stamina reaches `sprintResumeStamina` (25% of
max, at least one second's cost); the SP bar darkens while winded. Phone feel
check pending.

## Seamless borders part B, renderer half — November 21, 2026 (local)

Deployed to hosting from commit `6524cd0` (live entry `index-DLSfj9GJ.js`)
together with Codex's sim side (B1 chasers cross keeping ids, B2 areas keep
resting roamers/guards, `AreaActivationPreview.raiders`). Renderer (`Elaris3DRenderer.ts`): a
walking swap no longer clears raider rigs. `handOverRaiders` shifts carried
chasers' rigs and smoothed positions by one area width with the frame, moves
the area-just-left's resting roamers into that slot's own `raiderRoot`, and
promotes the new area's neighbour rigs to live ones, all by id (no pop, no
duplicates). Each `WorldSlot` draws its preview's saved roamers/guards idle
(`syncSlotRaiders`). Off-map chasers draw where the sim puts them. A rebuild
(teleport, reload, spare not ready) still starts raider rigs fresh.
Check: `tests/perf/raider-crossing.perf.ts` (GPU, perf config, `CROSSING=`)
passes east, west, south and north: rig identity and on-screen position
across the swap, 4 quick back-and-forth crossings, a night-raid wave raider
carried, reload mid-chase draws the chaser at x = −15 px. Typecheck, build
and 1,603 unit tests pass. Open (sim lane): a carried roamer that gives up
is deleted on stepping outside the area and is not returned to its home
snapshot, so it vanishes at the border and its area tops up a fresh one.

## Seamless borders part A — November 21, 2026 (local)

Deployed to hosting from commit `9cb35f3` (live entry `index-BHbrPpQe.js`).
The real neighbouring area is now drawn across a border instead of
stand-ins, so trees, caches and field sites carry across and stay after
crossing. Ground colours blend over 8 tiles each side of a border, ground
noise is world-wide, and sky/fog/light ease within 16 tiles of a border.
Build-ahead starts 40 tiles out. Desktop: worst crossing frame 17 ms, swap
0.8 ms; corners draw ~50% more triangles. Still open: creatures across the
border stand still, the corner diagonal is a stand-in, contact shadows are
current-area only, and part B (raiders carrying across, codex's sim lane)
is not started. Phone check pending. Validation: build and 1,583 unit tests
pass; remaining e2e failures also fail at the previous commit.

## Open world Phase 2 step 3 (first increment) — November 21, 2026 (local)

Deployed to hosting from commit `9f1386d` (live entry `index-Cke5Y9-Y.js`).
Entity visuals (trees, rocks, creatures, pickups) now stream by distance:
built within 56 tiles of the player, released past 72; placed buildings stay
built. Walk-in room interiors build when the player comes within 40 tiles.
Teleport loads are ~30% faster and walking swaps cost ~0.4 ms on desktop.
Ground/terrain chunking was deferred by measurement; follow-ups (shared
creature rig geometry, shared room geometry) are listed in
`open-world-plan.md`. Still to do: phone timings and memory near a border.
Validation: production build and all 1,583 unit tests pass; one e2e test
updated for streaming, remaining e2e failures also fail at the previous
commit.

## Open world Phase 2 step 2 — November 21, 2026 (local)

Deployed to hosting from commit `26b9316` (live entry `index-CqaXOtlN.js`).
Walking across a border no longer shows the travel cover or rebuilds the 3D
world: per-area renderer state lives in a `WorldSlot`, the neighbour is built
ahead in 4 ms slices (`buildWorldSteps`) within 24 tiles of a border, and the
crossing swaps it in (~2 ms on desktop). Teleports keep the full load. Details
and numbers are in `open-world-plan.md`. Next: Phase 2 step 3 (chunk
streaming). Still to do: phone timings and memory near a border.
Validation: production build and all 1,583 unit tests pass; area, town and
travel e2e failures all also fail at the previous commit.

## Open world Phase 2 step 1 — November 21, 2026 (local)

Deployed to hosting from commit `19d7160` (live entry `index-DYX5Vc3T.js`).
Area crossings no longer recompile every shader: scenery lights are
`worldLight()` descriptors copied onto a fixed pool of 4 real lights
(`src/three/pointLightPool.ts`), and the renderer precompiles a new area
against the composer's target (`SceneFinish.compileAsync`) behind the travel
cover, which now waits for the first presented frame. First-visit covers fell
from 3.0–3.6 s to about 1 s on desktop. Next: step 2 (build the destination
ahead and swap) in `open-world-plan.md`. Still to do: phone readings, including
the GPU cost of the 4 always-on pool lights. Validation: production build and
all 1,582 unit tests pass; e2e three-mode/town specs 9/10, the failure
("mirrors the authoritative build-placement ghost") predates this work.

## Smaller download and open world Phase 1 — November 20, 2026 (local)

Deployed to hosting from commit `5eca97c` (live entry `index-ate6iDjX.js`),
for the user's phone test. Three size changes: Quaternius GLB textures are
stored once in `public/assets/3d/shared-textures` and encoded as WebP
(`scripts/share-glb-textures.mjs`, `scripts/webp-shared-textures.py`), and the
meadow ground is painted in code (`src/three/meadowTexture.ts`) instead of a
2.5 MB PNG. The offline precache went from about 29 MB to 10.4 MB. Shared
textures now decode once (117 → 45). Open world Phase 1 draws neighbouring
areas' trees, rocks, plants and settlement exteriors across borders; details,
desktop A/B numbers and remaining gaps are in `open-world-plan.md`. Still to
do: the phone measurement listed there under Phase 0. Validation: production
build and all 1,582 unit tests pass; Playwright e2e not re-run.

## Earth Temple elevation — November 18, 2026 (local)

Earth now uses the main game's courtyard-derived movement and smooth stairs.
The Broken Gallery on the west route has two stone staircases, a raised deck
at 2.2 blocks, and a one-tile, amber-edged jump gap. A missed jump returns to
the last safe footing without health/item/puzzle losses; old saves in the new
gap return to their shrine, and old positions inside new stairs or beneath the
enclosed gallery resume on top. The hub has an optional overlook and a genuine passage beneath it;
overhead view fades that deck while the player is underneath. Both routes use
one authored solid list for collision and rendering. The four-tile Far Sight
chasm still requires its sigil bridge. No Levitation is required or granted.

Save schema 110 / content 82 add the metadata migration and optional projectile
launch height. Shots now originate at the player's elevation; entry, exit and
respawn clear stale vertical motion. Ground plates require grounded feet.
Existing puzzle parts, solved chambers, rewards and supplies are preserved.
Validation: production build and all 1,581 unit tests pass; desktop and Pixel 7
browser checks cover climbing, missed-jump recovery, jumping both directions,
elevated reloads, head clearance and the hub underpass. Committed as 86681f9 and
deployed to hosting November 18, 2026 (live entry index-FlvaXy41.js).
The pending terrain-relief rendering work (terrainRelief.ts) shipped in the same
commit.

## Latest hosting release — November 18, 2026

**Courtyard-style vertical movement in the main game (save schema 108 /
content 80):** real height in the simulation (`src/simulation/verticalMovement.ts`,
`advanceVertical` in `commands.ts`). `player.elevation` / `verticalVelocity` /
`hoverElevation` are optional integer milliblocks (1000 = one block = one
tile); absent means on the ground, so grounded saves are unchanged. Same rules
as the courtyard at 60 Hz: jump velocity 92/tick, gravity 5/tick² (peak ≈ 0.85,
~0.6 s), 6-tick coyote, 8-tick buffer, 0.32 step-up, 1.7 body, head bumps.
Decisions the user made: jumps clear fences/gates (0.75 tall) and 1–2 tile
water; walls (1.1 per block) are never jumpable; wall tops, door lintels,
ceilings and stairs are standable; a jump landing in water returns to the last
safe footing (temple water stays solid). Levitation now hovers 1.8 above its
cast height (over 1-block walls, onto roofs). New **Wood Stairs** (1×4, 8
risers to 2.2, known from level 1 and migrated into every save, quest
"Taking the High Road"); they climb away from the builder (`stairFacing` saved
on placement, ghost shows steps). Hostiles cannot hit feet ≥ 2.0 blocks
(`playerIsHuntable`); wave raiders then attack the structure the player stands
on. Rocks/logs were never obstacles, so there is nothing to hop there. Space
jumps (E is the context action; Space still confirms a placement ghost); the
touch Jump button sits above the spell button. Verified: 1,563 unit tests,
typecheck, and a dev-browser climb (stairs → wall top → roof, jump from the
roof, fall off the edge). Not verified: Playwright e2e, Levitation in browser.
**Roof stairs (schema 109 / content 81):** stairs can stand on a roof when all
four tiles have a ceiling at one shared height (`stairPlacementLevel`; saved as
`stairLevel` in wall blocks, absent = ground). Part-roof or mixed heights are
refused ("Stairs need open ground or one flat roof under every step"). Roof
stairs skip ground/terrain/resource/"standing there" checks, conflict only with
other stairs at the same level, never block the room below, and render and
ghost at roof height. Ground stairs under a ceiling act as a stairwell (you
step up through onto the roof). Roof stairs come down with their roof
(`strandedStairs` / `bringDownStrandedStairs`): demolishing a ceiling under them
refunds the stairs at the usual half rate, Undo in full, and combat (a wall
falls, its ceilings fall) leaves their materials as ground salvage.
Raiders and roofs: ceilings, doors and stairs have no HP, so a player on a roof
makes wave raiders attack the nearest wall within 10 tiles (`raidSupportTarget`)
— when it falls, its ceilings and any stairs on them come down. A player on
stairs is always reachable (hostiles follow you up stairs). The raider
wall-targeting path has no direct unit test yet.

The production build containing **The Broken Courtyard** movement prototype is
deployed to Firebase Hosting project `elaris-abb6d`:
<https://elaris-abb6d.web.app/?movementLab=1>. The world menu also has
"Try the movement courtyard". This separate, unsaved sandbox has stairs, a
raised broken walkway, jumping, an underpass, a Levitation ledge, safe falls,
overhead/first-person views, and touch controls. Jumping/elevation have not been
added to normal worlds or temples, and the sandbox grants no permanent spells.

**Current live build (later on November 18):** entry `/assets/index-DORS9R2i.js`,
rebuilt and deployed from commit `9007f93` (replacing the identical-source
16:42 working-tree build `index-6Krx54BN.js`). Besides the courtyard it includes
**Night Raid ground emergence** (save schema 107 / content 79: staggered
ground warnings, rise animation, stalker flanking, raid detour pathing), Bolt
taught by Lyra (schema 106), and the Earth temple / resident chapter work. The
earlier courtyard-only publish used `index-D_v_WL8c.js`. This whole working tree
was committed afterwards on branch `elemental-temples-earth`, so the commit
matches what is live. Verification at commit time: typecheck clean, 1,556 unit
tests passed (Playwright not re-run). Known minor issue: raiders detouring around
obstacles can pause up to ~0.5 s at each detour waypoint.

The first courtyard publish was verified on a fresh Pixel 7 browser (touch jump,
Levitation, first-person view, no page errors). The development sections below
are older checkpoints; their "not deployed" labels predate these releases.

Updated November 18, 2026. The five other original resident rebuilding chapters
and Claude Code's share of the elemental temples (build order steps 1–4) are
committed and deployed as part of the build above.
Previous deployed release details remain below.

## Agreed direction

Elaris falls and becomes the Ruins of Elaris. Its residents scatter across the
world. The player completes each resident's personal questline to rebuild that
resident's building, reopen their service, and bring them home. Recovery should
be gradual, visible, and saved permanently. Preserve the player's homestead,
creatures, storage, and other property throughout.

The detailed design and remaining checklist are in
[Elaris Fall and Rebuilding Plan](../elaris-rebuilding-plan.md).

## Current development: elemental temples (steps 1–4 of 9)

Design and checklist: [Elemental Temples Plan](../elemental-temples-plan.md). Its
"Build checklist", "How it is built" and "State contract" sections describe the
code. Split of work: Claude Code builds rules, saves and tests in `src/simulation`,
`src/content`, `src/persistence`, `src/config` and `tests`; ChatGPT builds the art
in `src/three`, scene presentation, `public` and UI icons at the same time.

- **Spell locking (save schema 106 / content 78):** new players start without
  spells and learn Bolt on their first conversation with Lyra (including beside
  Selene after the fall), without a level requirement. Existing saves preserve
  prior Lyra meetings and temple rewards.
  The earlier temple migration resets temple spells, with levitation, shield and any
  fireball in flight cleared, and shows "The elemental magic has faded. Lyra
  believes the old temples can restore it." once. Locked runes stay on the rune
  bar dimmed with where they are earned; keys 6–9 count unlocked runes only.
- **Temples:** Earth (3, 3), Fire (-3, -3), Water (-3, 3), Air (3, -3), doors at
  the art anchors. Each interior is an off-map instance area (Earth `64,64`)
  entered through the door; inside is a Sanctuary from fog, raids and storms.
  Death inside loses nothing and wakes you at the last Attunement Shrine.
- **Gates:** Fire seal needs one Fireball of 30+; Water's door is on an island 8
  tiles of deep water past a causeway (Levitation); Air's approach is under
  constant storm rings (Shield). Fire/Water/Air interiors are still sealed.
- **Earth grey version** is playable start to finish: three wings (bow sigils,
  fog maze with vents and a push block, roots/cracked walls/brambles), the
  Central Shaft, the Stone Warden, Fireball (+10 max MP) at the Molten Heart, and
  the way out by burning the thick bramble. Grey placeholder renderers live in
  `src/three/templePlaceholders/`, one file per part type, for ChatGPT to replace.
- **Lyra's chapter** opens at level 4: talk to Lyra (Elaris shop before the fall,
  beside Selene at the Sylvaren Arcanum after), enter Earth, take Fireball, show
  her. Her shop reopening waits for the Air temple.
- **Validation:** all 1,510 unit tests pass (including a scripted full Earth solve
  and the plan's migration cases), the production build passes, and browser
  checks enter the temple and use every Earth puzzle type with real controls.

- **After the first playtest (Nov 18):** no caches in any temple (bring your own masks and
  arrows; a clean full run uses 6 masks and 9 arrows, bring about 10 and 15); any following
  creature can be sent to hold a plate and visibly stays on it until called back; every
  chamber shows its goal and live progress in a banner, controlled doors/bridges show lamps
  and link lines to their inputs, timed sigils show a countdown, and changes are announced.
  Committed on `elemental-temples-earth`; not pushed or deployed.

**Next:** step 5, the user's playtest of Earth (mask counts, timed-sigil windows,
warden timings, phone controls). Then Fire as a grey version (step 6).

## Current development: remaining resident chapters

The user approved Mara’s story and asked to continue with the other characters.
Five independent return chapters are now implemented locally (not yet deployed):

- Tavi, **The Road Home**: recover the market dispatch book, confirm the relief
  convoy at Verdant Reach, return its records, repair the awning, hang the scale.
- Elowen, **A Light for Every Name**: reconnect families through Verdant Reach
  and Fallowmere shelter records, return their replies, repair the chapel, light
  the lamp beside the book of names.
- Garrick, **Something Worth Guarding**: recover the retreat shield, survey the
  evacuation approach, make rack braces at Ironwatch with 3 iron ore, repair the
  armoury, hang the shield.
- Bram, **A Seat Kept Warm**: post invitations at Kestrel and Stillwater, recover
  the old guestbook, bring it to Bram, repair the tavern, reopen the book.
- Kael, **The Courage to Return**: recover trainee replies at Kestrel, earn one
  new companion victory after that recovery, report to Kael, repair the arena,
  raise the trainees’ banner. Earlier victories cannot finish this lesson.

Each chapter starts through its resident’s refuge dialogue. Rebuild Elaris now
has six resident selectors; nearby field objectives and home worksites expose
the same context action as Mara. Journal objectives, quest/map/compass markers,
scaffolding, restored rooms, and services follow independent saved progress.
Residents leave their field counters unattended when they return; message-board
objectives remain available outside those sites. Orin and Selene stay regional
allies. Lyra’s newer magic-shop branch has no return chapter yet. No final town
reunion or townwide immunity has been added.

Save schema 104 / content 76 initialize the five chapters while preserving
Mara’s state, the recorded fall, and player property. Records and keepsakes are
chapter state, safe through defeat/full bags. Stage guards prevent repeat costs,
and overlap checks preserve legacy player construction before a resident returns.
Validation: all 1,476 unit tests, all 14 desktop/phone rebuilding browser
checks, and the production build pass. Browser checks cover Mara’s existing
chapter, first-person worksites, Tavi’s full chapter, and all five residents’
saved returns and reopened services. Journal layouts were visually checked on
desktop and phone. Other active changes to the hotbar/movement may be present in
the shared workspace and are separate from the rebuilding chapters.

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

Mara remains the foundation. The five chapters below are now playable in any
order; remaining campaign work includes regional ally chapters and the final
town restoration milestone.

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
