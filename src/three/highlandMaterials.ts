import * as THREE from 'three';
import type { HighlandFormationKind } from '../content/highlandFormations';
import type { HighlandGeology } from '../content/regionalHighlands';

const pigments: Record<HighlandFormationKind, { rock: number; seam: number; cap: number; frequency: number }> = {
  'slate-ridge': { rock: 0x65747d, seam: 0x343e4b, cap: 0x74837a, frequency: 5.5 },
  'limestone-mesa': { rock: 0xc3bda1, seam: 0x8d846c, cap: 0x9b9f78, frequency: 2.8 },
  'rust-crags': { rock: 0x926450, seam: 0xd49b59, cap: 0x827460, frequency: 4.1 },
};

/** Shared per formation type within a world slot: no extra lights, textures or
 * passes. Height bands and tilted mineral seams stay anchored to the rock. */
export function highlandMaterials(kind: HighlandFormationKind, geology: HighlandGeology = 'mixed'): { rock: THREE.MeshStandardMaterial; cap: THREE.MeshStandardMaterial } {
  const palette = pigments[kind];
  const tints = { mixed: palette.rock, slate: 0x75828d, chalk: 0xc8c0a2, ironstone: 0x9a6651, basalt: 0x414b50 };
  const color = new THREE.Color(palette.rock).lerp(new THREE.Color(tints[geology]), geology === 'mixed' ? 0 : geology === 'basalt' ? .46 : .28);
  const rock = new THREE.MeshStandardMaterial({ color, roughness: 1, vertexColors: true });
  const seam = new THREE.Color(palette.seam).toArray().join(',');
  rock.onBeforeCompile = shader => {
    shader.vertexShader = `varying vec3 vHighlandPosition;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHighlandPosition=position;');
    shader.fragmentShader = `varying vec3 vHighlandPosition;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 hp=vHighlandPosition;
        float band=sin(hp.y*${palette.frequency.toFixed(1)}+sin(hp.x*.31+hp.z*.27)*.6);
        diffuseColor.rgb*=.88+.12*smoothstep(-.8,.5,band);
        float fracture=abs(sin(hp.x*.53+hp.z*.37+hp.y*${kind === 'rust-crags' ? '1.8' : '.28'}${kind === 'slate-ridge' ? '+sin(hp.z*.8)*.6+sin(hp.x*.27+hp.y*.8)' : ''}));
        float mineral=(1.-smoothstep(.04,.13,fracture))*${kind === 'slate-ridge' ? '.24*smoothstep(-.35,.5,sin(hp.x*.21-hp.z*.6+hp.y*.4))' : kind === 'limestone-mesa' ? '.12' : '.27*smoothstep(-.2,.5,sin(hp.x*.71-hp.z*.34+hp.y*.8))'};
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${seam}),mineral);
        float moss=(1.-smoothstep(.15,1.5,hp.y))*(.5+.5*sin(hp.x*.7+hp.z*.9));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.27,.17),moss*.32);
      `);
  };
  rock.customProgramCacheKey = () => `highland-rock-${kind}-${geology}-v4`;
  rock.name = `highland.${kind}.rock`;
  const cap = new THREE.MeshStandardMaterial({ color: palette.cap, roughness: 1 });
  cap.name = `highland.${kind}.cap`;
  return { rock, cap };
}
