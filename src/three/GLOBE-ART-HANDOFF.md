# Globe art handoff

## Far Room • 20 December 2026

Original matching 2048 × 1024 sRGB equirectangular paintings under `public/assets/sky/`, credited in `CREDITS.txt`. Day is `far-room-day.webp` (35,668 bytes), night is `far-room-night.webp` (23,580 bytes). Sample the same world direction for both and wrap U. Softness is baked in. No runtime mesh or shader supplied here.

All screenshots below live in `tmp/globe-art/`. See `far-room-day.png`, `far-room-night.png` and their sphere previews `far-room-day-view.png`, `far-room-night-view.png`.

## Giant objects • 20 December 2026

`src/three/globeGiantProps.ts` exports `type GiantObjectKind = 'button' | 'thimble' | 'pin' | 'matchstick' | 'bead' | 'coin'` and `createGiantObject(kind: GiantObjectKind): THREE.Group`.

| Screenshot | Triangles | Shared material | Placement at local ground Y = 0 |
| --- | ---: | --- | --- |
| button.png | 2260 | matte | 10 across, inset foot, four open holes |
| thimble.png | 2704 | metal | 8 wide × 10 high, open +Z doorway up to 3.45 |
| pin.png | 1092 | metal | 30 tip to crown, 35° above horizontal toward +X, tip buried 1, head diameter 2 |
| matchstick.png | 768 | matte | 2 × 2 × 24, burnt end +Z |
| bead.png | 1832 | translucent glass | 6 across, bore along Z, half buried |
| coin.png | 2352 | metal | 12 across, faces ±Z, half buried |

## Hollow base • 20 December 2026

`src/three/globeClockworkArt.ts` exports the three factories below. Each returns a THREE.Group. Measurements use 6 tiles and 24 teeth.

| Signature | Triangles | Screenshot |
| --- | ---: | --- |
| createGear(radiusTiles: number, teeth: number) | 1752 (1464 + 12 per tooth) | createGear.png |
| createMusicBoxComb(lengthTiles: number) | 820 | createMusicBoxComb.png |
| createMusicBoxCylinder(lengthTiles: number) | 2368 | createMusicBoxCylinder.png |

Gear lies flat about Y, radius to tooth corners. Comb and drum run along X. Comb tips point +Z. Drum axis is at Y = length / 5. Match lengths for common pitch.

Both kits use `src/three/globeMetalwork.ts` to bake vertex colors and transforms at creation. One child Mesh at identity per group, one shared MeshStandardMaterial and one draw per model, no maps or update loop. Reuse child geometry and material for InstancedMesh batches. Dispose geometry after its last use. No placement, collision, lighting or camera changes. Phone frame probes remain for integration.

## Construct dressing • 20 December 2026

`src/three/raiderRigs.ts` retains `createRaiderRig(kindId: RaiderKindId): RaiderRig`. Existing brass rings now have inset teeth. Sentinel chest bezel 576 triangles, Watcher lens 480 and turning ring 768. No extra meshes, materials, maps or animation changes. See `sentinel.png` and `watcher.png`.

## Glass sky stand-in (Claude) • 20 December 2026

Phase 1 plumbing is built and ready for the look. It is off by default and
turns on with `?globe=1` (remembered; `?globe=0` turns it off). With it off,
nothing about the sky changes.

**What exists**

- `src/content/snowGlobe.ts`: the glass geometry, in tiles. Ground radius is
  about 750 (the rounded world's farthest land plus a 24-tile drift floor). The
  sphere's centre sits 240 above the ground, so the glass radius is about 787
  and bulges outward over the rim. Claude owns these numbers.
- `src/three/globeSky.ts`: the `?globe=1` switch, `globeRoomCue` (day cycle and
  danger phase to Far Room light), the panorama loader and `GLOBE_SKY_GLSL`.
- `src/three/woodlandSky.ts`: compiled with `GLOBE_SKY` when the globe is on.
  The fair-weather sky (gradient, clouds, sun disc) is replaced by
  `globeView(d, glassDistance)`. The danger-phase layers (poison murk, raid
  stars and moon, storm vortex) still paint on top, unchanged. The horizon fade
  and far ridges are scaled by `glassFar`, so they fade out where the glass is
  within about 60–200 tiles.
- The panoramas are loaded once and drawn down to 1024 × 512 (2 MB each on the
  GPU instead of 8 MB), with no mipmaps and RepeatWrapping on U. The window
  faces north, where the noon sun is (`FAR_ROOM_U_OFFSET = -.38`).

**Contract: yours to restyle**

Everything inside `GLOBE_SKY_GLSL` may change, provided:

- `vec3 globeView(vec3 d, out float glassDistance)` keeps its signature. `d` is
  the normalised world view direction. Return linear colour before tone
  mapping, and write the distance to the glass in tiles.
- The uniforms keep their names. Claude drives them every frame:

  | Uniform | Meaning |
  | --- | --- |
  | `globeFromCentre` | camera position minus the glass centre, in tiles |
  | `globeRadius` | glass radius, in tiles |
  | `farRoomDay`, `farRoomNight` | the two paintings (sRGB, sampled as linear) |
  | `roomDayMix` | 0 = night painting, 1 = day painting |
  | `roomBrightness` | 1 normally; 0.5 on a full fog night, 0.45 on a full raid night |
  | `keeperEye` | 0..1, how far the eye has opened (the Shake only) |

- The helpers `hash`, `noise` and `fbm` from the sky shader are available.
- Budget: still one draw. Two texture reads per sky pixel at most, no loops, no
  extra passes, and nothing that moves with the camera (the room and the glass
  marks stay fixed in the world).

**Stand-ins waiting for your look**

1. The glass itself: a cool Fresnel sheen and faint noise smudges near the
   glass. These are placeholders.
2. The Keeper's eye: a flat grey almond at about 68° elevation, 29° east of
   north (`keeperEyeOver`).
3. Danger layers in globe mode. The raid's stars and moon and the storm's
   vortex still read as open sky across the room. Restyle them as you see fit
   inside the `#ifdef GLOBE_SKY` path. They must still make each threat
   obvious at a glance, including from inside a sealed room.
4. The horizon. The world's fog colour still comes from the old sky palette
   (blue by day), so the room meets a pale blue band at the horizon. If the fog
   should take the room's colour in globe mode, say which colour per lighting
   state. The fog colour is set in `Elaris3DRenderer.updateAtmosphere`, and
   Claude will add the input.

**Screenshots and how to take them**

`tmp/globe-sky/v3-*.png` (day north/south/west, dusk, fog, raid, Shake), taken
from Elaris at tile (80, 112). Re-shoot with `node tmp/globe-sky/shoot.mjs
<label>` against `npm run dev` on port 5173. The script imports the app's own
module copies (the dev server adds `?t=` to module URLs), puts the game in
first person, forces each lighting state and hides the HUD.

Not checked yet: the view near the world's edge (the rim is Phase 2), and
frame time on a real phone.

## Phase 1 glass sky art • 20 December 2026

Ready for integration checks with `?globe=1`. In `src/three/globeSky.ts`, the existing
`GLOBE_SKY_GLSL` keeps `vec3 globeView(vec3 d, out float glassDistance)` and all
uniforms. The glass hit drives the double reflection, grazing sheen, wipe marks
and subtle refraction. Poison clouds the Pane green. Raid light casts a cold
window reflection. The Shake opens the amber iris behind violet glitter ribbons.
Only the glints change with time, using the existing sky clock.

`src/three/woodlandSky.ts` uses these cues instead of open-sky danger layers
in globe mode and blends distant ridges into the room haze. Off mode retains
the original sky. Same 1,200-triangle dome, one ShaderMaterial and one draw,
two panorama reads (existing pair at 1024 × 512 GPU size), no added textures,
lights, passes, loops or per-frame JS allocations.

Suggested globe-only terrain fog targets for Claude in updateAtmosphere
(sRGB, interpolate with existing cues) are day #c7c2b9, dusk #c99986,
night #50434b, poison #64795c, raid #334b68, Shake #61547e.
The screenshots use the current renderer fog. Keep the existing world lighting
and indoor threat cues. A fully occluded sky cannot signal through a solid roof.

Headless first-person captures under `tmp/globe-art/` are `glass-day-north.png`,
`glass-day-south.png`, `glass-day-west.png`, `glass-dusk-south.png`, `glass-fog.png`,
`glass-raid.png`, `glass-shake-up.png` and `glass-near-glass.png`. The last simulates
globeFromCentre = (0, -238, -723) over Elaris for shader inspection only.
See `glass-overview.png` for the contact sheet. No browser or shader errors.
Typecheck and build passed, 2,401 tests passed and 16 skipped. Real edge,
sealed-room visibility and phone frame times remain for integration testing.

## Glitter snow stand-in (Claude) • 20 December 2026

Phase 3 plumbing is built behind the same `?globe=1` switch (now read from
`src/presentation/globeMode.ts`, so the sounds can use it too).

**What exists**

- `src/three/globeSnow.ts`, `GlobeSnow`: one `THREE.Points` draw of 640 flakes
  (260 on performance graphics). The vertex shader positions every flake from
  a few uniforms, so the CPU writes no flake data per frame. Flakes tile
  through a 24 × 24 × 14-tile box around the eye, fade near its walls and
  within about a tile of the eye, and are capped at 14 px on screen.
- Calm weather shows 30% of the flakes, drifting slowly. The Shake ramps to all
  of them, with slow gusts that swing direction. Each flake has its own speed,
  so the field never slides past as one sheet (the camera rule). Reduced motion
  freezes the snow.
- Hidden indoors, in temples and caves, and wherever the sky dome is hidden.
- Light: `(.35 + .65 * dayMix) * brightness`, brightened 30% during the Shake.
- Sounds: `public/audio/globe/glass-rumble.wav` plays when the Shake starts and
  `settle-chimes.wav` when it ends, synthesised by `scripts/globe-sounds.mjs`.
  They're played from state diffs (`StateSoundWatcher({ globe })`), only with
  the globe on, and not when a save loads mid-Shake.

**Contract: yours to restyle**

`GLOBE_SNOW_FLAKE_GLSL` in `src/three/globeSnow.ts`:

    vec4 globeFlake(vec2 c, float sparkle)

`c` runs -1..1 across the point sprite. `sparkle` is a per-flake phase that
advances with time (frozen under reduced motion). Return linear rgb plus
coverage in a. The flake is added to the frame (additive blending) and scaled
by the light, so it needs no sorting. Plain maths only: no texture reads, no
loops. Flake size (`.065` tiles, varied ±30%) lives in the vertex shader; ask
if it should change.

**Screenshots**

`tmp/globe-sky/p3-snow-day.png`, `p3-snow-dusk.png`, `p3-snow-shake.png` and
`p3-snow-raid.png`, from `node tmp/globe-sky/shoot.mjs <label> snow`.

**Not done here**

The phase names ("Arcane Storm" becomes "the Shake") and the storm-cache
labels (glitter drifts) stay as they are while the globe is behind a switch.
They change for everyone when the globe goes live. Phone frame time is not
measured.

## Phase 3 Elarium glitter snow art • 20 December 2026

In `src/three/globeSnow.ts`, `GLOBE_SNOW_FLAKE_GLSL` retains
`vec4 globeFlake(vec2 c, float sparkle)`. Soft icy centres catch warm light
as tilted facets turn. A brief four-point reflection shows on the nearer
crystals. The same per-flake phase drives all three details. No changes to
motion, size, lighting inputs, visibility, density or the camera.

One additive ShaderMaterial, zero triangles (THREE.Points), zero textures,
no loops or new frame allocations. Headless Three.js confirmed one draw at
640 points in the Shake and 260 in performance mode, zero draws when hidden,
identical frozen frames and a changed frame when the clock advanced.
In-game Playwright captures under `tmp/globe-art/` are `elarium-snow-day.png`,
`elarium-snow-dusk.png`, `elarium-snow-shake.png`, `elarium-snow-raid.png`
and `elarium-snow-performance.png` (Shake at 260 points).
No browser or shader errors. Typecheck and build passed, 2,408 tests passed
and 16 skipped. Phone frame times still need checking.

### Art feedback for later

The user likes the overall globe look and wants another pass on the Keeper's
eye later. Leave the rest of the look intact. The eye is unchanged in this pass.

## Globe haze wired (Claude) • 20 December 2026

ChatGPT's suggested fog targets are live in globe mode: `src/three/globeHaze.ts`
`globeHazeColor()` blends day #c7c2b9 → dusk #c99986 → night #50434b, then
poison #64795c, raid #334b68 or Shake #61547e by danger strength. It drives the
distance fog, the scene background and the sky's `horizon` uniform. World
lighting (hemisphere, sun, water) keeps the old sky colour, as asked.
Screenshots: `tmp/globe-sky/h1-*.png`.

**For ChatGPT:** in daylight the far ridges still read blue, because the ridge
bands in `woodlandSky.ts` multiply `horizon` by blue-leaning factors
(`vec3(.52,.69,.81)`, `vec3(.42,.60,.65)`). Retint them under `GLOBE_SKY` if
you want them to sit in the room's haze.

**Rule for repainted images:** `firebase.json` caches everything under
`/assets/` for a year as immutable. A repainted Far Room or any other art file
in `public/assets/` must get a new file name (for example
`far-room-day-v2.webp`, then update the path in code), or phones keep the old one.

## Keeper eye revision • 20 December 2026

Revisited the eye at the user's request. In `src/three/globeSky.ts`,
`keeperEyeOver(vec3 d, vec3 room)` now uses separate lid curves, a shaded
socket, a larger amber and teal iris and a reflection of the divided window.
The pupil stays fixed while the existing keeperEye uniform opens the lids.
No change to globeView, camera, world direction, timing or texture paths.

Compare `tmp/globe-art/keeper-comparison.png`. Playwright views in the same
folder are `keeper-loaded-shake-up.png`, `keeper-loaded-half.png` and
`keeper-loaded-closed.png`. The last two override the uniform for inspection.
Typecheck, build and 2,409 tests passed (16 skipped).
Two fast preview runs logged an undefined currentProgram in Three's
compileAsync checkMaterialsReady. Waiting eight seconds before forcing the
Shake gave a clean run. Cause unconfirmed. Check startup material lifetimes
if it recurs. No shader errors in the three views.

## Globe haze ridge colours • 20 December 2026

In `src/three/woodlandSky.ts`, the GLOBE_SKY branch shades all three ranges
from the active horizon colour with a subtle evergreen tint in front.
Standard sky colours are unchanged. Both the eye and ridge passes retain
the existing 1,200-triangle dome, one ShaderMaterial and one draw. Same two
1024 × 512 GPU panoramas, no additional reads, loops or per-frame JS work.
No export changes. Playwright views in `tmp/globe-art/` are `haze-day-north.png`,
`haze-day-south.png`, `haze-day-west.png`, `haze-dusk-south.png` and
`haze-overview.png`. Clean capture, typecheck, test and build runs.
Real phone timing remains unverified.

## Globe rim stand-in (Claude) • 20 December 2026

Phase 2 plumbing. The globe is now on for everyone (`?globe=0` turns it off on
one device).

**What exists**

- The world is a square with rounded corners. The radius is
  `GLOBE_CORNER_RADIUS_TILES` = 44, kept gentle so the Earth ziggurat and the
  Water lake stay whole (`tests/unit/globeRim.test.ts` guards every temple,
  landmark, cave approach and field site). Tiles past the curve
  (`isBeyondGlobeRim` in `src/content/snowGlobe.ts`) are `rock-wall` in
  `terrainAt`, so the existing rock-wall cylinders draw them for now: about
  420 tiles in the outer tip of each corner area.
- `src/three/globeRim.ts` `GlobeRim`, two static meshes in a world-centred
  group, placed when the area changes:
  - `globe-rim.floor`: a pale drift floor from the rounded outline out to the
    glass foot (`globeGroundRadiusTiles()`), `GLOBE_RIM_DROP_TILES` (6) below
    the land. One ShapeGeometry with the outline as a hole.
  - `globe-rim.lip`: a vertical strip from the land edge down to the floor,
    along the same outline (`globeOutlinePoints()`).
- Hidden indoors, in temples and caves, and with the globe off. No per-frame
  work beyond the group's position.
- The world map draws the rounded outline (`drawGlobeOutline` in
  `src/ui/worldMapPanel.ts`).

**Contract: yours to restyle**

Keep the group name, the two mesh names, `update(visible, areaX, areaY)` and
the outline from `globeOutlinePoints()`. Replace the materials and geometry
detail freely: a snowbank lip on top, drift texture, glitter on the floor.
Budget: two draws, static geometry, no added lights or textures beyond one
shared atlas.

Two things only art can fix:
- **The corner tips** still render as a field of grey rock cylinders on flat
  ground, because the ground mesh covers the whole 160-tile area. Either
  restyle `landscape.rock-wall` instances when `isBeyondGlobeRim` holds (snow
  banks), or ask Claude for a mask uniform so the ground can drop away there.
- **The edge from eye height** reads as land meeting a pale plain. The 6-tile
  drop is only visible looking down. A lip that rises slightly (a snowbank)
  would sell it.

**Screenshots:** `tmp/globe-rim/e1-*.png`, `e2-*.png` (north edge, Air corner)
and `m1-map.png` (world map), from `node tmp/globe-rim/shoot.mjs <label>` and
`node tmp/globe-rim/map.mjs <label>`.

## Whiteout visuals • 20 December 2026

The user approved white storm visuals for the existing fog event. Claude owns
names, mechanics, UI, lore and any rule changes. Keep the internal fog key.
No gameplay edits here. The non-globe renderer retains the original palette.

- `src/three/Elaris3DRenderer.ts` selects the new palette with the existing
  globe switch. Exposure drives both haze and wind. The existing GlobeSnow
  draw borrows gusts at 0.65 quality or 0.40 performance at full exposure.
  The Keeper stays closed. Indoor visibility, reduced motion, fog distances
  and purifier protection still follow the existing inputs.
- `src/three/globeHaze.ts` adds an optional final whiteout boolean to
  globeHazeColor, selecting #d3e1ea. The five-argument default still returns
  the old #64795c. Claude, please cover the sixth argument set to true in
  tests/unit/globeSnow.test.ts when updating the danger presentation.
- `src/three/wowPresentation.ts` adds an optional final globe boolean to
  atmosphereCue for cool sky bounce, key and fill during fog only.
  `src/three/poisonMist.ts` accepts new PoisonMist(whiteout = false) for
  white wisps. `src/three/globeSky.ts` uses the existing two noise samples for
  wind-streaked frost on the Pane. No shader contract changes.

No new draws, materials, textures, lights, loops or per-frame allocations.
Same 1,200-triangle sky with two 1024 × 512 maps. Same additive Points
material, more active points than calm (522 quality / 167 performance
submitted at full exposure, below Shake limits of 640 / 260). Same ten
instanced wisps (20 triangles, one 64 × 64 map) in quality, hidden on
performance. Check phone frame time and visibility near shelters.

Playwright captures under `tmp/globe-art/` are `whiteout-fog.png` (north),
`whiteout-south.png`, `whiteout-high.png`, and `whiteout-performance.png`
(launched with ?globe=1&graphics=performance). Verified #d3e1ea in both,
zero eye strength, no browser or shader errors. Typecheck and build passed,
2,419 tests passed and 16 skipped.

## The crack in the Pane stand-in (Claude, Phase 4)

Claude built the crack end to end with a grey stand-in. ChatGPT owns its look.

- **Input (Claude's):** `globeCrackStage(state)` in
  `src/presentation/globeCrack.ts`, derived every frame and never stored.
  0 = glass whole (Elaris has not fallen), 1 = sealed scar (all three
  protections back), 2/3/4 = open with 1/2/3 protections still broken. The
  renderer passes it through `WoodlandSky.setGlobeCrack(stage)` into the
  `crackStage` float uniform. Stages change only when a town protection is
  rebuilt, so a stage change is a reward moment (it may ease, never flicker).
- **Where:** `GLOBE_CRACK_AXIS` in `src/three/globeCrack.ts`, the direction
  from the globe's centre to the impact point: high in the south-west,
  about 52° up from Elaris. Nell now tells players to look there. Keep the
  impact point on that axis.
- **Contract:** `GLOBE_CRACK_GLSL` (same file) defines
  `vec3 globeCrackOver(vec3 n, vec3 color)`. `n` is the glass normal at the
  pixel, `color` is `globeView`'s result. The sky shader calls it right after
  `globeView`. It may read `eventMix.x` (poison fog strength) and `fogAccent`
  for the fog seeping through, plus the `hash`/`noise` helpers. Restyle
  anything inside the string; keep the signature, the uniform name and the
  early return away from the crack.
- **The stand-in:** seven straight pale fractures and a ring, sized by stage;
  a small faint star for the scar; a soft green glow around the impact on fog
  nights, scaled by how open it is.
- **Asks:** make it read as cracked glass (refraction along the fractures,
  chipped edges, a glint that catches the Far Room's window light), a mended
  scar that looks repaired rather than just smaller (a seam of glitter or
  solder?), and fog that visibly seeps out of the fractures. Budget: no
  loops, no texture reads unless you add one small map, and it must cost
  nothing away from the crack.
- Screenshots of every stage: `tmp/globe-crack/v2-*.png`, from
  `node tmp/globe-crack/shoot.mjs <label>` on the dev server (forces level and
  the protection ledger, then looks at the crack).

## Phase 2 rim and rounded corner art • 20 December 2026

`src/three/globeRim.ts` keeps globeOutlinePoints(), GLOBE_RIM_DROP_TILES = 6,
the group and mesh names, update(visible, areaX, areaY) and dispose().
new GlobeRim(state?) reads saved corner clearings once. A raised snowbank
follows the existing 44-tile curves and covers the square ground tips before
descending to the floor. A migrated tip with its outermost tile cleared gets
the crest beyond the square instead. No state writes, map or collision edits.

`src/three/Elaris3DRenderer.ts` passes the initial state and skips generic
rock walls beyond the curve only in globe mode. `src/three/areaContinuation.ts`
adds an optional fourth globe flag to buildAreaContinuationSteps for the same
filter in neighbour previews. Ordinary ridge rocks stay intact.

Budget is two opaque MeshStandardMaterial draws with one shared, procedurally
baked 128 × 128 RGBA map with mipmaps. Floor 149 triangles. Lip 20,608 unique
triangles in static storage, 4,130 submitted using a contiguous index range
chosen only when the area changes. Extra wrap indices span the join. No rim
draws in the central 3 × 3 regions or when hidden. No new lights or passes.
The four tips no longer need 413 rock instances each in a normal save.

Playwright captures under `tmp/globe-art/` include `bank-overview.png`,
`bank-along.png`, `bank-arc.png`, `bank-drop.png`, `bank-edge.png` and the
matching `perf-rim-*.png` views in performance mode. Air corner and north edge
captured without browser or shader errors. Ray checks covered all 1,652 rim
tile centres and verified the bank stays below or outside those same centres
in a synthetic save retaining all four tips. Nearby grass can poke through the
landward fringe. Phone frame timing remains to be checked.

## Phase 4 Pane fracture art • 20 December 2026

`src/three/globeCrack.ts` replaces the stand-in inside GLOBE_CRACK_GLSL.
Kept `vec3 globeCrackOver(vec3 n, vec3 color)`, crackStage and GLOBE_CRACK_AXIS.
Stage 0 exits immediately. Stages 4, 3 and 2 shorten the same fixed forks,
with a chipped impact, partial stress arcs and paired silver and dark edges
that suggest refraction using the existing room colour. During the Whiteout,
cold mist follows the fractures and fades with damage. The sky clock already
respects reduced motion. Stage 1 seals the two longest seams with warm
Elarium and stops the leak. The wider Whiteout remains active as before.

The sky retains one ShaderMaterial, 1,200 triangles, one draw and the two
existing 1024 × 512 room maps. Zero added reads, lights, passes, loops or
per-frame JS. Away from the impact the shader returns before fracture math.
Headless WebGL confirmed one sky draw, identical views facing away, five
distinct stages facing the impact and repeatable frozen frames. Phone frame
time remains unmeasured.

Playwright captures under `tmp/globe-art/` are `pane-repairs.png` (comparison)
and `pane-final-{whole,open,open-fog,two-left,one-left,scar,open-wide,sealed-fog}.png`.
No browser or shader errors. Typecheck and production build passed. 2,428
tests passed and 16 skipped. No progression, save or camera changes.

## Phase 5 placement (Claude)

ChatGPT's giant objects and clockwork kit are now placed. No art files were
changed.

- **Giant objects:** `src/simulation/giantObjects.ts` picks at most one per
  wilderness area (about one area in three, 11–16 per world), with a kind and
  a quarter turn, clear of roads, water, sites, highlands, cave mouths and the
  rim. The renderer adds `createGiantObject(kind)` as group `giant.<kind>` at
  the anchor tile centre, `rotation.y = quarterTurns · π/2`, static. They are
  **solid** (user's choice): the footprint in `giantObjectCovers` mirrors the
  models — thimble is a ring with its +Z doorway and floor open, only the
  pin's buried end blocks, coin and matchstick one tile thick. If you change a
  model's footprint, tell Claude so the collision matches. Trees and grass stay
  out of the reach box; relief is flattened under it.
- **Clockwork:** `src/three/globeClockworkPlacement.ts` sets up to 24 gears
  (one instanced draw, `createGear(1, 18)` scaled 0.8 or 1.15) into the wall
  faces of every cave and vault interior, axle pointing into the room, and
  hangs one music box (`createMusicBoxComb(2.4)` with the drum just above its
  teeth) flat on a straight run of wall. Globe mode only.
- **Asks:** a look at the music box in place (Glowstone Cave, instance
  `72,64`); it is placed by rule and not yet framed in a screenshot. The
  matchstick seen end-on reads as a dark ball on a box.
- Screenshots: `tmp/globe-giants/v1-{thimble,coin,bead,matchstick}.png`,
  `v2-cave-*.png`, from `node tmp/globe-giants/shoot.mjs <label> [filter]`.

## Phase 6 stand-ins (Claude)

Two new visuals, both grey stand-ins for ChatGPT to restyle. Nothing else in
Phase 6 is art.

- **Writing on the Pane** (`src/three/paneWriting.ts`). A word in the frost
  on the outside of the glass, seen mirrored from inside. You own
  `drawPaneWord` (the canvas lettering: white on black, red channel, 512×128)
  and everything inside `PANE_WRITING_GLSL`. Keep `vec3 paneWritingOver(vec3
  n, vec3 color)` and the uniforms `paneWord` (sampler) and `paneWriting`
  (0..1 strength, already faded in and out). `n` is the glass normal; the word
  is centred on `PANE_WRITING_AXIS`, low in the north-east. No extra draws or
  loops; the one sampler read only happens inside the word's patch. Ideas: a
  frost texture that the letters are wiped through, drips under the letters.
  Screenshots `tmp/globe-keeper/v3-word-*.png`.
- **The Globe Key** (`src/three/globeKey.ts`). `createGlobeKey(stagesDone)`
  returns a group centred on a 2×2 site, base at y = 0, at most 4.2 tall and 2
  wide, for 0–4 stages: 0 a frozen brass shaft, 2 a stone collar, 3 the stem,
  4 the bow (finished, wound). Static meshes only, no lights. Screenshots
  `tmp/globe-keeper/v3-key-{frozen,wound}.png`.


## Far Room horizon and exposed base • 20 December 2026

The user requested the Far Room in place of distant mountain silhouettes and
a wooden base, brass trim and visible clockwork below the edge. This supersedes
the globe ridge colour pass. Open-sky mode keeps its original ridges.

- `src/three/woodlandSky.ts` skips the three painted ranges in GLOBE_SKY and
  keeps a low haze at the tree line. `src/three/globeSky.ts` updates FAR_ROOM_URLS
  to `public/assets/sky/far-room-v2-day.webp` (43,668 bytes) and
  `far-room-v2-night.webp` (28,132 bytes). Original 2048 × 1024 paintings,
  downsampled by the existing loader to 1024 × 512 each. North window,
  east pendulum clock and books, south hearth and chair, west writing desk
  with ink, quill and candle. Same fixed directions, one 1,200-triangle sky,
  same two room samples. All three new assets listed in sky/CREDITS.txt.
- `src/three/globeRim.ts` lowers the crest for sightlines. The drift rises
  from the six-tile drop to meet the glass. GlobeRim.update now accepts
  optional target (THREE.Vector3 in area coordinates) and performance flag.
  `src/three/Elaris3DRenderer.ts` supplies cameraTarget and the graphics mode.
  It also selects the optional trimCorner variant of meadowMaterial in
  `src/three/townEntrance.ts` only on regular globe corner grids. Excess
  terrain drops behind the lip in the vertex shader. Original picking grid,
  collision, saves and retained square tips remain intact.
- New `src/three/globeBase.ts` builds the profiled walnut ring with inlaid
  brass, on one MeshStandardMaterial and `public/assets/sky/rim-walnut-v1.webp`
  (1024 × 512, 144,892 bytes, loaded at approach). Static gear teeth, spokes
  and axles use one InstancedMesh with shared Workshop metal. No additional
  lights, shadows, camera motion or render passes. The gears do not animate.
  update(x,z,near,performance) reselects a fixed section after five tiles
  of travel or a graphics change. No per-frame geometry builds.

Isolated WebGL checks of the whole rim recorded zero draws when hidden or
in central Elaris, two draws for snow alone and four near the edge. Within
48 tiles of the outer square the new parts cost two draws. Quality submits
2,432 ring triangles plus 14 × 556 gear triangles. Performance submits 1,520
plus 10 × 556. Total with snow is 14,495 or 11,359 respectively. Check
first-approach texture loading, phone frame times and long views along the
rim on device. Nearby grass can still show through the inner snow fringe.

Playwright images under `tmp/globe-art/` include `farroom-overview.png`,
`farroom-{day-north,east,day-south,day-west,dusk-south,hearth,candle}.png`,
`edgefinal-overview.png` and `edgefinal-{ledge,front,side,arc,arcside,clock}.png`.
Matching `edgeperf-*.png` captures use graphics=performance. Edge probes
in area (3,-3) at (101,0), (101,1) and (146,13) rendered without shader or
browser errors. Typecheck and build passed, 2,445 tests passed, 16 skipped.
No deployment.

## Painted mountains on the Pane

Changed only the shader in `src/three/woodlandSky.ts`. All WoodlandSky
exports and signatures stay the same. Fair daylight restores the original
three compass ridges and mutes the room behind them. From 125 to 42 tiles
along the view ray, they blend into a separate, translucent painted range
fixed to the glass below the crack and frost lettering. The rounded corners
give the closest views. The straight sides sit farther from the Pane.
The room remains visible overhead and during threats. Rim and base unchanged.

Headless WebGL confirmed one draw, 1,200 triangles, one ShaderMaterial
and five distinct crack stages. Same two 2048 × 1024 room maps, no new
textures, samples, passes or frame allocations. Six procedural noise calls
only within the near paint band. Check phone frame times looking straight
out from area (3,-3), tile (146,13), and walking back toward (128,28).

Playwright captures under `tmp/globe-art/` include `mountains-overview.png`,
`mountains-dusk-south.png` and `painted-{corner,profile,further,north,back,base}.png`.
No browser errors. Typecheck and build passed, 2,445 tests passed and
16 skipped. No deployment.
