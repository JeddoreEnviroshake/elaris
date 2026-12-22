# Spell Cores and Modifiers Plan

> Switched off 2026-12-21: players now use Spells and Runes (`runes-plan.md`). The engine and its tests stay in code.

Status — 2026-12-15: agreed (see Decisions). **Phases 1–5 built locally**,
practice dummies and Admin modifier sliders included (not deployed, not
committed). All six phases are built; the next step is the user's play test.

### Magic damage pass (step 1 of "rewarding magic")

Built and deployed 2026-12-15. User calls: magic did too little to
the Hollow, and **a spell always costs its own MP, whatever is slotted**. This
replaces every "Cost: +x% MP" and "costs both spells' MP" line below.

| Spell | Before | Now (before gear and staff) |
|---|---|---|
| Bolt vs raiders and creatures | 1 | 8 (still 1 vs scenery and structures) |
| Flame Nova | 8 | 14 |
| Meteor | 20 | 35 |
| Fireball vs living enemies | 1 per MP, no gear or staff | 2 per MP, plus gear and staff |

- Fireball's multiplier is `spells.fireball.enemyDamageBps`. The projectile keeps
  its plain per-MP figure, which temple seals and cores read, so temples play as before.
- `manaBps` is gone. Slots are a modifier's price. Echo still recovers 50% slower;
  Linger is now 25% slower and Cluster 30% slower.
- Carry casts its spell free at 40% damage (`modifiers.carry.damageBps`) and waits
  for the longer recovery. It never carries Fireball. A carried trap keeps the 40%.
- Save 151 / content 121. `upgradeSpellDamage` raises only the old shipped numbers,
  in saves and in published values; anything Admin had retuned stays.
- Tests: `tests/unit/spellDamage.test.ts`.

Next, after the user's play test (proposed, details not settled):
- **Step 3, path choices at levels 4, 7 and 10:** pure upgrades, reset by a teacher
  for coins. Paths make a spell stronger; modifiers change how it behaves.

### Spell levels (step 2 of "rewarding magic")

Built and deployed 2026-12-15. Wherever a line below says "rank", read "level":
Rank II is level 3 and Rank III is level 6.

- **XP per spell** (`content/spellLevels.ts`, `simulation/spellMastery.ts`). A level
  starts at 0, 100, 300, 650, 1,150, 1,800, 2,700, 3,900, 5,400 and 7,500 XP.
- **Earning it:** 1 XP for each HP the spell takes off a real enemy (never overkill)
  and 10 for a defeat. Shield gives 25 when raised in combat, Levitation 5 a second.
  Dummies, scenery, a companion's share and burning give none. Every burn is
  credited to Flame Nova whoever lit it, so burn XP would go to the wrong spell.
- **What a level adds:** 10% of base damage, rounded up, before gear and staff.
  Shield lasts 5% longer and Levitation floats 3% higher. MP never changes. Fireball's
  bonus is on its enemy damage only, so temple seals and cores play as before.
- **Slots** open at levels 3 and 6. The Gilded colour unlocks at level 6.
- **Gale** has no levels: it was never a mastery spell.
- **Showing it:** an XP bar on the cast button and in the spellbook, with the level,
  its bonus and the size of a hit. A level-up has its own banner because the hit line
  replaces the ordinary toast several times a second.
- `gameBalance.spellLevels` (Admin → Global Values → Spell levels) holds the shares and
  XP rates. The XP each level needs stays in code.
- Save 152 / content 122: uses become XP, keeping slots and the share of progress.
- Tests: `tests/unit/spellLevels.test.ts`, `tests/e2e/spell-mastery.spec.ts`.

### Phase 6 as built: finding combos

- **A cast keeps its modifiers.** Mine, Echo and Carry used to re-read the spell's
  slots when they went off, so a cheap Mine could be laid and upgraded for free
  afterwards. Each now stores its combo key (`combo`) and goes off as it was paid for.
- **Combos** (`content/masterworks.ts`): the key is the spell plus its acting
  modifiers, glyphs included, in table order (`lightning:chain+storm`). Names are
  generated from it ("Stunning Chain Bolt") and never saved.
- **Grimoire** (`simulation/grimoire.ts`, Magic → Grimoire): casts and best single
  hit per combo, enemies and practice dummies alike. Burns, reactions and a
  companion's share do not count. 300 combos are kept (4,939 are possible); the
  least-cast one makes room. **Use** slots a combo if its modifiers are learned and
  the rank allows it. The old Magic page is now the "Spells" sub-tab.
- **Masterworks**: 12 hidden recipes. A spell that *contains* the recipe has the
  bonus, whatever else is slotted; the larger recipe wins, then table order. Found
  by casting it. The page shows "???" and a hint until then, and the editor and
  wand belt leave an unfound bonus out. Each has its own colour on the existing
  effects. Lyra, Kael and Vaela each give two recipes away in their nearby lines.

  | Masterwork | Recipe | Bonus |
  |---|---|---|
  | Tempest | Bolt + Chain + Storm | +1 jump |
  | Volley | Bolt + Fork + Rapid | each dart +10% of the full hit (50% → 60%) |
  | Icicle | Bolt + Pierce + Frost | passes through 2 more |
  | Sunburst | Fireball + Burst + Fire | blast +0.5 tile |
  | Skipping Stone | Fireball + Ricochet + Water | +1 ricochet |
  | Dragon's Breath | Fireball + Fork + Linger | burning ground +1 s |
  | Event Horizon | Flame Nova + Mine + Linger | each hit drags 1 tile to the middle |
  | Permafrost | Flame Nova + Frost + Linger | chill +1 s |
  | Aftershock | Flame Nova + Earth + Echo | stagger +1 s |
  | Starfall | Meteor + Cluster + Storm | +2 blasts |
  | Mountainfall | Meteor + Stun + Earth | stun +0.25 s |
  | Tidebreaker | Meteor + Water + Knockback | throw +1 tile |

- **Wands** (`content/wands.ts`, `simulation/wands.ts`): Bolt, Flame Nova or Meteor
  with two modifiers, at least one not learned while any remain. No Fireball (the
  temples are tuned round earning it), no Carry. 20/12/8 charges, the spell's own MP,
  no spell, rank or modifier needed. A belt of 3 outside the Bag that survives defeat;
  a full belt or Break gives 3 Arcane Dust. Found in 25% of strongboxes, 35% of storm
  caches and on about every 25th raider, once the player has a first spell. Drawn
  with the fifth rune or **X**; picking a rune puts it away. What a wand holds comes
  from the world seed and `wandsFound`.
- Reach, Siphon and Quiet slotted in the player's own spell still act on a wand of
  the same spell. Blood and Ward do not.
- Admin → Global Values has Masterworks and Wands sections
  (`gameBalance.masterworks`, `gameBalance.wands`).
- Save 150 (still unreleased) gains `grimoire`, `wands`, `drawnWandId`, `wandsFound`.
- Tests: `tests/unit/grimoire.test.ts`, `tests/e2e/grimoire.spec.ts`.

### Phase 5 as built: triggers

- Four modifiers, all fitting Bolt, Fireball, Flame Nova and Meteor, each with
  a rune page, an Admin card and a Magic tab line:

  | Modifier | What it does | Cost | Page source |
  |---|---|---|---|
  | Cluster | 4 bomblets round where it ends, 1 tile, 30% each, land 0.2 s later | +60% MP | raiders (Epic) |
  | Echo | The whole cast again from the same spot 0.5 s later, free | +80% MP, recovery ×1.5 | storm caches (Epic) |
  | Mine | Laid instead of cast: where a Meteor would land, else 1 tile ahead. Arms in 0.5 s, goes off when an enemy or dummy steps within 1 tile, fades after 60 s, 3 at most | +30% MP | thicket, site strongboxes (Rare) |
  | Carry | Where it ends, casts the next damage spell on the rune bar (wrapping, never itself) | both spells' MP, the longer recovery | storm caches (Epic) |

- `src/simulation/spellTriggers.ts` is the engine. `castPacketSpell` is now the
  one cast entry for all four damage spells (`castProjectileSpell` and
  `castAreaSpell` are wrappers).
  - Echo and Carry book a `SpellDeferredCast` in `spellField.casts`; mines live
    in `spellField.mines`.
  - `advanceSpellTriggers` runs after `advanceSpellField` each tick.
  - A triggered cast runs through the ordinary launchers with the player's
    position briefly moved to the point. A carried or mined Meteor falls in
    0.2 s on that spot.
- Depth limits:
  - a carried cast drops Carry and Echo;
  - an echo drops Echo;
  - a mine's cast drops Mine and Echo;
  - bomblets and zone pulses carry no trigger (`triggerFreePayload`);
  - only the middle forked projectile and the first meteor carry.
- Aim of a carried spell: on along the line from the caster through the end
  point. From the caster's own feet (a Nova), it aims at the nearest enemy.
  A carried projectile flies through the bodies its carrier already struck.
- Carry with nothing else on the bar keeps its slot and the editor says
  "carries nothing · put another damage spell on the rune bar".
- Saves: casts (≤16), mines (≤3), Cluster bomblets (`cluster: true`, any damage
  spell) and payload `carry`/`cluster` are validated. Still save 150.
- The renderer skips telegraph rings for bomblets (no meshes made mid-fight).
  Mines flash a ring when laid and every second while armed.
- Tests: `tests/unit/spellTriggers.test.ts` (9). Unit suite 2,177 passed and
  the build is OK. e2e: Bolt with Carry → Nova on an arena post
  (`output/trigger-carry.png`), with Magic tab and Admin counts updated. The
  magic e2e set passes 9/9.
- Not yet: a lasting mine marker (only the ring flash); Admin sliders for
  reaction numbers.

### Phase 4 as built: reactions and the other infusions

- **Earth, Water, Air** are element modifiers, so a spell can carry one of six elements.
  - Earth: stagger, 2 s. It breaks a raider's wind-up; the body moves at 80% and
    takes 120% from every fresh hit.
  - Water: soak, 4 s.
  - Air: a 1-tile gust (a light knockback). A Knockback modifier in the same
    spell replaces it.
  - Each has a rune page (Rare: Air in the thicket, Earth in the mountains,
    Water in the marsh), an Admin card and a Magic tab line.
- Two new statuses, `stagger` and `blind`, each with a marker colour and icon.
  A blinded body's attacks deal 0, using the Weaken hook in raids.ts and
  creatureCombat.ts.
- Reactions: `src/content/spellReactions.ts` (table + numbers) and
  `resolveReactions` in spellAreas.ts.
  - A reaction reads the statuses that were on the body *before* the hit, so a
    spell never reacts with what it brings itself. It works whoever applied the
    status.
  - Every reaction share is a plain strike, so a reaction never sets off another.
    Each reaches at most 6 other bodies.

  | Reaction | Status + element | What happens |
  |---|---|---|
  | Electrocute | Soak + Storm | Spends the soak; hits every soaked enemy within 3 tiles for 50%, spending their soak and shocking them |
  | Freeze | Soak + Frost | 1 s stun (immunity window applies) |
  | Shatter | Chill + Earth | Spends the chill; an extra 100% hit |
  | Steam | Burn + Frost | Spends the burn; a 2 s cloud, 1.5 tiles, blinds every 0.5 s. It is a zone with `reaction: 'steam'`, counted against the 3 zones |
  | Firestorm | Burn + Air | The burn spreads, with its remaining pulses, to enemies within 2 tiles |
  | Drench | Soak + Air | The soak spreads, with its remaining time, to enemies within 2 tiles (not in the original table; Air's "spreads Soak") |
  | Overload | Shock + Fire | Spends the shock; 50% to enemies within 1 tile, thrown 1 tile back |

- Every hit path checks reactions:
  - modified casts (`landOne`);
  - plain area casts (`applyHitEffects`);
  - a plain Fireball, which carries fire. A plain Bolt is arcane and never reacts.
- Presentation:
  - each reaction draws a burst in its own colour and names itself over the hit
    line ("Electrocute!");
  - the practice readout lists the reactions set off on dummies;
  - the Magic tab has a Reactions list.
- Tests: `tests/unit/spellReactions.test.ts` (10). Unit suite 2,168 passed and
  the build is OK. e2e: a soaked arena post electrocutes (`practice-dummy.spec.ts`),
  and the Magic tab lists 20 modifiers and 7 reactions. Screenshot:
  `output/reaction-electrocute.png`.
- Not yet:
  - Admin sliders for reaction numbers (they live in `REACTION_NUMBERS`);
  - the tempo modifiers Heavy, Thrift and Overcharge (plan "Tempo and cost");
  - the utility "Self" modifiers.

### Practice dummies and modifier sliders (Phase 3 follow-up)

User call (2026-12-15): dummies live in the arena and can be built, not at the
Workbench.
- `src/simulation/practiceDummies.ts`: dummies are derived, never saved.
  - Every training post in an arena that stands: Elaris before the fall, and the
    Hollowmarch Arena. A ruined arena has no posts.
  - Every built **Practice Dummy**, a new 1×1 facility (6 wood, 4 fiber). It
    needs no particular room or yard; its blueprint comes at level 4 with the
    first weapons; unlock quest "Target Practice".
- A dummy is a spell target of kind `dummy`:
  - Area spells, Chain, Storm arcs, Burst, Linger, Ricochet, arrows, Bolt and
    Fireball all reach it, and it takes and shows every status.
  - It never falls, never moves (Knockback and Pull do nothing), and takes no HP.
    So it gives no rank progress, Siphon, heal, quest or bounty.
  - A Mark on it is spent as on an enemy.
  - It has no HP pool, so raiders ignore it.
- Readout: `src/presentation/practiceReadout.ts`. One line over the hit line
  for 3.5 s, e.g. "Practice · 3 hits on 2 dummies · 10 damage · 5 per second ·
  stunned, shocked". The count restarts after 4 s without a hit.
- Status icons over dummies use the same marker pool as enemies.
- Admin → Global Values → **Spell Modifiers**: every number of the 12 core
  modifiers plus the extra MP each adds, in `gameBalance.modifiers`.
  - The packet rules, Ricochet's seek and the editor/Magic tab summaries
    (`modifierSummary`) read these live numbers.
  - Numbers a modifier needs to act (jumps, projectiles, radii, durations) must
    stay above 0.
  - Save 150 (unreleased) gains the table in the same migration.
- Tests: `tests/unit/practiceDummy.test.ts` (6). e2e `practice-dummy.spec.ts`
  (arena post + built dummy + Admin section) passes on dev-chrome with GPU.
  Screenshots: `output/practice-dummy-arena.png`, `output/practice-dummy-built.png`,
  `output/admin-modifiers.png`.
- Not covered: melee and tap-to-attack do not target dummies, and a camera
  lock cannot pick a dummy. Aiming at one works.

### Phase 3 as built

- Content: `src/content/spellModifiers.ts`: the 12 core modifiers, plus the five
  glyphs as modifiers, with fits, extra MP (basis points of the spell's cost) and
  numbers in `MODIFIER_NUMBERS`. Chain fits Bolt and Meteor; Fork, Pierce,
  Ricochet and Burst fit Bolt and Fireball; Stun, Knockback, Linger, Fire, Frost,
  Storm and Rapid fit all four damage spells.
  `src/content/modifierPages.ts`: one findable page per core modifier
  (`chain-rune` …), riding the carried-blueprint pipeline in the thicket,
  mountain, marsh, raider, storm-cache and site pools. Rare, except Chain, Fork
  and Linger (Epic).
- State: `learnedModifiers` (book order) and `spellMastery[spell].modifiers`
  (slots). `src/simulation/spellModifierSlots.ts`:
  - learn, slot and unslot; rank opens 1/2/3 slots; one element per spell.
  - Changes work anywhere, even mid-fight, from the next cast, and never touch a
    running recovery. Only the first `rank` slots act.
- Packet: modifiers are pure transforms (`coreModifier` in spellPacket.ts).
  `preparePacket` folds their MP in. `packetPayload` is what survives the cast:
  - effects, chain, arc, burst, linger, pierce and bounces;
  - it is stored on projectiles (`PlayerArrow.payload` / `hitIds`), meteor
    impacts and linger zones (`spellField.zones`, at most 3).
- Resolver (spellAreas.ts):
  - `resolvePacketHit` lands a hit's effects, then Chain's hops, then Storm's
    arcs from every body reached, so an arc never steals a hop.
  - `resolvePacketEnd` runs Burst and Linger. One resolution never hits a body
    twice, and stays within 12 hits.
  - Projectiles: Fork fans, Pierce flies on, and Ricochet re-aims at the next
    enemy within 6 tiles (walls are rare in the open world).
  - Bolt's damage now carries the packet multiplier.
- Visuals: chain and arc hops draw from the hit point. Zones pulse as a ground
  ring, and an element modifier recolours the spell.
- Retired:
  - Paths: `pendingPathPicks` is 0 and picks are refused. The re-attune service
    has nothing to sell.
  - Glyph crafting, stash and sockets.
  - Chain Lightning as a spell. Every way of learning it (Vaela, scroll, Admin)
    teaches Bolt + Chain + Storm.
- Save 150 / content 120: `migrateSpellModifiers` in migrations.ts.
  - Picked paths become modifiers where one matches (Rapid, Reach, Chain, Stun);
    every other pick refunds 30 coins.
  - Known, stashed or socketed glyphs are learned; socketed ones are slotted.
  - Chain Lightning becomes Bolt: Bolt takes the higher rank, slots Chain first
    and Storm if there is room, and takes Chain Lightning's rune-bar slot.
  - Validators cover slots, the learned list, payloads, zones and arrow hitIds.
- UI: the Magic tab and spellbook editor (Edit on any earned spell). It shows:
  - slot chips and empty slots;
  - a live line with MP, recovery and what the spell does;
  - an Add button per learned modifier that fits, with the reason when one is
    refused;
  - colour and name, as before.
  The Magic tab lists all 17 modifiers, learned or not. The cast button and the
  spell lines quote the modified MP.
- Tests: `tests/unit/spellModifiers.test.ts` (13). The glyph, mastery, area and
  packet tests were rewritten for modifiers. Unit suite 2,152 passed;
  typecheck clean; `npm run build` OK. e2e `spell-mastery.spec.ts` (4) and
  `area-spells.spec.ts` pass on dev-chrome with GPU flags
  (`tmp/modifier-shot/config.ts`); screenshots in `output/spell-modifiers-*.png`.
- Not yet (dummy and sliders now built, see above):
  - a persistent ground mark for zones (each pulse draws a ring instead);
  - Phoenix, Shower and the other unmatched paths have no modifier yet (refunded).

### Phase 2 as built

- `src/simulation/spellStatus.ts`: statuses burn, stun, root, chill, shove
  (knockback/pull), soak, shock, mark, weaken, with helpers `spellMoveStep`
  (root/shove = 0, chill = exactly 60% spread over ticks), `spellWeakenedDamage`
  (75%, min 1), `spendSpellMark` (+30% on the next hit from any source, then
  spent), `spellStatusTargets` / `spellStatusesOn` for presentation. Stun and
  root share `SPELL_CONTROL_IMMUNITY_TICKS` (3 s); the rest refresh.
- Packet effects (`PacketEffect`) gained `chill | root | soak | shock | mark |
  weaken` (ticks) and `knockback | pull` (px); `applySpellEffect` in
  spellAreas.ts applies them, `from` = where the hit came from (previous chain
  hop, the caster for a nova). Shoves run 6 ticks in whole pixels, stop at
  walls (`solidBoundaryBetween`, half-pixel back), blocked ground
  (`raidGroundBlocked`, now exported) and dungeon walls; pull never overshoots.
  Dungeon bosses ignore stun, root, chill and shoves.
- Hooks: `stepRaider` and `stepCreature` read `spellMoveStep`; raider hits on
  the player and on structures and creature bites read `spellWeakenedDamage`;
  `damageRaider` / `damageWildCreature` spend a Mark (new optional
  `spendsMark` arg; burn pulses pass false). Soak and shock do nothing alone
  until reactions (Phase 4).
- Projectile packets (Bolt, Fireball) do not carry on-hit effects yet; Phase 3
  persists them on the projectile.
- Save: the validator accepts every status kind and a signed `dx`/`dy` on
  shoves only. No schema bump: nothing in play applies the new kinds until
  Phase 3, which bumps with its modifier state.
- Look: `src/three/spellStatusMarkers.ts`, a fixed pool of 24 bodies, a tinted
  ring underfoot in the first status's colour and up to three icon badges
  overhead, shown in first person; no lights, all materials built once.
  Screenshots via `tmp/status-shot/` (dev server, GPU flags).
- Not yet on Admin sliders (chill 60%, weaken 75%, mark 130%, immunity 3 s,
  shove 6 ticks); they join the modifier tuning in Phase 3.
- Tests: `tests/unit/spellStatuses.test.ts` (10). Unit suite 2,145 passed;
  typecheck clean.

### Phase 1 as built

- `src/simulation/spellPacket.ts`: `SpellPacket`, `SpellModifier`,
  `MODIFIER_PHASES` (tempo → element → delivery → effect → payload, then id),
  `applyModifiers`, `enforceBudget` (`SPELL_PACKET_BUDGET` 12 hits / 8
  emissions; extra emissions fold into `damageBps`), `buildSpellPacket`,
  `preparePacket`, `castWithPacket` (shared respawn → cooldown → MP checks,
  pays only when the launcher reports ok) and `packetManaCost`.
  `areaSpellDefinition` moved here and is re-exported from `spellAreas.ts`.
- Launchers: `launchProjectilePacket` (playerArrows.ts, one projectile per
  emission) and `launchAreaPacket` (spellAreas.ts: chain / self / ground).
  `fireLightningBolt`, `fireFireball` and `castAreaSpell` are thin wrappers.
- Chain Lightning is core `arc` until Phase 3 rebuilds it as Bolt + Chain + Storm.
- Strict parity: each core keeps exactly the effects it had (chain stuns, nova
  burns + Phoenix heal, strike burns/stuns at landing, still read from the live
  definition when the meteor lands). Bolt still reads its per-target table on
  landing, so `damageBps` does not reach Bolt yet; Phase 3 persists it on the
  projectile.
- `playerModifiers` returns none until Phase 3 adds learned modifiers to state.
- No save change. Tests: `tests/unit/spellPacket.test.ts` (11); full unit
  suite 2,135 passed; typecheck clean. No e2e run (no visible change). Supersedes the "paths" and
"glyphs" parts of [magic-and-tools-plan.md](magic-and-tools-plan.md) once
agreed.

## Goal

A spell is a **core** (the main action: what you cast) plus **modifiers**
(what radically changes how it behaves). Modifiers compose, so the player can
experiment and land on a build that feels like theirs:

- Bolt → a single arcane dart.
- Bolt + **Chain** → the dart jumps from hollow to hollow.
- Bolt + Chain + **Stun** → every hollow it jumps to is stunned.
- Bolt + Chain + Stun + **Fork** → three darts, each chaining and stunning.

Seven cores × ~28 modifiers × three slots is over 20,000 builds before
elements, reactions and Carry combos. Most must *work*, not just exist.

## What it borrows

| Game | Idea taken | How it shows up here |
|---|---|---|
| Noita | Wand = spell + modifiers; *trigger* spells carry another spell | Modifiers transform one cast; **Carry** casts your next loadout spell where this one lands |
| Path of Exile | Support gems link to any skill, each adds a mana multiplier | Any modifier fits any core it makes sense for; each adds cost |
| Magicka / Divinity: OS | Elements combine; statuses react | One element infusion per spell; statuses react across spells and players |
| Genshin Impact | Apply-then-trigger reactions | Soak → Storm = Electrocute, Chill → Earth = Shatter |
| Vampire Survivors / Hades | Hidden "evolutions" and duo boons | Secret **Masterwork** combos with a name and a small bonus |
| Risk of Rain | Stacking procs, readable chaos | Every modifier has a visible tag on the cast; hard packet cap keeps it cheap |
| Breath of the Wild cooking | Discovery journal for found recipes | The Grimoire records every combo you've cast |

## Core rule: the cast packet

Every cast builds one **SpellPacket** (integers only), then modifiers
transform it in a fixed order, then one resolver runs it. No modifier ever
special-cases a core by id.

```
packet = core.base()                 // shape, damage, range, speed, radius, element
for mod in sort(mods, by phase):     // Tempo → Element → Delivery → Effect → Payload
  packet = mod.apply(packet)         // pure function, data only
resolve(packet)                      // spellAreas / playerArrows dispatch by shape
```

- **Delivery** modifiers add travel rules (`chainHops`, `forkCount`, `pierce`,
  `bounces`, `seek`).
- **Effect** modifiers append to `onHit[]` (stun, root, pull…). Every hit the
  packet makes runs every `onHit` entry, which is why Chain + Stun stuns every
  hop with no extra code.
- **Payload** modifiers append to `onEnd[]` (burst, linger, cluster, carry).
- Order inside a phase does not matter, so the player never has to think about
  slot order. The one exception is Carry (see Triggers).

### Budget (the no-lag rule)

- At most **12 hits** and **8 live projectiles** per cast, **1 Carry** deep,
  **3** lingering zones and **3** mines per player.
- When modifiers would exceed the cap (Fork 3 × Cluster 4 × Chain 3), the
  packet splits its damage across the cap instead of spawning more. The
  spell still feels bigger; the frame cost stays fixed.
- Each modifier adds mana (in basis points over the core's cost) and some add
  recovery. The editor shows the final MP and recovery before you commit.

## Cores

Seven cores cover every aim style. Existing spells map onto them so nothing
learned is lost.

| Core | Shape | Base behaviour | Comes from |
|---|---|---|---|
| **Bolt** | projectile | Fast arcane dart, low cost | Existing (Lyra) |
| **Fireball** | charged projectile | Spends all MP for damage | Existing (Earth Temple); temple-tuned, keeps the all-MP rule |
| **Nova** | self ring | Burst around you | Was Flame Nova (Kael) |
| **Strike** | ground target | Telegraphed impact after a delay | Was Meteor (scroll) |
| **Beam** | channel | Continuous line, drains MP per second | New |
| **Wave** | cone | Short wide sweep in front | New (was Frost Breath) |
| **Sigil** | placed rune | Sits on the ground, fires its effect when triggered or after a delay | New |

Shield, Levitation and Gale stay **utility spells**: they take only the Self
modifiers below in v1 (Shield + Burst = the shield explodes when it breaks).

Chain Lightning stops being a spell: anyone who learned it gets the **Chain**
modifier and the **Storm** infusion, and a migration rebuilds their old Chain
Lightning as Bolt + Chain + Storm so their loadout plays the same.

## Modifiers

Each one says what it does and what it costs. Numbers start here and all go on
Admin → Global Values sliders.

### Delivery: how it travels

| Modifier | Effect | Cost | Fits |
|---|---|---|---|
| **Chain** | On hit, jumps to the nearest enemy within 3 tiles; 3 hops, −25% per hop | +40% MP | Bolt, Beam, Strike |
| **Fork** | Splits into 3 at a 20° spread, 50% damage each | +50% MP | Bolt, Fireball, Wave |
| **Pierce** | Passes through up to 3 enemies | +25% MP | Bolt, Fireball, Beam |
| **Ricochet** | Bounces off walls twice | +20% MP | Bolt, Fireball |
| **Seek** | Curves toward your lock, turn-limited (missable) | +30% MP, −15% speed | Bolt, Fireball |
| **Boomerang** | Flies out and returns, can hit each enemy twice | +35% MP | Bolt |
| **Lob** | Arcs over cover and lands like a Strike | +20% MP | Bolt, Fireball |
| **Orbit** | Circles you 3 times, then flies off | +40% MP | Bolt, Sigil |
| **Travel** | A Nova or Wave fires from a moving point that flies forward | +40% MP | Nova, Wave |

### Effect: what it does to each target hit

| Modifier | Effect | Cost |
|---|---|---|
| **Stun** | 0.5 s stun; same target immune for 3 s; bosses ignore it | +40% MP |
| **Root** | 1.5 s no movement, can still attack | +30% MP |
| **Knockback** | Push 2 tiles away, stopped by walls | +20% MP |
| **Pull** | Drag 2 tiles toward the hit point | +30% MP |
| **Mark** | Next hit from any source (or any player) deals +30% | +20% MP |
| **Siphon** | +1 MP per hit, +2 per defeat | −20% damage |
| **Weaken** | Target deals 25% less damage for 4 s | +25% MP |

### Payload: what happens when it ends

| Modifier | Effect | Cost |
|---|---|---|
| **Burst** | Explodes 1.5 tiles at the end, 70% damage | +40% MP |
| **Linger** | Leaves a 3 s zone that re-applies its effects each second | +50% MP |
| **Cluster** | Scatters 4 small copies, 30% damage each | +60% MP |
| **Echo** | Repeats the whole cast 0.5 s later at the same spot | +80% MP, +50% recovery |
| **Mine** | Waits as a trap until an enemy steps near (3 max) | +30% MP |
| **Carry** | Casts your **next loadout spell** where this one ends | Both spells' MP |

### Element: one infusion per spell

| Infusion | Status it applies |
|---|---|
| **Fire** | Burn: damage every 0.5 s |
| **Frost** | Chill: 40% slower |
| **Storm** | Shock: small arc to one neighbour |
| **Earth** | Stagger: interrupts wind-ups, +20% damage, −20% speed |
| **Water** | Soak: no damage of its own, sets up reactions |
| **Air** | Gust: light push, spreads Burn and Soak |

Cores keep a default element (Nova and Strike fire, Bolt arcane); an infusion
replaces it.

### Tempo and cost

| Modifier | Effect |
|---|---|
| **Overcharge** | Hold to charge up to 2× damage and size |
| **Rapid** | −40% recovery, −30% damage |
| **Heavy** | +50% damage, +50% recovery |
| **Blood** | Pays missing MP with HP (2 HP per MP) |
| **Thrift** | −30% MP, −20% range |
| **Reach** | +30% range, +15% MP |

### Self (utility spells only)

**Burst** (Shield explodes when it breaks), **Thorns** (Shield reflects 3
damage), **Trail** (Gale leaves a Linger zone of your infusion), **Quiet**
(creatures more than 4 tiles away stay calm).

## Reactions

Statuses react no matter whose spell applied them, so two players with
different builds combo naturally online, and one player's loadout becomes a
combo plan.

| Present | Hit with | Reaction |
|---|---|---|
| Soak | Storm | **Electrocute**: shock jumps to every soaked enemy within 3 tiles |
| Soak | Frost | **Freeze**: 1 s stun (uses the stun immunity window) |
| Chill | Earth | **Shatter**: consumes chill for +100% damage |
| Burn | Frost | **Steam**: 2 s cloud; enemies inside lose their target |
| Burn | Air | **Firestorm**: burn spreads to enemies within 2 tiles |
| Shock | Fire | **Overload**: small explosion, knockback |

## Triggers: Carry

Carry is the Noita idea and the deepest source of combos. A spell with Carry
casts the **next spell in your loadout** from wherever it ends, using that
spell's own modifiers.

- Bolt (Carry) → slot 2 Nova (Pull) = a dart that lands and yanks a crowd in.
- Strike (Carry) → slot 3 Sigil (Mine, Frost) = a meteor that leaves frost traps.
- Depth is 1: a carried spell's own Carry is ignored. Both spells' MP is paid
  up front; both go on recovery.

## Finding combos

- **Grimoire** (Journal → Magic): every combo you've cast, auto-named
  ("Stunning Chain Bolt"), with times cast and best hit. Gives the "collect
  them all" pull without forcing it.
- **Masterworks**: about 12 hidden exact combos with a name, a unique visual
  and a small bonus. Bolt + Chain + Storm = **Tempest** (+1 hop). Nova +
  Pull + Mine = **Event Horizon**. Residents drop hints in dialogue; finding
  one fills its Grimoire page.
- **Practice dummy** at every Workbench: cast anything for free, see hit
  numbers. Cheap to build, and the main reason experimenting feels safe.
- **Wands** in loot carry a random core and two random modifiers, so players
  try modifiers before they own them.
- **Presets**: save up to 4 loadouts and switch between them anywhere.

## How it fits what exists

| Today | After |
|---|---|
| Ranks I–III from landed hits | Kept. A rank opens a modifier slot: Rank I = 1, II = 2, III = 3 |
| Paths (one pick per rank) | Retired. Most become modifiers (Forked → Fork, Shower → Cluster, Rapid/Heavy → Tempo, Impact → Stun). Picked paths convert to their modifier, else refund the re-attune coins |
| Glyphs (crafted copies, stash cap 9) | Become modifiers. Recipes stay found paper registered at a Workbench, but a modifier is **learned once** and usable on every spell |
| Colour echoes | Kept as cosmetics, each with its small echo |
| Status countdowns (burn, stun) | Extended with chill, root, knockback, pull, soak, shock, mark, weaken |
| Spell scrolls, teachers, temples | Teach cores and modifiers. Temples grant a core or an infusion of their element |

Modifiers are earned, never purchased: found recipes (blueprint counters),
resident questlines (keeps the gradual rebuilding of Elaris), temple rewards,
and trophies from tough enemies.

## Guardrails

- **Integers only**: basis points, ticks, whole pixels. Deterministic for the
  host.
- **No lag**: the 12-hit / 8-projectile budget is enforced in the resolver, not
  per modifier. A perf test casts the worst combos in a 20-raider night.
- **Readable**: each modifier adds a visual tag (trail colour, ring, spark), all
  on the `worldLight` pool, no real lights.
- **Missable**: Seek and Chain obey "locks guide, never guarantee".
- **Telegraphs survive**: Strike, Echo and Cluster still show their rings.
- **Temples key on core and element**, never on an exact combo, so no build
  soft-locks a puzzle; Fireball keeps spending all MP.
- **No taming by spell**: Snare stays the only way.

## Phases

1. **Packet engine.** SpellPacket, phase-ordered modifiers, budget-enforcing
   resolver. Port Bolt, Fireball, Nova, Strike with no change in behaviour
   (unit tests compare old and new damage and hits).
2. **Statuses.** Chill, root, knockback, pull, soak, shock, mark, weaken, with
   rig tints and overhead icons, and the stun immunity window.
3. **First 12 modifiers + editor.** Chain, Fork, Pierce, Ricochet, Stun,
   Knockback, Burst, Linger, Fire, Frost, Storm, Rapid. Magic tab spell editor
   (core card, slots, live MP / recovery / one-line description), practice
   dummy. Migration: paths and glyphs to modifiers, Chain Lightning to Bolt +
   Chain + Storm.
4. **Reactions + the rest of the infusions.**
5. **Triggers.** Carry, Echo, Mine, Cluster.
6. **New cores.** Beam, Wave, Sigil.
7. **Discovery.** Grimoire, Masterworks, wands with random modifiers, presets.

Each phase ships on its own and waits for the user's phone verdict.

## Decisions (user, 2026-12-15)

1. **Modifiers change anywhere, even in combat and danger phases.** No
   Workbench needed. Guardrail: a swap takes effect on the next cast, and the
   spell keeps its current recovery (swapping never resets a cooldown). Presets
   switch anywhere too.
2. **Learned once.** A modifier, once learned, fits every spell it suits. No
   crafted copies, no stash.
3. **Slots by rank for now.** Rank I = 1, II = 2, III = 3. Capacity points
   stay a possible later change.
4. **Paths are retired.** Picked paths convert to their modifier; any with no
   match refund their re-attune coins.

Still open: **element fusions** (Fire + Frost = Steam as a single infusion,
Magicka style), left out of v1 to keep one element per spell readable.
