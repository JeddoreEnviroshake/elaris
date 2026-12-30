# Fishing and Cooking Plan

Status: Phase 1 built 2026-11-22 (uncommitted; see docs/continuation-notes.md).
Deviations from the text below: the Willow Rod is bought from Tavi rather than
crafted; the Ironline Rod, bait and meal ids wait for their phases; fish are
not storable yet; tuning sits in constants in `src/simulation/fishing.ts`
rather than a `gameBalance.fishing` section.
Originally: Written 2026-11-22 after the user asked what
fun, repeatable feature the game was missing and chose fishing with cooking.
Every open question has a decision below so it can be overturned in one place.

## Goal

Give Elaris a calm, repeatable activity that sits between the tense ones
(raids, fog, storms, sites, temples, resident fights), and make it pay back into
the rest of the game:

- **Easy to start, worth mastering.** Cast, wait, one hook tap, one
  hold-to-reel moment. Each species fights in its own learnable pattern.
- **Where and when matter.** Biome, shallow or deep water, the boat, and the
  current danger threat decide what bites. Going somewhere new means new fish.
- **Something to collect.** A fish journal with silhouettes, hints, counts and
  personal-best sizes, and one legendary fish per major water.
- **It feeds the loop.** Fish sell for coins, and cooked meals give short buffs
  that help on runs, in fights and in the fog.
- **It is social.** Fishing next to a friend is the classic MMO hang-out, and
  it works the same way online.

## What Elaris already has

- Water terrain: `TerrainKind` in `src/simulation/landscape.ts` is
  `'ground' | 'shallow-water' | 'deep-water' | 'bridge' | 'rock-wall'`, with
  `terrainAt`, `terrainAtWorldPosition` and `wildernessWaterDistanceAt`.
  Wilderness rivers and lakes (`src/content/worldGeography.ts`), Silverfall's
  lake and the Elaris waters (`src/content/elarisWaters.ts`) all report through it.
- Area themes: `'elaris' | 'forest' | 'mountain' | 'meadow' | 'thicket' | 'marsh'`
  (`src/content/world.ts`).
- The rowboat: `state.rowboatOwned` and `player.traversalMode === 'boat'`.
- Danger threats: `DangerThreat = 'fog' | 'raid' | 'storm'` and the safe/danger
  phase from `src/simulation/survivalCycle.ts`. There is no separate day/night,
  so the danger threat is the "time of day" fishing reads.
- Hotbar items (`src/simulation/hotbarItems.ts`): food and snares used
  mid-fight with an aim. Meals join this list.
- The Codex (`src/simulation/codex.ts`) already records discovered resources
  and creatures. The fish journal is a new Codex section, not a new screen.
- Per-second regen stats in hundredths (`characterProgression.ts`), which meal
  buffs add to.
- Bram the innkeeper (`bram-innkeeper`, tavern service), the natural fish buyer
  and cook. Tavi trades general goods.

Missing: anything to do at the water except cross it.

## Decisions of record

| Question | Decision | Why |
| --- | --- | --- |
| Minigame or idle | One hook tap plus a hold-to-reel tension bar. No rhythm game, no multi-button input | Phone-first, one thumb, and it must feel like a skill, not a wait |
| Can a catch fail | Yes, but only from the player's input (missed hook, line snapped, slack too long). Nothing fails on a hidden roll | The game promises nothing fails randomly |
| What decides the species | A pure function of world seed, area, spot, conditions and the player's cast counter. Never `Math.random` or `state.rngState` | Determinism and the counters-not-rolls rule |
| Hunger or spoilage | None. Meals are optional buffs. Fish never rot | Survival meters were rejected in the outlands plan; spoilage is a chore |
| Bait | Optional. Fishing without bait works; bait shifts which species bite and is spent only when a fish is hooked | A wasted cast should cost time, not items |
| Rod | A tool (`ToolInstance`) with wear like other tools, in two grades | "Weapons are Tools" already; reuses durability and the hotbar |
| Fishing from the boat | Yes. Deep-water fish only bite from the boat or from deep-water edges | Gives the rowboat a second purpose |
| Fishing in danger phases | Allowed. Some species bite only during fog, raids or storms | Risk for reward, the same promise as the rest of the danger minute |
| Fishing inside Elaris | Allowed at the Elaris waters, common fish only | A calm thing to do in the sanctuary; the rare fish are outside |
| Legendary fish | One per major water, hooked on a jittered counter, harder fight, catchable again after the first | Counters not rolls; repeatable bragging rights |
| Buff stacking | One meal effect at a time; eating another replaces it | Simple to read, nothing to optimise |
| Cooking station | A new cheap Campfire buildable, placeable at a base or in the field, plus Bram's kitchen | Cooking where you fish keeps the loop tight |
| Resident questlines | Unchanged in Phases 1–4. A tie-in chapter is Phase 5 and needs the user's OK | Preserve the agreed gradual rebuilding through resident questlines |

## Vocabulary

- **Cast**: throwing the line at a water tile in range. Free.
- **Bite**: the moment a fish takes the bait. The player must tap Hook inside
  the hook window.
- **Fight**: the hold-to-reel phase after a successful hook.
- **Tension**: `0..10_000` basis points. Too high snaps the line; zero for too
  long lets the fish slip.
- **Ripple spot**: a richer patch of water, a few per area, that moves on the
  restock index.
- **Cast counter**: `state.fishing.castIndex`, incremented on every landed or
  lost fish. The input to every species and size pick.
- **Well Fed**: the single active meal effect.

## How to work in this repository

The rules in `outlands-and-bases-plan.md` under "How to work in this
repository" apply in full. Read them first. The ones that matter most here:

1. Never `git stash`, `git checkout --` or `git reset --hard`. Codex edits
   `src/simulation`, `src/config` and `src/persistence` in this tree. Re-read a
   file immediately before editing it. Commit only if the user asks.
2. GameState holds integers only. Tension in basis points, sizes in whole
   millimetres, timers in ticks.
3. Counters, not rolls. `coordinateHash` returns a signed value; fold it with
   `foldedRoll` from `src/simulation/blueprintFinds.ts`.
4. Migrations: save schema is **116**, content **88**, world generation **16**
   as of this writing. Check the top free slot in
   `src/persistence/migrations.ts` and `src/config/versions.ts` immediately
   before adding one.
5. A new bag item touches seven places (grep `mistmoth-scale`). Phase 1 adds
   every fish, bait and meal id at once to pay that cost one time.
6. A new buildable needs the full list in the outlands plan item 7, and
   `tests/unit/questCatalog.test.ts` currently expects **264** quests plus one
   `unlock-<id>` quest per blueprint id outside its excluded sets.
7. Rewards are claimed, never auto-credited. Bram's order pays when the player
   hands it in.
8. Every priced button shows carried over required through `src/ui/costs.ts`.
9. The camera never moves on its own. No shake on a bite, no zoom on a fight,
   no FOV change. The bobber, splash and rod may animate; the camera may not.
10. Extend, do not rewrite: `gameplayHud.ts` is co-edited, and NPC offers are
    added as a builder spread into `serviceOffers` in
    `src/presentation/npcServiceModel.ts`.
11. Scenery lights use `worldLight`; never add a real PointLight for the
    campfire.
12. Verification: `npm run typecheck` and `npm test` after every step;
    `npm run build` before Playwright; run e2e with
    `npx playwright test -c tmp/fp/playwright.gpu.config.ts` and compare against
    the known failing set. The browser pane freezes the game loop.

Verify every function named here still exists before relying on it.

## Phase order

| Phase | Delivers | Depends on |
| --- | --- | --- |
| 1 | Rod, cast, bite, hook, fight, eight common fish, selling, journal | none |
| 2 | Ripple spots, bait, danger-phase fish, boat and deep-water fish | 1 |
| 3 | Campfire, cooking, meals, Well Fed | 1 |
| 4 | Legendary fish, size records, trophy mounts, Bram's catch of the day | 2 |
| 5 | Optional resident tie-in (needs the user's OK) | 3, 4 |

Phase 1 is the go/no-go. If casting and reeling on a phone is not fun, tune the
fight before building anything on top. Phases 2 and 3 are independent.

---

## Phase 1: Cast, hook, fight

### 1.1 Items

Add every id now, even those used later:

- Tools: `willow-rod` (workbench recipe: wood and fiber), `ironline-rod`
  (blueprint found in field site pools, tier-capped like other blueprints).
- Fish (bag items with weight): eight common species in Phase 1, six
  conditional in Phase 2, five legendaries in Phase 4. See 1.5.
- Bait: `grub-bait` (dug from fiber nodes on gather, counter-based),
  `glow-bait` (crafted with `arcane-dust`).
- Meals: six cooked dishes (Phase 3) plus the generic `grilled-fish`.

### 1.2 State

```ts
interface FishingState {
  castIndex: number;                       // landed + lost, never decreases
  session: FishingSession | null;          // null when not fishing
  journal: Record<FishId, { caught: number; bestMm: number }>;
  legendaryCounters: Record<WaterId, number>;  // Phase 4
}
type FishingSession =
  | { stage: 'waiting'; bobberX: number; bobberY: number; biteAtTick: number; spot: SpotKey; baitId: BaitId | null }
  | { stage: 'bite'; ...; hookUntilTick: number; fishId: FishId; sizeMm: number }
  | { stage: 'fight'; ...; tensionBps: number; progressBps: number; slackTicks: number; patternTick: number };
```

Per-player, so it moves into the player record the multiplayer plan defines.
The session ends on any movement beyond one tile, entering build mode, taking
damage, travel, defeat or opening a menu that pauses the world.

### 1.3 Commands

- `cast { aimX, aimY }`: requires a rod on the hotbar, a water tile within
  `FISHING_CAST_RANGE_TILES` (4) along the aim, and no active session. Sets
  `biteAtTick` from the pick in 1.4.
- `hook`: valid only in `bite` stage before `hookUntilTick`. Misses end the
  session with "It got away" and no item cost.
- `reel { holding: boolean }`: sent on press and release, like sprint.
- `stopFishing`.

### 1.4 The deterministic pick

`pickBite(state, spot, conditions)` hashes
`(worldSeed, areaKey, spotTile, castIndex, conditionsKey)` with
`coordinateHash`, folds it, and walks the weighted species table for the
current conditions. A second fold of the same hash with a salt gives the wait
(`4..12` seconds) and a third gives the size inside the species' range. Rod
grade raises the size floor, never the species. The same cast in the same
place under the same conditions always gives the same fish, which keeps reloads
honest and makes tests exact.

### 1.5 Species

Each species has: id, label, themes, water (`shallow` / `deep` / `any`),
conditions (`any` / `safe` / `fog` / `raid` / `storm`), weight in hundredths,
sell price, size range in mm, and a fight pattern (1.6).

Phase 1 commons (all conditions, shallow or any water):

| Fish | Where | Fight |
| --- | --- | --- |
| Reed Minnow | everywhere incl. Elaris | gentle |
| Brook Perch | forest, meadow | gentle |
| Mudgill | marsh | steady |
| Stonebass | mountain | steady |
| Thicket Pike | thicket | darting |
| Silverfall Trout | Silverfall lake | darting |
| Lantern Carp | meadow, Elaris | steady |
| Bramble Eel | thicket, marsh | surging |

Phase 2 conditional fish: Mistfin (fog only, any shallow water), Stormscale
(storms, deep water), Raidwatch Perch (raid phase), Glowjaw (glow bait, deep
marsh water), Ridge Char (mountain deep water, boat),
Lakefather Sturgeon (any lake, boat, rare weight).

Exact numbers go in a `gameBalance.fishing` section (outlands item 6) so the
admin panel can tune them live.

### 1.6 The fight

Integer per-tick update:

- Holding reel: `tension += reelRate`, `progress += reelProgress` while tension
  is in the safe band.
- Released: `tension -= relaxRate`; progress does not move.
- The fish pulls on its pattern: `gentle` (small steady pull), `steady` (medium
  pull), `darting` (short spikes every 1.5 s), `surging` (long spikes that
  telegraph 0.5 s early with a splash). Patterns are fixed per species so they
  can be learned.
- Snap at `tension >= 10_000`. Slip after `slackTicks` reaches 3 s at zero
  tension. Land at `progress >= 10_000`.
- Landing a fish costs rod wear; a snap costs extra wear. Rods never break mid-fight.

Target feel: commons land in 5–8 seconds; legendaries in 20–30.

### 1.7 Selling

- Tavi buys every fish at `SELL_PRICES`.
- Bram buys fish at +25% and meals at a premium (Phase 3). Use the existing
  living / angry / ghost / fallen-Elaris rules for both; a furious or dead Bram
  does not trade, so Tavi is always the fallback.

### 1.8 Presentation

- Rod model in third person and in `firstPersonHands.ts`; a bobber mesh at the
  session position; a ring ripple when waiting; a splash and a bob dip on the
  bite.
- The action button turns into **Cast**, then **Hook** (flashing during the
  window), then a hold **Reel** button with a vertical tension bar beside it,
  green safe band, red snap zone. `[data-action-button]` stays the selector.
- Catch card: fish name, size, "New best" or "New species", and its journal entry.
- Journal: a Fish section in the Codex. Unknown species show a silhouette and a
  one-line hint ("Bites in the fog", "Only from a boat in mountain lakes").
- Audio: plop on cast, splash on bite, reel click while holding, line snap.

### 1.9 Tests and done

- Unit: the pick is stable for a fixed seed, area, spot and cast index; the
  fight lands, snaps and slips at the right ticks for each pattern; the session
  ends on every interrupt; wear and selling; a determinism hash mid-fight.
- Migration from schema 116 adds empty fishing state without changing anything else.
- e2e (desktop and Pixel 7): craft a rod, cast at the Elaris waters, hook,
  reel, land, see it in the Bag and journal, sell to Tavi, reload.
- Done when the user has fished on their phone and says the fight feels right.

## Phase 2: Spots, bait and conditions

- **Ripple spots**: 2–4 per wilderness area, placed on water by a hash of
  `(seed, area, restockIndex)`, shown as a faint ripple and on the minimap only
  when within sight. They double the chance of uncommon species and halve the
  wait. They move on the same restock index as field sites, so there is one
  rhythm to learn.
- **Bait**: `grub-bait` favours commons and shortens waits; `glow-bait` unlocks
  Glowjaw and favours deep-water fish. Bait is spent only when a fish is hooked.
- **Danger-phase fish** use `dangerThreatAtTick`. Fishing in fog still costs
  fog damage, and raiders still hunt an unsheltered player.
- **Boat fishing**: casting from the boat is allowed; deep-water species need
  the bobber on `deep-water`.
- Tests: spot placement is stable per restock index and always on water; every
  conditional species is reachable under its condition and never outside it.

## Phase 3: Cooking

- **Campfire** buildable: wood and stone, small footprint, placeable at a base
  or in the field outside Elaris, low HP so raiders can kick it out. A
  `worldLight` glow, no real light. Its unlock quest is "Land your first fish".
- **Cook** at a campfire or in Bram's kitchen: a panel listing known recipes
  only, each priced as carried over required. Cooking is instant.
- **Meals** (eaten from the hotbar, one Well Fed effect at a time, 3 in-game
  minutes, shown as an icon with a countdown):

| Meal | Ingredients (example) | Effect |
| --- | --- | --- |
| Grilled Fish | any one fish | heals a little at once |
| Perch & Berry Skewer | Brook Perch, berries | + Health Regeneration |
| Marsh Chowder | Mudgill, Bramble Eel, fiber | slower fog damage |
| Stonebass Steak | Stonebass, wood | + Stamina Regeneration |
| Mistfin Broth | Mistfin, Reed Minnow | + Mana Regeneration |
| Trout Pie | Silverfall Trout, berries, wood | + carry weight |
| Stormscale Fillet | Stormscale | + physical protection |

Values live in `gameBalance.fishing.meals`. Buffs add hundredths to the derived
stats and never write permanent attributes. Well Fed survives travel and reload
and ends on defeat.

- Tests: each meal applies and expires on the right tick; replacing a buff;
  reload mid-buff; defeat clears it; campfire placement rules.

## Phase 4: Legendaries and records

- One legendary per major water: Silverfall lake, the Elaris waters, the
  largest marsh lake, a mountain tarn and the longest river. Each water has a
  jittered counter (about 25 landed fish there); when it is reached, the next
  bite at that water under the legendary's condition is the legendary. The
  counter resets to a new jittered target after the catch, so it can be
  caught again.
- Legendary fights are 20–30 seconds with a mixed pattern and a visible name
  over the bobber when hooked.
- **Trophy mount**: a decor buildable that displays one legendary or a
  personal-best fish at a base.
- **Records**: the journal shows best size per species; online, the world
  shows the best catch per species among its players.
- **Bram's catch of the day**: one requested species per restock index, paid
  at double the sell price plus a small bonus, claimed at Bram. It follows the
  same living / ghost / fallen-Elaris availability as his other services.

## Phase 5: Resident tie-in (needs the user's OK)

A proposed optional step in Bram's rebuilding chapter ("a table again"): a
feast cooked from three fish species, which adds a dressed table to the
restored tavern. Do not change existing resident chapters without the user's
approval; this phase exists to ask that question.

## Multiplayer note

Fishing state is per player. Ripple spots and legendary counters are per water
in world state, so two friends at the same lake share the counter and either
can land the legendary. Fights resolve on the host from the same reel commands.

## Out of scope

Nets, traps, fish farms, aquariums, spear fishing, ice fishing, weather beyond
the existing threats, cooking timers, spoilage and hunger.

## Balance numbers (starting points)

| Value | Start |
| --- | --- |
| Cast range | 4 tiles |
| Bite wait | 4–12 s (ripple spot: halved) |
| Hook window | 1.0 s (legendary 0.7 s) |
| Snap / slip | 10_000 bps / 3 s at zero tension |
| Common fight | 5–8 s |
| Legendary fight | 20–30 s |
| Rod wear per fish | willow 2%, ironline 1% |
| Well Fed duration | 3 in-game minutes |
| Legendary counter | ~25 landed fish per water, jittered ±5 |
| Bram fish premium | +25%; catch of the day ×2 |
