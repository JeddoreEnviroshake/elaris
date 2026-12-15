import { RESIDENT_CHAPTERS } from '../content/residentRestoration';
import { civicBuildingForChapter, type CivicBuildingId } from '../content/civicBuild';
import { isCivicRebuilt } from '../simulation/elarisFall';
import { civicLayBlockedReason, civicLayCostAmounts, civicProgress, nearbyCivicWorksite } from '../simulation/civicBuild';
import {
  companionVictoryCount, nearbyMaraWorksite, protectionChapterStep, residentChapterStepAt, withinRestorationTarget, type RestorationAction,
} from '../simulation/restoration';
import { PROTECTION_CHAPTERS } from '../content/elarisProtections';
import { nearbyRuinsArrivalStep } from '../simulation/ruinsArrival';
import type { GameState } from '../simulation/state';
import { questChallenge, questChallengeSummary } from '../content/questChallenges';
import { missingMeans, questChallengeWon } from '../simulation/questChallenges';
import { canAffordCost, stockedCostText as rawCostText } from '../ui/costs';

/** Cornerstone is the save id; players know it as Elarium. */
const stockedCostText = (state: GameState, cost: Parameters<typeof rawCostText>[1]): string =>
  rawCostText(state, cost).replace(/\bcornerstone\b/g, 'Elarium');

/**
 * What the action button offers at a Rebuild Elaris worksite you walk up to:
 * the action itself, what it costs written carried/required, and whether one
 * tap can do it. `ready` false means the button opens the Rebuild Elaris tab
 * instead, where the full chapter explains what is missing.
 */
export interface RestorationWalkUp {
  readonly action: RestorationAction;
  /** The button label when ready, e.g. "Lay: Foundation". */
  readonly label: string;
  /** Carried/required costs ("4/10 stone + 1/1 cornerstone"), or why it cannot happen yet. */
  readonly detail: string;
  readonly ready: boolean;
  /** Set when the step is a timed challenge: the button opens its intro instead of acting. */
  readonly challengeId?: string;
}

function civicLay(state: GameState, id: CivicBuildingId, label: string, action: RestorationAction): RestorationWalkUp {
  const progress = civicProgress(state, id);
  if (!progress.nextStage) return { action, label, detail: `The ${progress.building.name} is complete.`, ready: false };
  const cost = civicLayCostAmounts(progress.nextStage);
  const blocked = civicLayBlockedReason(state, id);
  const costText = stockedCostText(state, cost);
  // "Needs …" reasons are a short bag; the carried/required line already says which line is short.
  const detail = blocked && !blocked.startsWith('Needs') ? blocked : costText;
  return { action, label, detail, ready: blocked === null && canAffordCost(state, cost) };
}

function unfinished(state: GameState, id: CivicBuildingId, keeper: string, action: RestorationAction, label: string): RestorationWalkUp {
  const progress = civicProgress(state, id);
  return { action, label, ready: false,
    detail: `${progress.building.name} ${progress.stagesDone}/${progress.building.stages.length} rebuilt · ${keeper} needs every stage` };
}

/** The walk-up offer at the worksite beside the player, or null when there is none (charter stones need a choice). */
export function restorationWalkUp(state: GameState): RestorationWalkUp | null {
  if (state.pendingRespawn) return null;
  const arrival = nearbyRuinsArrivalStep(state);
  if (arrival) return { action: { ruins: state.ruinsArrival.step }, label: arrival.action, detail: arrival.target.label, ready: true };
  if (nearbyMaraWorksite(state)) {
    const stage = state.restoration.maraStage;
    const forgeStands = isCivicRebuilt(state, 'weaponsmith');
    if (stage === 'tools') return { action: 'recover-tools', label: 'Recover tool roll', detail: 'No materials needed', ready: true };
    if (stage === 'rebuild') {
      if (forgeStands) return { action: 'repair-forge', label: 'Continue', detail: 'The forge already stands', ready: true };
      const progress = civicProgress(state, 'weaponsmith');
      return civicLay(state, 'weaponsmith', `Lay: ${progress.nextStage?.label ?? 'forge'}`, 'repair-forge');
    }
    if (stage === 'hearth') {
      return forgeStands
        ? { action: 'light-forge', label: 'Install fittings', detail: 'No materials needed', ready: true }
        : unfinished(state, 'weaponsmith', 'Mara', 'light-forge', 'Install fittings');
    }
  }
  for (const chapter of RESIDENT_CHAPTERS) {
    const index = state.restoration.residents[chapter.id].step;
    const step = residentChapterStepAt(state, chapter.id, index);
    if (!step || step.conversation || !withinRestorationTarget(state, step.target)) continue;
    const action: RestorationAction = { resident: chapter.id, step: index };
    const label = step.action;
    const progress = state.restoration.residents[chapter.id];
    if (step.challenge && (progress.challengeWinsAtStart === null || companionVictoryCount(state) <= progress.challengeWinsAtStart)) {
      return { action, label, detail: 'Win one new companion battle first', ready: false };
    }
    if (step.trial && !questChallengeWon(state, step.trial)) {
      const challenge = questChallenge(step.trial);
      if (challenge) {
        const running = state.questChallenges.active?.id === step.trial;
        const missing = running ? null : missingMeans(state, challenge);
        return { action, label: running ? 'Challenge underway' : 'Start challenge', challengeId: step.trial,
          detail: running ? challenge.goalText : missing ?? questChallengeSummary(challenge), ready: !running && !missing };
      }
    }
    const civic = civicBuildingForChapter(chapter.id);
    if (civic && step.id === 'return' && !isCivicRebuilt(state, civic.id)) return unfinished(state, civic.id, chapter.name, action, label);
    const cost = step.cost ?? {};
    const costText = Object.keys(cost).length ? stockedCostText(state, cost) : '';
    if (civic && step.id === 'rebuild' && !isCivicRebuilt(state, civic.id)) {
      const lay = civicLay(state, civic.id, label, action);
      const affordable = canAffordCost(state, cost);
      return { ...lay, detail: costText ? `${costText} + ${lay.detail}` : lay.detail, ready: lay.ready && affordable };
    }
    return { action, label, detail: costText || 'No materials needed', ready: canAffordCost(state, cost) };
  }
  // Reunion quests (elaris-protections-plan.md): the same shape as a resident chapter.
  for (const chapter of PROTECTION_CHAPTERS) {
    const step = protectionChapterStep(state, chapter.id);
    if (!step || step.conversation || !withinRestorationTarget(state, step.target)) continue;
    const action: RestorationAction = { protection: chapter.id, step: state.restoration.protections[chapter.id].step };
    if (step.id === 'return' && !isCivicRebuilt(state, chapter.civicId)) {
      const progress = civicProgress(state, chapter.civicId);
      return { action, label: step.action, ready: false,
        detail: `${progress.building.name} ${progress.stagesDone}/${progress.building.stages.length} rebuilt · needs every stage` };
    }
    if (step.id === 'rebuild' && !isCivicRebuilt(state, chapter.civicId)) return civicLay(state, chapter.civicId, step.action, action);
    const cost = step.cost ?? {};
    const costText = Object.keys(cost).length ? stockedCostText(state, cost) : '';
    return { action, label: step.action, detail: costText || 'No materials needed', ready: canAffordCost(state, cost) };
  }
  const civic = nearbyCivicWorksite(state);
  if (civic) {
    const progress = civicProgress(state, civic.id);
    return civicLay(state, civic.id, `Lay: ${progress.nextStage?.label ?? 'piece'}`, { civic: civic.id });
  }
  return null;
}
