# Raiders built in Blender

One script per raider, sharing `raider_kit.py`. The GLB is generated: edit the
script and rebuild, never the GLB.

```
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/<kind>.py -- tmp/<kind>
```

The folder after `--` receives the `.blend` and maps for inspection. Add
`--reuse-maps` when only the motion changed; shape or colour changes need a bake.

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
