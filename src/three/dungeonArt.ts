import { dressDepths, flagstone, hollowSite } from './hollowDepths';
import { weather } from './gateSurfaces';
import { DUNGEONS } from '../content/dungeons';
import * as THREE from 'three';
import { dressClockwork } from './globeClockworkPlacement';
import { globeModeWanted } from '../presentation/globeMode';
import { BOSS_CROSS_HALF_WIDTH_PX, BOSS_CROSS_REACH_PX, BOSS_FROST_INNER_PX, BOSS_FROST_OUTER_PX, BOSS_SLAM_RADIUS_PX, SOUTHWATCH_VAULT, dungeonFloorAt, type DungeonBoss, type DungeonDefinition } from '../content/dungeons';
import { undergroundVault } from './undergroundVault';
import { CraftGeometry } from './craftGeometry';
import { TILE_SIZE } from '../config/platform';
import { BREAKER_CHARGE_HALF_WIDTH_PX } from '../simulation/enemyWindup';

export function dungeonMouth(x: number, y: number, style: DungeonDefinition['style'], inside = false): THREE.Group {
  const root = new THREE.Group();
  root.name = inside ? 'dungeon.exit' : 'dungeon.entrance';
  root.position.set(x + .5, 0, y + .5);
  if (inside) root.rotation.y = Math.PI;

  const stones = new CraftGeometry();
  const crypt = style === 'crypt';
  const bastion = style === 'bastion';
  const piers = bastion ? [0x425a66, 0x7893a0] : crypt ? [0x514864, 0x746787] : [0x635f58, 0x7e7971];
  if (style !== 'cave') {
    for (const side of [-1, 1]) {
      for (let row = 0; row < 5; row++) {
        stones.box([side * 1.48, .26 + row * .49, -.18], [.68, .47, .85], piers[row % 2]);
      }
      stones.box([side * 1.48, .13, -.15], [.96, .26, 1.06], 0x8b8172);
      stones.box([side * 1.48, 1.54, .27], [.22, .33, .16], 0x9e662c);
    }
    stones.box([0, 2.47, -.18], [3.65, .42, .92], 0x787064);
    stones.box([0, 2.76, -.18], [2.72, .21, 1.04], 0x95897a);
    stones.add(new THREE.OctahedronGeometry(1, 0), bastion ? 0xb4f2ff : crypt ? 0xb9a5f0 : 0xb98b48, [0, 2.52, .31], [.25, .35, .1]);
    if (crypt || bastion) for (const side of [-1, 1]) {
      stones.add(new THREE.OctahedronGeometry(1, 0), bastion ? 0x9ddcf7 : 0xaa94d8, [side * 1.58, .64, .55], [.28, .72, .23]);
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const angle = Math.PI * i / 8;
      stones.add(new THREE.IcosahedronGeometry(1, 0), i % 2 ? 0x6b7774 : 0x4b5657,
        [Math.cos(angle) * 1.34, 1.02 + Math.sin(angle) * 1.31, -.22],
        [.78, .97, .77], [.15 * i, .5 * i, angle]);
    }
    for (const side of [-1, 1]) {
      stones.add(new THREE.DodecahedronGeometry(1, 0), 0x51605b, [side * 1.47, .42, .05], [.91, .64, .83]);
      stones.add(new THREE.OctahedronGeometry(1, 0), 0x7ab5ae, [side * 1.7, .39, .58], [.2, .52, .19], [0, .4, side * -.4]);
    }
  }
  for (const mesh of stones.finish(root, root.name)) {
    if (DUNGEONS.some(d=>hollowSite(d) && (inside?d.exit:d.entrance).x===x && (inside?d.exit:d.entrance).y===y))
      weather(mesh,'granite');
  }
  const opening = new THREE.Shape();
  opening.moveTo(-1.12, 0);
  opening.lineTo(-1.12, 1.04);
  if (style !== 'cave') {
    opening.lineTo(-1.12, 2.3);
    opening.lineTo(1.12, 2.3);
  } else {
    opening.quadraticCurveTo(-.91, 2.08, 0, 2.18);
    opening.quadraticCurveTo(.91, 2.08, 1.12, 1.04);
  }
  opening.lineTo(1.12, 0);
  const aperture = new THREE.Mesh(new THREE.ShapeGeometry(opening),
    new THREE.MeshBasicMaterial({ color: inside ? 0xabc5a3 : 0x101b21, side: THREE.DoubleSide }));
  aperture.position.z = -.42;
  root.add(aperture);
  return root;
}

export function buildDungeonInterior(dungeon: DungeonDefinition): THREE.Group {
  const root = new THREE.Group();
  root.name = 'dungeon.interior';
  const floor = new CraftGeometry();
  const walls = new CraftGeometry();
  const lights = new CraftGeometry();
  const perimeter: { x: number; z: number }[] = [];
  const masonry = dungeon.style !== 'cave';
  const crypt = dungeon.style === 'crypt';
  const bastion = dungeon.style === 'bastion';
  const stones = bastion ? [0x466473, 0x5c7885] : crypt ? [0x635a77, 0x786b89] : [0x655a52, 0x776b5e];
  const path = bastion ? 0x83a3af : crypt ? 0x9887ae : 0x8d7060;
  const trim = bastion ? 0x97b0b8 : crypt ? 0x9a8ba7 : 0x8b7a69;
  const { x, y, rows } = dungeon.map;
  const width = Math.max(...rows.map(row => row.length));
  for (let tileY = y - 1; tileY <= y + rows.length; tileY++) {
    for (let tileX = x - 1; tileX <= x + width; tileX++) {
      const position = [tileX + .5, tileY + .5] as const;
      const variant = (tileX * 31 + tileY * 17) % 13;
      if (dungeonFloorAt(dungeon, tileX, tileY)) {
        if (hollowSite(dungeon) && masonry) {
          floor.add(flagstone(.994),tileX===dungeon.spawn.x?path:stones[variant<6?0:1]!,[position[0],-.06,position[1]]);
        } else if (masonry) {
          const center = tileX === dungeon.spawn.x;
          floor.box([position[0], -.06, position[1]], [.98, .12, .98], center ? path : stones[variant < 6 ? 0 : 1]);
        } else {
          floor.box([position[0], -.06, position[1]], [1, .12, 1], variant < 6 ? 0x535b5d : 0x4a5357);
        }
      } else if (dungeonFloorAt(dungeon, tileX - 1, tileY) || dungeonFloorAt(dungeon, tileX + 1, tileY)
        || dungeonFloorAt(dungeon, tileX, tileY - 1) || dungeonFloorAt(dungeon, tileX, tileY + 1)) {
        perimeter.push({ x: position[0], z: position[1] });
        if (masonry) {
          walls.box([position[0], 1.13, position[1]], [.95, 2.26, .95], crypt || bastion ? stones[variant < 6 ? 0 : 1] : (variant < 6 ? 0x5d544e : 0x6f6358));
          for (const band of [.28, 1.08, 1.93, 2.22]) {
            walls.box([position[0], band, position[1]], [1, .075, 1], trim);
          }
          if (variant === 0) {
            walls.box([position[0], 2.29, position[1]], [.55, .17, .55], 0x46332b);
            lights.add(new THREE.OctahedronGeometry(1, 0), bastion ? 0xc2f3ff : crypt ? 0xd0b5ff : 0xffc47d,
              [position[0], 2.57, position[1]], crypt || bastion ? [.25, .53, .25] : [.17, .29, .17]);
          }
          continue;
        }
        const height = 1.7 + variant * .065;
        walls.box([position[0], height / 2, position[1]], [1, height, 1], 0x3b484d);
        walls.add(new THREE.DodecahedronGeometry(1, 0), variant < 6 ? 0x556266 : 0x48585d,
          [position[0], height, position[1]], [.58, .57, .59], [0, variant, .12]);
        if (variant < 4) {
          for (let i = -1; i <= 1; i++) {
            lights.add(new THREE.OctahedronGeometry(1, 0), i ? 0x70b9ad : 0xa3efcf,
              [position[0] + i * .21, height + .43, position[1]], [.18, i ? .45 : .7, .18], [0, .3, -.32 * i]);
          }
        }
      }
    }
  }
  root.add(undergroundVault(dungeon.style, perimeter));
  for (const mesh of floor.finish(root, 'dungeon.floor')) mesh.receiveShadow = true;
  walls.finish(root, 'dungeon.walls');
  for (const mesh of lights.finish(root, 'dungeon.lights')) {
    const material = mesh.material as THREE.MeshStandardMaterial;
    material.emissive.setHex(bastion ? 0x5ccde8 : crypt ? 0x9e62ff : masonry ? 0xff8b3b : 0x49b998);
    material.emissiveIntensity = .48;
  }
  const exit = dungeonMouth(dungeon.exit.x, dungeon.exit.y, dungeon.style, true);
  exit.position.z += .38;
  root.add(exit);
  if (dungeon.evidence) {
    const { x, y } = dungeon.evidence;
    const detail = new CraftGeometry();
    if (dungeon.style === 'cave') {
      for (const offset of [-.32, 0, .32]) {
        detail.ring([x + .5 + offset, .08, y + .5], .13, .04, 0x797872);
        detail.add(new THREE.OctahedronGeometry(.09), 0x84afa3, [x + .5 + offset, .09, y + .5]);
      }
    } else if (dungeon.boss) {
      detail.ring([x + .5, .08, y + .5], .45, .035, 0xbea169);
      detail.box([x + .5, .10, y + .5], [.4, .20, .40], 0x4a595a);
      detail.add(new THREE.OctahedronGeometry(1, 0), 0x9bddc9, [x + .5, .43, y + .5], [.19, .33, .19]);
    } else {
      detail.box([x + .5, .27, y + .5], [.44, .54, .40], 0x716455);
      detail.book([x + .5, .56, y + .5], 0x547a71, .34, .25);
    }
    detail.finish(root, 'dungeon.evidence');
  }
  if(hollowSite(dungeon))dressDepths(root,dungeon,perimeter);
  // The hollow base of the snow globe: gears in the walls and a music box (snow-globe-plan.md Phase 5).
  if (globeModeWanted()) dressClockwork(root, dungeon, perimeter);
  if (dungeon === SOUTHWATCH_VAULT) {
    const warning = new THREE.Group();
    warning.name = 'dungeon.breaker-warning';
    warning.visible = false;
    const halfWidth = BREAKER_CHARGE_HALF_WIDTH_PX / TILE_SIZE;
    const marks = [
      { x: 0, width: 2 * halfWidth, opacity: .34, color: 0xf7752f },
      { x: -halfWidth, width: .075, opacity: .94, color: 0xffbe70 },
      { x: halfWidth, width: .075, opacity: .94, color: 0xffbe70 },
    ];
    for (const { x, width, opacity, color } of marks) {
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(width, 1),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      mark.rotation.x = -Math.PI / 2;
      mark.position.x = x;
      warning.add(mark);
    }
    root.add(warning);
  }
  if (dungeon.boss) {
    const radius = BOSS_SLAM_RADIUS_PX / TILE_SIZE;
    const warning = new THREE.Group();
    warning.name = 'dungeon.boss-warning';
    warning.visible = false;
    const frostInner = BOSS_FROST_INNER_PX / TILE_SIZE;
    const frostOuter = BOSS_FROST_OUTER_PX / TILE_SIZE;
    const marks: ReadonlyArray<readonly [THREE.BufferGeometry, number, number?, boolean?]> = dungeon.boss.attack === 'frost' ? [
      [new THREE.RingGeometry(frostInner, frostOuter, 72), .52, 0x8debff, false],
      [new THREE.RingGeometry(frostInner, frostInner + .09, 72), .95, 0xc6f9ff, false],
      [new THREE.CircleGeometry(frostInner, 64), .65, 0xff875b, true],
    ] : dungeon.boss.attack === 'cross' ? [[crossWarningGeometry(), .61]] : [
      [new THREE.CircleGeometry(radius, 48), .28],
      [new THREE.RingGeometry(radius - .08, radius, 48), .95],
    ];
    for (const [geometry, opacity, color = 0xff6a37, core] of marks) {
      const mark = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      mark.rotation.x = -Math.PI / 2;
      if (core !== undefined) mark.userData.coreWarning = core;
      warning.add(mark);
    }
    root.add(warning);
  }
  return root;
}

function crossWarningGeometry(): THREE.ShapeGeometry {
  const reach = BOSS_CROSS_REACH_PX / TILE_SIZE;
  const half = BOSS_CROSS_HALF_WIDTH_PX / TILE_SIZE;
  const shape = new THREE.Shape([
    [-half, reach], [half, reach], [half, half], [reach, half], [reach, -half], [half, -half],
    [half, -reach], [-half, -reach], [-half, -half], [-reach, -half], [-reach, half], [-half, half],
  ].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ShapeGeometry(shape);
}

export function dressDungeonBoss(root: THREE.Group, boss: DungeonBoss): void {
  root.scale.setScalar(1.45);
  const armour = new CraftGeometry();
  if (boss.attack === 'frost') {
    armour.box([0, 1.06, .17], [.58, .13, .71], 0x668a9a);
    for (const side of [-1, 1]) {
      armour.box([side * .28, .91, .16], [.16, .29, .66], 0x5c7685, [0, 0, side * .34]);
      armour.add(new THREE.OctahedronGeometry(1, 0), 0xa4e7ff, [side * .24, 1.23, .16], [.15, .38, .14]);
    }
    armour.finish(root, 'dungeon.boss-armour');
    return;
  }
  if (boss.attack === 'cross') {
    armour.box([0, .86, .04], [.72, .13, .68], 0x584869);
    for (const [x, y, z, size] of [[0, 1.25, .10, .44], [-.26, 1.04, -.14, .28], [.26, 1.04, -.14, .28]] as const) {
      armour.add(new THREE.OctahedronGeometry(1, 0), 0xc6a5fa, [x, y, z], [.19, size, .16]);
    }
    armour.finish(root, 'dungeon.boss-armour');
    return;
  }
  armour.box([0, 1.11, .13], [.58, .12, .68], 0x4d555a);
  for (const side of [-1, 1]) {
    armour.box([side * .28, 1.02, .13], [.16, .22, .7], 0x927145, [0, 0, side * .43]);
    armour.add(new THREE.ConeGeometry(.092, .24, 5), 0xd3b079, [side * .22, 1.24, .08]);
  }
  armour.finish(root, 'dungeon.boss-armour');
}

export function buildTreasureChest(id: string, x: number, y: number, opened: boolean): THREE.Group {
  const root = new THREE.Group();
  root.name = id;
  root.position.set(x / TILE_SIZE, 0, y / TILE_SIZE);
  const chest = new CraftGeometry();
  const bronze = 0xc69548;
  chest.box([0, .23, 0], [1.02, .44, .7], 0x66412c);
  chest.box([0, .14, 0], [1.07, .11, .75], bronze);
  for (const side of [-1, 1]) chest.box([side * .36, .3, .354], [.095, .35, .026], bronze);
  chest.box([0, .38, .374], [.21, .2, .06], bronze);
  chest.box([0, .39, .41], [.042, .07, .013], 0x30211a);
  if (opened) {
    chest.box([0, .47, 0], [.91, .022, .59], 0x26201a);
    chest.box([0, .75, -.28], [1.02, .13, .67], 0x805030, [-1.26, 0, 0]);
  } else {
    chest.box([0, .53, 0], [1.07, .17, .75], 0x805030);
    for (const side of [-1, 1]) chest.box([side * .36, .55, 0], [.095, .18, .77], bronze);
  }
  chest.finish(root, 'dungeon.treasure');
  return root;
}
