# Temple clarity: no text on screen, hints on signs

Drafted 2026-12-21. Follows [the Temple overhaul plan](temple-overhaul-plan.md)
("Navigation and feedback"). Text rules stay in `docs/dialogue-style.md`.

Goal: inside a Temple the screen carries no words. The room itself shows
where to go, what is done and what is left. Anything that needs words sits on
a sign in the world, and the player reads it only by choosing to.

> **Changed 2026-12-21 (user): at most one sign per Temple, and only if needed.**
> The visuals must say what to do. This replaces every "sign per chamber" line
> below, including the Phase 0 guard and Phase 4. Earth keeps one, on the landing
> before the Stone Warden. Before adding a sign to Fire, Water or Air, build the
> visual cue first; the sign is for the one thing it cannot show.

## What puts text on screen today

| Source | Where | What it says |
|---|---|---|
| Chamber panel | `src/ui/templeObjective.ts`, fed by `templeGuidance` (`src/simulation/temples.ts` ~1501) | Chamber name, the `chamber.goal` paragraph, live status: "2 / 3 sigils", "first fades in 4 s", "Sluice: mid (refills in 5 s)", "MP 34 (a Fireball now deals 34)", "Pip is holding the plate", masks and arrows, boss phase, armour, wounds and timers, Warden callouts ("Charge locked · Sidestep!") |
| Event toasts | `takeTempleEvents` → `hud.showFeedback` (WorldScene ~1202) | "Sigil lit for 6 s", "Valve: water low", "Too much heat: 41 cracks the mechanism", "Out of order…", "Storm anchor struck · 2 of 4" |
| Interaction results | `performTempleInteraction` (~1191) | Attune, lift, learn Fireball, hits left on walls, companion leaves the plate |
| Walk-up prompt | `nearbyTempleInteraction` | "Exposed seal · E", "Orra · lampmaker · E" |
| Entry and exit | `enterTemple` / `leaveTemple` (~217) | "You enter the Earth Temple…" |

The goals hold the real hints, often with exact numbers (seal windows, MP
costs, refill seconds). They move onto signs, not into the bin.

## The rule

1. **Words live on signs.** Each chamber gets one or more signs in the
   world. Each temple has its own style: an Earth carved tablet, a Fire brass
   plate, a Water stained-glass panel and an Air chime banner. Each sign has a
   **pictogram** on its face, made of shapes not letters: flame, droplet over
   three notches, arrow at a sigil, block on plate. The player can tell what
   the room is about without reading it. Walk up and press the action button
   to read it on a card.
2. **State lives on the thing.** Every counter, timer and level on the panel
   becomes something you can see on the part itself or between parts.
3. **Feedback is effects and sound, not toasts.** Every event that toasts
   today plays an effect and a sound where it happened.
4. **The route lights up.** What you need next glows. What is done turns
   gold and goes quiet. What you can't do yet looks dormant.

## Signs

- Content: `TempleChamber.signs: { x, y, facing, pictogram, lines[] }`. The
  `goal` paragraph becomes `lines[0]`.
- Three hint steps, as the overhaul plan asks: each sign has up to three
  lines, from landmark to ability to solution. The first read shows line 1.
  Each "Read closer" adds the next line. The card is what the player asked
  for, so it may hold text.
- An **unread** sign glows softly in its temple colour. Once read, it dims,
  so the player can see which signs are new. Recommendation: keep read state
  per visit and don't save it. That means no save change or migration, and a
  returning player sees the hints again.
- Signs stand at the chamber's entrance and face the way you walk in, so
  you can see them in both first person and overhead. Earth already has
  readable records (`EARTH_RECORDS`: note, tally, names). Signs use the same
  interaction path and card, and the records stay as found writing.
- Kept rules: backtrack-secret signs never name their spell
  (`templeSecrets.test.ts`). Sign text is in `src/content`, so the
  `dialogueStyle` lint covers it automatically.

## State in the world (replacing the panel's status line)

| Panel today | In the world instead |
|---|---|
| "2 / 3 sigils" on a door | `PuzzleLinks` already draws lamps over the door and lines from inputs. Restyle them: sockets cut into the door that light one by one, and floor channels that fill with light from each input to the door. |
| "first fades in 4 s" | The sigil's rune ring burns down segment by segment, and its hum speeds up over the last 2 s. Retire the grey bar. |
| "Sluice: mid (refills in 5 s)" | A three-notch gauge on each valve, plus tide marks on the walls. The level the tunnel or float gate needs is carved at its mouth. A dripping, rising sound plays before a refill. |
| Seal windows and "a Fireball now deals 34" | A carved scale on each seal with the right band inlaid. After each hit, a needle shows where the blow landed: short, in the band or over. Near a seal, the MP bar shows the band as a bracket, so the player can see when their MP is in range. |
| "Pip is holding the plate" | The companion sits on the plate, the plate's lamp is lit, and a small tether links them. |
| Masks and arrows | Already on the hotbar. Drop them here. |
| "Solved" | The chamber's door and sign turn solid gold. |
| Boss phase, armour, wounds | Show them on the boss model: Warden plates, Colossus core cracks, Serpent wound scars. Pylon, anchor and brazier lamps ring the arena, like `PuzzleLinks`. |
| Warden callouts ("Sidestep!", "Leave the red circle!") | The red lane and red circle telegraphs already exist. Add an audio sting when the charge locks, and outline the brass-banded pillar or glowing stump that is the current target. |
| "Refill at the blue well" | When MP is 0, the well pulses and its blue crystals flare. |

## Route

- The next door or lift you need carries the gold-trim glow and a beacon of
  light rising from it. That is the overhaul plan's colour code: gold for
  route, blue for MP, green flame for checkpoint, red cracks for breakable,
  purple for secrets. Pair each colour with a shape or a sound.
- Earth's hub goal changes with progress: the roots, then Fireball, then the
  lift. That becomes landmarks. The petrified roots smoulder faintly once you
  know Fireball. After the bridge, light runs from the Buried Flame back
  toward the court.
- Entering a Temple: the grand-hall vista and a sound sting replace the
  entry toast.

## Phases

Status 2026-12-21: Phases 0, 1 and 2 are built for Earth (see `docs/continuation-notes.md`). Not committed. Phase 2 reuses the quest beam as the route beacon and adds telegraph sounds. Earth has no seal stones, so the seal gauge waits for Fire.

Fire built 2026-12-21 with no sign: beacon, heat gauges, mural pips, spent arrows, ghost block, Colossus gems (`fireCues.ts`, `fireTempleRoute.ts`). The gauge fills with the player's MP, which replaces the MP-bar bracket. Water and Air remain.

0. **Guard test.** No chamber may leave any line of text behind without a
   sign, and every chamber must have at least one sign. The panel only shows
   behind `?templeText=1` (a debug flag for testing). Every toast in
   `performTempleInteraction` gets a matching effect id. A test fails on any
   toast that has no effect.
1. **Signs, Earth first.** Content field, interaction, reading card with
   "Read closer", unread glow and pictograms. Move Earth's goals onto signs.
   Turn the panel off for Earth.
2. **Earth state in the world.** Door sockets and channels, seal gauge and the
   MP-bar bracket, Warden plates and telegraph stings, route beacon, hub
   landmarks.
3. **Earth effects replace toasts.** Then the uncoached phone and desktop run
   from overhaul plan step 8. Ask the testers: "Where do you go next? How do
   you know?"
4. **Fire, Water, Air.** Signs first, then their own gauges: the brazier
   order mural, water tide marks, storm-ring rhythm lights and the crystal
   chain glow. Then their bosses.
5. **Remove the panel** for temples once all four pass the run.

## Constraints

- No real lights (`worldLight` rule). Glows and channels use the shared unlit
  materials that `PuzzleLinks` and `questBeam` already use. Nothing extra per
  frame, and parked meshes stay precompiled (no-lag rule).
- Touch: a sign reads with one tap, and its card closes with a tap or by
  walking away.
- Old saves: no new saved fields unless read state turns out to need saving.
- Colour is never the only signal, for colour-blind players.

## Open questions

1. Walk-up prompts ("Exposed seal · E"): show only an action-button icon, or
   keep a short word?
2. Big moments (learning Fireball, the Heart, a checkpoint): show a reward
   card, or use effects and sound only?
3. Should the Silverfall and Frostmere adventure panel
   (`TempleObjectivePanel` with kind `'adventure'`) follow the same rule
   later?
