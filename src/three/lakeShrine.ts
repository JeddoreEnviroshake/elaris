import * as THREE from 'three';
import { Sculpt, type Point } from './characterSculpt';
import { worldLight } from './pointLightPool';

/** Keep the original shrine footprint, columns, stairs and pearl location.
 * All opaque courses share one vertex-painted surface. */
export function buildLakeShrine(root: THREE.Group): void {
  const stone = new Sculpt(), jewel = new Sculpt();
  const ivory = 0xcad7c9, slate = 0x426069, bronze = 0xd6a45a, teal = 0x197576;
  const course = (y: number, top: number, bottom: number, height: number, tint: number,
    x = 0, z = 0, sides = 8, open = false) => {
    stone.add(new THREE.CylinderGeometry(top,bottom,height,sides,1,open),tint,[x,y,z],
      [1,1,1],[0,Math.PI/sides,0]);
  };
  const beam = (at: Point, size: Point, tint: number, rotation: Point = [0,0,0]) =>
    stone.add(new THREE.BoxGeometry(...size),tint,at,[1,1,1],rotation);
  course(.05,6.2,6.8,.30,slate,0,0,18);
  course(.34,3.9,4.35,.48,ivory);
  course(.41,4.1,4.19,.085,slate,0,0,8,true);
  for (let i=0; i<3; i++) {
    const z=3.84+i*.52, y=.42-i*.11;
    beam([0,y,z],[2.5+i*.605,.18,.7],ivory);
    beam([0,y+.045,z+.35],[2.5+i*.605,.052,.038],slate);
  }
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    const x=sx*2.45, z=sz*2.05;
    course(2.18,.24,.32,3.25,ivory,x,z,8,true);
    course(.77,.38,.49,.4,slate,x,z);
    course(1,.36,.4,.085,bronze,x,z);
    course(3.38,.31,.27,.12,bronze,x,z);
    course(3.61,.52,.29,.36,slate,x,z);
    beam([x,3.79,z],[.94,.16,.94],bronze);
    beam([x-sx*.46,3.48,z],[.19,1.22,.23],teal,[0,0,sx*.87]);
    beam([x,3.48,z-sz*.46],[.23,1.22,.19],teal,[-sz*.87,0,0]);
  }
  // Two flared copper roofs, with a narrow lantern between them.
  course(3.98,4.46,4.04,.25,slate);
  course(4.14,4.55,4.46,.09,bronze);
  course(4.37,3.24,4.55,.37,teal);
  course(4.85,1.48,3.24,.60,0x268887);
  course(5.19,1.54,1.49,.10,bronze);
  course(5.49,1.1,1.26,.53,slate);
  course(5.8,2.08,1.9,.12,bronze);
  course(6.04,1.14,2.08,.36,teal);
  course(6.53,.18,1.14,.62,0x329492);
  course(6.92,.14,.3,.22,bronze);
  for (let i=0; i<8; i++) {
    const a=i*Math.PI/4, x=Math.sin(a), z=Math.cos(a);
    beam([x*1.12,5.49,z*1.12],[.13,.52,.16],bronze,[0,a,0]);
    stone.add(new THREE.OctahedronGeometry(.16),bronze,[x*4.18,3.97,z*4.18],[1,1.9,1]);
    if (i === 0) continue; // Leave the southern steps open.
    course(.52,.18,.38,1.05,slate,x*5.3,z*3.95,6);
    course(1.06,.22,.22,.09,bronze,x*5.3,z*3.95,6);
  }
  course(.82,1.2,1.45,.48,slate,0,0,12);
  course(1.04,1.25,1.21,.07,bronze,0,0,12);
  stone.add(new THREE.TorusGeometry(.73,.046,5,24),bronze,[0,2.05,0]);
  const shell = stone.finish(root,'lake-shrine.stone-and-copper');
  (shell.material as THREE.MeshStandardMaterial).flatShading = true;
  jewel.add(new THREE.CylinderGeometry(1.02,1.02,.08,16),0x40c9c6,[0,1.08,0]);
  jewel.add(new THREE.SphereGeometry(.42,12,8),0x91ffec,[0,2.05,0]);
  jewel.add(new THREE.OctahedronGeometry(.29),0x66eed6,[0,7.39,0],[1,1.65,1]);
  jewel.finish(root,'lake-shrine.pearl',.3,0x31dbca).castShadow = false;
  const light = worldLight(0x7ff9ed,2.8,10,2);
  light.position.y = 2.3;
  root.add(light);
}
