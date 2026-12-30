# Elaris • The 49 landscapes

## Resume here

**Active section is 02 Sylvaren (2,0).** Start with the [survey and route baseline](docs/sylvaren.md), then block out the west approach. 01 Verdant Reach closed on December 30 after the Samsung quest, sustained walk and computer checks. Keep the remaining short delays under 4× CPU slowdown in the [Verdant record](docs/verdant-reach.md) as a baseline for the forest approach. Landscape work and [building replacements](blender-buildings-plan.md) have separate queues.

The goal is to navigate by memory. From the road, see something worth reaching. Up close, discover what happened there. On the way back, recognize the same place from a different angle. Test that with the HUD off. Leave quiet ground around the memorable part.

## Map and order

North is up. Each cell is a 160 × 160 area. Numbers are the work order, independent of player progression. Start along the eastern road, work back through home, then tackle the northern heights, wetlands and trading settlements. Finish the connecting country in short journeys toward the four temples.

| y / x | -3 | -2 | -1 | 0 | +1 | +2 | +3 |
|---|---|---|---|---|---|---|---|
| -3 | 20 Fire | 19 Emberfall | 18 Cinder Shelf | 05 Ironwatch | 23 Rime Ladder | 24 Stormwatch | 25 Air |
| -2 | 17 Ash Orchard | 08 Hollowmarch | 16 Battlefield | 15 Beacon Pass | 22 Kite Downs | 10 Kestrel | 26 Sky Loom |
| -1 | 14 Basalt Steps | 13 Dragonbone | 12 Crystal Hollows | 04 Silverfall | 21 Mistveil | 27 Whispering Woods | 28 Moonpetal |
| 0 | 06 Cinderpost | 11 Ore Road | 03 West Common | 07 Elaris | 01 Verdant | 02 Sylvaren | 29 Glasshouse |
| +1 | 34 Bleached Expanse | 33 Bell Heath | 32 Red Cut | 31 South Road | 30 Applecross | 42 Amberwood | 43 High Apiary |
| +2 | 35 Salt Stair | 36 Sunken Kingdom | 37 Eel Weirs | 41 Lantern Fields | 09 Fallowmere | 44 Kiln Hills | 45 Giant’s Causeway |
| +3 | 40 Water | 39 Choir Shoals | 38 Stillwater | 46 Reed Delta | 47 Clay Beds | 48 Stone Garden | 49 Earth |

## How to read the briefs

Each row describes a proposed walk, a distinctive sight or sound and something to find or revisit. Preserve the ten fixed places in [world.ts](src/content/world.ts) and the four [temple gates](src/content/temples.ts). Other titles are design shorthand. Keep seeded names, ecology, resources and quest references from [describeArea](src/simulation/areas.ts). Fit motifs to real ground, e.g. a flood mark on dry masonry if no lake exists. A new lake, biome, permanent action or altered route needs its own simulation and save tests before it can go live.

Rows are design targets. Existing features mentioned in the walks stay intact. Build the physical experience first. Reuse creatures and weather where possible. Any new interactions below are follow-up work within that section, scoped separately from visual changes. Don't add a quest just to check a box.

## 01–10 • Places people live and the roads home

| # and coordinate | Approach and composition | Close encounter and return |
|---|---|---|
| 01 Verdant Reach (1,0) | White sails rise above spring pasture. A split rail leads past a stream crossing to Orin’s thatch, red Stockyards and teal barn. Leave a window east to the forest. | Follow scattered grain to a slipped belt and an orchard overlook. Help the farm restart the mill. See it turning on the road back from Briarhold. |
| 02 Sylvaren (2,0) | Lower the canopy after the fields. A root tunnel opens into a luminous hollow elder with the Arcanum framed between two trunks. Colour the glass like the leaves. | Trace sap cups to a concealed waterfall. At dusk follow luminous fungi to a study balcony looking back to the meadows. Keep Moonglass Crypt clear. |
| 03 West Common (-1,0) | Leave Elaris through a narrowing line of weathered boundary stones. A lone pollarded oak straddles the fork between pasture and cart ruts. | Find a child's measuring cuts and a broken swing. From its seat watch the skyline of home change with actual resident returns. |
| 04 Silverfall Heights (0,-1) | Preserve the lake, climb and surveyor passage. Frame the falls between dark pines and let the spray give way to a clear view of the terraces. | Find a tripod imprint below the lookout. Line it up with a survey marker across the lake. Frame the reopened shortcut from above, keeping the southern dungeon accessible. |
| 05 Ironwatch (0,-3) | Keep the tested mountain profiles. Set a deep fortress gate between them. Switchbacks reveal one watchtower at a time through windblown snow. | Find a sentry shelter under the stair. Relight signal baskets in sight order. From the top see frost on the Pane and keep the Keeper clue accessible. |
| 06 Cinderpost (-3,0) | Retain Old Cinder Quarry and both ramps. Use the broken hoist as the skyline, iron chains against pale cuts, soot thickening toward the forge. | Follow an empty cable to an overturned ore skip. Later repair a lower lift without erasing the ruined lookout, the Pane clue or Mara’s return conditions. |
| 07 Elaris (0,0) | Frame a modest civic fountain with the market awnings and church spire. Keep the gate axes, Globe Key, ward, purifier and vault paths open. | Before the fall, learn the sound of the square. Afterward leave the basin dry. Restore details only as the corresponding residents return. Preserve ghost chapters and all player property. |
| 08 Hollowmarch (-2,-2) | Dark reeds open onto the exposed ribs of old spectator stands. Half a ring disappears into peat beyond the working arena. Red ties move in the fog. | Follow discarded shields to a lower fighters’ tunnel. Reveal the old seating plan at a sluice. Keep current fights and arena closures independent. |
| 09 Fallowmere (1,2) | Make autumn horizontal. Long gold furrows point to a high granary, with the tavern’s warm windows below. Stone walls step around apple presses. | Find scratched tally boards and a forgotten feast table. Return at dusk for harvest preparations and a view back across lit fields. |
| 10 Kestrel Crossing (2,-2) | Four bramble cuts converge at an inhabited bridge over a stream or dry cleft. Striped stalls crowd its sides. Leave the central wagon lane broad. | Find a toll booth beneath the span. Follow a caravan’s colours down the right branch and recognize the same wagon on its return. |

## 11–20 • Follow the workings west, then climb toward Fire

| # and coordinate | Approach and composition | Close encounter and return |
|---|---|---|
| 11 Ore Road (-2,0) | Twin wheel grooves climb to a timber brake wheel. Cut stone loads grow larger toward Cinderpost. Chain clinks carry from behind a bank. | A snapped harness marks a runaway cart. Follow its crooked track to a spill and a view of the quarry road. |
| 12 Crystal Hollows (-1,-1) | A low lip hides a bowl of blue crystal fans. Keep most faces opaque. One split spire catches the light above the rim. | Find a discarded tuning fork beside three chipped tips. Look back at dawn to see their edges line up like a crown. |
| 13 Dragonbone Valley (-2,-1) | Walk under successive ivory ribs to see a skull half buried in a bank. Wind whistles through its empty teeth. | Slip through the jaw to find a campsite and a sketch made from the opposite ridge. Climb there to see the full spine. |
| 14 Basalt Steps (-3,-1) | A black stair of fractured slabs ends against the Pane. Brush pale dust across the treads. Keep a continuous lower walking route. | A miner’s measuring line ends in frost. Viewed downhill, its companion stakes point toward the ruined hoist. |
| 15 Beacon Pass (0,-2) | North of Silverfall, two snow poles frame a saddle. Above them a collapsed beacon basket hangs from a single post. | Trace an old supply rope to a buried store. Leave a gap for the first distant Ironwatch beacon after it is lit. |
| 16 Forgotten Battlefield (-1,-2) | Grass swallows two ranks of shields. A leaning siege arm points northwest toward the fen. Only the loose banner moves. | Find a field surgeon’s table on the sheltered side. From the siege bed the two retreat routes become legible. |
| 17 Ash Orchard (-3,-2) | Black fruit trees stand in strict rows around a white stone cider press. Grey flakes gather on the west faces. | Follow one strip of green to a sheltered sapling. Looking south through the press frames the last unburnt row. |
| 18 Cinder Shelf (-1,-3) | A shelf of grey scoria divides blowing snow from rust-coloured scree. Place a cracked chimney at the warm end. | Empty thawed boot prints lead behind the flue to a survey camp. At night the cracks show the direction of Emberfall. |
| 19 Emberfall (-2,-3) | Dark shelves break a descending orange seam into steps. Put the safe road on cool glassy ground above it. Use baked colour and sparse drifting sparks. | Find a mould with metal frozen halfway down its channel. From the cooling racks see the temple approach. Keep any damaging flow separate from decoration. |
| 20 Fire Temple (-3,-3) | Frame the Unbanked Forge with slag arches and bellows ribs. Let the last stretch go quiet and leave the seal unmistakable against ash. | A cracked firing stand hints at focused heat. Keep the real Fireball check, door and rounded rim. On exit let the road read clearly through the arches. |

## 21–29 • Climb into the wind and return through the eastern woods

| # and coordinate | Approach and composition | Close encounter and return |
|---|---|---|
| 21 Mistveil Ravine (1,-1) | A sagging rope bridge appears in gaps between misty banks. Give the player a dry lower path and solid predictable bridge footing. | Under the boards, knots mark past crossings. Climb the opposite bank for a view back through the ropes toward Silverfall. |
| 22 Kite Downs (1,-2) | A grassy slope carries a line of tethered cloth birds. Its highest mast leans toward Kestrel. Shadows stay painted on the fabric. | Follow a trailing cord to a child’s repair box. From the mast, match the colours to the merchant road. |
| 23 Rime Ladder (1,-3) | Frozen cascades hang over three narrow terraces. Dark iron ladders trapped in ice mark the old ascent beside a switchback. | Find a tent pitched on the lee side. The top landing exposes a long frost line where the mountain meets the Pane. |
| 24 Stormwatch Plateau (2,-3) | Copper rods stand across a bald crest, all bowed away from one shattered mast. Use existing storm flashes to pick out their tips. | Trace fused sand to a grounded shelter. Watch the windward opening from inside during a storm, without adding a false safe zone. |
| 25 Air Temple (3,-3) | Frame the Storm Crown with suspended slabs and torn streamers. Keep open sky behind the existing ring warnings and the playable strip clear. | Find shield-shaped dents in a lost expedition’s gear. Keep Shield timing and the rim unchanged. On exit the leaning rods point west. |
| 26 Sky Loom (3,-2) | Descend between two immense cloth-drying frames hung with ribbons pulled in the same direction. The Pane cuts off the eastern line. | Find the cut ends of a sky sail and its spool tucked beneath a treadle. From below, gaps in the cloth form a bird. |
| 27 Whispering Woods (2,-1) | Close trunks around a soft needle path. Reveal a fallen tree long enough to walk through, with light at the far end. | Follow notches inside to a concealed resin collector. Stand in the clearing to hear the canopy fall quiet at dusk. |
| 28 Moonpetal Grove (3,-1) | Keep a pale crescent of flowers beneath a leaning silver birch. Its shadow crosses a shallow stone dish. Reserve dark ground around it. | By day, closed buds lead nowhere obvious. At night blue petals trace a return path to a seat overlooking the glass. |
| 29 Glasshouse (3,0) | A broken botanical conservatory leans against the eastern boundary. Bronze ribs and a few opaque painted panes carry the silhouette. | Follow escaped vines back to numbered pots. From the potting bench the largest specimen seems to continue beyond the Pane. Leave its origin open. |

## 30–40 • From the farm road to the drowned coast

| # and coordinate | Approach and composition | Close encounter and return |
|---|---|---|
| 30 Applecross (1,1) | Low orchard alleys fan out below Verdant. A ladder between twin trees frames the road toward Fallowmere. Red fruit replaces spring flowers downhill. | A trail of bruised apples ends at a badger-sized hole beneath the sorting table. Look north between the rows for the return route. |
| 31 South Road (0,1) | Milestones and two roofless toll posts recede from Elaris. An enormous overturned wagon creates a sheltered rest beside the road. | Find a family’s packing list under the axle. From the old toll bench, align the gate posts with the way home and Southwatch. |
| 32 Red Cut (-1,1) | Ochre banks flank a cart-width cutting. A timber chute passes overhead. Bands of exposed clay grow lighter to the west. | Follow drag marks into a potter’s lean-to. A cracked jar gives a framed view back along the cutting. |
| 33 Bell Heath (-2,1) | Purple scrub surrounds a lone bronze bell on a three-legged frame. The old tower has fallen in a straight line to the west. | Follow the stones to a buried stair and the missing clapper. Return in the wind to hear the smaller bells tied beneath it. |
| 34 Bleached Expanse (-3,1) | Flatten the horizon with pale gravel and wind-carved stumps. A stranded boat stands on its keel against the glass. | Look inside for a line of old water marks. Climb the nearest dune to trace the vanished shoreline south. |
| 35 Salt Stair (-3,2) | White evaporation pans descend toward Water. A long wooden rake spans two ledges. Keep a dry zigzag between their lips. | Find a crystallized pair of boots in an empty pan. From the top the dikes outline the old coast. |
| 36 Sunken Kingdom (-2,2) | Crown a flooded or silt-filled street with the exposed top of a clock tower. Roof ridges mark the old lanes. | Follow a row of chimney pots to a palace balcony. Revisit with Levitation where water allows, with a dry alternative for other seeds. |
| 37 Eel Weirs (-1,2) | Woven funnels narrow toward a stilted drying rack. Make reed tips lean with the channel. Leave existing fishing access clear. | A damaged basket and wet tracks lead to an otter den. At dusk a first distant light points the way to Stillwater. |
| 38 Stillwater (-1,3) | Preserve the Lantern Causeway. Add a quiet pool of floating lamps off its main axis, pale arches above and white lilies close to the bank. | Revisit at dusk for the existing Reedlights. Follow reflections to a secluded prayer seat, keeping the chapel and sanctuary routes readable. |
| 39 Choir Shoals (-2,3) | Half-submerged stone pipes stand like organ stops. Give them a shared low breath and keep the stepping route distinct from deep water. | Find a choir bench turned toward the Pane. Sight along its carved grooves to pick out the Water approach. |
| 40 Water Temple (-3,3) | Let the Drowned Choir emerge from an empty band of water. Paired drowned pillars frame the end of the causeway. | A high-water line suggests how far the shore receded. Retain the full Levitation gap, landing, door and lake inside the rim. Check the reverse crossing. |

## 41–49 • Follow the harvest into stone

| # and coordinate | Approach and composition | Close encounter and return |
|---|---|---|
| 41 Lantern Fields (0,2) | Low flax beds give way to poles of drying lantern paper. A turning footpath reveals a round paper shed against the yellow fields. | Compare a rejected lantern with the lights in Stillwater. Return after dusk to see silhouettes through the hanging sheets. |
| 42 Amberwood (2,1) | Copper leaves form a tunnel under interlocked boughs. One pale lightning-split trunk makes a landmark at the fork. | Find amber caught in a tapping cup. Look back from a leaf-filled hollow to see the split trunk framing Sylvaren’s greens. |
| 43 High Apiary (3,1) | Stack straw skeps into small terraces beneath a tall beekeeper’s hood of woven willow. Carry the hum only near the hives. | Follow honey drips to a wax seal press. Look through the hood’s eye slit toward the last orchard row. |
| 44 Kiln Hills (2,2) | Three round brick kilns climb a bank. Only the highest has an intact chimney. Broken coloured tiles mark the path. | Find a failed firing fused to the floor. From the top, match the clay colours to the beds to the south. |
| 45 Giant’s Causeway (3,2) | Hexagonal columns rise from ankle height to a high pipe wall. The main walk follows broad low steps, with a separate optional climb. | Find a column split around a fossil. From the tallest safe landing its spiral repeats in the ground below. |
| 46 Reed Delta (0,3) | Fan channels around a grounded ferry wheel. Boardwalk forks have different handrail patterns. Leave one uninterrupted east–west route. | Find a ferry rope vanishing into frost. Return from Stillwater to recognize its matching mooring knot. |
| 47 Clay Beds (1,3) | Red, ochre and cream terraces curve around a half-excavated clay giant’s hand. Flatten the cart track along the rim. | Follow a thumbprint trail to miniature practice figures. The far bank reveals the scale of the buried work. |
| 48 Stone Garden (2,3) | A family of unfinished guardians stands in increasingly deep beds of gravel. Chisel marks fade toward the oldest face. | Stand on the mason’s abandoned platform. Gaps between shoulders align with Earth. Find one small finished face under the bench. |
| 49 Earth Temple (3,3) | Keep the Buried Kingdom ziggurat intact. Let roots and fractured lintels give way to its strong stepped outline. Respect the curved Pane. | A fallen relief echoes the interior’s cracked walls. Keep the initial spell progression and exit route intact. From the threshold see the line of unfinished guardians. |

## Repeat for each section, one at a time

1. **Survey.** Open a record like [01](docs/verdant-reach.md). Mark the entrances, roads, actual seeds, quests, sites, dungeons, NPCs, player builds, saved clearings and current costs. Walk both directions. Save camera coordinates and before captures before changing runtime code.
2. **Block out the walk.** Aim for one silhouette, three supporting sights, two small finds, a vista and a return cue. Place the landmark where existing fog permits it. Test a quiet stretch and the reveal in both camera modes. Keep essential clues visible without colour, sound or effects. Use the same footprint for collision, slopes, navigation, placement and art.
3. **Make it local.** Replace generic clutter in the same budget. Use Blender for distinctive silhouettes, the shared sheet and baked shading. Keep editable generators, a near and cheap distant mesh, and a fallback. Batch repeated details, cull by distance, avoid extra lights, passes and transparent layers. Reuse the same placement in neighbouring previews. Keep the [art direction](docs/art-direction.md).
4. **Check the story.** Reuse real progress flags. Preserve the [resident returns](elaris-rebuilding-plan.md), shop closures, deaths, holdings, routes and temple prerequisites. If persistence changes, test new, old, reloaded and shared saves, interrupted objectives and idempotent rewards. Skip conflicting scenery before displacing a player's property. No new geography in a save without compatibility tests.
5. **Prove it.** Run the comparisons below, focused unit and browser checks, then the full unit suite and production build. Inspect both views, night, Quality, Performance, missing asset and distant transitions. Check offline caching and cold load. Show a before/after and record any open checks. Keep deployment separate.
6. **Hand off.** Update the active record and top of [continuation notes](docs/continuation-notes.md) after each small milestone, before a costly run and whenever stopping. Record exact files, reproducible commands, results, outstanding failures, first next action and any work already present in the tree. Save durable facts in Markdown since tmp files can disappear. On resume inspect git status and the actual files before rerunning anything. If interrupted mid-step, restart from the last verified step. Advance the pointer only once the current section passes and has been reviewed.

## Performance acceptance

- Compare the same seed, save, route, camera, renderer settings, viewport and GPU on the same build apart from the change. Include a busy approach, stationary close view, fast turn, border in both directions, and a four-area view. Record first load separately from warm travel.
- Run desktop and Pixel 7 viewport, Quality and Performance. Use a consistent CPU throttle for paired stress runs. Alternate old/new order across at least three pairs. Record frame interval and scene CPU median and p95, worst crossing pause, frames above 25 ms, GPU timing if supported, draws, visible triangles, texture and geometry counts, memory after repeated crossings and cold transfer bytes. Compare against the original baseline as well as the last accepted section.
- Target no slowdown. Use repeated unchanged runs to measure noise. If results overlap inconclusively, repeat with longer samples. A reproducible regression in either profile blocks acceptance. Reduce density, merge or replace geometry, simplify distant art or revert the costly part. Never hide cost by changing global fog, resolution or graphics defaults. Recheck affected neighbours after changes.
- A phone viewport measures layout and simulated load. Record physical phone results separately, including sustained travel and heat. Keep any missing hardware validation explicitly pending. A triangle budget or an isolated asset timing alone cannot establish parity.
