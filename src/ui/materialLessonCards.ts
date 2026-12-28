import { BAG_ITEM_LABELS } from '../config/balance';
import type { MaterialSetId } from '../content/blueprintGates';
import { hollowHuntFor } from '../content/hollowHunts';
import { huntAdvice } from '../presentation/huntGuide';
import { lessonQuotesToShow, type LessonQuote } from '../simulation/materialLessons';
import type { GameState } from '../simulation/state';
import { tutorialRunning } from '../simulation/tutorial';
import { div, paletteSection, uiButton } from './controls';
import { HuntTrackRow } from './huntTrackRow';

export interface MaterialLessonActions {
  onLearnLesson?: (id: MaterialSetId, quotedPrice: number) => void;
  onClaimMaterialSet?: (id: MaterialSetId) => void;
  onTrackedHunt?: (message: string) => void;
}

interface CardParts { readonly root: HTMLDivElement; readonly title: HTMLElement; readonly body: HTMLDivElement; readonly track: HuntTrackRow; signature: string }

/**
 * The next building set as a card: what it costs, where its salvage is, and
 * Learn or Claim free. The Workbench panel and the Blueprints page show the
 * same cards. A card names the set and counts its parts; the parts themselves
 * stay unnamed like every other undiscovered blueprint.
 */
export class MaterialLessonCards {
  readonly element = div({ display: 'none' });
  private readonly list = div({ display: 'grid', gap: '10px', marginTop: '8px' });
  private readonly cards = new Map<MaterialSetId, CardParts>();
  private order = '';

  constructor(private readonly state: GameState, private readonly actions: () => MaterialLessonActions) {
    this.element.dataset.materialLessons = '';
    this.element.append(paletteSection('Building lessons'), this.list);
  }

  refresh(visible = true): void {
    // The opening tutorial teaches one thing at a time; lessons wait for it.
    const quotes = visible && !tutorialRunning(this.state) ? lessonQuotesToShow(this.state) : [];
    this.element.style.display = quotes.length > 0 ? 'block' : 'none';
    const order = quotes.map((quote) => quote.set.id).join();
    if (order !== this.order) {
      this.order = order;
      this.list.replaceChildren(...quotes.map((quote) => this.card(quote.set.id).root));
    }
    for (const quote of quotes) this.draw(quote);
  }

  private card(id: MaterialSetId): CardParts {
    const existing = this.cards.get(id);
    if (existing) return existing;
    const root = div({ padding: '10px 12px', borderRadius: '9px', background: 'rgba(255,255,255,0.055)', border: '1px solid rgba(255,255,255,0.14)' });
    root.dataset.materialLesson = id;
    const title = document.createElement('strong');
    const body = div({});
    const track = new HuntTrackRow(this.state, (message) => this.actions().onTrackedHunt?.(message));
    track.element.style.margin = '4px 0 8px';
    root.append(title, track.element, body);
    const parts: CardParts = { root, title, body, track, signature: '' };
    this.cards.set(id, parts);
    return parts;
  }

  private draw(quote: LessonQuote): void {
    const { set, status, missing, price, held } = quote;
    const card = this.card(set.id);
    const material = BAG_ITEM_LABELS[set.lesson.resource];
    const hunt = hollowHuntFor(set.lesson.resource)!;
    // Only a card that is still short sends the player out to hunt.
    const hunting = held < price;
    card.track.update(hunting ? hunt : null, hunting ? huntAdvice(this.state, hunt) : '');
    const signature = [status, missing.length, price, held].join();
    if (signature === card.signature) return;
    card.signature = signature;
    card.root.dataset.lessonStatus = status;

    const free = status === 'claim';
    card.title.textContent = free ? `${set.label} · Free` : `${set.label} · ${held}/${price} ${material}`;
    const known = set.parts.length - missing.length;
    const detail = div({ fontSize: '12px', lineHeight: '1.4', opacity: '0.76', marginTop: '3px' });
    detail.textContent = `${known}/${set.parts.length} parts known. ${free ? 'You have earned the rest.'
      : `Learn the rest at a Workbench from level ${set.lesson.level}, or claim them free at level ${set.freeLevel}.`}`;
    const children: HTMLElement[] = [detail];
    if (status !== 'level') {
      const button = uiButton(free ? 'Claim free' : `Learn for ${price} ${material}`, () => {
        if (free) this.actions().onClaimMaterialSet?.(set.id);
        else this.actions().onLearnLesson?.(set.id, price);
      });
      button.dataset.lessonAction = free ? 'claim' : 'learn';
      button.disabled = status === 'short' || status === 'bench';
      Object.assign(button.style, { width: '100%', marginTop: '8px', minHeight: '44px', background: free ? '#7a6320' : '#2f6b43' } satisfies Partial<CSSStyleDeclaration>);
      children.push(button);
      if (status === 'bench') {
        const where = div({ fontSize: '12px', marginTop: '4px', color: '#ffe08a' });
        where.textContent = 'Stand at a Workbench to learn this.';
        children.push(where);
      }
    }
    card.body.replaceChildren(...children);
  }
}
