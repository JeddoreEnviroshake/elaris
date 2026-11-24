import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import {
  CHARTER_DISTRICT_IDS, CHARTER_PLEDGE_TARGET, CHARTER_STONES_SITE, civicBuildingsInDistrict,
  type CharterDistrictId, type DistrictId,
} from '../../src/content/civicBuild';
import { createOpeningChapter } from '../../src/content/onboarding';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { enterWorldArea } from '../../src/simulation/areas';
import { charterPledgeBlockedReason, civicLayBlockedReason, nearbyCharterStones, openCharters, pledgeCharter } from '../../src/simulation/civicBuild';
import { districtOpensWhen, isCharterVoteOpen, isDistrictOpen } from '../../src/simulation/elarisFall';
import { performRestorationAction, reconcileRestoration } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { completeCivic } from './civicHelpers';

function fallen(): GameState {
  const state = createInitialState(907); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state);
  state.inventory.cornerstone = 20;
  return state;
}
function completeDistrict(state: GameState, district: DistrictId | null): void {
  for (const building of civicBuildingsInDistrict(district)) completeCivic(state, building.id);
}
/** Elaris, Cinderpost and Ironwatch rebuilt: the charter stones stand. */
function voteOpen(): GameState {
  const state = fallen();
  completeDistrict(state, null); completeDistrict(state, 'cinderpost'); completeDistrict(state, 'ironwatch');
  return state;
}
function fill(state: GameState, district: CharterDistrictId): void {
  while (!state.civic.charterOrder.includes(district)) expect(pledgeCharter(state, district).ok).toBe(true);
}
function atStones(state: GameState): void {
  state.player.x = CHARTER_STONES_SITE.x * 16; state.player.y = (CHARTER_STONES_SITE.y + 2) * 16;
}

describe('charter vote (single player)', () => {
  it('raises the stones only once Ironwatch is complete', () => {
    const state = fallen();
    completeDistrict(state, null); completeDistrict(state, 'cinderpost');
    expect(isCharterVoteOpen(state)).toBe(false);
    expect(charterPledgeBlockedReason(state, 'verdant')).toBe('The charter stones wait until Ironwatch is complete.');
    expect(districtOpensWhen(state, 'verdant')).toBe('Ironwatch is complete and its charter is filled');
    completeDistrict(state, 'ironwatch');
    expect(isCharterVoteOpen(state)).toBe(true);
    for (const id of CHARTER_DISTRICT_IDS) expect(isDistrictOpen(state, id)).toBe(false);
    expect(districtOpensWhen(state, 'verdant')).toBe('its charter is filled in the Elaris square');
    expect(civicLayBlockedReason(state, 'verdant-waystone')).toBe('Verdant Reach opens when its charter is filled in the Elaris square.');
  });

  it('opens the first charter to fill, and keeps pledges at the others', () => {
    const state = voteOpen();
    expect(pledgeCharter(state, 'hollowmarch')).toEqual({ ok: true, message: `Pledged to Hollowmarch: 1/${CHARTER_PLEDGE_TARGET} Cornerstone.` });
    expect(state.inventory.cornerstone).toBe(19);
    for (let pledge = 1; pledge < CHARTER_PLEDGE_TARGET; pledge++) pledgeCharter(state, 'verdant');
    expect(pledgeCharter(state, 'verdant').message).toBe('The Verdant Reach charter is filled. Verdant Reach is open: raise its waystone first.');
    expect(pledgeCharter(state, 'verdant').message).toBe('Verdant Reach is already chartered.');
    expect(state.civic.charterOrder).toEqual(['verdant']);
    expect(isDistrictOpen(state, 'verdant')).toBe(true);
    expect(isDistrictOpen(state, 'hollowmarch')).toBe(false);
    expect(state.civic.charterPledges.hollowmarch).toBe(1);
    expect(openCharters(state)).not.toContain('verdant');
    // Verdant Reach builds out of order: waystone first, as always.
    expect(civicLayBlockedReason(state, 'verdant-stockyards')).toBe('Raise the Verdant Reach Waystone first.');
  });

  it('queues a charter filled while an earlier chartered district is still being built', () => {
    const state = voteOpen();
    fill(state, 'kestrel');
    const second = (() => { let last = { ok: true, message: '' }; while (!state.civic.charterOrder.includes('stillwater')) last = pledgeCharter(state, 'stillwater'); return last; })();
    expect(second.message).toBe('The Stillwater charter is filled. Stillwater opens when Kestrel Crossing is complete.');
    expect(isDistrictOpen(state, 'kestrel')).toBe(true);
    expect(isDistrictOpen(state, 'stillwater')).toBe(false);
    completeDistrict(state, 'kestrel');
    expect(isDistrictOpen(state, 'stillwater')).toBe(true);
  });

  it('needs Cornerstone, and a pledge needs the player at the stones in the Elaris square', () => {
    const state = voteOpen();
    state.inventory.cornerstone = 0;
    expect(charterPledgeBlockedReason(state, 'sylvaren')).toBe('Needs 1 Cornerstone.');
    state.inventory.cornerstone = 2;
    enterWorldArea(state, 0, 0);
    state.player.x = 40 * 16; state.player.y = 40 * 16;
    expect(nearbyCharterStones(state)).toBeNull();
    expect(performRestorationAction(state, { charter: 'sylvaren' }).ok).toBe(false);
    atStones(state);
    expect(nearbyCharterStones(state)?.id).toBe('charter');
    expect(performRestorationAction(state, { charter: 'sylvaren' }).ok).toBe(true);
    expect(state.civic.charterPledges.sylvaren).toBe(1);
    // Once every charter is filled the stones stop prompting.
    state.inventory.cornerstone = 100;
    for (const id of CHARTER_DISTRICT_IDS) fill(state, id);
    expect(nearbyCharterStones(state)).toBeNull();
  });

  it('keeps districts the fixed order already opened when a schema 120 save migrates', () => {
    const stamp = (state: GameState) => {
      const raw = JSON.parse(JSON.stringify({ meta: { saveVersion: 120, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state }));
      delete raw.state.civic.charterPledges; delete raw.state.civic.charterOrder;
      return migrateToCurrent(raw).save;
    };
    // Ironwatch unfinished: nothing chartered.
    const early = fallen(); completeDistrict(early, null);
    expect(stamp(early).state.civic.charterOrder).toEqual([]);
    // Ironwatch complete: the old order had opened Stillwater.
    const ironwatch = voteOpen();
    const migrated = stamp(ironwatch);
    expect(migrated.meta.saveVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(migrated.state.civic.charterOrder).toEqual(['stillwater']);
    expect(migrated.state.civic.charterPledges.stillwater).toBe(CHARTER_PLEDGE_TARGET);
    expect(isDistrictOpen(migrated.state, 'stillwater')).toBe(true);
    // Stillwater complete and Sylvaren's waystone laid: both stay open.
    const further = voteOpen(); completeDistrict(further, 'stillwater');
    further.civic.lays['sylvaren-waystone'] = 1;
    expect(stamp(further).state.civic.charterOrder).toEqual(['stillwater', 'sylvaren']);
  });

  it('rejects a save whose charter order and pledges disagree', () => {
    const state = voteOpen();
    state.civic.charterOrder = ['fallowmere'];
    const raw = JSON.parse(JSON.stringify({ meta: { saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state }));
    expect(() => migrateToCurrent(raw)).toThrow(/charter/);
  });
});
