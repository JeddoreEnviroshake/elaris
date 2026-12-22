# Open World Plan

Status: Phase 0 (measure) done on desktop on 2026-11-16, and the phone reading
is still pending. Phase 1 (draw across borders) built on 2026-11-20 and measured
on desktop; see "Phase 1 results". Phase 2 step 1 (no shader recompiles on
crossing) and step 2 (walking crossings swap a world built ahead, no travel
cover) built 2026-11-21. Phase 2 step 3 started 2026-11-21: entity visuals and
room interiors stream by distance; terrain chunking deferred (see "step 3
results"). Phases 3–6 are not started. 2026-12-20: terrain chunking is the
agreed next step ("Streaming in small chunks"), and Phase 3's border is now a
rounded-corner snow-globe rim. Written
2026-11-16. The decisions are listed first so they can be overturned in one place.

## Goal

Walking across the map never shows a load. The 7×7 grid of areas stays as the
world's **regions** (names, themes, regional identities, raid bookkeeping,
field sites, the atlas), but stops being the **unit of loading**. You can see
across a border, a creature or raider can follow you over it, and crossing it
costs no more than taking a step.

Two things must not get worse:

- **Frame time on the phone.** Standing at a corner where four areas meet must
  cost within 10% of standing in the middle of one area today.
- **Running cost.** Firebase cost is unchanged. The future Cloud Run game server
  must only simulate the world near players, never all 49 areas.

## How it works today

- `WORLD_BOUNDS` in [world.ts](src/content/world.ts) is a 7×7 grid of areas, each
  `WORLD_TILES` = 160 tiles square (2,560 px at `TILE_SIZE` 16).
- Exactly one area is live. `state.currentArea` plus the flat arrays
  `resourceNodes`, `wildCreatures`, `groundDrops`, `containers`, `buildings`,
  `raiders` are that area. Every other visited area is frozen in
  `state.visitedAreas` ([areas.ts](src/simulation/areas.ts)).
- Walking off an edge calls `tryEnterAdjacentArea` →
  `enterAdjacentArea` ([commands.ts:454](src/simulation/commands.ts:454)), which
  snapshots the old area, activates the new one, clears raiders and any
  encounter, and puts the player at the opposite edge.
- The renderer sees the area key change and runs `rebuildWorld()`
  ([Elaris3DRenderer.ts:802](src/three/Elaris3DRenderer.ts:802)), which tears
  down the whole scene and builds the new area from scratch. This is the hitch
  and the reveal.
- **Terrain is already seamless.** `terrainAt` samples rivers and lakes in
  global tiles (`globalTile`, [landscape.ts:36](src/simulation/landscape.ts:36)),
  so water lines up at borders whichever side is generated first. No terrain
  rework is needed.
- The view never reaches past half an area. Overhead fog ends at
  `BASE_FOG_FAR` = 76 tiles; first person's view radius is 48 tiles
  ([firstPersonView.ts:30](src/three/firstPersonView.ts:30)). Half an area is
  80 tiles, so **at most four areas (a 2×2 block) are ever in view.**
- The renderer already has a 32-tile entity chunk index
  ([entityChunks.ts](src/scenes/entityChunks.ts)).

## Decisions of record

| Question | Decision | Why |
| --- | --- | --- |
| Global coordinates, or area-local? | **Stay area-local.** Every entity keeps whole-pixel coordinates inside its own area. A helper converts (area, local) to world space for rendering and distance | Avoids migrating every save and every system that reads `x`/`y`. 49 × 2,560 px still fits integers if we ever switch |
| What is live? | The **home area** (where the player stands) stays in the flat arrays exactly as today. The **warm set** is the home area plus every neighbour whose 32-tile chunks fall inside the view radius, at most 3 neighbours | Keeps `state.resourceNodes` etc. meaning what every system already assumes; neighbours are read from `visitedAreas` |
| When does home switch? | When the player's centre is **4 tiles past** a border (hysteresis). Local coordinates may run from −64 to 2,623 px in that margin | Pacing back and forth on a border must not flip home every step |
| What does a home switch do? | `saveCurrentArea` + activate the neighbour, **without** clearing raiders or the encounter and **without** a renderer rebuild. Live raiders and chasing creatures are re-homed with their coordinates shifted by ±2,560 px | Today's crossing is a teardown; open world makes it bookkeeping |
| Do raiders follow across borders? | Yes, up to a **leash**: a raid settles when the player is more than 96 tiles from its anchor, not when an area key changes | "Walk out of the area to end the raid" is a load-boundary exploit once there is no boundary |
| Do neighbour areas tick? | Only their chunks inside the view radius, and only wild-creature wander and live mobiles. Producers, workers and offline settlement stay exactly as now | Matches today's sim cost (≈25 chunks) at ≈36 chunks worst case |
| Teleports (waystones, respawn) | Stay as a full load with the reveal | Jumping across the map is a load in every open-world game; it is rare |
| World edge | The outer border of the 7×7 becomes visible terrain (rock wall / deep water band), not an invisible stop | No invisible walls in an open world |
| Area name on crossing | A short label as you cross, no reveal fade | Keeps the sense of place without implying a load |
| Render unit | 32-tile chunks, the same size as the entity chunk index. An area is 5×5 chunks | One chunk grid for terrain, vegetation and entities; time-sliceable |

## Cost budget

**Rendering.** A view radius of 80 tiles covers at most 6×6 = 36 chunks,
against today's 25 for a whole area. Peak terrain instances rise about 1.4×, but
chunks outside the radius are never built, so in the middle of an area the cost
drops below today's. Chunk builds are time-sliced to a few milliseconds per frame
so nothing hitches.

**Simulation.** Today the whole current area ticks. With the warm set, only
chunks inside the radius tick: about the same work, spread over up to four
areas.

**Firebase / Cloud Run.** Firebase today is hosting plus one global-balance read;
open world adds nothing. For the multiplayer server, Firestore cost depends on
save cadence, not on the map, so it is unchanged. Cloud Run CPU scales with the
union of members' warm sets, which is a few dozen chunks per player. The server
never ticks an area nobody is near.

## Phases

Each phase ships on its own and leaves the game playable. Phases 1–3 are
presentation (Claude's lane). Phases 4–6 change the simulation and touch files
codex also edits. Coordinate with codex before starting them, and never
`git stash` in this tree.

### Phase 0: Measure

Add a DEV-only timer around `rebuildWorld()` and a frame-time sampler. Record,
on the hardware-GPU Playwright config (`tmp/fp/playwright.gpu.config.ts`) and on
the user's phone:

- `rebuildWorld()` duration for Elaris, a forest area and a meadow area.
- Median and p95 frame time standing mid-area in overhead and first person.

**Done when:** the numbers are written into this file as the baseline for the
10% budget.

#### Phase 0 results (2026-11-16)

Status: done on desktop hardware GPU; **the user's real phone is still to
measure** (see below).

How it was measured:

- The renderer now keeps two rolling timers, shown in Admin → Diagnostics as
  **3D frame work** (CPU time inside each drawn frame, independent of vsync)
  and **3D area rebuild** (`rebuildWorld()` duration).
- `tests/perf/area-baseline.perf.ts` visits five areas through the walking
  transition path. In each it samples 4 s mid-area overhead, 4 s mid-area first
  person, and 4 s overhead at tile (3, 3), a corner.
- `tests/perf/transition-breakdown.perf.ts` splits one area change into its
  parts.
- Run both with `npx playwright test -c tests/perf/playwright.perf.config.ts`.
  The config uses the hardware-GPU flags and its own dev server on port 5191.
  JSON lands in `tmp/perf/`.
- "phone-viewport" is a Pixel 7 viewport emulated on the desktop GPU. It shows
  the effect of the smaller canvas, not phone hardware.

**Steady frames, desktop** (3D frame work in ms, p50 / p95):

| Area | Overhead mid | First person mid | Overhead corner | FPS overhead / FP | Draws overhead / FP | Tris overhead / FP |
|---|---|---|---|---|---|---|
| Elaris | 15.2 / 18.7 | 12.3 / 16.0 | 4.4 / 7.6 | 58 / 60 | 1042 / 891 | 424k / 679k |
| Verdant Reach (meadow) | 6.5 / 10.5 | 7.4 / 11.4 | 3.2 / 6.1 | 60 / 60 | 315 / 489 | 181k / 269k |
| Sylvaren (forest) | 7.9 / 11.7 | 10.3 / 14.4 | 4.3 / 7.0 | 51 / 60 | 409 / 631 | 356k / 722k |
| Dusky Forest (forest) | 4.9 / 8.0 | 7.5 / 11.6 | 3.9 / 7.2 | 60 / 60 | 246 / 428 | 403k / 685k |
| Iron Highlands (mountain) | 3.5 / 6.2 | 4.4 / 7.7 | 2.5 / 5.1 | 60 / 60 | 211 / 289 | 158k / 162k |

The phone viewport runs 10–40% lower on the same GPU (Elaris overhead 9.1 /
13.0, draws 674). Full tables are in `tmp/perf/area-baseline-*.json`.

**One area change, desktop** (ms):

| Destination | Phaser `rebuildAreaWorld` | 3D `rebuildWorld` | Worst 3D frame in the 2 s after | Cover on screen |
|---|---|---|---|---|
| Verdant Reach, first visit | 14 | 155 | **1,833** | 2,807 |
| Sylvaren, first visit | 12 | 134 | **2,048** | 3,264 |
| Verdant Reach, revisit | 5 | 125 | 226 | 1,027 |
| Elaris, revisit | 23 | 264 | 571 | 1,019 |
| Dusky Forest, first visit | 3 | 107 | 320 | 1,040 |

What this means for the plan:

1. **Most of a load is not the rebuild.** The first frames drawn after
   `rebuildWorld()` cost up to ~2 s on a first visit and 0.2–0.6 s on a
   revisit. That is GPU upload and shader compilation for freshly created
   geometry and materials. The 1 s travel cover hides it today. Phase 2 must
   pre-warm (`renderer.compileAsync` on a chunk before it is shown), share
   materials across chunks instead of creating them per rebuild, and limit
   uploads per frame. Time-slicing the construction alone will not remove the
   hitch.
2. **Elaris is already over budget.** Its overhead p95 (18.7 ms, 1,042 draws)
   is past a 60 fps frame before any neighbour is drawn. Phase 1 must not draw
   Elaris's neighbourhood at full detail, or Elaris's draw count comes down
   first.
3. **Corners are cheap today** (2.5–4.4 ms p50) because the area edge cuts the
   view in half. The Phase 1 budget is therefore measured against **mid-area**
   numbers: a four-area corner after Phase 1 must stay within 10% of the same
   area's mid-area p95.
4. **The Phaser 2D side is negligible** (3–23 ms) and needs no work.

**Still to measure on the user's phone.** Open Admin → Diagnostics:

- Stand mid-area in Elaris and in Iron Highlands for ~5 s each, and note
  **3D frame work** and **Frame time**.
- Walk into Verdant Reach and read **3D area rebuild** and the **3D frame work**
  max straight after the cover clears.

### Phase 1: Draw across borders (visual only)

Draw the neighbour areas' terrain, roads, water and static scenery (trees,
rocks, buildings) inside the view radius, read-only from `visitedAreas`, or from
deterministic generation for areas not yet visited. The sim is unchanged:
crossing still loads, but you can now see what's ahead of you.

- Generalise the terrain and vegetation builders to take an `AreaDescriptor` and
  a world offset instead of reading `state.currentArea`.
- Unvisited neighbours render from `createAreaSnapshot`-equivalent generation
  without writing to state, so looking does not count as visiting.

**Done when:** a screenshot at a border shows continuous ground, rivers and
trees on both sides, and frame time at a four-area corner is within the budget.

#### Phase 1 results (2026-11-20)

Status: built and measured on desktop hardware GPU. Phone not measured.

What draws past the border now:

- Ground, water, bridges, rock walls and roads, as before
  ([areaContinuation.ts](src/three/areaContinuation.ts)).
- **New:** the neighbours' trees, stumps, rocks, ore, plants and berry bushes,
  plus settlement building exteriors and Elaris's fence perimeter
  ([areaContinuationScenery.ts](src/three/areaContinuationScenery.ts)).
  Visited neighbours draw their saved nodes, so felled trees show as stumps.
  Unvisited ones use `previewAreaResourceNodes`
  ([areas.ts](src/simulation/areas.ts)), which returns exactly what a first
  visit generates and never writes to state.
- Everything is instanced, one batch per 32-tile chunk so culling works.
  Trees within 24 tiles of the border use full detail; farther trees, and all
  neighbour trees seen from Elaris or in performance mode, use the regional
  silhouette. Batched trees dither away between the camera and the player,
  in place of the per-tree occluder fade.
- Not yet drawn: decorative ground cover (grass and ferns from
  `VegetationStream`), player-built structures in visited neighbours, the
  arena, Elaris's gates and hero dressing, landmarks, and field sites.

Supporting change: [modelLibrary.ts](src/three/modelLibrary.ts) decodes each
shared texture once (45 decodes, down from 117), which roughly halved the time
to load all 34 Quaternius models (about 140 → 70 ms, desktop). Streaming in
Phase 2 will load models during play, so this matters more there.

How it was measured: `tests/perf/area-baseline.perf.ts` now also samples
first person at the corner. `PERF_QUERY=noNeighbourScenery` (a DEV-only URL
flag) turns the new scenery off for an A/B run, and `PERF_LABEL` names the
output file. `tests/perf/border-screenshots.perf.ts` captures overhead and
first-person views at three borders.

**Desktop A/B** (3D frame work p95 ms; triangles):

| Area | Overhead mid p95 off / on | Corner overhead p95 off / on | Corner tris off / on | FP mid tris off / on |
|---|---|---|---|---|
| Elaris | 5.6 / 6.7 | 3.2 / 4.3 | 290k / 290k | 778k / 783k |
| Verdant Reach | 3.8 / 5.3 | 2.7 / 4.1 | 258k / 274k | 461k / 530k |
| Sylvaren | 4.8 / 5.5 | 3.3 / 4.2 | 350k / 367k | 665k / 709k |
| Dusky Forest | 4.2 / 4.6 | 3.0 / 3.6 | 338k / 354k | 623k / 682k |
| Iron Highlands | 3.0 / 3.5 | 2.2 / 2.6 | 253k / 272k | 377k / 419k |

Reading it:

1. **Budget met on desktop.** Every four-area corner stays far below the
   same area's mid-area p95, which is the Phase 1 budget. Overhead mid-area
   triangles are identical with and without the scenery (culling works).
   First person, which sees farther, draws 5–15% more triangles.
2. The "on" run was about 0.5 ms slower everywhere, including the mountain
   area where little was added, so part of the p95 difference is run-to-run
   noise. Treat differences under ~1 ms as noise.
3. A first version used one batch per neighbour strip. It added 40–65% more
   triangles even mid-area, because a strip-sized bounding sphere is never
   culled. Chunked batches fixed that.
4. **The 2026-11-16 baseline is out of date.** Elaris overhead p95 is now
   about 6 ms, against 18.7 ms then, with half the draw calls. The renderer
   changed in between. Re-take Phase 0 on the phone before relying on its
   numbers.

### Phase 2: Chunk streaming replaces `rebuildWorld`

Build the world as 32-tile chunks under per-area groups. Keep a ring of chunks
around the player, build new ones in a time-sliced queue, and retire ones that
leave the radius plus a one-chunk margin.

- `rebuildWorld()` survives only for teleports and world loads.
- An area key change no longer triggers a rebuild. The things it used to clear
  (raider arrows, follower slots, door pivots, town rooms) are keyed by area and
  retired with their chunks instead.
- Reuse `EntityChunkIndex` for entity activation across the warm set.
- Phase 0 showed the hitch is the first draw, not the build. Compile each chunk
  off-screen (`compileAsync`) before it is shown, reuse shared materials, and
  cap new GPU uploads per frame.

**Done when:** walking across a border in a Playwright run leaves
`worldRevision` unchanged and logs no frame above 50 ms.

Phase 2 is built in steps. Each step ships on its own.

1. **Stop crossings recompiling shaders** (done 2026-11-21, below).
2. **Build the destination ahead and swap.** While the player is within about
   20 tiles of a border, build that neighbour's full world into a hidden
   group, a few milliseconds per frame, and compile it. On crossing, swap it
   in and move the camera by the same ±160 units, instead of calling
   `rebuildWorld()`. Keep the old home as the standby for walking back. This
   needs the world-scoped renderer state (town rooms, door pivots,
   occluders, vegetation stream, terrain relief, entity visuals) grouped
   into one swappable object first. The travel cover can then go for
   walking crossings. (Done 2026-11-21, below.)
3. **Chunk streaming** as described above, replacing whole-area builds.
   Re-scoped by measurement (2026-11-21, below): entities and room interiors
   stream by distance first; the ground and terrain mask stay whole-area
   until a phone reading shows they matter.

#### Phase 2 step 1 results (2026-11-21)

What a first visit was waiting on: a CPU profile of Elaris → Sylvaren
(`tests/perf/first-visit-profile.perf.ts`) showed **3.0 s blocked in
`getProgramInfoLog`**, three.js waiting for shader compiles. Building the
area took about 0.3 s. Two causes:

- **The point-light count changed between areas** (Elaris 9, Verdant Reach 3,
  Sylvaren 4). three.js builds the light count into every shader, so each
  change recompiled every material. It also happened mid-play whenever a
  light-carrying object appeared: an equipped staff, a creature's glow.
  Fix: [pointLightPool.ts](src/three/pointLightPool.ts). Scenery creates
  `worldLight()`s, which stay hidden and only describe a light; four fixed
  real lights take the nearest ones each frame. The scene always has six
  point lights (pool, player, room), so lights never trigger a recompile.
- **Precompiling targeted the wrong programs.** `prepare()` compiled against
  the canvas, but normal-quality frames render into the composer's
  half-float target, which needs different programs. Fix:
  `SceneFinish.compileAsync` compiles with the composer's target bound.

After an area change the renderer now loads, uploads and compiles the new
area with `compileAsync` and draws nothing until it is ready (3 s cap). The
travel cover waits for that first frame (`WorldSceneData.areaPresented`, 4 s
cap), so compiling happens behind the cover instead of freezing the first
visible frame.

**Desktop, walking area change** (`transition-breakdown`, `first-visit-cost`):

| | Before | After |
|---|---|---|
| Blocked on shaders, Elaris → Sylvaren | 3,000 ms | 140 ms |
| Cover shown, first visit | 3,000–3,600 ms | ~1,030 ms (the 1 s minimum) |
| Cover shown, revisit | ~1,020 ms | ~1,020 ms |
| Slow frames after the cover lifts | 1.3–1.6 s frame on first visits | none over 40 ms |

The remaining slow frame (up to ~730 ms cold on the first crossing out of
Elaris) is the first draw after preparing, and it happens while the cover is
still up. Steady frame times are unchanged (Elaris overhead p95 5.8 ms,
Verdant Reach 3.6 ms). The four pool lights are always evaluated, which adds
fragment work in areas that used to have one light. That cost is on the GPU
and has not been measured on a phone.

Probes kept in `tests/perf/`: `first-visit-cost.perf.ts` (programs, lights
and slow frames per area change, and which scenery lights are unlit and why)
and `first-visit-profile.perf.ts` (CPU profile summary). Note that Chrome
caches compiled shaders on disk within one Playwright launch, so only the
first test in a run measures cold compiles.

#### Phase 2 step 2 results (2026-11-21)

Walking across a border no longer shows the travel cover or rebuilds the
world. Teleports, respawns and temple doors still take the full load.

How it works:

- **One swappable piece per area.** `WorldSlot` (in
  [Elaris3DRenderer.ts](src/three/Elaris3DRenderer.ts)) holds everything an
  area's world consists of: world, entity and construction roots, town rooms,
  door and gate pivots, occluders, vegetation stream, continuation scenery,
  relief heights, palette, entity visuals and creature rigs. The renderer's old
  fields became accessors onto the drawn slot, so the rest of the file is
  unchanged. Raiders, workers, followers, strikes and arrows stay
  renderer-wide and are cleared on any area change, as the simulation does.
- **Built ahead in slices.** Within 24 tiles of a border (`BUILD_AHEAD_TILES`),
  the neighbour's slot is built at most 4 ms per frame
  (`BUILD_AHEAD_BUDGET_MS`). The build is now one generator,
  `buildWorldSteps`, which a teleport runs to completion. Terrain relief,
  ground geometry, the ground texture, continuation strips, the terrain mask,
  town buildings, walk-in rooms (`TownRoom.construction`) and entity sync all
  yield partway. The slot is then dressed with relief, its textures uploaded
  and its shaders compiled, one piece of the world per call within the same
  budget. Compiling a whole area in one call blocked a frame for about 45 ms.
- **The neighbour's state without visiting it.** Build code reads
  `this.state`. While a slot builds, that is a proxy over the live state which
  answers with `previewAreaActivation` ([areas.ts](src/simulation/areas.ts)):
  exactly what entering the area would load, read-only and unit-tested against
  a real visit. It also shifts the player into the neighbour's coordinates and
  exposes the area being left as visited. After the swap the proxy forwards to
  the live state, so objects that kept it keep working.
- **The swap.** WorldScene asks `renderer3d.canSwapTo(key)` after a walking
  crossing (`WorldSceneData.seamlessArea`). If the slot is ready it skips the
  cover, rebuilds its Phaser-side indexes, shows the area name as feedback and
  saves 260 ms later. The renderer then swaps the slot in on the same tick. It
  moves the camera, camera target, travel anchor, particles and motion tracks
  by one area width (`MotionTracker.shiftOrigin`), so nothing jumps. Entity
  visuals reconcile against the live area (only changed ones rebuild).
- **Walking back is free.** The old area stays as the spare. It is released
  once the player is more than 48 tiles from its border, so two whole areas
  are only resident near a border. Near a corner, the neighbour already
  started is kept unless the other border is clearly nearer.

**Desktop, walking Verdant Reach → Elaris and back** (`walking-crossing.perf.ts`):

| | Before | After |
|---|---|---|
| Travel cover on a walking crossing | 1.0–1.4 s | none |
| World rebuild on crossing | 200–420 ms in one frame | none (`worldRevision` unchanged) |
| Swap cost | — | 1.2–2.0 ms |
| Worst frame at the crossing | — | 33 ms (two vsyncs; Phaser's `rebuildAreaWorld` ~20 ms in Elaris) |
| Worst frame while building ahead | — | 17 ms, none over 33 ms |
| Releasing the kept area | — | worst frame 17 ms |

Teleport loads are unchanged (`transition-breakdown`: Elaris 386 ms, Verdant
Reach 257–334 ms). Unit tests pass; the area, town and travel e2e specs show
only failures that also fail at the previous commit.

Not yet known: phone timings. A build step that takes 17 ms on desktop
could take 50–70 ms on a phone. The slowest steps left are the arena room and
the Elaris terrain-mask finish (about 12–17 ms each). Phone memory near a
border is also unmeasured, since two whole areas are resident there.
`STEP_DEBUG=1` on `walking-crossing.perf.ts` lists the slowest build steps.

#### Phase 2 step 3 results, first increment (2026-11-21)

Measured first (`tests/perf/slot-contents.perf.ts`, desktop): what one area's
world slot holds, by piece.

- **Entity visuals:** 150–240 per area, and 70–80% of them lie more than 48 tiles
  from the area centre. Each wild creature rig builds its own geometry, about
  11 MB per area.
- **Walk-in room interiors:** 16 MB of geometry in Elaris (306 meshes), and
  about 40% of its build-ahead steps, though most are never entered.
- **Ground, terrain mask and continuation strips:** 8–15 MB in a few large
  instanced meshes. Splitting these into chunks saves little, so it waits.

What changed:

- **Entities stream by distance.** Resource nodes, wild creatures, drops,
  containers and pickups get a visual within 56 tiles of the player
  (`ENTITY_STREAM_IN_TILES`); it is released past 72 (`..._OUT_TILES`).
  First person's fog ends at 48 tiles and the overhead frustum reaches less,
  so nothing visible goes missing. Placed buildings (bases) stay always built.
  The entity signature includes the player's and each creature's 8-tile
  cell, so walking re-syncs. The sync is a generator stepped within 3 ms per
  frame (`STREAM_BUDGET_MS`). A sync cancelled partway keeps the old signature
  and runs again. Ground-contact shadows and resource grounding still cover
  every node.
- **Room interiors stream in.** `TownRoom` is created with its build
  deferred. Within 40 tiles (`ROOM_STREAM_TILES`) the nearest unbuilt room is
  built a few props per frame, then compiled, and only then may it show. The
  shell, collision, shelter and "inside" checks never depended on the
  interior.
- **The swap no longer syncs entities in one go:** it starts a streamed
  sync.

**Desktop:**

| | Step 2 | Now |
|---|---|---|
| Entity visuals, standing mid-area (Elaris / Verdant / Sylvaren) | 153 / 216 / 241 | 55 / 78 / 96 |
| Creature-rig geometry, Verdant Reach | 11.9 MB | 2.7 MB |
| Swap cost on a walking crossing | 1.2–2.0 ms | 0.3–0.4 ms |
| Slowest build-ahead step | 17 ms | 12 ms |
| Teleport rebuild (Elaris / Verdant / Sylvaren) | 386 / 257 / 222 ms | 256 / 174 / 151 ms |

The first draw after a teleport (up to ~360 ms in Elaris) is unchanged. It
happens behind the travel cover, as recorded in step 1.

E2E: `town-entrance` "leaving and returning to Elaris" now expects creature
rigs only within the stream radius. The other failures in the entity, room,
combat and first-person specs also fail at the previous commit.

Follow-ups worth measuring on a phone first:

- **Shared creature rig geometry per species.** Each rig still builds its own.
- **Shared room interior geometry.**
- **Chunking the ground and terrain mask,** if memory near a border is still
  high.

### Seamless borders (proposed 2026-11-21; part A built the same day)

The user's report after step 3: crossing still "snaps" the grass, raiders
and cache sites. Screenshots from the same spot on both sides
(`tests/perf/crossing-snap.perf.ts`) show why. Across the border the
renderer draws **stand-ins**, and only the current area is real:

| What snaps | Why |
|---|---|
| Ground colour | The verge always carries the *current* area's grass 16 tiles past the border, so the colour line jumps 16 tiles when "current" changes |
| Grass tufts | Ground cover is only planted inside the current area |
| Trees across the border | Continuation stand-ins; next to Elaris they are low-poly silhouettes (`lightweight`) |
| Caches, field sites, creatures | Only drawn for the current area |
| Sky, fog and ambient tint | Set per area on the swap |
| Raiders | The simulation clears them on an area change (`activateArea`, `raidSettledAreaKeys`) |

**A. Show the real neighbour (presentation, Claude's lane).** The neighbour's
real world is already built ahead (step 2). Draw it at its offset instead of
the stand-ins.

1. **Draw the ready spare slot** at `(dx, dy) × 160`. In each slot, hide the
   three continuation strips (straight and two diagonals) facing the other.
   Each region then has exactly one owner, with no overlap. Each slot keeps
   streaming its entities and vegetation around the player (the neighbour
   through its view). Its creatures stand still until the simulation ticks
   neighbours (Phase 5).
2. **Area-origin uniform** for the four shaders that sample area-local
   textures by world position: meadow (`uGroundOrigin` exists), water depth
   mask, road mask and street softening. A slot drawn at an offset must
   subtract its origin.
3. **Symmetric ground blend.** Each area's ground eases its colour toward the
   neighbour's over 8 tiles inside each border. Every area does the same, so
   the blend is a function of world position and never moves on a swap.
4. **Sky, fog and light** lerp between the two areas' palettes by the
   player's distance to the border (±16 tiles), not on the swap.
5. Later, a **warm set of up to 3** neighbours, so corners stop using stand-ins
   too. Memory near a corner is the risk to measure on a phone first.

Cost: near a border, two areas draw. Entity streaming (step 3) limits each to
nearby visuals, and the ground meshes are a few draws.

**B. Raiders and chasers carry across (simulation, Phases 4–5).** These touch
files Codex edits, so they need a handoff note first. A crossing becomes a home
switch that keeps raiders and the encounter, shifting their coordinates by
±2,560 px. Raids settle by leash distance from their anchor, not when the area
changes. Phase 4 also lets the player walk into the 4-tile margin, so
"current area" stops being something the player can feel.

Handoff for Codex: [raiders-across-borders-handoff.md](raiders-across-borders-handoff.md)
(B1 chasers cross keeping their ids, B2 each area keeps its roamers and guards;
the raid settle rule stays as it is).

B1/B2 landed (2026-11-21): raiders carry across borders and resting roamers/guards persist; B3 (wild creature chasers) skipped.

#### Part A results (2026-11-21)

Built and checked on desktop with `crossing-snap.perf.ts`. Screenshots from the
same spot before and after a crossing now match, overhead and first person:
the same ground colours either side of the border, grass tufts on both sides,
the real trees, both caches, and the same tint.

- The ready spare slot is drawn at its offset (`syncShownNeighbour`), and
  `applyStandIns` hides the facing stand-ins in both slots. After a swap, the
  area just left stays drawn as the neighbour. Its view previews the state the
  simulation saved for it (`previewSlot`), so it never reads the new current
  area. Every slot now reads through a view (`makeView`), including the one a
  full load builds.
- The shown neighbour keeps streaming vegetation and entities around the
  player (`maintainShownNeighbour`). Its lamps join the light pool.
- `areaFrame.origin` (src/three/areaFrame.ts) is the slot origin that the
  meadow, road, water and street shaders subtract.
- Ground noise and turf sample world-wide coordinates (`uAreaCell`), so the
  pattern runs on across a border.
- The old one-sided 16-tile verge is replaced by **border skirts**. Each area
  draws its own ground 8 tiles past every border, half opaque at the border
  (`BORDER_SKIRT_TILES`). A stand-in strip carries the neighbour's skirt over
  the current area's edge, so stand-in and real neighbour look the same. The
  skirts are thin bands, about 90k fewer triangles than the old verge in
  Elaris.
- Sky, fog and ambient light ease toward the neighbour's palette within 16
  tiles of a border (`regionPalette`).
- Build-ahead now starts 40 tiles from a border (was 24), so the real
  neighbour usually replaces the stand-ins before the border is in view. It is
  released at 64 tiles.

**Desktop** (`area-baseline`, compared with the Phase 1 run):

| | Phase 1 | Now |
|---|---|---|
| Overhead frame work p95, corner | 2.6–4.3 ms | 2.1–2.9 ms |
| Overhead frame work p95, mid-area | 3.5–6.7 ms | 1.9–4.4 ms |
| Triangles at a corner, overhead | 272–367k | 403–503k |
| Worst frame at a walking crossing | 33 ms (step 2) | 17 ms |

The extra corner triangles are the real neighbour. That is GPU work, to check
on a phone.

E2E: `area-boundary` now counts neighbour strips by name (the skirts group
sits beside them). Elaris's 1440px view fell from 701k to 645k triangles and
the 390px view is back under its limit. The phone woodland slice now passes
its triangle checks. The remaining failures also fail at the previous commit.

Still open:

- Creatures in the shown neighbour stand still until the player crosses (the
  simulation does not tick them; Phase 5).
- The diagonal area at a corner is still a stand-in (warm set of up to 3,
  item 5).
- Contact shadows and resource grounding cover only the current area's nodes.
- Raiders (part B).

**Should the square areas go?** Recommendation: no. With A and B the squares
are invisible bookkeeping: names, themes, save buckets, raid seeds, the
atlas. Removing them would mean global coordinates in every save and every
system that reads `x`/`y`, for no visible gain over A + B.

### Who builds what (agreed 2026-12-20)

Claude builds everything in this plan: chunk streaming, the home switch, warm
neighbours and the multiplayer interest update. It is engineering work and must
keep today's look exactly. The one exception is the look of the rounded rim
in Phase 3, which ChatGPT paints; Claude builds the terrain rule and a grey
stand-in first. See "Who builds what" in `snow-globe-plan.md` for the handoff
rules.

### Streaming in small chunks (agreed 2026-12-20)

The user asked whether the 7×7 grid limits the game and how the early Grand
Theft Auto games streamed a big world without stutter. Answers of record:

- **Keep the grid as regions.** Names, Heat, field sites, saves, the simulated
  area and multiplayer interest all stay per area, as this plan already
  decided. Only loading moves away from areas.
- **Never load the whole world.** An open world means you never see a load,
  not that everything is loaded. Keep loading only what is within view.
- **What GTA did, and where this game stands:**

  | GTA technique | Here |
  |---|---|
  | Small sectors streamed in a ring around the player | Entities and rooms stream by distance (step 3); the ground still comes a whole area at a time |
  | Loading on a background thread under a fixed memory budget | Build-ahead runs on the main thread in budgeted steps; no Web Workers yet |
  | Short draw distance hidden by fog | Done (48 tiles in first person) |
  | Cheap far-away stand-ins | Partly (continuation trees) |
  | People and cars from fixed pools, created out of view | Done for entities |
  | Only the area around the player is simulated | Done (one live area; warm set in Phase 5) |
  | Everything pre-built on disc, so loading is copying | Missing: terrain, relief, trees and buildings are generated while you play |

- **Next here: finish the deferred terrain chunking from step 3.** Ground,
  terrain mask and relief are built in 32-tile chunks, matching the entity
  chunk index (`entityChunks.ts`). They stream in a ring around the player
  under the shared frame budget (Phase 3 step 2 of `stutter-reduction-plan.md`),
  whatever area each chunk belongs to. Crossing a border then stops being a
  loading event at all, and the build-ahead of a whole neighbour area retires.
  Measure memory at a four-area corner on the phone first, as Risks says.
- **Later, if the phone still hitches:** generate chunks in a Web Worker
  (Phase 6 of `stutter-reduction-plan.md`). Chunk streaming makes that easier,
  because each chunk is a small, self-contained job.

### Phase 3: Edges and labels

- Visible rock or deep-water band along the outer world border in `terrainAt`
  for tiles outside `WORLD_BOUNDS`, rendered like any other terrain.
  **Revised 2026-12-20:** the border follows a square with rounded corners
  (about a 160-tile corner radius), and the band is drawn as the snow globe's
  rim: a lip falling away to a drift floor below the glass. The shape, the
  footprint guard test and the old-save rule are in "Rounded corners" under
  Phase 2 of `snow-globe-plan.md`. Build them here once.
- Replace the area reveal on walking crossings with a short name label.
- The minimap draws across borders. `worldNavigator` and `worldMapPanel` (21
  `WORLD_PX` uses each) convert through the (area, local) → world helper.

**Done when:** no invisible walls remain and the minimap is continuous.

### Phase 4: Seamless home switch in the simulation

- Add `terrainAtWorld(state, areaKey, tileX, tileY)` that resolves tiles past an
  edge into the neighbour area and its buildings. Movement and collision
  (`tileAllows` in [commands.ts](src/simulation/commands.ts)) use it, so the
  player walks into the hysteresis margin without stopping.
- Replace `tryEnterAdjacentArea` with a home switch at the 4-tile margin:
  snapshot, activate, shift the player by ±2,560 px. Raiders, the active
  encounter and followers are carried with the same shift.
- Bump `SAVE_SCHEMA_VERSION` (now 91). A save mid-margin migrates by clamping the
  player back inside the home area.
- All positions stay whole pixels (see `canonicalizeGameState`).

**Done when:** a deterministic sim test walks the player across every border of
Elaris and back, and the state hash matches a replay; a raider chasing the
player follows them across.

### Phase 5: Warm neighbours tick, and area-scoped rules move to regions

- Wild creatures in warm neighbour chunks wander and can aggro across a border.
  Re-home any creature that crosses, the same way as the player.
- Raids: settle by leash distance from the anchor instead of
  `raidSettledAreaKeys` being written on an area change
  ([raids.ts:358](src/simulation/raids.ts:358)). Wave seeds stay keyed by area.
- Tapping a target in a neighbour area resolves its area first. Commands that
  take an entity id gain an optional `areaKey`.
- Rules that keep working because they are about *where something is*, not
  *what is loaded*, and only need checking: death cache
  ([deathCache.ts](src/simulation/deathCache.ts)), arcane storm strikes, field
  sites (`liveAreaSites` already accepts any area key), quest area visits, the
  Elaris fall services, regional identities.

**Done when:** no rule depends on the player having *crossed* a border, only on
which region a thing is in; the existing unit and e2e suites pass (minus the 26
known pre-existing failures).

### Phase 6: Multiplayer interest by warm set

Update [online-multiplayer-plan.md](online-multiplayer-plan.md):

- Interest is each member's warm set, not their current area.
- The server holds live arrays per area, not one flat `resourceNodes`. Members in
  different areas each have their own home area. The shared slice listing in
  that plan currently assumes a single active area, and this resolves it.
- The server ticks the union of members' warm sets; nothing else.

**Done when:** the multiplayer plan's interest section and shared-slice table
reflect this, before its Phase 5 (game server) starts.

## Risks

- **Phone memory at four-area corners.** Mitigation: Phase 0 baseline and the
  Phase 1 budget check before going further.
- **Hidden "current area" assumptions.** About 62 references to `visitedAreas`
  in 15 files, plus many `state.currentArea.key` reads. Phase 5 audits them; most
  are bookkeeping that stays correct with a home area.
- **Co-edited files.** `gameplayHud.ts`, the sim and `buildPlacement.ts` are
  shared with codex. Phases 4–5 need a handoff note before starting.
- **Testing.** The browser pane suspends `requestAnimationFrame`. Border-crossing
  checks run in Playwright on the hardware-GPU config, and screenshots force sim
  state through the DEV-only `__game` handle on the dev server.

## Out of scope

- Making the world bigger or infinite. Bounds stay 7×7.
- Removing area names, themes or the atlas.
- Removing waystone teleports or the respawn load.
- Changing what a save stores. Snapshots stay per area.
