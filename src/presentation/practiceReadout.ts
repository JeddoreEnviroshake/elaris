import type { SpellStatusKind } from '../simulation/spellStatus';

/**
 * The practice dummy readout (spell-modifiers-plan.md): what a build did to
 * the dummies, summed over one burst of practice. A pause longer than
 * PRACTICE_SESSION_GAP_MS starts a fresh count, so every new combination is
 * read on its own. Presentation only: dummies keep nothing in the save.
 */
export const PRACTICE_SESSION_GAP_MS = 4_000;

const STATUS_WORDS: Readonly<Record<SpellStatusKind, string>> = {
  burn: 'burning', stun: 'stunned', root: 'rooted', chill: 'chilled', shove: 'thrown',
  soak: 'soaked', shock: 'shocked', mark: 'marked', weaken: 'weakened', stagger: 'staggered', blind: 'blinded',
};

export interface PracticeHit { readonly id: string; readonly damage: number }

export class PracticeReadout {
  private hits = 0;
  private damage = 0;
  private dummies = new Set<string>();
  private statuses = new Set<SpellStatusKind>();
  private reactions = new Set<string>();
  private firstAt = 0;
  private lastAt = -Infinity;

  /** Count one frame's dummy hits and the reactions they set off. Returns the line to show, or null when there were none. */
  record(now: number, hits: readonly PracticeHit[], statusesOn: (id: string) => readonly SpellStatusKind[],
    reactions: readonly string[] = []): string | null {
    if (!hits.length && !reactions.length) return null;
    if (now - this.lastAt > PRACTICE_SESSION_GAP_MS) this.reset(now);
    this.lastAt = now;
    for (const hit of hits) {
      this.hits++;
      this.damage += hit.damage;
      this.dummies.add(hit.id);
      for (const status of statusesOn(hit.id)) this.statuses.add(status);
    }
    for (const reaction of reactions) this.reactions.add(reaction);
    return this.line();
  }

  line(): string {
    const seconds = Math.max(1, (this.lastAt - this.firstAt) / 1000);
    const perSecond = Math.round(this.damage / seconds * 10) / 10;
    const spread = this.dummies.size > 1 ? ` on ${this.dummies.size} dummies` : '';
    const statuses = [...this.statuses].map(status => STATUS_WORDS[status]);
    return [`Practice · ${this.hits} hit${this.hits === 1 ? '' : 's'}${spread}`, `${this.damage} damage`, `${perSecond} per second`,
      ...(statuses.length ? [statuses.join(', ')] : []), ...(this.reactions.size ? [`${[...this.reactions].join(', ')}!`] : [])].join(' · ');
  }

  private reset(now: number): void {
    this.hits = 0; this.damage = 0; this.dummies.clear(); this.statuses.clear(); this.reactions.clear(); this.firstAt = now;
  }
}
