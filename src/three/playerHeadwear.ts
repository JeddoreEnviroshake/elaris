import * as THREE from 'three';
import type { EquipmentDefinition } from '../content/equipment';
import { Sculpt, surface } from './characterSculpt';

/** The opening narrows above the hairline. The last rings close over the crown. */
function hood(s: Sculpt, color: number, silk: boolean): void {
  // Height, half width, depth, opening half-angle and rearward offset.
  const rings = [
    [-.245,.31,.25,.53,.02], [-.218,.32,.26,.63,.02],
    [-.15,.30,.28,.91,.02], [-.025,.295,.30,1.02,.015],
    [.12,.292,.30,.94,.012], [.215,.259,.278,.72,.01],
    [.285,.20,.235,.44,.012], [.314,.17,.198,0,.012],
    [.356,.093,.12,0,.04], [silk ? .408 : .375,0,0,0,silk ? .125 : .075],
  ] as const;
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  const columns = 18;
  rings.forEach(([y, width, depth, gap, offset], row) => {
    for (let i = 0; i <= columns; i++) {
      const u = (i - columns / 2) / (columns / 2);
      // Two narrow columns at either edge form the binding in the same mesh.
      const t = i === 0 ? -1 : i === columns ? 1 : u * 1.08;
      const angle = Math.PI + t * (Math.PI - gap);
      const fold = Math.cos(5 * angle) * Math.max(0, .12 - y) * .052;
      vertices.push(Math.sin(angle) * (width + fold), y, Math.cos(angle) * (depth + fold) - offset);
      uv.push(Math.min(i, columns - i), row);
      if (!i || !row) continue;
      const k = row * (columns + 1) + i;
      indices.push(k-columns-2,k-columns-1,k, k-columns-2,k,k-1);
    }
  });
  const shadow = new THREE.Color(color).multiplyScalar(.48).getHex();
  const trim = silk ? 0xd3f6f5 : 0xe3c985;
  s.add(surface(vertices, uv, indices), (_, p) => {
    if (p.y === 0 || (p.x === 0 && p.y <= 7)) return trim;
    if (p.y === 1 || (p.x === 1 && p.y <= 7)) return shadow;
    if (silk && p.y === 3 && p.x % 2 === 0) return 0x81d9dc;
    return color;
  });
  if (silk) {
    for (const z of [-.307, .196]) {
      s.add(new THREE.OctahedronGeometry(1), trim, [0,z < 0 ? .045 : .29,z], [.047,.069,.019]);
      s.add(new THREE.OctahedronGeometry(1), 0x31c8c2, [0,z < 0 ? .045 : .29,z + Math.sign(z)*.012], [.032,.052,.021]);
    }
  } else {
    for (const side of [-1,1]) {
      s.leaf([side*.19,.19,.09],[side*.365,.40,-.07],.073,0xc4b264,.024);
      s.leaf([side*.20,.17,.094],[side*.39,.275,.02],.056,0x91ad57,.025);
    }
  }
}

export function sculptHeadwear(item: EquipmentDefinition): Sculpt {
  const s = new Sculpt();
  const { color } = item;
  if (item.style === 'armour') {
    const brass = 0xe1bd79;
    s.loft([[.065,.272,.262],[.08,.29,.28],[.104,.29,.28],[.11,.275,.268],
      [.185,.27,.264],[.27,.224,.222],[.33,.13,.13],[.355,0,0]],
      p => p.y < .075 ? 0x394852 : p.y < .108 ? brass : color, [0,0,0], 'y', 16);
    s.tube([[0,.09,.276],[0,.22,.25],[0,.33,.134],[0,.355,0],[0,.33,-.134],[0,.22,-.25],[0,.09,-.276]],
      [.023,.019,.018,.02,.018,.019,.023],brass,18,5);
    // Flared rear guard stops at the side plates, clear of the face.
    s.add(new THREE.CylinderGeometry(.268,.284,.162,12,3,true,Math.PI/2,Math.PI),
      p => p.y < -.075 ? brass : p.y > .05 ? 0x394852 : color, [0,.004,0],[1,1,.94]);
    for (const side of [-1,1]) {
      s.loft([[-.17,0,0],[-.15,.025,.074],[-.06,.035,.12],[.068,.035,.14],[.096,0,0]],
        p => p.y < -.14 ? brass : color,[side*.252,0,-.038],'y',8);
      for (const y of [.04,-.092]) s.add(new THREE.OctahedronGeometry(.017),brass,[side*.282,y,-.015]);
    }
  } else if (item.id === 'arcanist-circlet') {
    const silver = 0xdce9ed;
    s.tube([[0,.084,.238],[-.17,.14,.172],[-.232,.128,0],[-.16,.115,-.16],[0,.098,-.22],
      [.16,.115,-.16],[.232,.128,0],[.17,.14,.172],[0,.084,.238]],
      [.023,.016,.014,.017,.022,.017,.014,.016,.023],silver,24,5);
    for (const side of [-1,1]) {
      s.add(new THREE.OctahedronGeometry(1),silver,[side*.089,.142,.208],
        [.085,.024,.018],[0,side*.38,side*.60]);
    }
    s.add(new THREE.OctahedronGeometry(1),silver,[0,.117,.242],[.058,.09,.029]);
    s.add(new THREE.OctahedronGeometry(1),color,[0,.117,.26],[.041,.067,.034]);
    s.add(new THREE.OctahedronGeometry(1),color,[0,.10,-.23],[.035,.052,.018]);
  } else {
    hood(s, color, item.id === 'choirsilk-hood');
  }
  return s;
}
