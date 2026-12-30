# Elemental Temples Plan

> Historical implementation reference. Follow the [Temple overhaul plan](temple-overhaul-plan.md) for new development. The Buried Kingdom supersedes the Earth layout and reward timing below.

Status: steps 1–4 (spell locking, the puzzle-part system, Lyra's intro, the
outer gates, the Earth Temple grey version), step 6 (the Fire Temple grey
version, 2026-11-29), step 7 (the Water Temple grey version, 2026-12-06) and the
Air Temple grey version with **Gale** and the backtrack secrets in Earth, Fire and Water
(step 8, 2026-12-06) are built. Lyra’s finale (step 9) is live on Firebase Hosting. The
physical-phone playtests and any tuning they identify are pending.
Puzzle design: Claude. Building and art: ChatGPT.

## Goal

Four large temples far from Elaris: **Earth, Fire, Water, Air**. Each one is
a series of puzzles that use what the player already has. At the end the player
earns a spell, and that spell is the key to the next temple. Players should
**see** temples they can't enter yet, know what they're missing, and want to
come back.

## What already exists (build on it, don't duplicate)

| Thing | Where | Behaviour today |
| --- | --- | --- |
| Spells | `src/simulation/magicStatus.ts`, `magicAbilities.ts` | Lightning (default), Levitation, Fireball, Shield. **All four can be selected right now** with keys 6–9 |
| Fireball | `playerArrows.ts` | Uses up all current MP and deals that much damage |
| Levitation | `magicAbilities.ts` | Float one block above the ground or water, costs 5 MP/sec, cast again to land |
| Shield | `magicAbilities.ts` | 10 MP, no damage for 5 seconds |
| Cloth Mask | `config/balance.ts` | Stackable, 5 seconds of fog protection each, costs 4 fiber |
| Poison Fog / Arcane Storm | `content/dangerThreats.ts` | Fog damage ramps up after a 10s grace period. Storm rings land after a 3s warning, and walls block them |
| Bow + arrows | tools | Ranged hits |
| Axe / pick / sickle / sword | tools | Gather and fight |
| Companions | `companionCombat.ts` | A selected companion follows the player and attacks |
| World | `content/world.ts` | 7×7 areas, −3…3. Each area is 160×160 tiles. Elaris is at 0,0 |

## Decisions (change them here)

| Question | Decision | Why |
| --- | --- | --- |
| Which spells are locked behind temples? | **Bolt is learned on the first conversation with Lyra. Fireball, Levitation and Shield move behind temples. Air gives a new fifth spell** | Progression means nothing while all four are free on keys 6–9 |
| Existing saves that already have all four? | **Reset temple spells; keep Bolt only for players who have met Lyra** (decided 2026-11-18). On the migration, `unlockedMagic` starts empty until meeting Lyra (the saved Bolt ID remains `lightning`). Turn off any active Levitation/Shield and any fireball in flight. Show a one-time notice on load: *"The elemental magic has faded. Lyra believes the old temples can restore it."* That notice points to Lyra's intro | Every player goes through the same progression. The notice turns the loss into the story hook instead of making it feel like a bug |
| Order | Earth → Fire → Water → Air. Each gate is hard: you can't enter without the previous spell | You asked for each temple to build on the last |
| Is the temple an outdoor area or an interior? | **An outside shell fills most of the area tile. Going through the door loads a separate interior instance** | Puzzles stay deterministic. Raids, wild creatures and the open-world neighbour ticking stay out. Teleport-style loads are already accepted (open-world-plan.md) |
| World threats inside? | The interior is a **Sanctuary**: no fog/raid/storm cycles. Temples use their own hazards | Puzzles must not depend on what the world clock happens to be doing |
| Dying inside | Respawn at the last **Attunement Shrine** (checkpoint) inside the temple. Solved chambers stay solved, and nothing in the bag is lost | Large temples plus losing progress makes players quit |
| Air's final spell | **Gale** wind-dash, about 5 tiles for 15 MP (decided 2026-11-18, confirmed 2026-12-06) | It opens new paths and the secret room in each earlier temple. A pure damage spell would do neither. The magic plan's Thunderclap is **not** Air's reward: it comes from a scroll or a resident |
| Companions inside | **Yes, fully** (decided 2026-11-18). They follow, fight normally, and can be told to stay on a Pressure Plate | Companions are a big part of the game. Every puzzle must **still be solvable without one**, because some players don't own a companion or theirs gets defeated. Wherever a plate needs holding, also put a Push Block or a second route nearby. Tune bosses with a companion present, but check each boss can be beaten solo at the suggested level |
| Multiplayer | **Solo instance now, co-op added later** (decided 2026-11-18) | Build the temple state per player and keep instance state separate from player progress, so a later shared instance can give each player their own reward without a rewrite |
| Story hook | **Lyra** (the magic shop, which has no return chapter yet) is the temple guide. Her return chapter is the temple arc, and her shop reopens fully after Air | Ties into the Elaris rebuild, so you don't need a new NPC |

## Earth elevation playtest (November 18, 2026)

Earth uses the courtyard-derived main-game jump, gravity, coyote time, input
buffering and smooth stair presentation. The west approach to Far Sight is now
the Broken Gallery: stairs rise to 2.2 blocks, a short amber-edged break requires
a normal jump, and stairs on the far side descend into the existing sigil room.
The hub has an optional raised overlook with a walkable passage beneath it.
Misses recover safely to the last footing; no masks, health, supplies or puzzle
progress are charged. Older saves inside the new geometry remain recoverable.
The large four-tile chasm is still gated by its original arrow sigil and bridge.
Earth remains solvable without Levitation and without a companion; the existing
wings, boss, Fireball reward and restoration progression are retained.

## World placement

The four corners are empty and as far from Elaris as you can get. Each corner
sits next to a region that fits its element:

| Temple | Area | Neighbour | Outside the temple |
| --- | --- | --- | --- |
| Earth | **3, 3** (SE) | Fallowmere (1,2) | Overgrown stepped ziggurat, cliffs, fog seeping out of the cracks |
| Fire | **−3, −3** (NW) | Hollowmarch (−2,−2), Cinderpost (−3,0) | Volcanic caldera with a black-iron gate |
| Water | **−3, 3** (SW) | Stillwater (−1,3) | Temple half-sunk in a deep lake, door out in the middle of the water |
| Air | **3, −3** (NE) | Kestrel Crossing (2,−2) | Spires on a storm-lashed plateau, with arcane storm rings striking all the time |

Each **outer approach** can be reached early and shows what the player is
missing. (This is the "I want to come back" moment.)

- Earth: open, with a fog-filled entry hall. You need masks.
- Fire: the gate is sealed by a **Cold-Iron Seal** that needs a fireball of ≥ 30 damage.
- Water: the door is in the lake. You need to **Levitate** across about 8 tiles of deep water.
- Air: the plateau path runs through constant storm rings. You need **Shield** to walk through.

Every temple door has four empty elemental sockets. Each temple you finish
lights one socket on **every** door, and the world map shows the corner icons.

## The progression chain

```
Start:  bow · arrows · cloth masks · pick/axe/sickle · Bolt (learned from Lyra)
  │
  ▼ EARTH  — "The Choking Deep"     ⟶ reward: FIREBALL     (+ Elemental Heart, Root Sigil)
  ▼ FIRE   — "The Unbanked Forge"   ⟶ reward: LEVITATION   (+ Elemental Heart, Ember Sigil)
  ▼ WATER  — "The Drowned Choir"    ⟶ reward: SHIELD       (+ Elemental Heart, Tide Sigil)
  ▼ AIR    — "The Storm Crown"      ⟶ reward: GALE (new)   (+ Elemental Heart, Crown Sigil)
```

Why each reward fits its element:
- Earth → **Fireball**: magma at the heart of the earth. The player takes it from the molten core.
- Fire → **Levitation**: the final chamber is a huge thermal updraft that lifts the player.
- Water → **Shield**: a pressure bubble. It's what lets you survive the crushing current.
- Air → **Gale**: a short wind-dash (about 5 tiles, 15 MP). It crosses gaps too long to levitate over and pushes through wind walls.

**Elemental Heart:** +10 max MP from each temple. This matters because Fireball
damage = current MP, so every temple makes your fireball permanently stronger.
Players can feel that.

**Sigils** are cosmetic and status rewards (a cloak trim or staff glow, plus a
codex entry). They show other players how far you've got.

## Shared puzzle vocabulary

ChatGPT should build these once, as data-driven parts, and reuse them in every
temple. Each temple combines them differently.

| Part | Solved by | Notes |
| --- | --- | --- |
| **Target Sigil** | Arrow hit | Wall or ceiling glyph. Can stay on (latch) or stay on for N seconds (timed) |
| **Pressure Plate** | Player, companion, or pushed block | Near a plate, the action button reads "Send <name> to hold the plate"; the companion walks onto it and stays (shown standing on it, named in the chamber banner) until "Call <name> back". Always provide a way to hold it without a companion |
| **Push Block** | Walk into it | Moves on a grid, about 1 tile per push |
| **Cracked Wall** | Pick | |
| **Root Barrier** | Axe | |
| **Bramble / Web** | Sickle or burned (fire) | Fire burns it away for good and can spread to neighbouring bramble |
| **Temple Fog** | Cloth Mask, Purifier Vent | **No grace period** and the ramp is fast (about 3s to death). Masks are the only way through |
| **Purifier Vent** | Arrow hit on its valve, or a plate | Clears the fog in one room for N seconds |
| **Brazier** | Fireball or Lightning hit | Lit braziers open doors or light up paths |
| **Conduit Crystal** | Lightning | Carries the bolt down a crystal chain to a far door |
| **Seal Stone** | One hit of ≥ N damage | In practice it needs a Fireball with enough MP. Shows its N |
| **Mana Well** | Stand in it | Refills MP over time. Needed because Fireball/Levitation empty it |
| **Chasm / Lava / Deep Water** | Levitation | Length is limited by the MP budget (5 MP/sec) |
| **Water Level Valve** | Arrow / plate | Raises or lowers a room's water level. Changes which paths are walkable |
| **Current** | Avoid or ride it | Pushes the player along. Stronger while levitating |
| **Wind Vent** | Avoid or ride it | Pushes the player. Gale goes through it |
| **Storm Ring** | Shield, or move out of it | Same telegraph as the Arcane Storm |
| **Attunement Shrine** | Touch | Checkpoint and a free full MP refill |
| **Shortcut Door** | Opens from inside | The way back out after the boss |

## Temple 1 — Earth: "The Choking Deep"

**Teaches:** bow precision, mask management, using tools under time pressure.
**Player kit:** bow, arrows, cloth masks, pick, axe, sickle, Lightning.
**Suggested level:** about 10 (after Mara's chapter at 8).
**Lyra's warning:** *"Bring masks. More than you think. Then more."*

Layout: a descending spiral, with three trial wings around a central fog shaft.

1. **Entry Hall (tutorial).** A fog-filled corridor about 10 seconds long
   (2 masks). Clean-air alcoves are spaced through it. Teaches: put a mask on,
   cross, breathe.
2. **Wing of Far Sight (bow).**
   - A Target Sigil 30+ tiles away across a chasm drops a stone bridge.
   - Three timed sigils (6 seconds each) at different heights. Hit all three
     before the first one resets.
   - A swinging-lantern room. Shoot the rope to drop a counterweight onto a
     plate across the room.
3. **Wing of Held Breath (fog + vents).**
   - A fog maze. Each Purifier Vent valve can only be seen from inside the
     fog, so shooting a valve buys the next stretch of clean air. The player
     plans a route using masks + arrows.
   - **Mask economy:** there are no caches in any temple (decided after the
     first playtest). Players bring their own masks; Lyra's warning is the only
     hint. Wasting masks means leaving for more.
4. **Wing of Roots (tools).**
   - Root barriers (axe) and cracked walls (pick), placed so the order matters:
     the wrong wall floods a corridor with fog.
   - Bramble corridors (sickle) that are slow to clear inside the fog. Teaches
     "this would be faster with fire" (it's a setup for the reward).
5. **Central Shaft (combination).** Climb down through fog, hitting sigils on
   the way down to keep vents open behind you.
6. **Boss — The Stone Warden.** A huge golem. Its back has 3 glowing seams that
   can only be hit with the bow while it's stuck after a charge into a wall.
   Every 20 seconds it slams the floor and fog vents erupt, so you need a mask
   or a clean-air ring. Lightning stuns its small Pebble-mite adds.
7. **Sanctum — Molten Heart.** The player takes **Fireball**. The exit shortcut
   goes **through the bramble walls from wing 4**, which are now burnable.
   Use the new spell straight away.

**Backtrack secret (needs Levitation):** a lava vault under the Central Shaft
holding an earth-themed relic and a blueprint.

## Temple 2 — Fire: "The Unbanked Forge"

**Teaches:** MP management. Fireball spends *everything*, so how much you
charge it matters.
**Player kit:** everything above + Fireball.
**Suggested level:** about 14.
**Gate:** Cold-Iron Seal, ≥ 30 damage.

Layout: a huge forge hall with a lava floor, with walkways and three furnace wings.

1. **Ash Gate.** The seal shows "30". Teaches that Fireball damage = current MP.
   A Mana Well sits right next to it.
2. **Wing of Braziers.**
   - Light 4 braziers from far away. Two of them can only be seen through
     arrow-slits.
   - A "lit order" puzzle: the braziers have to be lit in the order of the
     runes on a mural.
   - Bramble walls that spread fire. Burn one to light a far brazier through the
     chain.
3. **Wing of Measure (MP budgeting).**
   - Seal Stones with both a **minimum and a maximum** ("≥ 40 and ≤ 50": too
     much heat cracks the mechanism and resets it). The player spends MP on
     purpose first, for example on a few Lightning bolts, to land in the window.
   - Two seals far apart with one Mana Well. Plan which one to hit first.
4. **Wing of Cooling.**
   - Lava channels that crust over when water from a valve (arrow) runs over
     them, for 8 seconds. Fireball melts the crust again when you want the
     lava back, for example to drown a pursuing enemy.
5. **Forge Floor (combination).** Push blocks across crusted lava, keep 2
   braziers lit while fire-imp adds put them out, then open the boss seal.
6. **Boss — Cinder Colossus.** An armoured shell that only opens after it
   overheats (light the 3 arena braziers around it). While it's open, hit it
   with a **big** fireball (≥ 60). The player has to get back to the Mana Well
   between cycles. Lightning kills the imps.
7. **Sanctum — The Updraft.** A huge thermal rises from the forge pit, and the
   player rides it up and learns **Levitation**. The exit crosses the lava moat
   from the entry hall by levitating.

**Backtrack secret (needs Shield):** a room of falling slag, survivable only
behind Shield.

## Temple 3 — Water: "The Drowned Choir"

**Teaches:** changing the level itself. The rooms change shape.
**Player kit:** everything above + Levitation.
**Suggested level:** about 18.
**Gate:** levitate across the lake to the door.

Layout: a flooded cathedral with three water levels (High, Mid, Low) controlled
by valves.

1. **Narthex.** One valve. Lowering the water reveals a lower door and floods an
   upper one. Teaches that "a level is a state".
2. **Wing of Tides.**
   - Three valves, one target state. The valves are Target Sigils, so this is
     a bow puzzle across the nave.
   - Floating push blocks that rise and fall with the water. Raise the water
     to float a block onto a plate, then lower it so it stays put.
3. **Wing of Currents.**
   - Levitation over deep currents. Currents push harder while you levitate.
     Levitate *with* a current to cover twice the distance on the same MP.
   - Mana is limited. Wells sit on small islands.
4. **Wing of Echoes (old skills come back).**
   - Underwater braziers. Lower the water, then fireball them before the timed
     re-flood.
   - A fog-filled flooded crypt, so masks come back.
5. **The Drowned Nave (combination).** Every valve, current, and levitation gap
   at once, set up as one route through the cathedral.
6. **Boss — The Tide Serpent.** It circles the nave beneath the water. Lower the
   water to strand it, then hit its exposed gills with bow + fireball. It floods
   the room every phase, so the player levitates and dodges water-jets.
7. **Sanctum — The Pressure Bell.** The player stands inside a crushing column
   of water and the bell grants **Shield**. The exit runs through a crushing
   current that would kill an unshielded player.

**Backtrack secret (needs Gale):** a wind-sealed choir loft.

## Temple 4 — Air: "The Storm Crown"

**Teaches:** everything together, in moving air, with a 3D route upwards.
**Player kit:** everything above + Shield.
**Suggested level:** about 22.
**Gate:** walk the plateau path through constant storm rings using Shield.

Layout: vertical. Floating platforms around a hollow spire, climbing to the crown.

1. **Storm Stair.** Storm rings on a fixed rhythm. Time a 10 MP Shield (5
   seconds) to cover the unavoidable overlap.
2. **Wing of Winds.**
   - Wind vents that push you off platforms. Levitating while a vent pushes you
     carries you across a gap.
   - Conduit Crystal chains on separate platforms. Lightning has to jump
     between crystals in the right order.
3. **Wing of Thresholds (MP pressure).**
   - Gaps that need Levitation + Shield together (a storm ring over a chasm).
     MP is the real puzzle.
   - Fireball seals sitting inside storm rings.
4. **Wing of the Four (review).** One room for each earlier temple, harder:
   a fog vent maze, a seal window, a valve room, and a storm field. Each room
   relights one socket on the summit door.
5. **Boss — The Storm Sovereign.** Three phases:
   - Phase 1: storm rings + lightning conduits (Shield, Lightning).
   - Phase 2: the arena breaks into floating islands (Levitation, wind vents).
   - Phase 3: it pulls fog from its earth "lung" and braziers light around it
     (masks + Fireball), and the weak point needs a bow hit while it's stuck.
6. **Crown — Gale.** The player learns **Gale**. All four door sockets light up.
   Lyra comes back to Elaris and her shop reopens with elemental stock.

## Why players will want to keep going

1. **Visible gates.** Every temple's outside can be found early, and each one
   shows exactly what's missing.
2. **New spells feel instantly useful.** Each temple's exit route needs the spell
   you just earned (bramble → fire, moat → levitate, current → shield).
3. **Backtrack secrets.** Every temple has one room that needs a *later* spell.
   That's a reason to go back with something new to use.
4. **Fireball grows.** +10 max MP from each temple = a stronger fireball you can
   measure.
5. **Visible status.** Sigils on the character, socket lights on the doors,
   corner icons on the world map.
6. **Elaris payoff.** Lyra's chapter is the temple arc, and her shop restoring is
   the finale.
7. **Combat outside the temples.** Each spell changes the world outside too
   (fireball the bramble around ruins, levitate across rivers, shield through
   storms). Temple rewards aren't only for temples.

## Tuning targets

| | Earth | Fire | Water | Air |
| --- | --- | --- | --- | --- |
| First-time play length | 25–35 min | 30–40 | 35–45 | 40–55 |
| Attunement Shrines | 4 | 4 | 5 | 5 |
| Max MP at entry (if the base is 50) | 50 | 60 | 70 | 80 |
| Main resource pressure | masks | MP windows | MP + water timing | MP + everything |

Every chamber should be solvable with the **minimum** max MP for that temple.
Extra MP only makes things more forgiving.

## Notes for ChatGPT's build

- **State:** save per temple: `{ discovered, entered, solvedChambers[], lastShrine, bossDefeated, rewardClaimed, secretClaimed }`. Spell unlocks go in a separate `unlockedMagic` set. `selectedMagic` falls back to Lightning if what was selected is locked. Bump save schema/content version as usual. Add migration tests: an old save that had Fireball selected, was mid-levitation, or had Shield active loads with Lightning only, nothing timed is still running, and the fade notice shows exactly once.
- **Rune bar:** locked runes show a silhouette + "Earned at the Earth Temple", not a blank space. Keys 6–9 skip locked runes.
- **Puzzle parts** (table above) should be data plus small state machines, not one-off code per room. Unit test each part (fog with no grace period, seal min/max window, valve water-level states, current push while levitating).
- **Interiors:** check `content/interiors.ts` before inventing a new instance system.
- **Order of building:** (1) spell locking + Lyra intro + world-map corners, (2) the puzzle parts, (3) Earth complete, end to end, and playtest it, (4) Fire, (5) Water, (6) Air + Gale. Ship Earth before the others so the vocabulary gets tested.
- **Phone:** levitation over long gaps and timed sigils must work on phone controls. Check the time windows on the phone build.

## Who builds what

**The rule:** Claude Code builds the rules: what the game *does*, saves and
tests. ChatGPT builds what the player *sees*. Claude puts each temple in first
as a plain grey version (simple coloured boxes) that can be played. ChatGPT
then dresses it, without changing any puzzle positions or timings.

| Owner | Folders | Covers |
| --- | --- | --- |
| Claude Code | `src/simulation`, `src/content`, `src/persistence`, `src/config`, `tests` | Spell locking + migration, puzzle parts as state machines, chamber layouts as data, checkpoints, boss behaviour, gate checks, Gale logic, Lyra's chapter (quests/dialogue), balance numbers, unit tests |
| ChatGPT | `src/three`, `src/scenes` presentation, `public` art, `src/ui` icons | Temple exteriors, interior art kits, puzzle-part models + animations, boss models + animations, spell VFX (incl. Gale), rune silhouettes, sigil cosmetics, door sockets, world-map icons, lighting/fog look |
| Shared handoff | One placeholder renderer file per part type, created by Claude and replaced by ChatGPT | The contract is the part's state (for example `brazier: lit/unlit`, `valve: high/mid/low`). ChatGPT renders those states and doesn't add new rules |

Never have both editing the same files at the same time.

## Build order

| # | Claude Code | ChatGPT (can run at the same time) |
| --- | --- | --- |
| 1 | Spell locking, the Lightning reset migration, the fade notice, locked runes on the rune bar | Four **temple exteriors** on the map corners. These are pure art with no dependencies, so start here |
| 2 | Puzzle-part system + tests, the temple interior instance, shrines/checkpoints, per-player temple state | Locked-rune silhouettes, sigil icons, door sockets, world-map corner icons |
| 3 | Lyra's intro chapter + the outer gate checks (seal, lake crossing, storm path) | **Earth art kit**: walls, fog, sigils, vents, brambles |
| 4 | **Earth** as a playable grey version, end to end, plus the Stone Warden behaviour | Dresses Earth once Claude's grey version is in. Stone Warden model + animations, Fireball reward VFX |
| 5 | **Playtest Earth** and tune the mask counts and timings. Fix rules before more temples get built | Polish passes from the playtest |
| 6 | Fire as a grey version (seal min/max windows, lava crusting) | Fire art kit, then dress it. Cinder Colossus, updraft VFX |
| 7 | Water as a grey version (water levels, currents) | Water art kit, then dress it. Tide Serpent, Shield bubble VFX |
| 8 | Air as a grey version + the **Gale** spell + the secret rooms in Earth/Fire/Water | Air art kit, then dress it. Storm Sovereign, Gale VFX |
| 9 | Finale: Lyra's shop reopens, final balance pass, phone checks | Sigil cosmetics, shop restoration art, final lighting pass |

**Why this order:** ChatGPT's exteriors (step 1) don't depend on anything, so
both start on day one. After that, **for each temple Claude's grey version lands
before ChatGPT dresses it.** Art built around a room that later changes size
gets thrown away. Earth is playtested on its own (step 5) so the shared puzzle
parts are proven before three more temples are built on them.

## Build checklist

| # | Claude Code | Status |
| --- | --- | --- |
| 1 | Spell locking (`unlockedMagic`, Lightning only for new saves), v105 migration to Lightning only (levitation, shield and fireballs in flight cleared), one-time fade notice, locked runes on the rune bar, keys 6–9 skip locked runes, Lightning fallback | ✅ built, unit + browser tested |
| 2 | Puzzle-part system (23 part kinds as data + state machines, unit tested), temple interior instance, Attunement Shrines, per-player progress separate from instance state, Sanctuary | ✅ built, unit tested |
| 3 | Lyra's intro chapter, four temple placements, outer gates (Fire seal ≥ 30, Water lake + Levitation, Air storm + Shield) | ✅ built, unit tested |
| 4 | Earth grey version start to finish, Stone Warden, Fireball reward, exit through the burnable bramble | ✅ built; full solve unit-tested, every puzzle type driven with real controls in the browser |
| 5 | Playtest Earth; tune mask counts and timings | ⏳ needs the user (phone playtest script) |
| 6 | Fire grey version start to finish, Cinder Colossus, Levitation reward, exit over the lava moat | ✅ built 2026-11-29; full solo solve unit-tested at 40 max MP, rendered in the browser; waits on a playtest |
| 7 | Water grey version start to finish, Tide Serpent, Shield reward, exit through the crushing current | ✅ built 2026-12-06; full solo solve unit-tested at 50 max MP, rendered in the browser; waits on a playtest |
| 8 | Air grey version start to finish, Storm Sovereign, Gale reward, exit through the wind walls | ✅ built 2026-12-06; full solo solve unit-tested at 60 max MP, rendered in the browser; waits on a playtest |
| 8b | Backtrack secrets (Earth lava vault: Levitation; Fire slag gallery: Shield; Water choir loft: Gale) | ✅ built 2026-12-06; each unit-tested both ways (fails without the spell, works with it), rendered in the browser |
| 9 | Finale | Deployed 2026-12-07. Report Gale, finish the civic Magic Shop, and welcome Lyra home to open her elemental stock. Physical-phone balance checks pending. |

### Lyra’s finale (step 9)

Report Gale to Lyra wherever she is. After Elaris falls, finish the four
existing civic stages at the Magic Shop. Lyra relocates as soon as the shop
stands, and the final conversation there activates Greater Mana Potions,
Arcane Dust, and Glass Lenses at her counter. The three relics remain optional.
The rebuilt shop displays the four temple sigils. If Lyra died, her ghost
dedicates the shop and trade stays closed. Schema 144 / content 114 preserves
the original chapter indices, so a save that already reported Gale starts at
the worksite objective and keeps any civic progress.

### How it is built (for whoever continues)

- **Spells:** `src/simulation/magicStatus.ts` (`unlockedMagic`, `selectMagic`, `unlockMagic`,
  `magicForRuneKey`). Save schema **105**, content version **77**. Migration 104→105 is in
  `src/persistence/migrations.ts`; the notice text is `MAGIC_FADE_NOTICE` in `simulation/temples.ts`.
- **Temples:** data in `src/content/temples.ts` (definitions, progress and instance types),
  `src/content/templeParts.ts` (vocabulary and state contract), `src/content/earthTemple.ts`
  (Earth layout as rectangles and parts). Rules in `src/simulation/templeParts.ts` (pure state
  machines), `src/simulation/temples.ts` (instance, ticks, hits, interactions, gates, respawn,
  Lyra), `src/simulation/stoneWarden.ts`, and `src/simulation/templeTerrain.ts` (walls, chasms,
  the Water lake mask, the dry plaza in front of each door).
- **Instance:** each temple interior is an off-map area (Earth `64,64`, Fire `66,64`, Water
  `68,64`, Air `70,64`). Entering saves the outside area and teleports in; leaving restores it.
  Walls are terrain, so collision and the terrain renderer need no special case.
- **Sanctuary:** no world fog damage, raid wave, roamers or storm inside an instance.
- **Aim assist:** keyboard directions in the overhead view are camera-relative (the fixed
  20° yaw) and phone sticks are coarse, so a bow shot, bolt or fireball within 30° of a
  suitable temple target (sigil, valve, unlit brazier, seal, bramble, the stunned warden, the
  Fire seal) snaps to it, never through a wall or closed barrier
  (`templeAimAssist` in `simulation/temples.ts`). A selected enemy still wins.
- **Death inside:** nothing is lost. The respawn screen offers only the last Attunement Shrine
  (or the entrance). The boss and its adds reset; solved chambers stay solved.
- **Co-op later:** `TempleProgress` (per player: solved chambers, last shrine, boss, reward)
  is separate from `TempleInstanceState` (parts, boss, clocks). A shared instance would keep
  one instance and run `claimTempleReward` per player.
- **Lyra:** before Elaris falls she is in her magic shop. After it she studies beside Selene at
  the Sylvaren Arcanum (region 2, 0), so her conversation runs through Selene's counter there.
  The chapter opens at level 4 (or once started) so a new character's journal still starts
  with the basics. Steps: talk → enter Earth → take Fireball → show Lyra. Fire, Water and Air
  steps get appended in `src/content/lyraTempleChapter.ts`.
- **Gates:** Fire: a fireball of at least 30 into the Cold-Iron Seal at the door (less shows
  "N of 30"). Water: deep water of radius 65 around (80, 80), with a dry causeway from the
  south shore that stops **8 tiles** short of the threshold island (x 73–87, y 108–116);
  Levitation is required. Air: within 14 tiles of the door a storm ring is telegraphed under
  the player every 0.5 s and lands 0.75 s later for 34 damage; Shield blocks it and the door
  needs Shield up. Fire, Water and Air interiors say "the inner door is still sealed" until
  steps 6–8.

### Earth grey version: deviations and tuning notes for the playtest

- **Bow range.** The bow carries about 6–7 tiles, so the "30+ tiles" far sigil is 5 tiles
  across a 4-tile chasm. A longer shot needs a bow range change first.
- **No caches.** No temple gives masks, arrows or any other supply (decided after the
  first playtest). Mana Wells and the Attunement Shrine MP refill stay: they are puzzle
  mechanics. Entering a temple tells the player what they carry.
- **Masks and arrows for Earth.** Entry Hall: a 5-tile first breath of fog, clean air, then
  20 tiles with a side alcove, one mask at a steady walk. Bramble fog in the Roots is 8 tiles.
  A full solo run walked tile by tile in `tests/unit/temples.test.ts` uses **6 masks and
  9 arrows** with no wasted shots; a first-time player should bring about **10 masks and 15
  arrows** (misses, slower brambles with a wooden sickle, more Warden slams). Temple fog has
  no grace period and kills from full health in 3 s (`TEMPLE_FOG_TICKS_TO_DEATH`).
- **Stone Warden.** Idle 1 s → windup 1.2 s (turns to face you, locks for the last 0.3 s) →
  charge at 15 tiles/s → stunned 4 s against a wall. One arrow per stun cracks a seam; three
  seams win. A charge that reaches you deals 34. Slam every 20 s: 2 s telegraph, then 6 s of
  arena fog with three clean-air rings, and two Pebble-mites (4 HP, at most four alive;
  Lightning stuns them for 3 s).
- **Plates.** Far Sight's plate is held by the counterweight (shoot the rope) or a companion;
  Held Breath's vent plate by the push block or a companion, and that valve also takes an arrow.
  Any creature following the player can hold a plate (it no longer needs to be the chosen
  battle companion); the player does not have to stand on the plate to send it.
- **Readability (after the first playtest).** Each chamber has a goal and progress shown in a
  banner while you stand in it ("Three Eyes · 1 / 3 sigils lit · first fades in 4 s", masks and
  arrows left). In the world, every controlled door, bridge, plate or vent has one lamp per
  input above it and a line from each nearby input, gold while that input is on; a lowered
  bridge's deck is outlined until it drops; timed sigils carry a shrinking bar. Changes are
  said on the HUD ("The Door of Three Eyes opens", "A sigil fades (1 / 3 sigils lit)").
  The Entry Hall's first short fog stretch is the safe introduction to temple fog; the single
  far sigil introduces bow targets before the timed room.
- **Roots.** The pale cracked wall is the decoy: breaking it floods the corridor beyond with
  fog. Masks still get you through, so it is never a soft lock.
- **Exit.** After Fireball, the thick bramble on the sanctum shortcut only burns, and the fire
  spreads through all six tiles. The shortcut door to the vestibule opens from the hub side only.

### Fire grey version (step 6): how it plays and what changed from the design

- **Budget.** Every number is solvable at the lowest max MP a player can bring: 30 to start +
  10 from Earth's Elemental Heart = **40**. Bolt costs 2 MP and reaches 3 tiles; Fireball
  reaches 3 tiles and deals exactly the MP it spends; the bow carries about 6 tiles. The
  plan's "≥ 40 and ≤ 50" and "≥ 60" became 20–26 and 30 to fit that budget.
- **Route.** Vestibule (Ash Seal 30, Mana Well) → Ash Walk → Forge Hall (shrine, well, lava
  pit) → three wings, each ending at a furnace → Forge Floor (crust a lane, Forge Seal 30) →
  antechamber (shrine, well) → arena → sanctum → the Long Flue down the east side → levitate
  over the lava moat into the vestibule. Layout: `src/content/fireTemple.ts`.
- **Wing of Braziers.** Four braziers, two in alcoves beyond lava slits in the west wall (Bolt
  passes over lava, not through walls). The mural row (Ember, Ash, Flame) uses the new brazier
  `sequence`: one lit out of order puts the whole row out. The chain: a furnace no spell can
  reach sits at the end of a ledge of fire-only brambles across a lava strip; a bramble burning
  out beside a brazier lights it (new rule).
- **Wing of Measure.** Window seal 20–26 (too much heat cracks it and resets it; come down with
  Bolts or back up on regeneration), then a low seal 8–12 and a high seal 36+ with one well.
  The HUD status shows "MP N (a Fireball now deals N)" in every room with an unbroken seal.
- **Wing of Cooling.** Cooling valves are timed sigils (8 s); a bridge with `latch: false` is a
  crust that holds only while its valve does. A fall from melting crust returns you to the bank
  you stepped off (crust tiles never become the safe footing), with no damage. The block room:
  crust the lane, push the block across onto the plate; a block left on lava sinks and slides
  back out of its chute.
- **Fire imps** were planned for the Forge Floor; they only appear in the boss fight.
- **Cinder Colossus** (`simulation/cinderColossus.ts`): armoured, plods after you at 1.25
  tiles/s, touching it burns 20 (once a second). Every 5 s a slag ring is telegraphed under you
  and lands 1.25 s later for 18. Light the three arena braziers to overheat it: the shell opens
  for 10 s and a Fireball of 30+ cracks the core. A crack or the shell closing quenches the
  braziers and looses two ember imps (max four, Bolt stuns them); an imp reaching a lit brazier
  while the shell is closed smothers it. Three cracks. The scripted solo run ends with
  82/100 HP and 6 arrows used.
- **Backtrack secret (needs Shield):** built in step 8b; see "Backtrack secrets" after the Air section.
- **Re-entry.** Solved rooms stay solved, but crusts are mechanisms: crossing the Forge Floor
  again means shooting its valve again.

### Water grey version (step 7): how it plays and what changed from the design

- **Budget.** The lowest max MP a player can bring is **50** (30 + 10 from each earlier
  heart). Walking and levitating both move 6 tiles/s; Levitation costs 5 MP/s; Shield costs 10
  MP for 5 s. Layout: `src/content/waterTemple.ts`; door (80, 112) on the lake island.
- **Water rules** (`TempleWaterFloor` in `content/templeParts.ts`, logic in
  `simulation/templeParts.ts` + `simulation/temples.ts`). A valve steps high → mid → low →
  high, one level per arrow. `resetTicks` makes it a self-refilling sluice; `solvedLevel` is
  where it sits once its chamber is solved. Conditions gain `valve=level` (exactly) and
  `valve@level` (at least; float gates). Each water floor has a valve and a floor level:
  - **passage**: dry at or below its level; flooded it is solid to everyone and every
    projectile, levitating or not. This is what stops Levitation trivialising the temple (a
    unit test flies at every gate and passage).
  - **pool**: flooded it is deep water; Levitation crosses it, and braziers in it are doused
    and cannot be lit.
  - **pontoon**: a float in a chasm shaft. At or above its level it is walkable; below, it
    sinks into a pit. A block on it rides it down; a plate under it is pressed only while sunk.
  - Rising water returns you to the last safe tile, unhurt. Water tiles and non-latch gate
    tiles are never safe footing.
- **Currents** push after your own move (through collision), doubled while levitating, so
  levitating upstream only hangs in place. A `crushing` current also deals HP per second unless
  Shield is up.
- **Route.** Flooded Porch → Narthex (valve, a passage to the Tide Sigil only dry at low, a
  float gate only up at high) → the Cloister hub → three wings, each ending at a Choir Stone →
  the Drowned Nave → the serpent → the Pressure Bell → the Way Out.
- **Wing of Tides.** Three cisterns, each valve in a niche before its cistern, each with its
  own mark (east tunnel = mid, middle float gate ≥ high, west tunnel = low); all three on their
  marks open the Door of Tides. **Floating blocks became pontoons**: raise the water to float the
  shaft, push the block onto it, lower the water and it rides down onto the plate.
- **Wing of Currents.** The Long Reach: 70 tiles of water, a north lane and a south lane. Riding
  the current costs about 17 MP. The Eddies: islands between chasms, three currents, a well.
- **Wing of Echoes.** A pool of three braziers on a sluice that refills after 10 s: drain it,
  Fireball all three. Then a crypt passage under fog, dry only at low (masks come back).
- **Drowned Nave.** One more sluice (10 s), a passage dry at mid, and an east current over open
  water to the antechamber (shrine, well).
- **Tide Serpent** (`simulation/tideSerpent.ts`). Submerged it is invulnerable, swims the basin
  circuit and spits a water-jet under you every 4 s (1.25 s telegraph, 16 damage). An arrow at
  the arena sluice drains the basin for 12 s and strands it: it thrashes (2.5-tile ring, 1 s
  telegraph, 20 damage), an arrow opens its gill, and a Fireball of 20+ wounds it. Each wound
  floods the basin again. Three wounds. The plan's "it floods the room every phase" is the
  sluice refilling; there is no forced levitation. The scripted solo run used 25 arrows and 2
  masks and ended at full HP.
- **Sanctum and exit.** The Pressure Bell grants Shield. The Bell Door opens onto a 30-tile
  crushing current (120 HP/s) running west: cast Shield and ride it. The Way Out drops down the
  west side to a one-way door into the echo corridor.
- **Backtrack secret (needs Gale):** built in step 8b; see "Backtrack secrets" after the Air section.
- **Re-entry.** Solved chambers keep their valves at `solvedLevel`; the sluices are mechanisms
  and refill as always.

### Air grey version (step 8): how it plays and what changed from the design

- **Budget.** The lowest max MP a player can bring is **60**. Layout: `src/content/airTemple.ts`;
  door (80, 132) in area 3,-3, instance 70,64. The door storm only lets you in with Shield up.
- **Gale** (`GALE` in `content/spells.ts`, `castGale` in `simulation/magicAbilities.ts`, the dash in
  `advanceGale` in `simulation/commands.ts`). 15 MP, a 5-tile (80 px) dash over 15 ticks, 30-tick
  cooldown. The dash is airborne: it crosses water and chasm, passes wind walls, ignores vents
  and currents, and stops at stone. Footing is judged when it ends. State: `state.galeDash`.
- **Wind wall** (new part `wind-wall`, a `rect`): solid to feet and to Levitation, open to Gale.
  That is the Gale gate; a unit test flies at every one.
- **Wind vents now push** (through `templeFlowPush`, doubled while levitating, like currents), and
  take an optional `activeWhen` condition.
- **Route.** Storm Gate → the Storm Stair (two 120-tick rings, then a 10-tile gallery on 90 ticks:
  Shield it) → the Hollow Spire hub → two wings, each ending at a Crown Stone that opens the
  four-door → the Hall of the Four → the antechamber → the Storm Sovereign → the Storm Crown →
  the Crown Wind back down to the spire.
- **Wing of Winds.** The Gust Bridge: a 40-tile chasm with two vent lanes blowing opposite ways;
  levitate in the lane going your way (about 6 MP). Then the Chime Platforms: two crystal chains
  (three crystals and two, 10 s each) across chasm platforms; both chain ends charged opens the
  chime door.
- **Wing of Thresholds.** The Storm Gap: a 20-tile chasm under a storm ring (50 damage) needs
  Levitation and Shield together. The Eye Seal: a 40–55 seal inside a storm ring; a well by the
  door makes it a refill-and-dash puzzle.
- **Hall of the Four.** Earth: a fog maze with a purifier vent (8 s). Fire: a 30–36 seal. Water:
  a sluice (5 s) drains a passage to the socket. Air: two storm rings over the lane. All four
  sockets open the summit door.
- **Storm Sovereign** (`simulation/stormSovereign.ts`). Strikes: 1 s telegraph, 1.75-tile ring, 25
  damage; every 2.5 s in phase 1, 3.5 s in phase 2, 4 s in phase 3; at most 6 at once.
  - Phase 1: Bolt the four pylons so all four hold a charge at once (12 s each; this was 8 s, and
    it could not be done walking).
  - Phase 2: the floor falls away (latch-less bridges on `BOSS_WHOLE`, never safe footing); vents
    on `BOSS_ISLANDS` link the centre island to the outer three; Bolt the anchor on each.
  - Phase 3: its fog (`BOSS_FOG`) covers the arena; light the three braziers and it is stuck for
    8 s; an arrow in its eye ends it. If it breaks free the braziers go out.
  - Boss pseudo-terms `boss:whole`, `boss:islands`, `boss:fog` work in any condition.
  - Layout fix from the test: the north brazier moved to (84, 24), because on the pylon's line a
    Bolt hit the pylon first.
- **Scripted solo run:** 9 arrows, 3 masks, 2 Shields in the boss fight, which it ended at full
  HP. Gale took 5 dashes through the Crown Wind.
- **Crown and exit.** The Storm Crown grants Gale (+10 max MP). The crown door opens onto a
  corridor with two wind walls and a 150 px/s headwind between them; Gale through. A column drops
  to a one-way door into the spire.
- **Lyra.** Steps `air-door`, `air-crown`, `air-report` ("The Crown’s Gift", which hints at the
  backtrack secrets). Content 112, save schema 142 (migration 141 is a version stamp).

### Backtrack secrets (step 8b): one relic per earlier temple

- **The part.** `secret-relic` (`equipment` names the piece). Interacting takes it once per
  player: `progress.secretClaimed`, the chamber `secret` is solved, and the piece goes in the Bag
  (or at your feet if the Bag is full). Each chamber's goal says what fails and that a later
  temple's spell is needed, without naming the spell.
- **Rewards are gear, not a blueprint.** The design said "a relic and a blueprint"; each vault
  gives one unique rare equipment piece instead, marked `templeRelic` in `content/equipment.ts`,
  which keeps it out of every shop stock and every cache or site drop. Earth: Deepstone Greaves
  (armour 2, max HP 15). Fire: Slagforged Gauntlets (armour 1, magic 2, max MP 5). Water:
  Choirsilk Hood (max MP 10, MP regen 15).
- **Earth: the Lava Vault (Levitation).** A 3-wide lip north of the hub (x 87–89, y 80–83) looks
  over an 11-tile lava moat (x 86–94, y 69–79) to the vault (x 86–94, y 61–68), relic at (90, 63).
  About 10 MP of Levitation. One Gale dash lands in the lava and puts you back on the lip.
- **Fire: the Slag Gallery (Shield).** A doorway in the Forge Hall's south wall (x 88–90) opens
  onto a 20-tile gallery (y 122–124) whose middle 16 tiles take a slag fall every second (0.5 s
  telegraph, 90 damage): a `storm-ring` labelled "Falling slag". Walking it unshielded kills you;
  one Shield covers the whole walk. Vault x 108–114, y 120–126, relic at (111, 123).
- **Water: the Choir Loft (Gale).** East of the Cloister: a corridor (x 95–104, y 114–116) with
  wind walls at x 97 and x 104 and a headwind (x 99–102) between, then the loft (x 105–113,
  y 112–118), relic at (109, 115). Feet and Levitation stop at the first wall; about 2–3 Gale
  dashes get you in, and the headwind helps you out.
- **Saves.** Content 113, schema 143. Migration 142 adds any part missing from a saved temple
  instance in its starting state, so a save made inside Earth, Fire or Water before this loads.
- **Art.** The Fire temple's dressed art does not cover the new gallery yet; it draws grey.

## State contract (placeholders → art)

Every part kind has one grey placeholder renderer in `src/three/templePlaceholders/`
(one file per kind, registered in `index.ts`). The renderer reads the part definition
(position and size, from `src/content/earthTemple.ts`) and the saved state below, and adds
no rules. ChatGPT can replace a file's body with real art: keep the exported name and the
`create(def)` / `update(group, def, state, tick)` shape. The hooks into shared files are three
commented lines in `Elaris3DRenderer.ts` (import, rebuild, per-frame update).

| Part | Placeholder file | State fields |
| --- | --- | --- |
| Target Sigil | `targetSigil.ts` | `lit`, `litUntilTick` (null = latched or unlit). Def: `mode` latch/timed, `ticks`, `heightTiles` |
| Pressure Plate | `pressurePlate.ts` | `pressedBy`: null / `player` / `companion` / `block` / `weight` |
| Push Block | `pushBlock.ts` | `tileX`, `tileY` (current tile), `lastPushTick` |
| Cracked Wall | `crackedWall.ts` | `hitsLeft`, `broken`. Def `floodsFog` marks the pale decoy |
| Root Barrier | `rootBarrier.ts` | `hitsLeft`, `cut` |
| Bramble | `bramble.ts` | `hitsLeft`, `phase` intact / burning / gone, `burnsOutAtTick`. Def `thick` (fire only) |
| Temple Fog | `templeFog.ts` | `active` (fog present now), `clearUntilTick`. Def `rects` |
| Purifier Vent | `purifierVent.ts` | `openUntilTick` (null = closed), `heldByPlate` |
| Brazier | `brazier.ts` | `lit`. Def `sequence` (group, index) marks the Fire mural row |
| Conduit Crystal | `conduitCrystal.ts` | `chargedUntilTick` (null = dark) |
| Seal Stone | `sealStone.ts` | `broken`, `lastDamage` (show "28 / 30"). Def `minDamage`, `maxDamage` |
| Mana Well | `manaWell.ts` | none (def `rect`, `manaPerSecond`) |
| Bridge | `bridge.ts` | `lowered`. Def `rect` covers the chasm tiles; def `latch: false` is a Fire lava crust (drawn as dark basalt) |
| Water Level Valve | `waterValve.ts` | `level` high / mid / low, `resetAtTick` (null = stays; else the sluice refills then) |
| Water floor | `waterFloor.ts` | none of its own: reads its valve's `level` against def `floor` (`waterFloorState`: dry / flooded / afloat / sunk). Def `kind` passage / pool / pontoon, `rect` |
| Current | `current.ts` | none (def `rect`, `dx`, `dy`, `pxPerSecond`; doubled while levitating; `crushing` = HP/s unless shielded, tinted red) |
| Wind Vent | `windVent.ts` | none (as Current). Def `activeWhen`: hidden unless `templeVentBlowing` |
| Wind Wall | `windWall.ts` | none (def `rect`; solid to feet and Levitation, open to Gale) |
| Storm Ring | `stormRing.ts` | `nextStrikeTick`, `warning` (telegraph showing) |
| Attunement Shrine | `attunementShrine.ts` | `attuned` (this is the player's checkpoint) |
| Shortcut Door | `shortcutDoor.ts` | `open`. Def `insideDx`/`insideDy` = the side it opens from |
| Door | `door.ts` | `open` |
| Reward Altar | `rewardAltar.ts` | `claimed` |
| Secret Relic | `secretRelic.ts` | `claimed`. Def `equipment` (the piece's colour comes from `content/equipment.ts`) |
| Temple Exit | `templeExit.ts` | none |
| (cause and effect) | `puzzleLinks.ts` | reads the conditions above: lamps per input over each controlled part, link lines, bridge ghost, timed-sigil countdown bars |

Other contracts:

- **Stone Warden** (`stoneWarden.ts` placeholder): `x`, `y` (pixels; divide by 16 for tiles),
  `phase` idle / windup / charge / stunned / recover / defeated, `dirX`/`dirY` (thousandths;
  the seams are on the back, opposite this), `seamsBroken` 0–3, `slamAtTick` (telegraph),
  `fogUntilTick` (arena fog erupting), `awake`. Clean-air rings are in the layout's `boss`.
- **Cinder Colossus** (`cinderColossus.ts` placeholder): `x`, `y` (pixels), `phase` armored /
  overheated / defeated, `cracks` 0–3, `slag` rings (`x`, `y` pixels, `impactAtTick`),
  `awake`. The arena braziers are `layout.boss.braziers`.
- **Tide Serpent** (`tideSerpent.ts` placeholder): `x`, `y` (pixels), `phase` submerged /
  stranded / defeated, `wounds` 0–3, `gillOpen`, `jets` (`x`, `y` pixels, `impactAtTick`),
  `thrashAtTick` (non-null = thrash telegraphed), `awake`. The basin, sluice and circuit are in
  `layout.boss`. The body trail is presentation only.
- **Storm Sovereign** (`stormSovereign.ts` placeholder): `x`, `y` (pixels), `phase` storm /
  islands / fog / stuck / defeated, `anchors` (one boolean per outer island), `stuckUntilTick`,
  `strikes` (`x`, `y` pixels, `impactAtTick`), `awake`. Pylons, anchors and braziers are in
  `layout.boss`. The arena floor is the `arena-floor` bridges; draw the gaps as open sky.
- **Gale** (no placeholder yet): `state.galeDash` (`originX`, `originY`, `dx`, `dy` thousandths,
  `startTick`, `untilTick`) while dashing.
- **Shell** (`shell.ts`): grey floors, black chasm pits, and 3-tile walls on every wall tile that
  touches a floor. Pits listed in `layout.lava` are drawn molten (emissive only, no lights).
  Interior art replaces this; collision stays in `templeTerrain.ts`.
- **Exteriors** (ChatGPT's `templeExteriors.ts`): door tiles match `TEMPLE_ART_ANCHORS`.
  Drive the Fire seal from `state.elementalTemples.temples.fire.gateOpen` (false = sealed),
  the four door sockets from `templeSockets(state)`, and the world-map corners from
  `templeMapMarkers(state)` (both in `simulation/temples.ts`). The Air approach rings are
  `state.elementalTemples.airStormRings` (`x`, `y` in pixels, `impactAtTick`); the placeholder
  draws them with `stormRingMesh`. The Water lake is a terrain mask: the dry causeway
  (x 78–82, y 125–146) has no art yet, and the overworld road on row 85 now ends at the lake.
- **Locked runes** (`src/ui/hotbar.ts`): each rune button carries `data-locked` and its key
  number (or a lock), and draws ChatGPT's `setTempleRuneIcon` in a `[data-rune-icon]` span.
  The locked text comes from `MAGIC_UNLOCK_SOURCE`. The world-map corner icons
  (`drawTempleCornerIcon` + `templeMapMarkers`) are not wired yet.

## Open questions

All answered on 2026-11-18. See Decisions: existing saves reset to Lightning,
Gale is the final spell, companions come in fully, and temples are solo now
with co-op added later.
