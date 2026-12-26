# More realistic Elaris on the same frame budget

See [implementation results](blender-realism-results.md) for measurements, test conditions and the remaining phone checks.

Proposal for the Blender town build (`7b9724a`). Keep Elaris's painted woodland colours, recognizable roofs and readable combat. Aim for believable weight, materials and movement at the distance where people play.

**First experiment** — Walk from the Market's produce stall to Mara's forge. Give the stall a sense of weight and make the forge's iron easy to distinguish from its stone. Keep the same camera path, light sources, texture sizes, geometry and draw count. Record the current phone baseline before judging a change.

## How we decide what stays

1. **Compare the same scene.** Fix the build, seed, route, time of day, camera, resolution, crowd and quest state. Change one thing at a time. Alternate original, candidate, candidate, original on a quiet machine. Repeat close results. Compare against the current Blender art. The dev switch `?shopModels=0` goes all the way back to the old buildings.
2. **Measure the slow frames.** On a 60 Hz device aim for 16.7 ms between frames in Quality and a steady 33.3 ms in the existing 30 FPS Performance mode. Record median, 95th percentile, worst gap and counts over 50 ms for equal runs. Use [the frame graph](../src/ui/frameGraph.ts) via Admin or `?frames=1` for spikes and CPU/GPU clues. It counts browser callbacks. Check `renderIntervals` for in-play pacing and time transitions separately. Log GPU time only when available.
3. **Measure the costs players wait for.** Time cold start to control, repeat start and offline readiness separately. Count transfer bytes, draws across passes, triangles, shader programs, textures and geometry. Check memory after a second circuit of the same regions. Repeat on a physical phone after ten minutes of play. A phone-sized desktop window with 4× CPU slowdown only screens for regressions.
4. **Keep the current version if a slowdown repeats.** Reject new stalls, late objects, growing memory on repeat visits, slower first play or a repeatable increase in CPU/GPU time even if average FPS stays capped. If results are noisy, retest. Flag the size of any offline download increase separately.

Use a 30-second town walk, a sprint across the Verdant Reach border in both directions and a busy night raid. Include first and third person, both graphics modes and reduced motion. Save matching stills and a moving comparison to catch sparkling edges, sliding feet and sudden detail changes.

## 1. Make one street look more convincing

| Trial | What the player should see | How to control cost |
|---|---|---|
| Market stall and cart | Soft shade beneath the cart, darker ground where crates sit, clean gaps between the wheels. Fruit sits in its tray. | Export a few broad contact shapes from Blender. Blend into the existing [ground shade mask](../src/three/elarisShade.ts) when a lot changes. At two texels per tile, keep fine shading on the mesh. Reuse the current vertex colours for overlaps and creases. |
| Forge and Market | Dull forged iron, small glints on worn brass, chalky stone and matte cloth. | The [town material](../src/three/shopModels.ts) gives all 18 strips roughness 0.88 and metalness 0. In Quality, identify metal by its own rows in the shared sheet, as the shader already does for glowing glass. Adjust roughness first. Keep one shader and the same texture reads. Measure GPU time. |
| Close-up detail | A frayed hem on the awning, polished wood where hands rub it, soot sheltered under the hood. | Sculpt a detailed source in Blender. Transfer small details into the existing [shared sheets](../assets-src/blender/town-sheet.py) and local vertex paint. Reserve geometry for outlines and visible gaps. [Performance mode](../src/three/performanceScene.ts) uses simpler lighting, so the important detail must survive in colour and shape alone. |

Keep the best part of each trial independently. Avoid baking sunlight, a lit fire or the shadow of a movable object into permanent scenery. Replace overlapping foundation shade to avoid dark halos. Update when a district changes stage or a player's building occupies a lot. Check intact, ruined, partly rebuilt and repaired states, including a cold forge before Mara returns and a lit one afterward. Other districts must keep [their own quest progress](../elaris-rebuilding-plan.md).

## 2. Reduce the cost of animated models

A read-only test of all nine wildlife and eight raider files found 88,747 vertices across both levels of detail. Surface directions, texture coordinates and bone weights currently use 36 bytes per vertex. Keep positions, bones and clips unchanged.

| Encoding for those three attributes | Bytes per vertex | Raw bytes saved across 17 files | Largest sampled shift from bone weights |
|---|---:|---:|---:|
| Current floats | 36 | 0 | 0 |
| **8-bit normals, 16-bit UVs and 16-bit weights** | **16** | **1,774,940** | **0.0000251 tile** |
| 8-bit normals, 16-bit UVs and 8-bit weights | 12 | 2,129,928 | 0.004016 tile |

Start with 16-bit weights. Switching to 8-bit weights would save another 355 KB but increased the largest sampled shift about 160 times. Both peaked during the Breaker's windup. Test that model, Tuftle's ears and the Spitter's swelling throat before extending the export step. Check feet, rider alignment, glow, sharp highlights, seams, distant silhouettes and attack timing in the actual game.

The test packed normals into four bytes including padding, checked that actor UVs fit 0–1 and rounded weights per vertex to sum exactly to 65,535 or 255. It compared skinned positions in Three.js at 11 points in each of 111 clips, including both meshes. Maximum normal direction error was 0.371°. This measures attribute size and sampled deformation. Real transfer, decode, upload, visual quality and frame time still need a browser test. No model files changed.

## 3. Continue the regional buildings

Follow the [building order](../blender-buildings-plan.md) after the phone check. Start with Verdant Reach's Farm, then Stockyards and Feed Barn. Give the Farm a sagging thatch ridge, a prominent hay hoist and a fieldstone base. It always stands, so it only needs near and distant versions.

- The Farm's recorded baseline was 46–48 draws from its door. Target 10 or fewer including shadow, door and sign, at most the original 7,929 triangles and under 700 at distance. Recheck frame time in the whole scene. The Elaris Market previously fell from 36 to 9 draws in its comparison.
- Check loading before scaling up. [World preparation](../src/three/Elaris3DRenderer.ts) waits for all baked actors, props and Elaris shops. Neighbour preparation waits on the model library while regional shops load separately. Test a cold regional save, a slow or missing Farm file, a fast crossing and an offline revisit. Have the building or its fallback ready before first sight. Preserve shader warm-up and [offline coverage](../vite.config.ts).
- If crossings hitch on the CPU, try one shared deadline for streaming, building ahead and maintaining the neighbour. Today their separate allowances can total 10 ms. Measure actual overlap before estimating savings. Prioritize nearby interactions and verify that scenery still arrives in time. Follow the [stutter plan](../stutter-reduction-plan.md).
- If the phone is GPU-limited, measure which views get expensive. Test simpler distant foliage when overlapping leaves dominate, or simpler shadow casters when the shadow pass dominates. Keep the current view distance and image resolution during these trials.

## 4. Choose the next visible improvement

- **People** — Try one named resident at the counter. Sculpt hands, cloth folds and a natural resting pose. Keep gaze, gestures and ghost states. Keep the street crowd in its single instanced draw.
- **Interiors** — Start with the Market counter. Bake contact and wear into repeatable pieces, share geometry and merge only items that appear together. Keep doors and interactive parts independent.
- **Landscape** — Try a small family of uneven tree crowns, exposed roots and rocks along one road. Replace existing instances at the same density. Preserve harvest states and distant silhouettes. Check how much of the screen overlapping foliage draws.

Defer extra real lights, softer live shadows, full-screen effects and larger maps. The previous shadow cache increased slow frames. Avoid camera shake, bob and automatic camera movement.

## Repeatable checks

Use the existing [performance suite](../tests/perf) for each trial. Start with `scene-census`, `frame-phases` and `walking-crossing`. Use `shop-model` and `shop-edges` for the street, adding regional viewpoints for the Farm. Use the creature and raider model cost tests plus live movement and combat for packed actors. Run the relevant model and gameplay checks, full unit suite and build before accepting an implementation.

For every accepted change, record the build, scene, device, mode, before/after pictures, frame timings, stalls, load times, asset sizes and any remaining phone checks. Re-run the original routes after each region to catch costs that accumulate across small changes.
