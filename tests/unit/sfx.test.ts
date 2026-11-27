import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allSfxFiles, SFX_CATALOG, type SfxCue } from '../../src/audio/sfxCatalog';
import { SfxPlayer, type SfxBackend } from '../../src/audio/sfxPlayer';
import { FOOTSTEP_STRIDE_PX, StateSoundWatcher, type SoundFrame } from '../../src/audio/stateSounds';

const BASE: SoundFrame = {
  x: 100, y: 100, offFoot: false, surface: 'grass', hp: 100, maxHp: 100, coins: 10, level: 1,
  claimedQuests: 0, knownBlueprints: 3, carriedBlueprints: 0, ownedCreatures: 0,
  gatheredWood: 0, gatheredStone: 0, gatheredFiber: 0, defeated: false,
  latestWindupTick: 0, latestOpenTick: 0, latestStaggerTick: 0, mana: 20, spell: 'lightning', strikeId: null, strikeKind: null,
};

function watch(...frames: Array<Partial<SoundFrame>>): SfxCue[][] {
  const watcher = new StateSoundWatcher();
  return frames.map((frame) => watcher.observe({ ...BASE, ...frame }));
}

class FakeBackend implements SfxBackend {
  readonly supported = true;
  readonly played: string[] = [];
  unlocked = 0;
  unlock(): void { this.unlocked += 1; }
  play(url: string): void { this.played.push(url); }
  dispose(): void {}
}

describe('sfx catalog', () => {
  it('points every cue at a file that ships in public/', () => {
    for (const file of allSfxFiles()) expect(existsSync(join('public', file)), file).toBe(true);
  });

  it('keeps volumes in range', () => {
    for (const definition of Object.values(SFX_CATALOG)) {
      expect(definition.volume).toBeGreaterThan(0);
      expect(definition.volume).toBeLessThanOrEqual(1);
    }
  });
});

describe('state sound watcher', () => {
  it('stays silent on the first frame', () => {
    expect(watch({ coins: 999, level: 9 })).toEqual([[]]);
  });

  it('steps once per stride on the current surface', () => {
    const half = FOOTSTEP_STRIDE_PX / 2;
    const cues = watch({}, { x: 100 + half }, { x: 100 + half * 2, surface: 'wood' }, { x: 100 + half * 3 });
    expect(cues).toEqual([[], [], ['footstep-wood'], []]);
  });

  it('treats a long jump as a teleport and boats as off foot', () => {
    expect(watch({}, { x: 400 })[1]).toEqual([]);
    expect(watch({ offFoot: true }, { x: 130, offFoot: true })[1]).toEqual([]);
  });

  it('maps gathering, strikes and hits', () => {
    const [, cues] = watch({}, { gatheredWood: 2, gatheredStone: 1, strikeId: 5, strikeKind: 'magic', hp: 90 });
    expect(cues).toEqual(['strike-magic', 'gather-wood', 'stone-break', 'player-hurt']);
  });

  it('cues a raider wind-up, a dodged swing and a counter once each', () => {
    const [, windup, held, dodged, countered, removed] = watch(
      {},
      { latestWindupTick: 30 },
      { latestWindupTick: 30 },
      { latestWindupTick: 30, latestOpenTick: 105 },
      { latestWindupTick: 30, latestOpenTick: 105, latestStaggerTick: 120 },
      // The raider dies: the maxima fall, which is not an event.
      {},
    );
    expect(windup).toEqual(['enemy-windup']);
    expect(held).toEqual([]);
    expect(dodged).toEqual(['dodge']);
    expect(countered).toEqual(['counter']);
    expect(removed).toEqual([]);
  });

  it('plays the cast spell, but a free magic swing stays a staff hit', () => {
    expect(watch({}, { strikeId: 1, strikeKind: 'magic', spell: 'meteor', mana: 5 })[1]).toEqual(['spell-meteor']);
    expect(watch({}, { strikeId: 1, strikeKind: 'magic', spell: 'levitation' })[1]).toEqual(['spell-levitation']);
    expect(watch({}, { strikeId: 1, strikeKind: 'magic', spell: 'fireball' })[1]).toEqual(['strike-magic']);
  });

  it('ignores small drains and repeats of the same strike', () => {
    expect(watch({ strikeId: 5, strikeKind: 'melee' }, { strikeId: 5, strikeKind: 'melee', hp: 99 })[1]).toEqual([]);
  });

  it('lets a jingle cover the coins it pays out', () => {
    expect(watch({}, { claimedQuests: 1, coins: 50 })[1]).toEqual(['quest-claim']);
    expect(watch({}, { coins: 4 })[1]).toEqual(['coins']);
    expect(watch({}, { level: 2, claimedQuests: 1 })[1]).toEqual(['level-up']);
  });

  it('whooshes once on respawn', () => {
    expect(watch({ defeated: true }, { x: 900 })[1]).toEqual(['respawn']);
  });

  it('plays only the defeat sting when the player falls', () => {
    expect(watch({}, { defeated: true, hp: 0, x: 130 })[1]).toEqual(['defeat']);
  });
});

describe('sfx player', () => {
  it('waits for a gesture, then honours cooldowns and avoids repeats', () => {
    let now = 0;
    const backend = new FakeBackend();
    const player = new SfxPlayer(backend, () => now, () => 0);
    expect(player.play('ui-click')).toBe(false);
    player.unlock();
    player.unlock();
    expect(backend.unlocked).toBe(1);
    expect(player.play('ui-click')).toBe(true);
    expect(player.play('ui-click')).toBe(false);
    now += SFX_CATALOG['ui-click'].cooldownMs;
    expect(player.play('ui-click')).toBe(true);
    expect(backend.played[0]).not.toBe(backend.played[1]);
  });
});
