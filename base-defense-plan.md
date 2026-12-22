# Homestead defense

## Implementation checkpoint

Phases 1–3 have a playable first pass. Open Bag → Stats → Homestead defense or use a War Table before a raid. Build a purified room outside the protected perimeter. Stay in that area through dawn. The roster and settlement live in src/simulation/raids.ts and src/simulation/homesteadDefense.ts. The Stats panel and result card live in src/ui/homesteadDefense.ts. Save data is optional and requires no conversion of older worlds.

Phases 4–6 have a playable local first pass. Open Bag → Stats → Homestead defense while standing within seven tiles of a structure. Pick a structure by coordinates. Fittings inherit the host footprint and use the existing repair and half-refund demolition actions. The coverage toggle shows loaded turret ranges in green, empty ones in amber and uncovered boundaries in red. These are geometric estimates. A disabled workbench remains at 1 HP until repaired.

| Host | Fitting | Wood | Iron ingots | Effect |
|---|---|---:|---:|---|
| Ground-level wall | Spike barricade | 6 | 1 | 8 damage to one nearby Hollow per second |
| Door or gate | Reinforced gate | 8 | 2 | 180 HP and blocks Hollow while retaining player passage |
| Turret | Ballista | 12 | 4 | Three times the damage, twice the cooldown, four extra tiles and Breaker priority |
| Floor or prepared ground | Fire trap | 4 | 2 | 18 area damage within two tiles every four seconds |

The third defense introduces a Stalker and the fifth brings Breakers. Existing regional and magical scaling still applies. Beginning with the fourth defense, even milestones draw one seeded event. Long Night splits the existing danger window into two groups with a gap between warnings. Living enemies can persist into the gap. The saved emergence queue and second-wave tick recover the timing. Events pay 1.5× rounded down, Blood Moon and boss wins pay 2×, capped at eight fragments.

After 9, 14 and 19 recorded victories, accept the next challenge at the selected base during daylight. Skipping it keeps the offer. A failed attempt needs a fresh acceptance. Bosses use crowned variants of the Stalker, Scavenger and Breaker. Defeat the champion and hold the base to earn its trophy. Older worlds start counting victories from the first tracked win after this update. Prior streaks are preserved.

Post resting creatures by day. Guard, intercept, patrol, heal and repair each spend one of twelve stamina per action with a two-second cooldown. Each defender earns up to three bond XP per defense. Repair uses one carried wood during a lull. Exhausted creatures recover at the next live defense. Recall in Stats before changing roles or dispatching an expedition. Losing a post or housing recalls the defender.

The main rules are in src/simulation/siege.ts, raids.ts and homesteadDefense.ts. See src/ui/garrison.ts, src/three/siegeArt.ts and src/presentation/workerCreatures.ts for presentation. Run tests/unit/homesteadDefense.test.ts for simulated waves, travel, save validation, events, defenders and purchases. The six homestead browser checks in tests/e2e/night-raid.spec.ts use seeded state and real controls at two viewport widths.

Phases 7–9 have a playable local first pass. Open Bag → Stats → Homestead defense within seven tiles of a structure.

- **Unattended defense.** Designate a Storage Box or Warehouse for arrows and repair wood. Supply reaches eight tiles, or fourteen with Tavi. An assigned Quillfinch can still load from nearby ordinary storage. Remote combat accounts for coverage, ammunition, traps, wall condition and defender duties. Each area settles once per cycle during play. Closing the game advances no raids. Bosses still require acceptance.
- **Collection.** The first three eligible areas in area-key order per cycle earn supplies. Keep the purifier standing and defeat at least one attacker for two arrows. A full clear pays one Hollow Fragment and half the arrows fired, rounded down to a minimum of four and a maximum of 24. Collect at local storage. Unclaimed supplies carry forward alongside the latest report, including after a chest is lost. Rebuild storage to collect. Arrows that do not fit remain available.
- **Resident support.** Each free toggle depends on the resident’s own completed chapter, rebuilt workplace and current availability. Mara protects walls, Garrick trains turret crews, Kael improves guard strikes, Lyra extends tower range, Elowen improves stamina recovery, Tavi extends supply range and Bram shortens defender cooldowns. Raids never rebuild Elaris.
- **Elarium towers.** Fit an empty turret fitting slot for one Elarium after learning a Temple spell. Fireball adds six damage, Levitation adds three tiles of range, Shield reduces area wall damage by 20 percentage points and Gale reduces cooldown by 25%. Learned effects combine. One or more towers attract one extra Hollow per area before event modifiers.
- **Decorations.** Preview, place, move or recall the first-win banner, three-win streak banner, ten-win gilded crest and three boss trophies. Each can be displayed once on an existing structure. Losing the structure returns the decoration to the collection. Displays have no combat or collision effects.

See src/simulation/remoteDefense.ts, src/simulation/defenseLegacy.ts and src/three/defenseHonors.ts. Seeded desktop and touch browser journeys cover the shelter through the first boss display, including the rendered tower and trophy. In three passive ballista comparisons all bases held. Two seeds matched exactly. On seed 19, terrain delayed two live attackers, yielding three kills and six shots versus five kills and ten shots remotely. Remote combat samples perimeter approaches without simulating navigation.

Still pending are unassisted campaign pacing, larger layouts, physical phone profiling, custom boss models and obstacle-aware creature movement. Patrols and interceptions currently use straight-line movement. The coverage view does not predict enemy routes. Leave supply theft out until tested.

## Balance playtest

The original 4×3 wooden room reached the 14-enemy ceiling on night one. One stack of arrows killed eight, and hiding earned three fragments. The original prepared late-game layout earned 876 coins after ammunition and repairs per minute of danger. Those results drove the following changes.

- Scale the rating contribution with the square root of rating. Cap it at two extra attackers initially and raise the limit by one every two raids. Keep the existing raid clock, wave cap, blueprint heat, magic, events and boss opt-in.
- A surviving purifier with zero kills earns one fragment and preserves the streak. No coins, XP, victory, banner or boss progress. A three-star victory pays 20 extra coins after event multipliers.
- Limit tracked wave bounties to equal shares of 260 coins plus 12 per prior world raid, capped at 480. Each kill pays the smaller of its usual bounty and its rounded-down share. Unused shares expire. The forecast shows the projected total and how many bow hits the wave needs.
- Trade one fragment for six arrows in Stats, including after all permanent upgrades are owned. A full bag cancels the trade. Remote clears now recover part of the ammunition cost.

### Reproduce the trials

Run in PowerShell with the ordinary simulation defaults.

```powershell
$env:DEFENSE_TRIALS='10'
npm.cmd test -- --configLoader native --silent=false --reporter=verbose tests/unit/defenseBalance.test.ts
Remove-Item Env:DEFENSE_TRIALS
```

Tests use seeds 7 through 106 in steps of 11. Each scenario has ten fresh 4×3 wood rooms with a purifier and bed. The simulation advances every raid tick and stops at death or dawn. Player input is idle except for the bow, which attempts a shot every 0.6 seconds. The test runs an unattended copy of each setup as well. The third ring uses four spells and the prepared layout has all three permanent upgrades. No resident buffs or defenders. Bosses are explicitly accepted in their own scenarios.

| Live scenario | Wins / 10 | Perfect / 10 | Deaths / 10 | Mean arrows | Mean net coins |
|---|---:|---:|---:|---:|---:|
| First, walls alone | 0 | 0 | 0 | 0 | −9.6 |
| First, bow | 10 | 10 | 0 | 15 | 103.6 |
| First, one turret | 10 | 10 | 0 | 20 | 95.3 |
| Fifth, walls alone | 0 | 0 | 6 | 0 | −17.6 |
| Fifth, one turret | 10 | 0 | 0 | 55 | 32.7 |
| Fifth, two ballistas | 10 | 10 | 0 | 35.4 | 271.2 |
| Commander, two ballistas | 10 | 10 | 0 | 38 | 341.3 |
| Burrower, two ballistas and tower | 10 | 10 | 0 | 54.3 | 385.3 |
| Colossus, two ballistas and tower | 9 | 7 | 0 | 76 | 356.4 |
| Twentieth, walls alone | 0 | 0 | 10 | 0 | −15.2 |
| Twentieth, one turret | 1 | 0 | 9 | 38 | −5.3 |
| Twentieth, two ballistas and tower | 10 | 7 | 0 | 65.5 | 369.5 |
| Same cost, one ballista moved opposite | 10 | 7 | 0 | 67.5 | 368.6 |

Net coins deduct ammunition ingredients at sale value and estimated repair or replacement materials. Excludes initial construction, tool wear, lost inventory, ground loot and fragment value. One minute chopping with three seconds between trees gave gross wood values of 128, 152 and 152 coins for wooden, stone and iron axes. These are opportunity-cost estimates. The first wave now takes five wood and five stone in bow ammunition. Ten additional three-raid runs kept wall damage and bow wear, topped arrows up to 25 each raid and bought reinforced walls after raid three in every run, averaging 55 shots.

Moving a ballista made little difference in the small room. The remote late-game prepared base cleared 15 attackers with 38 arrows and recovered 19. Even undefended remote purifiers survived one fresh wave, so track ruined walls and repeat travel before making remote raids harsher. The scripted trials skip gathering for construction, travel, leveling and intervening threats. They do not measure human preparation time or physical phone performance.

## Design and scope

A player should know what is coming, decide where to spend a limited supply of arrows and materials, see exactly what survived, and buy a visible improvement before the next attack. Good construction should eventually make travel safe. Preserve the [resident rebuilding campaign](elaris-rebuilding-plan.md), sanctuary rules, the first shelter tutorial and the [Temple progression](temple-overhaul-plan.md). Never roll back a return, consume a quest keepsake, or advance the clock while the game is closed.

Each phase below is an independently testable release. Numbers are initial playtest values. Keep combat authoritative in the deterministic simulation, use integer state and existing seeded wave generation, and derive presentation from that state. No new guaranteed Elarium or blueprint income until existing drop rates have been measured.

## 1. A result worth defending

- Start tracking the first live area that actually schedules Hollow against at least one exposed purified room. Snapshot area, cycle, queued enemy IDs, exposed destructible structures and original targets. A wilderness wave, practice roster, fully protected town, empty queue or old save halfway through an untracked raid earns no bonus.
- Count only deaths from that roster via damageRaider, including turret and companion finishes. Compare original structure IDs at dawn. Replacement and demolition count as losses. Damaged walls still standing are successes. Leaving the area forfeits the bonus even on return, since travel clears the queue. Show that rule before combat. No second attempt within the cycle.
- At the raid-to-safe boundary, settle once before clearing the pool. Lose if all original purifiers are gone or the player left. One star if at least one survives, two if every original target survives, three if every tracked structure survives and the whole roster dies. Stars rate structural survival. Advancing the victory count requires at least one kill.
- Pay 10/15/40 coins, 20/30/40 XP and 2/3/4 fragments for victories in addition to ordinary kills. Store a last report with losses, kills by source, payout and successful defense streak. A skipped night leaves the streak alone. Show a dismissible dawn card and retain the report under Stats. Save only bounded history and validate optional fields at load.
- Verify each rating, departure, damaged walls, unrelated deaths, full inventory, reload before and after settlement, skipped waves and repeat ticks. Check the report with touch controls and during other reward notices.

## 2. Forecast and preparation

- Share wave, spawn level, target selection, and turret stats with combat. Compare loaded volley damage (capped at the unattended shot budget per turret) to forecast enemy HP. Label the estimate as ranged firepower. It excludes player fighting, wall delay, placement and overkill. Never promise a win.
- Stats shows the local threat clock, enemy counts, risk, empty turrets, repairs and shelter eligibility. Mirror raid information at the War Table. Preserve fog and storm guidance. Switch to actual kill progress once scheduled. Avoid recalculation on every animation frame.
- Follow-up spatial view with phase 4 routing data. In build mode draw range circles, covered approaches and unguarded perimeter segments. Highlight a specific breach tile only when path analysis supports it. Include a text alternative and a touch toggle.
- Verify by changing ammo, damaged sections, upgrades, location, blueprint heat and magic. Check both phone and desktop, zero turrets, protected areas and non-raid cycles.

## 3. Hollow Fragments

- Store a whole-number wallet independent of inventory slots. Buy permanent world-wide training once per upgrade under Stats. Check cost and ownership again in simulation. Display effects, price, balance and owned state. Persist purchases with the normal game save.
- Initial choices are reinforced walls (10, reduce incoming Hollow wall damage by 25%), improved mechanism (15, +25% turret damage rounded up) and quick draw (20, 20% shorter turret cooldown). Apply wall and damage bonuses to both live and remote combat, with cooldown affecting live fire only. Show adjusted damage in turret controls. Keep ordinary facility levels compatible.
- Target the first purchase after three strong defenses. Review time to first purchase and whether players consistently skip one option. Introduce spikes, gates, ballistas and towers with phase 4 assets and automatic loading in phase 7. Avoid selling unusable plans.
- Test exact funds, insufficient funds, duplicate clicks, corrupted saves, legacy defaults and unchanged baseline balance. Compare identical seeded encounters before and after purchases.

## 4. Tactical construction

- Add placeable spike barricades, reinforced gates, ballistas and fire traps one at a time following the buildable checklist in outlands-and-bases-plan.md. Define footprint, recipe, placement, HP, repair, salvage, collision, art, sounds and codex entries. Reuse existing trap work where available.
- Give Scavengers a weak boundary preference, Stalkers a flank, Breakers a marked siege line and Spitters a ranged angle blocked by walls. Budget path searches across ticks. Keep warning rings outside safe rooms and preserve roof support targeting.
- Start with recoverable workshop interruption and a repair action after a breach. Prototype stolen common supplies with a recoverable cache only after testing. Protect rare equipment, stored creatures and quest items.
- Compare equal-cost compounds under identical waves. Confirm layered layouts save ammunition and reduce losses. Test gates, stacked walls, repairs and overlays in both views and profile crowded fights on mobile.

## 5. Raid progression and events

- Use defended raid milestones for introductions. Start with Scavengers, introduce flanks by raid 3 and a Breaker siege at 5, then commander at 10, Burrower at 15 and Colossus at 20. Reconcile existing magic and regional scaling before changing live rosters.
- Add one seeded modifier at a time, starting with Swarm, then Siege Night, Blood Moon, Elarium Frenzy and Long Night. Preview counters, reward multiplier and duration. Cap simultaneous enemies. Save the wave index and remaining intermission time.
- Require explicit player readiness for bosses. Keep pending fights until accepted. Telegraph tunnels and large attacks with audio and ground markers. Grant a unique trophy once and repeatable currency within a cap.
- Verify repeatable seeds, mid-wave saves, leaving, death, missed appointments and exact-once boss rewards. Tune against early gear, magic builds and late automated bases.

## 6. Creature defenders

- Reuse creature IDs and existing worker and companion roles. Assign one guard post or patrol per eligible creature, with a recall action. Prevent simultaneous following, work and guard benefits.
- Ship stationary guard and interceptor first, then patrol, healer and between-wave repair. Define ranges, cooldowns, targeting and material limits. If a post falls, return to housing or safe recall. A defeated defender rests and can be recovered.
- Show assignment, condition, contribution and bond gained. Cap bond per raid. Test housing demolition, travel, incapacitation, role changes and saves. Compare simulation cost at maximum roster.

## 7. Reliable unattended defense

- Extend settleBase with coverage, surviving wall HP, defender roles and an optional loader drawing from designated storage. Reserve only actual ammo and repair materials spent. Keep one settlement per area and cycle, including travel across the boundary.
- Store earned supplies in a persistent claim record keyed by base and cycle. A chest transfers only what fits and retains the rest. Cap remote payouts across bases to discourage empty outpost farming. No automatic boss attempts.
- Compare remote reports with seeded live no-input runs and tune divergence. Test full bags, simultaneous losses, reloading while claiming, missing chests, destroyed facilities and extended offline time.

## 8. Residents and magic

- Gate optional services by each resident's own completed chapter and availability. Mara offers reinforcement variants, Garrick training, Kael guard drills, Lyra ward tuning, Elowen recovery, Tavi supply contracts and Bram preparation meals.
- Respect displacement and permanent deaths. Keep core defense accessible independently. Never use a raid milestone to restore a shop. Keep the municipal Ward distinct from personal defenses.
- Prototype an Elarium tower and one elemental effect per earned Temple ability. Forecast attraction alongside benefits. Check pre-fall, ruins, partial rebuilding in different orders, restored sanctuary and old Temple completions.

## 9. Visible achievements

- Award unique banners for first victory and streaks, trophies for bosses and cosmetic finishes for mastery. Store earned IDs independently from placed copies. Allow reclaiming destroyed decorations without duplicating rewards.
- Give cosmetics zero combat rating, no raid targeting and no routing advantage. Provide previews, placement ghosts, labels, compact mobile layouts and low-cost distant rendering.
- Verify reload, duplicate victories, removal, travel and permanent ownership. Run the full unit suite, production build and desktop and phone journey from first shelter through first trophy before release.

## Playtest decisions

Record time spent preparing, arrows fired, repair costs, payout, breach location and deaths for ten early and ten advanced raids. Compare costs to ordinary gathering over the same period. A prepared defense should yield a surplus and an unprepared one should teach a specific fix. Revisit rewards before increasing frequency or damage. Keep deployment separate from implementation.
