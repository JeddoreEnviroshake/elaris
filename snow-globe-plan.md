# The Snow Globe Plan

Status (2026-12-20): **live for everyone** (`index-MUKYKDgD.js`). Phase 0
lore entries, Phase 1 glass sky (Claude plumbing + ChatGPT art), Phase 3 glitter
snow, Shake sounds and the renames ("The Shake", glitter drifts) are done; the
globe haze colours are wired. `?globe=0` turns the globe off on one device.
Phase 2 deployed 2026-12-20 (index-CmZy5IIu.js): rounded corners at a gentle 44-tile radius (user's
choice: every temple stays whole), rim rock in `terrainAt`, save v156 migration,
footprint guard test, drift floor + lip stand-in (`src/three/globeRim.ts`),
rounded world map. Rim art waits on ChatGPT. Phase 4 deployed 2026-12-20 (index-qOTmqxEP.js): the crack in the Pane
(`globeCrackStage`, stand-in `src/three/globeCrack.ts`), Nell/Ward/Lyra lines;
crack art waits on ChatGPT. Phase 5 deployed 2026-12-20 (index-BDVRbb8c.js): solid giant objects
(user's choice; save v157), wall gears and a music box underground, the
synthesised music-box loop, salvage notes. ChatGPT's giant objects, clockwork
kit and construct dressing are delivered but not placed (Phase 5). Phase 6
deployed 2026-12-20 (index-BNRGHNJO.js): writing on the Pane, Selene's "Letters on the
Pane" questline (save v158), the Globe Key town project and the music box
heard everywhere once it is wound.

Proposed 2026-12-20. The user chose the snow globe as the game's identity:
**the whole world is inside a snow globe sitting in a giant's room.** This is
a re-theme, not a rebuild. Every system the game already has stays and is
given a reason. Nothing here is built yet.

## The premise in one paragraph

Elaris and the 7×7 world sit on a mound inside a glass globe. Beyond the glass
is the Far Room: a huge, blurred, warm room with a window, a hearth and
shelves. The glittering snow that drifts down inside the globe is Elarium, the
crystal every spell runs on. Under the ground is the globe's hollow base, full
of old music-box clockwork, and that is where the Hollow live. When someone in
the Far Room shakes the globe, a storm of Elarium tears through the world. For
a century the Ward over Elaris turned those storms aside. Then the globe fell.
The glass cracked, the Ward flashed, the Hollow came up through the shafts,
and air from the Far Room seeped in as poison fog. Rebuilding Elaris and its
protections slowly mends the crack.

## Why it fits what already exists

The current lore already has the shapes this needs. Each line below quotes the
canonical lore in `docs/dialogue-style.md` and gives its globe meaning:

| Existing lore or system | Globe meaning |
| --- | --- |
| Elarium, "the crystal every spell runs on" | The globe's glitter snow. Magic literally falls from the sky. |
| The Ward "turned storms aside for a century" | It shielded Elaris from the shakes. |
| The fall: the Ward flashed, the Hollow took the keystone | The globe was knocked off its shelf. The drop cracked the glass and jolted the keystone. |
| "Poison fog followed" | Far Room air seeping through the crack. Globe-folk can't breathe it. |
| The Hollow "come up through shafts under the roads" | Shafts down into the hollow base. The name was always literal. |
| Clockwork, Glass Lens, Construct Core salvage | Music-box parts from the base and shards of the cracked glass |
| Sentinel and Watcher vault constructs | The music box's own mechanisms, still running |
| Arcane Storm danger phase, with the vortex "eye" in the sky shader | The Shake: a hand turns the globe, and the eye at the zenith is the Keeper looking in. |
| Storm caches (`storm-cache`) after a storm | Glitter drifts left behind by the shake |
| The hard invisible stop at the world edge | The glass. You can walk up to it and see out. |
| Four temples at the four corners | Built where the world meets the glass, each drawing its element from the Far Room (see Phase 2) |
| Elaris protections (walls, purifier, Ward) | Each one restored seals part of the crack |

## What stays exactly as it is

The simulation does not change in Phases 1–5, except for the rounded corners
in Phase 2, which block a little land at the world's four tips. Everything
else stays:

- the 7×7 world, its bounds, areas and travel (`src/content/world.ts`, `src/simulation/areas.ts`)
- the danger cycle and its three threats (`src/content/dangerThreats.ts`, `survivalCycle.ts`), with storm, fog and raid behaving as today
- raids, Hollow kinds, Heat, vaults, keys and the Recall Flare
- every item id. Salvage keeps its ids and only its labels and field notes change.
- temples, bosses, rewards and the temple order
- resident questlines, the Fall derived from level (`ELARIS_LAST_SAFE_LEVEL`), shared Elaris slots and the reunion protections
- waystones, the world map, building, taming, fishing, magic and combat

So Phases 1, 3, 4 and 5 need **no save migration**, and old saves simply
start seeing the globe. Phase 2 may need a small one (see "Old saves" there). The agreed gradual rebuilding of Elaris through resident questlines
is kept, and it gains a second meaning: mending the crack.

Dropped from the brainstorm: the wrap-around world. The glass is the edge, and
a world that wraps would contradict it.

## What is new

This is the complete list of new work. Everything else is reuse.

| New piece | Size | Builds on |
| --- | --- | --- |
| Glass sky: a globe mode for the sky dome shader | M | `WoodlandSky` (`src/three/woodlandSky.ts`), `atmosphereCue` |
| The Far Room panorama: one painted image of the room beyond | M (art) | Sampled by the sky shader |
| The rim: land past the world edge drops away to a drift floor below the glass | M | `continuationRegions` in `src/three/areaContinuation.ts` |
| Rounded corners: the world's outline becomes a square with rounded corners | S–M | `terrainAt` / `geographyInfluence`; shared with Phase 3 of `open-world-plan.md` |
| Glitter snow: one instanced particle layer | S | Copy of `PoisonMist` (`src/three/poisonMist.ts`) |
| The crack: an overlay in the glass that shrinks as protections return | S | `hasElarisFallen`, `elarisProtectionHolds` |
| Giant fallen objects: about six props | M (art) | Landmark placement in procedural areas |
| Base art: gears and music-box combs underground | S–M | `hollowDepths.ts`, `undergroundVault.ts` |
| Audio: a music-box tune and a glass rumble for the Shake | S | `ambienceBeds.ts`, `stateSounds.ts` |
| Words: the lore reference, Nell's account, temple intros, phase names, salvage notes | S | Existing text files only |
| The Keeper storyline (optional, later) | L | Needs the user's go-ahead (Phase 6) |

## Who builds what (agreed 2026-12-20)

Visuals go to ChatGPT, and Claude does most of the work. The temple art pass
set the pattern (`src/three/TEMPLE-ART-HANDOFF.md`, the `templePlaceholders/`
adapters). Claude builds each feature so it works end to end with a plain grey
stand-in, behind a stable exported contract: the inputs it reads, already
derived from state. ChatGPT then replaces the look behind those exports.

| Phase | Claude | ChatGPT |
|---|---|---|
| 0 Lore | Lore entries and names in `docs/dialogue-style.md` | none |
| 1 Glass sky | Globe mode in `WoodlandSky`: glass sphere centre and radius from the rounded outline, Far Room lighting state mapped from `atmosphereCue`, eye and Shake strength. A plain tinted-glass stand-in. Perf check. | The glass look (rim highlight, smudges, refraction, blur) and the painted Far Room panorama |
| 2 Edge | Rounded corners in `terrainAt`, the footprint guard test, generation filters, the old-save migration, the outline function the map draws from, and a flat grey drift floor in out-of-bounds continuation slots | Rim lip and drift floor art, glass behind the corner temples, the rounded outline's look on the world map |
| 3 Snow | `GlobeSnow`: one instanced draw, deterministic layout, density driven by the Shake, count scaled by the graphics preference. Phase renaming, glass rumble and chimes. | Flake and glitter appearance, the whirl's styling, glitter-drift art for storm caches |
| 4 Crack | The crack stage (0–3) derived from `hasElarisFallen` and `elarisProtectionHolds`; Nell's and Lyra's text | Drawing the crack in the glass and the fog seeping from it |
| 5 Base and giant objects | The music-box audio and credits, salvage field notes, which areas get a giant object, collision, and box stand-ins | The six giant object models, the clockwork dressing underground, the Sentinel and Watcher clockwork dressing |
| 6 Keeper | Quest, saved state, migration and the writing schedule | How the condensation writing looks |

Rules for every handoff:

- ChatGPT edits art files only: never `src/simulation`, `src/content`,
  `src/config`, `src/persistence` or unit tests.
- Claude never restyles inside ChatGPT's art files. Contract changes are made
  by Claude in the adapter and noted in the handoff.
- Each handoff states the feature's budget: one draw call at most, nothing
  allocated per frame, no real lights (`worldLight` only), and the camera never
  moves.
- After each art pass lands, Claude re-runs the frame probes
  (`frame-phases`, `walking-saves`, `?frames=1`). Dropping frames on the phone
  counts as a bug, however good it looks.
- The user integrates and runs the phone tests.

## How to work in this repository

Follow "How to work in this repository" in `outlands-and-bases-plan.md`; all
of it applies. The rules that matter most here:

- **The camera never moves on its own.** The Shake must **never** shake the
  camera, tilt the horizon or slide the sky. Show it with snow, sound, light
  and the eye. The Far Room panorama stays fixed in world space. A sky that
  drifts while you stand still causes the same sickness as a moving camera.
- **No lag.** Every new visual is one draw call at most, allocates nothing per
  frame and keeps the light count fixed (`worldLight`, never a real
  PointLight). Check each phase with the frame graph (`?frames=1`) and the
  stutter probes.
- **Cheap graphics only.** No tilt-shift, depth-of-field or outline pass. They
  cost phones too much, and tilt-shift fights first person anyway.
- **Words follow `docs/dialogue-style.md`**: say what, where (X, Y) and why,
  plus one plain lore beat. No purple prose about glass and wonder.
- No `git stash`. Other sessions edit this tree. Verify every named function
  before relying on it.

## Phase 0: The lore bible

**Done means:** the user has approved the naming and the open decisions
below. `docs/dialogue-style.md` "Lore reference" carries these entries
without contradicting the existing ones:

- **The globe**: the world's glass. Residents call it **the Pane**.
- **The Far Room**: what lies beyond the Pane. Nobody has been there.
- **The Keeper**: the one who shakes the globe. Half legend; the eye is real.
- **The Shake**: the danger phase now called Arcane Storm.
- **Elarium**, updated: the glitter snow that falls inside the Pane, and the crystal every spell runs on.
- **The fall**, updated: the globe fell and the Pane cracked. Then everything already written happens as before.
- **The Hollow**, updated: they live in the hollow base among old clockwork and come up through the shafts.

Text only. No code.

## Phase 1: The glass sky

The single biggest change, and what sells the premise in the first second.

- Add a globe mode to `WoodlandSky`. The dome already follows the camera; the
  shader works out where the view ray meets a world-scale sphere. That sphere
  is centred on the world centre, and its radius reaches the corners of
  `WORLD_BOUNDS`, so it touches the four temple corners. This gives correct
  parallax for the glass (rim highlight, faint reflections, smudges) at no
  geometry cost.
- Past the glass, sample the Far Room panorama with a small refraction offset
  and blur, so it reads as huge and out of focus.
- Map the day to the room. `atmosphereCue` keeps driving everything, and the
  shader reads it as Far Room lighting:
  - day: window light
  - dusk: the hearth takes over
  - fog night: the room goes dark, a sickly haze on the glass
  - raid night: lamp out, the window shows a dark sky outside the room
  - the Shake: the existing violet vortex becomes a glitter whirl, and its "eye" becomes the Keeper's eye at the zenith
- The overhead test fixture keeps its flat background. Only first and third
  person (the standard views) draw the dome.

**Done means:** standing anywhere, the sky reads as curved glass with a room
beyond. The glass is crisp near the world's edge and soft in the middle.
Screenshots are taken in all four lighting states (day, fog, raid, Shake), and
frame time is unchanged on the frame graph.

## Phase 2: The edge of the world

- `continuationRegions` currently draws nothing for neighbours outside
  `WORLD_BOUNDS`. Draw a rim there instead: the mound's edge falls away as a
  snowbank lip to a pale drift floor, with the glass rising beyond it. Reuse
  the continuation slot positions (`areaFrame.origin`) and the border skirt
  blend.
- The player still stops at the edge exactly as today (`canTravelToWorldArea`).
  The rim is scenery only.

### Rounded corners (agreed 2026-12-20)

The glass is round, and a square world under round glass leaves the glass
touching the land at the corners but about 230 tiles away at the middle of
each edge. Round the **corners** of the world, not the whole outline.

- **Not a circle.** A circle that fits inside the square would cut away all
  four corner areas, and those hold the temples.
- **Built radius: 44 tiles (user's choice, 2026-12-20).** The footprint test
  found the Earth ziggurat (130 × 104 tiles) and the Water lake reach far into
  their corners, so a gentle equal curve keeps every temple whole. The text
  below describes the original 160-tile proposal.
- **The shape.** A square with rounded corners. Start with a corner radius of
  160 tiles, one whole area. By arithmetic on the door tiles in `TEMPLES`
  (`src/content/temples.ts`), all four temple doors stay inside even at that
  radius. Each corner loses about a fifth of its corner area, the outer tip.
- **How.** Tiles past the curve become impassable rim terrain in `terrainAt`
  (`src/simulation/landscape.ts`), and they are drawn as the rim. Nothing else
  needs to know: movement, raider pathing and placement already refuse blocked
  terrain. This is the same work as "Visible rock or deep-water band along
  the outer world border" in Phase 3 of `open-world-plan.md`, with a curved
  boundary instead of a straight one. Build it once, there.
- **A guard test.** A unit test checks that every authored footprint stays
  inside the curve with a margin: temple exteriors, waystones, regional
  landmarks, authored areas and field-site anchors. Pick the radius the test
  allows.
- **Generation.** Check that resource nodes, field sites, world containers and
  creature spawns never land past the curve, and filter them if they do.
- **Old saves.** A save may already hold nodes or a player's base in a tip
  that becomes rim. Default: a one-time migration lists each area tip that
  holds a placed building, and those tips stay land. Stranded resource nodes
  in other tips are dropped when that area next loads.
- **The world map.** `worldMapPanel` and `mapArt` draw the rounded outline, so
  the atlas itself looks like a globe seen from above. The map is the only
  place a player ever sees the world's whole shape.
- **The glass.** Size the glass sphere from the rounded outline's farthest
  point, not from the square's corners.
- The four corner temples stand against the glass, which now rises right
  behind each exterior. Each temple's intro gains one line saying what it
  draws from the Far Room:
  - Earth, the Buried Kingdom: the base itself
  - Fire, the Unbanked Forge: the hearth's heat through the glass
  - Water, the Drowned Choir: condensation running down the inside of the Pane
  - Air, the Storm Crown: the draught through the crack

**Done means:** walking to any edge ends at a believable lip with the glass
ahead, not an invisible wall in fog. The corners are rounded on the ground
and on the world map. Corner temples show glass behind them, and the
footprint test passes.

## Phase 3: Glitter snow and the Shake

- `GlobeSnow`: a copy of `PoisonMist`'s pattern, as one instanced billboard
  draw tiled around the player with a deterministic layout and no allocation.
  A light glitter fall always drifts, sparkling in the sun.
- During the Shake (the storm threat) it thickens into a whirl that drifts
  sideways. The strike rings stay exactly as they are, now drawn as glitter
  clumps landing. Count scales with the graphics preference.
- Audio: a deep glass rumble at the start of the Shake and settling chimes at
  its end, played from state diffs like all SFX (`stateSounds.ts`).
- Rename the phase's player-facing text from Arcane Storm to the Shake in
  `DANGER_THREAT_NAMES` and the storm entry's name, timer label and spoken
  names in `src/content/dangerThreats.ts`. The id stays `storm`.
- Reframe storm caches as glitter drifts (label and art only).

**Done means:** snow is always present, and the Shake is unmistakable without
the camera moving. There is no frame-time spike when the whirl starts.

## Phase 4: The fall and the crack

- Draw a crack in the glass from the sky shader, high on one side of the
  dome. It appears only when `hasElarisFallen` is true, so it is derived from
  level and never stored. Fog visibly seeps from it on fog nights.
- The crack mends in stages, one per protection that holds
  (`elarisProtectionHolds`: walls, purifier, Ward). All three restored leaves
  a sealed scar. The fog keeps its gameplay; the scar is a visible reward.
- Nell's account (`NELL_PAGES`) and the Ruins arrival steps each gain a line:
  the sky tipped, everything slid, then the Ward flashed.
- Lyra's Ward quest text names what restoring the Ward really does: holds the
  crack shut.

**Done means:** a fresh character sees no crack. A fallen-Elaris character
sees it. Each restored protection visibly shrinks it, checked by forcing
state on the dev server.

**Built 2026-12-20 (Claude's part):** stage 0–4 from `globeCrackStage`
(0 whole, 1 scar, 2–4 open), read from the civic ledger directly so it is the
same from every area. Impact point high in the south-west
(`GLOBE_CRACK_AXIS`). Nell's second page and the Ward socket step name it;
Lyra's first Ward line says part of the crack stays open without the Ward,
and her last says part of it closed. Verified on the dev server at every
stage, fog seep included (`tmp/globe-crack/`).

## Phase 5: The hollow base and the giant things

- **Underground art.** Hollow Depths, the Warden Vaults and the shafts gain
  brass gears, a music-box comb and a cylinder, using existing materials.
  Sentinels and Watchers get a clockwork dressing; their stats are unchanged.
- **Music box.** The game has no music today. Add one short CC0 or
  synthesised music-box loop, heard faintly underground and in the Sanctuary
  once all three protections hold, as a sign that the globe is mended. Credit
  it in `public/audio/CREDITS.md`.
- **Salvage notes.** Change only the labels and field notes in `codex.ts`.
  Clockwork comes from the base, Glass Lens is a shard of the Pane, and a
  Construct Core is a music-box drum.
- **Giant fallen objects.** About six props that came in through the crack: a
  button (lying flat as a ruin), a thimble (a hollow tower), a sewing pin
  (rammed into a hillside), a matchstick, a glass bead and a coin. Place one
  at most per procedural area, chosen by the area hash like the other
  landmarks. They are scenery first; if one must block movement, use whatever
  path regional landmarks already use for collision, and confirm there is one.

**Done means:** the underground reads as machinery, and a player exploring
procedural areas meets a giant object every few areas. No sim change.

**Built 2026-12-20 (Claude's part):** the user chose **solid** giants, so this
is a sim change after all. `src/simulation/giantObjects.ts` places one in
about a third of wilderness areas (seed-derived, never stored) and blocks its
footprint through `terrainAtWithBuildings`, like the Earth temple exterior,
so `terrainAt` and every site/highland layout stay put. Save v157
(WORLD_GEN 25): a giant whose footprint holds a building or the player is
removed through the area's clearings; otherwise nodes and caches under it are
dropped. Wall gears + one music box in every cave/vault interior
(`src/three/globeClockworkPlacement.ts`). Music box: `synthMusicBox` in
`src/audio/ambienceBeds.ts`, faint in dungeons and in Elaris once the crack
is a scar. Salvage notes in `codex.ts`. Sentinel/Watcher dressing was
ChatGPT's and needed nothing. Not placed: gears in the road shafts.

## Phase 6: The Keeper (optional, needs the user's go-ahead)

This is new gameplay, so it is only a sketch until the user agrees to it.

- **Writing on the glass.** Now and then, words appear in condensation on the
  outside of the Pane, written backwards by a finger from the Far Room.
  Residents argue about what they mean. It is a derived, presentation-only
  schedule, the same for everyone because it comes from the tick.
- **A Keeper questline** told by a resident who studies the Pane, ending at
  the glass with a choice or a reveal. This one needs saved state and a
  migration, and the quest catalog count test changes.
- **Winding the key**, as a shared Elaris civic project once the shared ledger
  exists: the town together winds the music box, and the whole globe hears it
  play.

When online play arrives, the Shake becomes a world event for free, because it
comes from server-owned time.

### Agreed design (2026-12-20)

The user approved Phase 6 with three choices: **Selene** tells the story, the
ending **keeps the mystery**, and **winding the key** is included.

- **Writing on the Pane.** Every few in-game days, during the day, one word
  appears backwards in frost on the outside of the glass for a few minutes.
  The schedule and the word come from the survival cycle, so every player
  sees the same word at the same time. Presentation only.
- **"Letters on the Pane"** (Selene, Sylvaren Arcanum, region 2,0). Opens
  once Elaris has fallen. Four steps: Selene asks for a close look at the
  frost; the player reads the Pane at the north edge of the world; finds a
  word wiped half away at another edge; brings it back. Selene cannot say
  who writes it. Someone outside the glass is writing to us. No answer.
- **The Globe Key.** Selene's last line opens a new Rebuild Elaris project:
  a brass key on the music box under the square. It is built like the
  protections. Once it is finished, the music box plays faintly everywhere
  in the world, not just underground and in a mended Elaris.

**Built and deployed (2026-12-20, index-BNRGHNJO.js).** Schedule `src/presentation/paneWriting.ts`
(`paneWordForDay`, `paneWritingNow`: one day in three, 90 s after dawn, 4 min
with 30 s fades, safe phase only); stand-in `src/three/paneWriting.ts` (one
canvas texture, `paneWritingOver` after the crack, low in the north-east).
Questline `src/content/keeperChapter.ts` + `src/simulation/keeperChapter.ts`
(`state.keeper.step`, six steps; Selene's talks rank after Lyra's own
conversations and shop rebuild). Civic project `globe-key` (`project` field;
not a core shop or protection) at X 92, Y 80; stand-in `src/three/globeKey.ts`.
Music box `world` level 0.07 once the key is complete. Save v158 migration
`157`. Tests `tests/unit/keeperChapter.test.ts`; quest count 309.

## Phase order and estimates

| Phase | What | Sim change | Migration |
| --- | --- | --- | --- |
| 0 | Lore bible | none | no |
| 1 | Glass sky + Far Room panorama | none | no |
| 2 | The rim, rounded corners and corner temples | rim terrain past the curve | maybe (tips with bases) |
| 3 | Glitter snow and the Shake | text labels only | no |
| 4 | The crack | none | no |
| 5 | The base, music box, giant objects | none | no |
| 6 | The Keeper | yes | yes |

Phases 1 and 3 give most of the effect. Build them first and put them on the
phone before going further.

## Open decisions (defaults in use)

1. **Do residents know?** Default: they know the Pane and the Shake as
   everyday facts, but not what the Far Room is. The Keeper is half legend.
2. **Air or water inside?** Default: air. A water-filled globe would raise
   questions about breathing, swimming and fishing for no gain.
3. **What is in the Far Room?** Default: a timeless cosy study with a hearth,
   a window and shelves. The alternative, a modern room (a lamp, a phone on
   the shelf), is a stronger contrast but harder to take back later.
4. **Art finish.** Default: keep the current AgX realism finish, so the glass
   and snow sell the miniature. A brighter, toy-like grade is possible later
   through the `SceneFinish` output pass at no cost.
5. **The phase name.** Default: "the Shake".
6. **The glass's name.** Default: "the Pane".
