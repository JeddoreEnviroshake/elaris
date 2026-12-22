import * as THREE from 'three';
import type { Sculpt, Point } from './characterSculpt';
import type { CraftGeometry } from './craftGeometry';
import { acquire } from './gateSurfaces';

const basalt = 0x354348, shadow = 0x172628, shale = 0x5b6965, limestone = 0xaba18a;
const gold = 0xd59a49, bronze = 0x936137, jade = 0x48ffcb, amber = 0xffaf42;
const upright: Point = [0,0,0];

// Keep the gateway, cliff reliefs and undercroft in the existing shell batches.
// Local +Z faces the arriving player. The temple root turns the entire kit north.
export function carveEarthGate(c: CraftGeometry, light: Sculpt, z: number) {
  const crystal = (p:Point,scale:Point,color=jade) => light.add(new THREE.OctahedronGeometry(),color,p,scale);
  for(const side of [-1,1]) {
    const x = side*10.25;
    // Stepped headdress and deeply set eyes echo the two masks in Crown Court.
    c.box([x,5.7,z+.53],[6.3,11.5,.45],basalt);
    c.box([x,6.4,z+.84],[4.45,6.45,.64],0x797d70);
    for (let i=-4;i<=4;i++) {
      const h=3.05-Math.abs(i)*.46;
      c.box([x+i*.69,9.53+h/2,z+.67],[.65,h,1.58],i%2?basalt:shale);
      c.box([x+i*.69,9.49+h,z+.7],[.68,.11,1.69],gold);
    }
    for (const d of [-1,1]) {
      c.box([x+d*1.07,7.25,z+1.21],[1.91,.94,.28],shadow,[0,0,d*.17]);
      c.box([x+d*1.13,7.89,z+1.39],[2.29,.68,1.08],limestone,[0,0,d*.26]);
      light.add(new THREE.BoxGeometry(1.25,.16,.15),jade,[x+d*1.08,7.19,z+1.39],[1,1,1],[0,0,d*.17]);
      for(let i=0;i<4;i++) c.box([x+d*(1.32+i*.16),6.61-i*.4,z+1.28],
        [1.38,.34,.63],i%2?shale:basalt,[0,0,d*.39]);
      c.box([x+d*2.64,6.15,z+1.07],[.54,6.32,.81],bronze);
      c.box([x+d*2.64,6.15,z+1.5],[.17,6.05,.12],gold);
      c.ring([x+d*2.64,3.28,z+1.52],.4,.094,gold,upright);
    }
    const nose = new THREE.CylinderGeometry(.21,.62,2.48,4).toNonIndexed();
    nose.computeVertexNormals();
    c.add(nose,limestone,[x,6.76,z+1.54]);
    for(let i=-3;i<=3;i++) {
      const h=3.18-Math.abs(i)*.39;
      c.box([x+i*.53,5.58-h/2,z+1.22],[.48,h,.78],i%2?shale:basalt);
      c.box([x+i*.53,5.77-h,z+1.22],[.51,.13,.82],gold);
    }
    c.box([x,9.43,z+1.26],[6.6,.52,1.2],bronze);
    c.box([x,9.65,z+1.28],[6.7,.11,1.3],gold);
    c.box([x,9.45,z+1.83],[1.42,1.42,.38],shadow,[0,0,Math.PI/4]);
    crystal([x,9.45,z+2.08],[.45,.75,.38]);
    for(const y of [.27,.89,1.39]) c.box([x,y,z+.58],[6.6,.48,1.24-y*.25],y===.89?basalt:shale);

    // Keep the four working sockets and the tree glyph exposed.
    const jamb=side*4.6;
    for(const y of [.23,.69,1.38,5.12,8.46,9.64]) {
      c.box([jamb,y,z],[2.79,.24,3.95],basalt);
      c.box([jamb,y+.15,z],[2.8,.056,4],gold);
    }
    for(const d of [-1,1]) {
      c.box([jamb+d*1.12,4.92,z+1.8],[.26,7.51,.32],basalt);
      c.box([jamb+d*1.12,4.92,z+1.97],[.05,7.56,.05],bronze);
    }
    // Tapered roots, moss and broken rock stay along the returns.
    for(let i=0;i<5;i++) {
      const a=side*(14+i*.58);
      const bend = Math.sin(i*4.2+side), fork=a+side*bend;
      const joint:Point=[fork,7.3+bend,z+1.25];
      c.body.tube([[a-side*2,11.13,z-4],[a,11.1,z-.38],[a+side*.6,10,z+.87],
        joint,[a-side*.55,4.2+i*.63,z+.81],[a+side*bend,1.8+i*.87,z+.56]],
        [.43,.39,.32,.21,.11,.015],i%2?0x59402b:0x49372a,28);
      c.body.tube([joint,[fork+side*.42,6.67+bend,z+1.14],
        [fork+side*.58,5.34+bend,z+.88],[fork+side*.88,4.4+bend,z+.52]],
        [.13,.08,.05,.006],0x59402b,16,4);
    }
    // Short, overlapping sprays on the ledges and in the base rubble.
    for(let i=0;i<28;i++) {
      const high = i%2===0;
      const a=side*(high ? 13.35+i*.12 : 6.84+i*.33);
      const y=high ? 10.27+.42*Math.cos(i) : .07;
      const depth=z+(high?1.22:1.35);
      for(let j=-3;j<=3;j++) {
        const length=.38+.21*Math.sin(i*7+j);
        const angle=j*.48+Math.sin(i)*.32;
        c.add(new THREE.OctahedronGeometry(),j%2?0x48622d:0x809345,
          [a+Math.sin(angle)*length*.77,y+(high?-1:1)*Math.cos(angle)*length*.72,depth+.09*j],
          [.105,length,.041],[.33*Math.sin(i+j),i*.81,high?angle:-angle]);
      }
    }
    for(let i=0;i<24;i++) {
      const a=side*(13.57+i%6*.58), y=11.02-Math.floor(i/6)*.33;
      c.add(new THREE.DodecahedronGeometry(),i%3?0x48572b:0x76853e,
        [a,y+.32*Math.sin(i*8),z+.8],[.71,.3,.61],[0,i,.22]);
      if(i<12) c.add(new THREE.DodecahedronGeometry(),i%2?basalt:shale,
        [a,.13,z+.48],[.66,.41+i%4*.39,.59],[.4,i,.24]);
    }
  }
  // Split sun, stepped parapet and radiating stone arch over the real opening.
  c.add(new THREE.CylinderGeometry(4.64,4.64,1.32,36,1,false,-Math.PI/2,Math.PI),
    shadow,[0,10.71,z+.84],[1,1,1],[-Math.PI/2,0,0]);
  for(let i=-9;i<=9;i++) {
    const a=i*Math.PI/19;
    const at=(r:number,d:number):Point=>[Math.sin(a)*r,10.74+Math.cos(a)*r,z+d];
    c.box(at(4.23,1.17),[.66,1.03,1.74],i%2?shale:limestone,[0,0,-a]);
    c.box(at(4.63,2.07),[.71,.086,.09],gold,[0,0,-a]);
    c.box(at(2.67,1.56),[.092,1.76,.14],bronze,[0,0,-a]);
  }
  c.ring([0,11.21,z+2.36],1.28,.13,gold,upright);
  c.box([0,11.21,z+2.14],[1.96,1.96,.36],basalt,[0,0,Math.PI/4]);
  crystal([0,11.21,z+2.42],[.64,1.03,.51]);
  // Sheltered passage to the sealed rock face. No solid props in the aisle.
  c.box([0,9.9,z-7],[10.1,.75,11],basalt);
  c.box([0,.046,z-5.5],[9.99,.09,14.9],0x535956);
  c.box([0,4.69,z-11.39],[9.97,9.38,.5],0x111d21);
  for(const s of [-1,1]) {
    for(const depth of [3.3,6.8,10.3]) {
      const x=s*4.73;
      c.box([x,4.62,z-depth],[.56,9.27,.74],shale);
      for(const y of [.42,1.28,7.89,8.61]) c.box([x,y,z-depth],[.93,.28,1.13],bronze);
      c.box([s*3.68,8.57,z-depth],[2.93,.63,.74],shale,[0,0,-s*.68]);
      c.box([s*4.25,2.52,z-depth],[.41,1.67,.78],shadow);
      for(const y of [1.72,3.32]) c.box([s*4.2,y,z-depth],[.61,.13,.94],gold);
      crystal([s*4.01,2.57,z-depth],[.26,.65,.29],amber);
    }
    c.box([s*2.72,.101,z-.34],[.092,.026,21.37],gold);
    c.box([s*1.49,3.97,z-11.07],[2.92,7.81,.22],basalt);
    for(const y of [.49,1,6.93,7.47]) c.box([s*1.49,y,z-10.92],[2.87,.16,.19],bronze);
  }
  for(const r of [1.64,1.96,3.17]) c.ring([0,4.03,z-10.79],r,.082,gold,upright);
  for(let i=0;i<16;i++) {
    const a=i*Math.PI/8;
    c.box([Math.sin(a)*2.53,4.03+Math.cos(a)*2.53,z-10.82],[.17,.84,.2],bronze,[0,0,-a]);
  }
  crystal([0,4.03,z-10.76],[.86,1.43,.48]);
  for(const r of [1.68,1.89,2.45]) c.ring([0,.12,z],r,.041,gold);
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    c.box([Math.sin(a)*2.16,.119,z+Math.cos(a)*2.16],[.24,.032,.24],gold,[0,a+.785,0]);
  }
}

// Stable planar projection in temple space. The same sample drives pigment,
// mineral relief and erosion in both Standard and Performance mode.
export function weatherEarthGate(mesh: THREE.Mesh) {
  const mat = mesh.material as THREE.MeshStandardMaterial;
  mat.map = typeof document==='undefined' ? new THREE.Texture() : acquire('rock_face_03_diff',512);
  mat.roughness = .81;
  mat.customProgramCacheKey = ()=>'buried-kingdom-exterior';
  mat.onBeforeCompile = shader => {
    const coords = 'varying vec3 vGate;\n';
    shader.vertexShader = coords + shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vGate = position;
      vec3 axis = abs(normal);
      vMapUv = axis.y>max(axis.x,axis.z) ? position.xz : axis.x>axis.z ? position.zy : position.xy;
    `);
    shader.fragmentShader = coords + shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 scan = texture2D(map,vMapUv*.32).rgb;
      float grain = clamp(dot(scan,vec3(.26,.61,.13))*6.4,.17,2.);
      float nearGate = 1.-smoothstep(16.,48.,length(vViewPosition));
      float relief = .009*grain;
      float patina = mix(1.,grain,.52+.36*nearGate);
      vec3 p = vec3(abs(vGate.x),vGate.y,vGate.z);
      // Dress the large terrace faces and paving with staggered joints.
      float pixel = min(.11,max(fwidth(vMapUv.x),fwidth(vMapUv.y)));
      if (p.z<40.1 || (p.x>4.98 && p.z<52.55) || p.y<.095) {
        vec2 tile = vMapUv/vec2(1.82,1.2);
        tile.x += .5*mod(floor(tile.y),2.);
        vec2 edge = (.5-abs(fract(tile)-.5))*vec2(1.82,1.2);
        float face = smoothstep(.005-.5*pixel,.044+.5*pixel,min(edge.x,edge.y)+.015*(grain-1.));
        float variation = fract(dot(floor(tile),vec2(.376,.722)));
        patina *= mix(1.,(.76+.43*variation)*(.23+.77*face),nearGate);
        relief += face*.018*nearGate;
      }
      float moss = 1.-smoothstep(.0,1.58,p.y+1.18*(grain-.96));
      vec3 tint = mix(vec3(1.),vec3(.53,.69,.36),moss*smoothstep(2.8,5.,p.x));
      float shelter = (1.-smoothstep(4.95,5.1,p.x))*(1.-smoothstep(49.,54.,p.z))*smoothstep(39.,41.,p.z);
      vec3 spill = vec3(.08,.77,.6)*max(0.,1.-length(p-vec3(0.,4.,41.3))*.34);
      vec3 lantern = vec3(p.x-4.,p.y-2.57,mod(p.z-41.7+1.75,3.5)-1.75);
      spill += vec3(2.1,.75,.13)*max(0.,1.-dot(lantern,lantern)*.34);
      diffuseColor.rgb *= patina*tint*mix(vec3(1.),scan*5.,.23)*(vec3(1.-.68*shelter)+spill*shelter);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 rx = cross(dy,normal), ry = cross(normal,dx);
      float det = dot(dx,rx);
      normal = normalize(normal-sign(det)*(rx*dFdx(relief)+ry*dFdy(relief))/max(abs(det),.000001));
    `);
  };
}
