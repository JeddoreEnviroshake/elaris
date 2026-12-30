# 01 • Verdant Reach (1,0)

[49-section plan](../landscapes-plan.md) · **Complete, live since December 30** · December 30, 2026

## The walk

Travel east from Elaris. First hear grass and see the top of a cream sail between hedges. Let the rail bend away, exposing pasture and the mill in three-quarter view. Keep a quiet stretch before the working yard. From the farm road, see the three existing rooflines separately. From the orchard, see the mill again with the town behind it. The east road changes to broken stone near Briarhold, then falls into Sylvaren shade.

## Steps and handoff

- [x] V0 Identify fixed anchors and measure the current farm view. See below.
- [x] V1 Prototype the windmill off-map in Blender. Checked export, scale, draw groups and triangles.
- [x] V2 Survey real seeds and make a repeatable before/after browser route. Start with the west road at local x 1, 24, 48 and 60, recording actual walkable z, then the existing (79.5,97) view facing north and a reverse walk. Include a full settlement and bare plots. Capture before pictures and paired baseline variation. Inspect the current seed, two alternatives, a saved base and a blocked candidate.
- [x] V3 Test a cheap footprint west of the farm, north or south of the road as terrain permits. Compare two sites. Choose by clear approach, safe blade sweep, unimpeded roads and NPC access. Keep clear of water, sites, caves, spawns and property. Prefer shifting or omitting the mill to changing a save. Test deterministic placement and neighbour agreement before final art.
- [x] V4 Fit mill and sails, distant copy, static fallback and neighbour loading. Test silhouettes into the sun and after dark. No per-frame work for hidden sails. No new first-load asset in Elaris. Measure before enabling.
- [x] V5 Replace local generic detail with irregular strips of young grain, buttercups, a broken rail, a stile and a trough. Frame existing grazing creatures. Reuse water where available, bridge only with matching collision and a dry bypass. Shape low rises only where simulation supports them. Preserve resource readability.
- [x] V6 Add orchard clearing, grain trail and belt discovery. Orin’s optional repair starts the sails. Keep existing farm service, civic stages, death consequences and gradual resident returns intact. See V6 below for ownership and performance measurements.
- [x] V7 Closed December 30 after the computer checks and 15-minute Samsung heat walk. See the final measurements and remaining stress-test caveat below.

## Fixed points and baseline

Orin’s Farm (79.5,80 vicinity) always stands. Hollis and Tamsin have separate civic plots near x 68.5 and 90.5. Preserve all construction stages. [Briarhold Keep](../src/content/dungeons.ts) entrance (132,81), return (132,84). Inspect [town footprints](../src/content/townBuildings.ts) before placement. The three local Blender buildings and renderer changes were already in the worktree. Do not reset them.

PowerShell from project root, in a fresh shell for each run:

```powershell
$env:SHOP='farm'
$env:KINDS='new'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts shop-model
```

Two passes (one per viewport), Quality, CPU ×4, farm visible at (79,87), scene render CPU p50/p95 in ms. Desktop 16.2/21.1, Pixel 7 viewport 10.7/15.7. Farm with door and sign 9 draws and 6,026 triangles. A reference point only. No route or real handset data yet. Playwright’s default transform cache needed access outside the sandbox.

## V1 result

No game files changed by V1.

Regenerate the [mill](../assets-src/blender/verdant-windmill.py) from the project root:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --factory-startup --python-exit-code 1 -P assets-src/blender/verdant-windmill.py -- tmp/verdant-mill --preview
```

Blender 5.3.1 produced tmp/verdant-mill/assembled.blend, preview.png and public/assets/3d/elaris-town/verdant-windmill.glb **under that temporary directory**. The raw exported parts intentionally share an origin. Use assembled.blend for viewing. Preview inspected with packed town colour sheet. Check actual game shading later.

GLB 175,892 bytes. One primitive per part. Use tower (2,506 triangles) plus sails (798), or tower-far (278) plus sails-far (270). Show one pair only. Preserve quantization scale. Seat sails at local (0,8.2,3.55) facing +Z. Rotate around Z. The nearest rotating surface is at z 3.21 vs gallery edge 2.95, so clearance is at least 0.26 tiles. Reserve a 5.9 radius around the hub in the vertical plane. Check the roughly 14-tile total height against trees, camera and builds. The doors are decorative. This asset is outside the production cache and has no loader or gameplay yet.

## V2 • West road survey

The road runs east at z 85, crossing a trail at x 48. [Movement test](../tests/unit/verdantRoute.test.ts) uses stepMovement from x 1 through 24, 48, 60 and 79 and back, with the generated resources and creatures in place. All three seeds passed. Keep the existing [Sunwheel Orchard](../src/content/regions.ts) at (104,68) and its harvest calendar. Use its western edge for the V5 clearing. Check roof and tree occlusion before promising a view all the way back to the mill.

Preliminary 13 × 11 boxes centred at (36,75) north and (36,95) south. All six were ground with no road, wilderness reservation, live field site or creature in the sample. Counts include plant nodes. These boxes are survey aids, not final solid footprints.

| Seed | North | South |
|---|---|---|
| 924273 (default) | 3 nodes | 3 nodes |
| 731 | Empty | Empty |
| 42 | 1 node and 1 container | Empty |

Reproduce from the root in PowerShell:

```powershell
$env:VERDANT_SURVEY='1'
npm.cmd test -- tests/unit/verdantRoute.test.ts --reporter=verbose --silent=false
$env:PASS='v2'
$env:ELARIS_PERF_PORT='5196'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-route
node scripts/verdant-route-summary.mjs v2
```

Use a new PASS per revision. [Browser replay](../tests/perf/verdant-route.perf.ts) writes PNGs and raw samples under tmp/verdant-route/PASS/project. Each filename ends in x and yaw. East 270°, west 90° at z 85. North 0° at (79.5,97). Pitch 5°. Bare plots use zero civic lays with the actual clipped footings. Completed plots have both halls. Keep the real Farm in both.

Four focused tests and two browser projects passed. Synthetic base round-tripped through JSON, current save migration and re-entry. It kept the bed, field cache and two-tile workbench starting just outside the north plot. No player saves used.

Baseline with 4× CPU throttle, 72 PNGs, six replays per row. In each replay the camera advances a tile per frame from x 1 to 79 and back, then holds the farm panorama for 30 frames. Frame interval and scene render CPU show pooled p50/p95. The gap is the largest absolute p50/p95 difference across adjacent unchanged pairs (1–2, 3–4, 5–6). Counts are renderer peaks and end-of-run asset ranges.

| View | Mode | Halls | Frame ms | CPU ms | Max paired CPU gap | >25 ms | Peak draws / triangles | Textures / geometries |
|---|---|---|---|---|---|---|---|---|
| desktop | quality | bare | 16.8/33.4 | 12.7/20.5 | 2.8/4.5 | 48.8% | 297 / 367031 | 97–99 / 222–222 |
| desktop | quality | full | 33.3/49.9 | 14.4/22.9 | 1.8/4.8 | 57.3% | 311 / 371028 | 105–107 / 256–256 |
| desktop | performance | bare | 16.7/33.3 | 10.1/15.8 | 3.5/3.9 | 7.1% | 199 / 268660 | 100–102 / 224–224 |
| desktop | performance | full | 16.7/33.3 | 10.8/17.3 | 3.9/8.0 | 7.1% | 176 / 272563 | 107–108 / 258–258 |
| phone-viewport | quality | bare | 16.7/33.4 | 9.7/16.4 | 2.3/2.7 | 36.2% | 142 / 180902 | 88–89 / 168–169 |
| phone-viewport | quality | full | 16.7/33.4 | 8.3/13.5 | 0.5/3.3 | 16.7% | 159 / 191580 | 93–95 / 186–186 |
| phone-viewport | performance | bare | 16.7/16.7 | 5.8/8.5 | 0.3/1.2 | 0.3% | 79 / 115921 | 87–89 / 161–161 |
| phone-viewport | performance | full | 16.7/16.8 | 6.2/8.9 | 0.3/1.2 | 0.0% | 85 / 112928 | 94–96 / 173–181 |

The desktop Quality full settlement already missed 25 ms on over half the sampled intervals. Desktop CPU p95 varied by up to 8 ms between unchanged runs. Avoid treating small differences as improvements. Repeat paired comparisons on the same machine. The camera replay is a warm stress test, independent of physical movement. It excludes actual border crossings, cold loads, GPU timing and real phone thermals. They remain acceptance work.

## V3 • Mill blockout and site decision

**Prefer north at (32.5,76.5) on seed 924273, rotated −10° about Y from +Z toward Elaris.** This leaves the road open and puts the sail cross against open sky on both desktop and portrait. On portrait the tower touches the left edge. South (39.5,100.5) disappears behind a tree at the right edge. The initial stricter search at (29.5,70.5) and (24.5,97.5) lost both towers on portrait. Allow low plants outside a 4.25-tile harvest radius and keep the full 13 × 11 sweep clear of tall obstacles. No resources removed. The three farm doors, x 48 trail, orchard and dungeon are outside the search strip.

[Plot search](../src/simulation/verdantMill.ts), [temporary shapes](../tests/perf/verdantBlockout.ts), [camera checks](../tests/perf/verdant-blockout.perf.ts). The search moved into the simulation in V4. Six focused tests pass, including matching first-entry and neighbouring previews on 27 seeds, reloaded base overlap and fully blocked strip. Both Playwright profiles and typecheck passed. See tmp/verdant-route/v3/{desktop,phone-viewport}/north-east.png. Regenerate with a fresh server because performance Vite disables watching and a reused server served stale plots during development.

```powershell
$env:ELARIS_PERF_PORT='5196'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-blockout
```

**Original V4 brief.** First use the staged GLB and the shared town material in the test fixture and check silhouette, lighting, ground contact and distance. Then integrate a stable placement shared by preview, collision, build checks and rendering. Keep the expensive survey off the frame loop. Use the northern option first and southern fallback (+190°). Omit if unsafe. Freeze placement before gameplay so harvesting, building, roaming creatures or drops cannot move the mill or trap a player. Check old saves, movement, respawns, jump clearance and NPC paths. Preserve generated resources, structures and progression. Repeat paired benchmarks against unchanged code with fresh ports before enabling. No runtime change or deployment in V2–V3.

## V4 • Windmill integration

The initial split tower and sails gave mixed CPU timings. Use the joined, stopped version until Orin's repair. [Blender source](../assets-src/blender/verdant-windmill.py) retains the separate rotor option. Regenerate the runtime asset in PowerShell:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --factory-startup --python-exit-code 1 -P assets-src/blender/verdant-windmill.py -- tmp/verdant-static --static
Copy-Item -LiteralPath tmp/verdant-static/public/assets/3d/elaris-town/verdant-windmill.glb -Destination public/assets/3d/elaris-town/verdant-windmill.glb -Force
```

The 171,592 byte GLB uses the existing sheet, a single draw at either distance, no extra shadow pass, no frame animation. Near 3,304 triangles, 548 from 22 tiles, empty beyond 65. [Town loader](../src/three/shopModels.ts) loads it for Verdant. [Mill art](../src/three/verdantMillArt.ts) supplies a static one-draw silhouette for unloaded neighbours and file failures. Keep nearby ground cover out of the yard. The decorative door and stationary sails are intentional.

[Site selection](../src/simulation/verdantMill.ts) moved from tests/perf/verdantPlots.ts. [Mill geometry](../src/content/verdantMill.ts) shares the centre and 10° turn. Store tileX and tileY as integers on the area descriptor. Never put the half-tile coordinates in game state, since canonical multiplayer serialization rejects them. Undefined means pending survey, null preserves a blocked site. First entry freezes the plot. Existing local saves already in Verdant protect the player's position on load and import. Other saved areas resolve on their next activation. Preview uses the same search without writing to the save. Neither activation nor rendering deletes objects.

Recheck after changes with the following commands, one performance server at a time, CPU idle. Use a new PASS for each run.

```powershell
$env:ELARIS_PERF_PORT='5197'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-mill walking-crossing
$env:PAIRED='1'
$env:PASS='v4-final'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-route
node scripts/verdant-mill-pairs.mjs v4-final
npm.cmd test -- --maxWorkers=4
npm.cmd run build
```

The early V4 split build compared visibility in the same scene. The static and final tests rebuild each half of an off/on, on/off, off/on sequence. The control removes the mill including the reserved yard, leaving the original vegetation. All timings exclude the rebuild. Quality and Performance use the same ×4 CPU throttle. Visual captures are in tmp/verdant-route/mill. The walking test is desktop only. Physical handset still pending.

### V4 paired results

The final version skips off-camera ground cover cells in Verdant when the mill is present. Bounds include wind and terrain relief. Camera changes and adjacent area origins are covered in the terrain visibility tests. Shadow casters keep their existing behaviour.

Three pairs per row, 561 frame intervals per side. Frame and scene render CPU are pooled median/p95 milliseconds. Paired CPU delta is the median of the three within-pair differences at each percentile. Positive means slower. Slow frames are percentages. Geometry and texture counts include streamed scenery and vary with its arrival.

| View | Mode | Halls | Frame off | Frame on | CPU off | CPU on | Paired CPU delta | >25 ms off/on | Peak draws off/on | Peak triangles off/on | Peak textures off/on | Peak geometries off/on |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| desktop | quality | bare | 16.7/33.4 | 16.7/33.4 | 8.1/14.7 | 7.4/13.0 | -0.35/0.60 | 14.3/10.0 | 286/285 | 348208/348692 | 99/98 | 224/224 |
| desktop | quality | full | 16.7/33.4 | 16.7/33.4 | 7.7/15.5 | 7.5/13.5 | -0.05/-0.80 | 12.3/10.9 | 302/298 | 363752/363414 | 106/106 | 258/258 |
| desktop | performance | bare | 16.7/16.8 | 16.7/16.8 | 5.8/13.3 | 6.0/13.6 | 0.20/0.00 | 2.3/2.5 | 166/167 | 245151/247449 | 100/101 | 226/226 |
| desktop | performance | full | 16.7/16.8 | 16.7/16.8 | 6.1/14.4 | 7.0/14.8 | 0.80/0.40 | 2.9/3.4 | 176/175 | 272561/271089 | 108/108 | 260/260 |
| phone-viewport | quality | bare | 16.7/33.3 | 16.7/33.3 | 5.2/9.3 | 4.9/9.2 | -0.35/-0.20 | 5.3/5.3 | 134/134 | 168131/165235 | 89/88 | 161/161 |
| phone-viewport | quality | full | 16.7/33.4 | 16.7/33.3 | 5.2/9.8 | 4.9/9.4 | -0.30/-0.10 | 7.1/5.3 | 159/158 | 184409/184047 | 96/95 | 181/181 |
| phone-viewport | performance | bare | 16.7/16.8 | 16.7/16.8 | 3.6/15.1 | 3.7/13.3 | 0.10/-1.90 | 2.1/1.6 | 67/69 | 102695/102957 | 89/89 | 163/163 |
| phone-viewport | performance | full | 16.7/16.8 | 16.7/16.8 | 3.8/14.7 | 3.8/13.9 | 0.10/-0.80 | 2.7/3.4 | 84/84 | 110223/110223 | 94/96 | 175/183 |

The original V2 route ran slower even without a mill. Use the same-session comparisons above to judge the change. Production build passed and the precache includes the byte-identical GLB. The renderer requests it once when streaming Verdant and zero times on initial Elaris in the dev test. Offline install adds the 171,592-byte source asset. This does not measure compressed network traffic or the one-time cost of surveying the neighbouring site.

### Full settlement follow-up

The larger desktop Performance median CPU gap prompted eight additional pairs in both viewports. To repeat in a fresh PowerShell session, use the following commands.

```powershell
$env:ELARIS_PERF_PORT='5198'
$env:PAIRED='1'
$env:PASS='v4-long'
$env:VERDANT_PAIRS='8'
$env:VERDANT_CASE='performance-full'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-route
node scripts/verdant-mill-pairs.mjs v4-long desktop performance-full
node scripts/verdant-mill-pairs.mjs v4-long phone-viewport performance-full
```

| View | Mode | Halls | Frame off | Frame on | CPU off | CPU on | Paired CPU delta | >25 ms off/on | Peak draws off/on | Peak triangles off/on | Peak textures off/on | Peak geometries off/on |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| desktop | performance | full | 16.7/16.8 | 16.7/16.8 | 6.1/14.0 | 6.2/13.9 | 0.15/-0.40 | 3.0/3.5 | 174/174 | 271013/270005 | 102/102 | 258/258 |
| phone-viewport | performance | full | 16.7/16.8 | 16.7/16.8 | 3.8/15.2 | 4.0/13.6 | 0.15/-1.65 | 3.3/3.1 | 84/83 | 110219/110107 | 90/90 | 181/181 |

Each side has 1,496 browser animation intervals per viewport. Performance mode renders less often. The desktop rendered 775 scenes on each side, phone viewport 778 off and 776 on. Median browser interval is not an FPS claim. The original 0.9 ms desktop CPU difference fell to 0.1 ms. The phone median increased by 0.2 ms. Render CPU p95 declined on both. Slow intervals increased from 45 to 52 on desktop and fell from 50 to 47 on phone. Keep the desktop slow-frame count on the V5 watch list. These small mixed changes are within earlier run variation, with no clear loss in frame cadence. They do not establish zero cost on all hardware.

**V4 local checkpoint.** Typecheck and production build passed. Unit suite 3,040 passed, 18 skipped. Model and missing-file tests passed on both viewports, including checks of the approach, near view, third person, darkness and far corner. Desktop crossings with neighbours ready peaked at 17 ms both ways. Swap to Elaris took 0.6 ms and back to Verdant 0.3 ms, with no cover or rebuild. Phone walking is skipped by the fixture. Keep physical handset, sustained memory, GPU timing where supported, cold start and transfer checks open for V7. No deployment.

**Original V5 brief.** Start with a before capture of the V4 road approach on the three survey seeds. Replace generic ground cover in existing batches with strips of young grain and buttercups. Frame the bend with broken rail, stile and trough clear of the yard, orchard, resources and walking routes. Check a missing mill and a southern plot. Compare against V4 with the mill present on both sides. PAIRED=1 in the current harness specifically toggles the mill, so adapt the control before measuring V5.

## V5 • Pasture framing

[Before and after fixture](../tests/perf/verdant-pasture.perf.ts) uses seeds 924273, 731 and 42. Look east from (9,85) at 278°, towards the mill from (19,85) at 302° and back from (44,85) at 76° in third person. The V4 captures are in tmp/verdant-route/v5-before. First art review exposed unsupported rail ends and repetitive flower spacing. Added end posts and clustered flowers.

[Pasture generator](../src/three/verdantPasture.ts) bakes five irregular strips, cupped buttercups, a broken low split rail, steps and a filled trough into a single vertex-coloured mesh. [Vegetation stream](../src/three/quaterniusArt.ts) replaces generic scatter in six cells across the road and rebuilds on structural changes. No additional files at runtime. Leave the crossing, animals, water, relief, saves and civic progression unchanged. The road has a dry route already. No new bridge or artificial channel. Mirror the composition for southern mills. Skip occupied footprints and move or omit obstructed props. [Tests](../tests/unit/verdantPasture.test.ts) cover absent and southern plots, geometry budget, resource tiles, structures and lifecycle.

Use a fresh port per Playwright run. PAIRED=pasture keeps the same mill and yard on both sides, disabling pasture replacement in the control via a development-only switch. PAIRED=1 tests the mill alone with the current art.

```powershell
$env:ELARIS_PERF_PORT='5206'
$env:PASS='v5-batched'
$env:PAIRED='pasture'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-route
node scripts/verdant-mill-pairs.mjs v5-batched
$env:ELARIS_PERF_PORT='5205'
$env:PASS='v5-after'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-pasture verdant-mill walking-crossing
npm.cmd test -- --maxWorkers=4
npm.cmd run build
```

### V5 validation checkpoint

The first variant (v5-final) retained generic grass. Desktop Quality with bare plots had more slow frames. Consolidated the remaining grass, used an opaque Lambert material with sky-facing foliage normals, and skipped six cells entirely during streaming. The whole patch stays below 4,000 triangles across the nine seed and mill combinations checked. A blocked rail now passes the broken timber detail to another clear segment. Tested that mesh vertices leave the road and resources clear. The props are low walk-through scenery with no interaction or new obstacles.

The first consolidated comparison (v5-batched) had mixed timings, including desktop Quality bare 69.9% to 73.1% over 25 ms and Performance full 7.5% to 9.1%. Renderer and loading edits appeared in the workspace during a session gap. Preserve those edits. Build and typecheck passed on resumption, offline manifest still has 234 entries and includes the mill. Unit suite 3,058 passed, 18 skipped. One phone fallback test had failed during app entry. The model and failed-download scenarios both passed twice on fresh runs. For the current comparison use port 5208, PASS=v5-current, PAIRED=pasture and VERDANT_PAIRS=4. For updated pasture cameras and crossing use port 5209 and PASS=v5-current.

### V5 before performance follow-up • December 29

Four pairs per case, each version first twice. Off is the V4 verge in the same current build, on is V5. Same mill, road poses, halls, viewport and 4× CPU throttle. The numbers show median/p95 milliseconds. CPU measures scene render work. Browser intervals include callbacks where Performance mode skips a render. Peaks include the rest of the scene. See tmp/verdant-route/v5-current for samples and screenshots.

| View | Mode | Halls | Frame off | Frame on | CPU off | CPU on | Paired CPU delta | >25 ms off/on | Peak draws off/on | Peak triangles off/on | Peak textures off/on | Peak geometries off/on |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| desktop | quality | bare | 16.7/33.4 | 16.7/33.4 | 11.2/15.8 | 11.5/16.1 | 0.17/0.25 | 36.8/37.2 | 289/288 | 350060/349986 | 99/100 | 224/225 |
| desktop | quality | full | 16.7/33.4 | 16.7/33.4 | 10.0/15.5 | 10.5/17.2 | 0.08/0.50 | 27.0/30.6 | 302/302 | 363840/364630 | 108/108 | 258/259 |
| desktop | performance | bare | 16.7/16.7 | 16.7/16.8 | 7.3/10.6 | 7.3/10.9 | -0.00/0.30 | 1.2/0.9 | 167/168 | 248721/251588 | 101/102 | 226/227 |
| desktop | performance | full | 16.7/16.8 | 16.7/16.8 | 7.8/12.1 | 7.7/12.4 | -0.10/0.70 | 2.7/3.7 | 175/175 | 273067/276024 | 107/107 | 260/261 |
| phone-viewport | quality | bare | 16.7/33.3 | 16.7/33.3 | 6.3/9.5 | 6.9/11.1 | 0.72/0.85 | 8.8/12.3 | 133/134 | 166722/168701 | 88/88 | 161/162 |
| phone-viewport | quality | full | 16.7/33.3 | 16.7/33.3 | 6.5/10.5 | 6.6/11.1 | 0.05/0.70 | 9.2/9.9 | 162/162 | 184659/184497 | 96/97 | 181/182 |
| phone-viewport | performance | bare | 16.7/16.8 | 16.7/16.8 | 5.0/8.5 | 4.7/8.3 | -0.45/-0.55 | 0.8/0.8 | 69/69 | 102905/102957 | 89/89 | 163/164 |
| phone-viewport | performance | full | 16.7/16.8 | 16.7/16.8 | 4.9/8.7 | 4.7/8.6 | -0.07/0.15 | 2.3/1.6 | 85/85 | 111176/111176 | 96/96 | 183/184 |

Median browser intervals stayed at 16.7 ms. Over 25 ms rose from 664 to 726 of 5,984 samples per side, 11.1% to 12.1%. Counts fell in 12 pairs, tied in nine and rose in 11. The largest increases were desktop Quality full and phone Quality bare. Both changed direction between runs. Desktop Quality averaged 6.2–6.6 fewer draws and 3,909–4,548 fewer triangles per rendered frame. Performance mode streams less grass to begin with and the persistent batch adds about 1,358–1,909 triangles on average across both viewports. One extra geometry. No new texture files. Do not claim zero cost. The camera and desktop walking checks passed after the renderer changes with no travel cover or world rebuild. Phone walking is skipped by that fixture.

**Previous V5 handoff.** Preserve this local art and compare sustained desktop Quality full and phone Quality bare on stable hardware. Inspect slow-frame counts, GPU timings and the one-time cost of building the patch. Physical phone, cold load and sustained memory checks remain open. For V6 start at the Sunwheel Orchard western edge with the V5 pasture on both sides of the comparison. Keep Orin’s optional repair separate from civic construction and resident returns. No deployment.

### V5 performance follow-up

Stay on V5. The moving route now measures buildPasture independently of the warm replays. The v5-trim pass on port 5210 measures the first strip clipping prototype with six alternating pairs per case. The following revision writes positions, byte colours and signed normals directly to typed buffers and eliminates the post-build scan for strip bounds. The close view fixture tests the Quality full desktop and Quality bare phone viewport separately at (19,85), yaw 302°, pitch −6°. It requests GPU timer queries every fourth render when supported. Preserve concurrent flight and renderer work.

The first prototype benchmark was stopped during the phone pass because it used superseded buffers. Do not count v5-trim as a complete comparison. Current implementation in [verdantPasture.ts](../src/three/verdantPasture.ts) retains a single indexed draw, groups entire plants and props along the road into six-tile strips, and clips the ends of the draw range. Performance trims strips outside a 24-tile viewing margin. Quality uses only the frustum. Neighbour origin and relief are included. Overlapping vegetation cells stay attached on travel, and pasture slots skip out-of-area cells. The V4 control retains the same generic cache change.

Reproduce the packed candidate with the following PowerShell commands, changing ports and PASS names on repeat.

```powershell
$env:VERDANT_PAIRS='4'
$env:ELARIS_PERF_PORT='5211'
$env:PASS='v5-packed'
$env:PAIRED='pasture'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-route verdant-close
node scripts/verdant-mill-pairs.mjs v5-packed
$env:ELARIS_PERF_PORT='5212'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-pasture verdant-mill walking-crossing
$env:ELARIS_PERF_PORT='5213'
$env:PASS='v5-native'
$env:VERDANT_CLOSE_RATE='1'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-close
```

Close data live in tmp/verdant-route/PASS/project/close.json. With an unthrottled CPU the close test times every render. Do not pool those results with throttled samples.

### Packed V5 • road and farm

Same 4× throttle and alternating four pairs per row. V4 control on the left, revised V5 on the right. Frame interval and render CPU columns show median/p95 ms. Setup is excluded. Warm GPU measurements use a separate test. No change to fog, resolution or graphics settings.

| View | Mode | Halls | Frame off | Frame on | CPU off | CPU on | Paired CPU delta | >25 ms off/on | Peak draws off/on | Peak triangles off/on | Peak textures off/on | Peak geometries off/on |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| desktop | quality | bare | 16.7/33.4 | 16.7/33.4 | 10.4/17.4 | 10.5/20.6 | -0.10/-0.95 | 30.3/31.6 | 289/288 | 350060/349582 | 100/100 | 224/225 |
| desktop | quality | full | 16.7/33.4 | 16.7/33.4 | 10.7/18.3 | 10.9/18.2 | 0.18/0.05 | 30.2/32.0 | 302/302 | 361128/364618 | 108/108 | 258/259 |
| desktop | performance | bare | 16.7/16.8 | 16.7/16.8 | 8.2/13.1 | 8.1/14.4 | -0.03/0.90 | 1.5/2.5 | 168/168 | 248719/246939 | 102/102 | 226/227 |
| desktop | performance | full | 16.7/16.8 | 16.7/16.8 | 8.1/14.1 | 8.2/13.3 | 0.03/-0.90 | 3.7/3.5 | 175/175 | 273069/273069 | 107/107 | 260/261 |
| phone-viewport | quality | bare | 16.7/33.3 | 16.7/33.3 | 6.9/11.5 | 6.8/10.6 | -0.18/-0.90 | 11.6/9.9 | 133/135 | 166722/168525 | 88/89 | 161/162 |
| phone-viewport | quality | full | 16.7/33.4 | 16.7/33.4 | 7.7/14.5 | 6.9/12.7 | -0.75/-0.55 | 20.7/14.3 | 162/162 | 184659/184497 | 95/96 | 181/182 |
| phone-viewport | performance | bare | 16.7/16.8 | 16.7/16.8 | 5.0/9.3 | 5.3/9.1 | 0.25/-0.50 | 1.2/0.8 | 69/69 | 102959/102909 | 89/89 | 163/164 |
| phone-viewport | performance | full | 16.7/16.8 | 16.7/16.8 | 5.5/9.7 | 5.3/10.3 | -0.15/0.10 | 2.7/2.7 | 83/85 | 110267/110223 | 95/95 | 183/184 |

Slow intervals off/on 763/727 of 5984 each. Pairs better/equal/worse 14/3/15.
Pasture construction median/p95 milliseconds 6.05/12.10 over 32 builds.

Over 25 ms changed from 12.75% to 12.15% overall. The original v5-current comparison was 11.1% to 12.1% under different machine load. Do not compare the two enabled rates in isolation. The desktop Quality bare count was 227 to 236 (one pair +49, three pairs improved), Quality full 226 to 239. Desktop Performance bare had 1–3 extra slow intervals per pair. Repeat that row on port 5214 with PASS=v5-repeat, VERDANT_CASE=performance-bare, VERDANT_PAIRS=8 and --project=desktop. Performance full improved slightly. On average across the two desktop Quality cases, V5 submits about six fewer draws and 4,100–4,930 fewer triangles per scene. Desktop Performance mode went from roughly 1,400 extra triangles in v5-current to 150–284 extra triangles. One additional geometry remains. Scene construction is measured separately and covers the plot survey and mesh creation for the pasture only.

The latest three-seed camera, real and missing mill, night and walking suite passed seven scenarios. The phone walking test is skipped by design. Current screenshots live in tmp/verdant-route/v5-packed under the two view names. The new unit checks compare every potentially visible triangle against the submitted range during camera turns, across origins and when switching mode. They also check cache continuity and patch release after construction.

### Sustained view beside the rail

[Close-view test](../tests/perf/verdant-close.perf.ts), four alternating pairs per row, 748 browser intervals on each side. Desktop has the completed halls. Phone viewport has bare plots. Render CPU and WebGL elapsed GPU time are median/p95 milliseconds. The GL queries enclose finish.render, including gaps while waiting for the CPU to issue draw commands. At 4× throttle the desktop GPU query rose while CPU time and slow intervals fell. Check the unthrottled comparison independently. All GPU figures use the computer's GPU.

| View | CPU throttle | Scene CPU V4 | Scene CPU V5 | GPU V4 | GPU V5 | >25 ms V4/V5 |
|---|---|---|---|---|---|---|
| Desktop | 4× | 9.4/14.9 | 9.0/13.3 | 2.68/10.12 | 4.77/11.11 | 235/199 |
| Phone viewport | 4× | 6.0/9.1 | 6.0/10.3 | 2.85/6.57 | 2.54/6.52 | 53/64 |
| Desktop | 1× | 2.0/3.0 | 1.8/2.7 | 0.63/3.68 | 0.39/3.25 | 0/0 |
| Phone viewport | 1× | 1.4/2.1 | 1.3/1.8 | 0.24/0.28 | 0.23/0.26 | 0/0 |

The default-seed camera submits 2,625 pasture triangles in landscape and 2,867 in portrait, in one draw. No steady geometry growth on the V5 side after eight close-view rebuilds. Texture counts changed on both sides as assets arrived. This does not test long-session memory or physical phones.

### Desktop Performance follow-up and handoff

Eight further pairs with bare plots at 4× CPU throttle (v5-repeat) had identical 16.7/16.8 ms median/p95 intervals. Counts above 25 ms were 23 versus 33 of 1,496. Three pairs improved, one tied and four worsened. Two outliers contributed +6 and +5. Paired median CPU delta +0.02 ms, p95 +0.50 ms. At normal CPU speed (v5-native) both had zero slow intervals in 1,496 per side. Frame median/p95 was 16.7/16.7 versus 16.7/16.8 ms. CPU median/p95 was 1.4/2.2 versus 1.3/2.1 ms. Pasture build median/p95 was 1.95/2.20 ms at native speed. Each test used the same V4 control within that run.

```powershell
$env:PAIRED='pasture'
$env:VERDANT_CASE='performance-bare'
$env:VERDANT_PAIRS='8'
$env:ELARIS_PERF_PORT='5214'
$env:PASS='v5-repeat'
$env:VERDANT_ROUTE_RATE='4'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-route --project=desktop
node scripts/verdant-mill-pairs.mjs v5-repeat desktop performance-bare
$env:ELARIS_PERF_PORT='5215'
$env:PASS='v5-native'
$env:VERDANT_ROUTE_RATE='1'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-route --project=desktop
node scripts/verdant-mill-pairs.mjs v5-native desktop performance-bare
```

Typecheck, build and 3,066 unit tests passed, 18 skipped. Offline cache has 234 entries including the mill. No deployment. V6 untouched. The earlier aggregate slow-frame increase did not recur. Normal-speed checks show no sustained slowdown on this machine. Keep the throttled desktop Performance bare outliers explicit. If investigating them next, trace individual frames around x 40–49 heading east and the turn at the farm, with a repeated unchanged control. Physical handset, extended travel memory, heat and cold-load checks remain outstanding. Do not use the viewport as proof of physical handset performance.

## V6 • Sunwheel Orchard and The slipped belt

[Orchard](../src/three/sunwheelOrchard.ts), [quest](../src/simulation/windmillRepair.ts), [ledger](../src/presentation/npcServiceModel.ts), [sails](../src/three/verdantMillArt.ts). The optional job is one regional flag per world, independent of character inventory, orders, civic stages and resident quests. No new currency reward or item. Preserve the existing 80 coins on first discovery. Accept at Orin’s Farm, follow the grain past the Feed Barn plot, walk into the stone ring near (104,68), and return to the ledger. The map shows the current task. Old saves have no job. A missing mill suppresses it. Death, hostility and shop closures still apply. The belt survives interrupted travel and does not drop. Repeated actions cannot award progress twice.

V5 captures are under tmp/verdant-route/v6-before. The [repair walkthrough](../tests/perf/verdant-repair.perf.ts) opens the ledger at the Farm, clicks the two actions and checks automatic pickup and the unchanged mill object on desktop and phone viewport. It positions the player at each stop. The full walk is still a V7 play check. [Quest tests](../tests/unit/windmillRepair.test.ts) cover saves, earlier discovery, interruptions, closed services and duplicate actions. [Mesh checks](../tests/unit/shopModels.test.ts) verify rotor boundaries at both distances. The sails respect reduced motion and use the existing mill draw. Journal → Goals and the regional map show the active objective. In the current simulation the job belongs to the saved world. No networked multiplayer session was tested.

Browser checks passed for the model, missing-file fallback and [orchard views](../tests/perf/verdant-orchard.perf.ts) on seeds 924273, 731 and 42. See tmp/verdant-route/v6-final and v6-repair. Desktop walking crossings with neighbours ready peaked at 17 ms both ways, with 0.6 ms swaps, no rebuild and no cover. The fixture skips phone walking. The full suite passed 3,073 with 18 skipped. After the last trail cache change 106 focused tests passed. Typecheck and production build passed, including 234 offline entries with the mill. No deployment.

### V6 paired route

Four alternating pairs per profile, 4× Chromium CPU slowdown, 187 intervals per run. Off is the V5 trees and stopped mill. On includes two searches and two repaired runs. The camera crosses from the west past the mill and Farm to the orchard and returns, with a final orchard view. Intervals and CPU columns show median/p95 in ms. Slow columns are percentages. The Pixel 7 profile uses the desktop GPU. These are local development builds.

| View | Mode | Halls | Frame off | Frame on | CPU off | CPU on | Paired CPU delta | >25 ms off/on | Peak draws off/on | Peak triangles off/on | Peak textures off/on | Peak geometries off/on |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| desktop | quality | bare | 16.7/33.4 | 16.7/33.4 | 10.0/15.3 | 9.2/14.0 | -1.00/-1.25 | 22.2/16.6 | 288/256 | 364039/364715 | 99/99 | 226/212 |
| desktop | quality | full | 16.7/33.4 | 16.7/33.4 | 10.9/15.8 | 9.9/15.2 | -1.15/-1.65 | 25.7/22.2 | 300/270 | 381827/380379 | 108/108 | 260/246 |
| desktop | performance | bare | 16.7/16.8 | 16.7/16.8 | 7.6/11.0 | 7.3/10.4 | -0.45/-0.95 | 1.3/0.9 | 154/139 | 271606/271926 | 101/101 | 228/214 |
| desktop | performance | full | 16.7/16.8 | 16.7/16.8 | 7.8/13.3 | 7.3/13.3 | -0.45/0.00 | 3.2/2.3 | 166/152 | 283782/284102 | 108/108 | 262/248 |
| phone-viewport | quality | bare | 16.7/33.4 | 16.7/33.3 | 7.6/11.8 | 7.3/11.1 | 0.20/-0.40 | 10.2/10.4 | 169/139 | 197636/197134 | 89/89 | 180/166 |
| phone-viewport | quality | full | 16.7/33.4 | 16.7/33.4 | 8.2/12.9 | 7.8/11.9 | -0.45/-1.00 | 14.8/11.5 | 179/149 | 205548/205330 | 97/97 | 200/186 |
| phone-viewport | performance | bare | 16.7/16.8 | 16.7/16.8 | 7.4/13.6 | 7.1/12.1 | -0.85/-0.55 | 2.5/2.8 | 89/75 | 121698/121474 | 90/90 | 182/168 |
| phone-viewport | performance | full | 16.7/33.3 | 16.7/16.8 | 8.7/14.0 | 8.2/13.7 | -0.28/-0.20 | 7.0/4.9 | 93/78 | 125022/125242 | 97/96 | 202/188 |

Slow intervals off/on 650/536 of 5984 each. Pairs better/equal/worse 20/5/7.

Peak draws fell by 14–32 and peak geometry counts fell by 14 in every profile. Textures stayed level or fell. Triangle peaks changed slightly in both directions. The two bare phone viewport profiles had one and two extra slow frames respectively. The route’s vegetation-only setup counter excludes the previous landmark trees, so use the combined setup check for construction. After this route we cached the standard clearing and belt in CPU memory and reused primitive shapes during assembly. Each area still owns its buffers. Placement and exclusion checks run again when structures change.

```powershell
$env:ELARIS_PERF_PORT='5219'
$env:PASS='v6-paired'
$env:PAIRED='orchard'
$env:VERDANT_PAIRS='4'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-route
node scripts/verdant-mill-pairs.mjs v6-paired
```

### V6 final setup and repeats

The final route fixture times both landmark and vegetation builders together. Repeat with PASS=v6-repeat, a fresh port per run, VERDANT_CASE=quality-bare then performance-bare, and append `--project=phone-viewport` to Playwright. Use `node scripts/verdant-mill-pairs.mjs v6-repeat phone-viewport quality-bare` and likewise for performance-bare. Four pairs each at 4×, V5 → V6.

| Bare phone viewport | Median/p95 frame ms | >25 ms of 748 | Combined setup median/p95 ms |
|---|---|---|---|
| Quality | 16.7/33.4 → 16.7/33.4 | 205 → 195 | 12.25/12.40 → 12.25/14.20 |
| Performance | 16.7/16.8 → 16.7/16.7 | 13 → 5 | 10.55/14.20 → 11.60/13.30 |

No sustained frame regression observed. Slow-frame rates varied substantially across sessions. There is a small setup cost. Run `npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-setup verdant-repair` on a fresh port. Both passed on both viewports. At normal speed the [setup check](../tests/perf/verdant-setup.perf.ts) measured first synchronous construction at 3.50 → 4.20 ms desktop and 3.40 → 4.70 ms phone viewport. Median of ten further rebuilds was 1.80 → 1.85 and 1.60 → 1.80 ms respectively. First construction is a single observation per version and excludes network, shader compilation and asset loading. Recheck on a real handset at V7 along with sustained memory, heat, cold load and walking through the whole quest. V7 remains open.

## V7 • Acceptance, December 29

**Everything this computer can check has passed. The physical phone and heat check is still open**, so V7 is not closed. Nothing was committed or deployed. No phone was connected (`adb devices` was empty).

The old side is commit fdd6746, which has no Verdant work, run from a temporary copy (since removed). The new side is this folder. The GPU is always the computer's.

### Full walk

[verdant-walk](../tests/perf/verdant-walk.perf.ts) starts in Elaris, walks the west road to the Farm, talks to Orin, follows the grain, finds the belt, returns it, passes the turning mill, goes home and comes back. It holds W and turns the view. Nothing moves the player after the start. It passed on desktop and phone viewport in Quality and Performance at normal speed, about a minute each, with no snags, no travel covers and full health. On desktop the finished job also survived a reload. The phone viewport was driven with keys, not touch.

### Frame spikes

Three runs per side at 4× CPU slowdown, order old, new, new, old, old, new. Same path without the job. Totals over the three runs.

| View | Mode | p95 ms old → new | Over 25 ms | Over 50 ms, frames | Worst ms |
|---|---|---|---|---|---|
| desktop | quality | 33.4 → 16.8 | 13.6% → 4.1% | 48 → 41 | 117 → 117 |
| desktop | performance | 16.8 → 16.8 | 1.2% → 0.9% | 45 → 45 | 1983 → 1917 |
| phone viewport | quality | 33.3 → 16.8 | 5.9% → 1.9% | 40 → 33 | 133 → 117 |
| phone viewport | performance | 16.8 → 16.8 | 1.1% → 0.9% | 44 → 47 | 1950 → 2050 |

No profile regressed. What is left is the same on both sides:

- **Performance mode at 4× always shows the travel cover at the Elaris border**, 1.1 to 2 s per crossing. It draws fewer frames, so the neighbour is not built in time. At normal speed there is no cover. This is the biggest remaining hitch on a slow device.
- About 100 ms near x 41 on the road, when the Farm's room is built (`streamTownRooms` 71–90 ms).
- 80–117 ms on the frame after each border crossing.
- At normal speed Performance mode has a few 60–120 ms frames where shaders first compile. Quality at normal speed had no desktop frame over 17 ms in the final run. Phone viewport frames of 200 ms and up in the job runs fall where the test takes screenshots.

### Memory

[verdant-memory](../tests/perf/verdant-memory.perf.ts) crosses the border both ways each lap and makes both areas unload. Old and new leaked equally: about 1 MB of heap, 1.4 textures and 520 vertex array records per lap. Two causes, both fixed here:

- `GeometryUploader` in [uploadAhead.ts](../src/three/uploadAhead.ts) (from the flight work, **so the live game has this leak**) never released its stand-ins for instanced plants. Now it does, without freeing the real mesh's buffers. Covered in uploadAhead.test.ts.
- [townEntrance.ts](../src/three/townEntrance.ts) never freed the forge smoke picture.

After the fix, eight laps grew the heap 0.2 MB per lap, with no vertex arrays left from earlier laps, steady geometry counts and textures at 137 desktop and 125 phone viewport. Growth had not fully stopped, so it is not proven flat over hours.

### Cold start

[verdant-cold-start](../scripts/verdant-cold-start.mjs), production builds, a new browser each time, 4× slowdown, median of five alternating runs. Local server, so download time is not included. Measured before the two memory fixes.

| View | Start | World ready old → new | Gzipped transfer |
|---|---|---|---|
| desktop | New world | 8.65 → 8.59 s | 22.48 → 21.61 MB |
| desktop | Saved in Verdant | 8.22 → 8.16 s | 22.02 → 22.40 MB |
| phone viewport | New world | 8.93 → 8.80 s | 22.48 → 21.61 MB |
| phone viewport | Saved in Verdant | 8.23 → 7.99 s | 22.02 → 22.40 MB |

The offline install grows from 230 to 234 files, about 1.1 MB before compression.

### Checks and commands

Typecheck, production build and 3,073 unit tests passed (18 skipped) after the fixes. The final walk was repeated on the fixed code in both modes at 1× and 4×.

```powershell
$env:ELARIS_PERF_PORT='5401'; npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-walk
$env:ELARIS_PERF_PORT='5402'; $env:LAPS='8'; npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-memory
```

WALK_RATE=4, WALK_QUALITY=performance and WALK_QUEST=0 change the walk. LEAKS=1 lists what survives each lap.

### Phone and heat check, still to do

A plain Wi-Fi address will not work, because making a world needs a secure page. Use a separate Firebase test link (needs the user's OK) or USB with `adb reverse`. Then, with `?frames=1`:

1. Note how long the first load takes.
2. Play The slipped belt from Elaris and back. Note any freeze and where it happened.
3. Keep walking between Elaris and the orchard for 15 minutes. Compare the frame graph at the start and end, and note whether the phone gets hot.

### V7 follow-up • Physical Samsung and border work

A Galaxy SM-S938W connected wirelessly on December 29. The [walk fixture](../tests/perf/verdant-walk.perf.ts) ran in a separate Chrome tab using a new local world and Performance graphics. Chrome's normal Android launch delivered real display callbacks. The remotely created tab had reported visible but did not advance. The development server over wireless debugging reached the world in 34.5 seconds, including menu automation. This is a different test from the production cold start above.

The player walked out of Elaris, accepted Orin’s job, picked up the belt, returned it, passed the mill and came home. The automated controls used keyboard events, steering and menu activation. The phone reached the first repeat lap with the repair saved in game state. The wireless debugging connection dropped during that lap. Battery readings were 16%, 31.8 to 30.1 °C with Android thermal status 0 during the brief samples. This is battery temperature only. **No sustained heat verdict.** The device ran the first shader and room scheduling changes before the final workload split. Repeat the whole walk on the final code. No public deployment or changes to the live save.

For the next authorized handset run, prefer USB. Use a fresh localhost port, a single authorized device, an unlocked screen and Chrome. Close any leftover local test tab first. The fixture requests a screen wake lock, releases the tab at the end and checkpoints each lap plus Android battery and thermal readings to disk. Check both the log and the completed trace. A failed or interrupted run remains pending.

```powershell
adb devices -l
$env:ELARIS_PERF_PORT='5481'
$env:VERDANT_ANDROID_CDP=(adb forward tcp:0 localabstract:chrome_devtools_remote).Trim()
$env:WALK_QUALITY='performance'
$env:WALK_RATE='1'
$env:WALK_QUEST='1'
$env:WALK_MINUTES='15'
$env:PASS='v7-android-final'
adb reverse --no-rebind tcp:5481 tcp:5481
if ($LASTEXITCODE -eq 0) {
  try {
    npx.cmd playwright test -c tests/perf/playwright.perf.config.ts verdant-walk --project=desktop --output=tmp/perf/samsung
  } finally {
    adb reverse --remove tcp:5481
    adb forward --remove "tcp:$env:VERDANT_ANDROID_CDP"
  }
}
Remove-Item Env:VERDANT_ANDROID_CDP,Env:WALK_MINUTES
node scripts/verdant-walk-summary.mjs tmp/verdant-route/v7-android-final/android-performance-1x/rows.json
```

The desktop project selects one worker. With VERDANT_ANDROID_CDP set the actual page is Android Chrome. Compare the first and last three laps using the [summary](../scripts/verdant-walk-summary.mjs), together with heat.ndjson. Desktop-only tests must leave VERDANT_ANDROID_CDP unset.

### V7 follow-up • Shortening the slow-device crossings

On the original V7 Performance walk the 30 FPS presentation limit also throttled construction of the neighbour. Walking now spends up to one skipped draw tick per presentation preparing an already-started neighbour. It targets six milliseconds on that tick and two on the following draw, retaining the original four on displays without a skipped callback. A construction step can overrun its budget. Flight keeps its own schedule. No graphics defaults, camera, simulation or progress changed.

[PerformanceScene](../src/three/performanceScene.ts) warms the same simplified shaders used for drawing, including detached neighbour pieces and approaching rooms. It restores the current scene’s lighting and materials before waiting for linking. [Town rooms](../src/three/townRooms.ts) yield while building residents and patrons, including detailed portraits. Existing synchronous callers still get a complete rig. Tests check material restoration during linking and Orin’s completed pose.

Eight Performance-mode unload laps each in tmp/verdant-route/v7-stream-memory passed on both profiles with the shader changes before the final time split. In the second half, the measured heap slope was +0.17 MB/lap on each side. Geometry and shader counts stayed flat. Desktop textures went from 130 to 131 in laps 5–8. Phone viewport texture count stayed at 120. This short test cannot establish long-term memory stability.

Reproduce in fresh shells using the commands earlier in this section. Set WALK_QUALITY=performance for the memory check. Use WALK_RATE=4 and WALK_QUEST=0 for the stress walk, and WALK_RATE=1 and WALK_QUEST=1 for the real job. Use a different PASS directory per run. Run `node scripts/verdant-walk-summary.mjs` with the desired rows.json paths. Browser callback intervals include ticks without draws. Intervals between scene draws are computed from timestamps where the render hook ran, so they include covered pauses. They are not direct GPU presentation timings.

### December 29 acceptance results after scheduling changes

All four normal-speed walks completed Orin’s job and reloaded with the repaired flag, 100 HP and no travel covers. See tmp/verdant-route/v7-onfoot and v7-onfoot-quality. Performance 3D draw median/p95 was 33.3/33.4 ms on both profiles at its 30 FPS cap. Quality was 16.7/16.7 ms desktop and 16.7/16.8 ms phone viewport. Desktop Performance had four callback intervals above 25 ms (previously 13), phone viewport 18 (previously 27). The phone viewport had 10 long draw gaps per profile near screenshot capture. Use the screenshot-free stress runs for travel comparisons. The last portrait subdivision was added after the normal-speed Performance walk. The final build was exercised by the three screenshot-free repeats.

At 4× CPU slowdown compare the three earlier Verdant runs in v7-pairs/new-2, new-3, new-6 to v7-check-1, -2, -3. These are separate sessions on the same computer, not interleaved. Each group walked the same route three times. Draw intervals use the timestamps of the render calls and allow 0.11 ms rounding at refresh multiples.

| Performance 4× | Desktop before → after | Phone viewport before → after |
|---|---|---|
| Median / p95 draw interval ms | 33.3 / 33.4 → 33.3 / 33.4 | 33.3 / 33.4 → 33.3 / 33.4 |
| p99 draw interval ms | 33.5 → 50.0 | 49.9 → 50.1 |
| Longest draw gap ms, rounded | 2,183 → 100 | 2,333 → 100 |
| Draw gaps over 100 ms | 12 → 0 | 11 → 0 |
| Draw gaps over 50 ms | 33 → 37 | 35 → 47 |
| Browser callbacks over 25 ms | 88/9,325 → 180/9,447 | 85/9,396 → 225/9,355 |
| Callback samples behind cover | 83 → 0 | 78 → 0 |
| Worst room construction ms | 76 → 21 | 78 → 27 |
| Mean route seconds | 57.6 → 54.1 | 58.0 → 54.0 |

**Keep V7 open.** The multi-second freezes disappeared, but the throttled test shows more short delays. This is not a clean zero-regression verdict. Look first at construction work coinciding with presented frames on the west approach and the return to Elaris. Compare the real handset’s sustained draw intervals as well as callbacks and thermal status. Retain the 30 FPS limit, resolution and visibility settings. Do not start Sylvaren yet. The production build and typecheck passed with the windmill in the 234-entry offline cache. No commit or deployment.

### V7 sustained Samsung walk and final checks • December 29–30

This supersedes the earlier "keep V7 open" note on the sustained heat test. Codex stopped at 23:10 on December 29 when its credits ran out, but the phone test it had started kept running and passed at 23:24.

Two late changes are in this build: Performance mode reuses prepared scenery and a smaller light set when compiling, and it starts building the neighbour 56 tiles from the border (`PERFORMANCE_BUILD_AHEAD_TILES`) instead of 40. At 40 tiles the handset paused for about half a second on three returns to Elaris in a row.

**Samsung SM-S938W, Performance mode, 15 minutes of laps after the quest** (tmp/verdant-route/v7-android-56). Development build over wireless debugging, isolated save, automated controls.

| | Quest walk | First 3 laps | Last 3 laps | All 18 laps |
|---|---|---|---|---|
| Median / p95 / p99 draw interval ms | 33.3 / 33.4 / 33.4 | 33.3 / 33.4 / 33.4 | 33.3 / 33.4 / 33.4 | 33.3 / 33.4 / 33.4 |
| Longest draw gap ms | 66.6 | 50.0 | 50.1 | 50.1 |
| Browser callbacks over 25 ms | 16 | 16 | 29 | 100 |
| Travel covers | 0 | 0 | 0 | 0 |

Battery temperature went from 31.7 to 32.1 °C, charge from 98% to 95%, thermal status 0 throughout. Not covered: Quality mode, touch controls, and the production build's first load on the handset.

**Repeated on the final code, December 30**

- 3,077 unit tests passed, 18 skipped. Typecheck and production build passed, 234 offline entries.
- Memory, eight Performance laps: phone viewport passed. Desktop failed the texture limit (0.90 per lap, limit 0.5). An 18-lap desktop run passed at 0.32, with textures at 135 for the last four laps and heap at 59.3 MB. In a LEAKS=1 trace every surviving texture and listed vertex array came from the last lap, so no leak was found. Use 18 laps on desktop, since eight can trip on what happens to be in view.
- Three walks per profile at 4× slowdown (v7-final-1 to -3), against the original V7 and the last run before the 56-tile change:

| Performance 4× | Desktop original → 40 tiles → final | Phone viewport original → 40 tiles → final |
|---|---|---|
| p99 draw interval ms | 33.5 → 50.1 → 50.1 | 49.9 → 50.1 → 50.0 |
| Longest draw gap ms | 2,183 → 117 → 150 | 2,333 → 117 → 250 |
| Draw gaps over 50 ms | 33 → 41 → 45 | 35 → 41 → 37 |
| Draw gaps over 100 ms | 12 → 1 → 5 | 11 → 2 → 3 |
| Browser callbacks over 25 ms | 88 → 167 → 145 | 85 → 131 → 139 |
| Callback samples behind cover | 83 → 0 → 0 | 78 → 0 → 0 |

The eight final gaps over 100 ms fell in one walk per profile, desktop 2 and phone viewport 1. Simulation, HUD and drawing slowed together there and the other walks did not repeat it, which suggests the computer was busy. That was not proven. Short delays do remain at 4×: 56–68 ms draws near x 131 and 145 leaving Elaris and x 37 and 60 on the west road, 36–46 ms construction steps near x 31 going home, and the frames after each border swap. None of these exceeded 50 ms in the Samsung laps.

**Closed December 30 at the user's request.** The final timed run lasted 906.6 seconds with 18 laps, 36 border swaps, no travel covers and no thermal throttling. The test used an isolated save with extended fog damage grace to keep walking through the whiteout. The remaining short delays under 4× CPU slowdown stay documented for future comparisons. The implementation is in bf04266, deployed later that day. Next section is 02 Sylvaren.

One additional 4× walk per computer profile with Performance selected at launch (v7-boot-1) also crossed without cover. Browser callback intervals peaked at 650 ms desktop and 133 ms phone viewport. This separate run reinforces the stress-test caveat. It did not measure the physical Samsung.
