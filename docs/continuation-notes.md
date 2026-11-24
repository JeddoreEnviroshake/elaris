# Elaris development checkpoint

## Committed and deployed — November 24, 2026

Everything below marked "not committed" (charter vote, SP1–SP3, SP5, SP6,
commissions) plus recorded sound effects is in commit `83cb5a9` on
`elemental-temples-earth` (not pushed). Live entry `index-CBkDt47R.js`,
byte-identical to `dist`. Sound effects: Kenney CC0 packs in
`public/audio/kenney/` (credits in `public/audio/CREDITS.md`), cues in
`src/audio/sfxCatalog.ts`, played from per-frame state diffs
(`stateSounds.ts`, `gameSounds.ts`); sourcing shortlist in
`docs/audio-sourcing.md`. Checks: `tsc` clean, 1,771 unit tests,
`sound-effects.spec.ts` (desktop + phone) and `holdGather.spec.ts` pass on
the GPU config. Waiting on the user's phone test.

## Shared Elaris charter vote — November 23, 2026 (deployed)

Deployed 2026-11-23 to https://elaris-abb6d.web.app (entry index-Wg0Rhz33.js), not committed. Save schema 121 (content 92, world gen 17): the
120→121 step adds `civic.charterPledges` and `civic.charterOrder`, chartering
in the old order every district the fixed order had already opened or that
holds laid pieces, so nothing built closes. After Ironwatch, districts open
by vote: six charter stones in the Elaris square (`CHARTER_STONES_SITE`,
drawn by `buildCharterStones` in `Elaris3DRenderer.ts`), one Cornerstone per
pledge from the Town view's "Charter vote" section while standing among them
(`nearbyCharterStones` shares the Rebuild Elaris prompt). The first charter to
reach 3 (`CHARTER_PLEDGE_TARGET`) opens; others keep their pledges; a charter
filled while an earlier chartered district is unfinished waits for it.
`districtOpensWhen` now takes the state. Sim in `src/simulation/civicBuild.ts`
(`pledgeCharter`, `legacyCharterOrder`) and `elarisFall.ts`
(`isDistrictOpen`, `isCharterVoteOpen`). Checks: `tsc` clean, 1,758 unit
tests (`charterVote.test.ts` new); `districts.spec.ts` (new charter test), `civicBuild.spec.ts` and `restoration.spec.ts` pass on desktop and phone (GPU config). Not played on a phone.

## Shared Elaris districts SP6 — November 23, 2026 (local)

Deployed November 23, 2026 (live entry `index-BNVt4fi7.js`, byte-identical to
`dist`, precached by the service worker); not committed. This deploy also
carries the SP1–SP3 and SP5 work below, so schema 120 is now live: any further
save change needs a new 120→121 step. Save schema 120 / content 92 / world gen 17
(the new `townServices` fields `beaconBlessings` and `saddlebagRanks` come from
`createTownServicesState` in the existing 119→120 migration; validation
accepts them missing so an earlier local 120 save loads). The six remaining
districts are built: Stillwater, Sylvaren, Hollowmarch, Fallowmere, Kestrel
Crossing, Verdant Reach, opening in that order after Ironwatch. Each has a
waystone and two placeholder-named keepers (see the plan's "SP6 as built"
table); every attribute is now for sale (Selene keeps Magic). New counters:
greater stamina and mana potions, Beacon Blessing, Wren's 3-slot guild board,
Pell's cheaper rumours, Hollis's saddlebags; the rest reuse core rows gated on
the keeper's own building (`gateOffers` in `npcServiceModel.ts`).
`WorldScene` now resolves the service overlay's building from the room the
player stands in, so a district keeper's "Back to …" names their own room.
The bigger Phase 6 services (scrolls, Gauntlet, treasure maps, caravans,
expedition slots, lures, Antidote) and the charter vote are not built.
Side effect: the larger precincts move a live field site in about 2–5% of
worlds in these six areas (as SP5 did for its two); commissions still resolve
by site id. Checks: `tsc` clean, 1,752 unit tests (`districts.test.ts` +7),
`districts.spec.ts`, `civicBuild.spec.ts`, `restoration.spec.ts` (desktop +
phone), `commissions.spec.ts` (desktop) and `npc-consequences.spec.ts`
(dev-chrome) pass on the GPU config. Not played on a phone.

## Shared Elaris districts SP5 — November 23, 2026 (local)

Not committed, not deployed. Cinderpost (-3,0, forge) and Ironwatch (0,-3,
armoury) are built as districts beside their refuges: each opens in order
(after the whole core, then after Cinderpost), raises its waystone first (it
then joins waystone travel for everyone), and has two buildings whose new
keepers arrive when they are complete: Dorran (iron tools, repairs, upgrade
ranks), Hesta (Strength, Luck), Brannoc (uncommon armour, Reinforce ranks
+1 protection each, Greater Health Potion), Sefa (Reinforced Pack, Health,
Carry Weight). Unbuilt district buildings are walkable outlines drawn with the
same rising clip as the core. The four keepers are placeholders the user can
rename. Checks: `tsc` clean, 1,745 unit tests (new `districts.test.ts`),
`districts.spec.ts` and `civicBuild.spec.ts` (desktop + phone),
`restoration.spec.ts` and `commissions.spec.ts` (desktop),
`npc-consequences.spec.ts` (dev-chrome) pass on the GPU config. See the plan's
Status for the remaining skill-point gap (SP6).

## Shared Elaris, single player SP1–SP3 — November 23, 2026 (local)

Not committed, not deployed. Plan: `shared-elaris-plan.md` (its Status and
"Single player first" sections). It answers the open "who owns restoration in
a shared world" item of `elaris-rebuilding-plan.md`: after the fall, the civic
ledger (`state.civic`) decides which Elaris buildings stand and where their
residents are; resident chapters stay personal stories whose rebuild step lays
one piece and whose homecoming waits for the finished building.

- **Civic build:** seven core buildings, four stages each. A lay costs the
  stage's material in bulk plus one Cornerstone; 3 lays per survival cycle;
  a filled stage cures until the next cycle. Cornerstone comes from chapter
  steps, commissions, strongboxes, temples, Kael's daily trial and every 25
  raiders. Rising buildings are the restored model clipped by the building's
  existing cut plane; middle stages never rebuild the area.
- **Counters (the user's lists):** Elowen stamina potions + charm, Lyra mana
  potions (Selene keeps Magic, staff, Arcane Study), Garrick common armour +
  health potions, Mara wooden/stone tools (buy, sell, repair), Tavi adds basic
  materials, Orin adds snares, Bram commissions + rumours, Kael trials, drills
  and unlearning. Potions sit on the hotbar.
- **Gap:** skill points, iron repairs, tool upgrades and the pack now wait for
  the Cinderpost and Ironwatch districts (SP5). Do not deploy before SP5.

Save schema 120 / content 92. Checks: `tsc` clean, 1,739 unit tests (new
`civicBuild.test.ts`, `townServices.test.ts`), and on the GPU config
`civicBuild.spec.ts` (desktop + phone), `restoration.spec.ts`,
`commissions.spec.ts` (desktop) and `npc-consequences.spec.ts` (dev-chrome)
pass. Not played on a phone.

## Commissions (Outlands Phase 3) — November 23, 2026 (local)

Deployed November 23, 2026 (live entry `index-H90N6QJe.js`, byte-identical to
`dist`, precached by the service worker); not committed. Waits on the user's
phone playtest. `outlands-and-bases-plan.md` now has a Status
table: Phases 1–2 (sites, salvage, facility levels, tempering, part upgrades)
were already built; Phase 4 is mostly superseded by wearable equipment.

Phase 3 is built as **Commissions** (section 3.0 of the plan lists every
change from the original design). Bram's tavern and any War Table show the
same three offers per site refill: Recover (strongbox → Sealed Satchel →
hand in), Cull (raiders in a named area), and Deliver or Survey on alternate
refills. Reporting at a board is the claim: coins, salvage and standing.
Standing tiers widen the reachable ring. Bram holds 1 active; a War Table
holds 1–3 by level. Compass pip, world-map marker and a one-time "ready" line.

Save schema 119 / content 91. Checks: `tsc` clean, all 1,723 unit tests
(13 new in `tests/unit/commissions.test.ts`), production build, and
`tests/e2e/commissions.spec.ts` (accept and report a Deliver at Bram) passes
on desktop and phone with the GPU config. Not yet played on a phone; balance
numbers in `src/content/commissions.ts` are starting values.

## Deployed, not committed — November 22, 2026 (live `index-LUrQCxrr.js`)

Everything uncommitted in the tree went live together (live entry
`index-LUrQCxrr.js`, byte-identical to `dist`, precached; save schema 118 /
content 90):

- **Magic Phase 1** (`magic-and-tools-plan.md`, Status section): 4-slot rune
  bar + spellbook (📖), Chain Lightning, Flame Nova, Meteor, burn/stun. The new
  spells are granted only through Admin → Known spells until Phase 3 scrolls.
  Waits on the user's phone test.
- Other sessions' pending work: poison mist (`src/three/poisonMist.ts`),
  carried-blueprint register/scrap moved to the workbench path
  (`WorldScene`, `inventoryPanel`, `gameplayHud`), garden guide and
  wow-presentation tweaks.

Checks before deploy: `tsc` clean, 1,710 unit tests pass,
`tests/e2e/area-spells.spec.ts` and `lightning.spec.ts` pass on the GPU
config (dev-chrome). `earthTemple.spec.ts` was updated for the loadout but not
re-run (needs a preview build run).

## Committed and deployed — November 22, 2026

Every "not committed" deploy below (third-person camera, zoom, framing,
facing target, aerial view retired, hill height fix, centered world
messages, realism pass, photo sky, fishing Phase 1) is now in commit
`0c83e4a` on `elemental-temples-earth`. That commit also fixes the
first-person target hint (`[data-target-hint]`), which stretched between its
inline `top` and the skins' `!important` `bottom`; `setFirstPersonLayout`
now sets `bottom: auto !important` inline so the box fits its text. Live
entry `index-DUKAU03E.js`, byte-identical to `dist`, precached by the
service worker.

## Third-person camera — November 22, 2026 (local)

Players can watch their own character (to see outfits and gear): the
"3rd person" button left of Menu (`[data-camera-view-toggle]`, in
`firstPersonHud.ts`) or the V key swaps views; the choice is stored under
`elaris.thirdPerson`. It is a sub-mode of first person: same look drag,
movement, crosshair targeting and HUD. The camera sits straight back from a
pivot just above the head along the look ray (`thirdPersonCameraPosition` in
`firstPersonView.ts`), so the crosshair still runs through the player; it is
rigid to the look (no lag), lifted off the ground when looking up, and pulled
in at once by town buildings/rooms and placed structures behind the player,
easing back out (`thirdPersonClearance` in `Elaris3DRenderer`). Trees fade as
occluders; rooms cut away as in overhead. A standing character no longer turns
its drawn body to the look heading in third person, so the camera can orbit to
the front (sim facing still follows the look). Deployed November 22, 2026
(live entry `index-BgvpCQZB.js`, byte-identical to `dist`, precached); not
committed;
screenshot spec `tmp/fp/bench/third.spec.ts`. Waits on the user's phone test.
Zoom (deployed November 22, 2026, live entry `index-DxeAAjln.js`, byte-identical
to `dist`, precached; not committed): pinch with two fingers on the look pad or scroll
the wheel to set the third-person distance, 1.5–10 tiles (default 3.8),
stored as `elaris.thirdPersonZoom`; a "Camera distance N" readout shows above
the crosshair for 1.4 s. Pinching never turns the view; the finger left
behind resumes the look drag. Zoom applies at once; walls still pull in.
The user is choosing a default by feel. Spec `tmp/fp/bench/zoom.spec.ts`.
Framing (deployed November 22, 2026, live entry `index-h6sf9Elt.js`,
byte-identical to `dist`, precached; not committed): the user asked that the character not cover
the crosshair. The camera is now raised in its own up direction by
zoom × tan 12° (`thirdPersonBoom`), so the top of the head
(`THIRD_PERSON_PIVOT_HEIGHT`, eye + 0.3) always sits 12° below the crosshair
at any zoom and pitch; the view direction is still exactly the look. The wall
check casts five rays (to the lens and ±0.35 tile around it) and also counts
town buildings that are only fading occluders (the Market), since one ray let
the lens sit just under an eave.
Zoom switches views (deployed November 22, 2026 in `index-jLODgzAI.js`; user's request after approving the
framing): the top-right camera button is gone. First person sits at the near
end of the zoom scale: in third person, zooming below 1.5 enters first person;
in first person, a pinch-together or wheel-out past 1.5 × 1.08
(`THIRD_PERSON_ENTER_FACTOR`, no flicker at the threshold) enters third person
(`FirstPersonView.requestZoom`). Pinch and wheel now work in first person too.
The readout announces "First person" / "Third person · N" on a switch. V still
toggles on desktop. Spec `tmp/fp/bench/switch.spec.ts`.

## Third-person targeting by facing — November 22, 2026 (local)

Third person no longer targets through the crosshair. `pickFacingTarget`
(`presentation/crosshairTarget.ts`) picks the candidate closest to where the
character faces: the last way walked (the drawn body holds that heading while
the camera orbits; sim facing before the first step), within a 60° cone,
scored as angle + 4° per tile so dead-ahead beats a nearer thing off to the
side. Reach limits are unchanged. Arrows and spells (`WorldScene.projectileAim`):
first person flies exactly along the look yaw and pitch with no enemy auto-aim
(temple parts near the aim still catch it); third person flies at the faced
target when hittable and in range (raider, creature, resource, damageable
structure), else the nearest threat, else straight ahead of the body. Snare
and fishing use the body heading in third person too. Unit spec
`tests/unit/facingTarget.test.ts`. Deployed November 22, 2026 together with
"Zoom switches views" (live entry `index-jLODgzAI.js`, byte-identical to
`dist`, precached); not committed. Waits on the user's phone test.

## Phone thumb layout — November 22, 2026 (local)

Portrait: Jump stayed at +114px while Action/spell lifted to +140px, so it sat
on the spell button. The cluster now lifts together in `hudLayout.css`
(Action + spell at 140, Jump + first-person Inspect at 220). The Inspect
button (`firstPersonHud.ts`) has its own slot above Action, beside Jump, with a
fixed 72px width so long labels wrap; it used to cover the spell button in
landscape. Landscape touch (`orientation:landscape and pointer:coarse`): the
movement zone (`[data-move-zone]`, `touchControls.ts`) is the full-height left
40% at z 9, under the minimap/HUD; the rest of the canvas is the look pad.
Deployed November 22, 2026 (live entry `index-DCwbVEDn.js`, byte-identical to
`dist`, precached); not committed. Waits on the user's phone test.

## Wilderness hills drew twice as tall — November 22, 2026 (local)

Players walked "through" hills in every wilderness area with a bluff. The
bluff caps were built with the ground mesh's own material; the terrain-relief
patch dressing the caps therefore also bent the ground, whose vertices already
hold the heights, so hills drew at double height while the camera followed the
real height (Iron Crags -2,0 at X 129 Y 98: ground 1.46, drawn ≈2.9). Fix: the
caps get their own `meadowMaterial` (Elaris3DRenderer `buildWorldSteps`), and
`TerrainRelief.dress` never patches a `reliefGround` mesh's material (DEV warns
if one was already patched). Diagnostic Playwright specs: `tmp/fp/bench/`
(hill2, bisect, pick). Deployed November 22, 2026 (live entry
`index-U9J1k3x4.js`, byte-identical to `dist`, precached); not committed.

## Aerial view retired — November 22, 2026 (local)

Every player plays in first person. The overhead (aerial) view stays only as
the Admin panel's "Overhead (admin)" toggle, stored under
`elaris.adminViewMode`; the retired player key `elaris.viewMode` is ignored
and removed on load, so no device stays overhead. New features do not need an
overhead design or overhead tests. E2E scenarios that start overhead now seed
the admin key. Deployed November 22, 2026 (live entry `index-DmVwgtKH.js`,
byte-identical to `dist`, precached); not committed.

## Centered, tap-through world messages — November 22, 2026 (local)

Deployed to Firebase Hosting November 22, 2026 from the working tree (live
entry `index-BtXOuHrf.js`, byte-identical to `dist`, precached by the service
worker); **not committed**, and the deploy also carries the uncommitted realism
pass below. The waystone prompt and the area-approach cue left the left-hand
map column (they grew down over the movement pad) and now live in the HUD's
top-center navigation header via `WorldNavigator.attachPromptsTo`. Cards are
compact, translucent and `pointer-events: none`, so taps reach controls under
them; only their buttons catch taps. Each has an × (`data-prompt-dismiss`): the
waystone one re-arms when the player walks away, the area one when its text
changes. Narrow portrait pushes the stack below the minimap
(`[data-world-prompts]` in `hudLayout.css`). Waits on the user's phone test.
The waystone e2e intermittently ends on an unrelated `reading 'isReady'` page
error after the first-person switch.

## Cheap realism pass — November 22, 2026 (local)

Deployed to Firebase Hosting November 22, 2026 from the working tree for the
user's phone test (live entry `index-DSHiPJie.js`, byte-identical to `dist`,
precached by the service worker); **not committed**. Direction: grounded,
Arc Raiders-like mood using only near-free changes, because soft shadows
previously hurt phone performance. `src/three/realismFinish.ts` holds it:
AgX tone mapping (exposure ×1.25 over the atmosphere cues), sun ×1.18 and sky
fill ×0.72, aerial fog patched into the shared fog chunks (eases in from
`Fog.near`, plus low-ground mist; cues still drive near/far), a 30 Hz shadow
map cadence (every frame at or below 30 fps), and texel-snapped shadow
frustum. The output-pass grade in `sceneFinish.ts` gained saturation and a
mid-grey contrast curve to offset AgX. Bench: desktop GPU 1.9–2.2 ms/frame,
unchanged from before; shadow pass ≈0.4 ms, halved on average at 60 fps.
Bench script: `tmp/fp/bench.config.ts`. User approved it on the phone.
Follow-up, deployed in `index-DmVwgtKH.js` with the aerial-view retirement
(not committed): ground-contact shading rides the
terrain-relief patch in `terrainRelief.ts` — lit materials darken sideways
faces within ~1.1 units of local ground (wall bases, posts, trunks, grass,
feet); unlit materials are skipped (they broke water and rings when not).
No measurable frame cost. Unchecked: night, danger and temple lighting.
Photo sky (deployed November 22, 2026 in live entry `index-CMP4ySWb.js`,
byte-identical to `dist`, sky file precached; not committed): the user approved downloading Poly Haven's
CC0 "Kloofendal 48d Partly Cloudy" 1k HDR (1.6 MB) to `public/assets/sky/`
with `CREDITS.txt`. `photoSkyLighting` in `woodlandLighting.ts` loads it after
boot, prefilters once at the same 256 size (no recompiles), scales it to the
generated sky's average brightness (≈1.05) and turns it so its sun matches
`SUN_OFFSET` (≈π). The generated sky stays as the fallback; `.hdr` is now in
the service-worker precache. Deferred: texture sets.

## Fishing Phase 1 — November 22, 2026 (local)

Deployed to Firebase Hosting November 22, 2026 from the verified working tree
(live entry `index-jv0iKTXi.js`, byte-identical to the tested `dist`, and
precached by the live service worker); **not committed**. Plan and later
phases: `fishing-and-cooking-plan.md`. Phase 1 is the go/no-go and waits on the
user's phone playtest before Phase 2 (spots, bait, conditional fish) or 3
(cooking). Resident questlines are unchanged.

Tavi sells a Willow Rod (60 coins, tool kind `rod`, shop-only like the Magic
Staff, repairable at Mara's). With it in hand the action button reads Cast:
the line lands on the first water tile along the aim within 4 tiles, else the
nearest water within 3. After a 4–12 s wait the bobber dips and a flashing
Hook button gives a 1 s window. Then hold Reel (button or E) beside a tension
bar: holding raises tension plus the fish's pull, releasing relaxes it; full
tension snaps the line, 3 s of slack lets it slip. Patterns gentle / steady /
darting / surging are fixed per species; skilled fights take 6–9 s.
Moving, a hit, a crossing or putting the rod away reels in.

Eight fish (`src/content/fish.ts`) by area theme, Silverfall Trout only at
Silverfall. Species, wait and size are a pure hash of seed, bobber tile and
`fishing.castIndex`, which advances only when a hooked fish is landed or lost,
so an early or late hook leaves the same fish waiting. Landing wears the rod 1,
a snap 2. Fish sell at Tavi's market; Bram buys them at +25% (always at least
+1). Codex has a Fish tab with silhouettes, hints, counts and best sizes. Fish
are not storable in boxes yet (like trophies). Synthesised cues in
`src/audio/fishingCues.ts`.

Core: `src/simulation/fishing.ts`, `src/ui/fishingPanel.ts`,
`src/three/fishingLine.ts`, rod mesh `makeRod` in `characterRigs.ts` plus a
first-person rod. Save schema 117 / content 89; the 116 migration adds empty
fish inventory, stacks and weights, the rod's tool balance and a fresh journal.
Tuning constants live in `fishing.ts`, not yet in an Admin balance section.

Validation: typecheck, production build and all 1,671 unit tests pass (13 new
in `tests/unit/fishing.test.ts`). `tests/e2e/fishing.spec.ts` passes on desktop
and Pixel 7 (dev projects): buy, cast, hook, reel, journal, reload. Phone layout
was reviewed from screenshots; actual phone feel is the user's call.

## Wearable equipment and cache finds — November 21, 2026 (local)

Published to Firebase Hosting November 22, 2026 (local) from the verified
working tree; **not committed**. Live HTML, the main game bundle
`index-B6adz0RZ.js`, character bundle `characterRigs-fK705W-z.js` and service
worker match the tested build byte for byte. Both bundles are precached for
the phone update. Hosting: https://elaris-abb6d.web.app.

Six equipment slots (head, chest, gloves, legs, boots, cloak) have 18 fixed,
named pieces, three choices per slot, covering protection, exploration and magic.
`src/content/equipment.ts` owns the definitions and fixed bonuses;
`src/simulation/equipment.ts` owns instances, worn slots, swaps and ground finds.
Menu → Character shows worn slots, total equipment bonuses, spare gear and swap
comparisons. Bag equipment cells open its corresponding Character slot.
Worn pieces use their own slots; spare pieces use one Bag/storage slot each.
Swapping works with a full Bag, removing requires room, and equipping never heals.

All guarded field-site strongboxes guarantee one piece; ordinary crates have a
25% chance. Independent seed/site/container/restock rolls preserve previous
resource/blueprint loot and prevent reload rerolls. Farther sites improve rare
quality odds. Overflow gear stays at the container and can be picked up using
the context button. Gear drops retain their area through travel and reloads.
Spare equipment can be stored, salvaged from destroyed storage, or recovered
from the normal death cache; Safeguard Charms can save it. Worn gear stays on
through defeat. Physical protection reduces physical hits (at least one damage)
and does not protect against fog or storms. Permanent attributes stay separate.

`src/three/playerEquipment.ts` dresses the existing animated joints. Equipment
changes silhouettes, garment colours and cloaks; helmets hide the default hood,
and chest pieces replace the base coat. First-person gloves and sleeves match
the worn gear. The journal still deliberately pauses world presentation until
it closes. No spell unlocks or resident/rebuilding progression were changed.

Save schema 116 / content 88 / world generation 16. Version 115 saves gain empty
equipment fields without changing deaths, quest stages, player property or stats.
Validation rejects unknown, duplicated or incorrectly slotted gear, including
storage, drops and death-cache contents. Equipped maximum vitals survive reload
without reapplying bonuses.

Validation: all 1,658 unit tests pass, including 24 new equipment/physical-hit
checks. The final art adjustments additionally pass 41 equipment/animation
checks. Production typecheck/build and four browser checks pass on desktop and
Pixel 7 viewports: real strongbox search, Bag-to-Character controls, all 18 pieces,
three complete outfits, matching first-person hands, full-Bag ground recovery,
removal and reload. The outfit gallery and phone menu were visually reviewed.
Physical phone feel and balance remain for the user's playtest.

## Personal missions from ghosts in Elaris — November 21, 2026 (local)

Published to Firebase Hosting from the verified working tree (entry
`index-Bwdug3-1.js`); **not committed**. Live HTML, the game-file hash and
the service-worker entry match the tested build.

The user revised permanent personal-quest failure: killed residents disappear
until Elaris falls, then their ghosts offer their existing missions in Elaris
instead of at their outlying refuge. If the fall is already recorded, the ghost
is available immediately. All six rebuilding chapters and Lyra's temple story
remain playable. Conversation destinations, objectives, journal directions,
atlas/minimap/compass and command location checks follow the same resolver in
`src/simulation/npcQuestLocations.ts`. Non-conversation adventures, survivor
boards, recovery sites, materials and challenges keep their authored locations.

The user explicitly chose **stay in Elaris as a ghost after the mission**.
Finishing a ghost chapter restores its building through the same gradual steps,
without resurrection, reopened paid services, forgiveness or duplicate rewards.
Living residents still start at their refuges and return home normally.
Ghosts remain intangible and cannot be attacked. Their conversation hotspots
use the original counter positions, so restored furniture does not block them.
Long ghost conversations scroll within the phone viewport.

Lyra's ghost stays in the old Elaris magic shop and can teach the quest's free
Bolt and continue temple objectives/reports. Paid training and wares remain
closed. A killed Lyra's chapter pauses before the fall; Selene cannot advance
her story from Sylvaren after her death. Orin/Selene retain their own regional
roles and current ghosts; their future ally chapters have not been authored.
Shop-exclusive sales/animal-order milestones still depend on living services.

Save schema 115 / content 87 / world generation 16. The migration only changes
metadata. Existing deaths, anger, partial chapter stages, keepsakes, paid costs,
rewards, spells, restored buildings and player property are preserved. Previous
personal Failed labels were derived, so those chapters resume automatically.

Validation: typecheck, production build and all 1,634 unit tests pass. New checks
play all six complete ghost chapters, Lyra's temple story, pre-fall waiting,
changed destinations, closed stores, repeat actions and a killed mid-chapter
resident migrated from schema 114. Four browser playthroughs pass: the real
Mara fight/anger/fall/full ghost chapter/reload on desktop and Pixel 7 viewport,
plus the existing living Mara and Tavi journeys. The completed ghost journal
and phone presentation were visually checked.

## Killable residents, anger and shop ghosts — November 21, 2026 (local)

Published to Firebase Hosting from the verified working tree (entry
`index-Cb8PdiCK.js`); **not committed**. Live HTML, the game-file SHA-256,
and the service-worker entry match the tested build.

All nine named NPCs can be deliberately attacked through their conversation.
After choosing Attack, ordinary melee, bows and spells can injure that resident;
neutral NPCs remain protected from incidental input. Residents defend themselves
within their shop, and a resident-caused defeat uses the normal player recovery.
Health, hostility and deaths follow unique identities through travel, reloads,
displacement and restoration. No offscreen hostile or area regeneration kills
or replaces them. There is no NPC kill loot or XP loop.

Surviving residents become wary after one killing, angry after two and furious
after three. Their own dialogue and arrival speech change; at three they refuse
trade and training. Their surviving rebuilding chapters still proceed. Dead
residents' unfinished chapters and exclusive trading/animal-order milestones
show Failed and lose their map, pinned-objective and compass markers. Dead
chapters reject worksite/dialogue commands without charges. Completed history,
earned magic, restored buildings, shelter and player property remain.

After the recorded fall, the dead haunt their original shops as pale translucent
ghosts, with quiet room ambience and short conversations. They are intangible,
cannot be attacked, teach, trade or complete quests, and never appear twice at
home and refuge. Orin and Selene keep their regional roles and haunt their own
regional shops. Living Lyra has her own presence beside Selene after the fall,
so Selene's death does not remove Lyra or her chapter. Dead Lyra cannot teach
through Selene. Furious residents also refuse first-spell teaching.

Save schema 114 / content 86 / world generation 16. Existing saves initialize
everyone alive without changing their rebuilding, temple or property progress.
`npcConsequences` stores health/hostility, each death's tick, place, weapon,
order and before/after-fall state, and encountered ghosts. These facts are the
foundation for later scares using in-game history. No outside personal data.

Core modules: `src/simulation/npcConsequences.ts`, `npcCombat.ts`,
`npcPresence.ts`; the shared roster drives room art, collision, conversations
and combat. Physical building restoration is separate from keeper availability.
The agreed behavior is also recorded in `elaris-rebuilding-plan.md`.

Validation: production typecheck/build and all 1,625 unit tests pass; final
Lyra/dialogue changes additionally pass 44 targeted checks. Four browser
playthroughs pass: permanent death/anger/fall/ghost/reload on desktop and Pixel 7
viewport (including first-person combat), plus Mara's and Tavi's complete
existing restoration journeys. Ghost appearance and phone controls were visually
checked. Actual phone feel remains for the user's playtest.

Next proposed work: scares that draw on the player's in-game actions, and
increasingly eerie outer regions. Neither is implemented beyond these ghosts.

## Wilderness geography across the world — November 21, 2026 (local)

Published to Firebase Hosting from the verified working tree (entry
`index-DctNWoJ0.js`); **not committed**. The live page, game-file hash and
service-worker entry match the tested build.

The remaining wilderness has continuous world-space hills and ridges,
broader meandering rivers, additional irregular lakes, smooth water/bank
meshes, reed patches and optional climbable natural bluffs. Marsh/meadow
ledges rise 1.1 blocks; forests/thickets have 2.2-block overlooks; highlands
can have two or three tiers up to 6.6 blocks. Stone steps need no magic.
Terrain, trails and bluffs are deterministic per seed. Hills and water join
across borders, and new north/south trails connect the trade roads with
automatic bridges. Short matching trail mouths link the hero areas and
temple approaches; authored temple gates, Silverfall and town precincts
remain authoritative. The atlas and minimap show the cliff contours.

Core files: `src/content/worldGeography.ts`, `wildernessLandforms.ts`,
`src/three/wildernessArt.ts`, and `src/simulation/wildernessMigration.ts`.
The shader for each water palette is shared across regions, stone steps
use one instanced draw, and geometry/height builds yield in row bands.
The existing gradual resident rebuilding and elemental rewards are unchanged.

Save schema 113 / content 85 / world generation 16 adopt the geography.
Existing houses, storage and ground salvage retain dry, flat plots. Scattered
resources, caches and roaming actors move clear of new water/cliffs while
keeping their IDs, HP, search progress and renewal timers. Player/boat
positions recover to matching nearby terrain when necessary. Inventory,
creatures, completed quests, restoration and Silverfall progress remain.

Validation: typecheck, production build and all 1,616 unit tests pass; eight
desktop/Pixel 7 viewport browser checks pass for Silverfall and the new
wilderness climb, banks, hills, atlas and actual walking area swap. Multi-seed
unit checks cover all 49 regions' seams/trails, all five wilderness biomes'
climbs, world coverage, hill continuity and legacy property preservation.
Physical phone performance remains for the user's playtest.

## Natural Silverfall cliffs and shoreline — November 21, 2026 (local)

Published to Firebase Hosting (entry `index-CbtALdA1.js`) from the verified
working tree; **not committed**. Live HTML, the game file's SHA-256 and the
service worker's entry were verified against `dist` after deployment.

Silverfall's rectangular landforms now have irregular, rounded contours and
faceted rock strata, with low, walkable scree shelves around their feet.
The same optional `TemplePlatform.outline` owns caps, footing, side collision
and embedded-position recovery; rectangular temple floors keep their existing
behavior. The stair mouths and aqueduct joins stay straight and connected.
Follow the lower terrace paving north to Y 110 before turning west.

The lake now has one continuous mesh clipped to a signed bank-distance field,
replacing the overlapping water boxes inside the authored feature. Coves,
sandy/gravel banks, shallow-to-deep colour, soft foam and reed clusters replace
the square shoreline and tile seams. The atlas uses the new contours too.
Geometry helpers are in `src/three/silverfallLandscapeGeometry.ts`.

Save schema 112 / content 84 / world generation 15. The 111 migration preserves
new shoreline construction as flat, dry cutouts, including fractional scree
outlines; bridges and landscaping keep their water. It preserves journal and
shortcut progress, coins, storage and harvested-tree timers. It does not
repopulate the adventure or change resident rebuilding.

Validation: typecheck, production build and all 1,612 unit tests pass. Desktop
and Pixel 7 viewport checks pass the full climb, jump, journal, shortcut,
elevated reload and atlas, plus landscape rendering in both viewports. The
last additional change fixed clipping at fractional scree bounds; its unit
coverage and the landscape browser check pass. Real phone feel remains for
the user's playtest.

## Silverfall Heights surface adventure — November 21, 2026 (local)

Deployed to Firebase Hosting November 21, 2026 (live entry
`index-P9oagxfx.js`), from the verified working tree; **not committed**.
The live game file matches the tested artifact byte for byte, and the live
service worker precaches this entry. One region north of
Elaris (`0,-1`) is now Silverfall Heights. Follow the road out of Elaris's
north gate to the trailhead at X 62, Y 135. Three stone staircases climb
terraces at 2.2, 4.4 and 6.6 blocks. The broken aqueduct has a one-tile jump
at X 87, Y 50–53 and a genuine passage underneath. Missed jumps return to
the last footing; a reload in the gap recovers to its west lip. The waterfall
feeds an authored lake; its flow and spray respect reduced motion. Ruins
overlook the water, with a journal at X 119, Y 66 (120 coins once). Unbar
the surveyor's passage at X 124, Y 48 to save a two-way shortcut between
the ruins and trailhead. This optional route requires no temple spells and
does not advance resident restoration.

Authored solid data in `src/content/silverfall.ts` drives both movement and
`src/three/silverfallArt.ts`; `worldPlatforms` combines the surface adventure
with the existing temple elevation support. Trail guidance works in both
views, with short touch action labels and discovered atlas geography. Clear
weather allows a longer first-person view from the upper terraces; danger
weather retains its usual limits. Ground enemies cannot enter the new solid
terraces. Twelve harvestable trees frame the lower trail.

Save schema 111 / content 83 / world generation 14. The migration preserves
legacy building plots as dry, flat cutouts in the new lake and platforms,
keeps property and storage, and removes generated scenery from the route.
New construction remains available on the shores, with the climb and ruins
reserved. Existing temple and resident progress is preserved.

Validation: production build and all 1,607 unit tests pass. The new desktop
and Pixel 7 viewport browser walkthroughs pass climbing, jumping, journal
discovery, shortcut opening, elevated reload and both shortcut directions;
screenshots cover both views and the atlas. This is desktop GPU testing,
not a physical phone measurement. Browser test: `tests/e2e/silverfall.spec.ts`.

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
