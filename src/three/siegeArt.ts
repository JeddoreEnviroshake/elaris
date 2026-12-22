import * as THREE from 'three';
import { displayPreview, supplyInRange } from '../simulation/defenseLegacy';
import { honorModel, towerCrown } from './defenseHonors';
import { TILE_SIZE } from '../config/platform';
import { buildableById } from '../content/buildingParts';
import { RAIDER_BODY } from '../content/raiders';
import { boundarySpan, buildingCenterPx } from '../simulation/buildingGeometry';
import { defenseTurretStats } from '../simulation/homesteadDefense';
import type { GameState } from '../simulation/state';

function bar(group: THREE.Group, color: number, x:number,y:number,z:number,w:number,h:number,d:number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshStandardMaterial({color}));
  mesh.position.set(x,y,z);
  group.add(mesh);
  return mesh;
}
function circle(group: THREE.Group, radius:number,color:number,height = 0.08) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius-.075,radius,64),
    new THREE.MeshBasicMaterial({color, transparent:true, opacity:.75, side:THREE.DoubleSide, depthWrite:false}));
  ring.rotation.x = -Math.PI/2;
  ring.position.y = height;
  group.add(ring);
}

export class SiegeArt {
  private readonly parts = new Map<string, THREE.Group>();
  private sampled = -1;
  constructor(private root: THREE.Group) {}

  private remove(id: string, part: THREE.Group) {
    this.root.remove(part);
    part.traverse(obj => {
      if (obj instanceof THREE.Mesh) { obj.geometry.dispose(); obj.material.dispose(); }
    });
    this.parts.delete(id);
  }
  clear() {
    for (const [id,part] of this.parts) this.remove(id,part);
    this.sampled = -1;
  }

  sync(s: GameState) {
    const sample = Math.floor(s.tick/6);
    if (sample === this.sampled) return;
    this.sampled = sample;
    const keep = new Set<string>();
    const draw = (key:string, pos:{x:number;y:number}, paint:(g:THREE.Group)=>void) => {
      keep.add(key);
      let g = this.parts.get(key);
      if (!g) {
        g = new THREE.Group();
        g.name = key;
        paint(g);
        this.root.add(g);
        this.parts.set(key,g);
      }
      g.position.set(pos.x/TILE_SIZE,0,pos.y/TILE_SIZE);
    };
    const preview = displayPreview.get(s);
    const pieces = s.homesteadDefense?.displays ?? [];
    for (const piece of preview ? [...pieces,preview] : pieces) {
      if (piece.area !== s.currentArea.key) continue;
      const ghost = piece === preview;
      if (!ghost && preview?.area === piece.area && (preview.post === piece.post || preview.honor === piece.honor)) continue;
      const host = s.buildings.find(b => b.id === piece.post);
      if (!host) continue;
      const p = buildingCenterPx(host);
      if (Math.hypot(p.x-s.player.x,p.y-s.player.y) > 48*TILE_SIZE) continue;
      const def = buildableById(host.definitionId);
      const lift = def.surfaceKind ? .1 : def.boundaryClass ? 1.1*(1+(host.wallLevel ?? 0)) : 2.35;
      draw((ghost ? 'preview-' : 'display-') + piece.honor + '-' + piece.post,p,g => {
        if (host.boundaryEdge === 'east' || host.boundaryEdge === 'west') g.rotation.y = Math.PI/2;
        honorModel(g,piece.honor,ghost,lift);
      });
    }
    const coverage = s.homesteadDefense?.coverage;
    const boxes = coverage ? s.buildings.filter(b => b.defenseSupply && b.storage?.arrow) : [];
    const loadedGun = (b: GameState['buildings'][number]) => b.definitionId === 'turret'
      && (!!b.turret?.ammo || boxes.some(box => supplyInRange(s,box,b)));
    const guns = coverage ? s.buildings.filter(loadedGun).map(b => ({
      ...buildingCenterPx(b), radius:defenseTurretStats(s,b).rangeTiles,
    })) : [];
    for (const b of s.buildings) {
      if (!b.fitting && !coverage) continue;
      const p = buildingCenterPx(b);
      const def = buildableById(b.definitionId);
      if (coverage && b.definitionId === 'turret') {
        const range = defenseTurretStats(s,b).rangeTiles;
        const loaded = loadedGun(b);
        draw('range-'+b.id+':'+range+loaded,p,g => circle(g,range,loaded ? 0x6bf7af : 0xffb547));
      }
      if (coverage && def.layer === 'boundary' && !b.wallLevel
        && !guns.some(g => Math.hypot(g.x-p.x,g.y-p.y) <= g.radius*TILE_SIZE)) {
        draw('gap-'+b.id,p,g => bar(g,0xff493a,0,1.44,0,.24,.25,.24));
      }
      if (!b.fitting) continue;
      draw(b.fitting+'-'+b.id,p,g => {
        if (b.boundaryEdge === 'east' || b.boundaryEdge === 'west') g.rotation.y = Math.PI/2;
        const w = boundarySpan(def);
        if (b.fitting === 'tower') towerCrown(g);
        else if (b.fitting === 'gate') {
          for (const h of [.28,.68]) bar(g,0xc3964c,0,h,0,w,.115,.26);
          bar(g,0x404859,0,.5,0,.26,.64,.31);
        } else if (b.fitting === 'spikes') {
          bar(g,0x704126,0,1.06,0,w,.18,.32);
          for(let i=0;i<w*3;i++) {
            const point = new THREE.Mesh(new THREE.ConeGeometry(.135,.64,5),new THREE.MeshStandardMaterial({color:0xced6cc}));
            point.position.set((i+.5)/3-w/2,1.39,0);
            g.add(point);
          }
        } else if (b.fitting === 'ballista') {
          bar(g,0x643918,0,1.95,0,.22,.22,2.2);
          for(const sign of [-1,1]) bar(g,0xc7853d,sign*.68,2,-.43,1.48,.18,.15).rotation.y = -sign*.34;
          bar(g,0xcddae1,0,2.14,-.32,.09,.09,2.2);
        } else {
          bar(g,0x562419,0,.085,0,.91,.08,.91);
          for(let i=-2;i<=2;i++) bar(g,0xff8622,i*.17,.14,0,.08,.05,.72);
        }
      });
      if (b.triggerTick && b.triggerTick - s.tick > (b.fitting === 'fire' ? 210 : 40))
        draw('burn-'+b.id,p,g => circle(g,b.fitting === 'fire' ? 2 : 1.6,0xff6319,.22));
    }
    for (const r of s.raiders) {
      if (r.id === s.homesteadDefense?.active?.bossId) draw('crown-'+r.id,r,g => {
        const h = RAIDER_BODY[r.kindId].top + .25;
        circle(g,.46,0xffcd38,h);
        for(let i=0;i<6;i++) bar(g,0xffc234,.4*Math.cos(i*Math.PI/3),h+.1,.4*Math.sin(i*Math.PI/3),.1,.25,.1);
      });
      if (!r.siegeStrike) continue;
      const wall = s.buildings.find(b => b.id === r.siegeStrike?.target);
      if (!wall) continue;
      const p = buildingCenterPx(wall);
      draw('smash-'+r.id+'-'+r.siegeStrike.tick,p,g => {
        circle(g,1.55,0xff3318);
        const length = Math.hypot(r.x-p.x,r.y-p.y)/TILE_SIZE;
        g.rotation.y = Math.atan2(r.x-p.x,r.y-p.y);
        bar(g,0xff351b,0,.15,length/2,.45,.07,length);
        bar(g,0xff351b,0,1.4,0,.22,.6,.22);
      });
    }
    for (const [id,part] of this.parts) if (!keep.has(id)) this.remove(id,part);
  }
}
