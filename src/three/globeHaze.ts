import * as THREE from 'three';
import type { DangerThreat } from '../simulation/survivalCycle';

/**
 * The haze colour for the snow globe (`?globe=1`): what the distance fog and
 * the sky's horizon fade into. Inside the glass the horizon is the Far Room,
 * not open sky, so the old blue horizon would show as a band under the room.
 * The colours are ChatGPT's, picked to match the Far Room paintings
 * (`src/three/GLOBE-ART-HANDOFF.md`, "Phase 1 glass sky art"). Only the fog
 * and the horizon use it: the world's lighting keeps its own colours.
 */
const DAY = new THREE.Color(0xc7c2b9);
const DUSK = new THREE.Color(0xc99986);
const NIGHT = new THREE.Color(0x50434b);
const WHITEOUT = new THREE.Color(0xd3e1ea);
const THREAT: Record<DangerThreat, THREE.Color> = {
  fog: new THREE.Color(0x64795c),
  raid: new THREE.Color(0x334b68),
  storm: new THREE.Color(0x61547e),
};

/**
 * Writes the globe haze into `target` and returns it. Day fades to dusk with
 * twilight and to night with night; a danger phase then takes over by its
 * strength. The renderer selects the snow palette for globe fog.
 */
export function globeHazeColor(
  target: THREE.Color,
  night: number,
  twilight: number,
  threat: DangerThreat | null,
  strength: number,
  whiteout = false,
): THREE.Color {
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  target.copy(DAY).lerp(DUSK, clamp(twilight)).lerp(NIGHT, clamp(night));
  if (threat) target.lerp(whiteout && threat === 'fog' ? WHITEOUT : THREAT[threat], clamp(strength));
  return target;
}
