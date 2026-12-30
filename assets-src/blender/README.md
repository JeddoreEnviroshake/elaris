# Raiders built in Blender

One script per raider, sharing `raider_kit.py`. The GLB is generated: edit the
script and rebuild, never the GLB.

```
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/<kind>.py -- tmp/<kind>
```

The folder after `--` receives the `.blend` and maps for inspection. Add
`--reuse-maps` when only the motion changed; shape or colour changes need a bake.

The shared exporter runs `actor_packing.py` for both wildlife and raiders. Both
detail levels use signed 8-bit normals, unsigned 16-bit UVs within the sheet
and four 16-bit weights totalling 65,535 per vertex. Positions, bone indices
and animation tracks retain Blender's precision. Run the creatureBodies and
raiderModels unit tests after export. For a visual check, use
`tests/perf/blender-compare.perf.ts` with the previous file and repeat with
`PART=<kind>-far` for the distant mesh.

## Adding a kind

1. Write `<kind>.py`. Use the pivots, size and facing (+z) the simulation expects:
   `RAIDER_BODY` in `src/content/raiders.ts`. Clips needed: `idle`, `walk`,
   `windup`, `open`, `stagger`, `attack` at 30 fps.
2. Add one line to `RAIDER_MODELS` in `src/three/raiderModels.ts`, and its limits
   to `tests/unit/raiderModels.test.ts`.
3. Compare looks: `KIND=<kind> npx playwright test -c tests/perf/playwright.perf.config.ts raider-model-art --project=desktop`
4. Compare cost: the same command with `raider-model-cost`.

## Rules

- No more draws or triangles than the rig it replaces, one material, one map set
  sized to the body (512 for the Sentinel, 256 for the Watcher, 384 for the soft-skinned Hollow), and a distant copy.
- `windup` is scrubbed by the simulation from 0 to 1. The weapon must arrive at
  exactly 1, and `open` must start in that pose.
- The glow map is only a mask; the game brightens it toward impact.
- Feet never sink: pass the foot bones as `ground`.
- Soft bodies: `flesh()` for the skin, `splay()` for limbs that hang beside the
  body. Watch the raised and staggered poses in the review picture for webbing.
- Dusk light in the game cools and saturates colour. Judge the hide in
  `game-desktop-quality.png` from `raider-model-cost`, not only the review picture.

## Elaris shops

`town_kit.py` builds a whole building as one mesh on one material. `town-sheet.py`
paints the shared strips (oak, lime, stone, tile, cloth and so on); rerun it only
when a surface changes. Each shop is one script, `market.py` being the first:

```
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/market.py -- tmp/market
blender --background --factory-startup --python assets-src/blender/town-review.py -- tmp/market market whole ruin
```

1. Match the shell, door and wall height the game uses: `townBuildingShell()` and
   `settlementWallHeight()`. The street front faces +z.
2. Export `whole`, `far`, `ruin`, `ruin-far` and `mended`. Keep the doorway and the
   middle of the room clear in all of them; the unit test walks through.
3. Ruins: build the standing part, then drop loose pieces with `settle()`.
4. Outdoor things stand at `SOIL` (-.08), not 0. Footings go below it.
5. Add one line to `SHOP_MODELS` in `src/three/shopModels.ts` and its limits to
   `tests/unit/shopModels.test.ts`.
   Key it by `shopModelId()`: the civic id, or `type@area` for an older regional shop.
6. Compare: `SHOP=<id> MODE=look|cost npx playwright test -c tests/perf/playwright.perf.config.ts shop-model --project=desktop`
   (add its viewpoints to `VIEWS` first). `shop-edges` in the same folder photographs
   the awkward cases: `CASES=rising,far,third,performance,night,missing`.

`market.py` is timber on a stone foot; `tavern.py` is full stone with an upper storey;
`weaponsmith.py` is one tall stone room open to its rafters, with a fire on the street;
`church.py` has a tower, pointed windows and coloured glass; `magic-shop.py` has a hipped
roof with curled corners, round windows, a bent hat (`bend()`) and stones that glow (`lit()`);
`armoury.py` has battlements, buttresses, `shield()`, `halberd()` and a `helm()` used at three sizes;
`arena.py` is an open ring with its own floor, tents (`canopy()`), banners and a `skull()`;
`street.py` puts six small lots in two models (`homes`, `stalls`), and bends a thatched roof with `bend_last()`.

In Verdant Reach, `farm.py` supplies walls for `verdant-stockyards.py` and
`verdant-feed-barn.py`, and thatch for the Stockyards. The Feed Barn has
its own gambrel roof. Export each separately. All three need only `whole`
and `far`. Both district halls rise with the ledger, including in border
scenery. Use `SHOP=verdant-stockyards` or `SHOP=verdant-feed-barn` with
the two performance tests above and `STATES=whole,rising` for costs.
The comparison keeps the other buildings unchanged. Use `CASES=region`
with `shop-edges` to see all three completed buildings together.

The street export also regenerates `src/three/streetShade.ts`. Run the full script
without `ONLY` before saving a change. Use `--shade-only` after the work folder
to preview the six half-tile ground bakes without exporting a GLB. The masks are
independent so a player-owned plot can remove exactly its own shade.

`harvest.py` paints the grocer's goods. The cut bases belong in a tray and
the onions and garlic are closed for viewing from below. `Build.paint_point`
supports a hand-shaped normal on a fixed vertex. The exporter keeps the town
sheet's horizontal repeat by moving connected UV islands by whole repeats.
Long strips can split at an existing triangle edge. All three corners of
each triangle move together. If a single face cannot fit or too many
corners would need a copy, the UVs stay floats. In that case
it tries 8-bit linear paint, retaining 16-bit paint for transparency and for
errors over five sRGB levels at worst or two at the 99th percentile.
A last weld shares only byte-identical attributes. Use the [model comparison checks](../../docs/blender-realism-results.md)
before accepting a change.
Review one lot with `SPOT=x,z` (its place from the model's middle) and the `lot` or `stall` views.
The Market and forge regenerate `src/three/marketShade.ts` and
`src/three/weaponsmithShade.ts` from both the standing and ruined meshes.
Keep each pair of contact masks together with the matching GLB.
The smithy's `bench` is an independent part with its own ground-level origin.
`smith_bench.py` supplies it. Use `VIEWS=bench,tools,horn` in the review
script with the `weaponsmith bench` arguments. Leave it in a full export so
it stays available when the smithy falls.
Fire baskets (`basket()`) and flat four-cornered faces (`quad()`) are in the kit.
Stone walls, their window fittings and corner stones are shared: `stone_wall()`,
`fittings()` and `quoins()` in the kit.
Lamps and lit glass can be put out for one building with its material's `lampsLit`.
Coloured glass: the stretch `PANES` of the `glass` strip is clear, so the face colour
becomes the glass colour (`pane()` in `church.py`). `panel()` keeps amber glass out of it.
The game draws one side of a face: `cloth(both=False)` can vanish there though Blender shows it.
The perf server (`tests/perf/vite.perf.config.mjs`) ignores edits to `src/`: restart it after one.
Distant copies: never stretch a stone or shingle strip up a tall face, it turns into streaks
or fades to white. Use plaster or slate there, and keep slate between .2 and .8 of its strip.
Roofs show only from above: anything that overhangs needs boards or a brim underneath.
A live fire is added by the game (`lightForge` in `townEntrance.ts`), never modelled.
Drop pieces that `grounded()` rejects: they landed on a keep-clear box, not on rubble.

Shade in the game is cold and dark. Paint wood lighter than looks right in Blender.
