# Combat Feel — Build Plan

Make overworld fighting a contest of reading and reacting instead of a damage race.
Today a raider or creature in reach lands a hit on a fixed cadence
([creatureCombat.ts `contactAttack`](src/simulation/creatureCombat.ts:331),
[raids.ts](src/simulation/raids.ts:558)) that the player cannot see coming or
avoid, and the player answers by tapping one button. The winner is decided by
stats before the fight starts.

This plan adds **visible wind-ups the player can step out of**, a **counter window**
that rewards doing so, and then — only after a phone playtest — enemy patterns,
stamina decisions, spell combinations and impact feel.

It builds on [combat-overhaul-plan.md](combat-overhaul-plan.md) (weapons are Tools,
one sticky-target action button, Phases 1–6 shipped) and does not replace it.

---

## Design decisions (locked)

**Dodging is movement, not a button.** An attack resolves at impact against the
player's position *then*. Step back or sideways during the wind-up and it misses.
No new button: the movement pad and free movement already exist, and phones have
no room for another control. (A dedicated dodge roll is a later option, Phase 4.)

**Every hit is telegraphed.** No enemy damage lands without a wind-up the player
could have seen. Wind-up length is per species/kind data, never random.

**Counter, not parry.** A dodged attack leaves the attacker *open* for a short
window. A player hit inside it deals bonus damage and staggers. Timing the
button against an incoming hit (parry) is not used: on a phone, with network
latency later, a reactive tap window is unfair. Reading and stepping is not.

**Stagger becomes general.** `staggerUntilTick` already exists for taming
([tameChance.ts:115](src/simulation/tameChance.ts:115)). A counter stagger uses
the same field, so a well-fought creature is also easier to snare. Raiders get
the same optional field.

**Sim decides, presentation shows.** Wind-up start, impact tick, miss/hit and
open window are all simulation state (deterministic, seeded, integer ticks).
Rigs, rims, sounds and hit-stop read that state and never write it.

**No camera motion.** No screen shake, camera kick or tilt on hit or dodge
(motion sickness — see memory `camera-tilt-motion-sickness`). Being hit is shown
with a brief red edge vignette and a sound; landing a hit with enemy flinch,
flash and hit-stop on the *enemy*.

---

## Cross-cutting constraints

- **Integers only.** All new fields are whole ticks or whole pixels;
  `canonicalizeGameState` throws on anything else. Never set a field to
  `undefined` — omit it.
- **Seeded RNG only** (`src/simulation/rng.ts`). Phase 1 needs none.
- **No lag.** The new logic runs only for enemies already hunting the player
  (the same set that calls `contactAttack` / the raider player-attack branch
  today). No new per-frame scans over all enemies; no new lights (presentation
  uses `worldLight` / existing materials, per `scenery-lights-use-worldlight`).
- **Save schema.** Currently `SAVE_SCHEMA_VERSION = 121`
  ([src/config/versions.ts](src/config/versions.ts)). New optional state fields
  need no backfill, but any new balance fields on raider kinds or creature
  definitions that are persisted in `state.gameBalance` need a migration.
- **Admin-tunable.** Wind-up and open-window lengths go into the existing
  Admin balance panel for raiders/creatures, validated like the arcane storm's
  telegraph (wind-up must be shorter than the attack cooldown).
- **Lane split.** Sim (`src/simulation/*`, `src/config/balance.ts`,
  `src/content/*`) overlaps codex's lane; rigs, HUD and audio are ours. Do not
  `git stash` this tree.
- **E2E.** `npm run build` first; hardware-GPU config `tmp/fp/playwright.gpu.config.ts`;
  open via `openApp('?localBalance=1')`; poll IndexedDB, never toasts. The
  Browser pane cannot run the game loop.

---

## Phase 1 — Wind-up, dodge, counter (one raider kind)

The go/no-go. Built on the **Scavenger** only (30 HP, 6 damage, 45-tick
cooldown, slow), so it can be judged on a phone before anything else commits.

### Simulation

**Edit:** [src/content/raiders.ts](src/content/raiders.ts) — `RaiderDefinition` gains
- `windupTicks?: number` — absent keeps today's instant hit (all other kinds in Phase 1).
- `openTicks?: number` — counter window after a miss.

Scavenger: `windupTicks: 30` (0.5 s at 60 ticks/s), `openTicks: 45`.

**Edit:** `RaiderState` in [src/simulation/state.ts](src/simulation/state.ts:600)
- `windupStartTick?: number`, `impactTick?: number` — set when a wind-up begins,
  cleared when it resolves.
- `openUntilTick?: number` — set on a miss.
- `staggerUntilTick?: number` — set by a counter hit.

**Edit:** the player-attack branch in [raids.ts](src/simulation/raids.ts:550)
1. In reach, cooldown ready, no wind-up running → start one
   (`impactTick = tick + windupTicks`). Do **not** deal damage yet.
2. While winding up the raider stops stepping (it is committed), so moving away
   actually gains distance.
3. At `impactTick`: resolve against the player's current position with reach
   `ATTACK_REACH_SQ`. Cover (`solidBoundaryBetween`) and the magic shield are
   checked here, at impact, exactly as today.
   - In reach → today's damage formula, set `nextAttackTick`.
   - Out of reach → **miss**: set `openUntilTick = tick + openTicks`,
     `nextAttackTick = openUntilTick + cooldown/2`. Record a dodge
     (`state.combatStats.dodges` counter, optional) for Phase 6 rewards.
4. Kinds without `windupTicks` keep the current instant path untouched.

**Edit:** `damageRaider` / `strikeRaiderMelee` / `firePlayerShot`
- Hit while `tick < openUntilTick` → damage × `COUNTER_DAMAGE_BPS` (15000 =
  1.5×, integer via `multipliedDamage`), set `staggerUntilTick = tick + 30`,
  clear `openUntilTick` (one counter per opening).
- A staggered raider neither moves nor starts a wind-up.
- Result gains `countered?: boolean` so the HUD can label it.

### Presentation

**Edit:** [src/three/raiderRigs.ts](src/three/raiderRigs.ts) — wind-up pose driven by
`(tick - windupStartTick) / (impactTick - windupStartTick)`: weapon raised and
drawn back, body leaning in. A red rim on the weapon brightens toward impact.
Open window: weapon dropped, slumped pose. Stagger: knocked-back flinch.

**Edit:** [src/audio/stateSounds.ts](src/audio/stateSounds.ts) — from state diffs:
wind-up start (grunt/whoosh-in), miss (whiff), counter (heavy impact). No sim
calls into audio.

**Edit:** damage numbers — counter hits render larger, gold, labelled
`Counter`. Dodged hits show a small grey `Dodged` over the player's edge of view.

**New:** a red screen-edge vignette pulse on taking damage (DOM/CSS overlay, no
camera movement).

### Tests

- Unit: wind-up resolves at the impact tick, not before; leaving reach during the
  wind-up misses; cover and shield are checked at impact; counter only within
  the window and only once; staggered raider does not wind up; kinds without
  `windupTicks` behave exactly as before (snapshot an existing raid test).
- Unit: all new fields stay integers through `canonicalizeGameState`.
- E2E: player steps away during a Scavenger wind-up → HP unchanged in IDB;
  stands still → HP drops.

### Go/no-go (user's phone)

- Can the wind-up be read in first person at normal fighting distance?
- Is 0.5 s enough on a phone's movement pad? (Admin slider to tune live.)
- Does stepping out and swinging back feel good, or fiddly?

Nothing past Phase 1 starts until the user approves the feel.

---

## Phase 2 — Roll out to all raiders and creatures

**Status 2026-12-26: built (save 169) and deployed (`index-UeZRQ2Op.js`), not
committed or phone-tested.** All eight raider kinds and all nine wild species now wind up,
can be dodged and can be countered. The Poacher (28 / 40) has an ordinary
wind-up; its ranged version is still Phase 3. Temple and dungeon bosses are
unchanged. The creature glow (`creatureBodies.ts`) and the ranged shot
(`creatureTells.ts`) are plain stand-ins for the final art.

- Wind-up and open values for every raider kind, by character:
  - **Scavenger** 30 / 45 (baseline).
  - **Breaker** 50 / 70 — slow, heavy, a long opening (the charger).
  - **Stalker** 18 / 25 — fast and hard to read; punishes standing still.
  - **Drifter** 30 / 45, weak; good for new players.
  - **Poacher** — see Phase 3 (ranged).
- Creatures: move `contactAttack` to the same wind-up → impact → miss/open
  flow, with `windupTicks` / `openTicks` on each creature's `encounter`
  definition. A counter stagger raises the tame chance through the existing
  `stagger` part, so dodging well and snaring is one loop.
- Shared helper `src/simulation/enemyWindup.ts` so raiders and creatures cannot
  drift apart (same pattern as one strike function for all targets).
- Admin panel rows + validation (wind-up < cooldown).
- Migration backfilling the new balance fields in `state.gameBalance`.

## Phase 3 — Behaviour patterns, not just stats

Each kind gets one recognisable pattern, data-driven like fishing's
gentle/steady/darting/surging:

- **Charger (Breaker):** wind-up then a short lunge along a fixed line;
  sidestepping beats it, backing straight off does not.
- **Skirmisher (Stalker):** quick jab, then retreats a few tiles before
  re-engaging — rewards the bow.
- **Ranged (Poacher):** fires a slow, visible projectile at the player's
  position at release; sidestep to avoid. Projectile is sim state with integer
  position, capped to one live shot per Poacher.
- **Shield-bearer (new kind):** front hits deal 25%; flanking, magic or a
  counter breaks the guard.

## Phase 4 — Stamina as a decision

- **Heavy swing:** hold the action button past a threshold → 1.75× damage,
  costs 3× SP, longer recovery. A heavy hit during an open window always staggers.
- **Rhythm combo:** three hits each within a window of the last → the third
  is free-heavy. Mistimed taps reset it. Shown as three small pips by the
  action button.
- **Optional dodge step:** a double-tap on the movement pad gives a short burst
  for SP. Only if Phase 1 testing shows walking out is too slow on phones.

## Phase 5 — Spell combinations

Using the existing statuses in [spellStatus.ts](src/simulation/spellStatus.ts):
- Soaked (water) + lightning → shocked (stun + bonus damage).
- Slowed/chilled + fire → burst, ends both.
- Burning + wind → spreads burning to adjacent enemies (cap 3).
Combinations live in one table so the spellbook can show them once discovered.

## Phase 6 — Impact feel and skill rewards

- Hit-stop on the enemy rig (≈60 ms, presentation only), 2–4 px knockback
  interpolated in the rig (sim position unchanged unless Phase 3 adds a real
  knockback), white flash, flinch.
- Skill pays: dodges and counters in one fight raise the bounty (e.g. +10% per
  counter, capped) and count toward trophy defeat counters. Integer coins only.
- Combat-stats line in the Codex (dodges, counters, best streak).

---

## Out of scope

- Camera shake, kick or tilt of any kind.
- Player-side block/parry button.
- Changes to taming beyond the shared stagger.
- PvP balance (online multiplayer is planned separately in
  [online-multiplayer-plan.md](online-multiplayer-plan.md); wind-ups resolving on
  sim ticks keep this server-authoritative-friendly).
