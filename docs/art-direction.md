# Elaris Art Direction

## Primary 3D presentation: painted woodland fantasy

### Old Cinder Quarry — deployed landmark pass, November 26, 2026

Cinderpost's first authored focal point is an abandoned quarry below a broken
mining lookout. Pale worked faces contrast with its natural basalt crowns;
chisel scars, angular fallen stone, low scree and sparse timber debris suggest
past use. A weathered hoist and missing roof boards carry the distant silhouette.
Keep this visibly ruined: it is scenery, with no completed service or new
resident restoration state. A worn track connects to the trade road and broad
bench ramps climb to the lookout. Keep the existing natural mountains intact.

Shared cut-stone, ramp, boulder and timber solids drive rendering, footing and
collision. At most four merged meshes add no textures or lights. Saved clearings
clip the landmark; schema 127 reconciles only Cinderpost. First/third-person and
portrait-phone captures have been inspected. The quarry is deployed to Elaris;
actual-phone exploration feedback is pending. See `src/content/cinderpostQuarry.ts`,
`src/three/cinderpostQuarryArt.ts` and `graphics-improvement-plan.md`.

### Regional highland expansion — deployed November 26, 2026

The user approved the Ironwatch formations after trying them on the phone.
Other wilderness highlands now use region-specific compositions: elongated
slate ridge country, pale chalk tablelands, ironstone crowns or mixed passes.
Cinderpost favours darker basalt-tinted crowns. Do not repeat the three reference
formations as a fixed set in every area. Neighbouring generated regions have
different families; wet plots can reduce the number/size without changing water.

Seeded proportions, heights, rotations, mirrored approaches, bent shoulders and
exposed-rock erosion vary silhouettes and climbs. Routes follow the same surface
transformation; erosion stays away from the climb. Quiet plateau/rim walks,
crossing ridge trails and compact notch ascents retain their different rhythms.
The map, movement, clipping and camera use the same solid facets. Regional geology
uses the existing materials with bounded colour shifts, no additional assets or
lighting. Ironwatch, Silverfall, temples and non-mountain landforms stay authored
as before. The regional expansion is live; schema 126 protects old properties.
See `graphics-improvement-plan.md` and `src/content/regionalHighlands.ts`.

### Ironwatch mountain formation trial — November 26, 2026

Ironwatch (0,-3) trials three original landforms before a wider terrain rollout:
the Splitback's sloping slate shoulders and twin uneven peaks, Pale Table's
weathered limestone mesa and broad flat summit, and the Ember Teeth's narrow
rusty spires above a fractured southern notch. Their main walkable shelves rise 6.6, 4.4 and 8.8 blocks;
summit rock reaches 9.9 and 11 blocks on the ridge and crags respectively.
Sediment bands, fractures, mineral seams and low moss distinguish geology.
Each landform merges into one rock surface. Trails and the mesa's summit turf
use vertex colours; the trial adds no lights, textures or render passes.

Contours and optional affine surface heights own art, collision and map contours
together. Splitback has continuous faceted slopes and a pale winding gravel trail
in place of the terrace stack and central stair. A broken, steeper north face and
subdued irregular slate seams contrast with the longer south shoulder. Its
6.6-block resting shelf sits between peaks of 9.9 and 8.8 blocks. Pale Table has
scalloped shoulders, quiet sediment bands and a broad western rim walk to its
4.4-block summit. Ember Teeth have three unequal pointed spires (11 / 8.5 / 6.6)
and shorter turns through a tight notch to an 8.8-block resting ledge. Both use
continuous slopes, replacing their shelf stacks and stairs. Mineral lines remain
subtle on limestone and broken on rust rock, so geometry carries the identity.
Dry plots avoid roads, water and the service precinct. A denser plot search and
smaller footprints accommodate watery seeds without filling their rivers.
Clear-weather Ironwatch uses the existing longer vista fog range even at ground
level; danger atmosphere still wins. Existing property is protected through the
123 save migration, followed by 124 for Splitback and 125 for the other two. Other regions and
resident restoration remain unchanged.
See `graphics-improvement-plan.md` for review criteria and the remaining terrain
priorities. All three were deployed November 26 and approved by the user after
the phone playtest. They remain the reference for subsequent terrain work.

### Elaris to Silverfall material study

The north road and Silverfall Heights now use original seamless turf, compacted
gravel, weathered limestone and paving surfaces, with normal relief and varying
roughness. Ground shoulders blend earth back into turf. Moss darkens the feet
of the cliffs; a damp gravel strip, finer reeds and a visible shallow lakebed
connect dry ground to the lake. These are presentation changes over the existing
terrain, stairs, jump, water contour and saved construction.

Two shared 512×512 atlases contain colour/occlusion and normal/roughness. Vite
gives them content-hashed offline URLs. They add approximately 0.87 MiB to the
download and 2.67 MiB including GPU mipmaps. Run
`node scripts/generate-route-surfaces.mjs` to regenerate the original maps.
Atlas sampling uses continuous derivatives; distant relief fades before it
shimmers. Performance mode keeps the colour detail with simpler lighting.

Original tapered grass and small stones draw in bounded 16-tile patches,
including the actual neighbouring area at the north border. Planting avoids
roads, paving, stairs, water, service footprints and saved clearings. Player
construction suppresses overlapping instances and removing it restores them.
Wind respects reduced motion. Silverfall's rigid stonework merges by material
and 24-tile cell; the journal and shortcut bars keep their independent states.
No new lights, render targets or postprocessing passes are introduced.

The route review and safety checks live in `tests/perf/silverfall-*.perf.ts`;
the real climb/save walkthrough also runs through
`tests/perf/playwright.silverfall.config.ts`. Desktop GPU captures with Pixel 7
dimensions verify layout and rendering budgets, not physical-phone frame rates.

### Crafted interface

`interface.css` refines the shared woodland controls into carved pine plates,
parchment inventory cells and brass folio edges. The journal retains its tabs and
actions, with an atlas portrait, existing level/coin summary and current location.
World, service, facility and item menus share typography, focus rings and surface
hierarchy. The welcome view uses the original local `journal-woodland.svg`, with
the town gate, layered forest and a quiet winding trail. No remote fonts, image
services or additional WebGL contexts are used.

HUD status remains in the original corner stacks. Health, stamina and mana have
local symbols while keeping their textual and screen-reader names. Portrait-phone
hotbars sit above the movement/action controls; placement readouts occupy the
lower field rather than the aiming area. Short landscape layouts keep their
compact side navigation. Safe-area, keyboard, reduced-motion, higher-contrast and
forced-colour handling are retained. Rewards have steady gold frames, with bounded
arrival/collection effects, rather than repeating glow repaints.

Icons retain identical SVG nodes between requests, and hotbar slots refresh only
when their displayed equipment, stock or wear changes. The journal's existing
inventory reconciliation and paused world drawing are preserved. These changes
do not alter save schemas, inventories, equipment, crafting or gameplay timing.
`interface-art.spec.ts` captures welcome, HUD, six journal sections and item cards
at desktop, phone and landscape sizes, verifies saved progress, and measures held
movement; artifacts are written to `tmp/interface-art/`. Device emulation on a
desktop GPU does not establish physical-phone performance.

### Furnished rooms and player construction

All 32 furniture prefabs use original vertex-painted sculpts sized to the existing
layout and collider clearances. Recessed stone fireboxes, copper hoods, shaped
anvils, stocked shelves, leather-bound books, carved pews, an inlaid altar,
patterned glazing, crockery and woven banners carry the exterior's material
language indoors. Static details merge into at most two surfaces per prop;
flames, floating books and runes retain independent motion groups. Room floors
use quieter borrowed stone/timber maps, joint lines and inlays. Low wall panelling
stays against the existing shell and leaves the original doorway open. Ruins
remain empty, room audio/hotspots are unchanged, and rooms still share one light.

All available player-built parts have matching native geometry: woven thatch,
pegged timber, coursed masonry and riveted patinated metal, alongside pitched-roof
storehouses, stocked worktables, carts, beds, kilns and crystal devices. Placed
doors retain their pivots; two gate leaves still span exactly two tiles. Rotated
facilities centre on the authoritative saved footprint. Garden/woodlot growth,
production indicators and upgrade ranks follow existing state. Emissive cores
replace per-facility point lights, keeping the scene's light count stable.

`ConstructionArt` caches immutable geometry and instances repeating floors,
walls, fences and bridges by definition and 12-tile cell. An edit updates that
membership without rebuilding neighbours. Moving hinges remain separate. Each
facility owns its materials; cached geometry survives depletion, demolition and
area travel and is disposed at renderer teardown. No save schema or simulation
rules change. `homestead-art.spec.ts` captures all eight rooms and validates a
saved dense homestead on desktop and a reduced-motion phone viewport; outputs
are in `tmp/homestead-art/`. Physical-phone performance requires device testing.
Facility dialogs defer quest and blueprint reward banners until they close, so
the banners cannot cover production and worker buttons on narrow screens.

### Whole-world finish

Service buildings retain their walk-in shells and original entrances. Original
merged trim adds chapel buttresses, a stone arch, rosette and open belfry;
armoury roof bastions; striped market and tavern awnings; a hayloft window and
wheat cupola at the farm; crystal lanterns and an orbital spire at the Arcanum;
and a banner gate and crest at the arena. Field settlements share the signs,
trade props and service-specific craft, including the authored forge hearth.
Ornate trim is omitted from ruins. No new collision or point lights are added.

`regionalPalette.ts` coordinates six habitat profiles: sage Elaris, golden
meadow, mossy silverwood forest, slate mountain, russet thicket and peat marsh.
Each profile controls ground pigments, root litter, undergrowth, water and haze.
Mountain ground uses mineral strata rather than the meadow map. Original
regional tree silhouettes use two merged surfaces and three variants per theme;
their immutable geometry is cached, while individual fade/wind materials remain
independent. The more detailed entrance grove stays intact. Low grass streams
with the existing bounded cell cache and avoids roads, water and saved property.

The remaining eight creatures receive layered fur and throat crests, moss and
etched stone, larger eyes, bark scoring, feather edging or moon-patterned wings.
Their original action joints, tool and saddle anchors, and animation timing are
unchanged. All nine remain under 8,000 triangles and twelve surface meshes. The
menu portraits are rendered again from these same models.

`tests/e2e/world-polish.spec.ts` tours all six themes in overhead and first
person, measures stationary and moving frames, and walks through the service
doors. Captures and timings are written to `tmp/world-polish/`. Unit checks cover
shared geometry ownership, door clearance, ruined trim and deterministic planting
clear of saved structures across the 49 world areas. These are presentation-only
changes: no world generation, economy, collision rules or save schema changes.

### Starter woodland slice

The west entrance is an original carved timber gateway with ashlar piers, a
patinated canopy, a readable Elaris plaque and two warm lanterns. Its opening
retains the saved gate/bridge axis and clearance. The forge retains its walk-in
shell and door, with a taller coursed chimney, copper extraction hood, firebrick
hearth and stacked fuel. Roof pigment is muted copper. Ruined buildings lose
their roof-level craft, fire and smoke as before.

Continuous signed-distance road verges soften the existing stone streets into
weathered soil and sage turf. Ground colour has broad moss variation, quiet
texture and foundation shading. These masks affect pixels only. Grove resource
trees use original branching oak sculpts and broad layered crowns; harvesting
still removes the same resource at the same saved position. Low tapered grass
blades form clustered undergrowth in one instanced draw. Wind bends the tips on
the GPU. Planting avoids roads, water, service shells and saved player structures;
adding or removing structures refreshes the undergrowth.

The warden has stronger teal/linen separation, edged lapels, shoulder folds and
a wider fern-embroidered cloak. Tuftle has pale seed-cotton puffs, mint facial
planes, larger expressive eyes and leaf buds. Both retain their original joints,
action timing, tool pivots, foot placement and mount contracts. The portrait atlas
is regenerated from the same rigs.

Sky/earth reflections are generated once locally; no remote light maps are
required. Static imported building modules merge by matching surface and texture
while doors, furnished rooms and actors remain independent. Identical named maps
within each curated pack share GPU textures. Resource contact-shadow matrices
upload only after resource changes, and wildlife shadows follow rendered poses.
Vegetation retains a bounded cache for backtracking: nine live cells plus at most
twelve cached cells overhead. Initial shared textures and hidden-room shaders
are prepared under the loading menu.

`tests/e2e/woodland-slice.spec.ts` captures the same seed on desktop and a touch
phone viewport, walks from the grove through the gate, checks rendering budgets
and reloads an existing companion/inventory save. Review captures and measured
timings go to `tmp/woodland-slice/`. Hardware desktop results with a phone viewport
do not establish performance on a physical phone.

The main game combines Quaternius' textured medieval architecture and nature
models with original articulated characters. Aim for an inviting woodland town:
quiet sage meadows, dark forest silhouettes, worn timber, warm windows and brass
details. Buildings have distinct roof pigments: copper at the forge, slate at
the chapel and armoury, moss at the market, wine at the tavern, violet at the
Arcanum and straw at the farm. Dormers, porches, arches and pointed tower caps
add variety without moving saved doors or building footprints.

- Terrain uses a locally bundled painted meadow map with broad seeded color
  variation. Keep its contrast below the buildings and characters. Roads sample
  continuously in world space and fade at their edges. Water blends shallow
  sage and deep teal, with restrained moving shoreline highlights.
- Warm sunlight, cool ambient fill and soft contact shadows ground the scene.
  The final image receives a subtle color grade, vignette and antialiasing;
  interface text stays outside the postprocessing pass. Time of day and danger
  lighting remain legible. Reduced motion freezes ambient water and foliage
  animation and disables character blinks.
- The player is a hooded woodland warden in teal cloth, worn leather, linen and
  brass, with a bedroll, satchel and folded embroidered cloak. Shape the torso,
  shoulders, hands and boots rather than stacking generic blocks. NPC palettes
  reuse the same outfit; background people use fewer surface subdivisions.
- First-person hands reuse the warden's teal sleeves, stitched leather bracers,
  linen and brass. Show the equipped tool and its material tier. Gathering,
  sword strikes, bow draws and casting follow the accepted action's progress;
  idle, walking and sprinting add no hand sway or camera movement. Reduced
  motion keeps steady hand poses. A separate foreground depth pass prevents
  nearby scenery from cutting through tools, with the same scene colour grade.
- Wildlife has coherent animal anatomy and a distinct silhouette for each
  species. Tuftle is a cotton-leaf grazer; Craghopper a stone frog with amber
  crystals; Glade Stag has dappling and branching antlers; Snarlfox has a long
  muzzle and cream-tipped brush. Masonmole has spade paws, Slingtail a curling
  ringed tail, Bulwark Boar bark plates and curved tusks, Quillfinch layered
  feathers and Mistmoth four moon-patterned wings. Use restrained vertex-painted
  variation, almond eyes and merged detail geometry. Keep each creature under
  8,000 triangles and twelve moving surface meshes.
- Preserve tool pivots, rig joints, animation states and saddle coordinates.
  Curved leather seats and woven blankets should fit beneath the seated player.
  Antlers and long tails need clear overhead labels. Reduced-motion poses must
  remain stable at different timestamps.
- Interiors use cutaway walls, worn wood and stone, woven rugs and open exits.
  Battle scenery extends behind the combatants while keeping the fighting lane
  clear and both actors in frame.
- Combat uses teal arcane threads with ivory cores, gold rune circles and
  crisp weapon crescents. Critical hits fracture into amber shards; misses
  dissolve beyond the target. Enemy Mistmoth spells use lavender, Snarlfox
  spells use ember, and Slingtail/Quillfinch replies use physical projectiles.
  Companion effects follow their ability: woven shields, rising healing leaves,
  canopy breezes or earthen shockwaves. Snares become three rotating rings and
  quiet leaf motes when a bond succeeds. Keep silhouettes and health text clear.
- Charge, release, impact and reply share a 1.15-second visual timeline.
  Projectile endpoints sample the same motion as the fighters; health and
  floating captions follow impact. Effects use two reusable instanced batches
  per stage with a hard limit of 24 cues, 192 glyphs and 512 shards, without
  new textures, dynamic lights or postprocessing passes. Reduced motion replaces
  travel and bursts with stationary low-opacity symbols and stable captions.
- The interface uses dark forest ink, parchment text, warm leather actions,
  fine brass borders and serif headings. Preserve readable labels, keyboard
  focus, contrast preferences and the existing accessible controls.
- Menus form a field journal: a leaf crest, serif chapter titles, brass frame,
  pine navigation and linen inventory tiles. Core sections come before the
  opening field guides. Desktop uses a scrolling side rail; phones use a
  horizontal chapter strip, with a compact side rail in short landscape views.
  Content scrolls independently inside a frame that fits the viewport.
- Resource silhouettes are local SVGs. Player and companion portraits are
  transparent renders of the original game rigs in one 1280×512 PNG atlas,
  bundled with a content hash and included offline. Regenerate it with
  `node scripts/render-ui-portraits.mjs` alongside the Vite server. Menus create
  no WebGL contexts and do not animate thumbnails.
- World signs and conversation nameplates use matching ink, brass and serif
  lettering. NPC nameplates retain the texture's aspect ratio so letters stay
  proportional and the label clears the character's face.
- Tabs have linked panels, arrow/Home/End navigation and a single tab stop.
  Modal focus stays inside the active item card or journal; Escape closes the
  item card first and returns to Menu when the journal closes. Preserve item
  cells and quest entries when their data has not changed. The last rendered
  world image serves as the journal backdrop, leaving rendering time for input
  and scrolling; deterministic simulation continues normally.
- Repeat scenery through instances; stream nearby planting in nine cells.
  Limit ambient creature traces to the player's surroundings and cap their
  accumulation. Shared maps remain alive across room and region changes.
  The shared simulation runs without a second renderer or hidden world sprites.

Historical sprite notes below remain as palette references. The game renders
only in 3D; these notes do not define an alternate renderer.

## Character motion

- The warden uses a coherent hip/torso/head hierarchy, bending elbows and knees,
  a two-bone foot solve, stance and swing intervals, and smooth pose transitions.
  Stride phase advances with travel. Fast travel uses a running cycle instead
  of speeding a short walking cycle beyond a readable cadence. Cloak sections
  lag behind the torso. Breathing, weight shifts, glances and blinks stay subtle.
- Axe chops, two-handed pick swings, sickle sweeps and berry picking have
  different body mechanics. The action's local progress drives the pose.
  Melee, a visible left-handed bow, spell casting and snare throws have authored
  wind-up, release and recovery phases. Hit and dodge reactions use the body
  and limbs rather than scaling the entire character.
- Tuftle compresses, hops and settles with delayed leaf motion. Craghopper
  crouches and pushes into a heavy springing leap. Stag uses long, phased steps;
  Snarlfox trots and bounds; Masonmole shuffles; Slingtail carries a delayed
  curling tail; Boar has short, heavy steps. Finch pecks and flicks its feathers;
  Moth hovers with cupped, lagging wing surfaces. Forelegs and hindlegs bend in
  opposite anatomical directions.
- A rider follows the mount's vertical motion and uses the same stride phase.
  Gathering, archery and casting layer over the seated legs. Saddle blankets
  follow the moving back instead of remaining fixed at the spawn height.
- Wild models follow the simulation's coordinates and turn toward travel or a
  selected target. Stationary animals use idle habits rather than fake walking.
  Animation never writes simulation coordinates, resolves damage, or delays an
  authoritative action. Battle presentation sequences player release, impact,
  enemy reply and terminal poses using the existing round duration.
- Soft limb, leaf, cloth and wing bends run on the existing merged surfaces;
  they add no geometry or extra surface draws. Matching depth and distance
  materials keep animated shadows accurate and are disposed with their models.
  Reduced motion freezes all ambient movement and keeps terminal outcomes clear.

## Core palette

| Use | Shadow | Dark | Mid | Light | Highlight |
| --- | --- | --- | --- | --- | --- |
| Ink/outline | `#0B120E` | `#17231C` | `#2A3B2F` | `#B9C7BA` | `#F5ECD6` |
| Grass | `#24352D` | `#36543B` | `#557A45` | `#73945A` | `#A7B96A` |
| Forest | `#16291F` | `#244331` | `#356246` | `#4E7955` | `#78A365` |
| Soil/wood | `#2B2119` | `#513A29` | `#7A5435` | `#A9794A` | `#D0A466` |
| Stone/iron | `#24292B` | `#454E50` | `#697375` | `#929B96` | `#CBD0C6` |
| Forge gold | `#53251B` | `#8F3F25` | `#D66A32` | `#E6B85C` | `#FFF0A6` |
| Tuftle | `#24392D` | `#397052` | `#5FB98A` | `#8DD0A2` | `#D9F0C7` |

## Sprite rules

- Light comes from upper-left. Top and left planes use the light ramp; lower-right edges use the shadow ramp.
- Interactive silhouettes use a one-source-pixel `#17231C` outline on their lower and right edges. Terrain tiles never receive full outlines.
- Grounding shadows are opaque pixel clusters at 18–28% black, no blur. Their center sits at the entity foot point.
- Player canvases are 24×32 with origin `(0.5, 0.875)`; feet land at source y=28. Creatures use 32×32 with origin `(0.5, 0.875)`. Resources use 24×32 with the same foot convention. Buildings align at top-left to their existing footprint.
- Never move a gameplay coordinate to compensate for a larger canvas. Resize the transparent canvas and use the category origin.

## Animation contract

- Walk: 4 frames at 8 fps (`step-left`, `contact`, `step-right`, `contact`). Idle: 2 frames at 2 fps maximum.
- Gather anticipation/impact/recover: 3 frames at 7 fps. Hurt: 2 frames at 8 fps. Defeat: 4 frames at 6 fps and hold the final frame.
- Locomotion changes only presentation. Simulation remains fixed-step and action resolution remains atomic.
- All animation frames in one sheet have identical integer dimensions. Horizontal flips are allowed for left/right only.

## Terrain density

- Quiet grass covers at least 75% of a normal viewport. Detail decals occupy at most one in eight tiles.
- Never repeat the same detail in adjacent tiles. Flower clusters are limited to one bright pixel group per 8×8-tile region.
- Forest transitions vary over a 2–4-tile band using deterministic edge noise. Decorative pixels never affect collision.
- Paths are 2–3 tiles wide, with irregular one-pixel edges and entrances kept clear.

## UI system

- Spacing scale: 4, 8, 12, 16, 24 px. Touch targets are at least 44×44 CSS px.
- Panels use square 2px borders (`#6F8A61`), a 2px outer dark keyline (`#0B120E`), and 4px corners. Selected borders use `#D5AE58`.
- Icons occupy a 20×20 box and share dark lower/right pixels. Essential state always retains a text or ARIA label.
- Display headings use bundled/system-safe `Trebuchet MS` at 700–800 weight; body copy uses the system UI stack. Pixel text is reserved for short labels at 12px or larger.
- HUD depth: world `0–899999`, world feedback `999000`, fixed HUD `10–29`, battle/modal `30+`, diagnostics `1000000`.

## Vertical-slice fixture

The reproducible slice starts from the default save at world tile 80,80 and contains the player, Blacksmith, Farm edge, Market edge, nearby resources, the core HUD/hotbar, and the nearest Tuftle encounter. Baseline screenshots live in `docs/screenshots/baseline/`; comparison captures use `390×844`, `844×390`, and `1280×720`.

## Object-state language

- Live resource nodes use a tall 24×32 silhouette; depleted nodes collapse into a low footprint at the same ground-contact point.
- Stone rubble stays neutral gray, iron tailings retain dark rock plus rust fragments, cut fiber leaves straight stalks, and picked berry bushes retain a thorny branch frame.
- Ore drops remain jagged rocks while processed ingots are stacked bars. Wood, stone, and fiber drops keep bundle-specific silhouettes.
- A Storage Box (small) raises its lid when it contains resources. Furnaces show idle, active flame, ready ingot, or blocked crossed-door states.
- Garden Beds and Woodlot Planters progress through planted, growing, and harvest-ready silhouettes.
- Wood construction uses board, plank, and brace patterns. Thatch construction uses cross-weave and bundled-straw patterns so material is not communicated by hue alone.

## Rocky highlands slice

- Mountain ground uses three deterministic elevation bands, broken ledge lines, slate scree, and sparse rust mineral seams. These marks are visual only and never add collision.
- Craghopper reads as a squat, spring-legged slate creature. Its three-point rust-gold crystal crest distinguishes it from loose stone and ore nodes at overworld scale.
- Hills encounters use the authored rocky-pass arena while preserving a clear central combat floor and the same upper-left lighting direction as the overworld sprites.

## Ancient forest slice

- Forest ground uses deterministic moss islands, exposed root runs, and restrained warm leaf litter. The marks stay decorative, sparse, and collision-free; the Elaris border retains its existing noisy transition band.
- Glade Stag reads as a slender pale-gold runner. Long legs, lifted neck, white face blaze, green tail accent, and a broad branching antler crown distinguish it from trees and round grazers.
- Forest encounters use an authored ancient-glade arena with deep canopy layers and upper-left dappled light. Roots and ferns frame the sides while the central combat floor stays open.
- Ambient leaves are capped, deterministic per scene, paused while hidden, and disabled when reduced motion is requested.
