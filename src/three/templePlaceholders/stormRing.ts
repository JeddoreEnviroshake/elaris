import { AIR_TEMPLE_LAYOUT } from '../../content/airTemple';
import { Sculpt } from '../characterSculpt';
import * as THREE from 'three';
import type { PartPlaceholder } from './shared';
import { greyMaterial } from './shared';

/** A flat ring on the ground; also used for the Air approach's storm rings. */
export function stormRingMesh(radius: number): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * .8, radius, 32), greyMaterial(0x8f9fd0, .35));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .05; ring.name = 'ring';
  return ring;
}
/** Storm Ring: faint until the strike is telegraphed, then red. */
export const stormRingPlaceholder: PartPlaceholder<'storm-ring'> = {
  create(def) {
    const group = new THREE.Group(); group.name = `temple.part.storm-ring.${def.id}`;
    if (AIR_TEMPLE_LAYOUT.parts.includes(def)) {
      // Damage checks the full rectangle, including its corners. Keep the
      // circular glyph inside it, with a continuous outline at the boundary.
      const { x, y, w, h } = def.rect;
      const marks = new Sculpt('compact');
      for (const s of [-1,1]) {
        marks.add(new THREE.PlaneGeometry(w,.105),0xffffff,[0,s*(h-.105)/2,0]);
        marks.add(new THREE.PlaneGeometry(.105,h-.21),0xffffff,[s*(w-.105)/2,0,0]);
      }
      const r = Math.min(w,h)*.38;
      marks.add(new THREE.RingGeometry(r*.89,r,40),0xffffff);
      for (let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        marks.add(new THREE.PlaneGeometry(.085,.22*r),0xffffff,[-Math.sin(a)*r,Math.cos(a)*r,0],[1,1,1],[0,0,a]);
      }
      const bolt = new THREE.Shape();
      bolt.moveTo(.29,.72); bolt.lineTo(-.4,-.09); bolt.lineTo(-.03,-.09);
      bolt.lineTo(-.29,-.72); bolt.lineTo(.4,.09); bolt.lineTo(.03,.09); bolt.closePath();
      marks.add(new THREE.ShapeGeometry(bolt),0xffffff,[0,0,0],[r,r,1]);
      const field = new THREE.Mesh(marks.finishGeometry(), greyMaterial(0x9ccfff,.65,0x446cbd));
      field.userData.strikeField=true;
      field.name='ring'; field.rotation.x=-Math.PI/2; field.position.set(x+w/2,.054,y+h/2);
      group.add(field);
      return group;
    }
    const ring = stormRingMesh(Math.max(def.rect.w, def.rect.h) / 2);
    ring.position.set(def.rect.x + def.rect.w / 2, .05, def.rect.y + def.rect.h / 2); group.add(ring);
    return group;
  },
  update(group, _def, state) {
    const ring = group.getObjectByName('ring');
    if (ring instanceof THREE.Mesh && ring.userData.strikeField) {
      ring.material = state.warning ? greyMaterial(0xff5337,.98,0xff3010) : greyMaterial(0x9ccfff,.65,0x446cbd);
    } else if (ring instanceof THREE.Mesh) ring.material = greyMaterial(state.warning ? 0xff4a4a : 0x8f9fd0, state.warning ? .6 : .25);
  },
};
