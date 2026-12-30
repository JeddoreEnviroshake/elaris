import * as THREE from 'three';
import { Sculpt, type Pigment, type Point } from './characterSculpt';

const finishes = { leather: 0, skin: 1, finger: 2, nail: 3, steel: 4, brass: 5, cloth: 6, silk: 7 };
export type HandFinish = keyof typeof finishes;

/** Keep the surface id constant per triangle so even the articulated plates
 * and the leather beneath them can be drawn as one mesh. */
export class HandSculpt extends Sculpt {
  finishId: HandFinish = 'leather';

  override add(geometry: THREE.BufferGeometry, pigment: Pigment, position?: Point, scale?: Point, rotation?: Point): this {
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('handFinish', new THREE.BufferAttribute(new Uint8Array(count).fill(finishes[this.finishId]), 1));
    return super.add(geometry, pigment, position, scale, rotation);
  }

  override finish(parent: THREE.Group, name: string, roughness=.76): THREE.Mesh {
    const mesh = super.finish(parent,name,roughness);
    const material = mesh.material as THREE.MeshStandardMaterial;
    material.customProgramCacheKey = () => 'elaris-hand-surfaces-v2';
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float handFinish; varying vec4 vHand; varying vec2 vDigit;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHand = vec4(position,handFinish); vDigit = uv;');
      shader.fragmentShader = handNoise + shader.fragmentShader
        .replace('#include <color_fragment>', pigment)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = handRough;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = metalPlate ? 0.68 : 0.0;')
        .replace('#include <opaque_fragment>', highlights);
    };
    return mesh;
  }
}

// Object coordinates keep all surface detail attached to the moving hand.
const handNoise = `
varying vec4 vHand;
varying vec2 vDigit;
float handHash(vec2 p) {
  vec3 a = fract(p.xyx * vec3(.1031,.1030,.0973));
  a += dot(a, a.yzx + 33.33);
  return fract((a.x + a.y) * a.z);
}
float handNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(handHash(i),handHash(i+vec2(1.,0.)),f.x),
    mix(handHash(i+vec2(0.,1.)),handHash(i+vec2(1.)),f.x),f.y);
}
`;

const pigment = `#include <color_fragment>
  float finishId = floor(vHand.w+.5);
  bool metalPlate = finishId==4. || finishId==5.;
  bool skin = finishId>=1. && finishId<=3.;
  vec2 st = vHand.xy + vHand.z*vec2(.44,-.28);
  float grain = handNoise(st*760.)-.5;
  float wear = handNoise(st*89.)-.5;
  float fine = 1.-smoothstep(.65,2.,length(fwidth(st*650.)));
  float handRough = .72;
  if (skin) {
    diffuseColor.rgb *= 1.+grain*.19*fine+wear*.14;
    handRough = .57+grain*.11;
    if (finishId==1.) {
      // Faint vascular colour below the skin, fading at the edges of the hand.
      vec2 q=vHand.xy;
      float line=q.x+.0035*sin(q.y*116.)+.002*wear;
      float veins=min(abs(line+.017-.17*q.y),abs(line-.009+.28*q.y));
      float reach=smoothstep(-.084,-.055,q.y)*(1.-smoothstep(-.023,.021,q.y));
      float dorsal=smoothstep(.009,.027,vHand.z)*reach;
      diffuseColor.rgb*=mix(vec3(1.),vec3(.82,.97,.97),dorsal*(1.-smoothstep(.0002,.0038,veins)));
    } else {
      float t=vDigit.x+.013*sin(12.*vDigit.y)+.016*wear+.006*grain;
      float joint=min(abs(t-.44),abs(t-.716));
      float fold=min(joint,abs(joint-.027));
      float shade=(1.-smoothstep(.001,.012,fold))*(.6+.45*wear);
      diffuseColor.rgb *= mix(vec3(1.),vec3(.80,.63,.55),shade*fine);
    }
    if (finishId==3.) {
      vec2 nail=vec2((1.-vDigit.y)/.29, (vDigit.x-.862)/.083);
      float border=max(0.,nail.x)+pow(abs(nail.y),4.);
      float plate=1.-smoothstep(.84,1.06,border);
      float tip=smoothstep(.77,.91,nail.y);
      vec3 bed=diffuseColor.rgb*vec3(1.08,1.18,1.24)+vec3(.03,.018,.017);
      diffuseColor.rgb*=1.-.24*(1.-smoothstep(.06,.38,abs(border-1.)));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(bed,vec3(.83,.64,.49),tip*.75),plate);
      handRough=mix(handRough,.36,plate);
    }
  } else if (metalPlate) {
    float score = handNoise(st*vec2(91.,1280.)+st.x*230.);
    float scratches = smoothstep(.73,.96,score)*fine;
    diffuseColor.rgb *= 1.+.26*wear+.16*grain+.47*scratches;
    handRough = .34+.14*wear+.1*grain+.23*scratches;
  } else if (finishId>=6.) {
    vec2 weave=st*vec2(2210.,2470.);
    diffuseColor.rgb *= 1.+wear*.16+fine*(.11*sin(weave.x)*sin(weave.y)+.14*grain);
    handRough = finishId==7. ? .45 : .89;
  } else {
    float pores=handNoise(st*407.+wear*.7);
    diffuseColor.rgb *= 1.+.26*wear+.24*grain*fine-.24*smoothstep(.67,.95,pores);
    handRough=.63+.16*grain;
  }
`;

// The foreground has no environment probe. Use the same oriented sky,
// ground and sun as the held tools, including interior and night lighting.
const highlights = `
  vec3 eye = normalize(vViewPosition);
  float rim = pow(1.-clamp(dot(normal,eye),0.,1.),3.);
  if (metalPlate) {
    vec3 ray=reflect(-eye,normal);
    vec3 tint=mix(normalize(diffuseColor.rgb+vec3(.002)),vec3(1.),.22);
    #if NUM_HEMI_LIGHTS > 0
      float h=dot(ray,hemisphereLights[0].direction)+grain*.065+wear*.08;
      float sky=smoothstep(-.08,.13,h);
      vec3 light=mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,sky);
      float strip=smoothstep(.14,.32,h)*(1.-smoothstep(.32,.66,h));
      outgoingLight += light*tint*(.045+.135*sky+.22*strip+.23*rim)*(.75+wear*.24);
    #endif
    #if NUM_DIR_LIGHTS > 0
      float glint=max(0.,dot(ray,directionalLights[0].direction));
      outgoingLight += tint*directionalLights[0].color*pow(glint,28.)*.18;
    #endif
  } else if (skin) {
    outgoingLight *= vec3(1.0,.97,.96)+vec3(.48,.16,.07)*rim;
    #if NUM_DIR_LIGHTS > 0
      outgoingLight+=diffuseColor.rgb*vec3(.12,.056,.042)*directionalLights[0].color*
        smoothstep(-.64,.18,dot(normal,directionalLights[0].direction));
    #endif
  }
  #include <opaque_fragment>
`;
