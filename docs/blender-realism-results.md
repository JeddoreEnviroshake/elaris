# Elaris graphics checks

These are local results for the [Blender plan](blender-realism-plan.md). Nothing in this log indicates a live deployment.

## How to read the numbers

Chromium runs on the RTX 5080 Laptop GPU. Desktop Quality renders at 1280 × 720, Performance at 960 × 540. The phone check uses a Pixel 7 viewport and a fourfold CPU slowdown on the same GPU. It cannot measure sustained heat or memory pressure on a phone. Frame intervals refer to presented game frames in the browser test. The 95th percentile describes the slowest one in twenty. The over-50 ms count includes 50.1 ms intervals, even when the extra tenth is rounding. The existing targets are 16.7 ms and 33.3 ms respectively.

For a revision of a model, keep its previous GLB under `tmp/realism/base/<library>`. Use `blender-compare` with `MODEL`, `LIBRARY` and optionally `PART` for isolated costs, then `blender-realism` with separate `PASS` names and the same `VIEWS` for in-game frames. Set `REFERENCE=tmp/realism/base` to serve the earlier files. Alternate original, revision, revision, original. Compare the full scene separately from the isolated mesh. Moving creatures and shadow updates can change which objects get drawn. Keep the screenshots and raw JSON under `tmp/realism/` locally. Repeated loader times are warm, excluding network and compilation. GPU queries on short draws are noisy and can be unavailable.

## Elaris street

The baseline displayed the old stalls and houses on the first visit even when the model downloaded. The original reference here is the actual Blender street after fixing that load order in `bf9f374`. A new world, an area return and a missing file are covered in browser tests.

- Street file 538,856 → 475,240 bytes. Near meshes 6,789 → 6,781 triangles. The intact stalls use 5,203 vertices versus 5,063 before, with four fewer bytes per UV pair. Each row remains a single mesh with one material. The masks occupy the existing terrain texture. Six independent plots respect old construction, restoration stages and district ownership.
- Isolated stalls, 96 pairs of 24 renders. One draw in both versions. Median GPU time 0.0018 ms in both, median batch wall time divided by draws 0.0167 ms in both. Warm median decode 0.7 → 0.6 ms. These small differences are within measurement noise.
- In game, seed 924273, street, produce, close and cart. Two desktop runs per revision, 84 intervals per view per mode. The p95 range was 16.7–16.8 ms in Quality and 33.4 ms in Performance for both. Worst revised frames were 33.3 and 33.5 ms. Neither revision had intervals over 50 ms. Local comparisons are under `street-a1`, `street-b1`, `street-b2`, `street-a2` and `street`.
- Inspected Blender renders, both graphics modes, intact, fallen and repaired streets, third person, distance, dark and missing-file cases. The original night fixture cleared a required save field. It now advances an ordinary threat instead. The saved game format and gameplay are unchanged.
- The throttled phone-sized runs varied. The two revisions each produced 33.3 ms medians in Performance in fresh runs. Some revised p95 readings rose to 50 ms. A second test swapped only the active geometry in the same world every 16 draws, keeping 150 measured intervals per version per view. Median render CPU time in ms was 14.8 → 14.3 in the street, 16.6 → 16.6 at the stall, 13.9 → 13.2 at the cart. The p95 intervals were the same in both versions at 50.1, 66.7 and 50.1 ms respectively. This clears the model comparison, but the slow device target remains open. See `street/phone-viewport/performance-swap.json`.

## Hidden rooms and neighboring scenery

At the grocer, 496 of 2,241 scene objects were inside five invisible rooms. Skip updating those transforms until the room can be seen. In Performance, the same rule applies to scenery outside the camera, with a separate outer switch for the handoff at a border. Quality still includes off-camera shadow casters.

- Compared rendered pixels with scenery culling enabled and disabled in 24 views in town and near the border. All matched. The crossing from Verdant Reach and the return used the prepared neighbor, without a cover or a world rebuild. Worst crossing frame was 33 ms in both directions. Nine browser checks covered room entry, entrances and borders.
- Alternated both changes in the same game on the throttled viewport. The first pass saved 1.9–2.0 ms median CPU time per view, with outliers over 100 ms in the produce view for both versions. In the repeat, median render CPU time in ms was 9.9 → 8.3 in the street, 10.5 → 8.8 at the stall and 9.7 → 7.9 at the cart. Among 360 intervals per version, gaps over 42 ms fell from 42 to 18 and gaps over 50 ms fell from 6 to 2. The revised p95 intervals were 33.4, 50.0 and 33.4 ms respectively. Raw runs are in `both-cost` and `both-repeat`.

## Market

- Gave the two stalls different stock, lowered the canvas between supports, folded its edge, and baked contact onto the two trays and the ground. The entrance is clear in the whole and repaired versions. A test exposed the old solid foundation masking the legs. The new contact patch now fades that foundation toward the middle. Perimeter and resource masks still apply afterward.
- The near mesh went from 9,034 to 9,004 triangles, the file from 755,004 to 669,468 bytes. A long beam needs floating-point UVs here. Comparing 16- and 8-bit paint on the new shape in three WebGL views gave a mean absolute difference of 0.101 per occupied pixel on a 0–255 scale. No occupied pixel averaged more than eight levels of difference.
- A single draw in both versions. Isolated median GPU time was 0.0045 ms for both and warm decode 0.7 ms for both. In the throttled viewport the same-scene swap gave median CPU times of 10.4 → 10.1 and 9.9 → 10.1 ms, the same 50 ms p95 and five gaps over 50 ms in each version. Desktop p95 in the five revised views was 16.7–16.8 ms in Quality and 33.4 ms in Performance. No gaps over 50 ms.
- Checked the near, distant, partial, ruined and rebuilt views, interior and exterior, third person, lamps, both graphics modes and missing GLB. See `facades`, `market-paint` and `market` in the local capture folder.

## Weaponsmith

- Four profiles of forged blades with distinct grips, guards and pommels, a bearded axe, chipped coal and a seamed, riveted hood. The fire itself is separate and still requires Mara. The rack and hearth have a south-facing ground bake. A rebuilt smithy stays cold before her return. All seven browser cases passed, including that transition and a missing model.
- 626,708 → 559,496 bytes. 6,546 → 6,508 near triangles, 602 far and 3,949 ruined. The near shape uses 11,348 vertices instead of 10,861 for sharper edges, but vertex storage fell from 304,108 to 272,352 bytes. Long UV runs can now be divided at existing edges if the repeated sheet still aligns at all three corners of every face. Compared all five meshes with the same art exported at float precision. Positions and triangle order matched. Maximum UV error 0.02342 texel. Mean difference 0.0268 of 255 in three rendered views (`forge-float` and `forge-uv`).
- Seven in-game views × 72 frames per mode. Quality p95 was 16.7–16.8 ms, Performance 33.4 ms. Worst 16.8 and 33.5 ms, no stalls. The separate phone-viewport run under `weaponsmith` coincided with sustained 100% system CPU usage and reached 250 ms p95 even on the old asset. Excluded from the decision.
- On repeat (`forge-quiet`) both assets cost one draw, 0.0039 ms median GPU and 0.6 ms warm decode. In the slower viewport 120 intervals per version at each of three positions gave median render CPU times of 13.5 → 13.6, 11.2 → 11.3 and 13.2 → 13.4 ms. Their p95 CPU times fell from 18.7, 14.9 and 17.3 to 18.6, 14.8 and 16.4 ms. Frame p95 stayed within 0.1 ms of 66.7, 50.1 and 66.7 ms respectively. Gaps over 50 ms fell from 99 to 89 total. The earlier run went the other direction for median CPU. The change is small relative to the spread between runs. The forge street remains expensive on the slower viewport.

## Public workbench

- A steel anvil with a swept horn, square hardy hole and hammer on a braced oak trestle. This is a separate part of the smithy file. It stays in the original two-by-one interaction area even as the forge falls or is rebuilt. The ground beneath it stays dark. The fallback bench still loads if the forge is missing or disabled. The player's own furniture is unchanged.
- Two draws → one per pass, 298 → 296 triangles. The extra part costs 16,224 bytes in the GLB. The normal scene no longer requests the 30,084-byte kit bench, a net saving of 13,860 bytes in raw model files on initial scene load. The offline cache still includes the fallback, so its asset total grows by the 16,224 bytes. The five other forge meshes matched byte for byte.
- Verified in Blender and Chromium, including missing, building, cold, relit and night cases. Five desktop views, p95 16.7–16.8 ms in Quality and 33.4 ms in Performance. Same-page Quality swap, 120 intervals per view per version, zero gaps over 50 ms. Median render CPU time 5.3 → 5.1, 6.3 → 5.9 and 5.9 → 5.6 ms. Throttled Performance swap, 90 intervals each, one fewer median draw in each view. Median CPU time 13.8 → 14.1, 13.9 → 13.5 and 13.5 → 12.7 ms. Total gaps over 50 ms went from 153 to 141, still well over target. See `weaponsmith`, `beforebench` and `bench` locally.

## Walk-in furniture

- At the forge camera a single Performance frame included 34 draws for the tavern room and 27 for the smithy, including people. Furnishings share their room's visibility and shadow switching. Batch the fixed parts into one surface plus fittings and retain their native indices. Keep flames, banners, floating books, sigils, NPCs and hotspots independent. Keep individual culling in open training rings.
- Across six rooms, 46,626 → 21,302 stored vertices, 2,051,544 → 1,030,540 bytes of geometry buffers, same 15,542 triangles. The single-room bounds can submit extra off-screen faces. In the five throttled comparisons the largest increase was 1,208 of 291,330 triangles (0.42%). The two material batches saved 5–20 median draws per view. All five Performance frames matched pixel for pixel. In Quality 4–30 pixels of 921,600 differed per view, with a worst mean channel difference of 0.00025 on the 0–255 scale.
- Same-page comparisons (`furnish-indexed`), 90 intervals per version per view. Throttled median render CPU times in ms were 10.6 → 10.2, 10.6 → 10.1, 9.5 → 9.2, 10.5 → 10.4 and 9.7 → 9.7. Counts over 50 ms were 29 → 16 across all five views. Frame p95 improved from 49.9 to 33.5 ms inside the Market and stayed at 33.4–50.1 ms elsewhere. Desktop Quality p95 16.7–16.8 ms in both versions and no intervals over 50 ms.
- Both crossings between Elaris and Verdant Reach used an already prepared area. Worst frame at the crossing 17 ms each way. The transformed furniture test compares room coordinates, normals, paint and UVs on every triangle of four representative pieces, including nonuniform scale.

## Live forge coals

- The ember bed has a dark crust and bright fissures, still in one draw. The indexed mesh uses 416 vertices and 573 triangles, down from 2,040 vertices and 680 triangles. Its geometry uses under 14 KB. No separate frame-time gain established. The forge still waits for Mara.

## Town metal trial, December 26

- Tested two Quality-only finishes derived from the shared sheet's metal rows in six views. In two close forge views, median GPU times rose from 3.97 to 4.14 and 3.59 to 3.86 ms in the first test. A cheaper variant still rose from 3.65 to 3.81 and 3.60 to 3.76 ms. Kept the original material. Discarded an earlier test where the comparison rig applied the terrain shader twice. The corrected tests check shader errors as well as page exceptions.

## Shared actor export

- All nine wildlife and eight raider models now run through the same Blender export step. Only normals, UVs and weights changed. The original exports were repacked without re-baking. Blender 5.3.1 reproduced all 17 outputs from the originals. The combined GLBs fell from 8,633,232 to 6,861,368 bytes (20.5%). Gzip level 9 fell from 3,757,714 to 3,304,110 bytes locally. Actual network savings depend on hosting. The three attributes across both detail levels use 1,774,940 fewer bytes. This is a buffer count, not a measurement of device memory.
- Compared each model in Chromium before proceeding to the next. Both detail levels kept one draw and identical triangle counts. Across 34 comparisons of three poses apiece, the worst mean RGB difference was 0.076 of 255 per occupied pixel. At most 0.017% differed by more than eight levels on average. Median of the per-mesh median GPU times was 0.007 ms for both versions. Warm decode medians were 6.2 and 6.1 ms. Local pairs and timing data are in `tmp/realism/actors`.
- Compared Three.js skinned positions at eleven points in each of 111 clips, both meshes, 88,747 vertices across the files. Maximum displacement was 0.0000251 tile halfway through the Breaker's windup. Maximum normal error 0.371 degrees. A live Breaker landed its blows at the expected windup frame. A glade stag wandered, attacked and carried a rider. The first-sight checks found zero new programs for Breaker in Performance and stag in Quality.

## Shared ground shadows and visibility

- The old shadow shader projected onto a flat plane even on hills. Each footprint now follows terrain at its four corners. The one draw still uses two triangles per footprint, with four floats instead of sixteen. Instance storage dropped from 65,536 to 16,384 bytes. The same 75% reduction applies to dynamic uploads at equal counts. Wildlife, companions and mounts turn their shadows with the body. Very uneven ground is still approximated by two triangles.
- Compared Elaris and three Verdant Reach views with a staged stag, fox and Tuftle, 60 measured intervals per version per view. Desktop Quality median render CPU 4.0 ms in both versions, frame p95 16.7 to 16.8 ms, worst 16.8 ms and no gaps above 50 ms. The throttled viewport with shadows alone showed 125 to 141 gaps over 50 ms and 83.4 ms p95 in both versions. Local pictures in `tmp/realism/body-shadow`.
- The 96 pooled spell markers sleep between effects. In Performance, skip the transforms of off-camera Blender wildlife during the draw and restore visibility immediately. Normal gameplay, animation and Quality shadow casters keep their existing behavior. In the same four camera positions with naturally populated wildlife, culling alone matched the uncropped render pixel for pixel. The comparison with the old shadows and marker traversal included 3–5 off-camera rigs per view. Throttled median matrix time fell from 2.2 to 2.0 ms and median render CPU from 12.8 to 12.2 ms. Gaps over 50 ms fell from 156 to 139 of 240. Some frames were very slow on this run, with p95 above 130 ms in both versions. See `tmp/realism/visibility`.
- Repeated the staged three-animal route with both changes against the previous shadow shader and full traversal. On the 4× CPU viewport median render CPU was 14.4 to 14.0 ms, with 186 to 167 gaps above 50 ms out of 240. Frame median 66.7 and p95 100 ms for both. Two of four views had slower median CPU times, including 14.3 to 15.4 ms in the last meadow. The busy machine and changing frame times make this inconclusive for FPS. The viewport remains over target. See `tmp/realism/finalcrowd`.
- Batch checks on December 26, 2026 passed with 2,813 active unit tests, 18 skipped, typecheck and production build. All 17 actor files in the build matched and were listed in the service worker. Vite still warns of chunks above 500 KB. No live deployment, real-phone test or network startup timing.

## Regional terrain, grass and ground lighting

### Building the ground

The road painter skips segments outside the distance field. Broad regional trade roads carry two uneven wheel tracks in the existing green channel. The tracks fade before borders. Across 49 cells at two resolutions, all 98 masks kept the same outlines and water data. Changes were confined to increased wear inside the track corridor, with Elaris unchanged. Collision and quest state are independent of these masks.

| Cell | Mask width | Previous median | New median |
| --- | ---: | ---: | ---: |
| Elaris (0,0) | 320 | 47.5 ms | 3.9 ms |
| Verdant Reach (1,0) | 320 | 12.9 ms | 2.6 ms |
| West (-3,0) | 320 | 12.85 ms | 2.5 ms |
| Southeast (1,1) | 160 | 1.75 ms | 0.4 ms |

These are six alternating Chromium measurements per version of mask generation alone. They measure setup work. On a desktop walk from Verdant Reach into Elaris and back, world swaps took 1.0 and 0.6 ms. The worst frame was 17 ms while building ahead, crossing and releasing the old world. Neither crossing showed a travel cover or rebuilt the world.

The Elaris meadow painter reuses noise rows. At 64, 256 and 1024 pixels, the three test canvases matched byte for byte. The 1024 median across four paints per version went from 193.4 to 141.7 ms. The first pair went from 103.7 to 146.1 ms, so cold startup remains uncertain. Other regions skip this colour map entirely. All six Performance views matched exactly. Three of six Quality views matched exactly and the largest difference was three pixels out of 921,600. Repeating the same render also showed occasional single-pixel differences.

### Drawing the world

- Grass now bends apart from a tighter base, with shaded roots and warmer tips. The cutout and transmitted light reuse one texture sample. Each of the two regional scenes checked used one grass geometry for 25 cells, previously 25. Culling, transforms and colours remain per cell. The separate entrance grove retains its own resources. The textured tuft still uses 12 triangles.
- Terrain projection reads three texels per vertex instead of four. A WebGL check of 4,096 points on steep alternating heights, diagonals, borders and clamped edges gave a maximum reported difference of one millionth of a tile from CPU placement. Clipping matched the full framebuffer in town, at the lake and in the north.
- Contact shading deepens the underside of low ledges and eases up on vertical faces with height. It leaves upward-facing ground lit. These changes add no lights, draw calls or render passes.
- Compared grass in four views and ground lighting in five, separately, with 60 desktop intervals per version per view. Both comparisons had 16.7–16.8 ms frame p95 and no gaps above 50 ms. Grass median GPU time moved in both directions. Lighting median GPU time fell in all five views, but GPU p95 rose in two. These short measurements establish no sustained FPS gain.
- With 4× CPU slowdown and a phone viewport, the grass comparison had 17 gaps above 50 ms out of 120 on each side. Lighting had 17 before and 12 after out of 150. This simulation still exceeds the 33.3 ms target. No physical phone test.

Local comparisons are in `tmp/realism/index.html` under Meadow grass, Trade roads and Ground lighting. Raw checks are in `roads-quality.log`, `paint-quality.log`, `sprays/`, `light/`, `terrain-visibility.log` and `land-cross.log` in that directory. The batch passed 2,869 unit tests with 18 skipped, typecheck and the production build. Vite still warns about chunks above 500 kB.
