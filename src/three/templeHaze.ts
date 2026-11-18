import type { MeshStandardMaterial } from 'three';

/** Soft cloud edges with the existing surface shader: no particles or volume pass. */
export function softenTempleHaze(material:MeshStandardMaterial):void {
  material.transparent=true;
  material.depthWrite=false;
  material.forceSinglePass=true;
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      `diffuseColor.a *= smoothstep(0.0, 0.72, abs(dot(normalize(normal), normalize(vViewPosition))));
       #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'elaris-temple-soft-haze-v1';
}
