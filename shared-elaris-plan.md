# Shared Elaris and Districts Plan

Written 2026-11-23 from a design conversation with the user. **Status: proposed,
nothing built.** Numbers marked *starting value* are guesses to tune by play.

## Status

| Phase | State |
| --- | --- |
| 0 Shared ledger | Not started |
| 1 Larger Elaris as slots | Not started |
| 2 The rebuild loop | Not started |
| 3 Core NPC stock | Not started |
| 4 District framework and Cinderpost (forge) | Not started |
| 5 Ironwatch (armoury) | Not started |
| 6 Remaining districts and the charter vote | Not started |

Single-player milestones (see the next section):

| Milestone | State |
| --- | --- |
| SP1 Civic build in the sim | **Built 2026-11-23**, not committed or deployed. `src/content/civicBuild.ts`, `src/simulation/civicBuild.ts`, Cornerstone and potions in `src/content/townSupplies.ts`, save schema 120 / content 92 |
| SP2 Presentation | **Built 2026-11-23.** Rising buildings in `Elaris3DRenderer.ts` (`civicRises`, `updateCivicRise`), the Town view in `src/ui/restorationGuide.ts`, the walk-up action in `WorldScene.ts` (`civicPrompt`) |
| SP3 Core NPC stock | **Built 2026-11-23.** `src/content/townServices.ts`, `src/simulation/townServices.ts`, counters in `npcServiceModel.ts`. Kael's trials are the raider-count version, not arena waves |
| SP4 Orin's stockhouse and the larger layout | Not started |
| SP5 District framework, Cinderpost, Ironwatch | **Built 2026-11-23.** Districts are `DISTRICTS` + district rows in `CIVIC_BUILDINGS` (`src/content/civicBuild.ts`), placed as town-building sites with `district`/`civicId` (`townBuildings.ts`) beside each refuge. Each district: a waystone (2 stages, first) and two buildings with new keepers (Dorran and Hesta in Cinderpost; Brannoc and Sefa in Ironwatch) whose rooms reuse Elaris layouts (`districtRoom` in `interiors.ts`). Counters in `src/simulation/districtServices.ts`; waystone travel in `waystones.ts`; the schema-120 migration clears saved nodes off district ground (`reconcileDistrictGround`, world gen 17) |
| SP6 Remaining districts | **Built 2026-11-23.** Stillwater, Sylvaren, Hollowmarch, Fallowmere, Kestrel Crossing and Verdant Reach join `DISTRICT_IDS` in that opening order, each with a waystone and two keepers (table below). Every attribute now has a counter: Hesta, Sefa, Ondine, Vaela, Corvin and Isolde sell the eleven points; Selene keeps Magic. Not built from the Phase 6 table: spell scrolls and staves at Sylvaren, champion trials, the Gauntlet, companion techniques and tonics at Hollowmarch, treasure maps and raider bounties at Fallowmere, fishing tiers, bait, cooking and caravan contracts at Kestrel, more or longer expeditions and taming lures at Verdant Reach, and the Antidote (no poison status exists yet) |
| Charter vote | **Built and deployed 2026-11-23** (index-Wg0Rhz33.js), not committed. Save schema 121. Once Ironwatch is complete, six charter stones stand in a ring in the Elaris square (`CHARTER_STONES_SITE`, 81.5,83.2). Standing among them brings up the Rebuild Elaris prompt; the Town view's "Charter vote" section has a Pledge button per unchartered district (1 Cornerstone each). The first charter to reach `CHARTER_PLEDGE_TARGET` (3, single player) is chartered and opens; pledges at the others stay. A charter filled while an earlier chartered district is still unfinished waits for it (`state.civic.charterOrder`). Cinderpost and Ironwatch keep their fixed order. The 120→121 migration charters, in the old order, every district the fixed order had already opened or that holds laid pieces |

**Deploying:** Strength, Luck, Health, Carry Weight, iron tools, repairs of
iron and finer tools, upgrades and the pack return only once a player has
rebuilt the whole core and then the district; the other skill points wait for
Stillwater, Sylvaren and Hollowmarch, the third to fifth districts. That is the design, but it is a
long gap for an existing high-level save; decide before deploying whether to
keep it. Not in SP5 yet: Whetstone Oil (needs a timed buff) and Kael's
arena-ring trials. With the charter vote, which skill points come third to
fifth depends on the player's charters.

## Single player first (user, 2026-11-23)

Build everything for one player on one device first, shaped so the shared
version later only swaps where the town's progress comes from. Order: the
civic build in the sim (SP1), its presentation (SP2), the core NPC stock
(SP3, Phase 3 below), Orin's stockhouse and the larger layout (SP4), the
district framework with Cinderpost and Ironwatch (SP5), the remaining
districts (SP6). Phase 0 (the server) and the sync come last.

- **The save is the ledger.** `state.civic` holds every building's lays,
  stage and cure clock. In single player the `lay-civic-piece` command
  writes it directly. In the shared version the same command records a
  pending claim and `sync-shared-elaris` overwrites the progress with the
  server snapshot, so no other system changes.
- **A "day" is a survival cycle.** Real-time days and 24-hour cures would
  stall a solo player, so the cap counts lays per survival cycle
  (`survivalCycleIndex`) and a stage opens in the cycle after it fills. The
  server will switch both to UTC.
- **Lays per stage scale with the crowd.** Every stage needs 1 lay in single
  player. The shared version multiplies that. Visual pieces fill in
  proportion to progress, so the art never depends on the number.
- **Numbers are constants first.** Cap, cure and costs live in
  `src/content/civicBuild.ts` and move to Global Values with the server.
- **A building rises.** Each building's restored model is drawn clipped at a
  height that grows with progress, with scaffolding around it. This reuses
  the building's existing horizontal cut plane (`TOWN_CUT_OPEN` in
  `Elaris3DRenderer.ts`), so no shader variant is added. When the last stage
  fills, the clip opens and the walk-in room appears.
- **Existing saves.** A building whose resident already returned, or whose
  chapter reached its final step, starts complete.
- **The current layout comes first.** The civic build runs on today's seven
  core buildings. Orin's stockhouse and the larger layout follow in SP4.

## Goal

After the fall, every player walks through **the same Elaris**, and real
players rebuild it piece by piece, back to its original look. Players never
see each other; they see what everyone built.

- The town's layout is authored. Players fill its outline slots; they never
  place freely.
- Every civic piece costs a large amount of its own material plus one
  **Cornerstone** (working name), a rare item earned by playing.
- Each player can lay a few pieces a day. Buildings rise in stages.
- When a building is complete, its resident comes home **for everyone**, so
  players decide the order Elaris returns in.
- When the core town is complete, a new **district** opens out in the world,
  around one resident's refuge, so districts are spread across the map rather
  than packed around Elaris. Each is built the same way and specialises in that
  resident's craft, with its own NPCs selling the next tier of that craft.

Why it should travel: anyone can take part from a phone link, a piece laid
today is visible to everyone, and the town visibly changes week to week.

## What this changes in the agreed rebuild

`elaris-rebuilding-plan.md` (linked from `docs/continuation-notes.md`) is the
agreed direction: Elaris falls and is rebuilt gradually through resident
questlines. It leaves one item open: "Before online play, define who owns town
restoration and NPC locations in a shared world." This plan answers it.

**Kept:** the fall above level 7 (`ELARIS_LAST_SAFE_LEVEL`), refuges, every
resident chapter's story steps, keepsakes and rewards, permanent resident
deaths and ghosts. (Sanctuary was kept out of this plan; it now returns through
the reunion projects in [elaris-protections-plan.md](elaris-protections-plan.md).)

**Changed:**

- **The shared ledger owns** which fallen-Elaris buildings stand and therefore
  where each resident is: at their refuge until their building is complete,
  in Elaris after. `isTownBuildingStanding` for area `0,0` reads the shared
  snapshot instead of `restoration.residents[id].step`.
- **Personal chapters own** story, keepsakes and rewards. A chapter's
  `rebuild` step becomes "Lay a piece in this building" (any open slot in the
  core counts if the building has none open right now). Its `return` step
  ("Welcome Tavi home") unlocks when the shared building is complete. The
  `report` step grants the 1 Cornerstone the `rebuild` step needs. Mara's
  `repair-forge` and `light-forge` actions change the same way.
- **Conversation steps follow the resident** to wherever they currently are,
  the way `npcMissionConversationTarget` already does for ghosts.
- **Personal deaths stay personal.** If Tavi died in your world, the shared
  market is rebuilt for you too, but it is haunted and closed.
- **Orin gets an Elaris branch.** The old plan required an explicit decision
  for this; the user made it on 2026-11-23. His Verdant Reach farm stays.
- **Lyra's magic shop** is a core building like the others. Her chapter is
  still to be written (old plan, "Later campaign work").

## Decisions of record

| Question | Decision | Why |
| --- | --- | --- |
| Can players see each other | No | No lag or jitter from other players (user's rule) |
| Who sees placed pieces | Everyone level 8+ in the core; everyone in an open district. Levels 1–7 see the intact authored core | The tutorial town stays safe and authored |
| What can be built | Only authored slots. Never free placement | Stops griefing; makes space, frame cost and looks plannable |
| Personal building inside the core wall | Not allowed after the fall. The core is civic only | Two layers on one tile cannot both win |
| Per-player limit | 3 pieces per UTC day, *starting value*, as a Global Value. No lifetime cap | A daily habit; spreads credit; a lifetime cap punishes the most engaged players and invites alt accounts |
| Pace | Buildings rise in stages. A stage opens 24 h after the previous one fills (*starting value*, Global Value) | Player count swings by 100×; the stage timer paces the town regardless |
| Slot cost | The slot's material in bulk plus 1 Cornerstone | Much more expensive than personal pieces; Cornerstone sets the pace |
| Cornerstone source | Counters on play, never coins, never sold | Earned, not bought |
| Anti-cheat | The daily cap is enforced by the server. Cornerstone stays a client item | Editing a save then only saves grinding; it can never add extra pieces |
| Who brings a resident home | The shared building completing | The user's call: players control the order |
| Does a rebuilt wall restore sanctuary | **Changed 2026-11-29:** yes, one protection at a time. Once every resident is home, three reunion projects (walls, Great Purifier, Ward) each restore one protection inside the walls ([elaris-protections-plan.md](elaris-protections-plan.md)) | The user chose total protection inside the walls as the endgame reward for rebuilding the town |
| What comes after the core | Districts, one per resident's craft | The user's call |
| Where districts live | Spread across the world: each grows around its patron's refuge settlement, not in or beside Elaris (user, 2026-11-23) | Sends players across the map; refuges are already authored areas with dry precincts; a phone still draws one area at a time |
| Armour repair | No armour durability. Armour is **reinforced** in ranks instead | `outlands-and-bases-plan.md` decided worn gear has no durability |
| Currency | Coins | The game's currency; "gold" in the conversation means coins |
| Removing a piece | Admins only, from the admin panel | Permanent unless moderated |
| Fall Night sieges | Not in this plan | The current direction is rebuild, then expand |

## Vocabulary

- **Shared Elaris**: the one town every fallen player sees.
- **Slot**: one authored piece position (a wall panel, a floor tile, a roof
  section, a fence section, a gate, a lamp).
- **Stage**: a group of slots in one building. Stages for a building are
  Clear, Foundation, Walls, Roof.
- **Lay**: spend a slot's cost to fill it. The filled slot shows the
  builder's name on inspect.
- **Cornerstone**: the rare ingredient every civic slot needs.
- **District**: a specialist town built after the core around a resident's
  refuge, with its own buildings, slots and NPCs.
- **Snapshot**: the small public document that says which slots are filled.

## How to work in this repository

Follow "How to work in this repository" in `outlands-and-bases-plan.md`
(never stash; integers only; counters not rolls; the seven places a bag item
touches; the six places a balance section touches; claimed rewards; costs
shown as carried over required). On 2026-11-23 `SAVE_SCHEMA_VERSION` is 119
and `CONTENT_VERSION` is 91; check the top free migration slot right before
adding one. Additions for this plan:

1. **No mid-visit rebuilds.** A town restoration change makes
   `rebuildWorldNow` (`src/three/Elaris3DRenderer.ts`) build the whole area in
   one go. Apply a new snapshot only when the player enters the area (the
   build-ahead path already rebuilds a spare slot in budgeted steps when its
   restoration signature changes). A piece the player lays themselves appears
   at once by adding one instance to its batch, never by rebuilding the area.
2. **Batch every piece kind.** One instanced mesh per piece kind, as the
   perimeter fence already is. Outlines for the open stage are one translucent
   batch per kind. No per-piece models.
3. **Lights** only through the `worldLight` pool or emissive materials. Never
   add a `PointLight` (shaders would recompile).
4. **The snapshot is sim input.** It changes collision, building access and
   NPC location, so it enters the sim as a recorded command and lives in
   `GameState`. Replays and `tests/unit/determinism.test.ts` must stay green.
5. **Firebase already exists.** `src/platform/firebase.ts` and
   `src/platform/globalBalance.ts` load one Firestore document at boot with an
   offline-cache fallback, and the admin panel writes it in a transaction.
   Reuse that pattern for the snapshot.
6. **Codex shares this tree** and edits `src/simulation`, `src/config` and
   `src/persistence`. Re-read files immediately before editing them.

---

## Phase 0: Shared ledger

Online plumbing only. No visible change in game.

**Identity.** Firebase anonymous sign-in on first online launch, upgradeable
later as `online-multiplayer-plan.md` describes. The builder's displayed name
is the character name, passed through a name filter.

**Documents.**

- `sharedElaris/snapshot`: `{ revision, layoutVersion, placed (base64
  bitset, one bit per slot), stageOpensAt: { [buildingId]: [stage, utcMs] },
  openDistricts: string[] }`. Under 5 KB for 3,000 slots.
- `sharedElaris/buildings/{buildingId}`: the per-building write target.
  Firestore takes about one sustained write per second per document, so
  placements never write the snapshot directly.
- `sharedElaris/builders/{slotId}`: `{ uid, name, utcDay }`, read only when a
  player inspects a piece.
- `players/{uid}/days/{utcDay}`: `{ laid }`, the daily cap counter.

**Functions.** Cloud Functions need Firebase's pay-as-you-go plan.

- `layCivicPiece({ slotId, clientClaimId })`: in one transaction, check the
  slot is in an open stage and empty, check `laid < cap`, claim the slot,
  increment `laid`, and update the building document. Returns accepted or
  rejected with a reason. Idempotent on `clientClaimId`.
- A scheduled function folds the building documents into the snapshot every
  minute and sets `stageOpensAt` when a stage fills.
- `adminRemovePiece` and `adminBanBuilder`, callable only by the admin
  account the admin panel already signs in with.

**Kill switch.** A Global Value `sharedElaris.enabled`; when false, laying is
disabled and the last snapshot stays.

**Client.** `src/platform/sharedElaris.ts`, modelled on `globalBalance.ts`:
load the snapshot at boot (cache when offline), refresh in the background every
5 minutes, and hand the newest one to the sim only at Elaris or district entry.

**Done when:** emulator tests cover the cap, a full stage, a taken slot, two
claims racing for one slot, and a repeated `clientClaimId`; the admin panel can
remove a piece.

## Phase 1: Larger Elaris as slots

**Layout data.** `src/content/sharedElaris.ts` holds the authored layout:
the new perimeter, each building's footprint and stages, and every slot
(`id`, `buildingId | 'civic'`, `stage`, `kind`, `material`, tile, edge or
rotation). One layout serves twice: drawn complete for levels 1–7, drawn from
the snapshot after the fall.

**Size.** About 1.5–2× today's core. Area `0,0` is 160 × 160 tiles and the town
uses about 50 × 33 (perimeter in `TOWN_PERIMETER_POINTS`). Grow north, east and
south only: the starter grove and opening shelter sit just west of the gate and
must stay outside the wall. Eight core buildings: the seven existing shops plus
Orin's stockhouse. Target 1,500–2,500 slots; measure the frame budget on the
user's phone before authoring more.

**How a building looks while rising.** Until its Clear stage fills, a building
shows today's ruin. Foundation, Walls and Roof are drawn from building-part
kinds (floors, walls, ceilings in thatch, wood, stone or metal) inside the
footprint, with the existing restoration scaffolding.
When the last slot fills, today's restored model and its walk-in interior
replace the construction, so interiors (`src/content/interiors.ts`) are not
touched. Civic slots (fence sections, gates, lamps, wells, benches) are drawn
as themselves.

**Validation test.** Every slot lies inside the area and outside shop
footprints, doorways, gate approaches, the waystone plaza and every resident
quest target. With all slots filled, every door, gate and quest target stays
reachable.

**Save migration.**

- Personal structures inside the new perimeter are packed into a storage crate
  with a full refund, never deleted.
- Residents already returned in a save keep their chapter rewards, and the
  save gets 3 Cornerstone per returned resident.

**Done when:** levels 1–7 see the full new town from slot data. A fixture
snapshot draws partial buildings, outlines and civic pieces. Entering Elaris
takes no longer than today plus 10% (`areaRebuildTimes`, bench spec), and a
frame is no slower.

## Phase 2: The rebuild loop

The go/no-go phase. Play it on a phone before building districts.

**Cornerstone item.** A bag item (the seven places in the outlands plan's
"How to work" list), weighing the same as an iron ingot. It drops into the
death cache like anything else in the bag. Tavi does not buy it. Sources, all
counters (*starting values*):

| Source | Cornerstone |
| --- | --- |
| Reporting a commission (Bram or a War Table) | 1 |
| A resident chapter's `report` step | 1 |
| A site strongbox | 1 |
| Every 25 raider kills | 1 |
| Kael's trial, first win each UTC day | 1 |
| Finishing a resident chapter | 3 |
| Finishing a temple | 5 |

Tune so an ordinary 30–45 minute session earns about one day's cap.

**Slot cost** (*starting values*): fiber 30, wood 30, stone 40 or iron ingot
15, by the slot's material, plus 1 Cornerstone.

**Laying.**

1. Walk up to an outlined slot. The action button reads "Lay stone wall ·
   40/40 stone · 1/1 Cornerstone · 2 of 3 today".
2. The sim command `lay-civic-piece` takes the cost and records a pending
   claim in `state.civicClaims`. The piece appears at once in your view.
3. The platform layer submits the claim when online. If rejected (the slot was
   taken, or you hit the cap on another device), `refund-civic-claim` returns
   everything and the piece disappears at your next area entry.
4. Offline claims stay pending until a connection returns.

**Sync.** The command `sync-shared-elaris` stores the snapshot in
`state.sharedElaris` at area entry. It decides which buildings stand,
collision for filled walls and fences, resident locations, and the open
stage's outlines.

**Feedback.**

- A sign at each building shows its stage, slots filled and the time until
  the next stage opens ("Mortar setting · Walls open in 7 h").
- Inspecting a filled slot shows "Laid by Kira on 12 Dec".
- A board in the square lists open stages across the town.
- When a building completes, every player sees one line the next time they
  are online: "The Market stands. Tavi is home."

**Resident chapters** change as described in "What this changes".

**Done when:** a player can lay pieces, hit the cap, get refunded on a lost
race, and see Tavi return when a fixture marks the market complete. The phone
playtest says laying pieces is fun.

## Phase 3: Core NPC stock

Independent of Phases 0–2; it can be built first. Extend
`src/presentation/npcServiceModel.ts` by adding offer builders, as the
codebase does today.

| NPC | Building | Sells and does in the core | Moves out of the core |
| --- | --- | --- | --- |
| Mara | Forge | Repairs, buys and sells tools up to stone; Power, Speed and Durability ranks 1–2 (as today) | Strength → Cinderpost |
| Tavi | Market | Fishing rod, taming snare, cloth mask, and wood, stone, fiber and iron ore at `RESTOCK_MARKUP` (2×). Buys resources, salvage (scrap iron, clockwork and the rest) and fish | — |
| Elowen | Chapel | Minor Stamina Potion, Safeguard Charm | Luck → Cinderpost; Health → Ironwatch; Health Regen → Stillwater |
| Lyra | Magic shop | Minor Mana Potion | — |
| Garrick | Armoury | The six common armour pieces; Minor Health Potion | Dexterity → Hollowmarch; Carry Weight and the Reinforced Pack → Ironwatch |
| Bram | Tavern | Commissions and rumours, as today | Mana and Mana Regen → Sylvaren |
| Kael | Arena | Trials, companion drills, retraining (below) | Stamina and Speed → Hollowmarch; Stamina Regen → Stillwater |
| Orin | Stockhouse (new) | Taming snare, Reinforced Snare, trained copies of species you have tamed (`FARM_ORDER_COSTS`), creature expeditions | — |

Selene keeps teaching Magic and selling staves at Sylvaren (area `2,0`), which
later becomes the arcane district around her. Points from levelling are
unchanged.

**Potions.** Six new bag items: Minor and Greater Health, Stamina and Mana
potions. Minor restores 35% of the maximum, Greater 70% (*starting values*, in
basis points like `BERRY_HEAL_BPS`). One shared 15-second cooldown in ticks.
Drunk from the bag in v1; a quick slot can come later if the thumb layout has
room.

### Kael (the user asked for a plan)

Kael is the trainer who prepares you to fight together. His chapter already
teaches fighting beside a companion.

- **Trials.** Three fixed trials in the arena ring, picked by level: survive
  waves of existing raider kinds for two minutes. Waves never exceed today's
  raid sizes. Entry costs coins; a win pays coins, and the first win each UTC
  day pays 1 Cornerstone. Losing a trial knocks you out at the ring's edge
  with no death cache and no respawn trip: the arena is a place to prepare.
  The trial is a small state machine, like the temple parts.
- **Companion drills.** Pay coins to give your following creature bond XP
  (`bondXp`, `creatureBondLevel` in `companionCombat.ts`), unlocking its
  companion abilities sooner. The price rises with each bond level.
- **Retraining.** Move one spent attribute point to another attribute. The
  fee rises with each use. It matters more once districts sell points, and it
  is a repeatable coin sink.

## Phase 4: District framework and Cinderpost

**Spread, not clustered.** Districts are never in or beside Elaris. Each one
grows around its patron's refuge settlement, so the eight districts sit from
ring 1 to ring 3 in every direction (table in Phase 6). This also covers the
old plan's open item "keep useful regional activities after residents
return": a refuge whose keeper went home becomes a specialist town.

**Framework.** A `DistrictDefinition` holds an id, a patron resident, its
refuge area, the district's buildings (stages and slots, as in the core), its
NPCs and their services. District buildings start as outlines on bare ground,
since they never existed. Each NPC arrives when their building completes.

- **Ground.** The refuge is already an authored area with a dry precinct.
  District slots must avoid the refuge building and its message board, live
  field sites (`liveSiteBlockingRect`) and quest targets. Phase 1's
  validation test covers districts too.
- **Travel.** A district's first civic slot is its waystone. Once laid, it
  joins `waystoneDestinations` (`src/simulation/waystones.ts`) for every
  player, so a district at ring 3 is one jump from Elaris.
- **Who can build.** Laying pieces in a district needs no fall: anyone with a
  Cornerstone can build there, and anyone can use an open district's services.

**Order.** Cinderpost opens when the core completes, then Ironwatch. After
that, Phase 6's charter vote picks the order.

**Cinderpost, the forge district** (patron Mara, area `-3,0`):

- Sells iron tools. Reinforced, masterwork and ancient tools stay
  blueprint-crafted, because blueprints are earned, never bought.
- Repairs every tool tier.
- Power, Speed and Durability ranks 3–4 for coins (today's ceiling is
  `WORLD_BLACKSMITH_MAX_RANK` = 4). Salvage tempering at your own bench stays
  as the other route.
- Whetstone Oil: +melee and gathering damage for 5 minutes.
- Strength and Luck points.

## Phase 5: Ironwatch, the armoury district

Patron Garrick, area `0,-3`. Reuses the framework.

- Sells the uncommon armour pieces. Rare pieces stay strongbox-only, so the
  Outlands keep their value.
- **Reinforce:** ranks per worn piece, +1 physical protection per rank,
  escalating cost. This replaces "repair".
- Greater Health Potion.
- Reinforced Pack ranks (`packRankCost`, moved from the core).
- Health and Carry Weight points.

## Phase 6: Remaining districts and the charter vote

About two weeks each once the framework exists. Every district grows around
its patron's existing refuge, so none is in or beside Elaris.

| District | Patron | Where (ring) | Services | Skill points |
| --- | --- | --- | --- | --- |
| Cinderpost (forge) | Mara | `-3,0` Cinderpost Forge (3) | Phase 4 | Strength, Luck |
| Ironwatch (armoury) | Garrick | `0,-3` Ironwatch Armoury (3) | Phase 5 | Health, Carry Weight |
| Stillwater (sanctuary) | Elowen | `-1,3` Stillwater Chapel (3) | Greater Stamina Potion; Antidote (ends poison effects); Beacon Blessing (the next death cache lasts 20 minutes instead of 10) | Health Regen, Stamina Regen |
| Sylvaren (arcane) | Lyra; Selene already lives there | `2,0` Sylvaren Arcanum (2) | Greater Mana Potion; spell scrolls (`magic-and-tools-plan.md` Phase 3); staves | Mana, Mana Regen (Selene keeps Magic) |
| Hollowmarch (arena) | Kael | `-2,-2` Hollowmarch Arena (2) | Champion trials; a weekly Gauntlet with a personal best; companion techniques; Swiftness and Focus tonics | Stamina, Speed, Dexterity |
| Fallowmere (guild) | Bram | `1,2` Fallowmere Tavern (2) | More active commissions; higher-standing commissions; treasure maps that mark a one-shot cache; raider bounties | — |
| Kestrel Crossing (merchant) | Tavi | `2,-2` Kestrel Crossing Market (2) | Fishing gear tiers and bait; cooking (after `fishing-and-cooking-plan.md` Phase 2); caravan contracts that settle like expeditions | — |
| Verdant Reach (stockyards) | Orin | `1,0` Orin's farm (1) | More expedition slots; longer expeditions; saddlebags; taming lures | — |

**SP6 as built (single player, 2026-11-23).** Keeper names are placeholders.
Each district's buildings stand beside its refuge on that service's blueprint,
with a room reused from an Elaris layout (`districtRoom`).

| District | Waystone | Keepers and counters |
| --- | --- | --- |
| Stillwater `-1,3` | 84,76 | Maelis (Infirmary): Greater Stamina Potion, Beacon Blessing (150 coins; the next death cache waits 20 minutes, one at a time). Ondine (Cloister): Health Regen, Stamina Regen |
| Sylvaren `2,0` | 84,78, between the buildings | Ithren (Apothecary): Greater Mana Potion. Vaela (Lyceum): Mana, Mana Regen |
| Hollowmarch `-2,-2` | 88,79, south-east of the arena | Corvin (Training Yard): Stamina, Speed. Isolde (Fencing Hall): Dexterity. Both are on the armoury blueprint because the arena blueprint is an open ring |
| Fallowmere `1,2` | 84,76 | Wren (Guild Hall): the commission board with 3 active (`GUILD_COMMISSION_LIMIT`). Pell (Map Room): rumours for 40 coins instead of 60 |
| Kestrel Crossing `2,-2` | 84,76 | Juno (Outfitters): Willow Rod and Tavi's restock supplies. Marek (Caravanserai): buys goods at market prices |
| Verdant Reach `1,0` | 84,78, between the buildings | Hollis (Stockyards): Saddlebags, 3 ranks at 250/500/750 coins, +25% expedition carry budget each. Tamsin (Feed Barn): snares and reinforced snares |

**Charter vote.** Once Ironwatch is done, a charter stone for each
unopened district stands in the core square. Players pledge Cornerstone at a
charter, counted on the server like slots. The first charter to reach its
target opens next. Pledges at other charters carry over.

## Phase order and estimates

| Phase | Weeks | Depends on |
| --- | --- | --- |
| 0 Shared ledger | 2–3 | — |
| 1 Larger Elaris as slots | 3–4 | — |
| 2 The rebuild loop | 3 | 0, 1 |
| 3 Core NPC stock | 2–3 | — |
| 4 District framework and Cinderpost | 3 | 2, 3 |
| 5 Ironwatch | 2 | 4 |
| 6 Each further district | ~2 each | 4 |

Phases 0–2 are the launchable feature: about two to two and a half months. Phase
3 can be built alongside them. Phases 4–5 can ship after launch, while players
are still building the core.

## Open decisions (defaults in use)

1. **Stamina potions.** The user listed "SP" potions for both Elowen and
   Lyra. Default: Elowen sells Stamina, Lyra sells Mana.
2. **Tavi selling raw materials** reverses the rule in `src/content/npcStock.ts`
   that raw materials stay player-gathered. Default: allowed at the 2× markup,
   so gathering stays the better deal and Cornerstone still gates the build.
3. **Skill points leave the core.** Today every core trainer sells points for
   `SKILL_POINT_COST` (100 coins). Until a district opens, those attributes
   grow only from levels. Default: as the user designed it.
4. **Armour.** Reinforce instead of repair (see Decisions of record).
5. **A player who falls after the core is complete** finds a rebuilt town.
   Default: the fall still ends sanctuary, the resident chapters play as
   stories with conversations in Elaris, and districts are the open work.
6. **After all eight districts.** Not decided.
7. **Names.** "Cornerstone" and the district names are working names.

## Not in this plan

Seeing other players; PvP; free placement; destroying or knocking back pieces
(Fall Night); buying Cornerstone with coins or money; multi-storey building.
