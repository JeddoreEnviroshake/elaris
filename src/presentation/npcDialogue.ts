import { dialogueDefinition, type DialogueAction, type DialogueCondition, type DialogueNodeDefinition } from '../content/dialogues';
import { npcDefinition, type NpcId, type NpcService } from '../content/npcs';
import type { GameState } from '../simulation/state';
import { hasElarisFallen } from '../simulation/elarisFall';
import { performProtectionAction, performResidentAction, performMaraAction, maraChapterStep, protectionChapterStep, residentChapterStep } from '../simulation/restoration';
import { lyraLocation, performLyraTempleAction } from '../simulation/temples';
import { unlockMagic } from '../simulation/magicStatus';
import { lyraTempleChapterOpen } from '../content/lyraTempleChapter';
import { beginNpcFight } from '../simulation/npcCombat';
import { ghostLine, npcAngerLine, npcIsDead, npcIsHostile, npcServiceBlockedReason } from '../simulation/npcConsequences';
import { npcCanGiveMissions, lyraMissionObjective } from '../simulation/npcQuestLocations';
import { RESIDENT_CHAPTERS } from '../content/residentRestoration';

export interface DialogueChoiceView {
  readonly id: string;
  readonly label: string;
}

export interface DialogueView {
  readonly npcId: NpcId;
  readonly npcName: string;
  readonly npcTitle: string;
  readonly portraitInitials: string;
  readonly portraitPrimary: string;
  readonly portraitAccent: string;
  readonly nodeId: string;
  readonly text: string;
  readonly choices: readonly DialogueChoiceView[];
}

export type DialogueChoiceResult =
  | { readonly kind: 'view'; readonly view: DialogueView }
  | { readonly kind: 'open-service'; readonly npcId: NpcId; readonly service: NpcService }
  | { readonly kind: 'close' }
  | { readonly kind: 'fight'; readonly npcId: NpcId; readonly ok: boolean; readonly message: string };

export interface DialogueStartContext {
  readonly recentPurchaseService?: NpcService;
}

/** Renderer-neutral conversation state, including first-meeting spell teaching. */
export class NpcDialogueController {
  private active: { state: GameState; npcId: NpcId; node: DialogueNodeDefinition; visitsBefore: number; context: DialogueStartContext } | null = null;

  start(state: GameState, npcId: NpcId, context: DialogueStartContext = {}): DialogueView {
    const npc = npcDefinition(npcId);
    const ghost = npcIsDead(state, npcId);
    const hasChapter = npcId === 'mara-smith' || npcId === 'lyra-apprentice' || RESIDENT_CHAPTERS.some(chapter => chapter.npcId === npcId);
    if (ghost && (!npcCanGiveMissions(state, npcId) || !hasChapter)) {
      this.active = { state, npcId, visitsBefore: 0, context, node: {
        id: 'ghost', text: npcCanGiveMissions(state, npcId) ? ghostLine(state, npcId) : `${npc.name} is gone. Their ghost will appear only after Elaris falls.`, choices: [{ id: 'leave', label: 'Step away', action: { kind: 'close-dialogue' } }],
      } };
      return this.view();
    }
    const definition = dialogueDefinition(npc.dialogueId);
    const visitsBefore = state.npcMemory.visits[npcId] ?? 0;
    const conditionContext = { state, visitsBefore, context, npcId };
    const rule = definition.startRules.find((candidate) => candidate.conditions.every((condition) => conditionMatches(condition, conditionContext)));
    if (!rule) throw new Error(`dialogue ${definition.id} has no matching start rule`);
    const node = requireNode(definition.nodes, rule.nodeId);
    state.npcMemory.visits[npcId] = visitsBefore + 1;
    this.active = { state, npcId, node, visitsBefore, context };
    this.rememberMoment(node);
    const meetsLyra = (npcId === 'lyra-apprentice' && npcCanGiveMissions(state, npcId))
      || (npcId === 'selene-arcanist' && !npcIsDead(state, 'lyra-apprentice') && lyraLocation(state) === 'sylvaren');
    const learnedBolt = meetsLyra && (ghost || !npcServiceBlockedReason(state, npcId)) && unlockMagic(state, 'lightning');
    if (learnedBolt) state.selectedMagic = 'lightning';
    const view = this.view();
    return learnedBolt ? { ...view, text: `Lyra guides a spark into your palm. “Your first spell: Bolt. Aim, then let it fly.”\n\nBolt learned!\n\n${view.text}` } : view;
  }

  choose(choiceId: string): DialogueChoiceResult {
    const active = this.requireActive();
    if (npcIsDead(active.state, active.npcId) && (!npcCanGiveMissions(active.state, active.npcId) || active.node.id === 'ghost')) return { kind: 'close' };
    if (choiceId === 'attack-resident') {
      if (npcIsDead(active.state, active.npcId)) return { kind: 'close' };
      return { kind: 'fight', npcId: active.npcId, ...beginNpcFight(active.state, active.npcId) };
    }
    const definition = dialogueDefinition(npcDefinition(active.npcId).dialogueId);
    const choice = active.node.choices.find((candidate) => candidate.id === choiceId
      && (candidate.conditions ?? []).every((condition) => conditionMatches(condition, active)));
    if (!choice) throw new Error(`choice ${choiceId} is unavailable`);
    if (choice.action?.kind === 'open-service' && npcServiceBlockedReason(active.state, active.npcId))
      return { kind: 'view', view: this.view() };
    if (choice.action?.kind === 'resident-restoration') {
      const result = performResidentAction(active.state, { resident: choice.action.resident, step: choice.action.step });
      active.node = requireNode(definition.nodes, `restoration-${active.state.restoration.residents[choice.action.resident].step}`);
      const view = this.view();
      return { kind: 'view', view: { ...view, text: `${result.message}\n\n${view.text}` } };
    }
    // Reunion quests (elaris-protections-plan.md): after a step, pick up wherever the conversation now stands.
    if (choice.action?.kind === 'protection-restoration') {
      const result = performProtectionAction(active.state, { protection: choice.action.protection, step: choice.action.step }, true);
      const context = { state: active.state, visitsBefore: active.visitsBefore + 1, context: active.context, npcId: active.npcId };
      const rule = definition.startRules.find(candidate => candidate.conditions.every(condition => conditionMatches(condition, context)));
      if (rule) active.node = requireNode(definition.nodes, rule.nodeId);
      const view = this.view();
      return { kind: 'view', view: { ...view, text: `${result.message}

${view.text}` } };
    }
    // Elemental temples: Lyra's chapter (simulation/temples.ts).
    if (choice.action?.kind === 'lyra-temple') {
      const result = performLyraTempleAction(active.state, choice.action.step);
      active.node = requireNode(definition.nodes, `lyra-temple-${active.state.elementalTemples.lyraStep}`);
      const view = this.view();
      return { kind: 'view', view: { ...view, text: `${result.message}

${view.text}` } };
    }
    if (choice.action?.kind === 'mara-restoration' && active.npcId === 'mara-smith') {
      const result = performMaraAction(active.state, choice.action.action);
      active.node = requireNode(definition.nodes, `mara-${active.state.restoration.maraStage}`);
      const view = this.view();
      return { kind: 'view', view: { ...view, text: `${result.message}\n\n${view.text}` } };
    }
    if (choice.targetNodeId) {
      active.node = requireNode(definition.nodes, choice.targetNodeId);
      this.rememberMoment(active.node);
      return { kind: 'view', view: this.view() };
    }
    return actionResult(choice.action, active.npcId);
  }

  close(): void { this.active = null; }

  private view(): DialogueView {
    const active = this.requireActive();
    const npc = npcDefinition(active.npcId);
    const candidates = Array.isArray(active.node.text) ? active.node.text : [active.node.text];
    let text = candidates[(active.state.tick + active.visitsBefore) % candidates.length] ?? '';
    const ghost = npcIsDead(active.state, npc.id);
    if (ghost && active.node.id !== 'ghost' && !active.node.id.startsWith('protection-')) {
      if (npc.id === 'mara-smith') text = maraChapterStep(active.state)?.objective ?? 'Mara’s forge is restored. Her story is complete, but she remains a ghost and smithing stays closed.';
      const resident = RESIDENT_CHAPTERS.find(chapter => chapter.npcId === npc.id);
      if (resident) {
        const step = residentChapterStep(active.state, resident.id);
        text = step ? `${step.text}\n\n${step.objective}` : `${resident.name}’s building is restored. Their story is complete, but they remain a ghost and their services stay closed.`;
      }
      if (npc.id === 'lyra-apprentice') text = `${text}\n\n${lyraMissionObjective(active.state, active.state.elementalTemples.lyraStep)}`;
      text = `${ghostLine(active.state, npc.id)}\n\n${text}`;
    }
    const anger = npcAngerLine(active.state, npc.id);
    const chapter = /^(mara-|restoration-|lyra-temple-|protection-)/.test(active.node.id);
    return {
      npcId: npc.id,
      npcName: npc.name,
      npcTitle: npcIsDead(active.state, npc.id) ? 'An echo of the dead' : npc.title,
      portraitInitials: npc.appearance.portraitInitials,
      portraitPrimary: npcIsDead(active.state, npc.id) ? '#244653' : npc.appearance.primaryColor,
      portraitAccent: npcIsDead(active.state, npc.id) ? '#b4e6ed' : npc.appearance.accentColor,
      nodeId: active.node.id,
      text: npcIsDead(active.state, npc.id) ? text : [anger, npcServiceBlockedReason(active.state, npc.id), !anger || chapter ? text : null].filter(Boolean).join('\n\n'),
      choices: active.node.choices
        .filter((choice) => (choice.conditions ?? []).every((condition) => conditionMatches(condition, active))
          && (!ghost || choice.action && ['resident-restoration', 'protection-restoration', 'mara-restoration', 'lyra-temple', 'close-dialogue'].includes(choice.action.kind))
          && !(choice.action?.kind === 'open-service' && npcServiceBlockedReason(active.state, npc.id)))
        .map(choice => ({ id: choice.id, label: anger && choice.action?.kind === 'open-service' ? 'Browse services' : choice.label }))
        .concat(npcIsDead(active.state, npc.id) ? [] : [{ id: 'attack-resident', label: npcIsHostile(active.state, npc.id)
          ? `Continue fighting ${npc.name}` : `Attack ${npc.name} — death is permanent` }]),
    };
  }

  private rememberMoment(node: DialogueNodeDefinition): void {
    const active = this.requireActive();
    if (node.seenMomentId && !active.state.npcMemory.seenMomentIds.includes(node.seenMomentId)) {
      active.state.npcMemory.seenMomentIds.push(node.seenMomentId);
    }
  }

  private requireActive() {
    if (!this.active) throw new Error('no NPC dialogue is active');
    return this.active;
  }
}

interface ConditionContext {
  readonly npcId?: NpcId;
  readonly state: GameState;
  readonly visitsBefore: number;
  readonly context: DialogueStartContext;
}

export function conditionMatches(condition: DialogueCondition, context: ConditionContext): boolean {
  switch (condition.kind) {
    case 'resident-step': return hasElarisFallen(context.state) && context.state.restoration.residents[condition.resident].step === condition.step;
    case 'protection-step': return protectionChapterStep(context.state, condition.protection) !== null
      && context.state.restoration.protections[condition.protection].step === condition.step;
    case 'lyra-temple-step': return npcCanGiveMissions(context.state, 'lyra-apprentice') && context.state.elementalTemples.lyraStep === condition.step
      && (context.npcId === 'lyra-apprentice' || lyraLocation(context.state) === condition.where)
      && (npcIsDead(context.state, 'lyra-apprentice') || lyraTempleChapterOpen(context.state.elementalTemples.lyraStep, context.state.player.level));
    case 'mara-stage': return hasElarisFallen(context.state) && context.state.restoration.maraStage === condition.stage;
    case 'first-visit': return context.visitsBefore === 0;
    case 'repeat-visit': return context.visitsBefore > 0;
    case 'player-level-at-least': return context.state.player.level >= condition.level;
    case 'equipped-tool': return context.state.equippedToolId !== null;
    case 'recent-purchase': return context.context.recentPurchaseService === condition.service;
    case 'seen-moment': return context.state.npcMemory.seenMomentIds.includes(condition.momentId);
  }
}

function requireNode(nodes: readonly DialogueNodeDefinition[], nodeId: string): DialogueNodeDefinition {
  const node = nodes.find((candidate) => candidate.id === nodeId);
  if (!node) throw new Error(`unknown dialogue node ${nodeId}`);
  return node;
}

function actionResult(action: DialogueAction | undefined, npcId: NpcId): DialogueChoiceResult {
  if (!action) throw new Error('dialogue choice has neither target nor action');
  if (action.kind === 'open-service') return { kind: 'open-service', npcId, service: action.service };
  return { kind: 'close' };
}
