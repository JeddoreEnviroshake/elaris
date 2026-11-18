import * as THREE from 'three';
import type { TileRect } from '../content/templeParts';

/** Local, bounded haze. Clear-air circles are cut out of the shader, not obscured. */
export function createTempleFogVolume(rect:TileRect,cleanRings:readonly {x:number;y:number;r:number}[]=[]):THREE.Mesh {
  const material=new THREE.MeshStandardMaterial({color:0x9eb080,roughness:1,transparent:true,
    opacity:.24,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true});
  const clock={value:0};material.userData.templeFogClock=clock;
  const safe=Array.from({length:3},(_,i)=>{
    const ring=cleanRings[i];return ring?new THREE.Vector4(ring.x+.5,ring.y+.5,ring.r,1):new THREE.Vector4();
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.uTempleFogTime=clock;shader.uniforms.uTempleFogSafe={value:safe};
    shader.vertexShader=`varying vec3 vTempleFogWorld;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvTempleFogWorld=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader=`varying vec3 vTempleFogWorld; uniform float uTempleFogTime; uniform vec4 uTempleFogSafe[3];\n${shader.fragmentShader}`
      .replace('#include <opaque_fragment>',`
        for(int i=0;i<3;i++) {
          if(uTempleFogSafe[i].w>.5 && distance(vTempleFogWorld.xz,uTempleFogSafe[i].xy)<uTempleFogSafe[i].z)discard;
        }
        float wisps=sin(vTempleFogWorld.x*.7+vTempleFogWorld.z*.43+uTempleFogTime*.13)
          *sin(vTempleFogWorld.z*1.3-vTempleFogWorld.x*.21-uTempleFogTime*.1);
        diffuseColor.a *= (.64+.36*wisps)*(1.-smoothstep(.35,1.6,vTempleFogWorld.y));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'elaris-earth-fog-safe-circles-v1';
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(rect.w,1.6,rect.h),material);
  mesh.name='earth.fog-volume';mesh.position.set(rect.x+rect.w/2,.8,rect.y+rect.h/2);
  return mesh;
}
export function updateTempleFogVolume(mesh:THREE.Mesh,tick:number,reducedMotion:boolean):void {
  const material=mesh.material as THREE.MeshStandardMaterial;
  const clock=material.userData.templeFogClock as {value:number};clock.value=reducedMotion?0:tick/60;
}
