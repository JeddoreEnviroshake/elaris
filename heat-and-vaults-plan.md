# Hollow Heat, Warden Vaults and the Recall Flare

Agreed 2026-12-19. The user asked for ongoing fun and challenge, then chose:

1. **Hollow Heat**: each area remembers how much you have stirred it up. Looting
   and killing there raises it; it cools on its own over time. More heat means
   harder guards, more roamers and better loot. At the top, a Hollow Lieutenant
   comes hunting.
2. **Warden Vaults and the Recall Flare**: Phase 6 of `outlands-and-bases-plan.md`
   (vaults, keys, extraction), built here and tied to Heat.

Read `outlands-and-bases-plan.md` "How to work in this repository" first. All of
its rules apply: integers only, counters not rolls, no `git stash`, extend
rather than rewrite, the camera never moves on its own, and no lag.

## Heat

State: `state.regionHeat: Record<areaKey, { heat, atTick }>`. Sparse: an area
has a record only once something warmed it. Current heat is derived lazily,
with nothing ticking per frame:

    current = max(0, heat - floor((tick - atTick) / heatDecayTicksPerPoint))

Heat is 0–100 and is shown as four tiers:

| Tier | Heat | Name | Effect |
| --- | --- | --- | --- |
| 0 | 0–24 | Quiet | none |
| 1 | 25–49 | Stirred | guards +1 level, +1 roamer |
| 2 | 50–74 | Hunted | guards +2 levels, +2 roamers, +1 uncommon loot pick per container |
| 3 | 75–100 | Lieutenant | guards +3 levels, +3 roamers, +2 uncommon loot picks; a Hollow Lieutenant hunts you |

What warms an area (all in `gameBalance.outlands`, Admin-tunable):

| Action | Heat |
| --- | --- |
| Crate searched | 8 |
| Strongbox searched | 15 |
| Vault door opened | 30 |
| Site guard killed | 4 |
| Roamer killed | 2 |
| Recall Flare lit | 10 |

Default cooling: one point per 360 ticks (6 s), so a full region cools in about
ten minutes. Elaris (`0,0`) and temple instances never take heat.

**The Lieutenant** is one roamer of the toughest roaming kind at its spawn level
+3, flagged `lieutenant: true`. It spawns out of sight already chasing, ignores
the leash, and drops a Vault Key when killed. Killing it cools the area by
`heatLieutenantCooling` (40), which drops the area out of tier 3. That is also why
no extra state is needed to stop a second one appearing straight away.

The extra loot picks are a `heatTier` input to the pure `siteContainerLoot`. It
defaults to 0, so every existing roll is unchanged.

## Warden Vaults

- At most one per area, in ring 2 or more, in about half of those areas (by a
  hash of the seed and area). Id `${areaKey}:vault`. Laid out in the same steppable
  generator as the sites, after them, so it never moves a site and adds no
  frame spike.
- Site kind `warden-vault`: two crates (scrap iron, clockwork, arcane dust;
  lens or construct core uncommon) and the **vault door** as its strongbox.
- Four guards (`vaultGuards`): Sentinel, Watcher, Sentinel, Watcher (built
  2026-12-19, save 155), at 2 levels above the ground plus the Heat bonus. A
  Watcher that spots the player wakes the whole vault; construct guards hold
  the chase out to the Watcher's sight + 2 tiles.
- The door needs a Vault Key to start (the button reads `0/1 Vault Key` when
  short). The key is spent only when the search completes, so an interrupted
  search never costs one. The door takes `vaultDoorSearchTicks` (240).
- Door loot: 1–2 ancient alloy, 1–2 construct cores, 80–150 coins, a
  Cornerstone, a guaranteed blueprint (raider pool, Epic ceiling) and a
  guaranteed Rare equipment piece.
- Refills with the other sites; the key is what stops farming.

**Keys** come from counters, not rolls: every ~6 strongboxes searched
(`strongboxesPerVaultKey`, jittered by `sourceTarget` under the progress key
`vault-key`), plus one from every Lieutenant.

## The Recall Flare

- Handcrafted from the Make tab like the Cloth Mask: 2 arcane dust, 1 lens,
  2 fiber. No blueprint; the salvage is the gate.
- Lit from the Bag (Use). It sets `state.activeRecall = { x, y, completesAtTick }`
  with a `recallChannelTicks` (600) channel and is consumed. Lighting it adds heat
  and alerts every roamer and guard within `recallAlertTiles` (20).
- You may move and fight, but leaving `recallRadiusTiles` (3) of the flare
  cancels it and the flare is lost.
- When the channel ends, the scene calls `completeRecall`. It goes to the first
  bed (by the same ordering as respawn), or to Elaris if you have no bed, with
  the existing fade cut through the area transition.
- It refuses during a pending respawn, inside a temple, or while another recall
  is running.

## Migration

Save 154: add `regionHeat: {}` and `activeRecall: null`, and backfill the new
`outlands` fields from defaults. No content change is needed for existing
sites: vaults are derived, and only ring 2+ areas gain one.

## Not in this pass

Construct raider kinds and their rigs, a dedicated vault model (it uses the
site ruin with its own colour), compass marks for the flare, a heat-scaled
mission board, and multiplayer ownership of heat. In multiplayer, heat should be
shared world state.
