# Blender buildings: every shop and hall, one at a time

Asked for on December 23, 2026, after the user saw the new Elaris Market and
said "Love it. Write up the plan to do all buildings like this, one at a time."

**State:** Step 0 and all of Part 1, Elaris, are built and live (December 23, 2026).
All three buildings in Verdant Reach are built locally. Next is the Sylvaren
Arcanum. A physical phone check is still outstanding.

## What the player gets

- Every building looks hand-made and says what it is before you read the sign.
- Ruins look like *that* shop after a disaster, not grey walls.
- Rebuilt shops show fresh boards, new tiles and flags, so the town's work shows.
- Each region gets its own building style instead of copies of the Elaris shops.
- Towns draw with far less work per frame.

## What it saves

Draw calls per building, looking at its door on desktop at quality settings.
They include its shadow, door and sign.

| | Today | Goal |
|---|---|---|
| A standing shop | 36 to 51 | 10 or fewer (the Market takes 8 or 9) |
| A ruined shop | 10 to 15 | 6 or fewer (the Market takes 5) |
| All seven Elaris buildings, whole | 242 (about 270 before the Market) | about 70 |
| A finished region of three buildings | 96 to 150 | about 30 |

On the Market, this cut its share of a frame from about 2 ms to 0.3 ms with the
processor slowed four times. Expect similar for the other shops. The two arenas
already draw cheaply, so they gain looks, not speed.

## The buildings

There are 31: 7 in Elaris, 8 older regional ones and 16 district halls. The
order puts the town everyone sees first, then works out by region.

"Draws" and "triangles" are today's cost, standing. "Down" means it can be seen
as a ruin.

### Part 1: Elaris

| # | Building | Draws | Triangles | Down | What makes it itself |
|---|---|---|---|---|---|
| done | Market | 8 (was 36) | 9,578 | yes | Open shop windows, awnings, hoist, brass scales |
| done | Tavern | 8 (was 42 to 48) | 9,556 (was 11,875) | yes | Stone taproom under an overhanging timber floor, lit leaded windows, chimney on the hearth wall, hanging tankard |
| done | Weaponsmith | 10 (was 43) | 7,770 (was 11,000) | yes | Stone smithy, great street hearth and stack with live coals and smoke, iron roof with a smoke vent, sword rack and hanging anvil |
| done | Church | 9 (was 48) | 8,781 (was 14,461) | yes | Buttressed pale stone, blue slate, stained glass with a rose window, bell tower with a shingled spire |
| done | Magic Shop | 9 (was 48) | 9,839 (was 14,895) | yes | Crooked tower in a bent witch's hat, crystal in brass rings, moon window, round windows, glowing foundation runes |
| done | Armoury | 9 (was 42) | 8,581 (was 10,573) | yes | Squat buttressed strong-house with battlements, turret wearing a giant knight's helm, town shield over crossed halberds, suit of armour in a niche |
| done | Arena | 5 (was 10 to 13) | 5,054 (was 2,790) | yes | Stone and board ring round raked sand, striped tents over the corner benches (red against blue), a gate under a giant horned skull |
| done | The street set: two cottages, two terraces, two stalls | 4 (was none of its own) | 6,789 (was 6,816) | yes | Baker's thatched cottage with a lit bread oven, fisher's house under blue slate, greengrocer's stall, trader's wagon, a parasol table and a vine-covered one |

The Tavern goes first because it is closest to the Market, so it shows how fast
the kit really is. The Weaponsmith and Arena have their own building code, so
they need extra care (see Risks).

### Part 2: the regions

Each region is finished before the next starts, so no town is left half old and
half new. The older shop sets the region's style and the two halls follow it.

| # | Region and style | Buildings (draws, triangles) |
|---|---|---|
| 8–10 | **Verdant Reach**, meadow: big barns, thatch, field stone, hay hoists | Farm (9 draws, 6,026 triangles), Stockyards (9, 6,148), Feed Barn (9, 6,502). All three built locally. |
| 11–13 | **Sylvaren**, forest: living timber, slate, coloured glass | Arcanum (49, 13,211), Apothecary (49, 13,211), Lyceum (49, 13,211) |
| 14–16 | **Cinderpost**, quarry: black stone, iron, tall stacks | Forge (36–38, 7,299), Forgeworks (36, 7,299), Proving Hall (43, 9,213) |
| 17–19 | **Ironwatch**, mountain fort: thick walls, battlements, small windows | Armoury (43–44, 9,213), Armour Hall (43, 9,213), Quartermaster (44, 9,213) |
| 20–22 | **Stillwater**, marsh sanctuary: pale arches on piers, reed roofs | Chapel (50, 12,869), Infirmary (49, 12,869), Cloister (51, 12,869) |
| 23–25 | **Fallowmere**, farmland: long timber halls, granary lofts | Tavern (50, 10,215), Guild Hall (49, 10,215), Map Room (49, 10,215) |
| 26–28 | **Kestrel Crossing**, trade road: canvas, wagons, warehouse doors | Market (37–40, 8,895), Outfitters (36, 8,895), Caravanserai (36, 8,895) |
| 29–31 | **Hollowmarch**, marsh arena: dark rails, reed screens, war banners | Arena (10–11, 2,790), Training Yard (43, 9,213), Fencing Hall (43, 9,213) |

**States differ, so not every building needs every part:**

- **Elaris buildings:** whole, ruined, half-built, rebuilt.
- **District halls:** half-built, then whole. They were never ruins, so they need no ruin model.
- **Older regional shops:** six of them can be seen standing or as a ruin, because they close when their Elaris shop is open. The Farm and the Sylvaren Arcanum always stand and need no ruin.

## Step 0: get the kit ready (done)

The sheet gained leaded glass, wood shingle, thatch, slate, sheet iron and cut
stone. Lamp and window glass glow by themselves without lights. Packing saved 27%
of the Market's file, less than the half hoped for. Loading by area is in place
but unproven until the first regional building uses it.

Do this once, before the Tavern.

1. **Commit the Market by itself**, so each later building is one clean change.
2. **More surfaces on the shared sheet.** It is full, and has no wood shingle,
   thatch, slate, sheet iron or cut stone. The rebuilding steps already promise
   some of these ("Roof the forge in iron", "Thatch the roof"), and the models
   should match the words. Make the sheet half as tall again and rebuild the
   Market on it.
3. **Pack the models smaller.** The Market is 1.04 MB in memory and about
   0.3 MB to download. Storing its numbers in smaller types should roughly halve
   the memory. Keep it only if it looks the same.
4. **Load by area.** Today every Blender model loads at the start. Elaris stays
   in the first load; a region's buildings load with the region, including when
   it is built ahead of a walking player. Without this, 30 more buildings would
   slow the first start.
5. **Name models by place, not by type**, so Ironwatch's armoury and Elaris's
   can differ.

## How each building is done

1. **Design:** read its room, sign, keeper and rebuilding steps, and list three
   things that identify it from across the square.
2. **Model** it on `town_kit.py`: whole, distant, and where needed ruin, distant
   ruin and the rebuilt extras. Ruin debris falls with real physics.
3. **Fit** the game's existing walls, doorway, door, sign and room. The street is
   8 cm lower than the floor.
4. **Compare** old and new pictures in the real town, in every state.
5. **Measure** old and new: draws, triangles and frame time, desktop and phone size.
6. **Test:** its own model tests, the full unit suite, the build, and the town
   browser tests.
7. **Commit** that building alone, and update this file and the notes.

**When you look:** after each Elaris building, and after each region of three.
Nothing is deployed until you say so. A good first deploy, and phone test, is
once Elaris is finished, because half a town in each style would look odd.

## Limits for every building

- 10 draws or fewer standing, 6 or fewer ruined.
- No more triangles than the building it replaces, and never over 10,000 whole.
  The distant copy stays under 700.
- Ruins may use up to 4,200 triangles (old ones use about 2,300) and the arenas
  up to 6,000, but only if they measure no slower.
- One material, the shared sheet, no textures of its own, no new real lights.
- Never slower than the old building in any state, on desktop or phone size.
- Doorway and middle of the room clear. Walls, collision, doors, services and
  saves do not change.
- If a model fails to load, the old building appears instead.
- If one cannot meet these, the old art stays and the reason goes in this file.

## Size and time

- **Download:** about 0.3 MB each, so roughly 8 to 9 MB for all 30, on top of
  today's Blender models. Regional halls without a ruin should be smaller. The
  game also saves its models for offline play, so all of them arrive in the
  background on a first visit, even with loading by area. Phone first-load time
  has never been measured; measure it at the Elaris deploy.
- **Claude's time:** an estimate from the Market, about 30 to 60 minutes per
  building including checks, a little more for the Weaponsmith, Church and
  Arena, and less for halls that share a region's style. All of it is roughly 15
  to 25 hours of work, spread over as many sessions as you like.

## Risks

- **Weaponsmith (settled):** its coals, smoke and glow are added in
  `townEntrance.ts`. They are out in the ruin and in a rebuilt forge, and relight
  when Mara returns; `shop-edges` checks it (`CASES=relight`).
- **Arena (settled):** it has its own route, `buildModelledArena`; without its file
  the old ring stands instead. Hollowmarch's arena still uses `buildArena`.
- **Street set (settled):** the old homes and stalls were part of the mesh that
  holds the lamps and benches, so they cost no draws of their own. The new ones
  add 4, with no measurable time. They follow the Tavern and the Market.
- **Towers (settled):** the half-built cut follows the label height in
  `Elaris3DRenderer.ts` (Church 11, Elaris Magic Shop 11.6). Both were checked
  half-built and in third person.
- **Sameness:** a shared kit can make everything look alike. The "three things"
  step and the regional styles are there to stop that.
- **Neighbouring regions:** a town can be seen from across its border. Its
  distant copies must be loaded by then.

## At the end

- Remove the old kit-built shop code once every building is live and
  phone-tested. Then delete only the old kit files nothing else uses; fences,
  paving and decking still come from the same kit.
- Re-measure the whole town and compare it with this file.

Not in this plan: temples, waystones, the purifier and ward, town fences and
gates, player-built houses, and room furniture. Room furniture would be the
natural next plan.

## Your call

The plan uses the default unless you say otherwise.

1. **Regional styles:** each region looks different (default), or every shop of
   a kind matches its Elaris version. Matching would be quicker but duller.
2. **Roof colours:** keep today's colour per shop (default), since they help
   people find their way: green Market, red Tavern, blue Church, purple Magic
   Shop.
3. **Half-built look:** keep the clean cut that rises with each stage (default,
   as in the Market), or model real construction stages: footings, bare frame,
   walls, roof. The second looks much better but adds work and download to all
   23 buildings the town rebuilds.

## Tools

- `assets-src/blender/README.md`, "Elaris shops": how to build and review one.
- `tests/perf/building-census.perf.ts`: draws, materials and triangles for all
  31 buildings, before and after the fall (`AREAS='0,0;1,0'` picks regions).
- `tests/perf/shop-model.perf.ts`: old and new pictures, and frame time.
- `tests/perf/shop-edges.perf.ts`: half-built, distant, third person, performance
  graphics, night, a missing file, and the forge relighting.
