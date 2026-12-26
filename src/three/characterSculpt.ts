import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Point = readonly [number, number, number];
export type Pigment = number | ((point: THREE.Vector3, uv: THREE.Vector2) => number);
export type Ring = readonly [number, number, number, number?];
/** `distant` is the far level of detail: coarse sections, and slivers too thin
 * to read at range (fibres, teeth, trim) are left out entirely. */
export type SculptDetail = 'full'|'compact'|'distant';
const UP = new THREE.Vector3(0, 1, 0);

/** Original, vertex-painted character surfaces, merged once per moving joint. */
export class Sculpt {
  constructor(private readonly detail:SculptDetail='full', private readonly placement?: THREE.Matrix4,
    private readonly parts: THREE.BufferGeometry[] = []) {}

  get empty(): boolean { return !this.parts.length; }

  /** Paint in piece coordinates, then bake its fixed placement into the same
   * vertex pass as the primitive. Only the owner finishes the combined mesh. */
  placed(matrix: THREE.Matrix4): Sculpt {
    return new Sculpt(this.detail, this.placement ? this.placement.clone().multiply(matrix) : matrix, this.parts);
  }

  add(geometry: THREE.BufferGeometry, pigment: Pigment, position: Point = [0,0,0],
    scale: Point = [1,1,1], rotation: Point = [0,0,0]): this {
    // Placed furniture is painted once per shared vertex. Preserve normal
    // seams. Older joint builders expect one entry per triangle corner.
    const indexed = this.placement && geometry.hasAttribute('normal');
    const source = geometry.index && !indexed ? geometry.toNonIndexed() : geometry;
    if (source !== geometry) geometry.dispose();
    if (!source.getAttribute('normal')) source.computeVertexNormals();
    const vertices = source.getAttribute('position'), normals = source.getAttribute('normal');
    const uv = source.getAttribute('uv');
    const colors = new Float32Array(vertices.count * 3);
    const p = new THREE.Vector3(), texel = new THREE.Vector2(), color = new THREE.Color();
    // A plain colour is converted once, not per vertex; the loop reads flat
    // arrays where it can. Town art builds ahead in frame slices, so this matters.
    const constant = typeof pigment === 'number';
    if (constant) color.setHex(pigment);
    const flat = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined) =>
      attribute && !(attribute as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !attribute.normalized && attribute.itemSize === 3
        ? attribute.array as ArrayLike<number> : null;
    const positionArray = flat(vertices), normalArray = flat(normals);
    for (let i=0; i<vertices.count; i++) {
      if (positionArray) p.set(positionArray[i*3]!, positionArray[i*3+1]!, positionArray[i*3+2]!);
      else p.fromBufferAttribute(vertices,i);
      if (!constant) {
        texel.set(uv?.getX(i) ?? 0,uv?.getY(i) ?? 0);
        color.setHex(pigment(p,texel));
      }
      // Cool reflected light below, warm highlights on upward-facing planes.
      const grain=Math.sin(p.x*63+p.y*41+p.z*29)*Math.sin(p.y*91-p.z*47)*.018;
      const up = normalArray ? normalArray[i*3+1]! : normals.getY(i), value = .94 + grain;
      colors[i*3] = color.r * (value + up * .26);
      colors[i*3+1] = color.g * (value + up * .19);
      colors[i*3+2] = color.b * (value + up * .09);
    }
    source.setAttribute('color',new THREE.BufferAttribute(colors,3));
    if (!uv) source.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(vertices.count*2),2));
    const transform = new THREE.Matrix4().compose(new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),new THREE.Vector3(...scale));
    source.applyMatrix4(this.placement ? transform.premultiply(this.placement) : transform);
    this.parts.push(source);
    return this;
  }

  ellipsoid(position: Point, radii: Point, pigment: Pigment, rotation: Point = [0,0,0]): this {
    const radius=Math.max(...radii),compact=this.detail==='compact';
    if(this.detail==='distant'){
      if(radius<.03)return this;
      return this.add(new THREE.SphereGeometry(1,radius<.15?5:6,radius<.15?3:4),pigment,position,radii,rotation);
    }
    const width=compact?(radius<.15?6:8):radius<.07?8:radius<.15?10:14;
    const height=compact?(radius<.15?4:6):radius<.07?6:radius<.15?8:10;
    return this.add(new THREE.SphereGeometry(1,width,height),pigment,position,radii,rotation);
  }

  /** Variable cross sections make continuous bellies, shoulders, snouts and boots. */
  loft(rings: readonly Ring[], pigment: Pigment, position: Point = [0,0,0], axis: 'y'|'z' = 'y', sides=14): this {
    if(this.detail==='compact')sides=Math.min(sides,8);
    if(this.detail==='distant')sides=Math.min(sides,5);
    const vertices:number[]=[], uv:number[]=[], indices:number[]=[];
    for(let r=0;r<rings.length;r++) {
      const [distance,width,depth,offset=0]=rings[r]!;
      for(let s=0;s<=sides;s++) {
        const a=s/sides*Math.PI*2;
        vertices.push(Math.cos(a)*width,axis==='y'?distance:offset+Math.sin(a)*depth,
          axis==='y'?offset+Math.sin(a)*depth:distance);
        uv.push(s/sides,r/(rings.length-1));
        if(r<rings.length-1&&s<sides) {
          const k=r*(sides+1)+s;
          // Cross-section winding differs between vertical and longitudinal lofts.
          if(axis==='y')indices.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2);
          else indices.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);
        }
      }
    }
    return this.add(surface(vertices,uv,indices),pigment,position);
  }

  tube(points: readonly Point[], radii: readonly number[], pigment: Pigment, segments=14, sides=7): this {
    if(this.detail==='compact'){segments=Math.max(3,Math.ceil(segments*.5));sides=Math.min(sides,5);}
    if(this.detail==='distant'){
      if(Math.max(...radii)<.02)return this;
      segments=Math.max(2,Math.ceil(segments*.25));sides=Math.min(sides,4);
    }
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const frames=curve.computeFrenetFrames(segments,false);
    const vertices:number[]=[], uv:number[]=[], indices:number[]=[];
    for(let i=0;i<=segments;i++) {
      const t=i/segments,at=curve.getPointAt(t), r=t*(radii.length-1),lo=Math.floor(r);
      const radius=THREE.MathUtils.lerp(radii[lo]!,radii[Math.min(lo+1,radii.length-1)]!,r-lo);
      for(let s=0;s<=sides;s++) {
        const a=s/sides*Math.PI*2;
        const point=at.clone().addScaledVector(frames.normals[i]!,Math.cos(a)*radius)
          .addScaledVector(frames.binormals[i]!,Math.sin(a)*radius);
        vertices.push(point.x,point.y,point.z);uv.push(s/sides,t);
        if(i<segments&&s<sides) {
          const k=i*(sides+1)+s;indices.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);
        }
      }
    }
    return this.add(surface(vertices,uv,indices),pigment);
  }

  leaf(start: Point, end: Point, width: number, pigment: Pigment, curl=.06): this {
    const direction=new THREE.Vector3(...end).sub(new THREE.Vector3(...start)),length=direction.length();
    const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
    const rows=this.detail!=='full'?6:10,columns=this.detail!=='full'?3:4;
    for(let r=0;r<=rows;r++)for(let c=0;c<=columns;c++) {
      const t=r/rows,u=c/columns*2-1;
      const w=Math.pow(Math.sin(Math.PI*t),.82)*width*(1+.06*Math.sin(t*35));
      vertices.push(u*w,t*length,curl*Math.sin(t*Math.PI)-Math.abs(u)*width*.15);
      uv.push(c/columns,t);
      if(r<rows&&c<columns){const k=r*(columns+1)+c;indices.push(k,k+1,k+columns+1,k+1,k+columns+2,k+columns+1);}
    }
    const geometry=surface(vertices,uv,indices);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP,direction.normalize()));
    return this.add(geometry,pigment,start);
  }

  finishGeometry(): THREE.BufferGeometry {
    if(!this.parts.length)throw new Error(`Empty character surface: ${name}`);
    // A batch may mix indexed primitives and handcrafted triangle soup.
    // Give only the latter trivial indices, keeping the original face order.
    if (this.parts.some(part => part.index)) {
      for (const part of this.parts) {
        if (part.index) continue;
        const count = part.getAttribute('position').count;
        part.setIndex(Array.from({ length: count }, (_, i) => i));
      }
    }
    const geometry=mergeGeometries(this.parts,false)!;
    for(const part of this.parts)part.dispose();this.parts.length=0;
    geometry.computeBoundingSphere();
    return geometry;
  }

  finish(parent: THREE.Group, name: string, roughness=.88, emissive?: number): THREE.Mesh {
    const geometry=this.finishGeometry();
    const material=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,
      roughness,side:THREE.DoubleSide,emissive:emissive??0,emissiveIntensity:emissive===undefined?0:.35});
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;
    parent.add(mesh);return mesh;
  }
}

export function surface(vertices: number[], uv: number[], indices: number[]): THREE.BufferGeometry {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

export function joint(parent: THREE.Group,name: string,position: Point): THREE.Group {
  const root=new THREE.Group();root.name=name;root.position.set(...position);parent.add(root);return root;
}

/** Almond sockets, irises and catchlights occupy one draw and blink together. */
export function sculptEyes(parent: THREE.Group, direction: number, spread: number, y: number, z: number,
  size=.052, iris=0x87683d,detail:SculptDetail='full'): void {
  const face=joint(parent,'expressive-eyes',[0,0,0]);
  const sculpt=new Sculpt(detail);
  // One shallow, continuous cornea. Concentric rings keep the pupil, iris
  // and lid readable without five intersecting spheres per eye.
  const segments = detail === 'compact' ? 8 : 14;
  const human = direction > 0;
  const rings = [
    [1.09,.99,-.34], [1,.93,.22], [.84,.76,.31],
    [human ? .62 : .82,.73,.34], [human ? .54 : .69,.63,.39], [human ? .43 : .55,.54,.41], [.39,.43,.44],
  ] as const;
  const highlight = new THREE.Color(iris).lerp(new THREE.Color(0xffdb87), .36).getHex();
  for (const side of [-1,1]) {
    const x = side * spread;
    const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
    for (let r=0; r<rings.length; r++) {
      const [width,height,depth] = rings[r]!;
      for (let i=0; i<segments; i++) {
        const a = i * Math.PI * 2 / segments;
        const dx = Math.cos(a)*width*direction;
        vertices.push(dx, Math.sin(a)*height, direction*(depth - side*dx*.26));
        uv.push(r,0);
        const k = r*segments+i, next = r*segments+(i+1)%segments;
        if (r>0) indices.push(k-segments,next-segments,k, k,next-segments,next);
      }
    }
    const center = vertices.length/3;
    vertices.push(0,0,direction*.47); uv.push(rings.length,0);
    for (let i=0; i<segments; i++) indices.push(center-segments+i,center-segments+(i+1)%segments,center);
    sculpt.add(surface(vertices,uv,indices), (p,t) => {
      if ((t.x === 2 || t.x === 3) && human) return 0xffefd4;
      if (t.x === 4 || t.x === 5) return p.y < 0 ? highlight : iris;
      return t.x < 3 ? 0x352529 : 0x14232a;
    }, [x,y,z], [size,size,size]);
    sculpt.add(new THREE.SphereGeometry(1,6,4),0xfffbed,
      [x-size*.22,y+size*.25,z+direction*size*(.47+side*.057)], [size*.22,size*.22,size*.095]);
  }
  const eyes=sculpt.finish(face,'painted-eye-surfaces',.4);eyes.castShadow=false;
}

/** A compact, tapered leg and an actual foot, all attached to the original hip. */
export function paw(parent: THREE.Group,name: string,position: Point,length: number,width: number,
  coat: number,footColor=coat,hoof=false): THREE.Group {
  const root=joint(parent,name,position),sculpt=new Sculpt();
  const rear=name.startsWith('rear'),w=width,h=length;
  // The haunch tapers into a forward stifle and a backward hock. Keep both
  // bends in the same mesh for the animator's two soft hinges.
  const bend=rear?Math.min(h*.14,.092):0;
  const ankle=Math.min(.093,h*.27);
  sculpt.loft([[-h+ankle*.55,w*.54,w*.62,-w*.25],[-h+ankle,w*.65,w*.78],
    [-h*.63,w*.53,w*.62,bend],[-h*.54,w*.69,w*.78,bend],
    [-h*.33,w*.77,w*.97,-bend*.4],[-h*.18,w*1.07,w*1.33,-bend*.65],
    [0,w*1.31,w*1.56],[h*.13,w*1.27,w*1.37],[h*.28,0,0]],
    (p)=>p.y<-h*.59?footColor:coat,[0,0,0],'y',9);
  if(hoof){
    for(const side of [-1,1])sculpt.loft([[-h,0,0,-w*.62],[-h+.004,w*.44,w*1.16,-w*.62],
      [-h+.031,w*.47,w*1.09,-w*.58],[-h+.089,w*.34,w*.76,-w*.27],[-h+.11,0,0]],
      footColor,[side*w*.39,0,0],'y',7);
  }else{
    sculpt.add(new THREE.SphereGeometry(1,8,5),footColor,[0,-h+.054,-w*.31],[w,.054,w*1.1]);
    for(const toe of [-1,0,1])sculpt.add(new THREE.SphereGeometry(1,6,4),footColor,
      [toe*w*.61,-h+.037,w*(toe?-1.08:-1.27)],[w*.43,.037,w*.68]);
  }
  sculpt.finish(root,`${name}.sculpt`);return root;
}
