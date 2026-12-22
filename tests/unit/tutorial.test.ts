import { describe, expect, it } from 'vitest';
import { createTutorialState, TUTORIAL_BEAT_COUNT, TUTORIAL_BEATS, TUTORIAL_ENABLED, TEST_SKIP_TUTORIAL_KEY } from '../../src/content/tutorial';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { activeQuest, claimQuestReward, pendingQuestRewards, reconcileQuestProgress } from '../../src/simulation/progression';
import {
  activeTutorialBeat, axeWoodRequired, beginNewCharacter, recordTutorialEvent, replayTutorial, setTutorialBeat, skipTutorial, tutorialHiddenGates, tutorialRunning,
} from '../../src/simulation/tutorial';
import { isMagicUnlocked, unlockMagic } from '../../src/simulation/magicStatus';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { survivalSchedule } from '../../src/simulation/survivalCycle';
import { trackedQuestSpot } from '../../src/presentation/questCompass';
import { LOOK_DEGREES, TutorialWatcher, tutorialFrameFrom, WALK_PX } from '../../src/presentation/tutorialWatcher';
import { TICKS_PER_SECOND } from '../../src/config/balance';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { LYRA_FIRST_TALK } from '../../src/content/tutorial';

function envelope(state: unknown, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}

function fresh(seed = 42): GameState {
  const state = createInitialState(seed);
  state.onboarding.tutorial = createTutorialState();
  return state;
}

const beatId = (state: GameState) => activeTutorialBeat(state)?.id ?? null;

function giveAxe(state: GameState): void {
  state.tools.push({ instanceId: 'tool-axe', definitionId: 'wooden-axe', durability: 48, maxDurability: 48, powerRank: 0, speedRank: 0, durabilityRank: 0 });
  state.questProgress.crafted['wooden-axe'] = 1;
}

describe('opening tutorial', () => {
  it('starts for a world made with New Game, never for a bare initial state', () => {
    expect(TUTORIAL_ENABLED).toBe(true);
    expect(createInitialState(42).onboarding.tutorial).toBeNull();
    expect(beginNewCharacter(createInitialState(42)).onboarding.tutorial).toEqual({ beat: 0, status: 'active' });
    expect(activeQuest(beginNewCharacter(createInitialState(42)))?.id).toBe('tutorial-look');
  });

  it('lets browser test fixtures start a new world without it', () => {
    const storage = new Map<string, string>([[TEST_SKIP_TUTORIAL_KEY, '1']]);
    const original = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => storage.get(key) ?? null } });
    try {
      expect(beginNewCharacter(createInitialState(42)).onboarding.tutorial).toBeNull();
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: original });
    }
  });

  it('leads the quest tracker from its first beat and ignores other beats\u2019 events', () => {
    const state = fresh();
    expect(activeQuest(state)?.id).toBe('tutorial-look');
    expect(recordTutorialEvent(state, 'sprint')).toBe(false);
    expect(beatId(state)).toBe('look');
    expect(recordTutorialEvent(state, 'look')).toBe(true);
    expect(beatId(state)).toBe('walk');
  });

  it('runs every beat in order and pays its two rewards once', () => {
    const state = fresh();
    recordTutorialEvent(state, 'look');
    recordTutorialEvent(state, 'walk');
    expect(beatId(state)).toBe('lyra');
    expect(isMagicUnlocked(state, 'lightning')).toBe(false);

    unlockMagic(state, 'lightning');
    reconcileQuestProgress(state);
    expect(beatId(state)).toBe('claim-lyra');
    expect(pendingQuestRewards(state).map((quest) => quest.id)).toContain('tutorial-claim-lyra');
    const coins = state.coins, xp = state.player.xp;
    expect(claimQuestReward(state, 'tutorial-claim-lyra')).toBe(true);
    expect(state.coins).toBe(coins + 10);
    expect(state.player.xp).toBeGreaterThan(xp);
    expect(claimQuestReward(state, 'tutorial-claim-lyra')).toBe(false);

    for (const event of ['sprint', 'hit-tree', 'lock-tree', 'cast-bolt', 'fell-tree'] as const) {
      expect(beatId(state)).toBe(event);
      expect(recordTutorialEvent(state, event)).toBe(true);
    }
    expect(beatId(state)).toBe('gather-wood');
    state.inventory.wood = 2;
    expect(activeQuest(state)?.objective).toContain(`2/${axeWoodRequired(state)} wood`);
    state.inventory.wood = axeWoodRequired(state);
    reconcileQuestProgress(state);
    expect(beatId(state)).toBe('craft-axe');

    giveAxe(state);
    reconcileQuestProgress(state);
    expect(beatId(state)).toBe('equip-axe');
    state.equippedToolId = 'tool-axe';
    reconcileQuestProgress(state);
    expect(beatId(state)).toBe('axe-chop');
    recordTutorialEvent(state, 'axe-chop');
    expect(beatId(state)).toBe('claim-done');

    expect(claimQuestReward(state, 'tutorial-claim-done')).toBe(true);
    expect(tutorialRunning(state)).toBe(false);
    expect(state.onboarding.tutorial).toEqual({ beat: TUTORIAL_BEAT_COUNT, status: 'done' });
    expect(activeQuest(state)?.id.startsWith('tutorial-')).toBe(false);
  });
  it('hands a finished player to the snare and a skipping player to the axe', () => {
    const done = fresh();
    done.onboarding.tutorial = { beat: TUTORIAL_BEAT_COUNT, status: 'done' };
    giveAxe(done);
    reconcileQuestProgress(done);
    // The axe is already made, so the journey picks up at the snare: no duplicate axe step.
    expect(activeQuest(done)?.id).toBe('opening-craft-snare');
    const skipped = fresh();
    skipTutorial(skipped);
    expect(activeQuest(skipped)?.id).toBe('opening-craft-axe');
  });

  it('passes a fact beat the player already finished, but never an event or claim beat', () => {
    const state = fresh();
    setTutorialBeat(state, TUTORIAL_BEATS.findIndex((beat) => beat.id === 'gather-wood'));
    state.inventory.wood = 20;
    giveAxe(state);
    state.equippedToolId = 'tool-axe';
    reconcileQuestProgress(state);
    expect(beatId(state)).toBe('axe-chop');
  });

  it('skips for returning players with Bolt taught and no coins', () => {
    const state = fresh();
    const coins = state.coins;
    expect(skipTutorial(state)).toBe(true);
    expect(isMagicUnlocked(state, 'lightning')).toBe(true);
    expect(state.coins).toBe(coins);
    expect(tutorialRunning(state)).toBe(false);
    expect(activeQuest(state)?.id.startsWith('tutorial-')).toBe(false);
  });

  it('points the compass at Lyra, then at the nearest tree', () => {
    const state = fresh();
    recordTutorialEvent(state, 'look');
    recordTutorialEvent(state, 'walk');
    const lyra = trackedQuestSpot(activeQuest(state), state);
    expect(lyra?.label).toBe('Lyra');
    expect(lyra?.tile).not.toBeNull();
    unlockMagic(state, 'lightning');
    reconcileQuestProgress(state);
    claimQuestReward(state, 'tutorial-claim-lyra');
    expect(trackedQuestSpot(activeQuest(state), state)?.label).toBe('Nearest Wood');
  });

  it('holds every danger phase while the tutorial runs', () => {
    const state = fresh();
    for (const minutes of [1, 10, 60]) {
      state.tick = minutes * 60 * TICKS_PER_SECOND;
      expect(survivalSchedule(state).phase).toBe('safe');
    }
  });

  it('saves, reloads and rejects a broken beat', () => {
    const state = fresh();
    recordTutorialEvent(state, 'look');
    expect(() => canonicalizeGameState(state)).not.toThrow();
    const saved = migrateToCurrent(JSON.parse(JSON.stringify(envelope(state)))).save.state;
    expect(saved.onboarding.tutorial).toEqual({ beat: 1, status: 'active' });
    const broken = JSON.parse(JSON.stringify(envelope(state)));
    broken.state.onboarding.tutorial = { beat: 1.5, status: 'active' };
    expect(() => migrateToCurrent(broken)).toThrow(SaveValidationError);
    broken.state.onboarding.tutorial = { beat: 3, status: 'done' };
    expect(() => migrateToCurrent(broken)).toThrow(SaveValidationError);
  });

  it('gives existing characters no tutorial when their save upgrades', () => {
    const raw = JSON.parse(JSON.stringify(envelope(fresh(), 158)));
    delete raw.state.onboarding.tutorial;
    const { save, migrated } = migrateToCurrent(raw);
    expect(migrated).toBe(true);
    expect(save.state.onboarding.tutorial).toBeNull();
  });
});

describe('Lyra\u2019s first talk', () => {
  it('walks through every page and teaches Bolt only on the last one', () => {
    const state = fresh();
    recordTutorialEvent(state, 'look');
    recordTutorialEvent(state, 'walk');
    const dialogue = new NpcDialogueController();
    let view = dialogue.start(state, 'lyra-apprentice');
    expect(isMagicUnlocked(state, 'lightning')).toBe(false);
    for (let page = 0; page < LYRA_FIRST_TALK.length - 1; page++) {
      expect(view.nodeId).toBe(`first-talk-${page}`);
      const result = dialogue.choose('first-talk-next');
      expect(result.kind).toBe('view');
      if (result.kind === 'view') view = result.view;
      expect(isMagicUnlocked(state, 'lightning')).toBe(false);
    }
    expect(view.text).toContain('Bolt');
    const learned = dialogue.choose('first-talk-bolt');
    expect(learned.kind).toBe('view');
    expect(isMagicUnlocked(state, 'lightning')).toBe(true);
    expect(beatId(state)).toBe('claim-lyra');
  });

  it('explains Elarium and the Ward without naming the Hollow', () => {
    const talk = LYRA_FIRST_TALK.join(' ');
    expect(talk).toContain('Elarium, the crystal every spell runs on');
    expect(talk).toContain('the Ward, the shield over Elaris');
    expect(talk).toMatch(/Whiteout/);
    expect(talk).toMatch(/Shake/);
    expect(talk).not.toMatch(/Hollow/);
  });

  it('does not teach Bolt early when the player meets Lyra before her beat', () => {
    const state = fresh();
    new NpcDialogueController().start(state, 'lyra-apprentice');
    expect(isMagicUnlocked(state, 'lightning')).toBe(false);
  });

  it('still teaches Bolt on meeting her for characters without the tutorial', () => {
    const state = createInitialState(42);
    new NpcDialogueController().start(state, 'lyra-apprentice');
    expect(isMagicUnlocked(state, 'lightning')).toBe(true);
  });
});

describe('tutorial HUD gating and replay', () => {
  it('reveals each control at its beat and everything at the end, never hiding the Menu', () => {
    const state = fresh();
    expect(tutorialHiddenGates(state)).toEqual(expect.arrayContaining(['compass', 'action', 'magic', 'hotbar', 'timer', 'build']));
    expect(tutorialHiddenGates(state)).not.toContain('menu');
    setTutorialBeat(state, TUTORIAL_BEATS.findIndex((beat) => beat.id === 'lyra'));
    expect(tutorialHiddenGates(state)).not.toContain('compass');
    expect(tutorialHiddenGates(state)).not.toContain('action');
    expect(tutorialHiddenGates(state)).toContain('magic');
    setTutorialBeat(state, TUTORIAL_BEATS.findIndex((beat) => beat.id === 'cast-bolt'));
    expect(tutorialHiddenGates(state)).not.toContain('magic');
    skipTutorial(state);
    expect(tutorialHiddenGates(state)).toEqual([]);
  });

  it('every pulse names a control that is visible during its beat', () => {
    const state = fresh();
    TUTORIAL_BEATS.forEach((beat, index) => {
      setTutorialBeat(state, index);
      for (const key of beat.pulse ?? []) expect(tutorialHiddenGates(state)).not.toContain(key);
    });
  });

  it('replays from the start without paying a finished player twice', () => {
    const state = fresh();
    state.onboarding.tutorial = { beat: TUTORIAL_BEAT_COUNT, status: 'done' };
    expect(replayTutorial(state)).toBe(true);
    expect(replayTutorial(state)).toBe(false);
    expect(beatId(state)).toBe('look');
    recordTutorialEvent(state, 'look');
    recordTutorialEvent(state, 'walk');
    unlockMagic(state, 'lightning');
    const coins = state.coins;
    reconcileQuestProgress(state);
    expect(beatId(state)).toBe('sprint');
    expect(state.coins).toBe(coins);
    const saved = migrateToCurrent(JSON.parse(JSON.stringify(envelope(state)))).save.state;
    expect(saved.onboarding.tutorial).toEqual({ beat: 4, status: 'active', replay: true });
  });

  it('lets a skipped or older character replay with its coins', () => {
    const state = createInitialState(42);
    expect(replayTutorial(state)).toBe(true);
    expect(state.onboarding.tutorial).toEqual({ beat: 0, status: 'active' });
  });
});

describe('tutorial watcher', () => {
  it('reads nothing when no tutorial runs', () => {
    const state = createInitialState(42);
    expect(tutorialFrameFrom(state, 0)).toBeNull();
  });

  it('counts a look only after enough turning, across the wrap', () => {
    const state = fresh();
    const watcher = new TutorialWatcher();
    let yaw = 340, event = null;
    watcher.observe(tutorialFrameFrom(state, yaw));
    for (let step = 0; step < LOOK_DEGREES / 10 - 1; step++) {
      yaw = (yaw + 10) % 360;
      expect(watcher.observe(tutorialFrameFrom(state, yaw))).toBeNull();
    }
    event = watcher.observe(tutorialFrameFrom(state, (yaw + 10) % 360));
    expect(event).toBe('look');
  });

  it('counts walking but not a teleport, and sprinting only while moving', () => {
    const state = fresh();
    recordTutorialEvent(state, 'look');
    const watcher = new TutorialWatcher();
    watcher.observe(tutorialFrameFrom(state, 0));
    state.player.x += 200;
    expect(watcher.observe(tutorialFrameFrom(state, 0))).toBeNull();
    state.player.x += WALK_PX;
    expect(watcher.observe(tutorialFrameFrom(state, 0))).toBe('walk');

    setTutorialBeat(state, TUTORIAL_BEATS.findIndex((beat) => beat.id === 'sprint'));
    const sprint = new TutorialWatcher();
    sprint.observe(tutorialFrameFrom(state, 0));
    state.player.stamina -= 1;
    expect(sprint.observe(tutorialFrameFrom(state, 0))).toBeNull();
    state.player.x += 4; state.player.stamina -= 1;
    expect(sprint.observe(tutorialFrameFrom(state, 0))).toBe('sprint');
  });

  it('sees a tree hit and a tree falling', () => {
    const state = fresh();
    const tree = state.resourceNodes.find((node) => node.kind === 'tree' && node.hp > 1)!;
    expect(tree).toBeDefined();
    setTutorialBeat(state, TUTORIAL_BEATS.findIndex((beat) => beat.id === 'hit-tree'));
    const hit = new TutorialWatcher();
    hit.observe(tutorialFrameFrom(state, 0));
    tree.hp -= 1;
    expect(hit.observe(tutorialFrameFrom(state, 0))).toBe('hit-tree');

    setTutorialBeat(state, TUTORIAL_BEATS.findIndex((beat) => beat.id === 'fell-tree'));
    const fell = new TutorialWatcher();
    fell.observe(tutorialFrameFrom(state, 0));
    tree.hp -= 1;
    expect(fell.observe(tutorialFrameFrom(state, 0))).toBeNull();
    tree.hp = 0;
    expect(fell.observe(tutorialFrameFrom(state, 0))).toBe('fell-tree');
  });
});
