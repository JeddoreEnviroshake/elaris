# The Hollow visual study

The regular [local game](http://localhost:5173/) enables both passes. The [comparison](http://localhost:5173/tmp/hollow/final/index.html) links to the environment and character comparisons. The [practice raid](http://localhost:5173/?hollowRaid=1) is an optional, unsaved encounter. No visual flag is needed to play.

## Scope

The Hollow are an enemy family, so the study covers their Verdant Reach raid and three quest sites. Only the rendering layer changed. The existing drifter and poacher silhouettes, combat state machine, world masks, physical terrain and save data stay in place.

- The approach uses the [river scans](../src/three/riverMaterials/README.md) and the woodland wind, bark and leaf systems. The wet edge uses the existing water depth mask. The water shader already simulates moving reflections of sky and banks. No new water bodies were added.
- Glowstone Cave, Southwatch Vault and Rimegate Bastion use [gate scans](../src/three/gateMaterials/README.md), bevelled paving where built, vertex-painted moss and contact shading, roughness variation for seepage, instanced scree, timber, pooled lights and drifting motes. The brood-bed tracks, survey table and grounding ring identify the three investigation sites. The lighting uses the existing environment and point light budget. There is no screen-space reflection or full-scene ambient occlusion pass.
- All four rigs use original joint-local sculptures and a generated grain texture. Their lower-detail surfaces remain available beyond 17 tiles in Quality and 10 in Performance, with one tile of hysteresis. The attack pose still reads simulation progress. Secondary motion follows stride, breathing and wind-up, with reduced motion supported. The existing non-Hollow residents and wildlife keep their own art.
- All assets are bundled locally. No external image services or runtime downloads were added.

## Reproduce locally

Run Vite on localhost port 5173. The commands below replace the corresponding files under ignored `tmp/hollow/`. Archive earlier results before repeating.

```powershell
Remove-Item Env:QUICK -ErrorAction SilentlyContinue
node scripts/hollow-study.mjs 0 2 paired
node scripts/hollow-report.mjs environment
node scripts/hollow-report.mjs creatures
node scripts/hollow-report.mjs final
node scripts/hollow-smoke.mjs
```

The [untouched capture](http://localhost:5173/tmp/hollow/baseline/results.json) preceded any renderer changes. It used one 180-interval pass. The subsequent paired run has six fresh browser contexts in stage order 0, 1, 2, 2, 1, 0. Stage 0 is the original, 1 adds the environment, and 2 includes the new rigs. Filtering to any two stages gives before, after, after, before. Each pair shares passes with the others. See [all six passes](http://localhost:5173/tmp/hollow/paired/results.json) for camera coordinates and individual samples.

The harness uses GPU Chromium and blocks remote requests and live reload. It stages the practice roster and cover, fixes the simulation tick eight seconds into the raid and takes the four close-ups at 40/48 wind-up progress. The emergence pose is 16 ticks out of the ground. During the six-tile traversal the enemies advance two tiles. Captures show the start of the route. It jumps straight to the dungeon instances. Small ambient variations remain in vegetation, particles, other creatures and the HUD. These timings isolate rendering from AI, pathfinding, quest progression, loading and cold shader compilation.

The protocol follows the [Elaris study](west-gate-study.md). Each stage records 4,680 animation-frame intervals across 13 views, with asynchronous WebGL 2 elapsed queries and disjoint results discarded. FPS is the reciprocal of mean interval. Slow frames exceed 25 ms. Texture counts measure renderer objects rather than memory in bytes. The display caps throughput near 60 Hz. Performance mode separately caps presentation at 30 FPS, so the smoke check counts presented frames instead of animation callbacks.

## Desktop results

Chromium, RTX 5080 Laptop GPU, Quality, 1440 × 900, seed 924273. The initial single baseline pass averaged 59.69 FPS. The table uses the six-pass series for both sides of each comparison.

| Metric | Original | Environment | Complete |
|---|---:|---:|---:|
| FPS | 59.76 | 59.73 | 59.84 |
| Mean frame interval, ms | 16.73 | 16.74 | 16.71 |
| Frame interval p95, ms | 16.80 | 16.80 | 16.80 |
| Intervals over 25 ms | 15 | 17 | 5 |
| Longest interval, ms | 33.50 | 33.70 | 66.60 |
| GPU median, ms | 0.40 | 0.52 | 0.60 |
| GPU p95, ms | 0.80 | 2.96 | 3.57 |
| GPU samples | 4,680 | 4,680 | 4,680 |
| Mean draws | 179.1 | 183.0 | 176.1 |
| Mean triangles | 173,492 | 181,941 | 203,058 |
| Peak recorded textures | 82 | 83 | 84 |
| Wave draws | 314 | 314.5 | 302 |
| Wave triangles | 259,360 | 240,256 | 279,623 |
| Traversal FPS | 59.13 | 59.95 | 59.95 |

The initial Rimegate prototype drew about 298,000 triangles. Simplifying loose stone and removing hidden slab faces cut that to about 197,000, still above the original 146,000. The approach skips a route atlas that has no coverage in Verdant Reach. Cached joint meshes, program warm-up and alternate distance meshes reduce repeated construction and draw overhead. The finished traversal used 308.4 draws and 282,127 triangles, against 321.1 and 263,539 originally.

The two complete passes had two slow survey frames and three slow emergence frames. A 46.4 ms elapsed query coincided with the 66.6 ms emergence interval. The slow frames did not recur in the same view in the other pass. An earlier environment experiment had one 150 ms interval in the Scavenger close-up, absent from the final series. The exact cause is unknown. Pass GPU p95 in order was 0.83, 3.39, 3.38, 3.77, 0.83 and 0.77 ms. GPU time varies substantially even for the same environment. The heavier rendering fits this machine's budget in most frames, but the cap hides the cost and the results cannot establish performance on other GPUs.

The unflagged game was checked before the fall, at Nell in the ruins and after restoring the forge. The same session showed all four upgraded enemies at Southwatch. A short presentation check gave 59.95 FPS at 1440 × 900 in Quality and 29.98 FPS at 910 × 569 in Performance. This was a mode check on one laptop. Physical phones and VRAM use were not measured.

## Verification

The final targeted suite passed 240 tests in 21 files. Five local Playwright checks passed across raid warnings and emergence at desktop and phone viewport sizes, Glowstone maps and reloads, the persistent brood clue and Southwatch treasure. The local comparison check decoded all 39 pairs and dragged the three sliders. The playtest page is separate from saved worlds.

