# Opening tutorial plan

Agreed 2026-12-21. The start of the game becomes a short, linear tutorial.
In its first minute it answers three questions: **What am I supposed to do?
How? Why?** Then it walks the player through the basics, one action at a time.

Elaris has **not** fallen yet when this runs (the fall comes after level 7;
see elaris-rebuilding-plan.md). The tutorial plants the seeds of the fall.

## Principles

- **One prompt at a time, finished by doing.** Each beat ends when the player
  performs the action, never by tapping "OK".
- **Show buttons only once taught.** HUD buttons the player hasn't learned
  stay hidden and appear in the beat that teaches them: Sprint, Magic, Lock,
  Menu, Snare, Build.
- **Always pointed.** Every beat has a target on the compass pip and the
  gold world beam (src/three/questBeam.ts), like any quest. If the player
  wanders, the pointer stays on the target.
- **Prompts per device.** Desktop: click to capture the mouse, then WASD,
  Shift, left click, right click and key badges (setKeyHint). Mobile: d-pad,
  drag to look, tap to lock, on-screen buttons. One shared beat list; only
  the hint text differs by device.
- **Dialogue in the house style** (docs/dialogue-style.md): what, where (X,Y)
  and why, plus one plain lore beat per line.
- **No danger during the tutorial.** Danger minutes, Whiteouts, the Shake and
  raiders are held until the axe beat is done. The existing first-Whiteout
  lesson then teaches danger on purpose.
- **Never stuck.** Any tree in the starter grove counts, not one specific
  tree. Grove trees refill, so online players can't fell each other out of
  the tutorial.
- **No lag** (no-lag rule): prompts are DOM; nothing new per frame beyond a
  cheap step check.

## The beats

### 0. Arrival: the hook (Why)
One or two short lines where the player starts (confirm the spawn tile in
Phase 1; the starter grove is west of the gate). Just enough to make them want to meet Lyra: "Elaris is just east.
Lyra, the magic-shop apprentice, has been asking for help." The real "why"
comes from Lyra in beat 2.

### 1. Move and look
- Look around (drag on mobile, mouse on desktop once captured). Keep it gentle:
  the camera never rotates on its own (camera-sickness rule).
- Walk to a marked spot a few steps away.
- Only the movement controls are visible.

### 2. First quest: Lyra (What, Why)
- The compass pip and the quest beam appear for the first time, with a
  prompt pointing at the compass: "Your next quest is always on your
  compass."
- Lyra is highlighted like any quest NPC, at her Elaris magic shop (X 98, Y 79).
- **The action button**, taught as the player walks up to her: "Press E /
  tap Talk".
- **Lyra's first talk.** Simple words, but more depth than a greeting. A few
  short pages:
  1. Who she is and why she needs you.
  2. **Elarium**: the crystal under Elaris that every spell runs on. The town
     was built on top of it.
  3. **The Ward**: the shield powered by the Elarium keystone. It keeps out
     the outside threats: the Whiteout and the Shake (the player-facing name
     for the old "Arcane Storm"; the code id stays `storm`).
  4. **The hint**: lately the Elarium has been weak. The Ward flickers, and
     something under the ground seems to be feeding on it. Don't name the
     Hollow; at most a mention of scratching heard in the shafts at night.
  5. She teaches **Bolt** (this replaces the current Bolt teaching), and asks
     the player to get stronger, starting with wood for a tool.
- First quest reward → teach **claiming**: "Tap the flashing banner to
  collect your coins."

### 3. The tree (How)
The beam points at a tree in the starter grove. One action per prompt:
1. **Sprint** to the tree. The Sprint button appears. Explain that SP drains
   while sprinting, what happens at 0 SP, and that it refills when you stop.
2. **Hit** the tree with your hands (the action button).
3. **Lock on** to the tree. Desktop: aim and click. Mobile: tap the tree.
   Locks guide, they never guarantee a hit.
4. **Use magic.** The Magic button appears. Cast Bolt at the locked tree.
   Explain MP, show it drain, and say what to do at 0 MP (it refills; Lyra
   sells Minor Mana Potions).
- The tree falls and wood goes into the Bag.

### 4. More wood
- Point at the next grove trees until the player has the wood for a Wooden
  Axe. A counter shows `3/5 wood` in the carried/required style.
- **Bag and weight**, in one prompt the first time wood lands: "Wood goes in
  your Bag. Your Bag has a weight limit. When it fills, you can:
  (1) put items in the **public Storage Box** in front of the Market, or
  (2) **sell** them to **Tavi** in the Market for coins." Point at the Bag
  weight readout, and pin both spots on the compass as optional side
  markers. Selling uses Tavi's existing market service (`sellResource`).
  Building your own Storage Box is taught later, with the shelter
  (`build-shelter`).
- **Public Storage Box** (new): one box placed on the street in front of the
  Elaris Market. Recommended: **each player sees only their own items**
  (one shared world object, separate contents per player), so nobody can
  empty it in an online world. Small capacity, so a home box is still worth
  building. After the fall (level 7+) it stays usable in the ruins in front
  of the ruined Market, or moves with Tavi to her field site; decide in
  Phase 4.

### 5. Make the axe
- The Menu button appears. The prompt walks through **Menu → Make → Wooden
  Axe → Make**, highlighting each control in turn. The game already has
  `openMenuTab`/sub-tabs.
- **Use it.** Put the axe on the hotbar, hit a tree, and see it fall much
  faster than by hand. That's the payoff.

### 6. Handoff
- The tutorial ends with a short line, a coin reward to claim, and the next
  quest already on the compass. Danger timers start.
- The existing `onboarding.ts` chain continues from here. `pick-berries`
  and `craft-axe` move into or after the tutorial (no duplicate axe step);
  the snare/Tuftle/shelter steps stay as they are.

## Skip and replay
- **Skip** on the first prompt (for returning players and alt characters)
  grants what the tutorial would have: Bolt and quest completion, but not
  the axe.
- **Settings → Replay tutorial hints** clears the seen flags so the prompts
  show again.
- Admin can skip or jump to any beat for testing.

## Phases

1. **Engine and save.** *Built 2026-12-21.* `src/content/tutorial.ts` holds
   14 beats, each ending on an event, a save fact or a claim.
   `src/simulation/tutorial.ts` is the engine. `onboarding.tutorial`
   (`{ beat, status }`) is save v159; old saves get null. The tutorial leads
   `activeQuest`, so the compass and beam point at Lyra, then at the nearest
   tree. Claim beats pay through the ordinary reward banner.
   `src/presentation/tutorialWatcher.ts` turns frame diffs into events (look,
   walk, sprint, hit, cast, fell, axe chop); tap-lock on a tree reports
   `lock-tree`. Danger was already held: the guided first-Whiteout schedule
   keeps new characters in the safe phase until their shelter, so no new
   hold was needed. **Off by default** (`TUTORIAL_ENABLED = false`) until
   Phase 2, since the desktop lock (pointer-lock aim) and prompts aren't
   wired yet. Tests: `tests/unit/tutorial.test.ts`.
   Original scope: Add a tutorial beat id to the onboarding state
   (integers only; migration + version bump), driven by a beat table in
   `src/content/tutorial.ts`. Hook action detectors (moved, looked, talked,
   sprinted, hit, locked, cast, felled, item count, menu opened, crafted,
   hotbar, tool hit). Point quest pips and the beam at beat targets. Hold
   danger timers until the tutorial ends. Unit tests for each beat.
2. **HUD gating and prompts.** *Built 2026-12-21.* `src/ui/tutorialPrompt.ts`
   is a card under the compass (below the minimap on phones) showing the
   title, objective and the device's hint, with Skip on the first two beats.
   Gating is pure CSS: controls are tagged `data-tutorial-gate`, and `<html>`
   carries `data-tutorial-hide` / `data-tutorial-pulse` from
   `tutorialHiddenGates`. Pulse = gold outline + glow (the theme pins
   box-shadows). Decisions made while building:
   - **The Menu is never hidden.** It holds Save, Quit and Settings. The axe
     beat pulses Menu, since the Craft rail button now lives inside it (C
     opens Make).
   - The survival header ("First Whiteout · build shelter") is hidden for the
     whole tutorial, since no danger runs yet.
   - Desktop "lock" = the crosshair resting on a tree; phone = tap-lock.
   - Sprint has no button: Shift toggles it, and the phone stick sprints at
     full push.
   - **Settings → Replay tutorial** restarts from beat 0; a player who
     finished it replays with the claim beats passing unpaid (`replay: true`).
   - `?tutorial=1` starts it on any character for testing.
   Checked in the real game (headless GPU Playwright): gating, pulse,
   live walk/sprint detection, phone wording, Skip.
   Original scope: Hide untaught buttons. A single prompt card
   with desktop and mobile text and a pulsing highlight on the taught
   control. Skip/replay.
3. **Lyra's first talk and the arrival line.** *Built 2026-12-21.* Five
   pages in `LYRA_FIRST_TALK` (src/content/tutorial.ts):
   1. who she is;
   2. Elarium, and Elaris built on its biggest vein;
   3. the keystone and the Ward against the Whiteout and the Shake;
   4. the Ward flickering, scratching in the shafts, Selene blaming age (the
      Hollow is never named);
   5. Bolt and the trip to the trees.

   A `tutorial-beat` dialogue condition starts it ahead of all of Lyra's
   other talks. The last choice, "Take the spark", is a `learn-bolt` action
   that teaches Bolt and ends on a "Bolt learned!" page. While the tutorial
   runs, Bolt is no longer taught just by opening her dialogue. The arrival
   line is the `look` beat's `lead`, shown in italics on the card. The card
   hides while any conversation is open. Lore added to
   docs/dialogue-style.md ("Before the fall"). Checked in the real game.
   Original scope: Write per
   docs/dialogue-style.md, add Elarium/Ward-weakening to the lore glossary,
   and replace the current Bolt teaching with the new talk.
4. **The tree, wood and axe beats.** *Built 2026-12-21.*
   - **Grove refill:** while the tutorial runs, a felled tree grows back in
     20 seconds (`TUTORIAL_TREE_RESPAWN_TICKS`), so the grove never runs dry.
   - **Bag prompt:** the `gather-wood` card says wood goes in the Bag, the
     Bag has a weight limit, and when it fills you store things in the
     Storage Box in front of the Market (X 79, Y 90) or sell them to Tavi.
     During the wood and axe beats, the compass marks "Storage Box" and
     "Tavi · sells and buys".
   - **Public Storage Box:** `src/simulation/elarisStorage.ts`. One box in
     the street at X 79, Y 90, but every player's items are their own.
     Contents live in `state.publicStorage` (save v160 gives older
     characters an empty one), never in `state.buildings`. That keeps it out
     of the Homestead Rating, workers, carts and raider blueprint heat. Six
     spaces, no upgrades, no blueprints, no "Supply defenses". It is drawn
     with the ordinary Storage Box model. It works by crosshair + E, by
     tapping it, and from walk-up, and only in Elaris.
   - **Axe walkthrough:** a beat can pulse several controls in order. The
     axe beat lights Menu, then the Make tab, then the Wooden Axe card.
     While the Menu or a box panel is open, the card moves to the bottom
     edge and shows only the step.
   - The axe payoff (`equip-axe`, `axe-chop`) already existed. Crafting
     equips the axe, so `equip-axe` passes on its own.
   - Checked in the real game.
   Original scope: Grove refill, bag and weight prompt,
   the public Storage Box in front of the Market (per-player contents, save
   field + migration, walk-up "Storage" button, rendered as the existing
   Storage Box with a grey stand-in for any new look), menu walkthrough
   highlights, the axe payoff.
5. **Handoff and chain cleanup.** *Built 2026-12-21. The tutorial is on.*
   - **Chain order:** the onboarding chain now runs craft-axe → craft-snare →
     pick-berries → meet-tuftle. A player who finishes the tutorial lands on
     "Set a snare" with no second axe step. A player who skips it starts at
     "A first tool". Berries come right before the Tuftle that eats one.
   - **Where it starts:** `beginNewCharacter` in src/simulation/tutorial.ts
     starts the tutorial when New Game writes a world's first save
     (`localWorlds.create`, and `SaveController.reset`).
     `createInitialState` stays neutral, so unit tests and playtest builders
     begin as before. Older saves keep `tutorial: null`.
   - **Browser tests:** `enterWorld` (tests/e2e/app.ts) sets the test-only
     key `elaris.testSkipTutorial`, so every existing spec starts as before.
     `keepTutorial(page)` opts a spec back in. tests/e2e/tutorial.spec.ts
     covers both.
   - Checked in the real game: a fresh New Game opens on "Look around", and
     the finished tutorial leaves "Set a snare" active.
   Original scope: Reorder onboarding.ts and update the
   affected e2e tests (openApp fixtures that assume the old start).
6. **Phone test.** The user plays it fresh on a phone and on desktop.

## Decisions
- Tavi at the Market buys wood; the sell prompt points to her.
- A public Storage Box goes in front of the Market for the bag prompt.

## Open questions
- ~~Exact wording of the Elarium-weakening hint~~: written in Phase 3; the
  user should read it.
- Where the public Storage Box lives after the fall (see beat 4). For now
  it stays usable in the ruins, so nothing stored there is ever lost. The
  user may want it moved to a field site or rebuilt by a resident instead.
