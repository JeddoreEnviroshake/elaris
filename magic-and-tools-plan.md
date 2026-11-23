# Magic and Tools Expansion Plan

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
- The Air Temple (`src/content/temples.ts`, "The Storm Crown") grants no rune yet.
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
| Air | ★Thunderclap | self | Damage + knockback; the Air Temple reward |
| Air | Gust | cone | Big knockback; clears poison fog in the cone briefly |
| Air | Featherfall | toggle | No fall damage, slow descent |
| Air | Haste | self buff | +speed for 8 s |

### Spell ranks

Each spell has ranks I–III. Rank-ups come from **casting experience** (a
per-spell use counter, integer) or a rare **tome**. Ranks change numbers only:
radius, damage, duration, extra chain hops. No new rules per rank.

## 5. How spells are earned

- **Temples:** each temple grants its element's headline spell (Air:
  Thunderclap).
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
2. **Air Temple + element sets** — Thunderclap as the Air reward, then the rest
   of the table. Admin balance sliders for every spell row.
3. **Earning** — spell scrolls on counters, lectern study, resident teachers,
   ranks from cast counters.
4. **Tools** — spear, hand shield, bombs and potions first; wands, grappling
   hook, lantern, spyglass after.

Each phase ends with a deploy and the user's phone test before the next.

## Open decisions (defaults in use)

- AoE targets: **enemies only** — no residents, pets, players or self.
- AoE on resources: **no** harvesting by area spells.
- Loadout size: **4** slots.
- Loadout swaps: **outside danger phases and combat only**.
