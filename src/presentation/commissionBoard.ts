import {
  abandonCommission, acceptCommission, commissionOfferBrief, acceptCommissionBlockedReason, commissionBoardLimit, commissionOffers,
  commissionRewardLine, commissionStatus, commissionTitle, cyclesUntilRotation, maxCommissionRing,
  reportCommission, reportCommissionBlockedReason, standingTier, standingToNextTier, type CommissionBoard,
} from '../simulation/commissions';
import { currentSiteProgress, siteById } from '../simulation/sites';
import type { ActiveCommission, GameState } from '../simulation/state';
import type { NpcServiceActionModel, NpcServiceOfferModel } from './npcServiceModel';

/**
 * The commission board as renderer-neutral offer rows, shared by Bram's
 * tavern and the War Table so both read the same way: standing first, then
 * what you are carrying out, then what is on offer this refill.
 */
export function commissionBoardOffers(state: GameState, board: CommissionBoard): NpcServiceOfferModel[] {
  const rows: NpcServiceOfferModel[] = [standingRow(state, board)];
  for (const commission of state.commissions.active) rows.push(activeRow(state, board, commission));
  for (const offer of commissionOffers(state)) {
    const blocked = acceptCommissionBlockedReason(state, offer.key, board);
    const title = commissionTitle(state, offer.commission);
    rows.push({
      id: `commission-offer-${offer.key}`,
      title,
      detail: `${offerDetail(state, offer.commission)} · Reward ${commissionRewardLine(offer.commission)}`,
      accessibilityLabel: `Commission offer: ${title}`,
      actions: [action(`accept-commission-${offer.key}`, 'Accept', `Accept ${title}`, blocked,
        blocked ?? 'Take this commission', () => acceptCommission(state, offer.key, board))],
    });
  }
  return rows;
}

function standingRow(state: GameState, board: CommissionBoard): NpcServiceOfferModel {
  const { standing } = state.commissions;
  const tier = standingTier(standing);
  const next = standingToNextTier(standing);
  const limit = commissionBoardLimit(state, board);
  const turns = cyclesUntilRotation(state);
  return {
    id: 'commission-standing',
    title: `Commissions · standing ${standing} (tier ${tier})`,
    detail: [
      `Reach up to ring ${maxCommissionRing(tier)}`,
      next === null ? 'Top tier' : `${next} more standing to tier ${tier + 1}`,
      `This board holds ${limit} · ${state.commissions.active.length} active`,
      `New offers in ${turns} cycle${turns === 1 ? '' : 's'}`,
    ].join(' · '),
    accessibilityLabel: null,
    actions: [],
  };
}

function activeRow(state: GameState, board: CommissionBoard, commission: ActiveCommission): NpcServiceOfferModel {
  const blocked = reportCommissionBlockedReason(state, commission.key, board);
  const title = commissionTitle(state, commission);
  return {
    id: `commission-active-${commission.key}`,
    title: `Active · ${title}`,
    detail: `${commissionStatus(state, commission)} · Reward ${commissionRewardLine(commission)}`,
    accessibilityLabel: `Active commission: ${title}`,
    actions: [
      action(`report-commission-${commission.key}`, 'Report', `Report ${title}`, blocked,
        blocked ?? 'Hand it in and collect the reward', () => reportCommission(state, commission.key, board)),
      action(`abandon-commission-${commission.key}`, 'Abandon', `Abandon ${title}`, null,
        'Drop it; it will not return to the board this refill', () => abandonCommission(state, commission.key)),
    ],
  };
}

function offerDetail(state: GameState, commission: ActiveCommission): string {
  const where = commissionOfferBrief(state, commission);
  if (commission.type !== 'recover' || !commission.siteId) return where;
  const site = siteById(state.seed, commission.siteId);
  const strongbox = site?.containers.find((container) => container.strongbox);
  const emptied = strongbox !== undefined && currentSiteProgress(state, commission.siteId).searched.includes(strongbox.index);
  return emptied ? `${where} · strongbox already emptied this refill` : where;
}

function action(
  id: string, label: string, accessibilityLabel: string, disabledReason: string | null, title: string,
  execute: NpcServiceActionModel['execute'],
): NpcServiceActionModel {
  return { id, label, accessibilityLabel, disabledReason, title, execute };
}
