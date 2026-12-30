# Stutter reduction plan

Planned 2026-12-19. Goal: remove the stutter you feel when moving fast, **without lowering
the look** (same shadows, textures, models and draw distance). Fixes must follow
[No lag features](docs/continuation-notes.md) and the cheap-only realism rule: nothing
here adds GPU work for looks.

## What the measurements say

All numbers were taken on 2026-12-19 on the current tree in first person on the Verdant
Reach road. The phone viewport ran with Chrome's CPU slowed to 3–4×, which roughly
matches a phone's main thread. Tools:

- `tests/perf/frame-phases.perf.ts` (new). It times each part of every frame while
  sprinting and turning.
- `tests/perf/scene-census.perf.ts` (new). It counts objects, draw calls and materials.
- `tests/perf/walking-saves.perf.ts`, which now has `SPRINT=1` and `TURN=1`.

| Finding | Evidence |
|---|---|
| **The main scene render's fixed cost is the bulk of a slow frame.** *(Corrected 2026-12-19; see Phase 1.)* | At 4× slowdown the main render takes about 5 ms on normal frames and 11 ms on slow ones. It costs about 7–8 ms even at 50–100 draw calls and only about 2 ms more per extra 100. So the per-frame work over the whole scene costs more than drawing. The shadow pass itself is about 3 ms (p50 2.9 ms). |
| ~~Shadow redraws cause the slow frames.~~ | This was wrong. Slow frames looked like shadow frames only because the 30 Hz cadence redraws shadows on whichever frame comes after a 25 ms gap, so a slow frame is nearly always a shadow frame. |
| The game switches between 30 and 60 fps. | At 4× slowdown the median frame was 33 ms with 207 frames over 33 ms. Alternating between 16 ms and 33 ms frames feels like judder, especially when the view sweeps quickly. |
| Terrain relief walks the whole scene every frame. | `dressWorldRelief()` costs 2.1 ms on **every** frame (p95 3 ms) and almost always does nothing. |
| Build-ahead runs past its time budget. | It has a 4 ms budget per frame, but single steps took 7–11 ms, and one took 67 ms. These caused the worst frames: 50–100 ms. |
| The HUD refresh spikes. | `refreshHudNow` takes 7–12 ms when it runs, partly because `progressionGuide.refresh` forces a layout read (`getClientRects`). |
| Most objects recalculate their position every frame. | 1,834 of 2,134 objects on the road (2,165 of 2,521 in town) do this, which makes `updateMatrixWorld` and `traverse` the top JavaScript costs. There are 905–1,173 distinct materials. |
| Already fixed: shader compiles, creature sculpting and autosaves | No shader compiled during the walk, entity-stream steps stayed under 4.4 ms and garbage collection was minor (max 17 ms in 30 s). |

**Not measured yet:** a real phone's GPU. Desktop CPU slowdown says nothing about
fill-rate or shadow cost on the GPU. Phase 0 adds the instrument for that.

A 1.5 s freeze in the traced runs is an artefact of the trace itself (Chrome starting its
profiler on the first key press), not the game.

## Targets

On the phone viewport at 4× CPU slowdown, sprinting and turning for 30 s after a 1 s
settle:

- no frame over 50 ms,
- under 1% of frames over 25 ms,
- p95 frame time of 20 ms or less.

On a real phone, the frame graph from Phase 0 shows no spikes while sprinting across Verdant Reach and through
Elaris.

## Phase 0: a frame graph you can see on the phone

Add a small frame-time strip to Admin → Global Values, or behind `?frames=1`. It shows
the last 5 s of frames and the share over 25 ms and 33 ms, and tags each spike with the
largest phase from Phase 1's list. It also records whether the frame was limited by the
CPU or the GPU, using `EXT_disjoint_timer_query_webgl2` where the phone supports it.

This lets you confirm each phase on your own phone. It also tells us whether the phone
is limited by the CPU, which this plan fixes directly, or by the GPU, which Phase 5
handles.

### Phase 0 as built — 2026-12-19

`src/ui/frameGraph.ts`. Turn it on with `?frames=1` (remembered on that device; `?frames=0` turns it off) or
the Admin "Frame graph" button next to Diagnostics, which also works in the installed app. A 300×98 strip
sits under the minimap and never takes taps. It shows:
- fps, frame p50 / p95 / max, the share over 25 ms and 33 ms, and the graphics mode;
- `CPU x · GPU y ms → verdict`. CPU is the measured phases (simulation, HUD, entity and room streaming,
  build-ahead, neighbour upkeep, relief, the render call). GPU comes from `EXT_disjoint_timer_query_webgl2`
  around the render. The verdict is GPU-bound, CPU-bound or headroom. Without the timer (iPhones), a slow
  frame with little CPU work reads "likely GPU (no timer)";
- `Spikes:` the three worst frames over 25 ms, each named by the phase that took most of it, or "N
  unmeasured" when no phase explains at least half the overrun (garbage collection, the browser, the GPU);
- 5 s of bars, with guides at 60 and 30 fps.

While off it costs nothing. While on it wraps the live renderer's and scene's methods; nothing in the game
calls it. It draws every third frame. Each gap is paired with the work of the frame before it, because the
game's frame runs ahead of the graph's own callback. Check: `tests/perf/frame-graph.perf.ts`. In it, an
80 ms stall injected into the HUD refresh reads "hud 81"; the setting survives a reload; `?frames=0`
removes the strip; no page errors.

## Phase 1: shadows stop costing a frame — tried 2026-12-19, dropped

**Result:** built and measured, then reverted. The cache worked: rebuilds fell to about
one per 5 updates after fixing direction drift, shared-material version bumps and
swaying ferns. But the shadow pass only costs about 3 ms per update at 4× slowdown. The
cache's bookkeeping also costs about 3 ms (finding casters 1 ms, moving casters 1.3 ms,
still-layer parts 0.8 ms), and frames got worse overall, with 708 against 515 frames over
25 ms. The depth copy (`blitFramebuffer`) may also stall on ANGLE/D3D11.
The attempt is saved outside the repo (scratchpad `sunShadowCache.ts.attempt`).
What was learned:
- Plants and berry bushes sway the whole object by ±1.4° each frame
  (`updateAmbientMotion`), so they count as moving casters. Their sway moves a shadow by
  less than one shadow pixel.
- Ferns share one material, and every streamed plant bumps its `version`.
- Near-detail tree models swap in as the player approaches.

Items 2 and 3 below were never tried. They would only save part of the 3 ms shadow pass.

The original idea:

The sun's shadow follows the player in a 48 × 48 tile box. Right now every redraw draws
every caster: trees, rocks, buildings, grass tufts and creatures.

1. **Cache static shadows; redraw only moving things.** Render static scenery casters
   into a cached shadow depth texture. Do this only when the shadow box recentres, which
   should happen in larger steps (for example every 6 tiles) inside a slightly larger
   box, or when the sun turns noticeably.
   Each 30 Hz update then copies the cache in one cheap full-screen pass and draws only
   moving casters on top: the player, creatures, raiders, townsfolk and swinging gates.
   This hooks Three's `shadowMap.render`, and `ShadowCadence` in `realismFinish.ts` gains
   a "static dirty" flag.
   The recentring redraw can also be split over two or three frames by drawing half the
   casters each frame into the back cache, then swapping.
2. **Simplified shadow shapes for heavy casters.** Trees, buildings and rocks cast from
   low-poly shadow-only copies, which the shadow camera sees and the main camera
   doesn't. Leaves keep their alpha cut-out. Shadows look the same from the ground.
3. **Tiny things stop casting.** Grass tufts, ferns, small plants and debris stop casting
   shadows. Their contact shadows already ground them.

Check: frame-phases shows `renderWithShadow` close to `renderNoShadow` on most frames.
Screenshot comparison with gate-study at noon and at low sun shows identical shadows.

## Phase 2: remove per-frame waste

1. **Relief dressing on change, not every frame.** Dress objects when they enter the
   world: streamed entity visuals, slot builds, rooms, effects and anything else added
   to the scene. Then stop the per-frame `dressWorldRelief()`. Keep one DEV-only check
   that warns if an undressed mesh is drawn, so nothing slips through. Saves about 2 ms
   on every frame.
2. **Static scenery stops recomputing its matrix.** After building a chunk, set
   `matrixAutoUpdate = false` on static scenery and call `updateMatrix()` once. That covers
   terrain, buildings, chunk batches and placed props. Animated rigs, effects and the
   player keep auto-updating. The `updateMatrixWorld` and `traverse` costs should drop
   by most of their 1.5 ms share.
3. **Share materials where nothing differs per object.** Rocks, plants and town props
   often get their own material copies, so there are about 900–1,100 materials for 170–280 draw calls.
   Share them where nothing differs, so fewer uniform uploads and program switches happen per draw.
   Creatures keep their own materials, because SoftJoints stores each creature's bend in
   them.

### Phase 2 results — 2026-12-19

Sprint walk on the Verdant Reach road (`frame-phases`, phone viewport, `THROTTLE=4`, 30 s):

| | Before Phase 2 | After |
|---|---|---|
| Frames over 25 ms | 313–515 | 43–60 |
| Frames over 33 ms | 142–212 | 11–22 |
| Frame p95 | 33.4 ms | 16.8 ms |
| Relief dress, mean per frame | 1.8–2.4 ms | 0.02 ms |
| Main render with shadows, mean | 7.3–13 ms | 5.0–5.5 ms |

The machine was noisy on some runs, so compare ranges, not single runs.

- **2.1 done.** Relief now dresses only objects attached since the last frame:
  `Object3D.add` and `attach` are recorded in `Elaris3DRenderer.ts` (`reliefAdded`). A
  safety net after each render (`dressDrawnStragglers`) dresses anything drawn without
  relief, such as a material swapped onto a mesh already in the scene. That object is
  flat for one frame, and DEV logs it; the walks logged none. Prepare still dresses the
  whole scene.
- **2.3 done for scenery.** `sharedMaterials.ts`: opted-in batches share one material
  per asset, tint and part. That covers vegetation cells, continuation scenery, entrance
  scenery, bridges, fences, tree batches (one dithered copy per template part) and
  regional ground cover. A shared material's `dispose` does nothing, so releasing one
  batch can't take it from the others. Their owners dispose them for real. Drawn
  materials on the road fell from 269 to 174, and material switches from 214 to 119.
  The town saw less (340 to 305), because its copies are individual props and
  per-building materials. Building modules, paving and forge parts keep their own
  materials, because fades, clipping and street softening change them per object.
- **2.2 not done.** Freezing matrices on static scenery saves at most about 0.7 ms at 4×
  (`updateMatrixWorld` is 13% of the render). The risk is freezing something that later
  moves (doors, sway, civic rises), so it waits for evidence that it's needed. Model
  library content is already frozen.
- **The build-ahead spike traced to one place:** an area's first site layout
  (`areaSites`) builds the area's highland plan (`landforms` → `regionalHighlandPlan`),
  which takes about 36–40 ms at 4×, once per highland area per session.
  `prepareAreaSitesSteps` (an additive generator in `simulation/sites.ts`) now spreads
  the site search over steps before relief starts. The plan itself is still one block;
  splitting it means changing content generation in `content/regionalHighlands.ts`.
- `frame-phases` gained `PROFILE=<function>`. It CPU-samples the walk and lists what ran
  inside that function, including each long stretch ("SPIKES").

## Phase 3: hard frame budgets for background work

1. **Find and split the long build-ahead steps.** Run
   `tests/perf/walking-crossing.perf.ts` with `STEP_DEBUG=1`, and split every step over
   2 ms with more `yield`s. Large generators are the likely culprits: terrain grids,
   relief geometry, river and chunk batches. Today one step can blow through the 4 ms
   budget to 67 ms.
   **Done 2026-12-19.** Probe: `tests/perf/build-ahead-steps.perf.ts` (phone viewport,
   `THROTTLE=4`; `TARGETS=elaris,wild,east,north`, `ORDER=1` lists steps in build order).
   It times every build step and names the renderer and helper methods inside it.

   | Border (at 4×) | Worst step before → after | Steps over 6 ms before → after |
   |---|---|---|
   | Verdant Reach → Elaris | 221 ms → 25 ms | 114 → 22 |
   | Verdant Reach → 1,1 (wild) | 67 ms → 17 ms | 67 → 16 |
   | Verdant Reach → 2,0 (Sylvaren) | 71 ms → 14 ms | — → 8 |
   | Verdant Reach → 1,-1 | — → 16 ms | — → 24 |

   Total build time is unchanged (about 1.4–2.4 s at 4×); the work is just spread thinner.
   What changed, with no visual difference:
   - Finer yields in terrain relief (one row per step, plus the distance passes), the
     woodland surface texture (one row), the ground mesh, the landscape tiles (two rows),
     area continuation, the riverbank, town paths (new generator) and the understory.
   - The gate study (`dressGateway` → `carveGate` / `plantBanks`), the district art and
     the town entrance became generators (`*Steps`), with plain wrappers kept for other
     callers. Elaris's defences, protections, temple, beacon, district art and townsfolk
     each get their own step.
   - `ContinuationScenery.buildSteps` yields per neighbour and per tree chunk.
     `RegionalTrees.batch` no longer clones a throwaway far tree for every entry (about
     36 ms per border; it also leaked cloned materials).
   - `Sculpt.add` converts a plain colour once instead of per vertex and reads flat
     arrays. The gate's ivy and grass pigments reuse colours instead of allocating two
     per vertex.
   - Shop sign lettering: name sizes are measured once at load
     (`warmSignLettering`, behind the load cover), and signs draw on an OffscreenCanvas.
     The first sign measured during build-ahead cost 60–90 ms.

   Left as single steps (14–25 ms at 4×, so about 4–6 ms on a desktop): the forge
   assembly, merging the district art, townsfolk, the water temple, the town defences,
   the ground mesh's normals and one continuation tree chunk. Splitting them further
   means caching sculpted results across builds; do that only if the phone still
   hitches near Elaris.
2. **One shared deadline per frame.** Entity streaming, rooms, build-ahead and
   neighbour upkeep currently each get their own 3–4 ms budget, so together they can
   take 10 ms or more. Give them a single budget that shrinks when the previous frame
   was slow. If background work skips a frame, the world simply streams in a moment
   later.
   **Not built yet (checked 2026-12-20):** `Elaris3DRenderer.ts` still hands entity
   streaming and neighbour upkeep their own `performance.now() + STREAM_BUDGET_MS`
   deadlines. Agreed 2026-12-20 as the next step after the phone reading.

## Phase 4: HUD refresh without spikes

Make `refreshHudNow` change only what differs: compare values before touching the DOM.
Move the progression guide's `getClientRects` read so it reads first and writes after,
or cache its result. Split the refresh across frames by panel (hotbar, gameplay HUD,
guide), so no single frame pays for all of it.
Target: no HUD refresh over 2 ms at 4× slowdown.

### Phase 4 results — 2026-12-19

Probe: `tests/perf/hud-refresh.perf.ts`. It stands on the Verdant Reach road, makes the refresh due each
frame at 4× slowdown, and reports script time, the layout the writes cause, writes per refresh
(MutationObserver), and per-panel time. `MODE=command` times the full refresh a tap runs; `MODE=none` is
the frame's own layout baseline. The A/B runs were back-to-back in one session.

| At 4× | Before | After |
|---|---|---|
| DOM writes per refresh | 154 | 16.5 (mostly real changes: stamina, countdown) |
| Command refresh (script + layout), mean / p95 | 8.0 / 11–12 ms | 4.6–5.0 / 6–8 ms |
| Timed refresh while playing, script p95 / max | ~11 / 13 ms (all in one frame) | 1.9 / 2.2 ms per frame |
| Sprint walk, `refreshHudNow` max | 19 ms | 3.2 ms (menu half max 0.8 ms) |

What changed:
- **The layout read is gone.** The embedded spellbook's `isOpen` used `getClientRects()`, which forced a
  full layout of every DOM write made earlier in the refresh. That was the largest single cost, more than
  the quest guide's. `src/ui/shownInline.ts` answers from inline `display` and `hidden` up the parents,
  which is how the menu shows and hides its pages.
- **Hidden pages skip their rebuild.** The quest log (hundreds of quests, JSON-signed every refresh) and
  the Equipment page (rebuilt on any material count change) only rebuild while showing. Opening a page
  already refreshes it. `rewardsWaiting` (the menu badge) is still counted every time.
- **Compare before writing.** `src/ui/domWrites.ts` (`setText`, `setAttr`, `setDisabled`, `setTitle`,
  `rebuildIfChanged`) is used for the vital and XP bars, recipe cards, attribute rows, the magic and
  action buttons, the build palette prices, filter chips and rune buttons.
- **Two frames for timed refreshes.** `refreshHudIfDue` now runs the on-screen HUD (`refreshHudNow(true)`)
  and leaves the menu pages (`refreshMenusNow`: build palette, bag, blueprints, guides) to the next frame.
  A refresh triggered by a command still runs both halves at once.

Checks: typecheck clean; 2,276 unit tests pass; the equipment, grimoire, menu search, spell mastery,
area spells and inventory e2e specs pass (38), except `equipment.spec.ts:21`, whose second pickup still
says "Bag is full". It fails the same way on a copy without these changes, so it predates this phase.

### Highland plan spike — fixed 2026-12-19

A new mountain area's first `regionalHighlandPlan` took 31–40 ms at 4× in one go, almost all of it the
160×160 tile mask (road, landmark and water checks). Field-site layout reached it through `patchIsClear` →
`wildernessReserved` → `landforms`, so even the steppable site layout paid for it in a single step.
`content/regionalHighlands.ts` now builds the plan in a generator that yields every 8 mask rows and between
placement tries (21 steps, longest 2.4–4.2 ms). `regionalHighlandPlan` drains it, so plans are unchanged.
The relief pre-pass in `terrainRelief.compute` warms each neighbour's plan through
`prepareRegionalHighlandPlanSteps` before laying out its sites. Probe: `tests/perf/highland-plan.perf.ts`.
In the sprint walk the one-shot plan no longer runs (0 ms sampled); the stepped plan did 44 ms of work in
build-ahead with no stretch over 20 ms. The worst build-ahead step on the probed spots is now 12.7 ms
(continuation scenery). 2,276 unit tests pass.

## Phase 5: steady pacing (only if the phone graph calls for it)

If the phone still can't hold 60 fps after Phases 1–4, make the frame rate steady
instead of switching between 30 and 60. Lock to 30 or 40 fps on screens that allow it,
with evenly spaced frames, and smooth motion between them.
If Phase 0 shows the phone is limited by the GPU, add dynamic resolution. The 3D view
drops a little resolution only while frames are slow, with the HUD and hands unchanged,
and recovers when they speed up. Your approval comes first because it slightly softens
the image under load.

## Phase 6: build the world off the main thread (only if the phone still hitches)

Added 2026-12-20, after the user asked how the early Grand Theft Auto games
streamed a large world without stutter. Their key advantage: everything was
pre-built on disc and loaded on a background thread, so loading was copying.
This game generates terrain, relief, trees and buildings **while you play, on
the same thread that draws the frame**. Slicing that work finer (Phase 3.1)
hides the cost; moving it off the main thread removes it.

- Generate each 32-tile ground chunk (see "Streaming in small chunks" in
  `open-world-plan.md`) in a Web Worker. Terrain, relief and vegetation layout
  are pure functions of the world seed and the area (`terrainAt`,
  `geographyInfluence`, relief and tree placement), so they can run there.
- The worker returns plain typed arrays (positions, normals, colours, indices,
  instance matrices) as transferable buffers. The main thread only wraps them in
  three.js geometry and uploads them, within the shared frame budget.
- First move the pieces that measure slowest in `build-ahead-steps.perf.ts`:
  terrain relief, the ground mesh and its normals, and continuation tree chunks.
- Keep the simulation on the main thread. Only presentation work moves.
- Risk: any helper the worker needs must not import three.js scene objects or
  DOM code. Check the import graph before moving each piece.

**Done when:** a walking crossing and a sprint across Verdant Reach show no
build step on the main thread over 2 ms at 4×, with the frame graph unchanged
otherwise.

## Phase 7: reuse instead of rebuilding

Cheaper than Phase 6, and worth doing whichever way it goes:

- **One geometry per creature species**, shared by every rig of that species
  (an open-world plan follow-up; each rig builds its own today, about 11 MB per
  area before streaming).
- **Shared room interior geometry** for rooms built from the same parts.
- **Fewer materials.** The 2026-12-19 census counted 905–1,173 distinct
  materials. Share materials by key, so that equal settings mean one material.
- **Cache built ground per area** in IndexedDB after the first visit, keyed by
  world seed, area and `CONTENT_VERSION`, so a revisit loads instead of
  regenerating. Measure the storage size on a phone first.

## Who builds what (agreed 2026-12-20)

Claude builds every phase here. None of it may change the look, so it needs no
art pass. Phase 7's material sharing edits art files. Do it while no ChatGPT
art pass is running, and record the touched files in the handoff note. If any
step does turn out to need a visual change, hand that part to ChatGPT using
the rules in "Who builds what" in `snow-globe-plan.md`. The user takes the
phone readings.

## Order and checks

Revised 2026-12-20: (1) the Phase 0 phone reading, (2) Phase 3 step 2, one
shared frame budget, (3) terrain chunk streaming from `open-world-plan.md`,
(4) Phase 7 reuse, (5) Phase 6 workers only if the phone still hitches after
that, (6) Phase 5 pacing only if the phone graph calls for it. The order below
is the earlier one, kept for the record.

Phase 3.1 is done (see above). Revised after Phase 1. Do Phase 3.1 first: build-ahead steps of 48–67 ms are the
largest single hitches you can feel. Next do Phase 2, which cuts the main render's
fixed cost and saves 2 ms on every frame. Then do Phase 4. Phase 0, the phone graph, is
still the only way to tell whether a real phone is limited by the CPU or the GPU.

After each phase, rerun `frame-phases` (phone viewport, `THROTTLE=4`) and record the
results here. Also check `crossing-snap` screenshots and the gate-study views for visual
changes, and run unit tests and typecheck. Phase 5 depends on your phone verdict.
