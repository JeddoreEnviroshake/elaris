import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { trackedQuestBeamTile, type TrackedQuestSpot } from '../../src/presentation/questCompass';
import { QuestBeam, QUEST_BEAM_HIDE_TILES } from '../../src/three/questBeam';

const spot = (overrides: Partial<TrackedQuestSpot> = {}): TrackedQuestSpot => ({
  questId: 'q', title: 'Quest', label: 'Here', areaX: 2, areaY: -2, tile: { x: 78, y: 72 }, ...overrides,
});

describe('tracked quest beam (quest-clarity-plan.md Phase 3)', () => {
  it('stands only on a tile in the region you are in', () => {
    expect(trackedQuestBeamTile(spot(), '2,-2')).toEqual({ x: 78, y: 72 });
    expect(trackedQuestBeamTile(spot(), '1,-2')).toBeNull();
    expect(trackedQuestBeamTile(spot({ tile: null }), '2,-2')).toBeNull();
    expect(trackedQuestBeamTile(null, '2,-2')).toBeNull();
    // Temples and dungeons are off-map instances: no beam inside them.
    expect(trackedQuestBeamTile(spot(), 'temple:earth')).toBeNull();
  });

  it('moves onto the tile centre, parks when hidden and steps aside when you arrive', () => {
    const beam = new QuestBeam();
    const far = { x: 10, z: 10 };
    beam.update({ x: 78, y: 72 }, far);
    expect(beam.shown).toBe(true);
    expect(beam.root.position.toArray()).toEqual([78.5, 0, 72.5]);

    beam.update({ x: 78, y: 72 }, { x: 78.5 + QUEST_BEAM_HIDE_TILES - 0.5, z: 72.5 });
    expect(beam.shown).toBe(false);
    expect(beam.root.position.y).toBeLessThan(-1000);

    beam.update(null, far);
    expect(beam.shown).toBe(false);
    // Parked, never `visible = false`, so the scene precompile still builds its shader.
    expect(beam.root.visible).toBe(true);
    beam.dispose();
  });

  it('is unlit, writes no depth and fades to nothing at the top', () => {
    const beam = new QuestBeam();
    const meshes = beam.root.children as THREE.Mesh[];
    expect(meshes.length).toBe(2);
    const material = meshes[0]!.material as THREE.MeshBasicMaterial;
    expect(material).toBeInstanceOf(THREE.MeshBasicMaterial);
    expect(meshes[1]!.material).toBe(material);
    expect(material.depthWrite).toBe(false);
    for (const mesh of meshes) {
      const position = mesh.geometry.getAttribute('position');
      const color = mesh.geometry.getAttribute('color');
      expect(color.itemSize).toBe(4);
      let topAlpha = 0, bottomAlpha = 0;
      for (let index = 0; index < position.count; index++) {
        if (position.getY(index) === 0) bottomAlpha = Math.max(bottomAlpha, color.getW(index));
        else if (position.getY(index) >= 15.99) topAlpha = Math.max(topAlpha, color.getW(index));
      }
      expect(bottomAlpha).toBeGreaterThan(0.2);
      expect(topAlpha).toBe(0);
    }
    beam.dispose();
  });
});
