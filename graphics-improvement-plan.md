# Elaris Graphics Improvement Plan

For the Blender town and the next regional builds, see the
[performance-first realism plan](docs/blender-realism-plan.md).

Updated November 26, 2026. This replaces the original Phaser pixel-art roadmap.
The primary game is now a Three.js 3D world with first-person and over-the-shoulder
third-person play. Phaser still hosts the scene and input; overhead survives as an
admin/debug view. The current visual reference is `docs/art-direction.md`.

## Direction

Painted woodland fantasy: muted earth and sage, worn timber, layered stone,
warm windows, brass craft and distinctive creatures. Build variety through
silhouette, proportions, materials and composition before adding small detail.
The world should reward looking around and make locations recognizable without
labels. Preserve the gradual rebuilding of Elaris through resident questlines;
ruined districts must never acquire the appearance of completed restoration.

## Existing foundation

Implemented in the current game (these are not remaining pixel-art tasks):

- Three.js world, articulated characters and creatures, equipment and mounts;
  first-person hands and an over-the-shoulder third-person camera.
- Regional palettes, regional tree variants, bounded undergrowth, painted ground,
  water shading, atmosphere, danger skies and contact/shadow treatments.
- Carved town gateway, distinct service exteriors and their independent ruins;
  furnished walk-in rooms, native construction geometry and facility states.
- Shared woodland interface, local icons and character portraits derived from rigs.
- Continuous wilderness hills, rivers, lakes, banks and climbable terraced bluffs;
  matching map contours, cross-border scenery and distance-streamed entities.
- Elaris-to-Silverfall turf, gravel, limestone and paving surfaces, moss at cliff
  feet, shallow lakebed and shoreline planting.

The remaining weakness is repetition at landscape scale. Wilderness bluffs have
largely shared the same footprint, shrinking terrace stack and straight south
staircase. Colour and surface detail alone cannot give them different identities.

## Priority 1: three mountain formations in one region

Scope approved November 26: prove three distinct formations in one highland
region before expanding across the world. Use **Ironwatch (0,-3)**, an authored
mountain destination, so the trial is reachable independently of generated names.
Do not replace Silverfall or the elemental temple approaches.

### Trial implementation

The deployed implementation contains these three profiles:

| Formation | Silhouette and dimensions | Material identity | Main summit |
| --- | --- | --- | --- |
| The Splitback | Sloping faceted slate ridge, 42 x 25 tiles; uneven 9.9/8.8-block peaks and a winding front trail | Cool blue-grey rock, broken seams and pale gravel | 6.6-block resting shelf |
| Pale Table | Broad weathered mesa, 31 x 34 tiles; scalloped shoulders and a long western rim climb | Pale limestone, quiet sediment bands and muted summit turf | 4.4-block table |
| The Ember Teeth | Three unequal spires, 29 x 32 tiles; a tight southern notch climb, rock tips up to 11 blocks | Rust-brown fractured faces, broken mineral seams and warm scree | 8.8-block resting ledge |

- Deterministic dry-plot placement stays clear of roads, service precincts and
  rivers. Backtracking avoids a greedy first placement blocking later profiles.
  Nominal footprints above can reduce to 85% or 70% on crowded watery seeds;
  heights and identities remain distinct. Rivers are never filled for the trial.
- Shared platform contours and optional affine surface heights drive mesh caps,
  collision, footing, elevation recovery and atlas/minimap contours. Do not add decorative cliffs that players can walk
  through or invisible collision that does not follow the visible rock.
- Each formation has its own sloping climb instead of a central staircase.
  Splitback crosses its shoulder, Pale Table rounds its western rim and the
  Ember Teeth climb through a tight notch. Ordinary walking
  reaches each main summit; the lower side tooth is scenery/solid rock rather
  than a required climb or new quest objective.
- Three rock materials provide sediment bands, mineral seams and low moss;
  vertex colours distinguish trails and the mesa's summit turf. Each formation
  merges into one surface, with no additional textures, lights or render passes.
- The existing longer clear-weather vista range applies at ground level in
  Ironwatch so the skyline is visible on approach; danger atmosphere still wins.
- Save schema 123 / content 93 / world generation 18 first adopted the Ironwatch
  geography. Existing buildings and salvage retain cleared plots; scattered
  entities retain their IDs and progress when moved clear of changed faces.
  Other regions are excluded from this migration. The Splitback refinement uses
  the same protection in schema 124 / content 94 / world generation 19.
  Pale Table and Ember Teeth follow in schema 125 / content 95 / world generation
  20, protecting Ironwatch property and salvage again as their surfaces change.

Core files: `src/content/highlandFormations.ts`,
`src/content/wildernessLandforms.ts`, `src/three/highlandMaterials.ts`,
`src/three/wildernessArt.ts`, and `src/simulation/wildernessMigration.ts`.

### Review gate

Deployed November 26 to https://elaris-abb6d.web.app. Review before expanding:

- Distinguish all three by silhouette in a neutral-colour image and by geology
  at normal first-person walking distance.
- Capture first person, third person and admin overhead, on desktop and a portrait
  phone viewport. Inspect stair mouths, cap edges, skyline and material banding.
- Walk to each main summit without spells. Check side collision, saved elevation,
  old property, depleted resources, area travel and map contours.
- Inspect normal/performance graphics and reduced motion. Check draw calls,
  geometry, near-border memory and frame timings before adding more scenery.
- Phone viewport emulation establishes layout and shader rendering only. A real
  phone playtest remains necessary for performance and feel.

Initial trial verification November 26: 1,816 unit tests passed, including a 100-seed placement
sample and walking all three main summits. Production build and offline precache
generation pass. All six wilderness browser checks pass on the GPU configuration
(desktop and phone viewport), including the trial's three camera captures.
The phone trial uses performance graphics and reduced motion; desktop uses
quality graphics. Captures were inspected. The initial trial retained stepped
shelves and stone ascents, replaced by the Priority 2 work below.
The user approved all three Ironwatch formations after the phone playtest on
November 26. Regional expansion is implemented below; further numeric phone
performance profiling remains available when needed.
The offline entry-size limit is now 5 MiB to accommodate Rollup joining character
rigs into the roughly 4.3 MB main bundle; no additional remote assets are required.

Automated trial: `tests/unit/highlandFormations.test.ts` plus the Ironwatch case
in `tests/e2e/wilderness.spec.ts`. GPU review configuration:
`tests/perf/playwright.highlands.config.ts`; images go to `tmp/highland-trial/`.

## Priority 2: natural approaches and geological transitions

### Natural highland trial — deployed November 26

The Splitback now has a continuous triangulated surface: long sloping shoulders,
a steeper broken north face, gullies and buttresses, and unequal rocky peaks.
The central staircase and concentric flat terraces are gone. A broad pale-gravel
trail makes two switchbacks across the south shoulder and reaches a 6.6-block
resting shelf between the peaks. Other gentle shoulders can also be explored.

`src/content/splitbackRidge.ts` owns the facets and trail. Optional affine top
planes on `TemplePlatform` are evaluated by movement, mesh caps and map contours.
Scaling and clipping retain those planes; protected plots get visible cut faces.
The ridge renders in one material batch with no internal ground-to-top walls,
extra lights, remote assets or postprocessing. The third-person collision rays
include the ridge to keep the lens clear of uphill rock during descent.
Slate seams are subdued and broken instead of forming a repeated stripe pattern.

Pale Table now has broad scalloped limestone shoulders and a wide, flat, muted
turf summit. Its gentle western rim path rounds the mesa rather than zigzagging
across its face. Ember Teeth retain a much taller, narrow silhouette: three
fractured spires (11 / 8.5 / 6.6 blocks) above a scree apron. Short alternating
turns through the southern notch reach a small 8.8-block ledge between the teeth.
Both use continuous facets rather than stacked shelves or stair/pyramid rings.
All three still climb without spells or jumping.

The common mesher is `src/content/facetedLandform.ts`; each landform owns its
height profile and route in `splitbackRidge.ts`, `paleTable.ts` or `emberTeeth.ts`.
The shared mesher preserves Splitback's existing shape. Dense authored surfaces
use a cached four-tile lookup for movement/footing instead of scanning every
facet for each query. Third-person collision includes all three formations.
The mesa/crags omit zero-height corner facets so flat rock does not carpet their
surroundings. Property clipping still produces visible cut faces.

Checks: 1,819 unit tests pass; production build and PWA precache generation pass.
All twelve wilderness GPU browser cases pass on desktop and a phone viewport,
including actual keyboard ascent, saving/reloading on the summit and third-person
descent with camera-clearance checks.
The trial captures cover first/third person and debug overhead, including phone
performance graphics with reduced motion. The user approved their feel in-game
on the phone. All three are deployed in Ironwatch (0,-3). The live entry
`index-B_PLJMpf.js` and service worker were verified against the local release.

After reviewing these three treatments:

- Replace repetitive straight staircase approaches selectively with winding
  climbs, switchbacks, uneven walkable shelves and rock-cut steps.
- Blend exposed stone through scree and scattered boulders into soil. Use moss
  and vegetation where moisture and shelter support them.
- Vary fracture direction, ledge width and erosion across rock families.
- Keep ascents readable in first person, with generous landings and clear edges.
  Preserve access without requiring temple rewards unless designed as a new gate.
- Treat changes to standable terrain as world-generation work with explicit
  migration and traversal checks, even when motivated by appearance.

## Priority 3: recognizable mountain landmarks

Give selected regions a memorable focal point: split summits, an old watchtower,
a mineral scar, an exposed crystal seam or a waterfall gorge. Choose landmarks
to suit the region's history. Place them to frame routes and aid navigation.

Start with one authored landmark after silhouette approval. Optional visual
landmarks do not imply new harvesting, caves, loot, quests or building restoration.
Any gameplay extension gets its own content design and saved-state review.

### Old Cinder Quarry — deployed first landmark pass, November 26

Cinderpost (-3,0) now has an abandoned open quarry: pale worked faces beneath a
broken timber lookout and hoist, fallen angular boulders, low scree, discarded
boards and cart ruts. A softly edged gravel approach joins the existing trade
road. Two broad continuous ramps lead up the western benches to the 4.4-block
lookout rim; no staircase or jump is required. The existing basalt mountains
retain their approved shapes and climbs.

`src/content/cinderpostQuarry.ts` fits a dry plot around mountains, water, roads
and the service precinct, turning the entrance toward the road. Shared solids
own the visible cut faces, boulders, ramps, timber collision and map contours.
`src/three/cinderpostQuarryArt.ts` batches stone, worn timber, fittings and the
approach into at most four meshes, with no new textures, lights or render passes.
The third-person camera checks the quarry stone and timber too.

Schema 127 / content 97 / world generation 22 reconcile Cinderpost only. Existing
construction, storage and salvage retain clear plots; displaced resources retain
their state. The quarry stays abandoned. No quests, loot, services or restoration
steps are added, preserving the resident-led rebuilding plan.

Checks: 1,827 unit tests and the production build/PWA generation pass. Tests cover
36 placement seeds, real ramp traversal, clipped old property and bounded finite
meshes. Desktop and portrait-phone browser checks walk from the road, save/reload
on the rim and descend in third person; captures were inspected. All sixteen
wilderness GPU browser checks pass across desktop and phone viewport. Deployed to
https://elaris-abb6d.web.app; live entry `index-BRBHMTb0.js` and the offline service
worker match the tested build. Await actual-phone review before extending focal
points elsewhere.

## Priority 4: landscape composition and depth

- Alternate large formations with quieter valleys and open views.
- Vary ridge direction, scale and spacing; avoid repeated corner placement and
  identical stacks visible together.
- Compose distant ridgelines within actual world bounds and the streaming budget.
  Keep useful silhouettes visible through atmospheric depth without obscuring
  nearby threats or inventing apparently reachable terrain outside the world.
- Recheck silhouettes against day, dusk, fog and storms in both player cameras.

## Priority 5: expand the approved terrain language

### Regional highlands — deployed November 26

The user approved the Ironwatch trial and requested the rollout. Other wilderness
mountain regions now use seeded compositions rather than repeating the three
reference formations in each area:

| Regional family | Composition | Geology |
| --- | --- | --- |
| Ridge country | Two elongated ridge variants with crossing shoulder climbs | Cool slate |
| Tablelands | Broad mesa variants with gentler rim walks | Pale chalk/limestone |
| Iron crowns | Uneven spire groups with shorter notch ascents | Weathered ironstone; Cinderpost uses a darker basalt tint |
| Mixed pass | A ridge, table and crags when dry space permits | Mixed silhouettes with a basalt-tinted regional palette |

Generated neighbours have different families. Cinderpost's authored identity
overrides its coordinate family. Actual mountain coordinates vary with the seed,
so a particular world need not contain every family. Wet regions may have fewer
or smaller formations; water is never filled to make room.

Each plot varies its footprint proportions, height, quarter-turn orientation,
mirrored approach, curved shoulders and exposed-rock erosion. Climb points follow
the same transformation and are sampled along the bends. Weathering fades away
from the trail so the approved walkable routes stay readable and accessible.
Placement varies across the region and reserves roads, services, landmarks and
water. Ironwatch, Silverfall and elemental temple approaches retain their terrain.
Non-mountain biomes keep their existing landforms.

`src/content/regionalHighlands.ts` owns planning, geology, transformations and
transformed climbs. Regional layouts cache only light plot metadata until solid
facets are needed. The existing affine surfaces drive meshes, collision, map
contours, property clipping and third-person camera clearance. Materials batch
by rock kind. Clear-weather vistas use the longer range in wilderness highlands;
danger atmosphere still wins. No lights, downloaded assets or render passes added.

Schema 126 / content 96 / world generation 21 adopt only the other wilderness
highlands. Existing builds, storage and salvage keep clear plots; scattered nodes
keep IDs, depletion and renewal state when relocated. Ironwatch and non-highland
saved areas are excluded from the migration. Resident rebuilding is unchanged.

Checks: 1,823 unit tests pass, including dry placement across five seeds, all four
families, rotated/mirrored cap normals, transformed route ascents across two full
worlds and old-property preservation. Production build and PWA generation pass.
All fourteen wilderness GPU browser checks pass on desktop and phone viewport.
The regional tour captures first/third person and summit overhead, walks each
family present in seed 731, and saves/reloads on those summits. Existing Ironwatch
ascent/reload/third-person descent and world-edge checks still pass. The phone
art tour uses performance graphics and reduced motion. Captures were inspected.
The regional expansion is deployed to https://elaris-abb6d.web.app. Live entry
`index-BWLeudYI.js` and the service worker match the local release; its entry is
precached. Ironwatch's approved formations remain unchanged. Actual-phone
exploration feedback is pending.

Later work: give meadow, forest, thicket and marsh their own landform vocabulary
and shoreline treatment, retaining authored hero locations and route reservations.

## Other graphics follow-ups

These follow terrain variety unless a specific readability problem takes priority:

- Improve action anticipation, impacts, tool contact, debris and creature reactions
  where feedback is weak. Follow `combat-feel-plan.md`; avoid duplicate systems.
- Review remaining imported assets against the original painted material language.
- Review equipment, NPC silhouettes and material readability in both player views.
- Keep polishing mobile HUD obstruction and contrast through the existing shared
  interface system; retain keyboard, touch and accessible textual labels.
- Continue streaming/batching work according to measured need in `open-world-plan.md`.

## Engineering and verification rules

- Preserve the gameplay grid, deterministic simulation, inventory, progression,
  construction and independent resident restoration. A visual goal does not
  authorize rewriting those systems.
- The player is prone to motion sickness: no camera shake, head bob, sway, roll,
  automatic camera movement or sprint FOV changes. New scenery must not require
  camera animation to be appreciated.
- Prefer shared geometry/materials, instancing, bounded caches and existing
  lighting. Do not add per-rock lights, unbounded particles or new postprocessing
  passes for surface variety. Assets must work offline through the PWA pipeline.
- Keep geometry, contact, selection and collision aligned. Respect saved cleared
  plots, service entrances, roads, water and world borders.
- Verify material ownership/disposal and avoid patching shared ground materials
  with terrain deformation twice.
- Use targeted geometry, movement and save tests, then the full unit suite and
  production build. Run real browser captures and inspect them; a passing shader
  compile is not visual approval.
- Review first/third person at desktop, portrait phone and short landscape sizes;
  use admin overhead to diagnose contours rather than as the primary art target.

Verified Windows commands:

```powershell
npm.cmd run typecheck
npm.cmd test -- --configLoader native
npm.cmd run build -- C:/Users/jeddo/OneDrive/Desktop/Programs/2d-mmorpg --configLoader native
npx.cmd playwright test --config tests/perf/playwright.highlands.config.ts
```

Keep results and remaining review gaps current here. Ironwatch and the regional
highland expansion and Old Cinder Quarry are deployed. The user's phone review
comes before another landmark rollout.

## Phase 2 review, December 12, 2026

Local Elaris pass. The western road at (40,85) has layered oak crowns, more
grass, ground litter and wagon wear. The town at (80,80) has timber framing
and window trim on intact shells. Resource shade and building shade reuse the
terrain mask. Harvest, regrowth and the forge's independent civic restoration
are covered by tests/unit/elarisShade.test.ts.

The production build and 1,970 tests passed. In tests/perf/woodland-art.perf.ts,
all eight town views on the RTX 5080 Laptop GPU measured 16.7 ms median frame
time before and after, with fewer peak triangles and unchanged texture counts.
Peak draw calls rose by one in desktop third-person Performance and three in
desktop third-person Quality. The desktop grove had 1,485 tufts instead of
1,203 and 268,018 triangles instead of 282,750 at 134 draws. Screenshots and
logs are under tmp/wood-phase2base, tmp/wood-phase2final and tmp/phase2*.log.
Physical phone performance and sustained movement still need review. The
tested local build is tmp/phase2-dist, entry index-CAai2sXs.js. The older
tmp/wood-hosting.json points to Phase 1.

## Phase 3 review, December 12, 2026

Local character pass. The player has a trimmed hood, shaped pack and dyed
cloak. All 25 residents have assigned hair and clothing accents. Creature
markings and sculpted eyes reuse the existing rig and animation groups.
The desktop character-art.perf.ts fixture captures both model sheets and
checks mesh and triangle budgets. The default player dropped from 10,928
to 10,380 triangles. The eight sampled creatures each saved 364 triangles.

All 1,970 unit tests and the production build passed. Compared with Phase 2,
all eight stationary town views held 16.7 ms median and 16.7–16.8 ms p95 on
the RTX 5080 Laptop GPU. Peak triangles fell in every view. Peak draw calls
held steady in first person and fell by one to four in third person. Texture
counts stayed at 99 and 105. The phone viewport uses the laptop GPU. Check
the joystick overlap on the pack and sustained movement on a physical phone.
See tmp/wood-phase3final, tmp/phase3final.log and tmp/phase3-dist
(index-PcIJ1nrm.js). This pass has not been deployed.

## Phase 4 review, December 13, 2026

Local daylight, sky, grass and water pass. Existing shaders now provide
drifting clouds, coordinated grass movement and a horizon tint on water
that varies with the viewing angle. The lake benchmark looks north from
(24,43) toward the Water Temple in Performance mode.

All 1,971 unit tests and the production build passed. Both browser checks
passed. The eight stationary town views and two lake views held 16.7 ms
median and 16.7–16.8 ms p95 before and after on the RTX 5080 Laptop GPU.
Desktop third-person Quality peaked at 684 draws, up from 681. The lake
used 114 textures in both runs. Physical phone and sustained movement
performance remain unverified. See tmp/phase4base.log, tmp/phase4final.log,
tmp/wood-phase4base and tmp/wood-phase4final. The local build in
tmp/phase4-dist (index-ByqDk3gn.js) has not been deployed.

## Phase 5 review, December 13, 2026

The Elaris Water Temple has a damp shoreline mask, reeds and stone clusters.
The southern approach stays open. The western road has deeper wheel tracks
and varied grass tones. Two distant ridges use the existing sky draw and
1,200 triangles, down from 1,216. They are scenery only.

All 1,973 unit tests and the production build passed. Both browser tests
verified that the shore mesh is hidden at the crossroads and visible at the
lake. Compared with Phase 4, all ten stationary views held 16.7 ms median
on the RTX 5080 Laptop GPU with unchanged texture counts. The phone viewport
lake rose from 139 to 140 draws and 300,826 to 303,459 triangles. The grove
also draws the shore. Test sustained movement and the visibility cutoff on
a physical phone. See tmp/phase5final.log and tmp/wood-phase5final. Local
build tmp/phase5-dist (index-karpQXqR.js) has not been deployed.

## Phase 6 review, December 13, 2026

The Elaris lake shrine now uses two meshes for its tiered copper roof,
columned pavilion and glowing pearl. The southern steps are clear. Intact
town shells have timber gables and framed windows in existing craft meshes.
The ruin and door clearance checks now exercise the production wall panels.

All 1,975 unit tests, the production build and both browser checks passed.
Compared with Phase 5, all ten stationary views held a 16.7 ms median on the
RTX 5080 Laptop GPU with unchanged texture counts. The lake and third-person
town views used 24 fewer draws each. Desktop third-person Quality peaked at
725,822 triangles, up from 719,350. Phone views use desktop hardware. Physical
phone and sustained movement checks remain open. See tmp/phase6final.log and
tmp/wood-phase6final. Local build tmp/phase6-dist (index-3iLFOYgy.js)
has not been deployed.

## Phase 7 review, December 13, 2026

Arm swing, cloak movement and moving tails follow stride phase. Creatures
listen, wind up and recover using their existing joints. Directional impact
sparks reuse the two combat batches. Ground cover bends away from the player
in the vertex shader. Reduced motion disables that displacement.

All 1,978 unit tests, the build, four desktop character animation checks,
the desktop preview and both woodland browser checks passed. The added
120-frame western road test traversed about 12 tiles in each run. Median
frame time stayed at 16.7 ms before and after, with p95 at 16.7–16.8 ms.
Both viewports used the RTX 5080 Laptop GPU. Physical phones, long travel
and crowded battles still need review. See tmp/phase7base.log,
tmp/phase7final.log and the staged preview tmp/wood-phase7final/motion.webm.
Local build tmp/phase7-dist (index-BLSLbBrp.js) has not been deployed.

## Phase 8 review, December 13, 2026

The HUD has a shaded compass and objective strip, a brass map frame and a
clearer selected rune. The bag shows a weight meter and fits 20 starting
slots at 1280 by 720. The spellbook uses school colors and keeps locked
paths legible. Conversation choices use the full width on narrow screens.

The 25 resident portraits come from the existing character rigs. Run the
resident-portraits.perf.ts desktop test with EXPORT_PORTRAITS=1 to refresh
them. They add 189,812 bytes to the offline cache. Conversations reuse the
reveal hint and load a static image without rendering an extra 3D scene.

All 1,978 unit tests and the production build passed. Of 15 focused browser
checks, 13 passed on the first run. Both bag tests hit the world loading
timeout and passed on a separate run without changes.

Both interface and both woodland browser checks passed. Across nine
interface samples and 12 gameplay samples the median was 16.7 ms, with
p95 at 16.7 to 16.8 ms. Gameplay matched Phase 7 at this refresh rate.
Both viewports used the RTX 5080 Laptop GPU. Physical phones remain
untested. See tmp/phase8final.log and tmp/wood-phase8final for captures.
The local build tmp/phase8-dist (index-qB-2eBtT.js) has not been deployed.

## Phase 9 review, December 13, 2026

Three ridge layers share the original 1,200-triangle dome. Twin peaks mark
north, a table marks east and a needle marks west. These are compass cues
painted into the sky. Clouds disappear behind the ridges and the foothills
fade into tree-line fog. Ground patches vary the reach of the eight-tile
border blend. Plant colour and proportions follow world position within
the existing batches. No changes to gameplay, restoration or saves.

All 1,981 unit tests, production build, two woodland runs, desktop border
tour and danger sky check passed. Use --configLoader native for Vite and
Vitest in this workspace. The 12 gameplay samples kept a 16.7 ms median
and 16.7-16.8 ms p95 on the RTX 5080 Laptop GPU. Draw counts varied by
scene and run. See tmp/p9base.log, tmp/p9review.log and tmp/wood-p9review.
Physical phone review is pending. Local build index-JoGI-y8D.js is undeployed.

## Phase 10 review, December 13, 2026

Elaris service buildings now have painted gable panels, fitted shutters,
recessed window transoms and service colours on the entrance signs. Shop
plaques sit above the doors, clear of the market and tavern awnings.
Ruined signs retain their damaged finish. The existing restoration stages
still control the visible shell and when signs and street props appear.

All 1,982 unit tests and the production build passed. The architecture-art
browser tour covered six first-person approaches on desktop and a portrait
phone viewport in performance mode. Median frame time was 16.7 ms across
all 12 samples on the RTX 5080 Laptop GPU. The five matching desktop
approaches used fewer triangles than Phase 9. The baseline labelled tavern
was the armoury at (95.5,84.5). The actual tavern was added to the tour
after that run. See tmp/p10base.log, tmp/p10release.log and tmp/p10release.
Physical phone review is pending. Local build index-BQzej5V0.js is undeployed.

## Phase 11 review, December 13, 2026

The survival clock moves the sun from northeast to northwest. The sky,
key light, environment rotation and lake reflections share its direction.
Warm cloud edges and cooler ridges mark twilight. Night dims the water
and removes the sun trail. The existing shadow map switches direction
while the key light is dark. Caves and temples keep fixed lighting.
Exposure now updates before the atmosphere so shelter clears the poison
sky and tint on the same frame. No extra lights or render passes.

The lighting-art browser tour covers dawn, noon, dusk, town and a Quality
lake view. All ten samples held a 16.7 ms median on the RTX 5080 Laptop GPU.
The portrait Quality sample had a 33.4 ms p95, versus 33.3 ms before.
Other final samples had a 16.7–16.8 ms p95. See tmp/p11base.log,
tmp/p11final.log and tmp/p11final. All 1,983 unit tests passed.
Physical phone review is pending. Local build index-CZeq1frH.js is undeployed.

## Phase 12 review, December 13, 2026

First-person strikes and hit bursts face the camera. Fireball and Bolt
trails follow live projectiles and bursts require a confirmed damaging hit.
Chain lightning branches between targets, meteor contact fades out and
nova shows a scalloped wave. Reduced motion keeps a stationary nova radius
and drops projectile trails. Combat rules and saves are unchanged.

The combat-art tour ran on an RTX 5080 Laptop GPU at desktop and Pixel 7
viewport sizes. Across ten samples the median was 16.7 ms and p95 was
16.7–16.8 ms. With 24 simultaneous effects the two batches used 176 of
192 glyphs and 488 of 512 shards. Reduced-motion nova used one glyph
and no shards. See tmp/p12art.log and tmp/p12art for captures.

All 1,986 unit tests, six combat and area-spell browser checks and both
performance tours passed. Physical phone review is pending. Local build
index-Deg39oYp.js is undeployed.

## Phase 13 review, December 13, 2026

The renderer clips whole off-screen terrain rows and rejects off-screen
tile batches in the active and adjacent areas. Both keep their original
border geometry. Pointer picking still uses the full active surface.
Performance mode waits one tile before restoring tree and trim detail
on approach. Material handling allocates fewer temporary objects and
waystone animation uses a reference owned by the area.

The terrain-visibility tour rendered the same frame with clipping off
and on in Performance mode. All six pixel comparisons matched.

| View | Desktop triangles before / after | Pixel 7 viewport before / after |
| --- | ---: | ---: |
| Town | 553,633 / 443,009 | 382,191 / 331,023 |
| Lake | 344,065 / 273,203 | 263,547 / 167,867 |
| North border | 311,005 / 176,125 | 304,419 / 147,619 |

The six views saved 2–9 draws per frame. Desktop and phone viewport
combat tours held a 16.7 ms median with 24 effects. The lighting tour
still showed a 33.4 ms p95 in portrait Quality at the lake, compared
with 33.3 ms before. Both viewports used the RTX 5080 Laptop GPU.
Physical phone frame times and memory use remain unverified.

Reviewed crossing, woodland and town captures. All 1,989 unit tests
and the production build passed. See tmp/p13base.log, tmp/p13final.log,
tmp/p13check.log and tmp/p13verify.log. Local build index-nadQiaiH.js
is undeployed.

## Phase 14 review, December 13, 2026

The Warden's jumping pose follows signed vertical speed. Knees tuck at
the apex, legs extend on descent and landing compression scales with
fall speed. Actions, mounts and levitation retain their own poses.
Wild creatures glance toward the player within six tiles in front of
them. Heavy species turn more slowly. Aggressive creatures stay alert
while stationary. These changes affect animation only. Reduced motion
suppresses the added gestures. Camera movement and game rules are unchanged.

The live third-person jump test passed with Space and the phone swipe
control. The desktop motion preview covers jumping, landing and combat
in tmp/wood-p14/motion.webm. Reviewed the apex, landing and impact frames.
Both woodland movement samples held a 16.7 ms median and 16.7–16.8 ms p95
on the RTX 5080 Laptop GPU. The phone viewport uses the same GPU.
Physical phone review remains pending. See tmp/p14art.log and tmp/p14live.log.
The production build index-D1TI7-fy.js is undeployed.

## Phase 15 review, December 14, 2026

Ground cover bends along a short trail and recovers after the player
passes. Landing briefly widens the contact area. Styled water draws a
speed-dependent wake behind the rowboat and ripples at the rendered
bobber, with a stronger pulse on a bite. These effects reuse the existing
grass and water shaders. Reduced motion clears all contacts. No new
geometry, draw calls, simulation state or camera movement.

All 1,994 unit tests and the production build passed. Reviewed rowing
and resting captures in both viewports. The desktop fishing test passed
through catch and reload. Woodland movement held a 16.7 ms median and
16.7–16.8 ms p95 on the RTX 5080 Laptop GPU. Physical phone performance
remains unverified. See tmp/p15row.log, tmp/p15fish.log and tmp/p15art.log.
Local build index-CQepf2Bw.js is undeployed.

## Phase 16 review, December 14, 2026

Meadows roll in broad waves, forests have long ridges, thickets have
clustered knolls and marshes have low hummocks. The relief returns to
the shared height near area edges. Existing route, settlement, water
and property masks still apply. Collision and saves are unchanged.
Regional ground pigments, wet soil bands and varied shoreline blades
use the existing materials and reed batch. Grass roots now receive
the terrain height before the tips bend in the wind.

The matched desktop shoreline samples kept their draw counts and added
at most 117 triangles. All eight Performance samples across desktop and
phone viewports held a 16.7 ms median and 16.7–16.8 ms p95 on the RTX
5080 Laptop GPU. See tmp/p16ref.log, tmp/p16art.log and tmp/p16review.
Physical phone performance remains unverified. The full suite passed
1,996 tests, then all 13 woodland tests passed with the new grass
regression test included. Local build index-CMtIDXJk.js is undeployed.

## Phase 17 review, December 14, 2026

Quest and blueprint cards share a responsive layout that leaves the aiming
reticle clear. Pickup messages appear after rewards so the Collect button
stays in place. Enter works on focused reward buttons. Health turns amber
at half and red with an exclamation mark at one quarter. The hotbar uses
larger controls where space permits.

All 1,997 unit tests passed. Chromium passed 13 desktop browser checks,
four additional phone-emulation checks and two interface tours. Reward
coverage includes 568x320, 844x390, 390x844 and 1280x720. The nine interface
samples measured 16.7 ms median and 16.7–16.8 ms p95 on the RTX 5080 Laptop
GPU. Physical phone performance remains unverified. See tmp/p17art.log,
tmp/p17final.log and tmp/p17touch.log. Local build index-OqrjWJ75.js
is undeployed.

## Phase 18 review, December 14, 2026

The first-person glove styles now have stitched leather patches, articulated
metal plates or crossed wraps with a faceted clasp. The details share the
existing hand meshes. Both poses have a closed knuckle line. Equipment
changes replace the geometry without changing the camera or game state.

The isolated open-hand and grip review kept four draws on desktop and
phone emulation. The default pair stayed at 10,440 triangles. Salvager
gloves used 10,256, both sets of gauntlets 10,288 and spellwoven wraps
10,216. See tests/perf/glove-art.perf.ts and tmp/p18final.log. These
counts measure geometry only. Physical phone performance remains unverified.
All 1,998 unit tests and the production build passed. The local build
index-CF0HqtrF.js is undeployed.

## Phase 19 review, December 14, 2026

Third-person cloaks have distinct hems, embroidery and fasteners. The
Traveller uses the starter bedroll when present, the Warden has paired
shoulder pieces and the Starwoven stars sit clear of the pack. All three
use the existing cloth animation and replace the default leaf brooch.

The desktop character stage showed 11 visible meshes per equipped Warden,
down from 12 with the starter coat. Standing and running counts were
10,300 triangles for Traveller, 10,540 for Warden and 10,308 for Starwoven.
See tmp/p19base.log, tmp/p19final.log and tests/perf/cloak-art.perf.ts.
These are isolated character counts. Physical phone performance remains
unverified. Both art tests, 2,000 unit tests and the local production build
passed. Build index-DmulWFmF.js is undeployed.

## Phase 20 review, December 14, 2026

The Choirsilk Hood now covers the head with sea-blue cloth and silver
binding. It previously shared the Arcanist's Circlet model. The circlet
has a faceted violet stone, the Beastkeeper's Hood has paired leaves and
the Hollow Helmet has a continuous brow and rear guard.

Front, side and rear desktop captures kept three visible meshes per head.
Triangle counts including face and eyes fell from 3,096 to 2,780 for Hollow,
2,816 to 2,788 for Beastkeeper, 2,512 to 2,424 for Arcanist and 2,512 to
2,500 for Choirsilk. See tmp/p20ref.log and tmp/p20final.log. These are
isolated model counts. Physical phone performance remains unverified.
All 2,001 unit tests, three desktop art checks and the production build
passed. Local build index-CqbYqXty.js is undeployed.

## Phase 21 review, December 14, 2026

The Hollow Breastplate has overlapping plates, the Trailfinder's Jacket
has offset pockets and the Arcanist's Robes have a split skirt. All three
use the original animated sleeves. Changing other gear preserves sleeve
colours without uploading them again.

The desktop comparison with matching cloaks reduced visible meshes from
13 to 11 per character. Triangle counts fell from 10,016 to 9,308 for the
breastplate, 9,352 to 9,132 for the jacket and 9,280 to 8,972 for the robes.
See tmp/p21ref.log and tmp/p21final.log. Physical phone performance remains
unverified. All 2,003 unit tests, four desktop rendering checks and the
production build passed. Local build index-2aQT8-xs.js is undeployed.

## Phase 22 review, December 14, 2026

Hollow and Deepstone Greaves have overlapping plates and distinct knee
guards. Ranger's Trousers have side pockets and leather patches. Runic
Leggings have crossed embroidery and turquoise stones. Iron Sabatons,
Scout's Boots and Mistwalker's Shoes have plated, laced and leaf-trimmed
uppers respectively. Each leg uses one mesh with the original knee and
ankle animation. Changing unrelated slots keeps the leg buffers intact.

Desktop and phone-viewport checks passed at rest and running. The four
tested leg and boot pairs dropped from 10 visible meshes to 2 and from
4,204 triangles to 1,400–1,776. See tests/perf/leg-art.perf.ts and
tmp/p22ref.log and tmp/p22final.log. These isolated counts do not measure
physical phone performance. All 2,007 unit tests and the production build
passed. Local build index-v7KQYzKU.js is undeployed.
