import * as THREE from 'three';
import { finishTownMesh } from './townFinishes';
import { worldLight } from './pointLightPool';
import { CraftGeometry, CRAFT as C } from './craftGeometry';

/** An open, walk-through astrolabe on a low plaza; no collision at the arrival point. */
export function createWaystoneMonument(site: 'elaris' | 'district' = 'district'): THREE.Group {
  const root = new THREE.Group(), craft = new CraftGeometry();
  root.name = 'waystone.monument';
  if (site === 'elaris') buildElarisTerrace(root, craft);
  else buildDistrictPlinth(root, craft);
  const glow = new THREE.MeshStandardMaterial({ color: 0xa4f7df, emissive: 0x42bfa5,
    emissiveIntensity: 1.35, roughness: .25, metalness: .25 });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.47), glow);
  crystal.name = 'waystone.heart'; crystal.position.y = 2.1; crystal.scale.y = 1.6;
  root.add(crystal);
  for (let i = 0; i < 2; i++) {
    const orbit = new THREE.Group(); orbit.name = `waystone.orbit.${i}`; orbit.position.y = 2.1;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1 + i * .18, .035, 6, 48),
      new THREE.MeshStandardMaterial({ color: C.brass, metalness: .7, roughness: .35 }));
    ring.rotation.x = Math.PI / 3; orbit.add(ring);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(.10), glow);
    star.position.set(1 + i * .18, 0, 0); orbit.add(star); root.add(orbit);
  }
  const light = worldLight(0x8ff0ce, 2.4, 7, 2);
  light.position.y = 2.1; root.add(light);
  return root;
}

export function animateWaystoneMonument(root: THREE.Object3D, timeMs: number, reducedMotion: boolean): void {
  const t = reducedMotion ? 0 : timeMs / 1000;
  const heart = root.getObjectByName('waystone.heart');
  if (heart) { heart.rotation.y = t * .35; heart.position.y = 2.1 + Math.sin(t * 1.2) * .09; }
  for (let i = 0; i < 2; i++) {
    const orbit = root.getObjectByName(`waystone.orbit.${i}`);
    if (orbit) orbit.rotation.set(0, t * (i ? -.22 : .18) + i * 1.4, i ? .5 : -.35);
  }
}

function buildDistrictPlinth(root: THREE.Group, craft: CraftGeometry) {
  craft.add(new THREE.CylinderGeometry(2.35, 2.5, .12, 16), C.stone, [0, .02, 0]);
  craft.ring([0, .09, 0], 2.05, .035, C.brass);
  craft.ring([0, .09, 0], 1.75, .022, C.teal);
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4, x = Math.sin(angle), z = Math.cos(angle);
    craft.box([x * 1.9, .10, z * 1.9], [.09, .025, .28], C.brass, [0, angle, 0]);
  }
  for (const side of [-1, 1]) {
    craft.add(new THREE.CylinderGeometry(.3, .42, .3, 6), C.dark, [side * 1.55, .2, 0]);
    craft.box([side * 1.55, 1.35, 0], [.36, 2.3, .48], C.stone, [0, 0, side * .13]);
    for (const y of [.5, 1.2, 2.1]) craft.box([side * 1.55, y, .255], [.25, .07, .035], C.brass);
    craft.add(new THREE.ConeGeometry(.3, .55, 4), C.brass, [side * 1.4, 2.75, 0]);
  }
  craft.finish(root, 'waystone');
}

const teal = 0x24565c, slate = 0x42505a, gold = 0xdca54c, limestone = 0xe1cba5;
const turn = 2 * Math.PI;

/** The approach runs south to the road. Keep the arrival tile and the middle of the steps clear. */
function buildElarisTerrace(root: THREE.Group, craft: CraftGeometry) {
  const terrace = (r:number, base:number, y:number, h:number, color:number) =>
    craft.add(new THREE.CylinderGeometry(r,base,h,32),color,[0,y,0]);
  terrace(2.85,2.92,-.014,.075,slate);
  terrace(2.68,2.73,.044,.052,limestone);
  terrace(2.49,2.54,.083,.055,teal);
  terrace(2.38,2.42,.106,.042,0x756656);

  // Stagger the joints of the two limestone courses around the dial.
  const stone = [0xd2be9f,0xc3b096,0xe0c9a6,0xcab99e];
  for (const [inner,outer,count,offset] of [[.76,1.28,16,0],[1.3,1.89,24,.5],[2.16,2.38,32,0]] as const) {
    const step = turn/count;
    for (let i=0;i<count;i++) {
      craft.add(new THREE.RingGeometry(inner,outer,4,1,(i+offset)*step+.005,step-.01),
        stone[i%4]!,[0,.135,0],[1,1,1],[-Math.PI/2,0,0]);
    }
  }
  terrace(.75,.75,.132,.012,teal);
  craft.add(new THREE.RingGeometry(1.9,2.15,64),teal,[0,.135,0],[1,1,1],[-Math.PI/2,0,0]);
  for (const radius of [.69,1.89,2.15]) {
    craft.add(new THREE.TorusGeometry(radius,.021,5,64),gold,[0,.145,0],[1,1,1],[Math.PI/2,0,0]);
  }
  for (let i=0;i<16;i++) {
    const a = i*turn/16, x = Math.sin(a), z = Math.cos(a);
    craft.add(new THREE.OctahedronGeometry(.095),i%2 ? limestone : gold,
      [2.025*x,.142,2.025*z],[1,.25,i%2 ? .62 : 1.35],[0,a,0]);
    if (i%2) continue;
    craft.add(new THREE.OctahedronGeometry(.14),gold,[.35*x,.145,.35*z],[.53,.08,2.15],[0,a,0]);
    craft.box([1.07*x,.143,1.07*z],[.052,.012,.58],teal,[0,a,0]);
    craft.add(new THREE.OctahedronGeometry(.12),teal,[1.38*x,.145,1.38*z],[.74,.11,1.35],[0,a,0]);
  }
  // Twin obelisks and smaller gateposts share the Ward's teal stone and brass bands.
  function pillar(x:number,z:number,scale:number) {
    const drum = (y:number,r:number,b:number,h:number,color:number) =>
      craft.add(new THREE.CylinderGeometry(r*scale,b*scale,h*scale,8),color,[x,.14+y*scale,z]);
    drum(.08,.4,.46,.16,slate);
    drum(.2,.35,.38,.09,limestone);
    drum(.28,.31,.32,.08,gold);
    drum(1.32,.19,.305,2,teal);
    for (const y of [.44,2.16]) drum(y,y<1?.31:.222,y<1?.31:.222,.062,gold);
    drum(2.32,.3,.215,.14,limestone);
    drum(2.43,.304,.304,.09,gold);
    drum(2.68,.005,.28,.43,teal);
    drum(2.85,.009,.112,.18,gold);
    for (const sign of [-1,1]) {
      craft.add(new THREE.OctahedronGeometry(.13*scale),gold,[x,.14+1.32*scale,z+sign*.245*scale],[1,2.5,.45]);
    }
  }
  for (const side of [-1,1]) {
    pillar(side*1.6,0,1);
    pillar(side*1.37,1.65,.43);
    for (let i=0;i<4;i++) {
      const z=3.2+i*.94;
      craft.box([side*.94,.002,z],[.22,.075,.92],slate);
      craft.box([side*.86,.044,z],[.046,.014,.92],gold);
      craft.box([side*.95,.048,z],[.092,.015,.092],limestone,[0,Math.PI/4,0]);
    }
  }
  for (const mesh of craft.finish(root,'waystone')) finishTownMesh(mesh,'stone');
}

/** A separate socket for Elaris's permanent filter, southwest of the terrace. */
export function addPurifierFooting(root: THREE.Group) {
  const craft = new CraftGeometry();
  craft.box([0,.035,0],[1.46,.09,1.46],slate);
  craft.box([0,.093,0],[1.34,.05,1.34],limestone);
  craft.ring([0,.125,0],.51,.026,teal);
  for (const x of [-.54,.54]) for (const z of [-.54,.54]) {
    craft.box([x,.126,z],[.17,.034,.17],gold,[0,Math.PI/4,0]);
  }
  for (const mesh of craft.finish(root,'purifier.footing')) finishTownMesh(mesh,'stone');
}
