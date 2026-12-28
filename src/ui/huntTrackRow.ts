import type { HollowHunt } from '../content/hollowHunts';
import { huntRegions } from '../presentation/huntGuide';
import type { GameState } from '../simulation/state';
import { div, uiButton } from './controls';
import { trackHunt, trackedHunt } from './huntTrack';

/**
 * One line saying where to hunt, and a Track button for each region. Pressing
 * the tracked region again stops tracking. Shared by the lesson cards, the
 * Elarium hint and the facility upgrade hint.
 */
export class HuntTrackRow {
  readonly element = div({ display: 'none' });
  private signature = '';

  constructor(private readonly state: GameState, private readonly onTracked: (message: string) => void) {
    this.element.dataset.huntTrack = '';
  }

  /** Redraws only when a word or a button changed, so a refresh never swaps a button under a tap. */
  update(hunt: HollowHunt | null, advice = ''): void {
    const tracked = trackedHunt();
    const regions = hunt ? huntRegions(this.state, hunt) : [];
    const buttons = regions.map((region) => {
      const on = tracked?.kindId === hunt?.kindId && tracked?.areaKey === region.areaKey;
      return { region, on, disabled: region.status !== 'ready' && !on };
    });
    const signature = JSON.stringify([hunt?.kindId, advice, buttons.map(({ region, on, disabled }) => [region.areaKey, on, disabled])]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.element.style.display = hunt ? 'block' : 'none';
    if (!hunt) { this.element.replaceChildren(); return; }
    const line = div({ fontSize: '12px', lineHeight: '1.4', opacity: '0.86' });
    line.dataset.huntAdvice = hunt.kindId;
    line.textContent = advice;
    const row = div({ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' });
    for (const { region, on, disabled } of buttons) {
      const button = uiButton(on ? `◎ Tracking ${region.name}` : `Track ${region.name}`, () => {
        trackHunt(on ? null : { kindId: hunt.kindId, areaKey: region.areaKey });
        this.onTracked(on ? `Stopped tracking ${hunt.name}s` : `Tracking ${hunt.name}s in ${region.label}`);
        this.update(hunt, advice);
      });
      button.dataset.trackHunt = region.areaKey;
      button.setAttribute('aria-pressed', String(on));
      button.disabled = disabled;
      Object.assign(button.style, { flex: '1 1 130px', minHeight: '44px', fontSize: '12px', padding: '6px 8px',
        background: on ? '#7d3f2b' : 'rgba(30,48,37,0.94)' } satisfies Partial<CSSStyleDeclaration>);
      row.append(button);
    }
    this.element.replaceChildren(...(advice ? [line] : []), row);
  }
}
