import * as THREE from 'three';
import { Sculpt, type Point } from './characterSculpt';

export const CRAFT = { wood:0x806347, light:0xa78b61, dark:0x403e32, iron:0x61716f,
  brass:0xb8a473, stone:0x919481, cream:0xd9cfae, teal:0x557d70, soil:0x4a4733 };

/** Small carved details are vertex painted into one surface per response to light. */
export class CraftGeometry {
  constructor(readonly body = new Sculpt('compact'), readonly fittings = new Sculpt('compact')) {}

  /** Collect stationary pieces that share the same light and shadow rules. */
  placed(root: THREE.Object3D): CraftGeometry {
    root.updateMatrix();
    return new CraftGeometry(this.body.placed(root.matrix), this.fittings.placed(root.matrix));
  }

  box(at:Point,size:Point,color=CRAFT.wood,rotation:Point=[0,0,0],metal=false):void {
    this.add(new THREE.BoxGeometry(...size),color,at,[1,1,1],rotation,metal);
  }
  add(geometry:THREE.BufferGeometry,color:number,at:Point=[0,0,0],scale:Point=[1,1,1],rotation:Point=[0,0,0],metal=false):void {
    (metal?this.fittings:this.body).add(geometry,color,at,scale,rotation);
  }
  sphere(at:Point,size:Point,color:number,metal=false):void {
    (metal?this.fittings:this.body).ellipsoid(at,size,color);
  }
  tube(points:readonly Point[],radius:number,color:number,metal=false):void {
    (metal?this.fittings:this.body).tube(points,points.map(()=>radius),color,8,5);
  }
  ring(at:Point,radius:number,tube:number,color=CRAFT.brass,rotation:Point=[Math.PI/2,0,0]):void {
    this.add(new THREE.TorusGeometry(radius,tube,4,16),color,at,[1,1,1],rotation,true);
  }
  boards(at:Point,width:number,depth:number,count=5,color=CRAFT.wood,height=.10):void {
    for(let i=0;i<count;i++)this.box([at[0],at[1],at[2]-depth/2+(i+.5)*depth/count],
      [width,height,depth/count-.012],i%3===0?CRAFT.light:color);
  }
  feet(width:number,depth:number,height:number):void {
    for(const x of [-width/2,width/2])for(const z of [-depth/2,depth/2]) {
      this.box([x,height/2,z],[.10,height,.10],CRAFT.dark);
      this.box([x,.13,z],[.13,.10,.13],CRAFT.wood);
    }
  }
  book(at:Point,color:number,width=.24,depth=.35,height=.11):void {
    this.box(at,[width,height*.70,depth-.035],CRAFT.cream);
    for(const side of [-1,1])this.box([at[0],at[1]+side*height*.48,at[2]],[width+.025,.025,depth],color);
    this.box([at[0]-width/2,at[1],at[2]],[.025,height,depth],color);
    for(const z of [-depth*.27,depth*.27])this.box([at[0]-width/2-.015,at[1],at[2]+z],[.008,height*.8,.025],CRAFT.brass);
  }
  mug(at:Point,color=CRAFT.cream):void {
    this.add(new THREE.CylinderGeometry(.072,.057,.16,10),color,[at[0],at[1]+.08,at[2]]);
    this.add(new THREE.CircleGeometry(.059,10),CRAFT.dark,[at[0],at[1]+.162,at[2]],[1,1,1],[-Math.PI/2,0,0]);
    this.ring([at[0]+.082,at[1]+.08,at[2]],.049,.014,color,[0,0,0]);
  }
  finish(root:THREE.Group,name:string):THREE.Mesh[] {
    const meshes:THREE.Mesh[]=[];
    if(!this.body.empty)meshes.push(this.body.finish(root,`${name}.carved`,.94));
    if(!this.fittings.empty) {
      const mesh=this.fittings.finish(root,`${name}.fittings`,.54);
      (mesh.material as THREE.MeshStandardMaterial).metalness=.28;meshes.push(mesh);
    }
    return meshes;
  }
}
