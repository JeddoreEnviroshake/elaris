import type { CompassMark, CompassPip, CompassTargetKind } from '../presentation/compass';
import { BEACON_COLOR, HUNT_COLOR } from './mapMarkers';

const PIP_COLORS: Readonly<Record<CompassTargetKind, string>> = {
  site: '#f0c674',
  cache: BEACON_COLOR,
  bed: '#b8e6c5',
  quest: '#8de4ed',
  tracked: '#ffd23f',
  hunt: HUNT_COLOR,
};

/**
 * A fixed strip across the top of the first-person view with a bearing pip for
 * each discovered site, the death cache and the nearest bed.
 *
 * Comfort rule: nothing here animates. There are no CSS transitions; pips and
 * letters are placed directly from the heading each frame, so they slide only
 * because the player turned (or walked), never on their own.
 */
export class CompassStrip {
  private readonly root: HTMLDivElement;
  private readonly track: HTMLDivElement;
  private readonly marks = new Map<string, HTMLSpanElement>();
  private readonly pips = new Map<string, HTMLDivElement>();
  private readonly caption: HTMLDivElement;
  private readonly huntCaption: HTMLDivElement;
  private signature = '';

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.dataset.compassStrip = '';
    this.root.setAttribute('aria-hidden', 'true');
    Object.assign(this.root.style, {
      position: 'relative',
      width: 'calc(100% - 60px)',
      height: '18px',
      marginBottom: '28px',
      alignSelf: 'flex-start',
      flexShrink: '0',
      borderRadius: '6px',
      background: 'rgba(14,22,17,0.62)',
      border: '1px solid rgba(232,214,170,0.35)',
      overflow: 'hidden',
      pointerEvents: 'none',
      zIndex: '9',
      visibility: 'hidden',
    } satisfies Partial<CSSStyleDeclaration>);
    this.track = document.createElement('div');
    Object.assign(this.track.style, { position: 'absolute', inset: '0 8px' } satisfies Partial<CSSStyleDeclaration>);
    const ahead = document.createElement('div');
    Object.assign(ahead.style, {
      position: 'absolute', left: '50%', top: '0', width: '2px', height: '6px', marginLeft: '-1px',
      background: 'rgba(255,255,255,0.85)',
    } satisfies Partial<CSSStyleDeclaration>);
    // The ahead tick must stay the strip's last child: field.css styles it by position.
    this.root.append(this.track, ahead);
    // The tracked quest's caption is its own row under the strip, so it pushes
    // the event banner down instead of covering it.
    this.caption = this.createCaption('compassCaption', '#ffe08a');
    this.huntCaption = this.createCaption('compassHuntCaption', '#ffb39c');
    parent.prepend(this.root);
    this.root.after(this.caption, this.huntCaption);
  }

  private createCaption(key: string, color: string): HTMLDivElement {
    const caption = document.createElement('div');
    caption.dataset[key] = '';
    caption.setAttribute('aria-hidden', 'true');
    Object.assign(caption.style, {
      display: 'none', alignSelf: 'center', maxWidth: '100%', boxSizing: 'border-box',
      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'center',
      marginTop: '-4px', color, font: '700 11px system-ui, sans-serif', pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    return caption;
  }

  /** A tracked pip's own line, with an arrow when it is behind the player. */
  private captionPip(caption: HTMLDivElement, pip: CompassPip | undefined): void {
    caption.style.display = pip ? 'block' : 'none';
    if (!pip) return;
    // Drawn above every plain pip.
    this.track.appendChild(this.pips.get(pip.id)!);
    caption.textContent = `${pip.behind === 'left' ? '◀ ' : ''}${pip.label} · ${pip.distanceTiles} tiles${pip.behind === 'right' ? ' ▶' : ''}`;
  }

  attachToHud(host: HTMLElement): void {
    host.prepend(this.root);
    this.root.after(this.caption, this.huntCaption);
  }

  /** Called every frame by WorldScene; `active` is whether first person is on. */
  update(active: boolean, marks: readonly CompassMark[], pips: readonly CompassPip[]): void {
    this.root.style.visibility = active ? 'visible' : 'hidden';
    if (!active) {
      this.caption.style.display = 'none';
      this.huntCaption.style.display = 'none';
      this.signature = '';
      return;
    }
    const signature = marks.map((mark) => `${mark.label}${mark.offset.toFixed(3)}`).join('|')
      + '#' + pips.map((pip) => `${pip.id}${pip.offset.toFixed(3)}${pip.distanceTiles}${pip.label}${pip.behind ?? ''}`).join('|');
    if (signature === this.signature) return;
    this.signature = signature;

    const seenMarks = new Set<string>();
    for (const mark of marks) {
      seenMarks.add(mark.label);
      let node = this.marks.get(mark.label);
      if (!node) {
        node = document.createElement('span');
        Object.assign(node.style, {
          position: 'absolute', top: '2px', transform: 'translateX(-50%)',
          color: mark.label.length === 1 ? '#f5ecd6' : 'rgba(245,236,214,0.55)',
          font: `${mark.label.length === 1 ? 800 : 600} 9px system-ui, sans-serif`,
        } satisfies Partial<CSSStyleDeclaration>);
        node.textContent = mark.label;
        this.track.appendChild(node);
        this.marks.set(mark.label, node);
      }
      node.style.display = 'block';
      node.style.left = `${50 + mark.offset * 50}%`;
    }
    for (const [label, node] of this.marks) if (!seenMarks.has(label)) node.style.display = 'none';

    const seenPips = new Set<string>();
    for (const pip of pips) {
      seenPips.add(pip.id);
      let node = this.pips.get(pip.id);
      if (!node) {
        node = document.createElement('div');
        node.dataset.compassPip = pip.kind;
        if (pip.kind === 'tracked' || pip.kind === 'hunt') Object.assign(node.style, {
          // A downward wedge from the strip's top edge, bigger than any dot.
          position: 'absolute', top: '0', width: '0', height: '0', marginLeft: '-6px',
          borderLeft: '6px solid transparent', borderRight: '6px solid transparent',
          borderTop: `9px solid ${PIP_COLORS[pip.kind]}`,
          filter: 'drop-shadow(0 0 1.5px rgba(14,22,17,0.95))',
        } satisfies Partial<CSSStyleDeclaration>);
        else Object.assign(node.style, {
          position: 'absolute', bottom: '1px', width: '4px', height: '4px', marginLeft: '-2px',
          borderRadius: pip.kind === 'site' ? '2px' : '50%',
          transform: pip.kind === 'site' ? 'rotate(45deg)' : 'none',
          background: PIP_COLORS[pip.kind],
          boxShadow: '0 0 0 1.5px rgba(14,22,17,0.85)',
        } satisfies Partial<CSSStyleDeclaration>);
        this.track.appendChild(node);
        this.pips.set(pip.id, node);
      }
      node.dataset.compassPipId = pip.id;
      node.title = `${pip.label} · ${pip.distanceTiles} tiles`;
      node.style.display = 'block';
      node.style.left = `${50 + pip.offset * 50}%`;
      // Nearest last in the list, so nearest on top.
      this.track.appendChild(node);
    }
    this.captionPip(this.huntCaption, pips.find((pip) => pip.kind === 'hunt'));
    this.captionPip(this.caption, pips.find((pip) => pip.kind === 'tracked'));
    for (const [id, node] of this.pips) {
      if (!seenPips.has(id)) {
        node.remove();
        this.pips.delete(id);
      }
    }
  }

  destroy(): void {
    this.root.remove();
    this.caption.remove();
    this.huntCaption.remove();
  }
}

/**
 * The search progress ring: around the crosshair in first person, a little
 * above centre in the overhead view (where the character stands). Filled
 * directly from the sim's progress each frame, with no easing.
 */
export class SearchProgressRing {
  private readonly root: HTMLDivElement;
  private readonly arc: SVGCircleElement;
  private static readonly RADIUS = 15;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.dataset.searchProgress = '';
    this.root.setAttribute('role', 'progressbar');
    this.root.setAttribute('aria-label', 'Searching');
    Object.assign(this.root.style, {
      position: 'absolute', left: '50%', top: '50%', width: '40px', height: '40px',
      margin: '-20px 0 0 -20px', pointerEvents: 'none', zIndex: '9', display: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 40 40');
    svg.setAttribute('width', '40');
    svg.setAttribute('height', '40');
    const track = document.createElementNS(ns, 'circle');
    const arc = document.createElementNS(ns, 'circle');
    for (const [circle, color, width] of [[track, 'rgba(14,22,17,0.6)', '5'], [arc, '#f0c674', '3']] as const) {
      circle.setAttribute('cx', '20');
      circle.setAttribute('cy', '20');
      circle.setAttribute('r', String(SearchProgressRing.RADIUS));
      circle.setAttribute('fill', 'none');
      circle.setAttribute('stroke', color);
      circle.setAttribute('stroke-width', width);
    }
    const circumference = 2 * Math.PI * SearchProgressRing.RADIUS;
    arc.setAttribute('stroke-dasharray', String(circumference));
    arc.setAttribute('stroke-dashoffset', String(circumference));
    arc.setAttribute('transform', 'rotate(-90 20 20)');
    arc.setAttribute('stroke-linecap', 'round');
    svg.append(track, arc);
    this.root.appendChild(svg);
    this.arc = arc;
    parent.appendChild(this.root);
  }

  /** `progress` is 0..1, or null when nothing is being searched. */
  update(progress: number | null, firstPerson: boolean): void {
    if (progress === null) {
      this.root.style.display = 'none';
      return;
    }
    this.root.style.display = 'block';
    this.root.style.top = firstPerson ? '50%' : '42%';
    this.root.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    const circumference = 2 * Math.PI * SearchProgressRing.RADIUS;
    this.arc.setAttribute('stroke-dashoffset', String(circumference * (1 - progress)));
  }

  destroy(): void {
    this.root.remove();
  }
}
