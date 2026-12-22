import { hollowLandscape } from './hollowStage';
import * as THREE from 'three';
import { disposeSharedMaterial, shareMaterial } from './sharedMaterials';
import { dressOak, forestLook } from './forest';
import type { AreaThemeId } from '../simulation/state';
import { Sculpt, type Point } from './characterSculpt';
import { oakFan } from './groveTree';
import { REGIONAL_ART } from './regionalPalette';

/** Small immutable geometry library. Individual trees own their fading/wind
 * materials while regional variants reuse the expensive sculpted surfaces. */
export class RegionalTrees {
  private readonly ditheredMaterials = new Map<THREE.Material, THREE.Material>();
  private readonly templates=new Map<string,THREE.Group>();
  private readonly distantTemplates=new Map<AreaThemeId,THREE.Group>();

  create(theme:AreaThemeId,variation:number):THREE.Group {
    const bucket=Math.min(2,Math.floor(variation*3)),key=`${theme}:${bucket}`;
    let template=this.templates.get(key);
    if(!template){template=sculptRegionalTree(theme,bucket);this.templates.set(key,template);}
    const root=template.clone(true);
    root.name=`regional.tree.${theme}`;
    root.rotation.y=variation*Math.PI*2;
    root.scale.multiplyScalar(.92+variation*.16);
    root.traverse(child=>{
      if(!(child instanceof THREE.Mesh))return;
      child.material=(child.material as THREE.Material).clone();
      child.userData.sharedModelGeometry=true;
    });
    this.addDistantVersion(root, theme);
    return root;
  }

  /** A regional silhouette keeps resource trees visible beyond interaction
   * range without sending every twig and sculpted leaf to the CPU rasterizer. */
  addDistantVersion(root: THREE.Group, theme: AreaThemeId): void {
    const template = this.distantTemplate(theme);
    const near = new THREE.Group(); near.name = 'tree.detail.near';
    near.add(...root.children); root.add(near);
    const far = template.clone(true); far.name = 'tree.detail.far'; far.visible = false;
    far.traverse(child => { if (child instanceof THREE.Mesh) {
      child.material = (child.material as THREE.Material).clone(); child.userData.sharedModelGeometry = true;
    } });
    root.add(far); root.userData.performanceTree = true;
  }

  /** The theme's distant silhouette, sculpted once. */
  private distantTemplate(theme: AreaThemeId): THREE.Group {
    let template = this.distantTemplates.get(theme);
    if (!template) {
      const profile = REGIONAL_ART[theme], distant = new THREE.Group();
      const trunk = new Sculpt('compact'), crown = new Sculpt('compact');
      trunk.add(new THREE.CylinderGeometry(.10, .28, 3.9, 5), profile.bark[1], [0, 1.95, 0]);
      const textured = forestLook && theme !== 'elaris' && (theme !== 'meadow' || hollowLandscape);
      if (textured) {
        // Stay below the old 60-triangle broadleaf / 42-triangle fir crowns.
        const fir = profile.tree === 'fir', willow = profile.tree === 'willow';
        for (let i=0;i<(fir ? 10 : 14);i++) {
          const angle = i*2.4;
          if (fir) {
            const tier = Math.floor(i/4);
            bough(crown,[0,1.12+tier*1.18,0],angle,.22-tier*.09,
              2.98-tier*.24,3.46-tier*.93,0xdce4db);
          } else {
            // Keep the cards upright at eye level, overlapping the trunk.
            const low = i<8, hanging = willow && low;
            const reach = hanging ? 1.08 : low ? .78 : .28;
            const y = hanging ? 4.8 : low ? 2.23 : 2.95;
            const base:Point = [Math.sin(angle)*reach,y,Math.cos(angle)*reach];
            bough(crown,base,angle,hanging ? 2.92 : low ? .43 : .23,
              low ? 2.46 : 2.85,hanging ? 1.75 : 2.82,low ? 0xc7d2b5 : 0xfafadf);
          }
        }
      } else if (profile.tree === 'fir') {
        for (const [y, radius] of [[2.8, 1.5], [4.0, 1.0], [4.9, .55]])
          crown.add(new THREE.ConeGeometry(radius!, 2.1, 7), profile.foliage[1], [0, y!, 0]);
      } else {
        for (const [x, y, z, radius] of [[-.85, 3.5, 0, 1.2], [.75, 3.9, .25, 1.2], [0, 4.65, -.3, 1.15]])
          crown.add(new THREE.IcosahedronGeometry(radius!, 0), profile.foliage[1], [x!, y!, z!]);
      }
      const wood = trunk.finish(distant, 'tree.distant-bark', 1);
      const leaves = crown.finish(distant, 'tree.distant-crown', 1);
      if (textured) {
        finishTree(wood, leaves, theme);
        (wood.material as THREE.MeshStandardMaterial).bumpMap = null;
      }
      template = distant; this.distantTemplates.set(theme, distant);
    }
    return template;
  }

  /**
   * Many read-only trees as instanced draws: one per template mesh rather
   * than one object per tree. `far` uses the regional silhouette. Placement
   * matches create(), so a batched tree looks like the one you meet after
   * crossing. Batched trees cannot fade one by one, so the material dithers
   * away wherever it stands between the camera and the player instead.
   */
  batch(theme:AreaThemeId,trees:readonly {x:number;y:number;z:number;variation:number}[],far:boolean):THREE.Group {
    const group=new THREE.Group();group.name=`regional.tree-batch.${theme}.${far?'far':'near'}`;
    const byTemplate=new Map<THREE.Group,typeof trees[number][]>();
    for(const tree of trees){
      let template:THREE.Group;
      // The silhouette template only; cloning a throwaway tree per entry cost ~36 ms per border at phone speed.
      if(far)template=this.distantTemplate(theme);
      else{
        const bucket=Math.min(2,Math.floor(tree.variation*3)),key=`${theme}:${bucket}`;
        template=this.templates.get(key)??sculptRegionalTree(theme,bucket);this.templates.set(key,template);
      }
      const list=byTemplate.get(template)??[];list.push(tree);byTemplate.set(template,list);
    }
    const placement=new THREE.Object3D(),matrix=new THREE.Matrix4();
    for(const [template,list] of byTemplate){
      template.updateMatrixWorld(true);
      template.traverse(child=>{
        if(!(child instanceof THREE.Mesh))return;
        // One dithered copy per template part, shared by every chunk (the cutaway uniforms are global).
        const source=child.material as THREE.Material;
        let material=this.ditheredMaterials.get(source);
        if(!material){material=shareMaterial(source.clone());ditherBetweenCameraAndPlayer(material);this.ditheredMaterials.set(source,material);}
        const mesh=new THREE.InstancedMesh(child.geometry,material,list.length);
        mesh.name=`${child.name}.batch`;mesh.castShadow=!far;mesh.receiveShadow=true;
        mesh.userData.sharedModelGeometry=true;
        mesh.userData.sharedModelTextures=child.userData.sharedModelTextures;
        list.forEach((tree,index)=>{
          placement.position.set(tree.x,tree.y,tree.z);placement.rotation.set(0,tree.variation*Math.PI*2,0);
          placement.scale.setScalar(.92+tree.variation*.16);placement.updateMatrix();
          mesh.setMatrixAt(index,matrix.multiplyMatrices(placement.matrix,child.matrixWorld));
        });
        mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);
      });
    }
    return group;
  }

  dispose():void {
    for(const root of this.templates.values())root.traverse(child=>{
      if(child instanceof THREE.Mesh){child.geometry.dispose();(child.material as THREE.Material).dispose();}
    });
    this.templates.clear();
    for (const root of this.distantTemplates.values()) root.traverse(child => {
      if (child instanceof THREE.Mesh) { child.geometry.dispose(); (child.material as THREE.Material).dispose(); }
    });
    this.distantTemplates.clear();
    for (const material of this.ditheredMaterials.values()) disposeSharedMaterial(material);
    this.ditheredMaterials.clear();
  }
}

/** World positions the renderer refreshes each frame for batched-tree cutaway. */
export const batchedTreeCutaway={
  player:{value:new THREE.Vector3(0,-1000,0)},
  camera:{value:new THREE.Vector3(0,-1000,0)},
};

/**
 * Discard a dithered share of fragments inside a 1.6-unit tube from the
 * camera to the player's chest. Skipped in first person, where the camera
 * sits at the player and the tube collapses.
 */
function ditherBetweenCameraAndPlayer(material:THREE.Material):void {
  const previous=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{
    previous.call(material,shader,renderer);
    shader.uniforms.uCutawayPlayer=batchedTreeCutaway.player;
    shader.uniforms.uCutawayCamera=batchedTreeCutaway.camera;
    shader.vertexShader=`varying vec3 vCutawayWorld;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec4 cutawayPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        cutawayPosition=instanceMatrix*cutawayPosition;
      #endif
      vCutawayWorld=(modelMatrix*cutawayPosition).xyz;`);
    shader.fragmentShader=`uniform vec3 uCutawayPlayer;uniform vec3 uCutawayCamera;varying vec3 vCutawayWorld;\n${shader.fragmentShader}`
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      {
        vec3 cutawaySpan=uCutawayCamera-uCutawayPlayer;float cutawayLength=dot(cutawaySpan,cutawaySpan);
        if(cutawayLength>4.){
          float along=clamp(dot(vCutawayWorld-uCutawayPlayer,cutawaySpan)/cutawayLength,0.,1.);
          float reach=length(vCutawayWorld-(uCutawayPlayer+cutawaySpan*along));
          float hide=(1.-smoothstep(1.,1.6,reach))*step(.02,along)*.82;
          if(fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)<hide)discard;
        }
      }`);
  };
  material.customProgramCacheKey=()=>`batched-tree-cutaway:${(material as THREE.MeshStandardMaterial).vertexColors}`;
}

// Fold each spray down the midrib so edge-on branches still catch light.
function bough(crown: Sculpt, base: Point, angle: number, tilt: number, length: number, width: number, tint: number) {
  const blade = new THREE.PlaneGeometry(width, length, 2, 1);
  const points = blade.getAttribute('position');
  for (const i of [0,2,3,5]) points.setZ(i, width*.16);
  blade.computeVertexNormals();
  blade.translate(0,length*.5,0).rotateX(tilt).rotateY(angle);
  crown.add(blade, tint, base);
}

function sculptRegionalTree(theme:AreaThemeId,variant:number):THREE.Group {
  const profile=REGIONAL_ART[theme],root=new THREE.Group(),bark=new Sculpt('compact'),crown=new Sculpt('compact');
  const silver=profile.tree==='silverwood',willow=profile.tree==='willow',thorn=profile.tree==='thorn',fir=profile.tree==='fir';
  const height=silver?1.18:thorn?.84:1,lean=(variant-1)*.11;
  bark.loft([[0,.34,.30],[.18,.27,.25],[1.0,.19,.18,.04],[2.1,.14,.14,lean],[3.2,.095,.09,-.1],[4.3,.025,.02,-.12]],
    p=>p.x<-.02?profile.bark[0]:profile.bark[1],[0,0,0],'y',9);
  for(let rootIndex=0;rootIndex<4;rootIndex++) {
    const angle=rootIndex*Math.PI/2+variant;
    bark.tube([[0,.31,0],[Math.cos(angle)*.33,.08,Math.sin(angle)*.33],
      [Math.cos(angle)*.64,-.03,Math.sin(angle)*.64]],[.13,.09,.006],profile.bark[0],6,6);
  }
  if(silver)for(let mark=0;mark<9;mark++) {
    const y=.45+mark*.32,side=mark%2?1:-1;
    bark.tube([[side*.13,y,-.09],[0,y+.025,-.19],[-side*.08,y+.04,-.16]], [.012,.017,.006],profile.bark[0],5,4);
  }
  if(fir) {
    if (forestLook) bark.add(new THREE.CylinderGeometry(.009,.073,1.94,5),profile.bark[0],[0,4.49,0]);
    for(let tier=0;tier<5;tier++) {
      const radius=1.5-tier*.25,y=2.2+tier*.74;
      if (forestLook) {
        for (let j=0;j<10;j++) {
          const angle=j*Math.PI/5+tier*2.4+variant;
          bough(crown,[0,y+.22,0],angle,1.85+.28*Math.sin(j*4+tier),
            radius*1.16,radius*.91,j%2 ? 0xb9c9c2 : 0xf4f4db);
        }
        if (tier===4) for (let j=0;j<4;j++)
          bough(crown,[0,y,0],j*1.57,.24,1.12,.52,0xe4f1da);
        continue;
      }
      const cone=new THREE.CylinderGeometry(.02,radius,1.85-tier*.17,12,2);
      const positions=cone.getAttribute('position');
      for(let i=0;i<positions.count;i++) {
        const a=Math.atan2(positions.getZ(i),positions.getX(i));
        positions.setY(i,positions.getY(i)+Math.sin(a*5+variant+tier)*.18);
      }
      crown.add(cone,(_p,uv)=>uv.y>.75?profile.foliage[2]:uv.y<.2?profile.foliage[0]:profile.foliage[1],[0,y,0]);
      for(let branch=0;branch<6;branch++) {
        const a=branch*Math.PI/3+tier*.4;
        bark.tube([[0,y-.55,0],[Math.cos(a)*radius*.72,y-.65,Math.sin(a)*radius*.72]],
          [.055,.008],profile.bark[0],4,5);
      }
    }
  } else {
    const centers:Point[]=thorn?[[-.9,2.8,.1],[.8,3.1,-.3],[0,3.8,-.1],[-.55,3.4,.8],[.65,3.5,.7]]:
      [[-1.02,3.3,.15],[.94,3.55,-.15],[-.2,4.65,-.2],[-.6,4.05,-.85],[.6,4.3,.8],[-.6,3.85,.9],[.75,3.9,-.95]];
    centers.forEach(([x,y,z],i)=>{
      bark.tube([[0,1.65+i*.08,0],[x*.46,2.8,z*.5],[x,y-.15,z]],[.13,.075,.012],profile.bark[1],8,6);
      if (forestLook && (willow || silver || thorn)) {
        const phase=i*2.4+variant;
        oakFan(crown,[x,y,z],phase,thorn ? .92 : 1.2,false);
        for(let j=0;j<6;j++) {
          const a=phase+j*2.4;
          const spread=willow ? .67 : .4;
          const base:Point=[x+spread*Math.sin(a),y+.12,z+spread*Math.cos(a)];
          if (willow) bough(crown,base,a,2.73,1.48+.38*Math.cos(a*3),.59,0xb3cabc);
          else bough(crown,base,a,thorn ? 1.84 : .9+.5*Math.cos(a),
            thorn ? .85 : 1.07,thorn ? .93 : 1.16,j%2 ? 0xc7d0ab : 0xfafadf);
        }
        return;
      }
      if (theme === 'elaris' || (hollowLandscape && theme==='meadow')) {
        const phase = i * 2.4 + variant;
        oakFan(crown, [x,y,z], phase, 1.19, false);
        oakFan(crown, [x + Math.cos(phase)*.72,y-.43,z + Math.sin(phase)*.72], phase+.9, .72, false);
        return;
      }
      const geometry=new THREE.IcosahedronGeometry(1,2),positions=geometry.getAttribute('position');
      for(let vertex=0;vertex<positions.count;vertex++) {
        const px=positions.getX(vertex),py=positions.getY(vertex),pz=positions.getZ(vertex);
        const noise=1+Math.sin(px*9+variant)*Math.sin(py*8+pz*11+i)*.145;
        positions.setXYZ(vertex,px*noise,py*noise,pz*noise);
      }
      crown.add(geometry,p=>{
        const exposure = p.y + (y - 3.85) * .31 - p.x * .21;
        return exposure > .48 ? profile.foliage[2] : exposure < -.18 ? profile.foliage[0] : profile.foliage[1];
      },
        [x,y,z],[willow?1.15:1.05,willow?.67:.80+.14*((i+variant)%3),1.08],[0,i*1.7,0]);
      for(let spray=0;spray<(willow?4:2);spray++) {
        const a=spray*2.4+i,px=x+Math.cos(a),pz=z+Math.sin(a),py=y+.1;
        if(willow)crown.leaf([px,py,pz],[px+Math.cos(a)*.12,py-1.3-(i%2)*.25,pz+Math.sin(a)*.15],.11,
          (_p,uv)=>uv.y>.6?profile.foliage[2]:profile.foliage[1],.12);
        else crown.leaf([px,py,pz],[px+Math.cos(a)*.34,py+.19,pz+Math.sin(a)*.34],.11,
          i%2?profile.foliage[1]:profile.foliage[2],.035);
      }
    });
  }
  const trunk=bark.finish(root,'regional.tree-bark',.97);
  const foliage=crown.finish(root,'regional.tree-foliage',.97);
  (foliage.material as THREE.MeshStandardMaterial).emissive.setHex(profile.foliage[1]);
  (foliage.material as THREE.MeshStandardMaterial).emissiveIntensity=.12;
  if (forestLook && (theme!=='meadow' || hollowLandscape)) {
    finishTree(trunk, foliage, theme);
  }
  root.scale.set(1,height,1);root.userData.theme=theme;root.userData.treeStyle=profile.tree;
  return root;
}

function finishTree(trunk: THREE.Mesh, foliage: THREE.Mesh, theme: AreaThemeId) {
  const profile = REGIONAL_ART[theme];
  dressOak(trunk, foliage, profile.tree === 'fir');
  if (profile.tree === 'oak') return;
  const leaves = foliage.material as THREE.MeshStandardMaterial;
  leaves.emissive.setHex(profile.foliage[2]);
  leaves.emissiveIntensity = .45;
  if (profile.tree === 'silverwood' || profile.tree === 'willow') leaves.color.setRGB(.54,.89,1.86);
  if (profile.tree === 'thorn') leaves.color.setRGB(1.12,.78,.62);
}
