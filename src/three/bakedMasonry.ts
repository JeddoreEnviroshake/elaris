import * as THREE from 'three';

/** Paint the joined shell in its own coordinates. Three bytes per vertex,
 * independent of sun direction. Only call on owned, already merged geometry. */
export function bakeMasonry(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial,
  eaves?: number, ruined = false): void {
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
  if (!n || geometry.hasAttribute('color')) return;
  const wood = /WoodTrim/.test(material.name);
  const roof = /RoundTiles/.test(material.name);
  const stone = /Brick|RockTrim/.test(material.name);
  const plaster = /Plaster/.test(material.name);
  if (!ruined && !wood && !roof && !stone && !plaster) return;

  const paint = new Uint8Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const up = n.getY(i);
    // Broad, continuous stains across neighbouring panels and mirrored pieces.
    const wash = .5 + .5 * Math.sin(x * 3.1 + z * 2.7 + y * .8) * Math.sin(z * 4.1 - x * 1.9 + y);
    const foot = Math.max(0, 1 - Math.max(0, y) / (ruined ? .68 : .85));
    const underRoof = eaves === undefined || roof ? 0 : Math.max(0, 1 - Math.abs(eaves - y) / .64);
    const occlusion = 1 - .34 * Math.max(0, -up) - .38 * underRoof - .42 * foot;
    const light = Math.max(.21, occlusion) * (.88 + .12 * wash + .18 * Math.max(0, up));
    // Cool damp stone, warm cut wood, ash on the tops of broken walls.
    const red = ruined ? .82 + .14 * wash : stone ? .78 : 1;
    const green = wood ? .80 : ruined ? .76 + .16 * wash : .97;
    const blue = wood ? .65 : stone ? 1 : ruined ? .74 + .21 * wash : .92;
    paint[3*i] = Math.min(255, 255 * light * red);
    paint[3*i+1] = Math.min(255, 255 * light * green);
    paint[3*i+2] = Math.min(255, 255 * light * blue);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(paint, 3, true));
  material.vertexColors = true;
}
