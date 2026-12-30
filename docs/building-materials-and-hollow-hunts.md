# Building materials and Hollow hunts

**Design proposal for a first playtest.** Give builders a predictable way to learn a complete set of parts. Give explorers a way to learn it sooner by finding two specific Hollow. Keep the cost of each wall, floor and repair in ordinary materials.

At level 4, a player can follow the east road from Elaris to Verdant Reach. Two Scavengers carry enough Scrap Iron to learn wood construction at a Workbench. The player can replace the walls of their first shelter before the town falls. A player who stays home can claim the same set at level 6. Both can spend later finds on improving their workshop.

## 1. When a builder can use each material

| Material | Earliest Workbench lesson | One-time cost for a full set | Free level reward | Current free reward |
| --- | --- | --- | --- | --- |
| Thatch | Starting shelter | Free | Room at 1, yard at 3 | Same |
| Wood | Level 4 | 4 Scrap Iron for nails | 6 | 10 |
| Stone | Level 8 | 2 Glass Lenses for surveying | 12 | 15 |
| Metal | Level 14 | 2 Clockwork for fittings | 18 | 20 |

The biggest change is wood. The free reward moves from 2,700 cumulative XP to 1,000, leaving 750 XP to try it before Elaris falls. Stone moves from 5,950 to 3,850 XP and metal from 10,450 to 8,500. This gives an early shelter upgrade while keeping the longest stretch of play between stone and metal.

Each set teaches the **floor, wall, door, ceiling, ground, fence and gate** together. Include the Stone Pillar with stone. Keep Wood Stairs and Wood Pillar at level 1, Workbench at 4, Wood Bridge at 10, Stone Bridge and the remaining stone tools at 15, and iron tools at 20. Retain every other starter, tutorial and level reward.

**Make iron production reliable.** Add the Stone Pick to level 7 and the Furnace to level 8. The pick currently comes at 15 and the Furnace has no guaranteed level reward. Players need a tier 2 tool for metal deposits under default rules. They should be able to mine ore and run an indoor Furnace as they begin helping residents after the Fall at level 8. A private Workbench must suffice throughout the ruins period.

**Let a paid batch finish.** A base Furnace queues four ingots but stops after one finished ingot. Let finished ingots occupy their existing queue slots until collected, up to 4, 6 or 8 at Furnace levels I, II or III. Keep serial processing, costs, speed, indoor checks, and atomic collection. Preserve work in progress through reload and offline progress. Make save validation use the same level capacities. It currently rejects queues longer than four.

This keeps material gathering meaningful. The opening shelter's eight floors, eleven walls and one door cost **21 wood, 53 stone or 53 ingots** when built from scratch, excluding ceilings and furnishings. An iron civic stage alone costs 15 ingots. At two ore and one wood per ingot that's 30 ore and 15 wood, with four collections in a base Furnace instead of fifteen.

### Learning early

- Offer the lessons within the existing Blueprints and Workbench flow. Use the same proximity and public bench availability checks as registration. A player must explicitly choose to spend salvage. Accept it from any existing source, including strongboxes and Watchers.
- Individual finds can still teach a single part early. A lesson only fills gaps. Charge `ceil(full cost × missing recipes / recipes in set)`. For example, knowing four of seven wood parts brings the price down to two Scrap Iron. Show the exact price and free level before spending.
- At the free level, queue all missing parts for the existing claim action. Offer **Claim free** instead of charging for pending items. Never charge for a complete set. Keep unregistered papers for the player to use, sell or scrap. Newly learned parts work with placement, batch building and upgrades immediately.
- Keep town projects independent. No lesson, hunt, new fee or Homestead Rating requirement belongs in a resident chapter. Preserve individual returns, ghosts, civic stages, curing time, daily limits and protection milestones. Reserve Elarium for its existing uses.

## 2. Which Hollow to hunt

| Hollow | Two dependable destinations | Drop from one regional guard | Why return after learning the set |
| --- | --- | --- | --- |
| Scavenger | Verdant Reach (1, 0) and Fallowmere (1, 2) | 2 Scrap Iron | Storage Box, Furnace and Workbench upgrades |
| Stalker | Sylvaren (2, 0) and Kestrel Crossing (2, −2) | 1 Glass Lens | Air Purifier and War Table upgrades, Recall Flares |
| Breaker | Cinderpost (−3, 0) and Ironwatch (0, −3) | 1 Clockwork | Furnace, Workbench and Turret upgrades |
| Spitter | Hollowmarch (−2, −2) and Stillwater (−1, 3) | 1 Arcane Dust, plus 1 Elarium every second rewarded Spitter | Civic rebuilding, charter pledges and Recall Flares |

These are **fixed quantities**, even on high-level guards. Drop the items on the ground at the defeated enemy. Count Spitters across regions and saves. The first drops dust and shows “Elarium 1/2”. The second drops dust and one whole Elarium and resets the count. Use the existing `cornerstone` item. No new inventory fragments.

Today the four raid Hollow have no individual material drops. The player earns one Elarium every 25 live raider defeats, including unrelated guards and constructs. **Replace that shared reward with the Spitter rule.** Honor partial progress in old saves once. Keep existing coin bounties, blueprint and wand rules, trial and commission credit, strongboxes, temples, chapter rewards and other Elarium sources. Drifters and Poachers keep their useful supplies. Vault constructs keep their salvage.

**Raid nights give a sample.** The first live wave defeat of each kind per raid night awards that kind's bundle, including Spitter progress. Track the four kinds across the whole night, including area changes, reloads, spare enemies, companions and turrets. Further kills retain normal raid rewards. Each regional guard still pays independently. Simulated away battles, scripted challenges, practice enemies, the Lieutenant and special bosses give no new bundle. Preserve their original rewards.

The cap makes hunting worthwhile. Two Breakers at Cinderpost give the two Clockwork for Furnace II in a single trip. That upgrade also needs ten Scrap Iron. A full Workbench II needs four Clockwork and twelve Scrap Iron. A raid can supply at most one Clockwork. Two Spitters and both strongboxes in one marsh region can supply three Elarium, enough for the current daily construction limit if three stages are ready.

## 3. How to find them

Use the **eight named regions above** for the first pass. Replace one existing guard at each ordinary ruin there with its regional Hollow. At default settings this gives two targets per region, one at each of two sites. Keep the other guard a Drifter or Poacher, alternating between sites. Keep existing Heat, site refill timing (two survival cycles by default), guard limits and regular roaming populations. Leave Elaris, Silverfall Heights, procedural regions, Warden Vaults, temples, dungeons and raid composition alone.

**Why a region matters more than a ruin type.** I checked the current map generator on seeds 1–100 using default settings. All 800 region checks produced two ordinary sites. Only 107 of the 200 Cinderpost sites were Collapsed Workshops. Binding Breakers to workshops alone would make a two-kill trip unreliable. These are generation checks, before player buildings, blocked posts and combat.

Give the player a usable lead before their first find. Here is a Workbench card for someone who has already found one Clockwork.

> **Metal construction · 1/2 Clockwork**
>
> Hunt a Breaker at a ruin in Cinderpost (−3, 0) or Ironwatch (0, −3).
>
> Learn at a Workbench from level 14, or claim free at level 18.

Offer **Track** from that card and from the Elarium shortage hint. Mark the chosen region, give a compass direction toward an eligible ruin on arrival, then use its existing discovered marker. Keep the player's active quest intact. Distinguish a defeated guard awaiting refill from an unopened chest. If a location is unavailable, offer the other region or a noncombat source. Respect tutorial visibility, undiscovered blueprint masking and existing story reveals. Update Codex entries, map details, upgrade hints, civic guidance and loot feedback from the same rules.

## 4. What to measure before tuning again

| Test | Target | First adjustment if it misses |
| --- | --- | --- |
| A builder never takes a hunt or finds a useful blueprint | Can build a complete wood room before the Fall, smelt at 8, claim stone at 12 and metal at 18 | Fix the missing prerequisite or hint before changing XP |
| A hunter starts with zero salvage | One trip to two fresh sites in one named region pays for one early lesson without chest loot or a raid | Fix availability, routing or guard difficulty before raising drop amounts |
| A returning builder needs Clockwork | Two fresh mountain sites supply Furnace II's Clockwork. Four across both destinations supply Workbench II's Clockwork | Check refill time and hunt length |
| A player clears both marsh sites | Two guards yield one Elarium, or three total including the two strongboxes. No waiting for a raid | Compare time per Elarium with commissions and trials |
| A player defends at home | At most one bundle per kind per night. Strongboxes and region visits remain valuable | Check duplicate awards, especially across area and save boundaries |

**Try the first hunt with starter gear.** In the 100-seed check, the first two guard posts at Verdant Reach sites ranged from level 3 to 8 before Heat. At level 4, check that a player can spot the Scavenger, draw it away from the other guard and retreat safely. If this proves too hard, adjust the Verdant Reach encounter first.

**Watch the first few raids.** A wood wall has 200 HP against thatch's 45. Using the default scoring and wave formulas, the same exposed eight-floor shelter moves from rating 66.3 to 198.9 and from four to five regular attackers on the first raid, before special events, magic, heat and spares. Compare actual damage and repairs on both shelters. Keep combat tuning unchanged in the first pass.

**Watch the first Elarium.** Players who avoid marshes lose the old incidental payout until Spitters start arriving in raids. Lead them to strongboxes, commissions and resident mission rewards. Track when a player can afford their first civic stage and whether a missing material delays a resident's return.

These are design targets and calculations. The proposed mechanics still need implementation and playtesting. The [implementation prompt](building-materials-and-hollow-hunts-prompt.md) includes engineering details and acceptance checks.
