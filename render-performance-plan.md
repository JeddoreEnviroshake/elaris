# Render performance plan

Proposed 2026-12-27, from another session's profiling that was then checked
against the code. Goal: a much lighter frame with **the same picture**. Texture
quality, models, lighting, shadows, plant density, draw distance and animation
stay as they are. This follows on from `stutter-reduction-plan.md`.

## What was checked

| Claim | Verdict |
|---|---|
| Objects are drawn when they are out of view | **True.** `TerrainRelief.dress` adds 10 tiles to every object's bounding sphere in all directions, because hills can lift things by up to 10. Only upward room is needed. Tighter bounds cut draws 31–43% in four views, with no pixel changed. |
| Player ceilings are drawn one by one | **True.** `ConstructionArt.attachStatic` batches floors, walls, fences and bridges, but not ceilings. 168 panels cost 336 draws with shadows; batched, 8. |
| Farm buildings and plants are expensive | **True, but half is already planned.** The Farm, Stockyards and Feed Barn are next in `blender-buildings-plan.md`, with a goal of 10 draws each. |
| Terrain should be built in background workers | **Not yet.** In the saved sprint, build-ahead averaged 0.4 ms of a slow frame and drawing averaged 22 ms. |
| Quest progress rebuilds the whole area | **True, and worse than described.** Any resident or protection quest step rebuilds the area, even when nothing visible changes. It also throws away the neighbour built ahead. Measured: 0.28–0.35 s, and 1.3–2.3 s with the processor slowed 4×. |

**How far to trust the numbers.** Draw counts and pixel comparisons are exact.
Before/after percentages are sound, because both versions took turns in the same
run. Plain millisecond figures are not: other projects' browser tests were
using the processor on 2026-12-27, and one unchanged view measured 32 ms in one
run and 69 ms in another. No real phone has been measured.

## Phase 0: a baseline to trust

1. With nothing else running, run `frame-phases` (phone viewport, `THROTTLE=4`)
   three times. On December 19 it had 43–60 frames over 25 ms. The run saved on
   December 27 had 730 of 995. Find out whether that is a real slowdown or a
   busy computer. If it is real, find the change that caused it first.
2. **User:** open the game on the phone with `?frames=1`, sprint through Elaris
   and Verdant Reach, and send a screenshot of the strip. It says whether the
   phone is held back by its processor (Phases 1–4 help) or its graphics chip
   (they help less, and `stutter-reduction-plan.md` Phase 5 matters more).

Phases 1 and 2 need not wait for the phone.

## Phase 1: quest steps stop freezing the game

The smallest change and the longest freeze.

- In `Elaris3DRenderer.restorationSignatureFor`, replace
  `JSON.stringify(state.restoration)` with what the 3D world shows: whether
  Elaris has fallen (already there) and `isMaraForgeLit`. Civic phases and
  deaths stay.
- Check first that the Great Purifier, the Globe Key and the walls still show
  each building stage. They read `civicStagesDone` when the area is built, so
  they may rely on today's accidental rebuilds. If so, refresh only that object.
- The real changes (the fall, a shop starting or finishing, a death) still
  rebuild the area for now. Updating one building at a time is a later step,
  only if those moments feel bad.

**Done when:** a unit test shows that resident and protection steps leave the
signature alone and each visible change alters it, and no rebuild runs on a
quest step (`tmp/dec27-rebuild-cost.perf.ts` measures this).

### Phase 1 as built (2026-12-27, not deployed)

- `src/three/townLook.ts` holds the new signature: the fall, Mara's lit forge,
  civic phases and deaths. Quest counters are gone from it. The game also no
  longer rebuilds a second time when the save records the fall.
- The Great Purifier and the Globe Key did rely on the accidental rebuilds:
  their middle stages only appeared when some quest step rebuilt the area.
  `StagedProject` now redraws just that object as each stage is laid. The
  charter stones use it too, so a filled charter turns its stone pale at once.
- A quest step now causes no rebuild in Elaris or Verdant Reach. Starting or
  finishing a building, a death, the fall and Mara's return still rebuild.
- Checks: typecheck, 2,961 unit tests (`townLook.test.ts` is new), and
  `tmp/dec27-town-look.perf.ts` in both graphics modes. Ten browser tests in
  `restoration`, `districts` and `elaris-protections` fail the same way on
  commit 9b39d94: most still expect the old "Rebuild Elaris" button label.
- Known gap, not new: if another player fills a charter while you stand in that
  district, its sign updates when you next enter the area.

## Phase 2: stop drawing what is out of view

- Keep the current sphere test, then add a box test: the object's own box, 0.6
  tiles of room for wind, and 10 tiles **upward only**. Use it for the camera
  and for the sun's shadows, each with its own view, so off-screen things still
  cast shadows into view.
- Leave these on the old test: skinned models, sprites, custom shader
  materials, morphing or batched meshes.
- **Main risk: something vanishing at the screen edge.** The 10 tiles of slack
  also hides out-of-date bounds. Batches that move or change after they are
  built must refresh their box: construction batches do already; the entrance
  water ripples and route scenery need checking.
- Turn the prototype's comparison into a lasting test: draw the same instant
  with both tests and compare pixels. Cover the four original views plus a
  hilltop looking down, a valley looking up, low sun, night, third person, an
  area border, a raid, and a moving camera.

- Small waste to remove here: in Performance mode `dressDrawnStragglers` checks
  the simplified stand-in material instead of the object's own, so it re-dresses
  about 120 objects every frame for nothing. Their own materials were all fitted
  already. The cost in the live game has not been measured.

**Done when:** every view matches exactly, draws fall by about 30–40%, and
frame time is no worse in any view.

### Phase 2 as built (2026-12-27, not deployed)

- `src/three/viewCulling.ts` adds the box test after Three's sphere test, for
  the camera and the sun's shadows. The margin is 1 tile, not 0.6: tall marsh
  grass pushed by the player leans about 0.75.
- Left on the old test: skinned models, bent limbs (`SoftJoints`), morphing or
  batched meshes, custom shader materials, sprites, and the ground grids.
- An instanced batch is measured again after it changes and holds still for a
  quarter of a second, so the ripples and route scenery cannot go stale.
- `src/three/geometryBounds.ts` finds the box in the pass that already measured
  the sphere. Instanced batches are measured when first seen, which adds about
  6 ms to one frame on arriving in an area, at a 4x slower CPU.
- Performance mode no longer re-dresses about 120 objects a frame (now 0).
- **Result:** draws fall 17–34%. Drawing takes 11–25% less time in six views at
  a 4x slower CPU, measured on a busy computer.
- **Same picture:** `tests/perf/view-culling.perf.ts` compares 60 views in each
  of 17 places, in both graphics modes. Performance mode matches exactly.
  Quality matches to one step in 255, because an unchanged draw already differs
  from itself by that much. Two deliberately wrong boxes are caught.
- Failing before this change too: two `build-mode.spec.ts` tests ("aiming and
  walking"), and an `isReady` page error when a material is disposed while its
  shader is still compiling.

## Phase 3: batch ceilings in player bases

- Add ceilings to `ConstructionArt`'s existing 12-tile batches.
- Keep three behaviours: ceilings near the player hide in third person, damaged
  panels look damaged, and a broken panel disappears at once.
- Batched parts get a shifted texture so repeats don't show. Turn that off for
  ceilings so they look as they do now.
- `sync()` rebuilds every batch when any part changes. Rebuild only the batches
  that changed, so a raid on a large base doesn't pay for all of it.
- **Use the simple batching.** It changes about 1,500 pixels by one step out of
  255 indoors, which nobody can see. The pixel-exact version needs extra shader
  code and work on every frame.

**Done when:** the 168-panel base draws its roof in about 8 calls, and
placing, damaging, breaking, upgrading and the third-person view all behave.

### Phase 3 as built (2026-12-27)

- Ceilings join the 12-tile batches in `src/three/constructionArt.ts`. The
  third-person view leaves out the panels within 2.5 tiles by dropping them from
  their batch (`show`), shadow and all, as before.
- `sync()` rewrites only batches that changed. A new or broken panel also
  relights the floors in its own cell, because floors darken under a roof.
- The third-person camera still stops at roofs (`ceilingsNear`).
- The texture shift is off for ceilings (`drift` in `buildingFinishes.ts`).

**Measured** on a 14 × 12 base, 168 wood panels with floors and walls, at 4×
slowdown on a busy computer (trust the ratios more than the milliseconds):

| | Draws | Frame drawing time |
| --- | --- | --- |
| Quality, inside | 612 → 357 | 34.1 → 27.7 ms |
| Quality, outside | 762 → 434 | 40.0 → 31.5 ms |
| Performance, inside | 304 → 213 | 21.4 → 18.0 ms |
| Performance, outside | 415 → 251 | 21.9 → 17.8 ms |

The roof itself is 4 batches: 4 draws, and 4 more for its shadow. A base that
mixes four materials and three stages of damage has 30. Breaking one panel
costs 0.2 ms, down from 0.6.

**The picture:** 456 views, both modes, in town and on hills, inside, outside,
above and in third person. The changes are rounding: mostly one step of 255, plus
a few single dots on plank seams. Nudging the old roof by a hundred-thousandth of
a tile changes about three times as many pixels. A deliberately shifted texture
is caught. `tests/perf/ceiling-batches.perf.ts` repeats all of this, and plays
hiding, damage, breaking, upgrading and rebuilding through the game's own loop.

**Found on the way, not fixed:** in third person near a town building,
`thirdPersonClearance` tests every triangle of the building's room on every
frame. At 4× slowdown that is 26 ms by the Arena, 50 ms in the town square and
up to 96 ms by the Market, against 1 ms on open ground. It was there before.

## Phase 4: plants, then the Verdant Reach buildings

- Batch harvestable plants and berry bushes: 43–45 draws in Verdant Reach after
  Phase 2. Their sway is worked out per plant on the processor each frame, so
  move the same motion into the shader. Harvesting, regrowth, highlights and
  shadows must stay per plant.
- Do not batch the old farm buildings. Build their Blender versions from
  `blender-buildings-plan.md` instead: the Farm was still 65–75 draws after
  Phase 2's test, against a goal of 10.

### Phase 4 as built (2026-12-28)

- Plants, berry bushes, berries and the stubs they leave are drawn in shared
  batches by the new `src/three/plantBatches.ts`. Ferns and stubs take one batch
  per area. Bushes take one per 40 × 40 tiles, because each has 1,500 triangles
  and those behind you should be skipped. An 80-tile cell was no faster.
- The sway is the same motion, now worked out in the shader, shadows included.
  Under reduced motion it holds still, as before.
- Picking, regrowing or streaming in a plant rewrites only its own batch, in
  under 0.1 ms.
- Both plant models load and compile behind the first loading cover, so walking
  into the first bush compiles nothing.
- **One visible difference:** plants in the neighbouring area now sway too. They
  used to stand still until you crossed the border.

**Measured** at 4× slowdown, old and new drawn in turn in the same page, with a
fifth of the plants picked:

| | Draws | Frame drawing time |
| --- | --- | --- |
| Quality, Verdant Reach | 266 → 216 | 13.8 → 12.8 ms |
| Quality, western thicket | 219 → 181 | 17.0 → 15.2 ms |
| Performance, Verdant Reach | 136 → 119 | 4.5 → 3.8 ms |
| Performance, western thicket | 111 → 99 | 4.9 → 4.3 ms |

What is left of the plants is about 18 draws in Quality, shadows included. The
price is 4–7% more triangles, from bushes just out of view in a batch that is
partly in view.

**The picture:** 128 views, four areas, both modes, at different moments of the
sway. The changes are rounding: 30–74% of the pixels that nudging the old plants
by a hundred-thousandth of a tile changes. A sway that runs late and a shadow
from another moment are both caught. `tests/perf/plant-batches.perf.ts` repeats
this, and plays picking, regrowing and streaming through the game's own loop.

## Phase 5: background workers, only if walking still hitches

This is Phase 6 of `stutter-reduction-plan.md`. Do it only if the phone still
shows build-ahead spikes after Phases 1–4. Before it, build the one shared time
budget per frame (Phase 3.2 there), which is smaller and still missing.

## Rules for every phase

- One phase per commit, each able to be undone alone.
- Before starting, commit or set aside other work in `Elaris3DRenderer.ts` with
  its owner. Never `git stash` this tree.
- Typecheck, unit tests, pixel comparisons and `frame-phases`, on an idle
  computer, before and after.
- Nothing is deployed until the user says so. Then a phone test before the next
  phase.
