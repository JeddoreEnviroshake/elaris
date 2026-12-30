/**
 * Markers shared between the maps.
 *
 * The death beacon appears on the respawn screen, the atlas, and the mini-map,
 * and it has to be the same shape in all three: a player glances at the small
 * map, opens the big one, and must not have to work out whether the two marks
 * mean the same thing.
 */

/** The one colour the beacon is, everywhere it is drawn. */
/**
 * A field site: a small diamond in the kind's colour, hollowed once every
 * container has been searched this refill.
 */
export function drawSiteMarker(
  ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, emptied: boolean,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - radius, y);
  ctx.closePath();
  ctx.fillStyle = emptied ? 'rgba(20,28,22,0.85)' : color;
  ctx.fill();
  ctx.strokeStyle = emptied ? color : '#141c16';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** A tracked Hollow hunt on the compass and both maps: the hostile coral. */
export const HUNT_COLOR = '#ff8a6b';

/** The tracked hunt's region or ruin: a coral ring with a dot, open in the middle so the marker under it stays readable. */
export function drawHuntMarker(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  for (const [color, width] of [['#3a1a12', 4.5], [HUNT_COLOR, 2.5]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

export const BEACON_COLOR = '#8fd9ff';
export const BEACON_GLOW = 'rgba(143, 217, 255, 0.35)';
export const PASSAGE_COLOR = '#b0eed1';

export function drawPassageMarker(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - radius, y + radius * .75);
  ctx.lineTo(x - radius, y);
  ctx.arc(x, y, radius, Math.PI, 2 * Math.PI);
  ctx.lineTo(x + radius, y + radius * .75);
  ctx.closePath();
  ctx.fillStyle = '#173039';
  ctx.fill();
  ctx.strokeStyle = PASSAGE_COLOR;
  ctx.lineWidth = Math.max(1.2, radius * .22);
  ctx.stroke();
  ctx.restore();
}

/**
 * A halo, a flame, and a stake. Deliberately unlike every other marker on the
 * map — beds, settlements, and landmarks are all warm and rounded, so the one
 * mark that is cold and vertical reads as "go here now" at a glance.
 */
export function drawBeaconMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  ctx.save();
  ctx.fillStyle = BEACON_GLOW;
  ctx.beginPath();
  ctx.arc(x, y, size * 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = BEACON_COLOR;
  ctx.lineWidth = Math.max(1.5, size / 4);
  ctx.beginPath();
  ctx.moveTo(x, y + size);
  ctx.lineTo(x, y - size);
  ctx.stroke();

  ctx.fillStyle = BEACON_COLOR;
  ctx.beginPath();
  ctx.moveTo(x, y - size * 1.4);
  ctx.lineTo(x + size * 0.7, y - size * 0.5);
  ctx.lineTo(x, y - size * 0.1);
  ctx.lineTo(x - size * 0.7, y - size * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
