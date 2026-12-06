# Magic and Tools Expansion Plan

## Status — 2026-12-06: colour echoes (deployed)

Signature colours now tint all seven spells and each carries a small echo of
one glyph (Verdant→Ward, Ember→Blood, Frost→Quiet, Storm→Reach,
Gilded→Siphon). A socketed glyph replaces its echo. Numbers are in
`src/content/glyphs.ts`; the table is in `docs/continuation-notes.md`. Colours
are no longer purely cosmetic: watch for one being an obvious pick. Deployed
2026-12-06 (live entry `index-BDUSZz2l.js`), not committed.

## Status — 2026-12-06: menu Magic tab (deployed)

The player menu's **Magic** tab embeds the spellbook (everything it can do)
plus each spell's full path tree, how ranks / glyphs / re-attuning /
signatures work, every glyph and every colour unlock. Deployed 2026-12-06 (live entry
`index-DSXznyR6.js`), not committed.

## Status — 2026-12-06: Phase 3b deployed

**Phase 3b (glyphs, re-attuning, signatures) deployed 2026-12-06 (live entry
`index-Blm46tCM.js`) — not committed, not yet played.** Save schema 140 / content 110 (migration 139 adds
`glyphStash: {}`; a spell's mastery entry gains optional `glyphs`, `tint`,
`name`). Data in `src/content/glyphs.ts`, commands in
`src/simulation/spellGlyphs.ts`, all surfaced in the spellbook.

- **Glyph recipes are found paper**, like spell scrolls: carried-blueprint
  items (`siphon-glyph`, `ward-glyph`, `blood-glyph`, `quiet-glyph`,
  `reach-glyph`) registered at a Workbench. Pools: Quiet from thicket nodes,
  Ward from mountain nodes and raiders, Blood from raiders (epic), Siphon and
  Reach from storm caches and site strongboxes. Never drafted, sold, sent home
  or handed out by a fallback pool. The plan's "enchanter's resident
  questline" source was not built; found paper keeps the rebuilding
  questlines untouched.
- **Crafting:** in the spellbook's Glyphs section at a Workbench, from bag
  materials (arcane dust plus a creature part). Crafted glyphs wait in a stash
  (up to 9 of each).
- **Slots:** Rank II opens one, Rank III a second. Set and remove at a
  Workbench, out of combat; removing returns the glyph to the stash.
  - Siphon: +2 MP when the spell defeats an enemy.
  - Ward: casting grants a 0.5 s shield, then rests 3 s (Chain, Nova, Meteor).
  - Blood: a mana shortfall is paid at 2 HP per MP; refunded if the cast fails.
  - Quiet: hits don't stir calm creatures.
  - Reach: +25% range (Bolt, Chain, Fireball, Meteor).
- **Re-attuning:** the magic shop's keepers (Selene, Lyra) offer "Re-attune"
  for 30 coins per chosen path. It clears the paths, keeps glyphs and uses,
  and is closed when the shop's keepers are dead or furious.
- **Signatures:** a per-spell tint (Verdant / Ember / Frost / Storm unlocked
  by the matching temple guardian, Gilded by any Rank III) colours rings,
  impacts and arcs; a custom name (letters, digits, spaces, `'` and `-`, up to
  20) shows on the cast button and hit lines.
- Tests: `tests/unit/spellGlyphs.test.ts` (7), a second test in
  `tests/e2e/spell-mastery.spec.ts`.

## Status — 2026-12-06: Phase 3 deployed

**Phase 3 (earning) deployed 2026-12-06 — not committed, not yet played.**
Save schema 139 / content 109 (migration 138 adds `spellMastery: {}` and marks
the scroll of every already-earned spell as known). Phase 2 (Air Temple, the
rest of the spell table) is still unbuilt, so Phase 3 covers the seven spells
that exist.

- **Mastery ranks:** `state.spellMastery[spell] = { uses, paths }`. Uses are
  landed hits on enemies (Bolt, Fireball, area spells; burn ticks excluded),
  casts in combat (Shield) and seconds aloft (Levitation). Thresholds and paths
  are data in `src/content/spellPaths.ts`; logic in
  `src/simulation/spellMastery.ts`. A toast says when a rank opens; the 📖
  button reads 📖! while a pick waits.
- **Paths:** picked in the spellbook while a Workbench (own or Elaris public)
  is in reach (`src/simulation/spellPathChoice.ts`). One-way until re-attuning
  (Phase 3b). `spellBalance(state)` / `boltBalance(state)` fold the picks into
  the published numbers, so every caster, the rune bar and the spellbook agree;
  Admin still edits the raw balance. Behaviour paths: Meteor Shower (three
  meteors), Meteor Impact (stun instead of burn), Flame Nova Phoenix (heal per
  hit), Shield Mending (heal on cast). Fireball paths never lower damage per MP
  (Fire Temple tuning).
- **Workbench, not lectern:** studying scrolls and picking paths both happen
  at a Workbench, the same place blueprints are registered. No new building.
- **Spell scrolls:** `chain-lightning-scroll`, `flame-nova-scroll`,
  `meteor-scroll` are carried-blueprint items, so they take a bag slot, draw
  raiders, drop on death and store like blueprints. Registering one at a
  Workbench teaches the spell; a storm cache teaches on the spot. Pools:
  Flame Nova from mountain nodes and raiders; Meteor from raiders and storm
  caches; Chain Lightning from storm caches and site strongboxes. Scrolls are
  never drafted, sold (Selene's Arcane Study), sent home by expeditions or
  handed out by a fallback pool.
- **Resident teachers:** `src/simulation/spellTeachers.ts`. Kael teaches Flame
  Nova the first time you talk to him after his homecoming; Vaela (Sylvaren
  lyceum) teaches Chain Lightning. Furious residents and ghosts don't teach.
  Meteor is scroll-only.
- Tests: `tests/unit/spellMastery.test.ts` (11), `tests/e2e/spell-mastery.spec.ts`
  (dev-chrome, GPU config).

## Status — 2026-11-22

**Phase 1 built locally (not committed, not deployed).** Save schema 118 /
content 90. What landed:

- Spellbook + 4-slot loadout: `state.equippedMagic`, `equipMagic` /
  `unequipMagic` / `loadoutLockedReason` in `src/simulation/magicStatus.ts`.
  Keys 6–9 mean loadout slots. Newly earned spells fill a free slot. Swaps are
  refused during a danger phase or while a raider chases / a creature is
  aggroed. Migration 117 puts every earned rune on the bar.
- `src/content/spells.ts` (data) + `src/simulation/spellAreas.ts` (resolver):
  Chain Lightning (chain, stun), Flame Nova (self burst, burn), Meteor (ground,
  1 s telegraph, burn). Enemies only; never resources, buildings, residents.
- Burn / stun live in `state.spellField` (`src/simulation/spellStatus.ts`),
  area-scoped like arrows; raids.ts and creatureCombat.ts skip stunned bodies.
  Knockback and chill are deferred to Phase 2.
- UI: rune bar shows the four slots + 📖 spellbook (`src/ui/spellbookPanel.ts`);
  Admin → Known spells grants any spell.
- 3D: Meteor reuses the storm marker in ember (`syncSpellImpacts`); nova ring,
  chain arcs and burn sparks through `CombatEffects` (new `nova` kind).
- Tests: `tests/unit/spellAreas.test.ts`, `tests/e2e/area-spells.spec.ts`
  (dev-chrome, GPU config). The three new spells have no in-world source yet —
  only Admin grants them until Phase 3 scrolls.

The open decisions at the end use the recommended defaults until the user
confirms or changes them.

## Outcome

Turn magic from four separate runes into a real spell school: a spellbook of
about 18 spells, a 4-slot loadout, area-of-effect attacks with readable
telegraphs, short status effects, and spell ranks. Add a small set of new tools
(spear, hand shield, bombs/potions, wands, grappling hook, lantern, spyglass)
so non-mages get area damage and the first-person world has more to do.

## Where magic stands today

- `src/simulation/magicStatus.ts` lists four runes: Bolt (learned from Lyra),
  Fireball (Earth Temple), Levitation (Fire Temple), Shield (Water Temple).
  One rune is selected at a time; keys 6–9 map to unlocked runes in bar order.
- `src/simulation/magicAbilities.ts` casts the selected rune. Bolt and Fireball
  fly as projectiles from `src/simulation/playerArrows.ts`.
- The Air Temple (`src/content/temples.ts`, "The Storm Crown") grants no rune yet. Its reward
  is **Gale** (wind-dash, confirmed 2026-12-06), not Thunderclap; see `elemental-temples-plan.md`.
- Mana pool, Magic / Mana / Mana Regeneration stats
  (`src/simulation/characterProgression.ts`), Magic Staff (1 MP per swing,
  adds spell power), and arcane equipment with mana bonuses already exist.
- Arcane Storm (`arcane-storm-implementation-plan.md`) already has a ground
  strike marker, a 3-second telegraph and a 2-tile radius impact, with rigs in
  `src/three/arcaneStormRigs.ts`. That is the model for player AoE telegraphs.

## Constraints that carry over

- Sim state is integers only (`canonicalizeGameState` throws otherwise): radii
  in whole pixels, durations in ticks, multipliers in basis points.
- Spell lights use the `worldLight` pool; never add real PointLights.
- First person is the design target; aim comes from `WorldScene.projectileAim`
  (look ray in first person, facing target in third person).
- Unlocks are earned, never purchased (same rule as blueprints).
- Tap attacks, Snare tames: no spell tames a creature.
- Online play: the sim must stay deterministic so spells replay identically on
  the host.

## 1. Spellbook and loadout

- `state.unlockedMagic` becomes the **spellbook** (every learned spell).
- New `state.equippedMagic: MagicAbility[]` holds up to **4** spells — the rune
  bar. Keys 6–9 map to loadout slots instead of unlocked runes.
- Changing the loadout happens in the Magic tab of the menu and at a
  **lectern**; it is blocked during a danger phase and while in combat
  (hit or attacked in the last 5 seconds).
- Migration: existing players get their unlocked runes equipped in bar order
  (at most four exist today, so nothing is lost).
- `MAGIC_ABILITIES` moves to a content file (`src/content/spells.ts`) with one
  row per spell: id, element, shape, cost, cooldown, range, radius, damage,
  status, rank table, unlock source. `castSelectedMagic` dispatches by shape,
  not by id.

## 2. Area-of-effect system

One helper, `src/simulation/spellAreas.ts`, resolves every shape against
raiders, creatures, temple parts and damageable structures:

| Shape | Aim | Notes |
|---|---|---|
| `self` | Centred on the player | Instant; Flame Nova, Thunderclap, Arcane Pulse |
| `ground` | Crosshair ground point within range | Telegraph ring, lands after a delay; Meteor, Earthquake |
| `cone` | Facing / look direction | Width in degrees, length in pixels; Frost Breath |
| `chain` | First target from the projectile path | Jumps to nearest N within a hop radius; Chain Lightning |
| `zone` | Ground point | Persists for N ticks, ticks every M ticks; Firewall, Healing Circle |

- Telegraph: ground spells show a ring at the target for their delay, reusing
  the Arcane Storm marker rig with a player-colour palette. Enemies may walk
  out of it; that is intended.
- Damage falloff: none in v1. Full damage inside the radius keeps it readable.
- Targets per cast are capped (default 8) so a crowded raid night stays cheap.

### Who area attacks hit (default)

Enemies only: raiders and hostile creatures, plus temple parts that accept
magic. Never residents, tamed creatures, other players or the caster.
Structures: only spells marked `breaksStructures` (none in v1).

### Resources (default)

Area spells do **not** harvest trees, stone or plants. Single-target Bolt keeps
its current behaviour. Earthquake may later get a deliberate "crack ore veins"
utility rank if gathering balance allows it.

## 3. Status effects

New integer countdowns on raiders and creatures (`statusUntilTick` per effect):

| Effect | Rule |
|---|---|
| Burn | X damage every 30 ticks for its duration; refreshing does not stack |
| Chill | Speed × 6,000 bps (40% slower) |
| Stun | No movement or attacks; bosses and the Stone Warden ignore it |
| Root | No movement, can still attack |
| Knockback | Pushed N pixels away from the source over 6 ticks, stopped by walls |

Each gets a small overhead icon and a tint on the 3D rig. Stun and root have a
diminishing-return window (same target can't be re-stunned for 3 seconds).

## 4. Spell list

★ marks an area spell. Costs and numbers are starting points for the Admin
balance sliders.

| Element | Spell | Shape | Sketch |
|---|---|---|---|
| Arcane | Bolt | projectile | Existing |
| Arcane | ★Chain Lightning | chain | Bolt rank-up path or own spell; hits 3, 70% per hop |
| Arcane | ★Arcane Pulse | self | Small damage + knockback ring, escape tool |
| Arcane | Blink | — | Teleport 4 tiles toward the aim, stopped by walls |
| Earth | Fireball | projectile | Existing (spends all MP) |
| Earth | ★Earthquake | ground | Large radius, low damage, stuns 1 s |
| Earth | Stone Spikes | ground | Small radius, roots 2 s |
| Earth | Stone Skin | self buff | +armour for 10 s |
| Fire | ★Meteor | ground | 1.5 s telegraph, high damage + burn |
| Fire | ★Flame Nova | self | Burn everything within 2 tiles |
| Fire | Levitation | toggle | Existing |
| Fire | Ember Light | utility | Floating light for 60 s (uses `worldLight` pool) |
| Water | Ice Shard | projectile | Damage + chill |
| Water | ★Frost Breath | cone | Channel; chills, low damage |
| Water | Shield | self buff | Existing |
| Water | ★Healing Circle | zone | Heals the caster (and party online) per second |
| Air | ★Thunderclap | self | Damage + knockback; from a scroll or a resident (Air's temple reward is Gale) |
| Air | Gale | dash | About 5 tiles for 15 MP; the Air Temple reward; opens the backtrack secrets |
| Air | Gust | cone | Big knockback; clears poison fog in the cone briefly |
| Air | Featherfall | toggle | No fall damage, slow descent |
| Air | Haste | self buff | +speed for 8 s |

### Spell upgrades (proposed 2026-12-06)

Goal: two players with the same spell at the same rank can play it very
differently. Upgrades change **behaviour**, not mostly power. The Magic stat
and staff spell power already scale damage ("one stat per promise"), so ranks
add little or no raw damage.

Three layers, each earned a different way:

| Layer | What it gives | How it is earned |
|---|---|---|
| Mastery ranks I → II → III | A choice point | Per-spell integer counter that counts **hits on real enemies** only (casting into the air does not count). A rare tome can grant one rank. |
| Paths | One pick per rank that changes how the spell behaves | Free; chosen at a lectern when the rank opens |
| Glyphs | Swappable modifiers that work on any spell; one slot opens per rank-up (0 / 1 / 2) | Crafted at the workbench from temple materials and trophies, using found glyph recipes (blueprint rule) |

Coins never buy power ("earned, not purchased"). Coins pay for **re-attuning**
a path at a resident and for cosmetics, a repeatable coin sink.

#### Paths

The table below was the first sketch. The built list (every spell, numbers
included) lives in `src/content/spellPaths.ts`; chill-based paths such as
Conductor and zone paths such as Scorched Earth wait for chill and zones.

Each pick is a trade-off, never a straight upgrade. Picks are 2–3 cards, not
free sliders (sliders collapse into one correct build and read badly on a
phone). Starting examples:

| Spell | Rank II | Rank III |
|---|---|---|
| Meteor | **Shower** (3 small, scattered) / **Cataclysm** (one huge, longer telegraph) / **Swift** (half telegraph, smaller radius) | **Scorched Earth** (leaves a burn zone) / **Impact** (knockback instead of burn) |
| Chain Lightning | **Forked** (more hops, less each) / **Focused** (2 hops, damage grows per hop) | **Static** (stuns the last target) / **Conductor** (prefers chilled targets) |
| Flame Nova | **Wide** (bigger ring, weaker) / **Inferno** (small ring, stronger burn) | **Phoenix** (heals per enemy hit) / **Rocket** (launches you up; combos with Levitation) |
| Levitation | **Glide** / **Long hover** | — |
| Shield | **Reflect** / **Absorb to mana** | — |
| Blink | **Two short hops** / **One long hop** | — |

Trade-off axes to build paths and glyphs from: power vs. mana cost; size vs.
speed (radius vs. telegraph or cast time); one big hit vs. many small ones;
instant vs. lingering zone; damage vs. status potency; cooldown vs. charges
(2 stored casts, slower recharge); range vs. area; mana vs. HP cost.

#### Glyphs

Starting set: **Echo** (recast at 40% one second later), **Siphon** (mana back
on kill), **Tether** (pulls enemies toward the impact), **Ward** (cast also
gives a small shield), **Quiet** (enemies don't aggro from it), **Blood** (cast
from HP when out of mana). Glyph crafting and re-attuning are restored by a
returning resident's questline (an enchanter), keeping the gradual rebuilding
of Elaris.

#### Spell signature

Cosmetic identity: a tint or trail per spell, plus a custom variant name
("Ash Rain" instead of "Meteor II-Shower"). Signatures are unlocked from
temples and achievements, not the shop.

#### Element reactions

Statuses react across spells, so the 4-slot loadout becomes the build:
Gust spreads burn, Ice Shard on a burning target makes a blinding steam cloud,
Chain Lightning hits harder on chilled targets. This may matter more for
"uniquely mine" than any single spell's paths.

#### Guardrails

- **Telegraphs survive every path.** Shower, Swift and Echo still show
  readable rings; wind-ups stay dodgeable. Homing paths stay missable (locks
  guide, never guarantee).
- **Lag budget.** Every path and glyph states its cost. Keep the 8-target
  cap, cap active zones per player, and Echo never stacks with Shower.
- **Temples key on element, not exact behaviour.** A path must never
  soft-lock a puzzle (Fire is tuned around Fireball spending all MP at 40 max
  MP).
- **Readable online.** Each path changes the visual (colour, shape, count).
  Effects stay on the `worldLight` pool.
- **Wands** found in loot may carry a random path, so players can try one
  before committing.
- **Save shape.** Per spell: rank, one choice index per rank, glyph ids, all
  small integers, with a migration. Deterministic for the host.
- Every path and glyph number goes on the Admin balance sliders.

## 5. How spells are earned

- **Temples:** each temple grants its element's headline spell (Air: Gale,
  decided 2026-11-18 and confirmed 2026-12-06).
- **Residents:** rebuilding questlines teach one spell each (keeps the agreed
  gradual rebuilding of Elaris). Furious residents refuse to teach, as Lyra
  already does.
- **Spell scrolls:** carried items found on jittered counters, like blueprints,
  with element-scoped pools. Studied at a lectern to learn. Raiders hunt a
  carrier, same as blueprints.
- **Wands** (see tools) let a player try a spell before learning it.

## 6. New tools

| Tool | Kind | Cost | Purpose |
|---|---|---|---|
| Spear | weapon | stamina | Longer reach; throw it, walk over to pick it up |
| Hand shield | off-hand | stamina while held | Hold to block frontal damage |
| Fire bomb / frost bomb | consumable | the item | Thrown ground AoE using `spellAreas.ts` |
| Health / mana potion | consumable | the item | Instant restore, shared cooldown |
| Wand | weapon | charges | 5–10 casts of one spell, no MP; found in loot |
| Grappling hook | utility | stamina | Pull to a ledge or roof in first person |
| Lantern | utility | oil | Carried light at night (pooled light) |
| Spyglass | utility | free | Zoom; reveals caches and beacons at distance |

Each priced button follows the carried/required cost rule (`ui/costs.ts`).
Bombs and potions are made at the workbench from owned recipes; their
recipes are found blueprints.

## 7. Phases

1. **Foundation** — spellbook + 4-slot loadout + migration, `spellAreas.ts`,
   status effects, telegraph ring rig. Ship Chain Lightning, Flame Nova and
   Meteor (one chain, one self, one ground spell). Unit tests per shape;
   e2e cast spec on the GPU Playwright config.
2. **Air Temple + element sets** — Gale as the Air reward (✅ built 2026-12-06; Thunderclap from a scroll or resident), then the rest
   of the table. Admin balance sliders for every spell row.
3. **Earning** — spell scrolls on counters, lectern study, resident teachers,
   mastery ranks from hit counters, paths chosen at the lectern.
3b. **Glyphs** — glyph recipes + crafting, one glyph slot per rank-up
   (0 / 1 / 2), re-attuning for coins, spell signatures. Deployed
   2026-12-06; recipes are found paper rather than a questline.
3c. **Element reactions** — only after paths have shipped and been phone
   tested.
4. **Tools** — spear, hand shield, bombs and potions first; wands, grappling
   hook, lantern, spyglass after.

Each phase ends with a deploy and the user's phone test before the next.

## Open decisions (defaults in use)

- AoE targets: **enemies only** — no residents, pets, players or self.
- AoE on resources: **no** harvesting by area spells.
- Loadout size: **4** slots.
- Loadout swaps: **outside danger phases and combat only**.
- Re-attuning a path: **coins at a resident** (alternatives: free, or never).
- Glyph slots: **one per rank-up** — 0 at Rank I, 1 at Rank II, 2 at Rank III
  (decided 2026-12-06).
- Element reactions: **after paths ship**, as their own phase (decided
  2026-12-06).
