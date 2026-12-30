import { describe, expect, it } from 'vitest';
import { TICKS_PER_SECOND } from '../../src/config/balance';
import { createOpeningChapter } from '../../src/content/onboarding';
import { QUEST_CHALLENGES, killMatchesMeans, questChallenge } from '../../src/content/questChallenges';
import { damageRaider } from '../../src/simulation/raids';
import { RESIDENT_CHAPTERS } from '../../src/content/residentRestoration';
import { restorationWalkUp } from '../../src/presentation/restorationWalkUp';
import { enterWorldArea } from '../../src/simulation/areas';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { questViews, reconcileQuestProgress } from '../../src/simulation/progression';
import {
  advanceQuestChallenge, questChallengeFailureText, questChallengeRing, questChallengeView, returnToQuestChallengeStart, startQuestChallenge,
} from '../../src/simulation/questChallenges';
import { performResidentAction, reconcileRestoration } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';

function fallenState(): GameState {
  const state = createInitialState(415);
  state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8;
  reconcileRestoration(state);
  return state;
}

/** A fallen world with a resident on the step that owns `challengeId`, standing at its board. */
function atChallenge(challengeId: string): { state: GameState; resident: string; step: number } {
  const state = fallenState();
  for (const chapter of RESIDENT_CHAPTERS) {
    const step = chapter.steps.findIndex((candidate) => candidate.trial === challengeId);
    if (step < 0) continue;
    state.restoration.residents[chapter.id].step = step;
    const start = questChallenge(challengeId)!.start;
    const [x, y] = start.areaKey.split(',').map(Number);
    if (state.currentArea.key !== start.areaKey) expect(enterWorldArea(state, x!, y!)).toBe(true);
    state.player.x = (start.tileX + 0.5) * 16;
    state.player.y = (start.tileY + 1.5) * 16;
    return { state, resident: chapter.id, step };
  }
  throw new Error(`no step owns ${challengeId}`);
}

function runSeconds(state: GameState, seconds: number): void {
  for (let index = 0; index < seconds * TICKS_PER_SECOND; index += 1) {
    state.tick += 1;
    advanceQuestChallenge(state);
  }
}

describe('quest challenges', () => {
  it('every challenge belongs to exactly one resident step at the same spot', () => {
    for (const challenge of QUEST_CHALLENGES) {
      const owners = RESIDENT_CHAPTERS.flatMap((chapter) => chapter.steps.filter((step) => step.trial === challenge.id));
      expect(owners).toHaveLength(1);
      expect(owners[0]!.target.areaKey).toBe(challenge.start.areaKey);
      expect([owners[0]!.target.tileX, owners[0]!.target.tileY]).toEqual([challenge.start.tileX, challenge.start.tileY]);
      expect(owners[0]!.reward).toBeGreaterThan(0);
    }
  });

  it('replaces the tap at the board with Start challenge, and the tap is refused', () => {
    const { state, resident, step } = atChallenge('verdant-relief-pouches');
    const offer = restorationWalkUp(state)!;
    expect(offer).toMatchObject({ label: 'Start challenge', challengeId: 'verdant-relief-pouches', ready: true });
    expect(performResidentAction(state, { resident: resident as 'tavi', step }).ok).toBe(false);
  });

  it('only starts at the board', () => {
    const { state } = atChallenge('verdant-relief-pouches');
    state.player.x += 20 * 16;
    expect(startQuestChallenge(state, 'verdant-relief-pouches').ok).toBe(false);
    expect(state.questChallenges.active).toBeNull();
  });

  it('defeat: raiders rise hunting the player; dropping them all wins and finishes the step', () => {
    const { state, resident, step } = atChallenge('verdant-relief-pouches');
    expect(startQuestChallenge(state, 'verdant-relief-pouches').ok).toBe(true);
    const spawned = state.questChallenges.active!.raiderIds;
    expect(spawned).toHaveLength(3);
    for (const id of spawned) expect(state.raiders.find((raider) => raider.id === id)).toMatchObject({ roaming: true, chasingPlayer: true });
    // The run canonicalises: every number is a whole one.
    expect(() => canonicalizeGameState(state)).not.toThrow();
    expect(questChallengeView(state)).toMatchObject({ secondsLeft: 75, progressText: '0/3 raiders' });

    state.raiders = state.raiders.filter((raider) => raider.id !== spawned[0]);
    advanceQuestChallenge(state);
    expect(questChallengeView(state)!.progressText).toBe('1/3 raiders');
    state.raiders = state.raiders.filter((raider) => !spawned.includes(raider.id));
    expect(advanceQuestChallenge(state)).toBe(true);

    expect(state.questChallenges.active).toBeNull();
    expect(state.questChallenges.won).toEqual(['verdant-relief-pouches']);
    expect(state.questChallenges.lastResult).toMatchObject({ outcome: 'won', seen: false });
    expect(state.restoration.residents[resident as 'tavi'].step).toBe(step + 1);
    // The step's quest now waits in the reward banner like any other quest.
    reconcileQuestProgress(state);
    const quest = questViews(state).find((view) => view.id === 'tavi-restoration-shipment')!;
    expect(quest.complete).toBe(true);
    expect(quest.reward).toContain('25 coins');
  });

  it('running out of time fails, the raiders retreat, and Retry puts you back at the board', () => {
    const { state } = atChallenge('verdant-relief-pouches');
    startQuestChallenge(state, 'verdant-relief-pouches');
    const spawned = state.questChallenges.active!.raiderIds;
    state.player.x += 12 * 16;
    runSeconds(state, 76);
    expect(state.questChallenges.active).toBeNull();
    expect(state.questChallenges.lastResult).toMatchObject({ outcome: 'failed', failure: 'time' });
    expect(state.raiders.some((raider) => spawned.includes(raider.id))).toBe(false);

    expect(returnToQuestChallengeStart(state).ok).toBe(true);
    expect(restorationWalkUp(state)).toMatchObject({ label: 'Start challenge', ready: true });
    expect(startQuestChallenge(state, 'verdant-relief-pouches').ok).toBe(true);
  });

  it('leaving the region fails and clears the raiders left behind there', () => {
    const { state } = atChallenge('verdant-relief-pouches');
    startQuestChallenge(state, 'verdant-relief-pouches');
    const spawned = state.questChallenges.active!.raiderIds;
    expect(enterWorldArea(state, 2, 0)).toBe(true);
    advanceQuestChallenge(state);
    expect(state.questChallenges.lastResult).toMatchObject({ outcome: 'failed', failure: 'left-area' });
    const snapshot = state.visitedAreas['1,0'];
    expect(snapshot?.raiders.some((raider) => spawned.includes(raider.id)) ?? false).toBe(false);
    // From another region there is no teleport back.
    expect(returnToQuestChallengeStart(state).ok).toBe(false);
  });

  it('being defeated fails the run', () => {
    const { state } = atChallenge('verdant-relief-pouches');
    startQuestChallenge(state, 'verdant-relief-pouches');
    state.pendingRespawn = { cause: 'raider', lostItemCount: 0 } as GameState['pendingRespawn'];
    advanceQuestChallenge(state);
    expect(state.questChallenges.lastResult).toMatchObject({ outcome: 'failed', failure: 'defeated' });
  });

  it('gather: counts only what is collected after Begin', () => {
    const { state } = atChallenge('fallowmere-wet-messages');
    state.resourcesCollected.fiber = 40;
    startQuestChallenge(state, 'fallowmere-wet-messages');
    state.resourcesCollected.fiber = 45;
    advanceQuestChallenge(state);
    expect(questChallengeView(state)!.progressText).toBe('5/8 fiber');
    state.resourcesCollected.fiber = 48;
    advanceQuestChallenge(state);
    expect(state.questChallenges.won).toContain('fallowmere-wet-messages');
  });

  it('endure: burns once a second, wins at the bell, never kills', () => {
    const { state } = atChallenge('armoury-route-miasma');
    state.player.hp = state.player.maxHp;
    startQuestChallenge(state, 'armoury-route-miasma');
    runSeconds(state, 1);
    expect(state.player.hp).toBe(state.player.maxHp - Math.floor(state.player.maxHp * 2 / 100));
    runSeconds(state, 40);
    expect(state.questChallenges.won).toContain('armoury-route-miasma');
    expect(state.player.hp).toBeGreaterThan(0);
  });

  it('endure: collapsing at low health fails at 1 HP instead of a defeat', () => {
    const { state } = atChallenge('armoury-route-miasma');
    state.player.hp = 3;
    startQuestChallenge(state, 'armoury-route-miasma');
    runSeconds(state, 1);
    expect(state.player.hp).toBe(1);
    expect(state.pendingRespawn).toBeNull();
    expect(state.questChallenges.lastResult).toMatchObject({ outcome: 'failed', failure: 'collapsed' });
  });

  it('endure: stepping out of the ring fails', () => {
    const { state } = atChallenge('armoury-route-miasma');
    startQuestChallenge(state, 'armoury-route-miasma');
    state.player.x += 6 * 16;
    advanceQuestChallenge(state);
    expect(state.questChallenges.lastResult).toMatchObject({ outcome: 'failed', failure: 'left-ring' });
  });

  it('matches kills to the weapon type or spell a challenge asks for', () => {
    const sword = { kind: 'weapon', weapon: 'sword', label: 'a sword' } as const;
    expect(killMatchesMeans(sword, 'tool:iron-sword')).toBe(true);
    expect(killMatchesMeans(sword, 'tool:masterwork-sword')).toBe(true);
    expect(killMatchesMeans(sword, 'tool:iron-axe')).toBe(false);
    expect(killMatchesMeans(sword, 'turret')).toBe(false);
    const bolt = { kind: 'spell', spell: 'lightning', label: 'Bolt' } as const;
    expect(killMatchesMeans(bolt, 'spell:lightning')).toBe(true);
    expect(killMatchesMeans(bolt, 'spell:fireball')).toBe(false);
    expect(killMatchesMeans(bolt, 'tool:bow')).toBe(false);
  });

  function giveSword(state: GameState): void {
    state.tools.push({ instanceId: 'test-sword', definitionId: 'iron-sword', durability: 50, maxDurability: 50, powerRank: 0, speedRank: 0, durabilityRank: 0 });
  }

  it('sword drill: refuses to start without a sword, and says so at the board', () => {
    const { state } = atChallenge('kestrel-blade-drill');
    state.tools = state.tools.filter((tool) => !tool.definitionId.endsWith('sword'));
    // Bram's caravan step shares the board; finish it so Kael's drill is the offer.
    state.restoration.residents.bram.step = 99;
    expect(restorationWalkUp(state)).toMatchObject({ challengeId: 'kestrel-blade-drill', ready: false, detail: 'Carry a sword for this challenge.' });
    expect(startQuestChallenge(state, 'kestrel-blade-drill')).toMatchObject({ ok: false, message: 'Carry a sword for this challenge.' });
    giveSword(state);
    expect(restorationWalkUp(state)).toMatchObject({ ready: true, label: 'Start challenge' });
    expect(startQuestChallenge(state, 'kestrel-blade-drill').ok).toBe(true);
  });

  it('sword drill: sword kills count, and a turret kill ends it', () => {
    const won = atChallenge('kestrel-blade-drill');
    giveSword(won.state);
    startQuestChallenge(won.state, 'kestrel-blade-drill');
    for (const [index, id] of won.state.questChallenges.active!.raiderIds.entries()) {
      const raider = won.state.raiders.find((entry) => entry.id === id)!;
      damageRaider(won.state, raider, raider.hp, 'tool:iron-sword');
      advanceQuestChallenge(won.state);
      if (index === 0) expect(questChallengeView(won.state)!.progressText).toBe('1/3 with a sword');
    }
    expect(won.state.questChallenges.won).toContain('kestrel-blade-drill');

    const lost = atChallenge('kestrel-blade-drill');
    giveSword(lost.state);
    startQuestChallenge(lost.state, 'kestrel-blade-drill');
    const ids = lost.state.questChallenges.active!.raiderIds;
    damageRaider(lost.state, lost.state.raiders.find((entry) => entry.id === ids[0])!, 999, 'tool:iron-sword');
    damageRaider(lost.state, lost.state.raiders.find((entry) => entry.id === ids[1])!, 999, 'turret');
    advanceQuestChallenge(lost.state);
    expect(lost.state.questChallenges.lastResult).toMatchObject({ outcome: 'failed', failure: 'wrong-means' });
    expect(questChallengeFailureText('wrong-means', 'kestrel-blade-drill')).toBe('A raider fell to something other than a sword. Every one has to fall to a sword.');
    expect(lost.state.raiders.some((raider) => ids.includes(raider.id))).toBe(false);
  });

  it('Bolt drill: needs Bolt learned; only Bolt kills count', () => {
    const { state } = atChallenge('verdant-drifter-bolt');
    state.unlockedMagic = state.unlockedMagic.filter((spell) => spell !== 'lightning');
    expect(startQuestChallenge(state, 'verdant-drifter-bolt').ok).toBe(false);
    state.unlockedMagic.push('lightning');
    expect(startQuestChallenge(state, 'verdant-drifter-bolt').ok).toBe(true);
    for (const id of state.questChallenges.active!.raiderIds) {
      damageRaider(state, state.raiders.find((entry) => entry.id === id)!, 999, 'spell:lightning');
    }
    advanceQuestChallenge(state);
    expect(state.questChallenges.won).toContain('verdant-drifter-bolt');
  });

  it('draws a ground ring only while an endure challenge runs in this region', () => {
    const { state } = atChallenge('armoury-route-miasma');
    expect(questChallengeRing(state)).toBeNull();
    startQuestChallenge(state, 'armoury-route-miasma');
    expect(questChallengeRing(state)).toEqual({ x: 91.5 * 16, y: 78.5 * 16, radiusPx: 5 * 16 });
    const other = atChallenge('verdant-relief-pouches').state;
    startQuestChallenge(other, 'verdant-relief-pouches');
    expect(questChallengeRing(other)).toBeNull();
  });
});
