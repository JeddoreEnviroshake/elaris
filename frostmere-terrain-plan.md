# Frostmere Basin and the terrain overhaul

Phase 1 is playable in development. The remaining phases are proposals. No production region has been assigned.

**First milestone** — Walk out of dark pines onto a bright beach. Across the lake, a broken bridge points to a monastery on an island. A waterfall draws the eye up to a second, much higher landmark, the observatory. Reach a lookout on foot, return with Levitation to cross to the monastery, then open a way home. Make this work on a phone before adding another biome.

### Phase 1 playtest

Use the Vite development server. [Approach](http://localhost:5173/?frostmere=approach) starts on the south path. [Bridge](http://localhost:5173/?frostmere=bridge) starts at the casting point, [island](http://localhost:5173/?frostmere=island) starts beside the bell and [empty](http://localhost:5173/?frostmere=empty) is the performance control. Add `&frames=1` for the frame graph. The fixture has no save controller. Reload to reset it.

- Walk north up the steps. Stop between the gold posts at Y 101. Cast Levitation, move north across the water, then cast again to land on the island. Use **Ring bell** under the tower near X 81, Y 82. Walk south across the new span with no magic.
- For a view across the lake, walk west along the south shore to X 34, then north to Y 74. The stepped lookout rises eight blocks. The summit, waterfall and observatory are scenery. Trees are visual placeholders. The court and landing share a 2.4-block floor for now.
- The prototype skips ordinary world scenery, sites and neighbour streaming. Three opaque instanced batches share one material. Movement reads the same bridge, island and lookout solids as the renderer. The visual test establishes scale and input feasibility. Budget the detailed landscape separately.
- Run `npm.cmd test -- tests/unit/frostmere.test.ts` for movement and recovery. Run `npx.cmd playwright test -c tests/perf/playwright.perf.config.ts frostmere --project=phone-viewport` against a fresh performance server for touch, route measurements and control areas. The performance server disables file watching. Restart it after source changes.

### Development measurements, December 19

Working tree based on `cc1c240`, bundled seed 924273, Chromium Pixel 7 viewport, 4× CPU slowdown, first person. Three 30-second sprint runs between the approach and the pier with direction changes. No recording or graph in these paired samples. Each cell lists the three observations in order.

| Fixture | p95 in ms | Worst frame in ms | Frames above 25 ms |
|---|---|---|---|
| Empty | 16.7 / 16.8 / 16.8 | 66.7 / 50 / 50 | 3 / 3 / 3 |
| Frostmere | 16.7 / 16.8 / 16.7 | 50 / 66.6 / 50.1 | 5 / 3 / 3 |

The p95 and percentage targets passed. The worst-frame target remains open on both fixtures. Run one captured a screenshot just before sprinting. Runs two and three allowed another second to settle after that screenshot. These numbers cover the south approach only. They do not predict a fully populated world or sustained phone GPU performance.

Three consecutive emulated touch crossings passed using the normal cast and action buttons and a joystick drag from the bridge. The fixture starts with 40 MP. Minimum-mana builds, physical-device temperature, interrupted sessions and alternate ability combinations remain unverified. Reload starts a new practice run. [Local crossing recording](tmp/Frostmere-crossing.webm) is stored in the ignored workspace. Set `FROSTMERE_VIDEO=1` to record the touch test again.

[Existing area controls](tests/perf/frostmere-controls.perf.ts) used the same seed and throttling with the frame graph on. The four-second samples recorded p95 / maximum frame times of 83.4 / 250 ms in Elaris, 33.3 / 33.5 ms in Verdant Reach, 33.3 / 50 ms at Silverfall and 16.8 / 33.3 ms in the generated highlands at (-2,-3). These short checks capture different workloads. The existing 30-second Verdant Reach sprint benchmark before implementation measured 50 / 83.3 ms. Investigate town and road spikes separately from the isolated basin.

## 1. Build one basin at the scale of the existing world

Use a single 160 × 160 area for the playable prototype. North is decreasing Y. Dimensions are in tiles horizontally and blocks vertically, measured from lake level. These are layout anchors, not rectangular outlines.

| Place | Approximate X, Y | Height | Purpose |
|---|---|---|---|
| South approach | 78, 147 | 0–2 | Bend through tall pines. Hide the water until the final turn. |
| Crescent beach | 78, 119 | 0 | Frame the monastery against open water with the peak offset behind it. Provide fishing and a dry recovery point. |
| Lake | 81, 83 | 0 | Start with radii 38 × 32. Carve irregular coves and a shallow shelf. Leave a navigable channel around the island. |
| Bridge end | 81, 99 | 1 | Broad, flat casting platform. Broken parapets point at the landing. |
| Monastery landing | 81, 93 | 2.4 | First target is a 1.4-block rise over open water. Keep the approach clear of overhead stone. |
| Island court | 81, 82 | 3–5 | A bell, a lake survey and a mechanism that lowers the bridge from inside. |
| Western trail | 31, 98 → 36, 58 | 2–10 | Switchbacks through boulders and thinning forest. A free overlook reveals the bridge gap from above. |
| Falls and cave | 65, 50 | 0–18 | Water drops into the north cove. A dry side trail reaches a recess behind the spray. |
| Observatory | 112, 42 | 22–26 | A distant dome with a broken approach. Reserve the upper route for the second release. |
| Split summit | 83, 24 | 35–45 | A recognizable notch with a snow shelf. Start with a distant crest above the playable ridge. |

Leave an outer transition strip of roughly 12 tiles. Fit actual entrances, roads and water connections to the chosen neighbours before locking the footprint. Keep a continuous public route around the basin. Test arrivals from every connected edge, including the reverse view from the north. Avoid a mountain that ends in a vertical cut at the region boundary.

**Art review** — Save matching views from the approach, beach, bridge, island looking back, western overlook, falls recess and adjacent region. At phone size the player should be able to point out the next landing, identify the higher destination and recognize the same peak on the return trip. Check both camera modes, low light and fog. Preserve visibility limits in hazardous weather.

## 2. Make height earn the return visit

1. **On foot.** Give the first trip its own payoff. Reach the overlook and find a sketch of the monastery bell and its broken approach. Mark the bridge on discovery. Allow ordinary fishing, boating and exploration of the lower shore. No spell is required to leave.
2. **With basic Levitation.** Let players float from the broken end onto a wide stone lip. Show the intended height with matching worn stone and a hanging banner. Offer a short contextual hint after a failed approach. Ring the bell for a one-time journal entry and an atlas clue to the observatory. Lower a permanent two-way bridge for future visits. Provide a free return interaction inside even if mana is exhausted.
3. **With greater lift, later.** A climbing route reaches a high saddle on foot. Test a final rise around 2.1 blocks to the observatory. Use the existing High, Soar and mastery options. Offer a longer route with intermediate rests earned through the monastery for players who chose other paths. Validate the route before promising a specific spell level.
4. **Future possibilities.** Reserve space for a frozen cave, drowned ruins and a summit sanctuary. Defer new elemental traversal, underwater movement, unrestricted flight and 60–120 block peaks until the smaller basin proves the camera, physics and streaming costs.

### Prove the gate with the real movement code

- Base lift is 1,800 milliblocks at 5 MP/s in [spells.ts](src/content/spells.ts). Use the effective balance from [spellMastery.ts](src/simulation/spellMastery.ts) and [spellPaths.ts](src/content/spellPaths.ts). Keep global spell tuning unchanged. Measure the actual gap from collision edges, including player radius, acceleration, hover settling and safe landing depth.
- Replay walking, sprint jumps, late jumps, Gale, jump plus Gale, boats, dismounts, high-ground approaches, building stairs, clearing and combined abilities. Test casting in midair and repeated casts. Water alone cannot enforce the gate. Shape a sheer shoreline around the court and keep nearby launch points out of unaided range. Allow reaching the lower rocks by boat.
- If a bypass survives, adjust the approach first. If necessary, require Levitation to lift the broken bell mechanism from inside and make that requirement visible. Record this as a change to the intended physical gate before shipping. Never silently disable a working ability.
- Target a landing at least four tiles wide and three deep. Require three consecutive crossings from a standing start on touch with the basic spell, no sprint or precise timing, and at least one payment interval to spare at the minimum intended mana pool. Test early cancellation, empty mana, disconnect, backgrounding and reload over water. Return to valid same-area footing without duplicating rewards.

## 3. Implementation sequence

Each phase ends with the mobile checks in section 4. Keep unfinished work behind a development fixture using an isolated world and disposable save. Never repurpose an existing live region for a test.

### A. Baseline and greybox

- [x] Capture the current build, device settings, seed and repeatable routes for Silverfall, a generated mountain, Verdant Reach and Elaris. Measure the empty fixture and verify the frame graph with `?frames=1`.
- [x] Add [Frostmere geometry](src/content/frostmere.ts), the beach, ridge, bridge ends, court, lookout, recovery anchor and reproducible spawns. The whole area is reserved for practice.
- [x] Connect the fixture through [landscape](src/simulation/landscape.ts), [worldPlatforms](src/simulation/silverfall.ts) and the existing vertical index. Draw plain geometry from those same outlines. Test the crossing, return, failure and overview before sourcing art.
- [x] Record the emulated touch playthrough and frame trace. Check the first-person view with the existing highland fog preset and unchanged camera range.
- [ ] **Exit** — Confirm the reveal and sustained performance on a real phone and investigate frames over 50 ms before expanding the art budget.

### B. Physical terrain and safe placement

- [ ] Follow [Silverfall](src/content/silverfall.ts) for overlapping solids and [faceted landforms](src/content/facetedLandform.ts) for continuous climbs. Use integer milliblocks for simulation, tile coordinates for authored shapes and existing pixel conversions at boundaries. Keep bridge decks and cave roofs separate from the ground so the space underneath remains usable.
- [ ] [TerrainRelief](src/three/terrainRelief.ts) is visual displacement relative to local ground. Mask it out under physical surfaces and blend to ordinary relief at the perimeter. Keep its global range unchanged. Test for double displacement on characters, rocks, water and neighbouring views.
- [ ] Sample the same triangles or height function for walkable meshes and collision. Check diagonal movement at maximum speed against the 320-milliblock step allowance. Split steep sections into switchbacks. Test head clearance, downhill snapping, edge sliding, falling, camera clipping and projectile occlusion above and below the bridge.
- [ ] Reserve only required footprints in terrain, site, resource, vegetation, spawn, construction and clearing checks. Show a placement reason. Leave ordinary dry plots available elsewhere. Keep ground-bound wildlife on valid connected terrain until navigation supports the upper slopes. Check companions, loot, targeting and respawn.
- [ ] **Exit** — Automated samples along trails and joins agree with rendered support within 0.05 block. No visible cracks, hovering feet, hidden steps, stranded entities or blocked edge routes. Repeat after leaving and returning.

### C. Landscape and materials

- [ ] Establish silhouettes first. Use a dark split ridge, pale granite faces, debris fans and an asymmetric snow line. Group pines in sheltered gullies. Leave exposed shoulders sparse. Keep the bell tower legible against water from the overlook.
- [ ] Bake slope, elevation, shelter and shoreline masks into vertex colours or packed data during construction. Blend rock onto steep faces, snow onto upper shelves, scree below cliffs, dark wet sand into pale dry sand and moss under trees. Reuse licensed scans and shared materials. Record sources, licenses and decoded texture costs before adding assets.
- [ ] Reuse [riverLandscape](src/three/riverLandscape.ts) for shallow-to-deep colour and moving highlights. Use a narrow opaque falls core, limited edge spray and a static reduced-motion treatment. Avoid a second scene render for reflections. Test looking through spray from the cave.
- [ ] Use spatially grouped instances for trees and rocks, with detailed clusters near paths. Build a coarse crest from the same ridge profile for [area continuation](src/three/areaContinuation.ts). Match silhouette and fog across the handoff. Keep collision independent of visual detail. Check a fast turn and repeated crossings for popping.
- [ ] **Exit** — Compare fixed views and timings after each layer. Keep only layers that pass the measured budget. Preserve existing graphics settings and visual quality outside Frostmere.

### D. Persistent adventure and world integration

- [ ] Choose the production location after auditing authored regions, roads, temples, dungeons, settlement refuges, seeded sites and existing saves. Prefer a stable authored coordinate with compatible edges. For an occupied or previously modified area, preserve its original geography and use a tested alternate location or defer enabling Frostmere for that world. Persist the resolved location if it varies. Resolve it consistently for maps, neighbours and simulation.
- [ ] Store only durable facts such as discovery, bell completion and bridge state. Derive geometry from the layout version and flags. Update [migrations](src/persistence/migrations.ts), save import/export and version checks as required. Rebuild collision, navigation and visible bridge together when lowered. Test an interrupted save and repeated interaction.
- [ ] Verify existing worlds with buildings, cleared land, stored items, active quests and a player standing inside the proposed footprint. Never delete, relocate or bury property. Exercise offline reload and update from the previous cached build. Keep old saves backed up during testing.
- [ ] Keep Frostmere optional. The bell grants no town restoration. Any future displaced resident follows the [rebuilding plan](elaris-rebuilding-plan.md), including deaths, ghost chapters and independent service restoration. Recheck pre-fall Elaris, Nell at the ruins and Mara's restored forge.
- [ ] **Exit** — A fresh world and migrated worlds complete the round trip with stable atlas directions, no reward duplication and no changes to unrelated progression.

## 4. Mobile performance throughout development

Use the [stutter reduction plan](stutter-reduction-plan.md) as the baseline. The [checkpoint](docs/continuation-notes.md) records a 31–40 ms mountain planning spike before incremental preparation. Preserve that fix. The targets below are acceptance criteria, not measured Frostmere results.

| Measure | Proposed acceptance rule |
|---|---|
| Throttled phone viewport | At 4× CPU, settle 1 second and sprint/turn for 30 seconds. Target p95 ≤20 ms, fewer than 1% of frames over 25 ms and none over 50 ms. Report all three runs per route. |
| Area preparation | Share the existing 4 ms per-frame build-ahead budget across tasks. Measure individual steps and total work. Split any step that consumes the budget by itself. |
| Existing routes | Compare same-session medians against the unmodified control. Investigate >5% p95 regression or any repeatable new hitch. If the control misses an absolute target, track that separately and keep the release gate open. |
| Real phone | Test Performance and Quality separately on the intended phone. Target steady 60 Hz where the control sustains it, with a minimum sustained 30 fps on Performance and no repeatable >50 ms traversal hitches. Record device, browser, refresh rate, power mode and thermal conditions. |
| Memory and loading | After warm-up, cross out and back ten times. Geometry, textures and retained area counts must plateau. No context loss, page reload, missing offline assets or accumulating jobs. Record peak decoded bytes and first-entry time against Silverfall. |

### Measurement loop

1. Run the current probes from PowerShell. Verify hardware acceleration. The existing scripts measure their own routes. Add a Frostmere route fixture to the same harness before claiming basin numbers.

   ```powershell
   $env:THROTTLE = '4'
   npx.cmd playwright test -c tests/perf/playwright.perf.config.ts frame-phases scene-census build-ahead-steps highland-plan --project=phone-viewport
   ```

2. Record cold first entry separately from warm loops. Cover the south reveal at sprint, a full turn over the water, a close pass through spray, the forest switchbacks, a downward view from the ridge, Levitation and landing, bridge lowering and a rapid exit/re-entry. Include an autosave and a camera reversal while the neighbour builds.
3. Save raw timings and paired screenshots under `tmp/perf/frostmere/`. Record revision, seed, route, graphics mode, p50/p95/worst frame, counts over 25/50 ms, longest preparation step, draw calls, triangles, material and texture counts, memory estimates and visible defects. Compare against the preceding phase and the unchanged control. Re-run outliers with the graph off to check instrumentation overhead.
4. On physical hardware, repeat the reveal and worst route after ten minutes of continuous traversal. Check touch precision, orientation changes, app resume and offline launch. CPU throttling cannot establish phone GPU cost or thermal stability. Record missing physical results as pending. Require a real-device pass before public rollout.

### If a phase exceeds budget

- **Entry hitch** — Follow `prepareRegionalHighlandPlanSteps` in [regionalHighlands](src/content/regionalHighlands.ts). Yield between contour rows, mesh chunks, placement batches and uploads. Prioritize collision and coarse ground before decoration. Cancel stale jobs on reversal. Never expose an unloaded edge.
- **Slow turns or dense forest** — Inspect the scene census. Batch static objects by spatial cell and shared material, bound instance counts and reuse existing culling. Avoid per-frame scene walks or independent updates for each tree.
- **Lake or waterfall slows the phone** — Isolate transparency, overdraw and texture bandwidth one layer at a time. Reduce overlapping spray, distant foliage cards and extra material samples first. Keep navigation cues, shoreline shape and landmarks identical across graphics modes.
- **Memory growth** — Audit ownership of buffers, textures, neighbouring areas and caches. Release only area-owned resources on eviction. Retest repeated crossings before adding content.
- **Still over budget** — Keep the last passing phase available. Defer the expensive layer and document the tradeoff. Do not lower global resolution, shadow quality or draw distance to make the basin pass.

## 5. Release order and expansion

| Milestone | Evidence required before moving on |
|---|---|
| Prototype | Greybox beach-to-island round trip, failure recovery, phone trace and screenshots. No live world changes. |
| Frostmere first release | Phases A–D, working bell and bridge, lower trails and cave recess, visible upper destination, migration fixtures and physical phone sign-off. Keep inaccessible future content out of active objectives. |
| Upper mountain | Prove the higher route and alternate ascent, descent shortcut, high-angle culling and long falls. Repeat the complete mobile matrix. |
| Regional rollout | Extract only proven terrain and material helpers. Pilot one forested ridge, then one sandy basin. Test multiple seeds, region seams and persistent property before broadening generation. Preserve Silverfall, Ironwatch, existing temples and authored settlements. |

Before each release run `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, focused Playwright tests for the new routes and the existing movement, construction, magic, save and restoration checks. Record pre-existing failures separately. Keep a feature switch for the new layout during validation. Test disabling it with a player on the island or an upper ledge, recovering to a verified dry approach while retaining progress. Never downgrade a migrated save to roll back artwork.

**Next review** — Check the lake reveal, landing visibility and input timing on physical hardware before committing to mountain mesh density or new textures.
