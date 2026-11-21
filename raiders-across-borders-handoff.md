# Handoff: raiders carry across area borders (Seamless borders part B)

Status: ready for Codex, nothing built. Written 2026-11-21 by Claude.
Background: `open-world-plan.md`, section "Seamless borders" (part A is
shipped in `9cb35f3`, and its results are recorded there).

## Why

The user: "when crossing map borders, there's still a snap of things that
change: grass texture, Raiders, cache sites. We should change it so these all
carry between map areas. The goal is a more open world."

Part A fixed the ground, trees, caches and sites. The renderer now draws the
real neighbouring area across the border, so the view no longer changes at a
crossing. Raiders still snap, and that is simulation work in your lane:

- A raider chasing the player vanishes the moment the player crosses.
- The roamers and site guards of the area just left vanish too. The new
  area's roamers appear gradually, at random spots.
- Walking back gives fresh roamers, not the ones that were there.

## Where it happens today

- `activateArea` ([areas.ts:182](src/simulation/areas.ts:182)) sets
  `state.raiders = []` and `state.raidEmergences = []`.
- `saveCurrentArea` ([areas.ts:138](src/simulation/areas.ts:138)) stores
  `raiders: []` in the snapshot. The `AreaSnapshot.raiders` field exists but is
  always empty. Migrations at
  [migrations.ts:907](src/persistence/migrations.ts:907) and
  [migrations.ts:966](src/persistence/migrations.ts:966) also write it as `[]`.
- A walking crossing is `stepAxis` → `tryEnterAdjacentArea` → `enterAdjacentArea`
  ([commands.ts:452](src/simulation/commands.ts:452),
  [areas.ts:283](src/simulation/areas.ts:283)). The player is placed
  `TILE_SIZE / 2 + 1` px inside the new area, so the position is already
  continuous to within a few pixels.
- The roamer top-up ([raids.ts:980](src/simulation/raids.ts:980)) and
  `spawnSiteGuardsIfShort` ([raids.ts:1023](src/simulation/raids.ts:1023)) only
  ever fill `state.currentArea`.
- Raid waves: `raidSettledAreaKeys` ([raids.ts:395](src/simulation/raids.ts:395))
  gives each area one wave per danger cycle.

## What to build

### B1. Chasers cross with the player (the main ask)

In `enterAdjacentArea`, before the old area is saved, keep every raider with
`chasingPlayer === true`. That covers wave raiders, roamers and site guards.
Re-add them after `activateArea`, shifted into the new area's frame:

- `x -= dx * WORLD_PX`, `y -= dy * WORLD_PX` (WORLD_PX = 2,560). Apply the same
  shift to `homeX`/`homeY` and to `raidWaypoint` when present. A carried
  roamer's home is then outside `0..WORLD_PX`, which is correct: it is in the
  area it came from.
- **Keep the same `id`.** The renderer matches raider rigs by id. A new id
  makes a new rig pop in.
- All values stay whole pixels (`canonicalizeGameState`).
- Raid emergences still in their warning window stay with the old area and are
  dropped, as today.

A carried hostile that loses the player (the existing player-relative leash
for wave raiders, `roamerLeashTiles` from home for roamers) walks home as
usual. Once it is outside `0..WORLD_PX`, remove it from `state.raiders`. It
has gone back to its own area, and B2 restores that area's roamers.

Keep `raidSettledAreaKeys` as it is. A carried wave raider is an extra
pursuer, and the new area's own wave still lands under the existing
one-wave-per-area rule. Moving to "settle by leash distance", as in Phase 5 of
the plan, is not needed for this.

### B2. Each area keeps its roamers and guards

In `saveCurrentArea`, store the area's resting roamers and site guards
(`roaming === true`, not carried) in `snapshot.raiders` instead of `[]`. In
`activateArea`, restore `state.raiders` from `area.raiders`, plus the carried
chasers from B1.

- Wave raiders (`roaming` absent) are never saved. They belong to the danger
  minute, and the cycle sweep clears them.
- Check that validation of a non-empty `snapshot.raiders` on load accepts
  roamer fields (`roaming`, `homeX`, `homeY`, `siteId`). The live
  `state.raiders` validator probably covers this already.
- The renderer reads a neighbour through `previewAreaActivation`
  ([areas.ts:266](src/simulation/areas.ts:266)). Please add `raiders` to
  `AreaActivationPreview` and return `saved?.raiders ?? []`. An unvisited
  area previews no roamers. That is fine: they top up after the first visit.
- Bump `SAVE_SCHEMA_VERSION` (now 110) only if the save shape changes. If old
  saves just load with `raiders: []`, no migration step is needed beyond what
  exists.

### B3 (optional, only if it is cheap). Chasing wild creatures

A wild creature with `aggroUntilTick > tick` that is chasing the player is
left behind in its area. Carrying it means moving it between the two areas'
`wildCreatures` arrays, which Phase 5 plans anyway. Skip it unless it falls
out naturally. Tell me if you skip it, and I will note it in the plan.

## Out of scope

- Ticking neighbour areas. The neighbour's roamers stand still until the
  player crosses, the same as its creatures (plan Phase 5).
- The 4-tile hysteresis margin and `terrainAtWorld` (plan Phase 4). The
  crossing trigger stays as it is.
- Anything in `src/three/`, `src/scenes/` or `src/main.ts` (Claude's lane, see
  below).

## The renderer side (Claude does this after you land)

- On a crossing, shift existing raider rigs by `(dx, dy) × 160` tiles in the
  same frame as the slot swap, so a carried raider keeps walking instead of
  sliding across the map. The rigs live in `raiderRoot`, outside the
  per-area slots.
- Draw the shown neighbour's roamers and guards standing still from the
  preview's `raiders`.

The contract is two things: carried raiders keep their id, and their
coordinates change by exactly `±WORLD_PX` in the tick the area changes.

## Done when

- A unit test (`tests/unit/raids.test.ts` or `areas.test.ts`) starts a roamer
  chasing the player 2 tiles from the east border and walks the player across.
  It expects the roamer in `state.raiders` with the same id, `x` shifted by
  `-WORLD_PX`, and still chasing.
- The same test for a wave raider during a danger minute.
- A carried roamer that loses the player is removed once outside the area.
- Walking out and back finds the same resting roamers (ids and positions).
- Saving and loading mid-chase gives the same state hash (determinism).
- The existing unit suite passes.

## House rules

- Never `git stash` this tree: Claude's uncommitted renderer work may be in it.
- Sim state must be integers (`canonicalizeGameState` throws otherwise).
- `coordinateHash` can return negative values. Fold it to `[0, 1)` before
  using it as a roll.
- When B1 and B2 are in, add one line under part B in `open-world-plan.md`, so
  Claude knows to start the renderer side.
