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
