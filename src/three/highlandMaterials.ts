import * as THREE from 'three';
import { rockyTerrainScans } from './riverLandscape';
import type { HighlandFormationKind } from '../content/highlandFormations';
import type { HighlandGeology } from '../content/regionalHighlands';

const pigments: Record<HighlandFormationKind, { rock: number; seam: number; cap: number; frequency: number }> = {
  'slate-ridge': { rock: 0x65747d, seam: 0x343e4b, cap: 0x74837a, frequency: 5.5 },
  'limestone-mesa': { rock: 0xc3bda1, seam: 0x8d846c, cap: 0x9b9f78, frequency: 2.8 },
  'rust-crags': { rock: 0x926450, seam: 0xd49b59, cap: 0x827460, frequency: 4.1 },
};

/** Shared per formation type within a world slot. */
export function highlandMaterials(kind: HighlandFormationKind, geology: HighlandGeology = 'mixed'): { rock: THREE.MeshStandardMaterial; cap: THREE.MeshStandardMaterial } {
  const palette = pigments[kind];
  const tints = { mixed: palette.rock, slate: 0x75828d, chalk: 0xc8c0a2, ironstone: 0x9a6651, basalt: 0x414b50 };
  const color = new THREE.Color(palette.rock).lerp(new THREE.Color(tints[geology]), geology === 'mixed' ? 0 : geology === 'basalt' ? .46 : .28);
  const rock = new THREE.MeshStandardMaterial({ color, roughness: 1, vertexColors: true });
  weatherStone(rock, palette.seam, palette.frequency);
  rock.name = `highland.${kind}.rock`;
  const cap = new THREE.MeshStandardMaterial({ color: palette.cap, roughness: 1 });
  cap.name = `highland.${kind}.cap`;
  return { rock, cap };
}

// Derive lighting from the bent surface. Project the same scan on all three
// axes so steep cuts retain detail and the trail stays continuous across facets.
export function weatherStone(rock: THREE.MeshStandardMaterial, seam: number, frequency: number) {
  rock.flatShading = true;
  rock.customProgramCacheKey = () => `weathered-rock-${seam}-${frequency}`;
  rock.onBeforeCompile = shader => {
    const { colour, normal } = rockyTerrainScans();
    shader.uniforms.uScree = { value: colour.map };
    shader.uniforms.uScreeN = { value: normal.map };
    shader.uniforms.uScreeReady = colour.ready;
    shader.uniforms.uScreeNReady = normal.ready;
    shader.vertexShader = `varying vec3 vStone;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStone=position;');
    shader.fragmentShader = `
      varying vec3 vStone;
      uniform sampler2D uScree, uScreeN;
      uniform float uScreeReady, uScreeNReady;
      ${shader.fragmentShader}`.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 face = normal * mat3(viewMatrix);
      vec3 w = face * face;
      w *= w;
      w /= max(.001, w.x+w.y+w.z);
      vec3 q = vStone * vec3(.23,.34,.23);
      vec3 chip = texture2D(uScree,q.zy).rgb*w.x + texture2D(uScree,q.xz).rgb*w.y
                + texture2D(uScree,q.xy).rgb*w.z;
      float grit = mix(1.,clamp(dot(chip,vec3(1.45,3.2,.85)),.32,1.85),uScreeReady);
      float strata = vStone.y*${frequency.toFixed(1)} + dot(vStone.xz,vec2(.42,-.24))
                   + .82*sin(q.x+q.z*1.7) + .47*grit;
      float seam = smoothstep(.66,1.,sin(strata));
      vec3 stone = mix(diffuseColor.rgb,vec3(${new THREE.Color(seam).toArray().join(',')}),seam*.20);
      float moss = (1.-smoothstep(.0,1.65,vStone.y+.44*(grit-1.))) * (.32+.58*max(face.y,0.));
      diffuseColor.rgb = mix(stone,vec3(.135,.162,.094),moss)*mix(.38,grit,.79);
      vec2 nx = texture2D(uScreeN,q.zy).xy*2.-1.;
      vec2 ny = texture2D(uScreeN,q.xz).xy*2.-1.;
      vec2 nz = texture2D(uScreeN,q.xy).xy*2.-1.;
      vec3 detail = vec3(0.,nx.yx)*w.x + vec3(ny.x,0.,ny.y)*w.y + vec3(nz,0.)*w.z;
      normal = normalize(normal + mat3(viewMatrix)*detail*.78*uScreeNReady);
    `);
  };
}
