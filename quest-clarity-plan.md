# Quest clarity and rewards plan

Goal: every quest says plainly what to do and where, and finishing one feels
worth it. Agreed 2026-12-14. Text rules stay in `docs/dialogue-style.md`.

## What we started from

- Pinning existed (`src/ui/questPin.ts`, a localStorage preference) and shows
  a "Pinned objective" panel by the minimap, but nothing else used it.
- The compass (`compassTargets` in `src/presentation/siteViews.ts`) drew quest
  pips only for resident, protection, Lyra and commission targets **inside the
  current region**, as unlabelled 4 px dots, and dropped anything behind you.
  Main-journey quests never had a marker.
- All 40 authored quests in `src/content/quests.ts` pay coins only (1–4 early,
  25–30 late); XP equals the coins. Resident questline steps pay nothing until
  the shop reopens.

## Phase 1 — The compass follows your quest (built 2026-12-14)

- The tracked quest is the pinned one, or the "Up next" quest when nothing is
  pinned.
- `QuestView.mapTile` carries the destination tile when the quest knows one
  (resident, protection, Mara and Lyra steps do).
- `src/presentation/questCompass.ts` turns that into a compass target in
  current-region pixels, **across regions**: region (x, y) sits at
  `x·WORLD_PX, y·WORLD_PX`, +y south. A quest that names a region but no tile
  points at the region's middle until you arrive. Temples and dungeons (off-map
  instances) show no tracked pip.
- The tracked pip is a larger gold marker with a caption (title · distance).
  It never drops off the strip: behind you it sits at the nearer edge with an
  arrow. No easing or animation (comfort rule).
- Cost: the quest is resolved at most twice a second and cached as a world
  position; each frame only subtracts the player's position (no-lag rule).

## Phase 2 — Every quest has a place or a button (built 2026-12-19)

- Built 2026-12-19: quests waiting on a civic building show the next lay
  (stage, X/Y, carried/required cost, Elarium sources, mortar/daily-cap
  reason) via `civicNextAction`; the worksite button lays that stage; the
  tracked quest is tagged "On your compass" in the log. Guard test:
  `tests/unit/questNextAction.test.ts`.
- Built 2026-12-19: quest guides (gather/creature/building/npc/explore
  compass searches, page Go buttons), travel quests at NPC counters, the
  coverage test (`tests/unit/questGuides.test.ts`) and progress notes.

- Gathering quests point at the nearest matching node in the region.
- Making quests (craft a sickle, build a purifier) get a **Go** button on the
  card and pinned panel that opens Make on the right recipe.
- Travel-only main quests gain a real tile (the NPC or board they lead to).
- A unit test fails any open quest with neither a target nor a Go action.
- Short "Fiber 3/5" progress note when a tracked quest's counter moves.

## Phase 3 — A marker in the world (built 2026-12-19)

- A tall, cheap beam/sprite over the tracked target when it is within draw
  distance. No real lights (`worldLight` rule), shared material, one mesh.
- Built: `src/three/questBeam.ts`, a 16-tile gold column (core + glow, one
  unlit vertex-alpha material) over `trackedQuestBeamTile` — the tracked
  spot's tile when it lies in your region. Parked, not hidden, so it is
  precompiled; steps aside within 2.5 tiles; never animates. Region-only and
  other-region targets get no beam (the compass leads there first).
- Later, if wanted: a beam across the region edge into a built-ahead
  neighbour; check terrain height there first.

## Phase 4 — Rewards worth chasing

- Reward shown before you start: in the dialogue that opens a step and on
  every card.
- Compare payouts with shop and upgrade prices and rescale coins so a reward
  buys something noticeable.
- New reward kinds: blueprint (fits "blueprints are earned"), tool/gear,
  rare resource. Extend `QuestReward` additively; claim stays a tap.
- Resident steps each pay a small reward; finishing a questline is a moment
  (fanfare, "Tavi now sells…" card, a lasting perk such as a discount there).
- "Elaris 3/5 residents home" meter in the Journal.
- Collect all, for several waiting rewards.

## Phase 5 — Timed challenges (core built 2026-12-14)

The user's direction: some steps become a mini event. Walk up to the board,
read an intro, tap Begin, and a timer runs; do the task in time or fail and
retry from the start. Most steps stay passive.

- Content: `src/content/questChallenges.ts`. A step opts in with
  `ResidentStep.trial` (and `reward` coins, paid through the normal quest
  banner). Kinds: `defeat` (raiders rise 7–9 tiles round the board, already
  hunting), `gather` (resource collected after Begin), `endure` (stay inside a
  ring while Hollow miasma burns a % of max HP a second; it never kills — at
  1 HP you collapse and fail).
- Sim: `src/simulation/questChallenges.ts`, checked every tick from
  `stepMovement` after hostiles move. One challenge at a time; integer ticks.
  Win → `completeResidentTrialStep` finishes the step wherever you are. Fail
  (time, left region, defeated, collapsed, left ring) → spawned raiders
  retreat (also from the region snapshot), nothing else is lost.
- Retry: the fail card's "Retry from the start" puts you back at the board
  (same region only) and reopens the intro.
- Save: `state.questChallenges` (active / won / lastResult), schema 145,
  content 115.
- UI: `src/ui/questChallengePanel.ts` — timer under the compass (red for the
  last 10 s), the intro card (story, goal, time, reward, Begin / Not yet) and
  the result card. Walk-up button reads Start challenge / Challenge underway.
- First four: Tavi's Verdant Reach board (3 Scavengers, 75 s), Elowen's
  Fallowmere board (8 fiber, 120 s), Garrick's evacuation route (miasma ring,
  40 s), Bram's Kestrel board (4 raiders, 90 s).

- Weapon/spell rule (built 2026-12-14): a `defeat` goal may carry `using`
  (a spell, or a weapon type: sword/bow). `damageRaider` takes a source
  (`spell:<id>`, `tool:<id>`, `turret`, `companion`) and records it on the
  running challenge's `kills`; any other finisher fails it as `wrong-means`.
  Begin is refused (and the walk-up says why) without that spell learned or
  that weapon carried. Authored: Kael's sword drill at Kestrel Crossing
  (3 Scavengers, 90 s) and Elowen's Bolt challenge at Verdant Reach (2
  Drifters, 60 s).
- Ground ring (built 2026-12-14): `src/three/challengeRing.ts`, a rim and
  faint fill in feedbackRoot (terrain relief bends it), same unlit material
  as the build-range ring, shown from `questChallengeRing(state)`.

Next for challenges:
- A marker over raiders that belong to the challenge.
- New kinds: `escort`, `reach` (get to a spot before time runs out), `poison`
  using the real fog plus a Cloth Mask.
- Challenges on protection, Lyra and commission steps; a best-time record and
  a small bonus for a fast clear; tune timers on the phone.

## Phase 6 — Livelier steps

- Swap more "read the board" steps for challenges or short actions: follow
  tracks, deliver materials. Most content work; last.
