import { acquire } from './gateSurfaces';
import * as THREE from 'three';
import stoneUrl from './kingdomStone.png';
import { TICKS_PER_SECOND } from '../config/balance';

// Work in tile coordinates for masonry, joint coordinates for moving stone.
// This keeps the grain continuous over tile instances and attached to the boss.
const stoneVertex = `
#include <project_vertex>
vec4 rock = vec4(transformed,1.);
#ifdef USE_INSTANCING
  rock = instanceMatrix * rock;
#endif
vKingdom = (modelMatrix * rock).xyz;
vec3 axis = abs(normal);
#ifdef USE_INSTANCING
  axis = abs(mat3(instanceMatrix)*normal);
#endif
vec2 cut = axis.y > max(axis.x,axis.z) ? rock.xz : axis.x > axis.z ? rock.zy : rock.xy;
vMapUv = cut;
`;

// Keep the photo UV continuous for mip selection across staggered joints.
// One filtered sample supplies pigment, relief and surface wear.
const stoneFinish = `
vec3 scan = texture2D(map,vMapUv*.39).rgb;
float grain = clamp(dot(scan,vec3(.26,.61,.13))*6.4,.16,2.1);
float detail = 1.-smoothstep(9.,30.,length(vViewPosition));
float wear = mix(1.,grain,.82*detail+.18);
float reliefHeight = wear*.008;
#if defined(KINGDOM_WALL) || defined(KINGDOM_FLOOR)
  vec2 stoneSize = vec2(1.);
  #ifdef KINGDOM_WALL
    stoneSize = vec2(1.32,.5);
  #endif
  vec2 cell = vMapUv/stoneSize;
  #ifdef KINGDOM_WALL
    cell.x += .5*mod(floor(cell.y),2.);
  #endif
  vec2 edge = (.5-abs(fract(cell)-.5))*stoneSize;
  float joint = min(edge.x,edge.y)+.009*(grain-1.);
  float pixel = min(.09,max(fwidth(vMapUv.x),fwidth(vMapUv.y)));
  float face = smoothstep(.004-.5*pixel,.032+.5*pixel,joint);
  float block = fract(dot(floor(cell),vec2(.38197,.72361)));
  wear *= mix(1.,(.83+.33*block)*(.23+.77*face),detail*(1.-smoothstep(.025,.09,pixel)));
  reliefHeight += .016*face*detail;
  #ifdef KINGDOM_WALL
    wear *= mix(.42,1.,smoothstep(.0,1.1,vKingdom.y+.21*(grain-1.)));
  #endif
#endif
diffuseColor.rgb *= wear*chamberLight(vKingdom)*mix(vec3(1.),scan*5.,.19);
`;

// Derivatives replace the three extra texture reads of a bump map.
const stoneRelief = `
#include <normal_fragment_maps>
vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
vec3 rx = cross(dy,normal), ry = cross(normal,dx);
float jacobian = dot(dx,rx);
vec3 slope = rx*dFdx(reliefHeight)+ry*dFdy(reliefHeight);
normal = normalize(normal-sign(jacobian)*slope/max(abs(jacobian),.000001));
`;
const lightField = `
varying vec3 vKingdom;
uniform vec2 kingdomPower;
uniform vec3 faultLight;
float pool(vec3 delta, float radius) {
  float a = max(0.,1. - dot(delta,delta)/(radius*radius));
  return a*a;
}
vec3 chamberLight(vec3 p) {
  vec3 q = p - vec3(80.5,0.,84.);
  float wall = abs(q.x);
  float windows = pool(vec3(mod(p.x-54.1,2.4)-1.2,p.y-5.2,p.z-86.6),3.8)
    * (1.-smoothstep(6.,9.,abs(p.x-61.)));
  float amber = pool(vec3(abs(p.x-61.5)-4.,p.y-2.,p.z-77.8),4.)
    + pool(p-vec3(98.,2.,87.7),4.8) + pool(p-vec3(41.5,1.,91.5),7.)
    + windows*(.48+kingdomPower.x);
  float jade = pool(q-vec3(0.,1.,6.5),5.) + pool(vec3(wall-4.7,q.y-4.8,q.z-.9),3.3)
    + kingdomPower.x * pool(vec3(wall-2.7,q.y-2.8,q.z+5.),6.);
  float peace = kingdomPower.y * pool(p-vec3(80.5,2.,38.),18.);
  amber += .72*pool(vec3(wall-2.,q.y-1.75,q.z-.55),2.65);
  jade += .55*pool(vec3(wall-4.7,q.y-4.8,q.z+57.),3.8);
  float light = .53 + .68 * smoothstep(-.45,.65,sin(p.x*.67+p.z*.54)+.55*cos(p.z*1.42-p.y));
  float fault = pool(p-faultLight,3.15);
  return vec3(light) + vec3(5.,1.25,.18)*fault + vec3(3.7,1.28,.32)*amber + vec3(.12,1.62,1.56)*jade
    + vec3(1.9,1.62,.67)*peace;
}
`;

const stoneNames = /^(temple\.shell\.(floor|walls)|kingdom\.(terraces|households|inlay|lift-and-rails|stair-stone|strata)|deep\.carvings|pillar\.(shaft|rubble)|warden\.(ancient-stone|carved-mask|arm-|leg-|plate|rest|debris)|mana-well\.(carved|fittings)|bramble\.carved|stone-boots|guardian|maul)/;

export class KingdomLighting {
  private readonly power = {value:new THREE.Vector2()};
  private readonly fault = {value:new THREE.Vector3(0,-100,0)};
  private readonly targets: THREE.Mesh[] = [];
  private lastTick?: number;
  private readonly beams: THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>[] = [];

  constructor(root: THREE.Group) {
    const map = typeof document === 'undefined' ? new THREE.Texture() : acquire('rock_face_03_diff',512);
    let ember: THREE.Texture | undefined;
    const kit = /^(plate\.moving-stone|pressure-plate|attunement-shrine|cracked-wall|root-barrier|floor)\.(carved|fittings)/;
    root.traverse(mesh => {
      if (!(mesh instanceof THREE.Mesh)) return;
      if (mesh.name.startsWith('kingdom.shaft.')) this.beams.push(mesh as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>);
      if (mesh.name==='pillar.vein.carved' || mesh.name==='warden.core.carved') {
        this.targets.push(mesh);
        const hot = mesh.material as THREE.MeshStandardMaterial;
        ember ??= typeof document === 'undefined' ? new THREE.Texture() : new THREE.TextureLoader().load(stoneUrl);
        hot.map = ember;
        hot.customProgramCacheKey = () => 'kingdom-ember';
        hot.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
            float heat = smoothstep(.48,.94,texture2D(map,vMapUv).r);
            totalEmissiveRadiance *= mix(vec3(.31,.11,.04),vec3(2.4,3.6,1.9),heat);
          `);
        };
        return;
      }
      if (!stoneNames.test(mesh.name) && !kit.test(mesh.name) && mesh.parent?.name !== 'underground.vault' && !mesh.parent?.userData.platform) return;
      const mat = mesh.material;
      if (!(mat instanceof THREE.MeshStandardMaterial) || mat.map) return;
      if (mat.emissive.getHex() && mesh.name !== 'kingdom.ceiling') return;
      mat.map = map;
      // PerformanceScene forwards the hook and cache key to Lambert, but
      // does not copy Standard material defines.
      const course = mesh.name === 'temple.shell.floor' ? 'KINGDOM_FLOOR'
        : mesh.name === 'temple.shell.walls' ? 'KINGDOM_WALL' : '';
      mat.roughness = mat.metalness ? .5 : .77;
      mat.customProgramCacheKey = () => 'kingdom-mineral:'+course;
      mat.onBeforeCompile = shader => {
        shader.uniforms.kingdomPower = this.power;
        shader.uniforms.faultLight = this.fault;
        shader.vertexShader = 'varying vec3 vKingdom;\n' + shader.vertexShader.replace('#include <project_vertex>',stoneVertex);
        shader.fragmentShader = (course ? '#define '+course+'\n' : '') + lightField + shader.fragmentShader
          .replace('#include <map_fragment>',stoneFinish)
          .replace('#include <normal_fragment_maps>',stoneRelief)
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            roughnessFactor = clamp(roughnessFactor + .24*(wear-1.),.32,.98);
          `);
      };
    });
  }

  update(tick:number, powered:boolean, won:boolean, reduced:boolean) {
    // Restored saves open fully lit. Only live changes fade in.
    const step = this.lastTick === undefined || reduced ? 1 :
      THREE.MathUtils.clamp((tick-this.lastTick)/(2*TICKS_PER_SECOND),0,1);
    this.lastTick=tick;
    const p=this.power.value;
    p.x=powered ? Math.min(1,p.x+step*2) : 0;
    p.y=won ? Math.min(1,p.y+step) : 0;
    // The encounter exposes one target at a time. Its spill follows the
    // active crystal, without an extra light pass or a shadow cube.
    this.fault.value.set(0,-100,0);
    for(const target of this.targets) {
      if (won || !target.visible || !target.parent?.visible) continue;
      target.getWorldPosition(this.fault.value);
      this.fault.value.y += .65;
      break;
    }
    for(const beam of this.beams) {
      const arena=beam.name==='kingdom.shaft.arena';
      beam.material.opacity=arena ? .045+.26*p.y : .12+.09*p.x;
      if(arena) beam.material.color.setRGB(.37+p.y*.63,.65+p.y*.23,1-p.y*.49);
    }
    return p.x;
  }
}
