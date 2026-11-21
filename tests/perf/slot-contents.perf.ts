import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Open-world Phase 2 step 3 groundwork: what one area's world slot holds,
 * by top-level piece (objects, meshes, triangles, geometry bytes, distinct
 * materials), and how much of it lies far from the player. Chunk streaming
 * only pays off for the pieces that are large and mostly out of view.
 */
test('world slot contents', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  const out: string[] = [];
  for (const [x, y] of [[0, 0], [1, 0], [2, 0]] as const) {
    const result = await page.evaluate(async ({ x, y }) => {
      const g = globalThis as any;
      const scene = g.__game.scene.getScene('world');
      const areas = await import('/src/simulation/areas.ts' as string);
      areas.enterWorldArea(scene.state, x, y);
      scene.state.player.x = 80 * 16; scene.state.player.y = 80 * 16;
      scene.snapRenderPoseToState();
      scene.beginAreaTransition();
      await new Promise<void>((resolve) => { const poll = () => scene.transitioningArea ? setTimeout(poll, 50) : resolve(); poll(); });
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const slot = g.__renderer3d.world;
      const rows = new Map<string, { objects: number; meshes: number; triangles: number; bytes: number; far: number; materials: Set<unknown> }>();
      const geometries = new Set<unknown>();
      const visit = (label: string, root: any): void => {
        const row = rows.get(label) ?? { objects: 0, meshes: 0, triangles: 0, bytes: 0, far: 0, materials: new Set() };
        rows.set(label, row);
        root.traverse((child: any) => {
          row.objects++;
          if (!child.isMesh) return;
          row.meshes++;
          const geometry = child.geometry;
          const index = geometry.index;
          const count = (index ? index.count : geometry.attributes.position?.count ?? 0) / 3;
          const instances = child.isInstancedMesh ? child.count : 1;
          row.triangles += count * instances;
          for (const m of Array.isArray(child.material) ? child.material : [child.material]) row.materials.add(m);
          if (!geometries.has(geometry)) {
            geometries.add(geometry);
            for (const attribute of Object.values(geometry.attributes) as any[]) row.bytes += attribute.array.byteLength;
            if (index) row.bytes += index.array.byteLength;
          }
          if (child.isInstancedMesh) row.bytes += child.instanceMatrix.array.byteLength;
        });
      };
      const farFrom = (root: any) => {
        let far = 0, total = 0;
        for (const child of root.children) {
          total++;
          const dx = child.position.x - 80, dz = child.position.z - 80;
          if (Math.hypot(dx, dz) > 48) far++;
        }
        return `${far}/${total}`;
      };
      for (const child of slot.root.children) {
        const name = (child.name || child.type).replace(/[:.].*$/, '').replace(/\d+/g, '#');
        visit(`world/${name}`, child);
      }
      const kinds = new Map<string, any[]>();
      for (const child of slot.entityRoot.children) {
        const key = (child.name || 'unnamed').replace(/[-:].*$/, '');
        kinds.set(key, [...(kinds.get(key) ?? []), child]);
      }
      for (const [kind, list] of kinds) for (const child of list) visit(`entity/${kind}`, child);
      visit('construction', slot.constructionArt.root);
      return {
        name: scene.state.currentArea.name,
        farEntities: farFrom(slot.entityRoot),
        rows: [...rows].map(([label, r]) => [label, r.objects, r.meshes, Math.round(r.triangles), Math.round(r.bytes / 1024), r.materials.size] as const)
          .sort((a, b) => b[4] - a[4]),
        heap: (performance as any).memory?.usedJSHeapSize ? Math.round((performance as any).memory.usedJSHeapSize / 1048576) : null,
      };
    }, { x, y });
    out.push(`\n${result.name} — entities more than 48 tiles from centre: ${result.farEntities}; JS heap ${result.heap} MB`);
    out.push('| piece | objects | meshes | triangles | geometry KB | materials |');
    for (const row of result.rows.slice(0, 18)) out.push(`| ${row.join(' | ')} |`);
  }
  console.log(out.join('\n'));
});
