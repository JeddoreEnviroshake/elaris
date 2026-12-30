# Elemental temple art handoff — November 18, 2026

## North-facing Earth exterior and solid walls

The user explicitly authorized the minimal content/simulation changes needed
for this request, overriding the earlier folder split for these changes only.
Earth's entire exterior now rotates 180 degrees around (80,80). Its door is
at (80,28), faces north, and exits to clear ground at (80,26). Existing saved
instances that stored the old south exit resolve to the current north door.

`content/earthTempleExterior.ts` shares the art frame, cliff placements and
structural footprint with the renderer and terrain collision. The base,
vestibule wings, jambs, buttresses and cliffs are solid; the central doorway
corridor remains open. Legacy player bridges/channels cannot override those
walls, but no player buildings are deleted. Generic ridge rocks are not drawn
over the authored ziggurat geometry. Other temple exteriors/interiors retain
their previous orientation and rules.

Validation: production build passed; all ten new exterior/movement tests passed.
A live browser check entered through the new north door and verified that an
old saved south exit returns to north-side walkable ground, with no browser
errors. Full suite: 1,519 passed / one failure at the old supply-cache interaction
in tests/unit/temples.test.ts:354, during Claude's concurrent removal of supply
caches. That unrelated test/rules change was left untouched.

The Earth entry fixtures now read the authoritative door instead of the old
south coordinates. Screenshot: `tmp/temple-art/earth-north-entrance-current.png`.
No commit or deployment was made.

## Earth dressing is integrated

Claude's grey Earth instance, exported puzzle-part state contract and boss
behaviour were present and passing the production build and unit suite before
this pass. The Earth renderer now uses the art kit through the existing
`templePlaceholders/` exports. Export names/create/update contracts are retained;
`update` accepts an optional reduced-motion argument for presentation only.

No simulation, content, configuration, persistence or test files were edited
by this art pass. Puzzle coordinates, footprints, room sizes, collision, gate
checks, tool requirements, boss deadlines, damage and reward grants are unchanged.
Fire, Water and Air interiors remain untouched and await user authorization.

## Renderers and assets

- `earthTempleArt.ts` and `templePlaceholders/earthAdapter.ts`: carved Target
  Sigils, valves/vents, plates, push blocks, cracked walls, roots, bramble,
  shrines and mana pools. Reads saved states directly, including timed sigil
  fractions, pressedBy, vent deadlines, intact/burning/gone and attuned.
  Sigil heights and push-block tile positions come from Claude's contract.
- `templePlaceholders/shell.ts`: instanced stone floors and boundary walls
  sample `templeLayoutTerrain` exactly. Overhead walls cut away to reveal paths;
  first-person walls keep their original full height. No room data changes.
- `templeFogArt.ts`: haze fits the authored rectangles. Boss haze cuts out all
  three exact clean-air circles in the shader. Ambient drift freezes under
  reduced motion. No particles, lights or postprocessing passes are added.
- `stoneWardenArt.ts`: articulated stone/root guardian, three independently lit
  back seams, charge stride, stuck pose, raised-fist slam and bounded dust ring.
  Phase poses read existing WARDEN constants and saved deadlines, never advance
  the boss or resolve hits. Broken seams remain dark. All coordinates/facing
  come from saved boss state. Reduced motion uses steady phase poses.
- `moltenHeartArt.ts`: Fireball core, ember threads, twelve bounded motes and a
  short claim flourish. A saved false-to-true claimed transition triggers the
  effect; loading an already-claimed altar does not replay it. Effects stop
  after the visual flourish. Spell unlocks and rewards remain simulation-owned.
- Earth doors/shortcut doors, lowered bridges, braziers, mask/arrow caches and
  the exit frame now use the same carved stone, moss and brass vocabulary.
- `Elaris3DRenderer.ts`: Earth interiors use the shell instead of submitting
  hidden meadow/ridge terrain, retire the old vegetation reference and use
  existing lights with an indoor palette. The exterior sky dome hides inside.
  Leaving restores the normal exterior composition.

The original four exterior models and `src/ui/templeIcons.ts` remain available.
Door sockets accept `{earth,fire,water,air}` booleans; Fire's seal is a render
input. The UI icon helpers remain ready for the hotbar/world-map rules owner to
wire. This pass did not edit those concurrently owned UI files.

## Validation

- Final production build passed (native Vite config loader).
- All 1,510 unit tests passed, 139 files.
- Earth browser cases passed on desktop and phone viewport: puzzle interactions,
  boss defeat, Fireball reward, bramble shortcut, saved exit, migration/fade notice.
  Initial desktop walkthrough finished all actions but reported two writer-lease
  page errors at its final check. Its isolated rerun passed. No persistence or
  test-fixture changes were made; investigate the release/save race if it recurs.
- 22 actual-game desktop/phone captures, overhead and first person, had no
  browser or shader errors. Measured rendering CPU p95 was 0.7–2.1 ms, below
  124 draws and 382,000 triangles in that pass. These are stationary desktop GPU
  measurements with phone viewport emulation, not physical-phone certification
  or a measurement of the open-world plan's relative streaming budget.
- Twelve additional art checks passed: state inputs remain unmodified; three
  seams/exposed and broken states; charge motion; reduced-motion stability;
  slam pose/fog; claim flourish cleanup and no replay after loading.

Local review artifacts: `tmp/temple-art/earth-dressed-overview.png`,
`stone-warden-seams-review.png`, `earth-*-dressed.png`,
`earth-dressing-performance.json` and `earth-art-state-checks.json`.
The snapshot capture script pauses an isolated review world to show exact boss
poses; the production browser walkthroughs use the real controls and rules.
No commits or deployment were made.
