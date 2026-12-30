import * as THREE from 'three';
import { CraftGeometry } from '../craftGeometry';
import { EarthTemplePartArt, type EarthPartKind } from '../earthTempleArt';
import type { TemplePartDefinition, TemplePartState } from '../../content/templeParts';
import { partGroup, type PartPlaceholder } from './shared';

/** Keeps Claude's part placement/state contract while replacing the surface art. */
export function earthPartRenderer<K extends EarthPartKind>(kind:K):PartPlaceholder<K> {
  const models=new WeakMap<THREE.Group,EarthTemplePartArt[]>();
  return {
    create(def) {
      const definition:TemplePartDefinition=def;
      const group=partGroup(def),arts:EarthTemplePartArt[]=[];
      if(definition.kind==='temple-fog') {
        group.position.set(0,0,0);
        for(const rect of definition.rects) {
          const art=new EarthTemplePartArt(kind);
          art.root.position.set(rect.x+rect.w/2,0,rect.y+rect.h/2);
          art.root.scale.set(rect.w*.79,1.8,rect.h*.96);
          arts.push(art);group.add(art.root);
        }
      } else {
        const art=new EarthTemplePartArt(kind);arts.push(art);group.add(art.root);
        art.root.scale.set(definition.w??1,1,definition.h??1);
        if(definition.kind==='target-sigil') {
          const height=definition.heightTiles??1.2;art.root.position.y=height+.1;
          const c=new CraftGeometry();
          c.box([0,height/2,-.09],[.12,height,.12],0x627058);
          c.box([0,.06,-.09],[.4,.12,.38],0x919879);c.finish(group,'sigil.carved-stand');
        }
        if(definition.kind==='purifier-vent')art.root.position.y=.44;
        if(definition.kind==='bramble')art.root.scale.y=(definition.thick?2.2:1.3)/1.95;
        if(definition.kind==='root-barrier')art.root.scale.y=1.1;
        if(definition.kind==='root-barrier'||definition.kind==='bramble') {
          const bounds=new THREE.Box3().setFromObject(art.root),size=bounds.getSize(new THREE.Vector3());
          const center=bounds.getCenter(new THREE.Vector3());
          art.root.scale.x=(definition.w??1)*.96/Math.max(1,size.x/(definition.w??1));
          art.root.position.x=-center.x/(definition.w??1)*art.root.scale.x;
        }
        if(definition.kind==='cracked-wall') {
          art.root.scale.set(definition.w??1,1.2,(definition.h??1)*4);
          if(definition.floodsFog)art.root.traverse(child=>{
            if(!(child instanceof THREE.Mesh))return;
            const colors=child.geometry.getAttribute('color');
            if(colors)for(let i=0;i<colors.count;i++)colors.setXYZ(i,
              colors.getX(i)*.6+.36,colors.getY(i)*.6+.34,colors.getZ(i)*.6+.25);
          });
        }
        if(definition.kind==='mana-well') {
          const rect=definition.rect;group.position.set(rect.x+rect.w/2,0,rect.y+rect.h/2);
          art.root.scale.set(rect.w,1,rect.h);
        }
      }
      models.set(group,arts);return group;
    },
    update(group,def,state,tick,reducedMotion=false) {
      const saved:TemplePartState=state;
      if(saved.kind==='push-block')
        group.position.set(saved.tileX+.5,0,saved.tileY+.5);
      for(const art of models.get(group)??[]) {
        art.setPartState(state,tick,def);art.update(tick/60,reducedMotion);
      }
    },
  };
}
