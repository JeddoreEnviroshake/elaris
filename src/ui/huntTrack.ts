import { hollowHunt, isHollowHuntKind } from '../content/hollowHunts';
import type { TrackedHunt } from '../presentation/huntGuide';

const KEY = 'elaris.trackedHunt';

/** Which hunt the compass and map lead to. A preference like the pinned quest: it never touches the save or that quest. */
export function trackedHunt(): TrackedHunt | null {
  let stored: string | null = null;
  try { stored = localStorage.getItem(KEY); } catch { /* Storage may be disabled. */ }
  const [kindId, areaKey] = (stored ?? '').split('@');
  if (!isHollowHuntKind(kindId) || !areaKey || !hollowHunt(kindId).regions.includes(areaKey)) return null;
  return { kindId, areaKey };
}

export function trackHunt(hunt: TrackedHunt | null): void {
  try { if (hunt) localStorage.setItem(KEY, `${hunt.kindId}@${hunt.areaKey}`); else localStorage.removeItem(KEY); } catch { /* Storage may be disabled. */ }
}
