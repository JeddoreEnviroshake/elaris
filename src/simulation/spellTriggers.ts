import { TILE_SIZE, WORLD_PX } from '../config/platform';
import { MAX_SPELL_MINES, type CoreModifierId, type SpellModifierId } from '../content/spellModifiers';
import { launchProjectilePacket } from './playerArrows';
import { areaSpellDamage, groundSpellPoint, launchAreaPacket, pushVisual, targetsInRadius } from './spellAreas';
import {
  CARRIED_DROPS, buildSpellPacket, castWithPacket, preparePacket, type CastResult, type PacketRepeat, type PacketSpell, type SpellPacket,
} from './spellPacket';
import { parseCombo } from '../content/masterworks';
import { castingRunes, type ActiveRune } from './runes';
import { castIntoGrimoire } from './grimoire';
import type { SpellDeferredCast, SpellFieldState, SpellMine } from './spellStatus';
import type { GameState } from './state';

/**
 * Trigger modifiers (spell-modifiers-plan.md, Phase 5): Echo, Mine and Carry.
 *
 * All three end the same way: a spell cast from a point that is not the
 * player, for no MP (a carried spell lands at Carry's share of its damage). That
 * cast runs through the ordinary launchers with the player's position briefly
 * moved to the point, so a triggered spell behaves exactly like a cast one.
 *
 * The Double Shot rune (runes-plan.md) books its second shot here too.
 *
 * Depth is bounded: a second shot never fires another, an echoed cast never echoes, a carried cast never carries
 * or echoes, and a mine's cast never lays a mine or echoes. Cluster lives in
 * spellAreas.ts (resolvePacketEnd); its bomblets carry no trigger at all.
 */

/** A carried or mined Meteor falls this fast: the trap or the carrier already telegraphed it. */
export const TRIGGERED_FALL_TICKS = 12;
/** A waiting mine shows its ring this often. */
export const MINE_PULSE_TICKS = 60;

const ECHO_DROPS: ReadonlySet<CoreModifierId> = new Set<CoreModifierId>(['echo']);
const MINE_DROPS: ReadonlySet<CoreModifierId> = new Set<CoreModifierId>(['mine', 'echo']);

function packetFor(state: GameState, spell: PacketSpell, without?: ReadonlySet<CoreModifierId>, modifiers?: readonly SpellModifierId[],
  runes?: readonly ActiveRune[]): SpellPacket {
  return preparePacket(state, buildSpellPacket(state, spell, definition => areaSpellDamage(state, definition)), without,
    { ...(modifiers ? { modifiers } : {}), ...(runes ? { runes } : {}) });
}

/** A Fireball's hit from the MP it is about to spend; null for spells with a fixed hit. */
function perManaHp(state: GameState, packet: SpellPacket): number | undefined {
  return packet.damage.kind === 'per-mana' ? Math.max(1, Math.floor(Math.max(1, state.player.mana) * packet.damage.bps / 10_000)) : undefined;
}

function field(state: GameState): SpellFieldState {
  state.spellField ??= { area: state.currentArea.key, nextId: 0, effects: [], impacts: [] };
  return state.spellField;
}

const thousandths = (aim: { x: number; y: number }) => {
  const length = Math.hypot(aim.x, aim.y) || 1;
  return { x: Math.round(aim.x / length * 1000), y: Math.round(aim.y / length * 1000) };
};

/**
 * Cast any damage spell with its modifiers: the one entry Bolt, Fireball,
 * Nova and Meteor share. Mine lays the spell instead of casting it; Echo
 * books the same cast again; Carry's spell rides the payload (spellAreas.ts).
 * `wand`: a wand's modifiers instead of the spell's own slots (wands.ts). Every cast that goes off is filed in the Grimoire.
 */
export function castPacketSpell(state: GameState, spell: PacketSpell, aim: { x: number; y: number }, pitchDegrees = 0,
  lock?: { kind: string; id: string } | null, wand?: readonly SpellModifierId[]): CastResult {
  const packet = packetFor(state, spell, undefined, wand);
  return castWithPacket(state, packet, prepared => castIntoGrimoire(state, prepared.combo, prepared.masterwork, () => {
    const hp = perManaHp(state, prepared);
    const result = prepared.mine ? layMine(state, prepared, aim, pitchDegrees, hp) : launchPacket(state, prepared, aim, pitchDegrees, lock);
    if (result.ok && prepared.echo) {
      const casts = field(state).casts ?? [];
      const direction = thousandths(aim);
      if (casts.length < 16) casts.push({ id: ++field(state).nextId, from: 'echo', spell, ...(hp !== undefined ? { hp } : {}),
        atTick: state.tick + Math.max(1, prepared.echo.delayTicks), x: Math.round(state.player.x), y: Math.round(state.player.y),
        aimX: direction.x, aimY: direction.y, pitch: Math.round(Math.max(-60, Math.min(60, pitchDegrees))), combo: prepared.combo });
      field(state).casts = casts;
    }
    if (result.ok && prepared.repeat) bookDoubleShot(state, prepared, prepared.repeat, aim, pitchDegrees, hp, lock);
    return result;
  }));
}

/** Double Shot: the same volley once more after a moment, already paid for, with the runes the slot had. */
function bookDoubleShot(state: GameState, packet: SpellPacket, repeat: PacketRepeat, aim: { x: number; y: number }, pitchDegrees: number,
  hp: number | undefined, lock?: { kind: string; id: string } | null): void {
  const spellField = field(state), casts = spellField.casts ?? [], direction = thousandths(aim);
  if (casts.length >= 16) return;
  casts.push({ id: ++spellField.nextId, from: 'double', spell: packet.spell, ...(hp !== undefined ? { hp } : {}),
    atTick: state.tick + Math.max(1, repeat.delayTicks), x: Math.round(state.player.x), y: Math.round(state.player.y),
    aimX: direction.x, aimY: direction.y, pitch: Math.round(Math.max(-60, Math.min(60, pitchDegrees))), combo: packet.combo,
    runes: castingRunes(state, packet.spell).filter(rune => rune.id !== 'double-shot'), damageBps: repeat.damageBps,
    ...(lock ? { lock: { kind: lock.kind, id: lock.id } } : {}) });
  spellField.casts = casts;
}

/** The second shot leaves from wherever the player is now, along the first one's aim. It never heals: Leech counts once a cast. */
function launchDoubleShot(state: GameState, cast: SpellDeferredCast): void {
  if (state.pendingRespawn) return;
  const packet = packetFor(state, cast.spell, MINE_DROPS, cast.combo !== undefined ? parseCombo(cast.combo)?.modifiers : undefined, cast.runes ?? []);
  launchPacket(state, { ...packet, repeat: null, spendsAllMana: false,
    ...(packet.damage.kind === 'per-mana' ? { damage: { kind: 'flat' as const, hp: cast.hp ?? perManaHp(state, packet)! } } : {}),
    damageBps: Math.max(1, Math.floor(packet.damageBps * (cast.damageBps ?? 10_000) / 10_000)),
    onHit: packet.onHit.filter(effect => effect.kind !== 'heal-caster') }, { x: cast.aimX / 1000, y: cast.aimY / 1000 }, cast.pitch, cast.lock);
}

function launchPacket(state: GameState, packet: SpellPacket, aim: { x: number; y: number }, pitchDegrees: number,
  lock?: { kind: string; id: string } | null, groundAt?: { x: number; y: number }, skip?: readonly string[]): CastResult {
  return packet.shape === 'projectile'
    ? launchProjectilePacket(state, packet, aim, pitchDegrees, lock, skip)
    : launchAreaPacket(state, packet, aim, pitchDegrees, lock, groundAt);
}

/** Mine: where a Meteor would land, else one tile ahead of the caster. A new mine replaces the oldest of MAX_SPELL_MINES. */
function layMine(state: GameState, packet: SpellPacket, aim: { x: number; y: number }, pitchDegrees: number, hp: number | undefined,
  at?: { x: number; y: number }, damageBps?: number): CastResult {
  const mine = packet.mine!;
  const length = Math.hypot(aim.x, aim.y);
  if (!at && (!Number.isFinite(length) || length === 0)) return { ok: false, message: 'Choose a direction to cast' };
  const clamp = (value: number) => Math.max(0, Math.min(WORLD_PX - 1, Math.round(value)));
  const point = at ?? (packet.shape === 'ground'
    ? groundSpellPoint(state, { rangePx: packet.rangePx }, aim, pitchDegrees)
    : { x: state.player.x + aim.x / length * TILE_SIZE, y: state.player.y + aim.y / length * TILE_SIZE });
  if (!point) return { ok: false, message: 'Choose a direction to cast' };
  const spellField = field(state);
  const mines = spellField.mines ?? [];
  while (mines.length >= MAX_SPELL_MINES) mines.shift();
  mines.push({ id: ++spellField.nextId, spell: packet.spell, ...(hp !== undefined ? { hp } : {}), x: clamp(point.x), y: clamp(point.y),
    radiusPx: mine.triggerPx, armTick: state.tick + mine.armTicks, untilTick: state.tick + mine.lifeTicks, combo: packet.combo,
    ...(damageBps !== undefined ? { damageBps } : {}) });
  spellField.mines = mines;
  pushVisual(state, { spell: packet.spell, kind: 'zone', points: [{ x: clamp(point.x), y: clamp(point.y) }], radiusPx: mine.triggerPx, element: packet.element,
    ...(packet.masterwork ? { masterwork: packet.masterwork } : {}) });
  return { ok: true, message: 'Mine laid' };
}

/** Run `launch` as if the caster stood at (x, y) on the ground; the caster is put back however it goes. */
function castFrom<T>(state: GameState, x: number, y: number, keepElevation: boolean, launch: () => T): T {
  const { x: px, y: py } = state.player;
  const elevation = state.player.elevation;
  state.player.x = x; state.player.y = y;
  if (!keepElevation) delete state.player.elevation;
  try {
    return launch();
  } finally {
    state.player.x = px; state.player.y = py;
    if (elevation === undefined) delete state.player.elevation; else state.player.elevation = elevation;
  }
}

/** A booked Echo or Carry, or a tripped mine, going off. Free: it was paid for. */
function launchDeferred(state: GameState, cast: Pick<SpellDeferredCast, 'from' | 'spell' | 'hp' | 'x' | 'y' | 'aimX' | 'aimY' | 'pitch' | 'skip' | 'combo'>
  | (Omit<SpellDeferredCast, 'from' | 'id' | 'atTick'> & { from: 'mine'; damageBps?: number })): void {
  if (cast.from === 'echo' && state.pendingRespawn) return;
  let packet = packetFor(state, cast.spell, cast.from === 'echo' ? ECHO_DROPS : cast.from === 'carry' ? CARRIED_DROPS : MINE_DROPS,
    cast.combo !== undefined ? parseCombo(cast.combo)?.modifiers : undefined);
  if (packet.damage.kind === 'per-mana') {
    packet = { ...packet, spendsAllMana: false, damage: { kind: 'flat', hp: cast.hp ?? perManaHp(state, packet)! } };
  }
  if (cast.from !== 'echo') packet = { ...packet, delayTicks: Math.min(packet.delayTicks, TRIGGERED_FALL_TICKS) };
  // Carry's price: the carried spell lands at a share of its damage, and keeps that share if it lays a trap.
  const share = cast.from === 'carry' ? state.gameBalance.modifiers.carry.damageBps : 'damageBps' in cast ? cast.damageBps : undefined;
  if (share !== undefined) packet = { ...packet, damageBps: Math.max(1, Math.floor(packet.damageBps * share / 10_000)) };
  // A carried spell that still carries a trap is laid where it was carried to.
  if (packet.mine) { layMine(state, packet, { x: cast.aimX, y: cast.aimY }, 0, cast.hp, { x: cast.x, y: cast.y }, share); return; }
  const aim = { x: cast.aimX / 1000, y: cast.aimY / 1000 };
  castFrom(state, cast.x, cast.y, cast.from === 'echo', () =>
    launchPacket(state, packet, aim, cast.pitch, null, cast.from === 'echo' ? undefined : { x: cast.x, y: cast.y }, cast.skip));
}

/**
 * One tick of triggers, after advanceSpellField: booked casts that are due go
 * off, and armed mines go off under the first enemy (or practice dummy) inside.
 */
export function advanceSpellTriggers(state: GameState): boolean {
  const saved = state.spellField;
  if (!saved || (!saved.casts?.length && !saved.mines?.length)) return false;
  let changed = false;
  const due = (saved.casts ?? []).filter(cast => cast.atTick <= state.tick);
  if (due.length) {
    const waiting = (saved.casts ?? []).filter(cast => cast.atTick > state.tick);
    if (waiting.length) saved.casts = waiting; else delete saved.casts;
    for (const cast of due) if (cast.from === 'double') launchDoubleShot(state, cast); else launchDeferred(state, cast);
    changed = true;
  }
  const spellField = state.spellField;
  const mines = spellField?.mines;
  if (spellField && mines?.length) {
    const kept: SpellMine[] = [];
    const tripped: Array<{ mine: SpellMine; toward: { x: number; y: number } }> = [];
    for (const mine of mines) {
      if (mine.untilTick <= state.tick) { changed = true; continue; }
      const enemy = mine.armTick <= state.tick ? targetsInRadius(state, mine.x, mine.y, mine.radiusPx, 1)[0] : undefined;
      if (enemy) { tripped.push({ mine, toward: enemy }); changed = true; continue; }
      if ((state.tick - mine.armTick) % MINE_PULSE_TICKS === 0 && state.tick >= mine.armTick) {
        pushVisual(state, { spell: mine.spell, kind: 'zone', points: [{ x: mine.x, y: mine.y }], radiusPx: mine.radiusPx });
      }
      kept.push(mine);
    }
    if (kept.length) spellField.mines = kept; else delete spellField.mines;
    for (const { mine, toward } of tripped) {
      const dx = toward.x - mine.x, dy = toward.y - mine.y, length = Math.hypot(dx, dy);
      const aim = length > 0 ? { x: Math.round(dx / length * 1000), y: Math.round(dy / length * 1000) } : { x: 0, y: 1000 };
      launchDeferred(state, { from: 'mine', spell: mine.spell, ...(mine.hp !== undefined ? { hp: mine.hp } : {}),
        x: mine.x, y: mine.y, aimX: aim.x, aimY: aim.y, pitch: 0, ...(mine.combo !== undefined ? { combo: mine.combo } : {}),
        ...(mine.damageBps !== undefined ? { damageBps: mine.damageBps } : {}) });
    }
  }
  return changed;
}
