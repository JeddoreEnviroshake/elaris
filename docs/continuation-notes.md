# Elaris development checkpoint

## Start here: whole-project handoff — December 30, 2026

Written for a new session with no earlier context. Sections below this one hold the detail; where they disagree on status, this one is newer.

**Live now:** https://elaris-abb6d.web.app serves `index-13b5Gr7R.js` (deployed and checked December 30). It matches commit `bf04266`. Save version 170, content version 132.

**Git:** branch `elemental-temples-earth`, pushed through `bf04266`. [Pull request 1](https://github.com/JeddoreEnviroshake/elaris/pull/1) into `main` is open. The Verdant work, the border-crossing and memory-leak fixes and the test updates were committed and pushed on December 30 in `bf04266`.

| Work | State | Committed | Live |
|---|---|---|---|
| Flying mounts with the shorter flight times | Built | Yes | Yes |
| Verdant Reach farm, Stockyards and Feed Barn models | Built | Yes | Yes |
| Verdant Reach landscape, V0–V7 | Complete December 30. Samsung quest and 15-minute heat walk passed. Implementation in bf04266. | Yes | Yes |
| Memory-leak fixes, `uploadAhead.ts` and `townEntrance.ts` | Built during V7 | Yes | Yes |

### Done since the December 23 town deploy

- **Town art and drawing cost** (`bf9f374` to `9b39d94`, December 25–26): lighter Market, street, forge and room models, animal shadows on hills, faster terrain painting. Live.
- **Performance Phases 1–4** (`5420a1b`, `8611de9`, `0702d42`, `e4039c3`): quest steps no longer rebuild the area, nothing out of view is drawn, and ceilings, plants and berry bushes are batched. Live. See [the plan](../render-performance-plan.md). Phase 5 (background workers) only if the phone still hitches while walking, and only on the user's go-ahead.
- **Phones kept old models after a deploy** (`ac31343`): fixed. Live.
- **Combat feel Phase 2** (`a9b2181`): every raider and creature warns before it hits. Live. See [the plan](../combat-feel-plan.md).
- **Building lessons and Hollow hunts** (`9466913`): lessons paid in salvage at the Workbench, regional guards with fixed drops, hunt tracking. Live. See [the design](building-materials-and-hollow-hunts.md).
- **Flying mounts:** mounts have their own set speeds. Quillfinch and Mistmoth can be flown on loan through Admin → Flight test or `?flight=1`. They have stamina, a forced landing and an autopilot to open ground. Nothing about flight is saved. The user found the first flight test smooth on their phone and says the stamina recovery rate feels good. Not built: riding your own tamed flyer, and saving stamina.
- **Verdant Reach:** three farm buildings, the windmill, pasture, orchard and Orin's optional job "The slipped belt". Live.

### Next

1. Active landscape is 02 Sylvaren (2,0). Read the [Sylvaren survey](sylvaren.md) for fixed anchors, screenshots, the before route and the next blockout step. The survey leaves runtime untouched. The Samsung Verdant run completed 18 laps and 36 crossings without covers or thermal throttling. See the [Verdant record](verdant-reach.md) for the remaining 4× stress-test caveat.
2. Performance mode now builds the neighbour on skipped draw ticks, prepares simplified shaders and streams resident rigs in pieces. It starts the neighbour 56 tiles from the border. Some 50–83 ms draw gaps remain at 4× slowdown on the computer, but not in the Samsung laps.
3. Separate queue: the Sylvaren Arcanum building, [plan](../blender-buildings-plan.md).
4. Waiting on the user's phone: stamina and Mistmoth, Performance Phases 1–4 (`?frames=1`), combat warnings, building lessons, the Blender town, and first-load time. No verdict is recorded for these.

### Easy to get wrong

- **`npm run deploy` publishes whatever is in this folder, including unfinished work.** Check `git status` first. If Sylvaren game code is in progress, build in a clean copy with only the intended changes. Deploy, push and commit only when the user asks.
- Never `git stash`, reset or check out over this folder. Unpushed commits and any uncommitted work exist only here.
- The side worktrees `confident-clarke-a37706`, `friendly-snyder-d5c2ac` and `sharp-maxwell-320c41` hold fixes that are already in this folder. Don't merge them again.
- The unit suite on December 30 passed 3,077 tests with 18 skipped.
- GitHub runs only the 31 browser tests in `playwright.ci.config.ts` (`npm run test:e2e:ci`), because its machines have no graphics card. Run the full suite locally. Once those checks pass, a merge into `main` deploys to the live site automatically.
- Browser tests use the built game for most specs, so build first. Specs that need the dev server are listed in `playwright.config.ts`.
- Standing rules from the user: no added lag or frame drops, no camera tilt or shake, first person is the standard view, resident quests rebuild Elaris gradually, and simulation state holds whole numbers only.

## Active landscape project — December 30, 2026

Read the [49-section plan](../landscapes-plan.md) and [Sylvaren survey](sylvaren.md)
first. **02 Sylvaren is active. 01 Verdant Reach is complete.**
Start at Orin’s Farm. Take The slipped belt, follow the grain to Sunwheel
Orchard (104,68) on foot, then return to start the sails. Preserve all
resident and civic progression. The job is optional and saved per world.
Build and typecheck passed. Full suite 3,073 passed, 18 skipped. The V6
browser route held or improved median and p95 frame times across all eight
profiles. Slow intervals fell from 650 to 536 of 5,984 per version.
See the V6 record for phone viewport repeats and remaining setup variability.
See the V7 section of the record before moving on to section 02. North site
(32.5,76.5) on default seed, −10° Y. See the record for numbers, commands
and conflicts. Use a fresh ELARIS_PERF_PORT.
All 49 map entries checked against the grid, ten fixed places and four
temple locations. One landscape at
a time, with measured performance parity. Update the record after each slice.
The older “next Sylvaren” refers to the separate building queue. Keep resident
rebuilding gradual. Many local edits including the three farm buildings predate
this pass. Preserve them. Verdant Reach was deployed December 30.

## Verdant Feed Barn — December 28, 2026 (local)

Verdant Reach now has all three buildings in the [Blender plan](../blender-buildings-plan.md).
Tamsin's barn has wooden shingles on a gambrel roof, a wheat sheaf on
teal loft doors, a grain tub, sacks and hanging snares. Source in
`assets-src/blender/verdant-feed-barn.py`. Both halls use the same wall
height during construction and get their roofs on the fourth stage.
No changes to quests, collision, services or saves.

- Near and distant meshes are 5,958 and 652 triangles. The GLB is 327,080
  bytes (113,205 gzipped). All three files match the build and are cached offline.
- With the door and sign, desktop draws fell from 46 to 9 and triangles
  from 7,929 to 6,502. Half-built draws fell from 38 to 2. At 4× CPU slowdown
  in Quality, median scene render CPU in ms went from 24.2 to 17.9 desktop
  and 13.9 to 12.2 at phone size. Half-built went from 29.5 to 16.5 desktop
  and 13.0 to 8.9 at phone size. One run each, with varying background load.
- Build and 3,028 active unit tests passed (18 skipped), plus eight visual
  browser checks and both cost tests. Use `SHOP=verdant-feed-barn` with
  `shop-model` and `STATES=whole,rising`, or `shop-edges` with `CASES=region`
  to see the finished settlement. No deploy or real phone test. Next is
  Sylvaren's Arcanum.

## Verdant Stockyards — December 28, 2026 (local)

Hollis's hall is the second [Verdant Reach building](../blender-buildings-plan.md).
`assets-src/blender/verdant-stockyards.py` uses the Farm's walls and thatch,
with red boards, a brass horseshoe, a louvred cupola, a manger, gates and
saddlebags. The ledger raises it to the wall plate before the final thatching
stage. Neighbour scenery omits the bare site and clips the unfinished hall
instead of requesting a ruin. No changes to collision, quests, services or saves.

- Near and distant meshes have 5,604 and 592 triangles. The GLB is 304,380 bytes
  (106,115 gzipped) and present in the production offline cache.
- With door and sign, desktop draws fell from 46 to 9, materials from 23 to 5,
  triangles from 7,929 to 6,148. Quality at 4× CPU slowdown, median scene render
  CPU in ms, old to new, desktop 16.6 to 16.7 and 23.1 to 21.8 in reverse order.
  The 95th percentiles fell from 24.9 to 22.6 and 38.2 to 31.3. Phone viewport
  median 24.0 to 17.9. Half-built median 17.0 to 13.3 desktop and 15.6 to 11.0
  phone viewport. Timings varied with machine load. Physical phone still untested.
- 3,022 unit tests passed, 18 skipped. Build, stage, distance, third person,
  night, Performance and missing-file checks passed. Use `SHOP=verdant-stockyards`
  with `shop-edges` and `shop-model` (costs with `STATES=whole,rising`).
  Next is the Feed Barn. Neither regional model has been deployed yet.

## Verdant Reach Farm — December 28, 2026 (local)

The first regional building in the [Blender plan](../blender-buildings-plan.md)
is Orin's Farm. Its fieldstone foot, bowed thatch, shuttered hayloft, sling
and cart wheel are in `assets-src/blender/farm.py`. The game supplies the door,
sign and furnished room. Only `farm@1,0` uses this model. It always stands.
The Stockyards and Feed Barn keep their existing art and civic progression.

- The new file is 280,980 bytes (100,979 gzipped), using the shared sheet.
  Near and distant meshes have 5,482 and 542 triangles respectively.
- With the door, sign and room in view the Farm went from 46 draws to 9,
  23 materials to 5 and 7,929 triangles to 6,026. At 4× CPU slowdown in
  Quality, median whole-scene render CPU time went from 15.5 to 14.5 ms on
  desktop and 9.8 to 8.1 ms at phone size. The corresponding 95th percentiles
  went from 22 to 20.8 ms and 16.5 to 13.2 ms. These are one run per viewport.
- Repeat with `SHOP=farm` in `shop-model` and `shop-edges`. Walking both ways
  across the Elaris border passed without a travel cover or world rebuild.
  Physical phone timing remains open. Next in the plan is the Stockyards.

## Deploy: the Blender town — December 23, 2026 (deployed as `index-C_xn6ksB.js`, commit 7b9724a)

Deployed at the user's request to https://elaris-abb6d.web.app. SHA-256 `f312203e0cf69545f08f9203e1259d9677ee83835f5fe6d78849e9cf588098c5`; the live entry, bundle, sw.js and all 10 town files match the build. **Waiting on the user's phone test.**

- **What went live:** everything committed since `index-BL5OiXv7.js` (88a806c): all of Elaris's buildings and the shader freeze fix. Save version stays 167, and no save code changed.
- **Not live:** built from a clean copy of the commit, so the uncommitted work in the folder stayed out (balance, raids, touch controls, and save version 168).
- **Checks on that build:** 2,800 unit tests and 19 town browser tests passed. On the live site a new world opened without errors at desktop and phone size, 4.5 and 4.8 s after "Create world" on this computer. The town adds 2.1 MB to the download. A real phone's first load has not been timed.
- **Not pushed to GitHub.**

## Blender street set — December 23, 2026 (deployed as `index-C_xn6ksB.js`, commit 7b9724a)

Building 7 of [blender-buildings-plan.md](../blender-buildings-plan.md), after the user said "Start the street set". The user saw the pictures and said "Deploy Elaris". It finishes Elaris.

- **Look:** a baker's cottage under wavy golden thatch with a lit bread oven, a fisher's house under blue slate with fish and nets drying on its walls, a greengrocer's stall, a trader's wagon that opens into a shop, the Tavern's cask table under a parasol, and a table under a vine for the Market. Each has its own ruin. Source: `assets-src/blender/street.py`.
- **How it is drawn:** one file, two models: the homes and the Tavern's table stand or fall with the Tavern, the stalls and the vine table with the Market (`STREET_SETS` and `streetModel` in `shopModels.ts`, placed by `elarisDistrictArt.ts`). A lot that an old save's player building stands on is left out. If the file is missing the plain ones stand instead. Lots, collision and saves are unchanged.
- **Cost, old to new:** triangles whole 6,816 to 6,789, ruined 168 to 1,962. The old ones shared the lamps' mesh, so the new ones add 4 draws to a frame of about 200 to 340. Old and new were swapped in one scene every few frames, whole and ruined, two views, desktop and phone size, at 4x CPU slowdown: .14 ms more on average, give or take .17, so no measurable difference.
- **Checks:** 2,804 unit tests, typecheck and build pass, and all 19 `town-entrance`, `civicBuild`, `interior-polish`, `world-style` and `practice-dummy` browser tests (the last with the temporary dev-server config). Rebuilt, distant, third person, night, performance graphics and a missing file were checked by eye. Not tested on a real phone.
- **Next:** the user's phone test of the whole town, including first-load time. After that, Verdant Reach.

## Blender Arena — December 23, 2026 (deployed as `index-C_xn6ksB.js`, commit 7b9724a)

Building 6 of [blender-buildings-plan.md](../blender-buildings-plan.md), after the user said "Start the Arena". The user went on to the street set. It is the last of Elaris's seven service buildings.

- **Look:** a tournament ground. A low ring of stone and boards round raked sand, with a stone trial circle and a red and a blue starting mark. Benches under striped tents at the four corners, red on one side and blue on the other. The gate has stone and timber posts, fire baskets, the Arena sign and the skull of a giant horned beast. A tally board, a gong and a cask of wooden swords stand outside. Mended adds bunting and fresh boards. In the ruin the skull lies on the broken ring with one horn snapped, and one tent hangs in rags. Source: `assets-src/blender/arena.py`.
- **How it is drawn:** `buildModelledArena` in `Elaris3DRenderer.ts`. It now rises stage by stage like the shops, where the old one stayed a ruin until finished. If its file is missing the old ring stands instead (`addKitArena`). Hollowmarch's arena keeps its old look. The ground the player can walk on is unchanged.
- **Cost, old to new:** draws measured by hiding it: whole 10 to 13, now 5 or 6; ruined 6 to 5. Triangles: whole 2,790 to 5,054, ruined 978 to 2,377; the plan allows an arena more if it is no slower. Median added per frame at 4x CPU slowdown: whole, desktop about 1 ms, now none measurable; phone size about .8, now none; ruined .4 both (one run). The computer was busy during the early runs, so `shop-model.perf.ts` now also prints the added time round by round.
- **Checks:** 2,799 unit tests, typecheck and build pass, and all 18 `town-entrance`, `civicBuild`, `interior-polish`, `world-style` and `practice-dummy` browser tests. `practice-dummy` needs the dev server, and the project config sends it to the built game, where it can only time out; it was run with a temporary config. Half-built, distant, third person, night, performance graphics and a missing file were checked by eye. Not tested on a real phone.

## Blender Armoury — December 23, 2026 (deployed as `index-C_xn6ksB.js`, commit 7b9724a)

Building 5 of [blender-buildings-plan.md](../blender-buildings-plan.md), after the user said "Start the Armoury". The user went on to the Arena.

- **Look:** a squat stone strong-house with buttresses and battlements. Its turret wears a giant knight's helm with lit eye slits and a red crest. The town's shield hangs over crossed halberds above the door, a suit of armour stands in a niche beside it, and shields and health potions are on show. Fire baskets burn on the front corners. Archery target, pike rack and stores outside; beams, an iron lamp wheel and company banners inside. In the ruin the helm lies tipped on the broken corner. Source: `assets-src/blender/armoury.py`.
- **Cost, old to new:** draws measured by hiding it: whole 42 to 9, ruined 10 to 5. Triangles: whole 10,573 to 8,581, ruined 2,306 to 3,981. Materials: whole 21 to 5. Its share of a frame at 4x CPU slowdown, one quiet run each: whole, desktop 2.2 to .7 ms, phone size 1.1 to .1; ruined, desktop .3 to .5, phone size .2 to .3 (too small to tell apart in one run).
- **Freeze fixed on the way:** three's `compile()` ignores each material's clipping planes and uses the count left by the last draw. Town buildings are clipped so they can rise, so their shaders were prepared wrong and built again on first sight. The old Armoury partly hid this. `src/three/clippedCompile.ts` now prepares each group with its own count, in every precompile path. Longest freeze after jumping to area -3,0 on this desktop: 1.9 to 2.5 s (.8 to 1.1 s with the old Armoury), now .28 s. Use `compileClipped`, never `renderer.compileAsync`.
- **Checks:** 2,789 unit tests, typecheck and build pass, and all 15 `town-entrance`, `civicBuild`, `interior-polish` and `world-style` browser tests. Half-built, distant, third person, night, performance graphics and a missing file were checked by eye. Not tested on a real phone.

## Blender Magic Shop — December 23, 2026 (deployed as `index-C_xn6ksB.js`, commit 7b9724a)

Building 4 of [blender-buildings-plan.md](../blender-buildings-plan.md), after the user said "Start Magic Shop". The user went on to the Armoury.

- **Look:** Lyra's shop has a crooked tower under a bent witch's hat of violet shingles, with a crystal in brass rings on its tip and Lyra's telescope poking out toward the square. The roof's corners curl up. A crescent moon window sits over the door, round windows of every size show swirling coloured glass, and potions stand in the big one. Runes glow in the foundation stones. Inside, star maps cover the ceiling and the tower is open above the rune circle, lined with books. In the ruin the hat sits on the corner of the broken walls, the runes are dark and the crystal lies in its bent rings on the cobbles. Source: `assets-src/blender/magic-shop.py`.
- **Only Elaris's:** the three Sylvaren halls that share its type keep their old look until their own turn.
- **Cost, old to new:** draws measured by hiding it: whole 48 to 9, ruined 10 to 12, now 4 to 6. Triangles: whole 14,895 to 9,839, ruined 2,306 to 4,199. Materials: whole 24 to 5. Its share of a frame at 4x CPU slowdown, one quiet run each: whole, desktop 2.0 to .1 ms, phone size 3.6 to .5; ruined, desktop .6 to .2, phone size .5 to .2.
- **Checks:** 2,777 unit tests, typecheck and build pass. `town-entrance` (now also visits this shop), `civicBuild`, `interior-polish` and `world-style` browser tests pass. After them only a few glass shards in the ruin were removed; its model tests and pictures were run again. Half-built, distant, third person, night, performance graphics and a missing file were checked by eye. Not tested on a real phone.
- **Stale browser tests:** repaired by another session on the local branch `claude/sharp-maxwell-320c41` (commit a9e8b45, tests only), not merged here. It will conflict with the Church commit in `world-polish.spec.ts`; keep both changes. That session also found that E acts on the world while a story card is open, and reports it fixed on the same branch (commit 092859a, changes `WorldScene.ts`; not checked or merged here).

## Blender Church — December 23, 2026 (deployed as `index-C_xn6ksB.js`, commit 7b9724a)

Building 3 of [blender-buildings-plan.md](../blender-buildings-plan.md), after the user said "Start the Church". The user went on to the Magic Shop.

- **Look:** a buttressed stone chapel under steep blue slate, with a stone porch, stained glass in pointed windows, a rose window over the door, and a bell tower on the street corner under a shingled spire. Inside: a blue boarded ceiling with gold stars, a ring of candles, and shelves of small lights for the names in Elowen's book. Lit stones outside stand for the households that never came home. In the ruin the porch still stands, the bell lies at the foot of its torn tower and the spire's tip lies on the east side. Source: `assets-src/blender/church.py`.
- **Glass:** part of the shared sheet's glass is now clear, so any building can have coloured panes that shine at night. Two panes on the Tavern's distant copy used that part and turned white; the kit now avoids it, and the Tavern was rebuilt with only those panes changed.
- **Signs:** the shop sign hangs in the porch gable; the fallen one moved left, clear of the porch pier.
- **Cost, old to new:** measured by hiding it: whole 48 draws, now 9 to 11; ruined 12 to 6. Triangles: whole 14,461 to 8,781, ruined 2,270 to 4,042. Materials: whole 24 to 5. Its share of a frame at 4x CPU slowdown, two runs each: whole, desktop 2.4 and 3.3 ms, now .2 and 1.2; phone size 1.7 and 1.5 ms, now .3 and too little to measure. Ruined, one run each: desktop .1 to .5 ms, phone size .7 both. First timings were thrown away because another session's browser tests were running; time only on a quiet computer.
- **Checks:** 2,767 unit tests, typecheck and build pass. `town-entrance`, `civicBuild`, `interior-polish` and `world-style` browser tests pass. Half-built, distant, third person, night, performance graphics and a missing file were checked by eye. Not tested on a real phone.

## Blender Weaponsmith — December 23, 2026 (deployed as `index-C_xn6ksB.js`, commit 7b9724a)

Building 2 of [blender-buildings-plan.md](../blender-buildings-plan.md), after the user said "Start the Weaponsmith". The user went on to the Church.

- **Look:** a stone smithy under a rust-red iron roof with a smoke vent and hammer weathervane, a great tapering stack over an open hearth on the street, a copper hood, a sword rack, a hanging anvil and a grindstone. Inside, the room is open to its rafters. In the ruin the stack still stands over fallen iron sheets. Source: `assets-src/blender/weaponsmith.py`.
- **Fire:** the game adds it (`lightForge` in `townEntrance.ts`): live coals, their glow and darker smoke, which used to be too pale to see against the sky. A rebuilt forge stands cold, its lantern out, until Mara is home. `lampsLit` on a shop's material puts out its lamps without another shader.
- **Kit:** stone walls, window fittings and corner stones are now shared (`stone_wall`, `fittings`, `quoins`). Rebuilding with them also removed small floating slivers from the Market and Tavern ruins, and corner stones that poked into the Tavern's room.
- **Cost, old to new:** the forge alone draws 10, the plan's limit (the Market and Tavern draw 9 counted the same way; the extra one is the coals). Measured by hiding it, which moves a little with whatever else is in view: whole 41 to 43, now 7 to 12; ruined 16 to 4; rebuilt 41 to 11. Triangles: whole 11,000 to 7,770, ruined 2,636 to 4,107, rebuilt 10,842 to 7,388. Materials 23 to 6. Its share of a frame at 4x CPU slowdown: desktop whole 1.3 to 2.2 ms, now .1 to .3 (two clean runs; a first, noisy run read .2 and .8), ruined .9 to 0, rebuilt 1.9 to 1.0; phone size whole 1.5 to .6, ruined .9 to .1.
- **Checks:** 2,757 unit tests, typecheck and build pass. `town-entrance`, `civicBuild`, `interior-polish` and `world-style` browser tests pass. `tests/perf/shop-edges.perf.ts` is new: awkward cases as pictures, and `CASES=relight` checks the forge lights itself when Mara returns. Not tested on a real phone.
- **Stale browser tests, not caused by this:** 20 failures in `restoration`, `npc-consequences` and `first-person-polish` stop at the same places in a copy without the Weaponsmith (mostly old button text "Rebuild Elaris" and the removed "First person" button). `woodland-slice` waits for that same button, and `homestead-art` fails as noted below. So no browser test follows Mara's whole chapter at the moment.

## Blender Tavern, and the kit made ready — December 23, 2026 (deployed as `index-C_xn6ksB.js`, commit 7b9724a)

Building 1 of [blender-buildings-plan.md](../blender-buildings-plan.md), after the user said "Start the Tavern". The user went on to the Weaponsmith.

- **Look:** a stone taproom under an overhanging timber storey, lit leaded windows, a gabled bay over the door, a hanging tankard, and the chimney on the wall where the room has its hearth. The ruin keeps the chimney and a corner of the upper floor. Source: `assets-src/blender/tavern.py`.
- **Kit:** `town_kit.py` now holds the parts shops share (tiles, casks, broken walls, masonry, flags). The sheet is 1024 x 1536 with six new surfaces. Rows for lamp and window glass shine in the shader (`GLOW_ROWS`, no lights, no extra texture). `pack()` stores positions in 16 bits and normals in 8. The Market was rebuilt on it: same shape and colours; its lamps now glow and cask lids look right.
- **Loader:** `SHOP_MODELS` is keyed by place (`shopModelId`: the civic id, or `type@area` for the older regional shops), and `loadShopModels(area)` loads one area's shops. No regional building uses it yet.
- **Cost, old to new:** whole 48 to 8 draws, 24 to 5 materials, 11,875 to 9,556 triangles; ruined 10 to 5 draws, 2,318 to 4,086 triangles; rebuilt 46 to 8 draws. At 4x CPU slowdown on desktop the whole one went from about 3 ms of a frame to too little to measure; ruined shows no change. Phone size: 46 to 9 draws.
- **Checks:** 2,747 unit tests and the build pass. `town-entrance`, `civicBuild`, `interior-polish` and `world-style` browser tests pass, after teaching three specs that the Tavern is a model (`world-polish` still cannot run). `homestead-art` fails in all three tests for older reasons: the removed "First person" button and a saved-game fixture without `ceilingLevel`. Half-built, distant, third person, performance graphics and missing files were checked by eye. Not tested on a real phone.
- **Watch:** falling pieces can land on the invisible boxes that keep a room clear and hang in the air; filter them with `grounded()`. Anything that hangs should start above the height its bracket is cut at while half-built.

## Blender Market, the trial shop — December 23, 2026 (deployed as `index-C_xn6ksB.js`, commit 7b9724a)

The user asked how Blender could most improve the game, then said "Build one shop". The user saw the pictures ("Love it") and asked for a plan to do every building this way, one at a time: [blender-buildings-plan.md](../blender-buildings-plan.md).

- **Source:** `assets-src/blender/market.py` on the new `town_kit.py` (shapes, baked shade, export), `town_fall.py` (the collapse, run as real falling bodies) and `town-sheet.py` (the shared picture). Output in `public/assets/3d/elaris-town/`: `market.glb` (1.04 MB, 0.29 MB zipped) and two sheets (0.45 MB) that every later shop reuses.
- **How it draws:** a whole building is one mesh on one material. Paint, shade and dirt are vertex colours over the shared sheet, so it stays sharp up close. `src/three/shopModels.ts` loads it; `buildStyledSettlement` uses it for the Elaris Market only. If a file is missing the kit-built shop comes back. `?shopModels=0` shows the old one in development.
- **States:** whole, ruined after the fall, half-built (the whole shop cut at the ledger's height) and rebuilt (fresh boards, bright new tiles and a flag line; `isTownBuildingMended`). Each has a distant copy past 34 tiles. The door leaf, lettered sign and furnished room are still the game's own; the sign lies against the wall in the ruin.
- **Cost, old to new** (whole building with door, sign and room in view): whole 36 to 9 draws, 19 to 5 materials, 10,757 to 9,578 triangles; ruined 11 to 5 draws, 2,678 to about 3,940 triangles; rebuilt 35 to 10 draws. Its share of a frame at 4x CPU slowdown, old to new: whole, desktop 2.2 to 0.3 ms and phone size 1.7 to 0.2 ms; rebuilt, desktop 2.2 to 0.8 ms and phone size 1.3 ms to nothing measurable; ruined, no measurable change either way.
- **Checks:** `tests/unit/shopModels.test.ts`; `shop-model` in `tests/perf` (`MODE=look` for pictures in `tmp/market/`, `MODE=cost` for timing).
- **Results in this folder:** 2,736 unit tests pass, the build is clean, and all five `town-entrance` and the rising-Market `civicBuild` browser tests pass. The three `world-polish.spec.ts` tests wait for a "First person" button the game no longer has. In `districts`, `elaris-protections` and `restoration`, ten desktop tests fail the same on commit d08d26a (old button text "Rebuild Elaris", a renamed Defences page, a story pop-up in the way). The phone forge test (`restoration.spec.ts:97`) fails only with the uncommitted hidden-joystick edit in `touchControls.ts`: it still taps the drawn pad.
- **Watch:** the soil outside is drawn at y -.08 and the room floor at 0, so anything outdoors stands at `SOIL`. Blender 5.3 crashes on export if a mesh has duplicate faces; `mesh_of` now refuses them.
- `building-census` in `tests/perf` measures all 31 buildings.

## Overnight Blender queue — December 23, 2026 (deployed as `index-BL5OiXv7.js`, commit 88a806c)

Deployed at the user's request, after seeing before-and-after pictures, to https://elaris-abb6d.web.app. SHA-256 `2cd0f8a6cf7df0a0123be7b2e1bdbca173a02a6b3bced476f93183b94916cec5`; the live entry, bundle, sw.js and all 19 models match the build. Built from a clean copy of the commit (2,723 unit tests passed), so other uncommitted edits in the working folder are not live. A new world on the live site loaded all 19 models without errors. Not pushed to GitHub. Waiting on the user's phone test, including the first load (models are 9.1 MB, were 2.7 MB).

The user asked for a long list of models built one at a time without approving each. The list, its rules and each model's state are in `docs/blender-queue.md`. The user looked before it was deployed.

- **Breaker** (also the Lieutenant and Southwatch Breaker): `breaker.py`. 2 draws with shadow (was 19), 2,988 triangles (was 9,213), 791 at a distance. Render p50 none/old/new, eight in view at 4x slowdown: phone 14.6/18.0/15.7 ms, phone performance 10.3/12.6/12.1, desktop 18.5/22.6/20.5. An ordinary Breaker now shows its contact hit through `raiderContactSwing`; the Southwatch one keeps its charge, played as the walk at 2.2x. It crouches into the slam because leaning put its head through the player's camera.
- **Spitter:** `spitter.py`. 2 draws with shadow (was 19), 2,572 triangles (was 5,545), 791 at a distance. Its throat swells before it spits: clips can now scale a bone (`SWELLS` in the kit). Its `mouth` bone sits where the shard leaves. Render p50 none/old/new: phone 16.9/20.6/19.0 ms, phone performance 13.3/18.1/16.3, desktop 21.3/26.5/23.2 and 22.8/24.1/23.8 (the PC was noisier that hour). Shards only move on raid nights.
- **Snarlfox, the first creature:** `snarlfox.py`, output in `public/assets/3d/elaris-wildlife/`. 2 draws with shadow (was 15), 2,854 triangles (was 6,136), 772 at a distance (creatures had no distant copy before). Render p50 none/old/new, eight in view at 4x slowdown: phone 11.1/15.1/13.4 ms, phone performance 9.6/12.6/11.3, desktop 15.7/19.8/18.5.
- **Creature code:** `src/three/creatureBodies.ts` plays the clips behind the same `CreatureRig`; `bakedModel.ts` holds what it shares with the raiders. The sculpts stay as the fallback, and `?creatureModels=0` shows them in development. Walk and run follow distance travelled, and the paws are tested to stay planted. The world is built before the models arrive, so `adoptCreatureBodies` swaps them in behind the loading cover. A rider's height is read from the `body` bone, so it must rest at y = .5.
- **Creature checks:** `creature-model-art` (review picture), `creature-model-cost`, `creature-life` (wild, attacking, following or ridden in the real game).
- **Old browser failures, the same on commit f8c7b97:** `creatures.spec.ts:50` and `:64`, `creatureWander.spec.ts:218`, `world-style.spec.ts:120`. Not investigated.
- **Bulwark Boar** (also the Ironback): `bulwark-boar.py`. 2 draws with shadow (was 15), 3,438 triangles (was 5,290), 806 at a distance. Render p50 none/old/new: phone 10.5/13.8/12.8 ms, phone performance 8.3/10.8/10.0, desktop 12.5/17.0/15.2. Checked ridden and in the Ironback's armour; back height is unchanged. `creature_kit.py` now holds the fur, eyes and four-legged motion the creatures share.
- **Glade Stag** (also the Rimehorn): `glade-stag.py`. 2 draws with shadow (was 15), 3,076 triangles (was 5,828), 817 at a distance. Render p50 none/old/new: phone 10.0/14.1/12.6 ms, phone performance 8.3/10.8/9.9, desktop 13.2/16.9/15.1. It attacks by rearing and stamping, because a lunge put its head through the player's camera.
- **Shader hitch fixed on the way:** `compileShadowPrograms` borrowed its programs from whichever creature it met first. If that one stood in the area (a stag near the start does), leaving the area freed the program and the next creature compiled it again mid-walk. It now borrows from the kept warm-up rigs first.
- **Seen, not changed:** the Rimehorn's armour (`dungeonArt.ts`, heights .91 to 1.23) hangs under a stag's belly, since its back is at 1.46. It was the same on the old model.
- **Craghopper:** `craghopper.py`. 2 draws with shadow (was 15), 2,348 triangles (was 3,620), 716 at a distance. Render p50 none/old/new: phone 10.1/13.5/11.5 ms, phone performance 9.0/11.6/10.7, desktop 19.7/23.0/20.2. The amber glows as lit skin, with no light of its own. The kit gained `sink` and `toe` for short legs and long flat feet.
- **Masonmole:** `masonmole.py`. 2 draws with shadow (was 13), 3,228 triangles (was 5,502), 808 at a distance. Render p50 none/old/new: phone 12.3/15.9/13.9 ms, phone performance 9.2/11.1/10.3, desktop 15.8/18.5/16.6. The Glassback boss crystals still sit on its back.
- **Slingtail:** `slingtail.py`. 2 draws with shadow (was 15), 2,972 triangles (was 5,038), 788 at a distance. Render p50 none/old/new: phone 10.9/14.9/13.8 ms, phone performance 9.1/11.3/11.1, desktop 14.9/19.5/16.7. It carries its stone in the curl of its ringed tail; the stone leaves the tail as the throw lets go.
- **Tuftle:** `tuftle.py`. 2 draws with shadow (was 17), 3,858 triangles (was 5,192), 794 at a distance. Render p50 none/old/new: phone 11.4/16.0/13.7 ms, phone performance 10.2/12.9/12.1, desktop 14.4/19.2/17.0. Its leaf ears are one skin over two joints, so they fold and trail without splitting. `world-style.spec.ts` looked for a part name of the old sculpt and now looks for the new model.
- **Quillfinch:** `quillfinch.py`. 2 draws with shadow (was 13), 3,628 triangles (was 5,604), 790 at a distance. Render p50 none/old/new: phone 11.1/15.0/12.7 ms, phone performance 9.4/11.1/10.7, desktop 14.7/19.1/17.1. Every quill is a real feather, and it shuffles its wings when it calls.
- **Mistmoth:** `mistmoth.py`. 2 draws with shadow (was 9), 2,174 triangles (was 6,662), 832 at a distance. Render p50 none/old/new, middle of three runs: phone 11.5/14.9/14.2 ms, phone performance 9.0/10.7/10.7 (a tie; its slowest frames there are about 1 ms longer than the old moth's), desktop 14.9/18.3/16.8. The wing patterns are painted, and each forewing flexes as one sheet (`supple()` in the kit).
- **Lost supply cart:** `supply-cart.py`, on the new `prop_kit.py` (still props: named parts, one material) and `src/three/propModels.ts`. The cargo part goes once it is emptied. 4 draws with shadow (was 16), 3,382 triangles (the grey one had about 170). Six of them, render p50 none/old/new: phone 11.0/12.2/11.4 ms, desktop 2.6/2.9/2.6. A missing file falls back to the grey cart. The two `opening-supply-run` browser tests pass.
- **Globe Key:** `globe-key.py`, five parts raised a stage at a time by `createGlobeKey`, on the same contract. 8 draws with shadow when finished (was 10), 5,638 triangles for all parts. Six of them, render p50 none/old/new: phone 10.7/12.2/11.4 ms, desktop 2.7/2.8/2.8. Seen standing frozen in the ruined town.
- **Building pillars:** the last true grey boxes, shaped in `constructionModels.ts` with the craft kit the walls use, not in Blender, so they share the walls' material and wear. One draw as before, 156 triangles in wood and 120 in stone (was 36).
- **Left alone:** the Fire Temple cues (`fireCues.ts`) are gauges to read, not scenery.
- **Final checks:** the last model commit (`7d02cb2`) in a clean copy: 2,723 unit tests passed and the build is clean. In this folder: 17 creature browser tests and the four supply run ones passed. `raid.spec.ts:5` and `:21` fail, and fail the same on `c54783d`, from before the queue; not investigated.
- **Download:** the Blender models are now 9.1 MB in all, up from 2.7 MB live. They load with the first world and are then kept offline. First load time on a phone has not been measured.
- **Next:** the user's phone test.

## Blender Poacher — December 22, 2026 (deployed December 23, `index-lFMsQNfD.js`)

Commit `c54783d`, deployed at the user's request to https://elaris-abb6d.web.app. SHA-256 `2db2596ad3dbfd58b764bfa4b7791e48fd2fe62d85b08c8331a3660286903b82`. Built and tested in a clean copy of that commit (2,637 unit tests passed), so the uncommitted bow-damage, Admin, tutorial and touch-control edits in the working folder are not live. Not pushed to GitHub. Not yet seen on the user's phone.

The user tested the first five on their phone and approved them ("Good"), so the style is settled.

- **Source:** `assets-src/blender/poacher.py` builds `public/assets/3d/elaris-constructs/poacher.glb` (about 535 KB, 384 px maps). It has its own skeleton with a cloak bone. The kit gained `sheet()` for cloth, and `blade()` moved in from the Watcher; the other five rebuild unchanged.
- **Look:** a hooded hunter in the cloth mask it drops, with a cloak, a quiver of arrows and two hooked knives. No bow, because it never shoots yet (`combat-feel-plan.md` Phase 3 plans that). Its eyes are now amber, not blue.
- **Its attack is visible now:** the Poacher hits on contact with no wind-up, and used to stand idle while doing it. `raiderContactSwing` in `raids.ts` reads the hit already scheduled and shows the swing arriving on that tick. Damage, timing and reach are unchanged, and the very first touch still comes without warning. Whether it should get a real, dodgeable wind-up is the user's call.
- **Breaker:** an ordinary Breaker also has no wind-up for hitting the player, so its model will need the same treatment.
- **Fight check:** `KIND=<kind> npx playwright test -c tests/perf/playwright.perf.config.ts raider-fight --project=desktop` runs a live fight, checks each blow against its swing, and saves `tmp/<kind>/fight.png`.
- **Cost:** 2 draws with its shadow (was 17), 3,114 triangles (was 7,429), 786 at a distance. Render p50 with none/old/new, eight in view at 4x CPU slowdown: phone viewport 11.6/14.8/14.3 ms, phone performance mode 9.1/11.4/10.3 ms, desktop 15.7/18.8/17.2 ms.
- **Known failure, not from this work:** `enemyLevels.spec.ts:82` ("chases, and wears its level") fails 3 of 3 runs both here and on commit 3f9548a. The live-fight check shows a Poacher does close in, so suspect the test's setup; not investigated.
- **Next:** the Breaker, then the Spitter.

## Deploy: five Blender raiders — December 22, 2026 (deployed as `index-Cobz5YU_.js`, commit 2697d17)

Committed and deployed at the user's request to Firebase Hosting (https://elaris-abb6d.web.app). SHA-256 `95095db36a6b9f9c5e163ac82cfe6aac4d90b57b11170086aff31c96b58c6d35`; the live entry, bundle, sw.js and all five models match the build. Built from a clean checkout of the commit, not the working folder, so the uncommitted tutorial, touch-control and no-joystick changes are **not** live. Typecheck clean, 2,628 unit tests passed (18 skipped); the built game started a new world and loaded all five models without errors. Not pushed to GitHub. The user's phone test passed.

## Blender Stalker — December 22, 2026 (deployed as `index-Cobz5YU_.js`, commit 2697d17)

- **Source:** `assets-src/blender/stalker.py` builds `public/assets/3d/elaris-constructs/stalker.glb` (about 520 KB, 384 px maps). The sculpted rig stays as the fallback, and the Poacher still uses it.
- **Look:** a slate hound on raised heels with tall swept horns, a bony tail and long scythe claws. It runs low, coils with its claws wide, and lunges onto one leg. It now has real open and stagger poses; the old rig stood idle for both.
- **Cost:** 2 draws with its shadow (was 17), 3,270 triangles (was 7,429), 764 at a distance. Render p50 with none/old/new, eight in view at 4x CPU slowdown: phone viewport 11.8/14.8/13.6 ms, phone performance mode 9.6/11.4/10.7 ms, desktop 16.6/19.5/18.6 ms.
- **Open:** the siege text says "Hunt the crowned Stalker" (`siege.ts`), but the Commander has never been drawn with a crown.

## Blender Drifter — December 22, 2026 (deployed as `index-Cobz5YU_.js`, commit 2697d17)

- **Source:** `assets-src/blender/drifter.py` builds `public/assets/3d/elaris-constructs/drifter.glb` (about 545 KB, 384 px maps). The sculpted rig stays as the fallback.
- **Own skeleton and clips:** it is twice the Scavenger's height and walks upright, so it shares the kit's methods, not the Scavenger's bones.
- **Look:** a gaunt, hunched walker with a low horned skull, bare ribs, arms to its shins and a bundle of sticks on its back (it drops wood). It shambles, rears up with claws wide, then heaves at claws stuck in the dirt for the long counter window.
- **Cost:** 2 draws with its shadow (was 17), 3,290 triangles (was 7,693), 762 at a distance. Render p50 with none/old/new, eight in view at 4x CPU slowdown: phone viewport 14.0/17.0/15.7 ms, phone performance mode 11.0/13.1/12.4 ms, desktop 20.2/23.8/22.6 ms.

## Blender Scavenger — December 22, 2026 (deployed as `index-Cobz5YU_.js`, commit 2697d17)

The first of the Hollow in Blender, and the first with soft skin. It replaces sculpted art, not boxes.

- **Source:** `assets-src/blender/scavenger.py` builds `public/assets/3d/elaris-constructs/scavenger.glb` (about 480 KB, 384 px maps). The sculpted rig stays as the fallback.
- **Kit additions:** `flesh()` melts balls and tubes into one skin that bends at the joints, `splay()` builds arms away from the body so they do not melt into it, plus `tube()` and `ball()`. The Sentinel and Watcher rebuild unchanged.
- **Look:** a knee-high armoured digger with overlapping back plates, long claws, tusks, a working jaw and red eyes. It scurries on all fours and rears up, claws wide, to strike.
- **Ground shadows:** Blender raiders now join the shared `ContactShadows` draw in `sceneFinish.ts`, so the soft patch under them costs no extra draw.
- **Cost:** 2 draws with its shadow (was 17), 3,136 triangles (was 7,433), 755 at a distance. Render p50 with none/old/new, eight in view at 4x CPU slowdown: phone viewport 15.2/18.1/17.2 ms, desktop 20.2/23.8/22.1 ms.

## Blender Watcher — December 22, 2026 (deployed as `index-Cobz5YU_.js`, commit 2697d17)

The second Blender raider, made with the Sentinel's shared kit. The user chose one model at a time, in one session.

- **Source:** `assets-src/blender/watcher.py` builds `public/assets/3d/elaris-constructs/watcher.glb` (about 295 KB, 256 px maps). One line in `RAIDER_MODELS` (`src/three/raiderModels.ts`) turns it on; the old rig is the fallback.
- **Look:** a hovering eye with a pupil, two hinged stone lids, a turning toothed hoop, a winding bar, a plumb weight and two scythe arms. The lids are the tell: open wide in the wind-up, squeezed shut in a stagger.
- **Cost:** 2 draws with its shadow (was 18), 1,146 triangles (was 1,592), 620 at a distance. Eight in view on the phone viewport at 4x CPU slowdown added 1.5 ms, against 3.7 ms before. The desktop timing was too noisy to use.

## Blender trial: the Sentinel — December 22, 2026 (deployed as `index-Cobz5YU_.js`, commit 2697d17)

The first model made in Blender (5.3, run headless by script). The user chose it as the trial for moving enemies to Blender.

- **Source:** `assets-src/blender/sentinel.py` (with the shared `raider_kit.py`; how-to in the README beside it) builds the model, bakes its maps, and writes the skeleton and six clips (idle, walk, windup, open, stagger, attack) to `public/assets/3d/elaris-constructs/sentinel.glb` (424 KB). The command is at the top of the script; a full build takes about 12 s, and `--reuse-maps` skips baking when only motion changed.
- **Game side:** `src/three/raiderModels.ts` loads it in `prepare()` and plays the clips behind the same `RaiderRig` interface. The old box rig is the fallback if the file fails to load; `?raiderModels=0` shows it in development.
- **Wind-up:** follows the simulation's progress. The hammers reach the ground at the tick the hit lands, and the counter window starts from that pose.
- **Cost:** one draw plus one for its shadow (was 34 + 34), 1,163 triangles (was 1,252), 542 past 17 tiles (10 in Performance graphics). Eight in view at 4x CPU slowdown added 1.8 ms to the render on the phone viewport, against 11 ms before (`tests/perf/raider-model-cost.perf.ts`).
- **Shadow warm-up fix:** `compileShadowPrograms` now copies each surface's maps onto its depth material and handles skinned meshes. Textured casters used to compile a shader the first time they cast a shadow.
- **No death motion:** the game removes a defeated raider at once, so no enemy has a death clip yet.
- **Bundle:** the main script is 39 KB under the 5 MB offline cache limit in `vite.config.ts`.
- **Checked:** typecheck, 2,603 unit tests, the build and `night-raid.spec.ts`. Its two "emergence render" tests failed in two runs (the first-person crosshair stayed hidden), then passed in every later run with the same code; cause not found. Not play-tested in a vault or on a phone.


## Deploy: whole tree — December 21, 2026 (deployed as `index-CjoSG1a9.js`, commit 3070478)

Committed and deployed at the user's request to Firebase Hosting (https://elaris-abb6d.web.app). SHA-256 `db90e8689ca084d1396952261ba99d44442ad9769df57ecb8955efc566cf5769`; the live entry, bundle and sw.js match the build. Typecheck clean, 2,597 unit tests passed (18 skipped). Not pushed to GitHub.

- **In it:** Spells and Runes (save v167), Water and Air Temple art, the Settings fullscreen switch, and the held spell button fix: the focus guard blurred the button on press, so a mouse hold cast once; only the window's blur ends a hold now.
- **Browser tests:** the spell, menu, Admin, fullscreen, Fire and Earth sign and practice dummy specs pass. `equipment.spec.ts:21` still fails (first-person gloves check). The Water and Air Temple specs were not run.
- **Next:** the user's phone test.

## Spells and Runes — December 21, 2026 (deployed as `index-CjoSG1a9.js`, commit 3070478)

Plan, rules and tuning: `runes-plan.md`.

- **Slots:** keys 6–9 each hold one spell and up to three runes. The same spell can fill several slots. `state.magicSlots` replaces `equippedMagic`.
- **Runes:** 11, levels 1–5, levelled by the casts they are in. Any spell fills one magic bar, and each fill is a rune of the player's choice.
- **Menu:** Magic → Spells (slots, spells) and Magic → Runes (bar, unlocks, levels).
- **Switched off, still in code:** old modifiers, reactions, Masterworks, Grimoire, wands (`OLD_MODIFIERS_ENABLED`).
- **Double Shot:** fires a second time 0.2 s later (booked in `spellTriggers.ts`); levels raise that shot's damage. Save v166 swaps its numbers.
- **Save v165 / content 131:** old modifiers become runes or free choices.
- **Removed (save v167):** spell colours, the small bonus each colour gave, and custom spell names, with the spellbook's Edit panel. Every spell keeps its own colour and name. Admin's Glyphs section is hidden with the other old modifiers.
- **Next:** the user's play test, then tune the numbers in Admin.

## Deploy: whole tree — December 21, 2026 (deployed as `index-DGyp7BL7.js`, commit ef6a349)

Committed and deployed at the user's request to Firebase Hosting (https://elaris-abb6d.web.app). SHA-256 `ca2eb8c0a10b1cf3b470dadb9af356282ed04e34bfe3f010a9d4ddef273bdbf8`; the live entry, bundle and sw.js match the build. Typecheck clean, 2,579 unit tests passed (16 skipped); the browser (e2e) tests were not run. Not pushed to GitHub. Waiting on the user's phone test.

## Fire Temple: cues instead of goal text — December 21, 2026 (deployed as `index-DGyp7BL7.js`, commit ef6a349)

Fire shows no goal panel and has no sign. `TempleLayout.wordless` (Earth, Fire) turns the panel off and the route beacon, door gems and floor channels on; `?templeText=1` brings the panel back.

- **Beacon:** `src/simulation/fireTempleRoute.ts`. Follows the wing the player walked into; from the Forge Hall it marks the first cold furnace (braziers, measure, cooling). Marks the Mana Well when MP is too low for the next blow.
- **Cues (grey stand-ins for ChatGPT, contract in the file):** `src/three/templePlaceholders/fireCues.ts`. Heat gauges on seals and the Colossus fill with the player's own MP, with a cage at the heat needed, gold when a Fireball would break it and a red ring where a failed blow landed. Mural braziers carry one, two or three embers. Spent arrows stick in cooling valves. A ghost block stands on the plate. Three gems over the Colossus light with its braziers.
- **Sounds:** `templeTelegraphs` covers slag gathering and the shell opening.
- **Unchanged:** event toasts and walk-up prompts.
- **Tests:** `tests/unit/fireTempleRoute.test.ts`, `tests/e2e/fire-temple-signs.spec.ts` (desktop and phone). `fireTemple.spec.ts` and `templeSecrets.spec.ts` now open with `?templeText=1`. Not played start to finish.
- **Next:** Water, then Air.

## Earth Temple: one sign instead of seven — December 21, 2026 (deployed as `index-DGyp7BL7.js`, commit ef6a349)

- **Rule (user):** at most one sign per Temple, only if needed; the visuals say what to do. A unit test holds every Temple to it.
- **Earth:** `sign-warden` on the Lower Landing is the only one left. It teaches luring the charge, which no beacon marks. It moved out of the arena so it can be read before the fight and after a respawn. The court, road, dig, vault, landing and sanctum signs are gone, and so is the floating "High road · Optional jump" label.
- **Unchanged:** the miners' three story records, and Fire, Water and Air, which have no signs but still show the goal panel until their visual cues are built.

## Night raids: spare Hollow, all up with a minute left — December 21, 2026 (deployed as `index-DGyp7BL7.js`, commit ef6a349)

- **Timing:** `raidSpreadTicks` (raids.ts) keeps the last 60 s (`RAID_FINISH_SECONDS`) free of new arrivals, including the 2 s warning and the rise. The published night is 120 s with no spawn delay, so everything is up by 1:00. If less than 2 minutes remain when the wave is scheduled, half the remaining time is kept instead.
- **Spares:** a defended base gets 25% extra Hollow, at least 2 (`raidSpares`). `round.needed` is the old wave size; the counter, the third star and the result banner use it (`defeatsNeeded`). `needed` is optional in saves, so no version bump.
- **Coins:** the raid purse still covers only `needed` kills. Kills past it drop loot but pay no raid coins.
- **Unchanged:** raids on bases you are away from (no spares, old timing).

## Repeatable supply runs — December 21, 2026 (deployed as `index-DGyp7BL7.js`, commit ef6a349)

Once the first cart is recovered, the Journal's Supply Run page has a "Lost carts" board.

- **Offers:** one cart per distance: Near (1 region out), Far (2, opens after 2 carts), Distant (3, opens after 5). Cargo and coins are in `src/content/supplyRuns.ts` and are first guesses. Seeded, and never the same region as the last cart.
- **Run:** one at a time. Taking it tracks "Find the lost cart" on the compass. Opening the cart pays on the spot; what the bag cannot hold drops beside it. New carts are posted 5 minutes after a cart is recovered or given up.
- **Rules:** `src/simulation/supplyRuns.ts`. The cart becomes a `supply-cache` container with a `supply-run-` id when its region is entered; it is placed near a road where it can.
- **Goals:** Cart Finder (1), Cart Runner (5), Keeper of the Roads (15).
- **Save v163 / content 129:** adds `state.supplyRuns`.
- **Art:** `src/three/supplyCart.ts` is a grey stand-in; the contract for ChatGPT is in its comment.
- **Checked:** unit tests, build, and one Near run in the real game on desktop (the player was moved to the region, not walked). Not checked: walking there, Far and Distant in the real game, online worlds, a phone.
- **Button:** the action button reads "Open" beside any unopened cart or cache (`containerPrompt`), except while fighting, building or aiming at a resource.

## Journal tabs: story-only Quests, starter quests, Goals — December 21, 2026 (deployed as `index-DGyp7BL7.js`, commit ef6a349)

- **Where quests live:** `src/content/journal.ts` gives every quest a Journal tab and a line (`journalPlace`). Quests holds the story alone, one card per open storyline. Shelter, Supply Run and Garden hold their own questlines. Goals (new) holds the optional rest. Quest ids and categories did not change. A new quest needs a place there: other story ids fall under "The Hollow", other categories under Goals.
- **Starter quests:** `starter-shelter`, `starter-supply-run`, `starter-garden` (5 coins each) finish with the opening steps build-shelter, recover-supplies and harvest-garden. Until then the tab's other quests are unavailable (`withStarterGate` in quests.ts). Earlier progress counts and pays when the tab opens; quests already finished stay finished; legacy characters have every tab open and no starters.
- **Pages:** `ProgressionGuide` renders one page per tab. The Shelter, Supply Run and Garden walkthroughs sit in a fold below the quests (`InventoryPanel.mountGuide`), open until their lesson ends. Quests always shows the tracked quest first, whichever tab it is from. Reward counts sit on the tab that holds the reward.
- **Rebuild Elaris** is hidden until the fall (`setTabHidden`). With no story open before the fall, Quests says the story continues at level 8.
- **Save v162 / content 128:** no data change; it stops older builds from opening saves that hold the new quest ids.
- **Opening e2e:** the four opening specs (garden, supply run, shelter, fog) were rewritten the same day and reported passing. The slow first load (13-19 s) was traced to shaders compiling one at a time before `prepare()` finishes; not changed.

Repeatable supply runs followed the same day (section above).

## Provoked chases, paged fall story, Mara cleanup, portrait residents everywhere — December 21, 2026 (deployed as `index-C6qWY80O.js`, not committed)

Deployed at the user's request to Firebase Hosting as `index-C6qWY80O.js` (SHA-256 `69233acfc0b2b37b05e6497b6e5cea80b1672169261a6fe7692493e5a1bafa36`) with the whole working tree, including other sessions' work; live entry, sw.js and the bundle hash match the build. Waiting on the user's test.

- **Hit it and it comes for you.** Creatures and the Hollow the player hits now chase even from beyond their leash. `provokeCreature` sets `provokedUntilTick` (non-skittish only); `damageRaider` calls `provokeRaider` for `tool:`/`spell:` sources and `strikeRaiderMelee` for fists (turrets, siege allies and companions don't provoke). While `provokedUntilTick > tick` (`PROVOKED_CHASE_TICKS` = 900, 15 s, refreshed by every hit) the leash is ignored; after that the usual leash rules apply. Raid-wave raiders hit by the player get `chasingPlayer`. Optional integer field on creatures and raiders, accepted by the validators; no save version bump.
- **Fall text pages.** The fall announcement, each ruins clue (gate, purifier, Ward), Nell's and the board's results, and any restoration result over 90 characters open in the conversation panel as whole-sentence pages with Next, then Continue (`storyPages`/`storyView` in `src/presentation/ruinsArrival.ts`, `WorldScene.showStory`). Falls back to a 9 s toast if an NPC conversation is open. Seen in the real game (`tmp/fall-story/check.mjs`).
- **Dialogue.** Mara's "Train me" and "What are you working on?" (and their nodes) are gone; "Let me see your tools" already opens her shop with the training. Journey topics (Orin's blight, Tavi's shipments, Lyra, Selene) stay: they carry the main-quest story.
- **Residents outside Elaris** use the portrait look (`townPortrait: true` for every room's NPCs and patrons in `townRooms.ts`). Not seen on screen yet.

Typecheck clean, 2,501 unit tests pass. e2e `three-mode.spec.ts` Mara step now clicks "Let me see your tools" (not run).

## Deploy: opening tutorial Phases 1–5 — December 21, 2026 (deployed as `index-s6A4-tV-.js`, not committed)

Deployed at the user's request to Firebase Hosting (https://elaris-abb6d.web.app) as `index-s6A4-tV-.js` (SHA-256 `e57ba5cc8e88e6df1dde208301cc3bf9f8e8eb5432bd9501e42dff2630a098d1`). The build is the whole working tree, including other sessions' uncommitted work. The live entry and sw.js match the build. Before the deploy: typecheck clean, 2,496 unit tests passed (16 skipped). New Game starts the tutorial; saves move to v160 (public Storage Box). Waiting on the user's phone and desktop test (Phase 6).

## Opening tutorial · Phase 5 handoff, tutorial ON — December 21, 2026 (local, uncommitted, not deployed)

Built Phase 5 of `tutorial-plan.md`. **`TUTORIAL_ENABLED = true`: every world made with New Game now starts the tutorial.**
- **Where it starts:** `beginNewCharacter` (src/simulation/tutorial.ts), called by `localWorlds.create` and `SaveController.reset`. `createInitialState` still has `tutorial: null`, so sim tests and playtest builders are unchanged.
- **Chain order:** craft-axe → craft-snare → pick-berries → meet-tuftle. The finished tutorial hands off to "Set a snare"; a skip starts at the axe.
- **Browser tests:** e2e `enterWorld` sets `elaris.testSkipTutorial`. `keepTutorial(page)` opts back in (tests/e2e/tutorial.spec.ts).

Checks:
- e2e: tutorial, holdGather, hud-cleanup, hud-rewards, opening-partnership and local-worlds pass (desktop-chrome, GPU config).
- Real game: a fresh New Game opens on "Look around"; when the tutorial finishes, "Set a snare" is active.
- Typecheck clean, 2,496 unit tests pass.

Next: Phase 6, the user's phone and desktop playthrough.

## Opening tutorial · Phase 4 wood, Storage Box, axe — December 21, 2026 (local, uncommitted, not deployed)

Built Phase 4 of `tutorial-plan.md`.
- **Grove refill:** trees regrow in 20 s while the tutorial runs (`damageResourceNode` in gameplayCommands.ts).
- **Bag lesson:** the `gather-wood` card names the Storage Box and Tavi. During the wood and axe beats the compass marks both (`compassTargets` in siteViews.ts).
- **Public Storage Box:** `src/simulation/elarisStorage.ts`. It stands in front of the Market at X 79, Y 90. Each player has their own contents in `state.publicStorage`, never in `state.buildings`. Save v160 adds an empty one; it is validated like any box, and blueprints are refused. `cacheById` resolves it. WorldScene offers it by crosshair, tap and walk-up, like the public workbench. The renderer draws the ordinary Storage Box model there. Six spaces, no upgrades, "Supply defenses" hidden. It stays usable after the fall (open question in the plan).
- **Axe walkthrough:** `pulse` is now a list. The axe beat lights Menu → Make tab → Wooden Axe card. While the Menu or a box panel is open, the card moves to the bottom.

Seen in the real game (tmp/tutorial/box.mjs):
- E on the box opens it.
- The axe card glows.
- Crafting advances the tutorial to `axe-chop`.

**Still `TUTORIAL_ENABLED = false`.** Next: Phase 5 (reorder onboarding.ts, make e2e `openApp` skip the tutorial, then flip the flag). Typecheck clean, 2,494 unit tests pass.

## Opening tutorial · Phase 3 Lyra's first talk — December 21, 2026 (local, uncommitted, not deployed)

Built Phase 3 of `tutorial-plan.md`. `LYRA_FIRST_TALK` (5 pages in `src/content/tutorial.ts`): Elarium under Elaris, the keystone and the Ward against the Whiteout and the Shake, the Ward flickering and scratching in the shafts (the Hollow is never named), then Bolt. Dialogue condition `tutorial-beat` and action `learn-bolt` in `src/content/dialogues.ts`, handled in `src/presentation/npcDialogue.ts`. While the tutorial runs, opening Lyra no longer teaches Bolt. The arrival line is the `look` beat's `lead`. The card hides during conversations. Lore glossary entry "Before the fall" in docs/dialogue-style.md. Played in the real game: 5 pages → Bolt learned → reward banner. **Still `TUTORIAL_ENABLED = false`.** Next: Phase 4 (grove refill, bag/weight prompt with Tavi and the public Storage Box, axe payoff), or flip the flag and fix e2e `openApp`. Typecheck clean, 2,486 unit tests pass.

## Opening tutorial · Phase 2 prompts and gating — December 21, 2026 (local, uncommitted, not deployed)

Built Phase 2 of `tutorial-plan.md`. `src/ui/tutorialPrompt.ts`: prompt card plus CSS gating (`data-tutorial-gate` tags on action, magic, craft, menu, build, creatures, character, hotbar column, survival timer; the compass via `[data-compass-strip]`) and a gold outline pulse on the taught control. The Menu is never hidden (Save/Quit live there) and the axe beat pulses it. Desktop lock fires when the crosshair rests on a tree during `lock-tree`. Settings → Replay tutorial (`replayTutorial`, optional `replay: true` so finished players aren't paid twice). `?tutorial=1` starts it on any character. Seen in the real game via `tmp/tutorial/*.mjs` (headless GPU Playwright on `vite --port 4173`): live walk and sprint detection, phone wording after a tap, Skip. **Still `TUTORIAL_ENABLED = false`**: turning it on will need e2e `openApp` to skip it (new worlds would hide Gather etc.). Next: Phase 3 (Lyra's Elarium talk). Typecheck clean, 2,481 unit tests pass.

## Opening tutorial · Phase 1 engine — December 21, 2026 (local, uncommitted, not deployed)

Built Phase 1 of `tutorial-plan.md`. Beat table `src/content/tutorial.ts` (14 beats: look, walk, Lyra, claim, sprint, hit, lock, Bolt, fell, wood `n/5`, make axe, hold axe, axe chop, claim). Engine `src/simulation/tutorial.ts` (`recordTutorialEvent`, `reconcileTutorial` riding `reconcileQuestProgress`, `claimTutorialReward` via `claimQuestReward('tutorial-…')`, skip, admin jump). Save v159 adds `onboarding.tutorial` (null for old saves; validated). `tutorialQuestView` leads `activeQuest` and `pendingQuestRewards`, so the compass, beam and reward banner need no new code. `src/presentation/tutorialWatcher.ts` diffs frames in `WorldScene.update`; tap-lock on a tree reports `lock-tree`. Danger hold already existed (guided first Whiteout stays "waiting" until the shelter). **`TUTORIAL_ENABLED = false`**, so new characters don't get it yet. Next: Phase 2 (prompt card, HUD gating, desktop lock, skip/replay), then flip the flag. Typecheck clean, 2,477 unit tests pass (13 new).

## Opening tutorial plan — December 21, 2026 (plan only, nothing built)

Agreed with the user: a linear opening tutorial in repo-root `tutorial-plan.md`. Move and look → compass + Lyra (action button; her first talk explains Elarium and the Ward, and hints that the Elarium is weakening) → tree (sprint/SP, hit, lock, Bolt/MP) → more wood with a bag/weight prompt (store or sell) → make and use the Wooden Axe → handoff to the onboarding chain. Sell prompt points to Tavi; a new public Storage Box (per-player contents) goes in front of the Market. HUD buttons hidden until taught; danger held until the end. Six phases; Phase 1 (engine + save) is next.

## Whiteout rename, white sky in shelter, hurt grunts — December 21, 2026 (deployed as `index-Dr6mFC0-.js`, not committed)

Deployed at the user's request to Firebase Hosting as `index-Dr6mFC0-.js` (SHA-256 `91DD2D9038E6E1A05E42D4305B9A22BF17198B16EE88D089E0F5ED88DBFF3848`) with the whole working tree, including other sessions' work; live entry, sw.js and `audio/hurt/*.wav` match the build. Before the deploy: typecheck clean, 2,464 unit tests passed (16 skipped). Waiting on the user's test.

**Rename.** Poison Fog is now **Whiteout** in every player-facing string (timer `WHITEOUT`, HUD, first-Whiteout lesson, masks, purifier quests, respawn, Admin, lore in docs/dialogue-style.md). The internal key stays `fog` (`weather-fog` milestone, save data); temple fog keeps its name.

**Sky.** In globe mode the sky, distant haze and Far Room light take the full Whiteout strength even in purified air (`skyEventStrength` in Elaris3DRenderer.updateAtmosphere), so looking out of a shelter shows white. Close haze, wisps and the screen tint still follow exposure. Not seen on screen yet.

**Hurt grunts.** `grunt-light` / `grunt-medium` / `grunt-heavy` play over the `player-hurt` thud by share of max HP in one hit (<8%, 8–20%, ≥20%; drains under 3% stay silent). Nine CC0 takes of HaelDB's first voice in `public/audio/hurt/`, made by `scripts/hurt-sounds.mjs` from `assets-src/audio/hurt-haeldb/`. Picked by length and strain, not by ear: the user should listen. Typecheck clean, 2,464 unit tests pass.

## Redeploy for testing — December 21, 2026 (deployed as `index-9Rx4PiMS.js`, not committed)

Deployed at the user's request to Firebase Hosting as `index-9Rx4PiMS.js` (SHA-256 `2D6225E67FAD17C5EA5F3A86DCF6DD300850FE66B11D11C27D0FC184F3D98270`) with the whole working tree, including the Earth Temple signs Phases 0–2 below and other sessions' work; live entry and sw.js match the build. Before the deploy: typecheck clean, 2,463 unit tests passed (16 skipped). Waiting on the user's test.

## Earth Temple · Phase 2 of the temple signs plan — December 21, 2026 (local, uncommitted, not deployed)

**Route beacon.** `templeRouteTarget(state)` in `src/simulation/temples.ts` (Earth only) picks the tile you need next. In order: the treadle, then the Buried Flame, then the roots (once you know Fireball), then the lift top, then the arena mouth from the landing. In the fight it points at a glowing stump while armoured, or at the blue well when MP is 0. Then the Heart, and finally the sanctum exit. It returns null during a keeper fight, while luring a charge, and with the core open. WorldScene feeds it to the existing `QuestBeam` in first person (quests never point inside temples), so there is no new renderer code.

**Telegraph sounds.** `templeTelegraphs(state)` gives `danger` (charge locked, rockfall, keeper hammer rising) and `opening` (vein glowing, core open, keeper seal exposed). `soundFrameFrom` carries them, and `StateSoundWatcher` plays `enemy-windup` and `hollow-shard` on the rising edge. These replace the hidden panel's callouts. The world art already shows each state: the lane turns red, the rockfall ring, vein glow, plates on the model, the marked ground and the cyan seal.

**Puzzle links.** `PuzzleLinks(layout, sockets)`: temples with signs draw gem sockets on what an input drives (1.6 up) and a floor channel from the input to the target's nearest edge, instead of floating lines. Other temples are unchanged.

**Tests.** 4 new unit tests in `tests/unit/templeSigns.test.ts`. The browser test "route beacon and floor channel" is in `tests/e2e/temple-signs.spec.ts` (dev-chrome). Typecheck clean, 2,463 unit tests pass.

**Seen in screenshots.** The beam reads pale, almost white, in the dark cavern. The treadle channel is only 1.5 tiles long, so it is hard to spot. Earth has no seal stones, so the plan's seal gauge and MP bracket wait for Fire.

## Earth Temple signs · Phase 0–1 of the temple signs plan — December 21, 2026 (local, uncommitted, not deployed)

Follow [temple-signs-plan.md](../temple-signs-plan.md): no words on screen inside a Temple, hints on readable signs. Earth is done for Phase 1. `TempleChamber.signs` (`src/content/temples.ts`): id, tile, facing, pictogram, one to three hint lines (landmark, ability, solution). Earth has seven signs (court, road, dig, vault, landing, arena, sanctum). The three story rooms keep their records instead. The action button reads a sign (`sign:<id>` in `nearbyTempleInteraction`, skipped during a keeper fight). `performTempleInteraction` returns `sign` and changes no state. `src/ui/templeSignCard.ts` shows it with Read closer and Close, sits above the phone controls, and closes when you walk away. Per-visit read level lives in `src/presentation/templeSigns.ts`, which is never saved. `src/three/templeSigns.ts` draws a lectern with a pictogram, plus a floor ring and halo that glow until read (unlit, shared materials). A temple with any sign hides the chamber panel. `?templeText=1` brings it back, and the existing Earth e2e specs now open with it. `goal` stays on Earth chambers for that debug panel only. Toasts, walk-up prompt text and the state cues of Phase 2 are untouched. Tests: `tests/unit/templeSigns.test.ts`, `tests/e2e/temple-signs.spec.ts` (dev-chrome and dev-mobile-chrome, both pass; screenshots in test-results). Typecheck clean, 2,459 unit tests pass. Before this change, three `earth-elevation.spec.ts` tests already failed (gallery elevation, hub stairs, Warden vein cast), and they fail the same way with the signs switched off. Next: Phase 2 (door sockets and channels, seal gauge, Warden telegraph stings, route beacon), which matters because the panel's fight callouts are now hidden in Earth.

## Stale quest-step messages say which case — December 20, 2026 (deployed as `index-BknPsTxf.js`, not committed)

Deployed at the user's request to Firebase Hosting as `index-BknPsTxf.js` (SHA-256 `EFA576C6D4EF5A427AA646324CA980E6371FE7FC0EACB0F5B36A7A830692B40D`) with the whole working tree; live entry and sw.js match the build. Before the deploy: 2,452 unit tests passed (16 skipped), typecheck clean. Waiting on the user's phone read-through.

Replaced every "already finished or not ready yet" guard. `staleQuestStepMessage(asked, current, objective)` in `src/simulation/questStepGuard.ts` says "You’ve already done that. Next: …", "Not yet. First: …" (with the current step's objective) or "You’ve finished this quest." Used by Mara, resident, protection, Keeper, Ruins-arrival and Lyra temple actions (a Lyra conversation asked during a world step reads "Not yet. First: <world objective>"). Being defeated now says "Respawn first" in all of them instead of a misleading "begins after the fall". The paddock, shelter and supply-run discovery claims now give separate already-collected and not-yet messages (not-yet says what unlocks it). Test `tests/unit/questStepGuard.test.ts`; typecheck clean, 2,452 unit tests pass.

## Dialogue lint test and bark rewrite — December 20, 2026 (deployed with `index-CcobKQ7N.js`, not committed)

The user still wants the dialogue more direct. `tests/unit/dialogueStyle.test.ts` now enforces `docs/dialogue-style.md`: it walks NPC definitions, dialogues, resident/protection/Lyra/Keeper/Ruins-arrival chapters, Nell's pages, quest challenges, quests and opening milestones, and fails on banned phrases, dashes or ellipses in speech, questline objectives without "X n, Y n", and barks over 22 words. Every bark of all 25 NPCs in `src/content/npcs.ts` was rewritten to say what the NPC offers or give a true tip (spell-combo tips kept). Lines the test caught were fixed: Nell's and Bram's "Good.", four "something"s (Tavi's wagon clue and the fall objective now name the Hollow), titles "A Town Worth Guarding" and "The Broken Ward", and 26 objectives gained coordinates (temple steps read "Inside the X Temple (region, door at X, Y): …"). Text only; no ids or save data changed. Typecheck clean, 2,451 unit tests pass. Next agreed step: a full audit of text written since Dec 13 (temples, spell modifiers, Silverfall, snow-globe chapters) and system toasts/refusals, which the test doesn't cover yet.

## Dialogue audit of newer text — December 20, 2026 (deployed as `index-CcobKQ7N.js`, not committed)

Deployed at the user's request to Firebase Hosting as `index-CcobKQ7N.js` (SHA-256 `15F87E1C2892A35C2667CD4CD321FDCA2CEA3CEE3979555F27CA0B847A1ED9C8`) with the whole working tree (includes the lint and bark rewrite below and other sessions' work); live entry and sw.js match the build. Before the deploy: typecheck clean, 2,451 unit tests passed (16 skipped). Waiting on the user's phone read-through.


Follow-up to the lint above. The lint now also walks every export of every `src/content/*.ts` module (`import.meta.glob`), so new content text is checked automatically. Read-through fixes: Earth Temple chamber goals now say what to do (burn the petrified roots with Fireball to open the lift, treadle lowers the Miners' bridge, the three story rooms are marked Optional); Air Temple's opening goal, the miasma challenge win text and the Rimegate clue's dangling last sentence were made plain; all interior examine hotspots were rewritten from sayings into facts (anvil, pen, scale, chapel window, dummies, staves, notices, arena ring); codex Elarium, Safeguard Charm (now says what it keeps, in order) and Sealed Satchel notes. Toasts: new `bagItemLabel(id)` in `src/config/balance.ts`; "Need N more …", "No … to sell", "Only N … available", storage and housing messages now show item names (they printed raw ids like `iron-ore`). "Not right now"/"Not now" while defeated now say "Respawn first"; defence upgrades distinguish already-owned and give the fragment shortfall; the waystone danger refusal says to wait; a locked temple gate names the temple that teaches the spell. Kept on purpose: backtrack-secret goals never name their spell (`templeSecrets.test.ts` enforces it); masterwork hints stay riddles; Kingdom Records stay as found writing. Typecheck clean, 2,451 unit tests pass. Not done: no in-game read-through (the guard messages are fixed in the entry above).

## Redeploy for phone test — December 20, 2026 (deployed as `index-DTYlNGdu.js`, not committed)

Deployed at the user's request to Firebase Hosting as `index-DTYlNGdu.js` (SHA-256 `1C6E57F37689F6C66D50654D8F8614234AD2AA94532FE6F47887627F05D7D521`) with the whole working tree, including other sessions' work; the live entry matches the build. Before the deploy: typecheck clean, 2,445 unit tests passed (16 skipped). Waiting on the user's phone test.

## Snow globe rim and walnut base deployed — December 20, 2026 (deployed as `index-CLiiaB4P.js`, not committed)

The art session's rim pass (globe base `src/three/globeBase.ts` with `public/assets/sky/rim-walnut-v1.webp`, rim/lip changes in `globeRim.ts`, corner trim in `townEntrance.ts`; see `GLOBE-ART-HANDOFF.md`) went live with the whole working tree on top of Phase 6. Before the deploy: typecheck clean, 2,445 unit tests passed (16 skipped). Live entry, sw.js and the walnut texture match the build. Not phone-tested (check first-approach texture load and frame times near the rim).

## Snow globe Phase 6: the Keeper — December 20, 2026 (deployed as `index-BNRGHNJO.js`, not committed)

The user chose: **Selene** tells it, the ending **keeps the mystery**, and **winding the key** is in. Writing on the Pane: `src/presentation/paneWriting.ts` derives one word (of 8) for about one day in three from the survival cycle, shown 90 s after dawn for 4 minutes, safe phase only, the same for everyone; stand-in shader `src/three/paneWriting.ts` (`paneWritingOver` after the crack in `woodlandSky.ts`, one canvas texture; `patch` is a reserved GLSL word, so don't use it). Questline "Letters on the Pane": `src/content/keeperChapter.ts`, `src/simulation/keeperChapter.ts`, `state.keeper.step` (six steps: Selene at Sylvaren → frost at Ironwatch X 80 Y 4 → wiped frost at Cinderpost X 4 Y 80 → Selene → lay the Globe Key → listen at it). Opens after the fall; Selene's talks rank after Lyra's conversations and shop rebuild in her dialogue. The Globe Key is civic project `globe-key` (`project` field, excluded from core and district lists, opened by the questline) at X 92, Y 80; its last stage winds it; then the music box plays everywhere (`musicBox: 'world'`, level 0.07). Stand-in model `src/three/globeKey.ts`. Save v158 / CONTENT 126, migration `157`, validator `validateKeeper`. Quest count 309. Tests `tests/unit/keeperChapter.test.ts`; 2,445 unit tests pass, typecheck clean. Screenshots `tmp/globe-keeper/v3-*.png` (no shader errors). Deployed with the whole working tree; live entry and sw.js match the build. Not done: phone test.

## Snow globe Phase 5: giant objects, clockwork, music box — December 20, 2026 (deployed as `index-BDVRbb8c.js`, not committed)

Giant fallen objects are **solid** (user's choice): `src/simulation/giantObjects.ts` (`areaGiantObject`, seed-derived, ~1/3 of the 35 procedural areas, kind + quarter turn, placed clear of roads/water/sites incl. max admin site count/vault/highlands/cave mouths/rim). Collision through `terrainAtWithBuildings` only (`giantObjectSolidAt`), so `terrainAt`, sites and highlands never move; neighbour previews skip it; minimap shows it. Generation keeps nodes/caches/creatures off it (`giantObjectReserved`); relief flattens under it; vegetation excluded. A save clears a giant by listing its anchor (`giantObjectClearingKey`) in `landClearingTiles`. Save v157 / WORLD_GEN 25 migration `156`: building or player in/beside a footprint → clearing; else nodes/containers under it dropped. Renderer `buildGiantObject` (one static group). Underground: `dressClockwork` (`src/three/globeClockworkPlacement.ts`) adds ≤24 instanced wall gears and one hanging music box to every dungeon interior (globe mode). Music box loop: `synthMusicBox` + `musicBox` ambience layer (`ambienceBeds.ts`), set by `musicBoxPlace` in `gameSounds.ts`: faint in dungeons, clearer in Elaris at crack stage 1. Credits line added. Salvage notes rewritten (`codex.ts`). Lore entries for giants and the hollow base. Tests `giantObjects.test.ts`, music box in `ambienceBeds.test.ts`; 2,436 unit tests pass, typecheck clean. Screenshots `tmp/globe-giants/`. Not done: gears in road shafts; music box not framed in a screenshot; no phone test.

## Snow globe Phase 4: the crack in the Pane — December 20, 2026 (deployed as `index-qOTmqxEP.js`, not committed)

`globeCrackStage(state)` (`src/presentation/globeCrack.ts`): 0 glass whole, 1 sealed scar, 2–4 open with 1–3 protections unbuilt; uses `hasElarisFallen` + `isElarisProtectionRebuilt` (not `elarisProtectionHolds`, which is Elaris-only). The renderer calls `woodlandSky.setGlobeCrack` next to `updateGlobe`; `GLOBE_CRACK_GLSL` (`src/three/globeCrack.ts`) draws a grey stand-in through `globeCrackOver(n, color)` after `globeView` — one uniform, no new draws. Impact point `GLOBE_CRACK_AXIS`, high in the south-west (~52° up from Elaris). Words: Nell's second page ("the sky tipped… look up to the south-west"), the Ward socket step result (also fixed: no Ward means the Shake reaches you, not raids and fog), Lyra's first and last Ward lines, and a crack entry in `docs/dialogue-style.md`. Tests `tests/unit/globeCrack.test.ts`; 2,425 unit tests pass, typecheck clean. Screenshots `tmp/globe-crack/v2-*.png`. Crack art handed to ChatGPT in `GLOBE-ART-HANDOFF.md`.

## Snow globe Phase 2: rounded corners and the rim — December 20, 2026 (deployed as `index-CmZy5IIu.js`, not committed)

Corner radius `GLOBE_CORNER_RADIUS_TILES` = 44 (user chose a gentle, equal curve so the Earth ziggurat and Water lake stay whole). `isBeyondGlobeRim` / `globeRimTiles` in `src/content/snowGlobe.ts`; only a corner area's own tiles can be rim. `terrainAt` returns `rock-wall` there (checked before roads in `computeTerrainAt` and after land clearings in `naturalTerrainAt`), so movement, placement and spawning refuse it. Save v156 (WORLD_GEN_VERSION 24): a corner tip holding a building or the player becomes saved land clearings; otherwise stranded nodes and containers in the tip are dropped. `tests/unit/globeRim.test.ts` guards temple/landmark/cave/site footprints (4-tile margin), rim terrain, generation and the migration. Stand-in edge art `src/three/globeRim.ts` (drift floor 6 tiles down + lip strip, one group, wired next to `updateGlobe`). World map draws the rounded outline. Lyra's temple overview says the temples stand "right up against the Pane". Per-temple Far Room lines not written. 2,419 unit tests pass, typecheck clean. Screenshots `tmp/globe-rim/`. Rim art handed to ChatGPT in `GLOBE-ART-HANDOFF.md`.

## Snow globe live for everyone — December 20, 2026 (deployed, not committed)

The user phone-tested the globe ("Feels great!") and approved it for the main game. `globeModeWanted()` (`src/presentation/globeMode.ts`) is now on by default; `?globe=0` turns it off per device (remembered), `?globe=1` clears that. Renames: the storm threat is "The Shake" (`DANGER_THREAT_COPY.storm`, HUD, respawn, homestead outlook, Ward quest text), its strike countdown "Glitter strike", storm caches "Glitter Drift" (container label, admin labels, wand/spell source hints). Ids stay `storm` / `storm-cache`. Air Temple storm text is unchanged (its own storm). Lore entries (globe, Pane, Far Room, Keeper, Shake, Elarium as glitter) added to `docs/dialogue-style.md`. Deployed as `index-MUKYKDgD.js` (SHA-256 `0388A154596CFA5A0CAD26DED1526C4263A24E531370948F108232C2C6E67DFA`) with the whole working tree; live entry matches. 2,409 unit tests pass.

## Snow globe Phase 3: glitter snow and Shake sounds — December 20, 2026 (deployed, not committed)

Deployed at the user's request to Firebase Hosting as `index-bR8hLArX.js` (SHA-256 `4F57342AFFE31CEA9474CA085E266306C67049A1535F221052AA6FE5F98E944E`) with the whole working tree, including other sessions' work; the live entry, sw.js and `audio/globe/*.wav` match the build. The globe stays off unless a device opens `?globe=1` (`?globe=0` turns it off). Before the deploy: typecheck clean, 2,409 unit tests passed (16 skipped). Waiting on the user's phone test.

Behind `?globe=1` (switch now in `src/presentation/globeMode.ts`). `src/three/globeSnow.ts` `GlobeSnow`: one Points draw, 640 flakes (260 on performance graphics), positions computed in the vertex shader from shared drift/fall offsets (whole-eighth flake speeds, so the offsets wrap seamlessly). Calm shows 30%, the Shake all of them with swinging gusts. Hidden indoors, in temples and caves. Wired in `Elaris3DRenderer` next to the poison mist; reads the Far Room cue kept from `updateAtmosphere` (`this.globeRoom`). Sounds: `scripts/globe-sounds.mjs` synthesises `public/audio/globe/glass-rumble.wav` and `settle-chimes.wav`; cues `globe-shake` / `globe-settle` come from `StateSoundWatcher({ globe })` on storm start/end. Tests in `tests/unit/globeSnow.test.ts`; 2,408 unit tests pass, typecheck clean. Screenshots `tmp/globe-sky/p3-*.png`. Renames to "the Shake" are deferred until the globe goes live. ChatGPT's glass, eye and flake art reviewed and in place. Globe fog/horizon colours wired via `src/three/globeHaze.ts` (fog, background and sky horizon only; lighting untouched). 2,409 unit tests pass. Not phone-tested.

## Snow globe Phase 1: glass sky stand-in — December 20, 2026 (not committed, not deployed)

The user chose the snow globe as the game's identity (plan: repo-root `snow-globe-plan.md`). Visuals now go to ChatGPT; Claude builds everything else and ships a grey stand-in plus a contract for each visual (`src/three/GLOBE-ART-HANDOFF.md`).

- Off by default; `?globe=1` turns it on (remembered, `?globe=0` off). With it off the sky is unchanged.
- `src/content/snowGlobe.ts`: glass geometry in tiles (ground radius ≈750 for the planned rounded corners, centre 240 up, glass radius ≈787). `src/three/globeSky.ts`: switch, `globeRoomCue`, Far Room loader (ChatGPT's paintings, drawn down to 1024×512), `GLOBE_SKY_GLSL` with `globeView`. `WoodlandSky` takes `{ globe }` and `updateGlobe(areaX, areaY, cue)`; `Elaris3DRenderer.updateAtmosphere` calls it.
- Tests: `tests/unit/snowGlobe.test.ts`. Screenshots in all lighting states: `tmp/globe-sky/v3-*.png` via `node tmp/globe-sky/shoot.mjs <label>` on the dev server (5173). Not phone-tested; the world edge is still the old fog (Phase 2).

## Held action/magic buttons aim while attacking — December 20, 2026 (deployed, not committed)

Deployed at the user's request to Firebase Hosting as `index-DV_pSnQE.js` (SHA-256 `215BD2101B903894BF6814B23534BA4F0A05C1B040DE1812B486C5640FF33690`) with the whole working tree; the live entry and sw.js match the build. Before the deploy: typecheck clean, 2,395 unit tests passed (16 skipped).

On mobile, a held action or magic thumb keeps repeating and dragging it turns the view (`onHeldLook`, same sensitivity as the look pad). The jump survives as a flick: upward travel of at least 28px within 250 ms of the press, before the press starts looking. A 10px dead zone applies, and only lifting the thumb releases. Held melee now repeats at an in-reach raider, creature or hostile NPC (`heldMeleeTarget`). Held magic repeats Bolt, Fireball and the area spells, never Levitation, Shield or Gale (`repeatHeldMagic`). A refused held swing or cast waits 400 ms before trying again. Code is in src/ui/gameplayHud.ts and src/scenes/WorldScene.ts, with tests in tests/unit/gameplayHud.test.ts. Waiting on the user's phone test, mainly the flick window and the drag-aim speed.

## Redeploy of the whole working tree — December 20, 2026 (deployed, not committed)

Deployed at the user's request to Firebase Hosting as `index-DLvYdLim.js` (SHA-256 `4A8E143091527979E970A829816EDE3C52BC67F3B335789F91DECCFD5A7C8A2E`) with the whole working tree, which now includes changes from other sessions since `index-BoRcKktD.js`; the live entry and sw.js match the build. Before the deploy: typecheck clean, 2,390 unit tests passed (16 skipped). Waiting on the user's phone test.

## Night-raid slowdown: raider pathfinding 6–8× cheaper — December 20, 2026 (deployed, not committed)

Deployed at the user's request to Firebase Hosting as `index-BoRcKktD.js` (SHA-256 `B7BE456435BE4E2BEF5DA0285C0035A15D071897E120747774622899F97CC404`) with the whole working tree; the live entry and sw.js match the build. Waiting on the user's phone test.

Prompted by a phone frame graph during a night raid next to a big metal base: 10 fps, "CPU-bound, spikes: simulation ~100 ms". Profiled with `tmp/perf/raidStep.perf.test.ts` (run `npx vitest run -c tmp/perf/vitest.config.ts`; env `OX`/`OY`/`W`/`H`/`EXTRA` place the base and add raiders). 84% of a raid tick was `raidDetour` (the 400-node A*), re-run every 15 ticks by each raider stalled at a wall, with every node recomputing terrain from river noise, roads and the Elaris water outline. Metal walls made it worse only because raiders stay stalled longer.

- `terrainAt` (`src/simulation/landscape.ts`) memoises answers in a per-region lazy `Int8Array` tile grid (key: seed, region, key, clearing-array identity + length; 6 regions kept; last-region fast path). Clearing lists are replaced, never edited in place, as `clearingSet` already assumed.
- `raidDetour` (`src/simulation/raids.ts`): binary heap ordered by (f, queue order), which reproduces the old linear scan's tie-break exactly; integer tile keys; each blocked tile tested once per search; walls flag and the landscape pieces (`landscapeBuildings`) prepared once per search via `groundBlockedFor`.
- `buildOccupancy` / `environments` (`src/simulation/environmentProgress.ts`) memoised (4 entries) behind an exact check: same building objects in the same order with the same layout fields (definitionId, tile, edge, rotated, span, wallLevel, environmentKind). HP changes keep the cache; place/destroy/upgrade/rotate miss it. Results are shared and read-only; `environments` returns a fresh outer array.
- Measured (desktop, 391 pieces, 23 raiders): base by the Elaris walls 29.0 → 4.8 ms per tick; open-field base 11.9 → 1.5 ms. An old-code copy run on the same scenario ends in a byte-identical state. Typecheck clean, 2,387 unit tests pass. No visual change. Not seen on the phone.

## Floor hidden in a yard: name the tile, soil rim on Ground — December 20, 2026 (deployed, not committed)

Deployed to Firebase Hosting as `index-hDyeW7jc.js` (SHA-256 `C39085F26283A1D9CF1F9A394030ECF7B55CB3354507146F5C79E6F7DA99A15F`) with the whole working tree; live entry matches. Typecheck clean, 2,390 unit tests passed.

- The user's Barn yard (Ruins, around X 35, Y 90) has a Floor tile at X 36, Y 90 among Ground tiles: Floor and Ground of one material rendered identically, so it was invisible. The message now names that tile and its part ("X 36, Y 90 is Metal Floor, not Ground: remove it and lay Ground…").
- Ground surfaces now wear a dark soil rim in `createConstructionModel` (src/three/constructionModels.ts) so they read differently from Floor. Not looked at in 3D or on the phone.

## Enclosure lock names the open edge — December 19, 2026 (deployed, not committed)

Deployed at the user's request to Firebase Hosting as `index-BZIvC1pc.js` (SHA-256 `E77562A92C1E48D51ADB70558281D9DBA7078085F1F86D31F27E735ED3AE2CF9`) with the whole working tree; the live entry matches the build. Before the deploy: typecheck clean, 2,387 unit tests passed (16 skipped).

- Prompted by a Barn that would not place in a fenced yard: enclosure is judged on the connected Ground (or Floor) patch, so a bare tile, a Floor tile, a wall on a yard edge or a raised fence leaves an edge open even when the fence ring looks closed.
- `evaluateFacilityGate` now appends the first open edge of that environment (top-left first) to "Enclose the space fully…": position as X, Y, plus the cause (missing boundary, next tile is the other surface, or wrong boundary class). Helpers `firstOpenEdge` / `describeOpenEdge` in `src/simulation/environmentProgress.ts`; test in `tests/unit/environmentProgress.test.ts`. Not seen in the running game.

## Fences fit their gaps — December 19, 2026 (deployed, not committed)

Deployed at the user's request to Firebase Hosting as `index-CSuqrZf9.js` (SHA-256 `DB5ACB9A14D4DCB6C558D79A3A74050C90CC707F289C1CB2487C3CDE9407D467`) with the whole working tree; the live entry matches the build. Before the deploy: typecheck clean, 2,381 unit tests passed (9 skipped). Waiting on the user's phone test.

- The aimed edge is a fence's first edge, so aiming at the far half of a two-edge gap put the fence over its neighbour ("Edge occupied"). `fitFenceToGap` in gameplayCommands: when the aimed fence overlaps another boundary on exactly one edge, it slides one edge back to fill the gap at full length; only a true one-edge gap gets a **short fence** (`BuildingState.span: 1`, fences only, same cost as a full fence so refunds stay honest).
- `validatePlacement`, `placeBuilding` and the build-mode ghost (`getPresentationState`) all apply the fit, so the preview shows where it lands. Every placed-boundary length goes through `buildingBoundarySpan(building)` (occupancy/collision, hit tests, ray pick, construction art). Half-length fence model via `createConstructionModel(id, active, span)`. Save validator accepts `span: 1` on fences only.
- Tests in `tests/unit/buildPlacement.test.ts`. Not seen in the 3D view or on the phone.

## Storm ambience, long-press, raid toast, roof stairs — December 19, 2026 (deployed, not committed)

Deployed at the user's request to Firebase Hosting as `index-CInqtA7X.js` (SHA-256 `C875FDC0652B0DD7CEC393712286432EF3FE513D4A2EF89B8243DE489C84B29D`) with the whole working tree; the live entry matches the build. Waiting on the user's phone test.

- Arcane Storm ambience: the watery rain loop is gone; the storm is gale (0.7) over `synthArcane()` (a soft synthesized drone, layer `arcane`) in `src/audio/ambienceBeds.ts`. `public/audio/ambience/rain.wav` is no longer referenced.
- Mobile long-press: `index.html` body sets `user-select: none`, `-webkit-touch-callout: none`, no tap highlight (inputs/textareas opt back in); `src/main.ts` blocks the context menu outside typing fields.
- Dawn raid report: `onAbsentBaseRaids` in WorldScene shows one count line ("The Hollow hit X · N structures lost"), never the list of names.
- Roof stairs: `stairPlacementLevel` takes the stairs' facing; roof stairs need a ceiling under the foot (lowest step) only, upper steps may overhang the roof edge when you stand on that roof; stacked roofs pick the one under your feet. `strandedStairs` now checks the foot only. `newStairLevel(state, …)` in gameplayCommands is the one caller path (placement + 3D ghost). Not play-tested in the game or on the phone.

## Quest clarity Phase 3: a beam over the tracked target — December 19, 2026 (local, not deployed, not committed)

Plan: repo-root `quest-clarity-plan.md` Phase 3 (now built).

- `src/three/questBeam.ts`: a 16-tile gold column (thin bright core + soft glow, one unlit `MeshBasicMaterial` with vertex-alpha fade, no depth write, no light) in `feedbackRoot`, so terrain relief lifts it. Hidden = parked at y −10 000, never `visible = false`, so the scene precompile still builds its shader. Steps aside within 2.5 tiles of you. No animation (comfort rule).
- Source: `trackedQuestBeamTile(spot, areaKey)` in `src/presentation/questCompass.ts` — the tracked spot's tile when it is in your region; region-only quests and other regions get none (the compass leads there first). WorldScene passes it as `ThreePresentationState.questBeam` from the same 500 ms tracked-quest refresh, first person only.
- Tests: `tests/unit/questBeam.test.ts`. Live check: `tmp/beam/verify-beam.mjs` (dev server 5173) shows the beam over Elaris with no shader errors. 2,346 unit tests pass; the 3 failures (`buildPlacement`, `gameplay` mount message) are mojibake in codex's in-progress `src/simulation/gameplayCommands.ts`; the one typecheck error is codex's `src/three/raiderRigs.ts`. Not on the phone.
- The opening "Forage" quest names only the Elaris region (no tile), so it gets no beam; the garden guide's waypoint covers it.

## Quest clarity Phase 2: every quest leads somewhere — December 19, 2026 (local, not deployed, not committed)

Plan: repo-root `quest-clarity-plan.md` Phase 2 (now built).

- `QuestDefinition.guide(state)` / `QuestView.guide` (`src/content/quests.ts`): `gather` (resources), `creature` (species or any untamed), `building` (your own facility), `npc` (shop counter), `explore` (nearest unvisited region) or `page` (Go button: menu page + search query). Assigned in the `GUIDES` table and `familyGuide()` for generated families; `withGuide` attaches them to `QUEST_DEFINITIONS`. Guides re-read state, so "Basic Stockpile" points at whichever resource is short and making quests open Blueprints until the recipe is registered.
- Compass: `trackedQuestSpot(quest, state)` / `guideSpot` in `src/presentation/questCompass.ts` resolve the nearest live node / wild creature / own building / NPC counter (`npcServiceTarget`) / unvisited region. Runs on WorldScene's existing 500 ms tracked-quest refresh, never per frame.
- Go button: on quest cards (`data-quest-go`) and the pinned panel (`data-pinned-quest-go`); `InventoryPanel.openTabSearching(tab, query)` opens a page and types into its own search bar.
- Travel quests (Missing Farm Shipments, The Blight’s Trail, News for Elaris) point at Orin, Selene and Lyra’s counters via `npcCounterTarget` (any region). The world map’s "Next journey" now names the NPC.
- Progress note: `trackedProgressNote` shows "First Materials · 3/5" when the tracked quest's first counter rises.
- Tests: `tests/unit/questGuides.test.ts` (coverage: a fresh world has 226 open quests, all with a place or guide; also after the fall and at the reunion). 2,338 unit tests pass; typecheck clean. Not played in the game or on the phone.

## Quest clarity: waiting quests name the next move — December 19, 2026 (local, not deployed, not committed)

The user got stuck on "Elaris walls 2/4 rebuilt · needs every stage". Plan: repo-root `quest-clarity-plan.md` (Phase 2 slice).

- Bug fixed: a homecoming / bar-the-gate step targets the same worksite as the building, so its dead "needs every stage" walk-up hid the lay button. `unfinished()` in `src/presentation/restorationWalkUp.ts` now offers `Lay: <stage>` (`{ civic }` action) when you stand at that building; elsewhere it names the next stage.
- `civicNextAction(state, id)` in `src/simulation/civicBuild.ts` writes "Walls: 2/4 stages built. Next: lay “…” (stage 3/4) at the … worksite in Elaris, X, Y. Needs 12/40 stone and 0/1 Elarium." plus Elarium sources when short, or the mortar / 3-a-day reason. `residentChapterStepAt`, `protectionChapterStepAt` and `maraChapterStepAt` use it for rebuild/return steps while the building is unfinished, so the quest log, pinned panel and compass all show it. The Rebuild Elaris guide uses it too (`ELARIUM_SOURCES_TEXT`).
- Quest log (`src/ui/progressionGuide.ts`): the tracked quest (pinned, else Up next) carries a gold "◆ On your compass" tag; a pinned quest gets its own "Tracking" card above Up next. Pin/Unpin buttons now read Track/Untrack.
- Tests: `tests/unit/questNextAction.test.ts`; 2,322 unit tests pass. Not checked in the running game or on the phone.

## Earth Temple · the Stone Warden — December 19, 2026 (local, uncommitted)

Step 6 of the [Temple overhaul plan](../temple-overhaul-plan.md) is playable. Lead a charge through a banded pillar, sidestep when the lane turns red and cast Fireball at the exposed vein. Each distinct ignition strips one plate and restores mana. After two plates the other pillars crumble. Escape the rockfall circle and lure a fresh charge into a wall. Finish the open core with Fireball or an arrow. The Heart remains a separate one-time reward. Older saves keep broken seams as progress. Keep WARDEN_PILLARS in stable order for saved masks.

See src/simulation/stoneWarden.ts and src/three/wardenArena.ts. The production build and 2,292 unit tests passed. The Warden arena walkthrough in tests/e2e/earth-elevation.spec.ts passed in desktop and emulated mobile Chrome with scripted positioning and real spell clicks. Desktop captures are in tmp/buried-kingdom/warden-*. Next, polish the cavern's lighting, sound and victory transition, then check uncoached play on desktop and a physical phone. Preserve [resident-led rebuilding](../elaris-rebuilding-plan.md).

## Earth Temple · the Last Foreman — December 19, 2026 (local, uncommitted)

Follow the [Temple overhaul plan](../temple-overhaul-plan.md) and [resident-led rebuilding plan](../elaris-rebuilding-plan.md). Orra at the west road, Iven at the Lampworks and Sella in the memorial are lantern-bearing echoes. Listen before and after the lift comes online. No dialogue gate. The optional Road Sentinel guards the lower road and retires once the bridge is lowered. The Last Foreman guards the Buried Flame. Dodge marked hammer strikes and break one exposed seal per opening with the action button, Bolt or an arrow. The three strikes change shape. A hit gives no opening. Backing out resets an unfinished encounter. Defeated keepers stay down through solvedChambers. Existing Fireball and Earth completion saves bypass both fights. The Stone Warden and final Heart still own Temple completion.

See src/simulation/earthKeepers.ts, src/three/earthKeepers.ts and the temple simulation, renderer and save validator. Active battles use optional templeInstance.keeper, so existing saves need no new field. All 2,289 unit tests passed. tests/e2e/earth-elevation.spec.ts “Last Foreman” passed on desktop and emulated mobile with scripted positioning and real button interactions. Screenshots in tmp/buried-kingdom. Still pending physical phone and unguided playtesting. Next major encounter is the pillar and armour overhaul for the Stone Warden. No deployment this pass.

## Earth Temple · the missing shift — December 19, 2026 (local, uncommitted)

Continue with the [Temple overhaul plan](../temple-overhaul-plan.md) and [rebuilding plan](../elaris-rebuilding-plan.md). The deployed layout below now has a local settlement pass. Walk north from the Miners’ Road into the home (57,79) and Lampworks (65,79), or east from Crown Court into the Hall of the Forty (97,88). Use the action button at the table, tally and wall. The three accounts are optional, with a changed memorial reading, glowing inscriptions, terrace windows and road studs once the lift works. No quest gates or new saved state. The earlier completion flags still drive the transformation.

Layout and writing in src/content/earthTemple.ts, inspection in src/simulation/temples.ts, architecture and lights in src/three/lostCity.ts and templePlaceholders. Browser walkthrough in tests/e2e/earth-elevation.spec.ts (Buried Kingdom). Use first person for normal play. The overhead cutaway is a test view. Next work can build settlement encounters and the excavation mini-boss around this route, leaving homes and the memorial safe. No deployment for this pass.

## Warden constructs: Sentinel and Watcher — December 19, 2026 (deployed, not committed)

Deployed at the user's request on 2026-12-19 at 19:46 EST, together with every other session's uncommitted work in the tree, as
`index-B59yVOV7.js` (SHA-256 `114BB3C32F1223A4D43586684DBEB0524015038AB13A6B91D3143296C142D395`). The live entry and sw.js
match the build. Before the deploy: typecheck clean, 2,361/2,361 unit tests (the mojibake in gameplayCommands.ts had been
fixed by its own session). Waiting on the phone play test; choose **Save & update**.

Builds on the vault section below. Save 155 / content 125: migration `154` adds the two `gameBalance.raiders` rows.
- `sentinel` (270 HP = 3 Breakers, 0.6 px/tick via `speedTenthsPerTick: 6`, 20 damage slam with a 54-tick wind-up and a
  60-tick opening, drops 1 construct core) and `watcher` (28 HP, 2 px/tick, 224 px sight, drops 2 clockwork + 1 arcane dust).
  Both carry `construct: true`: never in a raid wave (`RAID_WAVE_KINDS`) or the roamer quota.
- Every vault is now guarded by Sentinel, Watcher, Sentinel, Watcher (`VAULT_GUARD_KINDS`). A Watcher that spots the player
  wakes every guard of its vault (`alertSiteGuards` in `raids.ts`); construct guards' leash stretches to the Watcher's sight
  + 2 tiles so woken guards keep coming.
- Rigs in `src/three/raiderRigs.ts` (`sentinelRig`, `watcherRig`): stone-and-brass, hard-surface, skip the Hollow sculpt dress
  (`animated(..., dress=false)`); the chest core / lens is the wind-up glow. Preview: `tmp/construct-preview.html` +
  `tmp/construct-preview.mjs` (vite on 5199), shots `tmp/construct-*.png`.
- Tests: `tests/unit/constructs.test.ts`.

## Hollow Heat, Warden Vaults, Recall Flare — December 19, 2026 (deployed, not committed)

Deployed at the user's request on 2026-12-19 to Firebase Hosting as `index-tdELHkmA.js` (SHA-256
`12B5E789CBA67240BD45DFCBF9BB329F7D5DCEDEC5067884B4CA0FA747D49915`) with the whole working tree; the live entry and sw.js
match the build. Waiting on the user's phone play test; choose **Save & update**.

Plan: repo-root [heat-and-vaults-plan.md](../heat-and-vaults-plan.md) (also delivers Phase 6 of the Outlands plan, minus construct kinds).
- **Hollow Heat** (`src/simulation/regionHeat.ts`): sparse `state.regionHeat[areaKey] = { heat, atTick }`, cooled lazily. Searches,
  guard/roamer kills and flares warm an area. Tiers at 25/50/75 add guard levels, roamers (`raids.ts`) and uncommon loot picks
  (`siteContainerLoot` `heatTier` arg, default 0 so old rolls are unchanged). Tier 3 sends one unleashed Breaker
  `lieutenant` (+3 levels, 1.3× rig) that drops a Vault Key and cools the area by 40. HUD badge under the danger timer.
- **Warden Vaults** (`sites.ts`): `${areaKey}:vault`, ring 2+, ~half of areas, laid out after the six candidate sites in the
  same steppable generator. Four guards (Breaker/Stalker/Poacher/Spitter, +2 levels). The door needs a Vault Key
  (button reads `0/1 Vault Key`), spent only on completion; it pays alloy, cores, 80–150 coins, Epic-ceiling paper and Rare gear.
  Keys also come from a jittered counter every ~6 strongboxes (`blueprintProgress['vault-key']`).
- **Recall Flare** (`src/simulation/recallFlare.ts`): crafted in Make (2 arcane dust, 1 lens, 2 fiber), lit from the hotbar.
  10 s channel within 3 tiles, alerts roamers within 20 tiles; the scene's `performRecall` carries you to the first bed or Elaris.
- Save 154 / content 124. All values in Admin → Field sites (Hollow Heat, Warden Vaults sections).
- Checks: `tests/unit/heatAndVaults.test.ts` (19), full suite 2,311 passing, build passes, `fieldSites.spec.ts` passes on desktop
  and mobile. **Not yet seen in play**: the heat badge, a vault, a Lieutenant fight, a flare trip home.
- Next: play test and tune the heat numbers; construct kinds (Sentinel/Watcher) with rigs; a distinct vault model and door;
  compass mark for the flare.

## Temple overhaul · The Buried Kingdom — December 19, 2026 (local, uncommitted)

Use the [new Temple overhaul plan](../temple-overhaul-plan.md). The original elemental plan remains a technical reference. Keep the [resident-led rebuilding plan](../elaris-rebuilding-plan.md) and Lyra’s existing quest progression.

Earth steps 1–2 have a playable first pass. Enter in region 3,3 at X 80, Y 28. From Crown Court take the lower west road or optional high jump to the bridge treadle. Learn Fireball at the Excavation, return east and burn the roots at close range. The lift connects two checkpoints instantly. The existing Warden now accepts Fireball or arrows during stuns. The Heart grants the completion rewards and unlocks onward progression. The Levitation vault remains. Fire, Water and Air interiors have not been rebuilt.

Save 153 / content 123 migrates active legacy Earth instances. Removed rooms return to court, live arena fights and completed sanctums retain their location. Completed wings credit the miners’ crossing, defeated guardians credit the lift. Retired mechanics remain testable with tests/unit/legacyEarth.ts. See tests/unit/temples.test.ts and tests/e2e/earthTemple.spec.ts.

Production build, 2,285 unit tests and four Playwright checks passed. Desktop Chrome and emulated Pixel 7 each covered the main controls and companion crossing. Browser fixtures skip travel between rooms and seed the last Warden hit.

Next work is uncoached navigation testing, optional hints, settlement encounters, mini-boss, pillar and armour fight, lift animation and art. The current route is a short prototype. Observe desktop and physical phone before moving on to Fire.

Deployed at the user's request on 2026-12-19 to Firebase Hosting as `index-DnL9XVom.js` (SHA-256 `C513CDF0455AF6BD11A6D77619C64520BFCD88D18695EC17ADDC49749419B640`) with the whole working tree, including save 153 / content 123; the live entry and sw.js match the build. Not committed.

## Admin: The Hollow page + speeds below 1 — December 19, 2026 (deployed, not committed)
Deployed to Firebase Hosting as `index-Md_wFgJA.js` (SHA-256 `33AE270DC0954580E11DBA1C18E29DC764C12F6BC894868A2A367F68A0600A62`)
with the whole working tree, including the Phase 0 frame graph below; the live entry matches the build and sw.js precaches it.
Hollow stats moved from Danger & raids to their own Balance category, "The Hollow". Speed takes decimals down to 0.1 px/tick:
stored as optional `speedTenthsPerTick` (absent = `speedPxPerTick` × 10, so old saves are unchanged), walked in whole pixels
by `raiderStepPx` in `simulation/raids.ts`. Checks: `tests/unit/raiderSlowSpeed.test.ts`, `adminBalance.spec.ts` "The Hollow
page". 2,283 unit tests pass. Not seen moving in the running game yet.

## Stutter fix Phase 0: on-phone frame graph — December 19, 2026 (local, not deployed, not committed)
`src/ui/frameGraph.ts`, on with `?frames=1` (remembered; `?frames=0` off) or Admin → "Frame graph". Shows fps,
p50/p95/max, share over 25/33 ms, CPU vs GPU time (GPU via `EXT_disjoint_timer_query_webgl2` where offered) with a
CPU-bound / GPU-bound / headroom verdict, and the three worst spikes named by phase. Costs nothing while off.
Check: `tests/perf/frame-graph.perf.ts`. Next: the user reads it on the phone; that decides whether Phase 5 is needed.

## Stutter fix: highland plan spike — December 19, 2026 (deployed, not committed)
Deployed to Firebase Hosting as `index-Tx6lcidK.js` (SHA-256 `21E289A948C02C142976ADF6CA0EBACA4FA15054F9FA5A1B98107E67CC4C8F2B`) with the rest of the working tree; the live entry matches the build. Waiting on the user's phone test.
A new mountain area's highland plan cost 31–40 ms at 4× in one frame. It is now steppable
(`prepareRegionalHighlandPlanSteps` in `content/regionalHighlands.ts`, codex's lane, additive with the same output)
and warmed by the build-ahead relief pre-pass: 21 steps of at most ~4 ms. Probe `tests/perf/highland-plan.perf.ts`.
2,276 unit tests pass. Remaining in the plan: Phase 0 phone graph and Phase 5 only if the phone needs it.

## Stutter fix Phase 4: HUD refresh — December 19, 2026 (deployed, not committed)
Deployed to Firebase Hosting as `index-DqwMWJ_y.js` (SHA-256 `56DAABF588358F7D806A62D2BB56C0389BA4310421227BBEECF6A6DEDF9192E0`); the live entry matches the build. The deploy shipped the whole working tree, including other sessions' uncommitted wildlife art (`src/three/wildlifeArt.ts`, `public/assets/3d/wildlife/`), creature model and animation edits, and ambience audio. Waiting on the user's phone test.
At 4× CPU a HUD refresh cost 8–12 ms in one frame. Timed refreshes now cost under 2.2 ms per frame (script), and
the sprint walk's worst refresh fell from 19 to 3.2 ms. The embedded spellbook's `getClientRects` layout read
became `shownInline`; the quest log and Equipment page only rebuild while showing; `ui/domWrites.ts` skips no-op
writes (154 → 16.5 per refresh); and the timed refresh does the menu pages one frame later (`refreshMenusNow`).
Probe: `tests/perf/hud-refresh.perf.ts`. 2,276 unit tests pass; `equipment.spec.ts:21` fails as it did before.
Remaining: the highland-plan spike and the Phase 0 phone graph. Details in `stutter-reduction-plan.md`.

## Stutter fix Phase 2: per-frame waste — December 19, 2026 (deployed, not committed)
Deployed to Firebase Hosting as `index-BM9l1bef.js` (SHA-256 `29C41223627FEEC0064256EC2030D7164BBE001A833A5F8250271D9A5F00C5A5`); the live entry matches the build. Waiting on the user's phone test.


Sprint walk at 4× CPU: frames over 25 ms fell from 313–515 to 43–60 per 30 s, and p95 from 33.4 to 16.8 ms. Relief
dressing now touches only newly attached objects (a safety net after each render catches the rest). Look-alike
scenery batches share materials (`src/three/sharedMaterials.ts`). Site layout is steppable
(`prepareAreaSitesSteps`, additive in `simulation/sites.ts`). Remaining: a one-off ~40 ms highland plan per new
highland area (`regionalHighlandPlan`), HUD refresh spikes (Phase 4), Phase 0 phone graph. All 2276 unit tests pass;
screenshots checked. Details in repo-root `stutter-reduction-plan.md`.

## Stutter fix: build-ahead steps split — December 19, 2026 (deployed, not committed)

Deployed to Hosting on 2026-12-19 as `index-GTx_j1x3.js` (SHA-256
`6292CA8C5F10223B966247EC97D1A2CA5BA67412C49A0FC12016BDA6C83F9A3F`). The live entry matches dist and sw.js
precaches it. Hosting only, whole working tree, which includes another session's ambience beds (brook, embers,
leaves). Build passed and all 2275 unit tests passed; e2e not run. Phone check pending; choose **Save & update**.

- Phase 3.1 of repo-root `stutter-reduction-plan.md`: the area built ahead of the player no longer stalls a frame.
  The worst build step at 4× CPU fell from 221 to 25 ms (toward Elaris) and from 71 to 14 ms (toward Sylvaren).
  Visuals are unchanged. Details and the probe (`tests/perf/build-ahead-steps.perf.ts`) are in the plan.
- The Phase 1 shadow cache was tried and dropped. Next: Phase 2 (main render fixed cost, per-frame relief dress),
  then Phase 4 (HUD refresh spikes).

## Commit and deploy of the whole tree, swing swishes — December 18, 2026

Committed as `3eb2b85` on `elemental-temples-earth` (not pushed). It includes everything in the tree: the Admin
menu Phases 1–3 session, the spell-level work, the Elaris graphics, the Hollow study scripts and the swing sounds.
Deployed to Hosting on 2026-12-18 as `index-B23Kjqhk.js` (SHA-256
`02C3A761D31BCFDA0DAF5FAAC5994731A4E0775C78AB3DBCB5E442A4BFF9C6FB`). The live entry matches dist and sw.js
precaches it. Build passed and all 2267 unit tests passed; e2e not run. Phone check pending; choose **Save & update**.

- Empty swings now play recorded swishes from artisticdude's CC0 Swishes Sound Pack (`public/audio/swishes/`)
  instead of the pitched Wind-015 whoosh. Bare fists play the light takes swish-10…13 (`swing-whiff`). With a tool
  held, a swing that hits nothing plays swish-1…9 (`swing-whiff-tool`). Both are at gain 0.16. The user approved
  them by ear; in-game loudness is not checked yet. The old `elemental-forces/swing-1/2.wav` are unused.

## December 18, 2026 — Elaris visuals complete locally, The Hollow next

**Resume here.** The regular [local game](http://localhost:5173/) defaults to all the visual passes below. Refresh an existing tab. The user is testing locally. Keep work on port 5173, Everything below is now committed and deployed (see the entry above). Remote Git is untouched: nothing has been pushed.

### First steps for The Hollow

1. Read the [rebuilding plan](../elaris-rebuilding-plan.md#the-hollow-and-elarium) and [Elaris study log](west-gate-study.md). The Hollow are an enemy family encountered across multiple areas. Start with [the four-enemy practice raid](http://localhost:5173/?hollowRaid=1), [its setup](../src/simulation/hollowRaidPlaytest.ts), [raider rigs](../src/three/raiderRigs.ts), `src/three/raidArrows.ts` and `Elaris3DRenderer.ts`. The practice world uses area 1,0, a fixed roster, cover and a 75-second raid. Ordinary raids need a separate check.
2. **Capture the existing visuals and timings before editing the renderer.** Adapt the harness below to save a separate Hollow baseline, screenshots and raw results. The current scripts only cover Elaris. Match camera, simulation tick, enemy count, attack phase, lighting and effects. Include each creature close up, emergence, movement, attacks, all four together and a traversal. Inspect the connected quest locations in Glowstone Cave, Southwatch Vault and Rimegate Bastion when choosing environment views.
3. Preserve the low digging Scavenger, long-limbed flanking Stalker, towering Breaker with a stone fist and Spitter's swelling throat before a wall-blockable Elarium shard. Check attack readability with nameplates hidden. Check the shared drifter rig for unintended changes. Improve anatomy, materials, motion and surroundings in measurable stages. Reuse shared finishes and geometry where appropriate. Keep combat timing, collision, AI, quests, saves and world generation intact.
4. Keep the gradual rebuilding of Elaris through resident questlines. Each returning resident restores their own building and service independently of level. Respect deaths, displacement, ruins, district projects and the Ward. Recheck Elaris after shared renderer changes, including before the fall, Nell at the ruins and Mara's restored forge.

### What changed in Elaris

Paths here are under `src/three/`. Each linked comparison is a local artifact in ignored `tmp/`. Keep these files in this workspace. The [study log](west-gate-study.md) records per-view measurements and limitations.

- **[West gate prototype](http://localhost:5173/tmp/gate/index.html) and [second pass](http://localhost:5173/tmp/gate-v2/index.html).** Approach from X 54, Y 85 facing east. The bridge, hinged gates, trim, forge and planting gained scanned wood and stone, shared textures, dressed arch, slate roof, crest, ivy, rushes and bridge hardware. See `gateStudy.ts`, `gateArchitecture.ts`, `gatePlanting.ts`, `gateSurfaces.ts` and [asset credits](../src/three/gateMaterials/README.md). The six maps are bundled for offline use.
- **[First-person hands](http://localhost:5173/tmp/hands/index.html).** `handAnatomy.ts`, `handSurfaces.ts`, `firstPersonModels.ts` and `firstPersonHands.ts` cover bare hands, Iron, Slagforged, Salvager, Cloth and Spellwoven gear. Open and gripping poses use sculpted fingers, nails, leather, cloth and articulated plate finishes batched by surface ID. Four draw calls in both versions. Combined open/grip triangles fell from 10,288 to 8,604 for Iron and 10,440 to 9,472 for bare hands. This comparison measures geometry and shows in-game poses.
- **[Water, terrain and daylight](http://localhost:5173/tmp/landscape/index.html).** `riverLandscape.ts` uses moving normals and depth masking to approximate sky and bank reflections. Ground uses [Poly Haven scans](../src/three/riverMaterials/README.md) with normal maps in Quality. Check shoreline transitions, outdoor light and poison fog together.
- **[Trees, grass, rocks and understory](http://localhost:5173/tmp/forest/index.html).** `forest.ts`, `groveTree.ts` and `woodlandUnderstory.ts` use original 512 px vegetation maps from `scripts/forest-maps.mjs` and gate scans for granite. Shared fern, tuft and stone models can affect other areas. Grove triangles fell from 467,288 to 366,352. Resource placements and harvested states remain intact.
- **[Town architecture](http://localhost:5173/tmp/town/index.html).** `townFinishes.ts`, `elarisTownArt.ts`, `elarisDistrictArt.ts`, `timberFrame.ts` and `settlementCraft.ts` add joinery, surface relief and district details. Joined meshes use a second UV set for gate scans. Performance mode skips extra normal and roughness work. Lamps, planters and the carved Ward follow existing project states.
- **[Residents and street crowds](http://localhost:5173/tmp/people/index.html).** `residentFaces.ts`, `playerModel.ts`, `characterRigs.ts`, `playerAnimation.ts` and `townRooms.ts` add sculpted faces, eyes, hair, skin, tailored coats, pleats, cuffs, glances and idle gestures. Nell also uses the resident treatment after the fall. `pedestrians.ts` and `townsfolk.ts` use a separate instanced crowd with distance-driven strides, joint motion and blinking. Faces retain some stylization. Verify both the crowd and indoor materials on the plain URL. A preview once worked while the default path missed the finishes.

### Repeatable desktop benchmark

Use [gate-study.mjs](../scripts/gate-study.mjs) for capture and [gate-report.mjs](../scripts/gate-report.mjs) for the interactive comparison. With Vite running on port 5173, this PowerShell example repeats the resident study. Archive prior outputs first if needed. A rerun overwrites the selected study and includes any later changes to shared systems.

```powershell
$env:GATE_URL = 'http://localhost:5173/'
$env:GATE_BASELINE = 'people'
Remove-Item Env:QUICK -ErrorAction SilentlyContinue
node scripts/gate-study.mjs
if ($LASTEXITCODE -eq 0) { node scripts/gate-report.mjs }
Remove-Item Env:GATE_BASELINE, Env:GATE_URL
```

Other selectors are `town`, `forest`, `landscape`, or `v1` (requires local `tmp/gate-v2/baseline.ts`). Unset selects the original gate against today's default. Set `GATE_URL` explicitly for the gate runs because they otherwise use port 5196. Development fallbacks are `?gateDemo=0`, `?landscape=0`, `?forest=0`, `?townArt=0` and `?people=0`. Each isolates one pass. Hands have a separate comparison. No Hollow selector exists yet.

- Use GPU-enabled Playwright Chromium with disposable browser storage per pass. Record actual GPU, render resolution, mode and seed. Reference machine was an RTX 5080 Laptop GPU at 1440 × 900, Quality, seed 924273. Elaris uses local balance and admin controls, waits for scene readiness and stages states in memory. Scripted routes move the camera and player directly. These checks do not exercise normal quest progression or navigation.
- Run **before → after → after → before**, 180 animation-frame intervals per view per pass. Six views give 2,160 intervals per version, seven give 2,520. QUICK is a 30-interval smoke check only. Avoid edits and competing workloads during capture. Verify the intended materials and geometry loaded, check shader errors and discard interrupted passes.
- Save matching PNGs, raw `results.json` and slider report `index.html`. Report FPS from mean frame interval, p95 frame interval, counts above 25 ms, longest stalls, draw calls, triangles and texture counts. Collect asynchronous WebGL 2 elapsed-time queries around rendering, discard disjoint queries and report GPU median, p95 and sample count. Inspect each pass and scene for outliers. Keep unavailable timings explicit.

| Historical comparison | FPS before → after | Key observation |
|---|---:|---|
| Original → gate prototype, crossing only | 59.95 → 59.95 | Textures 105 → 121 |
| Prototype → second gate | 59.95 → 59.59 | Textures 121 → 111, 13 slow intervals after |
| River, terrain and daylight | 59.95 → 59.95 | GPU median 3.11 → 3.10 ms |
| Grove | 59.95 → 59.95 | GPU median rose 0.25 ms |
| Town architecture | 59.81 → 59.67 | GPU median 1.37 → 3.00 ms varied widely by pass. One 100.1 ms stall at the magic shop |
| Residents | 59.78 → 59.81 | GPU median 0.81 → 0.93 ms, p95 4.12 → 4.15 ms. All five upgraded slow frames occurred at Bram in one pass |

These are separate comparisons with different views. The 60 Hz cap masks GPU cost. Physical phone performance and actual VRAM use remain unmeasured. The final resident build succeeded with a large bundle warning. All 91 targeted unit tests and three desktop browser tests passed, including a 390 px viewport check. Plain localhost loaded the resident shaders and moving heads in Quality and Performance without observed shader errors. Repeat both modes for The Hollow.

## Menu rework, Phase 3: search and filters on the player's menu pages — December 18, 2026 (deployed, not committed)

Deployed to Hosting on 2026-12-18 as `index-CYtq18_0.js` (SHA-256
`155D048E6FD93DAAD71595227259E727922A6D05C030D96C025A44A4805FF607`); the live entry matches dist and
sw.js precaches it. Hosting only, whole working tree. Save 152 / content 122, unchanged. Phone check
pending; choose **Save & update**.

Bag (Items), Craft, Build, Blueprints and Spells each have a search box and filter chips at the top of the page,
sticky while scrolling. Every word typed must match, in any order; Escape clears a typed search first, then closes
the menu; × clears it too. "Nothing here matches “…”" shows when nothing is left.

- Chips: Bag — Materials, Tools, Gear, Blueprints. Craft — Can make, Tools, Supplies, Your tools. Build — Can build
  plus each category. Blueprints — Known, Undiscovered, By hand, At a workbench, Structures, From the shop.
  Spells — Learned, On rune bar, Wands, Modifiers, Learned modifiers.
- Shared code: `src/ui/menuSearch.ts` (`MenuSearchBar`). A page marks entries `data-menu-search` (extra keywords),
  headings `data-menu-search-heading` (hide when nothing under them shows) and help text
  `data-menu-search-help` (hidden while narrowing), then calls `apply()` after each redraw. The bar only adds the
  `elaris-menu-filtered` class, never shows anything the page hid. Styles at the end of `src/ui/hudLayout.css`.
- **Never reveals the undiscovered:** an entry matches only its visible text, accessible name and the page's
  keywords. Undiscovered blueprint tiles get no keywords and no station, so "storage box", "iron", "workbench"
  or a station chip never find them; only "????", "undiscovered" or the Undiscovered chip do. Locked spells and
  unlearned modifiers were already listed by name, so searching them reveals nothing new.
- Tests: `tests/unit/menuSearch.test.ts` (matching, chips, empty note, Escape, Blueprints masking, Bag chips) and
  `tests/e2e/menuSearch.spec.ts` (all five pages; phone 390×844 and sideways 844×390 fit).
- Known e2e failures unchanged and unrelated: craftCosts, facilityInteract, building "placing hides the thumb
  controls…" (all listed as pre-existing below).

Next: Phase 4, linked item pages (where found, what it makes, who buys it).

## Admin menu, Phase 2: Character and Balance tabs — December 18, 2026 (deployed, not committed)

Deployed with Phase 1 to Hosting on 2026-12-18 as `index-ozfwzyML.js` (SHA-256
`7A7060138CA5FDA7187179C17DBE48200327442850A57CAAF80B221F8741594F`); the live entry matches
dist and sw.js precaches it. Hosting only, whole working tree. Save 152 / content 122, unchanged.
Phone check pending; choose **Save & update**.

Admin tabs are now **Give**, **Character** and **Balance** (were Local Values / Global Values).
- **Balance**: a category sidebar (Stats & levels, Spells & magic, Tools & combat, Gear, Creatures,
  Danger & raids, World, Blueprint finds, Camera) beside one category at a time. Spells & magic holds
  Bolt, Spells, Modifiers, Masterworks, Spell levels, Wands and Glyphs. On a phone held upright the
  sidebar becomes a chip row.
- **Changed only** toggle; each changed value shows `old → new` with its own Reset, and the sidebar
  counts changes per category. Search and changed-only look across every category at once.
- **Review & Publish (N)** opens a review list of every change (category, card, old → new, Reset).
  Its **Publish N changes** keeps the old validation, Firebase sign-in and revision check. The sign-in
  form now lives on the review page; Balance itself shows a one-line Firebase status.
- **Character**: Quick presets (Max everything, Refill, Learn all spells, Spells to level 10, Learn all
  modifiers, Learn all blueprints, 999 of every item, Empty the bag), Travel & world (Start Raid Now,
  teleport to Elaris or any authored area), then the old fields. Presets and teleport act at once and
  are carried into the staged draft like Give (`carryIntoDraft` in `simulation/adminGive.ts`).
  Footer button: **Push Character**.
- Code: `ui/adminPanel.ts` (render through a read-tracking proxy so each field knows its draft path;
  `refreshChanges`, `renderBalance`, `renderReview`), `simulation/adminPresets.ts`, CSS at the end of
  `ui/hudLayout.css`. WorldScene's admin callback now takes the previous area key and runs the normal
  area transition after a teleport.
- A new number/select field is tracked automatically if its value argument reads the draft directly.
  A custom row still needs `data-admin-field`; a custom tracked value calls `track(...)`.
- e2e helper: `openAdmin(page, 'Balance', 'Danger & raids')`; `adminCategory(page, name)` switches category.
- Tests: `tests/unit/adminBalance.test.ts`, `tests/unit/adminPresets.test.ts`, `tests/e2e/adminBalance.spec.ts`
  (desktop, phone and sideways screenshots). Balance renders in about 40 ms in Chrome.
- Not covered: `three-mode.spec.ts` (camera sliders) still cannot load; it was updated for the new tabs
  but not run. `equipment.spec.ts` "searches a strongbox…" fails at a reload (`__game` undefined), unrelated to Admin.

Next phases: 3) search and filters on the player's pages (built, above); 4) linked item pages.

## Admin menu, Phase 1: Give tab and search — December 18, 2026 (deployed with Phase 2, not committed)

Admin opens on **Give**: a searchable icon grid of items, coins, tools, gear, recipes, spells, spell levels,
modifiers and wands. One tap changes the running character, with no Push. It has ×1 to ×1,000, Take away,
categories, favourites and recents. The same search box filters Local and Global Values.
- `simulation/adminGive.ts` grants; `ui/adminGivePanel.ts` is the grid; `ui/adminSearch.ts` filters the value editors.
- A grant is also carried into the staged Local Values draft, so a later Push cannot undo it.
- New number, select and checkbox fields are searchable automatically; a custom row needs `data-admin-field`.
- Balance data, publishing and the save schema are unchanged.

Phases 2 and 3 are built (above). Remaining: 4) linked item pages (where found, what it makes, who buys it).

`three-mode.spec.ts` cannot load in Playwright: it imports the untracked `gateSurfaces.ts`, which uses `import.meta.glob`.

## Graphics pass deploy; resident faces switched off — December 18, 2026 (deployed, not committed)

Deployed to Hosting on 2026-12-18 as `index-DQ3IjHk7.js` (SHA-256
`E62A4726F4C458B46E6E42B069248566C05838218DD15195CFD632BDF107FB2E`). Hosting only,
whole working tree. It replaced `index-Cxw9CCf2.js` (same day, 15:38, not noted at the time).
Save 152 / content 122, unchanged. Includes the west entrance, hands, river, forest and
town finishes ([west-gate-study.md](west-gate-study.md)). Phone check pending; choose **Save & update**.

- **Unfinished: new resident faces.** `src/three/residentFaces.ts` has the portrait heads, but
  `finishResident(root)` was never written, which broke the build and the town rooms.
  `peopleLook` is now off in the game; `?people=1` turns the heads on in the dev server only.
  To finish: write it or drop it (see the TODO in `characterRigs.ts`), check the faces, then turn `peopleLook` on.
- 2,236 unit tests and the build pass; 20 of 23 targeted browser tests pass. The three failures are stale
  tests in `first-person-polish.spec.ts`: two click the removed "First person" button, and one expects the
  west gate to use the old fence model. A separate check opened and closed all three town gates.

## Spell levels — December 15, 2026 (deployed, not committed)

Deployed to Hosting on 2026-12-15 as `index-BnNxkcv7.js` (SHA-256
`7EBE6EDE8A6B937D29629404E598A7327192B9ECCCC3EAD7CA1D07A4D0500C63`); the live
entry matches dist and sw.js precaches it. Hosting only, whole working tree.
Save 152 is now live, so later save fields need a new schema version. Phone
check pending; choose **Save & update**.

[spell-modifiers-plan.md](../spell-modifiers-plan.md) "Spell levels".
- Every spell except Gale earns its own XP and climbs from level 1 to 10. Levels replace ranks.
- +10% base damage a level; Shield lasts 5% longer, Levitation floats 3% higher. MP never changes.
- Modifier slots 2 and 3 open at levels 3 and 6.
- The cast button and spellbook show XP bars. A level-up has its own banner, a jingle and a ring.
- Tunable in Admin → Global Values → Spell levels.
- **Save 152 / content 122.** Old ranks become levels with no slot lost.

## Magic damage pass and flat MP — December 15, 2026 (deployed, not committed)

Deployed to Hosting on 2026-12-15 as `index-CjEgGVDL.js` (SHA-256
`7B61709F0A75DB70F53D7F99FF50B8A47F0453D79D07E4C99B19D2AF6D406720`); the live
entry matches dist and sw.js precaches it. Hosting only, whole working tree.
Save 151 went live with it. Phone
check pending; choose **Save & update**.

[spell-modifiers-plan.md](../spell-modifiers-plan.md) "Magic damage pass".
- Bolt 8, Flame Nova 14, Meteor 35. Fireball deals 2 per MP plus gear and staff to enemies; temples unchanged.
- Modifiers never change MP. Echo, Linger and Cluster recover slower; Carry's spell lands at 40% and is never Fireball.
- **Save 151 / content 121.** The migration also repairs worlds stamped 150 before that version was finished.
- Unit tests and the build pass; the magic e2e set passes (`tmp/modifier-shot/damage.config.ts`).
  `lightning.spec.ts` had a stale expectation from the retired Magic stat, now corrected.

Next: path choices (step 3), after the user's play test.

## Deploy: spell modifiers Phases 1–6 + all pending work — December 15, 2026 (deployed)

Deployed to Hosting on 2026-12-15 as `index-B_l4z50Q.js` (SHA-256
`DC78AE5EF3F44D47C3A729A17E2DB28E02D2F45F7A22423DFACCC9CDF0B584FD`); the
live entry matches dist and sw.js precaches it. Hosting only, whole working
tree, committed as `6165dd0` (not pushed). **Save schema 150 / content 120**,
up from the live 145: the first deploy with the 146–150 migrations, so saves
opened in it cannot go back to an older build. Every section below marked
deployed December 14–15 shipped with it or before it. 2,200 unit tests, the
build and the magic e2e set passed first. Phone check pending; choose
**Save & update**.

## Spell cores + modifiers, Phase 6: finding combos — December 15, 2026 (deployed)

[spell-modifiers-plan.md](../spell-modifiers-plan.md) "Phase 6 as built".
- **Grimoire**: a Magic sub-tab with every combo cast, its count and best hit, and Use.
  The old Magic page is its "Spells" sub-tab.
- **12 Masterworks**: hidden recipes with a small bonus and a colour, found by casting them.
- **Wands**: loot that casts a spell with two modifiers for a few charges. Fifth rune or X.
- **Fix**: Mine, Echo and Carry keep the modifiers they were cast with.
- `wands.ts` must not import the casting code (`spellTriggers.ts`): that import cycle made a
  War Table range constant NaN. Casting a wand lives in `magicAbilities.ts`.

2,200 unit tests and the build pass; the magic e2e set passes 13/13
(`tmp/modifier-shot/config.ts`). Still save 150 / content 120 (unreleased).
All six phases are built and deployed. Next: the user's phone play test.

## Spell cores + modifiers, Phase 5: triggers — December 15, 2026 (deployed)

[spell-modifiers-plan.md](../spell-modifiers-plan.md) "Phase 5 as built". Four new modifiers:
- **Cluster**: bomblets where the spell ends.
- **Echo**: the same cast again, 0.5 s later.
- **Mine**: the spell laid as a trap.
- **Carry**: the next rune-bar damage spell is cast where this one ends.

`src/simulation/spellTriggers.ts` is the single cast entry for the damage spells.
It is advanced after `advanceSpellField` in commands.ts.
2,177 unit tests and the build pass; the magic e2e set passes 9/9. Still save 150 (unreleased).
Next: Phase 6 (Grimoire, Masterworks, wands).

## Spell cores + modifiers, Phase 4: reactions — December 15, 2026 (deployed)

[spell-modifiers-plan.md](../spell-modifiers-plan.md) "Phase 4 as built".
- Earth (stagger), Water (soak) and Air (gust) are element modifiers.
- Seven reactions fire when a status already on a body meets the right element,
  whoever applied it: Electrocute, Freeze, Shatter, Steam, Firestorm, Drench and Overload.
- New statuses: stagger and blind.
- Still save 150 / content 120, unreleased.
- 2,168 unit tests and the build pass. The magic e2e set (8 tests) passes on dev-chrome
  with GPU flags (`tmp/modifier-shot/config.ts`).

Next: Phase 5 (Carry, Echo, Mine, Cluster).

## Spell cores + modifiers, Phase 3: modifiers + editor — December 15, 2026 (deployed)

[spell-modifiers-plan.md](../spell-modifiers-plan.md) "Phase 3 as built". Save schema 150 /
content 120. The modifiers and the editor are in play:
- 12 modifiers can be learned from found rune pages; the 5 glyphs are modifiers too.
- They slot into spells by rank, anywhere, even mid-fight, from the Magic tab editor (Edit).
- Paths are retired: a matching path becomes a modifier, every other pick refunds 30 coins.
- Chain Lightning is now Bolt + Chain + Storm.
- 2,152 unit tests, the typecheck and the build pass. e2e `spell-mastery.spec.ts` and
  `area-spells.spec.ts` pass on dev-chrome with GPU (`tmp/modifier-shot/config.ts`).

Follow-up built the same day: practice dummies, which are the arena training posts
plus a buildable Practice Dummy (level 4 blueprint). They take every spell and status, show
a running readout, never fall and never count toward ranks. Admin → Global Values →
Spell Modifiers tunes every modifier number and its extra MP (`gameBalance.modifiers`,
added to the same unreleased save 150). 2,158 unit tests and the build pass, and
e2e `practice-dummy.spec.ts` passes. Next: Phase 4 (reactions + the other infusions).

## Spell cores + modifiers, Phase 2: statuses — December 15, 2026 (deployed)

[spell-modifiers-plan.md](../spell-modifiers-plan.md) "Phase 2 as built". Enemies can now
carry root, chill, knockback/pull, soak, shock, mark and weaken alongside burn and stun:
raiders and creatures obey them (movement, damage dealt, damage taken), and a tinted ring
plus overhead icons show them in first person (`src/three/spellStatusMarkers.ts`). Nothing
in play applies the new statuses until Phase 3's modifiers. 2,145 unit tests + typecheck
pass; screenshots `tmp/status-shot/dev-chrome.png` / `dev-mobile-chrome.png`. Next:
Phase 3 (Chain, Fork, Pierce, Ricochet, Stun, Knockback, Burst, Linger, Fire, Frost,
Storm, Rapid + the spell editor + migration of paths and glyphs).

## Spell cores + modifiers, Phase 1: cast packet engine — December 15, 2026 (deployed)

Plan: [spell-modifiers-plan.md](../spell-modifiers-plan.md) (user decisions: modifiers
swap anywhere, even in combat; learned once; slots by rank 1/2/3; paths retired). Phase 1
moves Bolt, Fireball, Chain Lightning, Flame Nova and Meteor onto one cast packet
(`src/simulation/spellPacket.ts`) with no change in play and no save change. Modifier
pipeline and the 12-hit / 8-emission budget exist and are tested, but no modifiers are
learnable yet. 2,135 unit tests + typecheck pass. Next: Phase 2 (chill, root, knockback,
pull, soak, shock, mark, weaken).

## Tunable equipment + glyphs in Admin → Global Values — December 14, 2026 (deployed)

Save schema 149 / content 119 (v148→v149 adds the tables; it follows codex's v147→v148
Ruins step). 2,124 unit tests + typecheck pass; e2e equipment.spec "Admin Global Values…"
and "crafts a cloth piece…" pass on dev-chrome + dev-mobile-chrome. Not published to Firebase.

- `gameBalance.equipment[id]` = all 15 bonuses (0 = none, negatives allowed, ±1,000,000)
  + `craftCost` for crafted pieces. Read through `equipmentStats` / `equipmentCraftCost`
  (`simulation/equipment.ts`); the content table is now only the shipped default.
- `gameBalance.glyphs` = every full and echo number (Siphon MP, Ward shield/rearm ticks,
  Blood HP per MP + echo cap, Quiet echo tiles, Reach range bps) + each glyph's cost
  (the default recipe's materials only). Read through `glyphBalance(state)` /
  `glyphCost`. Glyph and echo text is generated (`glyphSummary` / `echoSummary`), so
  the static `summary` / `echoSummary` fields are gone. What a glyph does, and which
  spells it fits, stays in code.
- Admin sections: Glyphs (after Spells) and Equipment (grouped by slot, labelled crafted /
  temple relic / quality). Old published documents fill from defaults
  (`fillMissingBalanceFields`); validation is in `admin.ts` and the save validator.

## First return to the Ruins of Elaris — December 14, 2026 (deployed)

Save schema 148 / content 118. 2,115 unit tests + typecheck pass; new e2e
`tests/e2e/ruinsArrival.spec.ts` passes on the GPU config. Not phone-tested.

- The user chose **board plus survivor**. Past level 7, the fall toast now pulls the
  player home; entering Elaris adds "A survivor is waiting inside the west gate".
- **Nell**, Relief Wagon Driver (the driver on Tavi's receipt who "went back for
  more people"), stands inside the west gate, X 64, Y 84. She is not an NpcId: a
  compact rig in `Elaris3DRenderer.buildRuinsArrival`, hidden once the walk is done
  (a per-frame visibility flip, no rebuild). Her three pages use a second
  `NpcDialogue` (`WorldScene.ruinsDialogue`); a missing portrait falls back to initials.
- Walk: Nell → north gate breach 104,66 → cold purifier 79,78 → empty Ward socket
  85,90 → survivor board 77,86. Steps run through the restoration walk-up
  (`{ ruins: step }` action). Clue text stays 7 s. The board lists Mara + the five
  residents at their current step's spot (ghosts say Elaris); the choice pins that
  quest and finishes the walk. Five `ruins-arrival-*` quests lead `activeQuest`
  ahead of Mara; 15 coins at the board.
- `state.ruinsArrival.step` (0–5). The v147 migration marks it done for saves that
  already began rebuilding. The walk also counts as done once the reunion quests open
  (they reuse the gate/purifier/Ward spots).
- Not built from the proposal: two Scavengers in the rubble and a no-raid grace on the
  first visit; no new ambience.
- e2e: 7 tests in `restoration.spec.ts` fail before this change: they still expect a
  "Rebuild Elaris" button where the one-tap walk-up now names the action.

## Bag: Equipment tab + crafted cloth gear — December 14, 2026 (deployed)

Save schema 147 / content 117 (v146→v147 is a meta-only step). 2,102 unit tests + typecheck pass.

- Bag group sub-tabs are now **Items · Equipment · Stats**. Equipment (`MenuTabId 'equipment'`)
  is the old slot/compare panel (`EquipmentPanel`), moved out of Character; Character is
  renamed **Stats** (id stays `'character'`, aria-label stays "Character stats"). Bag cells
  for gear open Equipment.
- Equipment ends with **Craft equipment**: six cloth pieces (hood, tunic, gloves, trousers,
  shoes, cape), 5–10 fiber each, small bonuses, made by hand anywhere (`craftEquipment` in
  `supplyCrafting.ts`, recipes `EQUIPMENT_RECIPES` in `content/equipment.ts`). Not
  blueprint-gated. `crafted: true` keeps them out of cache loot and Garrick/Brannoc stock.
- They render as `style: 'scout'` in undyed-linen colours (no new 3D art yet).
- E2E: equipment.spec "crafts a cloth piece…" passes on dev-chrome + dev-mobile-chrome. The
  strongbox test there fails at the full-bag pick-up step: the fixture Bag is already over
  20 slots before its fillers run (same item set as HEAD; not from this change).

## Ark-style character stats — December 14, 2026 (deployed)

Save schema 146 / content 116. 2,097 unit tests + typecheck pass. Not played in the game yet.

- Six stats, one flat list (no section headings): Health, Stamina, Mana, Weight (was
  Carry Weight), Melee Damage (was Strength), Movement Speed (was Speed). Ark's names;
  Mana under Stamina at the user's request. Internal ids unchanged.
- Retired: Health/Stamina/Mana Regeneration, Dexterity, Magic, Luck
  (`RETIRED_ATTRIBUTE_IDS`). Saves keep their counts (no refund, per the user) but
  nothing reads them; level-ups, trainers and Admin skip them. Ranged/magic damage
  and taming come from gear only; hit, dodge and double-drop bonuses are 0.
- Stamina: 3x the base rate standing still, base while walking, none while sprinting
  or for 1 s after any stamina spend. Health: 0.5 HP/s, only out of combat and 10 s
  after the last hit. Runtime bookkeeping lives in `GridMovementState.recovery`
  (`commands.ts`); rules in `applyPlayerRegen`. v146 migration and the published
  balance (`fillMissingBalanceFields`) lift a zero HP base to 50 hundredths.
- Trainers: Hesta = Melee Damage only, Vaela = Mana only, Selene sells no Magic.
- Ondine (Stillwater Cloister) sells a **Rest**: 150 coins, full HP/SP/MP; refused in
  combat or when already full (`restAtCloister`).
- Isolde (Hollowmarch Fencing Hall) tunes bows: **Draw** ranks 1–3 at 150/400/900,
  +3 arrow damage each, stored as optional `ToolInstance.drawRank` (absent = 0, no
  migration) and read by `rangedDamageBonus` for the bow in hand.

## Recorded footsteps (Fantozzi, CC0) — December 14, 2026 (deployed)

- Grass and stone footsteps now play Fantozzi's 12 recorded single steps
  (`public/audio/fantozzi/`, credited in `public/audio/CREDITS.md`); sand
  plays as grass/earth. Wood (indoors) keeps the Kenney clips.
- Gains matched by measured per-step energy: grass 0.037, stone 0.03;
  low-pass grass 1,400 / stone 2,000 Hz; base pitch 0.9. Pace, cooldown and
  variation unchanged from the Ark-style pass below.

## Deploy: Ark-style footsteps + calmer hands — December 14, 2026 (deployed)

Deployed to Hosting on 2026-12-14 as `index-BNAb03ft.js` (SHA-256
`8D0EB86C2345F6E42819935776F6EA01935F6E94FED0097BE43B80C0E778025E`); the
live entry matches dist and sw.js precaches it. Hosting only, whole working
tree, no commit. Save schema 145 / content 115 (unchanged). 2,081 unit tests
and the build's typecheck passed first. The three "not deployed" sections
below shipped with it. Phone check pending.

- Footsteps (user found them annoying; asked for Ark Survival Evolved's
  style): one step per 48 px (~2/s walking, was 5.3/s), 250 ms cooldown,
  pitched down (`pitch: 0.84`), dark low-pass (grass 1,000 / wood 1,500 /
  stone 1,800 Hz), quiet (grass 0.045, wood/stone 0.06), no first-step
  accent or fade, ±8% pitch / ±25% volume. New `pace` field in
  `SfxCueDefinition`: steps ≤340 ms apart (sprint) play 1.7× louder.
  Next if still disliked: replace the Kenney clips with a CC0 dirt/grass pack.
- First-person hands: no roll from the walk sway, sway and bob ~60% smaller,
  and the hand gait runs at half the body's rhythm (`firstPersonHands.ts`).
  Fallback if still bothersome: freeze the hands while walking.

## Desktop Tab swaps the hotbar page — December 14, 2026 (not deployed)

- **Tab** flips the hotbar between Tools and Magic (`Hotbar.togglePage`, bound in `WorldScene.onHotbarPageShortcut`). Bound without capture: it does nothing, and Tab keeps moving focus normally, while focus is in a text field or an open dialog (`aria-modal`/`<dialog>`), during respawn or an overlay.
- The Tools 1/2 / Magic 2/2 toggle wears a "Tab" key badge for mouse-and-keyboard players; Settings' key list gained Tab.
- Test: hotbar.test.ts "flips between tools and magic from the desktop Tab key…". 2,082 unit tests + typecheck pass. Not played in the game yet.

## Desktop quest claims without a cursor — December 14, 2026 (not deployed)

- **G** collects the reward on the quest banner (`QuestCelebration.claimShown`, via `GameplayHud.claimShownQuestReward`). On mouse and keyboard the banner's pill reads "[G] Collect"; touch still reads "Collect" (`[data-kbm-only]` / `[data-touch-only]` swap on `.elaris-kbm`).
- A mouse-and-keyboard player who leaves the banner for 6 s (`QUEST_BANNER_FOLD_MS`) gets a slim chip (title + key; `.elaris-quest-folded`). Touch never folds. The Journal's Ready-to-collect rows and the menu badge already existed.
- **Hold Alt** frees the cursor to click the HUD; letting go re-locks with no click (a page may re-lock after its own `exitPointerLock`). Lives in `src/three/mouseLook.ts`; `mouseCursorFreed()` keeps build mode from reading that capture loss as Esc. Alt+Tab (window blur) never re-locks.
- Settings key list gained G and Hold Alt. `hud-rewards.spec.ts` moved to the dev-chrome project (it always imported `/src`).
- Tests: questCelebration + mouseLook unit tests, hud-rewards e2e "collects with G…" (GPU config). 2,063 unit tests passed before the final pill-text tweak.

## Desktop build mode keeps the mouse; key badges — December 14, 2026 (not deployed)

- Picking a blueprint (or Delete / Upgrade Mode) re-captures the mouse inside that click, so the ghost follows the crosshair with no extra click.
- Captured left click places (the user chose this for desktop; touch still aims, then Place). R rotates, Z undoes, Q or right click leaves build mode like Cancel. Esc is swallowed by the browser when it frees the mouse, so a capture loss while building is treated as that Esc (`WorldScene.handleMouseCaptureChange`).
- Key badges (`setKeyHint` in `src/ui/inputModality.ts`) on Place/Rotate/Undo/Cancel/Exit, Gather (E), Bolt (RMB), Craft (C), Menu (I), Build (B). They show only when the last input was mouse or keyboard; the CSS alt text keeps accessible names unchanged.
- Test: building.spec.ts "Q leaves build mode, and mouse users see the shortcut badges".
- Fixed double-encoded UTF-8 (middle dots, dashes, ellipses, an arrow, one emoji) in WorldScene.ts, inventoryPanel.ts, gameplayHud.ts and a migrations.ts comment; some were player-visible. A tool writing UTF-8 as cp1252 caused it: write files as UTF-8 bytes.

## Broken tools repair on use — December 14, 2026 (not deployed)

Not committed or deployed. No save-schema change.

- `repairBrokenToolOnUse` (`src/simulation/gameplayCommands.ts`): using a
  broken tool spends the normal repair price (half its recipe) from the bag
  and restores it to full; that tap is the repair, the next one uses it.
  Short of materials, the toast reads "Wooden Pick is broken. Repair needs
  1/3 wood. Collect 2 wood more." (carried/required, then what's missing).
- Hooked into: Equip (hotbar, tool list, Bag), gathering, wall hits,
  creature and raider strikes, and casting a broken rod. The tool list's
  button reads "Repair & Equip" and is no longer disabled for broken tools.
  Repairs save immediately (`CommandResult.critical` now honoured by
  `WorldScene.performToolCommand`).
- Note: this repairs iron tools in the field too, which Mara's counter
  refuses. Resident-attack (`npcCombat`) still just says to equip a weapon.
- Test in `tests/unit/gameplay.test.ts`; 2,059 unit tests + typecheck pass.
  Not played in the game yet.

## Deploy: quest compass + timed challenges + other sessions' work — December 14, 2026 (deployed)

Deployed to Hosting on 2026-12-14 as `index-DAUtd6gv.js` (SHA-256
`88B00DB140FE291CD509F33D10391B9B0F06AFA774810D8F4777FBC4579F6A87`); the
live entry matches dist and sw.js precaches it. Hosting only, whole working
tree, no commit. **Save schema 145 / content 115** (first deploy with the
`questChallenges` migration). Shipped together: quest-clarity Phase 1
(tracked compass pip) and Phase 5 (timed challenges, ground ring,
weapon/spell rule), plus the other sessions' uncommitted work in the tree
(mouse look, desktop controls, first-person hands/models, townsfolk,
district art, coins/NPC stock changes). 2,058 unit tests and the build's
typecheck passed first. Phone check pending; choose **Save & update**.

## Timed quest challenges — December 14, 2026 (deployed)

Plan: `quest-clarity-plan.md` Phase 5. Not committed or deployed. Save schema
145 / content 115 (migration 144 adds empty `questChallenges`).

- A resident step with `trial` replaces its tap with Start challenge → intro
  card → Begin → timer under the compass. Win finishes the step and its
  quest pays through the normal banner (`ResidentStep.reward`). Fail keeps
  everything; the card's Retry puts you back at the board.
- Kinds: defeat (raiders spawned as roamers already chasing), gather, endure
  (miasma ring; collapses at 1 HP, never kills). Four authored: Tavi
  shipment, Elowen shelter, Garrick approach, Bram caravan.
- Tests: `tests/unit/questChallenges.test.ts`; resident/ghost chapter tests
  mark the trial won before tapping. 2,040 unit tests + typecheck pass.
- Played in the game with `tmp/quest-compass/challenge.mjs` (Garrick's
  miasma: intro, timer, burn, fail on leaving the ring, retry). The defeat
  and gather kinds are covered by unit tests only so far, not played.
- Added the same day: a ground ring for endure (`src/three/challengeRing.ts`,
  three lines in Elaris3DRenderer) and the weapon/spell rule (`using` on a
  defeat goal; `damageRaider(..., source)` records kills; `wrong-means`
  failure). New: Kael trainees = sword drill, Elowen farm = Bolt vs Drifters.
  Played with `tmp/quest-compass/challenge2.mjs` (ring visible; sword drill
  at Kestrel: turret kill fails it, all-sword retry wins). 2,058 unit tests
  + typecheck pass.
- Next: marker over challenge raiders, phone check of the card and ring.

## Quest clarity Phase 1: the compass follows your quest — December 14, 2026 (deployed)

Plan: repo-root `quest-clarity-plan.md` (Phases 1–5: compass, Go buttons and
gather targets, world marker, rewards, livelier steps). Phase 1 built, not
committed or deployed.

- The tracked quest is the pinned one (`src/ui/questPin.ts`), or the Up next
  quest when nothing is pinned. `src/presentation/questCompass.ts` turns it
  into a compass target **across regions** (region x,y at x·WORLD_PX, y·WORLD_PX,
  +y south); region-only quests aim at the region middle until you arrive;
  temples/dungeons show none. WorldScene re-resolves it every 500 ms.
- `QuestView.mapTile` / `QuestDefinition.mapTile`: resident, protection and
  Mara steps carry their authored tile; a live `destination` tile wins.
- Compass strip: `tracked` pip is a gold wedge that never drops off (behind
  you it holds the nearer edge); its caption ("title · N tiles ▶") is a
  separate row under the strip. The strip's ahead tick must stay its last
  child — `field.css` styles it with `:last-child`.
- Verified with `tmp/quest-compass/shot.mjs` (vite dev + GPU Chrome): from
  Elaris, pinned `mara-find` reads "A Smith Far from Home · 481 tiles".
  2,029 unit tests and the typecheck pass. Phone viewport not yet looked at.
- Next: Phase 2 (Go buttons, gather targets, a test that every open quest
  has a target or a Go action).

## Menu simplified: six groups, quest log cleanup, badges — December 14, 2026 (deployed)

Deployed to Hosting on 2026-12-14 as `index-D5-MlNWA.js` (SHA-256
`672FDDA4EF869B3E5F299E85CC641D3AFFBDBF3A08DF5D176BEE3B630A39200B`); the
live entry matches dist and sw.js precaches it. Hosting only, whole working
tree. The quest log and badges are committed (`463656b`); the six-group menu
and Codex's in-progress townsfolk/district art went out uncommitted.

- Quest log (`src/ui/progressionGuide.ts`): rewards waiting first, the
  current quest as one large card, then only the next step of each
  questline. Later steps, paused, failed and completed quests fold into
  closed sections. A fresh game had listed 241 open quests.
- Gold attention badges on Quests (rewards), Character (attribute points)
  and Blueprints (claims); groups and the Menu button show the sum.
- Menu: 15 tabs became six sidebar groups (`MENU_GROUPS` in
  `src/ui/inventoryPanel.ts`): Bag (Items, Character), Make (Craft, Build,
  Blueprints), Magic, Journal (Quests, Rebuild Elaris, Codex, Shelter,
  Supply Run, Garden), Companions (Creatures, Paddock), Settings. Pages are
  pill sub-tabs; `openTab(id)` is unchanged. E2E opens pages through
  `openMenuTab` in `tests/e2e/menu.ts`.
- 2,022 unit tests and the typecheck pass. 13 e2e specs (building,
  craftCosts, facilityInteract) fail identically on the pre-change commit.
- Next ideas shown to the user, not yet approved: hide tabs until relevant,
  open Menu where attention is, Collect all, resident story progress,
  Codex completion. Phone check of the new menu pending.

## Dialogue and quest text rewrite — December 13, 2026 (deployed)

Live on Firebase Hosting. Hosting only, whole working tree, no commit. Save
schema and content versions unchanged. Live entry `index-DvLpnIdr.js` matches
`dist` (SHA-256
`EAA89F48292E1A9C77BA0FE9DEBDA81342E7B8B48BC98FDAE827CE8FC2888EC6`) and the
live service worker precaches it. Physical phone read-through pending; choose
**Save & update**.

Every NPC greeting, resident questline, reunion quest, Lyra temple line,
main-story objective and dungeon clue was rewritten to be direct: what to do,
where (place, region, X, Y) and why, plus one plainly stated lore beat. Rules
and a lore reference are in `docs/dialogue-style.md`; follow it for new text.
Dialogue now shows the step's objective after a `→`. Text only: no IDs,
actions, costs or save data changed. Unit tests (2,006) and the typecheck
pass; pinned strings in unit and e2e specs were updated. Ghost lines in
`npcConsequences.ts` were left eerie on purpose.

## Desktop 50 ms frame traced; shadow programs precompiled — December 14, 2026 (deployed)

Deployed to Hosting on 2026-12-14 as `index-Dkg-Mk2E.js` (SHA `AB21F8BC…10F0`);
the live entry matches dist and sw.js precaches it. The deploy shipped the
whole working tree.

The 50 ms desktop frame at 18 s did not reproduce in 7 more walks (2 of them
traced); nothing in the game lined up with it. Every run's only slow frames
are the first 0.1 s, as the CPU slowdown switches on. A frame ~0.5 s after a
traced walk is `stopTracing` itself.

What did repeat every run: one shader compiled mid-walk (~11.8 s), the
**shadow** program of a stag's soft-joint tail (MeshDepthMaterial,
`elaris-soft-joints-v1:z:terrain-relief-v3`). `compile()` never builds
shadow-pass programs, so every custom depth material (relief, soft joints,
wind) compiled the first time its kind of thing cast a shadow.
`prepare()` now also runs `compileShadowPrograms()`: one stand-in per distinct
depth program, set up as `WebGLShadowMap.getDepthMaterial` does (flipped
side), drawn into the sun's shadow map, **with scene fog cleared** (the shadow
pass draws without a scene, so its key has fog and fogExp2 off). Probe:
mid-walk programs 1 → 0 on desktop and phone viewports.

The probe now marks rAF gaps over 40 ms for traces and reports each new
program's full key (`full`), and its users include shadow materials.
Note: on 2026-12-14 desktop walks showed ~30–55 frames at 33 ms with or
without this change (A/B'd). The machine or other in-progress work in the
tree was slower than the day before, so it is not from this change.
Typecheck and all 2,006 unit tests pass.

## Tree and bush streaming step fixed — December 13, 2026 (deployed)

Live on Firebase Hosting. Hosting only, whole working tree (including the
dialogue rewrite above), no commit. Live entry `index-BPv37k7Z.js` matches
`dist` (SHA-256
`4531CB6F0C827611B6FC3F9AF2FC0702E3DC01070DA6D0B2A01579656EEA6108`) and the
live service worker precaches it. Physical phone check pending; choose
**Save & update**.

The last slow stream step (13–15 ms at 3× CPU) was `buildResourceNode`:
the first tree of each theme/size bucket sculpting its `RegionalTrees`
template mid-walk, plus berries (and ore veins) sculpted fresh for every
node (~1.6 ms each).

- `prepare()`'s warm-up is now `warmStreamedArt()`: every creature species
  once per session, plus one regional tree per size bucket for each area
  theme met, compiled behind the cover with wind and relief.
- Berries and ore veins go through `sculptedCopy()`: sculpted once, then each
  node gets a copy sharing the geometry (`sharedModelGeometry`) with its own
  material.

Measured (walking-saves probe, `THROTTLE=3`, `STREAM_DEBUG=1` now also
breaks each step into named parts): slowest stream step 15 ms → 2.3 ms, none
over 4 ms. Phone viewport: one 50 ms frame, in the first 0.15 s as the CPU
slowdown switches on. Desktop: that plus one 50 ms frame at 18 s, not yet
traced. Typecheck and all 2,006 unit tests pass.

## Creature streaming hitches fixed — December 13, 2026 (deployed)

Live on Firebase Hosting. Hosting only, whole working tree, no commit. Save
schema 144 / content 114, unchanged. Live entry `index-llYXWW_S.js` matches
`dist` (SHA-256
`355B6050D5BC9A9E66B7DFB46EE428EADE7D262805ECE9603CF188326F28CCA4`) and the
live service worker precaches it. Physical phone check pending; choose
**Save & update**.

Each wild creature that streamed in was sculpted from scratch: 10–17 ms per
rig at 3× CPU slowdown (`tests/perf/creature-build-cost.perf.ts`), in one
stream step against a 3 ms budget. Steps building a creature took 17–23 ms.

- **One sculpt per species** (`creatureModels.ts`): later rigs copy the
  template and share its geometry (`userData.sharedModelGeometry`, so
  disposing one creature never frees another's buffers). Materials stay one
  per rig, because SoftJoints keeps each creature's bend in its material's
  uniforms. A copy costs ~0.3 ms.
- **SoftJoints pads each geometry's bounding sphere once** (a WeakSet).
  Recomputing it for every copy would have wiped terrain relief's padding
  and culled creatures on hills at screen edges.
- **Warm-up behind the cover:** `prepare()` builds one hidden rig of every
  species (`warmCreatureRigs`, once per session) into the scene while it
  compiles, so the first creature of a kind costs neither its sculpt nor a
  shader compile mid-walk.

Measured (walking-saves probe, `THROTTLE=3`, `STREAM_DEBUG=1` for step times):
creature stream steps 17–23 ms → 3–4 ms. Phone-viewport walks had no frame
over 34 ms. Desktop's only slow frames fall in the first 0.1 s, as the CPU
slowdown switches on. A unit test in `threeCharacterRigs.test.ts` pins the
rules: shared geometry, own materials, joints and pose. Typecheck and all
unit tests pass. The ~15 ms tree step left here is fixed in the section
above (it was tree and berry sculpting, not the end-of-sync passes).

## Walking stutter: shader compiles fixed — December 13, 2026 (deployed)

Live on Firebase Hosting. Hosting only, whole working tree, no commit. Save
schema 144 / content 114, unchanged. Live entry `index-BLzhfLBx.js` matches
`dist` (SHA-256
`9DE8B8184322E9EFE420758672FA50714EF37484C9E42271FD06236CD998AA7E`) and the
live service worker precaches it. All 2,005 unit tests, the typecheck and the
production build passed. Physical phone check pending; choose **Save &
update**.

**Cause:** after a teleport or load, `Elaris3DRenderer.prepare()` precompiled
the scene *before* `terrainRelief.dress` patched its materials. Relief adds
its own program key (`:terrain-relief-v3`), so the precompile built programs
nothing draws. Each relief program then compiled on the first frame its
object came into view, blocking that frame 115–140 ms at 3× CPU slowdown
(`getProgramInfoLog`). Water, banks, bluffs, ground, trees and rocks each did
this the first time the player turned or walked toward them. Walking border
crossings were already fine: build-ahead dresses before compiling.

**Fix:** `prepare()` calls the new `dressWorldRelief()` (the same per-frame
dress, now one method) before compiling.

**Measured** with `tests/perf/walking-saves.perf.ts` (`THROTTLE=3`, first
person, WASD along the Verdant Reach road for 30 s): 4–6 frames of 130–200 ms
per walk before, none over 50 ms after (worst 50 ms, 3 frames over 33 ms),
on both phone-viewport and desktop. One program still compiles mid-walk (a
stag's soft-joint tail axis) but did not hitch. Physical phone check pending.

**Autosaves ruled out on the way:** a save blocks ~1 ms snapshotting, ~1 ms
validating and ~3 ms per database copy, and no frame over 33 ms ever fell
inside a save. The save path is unchanged.

Tools: probe knobs `THROTTLE`, `VIEW`, `VISITS`, `WALK_MS`, `STREAM_DEBUG=1`, `TRACE=1`
(writes `tmp/perf/walking-trace-<project>.json`); break a trace's long
frames down with `node tests/perf/walking-trace-analyze.mjs <trace> [minMs]`.
The probe also lists every shader program first compiled during the walk
and which key field differs from the nearest compiled one.

## Graphics Phases 15–21 — December 13, 2026 (deployed)

Surface motion (grass trails, boat wake, bobber ripples), biome terrain
relief, the reward/HUD card layout, and the glove, cloak, headwear and body
armour detail passes are live on Firebase Hosting; see the Phase 15–21
reviews in `graphics-improvement-plan.md`. Hosting only, whole working tree,
no commit. Save schema 144 / content 114, unchanged. Live entry
`index-CLqYRDBr.js` matches `dist` (SHA-256
`A5F0B1FE2D4979649DB6E542E856B24102D0C73770902914CB5563C0B49ADBDB`) and the
live service worker precaches it. All 2,005 unit tests and the production
build passed. Physical phone review pending; choose **Save & update**.

## Graphics Phases 13–14 — December 13, 2026 (deployed)

Off-screen terrain clipping (Phase 13) and the Warden's jump poses plus
creature glances (Phase 14) are live on Firebase Hosting; see their reviews in
`graphics-improvement-plan.md`. Hosting only, whole working tree, no commit.
Save schema 144 / content 114, unchanged. Live entry `index-DJntwV4T.js`
matches `dist` (SHA-256
`3634F8FAC9E16F087F1B4F00D28658782B055DC774678BE9F02D46F4DFB9C71A`) and the
live service worker precaches it. All 1,991 unit tests and the production
build passed. Physical phone review pending; choose **Save & update**.

## Graphics Phases 9–12 — December 13, 2026 (deployed)

Sky ridges and compass peaks, Elaris building detail, the moving sun and
first-person combat effects (see the Phase 9–12 reviews in
`graphics-improvement-plan.md`) are live on Firebase Hosting. Hosting only,
whole working tree, no commit. Save schema 144 / content 114, unchanged. Live
entry `index-CkbS8BEM.js` matches `dist` (SHA-256
`9009D7ED4CF951E9E2758438DC8CAEA8CE1EA356C2E5830BB7C4679E6ECEE5C2`) and the
live service worker precaches it. All 1,986 unit tests and the production
build passed. Physical phone review pending; choose **Save & update**.

## First person is the standard view — December 13, 2026 (deployed)

First person is now the one standard view for every player and admin. The
Admin panel's "Overhead (admin)" switch is gone (`FirstPersonHud` toggle,
`AdminPanel.mountViewControl` and `FirstPersonView.toggle` deleted), and no
view preference is saved: the retired keys `elaris.viewMode` and
`elaris.adminViewMode` are cleared on load. Third person stays as the zoom-out
sub-mode of first person. The overhead render path remains only as a test
fixture for older browser/perf specs: they seed `elaris.testViewMode` or call
`firstPersonView.setRequested`, which the game itself never does. Design, test
and polish every new feature for first person only.

Deployed to https://elaris-abb6d.web.app with Firebase Hosting only, from the
whole working tree (all pending changes since the Phases 7–8 deploy), no
commit. Save schema 144 / content 114, unchanged. Live entry
`index-BIP7kCbI.js` matches `dist` (SHA-256
`2188B862701672F819390DA2C13874A42C24695318E4151570A7B77471A62E4A`) and the
live service worker precaches it. All 1,979 unit tests, the production build
and the HUD e2e spec (6/6) passed. Choose **Save & update** on the phone.

## Graphics Phases 7–8 — December 13, 2026 (deployed)

Motion (stride-linked arm/cloak/tail swing, creature wind-ups, impact sparks,
grass bending away from the player) and the interface pass (HUD compass and
objective strip, map frame, bag weight meter, spellbook school colours, 25
resident portraits in `public/assets/residents/`) are live on Firebase
Hosting. See the Phase 7 and 8 reviews in `graphics-improvement-plan.md`.
Hosting only, whole working tree, no commit. Save schema 144 / content 114,
unchanged. Live entry `index-DkZxdz6A.js` matches `dist` (SHA-256
`713196266C33521B880ADB5D3B0BDDAFA02FD619F104F6BF1B0FE46DE14880C2`) and the
live service worker precaches it. All 1,978 unit tests and the production
build passed. Physical phone review pending; choose **Save & update**.

## Graphics Phases 2–6 — December 13, 2026 (deployed)

The woodland, character, sky/grass/water, lake-shore and lake-shrine graphics
passes (see `graphics-improvement-plan.md`, Phase 2–6 reviews) are live on
Firebase Hosting, on top of Lyra's finale. Hosting only, whole working tree,
no commit. Save schema 144 / content 114, unchanged. Live entry
`index-BV70JNv6.js` matches `dist` (SHA-256
`6E3554BCF9EFA8BF8A885DFDD6486B1878B21146C8336866007E183B1E769D12`) and the
live service worker precaches it. All 1,975 unit tests and the production
build passed. Physical phone performance and sustained-movement review are
pending; choose **Save & update** on the installed app.

## Lyra’s finale — December 7, 2026 (deployed)

Step 9 is live on Firebase Hosting. After reporting Gale, finish the four
Magic Shop civic stages and welcome Lyra home at the rebuilt counter. Her
elemental stock is Greater Mana Potions, Arcane Dust, and Glass Lenses.
The three backtrack relics are optional. Existing saves that already reported
Gale start at the worksite objective and keep their civic progress.

Save schema 144 / content 114. Live entry `index-dsTjA24Y.js` matches `dist`
(SHA-256 `E126DF8086E959AB30912BA92E2AA5BE516D9F2B50CA399B032098A6B00EC2E5`)
and the live service worker precaches it. All 1,966 unit tests, the production
build, and 12 desktop and phone-viewport checks passed. On the installed phone
app, choose **Save & update** when prompted. Physical phone review is pending.

## Air Temple graphics, Gale, and temple secrets — December 6, 2026 (deployed)

Firebase Hosting now serves the current project branch at `3ff9f08` plus the
Air Temple art pass. The Storm Crown includes its wing palettes, cloud banks,
wind arrows, and dressed Sovereign. Gale and the three backtrack secret rooms
and relics are live as well. Save schema 143 / content 113. Live entry
`index-bVimHPuK.js` matches `dist` (SHA-256
`228D7D062F29367F24059D42FFD7181F6DEB663693332F76D177811F13DCF599`) and the
live service worker precaches it. Hosting only, no release commit.

All 1,964 unit tests and the production build passed. Both Air browser checks
and the three-room secrets smoke test passed at a phone viewport in Performance
mode. The Air art matched all 80 triangle and draw-call comparisons before this
release. Physical phone review is pending. Choose **Save & update**, set
**Menu → Settings → Graphics → Performance**, then raise Shield at the storm
field and approach the Air Temple door in (3, -3), X 80, Y 132.

## Water Temple with graphics — December 6, 2026 (deployed)

The Drowned Choir and its graphics are live on Firebase Hosting. This release
adds Water on top of the previous live Fire Temple build, with Air, Gale, and
later local work excluded. Live save schema 141 / content 111. Live entry
`index-CekrbwT3.js` matches the isolated build at
`tmp/water-only-release/stage-final/dist` (SHA-256
`97B29E2645942FFD2B7B1F1EC0435D89B058F52D19819B83DBF5A338A8998AAB`) and is
precached by the live service worker. Hosting only, no commit.

The release passed all 1,940 unit tests and both Water Temple browser checks
in Performance mode at a phone viewport. The prior art review matched all
68 triangle and draw-call comparisons against the Water grey version. Physical
phone review is pending. Choose **Save & update**, set **Menu → Settings →
Graphics → Performance**, and levitate to the lake island in region (-3, 3).

## Full Fire Temple art — December 6, 2026 (deployed)

The Forge Hall art now extends through every Fire Temple chamber. The new
wing palettes, lava surfaces, and Cinder Colossus armor reuse existing meshes.
All 64 Performance mode draw-call and triangle comparisons matched the
baseline in the art review (`tests/perf/forge-hall.perf.ts`). The isolated
production build passed four Fire Temple browser checks and both phone viewport
checks in Performance mode. Physical phone review is pending.

Firebase Hosting only, no commit. Built on the previous live source with only
the Fire art changes. The Water Temple remains local and the live release
still uses save schema 140 / content 110. Live entry `index-Bf4PQwpD.js` matches
the staged build (SHA-256
`A408707E227E590A21430FA95885D26B673662876AD9C945D64506EF480CEA4A`) and is
precached by the live service worker. On the phone choose **Save & update**,
then **Menu → Settings → Graphics → Performance**.

## Temple backtrack secrets — December 6, 2026 (included in the combined release)

Elemental temples step 8b: each earlier temple has a secret room that needs a
later spell, with a unique relic (new part `secret-relic`, sets
`secretClaimed`). Earth: the Lava Vault north of the hub, across an 11-tile
lava moat (Levitation; Deepstone Greaves). Fire: the Slag Gallery south of the
Forge Hall, slag every second (Shield; Slagforged Gauntlets). Water: the Choir
Loft east of the Cloister, behind two wind walls (Gale; Choirsilk Hood). The
three pieces are `templeRelic` gear, kept out of shops, caches and drops. Save
schema 143 / content 113; migration 142 fills new parts into a saved temple
instance. Unit tests `tests/unit/templeSecrets.test.ts` (each room fails
without its spell and works with it); screenshots in `tmp/temple-secrets/`
from `tests/e2e/templeSecrets.spec.ts`. Unit suite 1,964 passed. The Fire art
does not dress the new gallery yet. Details: "Backtrack secrets" in
`elemental-temples-plan.md`.

**Next:** the finale (elemental temples step 9).

## Air Temple grey version and Gale — December 6, 2026 (included in the combined release)

Elemental temples step 8: "The Storm Crown" is playable start to finish
(layout `src/content/airTemple.ts`, boss `src/simulation/stormSovereign.ts`).
**Gale** is built: 15 MP, a 5-tile airborne dash (crosses water and chasm,
passes wind walls, ignores vents and currents; `state.galeDash`). New part
`wind-wall` blocks feet and Levitation but not Gale. Wind vents now push and
take `activeWhen`. Conditions accept boss pseudo-terms `boss:whole`,
`boss:islands`, `boss:fog`. The Storm Sovereign: charge four pylons at once,
then the floor falls into islands (ride vents, Bolt three anchors), then its
fog (light three braziers, arrow its eye while stuck). The Storm Crown grants
Gale; the exit is two wind walls with a headwind between. Lyra's chapter gains
`air-door`, `air-crown`, `air-report` (hints at the backtrack secrets). The HUD
shows Gale's 15 MP. Save schema 142 / content 112 (migration 141: version stamp
only, plus Storm Sovereign and `galeDash` validation). Full solo solve
unit-tested at the minimum 60 max MP (`tests/unit/airTemple.test.ts`); browser
screenshots in `tmp/air-temple/` from `tests/e2e/airTemple.spec.ts` (GPU
config). Unit suite 1,955 passed. Rules and the art contract: "Air grey
version" in `elemental-temples-plan.md`.

**Next:** the backtrack secrets (Earth lava vault needs Levitation, Fire slag
room needs Shield, Water choir loft needs Gale), then the finale. An Air
playtest section is in `docs/playtest-script.md`; it needs a deploy first.

## Water Temple grey version — December 6, 2026 (not committed, not deployed)

Elemental temples step 7: "The Drowned Choir" is playable start to finish
(layout `src/content/waterTemple.ts`, boss `src/simulation/tideSerpent.ts`).
Water floors (passage / pool / pontoon) read a valve's level; flooded passages
are solid even to Levitation; valves can self-refill (`resetTicks`); conditions
accept `valve=level` and `valve@level`; currents push after movement and a
`crushing` current hurts unless shielded. The Tide Serpent is stranded by
draining its basin, gill-opened by an arrow and wounded by a 20+ Fireball,
three times. The Pressure Bell grants Shield. Lyra's chapter gains three steps
(`water-door`, `water-bell`, `water-report`, which hints at Air). Save schema
141 / content 111 (migration 140: version stamp only, plus Tide Serpent
validation). Full solo solve unit-tested at the minimum 50 max MP
(`tests/unit/waterTemple.test.ts`); browser screenshots in `tmp/water-temple/`
from `tests/e2e/waterTemple.spec.ts` (GPU config). Unit suite 1,940 passed.
Rules, deviations and the art contract: "Water grey version" in
`elemental-temples-plan.md`.

**Next:** the Air Temple with **Gale** as its reward (decided 2026-11-18,
confirmed 2026-12-06; Thunderclap comes from a scroll or a resident), then the
backtrack secrets in Earth, Fire and Water. A Water playtest section is in
`docs/playtest-script.md`; it needs a deploy first.

## Forge Hall art — December 6, 2026 (deployed)

The Fire Temple's Forge Hall uses soot-darkened masonry, colored floor inlays,
and a molten seam texture on the existing lava plane. First- and third-person
Performance mode counts matched the original scene on desktop and at a phone
viewport (`tests/perf/forge-hall.perf.ts`). All 1,926 unit tests, four Fire
Temple browser checks, and the production build passed. Physical phone review
is pending. Choose **Save & update** when prompted, then **Menu → Settings →
Graphics → Performance**.

Firebase Hosting only, no commit. Live entry `index-0jAiTNzI.js` matches the
verified local build (SHA-256
`8352B0064D3D307CAEB3623D667F0EE52859D50D45298765AEE1BB1B3EF374F2`) and the
live service worker precaches it. Save schema 140 / content 110.

## Colour echoes — December 6, 2026 (deployed)

Signature colours now tint every spell (Bolt and Fireball projectiles, the
Shield shell, a new Levitation hover ring, plus the area spells as before),
and each colour carries a small **echo** of one glyph (data in
`src/content/glyphs.ts`, `glyphPower` / `leavesCreatureCalm` in
`src/simulation/spellMastery.ts`). A socketed glyph of the same kind replaces
its echo; they never stack.

| Colour | Echo | Works on |
|---|---|---|
| Verdant | Ward: 0.2 s shield after a cast, every 6 s | every spell |
| Ember | Blood: up to 2 MP short, paid at 3 HP each | Bolt, Chain, Nova, Meteor, Shield |
| Frost | Quiet: creatures over 4 tiles away stay calm | damage spells |
| Storm | Reach: +10% range | Bolt, Chain, Fireball, Meteor |
| Gilded | Siphon: +1 MP per defeat | damage spells |

The spellbook and Magic tab show each colour's echo and say when it does
nothing for a spell. No save change (tints already saved). Deployed to Firebase
Hosting only, no commit: live entry `index-BDUSZz2l.js` is byte-identical to
`dist` (SHA-256
`05271B86E3B9D21C80671E9B93A0FB74DCA6F3C2BA788E71993D3BC298CA2EBE`) and
precached by the live service worker. Unit suite 1,926 passed; spell-mastery e2e 4 passed (screenshots
`output/echo-*.png`).

## Menu Magic tab — December 6, 2026 (deployed)

The player menu has a **Magic** tab (after Blueprints): the spellbook embedded
(`SpellbookPanel` with `embedded = true`, mounted by `Hotbar.attachMagicTab`).
It does everything the 📖 dialog does (rune bar, path picks at a Workbench,
glyph crafting and setting, tint, name) and adds every spell's full path tree
(locked spells included, the taken path marked ✓), a "How magic grows"
summary, every glyph with what it fits, and every colour with its unlock. The
📖 button stays as the quick way in. Deployed to Firebase Hosting only, no
commit: live entry `index-DSXznyR6.js` is byte-identical to `dist` (SHA-256
`AA63EFFC6E0ACB6565105D15259DE29FE8CEC805053C5F8D5BE94C7CF1B103F8`) and
precached by the live service worker; schema 140 / content 110. Tests: third
test in `tests/e2e/spell-mastery.spec.ts`; unit suite 1,922 passed.

## Magic Phase 3b: glyphs, re-attuning, signatures — December 6, 2026 (deployed)

Deployed to Firebase Hosting only, whole working tree, no commit. Live entry
`index-Blm46tCM.js` is byte-identical to `dist` (SHA-256
`C186AD6FFF5E7B14A856719B88AF2CDCB08A0F17E8441560706F63E23207CC56`) and the
live service worker precaches it. Not yet played on a phone; choose **Save &
update** when prompted. Save schema 140 / content 110 (migration 139). Plan: "Phase 3b built
locally" in [magic-and-tools-plan.md](../magic-and-tools-plan.md). Glyph
recipes are found paper registered at a Workbench; glyphs are crafted from bag
materials in the spellbook and set into slots (Rank II one, Rank III two) at a
Workbench out of combat. Five glyphs: Siphon, Ward, Blood, Quiet, Reach. The
magic shop re-attunes a spell for 30 coins per path. Each spell can take a
signature tint (temple guardians, any Rank III) and a custom name. Resident
questlines are unchanged. Unit suite 1,922 passed; spell-mastery e2e (2
tests) passed. Playtest: section 4c of `docs/playtest-script.md`. Next: the user's
phone verdict before Phase 3c (element reactions).

## Magic Phase 3: spell mastery, paths, scrolls, teachers — December 6, 2026 (deployed)

Deployed to Firebase Hosting only, whole working tree, no commit. Live entry
`index-CibKD6iS.js` is byte-identical to `dist` (SHA-256
`8FBBCEDA86EF827F8B27610C691BD0B39EB24380A99B62AAF73EA6ACA8D82FE5`) and the
live service worker precaches it. Schema 139 / content 109 are live. On the
phone choose **Save & update** when prompted; try section 4b of
`docs/playtest-script.md`. Not committed, not yet played on a phone. Plan: the Status section of
[magic-and-tools-plan.md](../magic-and-tools-plan.md) ("Phase 3 built
locally"), which also records the user's upgrade decisions (earned ranks, one
path pick per rank, glyph slots 0/1/2 later in Phase 3b, element reactions
after paths ship in Phase 3c). Spells rank I → III from landed hits (Shield:
casts in combat; Levitation: seconds aloft); each rank is spent on a
trade-off path at a Workbench in the spellbook. Spell scrolls ride the
carried-blueprint pipeline and teach their spell when registered. Kael (after
his homecoming) teaches Flame Nova, Vaela teaches Chain Lightning; Meteor is
scroll-only. Resident questlines are otherwise unchanged. Save schema 139 /
content 109 (migration 138). Next: Phase 3b (glyphs, coin re-attuning at a
resident, spell signatures) after the user's phone verdict.

## The Hollow quests deployed — December 5, 2026

Published the current build to Firebase Hosting for `elaris-abb6d`. The live
entry `index-C9lipeC0.js` matches `dist` byte for byte (SHA-256
`E60644A391F234688FA633146057E83542B7730B53970B181C49EF2B5038A303`), and
the live service worker precaches it. Save schema 134 and content 104 are
live. The [rebuilding plan](../elaris-rebuilding-plan.md#the-hollow-and-elarium)
covers the story route, the raid changes and the Cinderpost Waystone epilogue.
On the installed phone app, choose **Save & update** when prompted. Start at
**Missing Farm Shipments**, or follow Tavi's dispatch book to **The Empty
Nest** in Glowstone Cave if Elaris has already fallen. The user's phone
playtest is pending.

## Fire Temple deployed — November 29, 2026

Firebase Hosting only, whole working tree, no commit. Live entry
`index-l6pHeDgK.js` is byte-identical to `dist` (SHA-256
`8E68BC69BF46801E9EBE614A9CDDD6D94164586D244A6964BBB01CF92CD732EA`) and the
live service worker precaches it. Schema 129 / content 99 are live. Waiting on
the user's phone playtest of the Fire Temple.

## Fire Temple grey version — November 29, 2026 (local)

Build order step 6 of [elemental-temples-plan.md](../elemental-temples-plan.md)
(see its "Fire grey version" section for every room and number). "The Unbanked
Forge" is playable start to finish: Ash Seal → three wings (braziers with
slits, an ordered mural row and a bramble fire-chain; seal windows 20–26, 8–12,
36+; cooling-valve lava crusts and a push block) → Forge Floor → the Cinder
Colossus (overheat with three braziers, crack the core three times with 30+
Fireballs, dodge slag, Bolt the imps) → Levitation at the Updraft → out over
the lava moat. Tuned for the minimum 40 max MP.

New rules: brazier `sequence`, bramble burn-out lights a touching brazier,
bridge `latch: false` (crust), sinking push blocks, crust tiles never become the
safe footing (commands.ts). New files: `content/fireTemple.ts`,
`simulation/cinderColossus.ts`, `three/templePlaceholders/cinderColossus.ts`.
Lyra's chapter gains fire-seal / fire-updraft / fire-report (Water hint).
Save schema 129 / content 99 (stamp-only migration 128).

Checks: typecheck, 1,868 unit tests (10 new in `tests/unit/fireTemple.test.ts`,
including a full solo solve with real movement), production build, and
`tests/e2e/fireTemple.spec.ts` (2 passed, GPU config). Screenshots in
`tmp/fire-temple/`. Not committed, not deployed, not playtested.
`tests/e2e/earthTemple.spec.ts` fails 2 of 3 only on its final no-page-errors
check (`reading 'isReady'`, `client does not hold the writer lease`); the same 2
fail identically on commit c6de437 without the Fire work, so it predates it.

## Reunion quests deployed — November 29, 2026

Firebase Hosting only, whole working tree, no commit. Live entry
`index-CTRcI8zp.js` is byte-identical to `dist` (SHA-256
`0F01C0B80225867E29A0128D4E8CB8EDF5603C493D24D40F07BD4528A48C93CC`) and the
live service worker precaches it. Schema 128 / content 98 are live. On the
phone choose "Save & update" when "Update ready" appears. Waiting on the
user's phone test; the quests only open once all seven Elaris shops stand.

## Reunion quests: walls, purifier, shield — November 29, 2026 (local)

Plan: [elaris-protections-plan.md](../elaris-protections-plan.md). When every
core Elaris shop stands (the last resident is home), three quests open, each a
personal story then a shared civic project: Garrick's **Hold the Line** (Elaris
Walls, west gate), Elowen's **Air Fit to Breathe** (Great Purifier, lane between
forge and magic shop) and Lyra's **A Sky That Holds** (Ward of Elaris, south lane
between market and tavern). A complete project restores one protection inside
the walls for everyone: walls → raids and fence collision, purifier → fog
shelter, ward → storm strikes. This reverses the shared plan's "no sanctuary
after the fall" decision at the user's request.

Code: `src/content/elarisProtections.ts` (quests and sites); civic buildings
with `protection`/`site` in `content/civicBuild.ts` (`CORE_CIVIC_BUILDINGS`
excludes them, so Cinderpost still opens on the seven shops);
`elarisProtectionHolds` / `isElarisCoreRebuilt` in `simulation/elarisFall.ts`;
`isInsideElarisProtection` (town.ts), `isPlayerStormCovered` (survivalCycle.ts);
quest steps in `simulation/restoration.ts`; dialogue nodes `protection-N`; a
Defences page and an "Elaris defences" Town group in the Rebuild Elaris tab;
18 journal quests; worksite art in `Elaris3DRenderer.buildProtectionProjects`.
Save schema 128 / content 98 (migration 127 adds `restoration.protections` and
the three ledger keys).

Checks: typecheck, 1,858 unit tests (16 new in `tests/unit/elarisProtections.test.ts`),
production build, and `tests/e2e/elaris-protections.spec.ts` (3 passed, GPU
config, desktop). Screenshots in `tmp/protections/`. Not committed, not
deployed, not played on a phone.

## Phone playtest script — November 29, 2026

`docs/playtest-script.md` collects every feature waiting on the user's phone
verdict (combat feel, tap-lock, fishing, magic, camera, Cinder Quarry, sound,
and an optional Earth temple run) as try-this-then-answer sections. Record the
answers here when they come back; they decide Phase 2 work and what gets cut.
The reunion quests are now built (see the entry above); the Fire temple grey
version is the next planned build.

## Transparent iOS status bar deployed — November 28, 2026

The installed PWA's status bar had gone opaque: iOS ignores the manifest's
`display: fullscreen`, and index.html never had the Apple metas. Added
`apple-mobile-web-app-capable`, `mobile-web-app-capable`,
`apple-mobile-web-app-status-bar-style: black-translucent` and
`apple-mobile-web-app-title`. Deployed (Firebase Hosting only, whole working
tree, no commit); live entry `index-D9Eoys6k.js` and the live index.html carries
the metas. iOS reads these at Add to Home Screen, so the icon may need
re-adding. Not yet checked on the user's phone.

## Tap-to-lock and homing deployed — November 28, 2026

Firebase Hosting only, whole working tree, no commit. Live entry `index-BL_4eisn.js`
is byte-identical to `dist` (SHA-256
`CDAD5AC0902A9CD737369C53AA662320111DA6275ACF31AF26BE89435D66B045`) and the live
service worker precaches it. Waiting on the user's phone test.

## Tap-to-lock and homing projectiles — November 28, 2026

First/third person: a still, quick tap (<=10 px, <=300 ms) on the look pad locks the
raider, creature or resource drawn nearest the finger (`WorldScene.handleLookTap`,
projector `Elaris3DRenderer.projectToClient`, helpers in `src/presentation/tapLock.ts`);
a tap on nothing releases it. The tap lock becomes the crosshair target, so the HUD
name, focus ring and action button follow it; with no tap lock the crosshair auto-picks
as before. Arrows, Bolt and Fireball launch along the look and curve toward the lock
(`steerTowardLock` in playerArrows.ts: 10 deg per tile flown, yaw and pitch, gives up
past 75 deg off) so it guides, never guarantees; bow arrows ignore resource locks.
Chain Lightning arcs to a locked enemy in reach first. Saves: optional `homing` on
player arrows; `originHeight` may now be negative. Typecheck, 1,842 unit tests and
the new tests/e2e/tap-lock.spec.ts (dev-chrome, GPU config) pass. Not committed.

## Phone HUD fixes deployed — November 28, 2026 (commit 24e182f)

Portrait: the compass strip no longer spans the screen under the Menu button
(the navigation header's inline width:100% beat the stylesheet). Short
landscape: the admin panel scrolls as one piece with a pinned footer instead of
a ~65px inner scroll box. Live entry `index-Bdw_zQ-9.js` is byte-identical to
`dist` (SHA-256 `BDC89D5C9C9AB8EE2ECE88E5D6B31AA2DC17391872ECF625F3423359438BFA7C`)
and the live service worker precaches it. Not yet checked on the user's phone.

## Checkpoint committed — November 27, 2026

Commit `b80169e` on `elemental-temples-earth` holds the whole working tree that
produced live `index-Dtc96tAz.js` (everything since `3ab1654`). Typecheck and
1,832 unit tests passed before the commit. Not pushed. Still waiting on the
user's phone feedback: Old Cinder Quarry, combat feel Phase 1, magic Phase 1,
fishing Phase 1 and the Earth temple step 5 playtest.

## Raid save fix deployed — November 27, 2026

Live entry `index-Dtc96tAz.js` is byte-identical to `dist` (SHA-256
`E53AF0B69D99A5A1EC832B1A791D157869C1109BEE4CE821CF971828EDA12412`) and the live
service worker precaches it. Firebase Hosting only, whole working tree, no commit.
Old open tabs cannot save after their first raid; fully close and reopen.

## Raid save corruption fixed — November 27, 2026

User hit "Could not save: SaveValidationError: invalid stored equipment" on Quit.
Cause: `blueprintWaveBonus` (raids) → `areaHasBlueprintHeat` → `boxHoldsBlueprint`
ran `storageBoxContents()` on every building, which normalizes in place and gave
beds/walls/etc. empty `storedEquipment`; the validator only allows it on
field-cache/warehouse, so every save after the first raid of a session failed
(likely the "lost the last few minutes" reports). Fix: `boxHoldsBlueprint` is
read-only and containers-only; the validator accepts an empty `storedEquipment`
on non-containers (old leftovers) but still rejects real items there.
Regression test: tests/unit/blueprintHeatSave.test.ts. 1,832 unit tests pass.

## Quality-of-life pass deployed — November 27, 2026

Deployed to https://elaris-abb6d.web.app with Firebase Hosting only, from the
whole working tree including existing uncommitted work. No commit made.
Live entry `index-DZemMg4C.js` is byte-identical to `dist` (SHA-256
`193F7D2443A813806E9BA662B45D1C6E7E00EA78CB358202552FEBC045FC145A`); the live
service worker precaches it. The bundle no longer references `wind.wav`, so the
daytime wind is gone. On the phone choose "Save & update" when "Update ready" appears.

## Quality-of-life pass — November 27, 2026 (local)

Wind: no revert. Live `index-BRBHMTb0.js` was built 14:21:52 on Nov 26 and the
daytime wind-bed removal in `src/audio/ambienceBeds.ts` was saved at 14:22:50,
so the live bundle still plays `wind.wav`. The next deploy removes it.

- Menu Close sits exactly over the top-right Menu toggle on phones; closing now
  blocks the toggle for 450 ms (`MENU_REOPEN_GUARD_MS`, inventoryPanel.ts).
- Menu footer has a Save button (`data-menu-save`) → `systemControls.saveNow`
  (main.ts) → `controller.saveCritical()`; it reads Saved ✓ / Read-only / Save failed.
- Walk-up quest points: `src/presentation/restorationWalkUp.ts` gives the action,
  carried/required cost (cornerstone shown as Elarium) and readiness for Mara,
  resident and civic worksites. The action button shows the cost in its hint and,
  when the bag covers it, performs the action in one tap; otherwise it opens the
  Rebuild Elaris tab as before. Charter stones still open the tab (needs a choice).
- Minimap "−" hide toggle removed; it is always on.
- Large map zoom scales the whole bordered frame (`data-world-map-zoom-frame`),
  clipped to the dialog; only Close stays above it while zoomed.

Checks: typecheck, 1,830 unit tests, hud-cleanup e2e (6 runs) and a phone touch
check (double-tap Close stays closed, Save, frame zoom). Deployed (above), not committed.

## Old Cinder Quarry deployed — November 26, 2026

Deployed to https://elaris-abb6d.web.app using Firebase Hosting only, from the
whole working tree including existing uncommitted work. No commit made.
Live entry `index-BRBHMTb0.js` matches the production build byte for byte
(SHA-256 `B72EC078F7F56B13D0AEA3E9DE69B867912C68B0373F363659C70B38BA05F616`).
Live HTML selects that bundle; the live service worker matches and precaches it.
Fresh production build/typecheck and PWA generation pass. The preceding 1,827
unit tests and sixteen desktop/phone wilderness GPU checks cover this release.

Schema 127 / content 97 / world generation 22 are live. Explore Cinderpost (-3,0)
and follow the worn track from the trade road into Old Cinder Quarry; its exact
location depends on the world seed. Broad western bench ramps reach the ruined
lookout and hoist. Existing mountains, property and resident rebuilding remain
preserved. On the phone choose "Save & update" when "Update ready" appears.
Await actual-phone exploration feedback before adding another regional landmark.

## Old Cinder Quarry — November 26, 2026 (local)

The user approved starting Cinderpost's first authored landmark. Implemented an
abandoned open quarry and ruined mining lookout/hoist, with worked-stone faces,
fallen boulders, scree, broken boards, cart ruts and a worn trade-road approach.
Two broad ramps climb the western benches to the 4.4-block lookout rim. Existing
regional mountain geometry and climbs are unchanged. No quests, loot, services
or restoration states added; preserve `elaris-rebuilding-plan.md` and its gradual
resident questlines. This work is local, uncommitted and not deployed.

`src/content/cinderpostQuarry.ts` owns seeded dry placement, the approach
reservation and shared ramp/stone/timber solids. `src/three/cinderpostQuarryArt.ts`
adds at most four merged meshes, no textures/lights/passes. Wilderness terrain,
map contours, collision and camera use the shared geometry. Schema 127 / content
97 / world generation 22 reconcile only Cinderpost, protecting old construction,
storage and salvage via clipped clearing plots and retaining resource state.

Checks: 1,827 unit tests pass, including 36-seed placement, walking the actual
ramps, old-property migration and bounded finite mesh data. Production build,
typecheck and PWA generation pass. Targeted desktop and portrait-phone browser
checks walk from the road, save/reload on the rim and descend in third person.
Captures were inspected; durable previews are under `tmp/cinder-quarry/`.
All sixteen wilderness GPU browser checks pass across desktop and phone viewport,
including regional tours and Ironwatch ascent/reload/descent regressions.

Plan and art direction reflect this first landmark. Next is deployment when
requested, then actual-phone feedback before further regional focal points.
Live remains the regional-highlands release below.

## Regional highlands deployed — November 26, 2026

Deployed to https://elaris-abb6d.web.app with Firebase Hosting only, from the
whole working tree including the existing uncommitted work. No commit made.
Live entry `index-BWLeudYI.js` is byte-identical to `dist` (SHA-256
`CA99CF79EAE51C3A4A8398604CB0B212C946EFDB4A974695417E84A0F07762C3`).
Live HTML selects that entry; the service worker matches the release and
precaches it. The fresh production build/typecheck and PWA generation pass;
the preceding 1,823 unit tests and fourteen desktop/phone-viewport wilderness
checks covered this regional terrain.

Schema 126 / content 96 / world generation 21 are now live. Other wilderness
highlands have seeded regional compositions, varied proportions/orientations,
geology and transformed climbs. Cinderpost (-3,0) is an authored first stop;
generated mountain locations and names vary with the world seed. Existing
Ironwatch, Silverfall, temple approaches, property and resident restoration
are retained. Phone users should choose "Save & update" when "Update ready"
appears. Await the user's exploration/phone feedback before the next art pass.

## Regional natural highlands — November 26, 2026 (local)

The user tried the three deployed formations on the phone, approved their feel,
and requested expansion to the other highlands. Implemented locally; not committed
or deployed. Ironwatch remains unchanged, as do Silverfall, temples and the
non-mountain biomes. Other wilderness mountain regions now use seeded ridge
country, chalk tablelands, iron crowns or mixed passes. Cinderpost favours a
darker basalt tint. Not every generated world contains all four families.

`src/content/regionalHighlands.ts` selects compositions and dry plots, then varies
proportions, heights, rotations, mirror direction, curved shoulders and erosion.
Transformed/densified climb points follow the same geometry. Weathering stays
clear of routes. Most regions fit two formations (mixed passes request three);
crowded/wet seeds use fewer/smaller plots instead of changing water or roads.
Regional metadata caches lazily generate solid facets only when required.
The existing affine/cell-indexed physics, map contours and camera blockers serve
the new forms. Materials batch by kind and add no textures, lights or passes.
Clear-weather wilderness highlands use the existing longer vista fog range.

Schema 126 / content 96 / world generation 21 reconcile only wilderness mountain
regions outside Ironwatch. Existing construction, storage and salvage retain
clearings; displaced nodes keep IDs, depletion and renewal state. Ironwatch and
non-highland snapshots, and gradual resident rebuilding, are preserved.

Checks: 1,823 unit tests; production build/PWA generation; fourteen wilderness
GPU browser checks on desktop and phone viewport. Multi-seed tests cover dry
placement, four families and all rotations/mirror directions; all regional routes
in seeds 0 and 731 ascend without jumps/spells. Mesh/footing and legacy-property
tests pass. The browser tour captures/ascends each family present in seed 731 and
saves/reloads on summits. Ironwatch's three ascent/reload/descent checks and the
seam/legacy-overlook regressions pass. Phone art uses performance mode/reduced
motion; captures were inspected. Plan/art direction are current. Regional rollout
is ready locally for deployment and the user's phone review; live remains the
approved Ironwatch release described below.

## Natural highlands deployed — November 26, 2026

Deployed to https://elaris-abb6d.web.app with Firebase Hosting only, from the
whole working tree including the other uncommitted work already present.
No commit was made. Live entry `index-B_PLJMpf.js` is byte-identical to `dist`
(SHA-256 `A17151C6A0C6E2DD181CE83254EAB58A4C131CE14C5A3B00ABF2448F287694F8`).
Live HTML selects that entry; the service worker also matches the local release
and precaches it. Fresh production build/typecheck and PWA generation pass;
the preceding 1,819 unit tests and twelve desktop/phone-viewport wilderness
checks covered this working tree's natural formations.

All three are now live in Ironwatch (0,-3): Splitback's slate shoulders and
crossing trail, Pale Table's broad limestone summit and western rim climb,
and Ember Teeth's uneven rusty spires and southern notch ascent. Exact plots
vary with the saved world seed. Schema 125 / content 95 / world generation 20
preserve existing Ironwatch property and salvage. Gradual resident restoration
remains unchanged. On an installed phone app, use "Save & update" when the
"Update ready" banner appears. Await the user's actual-phone playtest before
expanding this treatment to more regions.

## Natural Pale Table and Ember Teeth — November 26, 2026 (local)

Not committed or deployed. Both now use continuous faceted surfaces while
keeping distinct silhouettes and routes. Pale Table has scalloped limestone
shoulders, a wide flat 4.4-block turf summit and a broad western rim climb.
Ember Teeth have a scree apron, three fractured spires (11 / 8.5 / 6.6 blocks)
and shorter alternating turns through the south notch to an 8.8-block ledge.
No central stairs or tapering shelf/pyramid rings remain on these formations.
Source: `src/content/paleTable.ts`, `emberTeeth.ts`, and the shared
`facetedLandform.ts`. Splitback delegates to that mesher with its existing
profile/route unchanged. All three render in one rock batch each; vertex colours
carry trails and mesa turf. Third-person collision covers all three surfaces.

Schema 125 / content 95 / world generation 20 reconcile only Ironwatch, keeping
old construction, storage, salvage, inventory, creatures and resident restoration.
Affine planes still survive footprint scaling and plot clipping. A cached
four-tile authored-surface lookup keeps movement queries local as the facet count
grows. Mesa/crags omit flat zero-height corner facets, avoiding a rock carpet.

Checks: 1,819 unit tests, production build/PWA generation, twelve wilderness GPU
browser checks across desktop and phone viewport. Every climb is walked with
real keys, saved/reloaded at its summit and descended in third person with camera
clearance checks. Unit climbs cover seeds 731, 0 and 42; placement covers 100
seeds. Old mesa/crag plots have migration coverage; indexed footing is compared
to the full scan across cell boundaries. Phone art review uses performance mode
and reduced motion. Captures: `tmp/highland-trial/`. Plan/art direction updated.
Still local: user visual review and real-phone feel/performance remain before
broader rollout. Next graphics work: review these three, then geological base
detail/landmarks and regional composition from `graphics-improvement-plan.md`.

## Natural Splitback ridge — November 26, 2026 (local)

Not committed or deployed. The user asked to refine Splitback first. The ridge
now has a continuous faceted surface, sloping shoulders, a steeper fractured
north face and unequal 9.9/8.8-block peaks. Its central stairs and concentric
shelves are replaced by a broad winding gravel trail to a 6.6-block resting
shelf. Pale Table and Ember Teeth retain their existing geometry. Source:
`src/content/splitbackRidge.ts`, dispatched from `highlandFormations.ts`.

`TemplePlatform.surfacePlane` optionally describes an affine top in milliblocks.
`platformTopAt` is shared by vertical movement, old-position recovery, mesh caps
and map contours; footprint scaling transforms the plane and property clipping
retains it. Ridge facets batch into one rock surface; cleared plots receive
visible cut faces. Slate mineral seams are now broken and subdued. The existing
third-person collision rays include the ridge so the lens stays out of uphill
rock when facing downhill. No new camera motion effects, lighting, quests or
resident restoration changes.

Schema 124 / content 94 / world generation 19 adopt only Ironwatch through the
same property/salvage-preserving wilderness reconciliation as the 123 trial.
Checks: 1,817 unit tests, production build/PWA generation, eight wilderness GPU
browser checks across desktop and phone viewport. A real-keyboard walkthrough
ascends the bends, saves/reloads on the summit and descends in third person,
checking camera clearance at the bends. Trial captures cover
first/third person and admin overhead; the phone art case uses performance
graphics and reduced motion. Physical-phone feel and user visual review remain.
Plan and art direction are current. Next: review this ridge before applying
natural approaches to the other formations or expanding the regional rollout.

## Movement courtyard removed — November 26, 2026 (committed 3ab1654, deployed)

Deployed 2026-11-26, live entry `index-DA1wJjmm.js` (byte-identical to
`dist`), from the whole working tree including other sessions' uncommitted
work. The main menu no longer offers "Try the movement courtyard"; the
`?movementLab` route, `src/three/movementLab.ts` and
`tests/e2e/movement-lab.spec.ts` are gone. `src/simulation/movementLab.ts`
and `src/three/movementLabMotion.ts` stay: the main game's stair smoother
(`LabStepSmoother`) and its unit tests use them. Checks: `tsc` clean,
1,816 unit tests pass.

## Ironwatch mountain variety trial — November 26, 2026 (local)

Not committed or deployed. `graphics-improvement-plan.md` now describes the
current Three.js game and prioritizes mountain silhouettes, natural approaches,
landmarks, composition and later regional expansion. The Ironwatch (0,-3) trial
has three distinct profiles: Splitback (long slate ridge with twin horns), Pale
Table (broad limestone mesa), and Ember Teeth (rust crags with uneven pinnacles).
Main walking shelves reach 6.6 / 4.4 / 8.8 blocks; rock tips reach 9.9 / 11.
Core files: `content/highlandFormations.ts`, `content/wildernessLandforms.ts`,
`three/highlandMaterials.ts`, `three/wildernessArt.ts`. Solid contours drive
art, movement and map outlines together. Rock/caps merge to six material batches
plus the existing instanced steps. Clear-weather Ironwatch uses the longer vista
fog range at ground level; danger atmosphere still wins.

Save schema 123 / content 93 / world generation 18: the 122 migration adopts
only Ironwatch, protects construction and salvage with cleared plots and retains
scattered object IDs and depletion state. Dry-plot backtracking with optional
smaller footprints preserves roads, water and services across seeds. Other
regions and gradual resident restoration are unchanged. The PWA per-entry limit
is 5 MiB because Rollup now joins character rigs into the ~4.3 MB main bundle.
Checks: 1,816 unit tests, production build/PWA generation, six wilderness GPU
browser checks (desktop + phone viewport); trial captures first/third person and
admin overhead. Phone trial uses performance graphics/reduced motion. Captures
in `tmp/highland-trial/` were inspected. Still a local visual trial: shelves and
ascents remain stepped, with more organic approaches next. Await the user's
visual review and actual-phone playtest before broader rollout.

## Ambience beds — November 25, 2026 (deployed, not committed)

Deployed 2026-11-25, live entry `index-B27UswOx.js` (byte-identical to
`dist`; the four ambience WAVs match too), from the whole working tree
including other sessions' uncommitted work.
Outdoor ambience loops follow the survival clock the sky uses
(`src/audio/ambienceBeds.ts`, owned by `GameSoundEffects`, updated 4×/s).
Day: wind + birds; dusk (same 0.62–0.96 safe-progress curve as
`atmosphereCue`) hands birds to crickets; fog night: poison hiss, softened
when `isPlayerSheltered`; storm: gale + rain; raid: low wind + crickets.
Walk-in rooms duck the beds to 20% under their room tone; temples are
silent (temple ambience is still a gap). Wind/gale/rain/fog are seamless
loops cut from Elemental Forces (Wind-022/021, Water-006, Wind-020) into
`public/audio/ambience/` (~1.9 MB WAV, fetched on first use, not
precached). Birds and crickets are synthesised from a seeded generator,
since the pack has neither; recorded CC0 beds from `docs/audio-sourcing.md`
can replace them later. Picks were made by measurement, not by ear. Beds
start on the first gesture, follow the volume slider and mute when the tab
hides. Checks: `tsc` clean, 1,810 unit tests (`ambienceBeds.test.ts` new);
`sound-effects.spec.ts` now counts looping starts separately and has an
ambience case. Waiting on the user's ear test.

## Over-the-shoulder third person — November 24, 2026 (deployed, not committed)

Deployed 2026-11-25, live entry `index-yNLZ-ihk.js` (byte-identical to
`dist`), from the whole working tree including other sessions' uncommitted
work. Third person's camera now sits over the right shoulder. The first
try (2026-11-24, `index-D3ZsGEsr.js`) scaled the shift with zoom (10°), and
the user found the character much too far from the crosshair; Ark-style,
the shift is now a fixed `THIRD_PERSON_SHOULDER_OFFSET` = 0.8 tiles at every
zoom (body ~0.8 tiles across with arms, so the crosshair sits about half a
body width clear of it), shrinking only when a wall pulls the camera in
under `THIRD_PERSON_ZOOM_MIN` (`thirdPersonShoulderShift`).
`thirdPersonCameraOffset` = boom × distance + shift, used for the camera
and the renderer's wall-clearance rays.
Free shots angle right to meet the crosshair ray (`thirdPersonAimDirection`
beside `thirdPersonAimPitch`); build-mode aim starts from
`thirdPersonShoulderOffset`. Standing still (150 ms after the last move) the
drawn body turns to face the look (`updateTravelAngle`), and
`WorldScene.bodyFacing()` returns the look while there is no move intent, so
targeting follows the crosshair when idle. This replaces "body holds still so
the camera can orbit to the outfit front". Checks: `tsc` clean, 1,803 unit
tests. Not seen in-game; waiting on the user's phone check.

## Shelter keeps poison fog out of sight — November 24, 2026 (deployed, not committed)

Deployed 2026-11-24, live entry `index-DpGH7m7l.js` (byte-identical to
`dist`), from the whole working tree including other sessions' uncommitted
work. Save schema 122, unchanged. During poison fog, a player in purified
air (`playerExposedTo` false: purifier, creature-purified or Elaris
sanctuary) no longer sees the murk sky clouds, the green 14-tile haze or the
mist wisps; the night stays dark. `poisonVisualStrength()` in
`Elaris3DRenderer.ts` scales the danger fade by the eased exposure that
already drove the screen tint, and feeds `atmosphereCue`'s new optional
`poisonBlend`, the sky's fog event strength and `PoisonMist`. Raids and
storms unchanged. Checks: `tsc` clean, 1,802 unit tests. Not seen in-game;
waiting on the user's phone check.

## More Elemental Forces sounds — November 24, 2026 (deployed, not committed)

Deployed 2026-11-24, live entry `index-DPDkRkHx.js` (byte-identical to
`dist`), from the whole working tree, which now carries another session's
save schema 122. Bolt is Wind-015 pitched +6% and −6% (`bolt-2`, `bolt-3`):
by ear the user dropped the longer Wind-002, then the unshifted original as
the louder, longer one. The dodge cue is Wind-015 at −15%.
New cues from the pack: raider wind-up and dodge, fishing cast/bite/landed
(hook and snap stay synthesised), Meteor and Fireball impacts and burn ticks
(`GameSoundEffects.impacts` on arrow and spell hits), stone/ore break on the
yield diff, temple events, respawn. Not done: a raid-start rumble (no clean
start signal), looping temple/storm ambience, shield absorb. Checks: `tsc`
clean, 1,798 unit tests; `spell-sounds`, `sound-effects` and `fishing` e2e
pass on the GPU config. Waiting on the user's ear test.

## Spell sounds — November 24, 2026 (deployed, not committed)

Deployed 2026-11-24, live entry `index-BITuMsal.js` (byte-identical to
`dist`), from the whole working tree including the other sessions'
uncommitted work. Save schema 121, unchanged. Each spell plays its own cast
sound from the purchased Elemental Forces pack (CC0, MorphonautAudio): nine
trimmed mono 22 kHz WAVs in `public/audio/elemental-forces/`, cues in
`SPELL_CUES` (`src/audio/sfxCatalog.ts`). A magic strike that spent mana, or
any Levitation toggle, plays the selected spell's cue; a staff swing keeps
`strike-magic`. The original zip is in git-ignored `assets-src/`. Picks were
made by measurement (length, attack, brightness), not by ear. Checks: `tsc`
clean, 1,797 unit tests; `spell-sounds.spec.ts` (new, dev-chrome; traces a
started buffer back to `bolt-*.wav`) and `sound-effects.spec.ts` pass on the
GPU config.

## Sound settings — November 24, 2026 (deployed, not committed)

Deployed 2026-11-24, live entry `index-Xx6TnDrn.js` (byte-identical to
`dist`), from the whole working tree. That includes combat feel Phase 1
below and the other uncommitted work. Save schema 121, unchanged. Menu →
Settings has a Sound section: "Sound on" and a 0–100 volume slider
(`src/ui/soundControl.ts`), stored per device under `elaris.sound`
(`src/audio/soundSettings.ts`, default on at 80). It scales recorded SFX
(`SfxPlayer`), the synthesised fishing cues and the interior room tones,
which follow the slider live. Checks: `tsc` clean, 1,799 unit tests
(`soundSettings.test.ts` new); `sound-settings.spec.ts` (new) and
`sound-effects.spec.ts` pass on desktop and phone (GPU config).

## Combat feel Phase 1 — November 24, 2026 (deployed, not committed)

Deployed 2026-11-24 to https://elaris-abb6d.web.app. The live entry
`index-C0ZHBxTm.js` is byte-identical to `dist`. The deploy came from the
working tree, so it also carries Codex's uncommitted work in progress at the
time (civic build, restoration, town services, build mode). Before the
deploy, `tsc` was clean and 1,795 unit tests passed on that tree. Not
committed. Plan: repo-root
`combat-feel-plan.md`. Phase 1 is the go/no-go and waits on the user's phone
playtest before Phase 2 (all raiders and creatures). Resident questlines are
unchanged. No save schema bump: every new field is optional.

Scavenger and Drifter no longer hit on contact. In reach, they stop, mark
the player's spot (`strikeX`/`strikeY`), and wind up for `windupTicks` (30 =
0.5 s). At `impactTick` the hit lands only if the player is still within
12 px of the mark (`WINDUP_DODGE_CLEAR_PX`), in reach, not behind cover,
and huntable. Shelter and the magic shield are checked at impact. A miss
leaves the raider open for `openTicks` (45). The next player hit in that
window (melee, bow shot, arrow projectile or spell; burn pulses excluded)
is a counter: 1.5× damage (`COUNTER_DAMAGE_BPS`), a "Counter!" message, and
a 30-tick stagger (`staggerUntilTick`, no steps and no wind-up). The Drifter
is included, not only the planned Scavenger, so the wind-up can be tried
without waiting for a raid night. Other kinds are unchanged (no
`windupTicks`).

Code: `src/simulation/enemyWindup.ts`; `huntPlayer` and `resolveRaiderWindup`
in `raids.ts` (both raider loops skip staggered raiders and cancel a wind-up
once they stop hunting). Counters are wired in `firePlayerShot`,
`strikeRaiderMelee`, `playerArrows.ts` and `spellAreas.ts`. The two new
balance fields are optional on `EditableRaiderBalance`; absent values fall
back to the shipped ones through `gameRaiderDefinition`. They have Admin
fields under Raiders, and Admin validation rejects a wind-up that is not
shorter than the attack cooldown. Save validation checks the new optional
`RaiderState` timers.

Presentation: the Scavenger rig (also used for the Drifter) has
`windup`/`open`/`stagger` poses and turns to face the mark. Every rig's eyes
brighten toward impact, which still shows with reduced motion on. Breaker
and Stalker fall back to their attack/idle poses. Sounds `enemy-windup`
(creak), `dodge` (knife slice) and `counter` (heavy metal impact) play from
state diffs in `stateSounds.ts`. A red screen-edge pulse on a real hit
(`src/ui/hurtVignette.ts`) stands in for screen shake; the camera never
moves.

Checks: `tsc` clean, 1,795 unit tests (`enemyWindup.test.ts` and
`hurtVignette.test.ts` new; the raid tests now run through the wind-up),
`npm run build` passes. Rig poses were checked in a static WebGL render. No
E2E spec was written, and nothing was played in-game or on a phone.

## Committed and deployed — November 24, 2026

Everything below marked "not committed" (charter vote, SP1–SP3, SP5, SP6,
commissions) plus recorded sound effects is in commit `83cb5a9` on
`elemental-temples-earth` (not pushed). Live entry `index-CBkDt47R.js`,
byte-identical to `dist`. Sound effects: Kenney CC0 packs in
`public/audio/kenney/` (credits in `public/audio/CREDITS.md`), cues in
`src/audio/sfxCatalog.ts`, played from per-frame state diffs
(`stateSounds.ts`, `gameSounds.ts`); sourcing shortlist in
`docs/audio-sourcing.md`. Checks: `tsc` clean, 1,771 unit tests,
`sound-effects.spec.ts` (desktop + phone) and `holdGather.spec.ts` pass on
the GPU config. Waiting on the user's phone test.

## Shared Elaris charter vote — November 23, 2026 (deployed)

Deployed 2026-11-23 to https://elaris-abb6d.web.app (entry index-Wg0Rhz33.js), not committed. Save schema 121 (content 92, world gen 17): the
120→121 step adds `civic.charterPledges` and `civic.charterOrder`, chartering
in the old order every district the fixed order had already opened or that
holds laid pieces, so nothing built closes. After Ironwatch, districts open
by vote: six charter stones in the Elaris square (`CHARTER_STONES_SITE`,
drawn by `buildCharterStones` in `Elaris3DRenderer.ts`), one Cornerstone per
pledge from the Town view's "Charter vote" section while standing among them
(`nearbyCharterStones` shares the Rebuild Elaris prompt). The first charter to
reach 3 (`CHARTER_PLEDGE_TARGET`) opens; others keep their pledges; a charter
filled while an earlier chartered district is unfinished waits for it.
`districtOpensWhen` now takes the state. Sim in `src/simulation/civicBuild.ts`
(`pledgeCharter`, `legacyCharterOrder`) and `elarisFall.ts`
(`isDistrictOpen`, `isCharterVoteOpen`). Checks: `tsc` clean, 1,758 unit
tests (`charterVote.test.ts` new); `districts.spec.ts` (new charter test), `civicBuild.spec.ts` and `restoration.spec.ts` pass on desktop and phone (GPU config). Not played on a phone.

## Shared Elaris districts SP6 — November 23, 2026 (local)

Deployed November 23, 2026 (live entry `index-BNVt4fi7.js`, byte-identical to
`dist`, precached by the service worker); not committed. This deploy also
carries the SP1–SP3 and SP5 work below, so schema 120 is now live: any further
save change needs a new 120→121 step. Save schema 120 / content 92 / world gen 17
(the new `townServices` fields `beaconBlessings` and `saddlebagRanks` come from
`createTownServicesState` in the existing 119→120 migration; validation
accepts them missing so an earlier local 120 save loads). The six remaining
districts are built: Stillwater, Sylvaren, Hollowmarch, Fallowmere, Kestrel
Crossing, Verdant Reach, opening in that order after Ironwatch. Each has a
waystone and two placeholder-named keepers (see the plan's "SP6 as built"
table); every attribute is now for sale (Selene keeps Magic). New counters:
greater stamina and mana potions, Beacon Blessing, Wren's 3-slot guild board,
Pell's cheaper rumours, Hollis's saddlebags; the rest reuse core rows gated on
the keeper's own building (`gateOffers` in `npcServiceModel.ts`).
`WorldScene` now resolves the service overlay's building from the room the
player stands in, so a district keeper's "Back to …" names their own room.
The bigger Phase 6 services (scrolls, Gauntlet, treasure maps, caravans,
expedition slots, lures, Antidote) and the charter vote are not built.
Side effect: the larger precincts move a live field site in about 2–5% of
worlds in these six areas (as SP5 did for its two); commissions still resolve
by site id. Checks: `tsc` clean, 1,752 unit tests (`districts.test.ts` +7),
`districts.spec.ts`, `civicBuild.spec.ts`, `restoration.spec.ts` (desktop +
phone), `commissions.spec.ts` (desktop) and `npc-consequences.spec.ts`
(dev-chrome) pass on the GPU config. Not played on a phone.

## Shared Elaris districts SP5 — November 23, 2026 (local)

Not committed, not deployed. Cinderpost (-3,0, forge) and Ironwatch (0,-3,
armoury) are built as districts beside their refuges: each opens in order
(after the whole core, then after Cinderpost), raises its waystone first (it
then joins waystone travel for everyone), and has two buildings whose new
keepers arrive when they are complete: Dorran (iron tools, repairs, upgrade
ranks), Hesta (Strength, Luck), Brannoc (uncommon armour, Reinforce ranks
+1 protection each, Greater Health Potion), Sefa (Reinforced Pack, Health,
Carry Weight). Unbuilt district buildings are walkable outlines drawn with the
same rising clip as the core. The four keepers are placeholders the user can
rename. Checks: `tsc` clean, 1,745 unit tests (new `districts.test.ts`),
`districts.spec.ts` and `civicBuild.spec.ts` (desktop + phone),
`restoration.spec.ts` and `commissions.spec.ts` (desktop),
`npc-consequences.spec.ts` (dev-chrome) pass on the GPU config. See the plan's
Status for the remaining skill-point gap (SP6).

## Shared Elaris, single player SP1–SP3 — November 23, 2026 (local)

Not committed, not deployed. Plan: `shared-elaris-plan.md` (its Status and
"Single player first" sections). It answers the open "who owns restoration in
a shared world" item of `elaris-rebuilding-plan.md`: after the fall, the civic
ledger (`state.civic`) decides which Elaris buildings stand and where their
residents are; resident chapters stay personal stories whose rebuild step lays
one piece and whose homecoming waits for the finished building.

- **Civic build:** seven core buildings, four stages each. A lay costs the
  stage's material in bulk plus one Cornerstone; 3 lays per survival cycle;
  a filled stage cures until the next cycle. Cornerstone comes from chapter
  steps, commissions, strongboxes, temples, Kael's daily trial and every 25
  raiders. Rising buildings are the restored model clipped by the building's
  existing cut plane; middle stages never rebuild the area.
- **Counters (the user's lists):** Elowen stamina potions + charm, Lyra mana
  potions (Selene keeps Magic, staff, Arcane Study), Garrick common armour +
  health potions, Mara wooden/stone tools (buy, sell, repair), Tavi adds basic
  materials, Orin adds snares, Bram commissions + rumours, Kael trials, drills
  and unlearning. Potions sit on the hotbar.
- **Gap:** skill points, iron repairs, tool upgrades and the pack now wait for
  the Cinderpost and Ironwatch districts (SP5). Do not deploy before SP5.

Save schema 120 / content 92. Checks: `tsc` clean, 1,739 unit tests (new
`civicBuild.test.ts`, `townServices.test.ts`), and on the GPU config
`civicBuild.spec.ts` (desktop + phone), `restoration.spec.ts`,
`commissions.spec.ts` (desktop) and `npc-consequences.spec.ts` (dev-chrome)
pass. Not played on a phone.

## Commissions (Outlands Phase 3) — November 23, 2026 (local)

Deployed November 23, 2026 (live entry `index-H90N6QJe.js`, byte-identical to
`dist`, precached by the service worker); not committed. Waits on the user's
phone playtest. `outlands-and-bases-plan.md` now has a Status
table: Phases 1–2 (sites, salvage, facility levels, tempering, part upgrades)
were already built; Phase 4 is mostly superseded by wearable equipment.

Phase 3 is built as **Commissions** (section 3.0 of the plan lists every
change from the original design). Bram's tavern and any War Table show the
same three offers per site refill: Recover (strongbox → Sealed Satchel →
hand in), Cull (raiders in a named area), and Deliver or Survey on alternate
refills. Reporting at a board is the claim: coins, salvage and standing.
Standing tiers widen the reachable ring. Bram holds 1 active; a War Table
holds 1–3 by level. Compass pip, world-map marker and a one-time "ready" line.

Save schema 119 / content 91. Checks: `tsc` clean, all 1,723 unit tests
(13 new in `tests/unit/commissions.test.ts`), production build, and
`tests/e2e/commissions.spec.ts` (accept and report a Deliver at Bram) passes
on desktop and phone with the GPU config. Not yet played on a phone; balance
numbers in `src/content/commissions.ts` are starting values.

## Deployed, not committed — November 22, 2026 (live `index-LUrQCxrr.js`)

Everything uncommitted in the tree went live together (live entry
`index-LUrQCxrr.js`, byte-identical to `dist`, precached; save schema 118 /
content 90):

- **Magic Phase 1** (`magic-and-tools-plan.md`, Status section): 4-slot rune
  bar + spellbook (📖), Chain Lightning, Flame Nova, Meteor, burn/stun. The new
  spells are granted only through Admin → Known spells until Phase 3 scrolls.
  Waits on the user's phone test.
- Other sessions' pending work: poison mist (`src/three/poisonMist.ts`),
  carried-blueprint register/scrap moved to the workbench path
  (`WorldScene`, `inventoryPanel`, `gameplayHud`), garden guide and
  wow-presentation tweaks.

Checks before deploy: `tsc` clean, 1,710 unit tests pass,
`tests/e2e/area-spells.spec.ts` and `lightning.spec.ts` pass on the GPU
config (dev-chrome). `earthTemple.spec.ts` was updated for the loadout but not
re-run (needs a preview build run).

## Committed and deployed — November 22, 2026

Every "not committed" deploy below (third-person camera, zoom, framing,
facing target, aerial view retired, hill height fix, centered world
messages, realism pass, photo sky, fishing Phase 1) is now in commit
`0c83e4a` on `elemental-temples-earth`. That commit also fixes the
first-person target hint (`[data-target-hint]`), which stretched between its
inline `top` and the skins' `!important` `bottom`; `setFirstPersonLayout`
now sets `bottom: auto !important` inline so the box fits its text. Live
entry `index-DUKAU03E.js`, byte-identical to `dist`, precached by the
service worker.

## Third-person camera — November 22, 2026 (local)

Players can watch their own character (to see outfits and gear): the
"3rd person" button left of Menu (`[data-camera-view-toggle]`, in
`firstPersonHud.ts`) or the V key swaps views; the choice is stored under
`elaris.thirdPerson`. It is a sub-mode of first person: same look drag,
movement, crosshair targeting and HUD. The camera sits straight back from a
pivot just above the head along the look ray (`thirdPersonCameraPosition` in
`firstPersonView.ts`), so the crosshair still runs through the player; it is
rigid to the look (no lag), lifted off the ground when looking up, and pulled
in at once by town buildings/rooms and placed structures behind the player,
easing back out (`thirdPersonClearance` in `Elaris3DRenderer`). Trees fade as
occluders; rooms cut away as in overhead. A standing character no longer turns
its drawn body to the look heading in third person, so the camera can orbit to
the front (sim facing still follows the look). Deployed November 22, 2026
(live entry `index-BgvpCQZB.js`, byte-identical to `dist`, precached); not
committed;
screenshot spec `tmp/fp/bench/third.spec.ts`. Waits on the user's phone test.
Zoom (deployed November 22, 2026, live entry `index-DxeAAjln.js`, byte-identical
to `dist`, precached; not committed): pinch with two fingers on the look pad or scroll
the wheel to set the third-person distance, 1.5–10 tiles (default 3.8),
stored as `elaris.thirdPersonZoom`; a "Camera distance N" readout shows above
the crosshair for 1.4 s. Pinching never turns the view; the finger left
behind resumes the look drag. Zoom applies at once; walls still pull in.
The user is choosing a default by feel. Spec `tmp/fp/bench/zoom.spec.ts`.
Framing (deployed November 22, 2026, live entry `index-h6sf9Elt.js`,
byte-identical to `dist`, precached; not committed): the user asked that the character not cover
the crosshair. The camera is now raised in its own up direction by
zoom × tan 12° (`thirdPersonBoom`), so the top of the head
(`THIRD_PERSON_PIVOT_HEIGHT`, eye + 0.3) always sits 12° below the crosshair
at any zoom and pitch; the view direction is still exactly the look. The wall
check casts five rays (to the lens and ±0.35 tile around it) and also counts
town buildings that are only fading occluders (the Market), since one ray let
the lens sit just under an eave.
Zoom switches views (deployed November 22, 2026 in `index-jLODgzAI.js`; user's request after approving the
framing): the top-right camera button is gone. First person sits at the near
end of the zoom scale: in third person, zooming below 1.5 enters first person;
in first person, a pinch-together or wheel-out past 1.5 × 1.08
(`THIRD_PERSON_ENTER_FACTOR`, no flicker at the threshold) enters third person
(`FirstPersonView.requestZoom`). Pinch and wheel now work in first person too.
The readout announces "First person" / "Third person · N" on a switch. V still
toggles on desktop. Spec `tmp/fp/bench/switch.spec.ts`.

## Third-person targeting by facing — November 22, 2026 (local)

Third person no longer targets through the crosshair. `pickFacingTarget`
(`presentation/crosshairTarget.ts`) picks the candidate closest to where the
character faces: the last way walked (the drawn body holds that heading while
the camera orbits; sim facing before the first step), within a 60° cone,
scored as angle + 4° per tile so dead-ahead beats a nearer thing off to the
side. Reach limits are unchanged. Arrows and spells (`WorldScene.projectileAim`):
first person flies exactly along the look yaw and pitch with no enemy auto-aim
(temple parts near the aim still catch it); third person flies at the faced
target when hittable and in range (raider, creature, resource, damageable
structure), else the nearest threat, else straight ahead of the body. Snare
and fishing use the body heading in third person too. Unit spec
`tests/unit/facingTarget.test.ts`. Deployed November 22, 2026 together with
"Zoom switches views" (live entry `index-jLODgzAI.js`, byte-identical to
`dist`, precached); not committed. Waits on the user's phone test.

## Phone thumb layout — November 22, 2026 (local)

Portrait: Jump stayed at +114px while Action/spell lifted to +140px, so it sat
on the spell button. The cluster now lifts together in `hudLayout.css`
(Action + spell at 140, Jump + first-person Inspect at 220). The Inspect
button (`firstPersonHud.ts`) has its own slot above Action, beside Jump, with a
fixed 72px width so long labels wrap; it used to cover the spell button in
landscape. Landscape touch (`orientation:landscape and pointer:coarse`): the
movement zone (`[data-move-zone]`, `touchControls.ts`) is the full-height left
40% at z 9, under the minimap/HUD; the rest of the canvas is the look pad.
Deployed November 22, 2026 (live entry `index-DCwbVEDn.js`, byte-identical to
`dist`, precached); not committed. Waits on the user's phone test.

## Wilderness hills drew twice as tall — November 22, 2026 (local)

Players walked "through" hills in every wilderness area with a bluff. The
bluff caps were built with the ground mesh's own material; the terrain-relief
patch dressing the caps therefore also bent the ground, whose vertices already
hold the heights, so hills drew at double height while the camera followed the
real height (Iron Crags -2,0 at X 129 Y 98: ground 1.46, drawn ≈2.9). Fix: the
caps get their own `meadowMaterial` (Elaris3DRenderer `buildWorldSteps`), and
`TerrainRelief.dress` never patches a `reliefGround` mesh's material (DEV warns
if one was already patched). Diagnostic Playwright specs: `tmp/fp/bench/`
(hill2, bisect, pick). Deployed November 22, 2026 (live entry
`index-U9J1k3x4.js`, byte-identical to `dist`, precached); not committed.

## Aerial view retired — November 22, 2026 (local)

(Superseded December 13, 2026: the admin toggle below was removed; see
"First person is the standard view" at the top.)

Every player plays in first person. The overhead (aerial) view stays only as
the Admin panel's "Overhead (admin)" toggle, stored under
`elaris.adminViewMode`; the retired player key `elaris.viewMode` is ignored
and removed on load, so no device stays overhead. New features do not need an
overhead design or overhead tests. E2E scenarios that start overhead now seed
the admin key. Deployed November 22, 2026 (live entry `index-DmVwgtKH.js`,
byte-identical to `dist`, precached); not committed.

## Centered, tap-through world messages — November 22, 2026 (local)

Deployed to Firebase Hosting November 22, 2026 from the working tree (live
entry `index-BtXOuHrf.js`, byte-identical to `dist`, precached by the service
worker); **not committed**, and the deploy also carries the uncommitted realism
pass below. The waystone prompt and the area-approach cue left the left-hand
map column (they grew down over the movement pad) and now live in the HUD's
top-center navigation header via `WorldNavigator.attachPromptsTo`. Cards are
compact, translucent and `pointer-events: none`, so taps reach controls under
them; only their buttons catch taps. Each has an × (`data-prompt-dismiss`): the
waystone one re-arms when the player walks away, the area one when its text
changes. Narrow portrait pushes the stack below the minimap
(`[data-world-prompts]` in `hudLayout.css`). Waits on the user's phone test.
The waystone e2e intermittently ends on an unrelated `reading 'isReady'` page
error after the first-person switch.

## Cheap realism pass — November 22, 2026 (local)

Deployed to Firebase Hosting November 22, 2026 from the working tree for the
user's phone test (live entry `index-DSHiPJie.js`, byte-identical to `dist`,
precached by the service worker); **not committed**. Direction: grounded,
Arc Raiders-like mood using only near-free changes, because soft shadows
previously hurt phone performance. `src/three/realismFinish.ts` holds it:
AgX tone mapping (exposure ×1.25 over the atmosphere cues), sun ×1.18 and sky
fill ×0.72, aerial fog patched into the shared fog chunks (eases in from
`Fog.near`, plus low-ground mist; cues still drive near/far), a 30 Hz shadow
map cadence (every frame at or below 30 fps), and texel-snapped shadow
frustum. The output-pass grade in `sceneFinish.ts` gained saturation and a
mid-grey contrast curve to offset AgX. Bench: desktop GPU 1.9–2.2 ms/frame,
unchanged from before; shadow pass ≈0.4 ms, halved on average at 60 fps.
Bench script: `tmp/fp/bench.config.ts`. User approved it on the phone.
Follow-up, deployed in `index-DmVwgtKH.js` with the aerial-view retirement
(not committed): ground-contact shading rides the
terrain-relief patch in `terrainRelief.ts` — lit materials darken sideways
faces within ~1.1 units of local ground (wall bases, posts, trunks, grass,
feet); unlit materials are skipped (they broke water and rings when not).
No measurable frame cost. Unchecked: night, danger and temple lighting.
Photo sky (deployed November 22, 2026 in live entry `index-CMP4ySWb.js`,
byte-identical to `dist`, sky file precached; not committed): the user approved downloading Poly Haven's
CC0 "Kloofendal 48d Partly Cloudy" 1k HDR (1.6 MB) to `public/assets/sky/`
with `CREDITS.txt`. `photoSkyLighting` in `woodlandLighting.ts` loads it after
boot, prefilters once at the same 256 size (no recompiles), scales it to the
generated sky's average brightness (≈1.05) and turns it so its sun matches
`SUN_OFFSET` (≈π). The generated sky stays as the fallback; `.hdr` is now in
the service-worker precache. Deferred: texture sets.

## Fishing Phase 1 — November 22, 2026 (local)

Deployed to Firebase Hosting November 22, 2026 from the verified working tree
(live entry `index-jv0iKTXi.js`, byte-identical to the tested `dist`, and
precached by the live service worker); **not committed**. Plan and later
phases: `fishing-and-cooking-plan.md`. Phase 1 is the go/no-go and waits on the
user's phone playtest before Phase 2 (spots, bait, conditional fish) or 3
(cooking). Resident questlines are unchanged.

Tavi sells a Willow Rod (60 coins, tool kind `rod`, shop-only like the Magic
Staff, repairable at Mara's). With it in hand the action button reads Cast:
the line lands on the first water tile along the aim within 4 tiles, else the
nearest water within 3. After a 4–12 s wait the bobber dips and a flashing
Hook button gives a 1 s window. Then hold Reel (button or E) beside a tension
bar: holding raises tension plus the fish's pull, releasing relaxes it; full
tension snaps the line, 3 s of slack lets it slip. Patterns gentle / steady /
darting / surging are fixed per species; skilled fights take 6–9 s.
Moving, a hit, a crossing or putting the rod away reels in.

Eight fish (`src/content/fish.ts`) by area theme, Silverfall Trout only at
Silverfall. Species, wait and size are a pure hash of seed, bobber tile and
`fishing.castIndex`, which advances only when a hooked fish is landed or lost,
so an early or late hook leaves the same fish waiting. Landing wears the rod 1,
a snap 2. Fish sell at Tavi's market; Bram buys them at +25% (always at least
+1). Codex has a Fish tab with silhouettes, hints, counts and best sizes. Fish
are not storable in boxes yet (like trophies). Synthesised cues in
`src/audio/fishingCues.ts`.

Core: `src/simulation/fishing.ts`, `src/ui/fishingPanel.ts`,
`src/three/fishingLine.ts`, rod mesh `makeRod` in `characterRigs.ts` plus a
first-person rod. Save schema 117 / content 89; the 116 migration adds empty
fish inventory, stacks and weights, the rod's tool balance and a fresh journal.
Tuning constants live in `fishing.ts`, not yet in an Admin balance section.

Validation: typecheck, production build and all 1,671 unit tests pass (13 new
in `tests/unit/fishing.test.ts`). `tests/e2e/fishing.spec.ts` passes on desktop
and Pixel 7 (dev projects): buy, cast, hook, reel, journal, reload. Phone layout
was reviewed from screenshots; actual phone feel is the user's call.

## Wearable equipment and cache finds — November 21, 2026 (local)

Published to Firebase Hosting November 22, 2026 (local) from the verified
working tree; **not committed**. Live HTML, the main game bundle
`index-B6adz0RZ.js`, character bundle `characterRigs-fK705W-z.js` and service
worker match the tested build byte for byte. Both bundles are precached for
the phone update. Hosting: https://elaris-abb6d.web.app.

Six equipment slots (head, chest, gloves, legs, boots, cloak) have 18 fixed,
named pieces, three choices per slot, covering protection, exploration and magic.
`src/content/equipment.ts` owns the definitions and fixed bonuses;
`src/simulation/equipment.ts` owns instances, worn slots, swaps and ground finds.
Menu → Character shows worn slots, total equipment bonuses, spare gear and swap
comparisons. Bag equipment cells open its corresponding Character slot.
Worn pieces use their own slots; spare pieces use one Bag/storage slot each.
Swapping works with a full Bag, removing requires room, and equipping never heals.

All guarded field-site strongboxes guarantee one piece; ordinary crates have a
25% chance. Independent seed/site/container/restock rolls preserve previous
resource/blueprint loot and prevent reload rerolls. Farther sites improve rare
quality odds. Overflow gear stays at the container and can be picked up using
the context button. Gear drops retain their area through travel and reloads.
Spare equipment can be stored, salvaged from destroyed storage, or recovered
from the normal death cache; Safeguard Charms can save it. Worn gear stays on
through defeat. Physical protection reduces physical hits (at least one damage)
and does not protect against fog or storms. Permanent attributes stay separate.

`src/three/playerEquipment.ts` dresses the existing animated joints. Equipment
changes silhouettes, garment colours and cloaks; helmets hide the default hood,
and chest pieces replace the base coat. First-person gloves and sleeves match
the worn gear. The journal still deliberately pauses world presentation until
it closes. No spell unlocks or resident/rebuilding progression were changed.

Save schema 116 / content 88 / world generation 16. Version 115 saves gain empty
equipment fields without changing deaths, quest stages, player property or stats.
Validation rejects unknown, duplicated or incorrectly slotted gear, including
storage, drops and death-cache contents. Equipped maximum vitals survive reload
without reapplying bonuses.

Validation: all 1,658 unit tests pass, including 24 new equipment/physical-hit
checks. The final art adjustments additionally pass 41 equipment/animation
checks. Production typecheck/build and four browser checks pass on desktop and
Pixel 7 viewports: real strongbox search, Bag-to-Character controls, all 18 pieces,
three complete outfits, matching first-person hands, full-Bag ground recovery,
removal and reload. The outfit gallery and phone menu were visually reviewed.
Physical phone feel and balance remain for the user's playtest.

## Personal missions from ghosts in Elaris — November 21, 2026 (local)

Published to Firebase Hosting from the verified working tree (entry
`index-Bwdug3-1.js`); **not committed**. Live HTML, the game-file hash and
the service-worker entry match the tested build.

The user revised permanent personal-quest failure: killed residents disappear
until Elaris falls, then their ghosts offer their existing missions in Elaris
instead of at their outlying refuge. If the fall is already recorded, the ghost
is available immediately. All six rebuilding chapters and Lyra's temple story
remain playable. Conversation destinations, objectives, journal directions,
atlas/minimap/compass and command location checks follow the same resolver in
`src/simulation/npcQuestLocations.ts`. Non-conversation adventures, survivor
boards, recovery sites, materials and challenges keep their authored locations.

The user explicitly chose **stay in Elaris as a ghost after the mission**.
Finishing a ghost chapter restores its building through the same gradual steps,
without resurrection, reopened paid services, forgiveness or duplicate rewards.
Living residents still start at their refuges and return home normally.
Ghosts remain intangible and cannot be attacked. Their conversation hotspots
use the original counter positions, so restored furniture does not block them.
Long ghost conversations scroll within the phone viewport.

Lyra's ghost stays in the old Elaris magic shop and can teach the quest's free
Bolt and continue temple objectives/reports. Paid training and wares remain
closed. A killed Lyra's chapter pauses before the fall; Selene cannot advance
her story from Sylvaren after her death. Orin/Selene retain their own regional
roles and current ghosts; their future ally chapters have not been authored.
Shop-exclusive sales/animal-order milestones still depend on living services.

Save schema 115 / content 87 / world generation 16. The migration only changes
metadata. Existing deaths, anger, partial chapter stages, keepsakes, paid costs,
rewards, spells, restored buildings and player property are preserved. Previous
personal Failed labels were derived, so those chapters resume automatically.

Validation: typecheck, production build and all 1,634 unit tests pass. New checks
play all six complete ghost chapters, Lyra's temple story, pre-fall waiting,
changed destinations, closed stores, repeat actions and a killed mid-chapter
resident migrated from schema 114. Four browser playthroughs pass: the real
Mara fight/anger/fall/full ghost chapter/reload on desktop and Pixel 7 viewport,
plus the existing living Mara and Tavi journeys. The completed ghost journal
and phone presentation were visually checked.

## Killable residents, anger and shop ghosts — November 21, 2026 (local)

Published to Firebase Hosting from the verified working tree (entry
`index-Cb8PdiCK.js`); **not committed**. Live HTML, the game-file SHA-256,
and the service-worker entry match the tested build.

All nine named NPCs can be deliberately attacked through their conversation.
After choosing Attack, ordinary melee, bows and spells can injure that resident;
neutral NPCs remain protected from incidental input. Residents defend themselves
within their shop, and a resident-caused defeat uses the normal player recovery.
Health, hostility and deaths follow unique identities through travel, reloads,
displacement and restoration. No offscreen hostile or area regeneration kills
or replaces them. There is no NPC kill loot or XP loop.

Surviving residents become wary after one killing, angry after two and furious
after three. Their own dialogue and arrival speech change; at three they refuse
trade and training. Their surviving rebuilding chapters still proceed. Dead
residents' unfinished chapters and exclusive trading/animal-order milestones
show Failed and lose their map, pinned-objective and compass markers. Dead
chapters reject worksite/dialogue commands without charges. Completed history,
earned magic, restored buildings, shelter and player property remain.

After the recorded fall, the dead haunt their original shops as pale translucent
ghosts, with quiet room ambience and short conversations. They are intangible,
cannot be attacked, teach, trade or complete quests, and never appear twice at
home and refuge. Orin and Selene keep their regional roles and haunt their own
regional shops. Living Lyra has her own presence beside Selene after the fall,
so Selene's death does not remove Lyra or her chapter. Dead Lyra cannot teach
through Selene. Furious residents also refuse first-spell teaching.

Save schema 114 / content 86 / world generation 16. Existing saves initialize
everyone alive without changing their rebuilding, temple or property progress.
`npcConsequences` stores health/hostility, each death's tick, place, weapon,
order and before/after-fall state, and encountered ghosts. These facts are the
foundation for later scares using in-game history. No outside personal data.

Core modules: `src/simulation/npcConsequences.ts`, `npcCombat.ts`,
`npcPresence.ts`; the shared roster drives room art, collision, conversations
and combat. Physical building restoration is separate from keeper availability.
The agreed behavior is also recorded in `elaris-rebuilding-plan.md`.

Validation: production typecheck/build and all 1,625 unit tests pass; final
Lyra/dialogue changes additionally pass 44 targeted checks. Four browser
playthroughs pass: permanent death/anger/fall/ghost/reload on desktop and Pixel 7
viewport (including first-person combat), plus Mara's and Tavi's complete
existing restoration journeys. Ghost appearance and phone controls were visually
checked. Actual phone feel remains for the user's playtest.

Next proposed work: scares that draw on the player's in-game actions, and
increasingly eerie outer regions. Neither is implemented beyond these ghosts.

## Wilderness geography across the world — November 21, 2026 (local)

Published to Firebase Hosting from the verified working tree (entry
`index-DctNWoJ0.js`); **not committed**. The live page, game-file hash and
service-worker entry match the tested build.

The remaining wilderness has continuous world-space hills and ridges,
broader meandering rivers, additional irregular lakes, smooth water/bank
meshes, reed patches and optional climbable natural bluffs. Marsh/meadow
ledges rise 1.1 blocks; forests/thickets have 2.2-block overlooks; highlands
can have two or three tiers up to 6.6 blocks. Stone steps need no magic.
Terrain, trails and bluffs are deterministic per seed. Hills and water join
across borders, and new north/south trails connect the trade roads with
automatic bridges. Short matching trail mouths link the hero areas and
temple approaches; authored temple gates, Silverfall and town precincts
remain authoritative. The atlas and minimap show the cliff contours.

Core files: `src/content/worldGeography.ts`, `wildernessLandforms.ts`,
`src/three/wildernessArt.ts`, and `src/simulation/wildernessMigration.ts`.
The shader for each water palette is shared across regions, stone steps
use one instanced draw, and geometry/height builds yield in row bands.
The existing gradual resident rebuilding and elemental rewards are unchanged.

Save schema 113 / content 85 / world generation 16 adopt the geography.
Existing houses, storage and ground salvage retain dry, flat plots. Scattered
resources, caches and roaming actors move clear of new water/cliffs while
keeping their IDs, HP, search progress and renewal timers. Player/boat
positions recover to matching nearby terrain when necessary. Inventory,
creatures, completed quests, restoration and Silverfall progress remain.

Validation: typecheck, production build and all 1,616 unit tests pass; eight
desktop/Pixel 7 viewport browser checks pass for Silverfall and the new
wilderness climb, banks, hills, atlas and actual walking area swap. Multi-seed
unit checks cover all 49 regions' seams/trails, all five wilderness biomes'
climbs, world coverage, hill continuity and legacy property preservation.
Physical phone performance remains for the user's playtest.

## Natural Silverfall cliffs and shoreline — November 21, 2026 (local)

Published to Firebase Hosting (entry `index-CbtALdA1.js`) from the verified
working tree; **not committed**. Live HTML, the game file's SHA-256 and the
service worker's entry were verified against `dist` after deployment.

Silverfall's rectangular landforms now have irregular, rounded contours and
faceted rock strata, with low, walkable scree shelves around their feet.
The same optional `TemplePlatform.outline` owns caps, footing, side collision
and embedded-position recovery; rectangular temple floors keep their existing
behavior. The stair mouths and aqueduct joins stay straight and connected.
Follow the lower terrace paving north to Y 110 before turning west.

The lake now has one continuous mesh clipped to a signed bank-distance field,
replacing the overlapping water boxes inside the authored feature. Coves,
sandy/gravel banks, shallow-to-deep colour, soft foam and reed clusters replace
the square shoreline and tile seams. The atlas uses the new contours too.
Geometry helpers are in `src/three/silverfallLandscapeGeometry.ts`.

Save schema 112 / content 84 / world generation 15. The 111 migration preserves
new shoreline construction as flat, dry cutouts, including fractional scree
outlines; bridges and landscaping keep their water. It preserves journal and
shortcut progress, coins, storage and harvested-tree timers. It does not
repopulate the adventure or change resident rebuilding.

Validation: typecheck, production build and all 1,612 unit tests pass. Desktop
and Pixel 7 viewport checks pass the full climb, jump, journal, shortcut,
elevated reload and atlas, plus landscape rendering in both viewports. The
last additional change fixed clipping at fractional scree bounds; its unit
coverage and the landscape browser check pass. Real phone feel remains for
the user's playtest.

## Silverfall Heights surface adventure — November 21, 2026 (local)

Deployed to Firebase Hosting November 21, 2026 (live entry
`index-P9oagxfx.js`), from the verified working tree; **not committed**.
The live game file matches the tested artifact byte for byte, and the live
service worker precaches this entry. One region north of
Elaris (`0,-1`) is now Silverfall Heights. Follow the road out of Elaris's
north gate to the trailhead at X 62, Y 135. Three stone staircases climb
terraces at 2.2, 4.4 and 6.6 blocks. The broken aqueduct has a one-tile jump
at X 87, Y 50–53 and a genuine passage underneath. Missed jumps return to
the last footing; a reload in the gap recovers to its west lip. The waterfall
feeds an authored lake; its flow and spray respect reduced motion. Ruins
overlook the water, with a journal at X 119, Y 66 (120 coins once). Unbar
the surveyor's passage at X 124, Y 48 to save a two-way shortcut between
the ruins and trailhead. This optional route requires no temple spells and
does not advance resident restoration.

Authored solid data in `src/content/silverfall.ts` drives both movement and
`src/three/silverfallArt.ts`; `worldPlatforms` combines the surface adventure
with the existing temple elevation support. Trail guidance works in both
views, with short touch action labels and discovered atlas geography. Clear
weather allows a longer first-person view from the upper terraces; danger
weather retains its usual limits. Ground enemies cannot enter the new solid
terraces. Twelve harvestable trees frame the lower trail.

Save schema 111 / content 83 / world generation 14. The migration preserves
legacy building plots as dry, flat cutouts in the new lake and platforms,
keeps property and storage, and removes generated scenery from the route.
New construction remains available on the shores, with the climb and ruins
reserved. Existing temple and resident progress is preserved.

Validation: production build and all 1,607 unit tests pass. The new desktop
and Pixel 7 viewport browser walkthroughs pass climbing, jumping, journal
discovery, shortcut opening, elevated reload and both shortcut directions;
screenshots cover both views and the atlas. This is desktop GPU testing,
not a physical phone measurement. Browser test: `tests/e2e/silverfall.spec.ts`.

## Sprint on the stick — November 21, 2026 (local)

Deployed with part B below (commit `6524cd0`, live entry `index-DLSfj9GJ.js`).
No Sprint button: the stick sprints from 80% deflection
(`STICK_SPRINT_MAGNITUDE`), Shift toggles sprint on keyboard (Shift no longer
slow-walks; `slow` is now unbound). Emptying the bar sets
`GridMovementState.winded` until stamina reaches `sprintResumeStamina` (25% of
max, at least one second's cost); the SP bar darkens while winded. Phone feel
check pending.

## Seamless borders part B, renderer half — November 21, 2026 (local)

Deployed to hosting from commit `6524cd0` (live entry `index-DLSfj9GJ.js`)
together with Codex's sim side (B1 chasers cross keeping ids, B2 areas keep
resting roamers/guards, `AreaActivationPreview.raiders`). Renderer (`Elaris3DRenderer.ts`): a
walking swap no longer clears raider rigs. `handOverRaiders` shifts carried
chasers' rigs and smoothed positions by one area width with the frame, moves
the area-just-left's resting roamers into that slot's own `raiderRoot`, and
promotes the new area's neighbour rigs to live ones, all by id (no pop, no
duplicates). Each `WorldSlot` draws its preview's saved roamers/guards idle
(`syncSlotRaiders`). Off-map chasers draw where the sim puts them. A rebuild
(teleport, reload, spare not ready) still starts raider rigs fresh.
Check: `tests/perf/raider-crossing.perf.ts` (GPU, perf config, `CROSSING=`)
passes east, west, south and north: rig identity and on-screen position
across the swap, 4 quick back-and-forth crossings, a night-raid wave raider
carried, reload mid-chase draws the chaser at x = −15 px. Typecheck, build
and 1,603 unit tests pass. Open (sim lane): a carried roamer that gives up
is deleted on stepping outside the area and is not returned to its home
snapshot, so it vanishes at the border and its area tops up a fresh one.

## Seamless borders part A — November 21, 2026 (local)

Deployed to hosting from commit `9cb35f3` (live entry `index-BHbrPpQe.js`).
The real neighbouring area is now drawn across a border instead of
stand-ins, so trees, caches and field sites carry across and stay after
crossing. Ground colours blend over 8 tiles each side of a border, ground
noise is world-wide, and sky/fog/light ease within 16 tiles of a border.
Build-ahead starts 40 tiles out. Desktop: worst crossing frame 17 ms, swap
0.8 ms; corners draw ~50% more triangles. Still open: creatures across the
border stand still, the corner diagonal is a stand-in, contact shadows are
current-area only, and part B (raiders carrying across, codex's sim lane)
is not started. Phone check pending. Validation: build and 1,583 unit tests
pass; remaining e2e failures also fail at the previous commit.

## Open world Phase 2 step 3 (first increment) — November 21, 2026 (local)

Deployed to hosting from commit `9f1386d` (live entry `index-Cke5Y9-Y.js`).
Entity visuals (trees, rocks, creatures, pickups) now stream by distance:
built within 56 tiles of the player, released past 72; placed buildings stay
built. Walk-in room interiors build when the player comes within 40 tiles.
Teleport loads are ~30% faster and walking swaps cost ~0.4 ms on desktop.
Ground/terrain chunking was deferred by measurement; follow-ups (shared
creature rig geometry, shared room geometry) are listed in
`open-world-plan.md`. Still to do: phone timings and memory near a border.
Validation: production build and all 1,583 unit tests pass; one e2e test
updated for streaming, remaining e2e failures also fail at the previous
commit.

## Open world Phase 2 step 2 — November 21, 2026 (local)

Deployed to hosting from commit `26b9316` (live entry `index-CqaXOtlN.js`).
Walking across a border no longer shows the travel cover or rebuilds the 3D
world: per-area renderer state lives in a `WorldSlot`, the neighbour is built
ahead in 4 ms slices (`buildWorldSteps`) within 24 tiles of a border, and the
crossing swaps it in (~2 ms on desktop). Teleports keep the full load. Details
and numbers are in `open-world-plan.md`. Next: Phase 2 step 3 (chunk
streaming). Still to do: phone timings and memory near a border.
Validation: production build and all 1,583 unit tests pass; area, town and
travel e2e failures all also fail at the previous commit.

## Open world Phase 2 step 1 — November 21, 2026 (local)

Deployed to hosting from commit `19d7160` (live entry `index-DYX5Vc3T.js`).
Area crossings no longer recompile every shader: scenery lights are
`worldLight()` descriptors copied onto a fixed pool of 4 real lights
(`src/three/pointLightPool.ts`), and the renderer precompiles a new area
against the composer's target (`SceneFinish.compileAsync`) behind the travel
cover, which now waits for the first presented frame. First-visit covers fell
from 3.0–3.6 s to about 1 s on desktop. Next: step 2 (build the destination
ahead and swap) in `open-world-plan.md`. Still to do: phone readings, including
the GPU cost of the 4 always-on pool lights. Validation: production build and
all 1,582 unit tests pass; e2e three-mode/town specs 9/10, the failure
("mirrors the authoritative build-placement ghost") predates this work.

## Smaller download and open world Phase 1 — November 20, 2026 (local)

Deployed to hosting from commit `5eca97c` (live entry `index-ate6iDjX.js`),
for the user's phone test. Three size changes: Quaternius GLB textures are
stored once in `public/assets/3d/shared-textures` and encoded as WebP
(`scripts/share-glb-textures.mjs`, `scripts/webp-shared-textures.py`), and the
meadow ground is painted in code (`src/three/meadowTexture.ts`) instead of a
2.5 MB PNG. The offline precache went from about 29 MB to 10.4 MB. Shared
textures now decode once (117 → 45). Open world Phase 1 draws neighbouring
areas' trees, rocks, plants and settlement exteriors across borders; details,
desktop A/B numbers and remaining gaps are in `open-world-plan.md`. Still to
do: the phone measurement listed there under Phase 0. Validation: production
build and all 1,582 unit tests pass; Playwright e2e not re-run.

## Earth Temple elevation — November 18, 2026 (local)

Earth now uses the main game's courtyard-derived movement and smooth stairs.
The Broken Gallery on the west route has two stone staircases, a raised deck
at 2.2 blocks, and a one-tile, amber-edged jump gap. A missed jump returns to
the last safe footing without health/item/puzzle losses; old saves in the new
gap return to their shrine, and old positions inside new stairs or beneath the
enclosed gallery resume on top. The hub has an optional overlook and a genuine passage beneath it;
overhead view fades that deck while the player is underneath. Both routes use
one authored solid list for collision and rendering. The four-tile Far Sight
chasm still requires its sigil bridge. No Levitation is required or granted.

Save schema 110 / content 82 add the metadata migration and optional projectile
launch height. Shots now originate at the player's elevation; entry, exit and
respawn clear stale vertical motion. Ground plates require grounded feet.
Existing puzzle parts, solved chambers, rewards and supplies are preserved.
Validation: production build and all 1,581 unit tests pass; desktop and Pixel 7
browser checks cover climbing, missed-jump recovery, jumping both directions,
elevated reloads, head clearance and the hub underpass. Committed as 86681f9 and
deployed to hosting November 18, 2026 (live entry index-FlvaXy41.js).
The pending terrain-relief rendering work (terrainRelief.ts) shipped in the same
commit.

## Latest hosting release — November 18, 2026

**Courtyard-style vertical movement in the main game (save schema 108 /
content 80):** real height in the simulation (`src/simulation/verticalMovement.ts`,
`advanceVertical` in `commands.ts`). `player.elevation` / `verticalVelocity` /
`hoverElevation` are optional integer milliblocks (1000 = one block = one
tile); absent means on the ground, so grounded saves are unchanged. Same rules
as the courtyard at 60 Hz: jump velocity 92/tick, gravity 5/tick² (peak ≈ 0.85,
~0.6 s), 6-tick coyote, 8-tick buffer, 0.32 step-up, 1.7 body, head bumps.
Decisions the user made: jumps clear fences/gates (0.75 tall) and 1–2 tile
water; walls (1.1 per block) are never jumpable; wall tops, door lintels,
ceilings and stairs are standable; a jump landing in water returns to the last
safe footing (temple water stays solid). Levitation now hovers 1.8 above its
cast height (over 1-block walls, onto roofs). New **Wood Stairs** (1×4, 8
risers to 2.2, known from level 1 and migrated into every save, quest
"Taking the High Road"); they climb away from the builder (`stairFacing` saved
on placement, ghost shows steps). Hostiles cannot hit feet ≥ 2.0 blocks
(`playerIsHuntable`); wave raiders then attack the structure the player stands
on. Rocks/logs were never obstacles, so there is nothing to hop there. Space
jumps (E is the context action; Space still confirms a placement ghost); the
touch Jump button sits above the spell button. Verified: 1,563 unit tests,
typecheck, and a dev-browser climb (stairs → wall top → roof, jump from the
roof, fall off the edge). Not verified: Playwright e2e, Levitation in browser.
**Roof stairs (schema 109 / content 81):** stairs can stand on a roof when all
four tiles have a ceiling at one shared height (`stairPlacementLevel`; saved as
`stairLevel` in wall blocks, absent = ground). Part-roof or mixed heights are
refused ("Stairs need open ground or one flat roof under every step"). Roof
stairs skip ground/terrain/resource/"standing there" checks, conflict only with
other stairs at the same level, never block the room below, and render and
ghost at roof height. Ground stairs under a ceiling act as a stairwell (you
step up through onto the roof). Roof stairs come down with their roof
(`strandedStairs` / `bringDownStrandedStairs`): demolishing a ceiling under them
refunds the stairs at the usual half rate, Undo in full, and combat (a wall
falls, its ceilings fall) leaves their materials as ground salvage.
Raiders and roofs: ceilings, doors and stairs have no HP, so a player on a roof
makes wave raiders attack the nearest wall within 10 tiles (`raidSupportTarget`)
— when it falls, its ceilings and any stairs on them come down. A player on
stairs is always reachable (hostiles follow you up stairs). The raider
wall-targeting path has no direct unit test yet.

The production build containing **The Broken Courtyard** movement prototype is
deployed to Firebase Hosting project `elaris-abb6d`:
<https://elaris-abb6d.web.app/?movementLab=1>. The world menu also has
"Try the movement courtyard". This separate, unsaved sandbox has stairs, a
raised broken walkway, jumping, an underpass, a Levitation ledge, safe falls,
overhead/first-person views, and touch controls. Jumping/elevation have not been
added to normal worlds or temples, and the sandbox grants no permanent spells.

**Current live build (later on November 18):** entry `/assets/index-DORS9R2i.js`,
rebuilt and deployed from commit `9007f93` (replacing the identical-source
16:42 working-tree build `index-6Krx54BN.js`). Besides the courtyard it includes
**Night Raid ground emergence** (save schema 107 / content 79: staggered
ground warnings, rise animation, stalker flanking, raid detour pathing), Bolt
taught by Lyra (schema 106), and the Earth temple / resident chapter work. The
earlier courtyard-only publish used `index-D_v_WL8c.js`. This whole working tree
was committed afterwards on branch `elemental-temples-earth`, so the commit
matches what is live. Verification at commit time: typecheck clean, 1,556 unit
tests passed (Playwright not re-run). Known minor issue: raiders detouring around
obstacles can pause up to ~0.5 s at each detour waypoint.

The first courtyard publish was verified on a fresh Pixel 7 browser (touch jump,
Levitation, first-person view, no page errors). The development sections below
are older checkpoints; their "not deployed" labels predate these releases.

Updated November 18, 2026. The five other original resident rebuilding chapters
and Claude Code's share of the elemental temples (build order steps 1–4) are
committed and deployed as part of the build above.
Previous deployed release details remain below.

## Agreed direction

Elaris falls and becomes the Ruins of Elaris. Its residents scatter across the
world. The player completes each resident's personal questline to rebuild that
resident's building, reopen their service, and bring them home. Recovery should
be gradual, visible, and saved permanently. Preserve the player's homestead,
creatures, storage, and other property throughout.

The detailed design and remaining checklist are in
[Elaris Fall and Rebuilding Plan](../elaris-rebuilding-plan.md).

## Current development: elemental temples (steps 1–4 of 9)

Design and checklist: [Elemental Temples Plan](../elemental-temples-plan.md). Its
"Build checklist", "How it is built" and "State contract" sections describe the
code. Split of work: Claude Code builds rules, saves and tests in `src/simulation`,
`src/content`, `src/persistence`, `src/config` and `tests`; ChatGPT builds the art
in `src/three`, scene presentation, `public` and UI icons at the same time.

- **Spell locking (save schema 106 / content 78):** new players start without
  spells and learn Bolt on their first conversation with Lyra (including beside
  Selene after the fall), without a level requirement. Existing saves preserve
  prior Lyra meetings and temple rewards.
  The earlier temple migration resets temple spells, with levitation, shield and any
  fireball in flight cleared, and shows "The elemental magic has faded. Lyra
  believes the old temples can restore it." once. Locked runes stay on the rune
  bar dimmed with where they are earned; keys 6–9 count unlocked runes only.
- **Temples:** Earth (3, 3), Fire (-3, -3), Water (-3, 3), Air (3, -3), doors at
  the art anchors. Each interior is an off-map instance area (Earth `64,64`)
  entered through the door; inside is a Sanctuary from fog, raids and storms.
  Death inside loses nothing and wakes you at the last Attunement Shrine.
- **Gates:** Fire seal needs one Fireball of 30+; Water's door is on an island 8
  tiles of deep water past a causeway (Levitation); Air's approach is under
  constant storm rings (Shield). Fire/Water/Air interiors are still sealed.
- **Earth grey version** is playable start to finish: three wings (bow sigils,
  fog maze with vents and a push block, roots/cracked walls/brambles), the
  Central Shaft, the Stone Warden, Fireball (+10 max MP) at the Molten Heart, and
  the way out by burning the thick bramble. Grey placeholder renderers live in
  `src/three/templePlaceholders/`, one file per part type, for ChatGPT to replace.
- **Lyra's chapter** opens at level 4: talk to Lyra (Elaris shop before the fall,
  beside Selene at the Sylvaren Arcanum after), enter Earth, take Fireball, show
  her. Her shop reopening waits for the Air temple.
- **Validation:** all 1,510 unit tests pass (including a scripted full Earth solve
  and the plan's migration cases), the production build passes, and browser
  checks enter the temple and use every Earth puzzle type with real controls.

- **After the first playtest (Nov 18):** no caches in any temple (bring your own masks and
  arrows; a clean full run uses 6 masks and 9 arrows, bring about 10 and 15); any following
  creature can be sent to hold a plate and visibly stays on it until called back; every
  chamber shows its goal and live progress in a banner, controlled doors/bridges show lamps
  and link lines to their inputs, timed sigils show a countdown, and changes are announced.
  Committed on `elemental-temples-earth`; not pushed or deployed.

**Next:** step 5, the user's playtest of Earth (mask counts, timed-sigil windows,
warden timings, phone controls). Then Fire as a grey version (step 6).

## Current development: remaining resident chapters

The user approved Mara’s story and asked to continue with the other characters.
Five independent return chapters are now implemented locally (not yet deployed):

- Tavi, **The Road Home**: recover the market dispatch book, confirm the relief
  convoy at Verdant Reach, return its records, repair the awning, hang the scale.
- Elowen, **A Light for Every Name**: reconnect families through Verdant Reach
  and Fallowmere shelter records, return their replies, repair the chapel, light
  the lamp beside the book of names.
- Garrick, **Something Worth Guarding**: recover the retreat shield, survey the
  evacuation approach, make rack braces at Ironwatch with 3 iron ore, repair the
  armoury, hang the shield.
- Bram, **A Seat Kept Warm**: post invitations at Kestrel and Stillwater, recover
  the old guestbook, bring it to Bram, repair the tavern, reopen the book.
- Kael, **The Courage to Return**: recover trainee replies at Kestrel, earn one
  new companion victory after that recovery, report to Kael, repair the arena,
  raise the trainees’ banner. Earlier victories cannot finish this lesson.

Each chapter starts through its resident’s refuge dialogue. Rebuild Elaris now
has six resident selectors; nearby field objectives and home worksites expose
the same context action as Mara. Journal objectives, quest/map/compass markers,
scaffolding, restored rooms, and services follow independent saved progress.
Residents leave their field counters unattended when they return; message-board
objectives remain available outside those sites. Orin and Selene stay regional
allies. Lyra’s newer magic-shop branch has no return chapter yet. No final town
reunion or townwide immunity has been added.

Save schema 104 / content 76 initialize the five chapters while preserving
Mara’s state, the recorded fall, and player property. Records and keepsakes are
chapter state, safe through defeat/full bags. Stage guards prevent repeat costs,
and overlap checks preserve legacy player construction before a resident returns.
Validation: all 1,476 unit tests, all 14 desktop/phone rebuilding browser
checks, and the production build pass. Browser checks cover Mara’s existing
chapter, first-person worksites, Tavi’s full chapter, and all five residents’
saved returns and reopened services. Journal layouts were visually checked on
desktop and phone. Other active changes to the hotbar/movement may be present in
the shared workspace and are separate from the rebuilding chapters.

## Completed checkpoint

- Current release: Four selectable magic runes sit above the tool hotbar. Keys
  6–9 select Lightning (default), Levitation, Fireball, and Shield; the magic
  button casts the selected spell. Levitation floats one block above ground and
  spends 5 MP/sec until toggled off or MP runs out. Fireball spends all current
  MP for equal impact damage. Shield costs 10 MP and prevents player damage for
  five seconds. Selection, timed effects, and fireball flight are saved.
- Includes pending companion combat: the selected following companion attacks
  the enemy hit by the player, with bond unlocks and second-based cooldowns.
  Creature ability descriptions and the creature panel reflect those attacks.
- Includes taller Elaris service buildings and broken ruin geometry, replacing
  compressed intact building models. Preserve the gradual resident restoration.
- Validation: all 1,449 unit tests and 15 magic/town browser checks pass,
  including desktop/phone rune controls and town visual checks. Production
  build succeeds. Save schema is 103; content version is 75. Existing saves retain their
  state and default to Lightning. See Firebase release history for deployment.

- Previous release: All four player-built door materials are two blocks tall.
  Walls stack above doors, and ceilings attach at their top edge. A doorway
  remains passable beneath raised walls. Placement previews and aiming follow
  door height; demolition and Undo protect supported ceilings and settle walls.
- Blueprint registration away from a Workbench now says: "Blueprints must be
  registered while standing in front of a Workbench" for single and bulk actions.
- Release validation: all 1,427 unit tests pass, desktop and phone door-building
  checks pass, and the production build succeeds. Save schema remains 101 and
  content version remains 74; no migration is needed.
- Previous release: Walls stack vertically with saved block heights. Thatch,
  wood, stone, and metal ceilings attach at wall-block height through continuous
  ceiling chains, with at most 10 tile steps to a supporting wall. Placement,
  preview, material upgrades, undo, demolition, combat salvage, and save loading
  support ceilings. Nearby ceilings cut away in overhead view and remain solid
  overhead in first person. Save schema is 101; content version is 74.
- Pending pursuit changes are included: creatures, roamers, and ruin guards
  maintain a chase while the player remains within their escape distance,
  rather than giving up because they traveled too far from their spawn point.
- Release validation: all 1,424 unit tests pass; desktop and phone building
  checks cover stacked walls and supported ceilings. Production build and live
  deployment verification are recorded with the release.
- Previous release: Magic now increases lightning damage; target damage settings
  for lightning, tools, bow shots, and bare hands multiply damage after stat
  bonuses. Decimal multipliers are saved in fixed-point form. Save schema 99
  preserves existing base damage values and adds neutral multipliers to old saves.
- Includes the pending graphics settings and rendering improvements, area-edge
  continuation, hotbar and building-control updates, refreshed app icons, and
  Elaris magic-shop content. Content version is 73.
- Latest validation: all 1,406 unit tests pass, production build succeeds, and
  all four desktop/phone lightning browser checks pass, including fractional
  admin multipliers applied to object damage.

- Mara's first chapter, A Fire for Elaris, is playable after the fall at level 8.
- Find Mara at Cinderpost Forge in region -3, 0, recover her tool roll from
  the old Elaris forge doorway at X 76, Y 80, bring her 3 iron ore for fittings,
  repair the forge with 12 wood and 8 stone, and install the fittings.
- Mara returns to her restored forge. Smithing and the public workbench reopen;
  Cinderpost becomes unattended. The other Elaris districts remain ruined, and
  townwide immunity does not return.
- The Rebuild Elaris journal, quest stages, dialogue, worksite prompts, compass,
  minimap, world map, and staged world visuals follow the chapter's progress.
- Save schema 94 and content version 72 persist the fall and Mara's stage.
  Old saves migrate without replaying destruction. Quest keepsakes survive
  defeat and full bags. Repeated actions do not charge materials twice.
- The release also includes the crafted woodland journal/interface polish
  already present in the workspace.
- Validation: all 1,312 unit tests pass; the production build succeeds; desktop
  and phone chapter walkthroughs, reloads, reopened services, and first-person
  worksite controls were checked. Save and property-conflict tests pass.

## Continue later

Mara remains the foundation. The five chapters below are now playable in any
order; remaining campaign work includes regional ally chapters and the final
town restoration milestone.

- Tavi: recover shipments and restore the market and trade route.
- Elowen: help survivors and rebuild the chapel.
- Garrick: recover equipment and rebuild the armoury.
- Bram: reconnect displaced residents and reopen the tavern.
- Kael: reunite trainees and restore the arena.
- Orin and Selene remain regional allies in Verdant Reach and Sylvaren; their
  support questlines should preserve those settlements' roles.
- Later campaign work includes foreshadowing, the authored fall/evacuation,
  townwide restoration milestones, the final reunion, and continued reasons to
  visit the regions after residents return.

Generalize Mara's restoration foundation as more residents are added. Keep
quest prerequisites and service dependencies solvable, relocate each named NPC
consistently, and restore individual buildings independently of player level.
Shared-world ownership of restoration remains a future multiplayer decision.

## Release setup

The repository is `JeddoreEnviroshake/elaris`. Firebase Hosting project
`elaris-abb6d` serves `dist` at `https://elaris-abb6d.web.app`.
Use Git history and Firebase release history for the exact release record.

On this Windows environment, Vite's native config loader avoids a parent-folder
access failure. The verified build invocation is
`npm.cmd run build -- C:/Users/jeddo/OneDrive/Desktop/Programs/2d-mmorpg --configLoader native`.
Unit tests use `npm.cmd test -- --configLoader native`. The new browser tests
allow extra loading time for repeated 3D world reloads.
